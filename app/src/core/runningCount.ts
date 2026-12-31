import { createDrillSeed, drawDrillRandom } from './drillRandom';
import type { DrillSummary, Rng } from './types';

export type CountSkin = 'symbols' | 'cards';
export type CountPace = 'steady' | 'brisk' | 'fast';
export const COUNT_LEVEL_MS = [1200, 1050, 920, 820, 740, 660] as const;
export const COUNT_PACES: Record<CountPace, {
  id: CountPace;
  label: string;
  ms: readonly number[];
}> = {
  steady: { id: 'steady', label: 'Steady', ms: COUNT_LEVEL_MS },
  brisk: { id: 'brisk', label: 'Brisk', ms: [900, 790, 700, 620, 550, 490] },
  fast: { id: 'fast', label: 'Fast', ms: [680, 600, 530, 470, 420, 380] },
};
export const RUNNING_COUNT_MS = 75_000;
export const COUNT_GAP_MS = 200;
export const COUNT_REVIEW_MS = 2800;
export const COUNT_REVIEW_GUARD_MS = 350;
export const COUNT_SAMPLE_RUNS = 3;

export interface DeadStopTick {
  label: string;
  delta: number;
  trigger: boolean;
  runningTotal: number;
  activeTarget: readonly number[];
}

interface CountRun {
  seed: number;
  target: readonly number[];
  rule: { label: string; target: readonly number[] } | null;
  sequence: readonly DeadStopTick[];
  crossingIndex: number;
}

export interface RunningCountState {
  phase: 'idle' | 'brief' | 'stream' | 'review' | 'done';
  skin: CountSkin;
  pace: CountPace;
  sample: boolean;
  seed: number;
  level: number;
  peakLevel: number;
  cleanLandings: number;
  elapsedMs: number;
  updatedAtMs: number;
  flipAtMs: number;
  reviewAtMs: number;
  run: CountRun | null;
  tape: readonly DeadStopTick[];
  outcome: 'landed' | 'early' | 'late' | 'missed' | null;
  symbolsOff: number;
  exactStops: number;
  stopsTotal: number;
  missedCrossings: number;
  flipsSeen: number;
}

export function createRunningCountState(sample = false, seed?: number | Rng): RunningCountState {
  return {
    phase: 'idle', skin: 'symbols', pace: 'steady', sample, seed: typeof seed === 'number' ? seed >>> 0 : createDrillSeed(seed),
    level: 1, peakLevel: 1, cleanLandings: 0, elapsedMs: 0, updatedAtMs: 0, flipAtMs: 0, reviewAtMs: 0,
    run: null, tape: [], outcome: null, symbolsOff: 0,
    exactStops: 0, stopsTotal: 0, missedCrossings: 0, flipsSeen: 0,
  };
}

export function countStepMs(state: Pick<RunningCountState, 'pace' | 'level'>): number {
  const table = COUNT_PACES[state.pace].ms;
  return table[Math.max(0, Math.min(table.length - 1, state.level - 1))];
}

const LOW = ['2', '3', '4', '5', '6'];
const NEUTRAL = ['7', '8', '9'];
const HIGH = ['10', 'J', 'Q', 'K'];

/** Choose the crossing first. Each random step must leave enough slots to reach it,
 * including the reserved trigger (an Ace still counts as −1). No retries or fallback runs. */
function brief(state: RunningCountState): RunningCountState {
  const { level, skin } = state;
  let seed = state.seed;
  const random = () => {
    const next = drawDrillRandom(seed);
    seed = next.seed;
    return next.draw;
  };
  const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)];
  const cards = skin === 'cards';
  const dual = level === 2 || level >= 4;
  const lengthDraw = 8 + Math.floor(random() * 9);
  const target = dual ? [3, -3] : [pick([3, level === 3 ? -2 : -3])];
  const triggers = level >= 3 && random() < 0.6;
  const shift = pick([4, 5]);
  const rule = level < 3 ? null : {
    label: cards ? 'A' : '◆',
    target: dual ? [shift, -shift] : [target[0] > 0 ? 5 : -4],
  };
  const triggerDelta = cards ? -1 : 0;
  const goal = pick(rule && triggers ? rule.target : target);
  const minimum = triggers ? 1 + Math.abs(goal - triggerDelta) : Math.abs(goal);
  const first = Math.max(4, minimum);
  const crossingStep = first + Math.floor(random() * (10 - first));
  // Even the latest trigger must leave a path from just inside the old boundary
  // to the new one. Extra neutral or reverse steps can push it later in the run.
  const inside = Math.sign(goal) * (Math.abs(target[0]) - 1);
  const afterTrigger = Math.abs(goal - inside - triggerDelta);
  const triggerIndex = triggers ? Math.floor(random() * (crossingStep - afterTrigger)) : -1;
  const length = Math.max(crossingStep + 2, lengthDraw);
  const sequence: DeadStopTick[] = [];
  let runningTotal = 0;
  let activeTarget = target;
  for (let i = 0; i < length; i++) {
    const trigger = i === triggerIndex;
    let label: string;
    let delta: number;
    if (trigger && rule) {
      activeTarget = rule.target;
      delta = triggerDelta;
      label = rule.label;
    } else {
      const remaining = crossingStep - i - 1;
      const reserved = i < triggerIndex;
      const options = [-1, 0, 1].filter((step) => {
        const next = runningTotal + step;
        if (remaining === 0) return next === goal;
        // Keep the two overshoot ticks distinct from a landing, even after a neutral flip.
        if (activeTarget.includes(next)) return false;
        if (remaining < 0) return true;
        const distance = Math.abs(goal - next - (reserved ? triggerDelta : 0));
        return distance <= remaining - Number(reserved);
      });
      delta = pick(options);
      label = cards
        ? pick(delta > 0 ? LOW : delta === 0 ? NEUTRAL : rule ? HIGH : [...HIGH, 'A'])
        : ['▼', '·', '▲'][delta + 1];
    }
    runningTotal += delta;
    sequence.push({ label, delta, trigger, runningTotal, activeTarget });
  }
  return {
    ...state, phase: 'brief', seed, tape: [], outcome: null, symbolsOff: 0,
    run: { seed: state.seed, target, rule, sequence, crossingIndex: crossingStep - 1 },
  };
}

export function setCountSkin(state: RunningCountState, skin: CountSkin, _now: number): RunningCountState {
  if (skin === state.skin) return state;
  if (state.phase === 'idle') return { ...state, skin };
  if (state.phase === 'brief' && state.run) return brief({ ...state, skin, seed: state.run.seed });
  return state;
}

export function setCountPace(state: RunningCountState, pace: CountPace): RunningCountState {
  if (pace === state.pace) return state;
  if (state.phase === 'idle' || state.phase === 'brief') return { ...state, pace };
  return state;
}

export function startRunningCount(state: RunningCountState, _now: number): RunningCountState {
  return state.phase === 'idle' ? brief(state) : state;
}

export function launchRunningCountStream(state: RunningCountState, now: number): RunningCountState {
  if (state.phase !== 'brief' || !state.run) return state;
  return {
    ...state, phase: 'stream', updatedAtMs: now, flipAtMs: now, tape: [state.run.sequence[0]], flipsSeen: state.flipsSeen + 1,
  };
}

export function isCountFlipBlank(state: RunningCountState, now: number): boolean {
  const end = state.flipAtMs + countStepMs(state);
  return state.phase === 'stream' && now >= end - COUNT_GAP_MS && now < end;
}

/** The next visible change on the drill clock, shared by both renderers. */
export function nextCountUpdate(state: RunningCountState): number | null {
  if (state.phase === 'review') return state.reviewAtMs + COUNT_REVIEW_MS;
  if (state.phase !== 'stream') return null;
  const end = state.flipAtMs + countStepMs(state);
  const edge = isCountFlipBlank(state, state.updatedAtMs) ? end : end - COUNT_GAP_MS;
  const left = RUNNING_COUNT_MS - state.elapsedMs;
  if (state.sample || left <= 0) return edge;
  const untilSecond = Math.max(1, left % 1000 || 1000);
  return Math.min(edge, state.updatedAtMs + untilSecond);
}

function review(state: RunningCountState, now: number, missed: boolean): RunningCountState {
  const tick = state.tape.at(-1)!;
  const offset = state.tape.length - 1 - state.run!.crossingIndex;
  const landed = !missed && tick.activeTarget.includes(tick.runningTotal);
  const clean = landed ? state.cleanLandings + 1 : 0;
  const level = Math.max(1, Math.min(COUNT_LEVEL_MS.length, state.level + (landed ? Number(clean === 2) : -1)));
  return {
    ...state, phase: 'review', reviewAtMs: now, level, peakLevel: Math.max(state.peakLevel, level),
    cleanLandings: clean === 2 ? 0 : clean,
    outcome: missed ? 'missed' : landed ? 'landed' : offset < 0 ? 'early' : 'late',
    symbolsOff: Math.abs(offset), stopsTotal: state.stopsTotal + 1,
    exactStops: state.exactStops + Number(landed), missedCrossings: state.missedCrossings + Number(missed),
  };
}

/** Include the projected path to the crossing after an early stop, without counting unseen flips. */
export function countReviewTape(state: RunningCountState): readonly DeadStopTick[] {
  return state.run && state.outcome === 'early'
    ? state.run.sequence.slice(0, state.run.crossingIndex + 1) : state.tape;
}

export const isCountTimeUp = (state: RunningCountState) =>
  !state.sample && state.elapsedMs >= RUNNING_COUNT_MS;

export function continueRunningCount(state: RunningCountState, now: number): RunningCountState {
  if (state.phase !== 'review' || now < state.reviewAtMs + COUNT_REVIEW_GUARD_MS) return state;
  if (isCountTimeUp(state) || (state.sample && state.stopsTotal >= COUNT_SAMPLE_RUNS)) {
    return { ...state, phase: 'done' };
  }
  return brief(state);
}

export function tickRunningCount(state: RunningCountState, now: number): RunningCountState {
  if (state.phase === 'review' && now >= state.reviewAtMs + COUNT_REVIEW_MS) return continueRunningCount(state, now);
  if (state.phase !== 'stream' || !state.run) return state;
  const cadence = countStepMs(state);
  if (now <= state.updatedAtMs) return state;
  const { sequence, crossingIndex } = state.run;
  const limit = Math.min(sequence.length, crossingIndex + 3);
  // Charge only active time, up to the instant of an automatic miss. The last run
  // keeps its cadence even when the session clock has reached zero.
  // Compare absolute deadlines so a fractional launch time can't round a due flip back into its gap.
  let count = state.tape.length;
  let flipAtMs = state.flipAtMs;
  while (count < limit && now >= flipAtMs + cadence) {
    count++;
    flipAtMs += cadence;
  }
  const updatedAtMs = count === limit ? flipAtMs : now;
  const elapsed = state.elapsedMs + (updatedAtMs - state.updatedAtMs);
  const elapsedMs = state.sample ? elapsed : Math.min(elapsed, RUNNING_COUNT_MS);
  if (count === state.tape.length) return { ...state, updatedAtMs, elapsedMs };
  const next = {
    ...state, tape: sequence.slice(0, count), flipAtMs, updatedAtMs, elapsedMs,
    flipsSeen: state.flipsSeen + (count - state.tape.length),
  };
  return count === limit ? review(next, now, true) : next;
}

export function stopRunningCount(state: RunningCountState, now: number): RunningCountState {
  if (state.phase !== 'stream') return state;
  const next = tickRunningCount(state, now);
  if (next.phase !== 'stream') return next;
  return review(next, now, false);
}

export const countSigned = (n: number) => n > 0 ? `+${n}` : String(n).replace('-', '−');
export const countTarget = (values: readonly number[]) => values.map(countSigned).join(' OR ');

export function countVerdict(state: RunningCountState): string {
  const { outcome, symbolsOff } = state;
  if (outcome === 'missed') return `Passed target at step ${state.run!.crossingIndex + 1}`;
  if (outcome === 'landed') return `Exact stop · ${countSigned(state.tape.at(-1)!.runningTotal)}`;
  return outcome ? `${symbolsOff} step${symbolsOff === 1 ? '' : 's'} ${outcome}` : '';
}

export function summarizeRunningCount(state: RunningCountState) {
  const { peakLevel, exactStops, stopsTotal, missedCrossings, flipsSeen, pace, skin } = state;
  const paceRank = pace === 'fast' ? 3 : pace === 'brisk' ? 2 : 1;
  const extraLabel = [
    pace !== 'steady' ? COUNT_PACES[pace].label : '',
    skin === 'cards' ? 'Hi-Lo cards' : '',
  ].filter(Boolean).join(' · ');
  return {
    drillId: 'running-count',
    tier: skin === 'cards' ? `${pace}-cards` : pace,
    durationSec: Math.round(state.elapsedMs / 1000), earlyExit: state.phase !== 'done',
    metricLabel: `${exactStops}/${stopsTotal} landed · Peak L${peakLevel}${extraLabel ? ` · ${extraLabel}` : ''}`,
    metrics: {
      exactStops, stopsTotal, missedCrossings, peakLevel, peakRung: peakLevel,
      probesCorrect: exactStops, probesTotal: stopsTotal, accuracy: stopsTotal ? exactStops / stopsTotal : 0, flipsSeen,
      ...(pace !== 'steady' ? { paceRank } : {}),
      ...(skin === 'cards' ? { skinCards: 1 } : {}),
    },
  } satisfies DrillSummary;
}
