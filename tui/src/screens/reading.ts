import { BOLD, type Canvas, textWidth, truncate } from '../ansi.ts';
import type { App } from '../app.ts';
import {
  adjustReadingWpm, advanceReadingWord, createReadingState, getWordDurationMs, LONG_READING_PASSAGES,
  resolveKeybindings, restartCurrentSentence, summarizeReading, toggleReadingAutoRamp, toggleReadingPlay,
  type ReadingArticle, type ReadingState,
} from '../core.ts';
import { isChar, navigationKey, type Key } from '../input.ts';
import { clock, type Hint, progress, type Rect } from '../ui.ts';
import { DrillScreen } from './drillBase.ts';

export class PacedReadingDrill extends DrillScreen {
  readonly drillId = 'reading';
  private state: ReadingState;
  private readonly passages: readonly ReadingArticle[];
  private index = 0;
  private lastTick: number;
  private activeMs = 0;
  private wordMs = 0;

  constructor(app: App, now: number, article?: ReadingArticle) {
    super(app, now);
    this.passages = article ? [article] : LONG_READING_PASSAGES;
    this.state = createReadingState(this.passages[0], app.prefs.defaultWpm, app.prefs.autoRamp);
    this.lastTick = now;
  }

  finished() { return this.state.finished; }

  summary(now: number) {
    this.update(now);
    return summarizeReading(this.state, this.activeMs, this.activeMs / 1000, !this.finished());
  }

  private remainingMs() {
    const s = this.state;
    return Math.max(0, getWordDurationMs(s.tokens[s.currentIndex], s.wpm) - this.wordMs);
  }

  frameDelay() { return this.state.playing ? this.remainingMs() : null; }

  update(now: number) {
    let delta = now - this.lastTick;
    this.lastTick = now;
    const previous = this.state.wpm;
    while (this.state.playing && delta > 0) {
      const remaining = this.remainingMs();
      const spent = Math.min(remaining, delta);
      this.activeMs += spent;
      this.wordMs += spent;
      if (delta < remaining) break;
      delta -= remaining;
      this.wordMs = 0;
      this.state = advanceReadingWord(this.state);
    }
    if (previous !== this.state.wpm) this.app.savePrefs({ defaultWpm: this.state.wpm });
  }

  status() { return this.finished() ? 'Complete' : this.state.playing ? 'Playing' : 'Paused'; }

  keyHints(): Hint[] {
    const hints: Hint[] = [['Space', this.state.playing ? 'pause' : 'play'], ['↑↓', 'pace'], ['←', 'restart sentence'], ['A', 'auto-ramp']];
    if (this.passages.length > 1) hints.push(['N', 'passage']);
    return hints;
  }

  handle(k: Key) {
    const s = this.state;
    if (s.finished) return false;
    k = navigationKey(k, resolveKeybindings(this.app.prefs).vimNav, true);
    if (isChar(k, ' ')) this.state = toggleReadingPlay(s);
    else if (k.name === 'up' || k.name === 'down') {
      this.state = adjustReadingWpm(s, k.name === 'up' ? 1 : -1);
      this.app.savePrefs({ defaultWpm: this.state.wpm });
    } else if (isChar(k, 'a')) {
      this.state = toggleReadingAutoRamp(s);
      this.app.savePrefs({ autoRamp: this.state.autoRamp });
    } else if (k.name === 'left') {
      this.state = restartCurrentSentence(s);
      this.wordMs = 0;
    } else if (isChar(k, 'n') && this.passages.length > 1) {
      this.index = (this.index + 1) % this.passages.length;
      this.state = createReadingState(this.passages[this.index], s.wpm, s.autoRamp);
      this.activeMs = this.wordMs = 0;
    } else return false;
    return true;
  }

  body(c: Canvas, area: Rect) {
    const s = this.state;
    const p = this.app.palette;
    const w = Math.min(area.w, 72);
    const x = area.x + Math.floor((area.w - w) / 2);
    const y = area.y + Math.floor((area.h - 10) / 2);
    c.center(x, w, y, truncate(s.title, w), { fg: p.ink, attr: BOLD });
    c.center(x, w, y + 1, truncate(this.passages[this.index].subtitle, w), { fg: p.muted });
    const word = s.tokens[s.currentIndex];
    if (word) {
      c.center(x, w, y + 3, '  ' + truncate(word.text, w - 4) + '  ', { fg: p.onAccent, bg: p.accent, attr: BOLD });
      let context = word.text;
      for (let i = s.currentIndex - 1; i >= 0 && s.tokens[i].sentenceIndex === word.sentenceIndex; i--) {
        const line = s.tokens[i].text + ' ' + context;
        if (textWidth(line) > w / 2) break;
        context = line;
      }
      for (let i = s.currentIndex + 1; i < s.tokens.length && s.tokens[i].sentenceIndex === word.sentenceIndex && textWidth(context) < w; i++) {
        context += ' ' + s.tokens[i].text;
      }
      c.center(x, w, y + 5, truncate(context, w), { fg: p.body });
    } else c.center(x, w, y + 3, 'Passage complete', { fg: p.accent, attr: BOLD });
    const ratio = s.currentIndex / s.tokens.length;
    progress(c, x, y + 7, w, ratio, p);
    c.center(x, w, y + 8, `${s.currentIndex} / ${s.tokens.length} words · ${Math.round(ratio * 100)}% complete`, { fg: p.body });
    const time = clock(Math.floor(this.activeMs / 1000) * 1000);
    c.center(x, w, y + 9, `${s.wpm} WPM · Auto-ramp ${s.autoRamp ? 'on' : 'off'} · ${time} active`, { fg: p.accent });
  }
}
