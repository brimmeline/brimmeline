import { BOLD, wrap, type Canvas } from '../ansi.ts';
import {
  COUNT_PACES, RUNNING_COUNT_MS,
  continueRunningCount, countReviewTape, countSigned, countTarget, countVerdict, createRunningCountState,
  isCountFlipBlank, launchRunningCountStream, nextCountUpdate, resolveKeybindings, setCountPace, setCountSkin, startRunningCount, stopRunningCount,
  summarizeRunningCount, tickRunningCount,
} from '../core.ts';
import { bindingIndex, isChar, navigationKey, type Key } from '../input.ts';
import { bigText, bigTextWidth, clock, type Hint, type Rect } from '../ui.ts';
import { DrillScreen, RepeatFilter } from './drillBase.ts';

const PACES = Object.values(COUNT_PACES);

// Match the five-row numeral font in ui.ts. Each row is centered independently.
const GLYPHS: Record<string, string[]> = {
  '▲': ['█', '███', '█████', '███████', '█████████'],
  '▼': ['█████████', '███████', '█████', '███', '█'],
  '◆': ['█', '█████', '█████████', '█████', '█'],
  '·': ['', '', '██', '', ''],
  A: ['███', '█   █', '█████', '█   █', '█   █'],
  J: ['█████', '    █', '    █', '█   █', '███'],
  Q: ['█████', '█   █', '█   █', '█  ██', '██████'],
  K: ['█   █', '█  █ ', '███  ', '█  █ ', '█   █'],
};

export class RunningCountDrill extends DrillScreen {
  readonly drillId = 'running-count' as const;
  private state = createRunningCountState();
  private readonly repeats = new RepeatFilter();

  finished(): boolean {
    return this.state.phase === 'done';
  }

  summary(now: number) {
    return summarizeRunningCount(tickRunningCount(this.state, now));
  }

  update(now: number): void {
    this.state = tickRunningCount(this.state, now);
  }

  frameDelay(now: number): number | null {
    const due = nextCountUpdate(this.state);
    return due === null ? null : Math.max(1, due - now);
  }

  status(): string {
    return this.finished() ? '' : clock(RUNNING_COUNT_MS - this.state.elapsedMs);
  }

  keyHints(): Hint[] {
    switch (this.state.phase) {
      case 'idle': return [['Space', 'begin'], ['C', 'skin'], ['1/2/3', 'speed']];
      case 'brief': return [['Space', 'start stream'], ['C', 'skin'], ['1/2/3', 'speed']];
      case 'stream': return [['Space', 'STOP']];
      case 'review': return [['Space', 'next']];
      case 'done': return [];
    }
  }

  handle(k: Key, now: number): boolean {
    const s = this.state;
    if (this.finished()) return false;
    if (s.phase === 'idle' || s.phase === 'brief') {
      const paceIdx = bindingIndex(k, ['1', '2', '3']);
      if (paceIdx >= 0) {
        this.state = setCountPace(s, PACES[paceIdx].id);
        return true;
      }
      const nav = navigationKey(k, resolveKeybindings(this.app.prefs).vimNav);
      if (nav.name === 'left' || nav.name === 'right') {
        const cur = PACES.findIndex((p) => p.id === s.pace);
        const next = (cur + (nav.name === 'right' ? 1 : PACES.length - 1)) % PACES.length;
        this.state = setCountPace(s, PACES[next].id);
        return true;
      }
    }
    if (!isChar(k, ' ', 'c')) return false;
    if (this.repeats.isRepeat(k, now)) return true;
    if (isChar(k, 'c')) {
      this.state = setCountSkin(s, s.skin === 'symbols' ? 'cards' : 'symbols', now);
      return true;
    }
    switch (s.phase) {
      case 'idle': this.state = startRunningCount(s, now); break;
      case 'brief': this.state = launchRunningCountStream(s, now); break;
      case 'stream': this.state = stopRunningCount(s, now); break;
      case 'review': this.state = continueRunningCount(s, now); break;
    }
    return true;
  }

  body(c: Canvas, area: Rect, now: number): void {
    const { x, w } = area;
    const y = area.y + Math.floor((area.h - 12) / 2);
    const p = this.app.palette;
    const s = this.state;
    const cards = s.skin === 'cards';
    const line = (row: number, text: string, fg = p.body, attr = 0) =>
      c.center(x, w, y + row, text, { fg, attr });

    if (this.finished()) {
      line(3, 'VIGILANCE', p.accent, BOLD);
      line(5, summarizeRunningCount(s).metricLabel, p.ink, BOLD);
      line(7, `${s.flipsSeen} flashes  ·  ${s.missedCrossings} missed crossings`, p.muted);
      return;
    }

    line(0, `${cards ? 'Hi-Lo cards' : 'Symbols'} · ${COUNT_PACES[s.pace].label} · L${s.level} · ${s.exactStops}/${s.stopsTotal} landed`);
    const run = s.run;
    if (s.phase === 'idle' || !run) {
      line(2, 'VIGILANCE', p.accent, BOLD);
      const speeds = PACES.map((opt, i) => {
        const tag = `${i + 1} ${opt.label} ${(opt.ms[0] / 1000).toFixed(1)}s`;
        return opt.id === s.pace ? `[${tag}]` : ` ${tag} `;
      });
      line(4, speeds.join(' '), p.ink, BOLD);
      line(6, cards ? 'Hi-Lo cards: 2–6 = +1 · 7–9 = 0 · 10/J/Q/K/A = −1' : 'Count from zero: ▲ = +1 · ▼ = −1 · dot = 0');
      line(7, 'Press Space the exact instant your total hits the target.');
      line(9, 'Space to begin · C switches Symbols / Hi-Lo cards', p.accent);
    } else if (s.phase === 'review') {
      line(2, countVerdict(s), s.outcome === 'landed' ? p.good : p.danger, BOLD);
      line(3, `Target ${countTarget(run.sequence[run.crossingIndex].activeTarget)}`);
      const tape = countReviewTape(s).map(({ label, runningTotal }, i) => {
        const tick = `${label}${cards ? '·' : ''}${countSigned(runningTotal)}`;
        const marked = i === run.crossingIndex ? `[${tick}]` : tick;
        return s.outcome !== 'missed' && i === s.tape.length - 1 ? `>${marked}<` : marked;
      });
      wrap(tape.join(' '), w).forEach((row, i) => line(5 + i, row, p.ink, BOLD));
      line(8, s.outcome === 'missed' ? '[ ] target reached' : '[ ] target reached    > < your stop', p.muted);
      line(10, 'Space for next', p.accent);
      return;
    } else {
      line(2, `STOP AT ${countTarget(run.target)}`, p.ink, BOLD);
      if (run.rule) {
        line(3, s.phase === 'brief'
          ? `IF ${run.rule.label} APPEARS → TARGET BECOMES ${countTarget(run.rule.target)}`
          : 'Remember the rule', p.accent);
      }
      if (s.phase === 'brief') {
        line(6, 'Start from zero', p.body);
        line(8, 'Space to start counting', p.accent, BOLD);
      } else if (!isCountFlipBlank(s, now)) {
        const label = s.tape.at(-1)!.label;
        const glyph = GLYPHS[label];
        if (glyph) glyph.forEach((row, i) => line(5 + i, row, p.accent, BOLD));
        else bigText(c, x + Math.floor((w - bigTextWidth(label)) / 2), y + 5, label, p.accent);
      }
    }
    line(11, cards ? '2–6 +1    7–9 0    10/J/Q/K/A −1' : '▲ +1    ▼ −1    dot 0' + (run?.rule ? '    ◆ 0' : ''), p.muted);
  }
}
