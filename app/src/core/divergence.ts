/**
 * Local semantic-divergence scoring (Olson et al. DAT-style) over quantized int8
 * GloVe embeddings (Stanford NLP glove.6B, PDDL Public Domain). Zero network calls,
 * zero external runtime dependencies, with compositional multi-word phrase support.
 */

export const DIVERGENCE_MIN_WORDS = 3;
/** Calibrated on glove.6B.50d: catches dog/cat (0.92), coffee/tea (0.81), salt/pepper (0.73), hammer/nail (0.64). */
export const CLOSE_LINK_COSINE = 0.58;

export interface DivergenceTable {
  readonly count: number;
  readonly dims: number;
  readonly index: ReadonlyMap<string, number>;
  readonly vectors: Int8Array;
}

export interface DivergencePair {
  readonly a: string;
  readonly b: string;
  readonly distance: number;
}

/** The earlier entry closest in meaning to a new one. */
export interface NearestNeighbor {
  readonly match: string;
  /** Semantic distance, rounded and clamped to 0–100. */
  readonly distance: number;
  readonly similarity: number;
  readonly isClose: boolean;
}

export interface DivergenceResult {
  readonly score: number | null;
  readonly scoredCount: number;
  readonly totalUnique: number;
  readonly closestPair: DivergencePair | null;
  readonly farthestPair: DivergencePair | null;
}

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'of', 'in', 'on', 'at', 'to', 'for', 'with', 'by', 'and', 'or', 'from',
  'into', 'onto', 'out', 'up', 'down', 'over', 'under', 'as', 'is', 'are', 'was', 'were',
  'be', 'been', 'being', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'this', 'that',
  'these', 'those', 'very', 'just', 'some', 'any',
]);

const tidyEntry = (text: string) => text.trim().replace(/\s+/g, ' ');
const normalizeEntry = (text: string) => tidyEntry(text).normalize('NFKC').toLowerCase();
const toDistanceScale = (distance: number) => Math.max(0, Math.min(100, Math.round(distance)));

/** Parse our compact BMDT v1 binary embedding file (20-byte header + newline words + int8 matrix). */
export function parseDivergenceTable(bytes: Uint8Array): DivergenceTable {
  if (bytes.byteLength < 20) throw new TypeError('Divergence table is truncated.');
  if (bytes[0] !== 0x42 || bytes[1] !== 0x4d || bytes[2] !== 0x44 || bytes[3] !== 0x54) {
    throw new TypeError('Invalid divergence table header.');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint32(4, true);
  if (version !== 1) throw new TypeError(`Unsupported divergence table version: ${version}`);
  const count = view.getUint32(8, true);
  const dims = view.getUint32(12, true);
  const wordBytesLen = view.getUint32(16, true);
  const vecOffset = 20 + wordBytesLen;
  if (count === 0 || dims === 0 || vecOffset + count * dims !== bytes.byteLength) {
    throw new TypeError('Divergence table size mismatch.');
  }
  const wordText = new TextDecoder('utf-8').decode(bytes.subarray(20, vecOffset));
  const words = wordText.split('\n');
  if (words.length !== count) throw new TypeError('Divergence word count mismatch.');
  const index = new Map<string, number>();
  for (let i = 0; i < count; i++) index.set(words[i], i);
  const vectors = new Int8Array(bytes.buffer, bytes.byteOffset + vecOffset, count * dims);
  return { count, dims, index, vectors };
}

function unitRow(table: DivergenceTable, row: number): Float32Array {
  const { dims, vectors } = table;
  const base = row * dims;
  const out = new Float32Array(dims);
  let sumSq = 0;
  for (let i = 0; i < dims; i++) {
    const v = vectors[base + i];
    out[i] = v;
    sumSq += v * v;
  }
  if (sumSq > 0) {
    const inv = 1 / Math.sqrt(sumSq);
    for (let i = 0; i < dims; i++) out[i] *= inv;
  }
  return out;
}

function lookupWordRow(table: DivergenceTable, raw: string): number | undefined {
  const w = raw.replace(/^'+|'+$/g, '').replace(/'s$/u, '');
  if (!w) return undefined;
  const direct = table.index.get(w);
  if (direct !== undefined) return direct;

  // Light inflectional fallbacks when exact form is absent (plurals, -ing, -ed).
  const candidates: string[] = [];
  if (w.length > 4 && w.endsWith('ies')) candidates.push(w.slice(0, -3) + 'y');
  if (w.length > 4 && w.endsWith('ves')) candidates.push(w.slice(0, -3) + 'f', w.slice(0, -3) + 'fe');
  if (w.length > 3 && (w.endsWith('es') || w.endsWith('ed'))) candidates.push(w.slice(0, -2), w.slice(0, -1));
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) candidates.push(w.slice(0, -1));
  if (w.length > 5 && w.endsWith('ing')) {
    const stem = w.slice(0, -3);
    candidates.push(stem, stem + 'e');
    if (stem.length > 2 && stem.at(-1) === stem.at(-2)) candidates.push(stem.slice(0, -1));
  }
  for (const candidate of candidates) {
    const hit = table.index.get(candidate);
    if (hit !== undefined) return hit;
  }
  return undefined;
}

/**
 * Resolve a single word or multi-word phrase to a unit-length vector.
 * Checks exact / hyphenated / joined forms first; for multi-word phrases, averages
 * content-word vectors (ignoring stop words when content words exist) and L2-normalizes.
 */
export function resolveEntryVector(table: DivergenceTable, rawText: string): Float32Array | null {
  const cleaned = rawText
    .normalize('NFKC')
    .toLowerCase()
    .replaceAll('’', "'")
    .replace(/[^a-z0-9'\s-]+/g, ' ')
    .trim();
  if (!cleaned) return null;

  const rawTokens = cleaned.split(/\s+/u).filter(Boolean);
  if (rawTokens.length === 1) {
    const token = rawTokens[0];
    const row = lookupWordRow(table, token);
    if (row !== undefined) return unitRow(table, row);
    if (token.includes('-')) {
      const joined = lookupWordRow(table, token.replaceAll('-', ''));
      if (joined !== undefined) return unitRow(table, joined);
    }
  } else {
    const hyphenated = rawTokens.join('-');
    const hRow = lookupWordRow(table, hyphenated);
    if (hRow !== undefined) return unitRow(table, hRow);
    const joined = rawTokens.join('');
    const jRow = lookupWordRow(table, joined);
    if (jRow !== undefined) return unitRow(table, jRow);
  }

  // Split hyphenated parts as fallback too so "ice-cream" or "coffee mug" compose cleanly.
  const subTokens = rawTokens.flatMap((t) => (t.includes('-') && lookupWordRow(table, t) === undefined ? t.split('-') : [t]))
    .filter(Boolean);
  const content = subTokens.filter((t) => !STOP_WORDS.has(t));
  const pool = content.length > 0 ? content : subTokens;

  const matched: Float32Array[] = [];
  for (const token of pool) {
    const row = lookupWordRow(table, token);
    if (row !== undefined) matched.push(unitRow(table, row));
  }
  if (matched.length === 0) return null;
  if (matched.length === 1) return matched[0];

  const { dims } = table;
  const sum = new Float32Array(dims);
  for (const vec of matched) {
    for (let i = 0; i < dims; i++) sum[i] += vec[i];
  }
  let normSq = 0;
  for (let i = 0; i < dims; i++) normSq += sum[i] * sum[i];
  if (normSq === 0) return null;
  const inv = 1 / Math.sqrt(normSq);
  for (let i = 0; i < dims; i++) sum[i] *= inv;
  return sum;
}

export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return Math.max(-1, Math.min(1, dot));
}

export function semanticDistance(a: Float32Array, b: Float32Array): number {
  return 100 * (1 - cosineSimilarity(a, b));
}

/**
 * Semantic closeness check between consecutive Round 2 entries.
 * Returns null if the table isn't loaded or either entry is unknown (so caller can fall back).
 */
export function isCloseLink(
  table: DivergenceTable | null | undefined,
  prevText: string,
  nextText: string,
): boolean | null {
  if (!table) return null;
  const a = prevText.normalize('NFKC').trim().toLowerCase();
  const b = nextText.normalize('NFKC').trim().toLowerCase();
  if (!a || !b) return null;
  if (a === b) return true;
  const va = resolveEntryVector(table, a);
  const vb = resolveEntryVector(table, b);
  if (!va || !vb) return null;
  return cosineSimilarity(va, vb) >= CLOSE_LINK_COSINE;
}

/**
 * Find the closest of ALL earlier entries to `candidate`, not just the one before it.
 * An exact repeat always matches at distance 0, even when the word itself is not in the table.
 * Returns null if the table isn't loaded, or if the candidate or every earlier entry is unknown.
 */
export function findClosestNeighbor(
  table: DivergenceTable | null | undefined,
  previousEntries: readonly string[],
  candidate: string,
): NearestNeighbor | null {
  const target = normalizeEntry(candidate);
  if (!table || !target) return null;

  const unique = new Map<string, string>();
  for (const raw of previousEntries) {
    const key = normalizeEntry(raw);
    if (key && !unique.has(key)) unique.set(key, tidyEntry(raw));
  }
  const repeat = unique.get(target);
  if (repeat !== undefined) return { match: repeat, distance: 0, similarity: 1, isClose: true };

  const candidateVec = resolveEntryVector(table, target);
  if (!candidateVec) return null;
  let match: string | null = null;
  let similarity = -Infinity;
  for (const text of unique.values()) {
    const vec = resolveEntryVector(table, text);
    if (!vec) continue;
    const sim = cosineSimilarity(candidateVec, vec);
    if (sim > similarity) {
      similarity = sim;
      match = text;
    }
  }
  if (match === null) return null;
  return {
    match,
    distance: toDistanceScale(100 * (1 - similarity)),
    similarity,
    isClose: similarity >= CLOSE_LINK_COSINE,
  };
}

/**
 * Compute mean pairwise semantic distance (0–100 DAT scale) across unique recognized entries.
 * Requires at least DIVERGENCE_MIN_WORDS (3) recognized unique entries.
 */
export function scoreDivergence(
  table: DivergenceTable | null | undefined,
  entries: readonly string[],
): DivergenceResult {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const raw of entries) {
    const trimmed = tidyEntry(raw);
    if (!trimmed) continue;
    const norm = normalizeEntry(trimmed);
    if (seen.has(norm)) continue;
    seen.add(norm);
    unique.push(trimmed);
  }
  if (!table) {
    return { score: null, scoredCount: 0, totalUnique: unique.length, closestPair: null, farthestPair: null };
  }

  const resolved: { text: string; vec: Float32Array }[] = [];
  for (const text of unique) {
    const vec = resolveEntryVector(table, text);
    if (vec) resolved.push({ text, vec });
  }
  if (resolved.length < DIVERGENCE_MIN_WORDS) {
    return { score: null, scoredCount: resolved.length, totalUnique: unique.length, closestPair: null, farthestPair: null };
  }

  let totalDistance = 0;
  let pairCount = 0;
  let minDist = Infinity;
  let maxDist = -Infinity;
  let closestPair: DivergencePair | null = null;
  let farthestPair: DivergencePair | null = null;
  for (let i = 0; i < resolved.length; i++) {
    for (let j = i + 1; j < resolved.length; j++) {
      const dist = semanticDistance(resolved[i].vec, resolved[j].vec);
      totalDistance += dist;
      pairCount++;
      const rounded = toDistanceScale(dist);
      if (dist < minDist) {
        minDist = dist;
        closestPair = { a: resolved[i].text, b: resolved[j].text, distance: rounded };
      }
      if (dist > maxDist) {
        maxDist = dist;
        farthestPair = { a: resolved[i].text, b: resolved[j].text, distance: rounded };
      }
    }
  }
  const score = toDistanceScale(totalDistance / pairCount);
  return { score, scoredCount: resolved.length, totalUnique: unique.length, closestPair, farthestPair };
}
