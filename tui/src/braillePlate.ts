/**
 * A live circular Chladni plate drawn with Unicode Braille (U+2800..U+28FF).
 *
 * Each terminal cell holds a 2×4 grid of dots. The web plate's camera projects
 * the circular surface into that dot raster. Sand grains drift down the
 * gradient of |J_n(kr)·cos(nθ)|² — the exact standing-wave field the web app
 * builds in app/src/core/chladniModes.ts — with the same viscous velocity
 * blending as its Canvas 2D renderer. After each excitation the drive anneals
 * so the sand settles in SETTLE_MS, then the simulation sleeps: advance()
 * becomes a no-op and the caller stops scheduling frames (0% CPU).
 */
import {
  buildModeFieldForPair, CHLADNI_M_RANGE, CHLADNI_MODES, CHLADNI_N_RANGE, type ModeField,
} from '../../app/src/core/chladniModes.ts';
import { mix, type Canvas } from './ansi.ts';
import type { Palette } from './theme.ts';

export const PLATE_PARTICLES = 3_200;
export const SETTLE_MS = 2_500;
export const PLATE_STEP_MS = 1_000 / 60;
const FIELD_GRID = 129;
const DEFAULT_PACE = 1.6;

/* ----------------------------- Braille raster ----------------------------- */

/** BRAILLE_BITS[row][col] is the bit for the dot at (col, row) inside one cell. */
export const BRAILLE_BITS = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
] as const;

export const BRAILLE_BASE = 0x2800;

export function brailleChar(bits: number): string {
  return String.fromCharCode(BRAILLE_BASE + (bits & 0xff));
}

/** A dot bitmap backed by braille cells, with per-cell hit counts for density shading. */
export class BrailleBitmap {
  readonly cols: number;
  readonly rows: number;
  readonly width: number;
  readonly height: number;
  readonly bits: Uint8Array;
  readonly counts: Uint16Array;

  constructor(cols: number, rows: number) {
    this.cols = Math.max(0, Math.floor(cols));
    this.rows = Math.max(0, Math.floor(rows));
    this.width = this.cols * 2;
    this.height = this.rows * 4;
    this.bits = new Uint8Array(this.cols * this.rows);
    this.counts = new Uint16Array(this.cols * this.rows);
  }

  set(px: number, py: number): void {
    const x = Math.floor(px);
    const y = Math.floor(py);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const cell = (y >> 2) * this.cols + (x >> 1);
    this.bits[cell] |= BRAILLE_BITS[y & 3][x & 1];
    if (this.counts[cell] < 0xffff) this.counts[cell]++;
  }

  has(px: number, py: number): boolean {
    const x = Math.floor(px);
    const y = Math.floor(py);
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
    return (this.bits[(y >> 2) * this.cols + (x >> 1)] & BRAILLE_BITS[y & 3][x & 1]) !== 0;
  }

  /** Anti-gap line in dot space. */
  line(x0: number, y0: number, x1: number, y1: number): void {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= steps; i++) this.set(x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps);
  }

  /** Ring of the given radius and thickness (in dots), centred at (cx, cy). */
  ring(cx: number, cy: number, radius: number, thickness = 1, dotted = 1): void {
    const inner = Math.max(0, radius - thickness / 2);
    const outer = radius + thickness / 2;
    const x0 = Math.max(0, Math.floor(cx - outer - 1));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + outer + 1));
    const y0 = Math.max(0, Math.floor(cy - outer - 1));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + outer + 1));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d < inner || d > outer) continue;
        if (dotted > 1) {
          const angle = Math.atan2(y + 0.5 - cy, x + 0.5 - cx);
          if (Math.floor((angle + Math.PI) * radius / 1.5) % dotted !== 0) continue;
        }
        this.set(x, y);
      }
    }
  }

  charAt(col: number, row: number): string {
    return brailleChar(this.bits[row * this.cols + col]);
  }

  toLines(): string[] {
    const lines: string[] = [];
    for (let row = 0; row < this.rows; row++) {
      let line = '';
      for (let col = 0; col < this.cols; col++) line += this.charAt(col, row);
      lines.push(line);
    }
    return lines;
  }

  /** Paint set cells onto a canvas with a fixed colour (background untouched). */
  paint(canvas: Canvas, x: number, y: number, color: number): void {
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        const bits = this.bits[row * this.cols + col];
        if (!bits) continue;
        const cx = x + col;
        const cy = y + row;
        if (!canvas.inBounds(cx, cy)) continue;
        const i = cy * canvas.width + cx;
        canvas.chars[i] = brailleChar(bits);
        canvas.fg[i] = color;
        canvas.attr[i] = 0;
      }
    }
  }
}

/* ------------------------------- Simulation ------------------------------- */

export type PlateMode =
  | { kind: 'scatter' }
  | { kind: 'mode'; n: number; m: number; preset: number | null };

export interface PlateOptions {
  count?: number;
  seed?: number;
  /** Multiplier on the per-step grain speed. */
  pace?: number;
  settleMs?: number;
}

const clamp = (value: number, [lo, hi]: readonly [number, number]) => Math.max(lo, Math.min(hi, Math.round(value)));

function presetIndex(n: number, m: number): number | null {
  const index = CHLADNI_MODES.findIndex(([pn, pm]) => pn === n && pm === m);
  return index >= 0 ? index : null;
}

function bilinear(values: Float32Array, offset: number, stride: number, fx: number, fy: number): number {
  const top = values[offset] + (values[offset + 1] - values[offset]) * fx;
  const bottom = values[offset + stride] + (values[offset + stride + 1] - values[offset + stride]) * fx;
  return top + (bottom - top) * fy;
}

export class PlateSim {
  readonly count: number;
  /** Interleaved x, y in plate units (unit disc). */
  readonly pos: Float32Array;
  readonly vel: Float32Array;
  readonly settleMs: number;
  readonly pace: number;
  mode: PlateMode = { kind: 'scatter' };
  field: ModeField | null = null;
  /** Simulated ms since the last excitation. */
  age = 0;
  settled = false;
  /** Total physics steps taken — handy for asserting the sleep contract. */
  steps = 0;
  private seed: number;
  private carry = 0;
  private pendingKick = 0;
  private lastPair: [number, number] = [CHLADNI_MODES[0][0], CHLADNI_MODES[0][1]];

  constructor({ count = PLATE_PARTICLES, seed = 0x2545f491, pace = DEFAULT_PACE, settleMs = SETTLE_MS }: PlateOptions = {}) {
    this.count = Math.max(0, Math.floor(count));
    this.pos = new Float32Array(this.count * 2);
    this.vel = new Float32Array(this.count * 2);
    this.seed = (seed >>> 0) || 1;
    this.pace = pace;
    this.settleMs = settleMs;
    this.scatterGrains();
    this.scatter();
  }

  /** xorshift32 — deterministic for a given seed. */
  random(): number {
    let s = this.seed;
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    this.seed = s >>> 0;
    return this.seed / 4294967296;
  }

  get pair(): readonly [number, number] {
    return this.lastPair;
  }

  private wake(): void {
    this.age = 0;
    this.carry = 0;
    this.settled = false;
  }

  private scatterGrains(): void {
    for (let i = 0; i < this.count; i++) {
      const radius = Math.sqrt(this.random());
      const angle = this.random() * 2 * Math.PI;
      this.pos[2 * i] = radius * Math.cos(angle);
      this.pos[2 * i + 1] = radius * Math.sin(angle);
    }
    this.vel.fill(0);
  }

  /** Stop driving the plate and throw the sand back into a uniform layer. */
  scatter(): void {
    this.mode = { kind: 'scatter' };
    this.field = null;
    this.scatterGrains();
    this.wake();
  }

  setPreset(index: number): void {
    const pair = CHLADNI_MODES[Math.max(0, Math.min(CHLADNI_MODES.length - 1, Math.floor(index)))];
    this.setPair(pair[0], pair[1]);
  }

  setPair(n: number, m: number): void {
    const nn = clamp(n, CHLADNI_N_RANGE);
    const mm = clamp(m, CHLADNI_M_RANGE);
    this.lastPair = [nn, mm];
    this.mode = { kind: 'mode', n: nn, m: mm, preset: presetIndex(nn, mm) };
    this.field = buildModeFieldForPair(nn, mm, FIELD_GRID);
    this.wake();
  }

  stepN(delta: number): void {
    this.setPair(this.lastPair[0] + delta, this.lastPair[1]);
  }

  stepM(delta: number): void {
    this.setPair(this.lastPair[0], this.lastPair[1] + delta);
  }

  /** Cycle presets 0..4 then Scatter. */
  cycle(delta: number): void {
    const slots = CHLADNI_MODES.length + 1;
    const current = this.mode.kind === 'scatter' ? CHLADNI_MODES.length : (this.mode.preset ?? -1);
    const next = ((current < 0 ? (delta > 0 ? -1 : 0) : current) + delta + slots) % slots;
    if (next === CHLADNI_MODES.length) this.scatter();
    else this.setPreset(next);
  }

  /** A sharp tap on the plate: grains jump, then re-settle. */
  kick(amount = 1): void {
    this.pendingKick = Math.max(this.pendingKick, amount);
    this.wake();
  }

  /** Advance by real elapsed ms. Returns true when grains moved (a redraw is due). */
  advance(ms: number): boolean {
    if (this.settled || !(ms > 0)) return false;
    this.carry += Math.min(ms, 250);
    let moved = false;
    while (this.carry >= PLATE_STEP_MS && !this.settled) {
      this.carry -= PLATE_STEP_MS;
      this.step();
      moved = true;
    }
    return moved;
  }

  /** Run the simulation to rest (used by --plate-demo and tests). */
  settleNow(): number {
    let simulated = 0;
    while (!this.settled) {
      this.advance(PLATE_STEP_MS);
      simulated += PLATE_STEP_MS;
    }
    return simulated;
  }

  /** Field amplitude |a| ∈ [0, 1] at a plate point (0 means a nodal line). */
  amplitudeAt(x: number, y: number): number {
    const field = this.field;
    if (!field) return 1;
    const size = field.gridSize;
    const scale = (size - 1) / 2;
    const gx = Math.max(0, Math.min(size - 1, (x + 1) * scale));
    const gy = Math.max(0, Math.min(size - 1, (y + 1) * scale));
    const column = Math.min(size - 2, gx | 0);
    const row = Math.min(size - 2, gy | 0);
    return Math.abs(bilinear(field.a, row * size + column, size, gx - column, gy - row));
  }

  /** Share of grains lying within `threshold` of a nodal line. */
  nodalFraction(threshold = 0.2): number {
    if (!this.field || this.count === 0) return 0;
    let near = 0;
    for (let i = 0; i < this.count; i++) if (this.amplitudeAt(this.pos[2 * i], this.pos[2 * i + 1]) < threshold) near++;
    return near / this.count;
  }

  private step(): void {
    const field = this.field;
    const t = this.age / this.settleMs;
    // Anneal: full drive for most of the window, then glide to rest.
    const drive = t < 0.7 ? 1 : Math.max(0, (1 - t) / 0.3) ** 2;
    const pace = this.pace * drive;
    const kick = this.pendingKick;
    this.pendingKick = 0;
    const size = field?.gridSize ?? 0;
    const scale = (size - 1) / 2;
    const { pos, vel } = this;

    for (let i = 0; i < this.count; i++) {
      const ix = 2 * i;
      let x = pos[ix];
      let y = pos[ix + 1];
      let vx = vel[ix];
      let vy = vel[ix + 1];
      const noiseX = this.random() - 0.5;
      const noiseY = this.random() - 0.5;

      if (field) {
        const gx = Math.max(0, Math.min(size - 1, (x + 1) * scale));
        const gy = Math.max(0, Math.min(size - 1, (y + 1) * scale));
        const column = Math.min(size - 2, gx | 0);
        const row = Math.min(size - 2, gy | 0);
        const offset = row * size + column;
        const fx = gx - column;
        const fy = gy - row;
        const a = bilinear(field.a, offset, size, fx, fy);
        // ∇(a²/2) = a·∇a: grains slide down toward the nodal lines where a = 0.
        const ax = a * bilinear(field.ax, offset, size, fx, fy);
        const ay = a * bilinear(field.ay, offset, size, fx, fy);
        const amplitude = Math.abs(a);
        const speed = field.maxSpeed * Math.min(1, 3 * amplitude);
        const drift = -speed / (Math.sqrt(ax * ax + ay * ay) + 1e-9);
        const jitter = (0.012 * amplitude + 0.0024) * drive;
        vx = vx * 0.94 + 0.06 * (ax * drift + noiseX * jitter);
        vy = vy * 0.94 + 0.06 * (ay * drift + noiseY * jitter);
      } else {
        vx = vx * 0.96 + 0.04 * noiseX * 0.02 * drive;
        vy = vy * 0.96 + 0.04 * noiseY * 0.02 * drive;
      }
      if (kick > 0) {
        vx += (this.random() - 0.5) * kick * 0.06;
        vy += (this.random() - 0.5) * kick * 0.06;
      }
      x += vx * pace;
      y += vy * pace;
      const r2 = x * x + y * y;
      if (r2 > 1) {
        const radius = Math.sqrt(r2);
        const reflect = Math.max(0, 2 - radius) / radius;
        x *= reflect;
        y *= reflect;
        vx = -vx;
        vy = -vy;
      }
      pos[ix] = x;
      pos[ix + 1] = y;
      vel[ix] = vx;
      vel[ix + 1] = vy;
    }

    this.steps++;
    this.age += PLATE_STEP_MS;
    if (this.age >= this.settleMs) {
      this.settled = true;
      this.vel.fill(0);
    }
  }

  /** e.g. "J₂(kr)·cos 2θ  n=2 m=1" */
  describe(): string {
    if (this.mode.kind === 'scatter') return 'Scatter · undriven';
    const { n, m, preset } = this.mode;
    const sub = String(n).replace(/\d/gu, (d) => '₀₁₂₃₄₅₆₇₈₉'[Number(d)]);
    return `J${sub}(kr)·cos ${n}θ · n=${n} m=${m}${preset !== null ? ` · preset ${preset}` : ' · custom'}`;
  }

  /** Quiet instrument caption for launcher/finish, e.g. "MODE (2, 1)". */
  describeCompact(): string {
    if (this.mode.kind === 'scatter') return 'SCATTER';
    return `MODE (${this.mode.n}, ${this.mode.m})`;
  }
}

/* -------------------------------- Drawing -------------------------------- */

// Match the production web backdrop (plateRenderer.ts / ChladniBackdrop.tsx):
// mirrored horizontally, −34° azimuth, 52° tilt from overhead, perspective.
const THETA = -34 * Math.PI / 180;
const PHI = 52 * Math.PI / 180;
const COS_THETA = Math.cos(THETA);
const SIN_THETA = Math.sin(THETA);
const COS_PHI = Math.cos(PHI);
const SIN_PHI = Math.sin(PHI);
const FOCAL_LENGTH = 1900 / 835;
const TILT = SIN_PHI / FOCAL_LENGTH;
// Use the web camera, but a thinner plate so the terminal edge reads as a bevel, not a base.
export const PLATE_FACE_RADIUS = 0.985;
export const SAND_RADIUS = PLATE_FACE_RADIUS * 0.985;
const CHAMFER_DEPTH = -0.010;
export const PLATE_DEPTH = -0.024;

// Node TTY reports character dimensions, not pixels. A 1:2 cell gives square
// 2×4 dot spacing; a measured width/height can be supplied by other callers.
const DEFAULT_CELL_ASPECT = 0.5;

export interface PlateGeometry {
  cols: number;
  rows: number;
  /** Position of the plate's world origin and scales in Braille dots. */
  cx: number;
  cy: number;
  scaleX: number;
  scaleY: number;
}

function sectionBounds(radius: number, elevation: number) {
  const base = 1 - elevation * COS_PHI / FOCAL_LENGTH;
  return {
    halfWidth: radius / Math.sqrt(base * base - (TILT * radius) ** 2),
    top: -(radius * COS_PHI + elevation * SIN_PHI) / (base + TILT * radius),
    bottom: (radius * COS_PHI - elevation * SIN_PHI) / (base - TILT * radius),
  };
}

const sections = [sectionBounds(PLATE_FACE_RADIUS, 0), sectionBounds(1, CHAMFER_DEPTH), sectionBounds(1, PLATE_DEPTH)];
const halfWidth = Math.max(...sections.map((section) => section.halfWidth));
const top = Math.min(...sections.map((section) => section.top));
const bottom = Math.max(...sections.map((section) => section.bottom));

export function plateGeometry(cols: number, rows: number, cellAspect = DEFAULT_CELL_ASPECT): PlateGeometry {
  const width = cols * 2;
  const height = rows * 4;
  // Horizontal dots span cellWidth/2; vertical dots span cellHeight/4.
  const dotAspect = 2 * cellAspect;
  const scaleX = Math.max(0, Math.min((width - 2) / (2 * halfWidth), (height - 2) / ((bottom - top) * dotAspect)));
  const scaleY = scaleX * dotAspect;
  return { cols, rows, cx: width / 2, cy: (height - (top + bottom) * scaleY) / 2, scaleX, scaleY };
}

/** Project a plate point (u, v) at an elevation above the face, in plate units. */
export function projectPlate(g: PlateGeometry, u: number, v: number, elevation = 0): [number, number] {
  const x = u * COS_THETA - v * SIN_THETA;
  const y = u * SIN_THETA + v * COS_THETA;
  const perspective = 1 / (1 + (y * SIN_PHI - elevation * COS_PHI) / FOCAL_LENGTH);
  return [g.cx - g.scaleX * x * perspective, g.cy - g.scaleY * (y * COS_PHI + elevation * SIN_PHI) * perspective];
}

/** Inverse of projectPlate on a plane, in camera-aligned plate coordinates. */
export function cameraPoint(g: PlateGeometry, px: number, py: number, elevation = 0): [number, number] {
  const sy = (g.cy - py) / g.scaleY;
  const base = 1 - elevation * COS_PHI / FOCAL_LENGTH;
  const y = (sy * base - elevation * SIN_PHI) / (COS_PHI - sy * TILT);
  const x = (g.cx - px) / g.scaleX * (base + y * TILT);
  return [x, y];
}

/** Half the circle's horizontal span in dots at the given screen row. */
function sectionSpan(g: PlateGeometry, py: number, radius: number, elevation = 0): number {
  const [, y] = cameraPoint(g, g.cx, py, elevation);
  if (Math.abs(y) >= radius) return 0;
  return g.scaleX * Math.sqrt(radius * radius - y * y) / (1 + TILT * y - elevation * COS_PHI / FOCAL_LENGTH);
}

function traceRim(bitmap: BrailleBitmap, g: PlateGeometry, radius: number, elevation = 0): void {
  const segments = Math.ceil(3 * Math.PI * Math.max(g.scaleX, g.scaleY));
  let [x, y] = projectPlate(g, radius, 0, elevation);
  for (let i = 1; i <= segments; i++) {
    const angle = i * 2 * Math.PI / segments;
    const [nextX, nextY] = projectPlate(g, radius * Math.cos(angle), radius * Math.sin(angle), elevation);
    bitmap.line(x, y, nextX, nextY);
    x = nextX;
    y = nextY;
  }
}

export interface PlateSurface {
  geometry: PlateGeometry;
  rim: BrailleBitmap;
  lip: BrailleBitmap;
  shades: Uint8Array;
  marks: Uint8Array;
  /** Count the cell's sub-dots on the face (low four bits) and edge (high four). */
  coverage: Uint8Array;
  /** Number of cells whose face coverage > 0 (used to normalize density across viewports). */
  faceCells: number;
}

// Small bounded cache so multi-plate previews and resizes don't thrash surface geometry.
const surfaceCache = new Map<string, PlateSurface>();

export function getPlateSurface(cols: number, rows: number, cellAspect = DEFAULT_CELL_ASPECT): PlateSurface {
  const key = `${cols}x${rows}@${cellAspect}`;
  const cached = surfaceCache.get(key);
  if (cached) return cached;
  const geometry = plateGeometry(cols, rows, cellAspect);
  const rim = new BrailleBitmap(cols, rows);
  const lip = new BrailleBitmap(cols, rows);
  const shades = new Uint8Array(cols * rows);
  const marks = new Uint8Array(cols * rows);
  const coverage = new Uint8Array(cols * rows);
  let faceCells = 0;
  if (geometry.scaleX > 0) {
    traceRim(rim, geometry, PLATE_FACE_RADIUS);
    traceRim(lip, geometry, 1, PLATE_DEPTH);
    const face = Float64Array.from({ length: rim.height }, (_, y) => sectionSpan(geometry, y + 0.5, PLATE_FACE_RADIUS));
    const edge = Float64Array.from({ length: rim.height }, (_, y) => Math.max(
      sectionSpan(geometry, y + 0.5, 1, CHAMFER_DEPTH), sectionSpan(geometry, y + 0.5, 1, PLATE_DEPTH),
    ));
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const cell = row * cols + col;
        let faceDots = 0;
        let edgeDots = 0;
        for (let dy = 0; dy < 4; dy++) {
          const py = row * 4 + dy;
          for (let dx = 0; dx < 2; dx++) {
            const distance = Math.abs(col * 2 + dx + 0.5 - geometry.cx);
            if (distance < face[py]) {
              faceDots++;
              // The face occludes this part of the underside.
              lip.bits[cell] &= ~BRAILLE_BITS[dy][dx];
            } else if (distance < edge[py]) edgeDots++;
          }
        }
        if (faceDots) faceCells++;
        if (faceDots || rim.bits[cell] || lip.bits[cell]) {
          const [x, y] = cameraPoint(geometry, col * 2 + 1, row * 4 + 2);
          const radius = Math.hypot(x, y) / PLATE_FACE_RADIUS;
          // Alignment with a light above and to the left, in the plate plane.
          const alignment = (0.8 * x + 0.6 * y) / (radius * PLATE_FACE_RADIUS || 1);
          shades[cell] = Math.round(255 * steelShade(radius, alignment));
          if (faceDots === 8) marks[cell] = toolMark(geometry, x, y, radius, alignment);
        }
        coverage[cell] = faceDots | (edgeDots << 4);
      }
    }
  }
  const built: PlateSurface = { geometry, rim, lip, shades, marks, coverage, faceCells };
  if (surfaceCache.size >= 8) {
    const oldest = surfaceCache.keys().next().value;
    if (oldest !== undefined) surfaceCache.delete(oldest);
  }
  surfaceCache.set(key, built);
  return built;
}

export interface PlateRaster {
  geometry: PlateGeometry;
  grains: BrailleBitmap;
  rim: BrailleBitmap;
  lip: BrailleBitmap;
}

export function rasterizeGrains(sim: PlateSim, geometry: PlateGeometry): BrailleBitmap {
  const grains = new BrailleBitmap(geometry.cols, geometry.rows);
  // Both scatter and the settled nodal figure use the same physical face.
  if (geometry.scaleX > 0) {
    for (let i = 0; i < sim.count; i++) {
      const [x, y] = projectPlate(geometry, sim.pos[2 * i] * SAND_RADIUS, sim.pos[2 * i + 1] * SAND_RADIUS);
      grains.set(x, y);
    }
  }
  return grains;
}

export function rasterizePlate(sim: PlateSim, cols: number, rows: number, cellAspect = DEFAULT_CELL_ASPECT): PlateRaster {
  const { geometry, rim, lip } = getPlateSurface(cols, rows, cellAspect);
  return { geometry, rim, lip, grains: rasterizeGrains(sim, geometry) };
}

// A broad reflection with a narrow bright core, repeated more faintly on
// the opposite side of the turned face. Both fade out at the spindle.
function steelShade(radius: number, alignment: number): number {
  const axis = alignment * alignment;
  const reflection = (0.36 * axis ** 3 + 0.32 * axis ** 28) * (0.84 + 0.16 * alignment);
  const falloff = Math.sqrt(Math.min(1, radius));
  const recess = Math.max(0, 1 - Math.abs(radius - 0.955) / 0.045);
  return Math.min(1, 0.31 + falloff * (0.14 * alignment + reflection) - 0.15 * recess);
}

const MARKS = ' .,-/\\|';

function toolMark(g: PlateGeometry, x: number, y: number, radius: number, alignment: number): number {
  if (radius < 0.28 || radius > 0.94) return 0;
  // Only short arcs catch the light. Stagger their ends from cut to cut
  // so the engravings cannot form another closed ring around the sand.
  const cuts = Math.min(14, g.scaleX / 6);
  const band = (0.91 - radius) * cuts;
  const cut = Math.round(band);
  const limit = (alignment > 0 ? 0.66 : 0.83) + (cut % 3) * 0.045;
  if (Math.abs(alignment) < limit || Math.abs(band - cut) > 0.21) return 0;
  if (Math.abs(alignment) < limit + 0.07) return alignment > 0 ? 2 : 1;

  // Project each cut's tangent into character cells.
  const base = 1 + TILT * y;
  const dx = g.scaleX * (y * base + TILT * x * x) / 2;
  const dy = -g.scaleY * COS_PHI * x / 4;
  if (Math.abs(dy) < Math.abs(dx) / 2) return 3;
  if (Math.abs(dy) > 2 * Math.abs(dx)) return 6;
  return dx * dy < 0 ? 4 : 5;
}

// ANSI sets the foreground for the whole cell. Keep isolated grains distinct and
// soften packed cells so several dots read as fine sand rather than a solid stroke.
const DOT_COUNT = new Uint8Array(256);
for (let bits = 1; bits < DOT_COUNT.length; bits++) DOT_COUNT[bits] = DOT_COUNT[bits >> 1] + (bits & 1);

function grainInk(background: number, palette: Palette, bits: number): number {
  return mix(background, palette.grain, 0.76 - 0.034 * (DOT_COUNT[bits] - 1));
}

export function drawPlate(
  canvas: Canvas,
  sim: PlateSim,
  x: number,
  y: number,
  cols: number,
  rows: number,
  palette: Palette,
  cellAspect = DEFAULT_CELL_ASPECT,
  showToolMarks = true,
): PlateGeometry {
  const { geometry, rim, lip, shades, marks, coverage } = getPlateSurface(cols, rows, cellAspect);
  const grains = rasterizeGrains(sim, geometry);
  const night = palette.name === 'dark';
  const low = mix(palette.steelLo, night ? palette.bg : palette.rim, 0.12);
  const high = mix(palette.steelHi, night ? palette.rim : palette.bg, 0.22);
  const edge = mix(low, palette.rim, 0.14);
  const highlight = mix(palette.rim, palette.grain, 0.46);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const tx = x + col;
      const ty = y + row;
      if (!canvas.inBounds(tx, ty)) continue;
      const cell = row * cols + col;
      const i = ty * canvas.width + tx;
      const faceDots = coverage[cell] & 0xf;
      const edgeDots = coverage[cell] >> 4;
      const covered = faceDots + edgeDots;
      const light = shades[cell] / 255;
      if (covered) {
        const face = faceDots ? mix(low, high, light) : edge;
        const steel = edgeDots ? mix(face, edge, edgeDots / covered) : face;
        canvas.bg[i] = covered === 8 ? steel : mix(canvas.bg[i], steel, covered / 8);
      }
      const sandBits = grains.bits[cell];
      const rimBits = rim.bits[cell];
      const bits = sandBits | rimBits | lip.bits[cell];
      canvas.attr[i] = 0;
      if (!bits) {
        const mark = showToolMarks ? marks[cell] : 0;
        canvas.chars[i] = MARKS[mark];
        if (mark) canvas.fg[i] = mix(canvas.bg[i], palette.rim, mark > 2 ? 0.22 + 0.34 * light : 0.23);
        continue;
      }
      canvas.chars[i] = brailleChar(bits);
      canvas.fg[i] = sandBits
        ? grainInk(canvas.bg[i], palette, sandBits)
        : rimBits ? mix(palette.rim, highlight, light) : mix(edge, palette.rim, 0.28 + 0.38 * light);
    }
  }
  return geometry;
}
