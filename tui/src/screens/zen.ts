import type { PlateSim } from '../braillePlate.ts';
import { resolveKeybindings } from '../core.ts';
import type { Canvas } from '../ansi.ts';
import type { App, Screen } from '../app.ts';
import { navigationKey, type Key } from '../input.ts';
import { PLATE_STYLE_LABELS } from '../plateGlyphs.ts';
import { folioBounds, folioFooter, type Hint } from '../ui.ts';
import { shellHeader } from './history.ts';

const HINTS: Hint[] = [
  ['0-4', 'presets'], ['G', 'glyphs'], ['S', 'scatter'], ['←→', 'n diameters'], ['↑↓', 'm rings'], ['[ ]', 'cycle'],
];

/** Plate-only mode: the whole terminal becomes the forged-steel disc. */
export class ZenScreen implements Screen {
  private readonly app: App;
  private readonly plate: PlateSim;
  private readonly returnTo?: Screen;
  private chrome = true;

  constructor(app: App, plate?: PlateSim, returnTo?: Screen) {
    this.app = app;
    this.plate = plate ?? app.plate;
    this.returnTo = returnTo;
  }

  onQuit(): void {
    this.returnTo?.onQuit?.();
  }

  private back(): void {
    if (this.returnTo) this.app.show(this.returnTo);
    else this.app.openLauncher();
  }

  nextFrame(): number | null {
    return null;
  }

  key(k: Key): void {
    k = navigationKey(k, resolveKeybindings(this.app.prefs).vimNav);
    const plate = this.plate;
    switch (k.name) {
      case 'escape': return this.back();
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
      case 'q': return this.back();
      case 's': return plate.scatter();
      case 'k':
      case ' ': return plate.kick();
      case 'g': return this.app.cyclePlateStyle();
      case '[': return plate.cycle(-1);
      case ']': return plate.cycle(1);
      case 'h': this.chrome = !this.chrome; return;
      default:
    }
  }

  render(c: Canvas): void {
    const p = this.app.palette;
    const plate = this.plate;
    if (!this.chrome) {
      this.app.drawPlate(c, 0, 0, c.width, c.height, plate);
      return;
    }
    const { x, w } = folioBounds(c.width, 104);
    const { vimNav } = resolveKeybindings(this.app.prefs);
    const nav: Hint[] = [
      ...HINTS, [vimNav ? '⇧K' : 'K', 'kick'], ['T', 'theme'], ['Z', 'back'], [vimNav ? '⇧H' : 'H', 'hide keys'],
    ];
    const style = PLATE_STYLE_LABELS[this.app.plateStyle];
    shellHeader(c, p, x, w, this.app.version, w >= 90
      ? `${plate.describe()} · ${style} · ${plate.settled ? 'settled' : 'settling'}`
      : `${plate.describeCompact()} · ${style}  ${plate.settled ? '●' : '◌'}`);
    const bottom = folioFooter(c, p, x, w, nav);
    this.app.drawPlate(c, 2, 2, c.width - 4, bottom - 2, plate);
  }
}
