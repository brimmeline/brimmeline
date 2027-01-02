import { line, lineEdit } from '../lineEdit.ts';
import { BOLD, type Canvas, textWidth, truncate, wrap } from '../ansi.ts';
import {
  BABBLE_GRACE_MS, CLOSE_LINK_COSINE, babbleRoundCadence, babbleRoundThreeText, createBabbleBurstState,
  scoreDivergence, startBabbleBurst, startNextBabbleRound, submitBabbleEntry, summarizeBabbleBurst, tickBabbleBurst,
  type BabbleBurstState, type BabbleEntry, type DrillSummary,
} from '../core.ts';
import { getDivergenceTable } from '../divergence.ts';
import { isPrintable, type Key } from '../input.ts';
import type { Palette } from '../theme.ts';
import { clock, type FlowBlock, type Hint, phiCard, type Rect } from '../ui.ts';
import { drillFlow, DrillScreen, stageTop } from './drillBase.ts';

const ROUNDS = ['Category', 'Unrelated words', 'Ideas'];

/** Totals, round, prompt, input bar, cue, entered words. */
const STAGE: readonly FlowBlock[] = [
  { h: 1 }, { h: 1, gap: 3 }, { h: 2, gap: 1 }, { h: 1, gap: 2 }, { h: 1, gap: 2 }, { h: 3, gap: 2 },
];

const RAIL_WIDTH = 17;
const railCell = (distance: number) => Math.round(distance / 100 * (RAIL_WIDTH - 1));

/** One line for Round 2: `0 ───────┼────◆──── 100 · nearest ocean (78)`. */
function distanceBar(c: Canvas, x: number, w: number, y: number, entry: BabbleEntry | undefined, count: number, hasTable: boolean, p: Palette): void {
  const { linked = false, recognized, nearestMatch, nearestDistance } = entry ?? {};
  const rail = Array<string>(RAIL_WIDTH).fill('─');
  rail[railCell(100 * (1 - CLOSE_LINK_COSINE))] = '┼';
  const scale = hasTable ? `0 ${rail.join('')} 100` : '';
  let label = '';
  let labelFg = p.body;
  if (count === 0) {
    label = `${scale && ' · '}Any random word to start`;
    labelFg = p.muted;
  } else if (recognized === false && entry) {
    label = `${scale && ' · '}Not in built-in dictionary`;
    labelFg = p.muted;
  } else if (nearestMatch !== undefined) {
    const lead = `${scale && ' · '}${linked ? 'Close to' : 'nearest'} `;
    const tail = nearestDistance === undefined ? '' : ` (${nearestDistance})`;
    label = lead + truncate(nearestMatch, w - textWidth(scale + lead + tail)) + tail;
    labelFg = linked ? p.danger : p.body;
  } else if (entry) {
    label = `${scale && ' · '}First word set · jump far next`;
    labelFg = p.body;
  }
  const left = x + Math.max(0, Math.floor((w - textWidth(scale + label)) / 2));
  const tone = linked ? p.danger : p.good;
  c.text(c.text(left, y, scale, { fg: p.muted }), y, label, { fg: labelFg });
  if (scale && nearestDistance !== undefined) c.set(left + 2 + railCell(nearestDistance), y, '◆', { fg: tone, attr: BOLD });
}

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

  protected progressFraction(now: number): number | undefined {
    const s = this.state;
    if (s.phase === 'idle' || s.phase === 'beat') return undefined;
    return 1 - this.remaining(now) / (s.phase === 'grace' ? BABBLE_GRACE_MS : s.roundMs);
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

  body(c: Canvas, area: Rect): void {
    const p = this.app.palette;
    const s = this.state;
    const w = Math.min(76, area.w);
    const x = area.x + Math.floor((area.w - w) / 2);
    const page = { ...area, x, w };
    const top = stageTop(c, STAGE);
    const rates = ROUNDS.map((_, i) => `R${i + 1} ${babbleRoundCadence(s, i) || '—'}/min`);
    const totals = `${s.entries.length} total   ·   ${rates.join('   ')}`;
    if (this.finished()) return this.drawResults(c, page, top, totals);

    const beat = s.phase === 'beat';
    const round = beat ? s.round + 1 : s.round;
    const title = `${beat ? 'Next · ' : ''}Round ${round + 1} · ${ROUNDS[round]}`;
    const prompt = round === 1
      ? 'Start with any word, then enter words as different in meaning as possible from all words entered so far.'
      : s.prompts[round];
    if (beat) {
      const detail = round !== 1 ? 'Any idea counts. Start thinking now.'
        : getDivergenceTable()
          ? 'No link to Round 1 — pick any word to start. Scored 0–100 by comparing every word against every other Round 2 word (40k offline dictionary).'
          : 'No link to Round 1 — pick any word to start, then keep each new word unrelated to all earlier ones.';
      return phiCard(c, page, [
        { text: totals, style: { fg: p.muted } },
        { text: title, style: { fg: p.body }, gap: 3 },
        { text: prompt, style: { fg: p.accent, attr: BOLD }, gap: 1 },
        { text: detail, style: { fg: p.body }, gap: 2 },
        { text: 'Space to continue', style: { fg: p.accent, attr: BOLD }, gap: 2 },
      ], top);
    }

    const promptLines = wrap(prompt, w).slice(0, 2);
    const blocks: FlowBlock[] = [...STAGE];
    blocks[2] = { h: promptLines.length, gap: 1 };
    // Round 2 adds its distance rail under the cue; the words below keep at least two rows.
    if (round === 1) blocks.splice(5, 1, { h: 1, gap: 1 }, { h: 2, gap: 2 });
    const ys = drillFlow(page, top, blocks);
    const [totalsY, titleY, promptY, inputY, cueY] = ys;
    c.center(x, w, totalsY, totals, { fg: p.muted });
    c.center(x, w, titleY, title, { fg: p.body });
    promptLines.forEach((text, i) => c.center(x, w, promptY + i, text, { fg: p.accent, attr: BOLD }));

    const offset = Math.max(0, this.field.cursor - (w - 6));
    c.fill(x, inputY, w, 1, ' ', { bg: p.surface2 });
    c.text(x + 1, inputY, offset ? '…' : '›', { fg: p.accent });
    c.text(x + 3, inputY, this.field.chars.slice(offset, offset + w - 4).join(''), { fg: p.ink });
    c.set(x + 3 + this.field.cursor - offset, inputY, this.field.chars[this.field.cursor] ?? ' ', { bg: p.accent, fg: p.onAccent });

    const roundEntries = s.entries.filter(entry => entry.round === round);
    const last = roundEntries.at(-1);
    const linked = round === 1 && last?.linked;
    const cue = s.phase === 'idle' ? `Type or press Space to start · 3 × ${s.roundMs / 1000} seconds`
      : s.phase === 'grace' ? `Finish this entry · Enter adds it to round ${round + 1}`
      : linked ? 'Close link — pick a word further in meaning'
      : round === 1 && last?.recognized === false ? 'Counted · not in built-in dictionary (try common words)'
      : round === 1 && roundEntries.length === 0 ? 'Start with any random word — no link to Round 1.'
      : round === 2 ? 'Any idea counts.' : 'Type a word or phrase, then press Enter.';
    c.center(x, w, cueY, cue, { fg: linked ? p.danger : p.body });
    if (round === 1) distanceBar(c, x, w, ys[5], last, roundEntries.length, getDivergenceTable() !== null, p);

    const seen = new Set<string>();
    const duplicates = new Set<BabbleEntry>();
    for (const entry of roundEntries) {
      const norm = entry.text.trim().toLowerCase();
      if (seen.has(norm)) duplicates.add(entry);
      seen.add(norm);
    }
    let col = x;
    let row = ys.at(-1)!;
    for (const entry of roundEntries.slice(-12).reverse()) {
      const isDup = round === 0 && duplicates.has(entry);
      const chip = (isDup ? '= ' : '✓ ') + truncate(entry.text, w - 2);
      if (col + textWidth(chip) > x + w) {
        col = x;
        row++;
      }
      if (row >= area.y + area.h) break;
      col = c.text(col, row, chip, { fg: isDup ? p.dim : entry === last ? p.good : p.muted }) + 3;
    }
  }

  private drawResults(c: Canvas, area: Rect, top: number, totals: string): void {
    const p = this.app.palette;
    const s = this.state;
    const { x, w } = area;
    const jumps = s.entries.filter(entry => entry.round === 1).map(entry => entry.text);
    const { score, scoredCount, farthestPair } = scoreDivergence(getDivergenceTable(), jumps);
    const lines: string[] = [];
    for (const idea of babbleRoundThreeText(s).split('\n').filter(Boolean)) {
      const chars = [...idea];
      for (let i = 0; i < chars.length; i += w - 2) lines.push((i ? '  ' : '· ') + chars.slice(i, i + w - 2).join(''));
    }
    // Four single rows above the list; it may take the rest once the gaps have tightened.
    const rows = Math.max(1, Math.min(lines.length, area.h - 4 - 3));
    this.maxScroll = Math.max(0, lines.length - rows);
    this.scroll = Math.min(this.scroll, this.maxScroll);
    const [totalsY, scoreY, titleY, promptY, listY] = drillFlow(area, top, [
      { h: 1 }, { h: 1, gap: 2 }, { h: 1, gap: 3 }, { h: 1, gap: 1 }, { h: rows, gap: 2 },
    ]);
    c.center(x, w, totalsY, totals, { fg: p.muted });
    if (score !== null) {
      const label = `Semantic distance ${score}/100 · ${scoredCount} words`;
      const pair = farthestPair ? ` · Farthest: ${farthestPair.a} ↔ ${farthestPair.b}` : '';
      c.center(x, w, scoreY, textWidth(label + pair) <= w ? label + pair : label, { fg: p.good, attr: BOLD });
    } else c.center(x, w, scoreY, 'Needs 3+ Round 2 words in the built-in 40k dictionary.', { fg: p.muted });
    c.center(x, w, titleY, 'Round 3 · Open angles' + (this.maxScroll ? '   ↑ ↓ scroll' : ''), { fg: p.body });
    c.center(x, w, promptY, s.prompts[2], { fg: p.accent, attr: BOLD });
    lines.slice(this.scroll, this.scroll + rows).forEach((line, i) => c.text(x, listY + i, line, { fg: p.ink }));
    if (!lines.length) c.center(x, w, listY, 'No entries this round', { fg: p.muted });
  }
}
