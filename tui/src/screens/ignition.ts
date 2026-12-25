import { BOLD, type Canvas, wrap } from '../ansi.ts';
import type { App } from '../app.ts';
import {
  acknowledgeIgnition, createIgnitionState, ignitionPrepCount, ignitionTotalMs,
  summarizeIgnition, tickIgnition, toggleIgnition, viewIgnition, type DrillSummary,
} from '../core.ts';
import { isChar, type Key } from '../input.ts';
import { clock, type Hint, type Rect } from '../ui.ts';
import { DrillScreen } from './drillBase.ts';

export class IgnitionDrill extends DrillScreen {
  readonly drillId = 'ignition' as const;
  private state = createIgnitionState();
  private lastTick: number;

  constructor(app: App, now: number) {
    super(app, now);
    this.lastTick = now;
  }

  finished(): boolean { return this.state.finished; }

  summary(): DrillSummary {
    return summarizeIgnition(this.state, Math.round(this.state.elapsedMs / 1_000), !this.finished());
  }

  update(now: number): void {
    this.state = tickIgnition(this.state, now - this.lastTick);
    this.lastTick = now;
  }

  frameDelay(): number | null { return this.state.running ? 50 : null; }

  status(): string {
    return this.state.acknowledged ? clock(ignitionTotalMs(false) - this.state.elapsedMs) : '';
  }

  keyHints(): Hint[] {
    if (this.state.running) return [['P', 'pause']];
    return [['Space', this.state.acknowledged ? 'resume' : 'begin seated']];
  }

  handle(k: Key): boolean {
    // Separate start and pause so holding either key can't toggle the exercise repeatedly.
    if (isChar(k, ' ')) {
      if (!this.state.acknowledged) this.state = acknowledgeIgnition(this.state);
      else if (!this.state.running) this.state = toggleIgnition(this.state);
      return true;
    }
    if (isChar(k, 'p') && this.state.running) {
      this.state = toggleIgnition(this.state);
      return true;
    }
    return false;
  }

  body(c: Canvas, area: Rect): void {
    const p = this.app.palette;
    const s = this.state;
    const width = Math.min(area.w, 54);
    const x = area.x + Math.floor((area.w - width) / 2);
    const y = area.y + Math.max(1, Math.floor((area.h - 9) / 2));
    const heading = (row: number, text: string) => c.center(x, width, row, text, { fg: p.ink, attr: BOLD });
    const copy = (row: number, text: string) => {
      wrap(text, width).forEach((line, i) => c.center(x, width, row + i, line, { fg: p.body }));
    };

    if (!s.acknowledged) {
      heading(y, 'Before you begin');
      copy(y + 2, 'Seated upright only. Zero breath holds. Stop immediately if lightheaded.');
      copy(y + 5, 'Skip if pregnant, epileptic, or managing a cardiovascular condition.');
      return;
    }
    if (s.finished) {
      heading(y + 2, 'Sit tall. Eyes up.');
      return;
    }
    if (!s.running) {
      heading(y + 2, 'Paused');
      copy(y + 4, 'Breathe normally.');
      return;
    }

    const view = viewIgnition(s);
    const brisk = view.phase === 'set-1' || view.phase === 'set-2';
    const caption = brisk ? `Set ${view.phase === 'set-1' ? 1 : 2} · Breath ${view.index + 1}/${view.count}`
      : view.phase === 'press' ? `Press ${view.index + 1}/${view.count}`
      : view.phase === 'prep' ? 'Prepare to press' : 'Reset breath';
    const [cue, instruction] = {
      inhale: brisk ? ['Inhale', 'Take a small, brisk breath through the nose.'] : ['Breathe in', 'Take one easy breath at a normal depth.'],
      release: ['Let the breath out', 'Let it out gently.'],
      prepare: [`Palms together · press in ${ignitionPrepCount(view)}`, 'Bring your palms to chest height. Keep breathing.'],
      squeeze: ['Press palms', 'Press palms together or clench both fists. Keep breathing.'],
      'let-go': ['Release hands', 'Soften your hands. Keep breathing normally.'],
    }[view.stage];
    c.center(x, width, y, caption, { fg: p.muted });
    heading(y + 2, cue);
    copy(y + 4, instruction);
    if (view.stage === 'prepare') return;

    const meterWidth = 30;
    const start = x + Math.floor((width - meterWidth) / 2);
    c.hline(start, y + 7, meterWidth, { fg: p.line });
    c.hline(start, y + 7, Math.round(meterWidth * view.level), { fg: p.accent });
  }
}
