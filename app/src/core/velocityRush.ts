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
  /** Timestamp when choices were unveiled for the active arithmetic item, or null while veiled. */
  revealedAtMs: number | null;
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
  /** Time spent solving in your head before pressing Space / tapping Reveal (rush arithmetic items). */
  beforeRevealMs: readonly number[];
  /** Time from revealing choices to locking a pick (rush arithmetic items). */
  afterRevealMs: readonly number[];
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
/** Picking within 1.5 s of revealing choices counts as a clean recognition lock. */
export const VELOCITY_CLEAN_LOCK_MS = 1_500;
const SAMPLE_TRACE_SOLVES = 3;

export function createVelocityRushState(sample = false, seed?: number | Rng): VelocityRushState {
  return {
    pack: 'arithmetic', phase: 'idle', grace: false, sample, seed: typeof seed === 'number' ? seed >>> 0 : createDrillSeed(seed),
    startedAtMs: 0, elapsedMs: 0, itemAtMs: 0, revealedAtMs: null, item: null, tier: 0, targetMs: 4_000,
    attempts: 0, solved: 0, streak: 0, bestStreak: 0, correction: '',
    solveTimes: [], solveWeights: [], beforeRevealMs: [], afterRevealMs: [], trace: [], finalCheck: null,
  };
}

/**
 * Build 3 distinct arithmetic choices where the correct answer is equally likely to be the
 * lowest, middle, or highest value, and (when answer >= 10) at least one wrong choice shares
 * the same last digit so neither value rank nor units digit leaks the answer.
 */
function buildArithmeticChoices(
  answer: number,
  tier: number,
  int: (min: number, max: number) => number,
): { choices: string[]; correctIndex: number } {
  const rank = int(0, 2); // 0 = lowest, 1 = middle, 2 = highest
  const small = int(1, tier >= 2 ? 5 : 4);
  const tens = 10;
  let d1: number;
  let d2: number;

  if (answer >= 12) {
    if (rank === 0) {
      d1 = answer + small;
      d2 = answer + tens;
      if (int(0, 1) === 1) d1 = answer + 2 * tens;
    } else if (rank === 1) {
      if (int(0, 1) === 0) {
        d1 = answer - tens;
        d2 = answer + small;
      } else {
        d1 = answer - small;
        d2 = answer + tens;
      }
    } else {
      d1 = answer - tens;
      d2 = answer - small;
      if (answer >= 22 && int(0, 1) === 1) d2 = answer - 2 * tens;
    }
  } else {
    // Small positive answers (< 12): keep distractors >= 1 while still varying rank across 0/1/2.
    const low1 = Math.max(1, answer - small);
    const low2 = Math.max(1, answer - small - int(1, 3));
    if (rank === 2 && low1 < answer && low2 < low1) {
      d1 = low2;
      d2 = low1;
    } else if (rank === 1 && low1 < answer) {
      d1 = low1;
      d2 = answer + (answer >= 10 ? tens : small);
    } else {
      d1 = answer + small;
      d2 = answer + (answer >= 10 ? tens : small + int(1, 3));
    }
  }

  // Guarantee uniqueness in all edge cases.
  const vals = [answer];
  for (const cand of [d1, d2]) {
    let v = cand;
    while (vals.includes(v)) v += v >= answer ? 1 : -1;
    vals.push(v);
  }

  // Uniform Fisher-Yates shuffle so slot position (0, 1, 2) is independent of value rank.
  const tagged = vals.map((v, idx) => ({ text: String(v), correct: idx === 0 }));
  for (let i = tagged.length - 1; i > 0; i--) {
    const j = int(0, i);
    [tagged[i], tagged[j]] = [tagged[j], tagged[i]];
  }
  return {
    choices: tagged.map((t) => t.text),
    correctIndex: tagged.findIndex((t) => t.correct),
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
    const { choices, correctIndex } = buildArithmeticChoices(answer, tier, int);
    item = { prompt, choices, correctIndex, answer, explanation: `${prompt} = ${answer}`, weight };
  }
  return { ...state, seed, tier, item, itemAtMs: now, revealedAtMs: null };
}

export function startVelocityRush(state: VelocityRushState, now: number): VelocityRushState {
  return state.phase === 'idle' ? nextItem({ ...state, phase: 'rush', startedAtMs: now }, now) : state;
}

/** Seal your mental answer and unveil the three choices for the active arithmetic item. */
export function revealVelocityChoices(state: VelocityRushState, now: number): VelocityRushState {
  if (state.pack !== 'arithmetic' || !state.item || state.revealedAtMs !== null) return state;
  if (state.phase !== 'rush' && state.phase !== 'final') return state;
  return { ...state, revealedAtMs: Math.max(state.itemAtMs, now) };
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

const enterBeat = (state: VelocityRushState): VelocityRushState => ({
  ...state, phase: 'beat', grace: false, item: null, revealedAtMs: null, correction: '',
});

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
  const isFinal = next.phase === 'final';
  const trackedReveal = !isFinal && 'choice' in answer && next.pack === 'arithmetic' && next.revealedAtMs !== null;
  const beforeMs = trackedReveal ? Math.max(0, next.revealedAtMs! - next.itemAtMs) : null;
  const afterMs = trackedReveal ? Math.max(0, now - next.revealedAtMs!) : null;
  const cleanLock = afterMs === null || afterMs <= VELOCITY_CLEAN_LOCK_MS;
  const hit = correct && now - next.itemAtMs <= itemWindow && cleanLock;
  const streak = correct ? next.streak + 1 : 0;
  const updated: VelocityRushState = {
    ...next, solved: next.solved + Number(correct), attempts: next.attempts + 1,
    streak, bestStreak: Math.max(streak, next.bestStreak), correction: item.explanation,
    targetMs: isFinal ? next.targetMs : Math.min(8000, Math.max(550, next.targetMs * (hit ? 0.95 : 1.1))),
    solveTimes: correct && !isFinal ? [...next.solveTimes, next.elapsedMs] : next.solveTimes,
    solveWeights: correct && !isFinal ? [...next.solveWeights, item.weight] : next.solveWeights,
    beforeRevealMs: beforeMs !== null ? [...next.beforeRevealMs, beforeMs] : next.beforeRevealMs,
    afterRevealMs: afterMs !== null ? [...next.afterRevealMs, afterMs] : next.afterRevealMs,
  };
  if (correct && !isFinal && isVelocityPaceReady(updated)) {
    const trace = next.trace.at(-1)?.atMs === next.elapsedMs ? next.trace.slice(0, -1) : next.trace;
    updated.trace = [...trace, { atMs: next.elapsedMs, pace: velocityPace(updated) }];
  }
  if (isFinal) {
    const [given, right] = 'choice' in answer
      ? [item.choices[answer.choice], item.choices[item.correctIndex]] : [String(answer.exact), String(item.answer)];
    return { ...updated, phase: 'done', revealedAtMs: null, finalCheck: { given, answer: right, correct } };
  }
  if (next.grace) return enterBeat(updated);
  return next.sample && updated.attempts === VELOCITY_SAMPLE_ITEMS - 1 ? enterBeat(updated) : nextItem(updated, now);
}

function medianMs(values: readonly number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const med = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return Math.round(med);
}

const fmtSec = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

export function summarizeVelocityRush(state: VelocityRushState) {
  const { solved, attempts } = state;
  const accuracy = attempts ? solved / attempts : 0;
  const beforeMed = medianMs(state.beforeRevealMs);
  const afterMed = medianMs(state.afterRevealMs);
  const parts = [`${solved} solved`, `${Math.round(accuracy * 100)}% correct`];
  if (beforeMed !== null && afterMed !== null) {
    parts.push(`before ${fmtSec(beforeMed)}`, `after ${fmtSec(afterMed)}`);
  }
  const metrics: Record<string, number> = { solved, attempts, accuracy };
  if (beforeMed !== null && afterMed !== null) {
    metrics.beforeRevealMs = beforeMed;
    metrics.afterRevealMs = afterMed;
  }
  return {
    drillId: 'velocity-rush', durationSec: Math.round(state.elapsedMs / 1000), earlyExit: state.phase !== 'done',
    metricLabel: parts.join(' · '),
    metrics,
  } satisfies DrillSummary;
}
