import { line, lineEdit } from '../lineEdit.ts';
import { BOLD, type Canvas } from '../ansi.ts';
import {
  resolveKeybindings,
  answerRunningCount, COUNT_GAP_MS, COUNT_LEVEL_MS, createRunningCountState, isCountFlipBlank,
  isCountTimeUp, isProbeGuarded, RUNNING_COUNT_MS, setCountSkin, SIDE_PROBE_GUARD_MS,
  startRunningCount, summarizeRunningCount, tickRunningCount,
} from '../core.ts';
import { bindingIndex, isChar, type Key } from '../input.ts';
import { clock, keycap, type Hint, type Rect } from '../ui.ts';
import { DrillScreen, RepeatFilter } from './drillBase.ts';


const delta = (n: number) => n > 0 ? `+${n}` : String(n).replace('-', '−');

export class RunningCountDrill extends DrillScreen {
  get capturesT(): boolean { return this.kb.choices.includes('T'); }
  private get kb() { return resolveKeybindings(this.app.prefs); }
  readonly drillId = 'running-count' as const;
  private state = createRunningCountState();
  protected override get editing(): boolean { return !!this.state.probe && !this.finished(); }
  private field = line();
  private get entry(): string { return this.field.chars.join(''); }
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
    const s = this.state;
    if (s.phase === 'idle' || this.finished()) return null;
    const left = RUNNING_COUNT_MS - s.elapsedMs;
    let delay = left > 0 ? left % 1000 || 1000 : Infinity;
    if (s.phase === 'stream') {
      const end = s.flipAtMs + COUNT_LEVEL_MS[s.level - 1];
      const edge = isCountFlipBlank(s, now) ? end : end - COUNT_GAP_MS;
      delay = Math.min(delay, edge - now);
      if (s.feedback) delay = Math.min(delay, s.feedbackUntilMs - now);
    } else if (s.probe && isProbeGuarded(s.probe, now)) {
      delay = Math.min(delay, s.probe.shownAtMs + SIDE_PROBE_GUARD_MS - now);
    }
    return Number.isFinite(delay) ? Math.max(1, delay) : null;
  }

  status(): string {
    return this.finished() ? '' : clock(RUNNING_COUNT_MS - this.state.elapsedMs);
  }

  keyHints(): Hint[] {
    if (this.state.probe) return [['0–9 −', 'type'], [this.kb.choices.join(' '), 'choose'], ['Enter', 'submit']];
    return this.state.phase === 'idle' ? [['Space', 'start'], ['C', 'skin']] : [['C', 'switch & reset']];
  }

  override key(k: Key, now: number): void {
    if (k.name === 'enter') return super.key(k, now);
    const repeat = this.repeats.isRepeat(k, now);
    if (repeat && (isChar(k, 'c') || bindingIndex(k, this.kb.choices) >= 0)) return;
    super.key(k, now);
  }

  handle(k: Key, now: number): boolean {
    const s = this.state;
    if (this.finished()) return false;
    if (k.name === 'enter' && this.repeats.isRepeat(k, now)) return false;
    if (!s.probe) {
      if (isChar(k, 'c')) this.state = setCountSkin(s, s.skin === 'cards' ? 'symbols' : 'cards', now);
      else if (isChar(k, ' ') && s.phase === 'idle') this.state = startRunningCount(s, now);
      else return false;
      return true;
    }

    const index = bindingIndex(k, this.kb.choices);
    if (index >= 0 || (k.name === 'enter' && /^-?\d+$/.test(this.entry))) {
      const answer = index >= 0 ? s.probe.choices[index] : Number(this.entry);
      this.state = answerRunningCount(s, s.probe, answer, now);
      if (this.state.probe !== s.probe) this.field = line();
    } else return lineEdit(this.field, k, next => /^-?\d*$/u.test(next) && next.length <= 4);
    return true;
  }

  body(c: Canvas, area: Rect, now: number): void {
    const { x, w } = area;
    const y = area.y + Math.floor((area.h - 11) / 2);
    const p = this.app.palette;
    const s = this.state;
    const cards = s.skin === 'cards';
    const dual = s.level >= 4;
    const side = cards ? 'Aces' : '◆';
    const line = (row: number, text: string, fg = p.body, attr = 0) =>
      c.center(x, w, y + row, text, { fg, attr });

    if (this.finished()) {
      line(2, `Peak level ${s.peakLevel}  ·  ${s.flipsSeen} flashes`, p.ink, BOLD);
      line(4, `${s.probesCorrect}/${s.probesTotal} probes correct  ·  ${s.dualCleared} dual cleared`);
    } else {
      line(0, `${cards ? 'Cards' : 'Symbols'}  ·  Level ${s.level}  ·  ${dual ? 'Two counts' : 'One count'}  ·  ${s.probesCorrect}/${s.probesTotal} correct`);
      const legend = cards ? '2–6 +1    7–9 0    10/J/Q/K/A −1' : '▲ +1    ▼ −1    Dot (·) 0';
      line(2, legend + (dual ? `    ${side} +1 side` : ''), p.muted);
    }

    if (s.phase === 'idle') {
      line(5, 'Space to start', p.accent, BOLD);
      line(7, 'Count from zero. Answer when the flashes stop.');
      line(9, 'From level 4, keep a separate side count.', p.muted);
    } else if (s.probe) {
      const prompt = s.probe.register === 'main' ? 'Main count?' : `Side count · ${side}?`;
      line(4, (isCountTimeUp(s) ? 'Final probe  ·  ' : '') + prompt, p.ink, BOLD);
      s.probe.choices.forEach((value, i) => {
        const end = keycap(c, x + Math.floor((w - 40) / 2) + i * 11, y + 6, this.kb.choices[i], p);
        c.text(end + 1, y + 6, String(value), { fg: p.ink, attr: BOLD });
      });
      const { chars, cursor } = this.field;
      line(8, `Your count   ${chars.slice(0, cursor).join('')}▏${chars.slice(cursor).join('')}`, p.accent, BOLD);
      if (isProbeGuarded(s.probe, now)) line(10, 'Wait a moment…', p.muted);
    } else if (s.phase === 'stream' && s.flip && !isCountFlipBlank(s, now)) {
      const f = s.flip;
      line(4, f.label, p.accent, BOLD);
      line(6, dual ? `Main ${delta(f.delta)}    Side ${delta(f.side)}` : delta(f.delta), p.ink, BOLD);
      if (s.legFlips === 1) line(8, 'Start from 0', p.muted);
    }

    if (!s.probe && s.feedback) {
      if (s.feedback === '✓') line(9, '✓ Correct', p.good);
      else s.feedback.split(' · × ').forEach((miss, i) =>
        line(9 + i, miss.split(' — ')[0].replace(/^× /, 'Miss · '), p.danger));
    }
  }
}
