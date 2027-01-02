/**
 * Multi-style anti-aliased glyph shader (`.·•○` round dots, clean Braille,
 * Sparse, ASCII Grit), analytical feathered plate rims, cached 8×4 Chladni
 * seals, magnified crossing crop, round-dot matrix numerals, 60 fps sub-cell
 * Breath sand banks, upgraded reaction dumbbell, and keepsake session receipts.
 * Zero runtime dependencies.
 */
import { buildModeFieldForPair, CHLADNI_MODES } from '../../app/src/core/chladniModes.ts';
import { BOLD, Canvas, canvasToString, mixOklab as mix, textWidth, truncate } from './ansi.ts';
import {
  BrailleBitmap, brailleChar, cameraPoint, drawPlate, getPlateSurface, PLATE_FACE_RADIUS, type PlateGeometry, PlateSim,
  projectPlate, rasterizeGrains, SAND_RADIUS,
} from './braillePlate.ts';
import type { DrillId, StorageLike } from './core.ts';
import type { Palette } from './theme.ts';
import { type DumbbellRow, type Rect, secondsLabel, SHORT_NAMES } from './ui.ts';

/* -------------------------- Persisted TUI Prefs -------------------------- */

export const TUI_PREFS_KEY = 'brimmeline.tui';

export interface TuiPrefs {
  plateStyle: PlateStyle;
  receiptOnQuit: boolean;
}

export const DEFAULT_TUI_PREFS: TuiPrefs = {
  plateStyle: 'dots',
  receiptOnQuit: true,
};

export function loadTuiPrefs(storage: StorageLike): TuiPrefs {
  try {
    const raw = storage.getItem(TUI_PREFS_KEY);
    if (!raw) return { ...DEFAULT_TUI_PREFS };
    const parsed = JSON.parse(raw) as Partial<TuiPrefs>;
    return {
      plateStyle: parsePlateStyle(parsed.plateStyle) ?? DEFAULT_TUI_PREFS.plateStyle,
      receiptOnQuit: typeof parsed.receiptOnQuit === 'boolean' ? parsed.receiptOnQuit : DEFAULT_TUI_PREFS.receiptOnQuit,
    };
  } catch {
    return { ...DEFAULT_TUI_PREFS };
  }
}

export function saveTuiPrefs(storage: StorageLike, prefs: TuiPrefs): void {
  try {
    storage.setItem(TUI_PREFS_KEY, JSON.stringify(prefs, null, 2));
  } catch {
    // Read-only config dir must never break a session.
  }
}

/* ------------------------------ Plate styles ----------------------------- */

export type PlateStyle = 'dots' | 'pixel' | 'braille' | 'sparse' | 'ascii';

export const PLATE_STYLES: readonly PlateStyle[] = ['dots', 'pixel', 'braille', 'sparse', 'ascii'];

export const PLATE_STYLE_LABELS: Record<PlateStyle, string> = {
  dots: 'Beads ·•',
  pixel: 'Retina',
  braille: 'Braille',
  sparse: 'Sparse ·•',
  ascii: 'Grit ASCII',
};

export function nextPlateStyle(current: PlateStyle, delta = 1, includePixel = true): PlateStyle {
  const list = includePixel ? PLATE_STYLES : PLATE_STYLES.filter((s) => s !== 'pixel');
  const idx = Math.max(0, list.indexOf(current));
  return list[(idx + delta + list.length) % list.length];
}

export function parsePlateStyle(value: string | undefined): PlateStyle | undefined {
  if (!value) return undefined;
  const v = value.trim().toLowerCase();
  if (v === 'dots' || v === 'shot' || v === 'beads') return 'dots';
  if (v === 'pixel' || v === 'retina' || v === 'kitty' || v === 'hires' || v === 'hi-res') return 'pixel';
  if (v === 'braille' || v === 'grain') return 'braille';
  if (v === 'sparse') return 'sparse';
  if (v === 'ascii' || v === 'grit') return 'ascii';
  return undefined;
}

/* --------------------- Cached analytical edge geometry ------------------- */

interface EdgeField {
  cols: number;
  rows: number;
  /** Smoothly feathered steel disc opacity [0..1] per cell (zero stair-stepping). */
  bgAlpha: Float32Array;
  /** Analytical anti-aliased rim intensity [0..1] around PLATE_FACE_RADIUS. */
  rimAlpha: Float32Array;
  /** Directional spotlight shading [0..1] per cell. */
  light: Float32Array;
  /** Total smooth face weight for geometry-normalized density. */
  effectiveCells: number;
}

const edgeCache = new Map<string, EdgeField>();

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function getEdgeField(geometry: PlateGeometry, shades: Uint8Array): EdgeField {
  const key = `${geometry.cols}x${geometry.rows}`;
  const cached = edgeCache.get(key);
  if (cached) return cached;

  const { cols, rows, scaleX } = geometry;
  const size = cols * rows;
  const bgAlpha = new Float32Array(size);
  const rimAlpha = new Float32Array(size);
  const light = new Float32Array(size);
  let effectiveCells = 0;

  // Rim softness scales inversely with plate size so small terminals get silky anti-aliased edges.
  const cellInPlate = scaleX > 0 ? 2 / scaleX : 0.08;
  const rimSigma = Math.max(0.024, cellInPlate * 0.68);
  const bgFeather = Math.max(0.045, cellInPlate * 1.15);

  if (scaleX > 0) {
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const cell = row * cols + col;
        const [x, y] = cameraPoint(geometry, col * 2 + 1, row * 4 + 2);
        const r = Math.hypot(x, y);
        const l = shades[cell] / 255;
        light[cell] = l;

        // Smoothly feather the steel disc background inside the perimeter.
        const fill = 1 - smoothstep(PLATE_FACE_RADIUS - bgFeather, PLATE_FACE_RADIUS + bgFeather * 0.35, r);
        bgAlpha[cell] = fill;
        effectiveCells += fill;

        // Analytical Gaussian ring right on the outer edge, catching the warm top-left spotlight.
        const dr = (r - PLATE_FACE_RADIUS) / rimSigma;
        if (Math.abs(dr) < 2.6) {
          const ring = Math.exp(-dr * dr * 0.85);
          const alignment = (0.8 * x + 0.6 * y) / (r || 1);
          const spec = 0.42 + 0.58 * Math.max(0, Math.min(1, 0.5 + 0.5 * alignment));
          rimAlpha[cell] = ring * spec;
        }
      }
    }
  }

  const built: EdgeField = {
    cols,
    rows,
    bgAlpha,
    rimAlpha,
    light,
    effectiveCells: Math.max(1, effectiveCells),
  };
  if (edgeCache.size >= 8) {
    const oldest = edgeCache.keys().next().value;
    if (oldest !== undefined) edgeCache.delete(oldest);
  }
  edgeCache.set(key, built);
  return built;
}

/* --------------------- Bilinear sub-cell grain splatting ----------------- */

let splatBuf = new Float32Array(0);
let smoothBuf = new Float32Array(0);
let heatBuf = new Float32Array(0);

function splatGrains(sim: PlateSim, geometry: PlateGeometry, softBlur = true): { density: Float32Array; heat: Float32Array } {
  const { cols, rows } = geometry;
  const size = cols * rows;
  if (splatBuf.length < size) splatBuf = new Float32Array(size);
  if (smoothBuf.length < size) smoothBuf = new Float32Array(size);
  if (heatBuf.length < size) heatBuf = new Float32Array(size);
  splatBuf.fill(0, 0, size);
  heatBuf.fill(0, 0, size);

  const trackHeat = !sim.settled;
  if (geometry.scaleX > 0) {
    for (let i = 0; i < sim.count; i++) {
      const [px, py] = projectPlate(geometry, sim.pos[2 * i] * SAND_RADIUS, sim.pos[2 * i + 1] * SAND_RADIUS);
      const fx = px * 0.5 - 0.5;
      const fy = py * 0.25 - 0.5;
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const tx = fx - x0;
      const ty = fy - y0;
      const w00 = (1 - tx) * (1 - ty);
      const w10 = tx * (1 - ty);
      const w01 = (1 - tx) * ty;
      const w11 = tx * ty;
      const v2 = trackHeat ? (sim.vel[2 * i] ** 2 + sim.vel[2 * i + 1] ** 2) : 0;

      if (y0 >= 0 && y0 < rows) {
        const r0 = y0 * cols;
        if (x0 >= 0 && x0 < cols) {
          splatBuf[r0 + x0] += w00;
          if (v2) heatBuf[r0 + x0] += v2 * w00;
        }
        if (x0 + 1 >= 0 && x0 + 1 < cols) {
          splatBuf[r0 + x0 + 1] += w10;
          if (v2) heatBuf[r0 + x0 + 1] += v2 * w10;
        }
      }
      if (y0 + 1 >= 0 && y0 + 1 < rows) {
        const r1 = (y0 + 1) * cols;
        if (x0 >= 0 && x0 < cols) {
          splatBuf[r1 + x0] += w01;
          if (v2) heatBuf[r1 + x0] += v2 * w01;
        }
        if (x0 + 1 >= 0 && x0 + 1 < cols) {
          splatBuf[r1 + x0 + 1] += w11;
          if (v2) heatBuf[r1 + x0 + 1] += v2 * w11;
        }
      }
    }
  }

  if (!softBlur) return { density: splatBuf, heat: heatBuf };

  for (let row = 0; row < rows; row++) {
    const rOff = row * cols;
    const up = row > 0 ? rOff - cols : rOff;
    const dn = row + 1 < rows ? rOff + cols : rOff;
    for (let col = 0; col < cols; col++) {
      const l = col > 0 ? col - 1 : col;
      const r = col + 1 < cols ? col + 1 : col;
      const c = splatBuf[rOff + col];
      const ortho = splatBuf[up + col] + splatBuf[dn + col] + splatBuf[rOff + l] + splatBuf[rOff + r];
      const diag = splatBuf[up + l] + splatBuf[up + r] + splatBuf[dn + l] + splatBuf[dn + r];
      smoothBuf[rOff + col] = c * 0.74 + ortho * 0.045 + diag * 0.02;
    }
  }
  return { density: smoothBuf, heat: heatBuf };
}

/**
 * Draw the Chladni plate in one of five terminal-native glyph languages using
 * the exact same PlateSim grains and 3D tilted camera.
 *
 * - `dots` uses AsciiUI's smooth `. · • ○` round-dot optical ramp (no giant
 *   solid blob jump!), bilinear sub-cell grain splatting, continuous truecolor
 *   luminance shading, and an analytical feathered edge rim.
 * - `braille` uses crisp 2×4 Unicode Braille with feathered inner steel and no
 *   noisy ASCII tool marks.
 * - `sparse` floats luminous `. · • ○` nodal ridges directly in the dark room.
 * - `ascii` provides a strict single-width `. : + o` escape hatch.
 */
export function drawStyledPlate(
  canvas: Canvas,
  sim: PlateSim,
  x: number,
  y: number,
  cols: number,
  rows: number,
  palette: Palette,
  style: PlateStyle = 'dots',
): PlateGeometry {
  if (style === 'braille') {
    // Draw clean Braille without stray ASCII tool marks, soften outer bg stair-steps,
    // and quiet the rim slightly so it frames the dark steel without looking stark.
    const g = drawPlate(canvas, sim, x, y, cols, rows, palette, 0.5, false);
    const { rim, lip, shades } = getPlateSurface(cols, rows, 0.5);
    const grains = rasterizeGrains(sim, g);
    const edge = getEdgeField(g, shades);
    const night = palette.name === 'dark';
    const low = mix(palette.steelLo, night ? palette.bg : palette.rim, 0.12);
    const high = mix(palette.steelHi, night ? palette.rim : palette.bg, 0.22);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const tx = x + col;
        const ty = y + row;
        if (!canvas.inBounds(tx, ty)) continue;
        const cell = row * cols + col;
        const i = ty * canvas.width + tx;
        const a = edge.bgAlpha[cell];
        const steel = mix(low, high, edge.light[cell]);
        const cellBg = a > 0.01 ? mix(palette.bg, steel, a) : palette.bg;
        canvas.bg[i] = cellBg;
        if (!grains.bits[cell] && (rim.bits[cell] || lip.bits[cell])) {
          const isRim = rim.bits[cell] !== 0;
          canvas.fg[i] = night
            ? mix(palette.bg, palette.rim, isRim ? 0.36 + 0.26 * edge.light[cell] : 0.22 + 0.18 * edge.light[cell])
            : mix(cellBg, palette.rim, isRim ? 0.44 + 0.26 * edge.light[cell] : 0.28 + 0.20 * edge.light[cell]);
        }
      }
    }
    return g;
  }

  // When 'pixel' (Retina) falls back to text (e.g. non-Kitty terminal or 3-row crop), render Beads.
  const effectiveStyle = style === 'pixel' ? 'dots' : style;
  const { geometry, rim, lip, shades } = getPlateSurface(cols, rows, 0.5);
  const edge = getEdgeField(geometry, shades);
  const animating = !sim.settled;
  // Never change surface lighting between animating and settled frames: the brushed
  // metallic glint across the steel disc stays 100% continuous at all times, and
  // kinetic warmth fades smoothly to zero as grain speed drops before settle.
  const night = palette.name === 'dark';
  const low = mix(palette.steelLo, night ? palette.bg : palette.rim, 0.10);
  const high = mix(palette.steelHi, night ? palette.rim : palette.bg, 0.22);
  const mean = sim.count / edge.effectiveCells;

  // Smooth 3-step quantization per glyph tier (12 luminance steps across . · • •,
  // identical while animating and settled so gradients stay seamless with zero settle pop,
  // while letting DiffRenderer skip sub-pixel density jitter).
  const step = (t: number): number => Math.round(Math.max(0, Math.min(1, t)) * 2) / 2;
  const kinetic = (fg: number, meanV2: number): number => {
    if (!meanV2 || meanV2 <= 0.000055) return fg;
    return mix(fg, palette.accent, meanV2 > 0.00018 ? 0.44 : 0.22);
  };

  const { density: field, heat } = splatGrains(sim, geometry, true);

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const tx = x + col;
      const ty = y + row;
      if (!canvas.inBounds(tx, ty)) continue;
      const cell = row * cols + col;
      const i = ty * canvas.width + tx;

      // Ultra-smooth feathered steel background (identical while animating and settled).
      const bgA = effectiveStyle === 'sparse' ? 0 : edge.bgAlpha[cell];
      const cellBg = bgA > 0.01 ? mix(palette.bg, mix(low, high, edge.light[cell]), bgA) : palette.bg;
      canvas.bg[i] = cellBg;
      canvas.attr[i] = 0;

      const density = field[cell];
      const ratio = density / mean;
      const rimA = edge.rimAlpha[cell];
      const meanV2 = animating && density > 0.1 ? heat[cell] / density : 0;

      if (effectiveStyle === 'dots') {
        if (ratio >= 2.05) {
          const t = step((ratio - 2.05) / 1.8);
          canvas.chars[i] = '•';
          canvas.fg[i] = kinetic(mix(palette.grain, palette.accent, 0.35 + 0.65 * t), meanV2);
          canvas.attr[i] = BOLD;
          continue;
        }
        if (ratio >= 0.92) {
          const t = step((ratio - 0.92) / 1.13);
          canvas.chars[i] = '•';
          canvas.fg[i] = kinetic(mix(cellBg, palette.grain, 0.64 + 0.32 * t), meanV2);
          continue;
        }
        if (ratio >= 0.38) {
          const t = step((ratio - 0.38) / 0.54);
          canvas.chars[i] = '·';
          canvas.fg[i] = kinetic(mix(cellBg, palette.grain, 0.46 + 0.30 * t), meanV2);
          continue;
        }
        if (ratio >= 0.14) {
          const t = step((ratio - 0.14) / 0.24);
          canvas.chars[i] = '.';
          canvas.fg[i] = mix(cellBg, palette.grain, 0.24 + 0.26 * t);
          continue;
        }
        // Crisp 2×4 Braille rim toned quietly so it frames the steel cleanly without looking stark.
        const rimBits = rim.bits[cell];
        const lipBits = lip.bits[cell];
        const edgeBits = rimBits | lipBits;
        if (edgeBits) {
          canvas.chars[i] = brailleChar(edgeBits);
          canvas.fg[i] = night
            ? mix(palette.bg, palette.rim, rimBits ? 0.34 + 0.26 * edge.light[cell] : 0.20 + 0.18 * edge.light[cell])
            : mix(cellBg, palette.rim, rimBits ? 0.42 + 0.26 * edge.light[cell] : 0.26 + 0.20 * edge.light[cell]);
        }
        continue;
      }

      if (effectiveStyle === 'sparse') {
        if (ratio >= 2.15) {
          const t = step((ratio - 2.15) / 1.8);
          canvas.chars[i] = '•';
          canvas.fg[i] = kinetic(mix(palette.grain, palette.accent, 0.35 + 0.65 * t), meanV2);
          canvas.attr[i] = BOLD;
        } else if (ratio >= 1.10) {
          const t = step((ratio - 1.10) / 1.05);
          canvas.chars[i] = '•';
          canvas.fg[i] = kinetic(mix(palette.bg, palette.grain, 0.64 + 0.30 * t), meanV2);
        } else if (ratio >= 0.50) {
          const t = step((ratio - 0.50) / 0.60);
          canvas.chars[i] = '·';
          canvas.fg[i] = mix(palette.bg, palette.grain, 0.38 + 0.28 * t);
        } else if (ratio >= 0.24 && ((col * 7 + row * 13) % 3 === 0)) {
          canvas.chars[i] = '.';
          canvas.fg[i] = mix(palette.bg, palette.muted, 0.45);
        } else if (rimA >= 0.50 && ((col + row) % 2 === 0)) {
          canvas.chars[i] = '.';
          canvas.fg[i] = mix(palette.bg, palette.rim, 0.38 * rimA);
        }
        continue;
      }

      // style === 'ascii' (Grit)
      if (ratio >= 2.25) {
        canvas.chars[i] = 'o';
        canvas.fg[i] = mix(cellBg, palette.grain, 0.94);
      } else if (ratio >= 1.18) {
        const t = step((ratio - 1.18) / 1.07);
        canvas.chars[i] = '+';
        canvas.fg[i] = mix(cellBg, palette.grain, 0.70 + 0.22 * t);
      } else if (ratio >= 0.52) {
        const t = step((ratio - 0.52) / 0.66);
        canvas.chars[i] = ':';
        canvas.fg[i] = mix(cellBg, palette.grain, 0.46 + 0.24 * t);
      } else if (ratio >= 0.18) {
        const t = step((ratio - 0.18) / 0.34);
        canvas.chars[i] = '.';
        canvas.fg[i] = mix(cellBg, palette.grain, 0.24 + 0.24 * t);
      } else if (rimA >= 0.22) {
        canvas.chars[i] = '.';
        canvas.fg[i] = mix(cellBg, palette.rim, 0.24 + 0.50 * rimA);
      }
    }
  }
  return geometry;
}

/* --------------------- Magnified (2,1) crossing crop --------------------- */

/**
 * Shallow magnified slice across the plate's central nodal crossing (3-5 rows)
 * with bilinear sub-cell splatting so 80×24 terminals see silky grains under
 * magnification rather than a tiny saucer.
 */
export function drawPlateCrop(
  canvas: Canvas,
  sim: PlateSim,
  x: number,
  y: number,
  cols: number,
  rows: number,
  palette: Palette,
  style: PlateStyle = 'dots',
): void {
  if (cols < 8 || rows < 2) return;
  const zoomW = cols * 2;
  const zoomH = rows * 4;
  const virtualCols = Math.max(cols, Math.round(cols * 1.45));
  const virtualRows = Math.max(rows * 5, Math.round(virtualCols * 0.46));
  const g: PlateGeometry = {
    cols,
    rows,
    cx: zoomW / 2,
    cy: zoomH / 2,
    scaleX: virtualCols * 0.92,
    scaleY: virtualCols * 0.92,
  };

  if (style === 'braille') {
    const grains = new BrailleBitmap(cols, rows);
    for (let i = 0; i < sim.count; i++) {
      const [px, py] = projectPlate(g, sim.pos[2 * i] * SAND_RADIUS, sim.pos[2 * i + 1] * SAND_RADIUS);
      grains.set(px, py);
    }
    const mean = (sim.count * (rows / virtualRows)) / Math.max(1, cols * rows * 0.45);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const tx = x + col;
        const ty = y + row;
        if (!canvas.inBounds(tx, ty)) continue;
        const edgeFade = Math.min(1, Math.min(col + 1, cols - col) / Math.max(4, Math.floor(cols * 0.14)));
        const hits = grains.counts[row * cols + col];
        if (!hits || edgeFade <= 0.05) continue;
        const ratio = hits / Math.max(1, mean);
        const i = ty * canvas.width + tx;
        canvas.attr[i] = 0;
        canvas.chars[i] = grains.charAt(col, row);
        canvas.fg[i] = mix(palette.bg, palette.grain, (0.50 + Math.min(0.45, ratio * 0.18)) * edgeFade);
      }
    }
    return;
  }

  const { density: field } = splatGrains(sim, g, true);
  const mean = (sim.count * (rows / virtualRows)) / Math.max(1, cols * rows * 0.42);

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const tx = x + col;
      const ty = y + row;
      if (!canvas.inBounds(tx, ty)) continue;
      const edgeFade = Math.min(1, Math.min(col + 1, cols - col) / Math.max(4, Math.floor(cols * 0.16)));
      const density = field[row * cols + col];
      if (density <= 0.02 || edgeFade <= 0.05) continue;
      const ratio = density / Math.max(0.5, mean);
      const i = ty * canvas.width + tx;
      canvas.attr[i] = 0;

      if (style === 'ascii') {
        if (ratio >= 2.3) {
          canvas.chars[i] = 'o';
          canvas.fg[i] = mix(palette.bg, palette.grain, 0.92 * edgeFade);
        } else if (ratio >= 1.2) {
          canvas.chars[i] = '+';
          canvas.fg[i] = mix(palette.bg, palette.grain, 0.72 * edgeFade);
        } else if (ratio >= 0.5) {
          canvas.chars[i] = ':';
          canvas.fg[i] = mix(palette.bg, palette.grain, 0.50 * edgeFade);
        } else if (ratio >= 0.2) {
          canvas.chars[i] = '.';
          canvas.fg[i] = mix(palette.bg, palette.muted, 0.40 * edgeFade);
        }
        continue;
      }

      if (style === 'sparse' && ratio < 0.95 && ((col * 5 + row * 11) % 3 !== 0)) continue;
      if (ratio >= 2.15) {
        canvas.chars[i] = '•';
        canvas.fg[i] = mix(palette.bg, palette.accent, 0.95 * edgeFade);
        canvas.attr[i] = BOLD;
      } else if (ratio >= 1.02) {
        canvas.chars[i] = '•';
        canvas.fg[i] = mix(palette.bg, palette.grain, 0.78 * edgeFade);
      } else if (ratio >= 0.40) {
        canvas.chars[i] = '·';
        canvas.fg[i] = mix(palette.bg, palette.grain, 0.54 * edgeFade);
      } else if (ratio >= 0.16) {
        canvas.chars[i] = '.';
        canvas.fg[i] = mix(palette.bg, palette.muted, 0.38 * edgeFade);
      }
    }
  }
}

/* ------------------------ Cached 8×4 Chladni seals ----------------------- */

export const DRILL_SEAL_MODES: Record<DrillId, readonly [number, number]> = {
  'velocity-rush': [2, 1],
  'quick-connections': [3, 1],
  'spatial-grid': [4, 1],
  ignition: [1, 2],
  'read-retell': [3, 2],
  'babble-burst': [4, 2],
  'impromptu-brief': [5, 1],
  'running-count': [6, 2],
  reading: [2, 2],
  'mental-math': [2, 1],
  'cyclic-sighing': [1, 2],
  typing: [3, 1],
  stroop: [4, 1],
  'verbal-fluency': [4, 2],
  'trail-making': [5, 1],
  'n-back': [6, 2],
};

export const LADDER_ROMAN = ['I', 'II', 'III', 'IV', 'V'] as const;

export function ladderPresetForCount(completedCount: number): number | null {
  if (completedCount <= 0) return null;
  return Math.min(CHLADNI_MODES.length - 1, completedCount - 1);
}

export function ladderModeForCount(completedCount: number): readonly [number, number] | null {
  const preset = ladderPresetForCount(completedCount);
  return preset === null ? null : CHLADNI_MODES[preset];
}

export function seedForSequence(drillIds: readonly string[], version = 1): number {
  let h = (0x811c9dc5 ^ version) >>> 0;
  for (const id of drillIds) {
    for (let i = 0; i < id.length; i++) {
      h ^= id.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    h ^= 0x2f;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h || 0x5eed;
}

const sealCache = new Map<string, readonly string[]>();

export function renderSeal(n: number, m: number, cols = 8, rows = 4): readonly string[] {
  const key = `${n},${m}@${cols}x${rows}`;
  const cached = sealCache.get(key);
  if (cached) return cached;

  const bm = new BrailleBitmap(cols, rows);
  const field = buildModeFieldForPair(n, m, 65);
  const cx = (bm.width - 1) / 2;
  const cy = (bm.height - 1) / 2;
  const rx = bm.width / 2 - 0.6;
  const ry = bm.height / 2 - 0.6;

  let maxAmp = 0;
  for (let i = 0; i < field.a.length; i++) {
    const v = Math.abs(field.a[i]);
    if (v > maxAmp) maxAmp = v;
  }
  const threshold = Math.max(0.06, maxAmp * 0.17);
  const N = field.gridSize;

  for (let py = 0; py < bm.height; py++) {
    for (let px = 0; px < bm.width; px++) {
      const ux = (px - cx) / rx;
      const uy = (py - cy) / ry;
      const r = Math.hypot(ux, uy);
      if (r > 1.02) continue;
      if (r >= 0.85) {
        bm.set(px, py);
        continue;
      }
      const gx = Math.max(0, Math.min(N - 1, Math.round(((ux + 1) * 0.5) * (N - 1))));
      const gy = Math.max(0, Math.min(N - 1, Math.round(((uy + 1) * 0.5) * (N - 1))));
      const amp = Math.abs(field.a[gy * N + gx]);
      if (amp <= threshold) bm.set(px, py);
    }
  }

  const lines = bm.toLines();
  sealCache.set(key, lines);
  return lines;
}

export function sealForDrill(drillId: DrillId, cols = 8, rows = 4): readonly string[] {
  const [n, m] = DRILL_SEAL_MODES[drillId] ?? [2, 1];
  return renderSeal(n, m, cols, rows);
}

export function drawSeal(
  canvas: Canvas,
  x: number,
  y: number,
  lines: readonly string[],
  color: number,
): void {
  for (let row = 0; row < lines.length; row++) {
    canvas.text(x, y + row, lines[row], { fg: color });
  }
}

/* --------------------- Connected Braille Display Numerals ---------------- */

/** Terminal rows that every display glyph fills edge to edge, all 12 Braille dot rows. */
export const BRAILLE_TEXT_HEIGHT = 3;
const SPACE_CELLS = 2;

/**
 * Bold display face, drawn one Braille dot per character. Each sheet sets its
 * glyphs side by side, one space apart. Stems and bars are three dots thick and
 * numerals are tabular (8 dots, 4 cells) so right-justified figures keep their columns.
 */
const GLYPH_SHEETS: readonly (readonly [glyphs: string, art: string])[] = [
  ['01234', `
    .######. ...###.. #######. #######. ###..###
    ######## ..####.. ######## ######## ###..###
    ######## .#####.. ######## ######## ###..###
    ###..### .#####.. .....### .....### ###..###
    ###..### ...###.. .....### .....### ###..###
    ###..### ...###.. .####### ..#####. ########
    ###..### ...###.. #######. ..#####. ########
    ###..### ...###.. ###..... .....### ########
    ###..### ...###.. ###..... .....### .....###
    ######## .####### ######## ######## .....###
    ######## .####### ######## ######## .....###
    .######. .####### ######## #######. .....###`],
  ['56789', `
    ######## .####### ######## .######. .######.
    ######## ######## ######## ######## ########
    ######## ######## ######## ######## ########
    ###..... ###..... .....### ###..### ###..###
    ###..... ###..... ....#### ###..### ###..###
    #######. #######. ....###. .######. ########
    ######## ######## ...####. .######. .#######
    .....### ###..### ...###.. ###..### .....###
    .....### ###..### ..####.. ###..### .....###
    ######## ######## ..###... ######## ########
    ######## ######## ..###... ######## ########
    #######. .######. ..###... .######. #######.`],
  ['+−×÷=', `
    ........ ........ ........ ........ ........
    ........ ........ ........ ..###... ........
    ..###... ........ ##...##. ..###... #######.
    ..###... ........ ###.###. ........ #######.
    #######. #######. .#####.. #######. #######.
    #######. #######. ..###... #######. ........
    #######. #######. .#####.. #######. ........
    ..###... ........ ###.###. ........ #######.
    ..###... ........ ##...##. ..###... #######.
    ........ ........ ........ ..###... #######.
    ........ ........ ........ ........ ........
    ........ ........ ........ ........ ........`],
  ['?/%()', `
    .######. .....### ###...## ..## ##..
    ######## .....### ###..### .### ###.
    ###..### ....###. ###..### .### ###.
    .....### ....###. ....###. ###. .###
    ....#### ...###.. ...####. ###. .###
    ...####. ...###.. ...###.. ###. .###
    ...###.. ..###... ..###... ###. .###
    ...###.. ..###... .####... ###. .###
    ........ .###.... .###.... ###. .###
    ...###.. .###.... ###..### .### ###.
    ...###.. ###..... ###..### .### ###.
    ...###.. ###..... ##...### ..## ##..`],
  ['.,:', `
    .... .... ....
    .... .... ....
    .... .... ###.
    .... .... ###.
    .... .... ###.
    .... .... ....
    .... .... ....
    .... .... ###.
    .... .... ###.
    ###. ###. ###.
    ###. ###. ....
    ###. ##.. ....`],
  ['AJQK', `
    ..####.. .....### .######. ###..###
    .######. .....### ######## ###..###
    ######## .....### ######## ###.####
    ###..### .....### ###..### #######.
    ###..### .....### ###..### ######..
    ###..### .....### ###..### #####...
    ######## .....### ###..### #####...
    ######## ###..### ###..### ######..
    ######## ###..### ###.#### #######.
    ###..### ######## ######## ###.####
    ###..### ######## ######## ###..###
    ###..### .######. .####### ###..###`],
  ['▲▼◆●', `
    ......##...... ############## ......##...... ..........
    ......##...... ############## .....####..... ...####...
    .....####..... .############. ....######.... .########.
    ....######.... .############. ...########... .########.
    ....######.... ..##########.. ..##########.. ##########
    ...########... ...########... .############. ##########
    ...########... ...########... .############. ##########
    ..##########.. ....######.... ..##########.. ##########
    .############. ....######.... ...########... .########.
    .############. .....####..... ....######.... .########.
    ############## ......##...... .....####..... ...####...
    ############## ......##...... ......##...... ..........`],
];

const DOT_MATRIX = new Map<string, readonly string[]>();
for (const [glyphs, art] of GLYPH_SHEETS) {
  const rows = art.trim().split('\n').map((row) => row.trim().split(' '));
  [...glyphs].forEach((ch, i) => DOT_MATRIX.set(ch, rows.map((row) => row[i])));
}
// Lookalikes share one drawing, so no spelling of a minus or a neutral dot can shrink to body text.
for (const [alias, ch] of [['-', '−'], ['·', '●'], ['•', '●']]) DOT_MATRIX.set(alias, DOT_MATRIX.get(ch)!);

const glyphCells = (ch: string): number => (DOT_MATRIX.get(ch)?.[0].length ?? 0) / 2;

export function canRenderBrailleText(text: string): boolean {
  return text.length > 0 && [...text].every((ch) => ch === ' ' || DOT_MATRIX.has(ch));
}

export function brailleTextWidth(text: string): number {
  let w = 0;
  for (const ch of text) w += DOT_MATRIX.has(ch) ? glyphCells(ch) + 1 : SPACE_CELLS;
  return Math.max(0, w - 1);
}

function rgbLuma(color: number): number {
  return 0.299 * ((color >> 16) & 255) + 0.587 * ((color >> 8) & 255) + 0.114 * (color & 255);
}

/**
 * Draw bold 3-row Connected Braille numerals, operators, card ranks, or symbols.
 * Weight comes from the glyph geometry, BOLD, and pure black ink on light surfaces.
 * The canvas background is never touched: a wash behind each cell reads as grey
 * patches on white. Returns the width drawn.
 */
export function drawBrailleText(canvas: Canvas, x: number, y: number, text: string, color: number): number {
  let col = x;
  const darkInk = rgbLuma(color) < 90;
  for (const ch of text) {
    const glyph = DOT_MATRIX.get(ch);
    if (!glyph) {
      col += SPACE_CELLS;
      continue;
    }
    const bm = new BrailleBitmap(glyphCells(ch), BRAILLE_TEXT_HEIGHT);
    glyph.forEach((dots, gy) => [...dots].forEach((dot, gx) => { if (dot === '#') bm.set(gx, gy); }));
    for (let row = 0; row < bm.rows; row++) {
      for (let c = 0; c < bm.cols; c++) {
        const bits = bm.bits[row * bm.cols + c];
        const cx = col + c;
        const cy = y + row;
        if (!bits || !canvas.inBounds(cx, cy)) continue;
        const i = cy * canvas.width + cx;
        canvas.chars[i] = brailleChar(bits);
        canvas.fg[i] = darkInk && rgbLuma(canvas.bg[i]) > 180 ? 0x000000 : color;
        canvas.attr[i] = BOLD;
      }
    }
    col += bm.cols + 1;
  }
  return Math.max(0, col - x - 1);
}

/** Right-justify display text so its last glyph ends just before column `right`. */
export function drawBrailleRight(canvas: Canvas, right: number, y: number, text: string, color: number): void {
  drawBrailleText(canvas, right - brailleTextWidth(text), y, text, color);
}

/** Five-row numerals for the Preview Studio's round-dot comparison only. */
const ROUND_DOTS: Record<string, readonly string[]> = {
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['###', '..#', '###', '#..', '###'],
  '9': ['###', '#.#', '###', '..#', '###'],
};

export function drawDotMatrixText(
  canvas: Canvas,
  x: number,
  y: number,
  text: string,
  palette: Palette,
  mode: 'matrix' | 'clean' | 'braille' = 'braille',
  color = palette.ink,
): number {
  if (mode === 'braille') return drawBrailleText(canvas, x, y, text, color);
  let col = x;
  const unlitFg = mix(palette.bg, palette.line, 0.85);
  for (const ch of text) {
    const glyph = ROUND_DOTS[ch];
    if (!glyph) {
      col += 3;
      continue;
    }
    glyph.forEach((row, dy) => [...row].forEach((dot, dx) => {
      if (dot === '#') canvas.set(col + dx * 2, y + dy, '●', { fg: color });
      else if (mode === 'matrix') canvas.set(col + dx * 2, y + dy, '·', { fg: unlitFg });
    }));
    col += glyph[0].length * 2 + 1;
  }
  return Math.max(0, col - x - 2);
}

/** Kept as thin alias for backwards compatibility in tests/imports. */
export function drawHalfBlockText(canvas: Canvas, x: number, y: number, text: string, color: number): number {
  return drawBrailleText(canvas, x, y, text, color);
}

/* ----------------------------- Breath Pacers ----------------------------- */

export interface BreathVisualState {
  /** 0 (exhaled) .. 1 (full inhale / press). */
  level: number;
  stage: 'inhale' | 'inhale-2' | 'release' | 'rest' | 'prepare' | 'squeeze' | 'let-go';
  /** 0..1 progress within the current stage (for smooth continuous second-sniff growth). */
  stageProgress?: number;
  guided: boolean;
}

/**
 * 60 FPS Sub-Cell Anti-Aliased Mirrored Sand Banks (Astra's design, upgraded
 * with continuous Gaussian density splatting into `.·•○`).
 *
 * As `level` sweeps smoothly at 60 fps, each cell brightens `.` → `·` → `•` → `○`
 * and fades gently behind the moving wave crest — zero discrete 1-cell stepping!
 * During Carry (`!guided`), every cue vanishes completely into silence.
 */
export function drawBreathBanks(
  canvas: Canvas,
  cx: number,
  cy: number,
  state: BreathVisualState,
  palette: Palette,
  span = 44,
): void {
  if (!state.guided) return; // Total disappearance in carry mode.

  const halfSpan = Math.max(8, Math.floor(span / 2));

  if (state.stage === 'squeeze' || state.stage === 'let-go') {
    const gap = Math.max(0.4, (1 - state.level) * 6.5);
    const barW = 3.2;
    for (let dx = -halfSpan; dx <= halfSpan; dx++) {
      const distFromBar = Math.abs(Math.abs(dx) - (gap + barW * 0.5));
      const v = Math.exp(-Math.pow(distFromBar / 1.45, 2));
      if (v < 0.14) continue;
      const fg = state.stage === 'squeeze'
        ? mix(palette.bg, palette.accent, 0.28 + 0.72 * v)
        : mix(palette.bg, palette.muted, 0.25 + 0.65 * v);
      const ch = v >= 0.76 ? '━' : v >= 0.45 ? '─' : '·';
      canvas.set(cx + dx, cy, ch, { fg, attr: v >= 0.76 && state.stage === 'squeeze' ? BOLD : 0 });
    }
    return;
  }

  const level = Math.max(0, Math.min(1, state.level));
  // Smooth ease-in-out curve for organic lung expansion; second sniff grows continuously via stageProgress.
  const eased = level * level * (3 - 2 * level);
  const maxTravel = Math.min(halfSpan - 4, 15);
  const sniffT = state.stage === 'inhale-2' ? Math.max(0, Math.min(1, state.stageProgress ?? 1)) : 0;
  const peakPos = 1.6 + eased * maxTravel;
  const secondRidgePos = peakPos + 2.4 * (sniffT * sniffT * (3 - 2 * sniffT));
  const tailOffset = 2.6;
  const peakColor = state.stage === 'inhale-2' ? palette.accent : palette.grain;

  for (let dx = -halfSpan; dx <= halfSpan; dx++) {
    const adx = Math.abs(dx);
    const dLead = adx - peakPos;
    const sigma = dLead > 0 ? 2.35 : 1.15;
    let intensity = Math.exp(-(dLead * dLead) / (2 * sigma * sigma));
    if (sniffT > 0.02) {
      const dSniff = adx - secondRidgePos;
      intensity = Math.max(intensity, (0.62 * sniffT) * Math.exp(-(dSniff * dSniff) / (2 * 1.45 * 1.45)));
    }
    const dTrail = adx - (peakPos + tailOffset);
    intensity = Math.max(intensity, 0.44 * Math.exp(-(dTrail * dTrail) / (2 * 1.9 * 1.9)));

    if (intensity < 0.12) continue;

    let ch = '.';
    let fg = mix(palette.bg, palette.grain, 0.24 + 0.30 * intensity);
    let attr = 0;
    if (intensity >= 0.78) {
      ch = '•';
      fg = mix(palette.grain, peakColor, 0.45 + 0.55 * ((intensity - 0.78) / 0.22));
      attr = BOLD;
    } else if (intensity >= 0.46) {
      ch = '•';
      fg = mix(palette.bg, peakColor, 0.62 + 0.32 * ((intensity - 0.46) / 0.32));
    } else if (intensity >= 0.24) {
      ch = '·';
      fg = mix(palette.bg, palette.grain, 0.40 + 0.26 * ((intensity - 0.24) / 0.22));
    }
    canvas.set(cx + dx, cy, ch, { fg, attr });
  }
}

/** Optional aperture ring pacer (kept for reference/tests). */
export function drawBreathAperture(
  canvas: Canvas,
  cx: number,
  cy: number,
  state: BreathVisualState,
  palette: Palette,
): void {
  if (!state.guided) return;
  if (state.stage === 'squeeze' || state.stage === 'let-go') {
    drawBreathBanks(canvas, cx, cy, state, palette);
    return;
  }
  const level = Math.max(0, Math.min(1, state.level));
  const rx = 2.6 + level * 6.4;
  const ry = 1.1 + level * 2.5;
  const points = Math.max(14, Math.round(16 + level * 14));
  const glyph = state.stage === 'release' ? '·' : level > 0.55 ? '•' : '·';
  const fg = mix(palette.grain, palette.accent, 0.3 + 0.55 * level);
  for (let i = 0; i < points; i++) {
    const angle = (i / points) * Math.PI * 2;
    canvas.set(Math.round(cx + Math.cos(angle) * rx), Math.round(cy + Math.sin(angle) * ry), glyph, { fg });
  }
}

/* --------------------- Weight-Only Range-Frame Dumbbell ------------------ */

/**
 * Tufte range-frame reaction dumbbell with `booktabs` rules and weight-only encoding:
 * - Zero dotted background track (negative space encodes where no measurement lies)
 * - Heavy `━` link when faster (after < before), light `─` when slower, `◎` on tie
 * - Exact `[min, max]` range-frame endpoints printed once below the track
 * - Optional `rangeOverride` scales single-session Finish charts against recent history
 */
export function drawUpgradedDumbbell(
  canvas: Canvas,
  area: Rect,
  rows: readonly DumbbellRow[],
  palette: Palette,
  rangeOverride?: readonly [minMs: number, maxMs: number],
): number {
  if (!rows.length || area.w < 42) return 0;
  const labelW = Math.min(10, Math.max(...rows.map((r) => textWidth(r.label))) + 1);
  const numColsW = 22;
  const trackX = area.x + labelW + 2;
  const trackW = Math.max(10, area.w - labelW - numColsW - 4);
  const values = rows.flatMap((r) => [r.beforeMs, r.afterMs]);
  const rawLo = Math.min(...values);
  const rawHi = Math.max(...values);
  const lo = rangeOverride ? Math.min(rangeOverride[0], rawLo) : rawLo;
  const hi = rangeOverride ? Math.max(rangeOverride[1], rawHi) : rawHi;
  const span = Math.max(1, hi - lo);
  const at = (ms: number) => hi === lo
    ? trackX + Math.floor((trackW - 1) / 2)
    : trackX + Math.round(((ms - lo) / span) * (trackW - 1));

  let y = area.y;
  canvas.text(area.x, y, 'DATE', { fg: palette.dim });
  if (trackW >= 18) canvas.text(trackX, y, '○ before   ● after', { fg: palette.dim });
  else if (trackW >= 10) canvas.text(trackX, y, 'faster ←', { fg: palette.dim });
  const numX = trackX + trackW + 2;
  canvas.text(numX, y, 'BEFORE  AFTER   Δ ms', { fg: palette.dim });
  y++;

  const needMidrule = area.h >= rows.length + 3;
  const needBottomRule = area.h >= rows.length + 4;
  if (needMidrule) {
    canvas.hline(area.x, y, area.w, { fg: palette.chartLink }, '─');
    y++;
  }

  const reserveBottom = needBottomRule ? 2 : 1;
  for (const row of rows) {
    if (y >= area.y + area.h - reserveBottom) break;
    canvas.text(area.x, y, truncate(row.label, labelW), { fg: row.sample ? palette.dim : palette.body });
    const b = at(row.beforeMs);
    const a = at(row.afterMs);
    const delta = Math.round(row.afterMs - row.beforeMs);
    const faster = delta < 0;
    const linkCh = faster ? '━' : '─';
    const linkFg = row.sample ? palette.chartLink : faster ? palette.body : palette.chartLink;
    for (let x = Math.min(a, b) + 1; x < Math.max(a, b); x++) {
      canvas.set(x, y, linkCh, { fg: linkFg });
    }
    if (a === b) {
      canvas.set(a, y, '◎', { fg: row.sample ? palette.dim : palette.accent, attr: BOLD });
    } else {
      canvas.set(b, y, '○', { fg: palette.chartBefore });
      canvas.set(a, y, '●', { fg: row.sample ? palette.dim : faster ? palette.accent : palette.chartAfter, attr: BOLD });
    }
    const bStr = String(Math.round(row.beforeMs)).padStart(6);
    const aStr = String(Math.round(row.afterMs)).padStart(7);
    const dStr = (delta < 0 ? `−${Math.abs(delta)}` : delta > 0 ? `+${delta}` : '0').padStart(7);
    canvas.text(numX, y, bStr, { fg: palette.muted });
    canvas.text(numX + 6, y, aStr, { fg: palette.ink, attr: BOLD });
    canvas.text(numX + 13, y, dStr, {
      fg: row.sample ? palette.dim : faster ? palette.ink : palette.muted,
      attr: faster ? BOLD : 0,
    });
    y++;
  }

  if (needBottomRule && y < area.y + area.h - 1) {
    canvas.hline(area.x, y, area.w, { fg: palette.chartLink }, '━');
    y++;
  }
  if (y < area.y + area.h) {
    const loLabel = `${Math.round(lo)}`;
    const hiLabel = `${Math.round(hi)} ms`;
    if (hi === lo) {
      canvas.center(trackX, trackW, y, hiLabel, { fg: palette.dim });
    } else {
      canvas.text(trackX, y, loLabel, { fg: palette.dim });
      canvas.text(trackX + trackW - textWidth(hiLabel), y, hiLabel, { fg: palette.dim });
    }
    y++;
  }
  return y - area.y;
}

const SPARK_BLOCKS = '▁▂▃▄▅▆▇█';

/** Compact word-sized block sparkline (oldest -> newest) with exact min-max range. */
export function drawSparklineTrend(
  canvas: Canvas,
  x: number,
  y: number,
  w: number,
  values: readonly number[],
  palette: Palette,
  label = 'After trend',
): number {
  if (values.length < 2 || w < 24) return 0;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = Math.max(1, hi - lo);
  const rangeStr = `${Math.round(lo)}–${Math.round(hi)} ms`;
  let cur = canvas.text(x, y, label, { fg: palette.dim }) + 2;
  const maxBars = Math.min(values.length, Math.max(2, Math.floor((x + w - cur - textWidth(rangeStr) - 2) / 2)));
  const slice = values.slice(-maxBars);
  slice.forEach((v, i) => {
    const idx = hi === lo ? 3 : Math.min(7, Math.max(0, Math.round(((v - lo) / span) * 7)));
    canvas.set(cur, y, SPARK_BLOCKS[idx], { fg: i === slice.length - 1 ? palette.accent : palette.body });
    cur += 2;
  });
  canvas.text(cur + 1, y, rangeStr, { fg: palette.muted });
  return 1;
}

/* --------------------- Session Keepsake / Receipt ------------------------ */

export interface ReceiptInput {
  completedAtLabel: string;
  /** Only non-early-exit completed drills count toward the ladder rung. */
  drillIds: readonly DrillId[];
  /** Optional partial/skipped drills (shown in label, never awarded a ladder rung). */
  partialIds?: readonly DrillId[];
  totalSec: number;
  beforeMs?: number | null;
  afterMs?: number | null;
  readinessBefore?: number | null;
  readinessAfter?: number | null;
  includeMetrics?: boolean;
  wordmarkCase?: 'caps' | 'lower';
}

export function buildCompactReceiptLines(input: ReceiptInput): string[] {
  const count = input.drillIds.length;
  const preset = ladderPresetForCount(count);
  const mode = preset !== null ? CHLADNI_MODES[preset] : null;
  const seal = mode
    ? renderSeal(mode[0], mode[1], 8, 4)
    : ['⠀⣠⠤⠤⠤⣄⠀', '⢸⠁⠀⠀⠈⡇', '⢸⡀⠀⠀⢀⡇', '⠀⠙⠒⠒⠒⠋⠀']; // Honest open rim for 0 completed drills!
  const roman = preset !== null ? LADDER_ROMAN[preset] : null;
  const formatList = (ids: readonly DrillId[]) => ids
    .map((id) => SHORT_NAMES[id].replace(/^Nº \d+:\s*/u, ''))
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase());
  const doneNames = formatList(input.drillIds);
  const partialNames = formatList(input.partialIds ?? []);
  const brand = input.wordmarkCase === 'lower' ? 'brimmeline' : 'BRIMMELINE';
  const line1 = `${brand} · ${input.completedAtLabel}`;
  const line2 = doneNames.length
    ? (partialNames.length ? `${doneNames.join(' · ')} (+${partialNames.length} partial)` : doneNames.join(' · '))
    : (partialNames.length ? `${partialNames.join(' · ')} (partial)` : 'No completed exercises');
  const line3 = mode && roman
    ? `${secondsLabel(input.totalSec)} · Plate ${roman} (${mode[0]},${mode[1]})`
    : `${secondsLabel(input.totalSec)} · Partial`;
  const parts: string[] = [];
  if (input.includeMetrics) {
    if (input.beforeMs != null && input.afterMs != null) {
      parts.push(`${Math.round(input.beforeMs)} → ${Math.round(input.afterMs)} ms`);
    }
    if (input.readinessBefore != null && input.readinessAfter != null) {
      parts.push(`ready ${input.readinessBefore} → ${input.readinessAfter}`);
    } else if (input.readinessAfter != null) {
      parts.push(`ready ${input.readinessAfter}/5`);
    }
  }
  const line4 = parts.join(' · ');
  const right = [line1, line2, line3, line4];
  return seal.map((s, idx) => (right[idx] ? `  ${s}   ${right[idx]}` : `  ${s}`));
}

export function renderLargePrint(
  input: ReceiptInput,
  palette: Palette,
  style: PlateStyle,
  color: boolean,
): string {
  const count = input.drillIds.length;
  const preset = ladderPresetForCount(count);
  const sim = new PlateSim({ seed: seedForSequence(input.drillIds) });
  if (preset !== null) sim.setPreset(preset);
  else sim.scatter();
  sim.settleNow();

  const cols = 48;
  const rows = 22;
  const canvas = new Canvas(cols, rows, palette.bg, palette.ink);
  const brand = input.wordmarkCase === 'lower' ? 'brimmeline' : 'BRIMMELINE';
  canvas.center(0, cols, 0, brand, { fg: palette.accent, attr: BOLD });
  drawStyledPlate(canvas, sim, 2, 2, cols - 4, rows - 6, palette, style);
  const mode = preset !== null ? CHLADNI_MODES[preset] : null;
  const roman = preset !== null ? LADDER_ROMAN[preset] : 'SCATTER';
  const modeText = mode ? `PLATE ${roman}  (${mode[0]},${mode[1]})` : 'SCATTER';
  canvas.center(0, cols, rows - 3, input.completedAtLabel.toUpperCase(), { fg: palette.muted });
  canvas.center(0, cols, rows - 2, modeText, { fg: palette.ink, attr: BOLD });
  canvas.center(0, cols, rows - 1, `${count} exercise${count === 1 ? '' : 's'} · ${secondsLabel(input.totalSec)}`, { fg: palette.dim });
  return canvasToString(canvas, color);
}
