import { BOLD, type Canvas, type Style, textWidth } from '../ansi.ts';
import type { App } from '../app.ts';
import {
  advanceRhetoric, chooseRhetoricOption, createImpromptuState, peekRhetoricPassage, resolveKeybindings,
  RHETORIC_BANK, RHETORIC_CLEAN_LOCK_MS, rhetoricLastRecord, rhetoricRoundCount, rhetoricScore, summarizeImpromptu,
  type DrillSummary, type ImpromptuState,
} from '../core.ts';
import { isChar, navigationKey, type Key } from '../input.ts';
import { loadSeenSet, recordSeenIds } from '../seenHistory.ts';
import type { Palette } from '../theme.ts';
import { type FlowBlock, type Gap, type Hint, PHI, phiCard, type Rect } from '../ui.ts';
import { drillFlow, DrillScreen, RepeatFilter, stageTop } from './drillBase.ts';
import { readingMeasure } from './editorial.ts';

type Span = readonly [text: string, style: Style];
type Row = readonly Span[];
interface Group { rows: readonly Row[]; gap?: Gap }

/** Task, one-line claim and five choices. Every stage starts on the row this layout picks. */
const CHOICE: FlowBlock = { h: 2, gap: 1 };
const STAGE: readonly FlowBlock[] = [{ h: 1 }, { h: 2, gap: 2 }, { h: 2, gap: 3 }, CHOICE, CHOICE, CHOICE, CHOICE];
/** Passage lines a peek keeps in view before it gives up its blank rows. */
const MIN_PEEK = 2;

function flow(spans: readonly Span[], width: number, indent = 0): Row[] {
  const rows: Span[][] = [[]];
  let x = 0;
  for (const [text, style] of spans) {
    text.split(' ').forEach((word, i) => {
      const w = textWidth(word);
      if (x > 0 && x + 1 + w > width - indent) {
        rows.push([]);
        x = 0;
      }
      if (x > 0) {
        rows.at(-1)!.push([' ', i > 0 ? style : {}]);
        x++;
      }
      rows.at(-1)!.push([word, style]);
      x += w;
    });
  }
  return rows.map((row, i) => i > 0 && indent ? [[' '.repeat(indent), {}], ...row] : row);
}

/** Nº 07: RHETORIC — Read argument, tuck to one-line claim, lock 1 of 5 logical judgments. */
export class ImpromptuBriefDrill extends DrillScreen {
  readonly drillId = 'impromptu-brief' as const;
  private state: ImpromptuState;
  private readonly repeats = new RepeatFilter();
  private peekOpen = false;
  private peekScroll = 0;
  private peekMaxScroll = 0;

  constructor(app: App, now: number) {
    super(app, now);
    this.state = createImpromptuState({ avoidIds: loadSeenSet(app.storage, 'rhetoric') });
  }

  finished(): boolean {
    return this.state.phase === 'done';
  }

  summary(now: number): DrillSummary {
    const seenIds = this.state.rounds.slice(0, this.state.index + (this.state.phase === 'idle' ? 0 : 1)).map((r) => r.item.id);
    if (seenIds.length) recordSeenIds(this.app.storage, 'rhetoric', seenIds, RHETORIC_BANK.length);
    const { startedAtMs, finishedAtMs } = this.state;
    const sec = startedAtMs === null ? 0 : Math.round(((finishedAtMs ?? now) - startedAtMs) / 1000);
    return summarizeImpromptu(this.state, sec, !this.finished());
  }

  frameDelay(): number | null {
    return null;
  }

  status(): string {
    const s = this.state;
    if (s.phase === 'idle' || s.phase === 'done') return '';
    return `Argument ${s.index + 1}/${rhetoricRoundCount(s)}`;
  }

  keyHints(): Hint[] {
    const { phase, peeked } = this.state;
    if (phase === 'idle') return [['Space', 'begin']];
    if (phase === 'reading') return [['Space', 'show choices']];
    if (phase === 'choices') {
      const scroll: Hint[] = this.peekOpen && this.peekMaxScroll > 0 ? [['↑↓', 'scroll peek']] : [];
      return [['1–5', 'choose'], ['P', this.peekOpen ? 'hide peek' : peeked ? 'show peek' : 'peek'], ...scroll];
    }
    return [['Space', 'continue']];
  }

  handle(k: Key, now: number): boolean {
    const s = this.state;
    if (this.finished()) return false;
    if (this.repeats.isRepeat(k, now)) return true;

    if (isChar(k, ' ') && (s.phase === 'idle' || s.phase === 'reading' || s.phase === 'verdict')) {
      this.state = advanceRhetoric(s, now);
      this.peekOpen = false;
      this.peekScroll = 0;
      this.peekMaxScroll = 0;
      return true;
    }

    if (s.phase === 'choices') {
      if (isChar(k, 'p')) {
        if (!s.peeked) {
          this.state = peekRhetoricPassage(s);
          this.peekOpen = true;
          this.peekScroll = 0;
        } else {
          // Toggle passage view locally without clearing peeked or restarting the clock.
          this.peekOpen = !this.peekOpen;
          this.peekScroll = 0;
        }
        return true;
      }
      if (this.peekOpen && this.peekMaxScroll > 0) {
        const nav = navigationKey(k, resolveKeybindings(this.app.prefs).vimNav, true);
        if (nav.name === 'up') {
          this.peekScroll = Math.max(0, this.peekScroll - 1);
          return true;
        }
        if (nav.name === 'down') {
          this.peekScroll = Math.min(this.peekMaxScroll, this.peekScroll + 1);
          return true;
        }
      }
      if (k.name === 'char' && !k.ctrl && !k.alt && /^[1-5]$/.test(k.ch)) {
        this.state = chooseRhetoricOption(s, Number(k.ch) - 1, now);
        this.peekOpen = false;
        this.peekScroll = 0;
        return true;
      }
    }
    return false;
  }

  body(c: Canvas, area: Rect): void {
    const p = this.app.palette;
    const s = this.state;
    // Five choices also use the message row on a short terminal; only the brief Esc prompt covers it.
    const h = area.h + Number(s.phase === 'choices' && c.height < 24 * PHI);
    const page = { ...area, ...readingMeasure(area), h };
    const top = stageTop(c, STAGE);
    const heading = { fg: p.accent, attr: BOLD };

    if (s.phase === 'idle') {
      return phiCard(c, page, [
        { text: 'Nº 07: RHETORIC', style: heading },
        { text: 'Read a short argument and answer the question above it in your head. When five choices open, only the main claim stays visible.', style: { fg: p.body }, gap: 2 },
        { text: `${rhetoricRoundCount(s)} arguments · 5 choices each · P peeks · quick clean ≤5.5 s`, style: { fg: p.muted }, gap: 2 },
        { text: 'Space to begin', style: heading, gap: 2 },
      ], top, 'left');
    }

    if (this.finished()) {
      const score = rhetoricScore(s);
      return phiCard(c, page, [
        { text: 'Nº 07: RHETORIC complete', style: heading },
        { text: `Correct ${score.correct}/${score.total} · Read ${(score.medianReadMs / 1000).toFixed(1)}s · Answer ${(score.medianLockMs / 1000).toFixed(1)}s`, style: { fg: p.ink, attr: BOLD }, gap: 2 },
        { text: `${score.cleanLocks} quick no-peek answer${score.cleanLocks === 1 ? '' : 's'} (≤${(RHETORIC_CLEAN_LOCK_MS / 1000).toFixed(1)}s)${score.peeks ? ` · ${score.peeks} peek${score.peeks === 1 ? '' : 's'}` : ''}`, style: { fg: p.muted }, gap: 1 },
      ], top, 'left');
    }

    this.draw(c, page, top, this.round(page, p));
  }

  /** The current stage as groups of rows: reading, choices or verdict. */
  private round({ w, h }: Rect, p: Palette): Group[] {
    const s = this.state;
    const { item, choiceOrder } = s.rounds[s.index];
    const task: Span = [item.task, { fg: p.accent, attr: BOLD }];
    const quote = (text: string, fg: number, spine: number): Row[] => flow([[text, { fg }]], w - 2)
      .map((row) => [['┃ ', { fg: spine, attr: BOLD }], ...row]);

    if (s.phase === 'reading') {
      return [
        { rows: [[task]] },
        { rows: quote(item.passage, p.ink, p.accent), gap: 2 },
        { rows: flow([['Think of your answer first. Only the main claim stays visible when choices open.', { fg: p.muted }]], w), gap: 3 },
        { rows: [[['Space', { fg: p.accent, attr: BOLD }], [' show five choices', { fg: p.body }]]], gap: 1 },
      ];
    }

    if (s.phase === 'choices') {
      const choices = choiceOrder.map((orig, i): Group => ({
        rows: flow([[`[${i + 1}]`, { fg: p.accent, attr: BOLD }], [item.choices[orig], { fg: p.ink }]], w, 4),
        gap: i ? 1 : 3,
      }));
      const used = 1 + choices.reduce((sum, { rows }) => sum + rows.length, 0);
      if (!this.peekOpen) {
        // The claim wraps in full unless only its first lines leave room for all five choices.
        const claim = quote(`“${item.foldedClaim}”`, p.body, p.accent).slice(0, Math.max(1, h - used));
        return [{ rows: [[task]] }, { rows: claim, gap: 2 }, ...choices];
      }
      // The peek takes the rows the choices leave, keeping one blank row between them when it can.
      const passage = quote(item.passage, p.body, p.dim);
      const room = h - used;
      const size = Math.max(1, Math.min(passage.length, room > MIN_PEEK ? room - 1 : room));
      this.peekMaxScroll = passage.length - size;
      this.peekScroll = Math.min(this.peekScroll, this.peekMaxScroll);
      const visible = passage.slice(this.peekScroll, this.peekScroll + size);
      const range = `peek ${this.peekScroll + 1}–${this.peekScroll + size}/${passage.length}`;
      const pad = ' '.repeat(Math.max(2, w - textWidth(item.task) - textWidth(range)));
      const head: Row = this.peekMaxScroll ? [task, [pad + range, { fg: p.dim }]] : [task];
      return [{ rows: [head] }, { rows: visible, gap: 2 }, ...choices];
    }

    const last = rhetoricLastRecord(s);
    if (!last) return [{ rows: [[task]] }];
    const chosenNum = choiceOrder.indexOf(last.chosenIndex) + 1;
    const bestNum = choiceOrder.indexOf(0) + 1;
    const headline = last.cleanLock ? `Correct, quick, no peek · ${(last.lockMs / 1000).toFixed(1)}s`
      : last.correct ? `Correct · ${(last.lockMs / 1000).toFixed(1)}s${last.peeked ? ' · peeked' : ''}`
      : `Not quite · you chose [${chosenNum}]`;
    return [
      { rows: [[task]] },
      { rows: [[[headline, { fg: last.correct ? p.good : p.danger, attr: BOLD }]]], gap: 2 },
      { rows: flow([[`[${bestNum}] Best answer:`, { fg: p.muted }], [item.choices[0], { fg: p.ink, attr: BOLD }]], w), gap: 2 },
      { rows: flow([[item.explanation, { fg: p.body }]], w), gap: 2 },
      { rows: [[['Space to continue', { fg: p.accent, attr: BOLD }]]], gap: 3 },
    ];
  }

  private draw(c: Canvas, area: Rect, top: number, groups: readonly Group[]): void {
    const blocks = groups.map(({ rows, gap }): FlowBlock => ({ h: rows.length, gap }));
    let ys = drillFlow(area, top, blocks);
    // Two blank rows above the choices matter more than blank rows between them.
    if (this.state.phase === 'choices' && ys[2] - ys[1] - blocks[1].h < 2) {
      ys = drillFlow(area, top, blocks.map((block, i) => i > 2 ? { ...block, gap: 0 } : block));
    }
    groups.forEach(({ rows }, i) => rows.forEach((spans, j) => {
      const y = ys[i] + j;
      if (y >= area.y + area.h) return;
      let x = area.x;
      for (const [text, style] of spans) x = c.text(x, y, text, style);
    }));
  }
}
