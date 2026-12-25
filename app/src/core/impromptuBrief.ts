import { createDrillSeed, drawDrillRandom } from './drillRandom';
import type { StorageLike } from './storage';
import type { DrillSummary, Rng } from './types';

export const IMPROMPTU_PLAN_MS = 10_000;
export const IMPROMPTU_ROUND_MS = 45_000;
export const IMPROMPTU_SAMPLE_ROUND_MS = 25_000;
export const IMPROMPTU_BEATS_PER_ROUND = 4;

export interface ImpromptuPrompt {
  id: string;
  prompt: string;
  /** The live round 2 objection to this prompt. */
  objection: string;
}

export const IMPROMPTU_PROMPTS: readonly ImpromptuPrompt[] = [
  { id: 'status-cap', prompt: 'Should recurring status meetings be capped at 20 minutes?', objection: 'What if a complex blocker takes longer and people walk away misaligned?' },
  { id: 'ship-draft', prompt: 'Is it better to ship an imperfect draft early or polish it privately?', objection: 'What if an executive mistakes your rough draft for finished work?' },
  { id: 'memo-slides', prompt: 'Should teams default to written memos instead of slide decks?', objection: 'What if nobody reads the memo before the meeting starts?' },
  { id: 'meeting-free-day', prompt: 'Should every team keep one day a week free of meetings?', objection: 'What if that is the only day a key customer can talk?' },
  { id: 'cameras-on', prompt: 'Should cameras be on by default in video calls?', objection: 'What if half the team says it leaves them drained by noon?' },
  { id: 'reply-window', prompt: 'Should teams agree on how fast to answer a message?', objection: 'What if the agreed time becomes a stick to beat people with?' },
  { id: 'cut-feature', prompt: 'When a launch is running late, is it better to cut a feature or move the date?', objection: 'What if the feature you cut is the one sales already promised?' },
  { id: 'free-trial', prompt: 'Should a new product offer a free trial or a money-back guarantee?', objection: 'What if most people forget to cancel and leave angry reviews?' },
  { id: 'fix-or-build', prompt: 'Should a team fix small annoyances before building anything new?', objection: 'What if a competitor ships the big thing while you are tidying up?' },
  { id: 'customer-calls', prompt: 'Should everyone on a product team talk to a customer each month?', objection: 'What if one loud customer ends up steering the whole plan?' },
  { id: 'fewer-options', prompt: 'Is a product better with fewer settings?', objection: 'What if your most loyal users depend on the setting you remove?' },
  { id: 'say-no', prompt: 'Is it better to turn down extra work at once or ask for a day to think?', objection: 'What if your manager hears the delay as a lack of interest?' },
  { id: 'feedback-now', prompt: 'Should feedback be given on the spot or saved for a one-to-one?', objection: 'What if the person is already having a terrible day?' },
  { id: 'decide-alone', prompt: 'Should one person make the final call when a team is split?', objection: 'What if the people who disagreed quietly stop helping?' },
  { id: 'hire-attitude', prompt: 'Is it better to hire for experience or for the ability to learn?', objection: 'What if the work starts Monday and nobody has time to teach?' },
  { id: 'share-mistakes', prompt: 'Should teams write up their mistakes for everyone to read?', objection: 'What if people start hiding problems so they never appear in one?' },
  { id: 'office-days', prompt: 'Should a team choose fixed days to be in the office together?', objection: 'What if two of your best people live three hours away?' },
  { id: 'phone-dinner', prompt: 'Should phones stay off the table during dinner?', objection: 'What if someone is waiting for an urgent call from family?' },
  { id: 'plan-weekend', prompt: 'Is a planned weekend better than an open one?', objection: 'What if the plan falls through and everyone blames the planner?' },
  { id: 'repair-replace', prompt: 'When something at home breaks, should you try to repair it first?', objection: 'What if the repair costs nearly as much as a new one?' },
  { id: 'cook-batch', prompt: 'Is it worth cooking the week’s meals in one go?', objection: 'What if you are tired of the same dish by Wednesday?' },
  { id: 'early-arrive', prompt: 'Is it better to arrive very early or exactly on time?', objection: 'What if the host is not ready and your early arrival adds pressure?' },
  { id: 'buy-quality', prompt: 'Is it better to buy one expensive jacket or three cheap ones?', objection: 'What if you leave the expensive one on a train?' },
  { id: 'walk-meeting', prompt: 'Should short conversations at work happen on a walk?', objection: 'What if someone needs notes, or finds walking difficult?' },
];

export interface ImpromptuBeat {
  letter: string;
  label: string;
  cue: string;
}

export const IMPROMPTU_RAILS: readonly [readonly ImpromptuBeat[], readonly ImpromptuBeat[]] = [
  [
    { letter: 'P', label: 'Point', cue: 'Say where you stand in one sentence.' },
    { letter: 'R', label: 'Reason', cue: 'Give the one reason that matters most.' },
    { letter: 'E', label: 'Example', cue: 'Make it concrete: a person, a place, a day.' },
    { letter: 'P', label: 'Point', cue: 'Land the point again in fresh words.' },
  ],
  [
    { letter: 'A', label: 'Acknowledge', cue: 'Name what is fair in the objection.' },
    { letter: 'P', label: 'Pivot', cue: 'Turn it: “Even so…” or “That is why…”' },
    { letter: 'E', label: 'New example', cue: 'Answer with a different example.' },
    { letter: 'C', label: 'Hold conclusion', cue: 'Return to your original point.' },
  ],
];

export type ImpromptuFrameworkId = 'prep' | 'pyramid' | 'tradeoff';

export const IMPROMPTU_FRAMEWORKS = {
  prep: { label: 'PREP', beats: IMPROMPTU_RAILS[0] },
  pyramid: {
    label: 'Pyramid',
    beats: [
      { letter: 'A', label: 'Answer', cue: 'Give your answer up front.' },
      { letter: '1', label: 'Support 1', cue: 'Lead with your strongest piece of evidence.' },
      { letter: '2', label: 'Support 2', cue: 'Add a second, independent reason.' },
      { letter: 'R', label: 'Risk', cue: 'Name the assumption or risk that could change your answer.' },
    ],
  },
  tradeoff: {
    label: 'Trade-off',
    beats: [
      { letter: 'S', label: 'Stance', cue: 'State the position you would take.' },
      { letter: 'U', label: 'Upside', cue: 'Describe what you stand to gain.' },
      { letter: 'T', label: 'Trade-off', cue: 'Say what you would give up.' },
      { letter: 'D', label: 'Decision', cue: 'Make the call and state why it is worth the cost.' },
    ],
  },
} satisfies Record<ImpromptuFrameworkId, { label: string; beats: readonly ImpromptuBeat[] }>;

export const IMPROMPTU_FRAMEWORK_IDS = ['prep', 'pyramid', 'tradeoff'] as const;
export const IMPROMPTU_DECK_STORAGE_KEY = 'brimmeline.impromptuDeck.v1';
export const IMPROMPTU_DECK_MAX_ITEMS = 12;
export const DEFAULT_IMPROMPTU_OBJECTION = 'What is the strongest objection to this, and how do you answer it?';

function normalizeImpromptuDeck(value: unknown): ImpromptuPrompt[] {
  if (!Array.isArray(value)) return [];
  const deck: ImpromptuPrompt[] = [];
  const ids = new Set<string>();
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { id, prompt, objection } = entry as Partial<ImpromptuPrompt>;
    if (typeof id !== 'string' || !id.startsWith('custom-') || ids.has(id)
      || typeof prompt !== 'string' || !prompt.trim() || typeof objection !== 'string') continue;
    ids.add(id);
    deck.push({ id, prompt: prompt.trim(), objection: objection.trim() || DEFAULT_IMPROMPTU_OBJECTION });
    if (deck.length === IMPROMPTU_DECK_MAX_ITEMS) break;
  }
  return deck;
}

export function loadImpromptuDeck(storage?: Pick<StorageLike, 'getItem'>): ImpromptuPrompt[] {
  try {
    return normalizeImpromptuDeck(JSON.parse(storage?.getItem(IMPROMPTU_DECK_STORAGE_KEY) ?? 'null'));
  } catch {
    return [];
  }
}

export function saveImpromptuDeck(
  storage: Pick<StorageLike, 'setItem'> | undefined, deck: readonly ImpromptuPrompt[],
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(IMPROMPTU_DECK_STORAGE_KEY, JSON.stringify(normalizeImpromptuDeck(deck)));
    return true;
  } catch {
    return false;
  }
}

/** `beat` is the frozen gap before `nextRound`. */
export type ImpromptuPhase = 'ready' | 'plan' | 'beat' | 'round-1' | 'round-2' | 'done';
export type ImpromptuVoice = 'aloud' | 'whisper';

export interface ImpromptuState {
  sampleMode: boolean;
  seed: number;
  prompt: ImpromptuPrompt;
  framework: ImpromptuFrameworkId;
  rerollUsed: boolean;
  phase: ImpromptuPhase;
  nextRound: 'round-1' | 'round-2';
  phaseElapsedMs: number;
  voice: ImpromptuVoice;
  /** Beats completed in round 1 and round 2. */
  beats: readonly [number, number];
  roundsCompleted: number;
  stallsNoted: number;
  speakMs: number;
}

export interface ImpromptuOptions {
  sampleMode?: boolean;
  rng?: Rng;
}

function drawPrompt(seed: number, exclude?: string) {
  const pool = IMPROMPTU_PROMPTS.filter(({ id }) => id !== exclude);
  const drawn = drawDrillRandom(seed);
  return { seed: drawn.seed, prompt: pool[Math.floor(drawn.draw * pool.length)] };
}

export function createImpromptuState({ sampleMode = false, rng }: ImpromptuOptions = {}): ImpromptuState {
  return {
    sampleMode,
    ...drawPrompt(createDrillSeed(rng)),
    rerollUsed: false,
    phase: 'ready',
    nextRound: 'round-1',
    framework: 'prep',
    phaseElapsedMs: 0,
    voice: 'aloud',
    beats: [0, 0],
    roundsCompleted: 0,
    stallsNoted: 0,
    speakMs: 0,
  };
}

export function setImpromptuFramework(state: ImpromptuState, framework: ImpromptuFrameworkId): ImpromptuState {
  if (state.phase !== 'ready' && state.phase !== 'plan') return state;
  return state.framework === framework ? state : { ...state, framework };
}

export function cycleImpromptuFramework(state: ImpromptuState): ImpromptuState {
  const next = (IMPROMPTU_FRAMEWORK_IDS.indexOf(state.framework) + 1) % IMPROMPTU_FRAMEWORK_IDS.length;
  return setImpromptuFramework(state, IMPROMPTU_FRAMEWORK_IDS[next]);
}

export function setCustomImpromptuPrompt(state: ImpromptuState, promptText: string, objectionText?: string): ImpromptuState {
  const prompt = promptText.trim();
  if (!prompt || (state.phase !== 'ready' && state.phase !== 'plan')) return state;

  const objection = objectionText?.trim() || DEFAULT_IMPROMPTU_OBJECTION;
  const content = JSON.stringify([prompt, objection]);
  let hash = 2166136261;
  for (const char of content) hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 16777619);
  return { ...state, prompt: { id: `custom-${(hash >>> 0).toString(36)}`, prompt, objection }, phaseElapsedMs: 0 };
}

export const impromptuRoundMs = (state: ImpromptuState) => (state.sampleMode ? IMPROMPTU_SAMPLE_ROUND_MS : IMPROMPTU_ROUND_MS);

/** 0 or 1 while a round is being spoken, otherwise null. */
export function impromptuRound({ phase }: ImpromptuState): 0 | 1 | null {
  return phase === 'round-1' ? 0 : phase === 'round-2' ? 1 : null;
}

export function impromptuRemainingMs(state: ImpromptuState): number {
  if (state.phase === 'ready') return IMPROMPTU_PLAN_MS;
  if (state.phase === 'done' || state.phase === 'beat') return 0;
  return Math.max(0, (state.phase === 'plan' ? IMPROMPTU_PLAN_MS : impromptuRoundMs(state)) - state.phaseElapsedMs);
}

/** Round 1 with all four beats landed: open time to add one nuance. */
export const isImpromptuExtending = (state: ImpromptuState) =>
  state.phase === 'round-1' && state.beats[0] >= IMPROMPTU_BEATS_PER_ROUND;

const enterPhase = (state: ImpromptuState, phase: ImpromptuPhase): ImpromptuState => ({ ...state, phase, phaseElapsedMs: 0 });

const enterBeat = (state: ImpromptuState, nextRound: ImpromptuState['nextRound']) =>
  enterPhase({ ...state, nextRound }, 'beat');

/** Leave the beat: the round's clock starts now. */
export function startImpromptuRound(state: ImpromptuState): ImpromptuState {
  return state.phase === 'beat' ? enterPhase(state, state.nextRound) : state;
}

function completeRound(state: ImpromptuState): ImpromptuState {
  const next = { ...state, roundsCompleted: state.roundsCompleted + 1 };
  return state.phase === 'round-1' && !state.sampleMode ? enterBeat(next, 'round-2') : enterPhase(next, 'done');
}

/** Space / tap: begin, start speaking early, or mark the current beat as landed. */
export function pressImpromptu(state: ImpromptuState): ImpromptuState {
  if (state.phase === 'ready') return enterPhase(state, 'plan');
  if (state.phase === 'plan') return enterBeat(state, 'round-1');
  const round = impromptuRound(state);
  if (round === null || state.beats[round] >= IMPROMPTU_BEATS_PER_ROUND) return state;
  const landed = state.beats[round] + 1;
  const next: ImpromptuState = { ...state, beats: round === 0 ? [landed, state.beats[1]] : [state.beats[0], landed] };
  return round === 1 && landed === IMPROMPTU_BEATS_PER_ROUND ? completeRound(next) : next;
}

/** Enter in round 1, at any point: move on to the objection (or end a sample). */
export function endImpromptuRoundOne(state: ImpromptuState): ImpromptuState {
  return state.phase === 'round-1' ? completeRound(state) : state;
}

/** One new prompt per session, with a fresh planning window. */
export function rerollImpromptuPrompt(state: ImpromptuState): ImpromptuState {
  if ((state.phase !== 'ready' && state.phase !== 'plan') || state.rerollUsed) return state;
  return { ...state, ...drawPrompt(state.seed, state.prompt.id), rerollUsed: true, phaseElapsedMs: 0 };
}

export function toggleImpromptuVoice(state: ImpromptuState): ImpromptuState {
  return state.phase === 'done' ? state : { ...state, voice: state.voice === 'aloud' ? 'whisper' : 'aloud' };
}

export function noteImpromptuStall(state: ImpromptuState): ImpromptuState {
  return impromptuRound(state) === null ? state : { ...state, stallsNoted: state.stallsNoted + 1 };
}

export function tickImpromptu(state: ImpromptuState, deltaMs: number): ImpromptuState {
  if (!Number.isFinite(deltaMs) || deltaMs <= 0) return state;
  let next = state;
  let left = deltaMs;
  while (left > 0 && (next.phase === 'plan' || impromptuRound(next) !== null)) {
    const step = Math.min(left, impromptuRemainingMs(next));
    left -= step;
    next = {
      ...next,
      phaseElapsedMs: next.phaseElapsedMs + step,
      speakMs: next.speakMs + (next.phase === 'plan' ? 0 : step),
    };
    if (impromptuRemainingMs(next) > 0) break;
    next = next.phase === 'plan' ? enterBeat(next, 'round-1') : completeRound(next);
  }
  return next;
}

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

export function summarizeImpromptu(state: ImpromptuState, durationSec: number, earlyExit: boolean): DrillSummary {
  const beatsHit = state.beats[0] + state.beats[1];
  const beatsTotal = IMPROMPTU_BEATS_PER_ROUND * (state.sampleMode ? 1 : 2);
  return {
    drillId: 'impromptu-brief',
    durationSec,
    earlyExit,
    metricLabel: [
      `R1 ${state.beats[0]}/${IMPROMPTU_BEATS_PER_ROUND}`,
      !state.sampleMode && `R2 ${state.beats[1]}/${IMPROMPTU_BEATS_PER_ROUND}`,
      state.stallsNoted > 0 && `${count(state.stallsNoted, 'stall')} noted`,
    ].filter(Boolean).join(' · '),
    metrics: {
      beatsHit,
      beatsTotal,
      r1Beats: state.beats[0],
      r2Beats: state.beats[1],
      roundsCompleted: state.roundsCompleted,
      stallsNoted: state.stallsNoted,
      speakSec: Math.round(state.speakMs / 1_000),
    },
  };
}
