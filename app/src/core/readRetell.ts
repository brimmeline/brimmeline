import { createDrillSeed, drawDrillRandom } from './drillRandom';
import { DEFAULT_READING_WPM, getWordDurationMs, tokenizeArticle } from './reading';
import type { DrillSummary, ReadingArticle, ReadingWordToken, Rng } from './types';

export const READ_RETELL_MIN_WPM = 110;
export const READ_RETELL_MAX_WPM = 260;
export const READ_RETELL_PEEK_MS = 3_000;
export const READ_RETELL_OPENER_STEP_MS = 5_000;
/** Soft guides only: retell and extend are self-paced and never cut the speaker off. */
export const READ_RETELL_GUIDE_MS = { retell: 45_000, extend: 30_000 } as const;
/** A bounce of the last anchor tap must not also end the continuation. */
export const READ_RETELL_MIN_EXTEND_MS = 1_000;
export const READ_RETELL_OPENER_STEPS = ['Slow drawl', 'Emphasized', 'Natural'] as const;

const WPM_STEP = 5;
const OVERSPEED_PER_SENTENCE = 0.05;
const SAMPLE_ANCHORS = 2;
const CUSTOM_ANCHORS = 4;
/** Shortest reading time that gives a meaningful measured pace. */
const MIN_PACE_MS = 2_000;

export interface ReadRetellPassage {
  id: string;
  title: string;
  author: string;
  source: string;
  /** One consonant-rich sentence for the optional articulation opener. */
  openerLine: string;
  text: string;
  /** Keywords found in the text, in the order they appear. */
  anchors: readonly string[];
  connectives: readonly [string, string, string];
}

export const READ_RETELL_PASSAGES: readonly ReadRetellPassage[] = [
  // https://www.gutenberg.org/ebooks/20203
  {
    id: 'spectator',
    title: 'Rebuilding The Spectator',
    author: 'Benjamin Franklin',
    source: 'Autobiography (1791)',
    openerLine: 'Then I compared my Spectator with the original, discovered some of my faults, and corrected them.',
    text: 'I bought it, read it over and over, and was much delighted with it. I thought the writing excellent, and wished, if possible, to imitate it. With this view I took some of the papers, and, making short hints of the sentiment in each sentence, laid them by a few days, and then, without looking at the book, tried to complete the papers again, by expressing each hinted sentiment at length, and as fully as it had been expressed before, in any suitable words that should come to hand. Then I compared my Spectator with the original, discovered some of my faults, and corrected them.',
    anchors: ['imitate', 'short hints', 'without looking', 'original'],
    connectives: ['First…', 'After a few days…', 'When he compared them…'],
  },
  // https://www.gutenberg.org/files/57628/57628-h/57628-h.htm#CHAPTER_XI
  {
    id: 'attention',
    title: 'Attention at a Dinner Party',
    author: 'William James',
    source: 'The Principles of Psychology, Chapter XI (1890)',
    openerLine: 'What is called sustained voluntary attention is a repetition of successive efforts which bring back the topic to the mind.',
    text: 'All forms of attentive effort would be exercised at once by one whom we might suppose at a dinner-party resolutely to listen to a neighbor giving him insipid and unwelcome advice in a low voice, whilst all around the guests were loudly laughing and talking about exciting and interesting things. There is no such thing as voluntary attention sustained for more than a few seconds at a time. What is called sustained voluntary attention is a repetition of successive efforts which bring back the topic to the mind.',
    anchors: ['dinner-party', 'low voice', 'laughing', 'successive efforts'],
    connectives: ['At the dinner party…', 'Meanwhile…', 'To return to the topic…'],
  },
  // https://www.gutenberg.org/ebooks/14474
  {
    id: 'candle-wick',
    title: 'Up the Wick',
    author: 'Michael Faraday',
    source: 'The Chemical History of a Candle (1861)',
    openerLine: 'But how does the flame get hold of the fuel?',
    text: 'Then, there is another point about these candles which will answer a question,—that is, as to the way in which this fluid gets out of the cup, up the wick, and into the place of combustion. But how does the flame get hold of the fuel? There is a beautiful point about that—capillary attraction. It is by what is called capillary attraction that the fuel is conveyed to the part where combustion goes on, and is deposited there, not in a careless way, but very beautifully in the very midst of the centre of action which takes place around it.',
    anchors: ['cup', 'wick', 'combustion', 'capillary'],
    connectives: ['First…', 'Meanwhile…', 'The fuel rises because…'],
  },
  // https://www.galapagos.to/TEXTS/J-OF-R-G.HTM
  {
    id: 'galapagos-birds',
    title: 'The Mocking-Bird and the Pitcher',
    author: 'Charles Darwin',
    source: 'The Voyage of the Beagle (1839)',
    openerLine: 'It began very quietly to sip the water, and allowed me to lift it with the vessel from the ground.',
    text: 'Before concluding my account of the zoology of these islands, I must describe more in details the tameness of the birds. One day a mocking-bird alighted on the edge of a pitcher (made of the shell of a tortoise), which I held in my hand whilst lying down. It began very quietly to sip the water, and allowed me to lift it with the vessel from the ground. I often tried, and very nearly succeeded, in catching these birds by their legs. Formerly the birds appear to have been even tamer than at present.',
    anchors: ['mocking-bird', 'shell of a tortoise', 'sip the water', 'legs'],
    connectives: ['For example…', 'What surprised him was…', 'Earlier visitors found…'],
  },
  // https://www.gutenberg.org/ebooks/245
  {
    id: 'river-surface',
    title: 'Reading the River',
    author: 'Mark Twain',
    source: 'Life on the Mississippi (1883)',
    openerLine: 'The face of the water, in time, became a wonderful book.',
    text: 'It turned out to be true. The face of the water, in time, became a wonderful book—a book that was a dead language to the uneducated passenger, but which told its mind to me without reserve, delivering its most cherished secrets as clearly as if it uttered them with a voice. And it was not a book to be read once and thrown aside, for it had a new story to tell every day. Throughout the long twelve hundred miles there was never a page that was void of interest, never one that you could leave unread without loss, never one that you would want to skip, thinking you could find higher enjoyment in some other thing.',
    anchors: ['wonderful book', 'uneducated passenger', 'new story', 'twelve hundred miles'],
    connectives: ['At first…', 'With practice…', 'Each day…'],
  },
  // https://www.gutenberg.org/ebooks/105
  {
    id: 'anne-elliot',
    title: 'Anne Elliot on Advice',
    author: 'Jane Austen',
    source: 'Persuasion (1817)',
    openerLine: 'To me, she was in the place of a parent.',
    text: '“I have been thinking over the past, and trying impartially to judge of the right and wrong, I mean with regard to myself; and I must believe that I was right, much as I suffered from it, that I was perfectly right in being guided by the friend whom you will love better than you do now. To me, she was in the place of a parent. Do not mistake me, however. I am not saying that she did not err in her advice. It was, perhaps, one of those cases in which advice is good or bad only as the event decides; and for myself, I certainly never should, in any circumstance of tolerable similarity, give such advice.”',
    anchors: ['right and wrong', 'guided', 'parent', 'give such advice'],
    connectives: ['Looking back…', 'On the other hand…', 'In her judgment…'],
  },
  // https://www.gutenberg.org/ebooks/2944
  {
    id: 'latent-conviction',
    title: 'Speak Your Latent Conviction',
    author: 'Ralph Waldo Emerson',
    source: 'Self-Reliance (1841)',
    openerLine: 'A man should learn to detect and watch that gleam of light which flashes across his mind from within, more than the lustre of the firmament of bards and sages.',
    text: 'Speak your latent conviction, and it shall be the universal sense; for the inmost in due time becomes the outmost, and our first thought is rendered back to us by the trumpets of the Last Judgment. Familiar as the voice of the mind is to each, the highest merit we ascribe to Moses, Plato and Milton is that they set at naught books and traditions, and spoke not what men, but what they thought. A man should learn to detect and watch that gleam of light which flashes across his mind from within, more than the lustre of the firmament of bards and sages.',
    anchors: ['conviction', 'trumpets', 'traditions', 'gleam'],
    connectives: ['In other words…', 'For example…', 'That suggests…'],
  },
  // https://moderntranslationproject.com/seneca/moral-letters/morell/book-1/
  {
    id: 'guarding-time',
    title: 'The Hours We Lose',
    author: 'Seneca (trans. Thomas Morell)',
    source: 'Moral Letters to Lucilius, Letter I (1786)',
    openerLine: 'Where will you find a man who sets any value upon time?',
    text: 'Where will you find a man who sets any value upon time? who rates a day, or seems to understand that he dies daily? For herein are we deceived; we look forwards at death; whereas death, in a great measure, is already passed: all the lapsed years of life are in the tenure of death. Act therefore, my Lucilius, as you inform me you do. Embrace every hour: the stronger hold you have on today, the less will be your dependence on tomorrow. Life, however unimproved, still glides away.',
    anchors: ['sets any value', 'dies daily', 'lapsed years', 'embrace every hour'],
    connectives: ['Some hours…', 'Others…', 'The greatest loss…'],
  },
];

/** `beat` is the frozen gap before `nextPhase`. */
export type ReadRetellPhase = 'intro' | 'opener' | 'beat' | 'read' | 'retell' | 'extend' | 'done';
export type ReadRetellVoice = 'aloud' | 'mouthed';

export interface ReadRetellState {
  sampleMode: boolean;
  passageIndex: number;
  passage: ReadRetellPassage;
  /** The reader's own article, kept available while a built-in passage is showing. */
  customArticle: ReadingArticle | null;
  usingCustom: boolean;
  /** The text in play: the whole passage, or its opening sentences in a sample. */
  text: string;
  anchors: readonly string[];
  tokens: ReadingWordToken[];
  phase: ReadRetellPhase;
  nextPhase: 'read' | 'retell' | 'extend';
  /** Active time in the current phase. */
  phaseElapsedMs: number;
  /** Pacer running (read phase only). */
  playing: boolean;
  openerEnabled: boolean;
  /** 0 slow drawl, 1 emphasized, 2 natural. */
  openerStep: number;
  voice: ReadRetellVoice;
  wpm: number;
  overspeed: boolean;
  wordIndex: number;
  wordElapsedMs: number;
  anchorsCovered: number;
  peekRemainingMs: number;
  peeksUsed: number;
  connectiveIndex: number;
  /** Reading time before the pacer stopped for good. */
  readMs: number;
  /** Read, retell and extend phases carried to their end (0..3). */
  completedPhases: number;
}

export interface ReadRetellOptions {
  sampleMode?: boolean;
  passageIndex?: number;
  wpm?: number;
  rng?: Rng;
  customArticle?: ReadingArticle;
}

const clampWpm = (wpm: number) => (Number.isFinite(wpm)
  ? Math.max(READ_RETELL_MIN_WPM, Math.min(READ_RETELL_MAX_WPM, wpm))
  : DEFAULT_READING_WPM);

const sentenceSegmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
/** Words that say nothing about a passage. Any of these also covers its contractions (it's, they'd). */
const stopWords = new Set((
  'the and for but nor yet not are was were been being has had have having did does doing done can could may might must ' +
  'shall should will would let lets ought cannot you your yours she her hers him his its our ours they them their theirs ' +
  'who whom whose this that these those here there where when while why how what which whatever whenever wherever whether ' +
  'myself yourself himself herself itself ourselves themselves someone somebody something somewhere anyone anybody ' +
  'anything anywhere everyone everybody everything everywhere nobody nothing nowhere ' +
  'able about above across after afterwards again against ago all almost alone along already also although altogether ' +
  'always among amongst another any anyway apart around aside away back because before behind below beneath beside ' +
  'besides between beyond both during each either else enough especially even ever every except few fewer first from ' +
  'further furthermore hence however indeed inside instead into just last later least less like likely lot lots mainly ' +
  'many maybe meanwhile merely more moreover most mostly much near nearly neither never nevertheless next none now off ' +
  'often once one ones only onto other others otherwise out outside over own per perhaps please quite rather really ' +
  'round same second seem seemed seems several since some sometimes soon still such than then therefore though through ' +
  'throughout thus till together too toward towards twice two three under unless unlike until upon usually various very ' +
  'via well whereas whilst with within without yes ' +
  'came come comes coming gave get gets getting give given gives giving goes going gone got keep keeps kept know known ' +
  'knows made make makes making mean means need needs put said say saying says see seen take taken takes taking tell ' +
  'thing things think thought told took use used uses using want wanted wants way ways went ' +
  'bad big certain day days different good great large little long new old people small sure time times year years'
).split(' '));

function isStopWord(word: string): boolean {
  return word.endsWith("n't") || stopWords.has(word) || stopWords.has(word.replace(/'(?:s|d|m|re|ve|ll)$/, ''));
}

/** One content word per quarter of the text where possible, in reading order. */
function pickAnchors(text: string): string[] {
  const candidates = new Map<string, { word: string; index: number; offsets: number[] }>();
  for (const { 0: word, index } of text.matchAll(/\p{L}+(?:[’'-]\p{L}+)*/gu)) {
    const key = word.toLowerCase().replaceAll('’', "'");
    if (key.length < 3 || isStopWord(key)) continue;
    const existing = candidates.get(key);
    if (existing) existing.offsets.push(index);
    else candidates.set(key, { word, index, offsets: [index] });
  }
  const score = ({ word, offsets }: { word: string; offsets: number[] }) =>
    Math.min(word.length, 10) + 2 * (offsets.length - 1);
  const ranked = [...candidates.values()].sort((a, b) => score(b) - score(a) || a.index - b.index);
  const quarters = Array.from({ length: CUSTOM_ANCHORS }, (_, quarter) => ranked.flatMap((item) => {
    const index = item.offsets.find((offset) => Math.floor(offset * CUSTOM_ANCHORS / text.length) === quarter);
    return index === undefined ? [] : [{ item, index }];
  }));
  const used = new Set<string>();
  const selected: { word: string; index: number }[] = [];
  for (const quarter of quarters.sort((a, b) => a.length - b.length)) {
    const match = quarter.find(({ item }) => !used.has(item.word));
    if (!match) continue;
    used.add(match.item.word);
    selected.push({ word: match.item.word, index: match.index });
  }
  return [...selected, ...ranked.filter(({ word }) => !used.has(word))]
    .slice(0, CUSTOM_ANCHORS).sort((a, b) => a.index - b.index).map(({ word }) => word);
}

export function buildReadRetellPassageFromArticle(article: ReadingArticle): ReadRetellPassage {
  const words = article.paragraphs.filter((paragraph) => paragraph.trim()).join(' ').trim().split(/\s+/u);
  const opening = words.slice(0, 136).join(' ');
  let text = words.slice(0, 120).join(' ');

  if (words.length <= 135) {
    text = opening;
  } else {
    let bestDistance = Infinity;
    for (const { segment, index } of sentenceSegmenter.segment(opening)) {
      const end = index + segment.length;
      if (end === opening.length) break;
      const candidate = opening.slice(0, end).trimEnd();
      const wordCount = candidate.split(/\s+/u).length;
      const distance = Math.abs(wordCount - 120);
      if (wordCount >= 95 && wordCount <= 135 && distance < bestDistance) {
        text = candidate;
        bestDistance = distance;
      }
    }
  }

  return {
    id: article.id,
    title: article.title,
    author: 'Your library',
    source: article.subtitle.trim() || 'Saved passage',
    openerLine: sentenceSegmenter.segment(text)[Symbol.iterator]().next().value?.segment.trim() || article.title,
    text,
    anchors: pickAnchors(text),
    connectives: ['First…', 'For example…', 'That means…'],
  };
}

/** A sample keeps whole sentences, up to and including the one that holds its last anchor. */
function sampleText({ text, anchors }: ReadRetellPassage): string {
  const lastAnchor = anchors[SAMPLE_ANCHORS - 1];
  if (!lastAnchor) return text;
  const anchorAt = text.toLowerCase().indexOf(lastAnchor.toLowerCase()) + lastAnchor.length - 1;
  for (const { segment, index } of sentenceSegmenter.segment(text)) {
    if (index + segment.length > anchorAt) return text.slice(0, index + segment.length).trim();
  }
  return text;
}

function loadPassage(index: number, sampleMode: boolean, customArticle: ReadingArticle | null = null) {
  const count = READ_RETELL_PASSAGES.length;
  const passageIndex = ((Math.trunc(index) % count) + count) % count;
  const passage = customArticle ? buildReadRetellPassageFromArticle(customArticle) : READ_RETELL_PASSAGES[passageIndex];
  const text = sampleMode ? sampleText(passage) : passage.text;
  return {
    passageIndex,
    passage,
    usingCustom: customArticle !== null,
    text,
    anchors: sampleMode ? passage.anchors.slice(0, SAMPLE_ANCHORS) : passage.anchors,
    tokens: tokenizeArticle({ id: passage.id, title: passage.title, subtitle: '', paragraphs: [text] }),
  };
}

export function createReadRetellState({
  sampleMode = false, passageIndex, wpm = DEFAULT_READING_WPM, rng, customArticle,
}: ReadRetellOptions = {}): ReadRetellState {
  const index = passageIndex !== undefined && Number.isFinite(passageIndex)
    ? passageIndex
    : Math.floor(drawDrillRandom(createDrillSeed(rng)).draw * READ_RETELL_PASSAGES.length);
  return {
    sampleMode,
    ...loadPassage(index, sampleMode, customArticle),
    customArticle: customArticle ?? null,
    phase: 'intro',
    nextPhase: 'read',
    phaseElapsedMs: 0,
    playing: false,
    openerEnabled: false,
    openerStep: 0,
    voice: 'aloud',
    wpm: clampWpm(wpm),
    overspeed: false,
    wordIndex: 0,
    wordElapsedMs: 0,
    anchorsCovered: 0,
    peekRemainingMs: 0,
    peeksUsed: 0,
    connectiveIndex: 0,
    readMs: 0,
    completedPhases: 0,
  };
}

/* ---------- Setup ---------- */

export function nextReadRetellPassage(state: ReadRetellState): ReadRetellState {
  return state.phase === 'intro' ? { ...state, ...loadPassage(state.passageIndex + 1, state.sampleMode) } : state;
}

/** Return to the reader's own article after browsing the built-in passages. */
export function returnToCustomReadRetell(state: ReadRetellState): ReadRetellState {
  return state.phase === 'intro' && state.customArticle && !state.usingCustom
    ? { ...state, ...loadPassage(state.passageIndex, state.sampleMode, state.customArticle) } : state;
}

export function toggleReadRetellOpener(state: ReadRetellState): ReadRetellState {
  return state.phase === 'intro' ? { ...state, openerEnabled: !state.openerEnabled } : state;
}

export function toggleReadRetellVoice(state: ReadRetellState): ReadRetellState {
  return { ...state, voice: state.voice === 'aloud' ? 'mouthed' : 'aloud' };
}

const paceIsLive = ({ phase }: ReadRetellState) => phase === 'intro' || phase === 'opener' || phase === 'read';

export function setReadRetellWpm(state: ReadRetellState, wpm: number): ReadRetellState {
  return paceIsLive(state) ? { ...state, wpm: clampWpm(wpm) } : state;
}

export function adjustReadRetellWpm(state: ReadRetellState, direction: number): ReadRetellState {
  return Number.isFinite(direction) ? setReadRetellWpm(state, state.wpm + Math.sign(direction) * WPM_STEP) : state;
}

export function toggleReadRetellOverspeed(state: ReadRetellState): ReadRetellState {
  return paceIsLive(state) ? { ...state, overspeed: !state.overspeed } : state;
}

/* ---------- Phases ---------- */

function enterPhase(state: ReadRetellState, phase: ReadRetellPhase): ReadRetellState {
  return { ...state, phase, phaseElapsedMs: 0, playing: phase === 'read', peekRemainingMs: 0 };
}

const enterBeat = (state: ReadRetellState, nextPhase: ReadRetellState['nextPhase']): ReadRetellState =>
  enterPhase({ ...state, nextPhase }, 'beat');

/** Leave the beat: the next phase's clock starts now. */
export function startReadRetellPhase(state: ReadRetellState): ReadRetellState {
  return state.phase === 'beat' ? enterPhase(state, state.nextPhase) : state;
}

function completePhase(state: ReadRetellState, next: 'extend' | 'done'): ReadRetellState {
  const completed = { ...state, completedPhases: state.completedPhases + 1 };
  return next === 'extend' ? enterBeat(completed, next) : enterPhase(completed, next);
}

export function startReadRetell(state: ReadRetellState): ReadRetellState {
  if (state.phase !== 'intro') return state;
  return enterPhase(state, state.openerEnabled ? 'opener' : 'read');
}

/** The single Space / tap action: what it does depends only on the phase. */
export function pressReadRetell(state: ReadRetellState): ReadRetellState {
  switch (state.phase) {
    case 'intro':
      return startReadRetell(state);
    case 'opener':
      return state.openerStep + 1 < READ_RETELL_OPENER_STEPS.length
        ? { ...state, openerStep: state.openerStep + 1, phaseElapsedMs: 0 }
        : enterBeat(state, 'read');
    case 'read':
      return { ...state, playing: !state.playing };
    case 'retell': {
      const anchorsCovered = Math.min(state.anchorsCovered + 1, state.anchors.length);
      const next = { ...state, anchorsCovered };
      return anchorsCovered >= state.anchors.length ? completePhase(next, 'extend') : next;
    }
    case 'extend':
      return state.phaseElapsedMs < READ_RETELL_MIN_EXTEND_MS ? state : completePhase(state, 'done');
    case 'beat':
    case 'done':
      return state;
  }
}

/** Move on early. A skipped phase is not counted as completed. */
export function skipReadRetellPhase(state: ReadRetellState): ReadRetellState {
  switch (state.phase) {
    case 'opener': return enterBeat(state, 'read');
    case 'read': return enterBeat(state, 'retell');
    case 'retell': return enterBeat(state, 'extend');
    default: return state;
  }
}

export function peekReadRetell(state: ReadRetellState): ReadRetellState {
  if (state.phase !== 'retell' || state.peekRemainingMs > 0) return state;
  return { ...state, peekRemainingMs: READ_RETELL_PEEK_MS, peeksUsed: state.peeksUsed + 1 };
}

export function cycleReadRetellConnective(state: ReadRetellState): ReadRetellState {
  if (state.phase !== 'extend') return state;
  return { ...state, connectiveIndex: (state.connectiveIndex + 1) % state.passage.connectives.length };
}

/** Increase the previous sentence's pace by 5%, within the pace control's limits. */
export function readRetellEffectiveWpm(state: ReadRetellState): number {
  const sentence = state.overspeed ? state.tokens[state.wordIndex]?.sentenceIndex ?? 0 : 0;
  return Math.min(READ_RETELL_MAX_WPM, state.wpm * (1 + OVERSPEED_PER_SENTENCE) ** sentence);
}

export function readRetellWordMs(state: ReadRetellState): number {
  const token = state.tokens[state.wordIndex];
  return token ? getWordDurationMs(token, readRetellEffectiveWpm(state)) : 0;
}

function tickReading(state: ReadRetellState, deltaMs: number): ReadRetellState {
  if (!state.playing) return state;
  let next = state;
  let left = deltaMs;
  while (next.wordIndex < next.tokens.length) {
    const need = Math.max(0, readRetellWordMs(next) - next.wordElapsedMs);
    if (left < need) {
      const readMs = next.readMs + left;
      return { ...next, wordElapsedMs: next.wordElapsedMs + left, readMs, phaseElapsedMs: readMs };
    }
    left -= need;
    next = { ...next, wordIndex: next.wordIndex + 1, wordElapsedMs: 0, readMs: next.readMs + need };
  }
  return enterBeat({ ...next, completedPhases: next.completedPhases + 1 }, 'retell');
}

export function tickReadRetell(state: ReadRetellState, deltaMs: number): ReadRetellState {
  if (!Number.isFinite(deltaMs) || deltaMs <= 0) return state;
  switch (state.phase) {
    case 'intro':
    case 'beat':
    case 'done':
      return state;
    case 'read':
      return tickReading(state, deltaMs);
    case 'opener': {
      const remaining = READ_RETELL_OPENER_STEP_MS - state.phaseElapsedMs;
      return deltaMs >= remaining
        ? tickReadRetell(pressReadRetell(state), deltaMs - remaining)
        : { ...state, phaseElapsedMs: state.phaseElapsedMs + deltaMs };
    }
    default:
      return {
        ...state,
        phaseElapsedMs: state.phaseElapsedMs + deltaMs,
        peekRemainingMs: Math.max(0, state.peekRemainingMs - deltaMs),
      };
  }
}

/** Measured pace over the words actually read, or 0 when too little was read to say. */
export function readRetellMeasuredWpm(state: ReadRetellState): number {
  return state.readMs >= MIN_PACE_MS ? Math.round(state.wordIndex / (state.readMs / 60_000)) : 0;
}

export function summarizeReadRetell(state: ReadRetellState, durationSec: number, earlyExit: boolean): DrillSummary {
  const wpm = readRetellMeasuredWpm(state);
  const anchorsTotal = state.anchors.length;
  return {
    drillId: 'read-retell',
    durationSec,
    earlyExit,
    metricLabel: [
      wpm > 0 && `${wpm} WPM`,
      `${state.anchorsCovered}/${anchorsTotal} anchors`,
      state.phase === 'done' && 'Extended',
    ].filter(Boolean).join(' · '),
    metrics: {
      wpm,
      anchorsCovered: state.anchorsCovered,
      anchorsTotal,
      peeksUsed: state.peeksUsed,
      completedPhases: state.completedPhases,
    },
  };
}
