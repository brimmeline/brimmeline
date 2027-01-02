import type { DrillSummary } from './types';

export type IgnitionMode = 'energize' | 'settle';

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

/** Settle mode: calm cyclic physiological sighs (double inhale + long slow exhale, zero breath holds). */
export const SETTLE_INHALE1_MS = 2_400;
export const SETTLE_INHALE2_MS = 1_100;
export const SETTLE_EXHALE_MS = 6_000;
export const SETTLE_REST_MS = 500;
export const SETTLE_CYCLE_MS = SETTLE_INHALE1_MS + SETTLE_INHALE2_MS + SETTLE_EXHALE_MS + SETTLE_REST_MS;
export const SETTLE_CYCLES = 6;
export const SETTLE_SAMPLE_CYCLES = 3;

/** A tap is in sync from just before an inhale begins to halfway through it. */
export const IGNITION_SYNC_EARLY_MS = 250;
export const IGNITION_SYNC_LATE_MS = IGNITION_INHALE_MS / 2;

export type IgnitionPhase = 'set-1' | 'reset' | 'set-2' | 'prep' | 'press' | 'settle';
export type IgnitionStage = 'inhale' | 'inhale-2' | 'release' | 'rest' | 'prepare' | 'squeeze' | 'let-go';

interface Segment {
  phase: IgnitionPhase;
  /** Breaths in a set, presses in the press block, cycles in settle, 1 for reset and prep. */
  count: number;
  unitMs: number;
}

const FULL_ENERGIZE_PLAN: readonly Segment[] = [
  { phase: 'set-1', count: IGNITION_SET_BREATHS, unitMs: IGNITION_BREATH_MS },
  { phase: 'reset', count: 1, unitMs: IGNITION_RESET_MS },
  { phase: 'set-2', count: IGNITION_SET_BREATHS, unitMs: IGNITION_BREATH_MS },
  { phase: 'prep', count: 1, unitMs: IGNITION_PREP_MS },
  { phase: 'press', count: IGNITION_PRESSES, unitMs: IGNITION_PRESS_MS },
];
const SAMPLE_ENERGIZE_PLAN: readonly Segment[] = [
  { phase: 'set-1', count: IGNITION_SAMPLE_BREATHS, unitMs: IGNITION_BREATH_MS },
  { phase: 'prep', count: 1, unitMs: IGNITION_PREP_MS },
  { phase: 'press', count: 1, unitMs: IGNITION_PRESS_MS },
];
const FULL_SETTLE_PLAN: readonly Segment[] = [
  { phase: 'settle', count: SETTLE_CYCLES, unitMs: SETTLE_CYCLE_MS },
];
const SAMPLE_SETTLE_PLAN: readonly Segment[] = [
  { phase: 'settle', count: SETTLE_SAMPLE_CYCLES, unitMs: SETTLE_CYCLE_MS },
];

const planFor = (sampleMode: boolean, mode: IgnitionMode = 'energize') =>
  mode === 'settle'
    ? (sampleMode ? SAMPLE_SETTLE_PLAN : FULL_SETTLE_PLAN)
    : (sampleMode ? SAMPLE_ENERGIZE_PLAN : FULL_ENERGIZE_PLAN);

const isBreathingSet = (phase: IgnitionPhase) => phase === 'set-1' || phase === 'set-2' || phase === 'settle';

export function ignitionTotalMs(sampleMode: boolean, mode: IgnitionMode = 'energize'): number {
  return planFor(sampleMode, mode).reduce((sum, { count, unitMs }) => sum + count * unitMs, 0);
}

export interface IgnitionState {
  mode: IgnitionMode;
  sampleMode: boolean;
  /** The seated safety check has been accepted. Nothing runs before it. */
  acknowledged: boolean;
  running: boolean;
  finished: boolean;
  elapsedMs: number;
  /** Session-wide indexes of the breaths tapped in time. */
  syncedBreaths: readonly number[];
  /** Absolute ms offsets of optional rhythm taps from the nearest breath onset. */
  tapOffsetsMs: readonly number[];
  /** Signed ms offsets of optional taps recorded ONLY during unguided carry windows (- early, + late). */
  carrySignedOffsetsMs: readonly number[];
  taps: number;
  lastTapSynced: boolean | null;
}

export function createIgnitionState(sampleMode = false, mode: IgnitionMode = 'energize'): IgnitionState {
  return {
    mode, sampleMode, acknowledged: false, running: false, finished: false, elapsedMs: 0,
    syncedBreaths: [], tapOffsetsMs: [], carrySignedOffsetsMs: [], taps: 0, lastTapSynced: null,
  };
}

export function setIgnitionMode(state: IgnitionState, mode: IgnitionMode): IgnitionState {
  if (state.acknowledged || state.mode === mode) return state;
  return createIgnitionState(state.sampleMode, mode);
}

export function acknowledgeIgnition(state: IgnitionState): IgnitionState {
  return state.acknowledged ? state : { ...state, acknowledged: true, running: true };
}

export function toggleIgnition(state: IgnitionState): IgnitionState {
  return !state.acknowledged || state.finished ? state : { ...state, running: !state.running };
}

export function tickIgnition(state: IgnitionState, deltaMs: number): IgnitionState {
  if (!state.acknowledged || !state.running || state.finished || !Number.isFinite(deltaMs) || deltaMs <= 0) return state;
  const totalMs = ignitionTotalMs(state.sampleMode, state.mode);
  let boundaryMs = 0;
  for (const { count, unitMs } of planFor(state.sampleMode, state.mode)) {
    boundaryMs += count * unitMs;
    if (boundaryMs > state.elapsedMs) break;
  }
  const elapsedMs = Math.min(boundaryMs, state.elapsedMs + deltaMs);
  const finished = elapsedMs === totalMs;
  return { ...state, elapsedMs, finished, running: !finished };
}

export interface IgnitionView {
  mode: IgnitionMode;
  phase: IgnitionPhase;
  stage: IgnitionStage;
  /** Position within the phase: which breath, cycle, or press, from 0. */
  index: number;
  count: number;
  /** Session-wide index of the first breath in this set. */
  firstBreath: number;
  /** 0..1 through the current stage. */
  stageProgress: number;
  /** 0..1 lung level in the breathing phases, muscle tension in the press phase. */
  level: number;
  /** False during the middle fade-out cadence carry window so the user holds tempo internally. */
  guided: boolean;
  breathsCompleted: number;
  pressesCompleted: number;
  completedPhases: number;
}

const ease = (p: number) => 0.5 - 0.5 * Math.cos(Math.PI * p);

function isGuided(phase: IgnitionPhase, index: number, count: number): boolean {
  if (phase === 'set-1' || phase === 'set-2') {
    // Full 15-breath set: carry breaths 6–10 unassisted; 8-breath sample: carry breaths 4–6.
    return count >= 15 ? (index < 5 || index >= 10) : (index < 3 || index >= 6);
  }
  if (phase === 'settle') {
    // Full 6-cycle settle: carry cycles 3–4 unassisted; 3-cycle sample: carry cycle 2.
    return count >= 6 ? (index < 2 || index >= 4) : index !== 1;
  }
  return true;
}

/** Everything on screen follows from elapsed time alone. */
export function viewIgnition({ sampleMode, mode, elapsedMs }: IgnitionState): IgnitionView {
  const plan = planFor(sampleMode, mode);
  let startMs = 0;
  let breathsCompleted = 0;
  let completedPhases = 0;
  for (const [i, { phase, count, unitMs }] of plan.entries()) {
    const localMs = elapsedMs - startMs;
    const over = localMs >= count * unitMs;
    if (over && i < plan.length - 1) {
      startMs += count * unitMs;
      if (isBreathingSet(phase)) {
        breathsCompleted += count;
        completedPhases++;
      }
      continue;
    }
    const index = over ? count - 1 : Math.floor(localMs / unitMs);
    const unitElapsedMs = over ? unitMs : localMs - index * unitMs;
    const guided = isGuided(phase, index, count);

    if (phase === 'settle') {
      let stage: IgnitionStage;
      let stageProgress: number;
      let level: number;
      if (unitElapsedMs < SETTLE_INHALE1_MS) {
        stage = 'inhale';
        stageProgress = unitElapsedMs / SETTLE_INHALE1_MS;
        level = 0.72 * ease(stageProgress);
      } else if (unitElapsedMs < SETTLE_INHALE1_MS + SETTLE_INHALE2_MS) {
        stage = 'inhale-2';
        stageProgress = (unitElapsedMs - SETTLE_INHALE1_MS) / SETTLE_INHALE2_MS;
        level = 0.72 + 0.28 * ease(stageProgress);
      } else if (unitElapsedMs < SETTLE_INHALE1_MS + SETTLE_INHALE2_MS + SETTLE_EXHALE_MS) {
        stage = 'release';
        stageProgress = (unitElapsedMs - SETTLE_INHALE1_MS - SETTLE_INHALE2_MS) / SETTLE_EXHALE_MS;
        level = 1 - ease(stageProgress);
      } else {
        stage = 'rest';
        stageProgress = Math.min(1, (unitElapsedMs - SETTLE_INHALE1_MS - SETTLE_INHALE2_MS - SETTLE_EXHALE_MS) / SETTLE_REST_MS);
        level = 0;
      }
      return {
        mode, phase, stage, index, count, firstBreath: 0, stageProgress, level, guided,
        breathsCompleted: over ? count : index,
        pressesCompleted: 0,
        completedPhases: over ? 1 : 0,
      };
    }

    if (phase === 'prep') {
      const stageProgress = unitElapsedMs / unitMs;
      return {
        mode, phase, stage: 'prepare', index, count, firstBreath: breathsCompleted, stageProgress, level: 0, guided: true,
        breathsCompleted, pressesCompleted: 0, completedPhases,
      };
    }
    const activeMs = phase === 'press' ? IGNITION_SQUEEZE_MS : phase === 'reset' ? IGNITION_RESET_INHALE_MS : IGNITION_INHALE_MS;
    const rising = unitElapsedMs < activeMs;
    const stageProgress = rising ? unitElapsedMs / activeMs : Math.min(1, (unitElapsedMs - activeMs) / (unitMs - activeMs));
    const rise = phase === 'press' ? stageProgress : ease(stageProgress);
    return {
      mode,
      phase,
      stage: phase === 'press' ? (rising ? 'squeeze' : 'let-go') : rising ? 'inhale' : 'release',
      index,
      count,
      firstBreath: breathsCompleted,
      stageProgress,
      level: rising ? rise : 1 - rise,
      guided,
      breathsCompleted: breathsCompleted + (isBreathingSet(phase) ? index : 0),
      // A press counts once its five-second squeeze is held to the end.
      pressesCompleted: phase === 'press' ? index + (rising ? 0 : 1) : 0,
      completedPhases: completedPhases + (over ? 1 : 0),
    };
  }
  throw new Error('Ignition plan is empty');
}

/** Session times at which each breath or sigh cycle begins. */
export function ignitionBreathOnsets(sampleMode: boolean, mode: IgnitionMode = 'energize'): number[] {
  const onsets: number[] = [];
  let startMs = 0;
  for (const { phase, count, unitMs } of planFor(sampleMode, mode)) {
    if (isBreathingSet(phase)) for (let i = 0; i < count; i++) onsets.push(startMs + i * unitMs);
    startMs += count * unitMs;
  }
  return onsets;
}

/** True when the guide is hidden and all ticking breath counters/clocks should freeze cleanly. */
export function ignitionCarrySilent(state: IgnitionState, view: IgnitionView = viewIgnition(state)): boolean {
  return state.acknowledged && state.running && !state.finished && isBreathingSet(view.phase) && !view.guided;
}

export function tapIgnition(state: IgnitionState): IgnitionState {
  const view = viewIgnition(state);
  if (!state.acknowledged || !state.running || state.finished || !isBreathingSet(view.phase)) return state;
  const onsets = ignitionBreathOnsets(state.sampleMode, state.mode);
  const lateWindow = state.mode === 'settle' ? SETTLE_INHALE1_MS / 2 : IGNITION_SYNC_LATE_MS;
  const breath = onsets.findIndex((onset) => (
    state.elapsedMs >= onset - IGNITION_SYNC_EARLY_MS && state.elapsedMs <= onset + lateWindow
  ));
  let nearestOffset = Infinity;
  let signedOffset = 0;
  for (const onset of onsets) {
    const diff = state.elapsedMs - onset;
    const d = Math.abs(diff);
    if (d < nearestOffset) {
      nearestOffset = d;
      signedOffset = diff;
    }
  }
  const tapOffsetsMs = Number.isFinite(nearestOffset) ? [...state.tapOffsetsMs, Math.round(nearestOffset)] : state.tapOffsetsMs;
  const carrySignedOffsetsMs = !view.guided && Number.isFinite(nearestOffset)
    ? [...(state.carrySignedOffsetsMs ?? []), Math.round(signedOffset)]
    : (state.carrySignedOffsetsMs ?? []);
  if (breath < 0) return { ...state, taps: state.taps + 1, tapOffsetsMs, carrySignedOffsetsMs, lastTapSynced: false };
  if (state.syncedBreaths.includes(breath)) return state;
  return {
    ...state,
    taps: state.taps + 1,
    tapOffsetsMs,
    carrySignedOffsetsMs,
    lastTapSynced: true,
    syncedBreaths: [...state.syncedBreaths, breath],
  };
}

export function ignitionMeanDriftMs(state: IgnitionState): number | null {
  if (state.tapOffsetsMs.length === 0) return null;
  const total = state.tapOffsetsMs.reduce((sum, v) => sum + v, 0);
  return Math.round(total / state.tapOffsetsMs.length);
}

/** Signed mean tempo drift in ms during unguided carry windows only (- early, + late). */
export function ignitionCarryDriftMs(state: IgnitionState): number | null {
  const arr = state.carrySignedOffsetsMs ?? [];
  if (arr.length === 0) return null;
  return Math.round(arr.reduce((sum, v) => sum + v, 0) / arr.length);
}

/** Whole seconds left in the prep count: 3, 2, 1. */
export const ignitionPrepCount = ({ stageProgress }: IgnitionView) =>
  Math.max(1, IGNITION_PREP_MS / 1_000 - Math.floor(stageProgress * (IGNITION_PREP_MS / 1_000)));

export function summarizeIgnition(state: IgnitionState, durationSec: number, earlyExit: boolean): DrillSummary {
  const { breathsCompleted, pressesCompleted, completedPhases } = viewIgnition(state);
  const synced = state.syncedBreaths.filter((breath) => breath < breathsCompleted).length;
  const syncPct = breathsCompleted > 0 ? Math.round((synced / breathsCompleted) * 100) : 0;
  const driftMs = ignitionMeanDriftMs(state);
  const carryDriftMs = ignitionCarryDriftMs(state);
  const modeLabel = state.mode === 'settle' ? 'Settle' : 'Energize';
  const carryLabel = carryDriftMs === null ? null
    : carryDriftMs === 0 ? 'carry on beat'
      : `carry ${(Math.abs(carryDriftMs) / 1000).toFixed(2)}s ${carryDriftMs < 0 ? 'early' : 'late'}`;
  return {
    drillId: 'ignition',
    tier: state.mode,
    durationSec,
    earlyExit,
    metricLabel: [
      state.mode === 'settle'
        ? `${breathsCompleted} sigh${breathsCompleted === 1 ? '' : 's'}`
        : `${breathsCompleted} breath${breathsCompleted === 1 ? '' : 's'}`,
      state.mode === 'energize' && `${pressesCompleted} press${pressesCompleted === 1 ? '' : 'es'}`,
      carryLabel ?? (state.taps > 0 && driftMs !== null && `tempo drift ±${driftMs} ms`),
      modeLabel,
    ].filter(Boolean).join(' · '),
    metrics: {
      breathsCompleted,
      pressesCompleted,
      tapsInSync: synced,
      syncPct,
      completedPhases,
      ...(carryDriftMs !== null ? { carryDriftMs } : {}),
    },
  };
}
