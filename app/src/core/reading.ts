import type { DrillSummary, ReadingArticle, ReadingState, ReadingWordToken } from './types';

export const MIN_READING_WPM = 100;
export const MAX_READING_WPM = 280;
export const DEFAULT_READING_WPM = 150;
export const READING_SAMPLE_WORDS = 120;

const WPM_STEP = 5;
const RAMP_INTERVAL = 45;
const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });

export function clampReadingWpm(wpm: number): number {
  if (!Number.isFinite(wpm)) return DEFAULT_READING_WPM;
  return Math.max(MIN_READING_WPM, Math.min(MAX_READING_WPM, wpm));
}

function parseReadingParagraph(paragraph: string) {
  const quotePrefix = paragraph.match(/^\s*(?:>\s*)+/u)?.[0] ?? '';
  const withoutQuote = paragraph.slice(quotePrefix.length);
  const headingPrefix = withoutQuote.match(/^\s*#{1,6}\s+/u)?.[0] ?? '';
  const input = withoutQuote.slice(headingPrefix.length)
    .replace(/([—–])(?=[\p{L}\p{N}])/gu, '$1 ');
  const italic = new Uint8Array(input.length);
  const bold = new Uint8Array(input.length);
  const open: { width: number; start: number }[] = [];
  let text = '';

  for (const match of input.matchAll(/\*+|[^*]+/gu)) {
    const piece = match[0];
    if (!piece.startsWith('*')) {
      text += piece;
      continue;
    }

    let remaining = piece.length;
    const canClose = match.index > 0 && /\S/u.test(input[match.index - 1]);
    const canOpen = /\S/u.test(input[match.index + piece.length] ?? '');
    let marker = open.at(-1);
    while (canClose && marker && remaining >= marker.width) {
      const flags = marker.width === 1 ? italic : bold;
      flags.fill(1, marker.start, text.length);
      remaining -= marker.width;
      open.pop();
      marker = open.at(-1);
    }
    if (canOpen && remaining >= 2 && !open.some(({ width }) => width === 2)) {
      open.push({ width: 2, start: text.length });
      remaining -= 2;
    }
    if (canOpen && remaining === 1 && !open.some(({ width }) => width === 1)) {
      open.push({ width: 1, start: text.length });
    }
  }

  return { text, italic, bold, quote: !!quotePrefix, heading: !!headingPrefix };
}

function wordsInSentence(sentence: string): { text: string; offset: number }[] {
  const words: { text: string; offset: number }[] = [];
  let leadingPunctuation = '';
  for (const { 0: piece, index } of sentence.matchAll(/\S+/gu)) {
    const letterOffset = piece.search(/[\p{L}\p{N}]/u);
    const last = words.at(-1);
    if (letterOffset >= 0) {
      words.push({ text: leadingPunctuation + piece, offset: index + letterOffset });
      leadingPunctuation = '';
    } else if (last) {
      last.text += piece;
    } else {
      leadingPunctuation += piece;
    }
  }
  return words;
}

export function tokenizeArticle(article: ReadingArticle): ReadingWordToken[] {
  const tokens: ReadingWordToken[] = [];
  let sentenceIndex = 0;

  article.paragraphs.forEach((paragraph, paragraphIndex) => {
    const formatted = parseReadingParagraph(paragraph);
    for (const { segment, index } of sentences.segment(formatted.text)) {
      const words = wordsInSentence(segment);
      if (!words.length) continue;

      words.forEach(({ text, offset }, wordIndex) => {
        const length = text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
        const punctuationPause = /[,;:—–]["'”’»)\]}]*$/u.test(text) ? 0.65 : 0;
        const sentencePause = wordIndex === words.length - 1 ? 1.35 : 0;
        tokens.push({
          index: tokens.length,
          paragraphIndex,
          sentenceIndex,
          text,
          ...(formatted.italic[index + offset] ? { italic: true } : {}),
          ...(formatted.bold[index + offset] ? { bold: true } : {}),
          ...(formatted.quote ? { quote: true } : {}),
          ...(formatted.heading ? { heading: true } : {}),
          weight: 0.75 + Math.min(length, 18) * 0.05 + punctuationPause + sentencePause,
        });
      });
      sentenceIndex++;
    }
    const lastWord = tokens.at(-1);
    if (lastWord?.paragraphIndex === paragraphIndex) lastWord.weight += 0.90;
  });

  if (tokens.length === 0) return tokens;
  const meanWeight = tokens.reduce((sum, token) => sum + token.weight, 0) / tokens.length;
  return tokens.map((token) => ({ ...token, weight: token.weight / meanWeight }));
}

export function getWordDurationMs(token: ReadingWordToken, wpm: number): number {
  return (60_000 / clampReadingWpm(wpm)) * token.weight;
}

export function createReadingState(
  article: ReadingArticle,
  wpm = DEFAULT_READING_WPM,
  autoRamp = false,
  startIndex = 0,
): ReadingState {
  const tokens = tokenizeArticle(article);
  const clamped = tokens.length === 0 ? 0 : Math.max(0, Math.min(tokens.length - 1, Math.trunc(startIndex)));
  return {
    articleId: article.id,
    title: article.title,
    tokens,
    currentIndex: clamped,
    wpm: clampReadingWpm(wpm),
    autoRamp,
    playing: false,
    wordsReadCount: 0,
    wordsSinceRamp: 0,
    finished: tokens.length === 0,
  };
}

/** Trim a long passage to a ~120-word sentence-aligned preview for locked samples. */
export function sliceReadingSample(article: ReadingArticle, maxWords = READING_SAMPLE_WORDS): ReadingArticle {
  const tokens = tokenizeArticle(article);
  if (tokens.length <= maxWords) return article;
  const maxAllowed = Math.round(maxWords * 1.35);
  const targetSentence = tokens[Math.min(tokens.length - 1, maxWords - 1)].sentenceIndex;
  let kept = tokens.filter((t) => t.sentenceIndex <= targetSentence);
  if (kept.length > maxAllowed && targetSentence > 0) {
    const prev = tokens.filter((t) => t.sentenceIndex < targetSentence);
    if (prev.length >= Math.round(maxWords * 0.65)) kept = prev;
  }
  if (kept.length > maxAllowed) {
    kept = tokens.slice(0, maxWords);
  }
  const byPara = new Map<number, string[]>();
  for (const t of kept) {
    const list = byPara.get(t.paragraphIndex);
    if (list) list.push(t.text);
    else byPara.set(t.paragraphIndex, [t.text]);
  }
  return { ...article, paragraphs: [...byPara.values()].map((words) => words.join(' ')) };
}

export function toggleReadingPlay(state: ReadingState): ReadingState {
  return state.finished ? state : { ...state, playing: !state.playing };
}

export function switchReadingArticle(state: ReadingState, nextArticle: ReadingArticle): ReadingState {
  const tokens = tokenizeArticle(nextArticle);
  const finished = tokens.length === 0;
  return {
    ...state,
    articleId: nextArticle.id,
    title: nextArticle.title,
    tokens,
    currentIndex: 0,
    finished,
    playing: state.playing && !finished,
  };
}

export function adjustReadingWpm(state: ReadingState, direction: number): ReadingState {
  if (state.finished || !Number.isFinite(direction) || direction === 0) return state;
  return { ...state, wpm: clampReadingWpm(state.wpm + Math.sign(direction) * WPM_STEP) };
}

export function toggleReadingAutoRamp(state: ReadingState): ReadingState {
  return state.finished ? state : { ...state, autoRamp: !state.autoRamp, wordsSinceRamp: 0 };
}

export function restartCurrentSentence(state: ReadingState): ReadingState {
  if (state.finished) return state;

  const sentenceIndex = state.tokens[state.currentIndex].sentenceIndex;
  let currentIndex = state.currentIndex;
  while (currentIndex > 0 && state.tokens[currentIndex - 1].sentenceIndex === sentenceIndex) {
    currentIndex--;
  }
  return currentIndex === state.currentIndex ? state : { ...state, currentIndex };
}

export function advanceReadingWord(state: ReadingState): ReadingState {
  if (!state.playing || state.finished) return state;

  const currentIndex = state.currentIndex + 1;
  const wordsSinceRamp = state.autoRamp ? (state.wordsSinceRamp ?? 0) + 1 : 0;
  const rampNow = wordsSinceRamp >= RAMP_INTERVAL;
  const next = {
    ...state,
    currentIndex,
    wordsReadCount: state.wordsReadCount + 1,
    wordsSinceRamp: rampNow ? 0 : wordsSinceRamp,
    wpm: rampNow ? clampReadingWpm(state.wpm + WPM_STEP) : state.wpm,
  };
  return currentIndex === state.tokens.length ? finishReading(next) : next;
}

export function finishReading(state: ReadingState): ReadingState {
  return state.finished ? state : { ...state, finished: true, playing: false };
}

export function summarizeReading(
  state: ReadingState,
  activePlayMs: number,
  durationSec: number,
  earlyExit: boolean,
  totalWordsOverride?: number,
): DrillSummary {
  const wordsRead = totalWordsOverride ?? state.wordsReadCount;
  const averageWpm = activePlayMs >= 2_000 && wordsRead > 0
    ? Math.round(wordsRead * 60_000 / activePlayMs)
    : state.wpm;
  const percent = state.tokens.length
    ? Math.min(100, Math.round(((state.finished ? state.tokens.length : state.currentIndex) / state.tokens.length) * 100))
    : 0;
  const metricLabel = wordsRead > 0
    ? `${wordsRead} ${wordsRead === 1 ? 'word' : 'words'} · ${averageWpm} WPM avg`
    : '0 words read';
  return {
    drillId: 'reading',
    durationSec: Math.max(0, Math.round(durationSec)),
    earlyExit,
    metricLabel,
    metrics: { wordsRead, averageWpm, endWpm: state.wpm, percent },
  };
}
