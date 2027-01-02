import { line, lineEdit } from '../lineEdit.ts';
import { BOLD, type Canvas, mix, STRIKE, textWidth, truncate } from '../ansi.ts';
import {
  advanceAfterReveal, ASSOCIATES_BANK, type AssociateTriad, connectionItem, createQuickConnectionsState,
  normalizeAssociateAnswer, revealConnection, startQuickConnections, submitAssociateGuess, summarizeQuickConnections,
} from '../core.ts';
import { isChar, isCtrl, isPrintable, type Key } from '../input.ts';
import { loadSeenSet, recordSeenIds } from '../seenHistory.ts';
import { type FlowBlock, type Hint, phiCard, type Rect } from '../ui.ts';
import { drillFlow, DrillScreen, RepeatFilter, stageTop } from './drillBase.ts';

const PULSE_MS = 180;
const FRAME_MS = 16;
/** Clue column left of the anchor: the longest clue, a space and a three-cell branch. */
const BRANCH_W = 15;
const FIELD_W = 24;
const GUESS_ROWS = 3;
/** Place, clue junction, outcome, score. The junction sits on every row or every other row. */
const stage = (stride: 1 | 2): FlowBlock[] => [
  { h: 1 }, { h: 2 * stride + 1, gap: 2 }, { h: 4, gap: 1 }, { h: 1, gap: 1 },
];

/** True when the clue leads the compound ("cottage cheese"), false when it follows ("cheesecake"). */
function clueLeads(item: AssociateTriad, i: number): boolean {
  const clue = normalizeAssociateAnswer(item.clues[i]);
  return normalizeAssociateAnswer(item.compounds[i]) === clue + normalizeAssociateAnswer(item.answer);
}

/**
 * Nº 02: ASSOCIATION. Three clues converge on one fixed anchor column while you
 * search; the link then snaps into a vertical seam standing in that same column.
 */
export class QuickConnectionsDrill extends DrillScreen {
  readonly drillId = 'quick-connections' as const;
  protected override get editing(): boolean {
    return super.editing && this.state.phase === 'active' && !this.state.revealed && !this.linked;
  }
  readonly textInput = true;
  private state = createQuickConnectionsState(false, Math.random, loadSeenSet(this.app.storage, 'association'));
  private readonly repeats = new RepeatFilter();
  private field = line();
  /** The triad just solved, held on its seam card until the player moves on. */
  private linked: AssociateTriad | null = null;
  private guesses: string[] = [];
  private pulseAt = -Infinity;
  private recorded = 0;
  private get buffer(): string { return this.field.chars.join(''); }

  finished(): boolean { return this.state.phase === 'done'; }

  summary(now: number) {
    // The Done banner asks for a summary every frame; write only when a new triad was shown.
    const { phase, index, deck } = this.state;
    const shown = index + (phase === 'active' && !this.linked ? 1 : 0);
    if (shown > this.recorded) {
      recordSeenIds(this.app.storage, 'association', deck.slice(0, shown).map(({ id }) => id), ASSOCIATES_BANK.length);
      this.recorded = shown;
    }
    return summarizeQuickConnections(this.state, now);
  }

  frameDelay(now: number): number | null {
    const left = this.pulseAt + PULSE_MS - now;
    return left > 0 ? Math.min(FRAME_MS, left) : null;
  }

  /** The last link pulses on the finished screen too, where the base asks for no frames. */
  override nextFrame(now: number): number | null {
    const base = super.nextFrame(now);
    const pulse = this.frameDelay(now);
    return base === null ? pulse : pulse === null ? base : Math.min(base, pulse);
  }

  protected progressFraction(): number | undefined {
    const s = this.state;
    return s.phase === 'idle' ? undefined : s.index / s.deck.length;
  }

  status(): string {
    const s = this.state;
    if (s.phase === 'idle' || s.phase === 'done') return '';
    return `Triad ${s.index + (this.linked ? 0 : 1)}/${s.deck.length}`;
  }

  keyHints(): Hint[] {
    const s = this.state;
    if (s.phase === 'idle') return [['Space', 'begin']];
    if (s.revealed || this.linked) return [['Space/Enter', 'next triad']];
    return [['Enter', 'check'], ['?/Ctrl+R', 'reveal'], ['Ctrl+U', 'clear']];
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
        this.clearSearch();
        return true;
      }
      return false;
    }

    // '?' is checked ahead of lineEdit, which would otherwise reject it as a non-letter.
    const reveal = isCtrl(k, 'r') || isChar(k, '?');

    if (this.linked) {
      const next = k.name === 'enter' || isChar(k, ' ');
      if (!next && !reveal && !isPrintable(k)) return false;
      if (repeat) return true;
      // The next triad's clock starts when its clues appear, not while the seam is up.
      this.linked = null;
      this.pulseAt = -Infinity;
      this.state = { ...s, itemAtMs: now };
      if (next) return true;
      // Anything else typed belongs to the next triad.
    }

    if (reveal) {
      if (!repeat) {
        this.state = revealConnection(this.state);
        this.clearSearch();
        this.pulseAt = now;
      }
      return true;
    }

    if (k.name === 'enter') {
      if (repeat) return true;
      const guess = this.buffer.trim();
      const res = submitAssociateGuess(s, guess, now);
      this.state = res.state;
      if (res.outcome === 'solved') {
        this.linked = connectionItem(s)!;
        this.clearSearch();
        this.pulseAt = now;
      } else if (res.outcome === 'wrong') {
        const same = normalizeAssociateAnswer(guess);
        if (!this.guesses.some((g) => normalizeAssociateAnswer(g) === same)) this.guesses.push(guess);
        this.field = line();
      }
      return true;
    }

    return lineEdit(this.field, k, (next) =>
      /^[\p{L}'’ -]+$/u.test(next) && !/^ |  /u.test(next) && textWidth(next) <= 32);
  }

  private clearSearch(): void {
    this.field = line();
    this.guesses = [];
  }

  /** Clues branch into one junction; the input sits on the trunk, wrong guesses struck out below it. */
  private drawSearch(c: Canvas, anchor: number, y: number, right: number, item: AssociateTriad, stride: 1 | 2): void {
    const p = this.app.palette;
    const clueX = anchor - BRANCH_W;
    const midY = y + stride;
    item.clues.forEach((clue, i) => {
      const cy = y + i * stride;
      const end = c.text(clueX, cy, clue, { fg: p.ink, attr: BOLD });
      c.hline(end + 1, cy, anchor - end - 1, { fg: p.dim });
      c.set(anchor, cy, '┐┼┘'[i], { fg: p.dim });
    });
    if (stride === 2) {
      c.set(anchor, y + 1, '│', { fg: p.dim });
      c.set(anchor, y + 3, '│', { fg: p.dim });
    }
    c.text(anchor + 1, midY, '──', { fg: p.dim });
    c.text(anchor + 4, midY, '›', { fg: p.accent, attr: BOLD });

    const inputX = anchor + 6;
    const fieldW = Math.min(FIELD_W, right - inputX);
    const { chars, cursor } = this.field;
    const offset = Math.max(0, cursor - fieldW + 1);
    c.fill(inputX, midY, fieldW, 1, ' ', { bg: p.surface2 });
    c.text(inputX, midY, chars.slice(offset).join(''), { fg: p.ink, bg: p.surface2, attr: BOLD }, fieldW);
    c.set(inputX + cursor - offset, midY, chars[cursor] ?? ' ', { bg: p.accent, fg: p.onAccent });

    const rows: string[][] = [[]];
    let used = 0;
    for (const guess of this.guesses) {
      const word = truncate(guess, fieldW);
      const width = textWidth(word) + 2;
      if (used && used + width - 2 > fieldW) {
        rows.push([]);
        used = 0;
      }
      rows.at(-1)!.push(word);
      used += width;
    }
    const guessTop = midY + stride;
    rows.slice(-GUESS_ROWS).forEach((words, i) => {
      let x = inputX;
      for (const word of words) x = c.text(x, guessTop + i, word, { fg: p.muted, attr: STRIKE }) + 2;
    });
  }

  /** Each clue on its grammatical side of the answer: `swiss ┃ cheese`, `┃ cheese ┃ cake`. */
  private drawSeam(c: Canvas, anchor: number, y: number, item: AssociateTriad, linked: boolean, now: number, stride: 1 | 2): void {
    const p = this.app.palette;
    const fade = Math.max(0, Math.min(1, 1 - (now - this.pulseAt) / PULSE_MS)) ** 2;
    const flash = p.name === 'light' ? 0x000000 : 0xffffff;
    const seam = { fg: mix(linked ? p.good : p.dim, flash, fade), attr: BOLD };
    const spineMid = { fg: mix(p.dim, flash, fade * 0.5) };
    const answer = { fg: mix(linked ? p.accent : p.body, flash, fade), attr: BOLD };
    const clue = { fg: mix(p.body, flash, fade) };
    if (stride === 2) {
      c.set(anchor, y + 1, '┃', spineMid);
      c.set(anchor, y + 3, '┃', spineMid);
    }
    item.clues.forEach((text, i) => {
      const cy = y + i * stride;
      c.set(anchor, cy, '┃', seam);
      const end = c.text(anchor + 2, cy, item.answer, answer);
      if (clueLeads(item, i)) c.text(anchor - 1 - textWidth(text), cy, text, clue);
      else {
        c.set(end + 1, cy, '┃', seam);
        c.text(end + 3, cy, text, clue);
      }
    });
  }

  body(c: Canvas, area: Rect, now: number): void {
    const p = this.app.palette;
    const s = this.state;
    const w = Math.min(area.w, 64);
    const x = area.x + Math.floor((area.w - w) / 2);
    const stride: 1 | 2 = area.h >= 13 ? 2 : 1;
    const top = stageTop(c, stage(2));
    const anchor = x + Math.floor(w * 0.4);
    const row = (at: number, text: string, fg = p.body, attr = 0) => c.center(x, w, at, text, { fg, attr });
    const heading = { fg: p.accent, attr: BOLD };

    if (s.phase === 'idle') {
      return phiCard(c, { ...area, x, w }, [
        { text: 'Nº 02: ASSOCIATION', style: heading },
        { text: 'Find the single word linking three clues.', style: { fg: p.ink, attr: BOLD }, gap: 2 },
        { text: 'Example: cottage / swiss / cake → cheese', style: { fg: p.muted }, gap: 1 },
        { text: `${s.deck.length} triads · type the word and press Enter.`, style: { fg: p.body }, gap: 2 },
        { text: 'Space to begin · ? or Ctrl+R reveals if stuck', style: heading, gap: 3 },
      ], top);
    }

    const summary = summarizeQuickConnections(s);
    const m = summary.metrics;
    if (this.finished()) {
      const seamH = this.linked ? 2 * stride + 1 : 0;
      const [titleY, seamY, resultY] = drillFlow(area, top, [{ h: 1 }, { h: seamH, gap: 2 }, { h: 2, gap: seamH ? 2 : 0 }]);
      row(titleY, 'Nº 02: ASSOCIATION complete', p.accent, BOLD);
      if (this.linked) this.drawSeam(c, anchor, seamY, this.linked, true, now, stride);
      row(resultY, summary.metricLabel, p.ink, BOLD);
      row(resultY + 1, `Best streak ${m.bestStreak}`, p.muted);
      return;
    }

    const item = this.linked ?? connectionItem(s);
    if (!item) return;

    const [placeY, triadY, outcomeY, scoreY] = drillFlow(area, top, stage(stride));
    const place = s.index + (this.linked ? 0 : 1);
    row(placeY, `${item.tier === 1 ? 'Warm-up triad' : 'Three-clue link'} · ${place}/${s.deck.length}`, p.muted);
    row(scoreY, `Linked ${m.solved}/${s.deck.length} · Streak ${s.revealed ? 0 : s.streak}`, p.muted);

    if (this.linked || s.revealed) {
      const linked = this.linked !== null;
      this.drawSeam(c, anchor, triadY, item, linked, now, stride);
      row(outcomeY, linked ? '✓ Linked' : '○ Revealed', linked ? p.good : p.muted, BOLD);
      row(outcomeY + 1, truncate(item.compounds.join(' · '), w), p.body);
      row(outcomeY + 3, 'Space or Enter for the next triad', p.accent, BOLD);
      return;
    }

    this.drawSearch(c, anchor, triadY, x + w, item, stride);
    if (s.lastNotice) row(outcomeY + 2, s.lastNotice, p.danger);
  }
}
