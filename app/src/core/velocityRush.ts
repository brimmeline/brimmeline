import { createDrillSeed, drawDrillRandom } from './drillRandom';
import type { DrillSummary, Rng } from './types';

export type VelocityPack = 'arithmetic' | 'estimate';

export interface VelocityItem {
  prompt: string;
  choices: readonly string[];
  correctIndex: number;
  answer: number;
  explanation: string;
  /** Complexity multiplier (1.0 for simple +/- up to 2.3 for compound two-step expressions). */
  weight: number;
}

export interface VelocityRushState {
  pack: VelocityPack;
  /** `beat` is the frozen gap before the untimed final check. */
  phase: 'idle' | 'rush' | 'beat' | 'final' | 'done';
  /** True during the brief post-timer window to finish the active problem. */
  grace: boolean;
  sample: boolean;
  seed: number;
  startedAtMs: number;
  elapsedMs: number;
  itemAtMs: number;
  item: VelocityItem | null;
  tier: number;
  targetMs: number;
  attempts: number;
  solved: number;
  streak: number;
  bestStreak: number;
  correction: string;
  solveTimes: readonly number[];
  /** Complexity weights matching solveTimes so multi-step expressions don't penalize pace. */
  solveWeights: readonly number[];
  /** Rolling pace, recorded only once the first window holds enough to be honest. */
  trace: readonly { atMs: number; pace: number }[];
  /** The untimed last item: what was answered, and what was right. */
  finalCheck: { given: string; answer: string; correct: boolean } | null;
}

export const VELOCITY_RUSH_MS = 90_000;
/** Extra time after the rush clock hits zero to finish the active problem. */
export const VELOCITY_GRACE_MS = 5_000;
export const VELOCITY_SAMPLE_ITEMS = 8;
/** Pace is always measured over the last 12 seconds; the first window doubles as the warm-up. */
export const VELOCITY_WINDOW_MS = 12_000;
const SAMPLE_TRACE_SOLVES = 3;

export function createVelocityRushState(sample = false, seed?: number | Rng): VelocityRushState {
  return {
    pack: 'arithmetic', phase: 'idle', grace: false, sample, seed: typeof seed === 'number' ? seed >>> 0 : createDrillSeed(seed),
    startedAtMs: 0, elapsedMs: 0, itemAtMs: 0, item: null, tier: 0, targetMs: 4_000,
    attempts: 0, solved: 0, streak: 0, bestStreak: 0, correction: '',
    solveTimes: [], solveWeights: [], trace: [], finalCheck: null,
  };
}

function nextItem(state: VelocityRushState, now: number): VelocityRushState {
  let seed = state.seed;
  const int = (min: number, max: number) => {
    const next = drawDrillRandom(seed);
    seed = next.seed;
    return min + Math.floor(next.draw * (max - min + 1));
  };
  const tier = state.phase === 'final' ? 2 : state.sample
    ? Math.min(3, Math.floor(state.attempts / 2))
    : state.elapsedMs < VELOCITY_WINDOW_MS ? 0 : state.elapsedMs < 33_000 ? 1 : state.elapsedMs < 60_000 ? 2 : 3;
  let item: VelocityItem;
  if (state.pack === 'estimate') {
    const base = int(tier < 2 ? 12 : 36, tier < 2 ? 29 : 58);
    const unit = int(tier < 2 ? 3 : 16, tier < 2 ? 7 : 26);
    const add = tier >= 2 ? int(2, 6) : 0;
    const answer = (base + add) * unit;
    const roundTo = tier < 2 ? 10 : 100;
    let bound = Math.round((answer + int(-1, 1) * roundTo) / roundTo) * roundTo;
    if (bound === answer) bound += roundTo;
    const roundedBase = Math.round(base / 10) * 10;
    const adjustment = (base - roundedBase) * unit;
    const prompt = add
      ? `Base ${base} × ${unit} ≈ ${Math.round(base * unit / 100) * 100}. Add ${add} orders (~${Math.round(add * unit / 10) * 10}).`
      : `${base} × ${unit}`;
    const explanation = add
      ? `${base + add} × ${unit} = ${answer}`
      : `${roundedBase} × ${unit}${adjustment < 0 ? ' − ' : ' + '}${Math.abs(adjustment)} = ${answer}`;
    const weight = add ? 2.1 : tier >= 2 ? 1.5 : 1.15;
    item = { prompt, choices: [`Under ${bound}`, `Over ${bound}`], correctIndex: answer < bound ? 0 : 1, answer, explanation, weight };
  } else {
    const a = int(tier === 0 ? 3 : 12, tier === 0 ? 12 : tier === 1 ? 39 : 69);
    const b = int(2, tier === 2 ? 29 : 9);
    const factor = int(3, 8);
    const operation = int(0, tier);
    let prompt = `${a} + ${b}`;
    let answer = a + b;
    let weight = tier === 0 ? 1 : 1.15;
    if (tier === 3 && operation === 0) {
      prompt = `(${a} + ${b}) × ${factor}`;
      answer *= factor;
      weight = 2.3;
    } else if (operation === 1) {
      prompt = `${a} − ${b}`;
      answer = a - b;
      weight = tier <= 1 ? 1.1 : 1.25;
    } else if (operation === 2) {
      prompt = `${a} × ${factor}`;
      answer = a * factor;
      weight = 1.6;
    } else if (operation === 3) {
      prompt = `${a * factor} ÷ ${factor}`;
      answer = a;
      weight = 1.65;
    }
    const offset = int(1, tier >= 2 ? 5 : 3);
    const choices = [String(answer + offset), String(answer > offset ? answer - offset : answer + 2 * offset)];
    const correctIndex = int(0, 2);
    choices.splice(correctIndex, 0, String(answer));
    item = { prompt, choices, correctIndex, answer, explanation: `${prompt} = ${answer}`, weight };
  }
  return { ...state, seed, tier, item, itemAtMs: now };
}

export function startVelocityRush(state: VelocityRushState, now: number): VelocityRushState {
  return state.phase === 'idle' ? nextItem({ ...state, phase: 'rush', startedAtMs: now }, now) : state;
}

/** Effective per-item target window scaled by the current expression's complexity. */
export function velocityItemTargetMs(state: Pick<VelocityRushState, 'targetMs' | 'item'>): number {
  return Math.round(state.targetMs * (state.item?.weight ?? 1));
}

export function velocityPace(state: VelocityRushState): number {
  const elapsed = state.elapsedMs;
  let weighted = 0;
  for (let i = 0; i < state.solveTimes.length; i++) {
    if (state.solveTimes[i] > elapsed - VELOCITY_WINDOW_MS) {
      weighted += state.solveWeights[i] ?? 1;
    }
  }
  return Math.round(weighted * 60_000 / Math.max(1000, Math.min(VELOCITY_WINDOW_MS, elapsed)));
}

/** A part-filled window would always climb from zero, so pace is withheld until there is one to report. */
export function isVelocityPaceReady({ sample, elapsedMs, solveTimes }: VelocityRushState): boolean {
  return elapsedMs >= VELOCITY_WINDOW_MS || (sample && solveTimes.length >= SAMPLE_TRACE_SOLVES);
}

const enterBeat = (state: VelocityRushState): VelocityRushState => ({ ...state, phase: 'beat', grace: false, item: null, correction: '' });

/** Leave the beat: draw and arm the untimed check. Time spent in the beat is not counted. */
export function startVelocityFinal(state: VelocityRushState, now: number): VelocityRushState {
  return state.phase === 'beat'
    ? nextItem({ ...state, phase: 'final', startedAtMs: now - state.elapsedMs }, now) : state;
}

export function tickVelocityRush(state: VelocityRushState, now: number): VelocityRushState {
  if (state.phase === 'idle' || state.phase === 'beat' || state.phase === 'done') return state;
  const elapsedMs = Math.max(state.elapsedMs, now - state.startedAtMs);
  if (state.phase === 'final') return { ...state, elapsedMs };

  const rushElapsed = state.sample ? elapsedMs : Math.min(elapsedMs, VELOCITY_RUSH_MS);
  const next = { ...state, elapsedMs: rushElapsed };
  const lastPoint = state.trace.at(-1);
  if (isVelocityPaceReady(next) && (!lastPoint || rushElapsed - lastPoint.atMs >= 1000)) {
    next.trace = [...state.trace, { atMs: rushElapsed, pace: velocityPace(next) }];
  }
  if (!state.sample && elapsedMs >= VELOCITY_RUSH_MS) {
    return state.item && elapsedMs < VELOCITY_RUSH_MS + VELOCITY_GRACE_MS
      ? { ...next, grace: true }
      : enterBeat(next);
  }
  return next;
}

export function setVelocityPack(state: VelocityRushState, pack: VelocityPack, now: number): VelocityRushState {
  const next = tickVelocityRush(state, now);
  if (next.pack === pack || next.grace || (next.phase !== 'idle' && next.phase !== 'rush')) return next;
  return next.phase === 'idle' ? { ...next, pack } : nextItem({ ...next, pack, correction: '' }, now);
}

export function answerVelocityRush(
  state: VelocityRushState, item: VelocityItem, answer: { choice: number } | { exact: number }, now: number,
): VelocityRushState {
  const next = tickVelocityRush(state, now);
  if (next.item !== item || (next.phase !== 'rush' && next.phase !== 'final')) return next;
  if ('choice' in answer && !Object.hasOwn(item.choices, answer.choice)) return next;
  if ('exact' in answer && (next.pack !== 'arithmetic' || !Number.isSafeInteger(answer.exact))) return next;
  const correct = 'choice' in answer ? answer.choice === item.correctIndex : answer.exact === item.answer;
  const itemWindow = velocityItemTargetMs(next);
  const hit = correct && now - next.itemAtMs <= itemWindow;
  const streak = correct ? next.streak + 1 : 0;
  const isFinal = next.phase === 'final';
  const updated = {
    ...next, solved: next.solved + Number(correct), attempts: next.attempts + 1,
    streak, bestStreak: Math.max(streak, next.bestStreak), correction: item.explanation,
    targetMs: isFinal ? next.targetMs : Math.min(8000, Math.max(550, next.targetMs * (hit ? 0.95 : 1.1))),
    solveTimes: correct && !isFinal ? [...next.solveTimes, next.elapsedMs] : next.solveTimes,
    solveWeights: correct && !isFinal ? [...next.solveWeights, item.weight] : next.solveWeights,
  };
  if (correct && !isFinal && isVelocityPaceReady(updated)) {
    const trace = next.trace.at(-1)?.atMs === next.elapsedMs ? next.trace.slice(0, -1) : next.trace;
    updated.trace = [...trace, { atMs: next.elapsedMs, pace: velocityPace(updated) }];
  }
  if (isFinal) {
    const [given, right] = 'choice' in answer
      ? [item.choices[answer.choice], item.choices[item.correctIndex]] : [String(answer.exact), String(item.answer)];
    return { ...updated, phase: 'done', finalCheck: { given, answer: right, correct } };
  }
  if (next.grace) return enterBeat(updated);
  return next.sample && updated.attempts === VELOCITY_SAMPLE_ITEMS - 1 ? enterBeat(updated) : nextItem(updated, now);
}

export function summarizeVelocityRush(state: VelocityRushState) {
  const { solved, attempts, bestStreak } = state;
  const accuracy = attempts ? solved / attempts : 0;
  return {
    drillId: 'velocity-rush', durationSec: Math.round(state.elapsedMs / 1000), earlyExit: state.phase !== 'done',
    metricLabel: `${solved} solved · ${Math.round(accuracy * 100)}% correct · best streak ${bestStreak}`,
    metrics: { solved, attempts, accuracy, bestStreak },
  } satisfies DrillSummary;
}
