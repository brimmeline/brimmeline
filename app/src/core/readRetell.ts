import { createDrillSeed, drawDrillRandom } from './drillRandom';
import { DEFAULT_READING_WPM, getWordDurationMs, tokenizeArticle } from './reading';
import type { DrillSummary, ReadingWordToken, Rng } from './types';

export const READ_RETELL_MIN_WPM = 110;
export const READ_RETELL_MAX_WPM = 260;
export const READ_RETELL_PEEK_MS = 3_000;
/** Tight one-sentence distillation word cap. */
export const SYNTHESIS_MAX_WORDS = 18;
/** Soft guide for distillation (never cuts the user off). */
export const READ_RETELL_GUIDE_MS = { distill: 45_000 } as const;

const WPM_STEP = 5;
const OVERSPEED_PER_SENTENCE = 0.05;
const SAMPLE_ANCHORS = 2;
/** Shortest reading time that gives a meaningful measured pace. */
const MIN_PACE_MS = 2_000;

export interface ReadRetellPassage {
  id: string;
  title: string;
  author: string;
  source: string;
  text: string;
  /** Key concepts found in the passage, in reading order. */
  anchors: readonly string[];
}

export const READ_RETELL_PASSAGES: readonly ReadRetellPassage[] = [
  // https://www.gutenberg.org/ebooks/20203
  {
    id: 'spectator',
    title: 'Rebuilding The Spectator',
    author: 'Benjamin Franklin',
    source: 'Autobiography (1791)',
    text: 'I bought it, read it over and over, and was much delighted with it. I thought the writing excellent, and wished, if possible, to imitate it. With this view I took some of the papers, and, making short hints of the sentiment in each sentence, laid them by a few days, and then, without looking at the book, tried to complete the papers again, by expressing each hinted sentiment at length, and as fully as it had been expressed before, in any suitable words that should come to hand. Then I compared my Spectator with the original, discovered some of my faults, and corrected them.',
    anchors: ['imitate', 'short hints', 'without looking', 'original'],
  },
  // https://www.gutenberg.org/files/57628/57628-h/57628-h.htm#CHAPTER_XI
  {
    id: 'attention',
    title: 'Attention at a Dinner Party',
    author: 'William James',
    source: 'The Principles of Psychology, Chapter XI (1890)',
    text: 'All forms of attentive effort would be exercised at once by one whom we might suppose at a dinner-party resolutely to listen to a neighbor giving him insipid and unwelcome advice in a low voice, whilst all around the guests were loudly laughing and talking about exciting and interesting things. There is no such thing as voluntary attention sustained for more than a few seconds at a time. What is called sustained voluntary attention is a repetition of successive efforts which bring back the topic to the mind.',
    anchors: ['dinner-party', 'low voice', 'laughing', 'successive efforts'],
  },
  // https://www.gutenberg.org/ebooks/14474
  {
    id: 'candle-wick',
    title: 'Up the Wick',
    author: 'Michael Faraday',
    source: 'The Chemical History of a Candle (1861)',
    text: 'Then, there is another point about these candles which will answer a question,—that is, as to the way in which this fluid gets out of the cup, up the wick, and into the place of combustion. But how does the flame get hold of the fuel? There is a beautiful point about that—capillary attraction. It is by what is called capillary attraction that the fuel is conveyed to the part where combustion goes on, and is deposited there, not in a careless way, but very beautifully in the very midst of the centre of action which takes place around it.',
    anchors: ['cup', 'wick', 'combustion', 'capillary'],
  },
  // https://www.galapagos.to/TEXTS/J-OF-R-G.HTM
  {
    id: 'galapagos-birds',
    title: 'The Mocking-Bird and the Pitcher',
    author: 'Charles Darwin',
    source: 'The Voyage of the Beagle (1839)',
    text: 'Before concluding my account of the zoology of these islands, I must describe more in details the tameness of the birds. One day a mocking-bird alighted on the edge of a pitcher (made of the shell of a tortoise), which I held in my hand whilst lying down. It began very quietly to sip the water, and allowed me to lift it with the vessel from the ground. I often tried, and very nearly succeeded, in catching these birds by their legs. Formerly the birds appear to have been even tamer than at present.',
    anchors: ['mocking-bird', 'shell of a tortoise', 'sip the water', 'legs'],
  },
  // https://www.gutenberg.org/ebooks/245
  {
    id: 'river-surface',
    title: 'Reading the River',
    author: 'Mark Twain',
    source: 'Life on the Mississippi (1883)',
    text: 'It turned out to be true. The face of the water, in time, became a wonderful book—a book that was a dead language to the uneducated passenger, but which told its mind to me without reserve, delivering its most cherished secrets as clearly as if it uttered them with a voice. And it was not a book to be read once and thrown aside, for it had a new story to tell every day. Throughout the long twelve hundred miles there was never a page that was void of interest, never one that you could leave unread without loss, never one that you would want to skip, thinking you could find higher enjoyment in some other thing.',
    anchors: ['wonderful book', 'uneducated passenger', 'new story', 'twelve hundred miles'],
  },
  // https://www.gutenberg.org/ebooks/105
  {
    id: 'anne-elliot',
    title: 'Anne Elliot on Advice',
    author: 'Jane Austen',
    source: 'Persuasion (1817)',
    text: '“I have been thinking over the past, and trying impartially to judge of the right and wrong, I mean with regard to myself; and I must believe that I was right, much as I suffered from it, that I was perfectly right in being guided by the friend whom you will love better than you do now. To me, she was in the place of a parent. Do not mistake me, however. I am not saying that she did not err in her advice. It was, perhaps, one of those cases in which advice is good or bad only as the event decides; and for myself, I certainly never should, in any circumstance of tolerable similarity, give such advice.”',
    anchors: ['right and wrong', 'guided', 'parent', 'give such advice'],
  },
  // https://www.gutenberg.org/ebooks/2944
  {
    id: 'latent-conviction',
    title: 'Speak Your Latent Conviction',
    author: 'Ralph Waldo Emerson',
    source: 'Self-Reliance (1841)',
    text: 'Speak your latent conviction, and it shall be the universal sense; for the inmost in due time becomes the outmost, and our first thought is rendered back to us by the trumpets of the Last Judgment. Familiar as the voice of the mind is to each, the highest merit we ascribe to Moses, Plato and Milton is that they set at naught books and traditions, and spoke not what men, but what they thought. A man should learn to detect and watch that gleam of light which flashes across his mind from within, more than the lustre of the firmament of bards and sages.',
    anchors: ['conviction', 'trumpets', 'traditions', 'gleam'],
  },
  // https://moderntranslationproject.com/seneca/moral-letters/morell/book-1/
  {
    id: 'guarding-time',
    title: 'The Hours We Lose',
    author: 'Seneca (trans. Thomas Morell)',
    source: 'Moral Letters to Lucilius, Letter I (1786)',
    text: 'Where will you find a man who sets any value upon time? who rates a day, or seems to understand that he dies daily? For herein are we deceived; we look forwards at death; whereas death, in a great measure, is already passed: all the lapsed years of life are in the tenure of death. Act therefore, my Lucilius, as you inform me you do. Embrace every hour: the stronger hold you have on today, the less will be your dependence on tomorrow. Life, however unimproved, still glides away.',
    anchors: ['sets any value', 'dies daily', 'lapsed years', 'embrace every hour'],
  },
  // https://www.gutenberg.org/ebooks/3300
  {
    id: 'pin-factory',
    title: 'The Pin-Maker’s Trade',
    author: 'Adam Smith',
    source: 'The Wealth of Nations (1776)',
    text: 'One man draws out the wire, another straights it, a third cuts it, a fourth points it, a fifth grinds it at the top for receiving the head; to make the head requires two or three distinct operations; to put it on is a peculiar business, to whiten the pins is another; it is even a trade by itself to put them into the paper. I have seen a small manufactory of this kind where ten men only were employed, and they could make among them upwards of forty-eight thousand pins in a day. If they had all wrought separately and independently, they certainly could not each of them have made twenty.',
    anchors: ['draws out', 'distinct operations', 'forty-eight thousand', 'separately'],
  },
  // https://www.gutenberg.org/ebooks/205
  {
    id: 'deliberately',
    title: 'Living Deliberately',
    author: 'Henry David Thoreau',
    source: 'Walden (1854)',
    text: 'I went to the woods because I wished to live deliberately, to front only the essential facts of life, and see if I could not learn what it had to teach, and not, when I came to die, discover that I had not lived. I did not wish to live what was not life, living is so dear; nor did I wish to practise resignation, unless it was quite necessary. I wanted to live deep and suck out all the marrow of life, to cut a broad swath and shave close, to drive life into a corner, and reduce it to its lowest terms.',
    anchors: ['deliberately', 'essential facts', 'resignation', 'lowest terms'],
  },
  // https://www.gutenberg.org/ebooks/2680
  {
    id: 'inner-citadel',
    title: 'Retreat Within',
    author: 'Marcus Aurelius (trans. George Long)',
    source: 'Meditations, Book IV (1862)',
    text: 'Men seek retreats for themselves, houses in the country, sea-shores, and mountains; and thou too art wont to desire such things very much. But this is altogether a mark of the most common sort of men, for it is in thy power whenever thou shalt choose to retire into thyself. For nowhere either with more quiet or more freedom from trouble does a man retire than into his own soul. Constantly then give to thyself this retreat, and renew thyself; and let thy principles be brief and fundamental, which, as soon as thou shalt recur to them, will be sufficient to cleanse the soul completely.',
    anchors: ['retreats', 'retire into thyself', 'renew thyself', 'brief and fundamental'],
  },
  // https://www.gutenberg.org/ebooks/5200
  {
    id: 'reading-bacon',
    title: 'Of Studies',
    author: 'Francis Bacon',
    source: 'Essays (1625)',
    text: 'Read not to contradict and confute; nor to believe and take for granted; nor to find talk and discourse; but to weigh and consider. Some books are to be tasted, others to be swallowed, and some few to be chewed and digested; that is, some books are to be read only in parts; others to be read, but not curiously; and some few to be read wholly, and with diligence and attention. Reading maketh a full man; conference a ready man; and writing an exact man.',
    anchors: ['weigh and consider', 'tasted', 'chewed and digested', 'exact man'],
  },
];

/** `beat` is the frozen pause between Read and Distill. */
export type ReadRetellPhase = 'intro' | 'read' | 'beat' | 'distill' | 'done';
export type SynthesisDelivery = 'typed' | 'spoken';

export interface ReadRetellState {
  sampleMode: boolean;
  passageIndex: number;
  passage: ReadRetellPassage;
  text: string;
  anchors: readonly string[];
  tokens: ReadingWordToken[];
  phase: ReadRetellPhase;
  phaseElapsedMs: number;
  playing: boolean;
  wpm: number;
  overspeed: boolean;
  wordIndex: number;
  wordElapsedMs: number;
  peekRemainingMs: number;
  peeksUsed: number;
  readMs: number;
  completedPhases: number;
  /** Held strictly in memory for the completion screen; never saved or synced. */
  distilledText: string;
  delivery: SynthesisDelivery | null;
}

export interface ReadRetellOptions {
  sampleMode?: boolean;
  passageIndex?: number;
  wpm?: number;
  rng?: Rng;
}

const clampWpm = (wpm: number) => (Number.isFinite(wpm)
  ? Math.max(READ_RETELL_MIN_WPM, Math.min(READ_RETELL_MAX_WPM, wpm))
  : DEFAULT_READING_WPM);

const sentenceSegmenter = new Intl.Segmenter('en', { granularity: 'sentence' });

function sampleText({ text, anchors }: ReadRetellPassage): string {
  const lastAnchor = anchors[SAMPLE_ANCHORS - 1];
  if (!lastAnchor) return text;
  const anchorAt = text.toLowerCase().indexOf(lastAnchor.toLowerCase()) + lastAnchor.length - 1;
  for (const { segment, index } of sentenceSegmenter.segment(text)) {
    if (index + segment.length > anchorAt) return text.slice(0, index + segment.length).trim();
  }
  return text;
}

function loadPassage(index: number, sampleMode: boolean) {
  const count = READ_RETELL_PASSAGES.length;
  const passageIndex = ((Math.trunc(index) % count) + count) % count;
  const passage = READ_RETELL_PASSAGES[passageIndex];
  const text = sampleMode ? sampleText(passage) : passage.text;
  return {
    passageIndex,
    passage,
    text,
    anchors: sampleMode ? passage.anchors.slice(0, SAMPLE_ANCHORS) : passage.anchors,
    tokens: tokenizeArticle({ id: passage.id, title: passage.title, subtitle: '', paragraphs: [text] }),
  };
}

export function createReadRetellState({
  sampleMode = false, passageIndex, wpm = DEFAULT_READING_WPM, rng,
}: ReadRetellOptions = {}): ReadRetellState {
  const index = passageIndex !== undefined && Number.isFinite(passageIndex)
    ? passageIndex
    : Math.floor(drawDrillRandom(createDrillSeed(rng)).draw * READ_RETELL_PASSAGES.length);
  return {
    sampleMode,
    ...loadPassage(index, sampleMode),
    phase: 'intro',
    phaseElapsedMs: 0,
    playing: false,
    wpm: clampWpm(wpm),
    overspeed: false,
    wordIndex: 0,
    wordElapsedMs: 0,
    peekRemainingMs: 0,
    peeksUsed: 0,
    readMs: 0,
    completedPhases: 0,
    distilledText: '',
    delivery: null,
  };
}

/* ---------- Word cap & anchor matching ---------- */

export function countSynthesisWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/u).length : 0;
}

/** Keep distillation to one tight sentence of at most SYNTHESIS_MAX_WORDS words (no newlines). */
export function clampSynthesisWords(text: string): string {
  const clean = text.replace(/[\r\n]+/g, ' ');
  const tokens = clean.trim().split(/\s+/u).filter(Boolean);
  if (tokens.length <= SYNTHESIS_MAX_WORDS) return clean;
  // Allow trimming back down, block adding words past the cap.
  let count = 0;
  let end = clean.length;
  for (const match of clean.matchAll(/\S+/gu)) {
    count++;
    if (count === SYNTHESIS_MAX_WORDS) {
      end = (match.index ?? 0) + match[0].length;
      break;
    }
  }
  return clean.slice(0, end);
}

/** Check which passage anchors (or their primary words) show up in a typed distillation. */
export function matchedSynthesisAnchors(sentence: string, anchors: readonly string[]): string[] {
  const norm = sentence.normalize('NFKC').toLowerCase();
  if (!norm.trim()) return [];
  const words = new Set(norm.match(/[a-z0-9]+/gu) ?? []);
  return anchors.filter((anchor) => {
    const low = anchor.toLowerCase();
    if (norm.includes(low)) return true;
    const parts = (low.match(/[a-z0-9]+/gu) ?? []).filter((w) => w.length >= 4);
    return parts.length > 0 && parts.some((part) => words.has(part) || norm.includes(part.slice(0, Math.max(4, part.length - 1))));
  });
}

/* ---------- Setup & Controls ---------- */

export function nextReadRetellPassage(state: ReadRetellState): ReadRetellState {
  return state.phase === 'intro' ? { ...state, ...loadPassage(state.passageIndex + 1, state.sampleMode) } : state;
}

const paceIsLive = ({ phase }: ReadRetellState) => phase === 'intro' || phase === 'read';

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

export function startReadRetell(state: ReadRetellState): ReadRetellState {
  return state.phase === 'intro' ? enterPhase(state, 'read') : state;
}

export function startReadRetellPhase(state: ReadRetellState): ReadRetellState {
  return state.phase === 'beat' ? enterPhase(state, 'distill') : state;
}

export function pressReadRetell(state: ReadRetellState): ReadRetellState {
  switch (state.phase) {
    case 'intro':
      return startReadRetell(state);
    case 'read':
      return { ...state, playing: !state.playing };
    case 'beat':
      return startReadRetellPhase(state);
    default:
      return state;
  }
}

export function skipReadRetellPhase(state: ReadRetellState): ReadRetellState {
  return state.phase === 'read' ? enterPhase(state, 'beat') : state;
}

export function peekReadRetell(state: ReadRetellState): ReadRetellState {
  if (state.phase !== 'distill' || state.peekRemainingMs > 0) return state;
  return { ...state, peekRemainingMs: READ_RETELL_PEEK_MS, peeksUsed: state.peeksUsed + 1 };
}

/** Complete distillation by typing a <=18-word sentence OR logging a spoken distillation. */
export function submitSynthesisDistillation(
  state: ReadRetellState,
  delivery: SynthesisDelivery,
  text = '',
): ReadRetellState {
  if (state.phase !== 'distill') return state;
  const cleaned = delivery === 'typed' ? clampSynthesisWords(text).trim() : '';
  if (delivery === 'typed' && countSynthesisWords(cleaned) === 0) return state;
  return {
    ...enterPhase(state, 'done'),
    distilledText: cleaned,
    delivery,
    completedPhases: state.completedPhases + 1,
  };
}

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
  return enterPhase({ ...next, completedPhases: next.completedPhases + 1 }, 'beat');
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
    case 'distill':
      return {
        ...state,
        phaseElapsedMs: state.phaseElapsedMs + deltaMs,
        peekRemainingMs: Math.max(0, state.peekRemainingMs - deltaMs),
      };
  }
}

export function readRetellMeasuredWpm(state: ReadRetellState): number {
  return state.readMs >= MIN_PACE_MS ? Math.round(state.wordIndex / (state.readMs / 60_000)) : 0;
}

export function summarizeReadRetell(state: ReadRetellState, durationSec: number, earlyExit: boolean): DrillSummary {
  const wpm = readRetellMeasuredWpm(state);
  const wordsUsed = state.delivery === 'typed' ? countSynthesisWords(state.distilledText) : 0;
  const anchorsMatched = state.delivery === 'typed' ? matchedSynthesisAnchors(state.distilledText, state.anchors).length : 0;
  const deliveryLabel = state.delivery === 'typed'
    ? `Distilled in ${wordsUsed} word${wordsUsed === 1 ? '' : 's'}`
    : state.delivery === 'spoken' ? 'Distilled aloud' : '';
  return {
    drillId: 'read-retell',
    durationSec,
    earlyExit,
    metricLabel: [
      wpm > 0 && `${wpm} WPM`,
      deliveryLabel,
      state.peeksUsed > 0 && `${state.peeksUsed} peek${state.peeksUsed === 1 ? '' : 's'}`,
    ].filter(Boolean).join(' · '),
    metrics: {
      wpm,
      wordsUsed,
      anchorsCovered: anchorsMatched,
      anchorsTotal: state.anchors.length,
      peeksUsed: state.peeksUsed,
      completedPhases: state.completedPhases,
    },
  };
}
