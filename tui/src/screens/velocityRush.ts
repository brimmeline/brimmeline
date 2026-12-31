import { line, lineEdit } from '../lineEdit.ts';
import { BOLD, type Canvas, padEnd, textWidth, truncate, wrap } from '../ansi.ts';
import type { App } from '../app.ts';
import {
  resolveKeybindings,
  answerVelocityRush, createVelocityRushState, revealVelocityChoices, setVelocityPack, startVelocityFinal, startVelocityRush,
  summarizeVelocityRush, tickVelocityRush, velocityItemTargetMs, VELOCITY_GRACE_MS, VELOCITY_RUSH_MS, VELOCITY_WINDOW_MS,
  type DrillSummary, type VelocityItem,
} from '../core.ts';
import { bindingIndex, isChar, navigationKey, type Key } from '../input.ts';
import { clock, type Hint, keycap, type Rect } from '../ui.ts';
import { DrillScreen, RepeatFilter } from './drillBase.ts';

const PACE_LEVELS = '▁▂▃▄▅▆▇█';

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
    const w = Math.min(area.w, 56);
    const x = area.x + Math.floor((area.w - w) / 2);
    const y = area.y + Math.max(0, Math.floor((area.h - 12) / 2));
    const title = (row: number, text: string) => c.center(x, w, row, text, { fg: p.ink, attr: BOLD });
    const note = (row: number, text: string) => c.center(x, w, row, text, { fg: p.body });
    const mode = s.pack === 'estimate' ? 'Estimate' : this.exact ? 'Nº 01: ARITHMETIC · Direct entry' : 'Nº 01: ARITHMETIC · Solve → Reveal';
    if (s.phase === 'idle') {
      note(y + 1, mode);
      title(y + 3, 'Build pace, then slow down once');
      note(y + 5, 'Work for 90 seconds. Finish with one untimed check.');
      note(y + 7, 'Space to start');
      return;
    }
    if (s.phase === 'beat') {
      title(y + 3, 'One slow one · no clock');
      note(y + 5, 'Take your time and verify the answer.');
      note(y + 7, 'Space to continue');
      return;
    }
    if (s.phase === 'done') {
      const check = s.finalCheck!;
      title(y + 2, check.correct ? 'Final check · Correct' : 'Final check · Missed');
      note(y + 4, `You: ${check.given}  ·  Answer: ${check.answer}`);
      wrap(s.correction, w).forEach((line, i) => note(y + 6 + i, line));
    } else if (s.item) {
      note(y, s.phase === 'final' ? 'Final check · Untimed' : mode);
      wrap(s.item.prompt, w).forEach((line, i) => title(y + 2 + i, line));
      if (s.phase === 'rush') {
        const timerW = 32;
        const timerX = x + Math.floor((w - timerW) / 2);
        const remaining = Math.max(0, 1 - (now - s.itemAtMs) / velocityItemTargetMs(s));
        c.hline(timerX, y + 4, timerW, { fg: p.line });
        c.hline(timerX, y + 4, Math.ceil(remaining * timerW), { fg: p.accent });
      }
      if (this.exact) {
        const answer = padEnd(this.digits || '?', 7);
        c.text(x + Math.floor((w - 7) / 2), y + 6, answer, { fg: this.digits ? p.ink : p.muted, bg: p.surface2, attr: BOLD });
        c.set(x + Math.floor((w - 7) / 2) + this.field.cursor, y + 6,
          this.field.chars[this.field.cursor] ?? (this.digits ? ' ' : '?'), { fg: p.onAccent, bg: p.accent });
      } else if (s.pack === 'estimate' || s.revealedAtMs !== null) {
        const keys = this.answerKeys;
        const choiceW = s.pack === 'estimate' ? 16 : 10;
        const start = x + Math.floor((w - choiceW * keys.length) / 2);
        s.item.choices.forEach((choice, i) => {
          const end = keycap(c, start + i * choiceW, y + 6, keys[i], p);
          c.text(end + 1, y + 6, choice, { fg: p.ink, attr: BOLD });
        });
      } else note(y + 6, 'Solve in your head · Space to reveal');
      if (s.grace) {
        c.center(x, w, y + 8, 'Time up · finish this one', { fg: p.accent });
      } else if (s.correction) {
        const text = `${this.correct ? 'Correct' : 'Miss'} · ${s.correction}`;
        c.center(x, w, y + 8, truncate(text, w), { fg: now - this.answerAt < 900 ? this.correct ? p.good : p.danger : p.muted });
      }
    }
    const rate = s.attempts ? `${Math.round(100 * s.solved / s.attempts)}% correct` : 'Accuracy —';
    const summary = summarizeVelocityRush(s);
    const split = summary.metrics.beforeRevealMs !== undefined && summary.metrics.afterRevealMs !== undefined
      ? ` · Before ${(summary.metrics.beforeRevealMs / 1000).toFixed(1)}s / After ${(summary.metrics.afterRevealMs / 1000).toFixed(1)}s`
      : '';
    note(y + 10, `${s.solved} solved · ${rate}${split}`);
    const trace = s.trace.slice(-20);
    if (trace.length) {
      const max = Math.max(30, ...trace.map(({ pace }) => pace));
      const spark = trace.map(({ pace }) => PACE_LEVELS[Math.round(pace / max * (PACE_LEVELS.length - 1))]).join('');
      const label = `${VELOCITY_WINDOW_MS / 1_000}s pace · ${trace.at(-1)!.pace}/min  `;
      const left = x + Math.floor((w - textWidth(label + spark)) / 2);
      c.text(c.text(left, y + 11, label, { fg: p.muted }), y + 11, spark, { fg: p.accent });
    } else if (s.phase === 'rush') note(y + 11, `Pace appears after ${VELOCITY_WINDOW_MS / 1_000} seconds`);
  }
}
