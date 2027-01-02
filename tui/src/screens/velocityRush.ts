import { line, lineEdit } from '../lineEdit.ts';
import { BOLD, type Canvas, type Style, textWidth, truncate, wrap } from '../ansi.ts';
import type { App } from '../app.ts';
import {
  resolveKeybindings,
  answerVelocityRush, createVelocityRushState, revealVelocityChoices, setVelocityPack, startVelocityFinal, startVelocityRush,
  summarizeVelocityRush, tickVelocityRush, velocityItemTargetMs, VELOCITY_GRACE_MS, VELOCITY_RUSH_MS, VELOCITY_WINDOW_MS,
  type DrillSummary, type VelocityItem,
} from '../core.ts';
import { bindingIndex, isChar, navigationKey, type Key } from '../input.ts';
import { BRAILLE_TEXT_HEIGHT, brailleTextWidth, canRenderBrailleText, drawBrailleRight } from '../plateGlyphs.ts';
import { booktabsMidrule, clock, type FlowBlock, type Hint, phiCard, type Rect } from '../ui.ts';
import { drillFlow, DrillScreen, RepeatFilter, stageTop } from './drillBase.ts';

const PACE_LEVELS = '▁▂▃▄▅▆▇█';
/** Ledger width, and the blank columns between its three choice columns. */
const LEDGER_W = 48;
const CHOICE_GAP = 3;
/** Mode label, problem, rule, answer, feedback, score: one right-justified ledger. */
const ledger = (problemH: number, answerH: number): FlowBlock[] => [
  { h: 1 }, { h: problemH, gap: 2 }, { h: 1, gap: 1 }, { h: answerH, gap: 2 }, { h: 1, gap: 2 }, { h: 1, gap: 1 },
];
const STAGE = ledger(BRAILLE_TEXT_HEIGHT, 1 + BRAILLE_TEXT_HEIGHT);

export class VelocityRushDrill extends DrillScreen {
  get capturesT(): boolean { return this.answerKeys.includes('T'); }
  private get kb() { return resolveKeybindings(this.app.prefs); }
  readonly drillId = 'velocity-rush' as const;
  private state = createVelocityRushState();
  protected override get editing(): boolean { return this.exact && !!this.state.item && !this.finished() && !this.isInterlude; }
  private get answering(): boolean {
    return !!this.state.item && (this.state.pack === 'estimate' || (!this.exact && this.state.revealedAtMs !== null));
  }
  private get answerKeys() {
    return this.state.pack === 'estimate' ? this.kb.leftRight : this.kb.choices.slice(0, 3);
  }
  private field = line();
  private get digits(): string { return this.field.chars.join(''); }
  private readonly repeats = new RepeatFilter();
  private answerAt = -Infinity;
  private correct = false;

  constructor(app: App, now: number) { super(app, now); }

  private get exact(): boolean {
    return this.state.pack === 'arithmetic' && this.app.prefs.velocityInputMode === 'direct';
  }

  private resetInput(): void {
    this.field = line();
  }

  finished(): boolean { return this.state.phase === 'done'; }

  summary(): DrillSummary {
    const summary = summarizeVelocityRush(this.state);
    const check = this.state.finalCheck;
    if (check) summary.metricLabel += check.correct ? ' · final check correct' : ' · final check missed';
    return summary;
  }

  update(now: number): void {
    if (this.isInterlude) return;
    this.state = tickVelocityRush(this.state, now);
    if (this.isInterlude) this.resetInput();
  }

  protected override get isInterlude(): boolean { return this.state.phase === 'beat'; }

  protected override continueInterlude(now: number): void {
    this.state = startVelocityFinal(this.state, now);
  }

  frameDelay(): number | null {
    return this.state.phase === 'rush' ? 100 : null;
  }

  protected progressFraction(now: number): number | undefined {
    return this.state.phase === 'rush' ? Math.min(1, (now - this.state.startedAtMs) / VELOCITY_RUSH_MS) : undefined;
  }

  status(now: number): string {
    const phase = this.state.phase;
    if (phase === 'final') return 'Untimed';
    if (phase === 'done') return '';
    if (this.state.grace) return 'Finish in ' + clock(Math.max(0, this.state.startedAtMs + VELOCITY_RUSH_MS + VELOCITY_GRACE_MS - now));
    return clock(VELOCITY_RUSH_MS - this.state.elapsedMs);
  }

  keyHints(): Hint[] {
    const s = this.state;
    if (s.phase === 'done') return [];
    const pack: Hint[] = s.phase === 'final' || (this.answering && this.answerKeys.includes('M')) ? [] : [['M', 'switch pack']];
    const mode: Hint[] = s.pack === 'arithmetic' && !(this.answering && this.answerKeys.includes('E'))
      ? [['E', this.exact ? 'reveal mode' : 'direct entry']] : [];
    if (s.phase === 'idle') return [['Space', 'start'], ...pack, ...mode];
    if (s.pack === 'estimate') return [[this.answerKeys.join(' / '), 'choose'], ...pack];
    if (this.exact) return [['0–9 / −', 'answer'], ['Enter', 'submit'], ...mode, ...pack];
    return [['Space', 'reveal'], [this.answerKeys.join(' '), 'choose'], ...mode, ...pack];
  }

  private setDirect(direct: boolean): void {
    const mode = direct ? 'direct' : 'reveal';
    if (mode !== this.app.prefs.velocityInputMode) this.app.savePrefs({ velocityInputMode: mode });
  }

  private submit(item: VelocityItem, answer: { choice: number } | { exact: number }, now: number): void {
    const before = this.state;
    this.state = answerVelocityRush(before, item, answer, now);
    if (this.state.attempts !== before.attempts) {
      this.correct = this.state.solved > before.solved;
      this.answerAt = now;
      this.resetInput();
    }
  }

  override key(k: Key, now: number): void {
    if (k.name === 'enter' || isChar(k, ' ')) return super.key(k, now);
    const repeat = this.repeats.isRepeat(k, now);
    if (repeat && (isChar(k, 'm', 'e') || (!this.exact && bindingIndex(k, this.answerKeys) >= 0)
      || (this.state.pack === 'estimate' && isChar(k, '1', '2')))) return;
    super.key(k, now);
  }

  handle(k: Key, now: number): boolean {
    const s = this.state;
    if (s.phase === 'done' || now === this.answerAt) return false;
    if ((k.name === 'enter' || isChar(k, ' ')) && this.repeats.isRepeat(k, now)) return false;
    if (s.item && this.answering) {
      const index = bindingIndex(k, this.answerKeys);
      if (index >= 0) {
        this.submit(s.item, { choice: index }, now);
        return true;
      }
    }
    if (s.phase === 'idle') {
      const nav = navigationKey(k, this.kb.vimNav);
      if (nav.name === 'left' || nav.name === 'right') {
        this.state = setVelocityPack(s, s.pack === 'arithmetic' ? 'estimate' : 'arithmetic', now);
        this.resetInput();
        return true;
      }
    }
    if (isChar(k, 'm') && s.phase !== 'final') {
      this.state = setVelocityPack(s, s.pack === 'arithmetic' ? 'estimate' : 'arithmetic', now);
      this.resetInput();
      return true;
    }
    if (isChar(k, 'e') && s.pack === 'arithmetic') {
      this.setDirect(!this.exact);
      this.resetInput();
      return true;
    }
    if (isChar(k, ' ')) {
      if (s.phase === 'idle') this.state = startVelocityRush(s, now);
      else if (!this.exact) this.state = revealVelocityChoices(s, now);
      return true;
    }
    if (!s.item) return false;

    if (s.pack === 'estimate') {
      if (!isChar(k, '1', '2')) return false;
      this.submit(s.item, { choice: Number(k.ch) - 1 }, now);
      return true;
    }
    if (k.name === 'enter' && this.exact && /^-?\d+$/u.test(this.digits)) {
      this.submit(s.item, { exact: Number(this.digits) }, now);
      return true;
    }
    if (!this.exact && k.name !== 'char') return false;
    const before = this.digits;
    if (!lineEdit(this.field, k, next => /^-?\d{0,6}$/u.test(next))) return false;
    if (before === this.digits) return true;
    this.setDirect(true);
    if (/^-?\d+$/u.test(this.digits) && Number(this.digits) === s.item.answer) {
      this.submit(s.item, { exact: s.item.answer }, now);
    }
    return true;
  }

  body(c: Canvas, area: Rect, now: number): void {
    const s = this.state;
    const p = this.app.palette;
    const top = stageTop(c, STAGE);
    const title = { fg: p.ink, attr: BOLD };
    const note = { fg: p.body };
    const action = { fg: p.accent, attr: BOLD };
    if (s.item && s.phase !== 'done') return this.drawLedger(c, area, top, s.item, now);
    if (s.phase === 'idle') {
      const mode = s.pack === 'estimate' ? 'Estimate' : `Nº 01: ARITHMETIC · ${this.exact ? 'Direct entry' : 'Solve → Reveal'}`;
      return phiCard(c, area, [
        { text: mode, style: { fg: p.muted } },
        { text: 'Build pace, then slow down once', style: title, gap: 2 },
        { text: 'Work for 90 seconds. Finish with one untimed check.', style: note, gap: 1 },
        { text: 'Space to start', style: action, gap: 3 },
      ], top);
    }
    if (s.phase === 'beat') {
      return phiCard(c, area, [
        { text: 'One slow one · no clock', style: title },
        { text: 'Take your time and verify the answer.', style: note, gap: 1 },
        { text: 'Space to continue', style: action, gap: 3 },
      ], top);
    }
    const check = s.finalCheck;
    if (!check) return;
    phiCard(c, area, [
      { text: check.correct ? 'Final check · Correct' : 'Final check · Missed', style: title },
      { text: `You: ${check.given}  ·  Answer: ${check.answer}`, style: note, gap: 2 },
      { text: s.correction, style: note },
      { text: [this.score(), this.reveals()].filter(Boolean).join(' · '), style: { fg: p.muted }, gap: 2 },
    ], top);
  }

  private score(): string {
    const { solved, attempts } = this.state;
    return `${solved} solved · ${attempts ? `${Math.round(100 * solved / attempts)}% correct` : 'Accuracy —'}`;
  }

  private reveals(): string {
    const { beforeRevealMs: before, afterRevealMs: after } = summarizeVelocityRush(this.state).metrics;
    return before !== undefined && after !== undefined
      ? `Before ${(before / 1000).toFixed(1)}s / After ${(after / 1000).toFixed(1)}s` : '';
  }

  /** One column of figures: problem, answer and feedback all end on the same right edge. */
  private drawLedger(c: Canvas, area: Rect, stage: number, item: VelocityItem, now: number): void {
    const s = this.state;
    const p = this.app.palette;
    const largeChoices = c.width >= 64 && c.height >= 18 && item.choices.every(canRenderBrailleText);
    const choiceW = Math.max(...item.choices.map((choice) => largeChoices ? brailleTextWidth(choice) : textWidth(choice) + 4));
    const largeProblem = canRenderBrailleText(item.prompt) && brailleTextWidth(item.prompt) <= area.w - 1;
    const w = Math.min(area.w, 1 + Math.max(
      LEDGER_W, largeProblem ? brailleTextWidth(item.prompt) : 0, choiceW * item.choices.length + CHOICE_GAP * (item.choices.length - 1),
    ));
    const x = area.x + Math.floor((area.w - w) / 2);
    // The last column belongs to the typing caret, which follows the final digit.
    const right = x + w - 1;
    const flush = (row: number, text: string, style: Style): void => {
      const shown = truncate(text, w - 1);
      c.text(right - textWidth(shown), row, shown, style);
    };

    const problem = largeProblem ? [] : wrap(item.prompt, w - 1);
    const blocks = ledger(largeProblem ? BRAILLE_TEXT_HEIGHT : problem.length,
      this.exact ? BRAILLE_TEXT_HEIGHT : largeChoices ? 1 + BRAILLE_TEXT_HEIGHT : 1);
    const [labelY, problemY, ruleY, answerY, feedbackY, scoreY] = drillFlow(area, stage, blocks);

    c.text(x, labelY, s.phase === 'final' ? 'Final check · Untimed'
      : s.pack === 'estimate' ? 'Estimate' : this.exact ? 'Direct entry' : 'Solve → Reveal', { fg: p.muted });
    if (largeProblem) drawBrailleRight(c, right, problemY, item.prompt, p.ink);
    else problem.forEach((row, i) => flush(problemY + i, row, { fg: p.ink, attr: BOLD }));

    booktabsMidrule(c, x, ruleY, w, p);
    if (s.phase === 'rush') {
      const remaining = Math.max(0, 1 - (now - s.itemAtMs) / velocityItemTargetMs(s));
      c.hline(x, ruleY, Math.ceil(remaining * w), { fg: p.accent }, '━');
    }

    if (this.exact) this.drawEntry(c, x, answerY, w);
    else if (s.pack === 'estimate' || s.revealedAtMs !== null) {
      const column = Math.floor((w - 1 + CHOICE_GAP) / item.choices.length);
      item.choices.forEach((choice, i) => {
        const edge = right - (item.choices.length - 1 - i) * column;
        const label = `[${this.answerKeys[i]}]`;
        if (largeChoices) {
          c.text(edge - textWidth(label), answerY, label, { fg: p.accent, attr: BOLD });
          drawBrailleRight(c, edge, answerY + 1, choice, p.ink);
        } else {
          const start = edge - textWidth(label) - 1 - textWidth(choice);
          c.text(c.text(start, answerY, label, { fg: p.accent, attr: BOLD }) + 1, answerY, choice, { fg: p.ink, attr: BOLD });
        }
      });
    } else flush(answerY, 'Solve in your head · Space to reveal', { fg: p.body });

    if (s.grace) flush(feedbackY, 'Time up · finish this one', { fg: p.accent, attr: BOLD });
    else if (s.correction) {
      const fresh = now - this.answerAt < 900;
      flush(feedbackY, `${this.correct ? 'Correct' : 'Miss'} · ${s.correction}`, { fg: !fresh ? p.muted : this.correct ? p.good : p.danger });
    }

    const end = c.text(x, scoreY, this.score(), { fg: p.muted });
    const trace = s.trace.slice(-Math.max(0, right - end - 12));
    if (trace.length) {
      const max = Math.max(30, ...trace.map(({ pace }) => pace));
      const spark = trace.map(({ pace }) => PACE_LEVELS[Math.round(pace / max * (PACE_LEVELS.length - 1))]).join('');
      const label = `${trace.at(-1)!.pace}/min  `;
      const at = right - textWidth(label + spark);
      c.text(c.text(at, scoreY, label, { fg: p.muted }), scoreY, spark, { fg: p.accent });
    } else if (s.phase === 'rush') flush(scoreY, `Pace after ${VELOCITY_WINDOW_MS / 1_000}s`, { fg: p.dim });
    if (scoreY + 1 < area.y + area.h) flush(scoreY + 1, this.reveals(), { fg: p.dim });
  }

  /** Recessed tray; typed digits grow leftward from the ledger's right edge. */
  private drawEntry(c: Canvas, x: number, y: number, w: number): void {
    const p = this.app.palette;
    const right = x + w - 1;
    c.fill(x, y, w, BRAILLE_TEXT_HEIGHT, ' ', { bg: p.surface2 });
    const prompt = c.text(x + 1, y + 1, '›', { fg: p.accent, attr: BOLD }) + 1;
    drawBrailleRight(c, right, y, this.digits, p.ink);
    // A plain-text copy keeps the entry readable for terminal readers and selection.
    const start = right - brailleTextWidth(this.digits);
    c.text(prompt, y + 1, truncate(this.digits || 'type the answer', Math.max(0, start - prompt - 1)), { fg: p.muted });
    const after = this.digits.slice(this.field.cursor);
    c.fill(right - (after ? brailleTextWidth(after) + 1 : 0), y, 1, BRAILLE_TEXT_HEIGHT, '┃', { fg: p.accent });
  }
}
