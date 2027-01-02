import { BOLD, type Canvas } from '../ansi.ts';
import type { App, Screen } from '../app.ts';
import {
  resolveKeybindings,
  createProbeState, presentProbeStimulus, respondProbe, startProbe, summarizeProbe, tickProbe,
  type ProbeState, type ProbeSummary, type ProbeTrialResult,
} from '../core.ts';
import { bindingIndex, isChar, type Key } from '../input.ts';
import { drillHeader, drillTop } from './drillBase.ts';
import { folioBounds, folioFooter, type Hint, phiCard } from '../ui.ts';

const BAR_HEIGHT = 5;

const TIMEOUT_MS = 1_500;
const FEEDBACK_MS = 450;

/**
 * Optional 2-choice reaction probe, run before and
 * after the drills. Timing uses one monotonic clock (performance.now) for the
 * stimulus onset and every response, as core/probe.ts requires.
 */
export class ProbeScreen implements Screen {
  get capturesT(): boolean { return this.kb.leftRight.includes('T'); }
  private get kb() { return resolveKeybindings(this.app.prefs); }
  private readonly app: App;
  private readonly kind: 'probe-before' | 'probe-after';
  private state: ProbeState | null = null;
  private summary: ProbeSummary | null = null;
  private feedback: { result: ProbeTrialResult; until: number } | null = null;

  constructor(app: App, kind: 'probe-before' | 'probe-after') {
    this.app = app;
    this.kind = kind;
  }

  private sync(now: number): void {
    const s = this.state;
    if (!s || (s.phase !== 'delay' && s.phase !== 'stimulus')) return;
    const before = s.results.length;
    this.state = tickProbe(s, now - s.nowMs);
    this.noteResult(before, now);
  }

  private noteResult(before: number, now: number): void {
    const s = this.state!;
    if (s.results.length > before) this.feedback = { result: s.results.at(-1)!, until: now + FEEDBACK_MS };
    if (s.phase === 'finished' && !this.summary) this.summary = summarizeProbe(s);
  }

  nextFrame(now: number): number | null {
    const s = this.state;
    const fb = this.feedback && this.feedback.until > now ? this.feedback.until - now : Infinity;
    if (!s || s.phase === 'finished' || s.phase === 'paused' || s.phase === 'ready') return Number.isFinite(fb) ? fb : null;
    if (s.phase === 'delay') return Math.max(0, Math.min(fb, s.remainingDelayMs - (now - s.nowMs)));
    const onset = s.stimulusOnsetMs ?? now;
    return Math.max(1, Math.min(fb, TIMEOUT_MS - (now - onset) + 2));
  }

  key(k: Key, now: number): void {
    if (k.name === 'escape') return this.app.abandonRun();
    const s = this.state;
    if (!s) {
      if (isChar(k, ' ') || k.name === 'enter') this.state = startProbe(createProbeState('keyboard'), now);
      else if (isChar(k, 's')) this.app.completeProbe(null);
      return;
    }
    if (s.phase === 'finished') {
      if (k.name === 'enter' || isChar(k, ' ')) this.app.completeProbe(this.summary);
      return;
    }
    const index = bindingIndex(k, this.kb.leftRight);
    if (index < 0 && (isChar(k, 's') || (this.kb.leftRight.includes('S') && k.name === 'backspace'))) return this.app.completeProbe(null);
    if (s.phase === 'paused' && isChar(k, ' ')) {
      this.state = startProbe(s, now);
      return;
    }
    const side = index === 0 ? 'left' : index === 1 ? 'right' : null;
    if (!side) return;
    this.sync(now);
    const before = this.state!.results.length;
    this.state = respondProbe(this.state!, side, now, 'keyboard');
    this.noteResult(before, now);
  }

  render(c: Canvas, now: number): void {
    const p = this.app.palette;
    const title = this.kind === 'probe-before' ? 'Reaction time · Before' : 'Reaction time · After';
    this.sync(now);
    const s = this.state;
    // Present the stimulus on the very frame that draws it.
    if (s && s.phase === 'delay' && s.remainingDelayMs <= 0) this.state = presentProbeStimulus(s, now);
    const state = this.state;

    const trial = state ? Math.min(state.trialIndex, state.trials.length - 1) : 0;
    const spec = state?.trials[trial];
    const right = !state ? '15 trials · ~25 s'
      : state.phase === 'finished' ? 'complete'
        : spec?.isPractice ? `practice ${trial + 1} of 3` : `trial ${trial - 2} of 12`;
    const folio = folioBounds(c.width, 84);
    drillHeader(c, this.app, folio.x, folio.w, 'Reaction check · ' + right);
    const [left, rightKey] = this.kb.leftRight;
    const hints: Hint[] = !state
      ? [['Space', 'start'], ['S', 'skip check'], ['Esc', 'leave']]
      : state.phase === 'finished' ? [['Enter', 'continue']]
        : [[left, 'left'], [rightKey, 'right'],
          [this.kb.leftRight.includes('S') ? '⌫' : 'S', 'skip'], ['Esc', 'leave']];
    const top = folioFooter(c, p, folio.x, folio.w, hints);
    const w = c.width;
    const fieldH = BAR_HEIGHT + 4;
    // Trial pips, the response fields, their keys and the feedback line; every stage starts on the pips row.
    const pipsY = Math.min(4 + drillTop(c, fieldH + 5), top - fieldH - 5);
    const area = { ...folio, y: pipsY, h: top - pipsY };
    const strong = { fg: p.ink, attr: BOLD };
    const action = { fg: p.accent, attr: BOLD };

    if (!state) {
      phiCard(c, area, [
        { text: title, style: { fg: p.muted } },
        { text: 'Two-choice reaction time', style: strong },
        { text: 'A vertical bar appears to the left or right of the center line.', style: { fg: p.body }, gap: 2 },
        { text: `Press ${left} for left, ${rightKey} for right.`, style: { fg: p.body } },
        { text: 'Three practice trials, then twelve scored.', style: { fg: p.muted }, gap: 2 },
        { text: this.kind === 'probe-before'
          ? 'Simple reaction time is a quick gauge of alertness.'
          : 'Same test as before, so you can compare reaction times.', style: { fg: p.muted } },
        { text: 'Space to start', style: action, gap: 3 },
      ], 0);
      return;
    }

    if (state.phase === 'finished' && this.summary) {
      const sm = this.summary;
      const median = sm.medianMs === null ? '—' : `${Math.round(sm.medianMs)} ms`;
      const iqr = sm.iqrMs === null ? '' : ` · IQR ${Math.round(sm.iqrMs)} ms`;
      phiCard(c, area, [
        { text: 'Reaction time recorded', style: strong },
        { text: `Median ${median}${iqr} · accuracy ${Math.round(sm.accuracy * 100)}%`, style: action, gap: 2 },
        { text: sm.insufficient ? 'Fewer than 4 valid hits — this check won’t be compared.' : '', style: { fg: p.danger }, gap: 2 },
        { text: 'Enter to continue', style: { fg: p.muted }, gap: 3 },
      ], 0);
      return;
    }

    // Center line, flanking vertical stimulus positions, and key labels.
    const centerX = Math.floor(w / 2);
    const offset = Math.min(18, Math.max(10, Math.floor(folio.w * 0.24)));
    const leftBarX = centerX - offset;
    const rightBarX = centerX + offset;
    const fieldW = Math.min(20, Math.max(10, offset - 2));
    const lx = leftBarX - Math.floor(fieldW / 2);
    const rx = rightBarX - Math.floor(fieldW / 2);
    const fy = pipsY + 2;
    const barY = fy + 2;
    const fb = this.feedback && this.feedback.until > now ? this.feedback.result : null;
    const fbColor = fb ? (fb.status === 'correct' ? p.good : p.danger) : p.line;
    if (fb?.side) c.hline(fb.side === 'left' ? lx : rx, fy + fieldH - 1, fieldW, { fg: fbColor });
    c.center(lx, fieldW, fy + fieldH, left, { fg: p.ink, attr: BOLD });
    c.center(rx, fieldW, fy + fieldH, rightKey, { fg: p.ink, attr: BOLD });

    // Quiet vertical center fixation line.
    for (let dy = 0; dy < BAR_HEIGHT; dy++) {
      c.set(centerX, barY + dy, '│', { fg: p.chartLink });
    }
    if (state.phase === 'stimulus' && spec) {
      const bx = spec.side === 'left' ? leftBarX : rightBarX;
      for (let dy = 0; dy < BAR_HEIGHT; dy++) {
        c.set(bx, barY + dy, '█', { fg: p.ink, attr: BOLD });
      }
    }
    if (state.phase === 'paused') c.center(0, w, fy + fieldH + 2, 'Paused · Space to resume', { fg: p.accent });
    if (fb) {
      const text = fb.status === 'correct' ? `${Math.round(fb.rtMs ?? 0)} ms`
        : fb.status === 'wrong' ? 'Other side'
          : fb.status === 'too-early' ? 'Too early' : fb.status === 'timeout' ? 'Too slow' : '';
      c.center(0, w, fy + fieldH + 2, text, { fg: fbColor, attr: BOLD });
    }
    // Trial pips
    const pips = state.trials.map((t, i) => {
      const result = state.results[i];
      return result ? (result.status === 'correct' ? '●' : '×') : i === state.trialIndex ? '◉' : t.isPractice ? '·' : '○';
    }).join(' ');
    c.center(0, w, pipsY, pips, { fg: p.muted });
  }
}
