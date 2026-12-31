/**
 * Nº 02: ASSOCIATION — Three-clue Remote Associates (type the connecting word).
 * 180 Claude-audited triads (60 Tier-1 warm-up openers + 120 Tier-2 main triads)
 * with a local non-repeat tracker. 100% local, deterministic when seeded.
 */
import { ASSOCIATES_BANK, type AssociateTriad } from './associatesBank';
import { createDrillSeed, drawDrillRandom } from './drillRandom';
import { percentile } from './probe';
import type { DrillSummary, Rng } from './types';

export { ASSOCIATES_BANK, type AssociateTriad };

export const ASSOCIATION_RUN_TOTAL = 8;
export const ASSOCIATION_WARMUP_COUNT = 2;
export const ASSOCIATION_SAMPLE_TOTAL = 3;
export const ASSOCIATION_SAMPLE_WARMUP = 1;

const SEEN_STORAGE_KEY = 'brimmeline.associationSeen.v1';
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

export function recordSeenAssociateIds(ids: readonly string[]): void {
  if (ids.length === 0) return;
  const validIds = new Set(ASSOCIATES_BANK.map((t) => t.id));
  const seen = loadSeenIds();
  for (const id of ids) {
    if (validIds.has(id)) {
      seen.add(id);
      memorySeenIds.add(id);
    }
  }
  const nextList = seen.size >= ASSOCIATES_BANK.length ? ids.filter((id) => validIds.has(id)) : [...seen];
  if (seen.size >= ASSOCIATES_BANK.length) {
    memorySeenIds.clear();
    for (const id of nextList) memorySeenIds.add(id);
  }
  try {
    browserStorage()?.setItem(SEEN_STORAGE_KEY, JSON.stringify(nextList));
  } catch {
    // Storage may be disabled.
  }
}

export interface AssociationResult {
  readonly triadId: string;
  readonly solved: boolean;
  readonly revealed: boolean;
  readonly rtMs: number;
  readonly wrongGuesses: number;
}

export interface QuickConnectionsState {
  readonly phase: 'idle' | 'active' | 'done';
  readonly sample: boolean;
  readonly deck: readonly AssociateTriad[];
  readonly index: number;
  readonly startedAtMs: number | null;
  readonly itemAtMs: number;
  readonly finishedAtMs: number | null;
  readonly revealed: boolean;
  readonly wrongGuessesOnCurrent: number;
  readonly streak: number;
  readonly bestStreak: number;
  readonly lastSolvedNote: string;
  readonly lastNotice: string;
  readonly results: readonly AssociationResult[];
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

function pickTier(
  pool: readonly AssociateTriad[],
  count: number,
  initialSeed: number,
  avoidIds?: ReadonlySet<string>,
): { items: AssociateTriad[]; seed: number } {
  let seed = initialSeed;
  const unseen = avoidIds?.size ? pool.filter((t) => !avoidIds.has(t.id)) : [...pool];
  const seen = avoidIds?.size ? pool.filter((t) => avoidIds.has(t.id)) : [];
  const a = shuffleWithSeed(unseen, seed);
  seed = a.seed;
  const b = shuffleWithSeed(seen, seed);
  seed = b.seed;
  return { items: [...a.items, ...b.items].slice(0, count), seed };
}

export function normalizeAssociateAnswer(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z]/g, '');
}

export function createQuickConnectionsState(
  sample = false,
  source?: number | Rng,
  avoidIds?: ReadonlySet<string>,
): QuickConnectionsState {
  const seenIds = typeof source === 'number'
    ? undefined
    : avoidIds ?? loadSeenIds();
  let seed = typeof source === 'number' ? source >>> 0 : createDrillSeed(source);
  const tier1Pool = ASSOCIATES_BANK.filter((t) => t.tier === 1);
  const tier2Pool = ASSOCIATES_BANK.filter((t) => t.tier === 2);
  const warmupCount = sample ? ASSOCIATION_SAMPLE_WARMUP : ASSOCIATION_WARMUP_COUNT;
  const mainCount = (sample ? ASSOCIATION_SAMPLE_TOTAL : ASSOCIATION_RUN_TOTAL) - warmupCount;

  const picked1 = pickTier(tier1Pool, warmupCount, seed, seenIds);
  seed = picked1.seed;
  const picked2 = pickTier(tier2Pool, mainCount, seed, seenIds);

  return {
    phase: 'idle',
    sample,
    deck: [...picked1.items, ...picked2.items],
    index: 0,
    startedAtMs: null,
    itemAtMs: 0,
    finishedAtMs: null,
    revealed: false,
    wrongGuessesOnCurrent: 0,
    streak: 0,
    bestStreak: 0,
    lastSolvedNote: '',
    lastNotice: '',
    results: [],
  };
}

export function connectionItem(state: QuickConnectionsState, offset = 0): AssociateTriad | undefined {
  return state.deck[state.index + offset];
}

export function startQuickConnections(state: QuickConnectionsState, now: number): QuickConnectionsState {
  if (state.phase !== 'idle') return state;
  return { ...state, phase: 'active', startedAtMs: now, itemAtMs: now, lastNotice: '', lastSolvedNote: '' };
}

export function submitAssociateGuess(
  state: QuickConnectionsState,
  rawGuess: string,
  now: number,
): { state: QuickConnectionsState; outcome: 'solved' | 'wrong' | 'empty' | 'ignored' } {
  if (state.phase !== 'active' || state.revealed) return { state, outcome: 'ignored' };
  const item = connectionItem(state);
  if (!item) return { state, outcome: 'ignored' };
  const guess = normalizeAssociateAnswer(rawGuess);
  if (!guess) return { state, outcome: 'empty' };

  const target = normalizeAssociateAnswer(item.answer);
  if (guess !== target) {
    return {
      outcome: 'wrong',
      state: {
        ...state,
        wrongGuessesOnCurrent: state.wrongGuessesOnCurrent + 1,
        lastNotice: 'Not quite — try another word, or reveal to move on.',
      },
    };
  }

  recordSeenAssociateIds([item.id]);
  const rtMs = Math.max(100, Math.round(now - state.itemAtMs));
  const streak = state.streak + 1;
  const results: AssociationResult[] = [
    ...state.results,
    { triadId: item.id, solved: true, revealed: false, rtMs, wrongGuesses: state.wrongGuessesOnCurrent },
  ];
  const nextIndex = state.index + 1;
  const done = nextIndex >= state.deck.length;

  return {
    outcome: 'solved',
    state: {
      ...state,
      phase: done ? 'done' : 'active',
      index: nextIndex,
      itemAtMs: now,
      finishedAtMs: done ? now : null,
      revealed: false,
      wrongGuessesOnCurrent: 0,
      streak,
      bestStreak: Math.max(state.bestStreak, streak),
      lastSolvedNote: `✓ ${item.answer} · ${item.compounds.join(' · ')}`,
      lastNotice: '',
      results,
    },
  };
}

export function revealConnection(state: QuickConnectionsState): QuickConnectionsState {
  if (state.phase !== 'active' || state.revealed) return state;
  const item = connectionItem(state);
  if (item) recordSeenAssociateIds([item.id]);
  return { ...state, revealed: true, lastNotice: '' };
}

export function advanceAfterReveal(state: QuickConnectionsState, now: number): QuickConnectionsState {
  if (state.phase !== 'active' || !state.revealed) return state;
  const item = connectionItem(state);
  if (!item) return state;

  const rtMs = Math.max(100, Math.round(now - state.itemAtMs));
  const results: AssociationResult[] = [
    ...state.results,
    { triadId: item.id, solved: false, revealed: true, rtMs, wrongGuesses: state.wrongGuessesOnCurrent },
  ];
  const nextIndex = state.index + 1;
  const done = nextIndex >= state.deck.length;

  return {
    ...state,
    phase: done ? 'done' : 'active',
    index: nextIndex,
    itemAtMs: now,
    finishedAtMs: done ? now : null,
    revealed: false,
    wrongGuessesOnCurrent: 0,
    streak: 0,
    lastSolvedNote: '',
    lastNotice: '',
    results,
  };
}

export function summarizeQuickConnections(state: QuickConnectionsState, now?: number) {
  const total = state.deck.length;
  const solvedResults = state.results.filter((r) => r.solved);
  const solved = solvedResults.length;
  const reveals = state.results.filter((r) => r.revealed).length;
  const wrongGuesses = state.results.reduce((acc, r) => acc + r.wrongGuesses, 0);
  const solveTimes = solvedResults.map((r) => r.rtMs).sort((a, b) => a - b);
  const medianRtMs = solveTimes.length ? Math.round(percentile(solveTimes, 0.5)) : 0;
  const accuracy = total > 0 ? solved / total : 0;
  const endMs = state.finishedAtMs ?? now ?? state.itemAtMs;
  const durationSec = state.startedAtMs === null ? 0 : Math.max(0, Math.round((endMs - state.startedAtMs) / 1000));

  const parts = [
    `${solved}/${total} links`,
    medianRtMs > 0 && `Median ${(medianRtMs / 1000).toFixed(1)} s`,
    reveals > 0 && `${reveals} ${reveals === 1 ? 'reveal' : 'reveals'}`,
  ].filter(Boolean);

  return {
    drillId: 'quick-connections',
    durationSec,
    earlyExit: state.phase !== 'done',
    metricLabel: parts.join(' · '),
    metrics: {
      solved,
      total,
      attempts: state.results.length,
      accuracy,
      medianRtMs,
      reveals,
      wrongGuesses,
      bestStreak: state.bestStreak,
    },
  } satisfies DrillSummary;
}
