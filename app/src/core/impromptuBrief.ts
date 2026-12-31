/**
 * Nº 07: RHETORIC — Read a tight real-world argument, form your diagnosis, tuck the passage
 * down to a single-line claim as five choices open, and lock the best logical judgment.
 *
 * 160 Claude-audited arguments across 20 domains with a local non-repeat tracker.
 * 100% local, zero network calls, deterministic when seeded.
 */
import { createDrillSeed, drawDrillRandom } from './drillRandom';
import { percentile } from './probe';
import { RHETORIC_BANK, type RhetoricItem, type RhetoricTask } from './rhetoricBank';
import type { DrillSummary, Rng } from './types';

export { RHETORIC_BANK, type RhetoricItem, type RhetoricTask };

export const RHETORIC_ITEMS_PER_RUN = 4;
export const RHETORIC_SAMPLE_ITEMS = 2;
/** Target window for recognizing your diagnosis across 5 choices without peeking. */
export const RHETORIC_CLEAN_LOCK_MS = 5_500;

const SEEN_STORAGE_KEY = 'brimmeline.rhetoricSeen.v1';
/** In-memory seen tracker for runtimes without localStorage (e.g. CLI sessions). */
const memorySeenIds = new Set<string>();

/** Read browser localStorage without touching Node's experimental globalThis.localStorage getter. */
function browserStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function loadSeenIds(): Set<string> {
  const seen = new Set(memorySeenIds);
  try {
    const raw = browserStorage()?.getItem(SEEN_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const id of parsed) if (typeof id === 'string') seen.add(id);
      }
    }
  } catch {
    // Storage may be disabled.
  }
  return seen;
}

export function recordSeenRhetoricIds(ids: readonly string[]): void {
  if (ids.length === 0) return;
  const validBankIds = new Set(RHETORIC_BANK.map((it) => it.id));
  const seen = loadSeenIds();
  for (const id of ids) {
    if (validBankIds.has(id)) {
      seen.add(id);
      memorySeenIds.add(id);
    }
  }
  // Once the entire bank has been traversed, reset so the next full cycle stays fresh.
  const nextList = seen.size >= RHETORIC_BANK.length ? ids.filter((id) => validBankIds.has(id)) : [...seen];
  if (seen.size >= RHETORIC_BANK.length) {
    memorySeenIds.clear();
    for (const id of nextList) memorySeenIds.add(id);
  }
  try {
    browserStorage()?.setItem(SEEN_STORAGE_KEY, JSON.stringify(nextList));
  } catch {
    // Storage may be disabled.
  }
}

export type ChoiceIndex = 0 | 1 | 2 | 3 | 4;

export interface RhetoricRound {
  readonly item: RhetoricItem;
  /** Permuted indices into `item.choices`; original index `0` is always the best answer. */
  readonly choiceOrder: readonly [ChoiceIndex, ChoiceIndex, ChoiceIndex, ChoiceIndex, ChoiceIndex];
}

export interface RhetoricRecord {
  readonly itemId: string;
  readonly correct: boolean;
  readonly readMs: number;
  readonly lockMs: number;
  readonly peeked: boolean;
  readonly cleanLock: boolean;
  readonly chosenIndex: number;
}

export type RhetoricPhase = 'idle' | 'reading' | 'choices' | 'verdict' | 'done';

export interface ImpromptuState {
  readonly sampleMode: boolean;
  readonly seed: number;
  readonly phase: RhetoricPhase;
  readonly index: number;
  /** Whether the user peeked at the full passage after opening the five choices. */
  readonly peeked: boolean;
  readonly startedAtMs: number | null;
  readonly itemAtMs: number;
  readonly revealedAtMs: number | null;
  readonly finishedAtMs: number | null;
  readonly rounds: readonly RhetoricRound[];
  readonly records: readonly RhetoricRecord[];
}

function shuffleWithSeed<T>(items: readonly T[], initialSeed: number): { items: T[]; seed: number } {
  const arr = [...items];
  let seed = initialSeed;
  for (let i = arr.length - 1; i > 0; i--) {
    const next = drawDrillRandom(seed);
    seed = next.seed;
    const j = Math.floor(next.draw * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return { items: arr, seed };
}

function pickRounds(count: number, initialSeed: number, avoidIds?: ReadonlySet<string>): { rounds: RhetoricRound[]; seed: number } {
  let seed = initialSeed;
  const unseen = avoidIds?.size ? RHETORIC_BANK.filter((it) => !avoidIds.has(it.id)) : [...RHETORIC_BANK];
  const seen = avoidIds?.size ? RHETORIC_BANK.filter((it) => avoidIds.has(it.id)) : [];

  const shuffledUnseen = shuffleWithSeed(unseen, seed);
  seed = shuffledUnseen.seed;
  const shuffledSeen = shuffleWithSeed(seen, seed);
  seed = shuffledSeen.seed;

  const pool = [...shuffledUnseen.items, ...shuffledSeen.items];
  // Prefer distinct task types within a single run when available.
  const selected: RhetoricItem[] = [];
  const usedTasks = new Set<RhetoricTask>();
  for (const item of pool) {
    if (selected.length >= count) break;
    if (!usedTasks.has(item.task)) {
      selected.push(item);
      usedTasks.add(item.task);
    }
  }
  if (selected.length < count) {
    const pickedIds = new Set(selected.map((it) => it.id));
    for (const item of pool) {
      if (selected.length >= count) break;
      if (!pickedIds.has(item.id)) {
        selected.push(item);
        pickedIds.add(item.id);
      }
    }
  }

  const rounds: RhetoricRound[] = selected.map((item) => {
    const sh = shuffleWithSeed<ChoiceIndex>([0, 1, 2, 3, 4], seed);
    seed = sh.seed;
    return {
      item,
      choiceOrder: sh.items as unknown as readonly [ChoiceIndex, ChoiceIndex, ChoiceIndex, ChoiceIndex, ChoiceIndex],
    };
  });

  return { rounds, seed };
}

export function createImpromptuState(options: {
  sampleMode?: boolean;
  seed?: number | Rng;
  avoidIds?: ReadonlySet<string>;
} = {}): ImpromptuState {
  const sampleMode = options.sampleMode ?? false;
  const count = sampleMode ? RHETORIC_SAMPLE_ITEMS : RHETORIC_ITEMS_PER_RUN;
  const avoidIds = typeof options.seed === 'number'
    ? undefined
    : options.avoidIds ?? loadSeenIds();
  const baseSeed = typeof options.seed === 'number' ? options.seed >>> 0 : createDrillSeed(options.seed);
  const { rounds } = pickRounds(count, baseSeed, avoidIds);

  return {
    sampleMode,
    seed: baseSeed,
    phase: 'idle',
    index: 0,
    peeked: false,
    startedAtMs: null,
    itemAtMs: 0,
    revealedAtMs: null,
    finishedAtMs: null,
    rounds,
    records: [],
  };
}

export function rhetoricRoundCount(state: ImpromptuState): number {
  return state.rounds.length;
}

export function startRhetoric(state: ImpromptuState, now: number): ImpromptuState {
  if (state.phase !== 'idle') return state;
  return { ...state, phase: 'reading', startedAtMs: now, itemAtMs: now, revealedAtMs: null, peeked: false };
}

export function revealRhetoricChoices(state: ImpromptuState, now: number): ImpromptuState {
  if (state.phase !== 'reading') return state;
  return { ...state, phase: 'choices', revealedAtMs: now };
}

export function peekRhetoricPassage(state: ImpromptuState): ImpromptuState {
  if (state.phase !== 'choices' || state.peeked) return state;
  return { ...state, peeked: true };
}

/** Submit one of the five choices (`0`..`4`). */
export function chooseRhetoricOption(state: ImpromptuState, displayIndex: number, now: number): ImpromptuState {
  if (state.phase !== 'choices') return state;
  if (displayIndex < 0 || displayIndex > 4) return state;
  const round = state.rounds[state.index];
  if (!round) return state;

  const revealedAt = state.revealedAtMs ?? now;
  const readMs = Math.max(0, Math.round(revealedAt - state.itemAtMs));
  const lockMs = Math.max(0, Math.round(now - revealedAt));
  const originalIdx = round.choiceOrder[displayIndex];
  const correct = originalIdx === 0;
  const cleanLock = correct && !state.peeked && lockMs <= RHETORIC_CLEAN_LOCK_MS;

  recordSeenRhetoricIds([round.item.id]);

  const record: RhetoricRecord = {
    itemId: round.item.id,
    correct,
    readMs,
    lockMs,
    peeked: state.peeked,
    cleanLock,
    chosenIndex: displayIndex,
  };
  return { ...state, phase: 'verdict', records: [...state.records, record] };
}

export function advanceRhetoric(state: ImpromptuState, now: number): ImpromptuState {
  if (state.phase === 'idle') return startRhetoric(state, now);
  if (state.phase === 'reading') return revealRhetoricChoices(state, now);
  if (state.phase !== 'verdict') return state;

  if (state.index + 1 < state.rounds.length) {
    return { ...state, phase: 'reading', index: state.index + 1, itemAtMs: now, revealedAtMs: null, peeked: false };
  }
  return { ...state, phase: 'done', finishedAtMs: now };
}

export function rhetoricLastRecord(state: ImpromptuState): RhetoricRecord | null {
  return state.records.at(-1) ?? null;
}

export function rhetoricScore(state: ImpromptuState): {
  correct: number;
  answered: number;
  total: number;
  cleanLocks: number;
  peeks: number;
  medianReadMs: number;
  medianLockMs: number;
} {
  const answered = state.records.length;
  const correct = state.records.filter((r) => r.correct).length;
  const cleanLocks = state.records.filter((r) => r.cleanLock).length;
  const peeks = state.records.filter((r) => r.peeked).length;
  const readTimes = state.records.map((r) => r.readMs).sort((a, b) => a - b);
  const lockTimes = state.records.map((r) => r.lockMs).sort((a, b) => a - b);
  return {
    correct,
    answered,
    total: state.rounds.length,
    cleanLocks,
    peeks,
    medianReadMs: readTimes.length ? Math.round(percentile(readTimes, 0.5)) : 0,
    medianLockMs: lockTimes.length ? Math.round(percentile(lockTimes, 0.5)) : 0,
  };
}

export function summarizeImpromptu(state: ImpromptuState, durationSec: number, earlyExit = state.phase !== 'done'): DrillSummary {
  const score = rhetoricScore(state);
  const parts = [
    `${score.correct}/${score.total} correct`,
    score.answered > 0 && `${(score.medianLockMs / 1000).toFixed(1)} s lock`,
    score.cleanLocks > 0 && `${score.cleanLocks} clean`,
    score.peeks > 0 && `${score.peeks} ${score.peeks === 1 ? 'peek' : 'peeks'}`,
  ].filter(Boolean);

  return {
    drillId: 'impromptu-brief',
    durationSec: Math.max(0, Math.round(durationSec)),
    earlyExit,
    metricLabel: parts.join(' · '),
    metrics: {
      correct: score.correct,
      total: score.total,
      beatsHit: score.correct,
      cleanLocks: score.cleanLocks,
      peeks: score.peeks,
      medianReadMs: score.medianReadMs,
      medianLockMs: score.medianLockMs,
    },
  };
}
