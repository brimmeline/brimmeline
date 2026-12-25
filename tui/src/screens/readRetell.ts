import { BOLD, type Canvas, padEnd, type Style, textWidth, truncate, wrap } from '../ansi.ts';
import type { App } from '../app.ts';
import {
  adjustReadRetellWpm, createCustomArticle, createReadRetellState, cycleReadRetellConnective, nextReadRetellPassage,
  peekReadRetell, pressReadRetell, READ_RETELL_GUIDE_MS, READ_RETELL_MIN_EXTEND_MS, READ_RETELL_OPENER_STEP_MS,
  READ_RETELL_OPENER_STEPS, readRetellEffectiveWpm, readRetellWordMs, returnToCustomReadRetell, skipReadRetellPhase,
  startReadRetellPhase, summarizeReadRetell, tickReadRetell, toggleReadRetellOpener, toggleReadRetellOverspeed,
  type DrillSummary, type ReadRetellState, type UserPreferences,
} from '../core.ts';
import { isChar, type Key } from '../input.ts';
import type { Palette } from '../theme.ts';
import { clock, type Hint, progress, type Rect } from '../ui.ts';
import { DrillScreen, RepeatFilter } from './drillBase.ts';

/* ---------- Shared by the two speaking drills ---------- */

export interface Block {
  text: string;
  style: Style;
  /** Most lines to use before ending in an ellipsis. */
  max?: number;
  /** One line, spacing kept as written. */
  pre?: boolean;
  /** Left out, along with the blank lines, when the pane is too short. */
  optional?: boolean;
}

/** Word wrap that also breaks words longer than a line, such as a pasted link. */
export function wrapAll(text: string, width: number): string[] {
  return wrap(text.replace(new RegExp(`(\\S{${width}})(?=\\S)`, 'gu'), '$1 '), width);
}

/** Centre blocks in the area; `null` is a blank line. Short panes lose blank lines first, then optional blocks. */
export function stack(c: Canvas, area: Rect, blocks: readonly (Block | null)[]): void {
  const w = Math.min(area.w, 72);
  const x = area.x + Math.floor((area.w - w) / 2);
  const rows = blocks.flatMap((block) => {
    if (!block) return [{ text: '', style: {} as Style, rank: 2 }];
    const lines = block.pre ? [block.text] : wrapAll(block.text, w);
    const shown = lines.slice(0, block.max ?? lines.length);
    if (shown.length < lines.length) shown[shown.length - 1] = truncate(`${shown.at(-1)} ${lines[shown.length]}`, w - 1).replace(/…?$/u, '…');
    return shown.map((text) => ({ text, style: block.style, rank: block.optional ? 1 : 0 }));
  });
  for (const rank of [2, 1]) {
    for (let i = rows.length - 1; i >= 0 && rows.length > area.h; i--) if (rows[i].rank === rank) rows.splice(i, 1);
  }
  const top = area.y + Math.max(0, Math.floor((area.h - rows.length) / 2));
  rows.slice(0, area.h).forEach(({ text, style }, i) => c.center(x, w, top + i, text, style));
}

/** A left-aligned checklist: ✓ done, › current, · still to come. */
export function checklist(items: readonly string[], done: number, p: Palette, active = true): Block[] {
  const w = Math.min(50, Math.max(0, ...items.map(textWidth)));
  return items.map((item, i) => ({
    text: `${i < done ? '✓' : active && i === done ? '›' : '·'} ${padEnd(item, w)}`,
    pre: true,
    style: i < done ? { fg: p.dim } : active && i === done ? { fg: p.accent, attr: BOLD } : { fg: p.body },
  }));
}

export function beatCard(c: Canvas, area: Rect, p: Palette, label: string, title: string, cue: string): void {
  stack(c, area, [
    { text: `NEXT · ${label.toUpperCase()}`, style: { fg: p.muted } },
    { text: title, style: { fg: p.accent, attr: BOLD } },
    null,
    { text: cue, style: { fg: p.ink } },
    null,
    { text: 'Space to continue', style: { fg: p.accent, attr: BOLD } },
  ]);
}

/* ---------- Read, retell, extend ---------- */

function savedArticle({ customArticleText, customArticleTitle }: UserPreferences) {
  const article = customArticleText ? createCustomArticle(customArticleText) : null;
  return article && customArticleTitle ? { ...article, title: customArticleTitle } : article;
}

/** Read behind a word pacer, retell from keywords with the passage hidden, then add two sentences. */
export class ReadRetellDrill extends DrillScreen {
  readonly drillId = 'read-retell' as const;
  private state: ReadRetellState;
  private lastTick: number;
  private startedAt: number | null = null;
  private finishedAt: number | null = null;
  private interludeAt = 0;
  private readonly repeats = new RepeatFilter();
  /** Lines scrolled away from the pacer while paused, or from the top while peeking. */
  private scroll = 0;
  private minScroll = 0;
  private maxScroll = 0;

  constructor(app: App, now: number) {
    super(app, now);
    this.state = { ...createReadRetellState(), customArticle: savedArticle(app.prefs) };
    this.lastTick = now;
  }

  finished(): boolean {
    return this.state.phase === 'done';
  }

  summary(now: number): DrillSummary {
    // Count time from the first Space, excluding time spent at a continue card or on results.
    const end = this.finishedAt ?? (this.isInterlude ? this.interludeAt : now);
    const sec = this.startedAt === null ? 0 : Math.round((end - this.startedAt) / 1000);
    return summarizeReadRetell(this.state, sec, !this.finished());
  }

  private set(next: ReadRetellState, now: number): void {
    const before = this.state;
    this.state = next;
    if (next.phase !== before.phase) {
      this.scroll = this.minScroll = this.maxScroll = 0;
      if (next.phase === 'beat') this.interludeAt = now;
      if (next.phase === 'done') this.finishedAt = now;
    }
  }

  update(now: number): void {
    const delta = now - this.lastTick;
    this.lastTick = now;
    if (!this.isInterlude) this.set(tickReadRetell(this.state, delta), now);
  }

  protected override get isInterlude(): boolean { return this.state.phase === 'beat'; }

  protected override continueInterlude(now: number): void {
    if (this.startedAt !== null) this.startedAt += now - this.interludeAt;
    this.set(startReadRetellPhase(this.state), now);
  }

  frameDelay(): number | null {
    const s = this.state;
    if (s.phase === 'intro' || s.phase === 'done' || (s.phase === 'read' && !s.playing)) return null;
    if (s.phase === 'read') return Math.max(0, readRetellWordMs(s) - s.wordElapsedMs);
    return s.peekRemainingMs > 0 ? Math.min(100, s.peekRemainingMs) : 100;
  }

  status(): string {
    const s = this.state;
    switch (s.phase) {
      case 'intro': return `${s.wpm} WPM`;
      case 'opener': return `${s.openerStep + 1}/3 · ${clock(READ_RETELL_OPENER_STEP_MS - s.phaseElapsedMs)}`;
      case 'read': return `${Math.round(readRetellEffectiveWpm(s))} WPM · ${s.wordIndex + 1}/${s.tokens.length}`;
      case 'beat': return '';
      case 'retell': return s.peekRemainingMs > 0 ? `Peek ${clock(s.peekRemainingMs)}` : `Retell · ${s.anchorsCovered}/${s.anchors.length}`;
      case 'extend': return 'Extend';
      case 'done': return 'Complete';
    }
  }

  keyHints(): Hint[] {
    const s = this.state;
    const scroll: Hint[] = this.maxScroll > this.minScroll ? [['← →', 'scroll']] : [];
    switch (s.phase) {
      case 'intro': return [
        ['Space', 'begin'], ['↑↓', 'pace'], ['N', 'passage'],
        ...(s.customArticle && !s.usingCustom ? [['Y', 'your text']] as Hint[] : []),
        ['D', 'warm-up'], ['O', 'accelerate'],
      ];
      case 'opener': return [['Space', s.openerStep === 2 ? 'start reading' : 'next delivery'], ['S', 'skip opener']];
      case 'read': return [['Space', s.playing ? 'pause' : 'resume'], ['↑↓', 'pace'], ['O', 'accelerate'], ...(s.playing ? [] : scroll)];
      case 'beat': return [];
      case 'retell': return [
        ['Space', s.anchors.length ? 'mark keyword' : 'continue'],
        ...(s.peekRemainingMs > 0 ? scroll : [['R', 'peek 3 s']] as Hint[]),
      ];
      case 'extend': return [['Space', 'done'], ['C', 'connective']];
      case 'done': return [];
    }
  }

  handle(k: Key, now: number): boolean {
    const s = this.state;
    const pacing = s.phase === 'intro' || s.phase === 'read';
    if (pacing && (k.name === 'up' || k.name === 'down')) {
      this.set(adjustReadRetellWpm(s, k.name === 'up' ? 1 : -1), now);
      return true;
    }
    const step = { left: -1, right: 1, pageup: -5, pagedown: 5 }[k.name as string];
    if (step !== undefined) {
      if (!(s.phase === 'read' && !s.playing) && s.peekRemainingMs <= 0) return false;
      this.scroll = Math.max(this.minScroll, Math.min(this.maxScroll, this.scroll + step));
      return true;
    }
    if (this.repeats.isRepeat(k, now)) return true;

    if (isChar(k, ' ')) {
      if (this.finished()) return false;
      this.startedAt ??= now;
      if (s.phase === 'read') this.scroll = 0;
      this.set(pressReadRetell(s), now);
    } else if (isChar(k, 'o') && pacing) this.set(toggleReadRetellOverspeed(s), now);
    else if (isChar(k, 'd') && s.phase === 'intro') this.set(toggleReadRetellOpener(s), now);
    else if (isChar(k, 'n') && s.phase === 'intro') this.set(nextReadRetellPassage(s), now);
    else if (isChar(k, 'y') && s.phase === 'intro') this.set(returnToCustomReadRetell(s), now);
    else if (isChar(k, 's') && s.phase === 'opener') this.set(skipReadRetellPhase(s), now);
    else if (isChar(k, 'r') && s.phase === 'retell') this.set(peekReadRetell(s), now);
    else if (isChar(k, 'c') && s.phase === 'extend') this.set(cycleReadRetellConnective(s), now);
    else return false;
    return true;
  }

  body(c: Canvas, area: Rect, now: number): void {
    const p = this.app.palette;
    const s = this.state;
    const { passage } = s;
    const title: Block = { text: `${passage.title} · ${passage.author}`, style: { fg: p.muted }, max: 1, optional: true };
    switch (s.phase) {
      case 'intro':
        return stack(c, area, [
          { text: 'Follow the word pacer, retell the passage from its keywords, then add two sentences of your own. Speak aloud, or mouth silently at a shared desk.', style: { fg: p.body } },
          null,
          { text: 'PASSAGE TO READ', style: { fg: p.dim, attr: BOLD }, optional: true },
          { text: passage.title, style: { fg: p.ink, attr: BOLD }, max: 2 },
          { text: `${passage.author} · ${passage.source}`, style: { fg: p.muted }, max: 2 },
          null,
          { text: `Auto-accelerate ${s.overspeed ? 'on' : 'off'} · 15 s warm-up line ${s.openerEnabled ? 'on' : 'off'}`, style: { fg: p.body } },
          null,
          { text: 'Space to begin', style: { fg: p.accent, attr: BOLD } },
        ]);
      case 'opener':
        return stack(c, area, [
          { text: 'Articulation opener', style: { fg: p.muted } },
          { text: READ_RETELL_OPENER_STEPS[s.openerStep], style: { fg: p.accent, attr: BOLD } },
          null,
          { text: passage.openerLine, style: { fg: p.ink, attr: BOLD }, max: Math.max(1, area.h - 3) },
          null,
          { text: 'Say the line this way until the timer moves on.', style: { fg: p.body }, optional: true },
        ]);
      case 'beat': {
        const [label, heading, cue] = {
          read: ['Read', 'Follow the pacer', 'Read each highlighted word.'],
          retell: ['Retell', 'NOW RETELL', s.anchors.length ? 'Cover each keyword aloud.' : 'Tell it in your own words.'],
          extend: ['Extend', 'Add two sentences', 'Use the connective to continue the story.'],
        }[s.nextPhase];
        return beatCard(c, area, p, label, heading, cue);
      }
      case 'read':
        return this.drawReader(c, area, p);
      case 'retell':
        if (s.peekRemainingMs > 0) return this.drawPeek(c, area, p);
        stack(c, { ...area, h: area.h - 2 }, [
          title,
          null,
          { text: `Tell it in your own words.${s.anchors.length ? ' Mark each keyword as you cover it.' : ''}`, style: { fg: p.body } },
          null,
          ...checklist(s.anchors, s.anchorsCovered, p),
        ]);
        return this.drawGuide(c, area, p, READ_RETELL_GUIDE_MS.retell);
      case 'extend':
        stack(c, { ...area, h: area.h - 2 }, [
          title,
          null,
          { text: passage.connectives[s.connectiveIndex], style: { fg: p.accent, attr: BOLD } },
          null,
          { text: 'Slow down and add two sentences of your own.', style: { fg: p.body } },
          { text: 'Press Space when you finish.', style: { fg: s.phaseElapsedMs < READ_RETELL_MIN_EXTEND_MS ? p.dim : p.muted } },
        ]);
        return this.drawGuide(c, area, p, READ_RETELL_GUIDE_MS.extend);
      case 'done':
        return stack(c, area, [
          { text: 'Complete', style: { fg: p.ink, attr: BOLD } },
          null,
          { text: this.summary(now).metricLabel, style: { fg: p.body } },
        ]);
    }
  }

  /** Retell and extend are self-paced: the guide fills up but never cuts anyone off. */
  private drawGuide(c: Canvas, area: Rect, p: Palette, guideMs: number): void {
    const w = Math.min(area.w, 40);
    const x = area.x + Math.floor((area.w - w) / 2);
    progress(c, x, area.y + area.h - 2, w, this.state.phaseElapsedMs / guideMs, p);
    c.center(area.x, area.w, area.y + area.h - 1, `About ${guideMs / 1000} s · take the time you need`, { fg: p.dim });
  }

  /** The whole passage in a window that follows the pacer; pausing frees it to scroll. */
  private drawReader(c: Canvas, area: Rect, p: Palette): void {
    const s = this.state;
    const w = Math.min(area.w, 72);
    const x = area.x + Math.floor((area.w - w) / 2);
    c.text(x, area.y, truncate(`${s.passage.title} · ${s.passage.author}`, w), { fg: p.muted });

    let line = 0;
    let col = 0;
    const placed = s.tokens.map((token) => {
      const width = Math.min(w, textWidth(token.text));
      if (col > 0 && col + 1 + width > w) {
        line++;
        col = 0;
      } else if (col > 0) col++;
      const at = { line, col };
      col += width;
      return at;
    });
    const rows = Math.max(1, area.h - 4);
    const last = Math.max(0, line + 1 - rows);
    const follow = Math.max(0, Math.min(last, (placed[s.wordIndex]?.line ?? 0) - Math.floor(rows / 3)));
    this.minScroll = -follow;
    this.maxScroll = last - follow;
    this.scroll = Math.max(this.minScroll, Math.min(this.maxScroll, this.scroll));
    const top = follow + this.scroll;
    const sentence = s.tokens[s.wordIndex]?.sentenceIndex;
    s.tokens.forEach((token, i) => {
      const row = placed[i].line - top;
      if (row < 0 || row >= rows) return;
      const style: Style = i === s.wordIndex ? { fg: p.onAccent, bg: p.accent, attr: BOLD }
        : { fg: i > s.wordIndex && token.sentenceIndex === sentence ? p.ink : p.dim };
      c.text(x + placed[i].col, area.y + 1 + row, truncate(token.text, w), style);
    });

    progress(c, x, area.y + area.h - 2, w, s.wordIndex / s.tokens.length, p);
    c.text(x, area.y + area.h - 1, s.playing ? 'Read each highlighted word' : 'Paused · Space to resume', { fg: s.playing ? p.muted : p.accent }, w);
    const place = [top > 0 && '↑', top < last && '↓', last > 0 && 'more'].filter(Boolean).join(' ');
    c.text(x + w - textWidth(place), area.y + area.h - 1, place, { fg: p.dim });
  }

  private drawPeek(c: Canvas, area: Rect, p: Palette): void {
    const w = Math.min(area.w, 72);
    const x = area.x + Math.floor((area.w - w) / 2);
    const lines = wrapAll(this.state.text, w);
    this.minScroll = 0;
    this.maxScroll = Math.max(0, lines.length - area.h);
    this.scroll = Math.max(0, Math.min(this.maxScroll, this.scroll));
    const top = area.y + Math.max(0, Math.floor((area.h - lines.length) / 2));
    lines.slice(this.scroll, this.scroll + area.h).forEach((text, i) => c.text(x, top + i, text, { fg: p.ink }));
  }
}
