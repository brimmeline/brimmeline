import type { Clock, InputMethod, ProbeSide, ProbeSummary, ProbeTrialResult, ProbeTrialSpec, Rng } from './types';

export interface ProbeState {
  inputMethod: InputMethod;
  trials: ProbeTrialSpec[];
  results: ProbeTrialResult[];
  trialIndex: number;
  phase: 'ready' | 'delay' | 'stimulus' | 'paused' | 'finished';
  nowMs: number;
  remainingDelayMs: number;
  stimulusOnsetMs: number | null;
}

const PRACTICE_TRIALS = 3;
const SCORED_TRIALS = 12;
const MIN_DELAY_MS = 550;
const MAX_DELAY_MS = 1_250;
const MIN_RESPONSE_MS = 140;
const MAX_RESPONSE_MS = 1_500;
const defaultRng: Rng = () => Math.random();

export function createProbeState(inputMethod: InputMethod, rng: Rng = defaultRng): ProbeState {
  const trials = Array.from({ length: PRACTICE_TRIALS + SCORED_TRIALS }, (_, index): ProbeTrialSpec => {
    const side = rng() < 0.5 ? 'left' : 'right';
    return {
      index,
      isPractice: index < PRACTICE_TRIALS,
      side,
      symbol: side === 'left' ? 'L' : 'R',
      delayMs: MIN_DELAY_MS + Math.floor(rng() * (MAX_DELAY_MS - MIN_DELAY_MS + 1)),
    };
  });

  return {
    inputMethod,
    trials,
    results: [],
    trialIndex: 0,
    phase: 'ready',
    nowMs: 0,
    remainingDelayMs: trials[0].delayMs,
    stimulusOnsetMs: null,
  };
}

/** Start or resume. Use the same clock for this anchor and response timestamps. */
export function startProbe(state: ProbeState, now: number | Clock = state.nowMs): ProbeState {
  if (state.phase !== 'ready' && state.phase !== 'paused') return state;
  const nowMs = typeof now === 'function' ? now() : now;
  return Number.isFinite(nowMs) ? { ...state, phase: 'delay', nowMs } : state;
}

function completeTrial(
  state: ProbeState,
  status: ProbeTrialResult['status'],
  responseSide: ProbeSide | null = null,
  rtMs: number | null = null,
): ProbeState {
  const { index, isPractice, side } = state.trials[state.trialIndex];
  const trialIndex = state.trialIndex + 1;
  const nextTrial = state.trials[trialIndex];
  return {
    ...state,
    results: [...state.results, { index, isPractice, side, responseSide, rtMs, status }],
    trialIndex,
    phase: nextTrial ? 'delay' : 'finished',
    remainingDelayMs: nextTrial?.delayMs ?? 0,
    stimulusOnsetMs: null,
  };
}

export function tickProbe(state: ProbeState, deltaMs: number): ProbeState {
  if (!Number.isFinite(deltaMs) || deltaMs <= 0) return state;

  const nowMs = state.nowMs + deltaMs;
  if (!Number.isFinite(nowMs)) return state;
  if (state.phase === 'delay') {
    return { ...state, nowMs, remainingDelayMs: Math.max(0, state.remainingDelayMs - deltaMs) };
  }
  if (state.phase === 'stimulus' && state.stimulusOnsetMs !== null) {
    const next = { ...state, nowMs };
    return nowMs - state.stimulusOnsetMs > MAX_RESPONSE_MS ? completeTrial(next, 'timeout') : next;
  }
  return state;
}

/** Call on the frame that presents the stimulus, using the same clock as responses. */
export function presentProbeStimulus(state: ProbeState, presentedAtMs: number): ProbeState {
  if (state.phase !== 'delay' || !Number.isFinite(presentedAtMs) || presentedAtMs < state.nowMs
    || presentedAtMs - state.nowMs < state.remainingDelayMs) {
    return state;
  }
  return { ...state, phase: 'stimulus', nowMs: presentedAtMs, remainingDelayMs: 0, stimulusOnsetMs: presentedAtMs };
}

export function matchesProbeInputMethod(expected: InputMethod, actual: InputMethod): boolean {
  return expected === actual;
}

export function respondProbe(state: ProbeState, side: ProbeSide, nowMs: number, method: InputMethod = state.inputMethod): ProbeState {
  if (state.phase !== 'delay' && state.phase !== 'stimulus') return state;
  if (!matchesProbeInputMethod(state.inputMethod, method) || !Number.isFinite(nowMs) || nowMs < state.nowMs) return state;
  const atResponse = { ...state, nowMs };

  if (state.stimulusOnsetMs === null) return completeTrial(atResponse, 'too-early', side);
  const rtMs = nowMs - state.stimulusOnsetMs;
  if (rtMs < MIN_RESPONSE_MS) return completeTrial(atResponse, 'too-early', side, rtMs);
  if (rtMs > MAX_RESPONSE_MS) return completeTrial(atResponse, 'timeout');
  const status = side === state.trials[state.trialIndex].side ? 'correct' : 'wrong';
  return completeTrial(atResponse, status, side, rtMs);
}

export function pauseProbeForOverlay(state: ProbeState): ProbeState {
  if (state.phase === 'delay') return { ...state, phase: 'paused' };
  if (state.phase !== 'stimulus') return state;
  const next = completeTrial(state, 'interrupted');
  return next.phase === 'finished' ? next : { ...next, phase: 'paused' };
}

/** Resume on an explicit start action after closing the overlay. */
export function resumeProbeFromOverlay(state: ProbeState, now: number | Clock = state.nowMs): ProbeState {
  return state.phase === 'paused' ? startProbe(state, now) : state;
}

/** Visibility interruptions discard the exposed trial just like help overlays do. */
export const interruptProbeTrial = pauseProbeForOverlay;

// Linear interpolation between adjacent order statistics, including for small samples.
export function percentile(sorted: readonly number[], fraction: number): number {
  const index = (sorted.length - 1) * fraction;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const weight = index - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

export function summarizeProbe(state: ProbeState): ProbeSummary {
  const scored = state.results.filter((trial) => !trial.isPractice);
  const included = scored.filter((trial) => trial.status !== 'interrupted');
  const correctTimes = included.flatMap((trial) => (
    trial.status === 'correct' && trial.rtMs !== null ? [trial.rtMs] : []
  )).sort((first, second) => first - second);
  const validCorrect = correctTimes.length;

  return {
    inputMethod: state.inputMethod,
    totalScored: scored.length,
    validCorrect,
    accuracy: included.length ? validCorrect / included.length : 0,
    medianMs: validCorrect ? percentile(correctTimes, 0.5) : null,
    iqrMs: validCorrect ? percentile(correctTimes, 0.75) - percentile(correctTimes, 0.25) : null,
    insufficient: validCorrect < 4,
  };
}
