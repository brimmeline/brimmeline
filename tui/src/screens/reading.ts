import { BOLD, ITALIC, UNDERLINE, type Canvas, type Style, textWidth, truncate } from '../ansi.ts';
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
  /** Lines scrolled away from the pacer while paused. */
  private scroll = 0;
  private minScroll = 0;
  private maxScroll = 0;
  private layoutCache: {
    tokens: ReadingState['tokens'];
    width: number;
    placed: { line: number; col: number; max: number }[];
    quoteLines: Set<number>;
    totalLines: number;
  } | null = null;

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

  status() { return this.finished() ? 'Complete' : this.state.playing ? 'Playing' : this.activeMs === 0 ? 'Ready' : 'Paused'; }

  keyHints(): Hint[] {
    const hints: Hint[] = [['Space', this.state.playing ? 'pause' : 'play'], ['↑↓', 'pace'], ['←', 'restart sentence'], ['A', 'auto-ramp']];
    if (!this.state.playing && this.maxScroll > this.minScroll) hints.push(['PgUp/Dn', 'scroll']);
    if (this.passages.length > 1) hints.push(['N', 'passage']);
    return hints;
  }

  handle(k: Key) {
    const s = this.state;
    if (s.finished) return false;
    k = navigationKey(k, resolveKeybindings(this.app.prefs).vimNav, true);
    if (isChar(k, ' ')) {
      this.state = toggleReadingPlay(s);
      if (this.state.playing) this.scroll = 0;
    } else if (k.name === 'up' || k.name === 'down') {
      this.state = adjustReadingWpm(s, k.name === 'up' ? 1 : -1);
      this.app.savePrefs({ defaultWpm: this.state.wpm });
    } else if (isChar(k, 'a')) {
      this.state = toggleReadingAutoRamp(s);
      this.app.savePrefs({ autoRamp: this.state.autoRamp });
    } else if (k.name === 'left') {
      this.state = restartCurrentSentence(s);
      this.wordMs = 0;
      this.scroll = 0;
    } else if (!s.playing && (k.name === 'pageup' || k.name === 'pagedown' || k.name === 'right')) {
      const step = k.name === 'pageup' ? -5 : k.name === 'pagedown' ? 5 : 1;
      this.scroll = Math.max(this.minScroll, Math.min(this.maxScroll, this.scroll + step));
    } else if (isChar(k, 'n') && this.passages.length > 1) {
      this.index = (this.index + 1) % this.passages.length;
      this.state = createReadingState(this.passages[this.index], s.wpm, s.autoRamp);
      this.activeMs = this.wordMs = this.scroll = 0;
    } else return false;
    return true;
  }

  body(c: Canvas, area: Rect) {
    const s = this.state;
    const p = this.app.palette;
    const w = Math.min(area.w, 72);
    const x = area.x + Math.floor((area.w - w) / 2);
    const subtitle = this.passages[this.index].subtitle;
    const ratio = s.tokens.length ? s.currentIndex / s.tokens.length : 0;
    const time = clock(Math.floor(this.activeMs / 1000) * 1000);

    if (s.finished) {
      const y = area.y + Math.max(0, Math.floor((area.h - 8) / 2));
      c.center(x, w, y, truncate(s.title, w), { fg: p.ink, attr: BOLD });
      if (subtitle) c.center(x, w, y + 1, truncate(subtitle, w), { fg: p.muted });
      c.center(x, w, y + 3, 'Passage complete', { fg: p.accent, attr: BOLD });
      progress(c, x, y + 5, w, 1, p);
      c.center(x, w, y + 6, `${s.tokens.length} / ${s.tokens.length} words · 100% complete`, { fg: p.body });
      c.center(x, w, y + 7, `${s.wpm} WPM · Auto-ramp ${s.autoRamp ? 'on' : 'off'} · ${time} active`, { fg: p.accent });
      return;
    }

    // Top attribution
    let y = area.y;
    c.text(x, y, truncate(s.title, w), { fg: p.ink, attr: BOLD });
    y++;
    if (subtitle && area.h >= 12) {
      c.text(x, y, truncate(subtitle, w), { fg: p.muted });
      y++;
    }
    const passageTop = y + 1;
    const footerHeight = 3; // progress bar + stats + WPM/status
    const rows = Math.max(1, area.y + area.h - footerHeight - 1 - passageTop);

    // Cache token layout by (tokens, width) so advancing the highlight does not re-wrap the full passage.
    let layout = this.layoutCache;
    if (!layout || layout.tokens !== s.tokens || layout.width !== w) {
      let line = 0;
      let col = 0;
      let prevPara = s.tokens[0]?.paragraphIndex ?? 0;
      const quoteLines = new Set<number>();
      const placed = s.tokens.map((token, i) => {
        if (i > 0 && token.paragraphIndex !== prevPara) {
          line += 2;
          col = 0;
          prevPara = token.paragraphIndex;
        }
        const indent = token.quote ? 2 : 0;
        const limit = Math.max(8, w - indent);
        const width = Math.min(limit, textWidth(token.text));
        if (col > 0 && col + 1 + width > limit) {
          line++;
          col = 0;
        } else if (col > 0) col++;
        if (token.quote) quoteLines.add(line);
        const at = { line, col: indent + col, max: limit };
        col += width;
        return at;
      });
      layout = { tokens: s.tokens, width: w, placed, quoteLines, totalLines: line + 1 };
      this.layoutCache = layout;
    }

    const { placed, quoteLines, totalLines } = layout;
    const last = Math.max(0, totalLines - rows);
    const activeLine = placed[Math.min(s.currentIndex, placed.length - 1)]?.line ?? 0;
    const follow = Math.max(0, Math.min(last, activeLine - Math.floor(rows / 2)));
    this.minScroll = -follow;
    this.maxScroll = last - follow;
    this.scroll = Math.max(this.minScroll, Math.min(this.maxScroll, this.scroll));
    const top = follow + this.scroll;

    for (let r = 0; r < rows; r++) {
      if (quoteLines.has(top + r)) c.text(x, passageTop + r, '│', { fg: p.dim });
    }
    s.tokens.forEach((token, i) => {
      const pos = placed[i];
      const row = pos.line - top;
      if (row < 0 || row >= rows) return;
      let style: Style;
      if (i === s.currentIndex) {
        style = { fg: p.accent, attr: BOLD | UNDERLINE };
      } else if (i < s.currentIndex) {
        style = { fg: p.dim };
      } else {
        const attr = (token.heading || token.emphasis ? BOLD : 0) | (token.quote ? ITALIC : 0);
        style = { fg: token.heading ? p.ink : p.body, ...(attr ? { attr } : {}) };
      }
      c.text(x + pos.col, passageTop + row, truncate(token.text, pos.max), style);
    });

    const footerY = area.y + area.h - footerHeight;
    progress(c, x, footerY, w, ratio, p);
    const wordStats = `${s.currentIndex} / ${s.tokens.length} words · ${Math.round(ratio * 100)}% complete`;
    c.text(x, footerY + 1, truncate(wordStats, w), { fg: p.body });
    const scrollHint = [top > 0 && '↑', top < last && '↓', last > 0 && 'more'].filter(Boolean).join(' ');
    if (scrollHint) {
      const hintW = textWidth(scrollHint);
      if (textWidth(wordStats) + 2 + hintW <= w) c.text(x + w - hintW, footerY + 1, scrollHint, { fg: p.dim });
    }
    const paceStats = !s.playing && this.activeMs === 0
      ? `${s.wpm} WPM · Auto-ramp ${s.autoRamp ? 'on' : 'off'} · Read aloud · Space`
      : `${s.wpm} WPM · Auto-ramp ${s.autoRamp ? 'on' : 'off'} · ${time} active`;
    c.text(x, footerY + 2, truncate(paceStats, w), { fg: p.accent });
  }
}
