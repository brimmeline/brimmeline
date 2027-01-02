import { BOLD, type Canvas, wrap } from '../ansi.ts';
import type { App } from '../app.ts';
import {
  acknowledgeIgnition, createIgnitionState, ignitionCarryDriftMs, ignitionCarrySilent, ignitionMeanDriftMs, ignitionPrepCount, ignitionTotalMs,
  resolveKeybindings, setIgnitionMode, summarizeIgnition, tapIgnition, tickIgnition, toggleIgnition, viewIgnition, type DrillSummary,
} from '../core.ts';
import { isChar, navigationKey, type Key } from '../input.ts';
import { BRAILLE_TEXT_HEIGHT, brailleTextWidth, drawBrailleText, drawBreathBanks } from '../plateGlyphs.ts';
import { clock, type FlowBlock, type Hint, phiCard, type Rect } from '../ui.ts';
import { drillFlow, DrillScreen, stageTop } from './drillBase.ts';

/** Caption, cue, instruction, breath banks or countdown, timing note. */
const STAGE: readonly FlowBlock[] = [
  { h: 1 }, { h: 1, gap: 2 }, { h: 2, gap: 1 }, { h: BRAILLE_TEXT_HEIGHT, gap: 3 }, { h: 1, gap: 1 },
];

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

  frameDelay(): number | null { return this.state.running ? 16 : null; }

  onBlur(): void {
    if (this.state.running) this.state = toggleIgnition(this.state);
  }

  protected progressFraction(): number | undefined {
    const s = this.state;
    if (!s.acknowledged || ignitionCarrySilent(s)) return undefined;
    return s.elapsedMs / ignitionTotalMs(false, s.mode);
  }

  status(): string {
    if (ignitionCarrySilent(this.state)) return '';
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
    const page = { ...area, x, w: width };
    const top = stageTop(c, STAGE);
    const strong = { fg: p.ink, attr: BOLD };
    const action = { fg: p.accent, attr: BOLD };

    if (!s.acknowledged) {
      const desc = s.mode === 'settle'
        ? 'Six slow sighs: breathe in twice, then exhale slowly. Sit upright. Never hold your breath. Stop if lightheaded.'
        : 'Two sets of brisk nasal inhales, then three 5 s palm presses. Sit upright. Never hold your breath. Stop if lightheaded. Skip brisk breaths if pregnant, epileptic, or managing a cardiovascular condition.';
      return phiCard(c, page, [
        { text: 'Nº 04: BREATH', style: action },
        { text: s.mode === 'energize' ? '[1 Energize]   2 Settle' : '1 Energize   [2 Settle]', style: strong, gap: 2 },
        { text: desc, style: { fg: p.body }, gap: 2 },
        { text: 'Space to begin seated', style: action, gap: 3 },
      ], top);
    }
    if (s.finished) {
      return phiCard(c, page, [
        { text: s.mode === 'settle' ? 'Quiet and steady.' : 'Sit tall. Eyes up.', style: strong },
        { text: this.summary().metricLabel, style: { fg: p.body }, gap: 2 },
      ], top);
    }
    if (!s.running) {
      return phiCard(c, page, [
        { text: 'Paused', style: strong },
        { text: 'Breathe normally.', style: { fg: p.body }, gap: 2 },
      ], top);
    }

    const view = viewIgnition(s);
    const brisk = view.phase === 'set-1' || view.phase === 'set-2';
    const settling = view.phase === 'settle';
    const set = view.phase === 'set-1' ? 'Set 1' : 'Set 2';
    const caption = ignitionCarrySilent(s, view) ? `${settling ? 'Settle' : set} · carry`
      : brisk ? `${set} · Breath ${view.index + 1}/${view.count}`
      : settling ? `Sigh ${view.index + 1}/${view.count}`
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

    const [captionY, cueY, copyY, visualY, noteY] = drillFlow(page, top, STAGE);
    c.center(x, width, captionY, caption, { fg: p.muted });
    c.center(x, width, cueY, cue, strong);
    wrap(instruction, width).forEach((row, i) => c.center(x, width, copyY + i, row, { fg: p.body }));
    if (view.stage === 'prepare') {
      const countText = String(ignitionPrepCount(view));
      drawBrailleText(c, x + Math.floor((width - brailleTextWidth(countText)) / 2), visualY, countText, p.accent);
      return;
    }

    const cx = x + Math.floor(width / 2);
    const visualState = { level: view.level, stage: view.stage, stageProgress: view.stageProgress, guided: view.guided };
    // Smooth 60 fps sub-cell mirrored sand banks (vanish completely during carry).
    drawBreathBanks(c, cx, visualY + 1, visualState, p, Math.min(46, width - 4));
    if (!view.guided) return;
    const carry = ignitionCarryDriftMs(s);
    const drift = ignitionMeanDriftMs(s);
    if (carry !== null) {
      const comparison = carry === 0 ? 'Carry: on beat'
        : `Carry drift: ${(Math.abs(carry) / 1000).toFixed(2)}s ${carry < 0 ? 'early' : 'late'}`;
      c.center(x, width, noteY, comparison, { fg: p.muted });
    } else if (s.taps > 0 && drift !== null) {
      c.center(x, width, noteY, `Average timing gap: ${drift} ms`, { fg: p.muted });
    }
  }
}
