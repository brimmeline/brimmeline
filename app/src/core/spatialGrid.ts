import { createDrillSeed, drawDrillRandom } from './drillRandom';
import { percentile } from './probe';
import type { DrillSummary, Rng } from './types';

export const SPATIAL_GRID_KEYS = ['Q', 'W', 'E', 'A', 'S', 'D', 'Z', 'X', 'C'] as const;
export const SPATIAL_TOTAL_MS = 90_000;
export const SPATIAL_FEEDBACK_CLEAN_MS = 950;
export const SPATIAL_FEEDBACK_MISS_MS = 1_450;
export const TUMBLE_SAMPLE_TURNS = 4;

export type TumbleDifficulty = 'easy' | 'medium' | 'hard';
export const TUMBLE_DIFFICULTIES = {
  easy: { id: 'easy', label: 'Easy', gridSize: 3, shapeCells: 3, openerCells: 2 },
  medium: { id: 'medium', label: 'Medium', gridSize: 4, shapeCells: 4, openerCells: 4 },
  hard: { id: 'hard', label: 'Hard', gridSize: 5, shapeCells: 5, openerCells: 5 },
} as const;

export type TumbleTransform = 'cw90' | 'ccw90' | 'flipH' | 'flipV' | 'rot180';
export const TUMBLE_COMMANDS: Record<TumbleTransform, string> = {
  cw90: '↻ Turn right 90°',
  ccw90: '↺ Turn left 90°',
  flipH: '⇄ Flip left–right',
  flipV: '⇅ Flip top–bottom',
  rot180: '↻ Half turn 180°',
};
const transforms = Object.keys(TUMBLE_COMMANDS) as TumbleTransform[];
type Shape = readonly number[];

export function transformTumbleCell(cell: number, n: number, transform: TumbleTransform): number {
  const row = Math.floor(cell / n);
  const col = cell % n;
  const last = n - 1;
  switch (transform) {
    case 'cw90': return col * n + last - row;
    case 'ccw90': return (last - col) * n + row;
    case 'flipH': return row * n + last - col;
    case 'flipV': return (last - row) * n + col;
    case 'rot180': return (last - row) * n + last - col;
  }
}

export function transformTumbleShape(shape: Shape, n: number, transform: TumbleTransform): Shape {
  return shape.map(cell => transformTumbleCell(cell, n, transform)).sort((a, b) => a - b);
}

function moves(shape: Shape, n: number) {
  return transforms.map(transform => ({
    transform, targetShape: transformTumbleShape(shape, n, transform),
  })).filter(({ targetShape }) => targetShape.some((cell, i) => cell !== shape[i]));
}

// One template per free polyomino. Reflections supply the opposing handedness.
const templates = {
  2: [['##']],
  3: [['##', '#.']],
  4: [['###', '#..'], ['.##', '##.'], ['###', '.#.']],
  5: [
    ['.##', '##.', '.#.'], ['####', '#...'], ['##..', '.###'],
    ['##', '##', '#.'], ['####', '.#..'], ['##.', '.#.', '.##'],
  ],
};

type CellCount = keyof typeof templates;

// Enumerate a finite pool once per tier, avoiding retries and seed-dependent fallbacks.
// Start against the top or left rim, then rotate and reflect the whole board.
function placements(n: number, count: CellCount): Shape[] {
  const unique = new Map<string, Shape>();
  for (const rows of templates[count]) {
    for (let r = 0; r <= n - rows.length; r++) {
      for (let c = 0; c <= n - rows[0].length; c++) {
        if (r && c) continue;
        const base = rows.flatMap((row, y) => [...row].flatMap((mark, x) =>
          mark === '#' ? [(r + y) * n + c + x] : []));
        for (let shape of [base, transformTumbleShape(base, n, 'flipH')]) {
          for (let i = 0; i < 4; i++) {
            unique.set(shape.join(), shape);
            shape = transformTumbleShape(shape, n, 'cw90');
          }
        }
      }
    }
  }
  return [...unique.values()].filter(shape =>
    new Set(moves(shape, n).map(move => move.targetShape.join())).size >= 4);
}

const pools = new Map<string, Shape[]>();

function drawShape(seed: number, n: number, count: CellCount) {
  const key = `${n}:${count}`;
  let pool = pools.get(key);
  if (!pool) {
    pool = placements(n, count);
    pools.set(key, pool);
  }
  const random = drawDrillRandom(seed);
  return { seed: random.seed, sourceShape: pool[Math.floor(random.draw * pool.length)] };
}

interface TumbleRecord {
  blind: boolean;
  clean: boolean;
  encodeMs: number;
  stampMs: number;
}

export interface SpatialGridState {
  phase: 'idle' | 'active' | 'done';
  stage: 'encode' | 'stamp' | 'feedback';
  sample: boolean;
  difficulty: TumbleDifficulty;
  gridSize: number;
  seed: number;
  startedAtMs: number;
  elapsedMs: number;
  stageAtMs: number;
  encodeMs: number;
  blind: boolean;
  transform: TumbleTransform;
  sourceShape: Shape;
  targetShape: Shape;
  entered: Shape;
  correct: Shape;
  missed: Shape;
  extra: Shape;
  cleanTurns: number;
  blindChain: number;
  peakBlindChain: number;
  records: readonly TumbleRecord[];
}

export function createSpatialGridState(sample = false, seed?: number | Rng): SpatialGridState {
  return {
    phase: 'idle', stage: 'encode', sample, difficulty: 'easy', gridSize: TUMBLE_DIFFICULTIES.easy.gridSize,
    seed: typeof seed === 'number' ? seed >>> 0 : createDrillSeed(seed),
    startedAtMs: 0, elapsedMs: 0, stageAtMs: 0, encodeMs: 0,
    blind: false, transform: 'cw90', sourceShape: [], targetShape: [],
    entered: [], correct: [], missed: [], extra: [],
    cleanTurns: 0, blindChain: 0, peakBlindChain: 0, records: [],
  };
}

export function setTumbleDifficulty(state: SpatialGridState, difficulty: TumbleDifficulty): SpatialGridState {
  if (state.phase !== 'idle') return state;
  return { ...state, difficulty, gridSize: TUMBLE_DIFFICULTIES[difficulty].gridSize };
}

function nextTurn(state: SpatialGridState, now: number): SpatialGridState {
  const blind = state.blindChain > 0;
  const config = TUMBLE_DIFFICULTIES[state.difficulty];
  // A clean chain always carries the exact solved shape, even for the Easy opener.
  const { seed, sourceShape } = blind
    ? { seed: state.seed, sourceShape: state.targetShape }
    : drawShape(state.seed, state.gridSize, state.records.length ? config.shapeCells : config.openerCells);
  // A changed command makes the next blind turn unambiguous, even after a quick skip.
  const options = moves(sourceShape, state.gridSize).filter(move => !blind || move.transform !== state.transform);
  const random = drawDrillRandom(seed);
  return {
    ...state, phase: 'active', stage: blind ? 'stamp' : 'encode', stageAtMs: now,
    seed: random.seed, blind, encodeMs: 0, sourceShape,
    ...options[Math.floor(random.draw * options.length)],
    entered: [], correct: [], missed: [], extra: [],
  };
}

export function startSpatialGrid(state: SpatialGridState, now: number): SpatialGridState {
  if (state.phase !== 'idle') return state;
  return nextTurn({ ...state, startedAtMs: now }, now);
}

function updateClock(state: SpatialGridState, now: number): SpatialGridState {
  const elapsed = Math.max(state.elapsedMs, now - state.startedAtMs);
  const elapsedMs = state.sample ? elapsed : Math.min(SPATIAL_TOTAL_MS, elapsed);
  return elapsedMs === state.elapsedMs ? state : { ...state, elapsedMs };
}

export function dropTumbleShutter(state: SpatialGridState, now: number): SpatialGridState {
  if (state.phase !== 'active' || state.stage !== 'encode') return state;
  return {
    ...updateClock(state, now), stage: 'stamp', stageAtMs: now,
    encodeMs: Math.max(0, now - state.stageAtMs),
  };
}

export function toggleTumbleCell(state: SpatialGridState, cell: number, now: number): SpatialGridState {
  if (state.phase !== 'active' || state.stage !== 'stamp') return state;
  if (!Number.isInteger(cell) || cell < 0 || cell >= state.gridSize ** 2) return state;

  const entered = state.entered.includes(cell)
    ? state.entered.filter(value => value !== cell)
    : [...state.entered, cell].sort((a, b) => a - b);
  const next = { ...updateClock(state, now), entered };
  if (entered.length < state.targetShape.length) return next;

  const correct = entered.filter(value => state.targetShape.includes(value));
  const extra = entered.filter(value => !state.targetShape.includes(value));
  const missed = state.targetShape.filter(value => !entered.includes(value));
  const clean = extra.length === 0;
  const blindChain = clean ? state.blindChain + 1 : 0;
  const record = {
    blind: state.blind, clean, encodeMs: state.encodeMs, stampMs: Math.max(0, now - state.stageAtMs),
  };
  return {
    ...next, stage: 'feedback', stageAtMs: now, correct, missed, extra,
    cleanTurns: state.cleanTurns + Number(clean), blindChain,
    peakBlindChain: Math.max(state.peakBlindChain, blindChain),
    records: [...state.records, record],
  };
}

// Only feedback can end the session. A late stamp still counts, with its full timing.
function finishFeedback(state: SpatialGridState, now: number): SpatialGridState {
  const done = state.sample ? state.records.length >= TUMBLE_SAMPLE_TURNS : state.elapsedMs >= SPATIAL_TOTAL_MS;
  return done ? { ...state, phase: 'done' } : nextTurn(state, now);
}

export function advanceTumbleFeedback(state: SpatialGridState, now: number): SpatialGridState {
  if (state.phase !== 'active' || state.stage !== 'feedback' || !state.blindChain) return state;
  return finishFeedback(updateClock(state, now), now);
}

export function tickSpatialGrid(state: SpatialGridState, now: number): SpatialGridState {
  if (state.phase !== 'active') return state;
  const next = updateClock(state, now);
  if (next.stage !== 'feedback') return next;
  const hold = next.blindChain ? SPATIAL_FEEDBACK_CLEAN_MS : SPATIAL_FEEDBACK_MISS_MS;
  return now - next.stageAtMs >= hold ? finishFeedback(next, now) : next;
}

export function tumbleCellMark(state: SpatialGridState, cell: number) {
  if (state.stage === 'encode') return state.sourceShape.includes(cell) ? 'source' : 'blank';
  if (state.stage === 'stamp') return state.entered.includes(cell) ? 'stamp' : 'blank';
  if (state.correct.includes(cell)) return 'correct';
  if (state.missed.includes(cell)) return 'missed';
  if (state.extra.includes(cell)) return 'extra';
  return 'blank';
}

export function moveTumbleCursor(cell: number, n: number, key: 'left' | 'right' | 'up' | 'down' | 'home' | 'end') {
  switch (key) {
    case 'left': return cell % n > 0 ? cell - 1 : cell;
    case 'right': return cell % n < n - 1 ? cell + 1 : cell;
    case 'up': return cell >= n ? cell - n : cell;
    case 'down': return cell < n * (n - 1) ? cell + n : cell;
    case 'home': return 0;
    case 'end': return n * n - 1;
  }
}

function median(times: number[]) {
  return times.length ? Math.round(percentile(times.sort((a, b) => a - b), 0.5)) : 0;
}

export function summarizeSpatialGrid(state: SpatialGridState): DrillSummary {
  const { records, cleanTurns, peakBlindChain, gridSize } = state;
  const totalTurns = records.length;
  return {
    drillId: 'spatial-grid',
    tier: `${gridSize}x${gridSize}`,
    durationSec: Math.round(state.elapsedMs / 1000),
    earlyExit: state.phase !== 'done',
    metricLabel: `${cleanTurns}/${totalTurns} clean · Peak blind chain ${peakBlindChain} · ${gridSize}×${gridSize}`,
    metrics: {
      cleanTurns, totalTurns, peakBlindChain, accuracy: totalTurns ? cleanTurns / totalTurns : 0,
      medianEncodeMs: median(records.filter(r => !r.blind).map(r => r.encodeMs)),
      medianStampMs: median(records.map(r => r.stampMs)),
      gridSize, cellsCleared: cleanTurns * gridSize, peakSpan: peakBlindChain,
    },
  };
}
