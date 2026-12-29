import { line, lineEdit } from '../lineEdit.ts';
import { BOLD, type Canvas, textWidth } from '../ansi.ts';
import {
  resolveKeybindings,
  answerQuickConnections, connectionItem, CONNECTIONS_GRACE_MS, CONNECTIONS_SPRINT_MS, createQuickConnectionsState,
  revealConnection, startConnectionPhase, startQuickConnections, summarizeQuickConnections, tickQuickConnections,
} from '../core.ts';
import { bindingIndex, isChar, type Key } from '../input.ts';
import { clock, type Hint, type Rect } from '../ui.ts';
import { DrillScreen, RepeatFilter } from './drillBase.ts';

export class QuickConnectionsDrill extends DrillScreen {
  private get kb() { return resolveKeybindings(this.app.prefs); }
  readonly drillId = 'quick-connections' as const;
  protected override get editing(): boolean {
    return super.editing && this.state.phase !== 'idle' && !this.state.revealed;
  }
  readonly textInput = true;
  private state = createQuickConnectionsState(false, Math.random);
  private readonly repeats = new RepeatFilter();
  private field = line();
  private get buffer(): string { return this.field.chars.join(''); }
  private invalid = false;

  finished(): boolean { return this.state.phase === 'done'; }

  summary() { return summarizeQuickConnections(this.state); }

  private setState(next: typeof this.state): void {
    if (next.phase !== this.state.phase || next.index !== this.state.index) {
      this.field = line();
      this.invalid = false;
    }
    this.state = next;
  }

  update(now: number): void {
    if (!this.isInterlude) this.setState(tickQuickConnections(this.state, now));
  }

  protected override get isInterlude(): boolean { return this.state.phase === 'beat'; }

  protected override continueInterlude(now: number): void {
    this.setState(startConnectionPhase(this.state, now));
  }

  frameDelay(): number | null {
    const { phase } = this.state;
    return phase === 'pairs' || phase === 'links' ? 100 : null;
  }

  status(now: number): string {
    const s = this.state;
    if (s.phase === 'done') return '';
    if (s.phase === 'open') return `Check ${s.index + 1}/2`;
    if (s.grace) {
      const endMs = s.phase === 'pairs' ? 30_000 : CONNECTIONS_SPRINT_MS;
      return 'Finish in ' + clock(Math.max(0, s.startedAtMs + endMs + CONNECTIONS_GRACE_MS - now));
    }
    return clock(CONNECTIONS_SPRINT_MS - s.elapsedMs);
  }

  keyHints(): Hint[] {
    const s = this.state;
    if (s.phase === 'idle') return [['Space', 'begin']];
    if (s.phase === 'open') return s.revealed
      ? [[this.kb.choices[0], 'got it'], [this.kb.choices[1], 'missed it']]
      : [['Enter', 'reveal answer'], ['⌫', 'erase']];
    return [['1–3', 'fill'], ['Enter', 'submit'], ['⌫', 'erase']];
  }

  handle(k: Key, now: number): boolean {
    const s = this.state;
    const repeat = this.repeats.isRepeat(k, now);
    if (s.phase === 'idle') {
      if (repeat || !isChar(k, ' ')) return false;
      this.setState(startQuickConnections(s, now));
      return true;
    }
    const item = connectionItem(s);
    if (!item) return false;
    if (s.revealed) {
      const choice = bindingIndex(k, this.kb.choices.slice(0, 2));
      if (repeat || choice < 0) return false;
      this.setState(answerQuickConnections(s, item, choice === 0, now));
      return true;
    }

    // Number keys only fill the field so auto-repeat cannot score successive clues.
    if (k.name === 'enter') {
      if (repeat) return true;
      if (s.phase === 'open') {
        this.state = revealConnection(s, now);
      } else if (this.buffer.trim()) {
        const choice = item.choices.findIndex(word => word.toLowerCase() === this.buffer.trim().toLowerCase());
        if (choice < 0) this.invalid = true;
        else this.setState(answerQuickConnections(s, item, choice, now));
      }
      return true;
    }
    if (s.phase !== 'open' && isChar(k, '1', '2', '3')) {
      this.field = line(item.choices[Number(k.ch) - 1]);
    } else if (!lineEdit(this.field, k, next =>
      /^[\p{L}'’ .-]+$/u.test(next) && !/^ |  /u.test(next) && textWidth(next) <= 48)) return false;
    this.invalid = false;
    return true;
  }

  body(c: Canvas, area: Rect, now: number): void {
    const p = this.app.palette;
    const s = this.state;
    const w = Math.min(area.w, 64);
    const x = area.x + Math.floor((area.w - w) / 2);
    const y = area.y + Math.floor((area.h - 11) / 2);
    const line = (row: number, text: string, fg = p.body, attr = 0) =>
      c.center(x, w, y + row, text, { fg, attr });

    if (s.phase === 'idle') {
      line(1, 'Complete the connection', p.accent, BOLD);
      line(3, '30 s   Complete familiar pairs.');
      line(4, '60 s   Find one word linking both clues.');
      line(5, 'Then try two untimed links without hints.');
      line(8, 'Type a choice or fill with 1–3, then press Enter.', p.muted);
      return;
    }
    if (s.phase === 'beat') {
      const links = s.nextPhase === 'links';
      line(2, links ? 'Dual-clue links' : 'Open self-check', p.accent, BOLD);
      line(4, links ? 'Choose the word that connects both clues.' : 'Type your own link, then reveal and compare.');
      line(7, 'Space to continue', p.accent, BOLD);
      return;
    }

    const m = this.summary().metrics;
    const median = m.medianRtMs ? `${m.medianRtMs} ms` : '—';
    if (this.finished()) {
      line(1, 'No. 02: Association complete', p.accent, BOLD);
      line(3, m.attempts ? `${m.solved}/${m.attempts} linked · ${Math.round(m.accuracy * 100)}% clean` : 'No scored links');
      line(5, `Median ${median} · Best streak ${m.bestStreak}`);
      line(7, `Self-checks · ${m.selfChecksHit}/${m.selfChecks}`, p.muted);
      return;
    }

    const item = connectionItem(s)!;
    const open = s.phase === 'open';
    if (!open) {
      c.hline(x, y, w, { fg: p.line });
      c.hline(x, y, Math.ceil(w * (1 - s.elapsedMs / CONNECTIONS_SPRINT_MS)), { fg: p.accent });
    }
    line(1, open ? 'Open self-check' : s.phase === 'pairs' ? 'Easy pairs' : 'Dual-clue links', p.accent);
    line(3, item.clue, p.ink, BOLD);
    if (s.revealed) {
      line(5, `You · ${this.buffer.trim() || '—'}`, p.muted);
      line(7, item.answer, p.accent, BOLD);
      line(8, item.explanation);
      return;
    }
    line(5, open ? 'Type your link or think it through, then reveal.' :
      item.choices.map((word, i) => `${i + 1} ${word}`).join('    '));
    c.fill(x, y + 6, w, 1, ' ', { bg: p.surface2 });
    c.text(x + 1, y + 6, `› ${this.buffer}`, { fg: p.ink, attr: BOLD });
    const { chars, cursor } = this.field;
    c.set(x + 3 + textWidth(chars.slice(0, cursor).join('')), y + 6, chars[cursor] ?? ' ', { bg: p.accent, fg: p.onAccent });
    if (open) return;
    if (this.invalid) line(7, 'Enter one of the three choices.', p.danger);
    else if (s.grace) line(7, 'Time up · finish this one', p.accent);
    else if (now - s.itemAtMs < 900) line(7, s.feedback, s.streak ? p.accent : p.danger);
    if (s.phase === 'links' && s.streak >= 2) line(8, `Next clue · ${connectionItem(s, 1)?.clue}`, p.muted);
    line(10, `Linked ${m.solved} · Median ${median} · Streak ${s.streak}`, p.muted);
  }
}
