import { BOLD, wrap, type Canvas } from '../ansi.ts';
import {
  COUNT_PACES, RUNNING_COUNT_MS,
  continueRunningCount, countReviewTape, countSigned, countTarget, countVerdict, createRunningCountState,
  isCountFlipBlank, launchRunningCountStream, nextCountUpdate, resolveKeybindings, setCountPace, setCountSkin, startRunningCount, stopRunningCount,
  summarizeRunningCount, tickRunningCount,
} from '../core.ts';
import { bindingIndex, isChar, navigationKey, type Key } from '../input.ts';
import { BRAILLE_TEXT_HEIGHT, brailleTextWidth, drawBrailleText } from '../plateGlyphs.ts';
import { booktabsMidrule, booktabsBottomrule, clock, type FlowBlock, type Hint, phiCard, type Rect } from '../ui.ts';
import { drillFlow, DrillScreen, RepeatFilter, stageTop } from './drillBase.ts';

const PACES = Object.values(COUNT_PACES);
/** Status, target, rule, stimulus, legend. The rule keeps its row at every level, so the stimulus never moves. */
const STAGE: readonly FlowBlock[] = [
  { h: 1 }, { h: 1, gap: 2 }, { h: 1 }, { h: BRAILLE_TEXT_HEIGHT, gap: 3 }, { h: 1, gap: 3 },
];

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

  protected progressFraction(): number | undefined {
    return this.state.phase === 'idle' ? undefined : Math.min(1, this.state.elapsedMs / RUNNING_COUNT_MS);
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
    const p = this.app.palette;
    const s = this.state;
    const cards = s.skin === 'cards';
    const top = stageTop(c, STAGE);
    const heading = { fg: p.accent, attr: BOLD };
    const strong = { fg: p.ink, attr: BOLD };
    const status = `${cards ? 'Hi-Lo cards' : 'Symbols'} · ${COUNT_PACES[s.pace].label} · L${s.level} · ${s.exactStops}/${s.stopsTotal} landed`;

    if (this.finished()) {
      return phiCard(c, area, [
        { text: 'Nº 08: VIGILANCE complete', style: heading },
        { text: summarizeRunningCount(s).metricLabel, style: strong, gap: 2 },
        { text: `${s.flipsSeen} flashes  ·  ${s.missedCrossings} missed crossings`, style: { fg: p.muted }, gap: 1 },
      ], top);
    }

    const run = s.run;
    if (s.phase === 'idle' || !run) {
      const speeds = PACES.map((opt, i) => {
        const tag = `${i + 1} ${opt.label} ${(opt.ms[0] / 1000).toFixed(1)}s`;
        return opt.id === s.pace ? `[${tag}]` : tag;
      });
      return phiCard(c, area, [
        { text: status, style: { fg: p.muted } },
        { text: 'Nº 08: VIGILANCE', style: heading, gap: 2 },
        { text: speeds.join('   '), style: strong, gap: 2 },
        { text: cards ? 'Hi-Lo cards: 2–6 = +1 · 7–9 = 0 · 10/J/Q/K/A = −1' : 'Count from zero: ▲ = +1 · ▼ = −1 · ● = 0', style: { fg: p.body }, gap: 2 },
        { text: 'Press Space the exact instant your total hits the target.', style: { fg: p.body } },
        { text: 'Space to begin · C switches Symbols / Hi-Lo cards', style: heading, gap: 3 },
      ], top);
    }
    if (s.phase === 'review') return this.drawReview(c, area, top, status);

    const [statusY, targetY, ruleY, stimulusY, legendY] = drillFlow(area, top, STAGE);
    c.center(x, w, statusY, status, { fg: p.muted });
    c.center(x, w, targetY, `STOP AT ${countTarget(run.target)}`, strong);
    if (run.rule) {
      c.center(x, w, ruleY, s.phase === 'brief'
        ? `IF ${run.rule.label} APPEARS → TARGET BECOMES ${countTarget(run.rule.target)}`
        : 'Remember the rule', { fg: p.accent });
    }
    if (s.phase === 'brief') {
      c.center(x, w, stimulusY, 'Start from zero', { fg: p.body });
      c.center(x, w, stimulusY + 2, 'Space to start counting', heading);
    } else if (!isCountFlipBlank(s, now)) {
      const { label } = s.tape.at(-1)!;
      drawBrailleText(c, x + Math.round((w - brailleTextWidth(label)) / 2), stimulusY, label, p.accent);
    }
    c.center(x, w, legendY, cards ? '2–6 +1    7–9 0    10/J/Q/K/A −1' : `▲ +1    ▼ −1    ● 0${run.rule ? '    ◆ 0' : ''}`, { fg: p.muted });
  }

  private drawReview(c: Canvas, area: Rect, top: number, status: string): void {
    const { x, w } = area;
    const p = this.app.palette;
    const s = this.state;
    const run = s.run!;
    const tape = countReviewTape(s).map(({ label, runningTotal }, i) => {
      const tick = `${label === '·' ? '●' : label}${s.skin === 'cards' ? '·' : ''}${countSigned(runningTotal)}`;
      const marked = i === run.crossingIndex ? `[${tick}]` : tick;
      return s.outcome !== 'missed' && i === s.tape.length - 1 ? `>${marked}<` : marked;
    });
    const rows = wrap(tape.join(' '), w);
    const [statusY, verdictY, targetY, tapeY, keyY, nextY] = drillFlow(area, top, [
      { h: 1 }, { h: 1, gap: 2 }, { h: 1 }, { h: rows.length + 2, gap: 2 }, { h: 1, gap: 1 }, { h: 1, gap: 2 },
    ]);
    c.center(x, w, statusY, status, { fg: p.muted });
    c.center(x, w, verdictY, countVerdict(s), { fg: s.outcome === 'landed' ? p.good : p.danger, attr: BOLD });
    c.center(x, w, targetY, `Target ${countTarget(run.sequence[run.crossingIndex].activeTarget)}`, { fg: p.body });
    booktabsMidrule(c, x, tapeY, w, p);
    rows.forEach((row, i) => c.center(x, w, tapeY + 1 + i, row, { fg: p.ink, attr: BOLD }));
    booktabsBottomrule(c, x, tapeY + 1 + rows.length, w, p);
    c.center(x, w, keyY, s.outcome === 'missed' ? '[ ] target reached' : '[ ] target reached    > < your stop', { fg: p.muted });
    c.center(x, w, nextY, 'Space for next', { fg: p.accent, attr: BOLD });
  }
}
