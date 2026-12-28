import { BOLD, type Canvas, textWidth, truncate } from '../ansi.ts';
import type { App, Screen } from '../app.ts';
import { DRILLS, type DrillId, type DrillSummary } from '../core.ts';
import { isChar, isCtrl, isPrintable, type Key } from '../input.ts';
import { hintRows, hints, type Hint, type Rect } from '../ui.ts';

const ESC_CONFIRM_MS = 2_500;

// Raw terminals have no key-up event. Require a quiet gap long enough to cover
// the first delayed repeat, not only the rapid repeats that follow it.
const KEY_RELEASE_MS = 750;

/** Raw terminals have no key-up event. Treat rapid runs of the same key as repeats. */
export class RepeatFilter {
  private last = '';
  private at = -Infinity;

  isRepeat(k: Key, now: number): boolean {
    const id = `${k.name}:${k.ch.toLowerCase()}`;
    const repeat = id === this.last && now - this.at < 120;
    this.last = id;
    this.at = now;
    return repeat;
  }
}

/**
 * Shared drill chrome. Every drill gets the same navigation contract:
 *   Tab     next (saves the effort so far, marked partial if unfinished)
 *   Ctrl+F  move right while editing, otherwise save and skip the remaining drills
 *   Enter   continue, once the drill has finished
 *   Esc×2   leave the run without saving
 */
export abstract class DrillScreen implements Screen {
  abstract readonly drillId: DrillId;
  readonly textInput: boolean = false;
  protected readonly app: App;
  protected readonly mountedAt: number;
  private escArmedAt: number | null = null;
  private lastSpaceAt = -Infinity;
  private lastEnterAt = -Infinity;
  private continuedWithSpace = false;

  constructor(app: App, now: number) {
    this.app = app;
    this.mountedAt = now;
  }

  /** True once the engine reports the drill complete. */
  abstract finished(): boolean;
  /** Summary built with the core summarize function; earlyExit = !finished(). */
  abstract summary(now: number): DrillSummary;

  protected completionLabel(now: number): string {
    return this.summary(now).metricLabel;
  }

  abstract body(c: Canvas, area: Rect, now: number): void;
  /** Returns true when the key was consumed. */
  abstract handle(k: Key, now: number): boolean;
  abstract frameDelay(now: number): number | null;
  abstract keyHints(): Hint[];
  protected get editing(): boolean { return this.textInput && !this.finished() && !this.isInterlude; }
  protected get isInterlude(): boolean { return false; }
  protected continueInterlude(_now: number): void {}
  /** Advance engine clocks to `now`; called before every key and frame. */
  update(_now: number): void {}
  /** Right side of the header, typically a countdown. */
  status(_now: number): string {
    return '';
  }

  protected elapsedSec(now: number): number {
    return Math.round((now - this.mountedAt) / 1000);
  }

  nextFrame(now: number): number | null {
    const own = this.finished() || this.isInterlude ? null : this.frameDelay(now);
    const escRemaining = this.escArmedAt === null ? 0 : this.escArmedAt + ESC_CONFIRM_MS - now;
    const esc = escRemaining > 0 ? escRemaining : null;
    if (own === null) return esc;
    return esc === null ? own : Math.min(own, esc);
  }

  key(k: Key, now: number): void {
    if (k.name === 'escape') {
      if (this.escArmedAt !== null && now - this.escArmedAt < ESC_CONFIRM_MS) return this.app.abandonRun();
      this.escArmedAt = now;
      return;
    }
    this.escArmedAt = null;
    const wasFinished = this.finished();
    this.update(now);
    if (k.name === 'tab') return this.app.completeDrill(this.summary(now));
    if (isCtrl(k, 'f') && !this.editing) return this.app.finishEarly(this.summary(now));
    if (k.name === 'enter') {
      const held = now - this.lastEnterAt < KEY_RELEASE_MS;
      this.lastEnterAt = now;
      // An Enter that lands as the drill expires is not an Enter on the result.
      if (this.finished()) {
        if (wasFinished && !held) this.app.completeDrill(this.summary(now));
        return;
      }
    }
    if (isChar(k, ' ')) {
      const held = now - this.lastSpaceAt < KEY_RELEASE_MS;
      this.lastSpaceAt = now;
      if (held && (this.isInterlude || this.continuedWithSpace)) return;
      this.continuedWithSpace = this.isInterlude;
      if (this.isInterlude) return this.continueInterlude(now);
    }
    if (this.isInterlude) return;
    if (this.handle(k, now) && !isChar(k, ' ')) {
      // A different key that opened the card cannot carry a Space into it.
      if (this.isInterlude) this.lastSpaceAt = -Infinity;
      // After the user starts typing, a Space belongs to their entry again.
      if (this.textInput && isPrintable(k)) this.continuedWithSpace = false;
    }
  }

  render(c: Canvas, now: number): void {
    this.update(now);
    const p = this.app.palette;
    const [step, total] = this.app.drillPosition();
    const title = `${total > 1 ? `Step ${step} of ${total} · ` : ''}${DRILLS[this.drillId].name}`;
    // Header
    c.text(2, 0, '◖', { fg: p.accent });
    c.text(4, 0, title, { fg: p.ink, attr: BOLD });
    const right = this.isInterlude ? '' : this.status(now);
    if (right) c.text(c.width - 2 - [...right].length, 0, right, { fg: p.accent, attr: BOLD });
    c.hline(0, 1, c.width, { fg: p.line });

    const done = this.finished();
    const nav: Hint[] = done
      ? [['Enter', 'continue'], ['Ctrl+F', "I'm ready"], ['Esc Esc', 'leave']]
      : [...(this.isInterlude ? [['Space', 'continue']] as Hint[] : this.keyHints()),
        ['Tab', 'next'], ['Ctrl+F', this.editing ? 'right' : "I'm ready"], ['Esc Esc', 'leave']];
    const width = c.width - 4;
    const rows = hintRows(width, nav);
    hints(c, { x: 2, y: 2, w: width, h: rows }, nav, p);
    const bodyY = 3 + rows;
    const messageY = c.height - 2;
    const area: Rect = { x: 2, y: bodyY, w: width, h: messageY - bodyY };
    this.body(c, area, now);

    if (this.escArmedAt !== null && now - this.escArmedAt < ESC_CONFIRM_MS) {
      const msg = ' Press Esc again to leave without saving ';
      c.center(0, c.width, messageY, msg, { fg: p.onAccent, bg: p.danger, attr: BOLD });
    } else if (done) {
      const prefix = ' Done · ';
      const suffix = ' · Enter to continue ';
      const metric = truncate(this.completionLabel(now), c.width - textWidth(prefix + suffix));
      const msg = prefix + metric + suffix;
      c.center(0, c.width, messageY, msg, { fg: p.onAccent, bg: p.accent, attr: BOLD });
    }
  }
}
