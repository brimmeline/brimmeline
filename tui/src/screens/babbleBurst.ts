import { line, lineEdit } from '../lineEdit.ts';
import { BOLD, type Canvas, textWidth, truncate } from '../ansi.ts';
import {
  BABBLE_GRACE_MS, babbleRoundCadence, babbleRoundThreeText, createBabbleBurstState,
  scoreDivergence, startBabbleBurst, startNextBabbleRound, submitBabbleEntry, summarizeBabbleBurst, tickBabbleBurst,
  type BabbleBurstState, type DrillSummary,
} from '../core.ts';
import { getDivergenceTable } from '../divergence.ts';
import { isPrintable, type Key } from '../input.ts';
import { clock, type Hint, progress, type Rect } from '../ui.ts';
import { DrillScreen } from './drillBase.ts';

const ROUNDS = ['Easy category', 'Disconnected', 'Open angles'];

export class BabbleBurstDrill extends DrillScreen {
  readonly drillId = 'babble-burst';
  readonly textInput = true;
  // Supplying the RNG bypasses the browser's prompt history.
  private state = createBabbleBurstState(false, Math.random);
  private field = line();
  private scroll = 0;
  private maxScroll = 0;

  finished(): boolean {
    return this.state.phase === 'done';
  }

  summary(): DrillSummary {
    return summarizeBabbleBurst(this.state, getDivergenceTable());
  }

  protected override completionLabel(): string {
    // Keep only counts in the footer. The body shows the score and farthest pair.
    return summarizeBabbleBurst(this.state).metricLabel;
  }

  private transition(next: BabbleBurstState): void {
    if (next.phase === 'beat' || next.phase === 'done') this.clearDraft();
    this.state = next;
  }

  private clearDraft(): void {
    this.field = line();
  }

  update(now: number): void {
    if (!this.isInterlude) this.transition(tickBabbleBurst(this.state, now, this.field.chars.join('')));
  }

  protected override get isInterlude(): boolean { return this.state.phase === 'beat'; }

  protected override continueInterlude(now: number): void {
    this.state = startNextBabbleRound(this.state, now);
  }

  frameDelay(): number | null {
    return this.state.phase === 'idle' || this.finished() ? null : 100;
  }

  private remaining(now: number): number {
    const s = this.state;
    if (s.phase === 'grace') return s.roundStartedAtMs + s.roundMs + BABBLE_GRACE_MS - now;
    return (s.round + 1) * s.roundMs - s.elapsedMs;
  }

  status(now: number): string {
    const prefix = this.state.phase === 'grace' ? 'Finish in ' : '';
    return prefix + clock(this.remaining(now));
  }

  keyHints(): Hint[] {
    return [['Enter', 'add'], ['← →', 'edit'], ['Ctrl+U', 'erase left']];
  }

  handle(k: Key, now: number): boolean {
    const s = this.state;
    if (this.finished()) {
      if (k.name === 'up') this.scroll = Math.max(0, this.scroll - 1);
      else if (k.name === 'down') this.scroll = Math.min(this.maxScroll, this.scroll + 1);
      else return false;
      return true;
    }
    if (isPrintable(k) && !/\p{Cc}/u.test(k.ch)) {
      this.state = startBabbleBurst(s, now);
      if (s.phase === 'idle' && k.ch === ' ') return true;
    }
    if (k.name === 'enter') {
      const text = this.field.chars.join('');
      if (text.trim()) this.transition(submitBabbleEntry(s, text, now, getDivergenceTable()));
      this.clearDraft();
    } else return lineEdit(this.field, k);
    return true;
  }

  body(c: Canvas, area: Rect, now: number): void {
    const p = this.app.palette;
    const s = this.state;
    const w = Math.min(76, area.w);
    const x = area.x + Math.floor((area.w - w) / 2);
    const y = area.y;
    const beat = s.phase === 'beat';
    const round = beat ? s.round + 1 : s.round;
    const duration = s.phase === 'grace' ? BABBLE_GRACE_MS : s.roundMs;
    if (!beat) progress(c, x, y, w, this.remaining(now) / duration, p);
    const rates = ROUNDS.map((_, i) => `R${i + 1} ${babbleRoundCadence(s, i) || '—'}/min`);
    c.center(x, w, y + 1, `${s.entries.length} total   ·   ${rates.join('   ')}`, { fg: p.body });

    if (this.finished()) {
      const jumps = s.entries.filter(entry => entry.round === 1).map(entry => entry.text);
      const { score, scoredCount, farthestPair } = scoreDivergence(getDivergenceTable(), jumps);
      if (score !== null) {
        const label = `Divergence ${score}/100 · ${scoredCount} words`;
        const pair = farthestPair ? ` · Farthest: ${farthestPair.a} ↔ ${farthestPair.b}` : '';
        c.center(x, w, y + 2, textWidth(label + pair) <= w ? label + pair : label, { fg: p.good, attr: BOLD });
      }
      else c.center(x, w, y + 2, 'Round 2 divergence needs at least 3 recognized words.', { fg: p.muted });
      const ideas = babbleRoundThreeText(s);
      const lines: string[] = [];
      for (const idea of ideas.split('\n')) {
        const chars = [...idea];
        for (let i = 0; i < chars.length; i += w - 2) {
          lines.push((i ? '  ' : '· ') + chars.slice(i, i + w - 2).join(''));
        }
      }
      const rows = area.h - 5;
      this.maxScroll = Math.max(0, lines.length - rows);
      this.scroll = Math.min(this.scroll, this.maxScroll);
      c.center(x, w, y + 3, 'Round 3 · Open angles' + (this.maxScroll ? '   ↑ ↓ scroll' : ''), { fg: p.accent, attr: BOLD });
      c.center(x, w, y + 4, s.prompts[2], { fg: p.body });
      lines.slice(this.scroll, this.scroll + rows).forEach((line, i) => c.text(x, y + 5 + i, line, { fg: p.ink }));
      if (!ideas) c.center(x, w, y + 6, 'No entries this round', { fg: p.muted });
      return;
    }

    const last = s.entries.at(-1);
    const title = `${beat ? 'Next · ' : ''}Round ${round + 1} · ${ROUNDS[round]}`;
    c.center(x, w, y + 3, title, { fg: p.body });
    const prompt = round === 1
      ? 'Type words unrelated to all others in this round'
      : s.prompts[round];
    c.center(x, w, y + 4, prompt, { fg: p.accent, attr: BOLD });
    if (beat) {
      if (round === 1 && getDivergenceTable()) {
        c.center(x, w, y + 6, 'Scored across every pair you type in Round 2.', { fg: p.body });
        c.center(x, w, y + 7, 'Computed locally from 0 to 100; phrases count.', { fg: p.body });
      } else c.center(x, w, y + 6, round === 1 ? 'Keep each word far from every other word this round.' : 'Any angle counts. Start thinking now.', { fg: p.body });
      c.center(x, w, y + 8, 'Space to continue', { fg: p.accent, attr: BOLD });
      return;
    }

    const offset = Math.max(0, this.field.cursor - (w - 6));
    c.fill(x, y + 6, w, 1, ' ', { bg: p.surface2 });
    c.text(x + 1, y + 6, offset ? '…' : '›', { fg: p.accent });
    c.text(x + 3, y + 6, this.field.chars.slice(offset, offset + w - 4).join(''), { fg: p.ink });
    c.set(x + 3 + this.field.cursor - offset, y + 6, this.field.chars[this.field.cursor] ?? ' ', { bg: p.accent, fg: p.onAccent });
    const linked = round === 1 && last?.linked;
    const cue = s.phase === 'idle' ? `Type or press Space to start · 3 × ${s.roundMs / 1000} seconds`
      : s.phase === 'grace' ? `Finish this entry · Enter adds it to round ${round + 1}`
      : linked ? 'Close link — jump further' : round === 2 ? 'Any angle counts.' : 'Type a word or phrase, then press Enter.';
    c.center(x, w, y + 7, cue, { fg: linked ? p.danger : p.body });
    let col = x;
    let row = y + 9;
    for (const entry of s.entries.slice(-12).reverse()) {
      if (entry.round !== round) break;
      const chip = '✓ ' + truncate(entry.text, w - 2);
      if (col + [...chip].length > x + w) {
        col = x;
        row++;
      }
      if (row >= y + area.h) break;
      col = c.text(col, row, chip, { fg: entry === last ? p.good : p.muted }) + 3;
    }
  }
}
