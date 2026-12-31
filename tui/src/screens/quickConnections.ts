import { line, lineEdit } from '../lineEdit.ts';
import { BOLD, type Canvas, textWidth } from '../ansi.ts';
import {
  advanceAfterReveal, connectionItem, createQuickConnectionsState, revealConnection, startQuickConnections,
  submitAssociateGuess, summarizeQuickConnections,
} from '../core.ts';
import { isChar, type Key } from '../input.ts';
import { type Hint, type Rect } from '../ui.ts';
import { DrillScreen, RepeatFilter } from './drillBase.ts';

export class QuickConnectionsDrill extends DrillScreen {
  readonly drillId = 'quick-connections' as const;
  protected override get editing(): boolean {
    return super.editing && this.state.phase === 'active' && !this.state.revealed;
  }
  readonly textInput = true;
  private state = createQuickConnectionsState(false, Math.random);
  private readonly repeats = new RepeatFilter();
  private field = line();
  private get buffer(): string { return this.field.chars.join(''); }

  finished(): boolean { return this.state.phase === 'done'; }

  summary(now: number) { return summarizeQuickConnections(this.state, now); }

  frameDelay(): number | null { return null; }

  status(): string {
    const s = this.state;
    if (s.phase === 'idle' || s.phase === 'done') return '';
    return `Triad ${s.index + 1}/${s.deck.length}`;
  }

  keyHints(): Hint[] {
    const s = this.state;
    if (s.phase === 'idle') return [['Space', 'begin']];
    if (s.revealed) return [['Space/Enter', 'next triad']];
    return [['Enter', 'check'], ['Ctrl+R', 'reveal'], ['Ctrl+U', 'clear']];
  }

  handle(k: Key, now: number): boolean {
    const s = this.state;
    const repeat = this.repeats.isRepeat(k, now);
    if (s.phase === 'idle') {
      if (repeat || !isChar(k, ' ')) return false;
      this.state = startQuickConnections(s, now);
      return true;
    }
    if (s.phase !== 'active') return false;

    if (s.revealed) {
      if (!repeat && (k.name === 'enter' || isChar(k, ' '))) {
        this.state = advanceAfterReveal(s, now);
        this.field = line();
        return true;
      }
      return false;
    }

    if (k.name === 'char' && k.ctrl && k.ch.toLowerCase() === 'r') {
      if (!repeat) {
        this.state = revealConnection(s);
        this.field = line();
      }
      return true;
    }

    if (k.name === 'enter') {
      if (repeat) return true;
      const res = submitAssociateGuess(s, this.buffer, now);
      this.state = res.state;
      if (res.outcome === 'solved') {
        this.field = line();
      }
      return true;
    }

    return lineEdit(this.field, k, (next) =>
      /^[\p{L}'’ -]+$/u.test(next) && !/^ |  /u.test(next) && textWidth(next) <= 32);
  }

  body(c: Canvas, area: Rect): void {
    const p = this.app.palette;
    const s = this.state;
    const w = Math.min(area.w, 64);
    const x = area.x + Math.floor((area.w - w) / 2);
    const y = area.y + Math.floor((area.h - 11) / 2);
    const row = (r: number, text: string, fg = p.body, attr = 0) =>
      c.center(x, w, y + r, text, { fg, attr });

    if (s.phase === 'idle') {
      row(1, 'Nº 02: ASSOCIATION', p.accent, BOLD);
      row(3, 'Find the single word linking three clues.');
      row(4, 'Example: cottage / swiss / cake  →  cheese', p.muted);
      row(6, `${s.deck.length} triads · type the word and press Enter.`);
      row(8, 'Space to begin · Ctrl+R reveals if stuck', p.accent);
      return;
    }

    const summary = summarizeQuickConnections(s);
    const m = summary.metrics;
    if (this.finished()) {
      row(1, 'Nº 02: ASSOCIATION complete', p.accent, BOLD);
      row(3, summary.metricLabel, p.ink, BOLD);
      row(5, `Best streak ${m.bestStreak}`, p.muted);
      if (s.lastSolvedNote) row(7, s.lastSolvedNote, p.muted);
      return;
    }

    const item = connectionItem(s);
    if (!item) return;

    row(1, `${item.tier === 1 ? 'Warm-up triad' : 'Three-clue link'} · ${s.index + 1}/${s.deck.length}`, p.accent);
    row(3, item.clues.join('  /  '), p.ink, BOLD);

    if (s.revealed) {
      row(5, item.answer, p.accent, BOLD);
      row(6, item.compounds.join(' · '), p.body);
      row(8, 'Press Space or Enter for the next triad', p.accent);
      return;
    }

    c.fill(x, y + 5, w, 1, ' ', { bg: p.surface2 });
    c.text(x + 1, y + 5, `› ${this.buffer}`, { fg: p.ink, attr: BOLD });
    const { chars, cursor } = this.field;
    c.set(x + 3 + textWidth(chars.slice(0, cursor).join('')), y + 5, chars[cursor] ?? ' ', { bg: p.accent, fg: p.onAccent });

    if (s.lastNotice) row(7, s.lastNotice, p.danger);
    else if (s.lastSolvedNote) row(7, s.lastSolvedNote, p.good);
    row(9, `Linked ${m.solved}/${s.deck.length} · Streak ${s.streak}`, p.muted);
  }
}
