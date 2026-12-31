import { BOLD, type Canvas, padEnd, type Style, textWidth, truncate, wrap } from '../ansi.ts';
import type { App } from '../app.ts';
import {
  adjustReadRetellWpm, clampSynthesisWords, countSynthesisWords, createReadRetellState, matchedSynthesisAnchors,
  nextReadRetellPassage, peekReadRetell, pressReadRetell, READ_RETELL_GUIDE_MS, readRetellEffectiveWpm, readRetellWordMs,
  resolveKeybindings, startReadRetellPhase, submitSynthesisDistillation, summarizeReadRetell, SYNTHESIS_MAX_WORDS, tickReadRetell,
  toggleReadRetellOverspeed, type DrillSummary, type ReadRetellState,
} from '../core.ts';
import { isChar, isCtrl, navigationKey, type Key } from '../input.ts';
import { line, lineEdit } from '../lineEdit.ts';
import type { Palette } from '../theme.ts';
import { clock, type Hint, progress, type Rect } from '../ui.ts';
import { DrillScreen, RepeatFilter } from './drillBase.ts';

export interface Block {
  text: string;
  style: Style;
  max?: number;
  pre?: boolean;
  optional?: boolean;
}

export function wrapAll(text: string, width: number): string[] {
  return wrap(text.replace(new RegExp(`(\\S{${width}})(?=\\S)`, 'gu'), '$1 '), width);
}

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

/** Nº 05: SYNTHESIS — Read behind a pacer, then distill into one sharp sentence (≤ 18 words, typed or spoken). */
export class ReadRetellDrill extends DrillScreen {
  readonly drillId = 'read-retell' as const;
  private state: ReadRetellState;
  private lastTick: number;
  private startedAt: number | null = null;
  private finishedAt: number | null = null;
  private interludeAt = 0;
  private readonly repeats = new RepeatFilter();
  private readonly sentence = line();
  private scroll = 0;
  private minScroll = 0;
  private maxScroll = 0;

  constructor(app: App, now: number) {
    super(app, now);
    this.state = createReadRetellState();
    this.lastTick = now;
  }

  get capturesT(): boolean { return this.state.phase === 'distill'; }
  protected override get editing(): boolean { return this.state.phase === 'distill'; }

  finished(): boolean {
    return this.state.phase === 'done';
  }

  summary(now: number): DrillSummary {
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
      case 'read': return `${Math.round(readRetellEffectiveWpm(s))} WPM · ${s.wordIndex + 1}/${s.tokens.length}`;
      case 'beat': return '';
      case 'distill': return s.peekRemainingMs > 0
        ? `Peek ${clock(s.peekRemainingMs)}`
        : `${countSynthesisWords(this.sentence.chars.join(''))}/${SYNTHESIS_MAX_WORDS} words`;
      case 'done': return 'Complete';
    }
  }

  keyHints(): Hint[] {
    const s = this.state;
    const scroll: Hint[] = this.maxScroll > this.minScroll ? [['← →', 'scroll']] : [];
    switch (s.phase) {
      case 'intro': return [['Space', 'begin'], ['↑↓', 'pace'], ['N', 'passage'], ['O', 'accelerate']];
      case 'read': return [['Space', s.playing ? 'pause' : 'resume'], ['↑↓', 'pace'], ['O', 'accelerate'], ...(s.playing ? [] : scroll)];
      case 'beat': return [];
      case 'distill': return this.sentence.chars.length
        ? [['Enter', 'lock sentence'], ['Ctrl+R', 'peek 3 s']]
        : [['Type + Enter', 'distill'], ['Enter', 'spoke aloud'], ['Ctrl+R', 'peek 3 s']];
      case 'done': return [];
    }
  }

  handle(k: Key, now: number): boolean {
    const s = this.state;
    const pacing = s.phase === 'intro' || s.phase === 'read';
    if (s.phase === 'distill') {
      if (isCtrl(k, 'r')) {
        this.set(peekReadRetell(s), now);
        return true;
      }
      if (k.name === 'enter') {
        const text = this.sentence.chars.join('').trim();
        this.set(submitSynthesisDistillation(s, text ? 'typed' : 'spoken', text), now);
        return true;
      }
      return lineEdit(this.sentence, k, (next) => clampSynthesisWords(next) === next);
    }

    const nav = navigationKey(k, resolveKeybindings(this.app.prefs).vimNav, true);
    if (pacing && (nav.name === 'up' || nav.name === 'down')) {
      this.set(adjustReadRetellWpm(s, nav.name === 'up' ? 1 : -1), now);
      return true;
    }

    const step = { left: -1, right: 1, pageup: -5, pagedown: 5 }[nav.name as string];
    if (step !== undefined) {
      if (!(s.phase === 'read' && !s.playing)) return false;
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
    else if (isChar(k, 'n') && s.phase === 'intro') this.set(nextReadRetellPassage(s), now);
    else return false;
    return true;
  }

  body(c: Canvas, area: Rect, now: number): void {
    const p = this.app.palette;
    const s = this.state;
    const { passage } = s;

    switch (s.phase) {
      case 'intro':
        return stack(c, area, [
          { text: `Read the passage with the pacer, then distill its core point into one sentence of ${SYNTHESIS_MAX_WORDS} words or fewer (type or speak aloud).`, style: { fg: p.body } },
          null,
          { text: 'PASSAGE TO READ', style: { fg: p.dim, attr: BOLD }, optional: true },
          { text: passage.title, style: { fg: p.ink, attr: BOLD }, max: 2 },
          { text: `${passage.author} · ${passage.source}`, style: { fg: p.muted }, max: 2 },
          null,
          { text: `Auto-accelerate ${s.overspeed ? 'on' : 'off'}`, style: { fg: p.body } },
          null,
          { text: 'Space to begin', style: { fg: p.accent, attr: BOLD } },
        ]);
      case 'beat':
        return beatCard(c, area, p, 'Distill', `One sentence · ${SYNTHESIS_MAX_WORDS} words max`, 'Type the core point in one sentence — or press Enter when spoken aloud.');
      case 'read':
        return this.drawReader(c, area, p);
      case 'distill': {
        if (s.peekRemainingMs > 0) return this.drawPeek(c, area, p);
        const w = Math.min(area.w, 68);
        const x = area.x + Math.floor((area.w - w) / 2);
        const mid = area.y + Math.max(1, Math.floor((area.h - 7) / 2));
        c.center(x, w, mid, `${passage.title} · ${passage.author}`, { fg: p.muted });
        c.center(x, w, mid + 2, `Distill into one sentence (${SYNTHESIS_MAX_WORDS} words max)`, { fg: p.ink, attr: BOLD });
        const room = w - 4;
        const offset = Math.max(0, this.sentence.cursor - room + 1);
        const shown = this.sentence.chars.slice(offset, offset + room).join('');
        c.fill(x, mid + 4, w, 1, ' ', { bg: p.surface2 });
        c.text(x + 1, mid + 4, offset ? '…' : '›', { fg: p.accent, bg: p.surface2 });
        c.text(x + 3, mid + 4, shown, { fg: p.ink, bg: p.surface2 });
        c.set(x + 3 + this.sentence.cursor - offset, mid + 4, this.sentence.chars[this.sentence.cursor] ?? ' ', { bg: p.accent, fg: p.onAccent });
        const words = countSynthesisWords(this.sentence.chars.join(''));
        c.center(x, w, mid + 6, `${words} / ${SYNTHESIS_MAX_WORDS} words · Enter locks (or marks spoken aloud) · Ctrl+R peek`, { fg: p.muted });
        const barW = Math.min(area.w, 40);
        progress(c, area.x + Math.floor((area.w - barW) / 2), area.y + area.h - 1, barW, s.phaseElapsedMs / READ_RETELL_GUIDE_MS.distill, p);
        return;
      }
      case 'done': {
        const matched = s.delivery === 'typed' ? matchedSynthesisAnchors(s.distilledText, s.anchors) : [];
        const anchorsLine = s.anchors.map((a) => (matched.includes(a) ? `[${a}]` : a)).join(' · ');
        return stack(c, area, [
          { text: 'Synthesis complete', style: { fg: p.accent, attr: BOLD } },
          null,
          ...(s.distilledText ? [{ text: `“${s.distilledText}”`, style: { fg: p.ink, attr: BOLD } }, null] : []),
          { text: `Key concepts: ${anchorsLine}`, style: { fg: p.body } },
          null,
          { text: this.summary(now).metricLabel, style: { fg: p.muted } },
        ]);
      }
    }
  }

  private drawReader(c: Canvas, area: Rect, p: Palette): void {
    const s = this.state;
    const w = Math.min(area.w, 72);
    const x = area.x + Math.floor((area.w - w) / 2);
    c.text(x, area.y, truncate(`${s.passage.title} · ${s.passage.author}`, w), { fg: p.muted });

    let lineNo = 0;
    let col = 0;
    const placed = s.tokens.map((token) => {
      const width = Math.min(w, textWidth(token.text));
      if (col > 0 && col + 1 + width > w) {
        lineNo++;
        col = 0;
      } else if (col > 0) col++;
      const at = { line: lineNo, col };
      col += width;
      return at;
    });
    const rows = Math.max(1, area.h - 4);
    const last = Math.max(0, lineNo + 1 - rows);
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
    this.scroll = Math.max(this.minScroll, Math.min(this.maxScroll, this.scroll));
    const top = area.y + Math.max(0, Math.floor((area.h - lines.length) / 2));
    lines.slice(this.scroll, this.scroll + area.h).forEach((text, i) => c.text(x, top + i, text, { fg: p.ink }));
  }
}
