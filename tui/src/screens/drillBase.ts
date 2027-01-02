import { BOLD, type Canvas, textWidth, truncate } from '../ansi.ts';
import type { App, Screen } from '../app.ts';
import { PlateSim } from '../braillePlate.ts';
import { DRILLS, type DrillId, type DrillSummary } from '../core.ts';
import { isChar, isCtrl, isPrintable, type Key } from '../input.ts';
import { drawPlateCrop, ladderModeForCount } from '../plateGlyphs.ts';
import { folioBounds, folioFooter, folioHeader, type FlowBlock, type Hint, phiFlow, phiOffset, type Rect } from '../ui.ts';

// The shared shell normally omits the version below 62 columns.
export function drillHeader(c: Canvas, app: App, x: number, w: number, right: string, fraction?: number, pips = ''): void {
  const version = app.version ? ' v' + app.version : '';
  const brandWidth = textWidth('BRIMMELINE');
  const room = w - brandWidth - textWidth(version) - 2;
  const steps = textWidth(pips + right) <= room ? pips : pips.trimEnd().replaceAll(' ', '') + (pips ? ' ' : '');
  const available = room - textWidth(steps);
  if (textWidth(right) > available) {
    right = right.replace(/(Triad|Argument|Finish in|Total) /, '');
  }
  folioHeader(c, app.palette, x, w, app.version, truncate(steps + right, room), fraction);
  if (w < 62) c.text(x + brandWidth, 0, version, { fg: app.palette.dim });
}

/** First body row: one blank row under the rule on short terminals, two from 24 rows up. */
const bodyTop = (height: number): number => height < 24 ? 3 : 4;

/**
 * Golden-ratio offset for a drill whose main layout is `h` rows tall. It depends only on
 * the terminal height, so the first line keeps its row through every stage of a drill.
 */
export function drillTop(c: Canvas, h: number): number {
  return phiOffset(stageRoom(c), h);
}

/** Body rows left beneath the header once a two-row footer is reserved. */
export const stageRoom = (c: Canvas): number => c.height - bodyTop(c.height) - 4;

/** `drillTop` for a main layout given as flow blocks. It stays at the top until the layout fits with every gap open. */
export function stageTop(c: Canvas, stage: readonly FlowBlock[]): number {
  const snug = stage.reduce((sum, { h, gap = 0 }) => sum + h + [0, 1, 1, 2][gap], 0);
  return drillTop(c, Math.max(snug, phiFlow(stageRoom(c), stage).h));
}

/** Canvas row of each block, starting `top` rows into the area or higher when it would not fit. */
export function drillFlow(area: Rect, top: number, blocks: readonly FlowBlock[]): number[] {
  const { ys, h } = phiFlow(area.h, blocks);
  const y = area.y + Math.max(0, Math.min(top, area.h - h));
  return ys.map((at) => y + at);
}

const ESC_CONFIRM_MS = 2_500;

// The Climb: a strip above the Done banner, shown only if the result card keeps its room.
const CLIMB_ROWS = 3;
const CLIMB_COLS = 56;
const CLIMB_MIN_BODY_ROWS = 12;
const CLIMB_SETTLE_MS = 1_600;
const CLIMB_FRAME_MS = 16;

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
  private climb: { sim: PlateSim; at: number } | null = null;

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

  protected progressFraction(_now: number): number | undefined { return undefined; }

  protected elapsedSec(now: number): number {
    return Math.round((now - this.mountedAt) / 1000);
  }

  nextFrame(now: number): number | null {
    const own = this.finished() || this.isInterlude ? null : this.frameDelay(now);
    const escRemaining = this.escArmedAt === null ? 0 : this.escArmedAt + ESC_CONFIRM_MS - now;
    const esc = escRemaining > 0 ? escRemaining : null;
    const climb = this.climb && !this.climb.sim.settled ? CLIMB_FRAME_MS : null;
    const due = [own, esc, climb].filter((ms) => ms !== null);
    return due.length ? Math.min(...due) : null;
  }

  /** Completed drill count including the one just finished (agrees with Finish even after skips). */
  private climbRung(): number {
    const completed = this.app.run?.drillSummaries.filter((d) => !d.earlyExit).length ?? 0;
    return completed + 1;
  }

  /** Steps of a routine climb the ladder; stay still when a reaction check comes next. */
  private climbs(rung: number, total: number): boolean {
    const run = this.app.run;
    return total > 1 && ladderModeForCount(rung) !== null
      && !run?.stages[run.index + 1]?.kind.startsWith('probe');
  }

  /** Sand resting on rung `step - 1` (loose before the first), newly driven at rung `step`. */
  private startClimb(step: number, now: number): { sim: PlateSim; at: number } {
    const sim = new PlateSim({ seed: step, settleMs: CLIMB_SETTLE_MS });
    const from = ladderModeForCount(step - 1);
    const to = ladderModeForCount(step)!;
    if (from) {
      sim.setPair(from[0], from[1]);
      sim.settleNow();
    }
    // Past the top rung there is nowhere to climb: the plate just rests there.
    if (from !== to) sim.setPair(to[0], to[1]);
    return { sim, at: now };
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
    const pips = total > 1
      ? `${Array.from({ length: total }, (_, i) => (i + 1 < step ? '●' : i + 1 === step ? '◉' : '○')).join(' ')}  `
      : '';
    const { x, w } = folioBounds(c.width, 84);
    const status = this.isInterlude ? '' : this.status(now);
    const title = DRILLS[this.drillId].name + (status ? '  ' + status : '');
    drillHeader(c, this.app, x, w, title, this.progressFraction(now), pips);

    const done = this.finished();
    const nav: Hint[] = done
      ? [['Enter', 'continue'], ['Esc Esc', 'leave']]
      : [...(this.isInterlude ? [['Space', 'continue']] as Hint[] : this.keyHints()),
        ['Tab', 'skip'], ['Ctrl+F', this.editing ? 'right' : 'finish'], ['Esc Esc', 'leave']];
    const messageY = folioFooter(c, p, x, w, nav) - 1;
    const y = bodyTop(c.height);
    const area: Rect = { x, y, w, h: Math.max(4, messageY - y) };
    const rung = this.climbRung();
    if (done && area.h - CLIMB_ROWS >= CLIMB_MIN_BODY_ROWS && this.climbs(rung, total)) {
      area.h -= CLIMB_ROWS;
      this.climb ??= this.startClimb(rung, now);
      this.climb.sim.advance(now - this.climb.at);
      this.climb.at = now;
      const cols = Math.min(w, CLIMB_COLS);
      drawPlateCrop(c, this.climb.sim, Math.floor((c.width - cols) / 2), messageY - CLIMB_ROWS, cols, CLIMB_ROWS, p, this.app.plateStyle);
    } else this.climb = null;
    this.body(c, area, now);

    if (this.escArmedAt !== null && now - this.escArmedAt < ESC_CONFIRM_MS) {
      const msg = ' Press Esc again to leave without saving ';
      c.center(x, w, messageY, msg, { fg: p.onAccent, bg: p.danger, attr: BOLD });
    } else if (done) {
      const prefix = ' Done · ';
      const suffix = ' · Enter to continue ';
      const metric = truncate(this.completionLabel(now), w - textWidth(prefix + suffix));
      const msg = prefix + metric + suffix;
      c.center(x, w, messageY, msg, { fg: p.onAccent, bg: p.accent, attr: BOLD });
    }
  }
}
