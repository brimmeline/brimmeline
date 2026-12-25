import type { DrillSummary } from './types';

export const IGNITION_INHALE_MS = 1_050;
export const IGNITION_RELEASE_MS = 650;
export const IGNITION_BREATH_MS = IGNITION_INHALE_MS + IGNITION_RELEASE_MS;
export const IGNITION_RESET_INHALE_MS = 1_500;
export const IGNITION_RESET_MS = 3_500;
/** A 3-2-1 to get the hands in place before the first press. */
export const IGNITION_PREP_MS = 3_000;
export const IGNITION_SQUEEZE_MS = 5_000;
export const IGNITION_PRESS_RELEASE_MS = 3_000;
export const IGNITION_PRESS_MS = IGNITION_SQUEEZE_MS + IGNITION_PRESS_RELEASE_MS;
export const IGNITION_SET_BREATHS = 15;
export const IGNITION_SAMPLE_BREATHS = 8;
export const IGNITION_PRESSES = 3;
/** A tap is in sync from just before an inhale begins to halfway through it. */
export const IGNITION_SYNC_EARLY_MS = 250;
export const IGNITION_SYNC_LATE_MS = IGNITION_INHALE_MS / 2;

export type IgnitionPhase = 'set-1' | 'reset' | 'set-2' | 'prep' | 'press';
export type IgnitionStage = 'inhale' | 'release' | 'prepare' | 'squeeze' | 'let-go';

interface Segment {
  phase: IgnitionPhase;
  /** Breaths in a set, presses in the press block, 1 for the reset breath and the prep count. */
  count: number;
  unitMs: number;
}

const FULL_PLAN: readonly Segment[] = [
  { phase: 'set-1', count: IGNITION_SET_BREATHS, unitMs: IGNITION_BREATH_MS },
  { phase: 'reset', count: 1, unitMs: IGNITION_RESET_MS },
  { phase: 'set-2', count: IGNITION_SET_BREATHS, unitMs: IGNITION_BREATH_MS },
  { phase: 'prep', count: 1, unitMs: IGNITION_PREP_MS },
  { phase: 'press', count: IGNITION_PRESSES, unitMs: IGNITION_PRESS_MS },
];
const SAMPLE_PLAN: readonly Segment[] = [
  { phase: 'set-1', count: IGNITION_SAMPLE_BREATHS, unitMs: IGNITION_BREATH_MS },
  { phase: 'prep', count: 1, unitMs: IGNITION_PREP_MS },
  { phase: 'press', count: 1, unitMs: IGNITION_PRESS_MS },
];

const planFor = (sampleMode: boolean) => (sampleMode ? SAMPLE_PLAN : FULL_PLAN);
const isSet = (phase: IgnitionPhase) => phase === 'set-1' || phase === 'set-2';

export function ignitionTotalMs(sampleMode: boolean): number {
  return planFor(sampleMode).reduce((sum, { count, unitMs }) => sum + count * unitMs, 0);
}

export interface IgnitionState {
  sampleMode: boolean;
  /** The seated safety check has been accepted. Nothing runs before it. */
  acknowledged: boolean;
  running: boolean;
  finished: boolean;
  elapsedMs: number;
  /** Session-wide indexes of the brisk breaths tapped in time. */
  syncedBreaths: readonly number[];
  taps: number;
  lastTapSynced: boolean | null;
}

export function createIgnitionState(sampleMode = false): IgnitionState {
  return {
    sampleMode, acknowledged: false, running: false, finished: false, elapsedMs: 0,
    syncedBreaths: [], taps: 0, lastTapSynced: null,
  };
}

export function acknowledgeIgnition(state: IgnitionState): IgnitionState {
  return state.acknowledged ? state : { ...state, acknowledged: true, running: true };
}

export function toggleIgnition(state: IgnitionState): IgnitionState {
  return !state.acknowledged || state.finished ? state : { ...state, running: !state.running };
}

export function tickIgnition(state: IgnitionState, deltaMs: number): IgnitionState {
  if (!state.acknowledged || !state.running || state.finished || !Number.isFinite(deltaMs) || deltaMs <= 0) return state;
  const totalMs = ignitionTotalMs(state.sampleMode);
  let boundaryMs = 0;
  for (const { count, unitMs } of planFor(state.sampleMode)) {
    boundaryMs += count * unitMs;
    if (boundaryMs > state.elapsedMs) break;
  }
  const elapsedMs = Math.min(boundaryMs, state.elapsedMs + deltaMs);
  const finished = elapsedMs === totalMs;
  return { ...state, elapsedMs, finished, running: !finished };
}

export interface IgnitionView {
  phase: IgnitionPhase;
  stage: IgnitionStage;
  /** Position within the phase: which breath or press, from 0. */
  index: number;
  count: number;
  /** Session-wide index of the first breath in this set. */
  firstBreath: number;
  /** 0..1 through the current stage. */
  stageProgress: number;
  /** 0..1 lung level in the breathing phases, muscle tension in the press phase. */
  level: number;
  breathsCompleted: number;
  pressesCompleted: number;
  completedPhases: number;
}

const ease = (p: number) => 0.5 - 0.5 * Math.cos(Math.PI * p);

/** Everything on screen follows from elapsed time alone. */
export function viewIgnition({ sampleMode, elapsedMs }: IgnitionState): IgnitionView {
  const plan = planFor(sampleMode);
  let startMs = 0;
  let breathsCompleted = 0;
  let completedPhases = 0;
  for (const [i, { phase, count, unitMs }] of plan.entries()) {
    const localMs = elapsedMs - startMs;
    const over = localMs >= count * unitMs;
    if (over && i < plan.length - 1) {
      startMs += count * unitMs;
      if (isSet(phase)) breathsCompleted += count;
      if (isSet(phase)) completedPhases++; // the reset breath and prep count only lead into the next phase
      continue;
    }
    const index = over ? count - 1 : Math.floor(localMs / unitMs);
    const unitElapsedMs = localMs - index * unitMs;
    if (phase === 'prep') {
      const stageProgress = unitElapsedMs / unitMs;
      return {
        phase, stage: 'prepare', index, count, firstBreath: breathsCompleted, stageProgress, level: 0,
        breathsCompleted, pressesCompleted: 0, completedPhases,
      };
    }
    const activeMs = phase === 'press' ? IGNITION_SQUEEZE_MS : phase === 'reset' ? IGNITION_RESET_INHALE_MS : IGNITION_INHALE_MS;
    const rising = unitElapsedMs < activeMs;
    const stageProgress = rising ? unitElapsedMs / activeMs : Math.min(1, (unitElapsedMs - activeMs) / (unitMs - activeMs));
    const rise = phase === 'press' ? stageProgress : ease(stageProgress);
    return {
      phase,
      stage: phase === 'press' ? (rising ? 'squeeze' : 'let-go') : rising ? 'inhale' : 'release',
      index,
      count,
      firstBreath: breathsCompleted,
      stageProgress,
      level: rising ? rise : 1 - rise,
      breathsCompleted: breathsCompleted + (isSet(phase) ? index : 0),
      // A press counts once its five-second squeeze is held to the end.
      pressesCompleted: phase === 'press' ? index + (rising ? 0 : 1) : 0,
      completedPhases: completedPhases + (over ? 1 : 0),
    };
  }
  throw new Error('Ignition plan is empty');
}

/** Session times at which each brisk inhale begins. */
export function ignitionBreathOnsets(sampleMode: boolean): number[] {
  const onsets: number[] = [];
  let startMs = 0;
  for (const { phase, count, unitMs } of planFor(sampleMode)) {
    if (isSet(phase)) for (let i = 0; i < count; i++) onsets.push(startMs + i * unitMs);
    startMs += count * unitMs;
  }
  return onsets;
}

export function tapIgnition(state: IgnitionState): IgnitionState {
  if (!state.acknowledged || !state.running || state.finished || !isSet(viewIgnition(state).phase)) return state;
  const breath = ignitionBreathOnsets(state.sampleMode).findIndex((onset) => (
    state.elapsedMs >= onset - IGNITION_SYNC_EARLY_MS && state.elapsedMs <= onset + IGNITION_SYNC_LATE_MS
  ));
  if (breath < 0) return { ...state, taps: state.taps + 1, lastTapSynced: false };
  if (state.syncedBreaths.includes(breath)) return state;
  return { ...state, taps: state.taps + 1, lastTapSynced: true, syncedBreaths: [...state.syncedBreaths, breath] };
}

/** Whole seconds left in the prep count: 3, 2, 1. */
export const ignitionPrepCount = ({ stageProgress }: IgnitionView) =>
  Math.max(1, IGNITION_PREP_MS / 1_000 - Math.floor(stageProgress * (IGNITION_PREP_MS / 1_000)));

export function summarizeIgnition(state: IgnitionState, durationSec: number, earlyExit: boolean): DrillSummary {
  const { breathsCompleted, pressesCompleted, completedPhases } = viewIgnition(state);
  const synced = state.syncedBreaths.filter((breath) => breath < breathsCompleted).length;
  const syncPct = breathsCompleted > 0 ? Math.round((synced / breathsCompleted) * 100) : 0;
  return {
    drillId: 'ignition',
    durationSec,
    earlyExit,
    metricLabel: [
      `${breathsCompleted} breath${breathsCompleted === 1 ? '' : 's'}`,
      `${pressesCompleted} press${pressesCompleted === 1 ? '' : 'es'}`,
      state.taps > 0 && `${synced} tap${synced === 1 ? '' : 's'} in sync`, // tapping is optional
    ].filter(Boolean).join(' · '),
    metrics: { breathsCompleted, pressesCompleted, tapsInSync: synced, syncPct, completedPhases },
  };
}
