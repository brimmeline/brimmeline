import { BOLD, type Canvas } from '../ansi.ts';
import type { App, Screen } from '../app.ts';
import { describeRunPlan, resolveKeybindings } from '../core.ts';
import { isChar, navigationKey, type Key } from '../input.ts';
import { folioBounds, folioFooter, keycap, phiFlow, phiOffset } from '../ui.ts';
import { shellHeader } from './history.ts';

export const READINESS_LABELS = ['Foggy', 'Slow', 'Steady', 'Clear', 'Sharp'] as const;

/** Draw a 1–5 readiness scale centred on row y. */
export function readinessScale(c: Canvas, app: App, y: number, selected: number | null): void {
  const p = app.palette;
  const itemW = 12;
  let x = Math.floor((c.width - itemW * 5) / 2);
  READINESS_LABELS.forEach((label, i) => {
    const active = selected === i + 1;
    keycap(c, x + 4, y, String(i + 1), p, active);
    c.center(x, itemW, y + 1, label, { fg: active ? p.accent : p.muted, attr: active ? BOLD : 0 });
    x += itemW;
  });
}

/** Asked once at the start of a measured run (readinessBefore). */
export class ReadinessScreen implements Screen {
  private readonly app: App;
  private selected: number | null = null;

  constructor(app: App) {
    this.app = app;
  }

  nextFrame(): number | null {
    return null;
  }

  key(k: Key): void {
    k = navigationKey(k, resolveKeybindings(this.app.prefs).vimNav);
    if (k.name === 'escape') return this.app.abandonRun();
    if (k.name === 'left') {
      this.selected = this.selected === null ? 3 : Math.max(1, this.selected - 1);
      return;
    }
    if (k.name === 'right') {
      this.selected = this.selected === null ? 3 : Math.min(5, this.selected + 1);
      return;
    }
    if (k.name === 'enter' || isChar(k, ' ')) return this.app.setReadinessBefore(this.selected);
    if (isChar(k, '1', '2', '3', '4', '5')) this.app.setReadinessBefore(Number(k.ch));
  }

  render(c: Canvas): void {
    const p = this.app.palette;
    const run = this.app.run;
    const { x, w } = folioBounds(c.width);
    shellHeader(c, p, x, w, this.app.version, run ? describeRunPlan(run.routineId, run.plannedDrills) : 'Before you start');
    const top = folioFooter(c, p, x, w, [['1-5 / ←→', 'rate'], ['Enter', this.selected ? 'confirm' : 'skip'], ['Esc', 'leave']]);
    const { ys: [promptY, noteY, scaleY], h } = phiFlow(top - 3, [{ h: 1 }, { h: 1 }, { h: 2, gap: 3 }]);
    const y = 3 + phiOffset(top - 3, h);
    c.center(0, c.width, y + promptY, 'How ready do you feel right now?', { fg: p.ink, attr: BOLD });
    c.center(0, c.width, y + noteY, 'Saved so you can compare how you feel afterward.', { fg: p.muted });
    readinessScale(c, this.app, y + scaleY, this.selected);
  }
}
