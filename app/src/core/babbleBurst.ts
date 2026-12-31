import { createDrillSeed, drawDrillRandom } from './drillRandom';
import { findClosestNeighbor, resolveEntryVector, scoreDivergence, type DivergenceTable } from './divergence';
import { percentile } from './probe';
import type { DrillSummary, Rng } from './types';

export const BABBLE_CATEGORY_PROMPTS = [
  'Things in a kitchen', 'Objects on a desk', 'Things in a hardware store', 'Items in a suitcase',
  'Things with buttons', 'Things you can fold', 'Things in a shoe shop', 'Things made of wood',
  'Things on a playground', 'Things in a grocery cart', 'Things in a garage', 'Things you can pour',
  'Things you find in a kitchen drawer', 'Things made of glass', 'Things that spin', 'Things with hinges',
  'Things that float in a bathtub', 'Things you can tie in a knot', 'Things with zippers', 'Things sold in rolls',
  'Things that cast a patterned shadow', 'Things you can stack', 'Things you can peel', 'Things with handles',
  'Things at a train platform', 'Things sold in pairs', 'Things that bounce', 'Things that leave tracks',
  'Things you can clip together', 'Things with bristles', 'Things that ring', 'Things in a sewing kit',
  'Things with springs', 'Things that melt in the sun', 'Things with wheels', 'Things you can stamp',
  'Things in a first-aid kit', 'Things that arrive in envelopes', 'Things you can refill', 'Things made of cork',
] as const;

export const BABBLE_ANGLE_PROMPTS = [
  'Ways a project stalls', 'Verbs for fixing a messy system', 'Opening lines for a tough email',
  'Ways to simplify a meeting', 'Questions to ask before deciding', 'Ways to use a spare ten minutes',
  'Ways to welcome a new teammate', 'Ways to make an instruction clearer', 'Ways to test a rough idea',
  'Ways to start a stalled conversation', 'Ways to reuse an empty room', 'Ways to lighten a busy afternoon',
  "Questions about what you're doing next", "Ways to open an email you've put off",
  "Questions that would shorten today's meeting", 'Things you can simplify in five minutes',
  'First sentences for a hard note', 'Details a handoff could spell out', 'Signs a deadline needs revisiting',
  'Ways to make a vague request concrete', 'Things you could decide with one more fact',
  'Questions that expose an assumption', 'Ways to ask for a clearer example', 'Tasks you could finish in one sitting',
  'Ways to show progress before a draft is ready', 'Details worth capturing while they are fresh',
  'Questions to ask when two priorities collide', 'Ways to decline a request kindly',
  'Things you could take off an agenda', 'Ways to name a recurring problem', 'Questions for a five-minute debrief',
  'Ways to make feedback easier to act on', 'Things a new reader might misinterpret',
  'Ways to make a next step easier to start', 'Decisions a teammate could make without you',
  'Ways to check whether a change helped', 'Questions that clarify who owns the next step',
  'Ways to show what changed in a revision', 'Things to check before forwarding a draft',
  'Ways to make a quiet contribution visible',
] as const;

const ASSOCIATIONS = [
  'dog cat puppy kitten', 'hot cold warm cool', 'sun moon stars', 'table chair desk',
  'salt pepper', 'day night morning evening', 'bread butter toast', 'rain snow sleet hail',
  'pen paper pencil', 'lock key', 'shoe sock boot', 'cup coffee mug tea',
  'tree leaf branch', 'car road highway', 'fork knife spoon', 'door window',
  'black white', 'up down', 'left right', 'in out', 'wet dry', 'phone charger',
  'book page chapter', 'bed pillow blanket', 'fish water ocean', 'coat jacket',
  'shirt pants', 'tooth toothbrush toothpaste', 'hand finger thumb', 'foot toe',
  'fire smoke ash', 'milk cheese yogurt', 'egg chicken', 'flower vase',
  'clock watch time', 'train track', 'bike wheel', 'hammer nail',
  'beach sand', 'soap towel', 'needle thread', 'apple pear',
].map((group) => new Set(group.split(' ')));

export interface BabbleEntry {
  text: string;
  normalized: string;
  round: number;
  atMs: number;
  /** Round 2 only: too close in meaning to some earlier entry of the round. */
  linked: boolean;
  /** Round 2 only: whether the built-in 40,000-word dictionary recognized this entry. */
  recognized?: boolean;
  /** Round 2 only: the closest earlier entry of the round, when one is known. */
  nearestMatch?: string;
  /** Semantic distance to `nearestMatch`, 0–100. Absent when only the basic link check could run. */
  nearestDistance?: number;
}

/** How long a half-typed word may still be filed to the round that just ended. */
export const BABBLE_GRACE_MS = 5_000;

export interface BabbleBurstState {
  /** `grace` holds an ended round open for a draft; `beat` is the frozen gap before the next round. */
  phase: 'idle' | 'live' | 'grace' | 'beat' | 'done';
  roundMs: number;
  /** The current round, or the one that just ended during grace and beat. */
  round: number;
  roundStartedAtMs: number;
  /** Active round time only: grace and beats never count. */
  elapsedMs: number;
  prompts: readonly string[];
  entries: readonly BabbleEntry[];
  /** The draft still in the box when the last round's grace ran out. */
  unfinished: string;
}

const SEEN_KEY = 'brimmeline.wordFloodSeen.v1';
const MAX_SEEN = 25;
const POOLS = [BABBLE_CATEGORY_PROMPTS, BABBLE_ANGLE_PROMPTS] as const;
const EMPTY_HISTORY: number[][] = [[], []];
let seenInMemory = EMPTY_HISTORY;

/** Read browser localStorage without touching Node's experimental globalThis.localStorage getter. */
function browserStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function readSeenPrompts(): number[][] {
  try {
    const raw = browserStorage()?.getItem(SEEN_KEY);
    if (!raw) return seenInMemory;
    const stored: unknown = JSON.parse(raw);
    if (!Array.isArray(stored)) return seenInMemory;
    return POOLS.map((pool, i) => {
      const indices: unknown = stored[i];
      return Array.isArray(indices) ? indices.filter((index): index is number =>
        Number.isInteger(index) && index >= 0 && index < pool.length).slice(-MAX_SEEN) : [];
    });
  } catch {
    return seenInMemory;
  }
}

function promptIndex(pool: readonly string[], draw: number, seen: readonly number[] = []): number {
  const available = pool.map((_, index) => index).filter((index) => !seen.includes(index));
  return available[Math.floor(draw * available.length)];
}

export function wordFloodOpenerForSeed(seed: number): string {
  return BABBLE_CATEGORY_PROMPTS[promptIndex(BABBLE_CATEGORY_PROMPTS, drawDrillRandom(seed).draw)];
}

export function createBabbleBurstState(sample = false, seed?: number | Rng): BabbleBurstState {
  const category = drawDrillRandom(typeof seed === 'number' ? seed : createDrillSeed(seed));
  const angle = drawDrillRandom(category.seed);
  const seen = seed === undefined ? readSeenPrompts() : EMPTY_HISTORY;
  const indices = POOLS.map((pool, i) => promptIndex(pool, i === 0 ? category.draw : angle.draw, seen[i]));
  if (seed === undefined) {
    seenInMemory = seen.map((history, i) => [...history, indices[i]].slice(-MAX_SEEN));
    try {
      browserStorage()?.setItem(SEEN_KEY, JSON.stringify(seenInMemory));
    } catch {
      // Storage can be unavailable. Keep the history for this page.
    }
  }
  return {
    phase: 'idle', roundStartedAtMs: 0, elapsedMs: 0, roundMs: sample ? 12_000 : 30_000, round: 0,
    prompts: [
      BABBLE_CATEGORY_PROMPTS[indices[0]],
      'Start with any random word, then jump far from every earlier word',
      BABBLE_ANGLE_PROMPTS[indices[1]],
    ],
    entries: [], unfinished: '',
  };
}

export function startBabbleBurst(state: BabbleBurstState, now: number): BabbleBurstState {
  return state.phase === 'idle' ? { ...state, phase: 'live', roundStartedAtMs: now } : state;
}

const tidy = (text: string) => text.trim().replace(/\s+/g, ' ');

const endRound = (state: BabbleBurstState, unfinished = ''): BabbleBurstState =>
  ({ ...state, phase: state.round < 2 ? 'beat' : 'done', unfinished });

/** Pass the text still in the box, so a round never ends on top of a half-typed word. */
export function tickBabbleBurst(state: BabbleBurstState, now: number, draft = ''): BabbleBurstState {
  if (state.phase !== 'live' && state.phase !== 'grace') return state;
  const roundElapsedMs = now - state.roundStartedAtMs;
  const elapsedMs = Math.max(state.elapsedMs, state.round * state.roundMs + Math.min(state.roundMs, roundElapsedMs));
  if (roundElapsedMs < state.roundMs) return { ...state, elapsedMs };
  const text = tidy(draft);
  return text && roundElapsedMs < state.roundMs + BABBLE_GRACE_MS
    ? { ...state, elapsedMs, phase: 'grace' }
    : endRound({ ...state, elapsedMs }, text);
}

/** Leave the beat: the next round's clock starts now. */
export function startNextBabbleRound(state: BabbleBurstState, now: number): BabbleBurstState {
  return state.phase === 'beat'
    ? { ...state, phase: 'live', round: state.round + 1, roundStartedAtMs: now, unfinished: '' } : state;
}

/** Check a Round 2 entry against every earlier one: by meaning if possible, else by repeats and word groups. */
function checkWordDistance(
  earlier: readonly BabbleEntry[],
  text: string,
  normalized: string,
  table?: DivergenceTable | null,
): Pick<BabbleEntry, 'linked' | 'recognized' | 'nearestMatch' | 'nearestDistance'> {
  const recognized = table ? resolveEntryVector(table, text) !== null : undefined;
  const recognizedPatch = recognized !== undefined ? { recognized } : {};
  const neighbor = findClosestNeighbor(table, earlier.map((entry) => entry.text), text);
  if (neighbor) {
    return { linked: neighbor.isClose, nearestMatch: neighbor.match, nearestDistance: neighbor.distance, ...recognizedPatch };
  }
  const match = earlier.find((entry) => entry.normalized === normalized)
    ?? earlier.find((entry) => ASSOCIATIONS.some((group) => group.has(normalized) && group.has(entry.normalized)));
  return match ? { linked: true, nearestMatch: match.text, ...recognizedPatch } : { linked: false, ...recognizedPatch };
}

export function submitBabbleEntry(
  state: BabbleBurstState,
  text: string,
  now: number,
  divergenceTable?: DivergenceTable | null,
): BabbleBurstState {
  const entry = tidy(text);
  if (!entry) return tickBabbleBurst(state, now);
  const next = tickBabbleBurst(startBabbleBurst(state, now), now, entry);
  if (next.phase !== 'live' && next.phase !== 'grace') return next;
  const normalized = entry.normalize('NFKC').toLowerCase();
  const distanceCheck = next.round === 1
    ? checkWordDistance(next.entries.filter((e) => e.round === 1), entry, normalized, divergenceTable)
    : { linked: false };
  const filed = {
    ...next,
    entries: [...next.entries, { text: entry, normalized, round: next.round, atMs: next.elapsedMs, ...distanceCheck }],
  };
  return next.phase === 'grace' ? endRound(filed) : filed;
}

/** Round 3 as copyable lines, with a cut-off last line kept and marked. */
export function babbleRoundThreeText(state: BabbleBurstState): string {
  const lines = state.entries.filter(({ round }) => round === 2).map(({ text }) => text);
  if (state.phase === 'done' && state.unfinished) lines.push(`${state.unfinished} (unfinished)`);
  return lines.join('\n');
}

export function babbleRoundCadence(state: BabbleBurstState, round: number): number {
  const count = state.entries.filter((entry) => entry.round === round).length;
  const elapsed = Math.min(state.roundMs, state.elapsedMs - round * state.roundMs);
  return elapsed >= 10_000 ? Math.round(count * 60_000 / elapsed) : 0;
}

export function summarizeBabbleBurst(state: BabbleBurstState, divergenceTable?: DivergenceTable | null) {
  const [r1Count, r2Count, r3Count] = [0, 1, 2].map((round) => state.entries.filter((entry) => entry.round === round).length);
  const totalCount = state.entries.length;
  const uniqueCount = new Set(state.entries.map((entry) => entry.normalized)).size;
  const entriesPerMin = state.elapsedMs > 0 ? Math.round(totalCount * 600_000 / Math.max(1000, state.elapsedMs)) / 10 : 0;
  const gaps = state.entries.slice(1).flatMap((entry, index) => {
    const previous = state.entries[index];
    return previous.round === entry.round ? [entry.atMs - previous.atMs] : [];
  }).sort((a, b) => a - b);
  const medianGapMs = gaps.length ? Math.round(percentile(gaps, 0.5)) : 0;
  const round2Texts = state.entries.filter((entry) => entry.round === 1).map((entry) => entry.text);
  const divergence = scoreDivergence(divergenceTable, round2Texts);
  const metrics: Record<string, number> = { uniqueCount, totalCount, r1Count, r2Count, r3Count, entriesPerMin, medianGapMs };
  if (divergence.score !== null) {
    metrics.divergenceScore = divergence.score;
    metrics.divergenceWords = divergence.scoredCount;
    if (divergence.closestPair) metrics.closestDistance = divergence.closestPair.distance;
  }
  const metricLabel = [
    `${totalCount} ${totalCount === 1 ? 'entry' : 'entries'}`,
    `${uniqueCount} unique`,
    divergence.score !== null && `Semantic distance ${divergence.score}`,
  ].filter(Boolean).join(' · ');
  return {
    drillId: 'babble-burst', durationSec: Math.round(state.elapsedMs / 1000), earlyExit: state.phase !== 'done',
    metricLabel,
    metrics,
  } satisfies DrillSummary;
}
