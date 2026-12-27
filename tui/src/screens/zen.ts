import { resolveKeybindings } from '../core.ts';
import { BOLD, type Canvas } from '../ansi.ts';
import type { App, Screen } from '../app.ts';
import { navigationKey, type Key } from '../input.ts';
import { hintRows, hints, type Hint } from '../ui.ts';

const HINTS: Hint[] = [
  ['0-4', 'presets'], ['S', 'scatter'], ['←→', 'n diameters'], ['↑↓', 'm rings'], ['[ ]', 'cycle'],
];

/** Plate-only mode: the whole terminal becomes the forged-steel disc. */
export class ZenScreen implements Screen {
  private readonly app: App;
  private chrome = true;

  constructor(app: App) {
    this.app = app;
  }

  nextFrame(): number | null {
    return null;
  }

  key(k: Key): void {
    k = navigationKey(k, resolveKeybindings(this.app.prefs).vimNav);
    const plate = this.app.plate;
    switch (k.name) {
      case 'escape': return this.app.openLauncher();
      case 'home': return plate.setPreset(0);
      case 'end': return plate.setPreset(4);
      case 'left': return plate.stepN(-1);
      case 'right': return plate.stepN(1);
      case 'up': return plate.stepM(1);
      case 'down': return plate.stepM(-1);
      case 'enter': return plate.kick();
      default:
    }
    if (k.name !== 'char' || k.ctrl || k.alt) return;
    const ch = k.ch.toLowerCase();
    if (/^[0-4]$/u.test(ch)) return plate.setPreset(Number(ch));
    switch (ch) {
      case 'z':
      case 'q': return this.app.openLauncher();
      case 's': return plate.scatter();
      case 'k':
      case ' ': return plate.kick();
      case '[': return plate.cycle(-1);
      case ']': return plate.cycle(1);
      case 'h': this.chrome = !this.chrome; return;
      default:
    }
  }

  render(c: Canvas): void {
    const p = this.app.palette;
    const plate = this.app.plate;
    if (!this.chrome) {
      this.app.drawPlate(c, 0, 0, c.width, c.height);
      return;
    }
    const width = c.width - 4;
    const { vimNav } = resolveKeybindings(this.app.prefs);
    const nav: Hint[] = [
      ...HINTS, [vimNav ? '⇧K' : 'K', 'kick'], ['T', 'theme'], ['Z', 'back'], [vimNav ? '⇧H' : 'H', 'hide keys'],
    ];
    const rows = hintRows(width, nav);
    hints(c, { x: 2, y: 1, w: width, h: rows }, nav, p);
    this.app.drawPlate(c, 2, rows + 2, width, c.height - rows - 3);
    c.text(2, 0, plate.describe(), { fg: p.muted });
    const status = plate.settled ? 'settled · sleeping' : 'settling';
    c.text(c.width - 2 - status.length, 0, status, { fg: plate.settled ? p.dim : p.accent, attr: plate.settled ? 0 : BOLD });
  }
}
