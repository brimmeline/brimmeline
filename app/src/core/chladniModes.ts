/** Field and grain math shared by the web and terminal renderers. */
export const CHLADNI_MODES = [[2, 1], [3, 1], [4, 2], [6, 2], [8, 3]] as const;
export const CHLADNI_N_RANGE = [1, 12] as const;
export const CHLADNI_M_RANGE = [1, 5] as const;
export const SCATTER_MODE = -1;

export interface ModeField {
  gridSize: number;
  a: Float32Array;
  ax: Float32Array;
  ay: Float32Array;
  gradientScale: number;
  maxSpeed: number;
}

export function besselJ(n: number, x: number): number {
  const half = x / 2;
  let term = 1;
  for (let i = 1; i <= n; i++) term *= half / i;
  let sum = term;
  for (let i = 1; i <= 120; i++) {
    term *= -half * half / (i * (i + n));
    sum += term;
    if (i > Math.abs(x) && Math.abs(term) < 1e-12) break;
  }
  return sum;
}

const FIELD_CACHE_LIMIT = 24;
const fields = new Map<string, ModeField>();
const packedFields = new WeakMap<ModeField, Uint8Array>();
const customWaves = new Map<number, number>();
const M_COUNT = CHLADNI_M_RANGE[1] - CHLADNI_M_RANGE[0] + 1;

type ModePair = readonly [n: number, m: number];

export function modeIndexForPair(n: number, m: number): number {
  if (!Number.isInteger(n) || n < CHLADNI_N_RANGE[0] || n > CHLADNI_N_RANGE[1]
    || !Number.isInteger(m) || m < CHLADNI_M_RANGE[0] || m > CHLADNI_M_RANGE[1]) {
    throw new RangeError('Expected integer counts of 1–12 diameters and 1–5 rings.');
  }
  const preset = CHLADNI_MODES.findIndex(([diameters, rings]) => n === diameters && m === rings);
  // The renderers key textures and analytic grain seeds by mode index.
  return preset >= 0 ? preset : CHLADNI_MODES.length + (n - CHLADNI_N_RANGE[0]) * M_COUNT + m - CHLADNI_M_RANGE[0];
}

function modePair(index: number): ModePair | undefined {
  if (!Number.isInteger(index) || index < 0) return;
  if (index < CHLADNI_MODES.length) return CHLADNI_MODES[index];
  const offset = index - CHLADNI_MODES.length;
  const n = CHLADNI_N_RANGE[0] + Math.floor(offset / M_COUNT);
  const m = CHLADNI_M_RANGE[0] + offset % M_COUNT;
  if (n <= CHLADNI_N_RANGE[1] && modeIndexForPair(n, m) === index) return [n, m];
}

function waveNumber(index: number, n: number, m: number): number {
  if (index < CHLADNI_MODES.length) return (m + n / 2 + 0.25) * Math.PI;
  const cached = customWaves.get(index);
  if (cached !== undefined) return cached;

  // Put the rim between the mth and (m+1)th radial zeros. The asymptotic
  // preset formula can include extra rings at higher angular orders.
  let crossings = 0;
  let inner = 0;
  let previous = besselJ(n, 0.25);
  for (let x = 0.5; ; x += 0.25) {
    const value = besselJ(n, x);
    if (value * previous < 0) {
      crossings++;
      if (crossings === m) inner = x;
      if (crossings === m + 1) {
        const wave = (inner + x - 0.25) / 2;
        customWaves.set(index, wave);
        return wave;
      }
    }
    if (value !== 0) previous = value;
  }
}

export function buildModeField(modeIdx: number, gridSize = 256): ModeField {
  const pair = modePair(modeIdx);
  if (!pair) throw new RangeError('Expected a valid Chladni mode index.');
  return buildModeFieldForPair(...pair, gridSize);
}

export function buildModeFieldForPair(n: number, m: number, gridSize = 256): ModeField {
  const index = modeIndexForPair(n, m);
  if (!Number.isInteger(gridSize) || gridSize < 3) {
    throw new RangeError('Expected an integer grid size of at least 3.');
  }
  const key = `${index}/${gridSize}`;
  const cached = fields.get(key);
  if (cached) {
    fields.delete(key);
    fields.set(key, cached);
    return cached;
  }

  const wave = waveNumber(index, n, m);
  const step = 2 / (gridSize - 1);
  const a = new Float32Array(gridSize ** 2);
  const ax = new Float32Array(a.length);
  const ay = new Float32Array(a.length);

  // Interpolate the radial term so Bessel evaluation costs stay independent of grid area.
  // Extend beyond the rim so differencing and bilinear sampling remain continuous there.
  const radial = new Float64Array(4098);
  for (let i = 0; i < radial.length; i++) radial[i] = besselJ(n, wave * i * 1.03 / 4096);

  let peak = 0;
  for (let j = 0; j < gridSize; j++) {
    const y = -1 + j * step;
    for (let i = 0; i < gridSize; i++) {
      const x = -1 + i * step;
      const radius = Math.sqrt(x * x + y * y);
      const sample = Math.min(radius / 1.03, 1) * 4096;
      const lo = Math.floor(sample);
      const value = (radial[lo] + (radial[lo + 1] - radial[lo]) * (sample - lo))
        * Math.cos(n * Math.atan2(y, x));
      a[j * gridSize + i] = value;
      if (radius <= 1) peak = Math.max(peak, Math.abs(value));
    }
  }
  for (let i = 0; i < a.length; i++) a[i] /= peak || 1;

  let gradientScale = 1;
  for (let j = 0; j < gridSize; j++) {
    const top = Math.max(0, j - 1);
    const bottom = Math.min(gridSize - 1, j + 1);
    for (let i = 0; i < gridSize; i++) {
      const left = Math.max(0, i - 1);
      const right = Math.min(gridSize - 1, i + 1);
      const k = j * gridSize + i;
      ax[k] = (a[j * gridSize + right] - a[j * gridSize + left]) / ((right - left) * step);
      ay[k] = (a[bottom * gridSize + i] - a[top * gridSize + i]) / ((bottom - top) * step);
      gradientScale = Math.max(gradientScale, Math.abs(ax[k]), Math.abs(ay[k]));
    }
  }
  const field = { gridSize, a, ax, ay, gradientScale, maxSpeed: 0.0032 * Math.sqrt(4 / (n + 2 * m)) };
  fields.set(key, field);
  if (fields.size > FIELD_CACHE_LIMIT) fields.delete(fields.keys().next().value!);
  return field;
}

export function packFieldToRGBA8(field: ModeField): Uint8Array {
  const cached = packedFields.get(field);
  if (cached) return cached;

  // Symmetric signed range with exact zero at byte 128, including after linear filtering.
  const encode = (value: number) => 128 + Math.round(127 * Math.max(-1, Math.min(1, value)));
  const pixels = new Uint8Array(field.a.length * 4);
  for (let i = 0; i < field.a.length; i++) {
    pixels[4 * i] = encode(field.a[i]);
    pixels[4 * i + 1] = encode(field.ax[i] / field.gradientScale);
    pixels[4 * i + 2] = encode(field.ay[i] / field.gradientScale);
    pixels[4 * i + 3] = 255;
  }
  packedFields.set(field, pixels);
  return pixels;
}

const ringsByMode = new Map<number, number[]>();

export function nodalRings(modeIdx: number): readonly number[] {
  const cached = ringsByMode.get(modeIdx);
  if (cached) return cached;

  const pair = modePair(modeIdx);
  if (!pair) throw new RangeError('Expected a valid Chladni mode index.');
  const [n, m] = pair;
  const wave = waveNumber(modeIdx, n, m);
  const rings: number[] = [];
  let previous = 0;
  for (let i = 1; i <= 256; i++) {
    const radius = i / 256;
    const value = besselJ(n, wave * radius);
    if (previous * value < 0) {
      let lo = (i - 1) / 256;
      let hi = radius;
      for (let step = 0; step < 24; step++) {
        const midpoint = (lo + hi) / 2;
        if (besselJ(n, wave * midpoint) * previous > 0) lo = midpoint;
        else hi = midpoint;
      }
      rings.push((lo + hi) / 2);
    }
    previous = value;
  }
  ringsByMode.set(modeIdx, rings);
  return rings;
}

export function createGrains(count: number, modeIdx: number, seed: number) {
  const motion = new Float32Array(count * 4);
  const variation = new Float32Array(count * 2);
  const random = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
  const mode = modePair(modeIdx);
  const rings = mode ? nodalRings(modeIdx) : [];
  const angleStep = mode ? Math.PI / mode[0] : 0;
  for (let i = 0; i < count; i++) {
    let radius = Math.sqrt(random());
    let angle = random() * 2 * Math.PI;
    if (mode && random() < 0.87) {
      const nodalAngle = (Math.floor(angle / angleStep) + 0.5) * angleStep;
      let distance = radius * Math.abs(Math.sin(angle - nodalAngle));
      let targetRing: number | undefined;
      for (const ring of rings) {
        const gap = Math.abs(radius - ring);
        if (gap < distance) {
          distance = gap;
          targetRing = ring;
        }
      }
      const spread = (random() + random() - 1) * 0.025;
      if (targetRing === undefined) angle = nodalAngle + spread / Math.max(radius, 0.04);
      else radius = targetRing + spread;
    }
    motion[i * 4] = radius * Math.cos(angle);
    motion[i * 4 + 1] = radius * Math.sin(angle);
    variation[i * 2] = 0.7 + 0.3 * random();
    variation[i * 2 + 1] = random();
  }
  return { motion, variation };
}
