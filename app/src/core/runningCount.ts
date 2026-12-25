import { createDrillSeed, drawDrillRandom } from './drillRandom';
import type { DrillSummary, Rng } from './types';

export type CountSkin = 'symbols' | 'cards';
export const COUNT_LEVEL_MS = [1420, 1220, 1050, 910, 800, 700] as const;
export const RUNNING_COUNT_MS = 75_000;
/** Distinct blank inter-stimulus gap between flashes so identical consecutive symbols read unmistakably as two. */
export const COUNT_GAP_MS = 200;
/** One key press must never answer the main count and then the side count behind it. */
export const SIDE_PROBE_GUARD_MS = 250;
const COUNT_FEEDBACK_MS = 1400;

interface CountFlip {
  label: string;
  delta: number;
  side: number;
}

interface CountProbe {
  register: 'main' | 'side';
  expected: number;
  choices: readonly number[];
  mainCorrect: boolean;
  shownAtMs: number;
}

/** The side count ignores input for a moment, because it replaces the main count in place. */
export const isProbeGuarded = (probe: CountProbe, now: number) =>
  probe.register === 'side' && now - probe.shownAtMs < SIDE_PROBE_GUARD_MS;

export interface RunningCountState {
  phase: 'idle' | 'stream' | 'probe' | 'done';
  skin: CountSkin;
  sample: boolean;
  seed: number;
  startedAtMs: number;
  elapsedMs: number;
  flipAtMs: number;
  flip: CountFlip | null;
  probe: CountProbe | null;
  level: number;
  peakLevel: number;
  cleanProbesAtLevel: number;
  legFlips: number;
  legLength: number;
  flipsSeen: number;
  main: number;
  side: number;
  probesCorrect: number;
  probesTotal: number;
  dualCleared: number;
  feedback: string;
  feedbackUntilMs: number;
}

export function createRunningCountState(sample = false, seed?: number | Rng): RunningCountState {
  return {
    phase: 'idle', skin: 'symbols', sample, seed: typeof seed === 'number' ? seed >>> 0 : createDrillSeed(seed), startedAtMs: 0, elapsedMs: 0,
    flipAtMs: 0, flip: null, probe: null, level: 1, peakLevel: 1, cleanProbesAtLevel: 0, legFlips: 0, legLength: 0,
    flipsSeen: 0, main: 0, side: 0, probesCorrect: 0, probesTotal: 0, dualCleared: 0, feedback: '', feedbackUntilMs: 0,
  };
}

function showFlip(state: RunningCountState, now: number): RunningCountState {
  const { seed, draw } = drawDrillRandom(state.seed);
  const dual = state.level >= 4;
  let flip: CountFlip;
  if (state.skin === 'cards') {
    const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
    const rank = Math.floor(draw * ranks.length);
    flip = { label: ranks[rank], delta: rank < 5 ? 1 : rank < 8 ? 0 : -1, side: Number(dual && rank === 12) };
  } else {
    const symbols = ['▲', '▼', '·', '◆'];
    const index = Math.floor(draw * (dual ? 4 : 3));
    flip = { label: symbols[index], delta: [1, -1, 0, 0][index], side: Number(index === 3) };
  }
  return {
    ...state, seed, flip, flipAtMs: now, legFlips: state.legFlips + 1, flipsSeen: state.flipsSeen + 1,
    main: state.main + flip.delta, side: state.side + flip.side,
  };
}

function startLeg(state: RunningCountState, now: number): RunningCountState {
  const { seed, draw } = drawDrillRandom(state.seed);
  const legLength = state.level <= 2 ? 4 + Math.floor(draw * 2) : 7 + Math.floor(draw * 4);
  return showFlip({
    ...state, seed, phase: 'stream', probe: null, legLength, legFlips: 0, main: 0, side: 0,
  }, now);
}

function showProbe(state: RunningCountState, register: 'main' | 'side', now: number, mainCorrect = false): RunningCountState {
  const expected = state[register];
  const min = register === 'side' ? 0 : -state.legLength;
  const max = state.legLength;
  const window = drawDrillRandom(state.seed);
  const offset = Math.floor(window.draw * 4) - 3;
  const lower = Math.min(max - 3, Math.max(min, expected + offset));
  const choices = [lower, lower + 1, lower + 2, lower + 3];
  let seed = window.seed;
  for (let i = choices.length - 1; i > 0; i--) {
    const next = drawDrillRandom(seed);
    seed = next.seed;
    const j = Math.floor(next.draw * (i + 1));
    [choices[i], choices[j]] = [choices[j], choices[i]];
  }
  return { ...state, seed, phase: 'probe', probe: { register, expected, choices, mainCorrect, shownAtMs: now } };
}

export function startRunningCount(state: RunningCountState, now: number): RunningCountState {
  return state.phase === 'idle' ? startLeg({ ...state, startedAtMs: now }, now) : state;
}

/** True during the crisp blank inter-stimulus interval at the end of each flip. */
export function isCountFlipBlank(state: RunningCountState, now: number): boolean {
  if (state.phase !== 'stream' || !state.flip) return false;
  const cadence = COUNT_LEVEL_MS[state.level - 1];
  const age = now - state.flipAtMs;
  return age >= cadence - COUNT_GAP_MS && age < cadence;
}

/** Time is up. An open probe can still be answered; the run ends when it is. */
export const isCountTimeUp = ({ sample, elapsedMs }: RunningCountState) => !sample && elapsedMs >= RUNNING_COUNT_MS;

export function tickRunningCount(state: RunningCountState, now: number): RunningCountState {
  if (state.phase === 'idle' || state.phase === 'done') return state;
  const elapsed = Math.max(state.elapsedMs, now - state.startedAtMs);
  const elapsedMs = state.sample ? elapsed : Math.min(elapsed, RUNNING_COUNT_MS);
  const feedback = state.phase === 'stream' && now >= state.feedbackUntilMs ? '' : state.feedback;
  const next = { ...state, elapsedMs, feedback };
  if (next.phase !== 'stream') return next;
  if (isCountTimeUp(next)) return showProbe(next, 'main', now);
  if (now - next.flipAtMs < COUNT_LEVEL_MS[next.level - 1]) return next;
  return next.legFlips >= next.legLength ? showProbe(next, 'main', now) : showFlip(next, now);
}

export function setCountSkin(state: RunningCountState, skin: CountSkin, now: number): RunningCountState {
  const next = tickRunningCount(state, now);
  if (next.skin === skin || next.phase === 'probe' || next.phase === 'done' || isCountTimeUp(next)) return next;
  if (next.phase === 'idle') return { ...next, skin };
  return startLeg({ ...next, skin }, now);
}

export function answerRunningCount(state: RunningCountState, probe: CountProbe, answer: number, now: number): RunningCountState {
  const next = tickRunningCount(state, now);
  if (next.probe !== probe || !Number.isSafeInteger(answer) || isProbeGuarded(probe, now)) return next;
  const hit = answer === probe.expected;
  const miss = hit ? '' : `× You entered ${answer} · total was ${probe.expected} — count restarts at 0`;
  if (next.level >= 4 && probe.register === 'main') return showProbe({ ...next, feedback: miss }, 'side', now, hit);
  const correct = hit && (probe.register === 'main' || probe.mainCorrect);
  const cleanProbes = correct ? next.cleanProbesAtLevel + 1 : 0;
  const advance = cleanProbes >= (next.level <= 2 ? 2 : 1);
  const level = Math.min(COUNT_LEVEL_MS.length, Math.max(1, next.level + (correct ? Number(advance) : -1)));
  const updated = {
    ...next, level, cleanProbesAtLevel: advance ? 0 : cleanProbes, peakLevel: Math.max(next.peakLevel, level), probesTotal: next.probesTotal + 1,
    probesCorrect: next.probesCorrect + Number(correct), dualCleared: next.dualCleared + Number(correct && next.level >= 4),
    feedback: correct ? '✓' : [probe.register === 'side' ? next.feedback : '', miss].filter(Boolean).join(' · '),
    feedbackUntilMs: now + COUNT_FEEDBACK_MS,
  };
  return (next.sample && updated.probesTotal === 2) || isCountTimeUp(updated)
    ? { ...updated, phase: 'done', probe: null } : startLeg(updated, now);
}

export function summarizeRunningCount(state: RunningCountState) {
  const { peakLevel, probesCorrect, probesTotal, dualCleared, flipsSeen } = state;
  return {
    drillId: 'running-count', durationSec: Math.round(state.elapsedMs / 1000), earlyExit: state.phase !== 'done',
    metricLabel: `Peak Level ${peakLevel} · ${probesCorrect}/${probesTotal} probes${dualCleared ? ' · Two counts kept' : ''}`,
    metrics: { peakRung: peakLevel, probesCorrect, probesTotal, accuracy: probesTotal ? probesCorrect / probesTotal : 0, dualCleared, flipsSeen },
  } satisfies DrillSummary;
}
