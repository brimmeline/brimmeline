import { BOLD, type Canvas, type Style, textWidth } from '../ansi.ts';
import type { App } from '../app.ts';
import {
  advanceRhetoric, chooseRhetoricOption, createImpromptuState, peekRhetoricPassage, RHETORIC_CLEAN_LOCK_MS,
  rhetoricLastRecord, rhetoricRoundCount, rhetoricScore, summarizeImpromptu, type DrillSummary, type ImpromptuState,
} from '../core.ts';
import { isChar, type Key } from '../input.ts';
import type { Palette } from '../theme.ts';
import type { Hint, Rect } from '../ui.ts';
import { DrillScreen, RepeatFilter } from './drillBase.ts';
import { stack } from './readRetell.ts';

type Span = readonly [text: string, style: Style];
interface Row { spans: readonly Span[]; gap?: boolean }
const GAP: Row = { spans: [], gap: true };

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
  return rows.map((row, i) => ({ spans: i > 0 && indent ? [[' '.repeat(indent), {}], ...row] : row }));
}

/** Nº 07: RHETORIC — Read argument, tuck to one-line claim, lock 1 of 5 logical judgments. */
export class ImpromptuBriefDrill extends DrillScreen {
  readonly drillId = 'impromptu-brief' as const;
  private state: ImpromptuState = createImpromptuState();
  private readonly repeats = new RepeatFilter();

  constructor(app: App, now: number) {
    super(app, now);
  }

  finished(): boolean {
    return this.state.phase === 'done';
  }

  summary(now: number): DrillSummary {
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
    if (phase === 'choices') return peeked ? [['1–5', 'choose']] : [['1–5', 'choose'], ['P', 'peek']];
    return [['Space', 'continue']];
  }

  handle(k: Key, now: number): boolean {
    const s = this.state;
    if (this.finished()) return false;
    if (this.repeats.isRepeat(k, now)) return true;

    if (isChar(k, ' ') && (s.phase === 'idle' || s.phase === 'reading' || s.phase === 'verdict')) {
      this.state = advanceRhetoric(s, now);
      return true;
    }

    if (s.phase === 'choices') {
      if (isChar(k, 'p')) {
        this.state = peekRhetoricPassage(s);
        return true;
      }
      if (k.name === 'char' && !k.ctrl && !k.alt && /^[1-5]$/.test(k.ch)) {
        this.state = chooseRhetoricOption(s, Number(k.ch) - 1, now);
        return true;
      }
    }
    return false;
  }

  body(c: Canvas, area: Rect): void {
    const p = this.app.palette;
    const s = this.state;
    const w = Math.min(area.w, 72);

    if (s.phase === 'idle') {
      const total = rhetoricRoundCount(s);
      return stack(c, area, [
        { text: 'Nº 07: RHETORIC', style: { fg: p.accent, attr: BOLD } },
        null,
        { text: 'Read a short argument and answer the question above it in your head. When five choices open, only the main claim stays visible.', style: { fg: p.body } },
        null,
        { text: `${total} arguments · 5 choices each · P peeks · quick clean ≤5.5 s`, style: { fg: p.muted } },
        null,
        { text: 'Space to begin', style: { fg: p.accent, attr: BOLD } },
      ]);
    }

    if (this.finished()) {
      const score = rhetoricScore(s);
      return stack(c, area, [
        { text: 'Nº 07: RHETORIC complete', style: { fg: p.accent, attr: BOLD } },
        null,
        { text: `Correct ${score.correct}/${score.total} · Read ${(score.medianReadMs / 1000).toFixed(1)}s · Answer ${(score.medianLockMs / 1000).toFixed(1)}s`, style: { fg: p.ink, attr: BOLD } },
        { text: `${score.cleanLocks} quick no-peek answer${score.cleanLocks === 1 ? '' : 's'} (≤${(RHETORIC_CLEAN_LOCK_MS / 1000).toFixed(1)}s)${score.peeks ? ` · ${score.peeks} peek${score.peeks === 1 ? '' : 's'}` : ''}`, style: { fg: p.muted } },
      ]);
    }

    this.renderRound(c, area, w, p);
  }

  private renderRound(c: Canvas, area: Rect, w: number, p: Palette): void {
    const s = this.state;
    const round = s.rounds[s.index];
    const last = rhetoricLastRecord(s);
    const rows: Row[] = [{ spans: [[round.item.task, { fg: p.accent, attr: BOLD }]] }, GAP];

    if (s.phase === 'reading') {
      rows.push(...flow([[round.item.passage, { fg: p.ink }]], w), GAP);
      rows.push(...flow([['Think of your answer first. Only the main claim stays visible when choices open.', { fg: p.muted }]], w));
      rows.push(GAP, { spans: [['[Space] Show five choices', { fg: p.accent, attr: BOLD }]] });
    } else if (s.phase === 'choices') {
      rows.push(...flow([[`“${round.item.foldedClaim}”`, { fg: p.body }]], w));
      if (s.peeked) rows.push(...flow([[round.item.passage, { fg: p.muted }]], w));
      rows.push(GAP);
      round.choiceOrder.forEach((origIdx, i) => {
        rows.push(...flow([[`[${i + 1}]`, { fg: p.accent, attr: BOLD }], [round.item.choices[origIdx], { fg: p.ink }]], w, 4));
      });
    } else if (last) {
      const chosenNum = round.choiceOrder.indexOf(last.chosenIndex) + 1;
      const headline = last.cleanLock ? `Correct, quick, no peek · ${(last.lockMs / 1000).toFixed(1)}s`
        : last.correct ? `Correct · ${(last.lockMs / 1000).toFixed(1)}s${last.peeked ? ' · peeked' : ''}`
        : `Not quite · you chose ${chosenNum}`;
      rows.push({ spans: [[headline, { fg: last.correct ? p.good : p.danger, attr: BOLD }]] });
      rows.push(...flow([['Best answer:', { fg: p.muted }], [round.item.choices[0], { fg: p.ink, attr: BOLD }]], w), GAP);
      rows.push(...flow([[round.item.explanation, { fg: p.body }]], w), GAP);
      rows.push({ spans: [['Space to continue', { fg: p.accent }]] });
    }
    this.draw(c, area, rows);
  }

  private draw(c: Canvas, area: Rect, rows: readonly Row[]): void {
    const shown = [...rows];
    for (let i = shown.length - 1; i >= 0 && shown.length > area.h; i--) if (shown[i].gap) shown.splice(i, 1);
    const top = area.y + Math.max(0, Math.floor((area.h - shown.length) / 2));
    const left = area.x + Math.floor((area.w - Math.min(area.w, 72)) / 2);
    shown.slice(0, area.h).forEach(({ spans }, y) => {
      let x = left;
      for (const [text, style] of spans) x = c.text(x, top + y, text, style);
    });
  }
}
