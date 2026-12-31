import { BOLD, type Canvas, wrap } from '../ansi.ts';
import type { App } from '../app.ts';
import {
  acknowledgeIgnition, createIgnitionState, ignitionMeanDriftMs, ignitionPrepCount, ignitionTotalMs,
  resolveKeybindings, setIgnitionMode, summarizeIgnition, tapIgnition, tickIgnition, toggleIgnition, viewIgnition, type DrillSummary,
} from '../core.ts';
import { isChar, navigationKey, type Key } from '../input.ts';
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
    return this.state.acknowledged ? clock(ignitionTotalMs(false, this.state.mode) - this.state.elapsedMs) : '';
  }

  keyHints(): Hint[] {
    if (!this.state.acknowledged) return [['1/2', 'energize/settle'], ['Space', 'begin seated']];
    if (this.state.running) {
      const phase = viewIgnition(this.state).phase;
      const breathing = phase === 'set-1' || phase === 'set-2' || phase === 'settle';
      return breathing ? [['Space', 'tap inhale (optional)'], ['P', 'pause']] : [['P', 'pause']];
    }
    return [['Space', 'resume']];
  }

  handle(k: Key): boolean {
    if (!this.state.acknowledged) {
      if (isChar(k, '1', '2')) {
        this.state = setIgnitionMode(this.state, k.ch === '1' ? 'energize' : 'settle');
        return true;
      }
      const nav = navigationKey(k, resolveKeybindings(this.app.prefs).vimNav);
      if (nav.name === 'left' || nav.name === 'right' || nav.name === 'up' || nav.name === 'down') {
        this.state = setIgnitionMode(this.state, this.state.mode === 'energize' ? 'settle' : 'energize');
        return true;
      }
    }
    if (isChar(k, ' ')) {
      if (!this.state.acknowledged) this.state = acknowledgeIgnition(this.state);
      else if (!this.state.running) this.state = toggleIgnition(this.state);
      else this.state = tapIgnition(this.state);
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
    const width = Math.min(area.w, 56);
    const x = area.x + Math.floor((area.w - width) / 2);
    const y = area.y + Math.max(1, Math.floor((area.h - 10) / 2));
    const heading = (row: number, text: string) => c.center(x, width, row, text, { fg: p.ink, attr: BOLD });
    const copy = (row: number, text: string) => {
      wrap(text, width).forEach((line, i) => c.center(x, width, row + i, line, { fg: p.body }));
    };

    if (!s.acknowledged) {
      const topY = area.y + Math.max(0, Math.floor((area.h - 11) / 2));
      heading(topY, 'BREATH');
      const modes = s.mode === 'energize' ? '[1 Energize]   2 Settle ' : ' 1 Energize   [2 Settle]';
      c.center(x, width, topY + 2, modes, { fg: p.accent, attr: BOLD });
      const desc = s.mode === 'settle'
        ? 'Six slow sighs: breathe in twice, then exhale slowly. Sit upright. Never hold your breath. Stop if lightheaded.'
        : 'Two sets of brisk nasal inhales, then three 5 s palm presses. Sit upright. Never hold your breath. Stop if lightheaded. Skip brisk breaths if pregnant, epileptic, or managing a cardiovascular condition.';
      const lines = wrap(desc, width);
      lines.forEach((line, i) => c.center(x, width, topY + 4 + i, line, { fg: p.body }));
      c.center(x, width, Math.min(area.y + area.h - 1, topY + 5 + lines.length), 'Space to begin seated', { fg: p.accent });
      return;
    }
    if (s.finished) {
      heading(y + 2, s.mode === 'settle' ? 'Quiet and steady.' : 'Sit tall. Eyes up.');
      c.center(x, width, y + 4, this.summary().metricLabel, { fg: p.body });
      return;
    }
    if (!s.running) {
      heading(y + 2, 'Paused');
      copy(y + 4, 'Breathe normally.');
      return;
    }

    const view = viewIgnition(s);
    const brisk = view.phase === 'set-1' || view.phase === 'set-2';
    const settling = view.phase === 'settle';
    const caption = brisk ? `Set ${view.phase === 'set-1' ? 1 : 2} · Breath ${view.index + 1}/${view.count}${!view.guided ? ' · carry' : ''}`
      : settling ? `Sigh ${view.index + 1}/${view.count}${!view.guided ? ' · carry' : ''}`
      : view.phase === 'press' ? `Press ${view.index + 1}/${view.count}`
      : view.phase === 'prep' ? 'Prepare to press' : 'Reset breath';
    const [cue, instruction] = !view.guided
      ? ['Keep the rhythm', 'Guide faded — keep the same rhythm on your own (Space optionally taps inhales).']
      : {
          inhale: settling ? ['Inhale through nose', 'Fill most of your lungs smoothly.'] : brisk ? ['Inhale', 'Take a small, brisk breath through the nose.'] : ['Breathe in', 'Take one easy breath at a normal depth.'],
          'inhale-2': ['One more small sniff', 'Take a brief second breath in at the top.'],
          release: settling ? ['Long slow exhale', 'Let the breath out slow and quiet.'] : ['Let the breath out', 'Let it out gently.'],
          rest: ['Relax', 'Pause naturally before the next inhale.'],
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
    if (view.guided) c.hline(start, y + 7, Math.round(meterWidth * view.level), { fg: p.accent });
    const drift = ignitionMeanDriftMs(s);
    if (view.guided && s.taps > 0 && drift !== null) {
      c.center(x, width, y + 9, `Average timing gap: ${drift} ms`, { fg: p.muted });
    }
  }
}
