import { createDrillSeed, drawDrillRandom } from './drillRandom';
import { percentile } from './probe';
import type { DrillSummary, Rng } from './types';

export const SPATIAL_GRID_KEYS = ['Q', 'W', 'E', 'A', 'S', 'D', 'Z', 'X', 'C'] as const;
export const SPATIAL_FLASH_PHASE_MS = 35_000;
export const SPATIAL_TOTAL_MS = 90_000;
export const SPATIAL_FLASH_SHOW_MS = 780;
export const SPATIAL_PATH_STEP_MS = 450;
export const SPATIAL_PATH_LIT_MS = 360;
export const SPATIAL_FEEDBACK_CLEAN_MS = 850;
export const SPATIAL_FEEDBACK_MISS_MS = 1_150;
export const SPATIAL_SAMPLE_ROUNDS_PER_PHASE = 2;

export type SpatialMode = 'flash' | 'path';
export type SpatialPhase = 'idle' | 'flash' | 'beat' | 'path' | 'done';
export type SpatialRoundStage = 'show' | 'input' | 'feedback';

export interface SpatialRoundRecord {
  mode: SpatialMode;
  span: number;
  correct: boolean;
  msPerCell: number;
}

export interface SpatialGridState {
  phase: SpatialPhase;
  nextMode: SpatialMode;
  stage: SpatialRoundStage;
  sample: boolean;
  seed: number;
  startedAtMs: number;
  elapsedMs: number;
  stageAtMs: number;
  /** Target cell indices (0..8) for the current round. */
  targets: readonly number[];
  /** Cell indices entered by the user during 'input'. */
  entered: readonly number[];
  /** Wrong cell index tapped on a slip, if any. */
  wrongCell: number | null;
  span: number;
  peakSpan: number;
  speedLevel: number;
  cellsCleared: number;
  streak: number;
  bestStreak: number;
  phaseRounds: number;
  lastCorrect: boolean | null;
  records: readonly SpatialRoundRecord[];
}

export function createSpatialGridState(sample = false, seed?: number | Rng): SpatialGridState {
  return {
    phase: 'idle',
    nextMode: 'flash',
    stage: 'show',
    sample,
    seed: typeof seed === 'number' ? seed >>> 0 : createDrillSeed(seed),
    startedAtMs: 0,
    elapsedMs: 0,
    stageAtMs: 0,
    targets: [],
    entered: [],
    wrongCell: null,
    span: 3,
    peakSpan: 0,
    speedLevel: 0,
    cellsCleared: 0,
    streak: 0,
    bestStreak: 0,
    phaseRounds: 0,
    lastCorrect: null,
    records: [],
  };
}

function drawTargets(seed: number, span: number): { seed: number; targets: number[] } {
  const pool = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  let current = seed;
  for (let i = pool.length - 1; i > 0; i--) {
    const drawn = drawDrillRandom(current);
    current = drawn.seed;
    const j = Math.floor(drawn.draw * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return { seed: current, targets: pool.slice(0, Math.min(9, Math.max(2, span))) };
}

function startRound(state: SpatialGridState, mode: SpatialMode, span: number, now: number): SpatialGridState {
  const { seed, targets } = drawTargets(state.seed, span);
  return {
    ...state,
    phase: mode,
    stage: 'show',
    seed,
    span,
    targets,
    entered: [],
    wrongCell: null,
    lastCorrect: null,
    stageAtMs: now,
  };
}

export function startSpatialGrid(state: SpatialGridState, now: number): SpatialGridState {
  if (state.phase !== 'idle') return state;
  return startRound({ ...state, startedAtMs: now, elapsedMs: 0, phaseRounds: 0 }, 'flash', 3, now);
}

const pathStepMs = (speedLevel: number) => Math.max(260, SPATIAL_PATH_STEP_MS - speedLevel * 25);

/** Total duration of the 'show' stage for the current round. */
export function spatialShowDurationMs(state: Pick<SpatialGridState, 'phase' | 'targets' | 'speedLevel'>): number {
  if (state.phase === 'flash') return SPATIAL_FLASH_SHOW_MS;
  if (state.phase === 'path') return state.targets.length * pathStepMs(state.speedLevel);
  return 0;
}

/** Which cell indices are currently illuminated (for rendering the 3x3 grid). */
export function spatialLitCells(state: SpatialGridState, now: number): {
  cells: readonly number[];
  pathIndex: number | null;
} {
  if (state.phase !== 'flash' && state.phase !== 'path') return { cells: [], pathIndex: null };
  if (state.stage !== 'show') return { cells: [], pathIndex: null };
  const age = Math.max(0, now - state.stageAtMs);
  if (state.phase === 'flash') {
    return { cells: age < SPATIAL_FLASH_SHOW_MS ? state.targets : [], pathIndex: null };
  }
  const stepMs = pathStepMs(state.speedLevel);
  const step = Math.floor(age / stepMs);
  if (step < 0 || step >= state.targets.length) return { cells: [], pathIndex: null };
  const within = age - step * stepMs;
  if (within >= stepMs - (SPATIAL_PATH_STEP_MS - SPATIAL_PATH_LIT_MS)) return { cells: [], pathIndex: step };
  return { cells: [state.targets[step]], pathIndex: step };
}

function shouldEndMode(state: SpatialGridState): boolean {
  if (state.sample) return state.phaseRounds >= SPATIAL_SAMPLE_ROUNDS_PER_PHASE;
  if (state.phase === 'flash') return state.elapsedMs >= SPATIAL_FLASH_PHASE_MS;
  if (state.phase === 'path') return state.elapsedMs >= SPATIAL_TOTAL_MS;
  return false;
}

export function startSpatialNextMode(state: SpatialGridState, now: number): SpatialGridState {
  if (state.phase !== 'beat') return state;
  return startRound(
    { ...state, startedAtMs: now - state.elapsedMs, phaseRounds: 0, streak: 0 },
    state.nextMode,
    3,
    now,
  );
}

export function tickSpatialGrid(state: SpatialGridState, now: number): SpatialGridState {
  if (state.phase === 'idle' || state.phase === 'beat' || state.phase === 'done') return state;
  const mode: SpatialMode = state.phase;
  const elapsed = Math.max(state.elapsedMs, now - state.startedAtMs);
  const deadline = mode === 'flash' ? SPATIAL_FLASH_PHASE_MS : SPATIAL_TOTAL_MS;
  const elapsedMs = state.sample ? elapsed : Math.min(deadline, elapsed);
  const next = { ...state, elapsedMs };

  const feedbackMs = next.lastCorrect ? SPATIAL_FEEDBACK_CLEAN_MS : SPATIAL_FEEDBACK_MISS_MS;
  const feedbackPlaying = next.stage === 'feedback' && now - next.stageAtMs < feedbackMs;
  if (feedbackPlaying) return next;
  if (shouldEndMode(next)) {
    if (mode === 'flash') {
      return { ...next, phase: 'beat', nextMode: 'path', stage: 'show', targets: [], entered: [], wrongCell: null };
    }
    return { ...next, phase: 'done' };
  }

  if (next.stage === 'show') {
    if (now - next.stageAtMs >= spatialShowDurationMs(next)) {
      return { ...next, stage: 'input', stageAtMs: now };
    }
    return next;
  }

  if (next.stage === 'feedback') {
    const maxSpan = mode === 'flash' ? 6 : 7;
    let nextSpan = next.span;
    if (next.lastCorrect) {
      const stepUp = mode === 'path' || next.streak % 2 === 0;
      if (stepUp) nextSpan = Math.min(maxSpan, next.span + 1);
    } else {
      nextSpan = Math.max(3, next.span - 1);
    }
    const speedLevel = nextSpan === 7 ? next.speedLevel + Number(next.span === 7) : 0;
    return startRound({ ...next, speedLevel }, mode, nextSpan, now);
  }

  return next;
}

export function tapSpatialCell(state: SpatialGridState, cell: number, now: number): SpatialGridState {
  const next = tickSpatialGrid(state, now);
  if ((next.phase !== 'flash' && next.phase !== 'path') || next.stage !== 'input') return next;
  if (!Number.isInteger(cell) || cell < 0 || cell > 8) return next;

  // Ignore tapping an already-selected cell in flash mode so a double-tap never counts as a slip.
  if (next.phase === 'flash' && next.entered.includes(cell)) return next;

  const isCorrectTap = next.phase === 'flash'
    ? next.targets.includes(cell)
    : next.targets[next.entered.length] === cell;

  if (!isCorrectTap) {
    const record: SpatialRoundRecord = {
      mode: next.phase,
      span: next.span,
      correct: false,
      msPerCell: Math.max(100, Math.round((now - next.stageAtMs) / Math.max(1, next.entered.length + 1))),
    };
    return {
      ...next,
      stage: 'feedback',
      stageAtMs: now,
      wrongCell: cell,
      streak: 0,
      phaseRounds: next.phaseRounds + 1,
      lastCorrect: false,
      records: [...next.records, record],
    };
  }

  const entered = [...next.entered, cell];
  if (entered.length < next.targets.length) {
    return { ...next, entered, cellsCleared: next.cellsCleared + 1 };
  }

  const streak = next.streak + 1;
  const peakSpan = Math.max(next.peakSpan, next.span);
  const record: SpatialRoundRecord = {
    mode: next.phase,
    span: next.span,
    correct: true,
    msPerCell: Math.max(80, Math.round((now - next.stageAtMs) / next.targets.length)),
  };
  return {
    ...next,
    entered,
    cellsCleared: next.cellsCleared + 1,
    stage: 'feedback',
    stageAtMs: now,
    streak,
    bestStreak: Math.max(streak, next.bestStreak),
    peakSpan,
    phaseRounds: next.phaseRounds + 1,
    lastCorrect: true,
    records: [...next.records, record],
  };
}

export function summarizeSpatialGrid(state: SpatialGridState): DrillSummary {
  const cleared = state.records.filter((r) => r.correct);
  const total = state.records.length;
  const accuracy = total ? cleared.length / total : 0;
  const speeds = cleared.map((r) => r.msPerCell).sort((a, b) => a - b);
  const medianRecallMs = speeds.length ? Math.round(percentile(speeds, 0.5)) : 0;
  const { peakSpan, cellsCleared } = state;
  const parts = [
    peakSpan > 0 ? `Peak span ${peakSpan}` : 'No clears yet',
    `${cellsCleared} cells`,
    total > 0 ? `${cleared.length}/${total} clean` : null,
  ].filter(Boolean);
  return {
    drillId: 'spatial-grid',
    durationSec: Math.round(state.elapsedMs / 1000),
    earlyExit: state.phase !== 'done',
    metricLabel: parts.join(' · '),
    metrics: {
      peakSpan,
      cellsCleared,
      roundsCleared: cleared.length,
      roundsTotal: total,
      accuracy,
      medianRecallMs,
      bestStreak: state.bestStreak,
    },
  };
}
