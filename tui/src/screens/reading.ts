import { BOLD, type Canvas } from '../ansi.ts';
import type { App } from '../app.ts';
import {
  adjustReadingWpm, advanceReadingWord, createReadingState, getWordDurationMs, LONG_READING_PASSAGES,
  resolveKeybindings, restartCurrentSentence, summarizeReading, toggleReadingAutoRamp, toggleReadingPlay,
  type ReadingArticle, type ReadingState,
} from '../core.ts';
import { isChar, navigationKey, type Key } from '../input.ts';
import { nextDictionIndex } from '../seenHistory.ts';
import { clock, type Hint, phiCard, type Rect } from '../ui.ts';
import { DrillScreen } from './drillBase.ts';
import { editorialFoot, editorialPage, PacedText, readingMeasure } from './editorial.ts';

export class PacedReadingDrill extends DrillScreen {
  readonly drillId = 'reading';
  private state: ReadingState;
  private readonly passages: readonly ReadingArticle[];
  private index = 0;
  private lastTick: number;
  private activeMs = 0;
  private wordMs = 0;
  private readonly text = new PacedText();

  constructor(app: App, now: number, article?: ReadingArticle) {
    super(app, now);
    this.passages = article ? [article] : LONG_READING_PASSAGES;
    this.index = article ? 0 : nextDictionIndex(app.storage, this.passages.length);
    this.state = createReadingState(this.passages[this.index], app.prefs.defaultWpm, app.prefs.autoRamp);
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

  protected progressFraction(): number | undefined {
    const s = this.state;
    return s.tokens.length ? s.currentIndex / s.tokens.length : 0;
  }

  status() { return this.finished() ? 'Complete' : this.state.playing ? 'Playing' : this.activeMs === 0 ? 'Ready' : 'Paused'; }

  keyHints(): Hint[] {
    const hints: Hint[] = [['Space', this.state.playing ? 'pause' : 'play'], ['↑↓', 'pace'], ['←', 'restart sentence'], ['A', 'auto-ramp']];
    if (!this.state.playing && this.text.scrolls) hints.push(['PgUp/Dn', 'scroll']);
    if (this.passages.length > 1) hints.push(['N', 'passage']);
    return hints;
  }

  handle(k: Key) {
    const s = this.state;
    if (s.finished) return false;
    k = navigationKey(k, resolveKeybindings(this.app.prefs).vimNav, true);
    if (isChar(k, ' ')) {
      this.state = toggleReadingPlay(s);
      if (this.state.playing) this.text.follow();
    } else if (k.name === 'up' || k.name === 'down') {
      this.state = adjustReadingWpm(s, k.name === 'up' ? 1 : -1);
      this.app.savePrefs({ defaultWpm: this.state.wpm });
    } else if (isChar(k, 'a')) {
      this.state = toggleReadingAutoRamp(s);
      this.app.savePrefs({ autoRamp: this.state.autoRamp });
    } else if (k.name === 'left') {
      this.state = restartCurrentSentence(s);
      this.wordMs = 0;
      this.text.follow();
    } else if (!s.playing && (k.name === 'pageup' || k.name === 'pagedown' || k.name === 'right')) {
      this.text.scrollBy(k.name === 'pageup' ? -5 : k.name === 'pagedown' ? 5 : 1);
    } else if (isChar(k, 'n') && this.passages.length > 1) {
      this.index = (this.index + 1) % this.passages.length;
      this.state = createReadingState(this.passages[this.index], s.wpm, s.autoRamp);
      this.activeMs = this.wordMs = 0;
      this.text.follow();
    } else return false;
    return true;
  }

  body(c: Canvas, area: Rect) {
    const s = this.state;
    const p = this.app.palette;
    const { title, tokens, currentIndex } = s;
    const { subtitle } = this.passages[this.index];
    const { lines } = this.text.layout(tokens, readingMeasure(area).w);
    const page = editorialPage(c, area, p, { title, subtitle }, lines, s.wpm);
    const time = clock(Math.floor(this.activeMs / 1000) * 1000);
    const ramp = `Auto-ramp ${s.autoRamp ? 'on' : 'off'}`;

    if (s.finished) {
      phiCard(c, page.body, [
        { text: 'Passage complete', style: { fg: p.accent, attr: BOLD } },
        { text: `${tokens.length} / ${tokens.length} words · 100% complete`, style: { fg: p.body }, gap: 2 },
        { text: `${s.wpm} WPM · ${ramp} · ${time} active`, style: { fg: p.accent } },
      ], 0, 'left');
      return;
    }

    const hint = this.text.draw(c, page.passage, tokens, currentIndex, p);
    const ratio = tokens.length ? currentIndex / tokens.length : 0;
    const pace = !s.playing && this.activeMs === 0 ? `${ramp} · Read aloud · Space` : `${ramp} · ${time} active`;
    editorialFoot(c, page, p, `${currentIndex} / ${tokens.length} words · ${Math.round(ratio * 100)}% complete`, hint,
      page.large ? pace : `${s.wpm} WPM · ${pace}`);
  }
}
