/**
 * High-DPI Kitty Graphics Protocol renderer for the circular Chladni plate.
 *
 * Used automatically in terminals that support Kitty graphics (Rex on macOS/iOS,
 * Ghostty, Kitty, WezTerm) while falling back seamlessly to the Braille plate
 * everywhere else. Zero runtime dependencies: renders RGB24 pixels in pure JS
 * using the exact 3D tilted camera from `braillePlate.ts` / `plateRenderer.ts`
 * and streams zlib-compressed frames (`node:zlib`) into a fixed placement slot
 * so each frame replaces the last atomically with zero flicker.
 */
import { deflateSync } from 'node:zlib';
import { PLATE_DEPTH, PLATE_FACE_RADIUS, SAND_RADIUS, type PlateSim } from './braillePlate.ts';
import type { Palette } from './theme.ts';

export const KITTY_PLATE_ID = 42;
export const KITTY_PARTICLES = 6_400;

const THETA = -34 * Math.PI / 180;
const PHI = 52 * Math.PI / 180;
const COS_THETA = Math.cos(THETA);
const SIN_THETA = Math.sin(THETA);
const COS_PHI = Math.cos(PHI);
const SIN_PHI = Math.sin(PHI);
const FOCAL_LENGTH = 1900 / 835;
const TILT = SIN_PHI / FOCAL_LENGTH;
const CHAMFER_DEPTH = -0.011;
const PIXEL_PLATE_DEPTH = PLATE_DEPTH * 1.35; // Slight extra bevel thickness reads cleanly at high DPI.

/** Detect whether the host terminal supports Kitty Graphics Protocol. */
export function supportsKittyGraphics(
  env: Record<string, string | undefined> = process.env,
  isTTY = Boolean(process.stdout.isTTY),
): boolean {
  if (!isTTY) return false;
  if (env.TMUX || env.STY) return false;
  if (env.REX_BLOCK || env.KITTY_WINDOW_ID || env.GHOSTTY_RESOURCES_DIR) return true;
  const term = (env.TERM ?? '').toLowerCase();
  if (term === 'xterm-kitty' || term === 'xterm-ghostty') return true;
  const prog = (env.TERM_PROGRAM ?? '').toLowerCase();
  return prog === 'rex' || prog === 'ghostty' || prog === 'wezterm';
}

interface SectionBounds {
  halfWidth: number;
  top: number;
  bottom: number;
}

function sectionBounds(radius: number, elevation: number): SectionBounds {
  const base = 1 - elevation * COS_PHI / FOCAL_LENGTH;
  return {
    halfWidth: radius / Math.sqrt(base * base - (TILT * radius) ** 2),
    top: -(radius * COS_PHI + elevation * SIN_PHI) / (base + TILT * radius),
    bottom: (radius * COS_PHI - elevation * SIN_PHI) / (base - TILT * radius),
  };
}

const SECTIONS = [
  sectionBounds(PLATE_FACE_RADIUS, 0),
  sectionBounds(1, CHAMFER_DEPTH),
  sectionBounds(1, PIXEL_PLATE_DEPTH),
];
const HALF_W = Math.max(...SECTIONS.map((s) => s.halfWidth));
const TOP_Y = Math.min(...SECTIONS.map((s) => s.top));
const BOT_Y = Math.max(...SECTIONS.map((s) => s.bottom));

export interface KittyPlateRect {
  x: number;
  y: number;
  cols: number;
  rows: number;
}

interface PixelGeometry {
  width: number;
  height: number;
  cx: number;
  cy: number;
  scale: number;
}

function computePixelGeometry(cols: number, rows: number, cellW = 10, cellH = 20): PixelGeometry {
  // Keep pixel buffer crisp yet fast (<4 ms render + deflate per frame).
  const rawW = Math.max(24, Math.round(cols * cellW));
  const rawH = Math.max(24, Math.round(rows * cellH));
  const cap = 560;
  const shrink = Math.min(1, cap / Math.max(rawW, rawH));
  const width = Math.max(24, Math.round(rawW * shrink));
  const height = Math.max(24, Math.round(rawH * shrink));
  const pad = Math.max(4, Math.round(Math.min(width, height) * 0.03));
  const scale = Math.max(
    1,
    Math.min((width - pad * 2) / (2 * HALF_W), (height - pad * 2) / (BOT_Y - TOP_Y)),
  );
  const cx = width / 2;
  const cy = (height - (TOP_Y + BOT_Y) * scale) / 2;
  return { width, height, cx, cy, scale };
}

function cameraPoint(g: PixelGeometry, px: number, py: number, elevation = 0): [number, number] {
  const sy = (g.cy - py) / g.scale;
  const base = 1 - elevation * COS_PHI / FOCAL_LENGTH;
  const y = (sy * base - elevation * SIN_PHI) / (COS_PHI - sy * TILT);
  const x = ((g.cx - px) / g.scale) * (base + y * TILT);
  return [x, y];
}

function projectGrain(g: PixelGeometry, u: number, v: number): [number, number, number] {
  const x = u * COS_THETA - v * SIN_THETA;
  const y = u * SIN_THETA + v * COS_THETA;
  const perspective = 1 / (1 + y * TILT);
  return [
    g.cx - g.scale * x * perspective,
    g.cy - g.scale * (y * COS_PHI) * perspective,
    perspective,
  ];
}

function steelShade(radius: number, alignment: number): number {
  const axis = alignment * alignment;
  const reflection = (0.38 * axis ** 3 + 0.34 * axis ** 26) * (0.84 + 0.16 * alignment);
  const falloff = Math.sqrt(Math.min(1, radius));
  const groove = Math.max(0, 1 - Math.abs(radius - 0.952) / 0.032);
  // Subtle concentric lathe turning bands.
  const lathe = Math.sin(radius * 185) * 0.014 * falloff * (0.4 + 0.6 * axis);
  return Math.max(0, Math.min(1, 0.30 + falloff * (0.15 * alignment + reflection) - 0.17 * groove + lathe));
}

function rgbOf(color: number): [number, number, number] {
  return [(color >> 16) & 255, (color >> 8) & 255, color & 255];
}

function mixRgb(a: readonly [number, number, number], b: readonly [number, number, number], t: number): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

function hashGrain(i: number): number {
  let n = (i * 0x45d9f3b) | 0;
  n = ((n >> 16) ^ n) * 0x45d9f3b;
  n = ((n >> 16) ^ n) >>> 0;
  return (n & 0xffff) / 65535;
}

interface SteelCache {
  key: string;
  geometry: PixelGeometry;
  base: Uint8Array;
}

export function clearKittyPlate(id = KITTY_PLATE_ID): string {
  return `\x1b_Ga=d,d=I,i=${id},q=2\x1b\\`;
}

/**
 * Encode an RGB24 pixel buffer into chunked Kitty Graphics Protocol escape
 * sequences, placing the image at 0-based terminal cell `(rect.x, rect.y)`
 * spanning `(rect.cols, rect.rows)` without moving the cursor.
 */
export function encodeKittyRgb(
  rgb: Uint8Array,
  width: number,
  height: number,
  rect: KittyPlateRect,
  id = KITTY_PLATE_ID,
): string {
  const compressed = deflateSync(rgb, { level: 1 });
  const b64 = compressed.toString('base64');
  const CHUNK = 4096;
  const cursor = `\x1b[${rect.y + 1};${rect.x + 1}H`;
  if (b64.length <= CHUNK) {
    return `${cursor}\x1b_Ga=T,f=24,o=z,s=${width},v=${height},c=${rect.cols},r=${rect.rows},i=${id},p=1,q=2,C=1;${b64}\x1b\\`;
  }
  const parts: string[] = [];
  for (let offset = 0; offset < b64.length; offset += CHUNK) {
    const slice = b64.slice(offset, offset + CHUNK);
    const more = offset + CHUNK < b64.length ? 1 : 0;
    if (offset === 0) {
      parts.push(`${cursor}\x1b_Ga=T,f=24,o=z,s=${width},v=${height},c=${rect.cols},r=${rect.rows},i=${id},p=1,q=2,C=1,m=${more};${slice}\x1b\\`);
    } else {
      parts.push(`\x1b_Gm=${more};${slice}\x1b\\`);
    }
  }
  return parts.join('');
}

/** Stateful Kitty plate renderer with cached steel surface & frame deduplication. */
export class KittyPlateRenderer {
  private steel: SteelCache | null = null;
  private frameBuf: Uint8Array = new Uint8Array(0);
  private lastSignature = '';
  private active = false;

  private ensureSteel(cols: number, rows: number, palette: Palette): SteelCache {
    const key = `${cols}x${rows}:${palette.name}`;
    if (this.steel && this.steel.key === key) return this.steel;

    const g = computePixelGeometry(cols, rows);
    const { width, height } = g;
    const base = new Uint8Array(width * height * 3);
    const night = palette.name === 'dark';

    const bg = rgbOf(palette.bg);
    const steelLo = mixRgb(rgbOf(palette.steelLo), night ? bg : rgbOf(palette.rim), night ? 0.14 : 0.08);
    const steelHi = mixRgb(rgbOf(palette.steelHi), night ? rgbOf(palette.rim) : bg, night ? 0.28 : 0.24);
    const rimCol = rgbOf(palette.rim);
    const edgeDark = mixRgb(steelLo, night ? [4, 3, 2] : [90, 84, 77], night ? 0.48 : 0.36);
    const edgeHi = mixRgb(rimCol, steelHi, 0.42);
    const shadowCol: [number, number, number] = night ? [0, 0, 0] : [182, 177, 170];
    const bevelHi = mixRgb(rimCol, rgbOf(palette.grain), night ? 0.42 : 0.22);

    const aaSpan = 1.6 / g.scale;

    for (let py = 0; py < height; py++) {
      for (let px = 0; px < width; px++) {
        const idx = (py * width + px) * 3;
        const [fx, fy] = cameraPoint(g, px + 0.5, py + 0.5, 0);
        const fDist = Math.hypot(fx, fy);

        const [bx, by] = cameraPoint(g, px + 0.5, py + 0.5, PIXEL_PLATE_DEPTH);
        const bDist = Math.hypot(bx, by);

        // Soft ambient drop shadow beneath the plate.
        const [sx, sy] = cameraPoint(g, px + 0.5, py + 0.5, PIXEL_PLATE_DEPTH * 2.1);
        const sDist = Math.hypot(sx - 0.03, sy + 0.02);
        let r = bg[0];
        let gr = bg[1];
        let b = bg[2];

        if (sDist < 1.12 && fDist > PLATE_FACE_RADIUS - aaSpan) {
          const shadowAlpha = Math.max(0, 1 - Math.max(0, sDist - 0.94) / 0.18);
          const sa = shadowAlpha * shadowAlpha * (night ? 0.55 : 0.32);
          r += (shadowCol[0] - r) * sa;
          gr += (shadowCol[1] - gr) * sa;
          b += (shadowCol[2] - b) * sa;
        }

        // Lower metallic edge / cylinder wall (visible along the front/bottom crescent).
        const edgeAlpha = Math.max(0, Math.min(1, (1.0 - bDist) / aaSpan));
        if (edgeAlpha > 0 && fDist > PLATE_FACE_RADIUS - aaSpan) {
          const align = (0.8 * bx + 0.6 * by) / (bDist || 1);
          const sheen = Math.max(0, Math.min(1, 0.32 + 0.52 * align + 0.22 * (align * align * align)));
          const ec = mixRgb(edgeDark, edgeHi, sheen);
          r += (ec[0] - r) * edgeAlpha;
          gr += (ec[1] - gr) * edgeAlpha;
          b += (ec[2] - b) * edgeAlpha;
        }

        // Chamfered top bevel + turned steel face.
        const faceAlpha = Math.max(0, Math.min(1, (PLATE_FACE_RADIUS - fDist) / aaSpan));
        if (faceAlpha > 0) {
          const radius = fDist / PLATE_FACE_RADIUS;
          const align = (0.8 * fx + 0.6 * fy) / (fDist || 1);
          const shade = steelShade(radius, align);
          let fc = mixRgb(steelLo, steelHi, shade);
          // Crisp chamfered outer rim glint.
          const rimBand = Math.max(0, 1 - Math.abs(radius - 0.988) / 0.022);
          if (rimBand > 0) {
            const glint = Math.max(0, Math.min(1, 0.38 + 0.52 * align));
            fc = mixRgb(fc, mixRgb(rimCol, bevelHi, glint), rimBand * 0.62);
          }
          // Tiny central spindle dimple.
          if (radius < 0.026) {
            const center = 1 - radius / 0.026;
            fc = mixRgb(fc, edgeDark, center * center * 0.55);
          }
          r += (fc[0] - r) * faceAlpha;
          gr += (fc[1] - gr) * faceAlpha;
          b += (fc[2] - b) * faceAlpha;
        }

        base[idx] = Math.max(0, Math.min(255, Math.round(r)));
        base[idx + 1] = Math.max(0, Math.min(255, Math.round(gr)));
        base[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      }
    }

    this.steel = { key, geometry: g, base };
    if (this.frameBuf.length !== base.length) this.frameBuf = new Uint8Array(base.length);
    return this.steel;
  }

  /** Render raw RGB24 pixels (exposed for unit tests and inspection). */
  renderPixels(sim: PlateSim, cols: number, rows: number, palette: Palette): { rgb: Uint8Array; width: number; height: number } {
    const { geometry: g, base } = this.ensureSteel(cols, rows, palette);
    const { width, height } = g;
    const buf = this.frameBuf;
    buf.set(base);

    const night = palette.name === 'dark';
    const grainMain = rgbOf(palette.grain);
    const grainHi = night
      ? [Math.min(255, grainMain[0] + 22), Math.min(255, grainMain[1] + 20), Math.min(255, grainMain[2] + 16)] as const
      : [Math.max(0, grainMain[0] - 18), Math.max(0, grainMain[1] - 16), Math.max(0, grainMain[2] - 14)] as const;
    const grainLo = night
      ? [grainMain[0] * 0.68, grainMain[1] * 0.66, grainMain[2] * 0.62] as const
      : [grainMain[0] + 55, grainMain[1] + 50, grainMain[2] + 45] as const;

    const pos = sim.pos;
    for (let i = 0; i < sim.count; i++) {
      const u = pos[2 * i] * SAND_RADIUS;
      const v = pos[2 * i + 1] * SAND_RADIUS;
      const [px, py, persp] = projectGrain(g, u, v);
      const x0 = Math.floor(px);
      const y0 = Math.floor(py);
      if (x0 < 0 || y0 < 0 || x0 >= width - 1 || y0 >= height - 1) continue;

      const fx = px - x0;
      const fy = py - y0;
      const tone = hashGrain(i);
      // Slight directional lighting across the plate face.
      const lit = Math.max(0, Math.min(1, 0.55 + 0.35 * (0.8 * u + 0.6 * v) + (tone - 0.5) * 0.35));
      const gc = lit > 0.6 ? mixRgb(grainMain, grainHi, (lit - 0.6) / 0.4) : mixRgb(grainLo, grainMain, lit / 0.6);
      const baseAlpha = (night ? 0.86 : 0.82) * Math.min(1.15, 0.82 + (persp - 0.85) * 0.65);

      const w00 = (1 - fx) * (1 - fy) * baseAlpha;
      const w10 = fx * (1 - fy) * baseAlpha;
      const w01 = (1 - fx) * fy * baseAlpha;
      const w11 = fx * fy * baseAlpha;

      const o00 = (y0 * width + x0) * 3;
      const o10 = o00 + 3;
      const o01 = o00 + width * 3;
      const o11 = o01 + 3;

      buf[o00] += (gc[0] - buf[o00]) * w00;
      buf[o00 + 1] += (gc[1] - buf[o00 + 1]) * w00;
      buf[o00 + 2] += (gc[2] - buf[o00 + 2]) * w00;

      buf[o10] += (gc[0] - buf[o10]) * w10;
      buf[o10 + 1] += (gc[1] - buf[o10 + 1]) * w10;
      buf[o10 + 2] += (gc[2] - buf[o10 + 2]) * w10;

      buf[o01] += (gc[0] - buf[o01]) * w01;
      buf[o01 + 1] += (gc[1] - buf[o01 + 1]) * w01;
      buf[o01 + 2] += (gc[2] - buf[o01 + 2]) * w01;

      buf[o11] += (gc[0] - buf[o11]) * w11;
      buf[o11 + 1] += (gc[1] - buf[o11 + 1]) * w11;
      buf[o11 + 2] += (gc[2] - buf[o11 + 2]) * w11;
    }

    return { rgb: buf, width, height };
  }

  /**
   * Emit a Kitty Graphics Protocol escape sequence for the plate, or `''` if
   * nothing changed since the previous frame (0 bytes/s while settled).
   */
  frame(sim: PlateSim, rect: KittyPlateRect, palette: Palette, force = false): string {
    const modeTag = sim.mode.kind === 'scatter' ? 'scatter' : `${sim.mode.n},${sim.mode.m}`;
    const sig = `${rect.x},${rect.y},${rect.cols}x${rect.rows}:${palette.name}:${modeTag}:${sim.steps}:${sim.settled ? 1 : 0}`;
    if (!force && this.active && sig === this.lastSignature) return '';
    this.lastSignature = sig;
    this.active = true;
    const { rgb, width, height } = this.renderPixels(sim, rect.cols, rect.rows, palette);
    return encodeKittyRgb(rgb, width, height, rect);
  }

  /** Clear the active Kitty placement when leaving a screen with a plate or on quit. */
  clear(): string {
    if (!this.active) return '';
    this.active = false;
    this.lastSignature = '';
    return clearKittyPlate();
  }

  invalidate(): void {
    this.lastSignature = '';
  }
}
