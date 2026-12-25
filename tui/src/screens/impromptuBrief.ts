import { BOLD, type Canvas } from '../ansi.ts';
import type { App } from '../app.ts';
import {
  createImpromptuState, cycleImpromptuFramework, endImpromptuRoundOne, IMPROMPTU_FRAMEWORKS, IMPROMPTU_PLAN_MS,
  IMPROMPTU_RAILS, impromptuRemainingMs, impromptuRound, impromptuRoundMs, isImpromptuExtending, noteImpromptuStall,
  pressImpromptu, rerollImpromptuPrompt, setCustomImpromptuPrompt, startImpromptuRound, summarizeImpromptu,
  tickImpromptu, toggleImpromptuVoice, type DrillSummary, type ImpromptuState,
} from '../core.ts';
import { isChar, isCtrl, isPrintable, type Key } from '../input.ts';
import type { Palette } from '../theme.ts';
import { clock, type Hint, progress, type Rect } from '../ui.ts';
import { DrillScreen, RepeatFilter } from './drillBase.ts';
import { beatCard, checklist, stack, type Block } from './readRetell.ts';

/** Keeps a custom question and its objection readable together in a 60×20 terminal. */
const MAX_PROMPT_CHARS = 180;

interface Field {
  chars: string[];
  cursor: number;
}

/** Plan for ten seconds, brief along a four-beat structure, then answer a live objection. */
export class ImpromptuBriefDrill extends DrillScreen {
  readonly drillId = 'impromptu-brief' as const;
  /** On only while the prompt editor is open, so T types there and switches theme elsewhere. */
  textInput = false;
  private state: ImpromptuState = createImpromptuState();
  private lastTick: number;
  private startedAt: number | null = null;
  private finishedAt: number | null = null;
  private interludeAt = 0;
  private readonly repeats = new RepeatFilter();
  /** Question and optional objection. Held in memory only, never saved. */
  private readonly fields: readonly [Field, Field] = [{ chars: [], cursor: 0 }, { chars: [], cursor: 0 }];
  private focus: 0 | 1 = 0;
  private submittedAt = -1;

  constructor(app: App, now: number) {
    super(app, now);
    this.lastTick = now;
  }

  finished(): boolean {
    return this.state.phase === 'done';
  }

  summary(now: number): DrillSummary {
    // Count time from the first Space, excluding time spent at a continue card or on results.
    const end = this.finishedAt ?? (this.isInterlude ? this.interludeAt : now);
    const sec = this.startedAt === null ? 0 : Math.round((end - this.startedAt) / 1000);
    return summarizeImpromptu(this.state, sec, !this.finished());
  }

  private set(next: ImpromptuState, now: number): void {
    const before = this.state.phase;
    this.state = next;
    if (next.phase === before) return;
    if (next.phase === 'beat') this.interludeAt = now;
    if (next.phase === 'done') this.finishedAt = now;
  }

  update(now: number): void {
    const delta = now - this.lastTick;
    this.lastTick = now;
    if (this.textInput) return; // Planning time waits while a prompt is being written.
    if (!this.isInterlude) this.set(tickImpromptu(this.state, delta), now);
  }

  protected override get isInterlude(): boolean { return this.state.phase === 'beat'; }

  protected override continueInterlude(now: number): void {
    if (this.startedAt !== null) this.startedAt += now - this.interludeAt;
    this.set(startImpromptuRound(this.state), now);
  }

  frameDelay(): number | null {
    return this.state.phase === 'ready' || this.finished() || this.textInput ? null : 100;
  }

  status(): string {
    const s = this.state;
    if (this.finished()) return 'Complete';
    if (s.phase === 'beat') return '';
    const label = { ready: 'Plan', plan: 'Plan', 'round-1': 'Brief', 'round-2': 'Objection', done: '' }[s.phase];
    return `${label} ${clock(impromptuRemainingMs(s))}${this.textInput && s.phase === 'plan' ? ' paused' : ''}`;
  }

  keyHints(): Hint[] {
    const s = this.state;
    if (this.textInput) return [['Enter', 'use prompt'], ['↑↓', 'field'], ['Ctrl+U', 'clear'], ['Esc', 'close editor']];
    const voice: Hint = ['W', s.voice === 'aloud' ? 'whisper' : 'aloud'];
    if (s.phase === 'ready' || s.phase === 'plan') {
      return [
        ['Space', s.phase === 'ready' ? 'plan' : 'speak'], ['F', 'structure'], ['Y', 'own prompt'],
        ...(s.phase === 'plan' && !s.rerollUsed ? [['N', 'new prompt']] as Hint[] : []), voice,
      ];
    }
    return [
      ...(isImpromptuExtending(s) ? [] : [['Space', 'mark beat']] as Hint[]),
      ...(s.phase === 'round-1' ? [['Enter', 'objection']] as Hint[] : []),
      ['U', 'stall'], voice,
    ];
  }

  key(k: Key, now: number): void {
    // As on the web, Esc first closes the editor; from there Esc Esc leaves as usual.
    if (this.textInput && k.name === 'escape') {
      this.update(now);
      this.textInput = false;
      return;
    }
    super.key(k, now);
  }

  handle(k: Key, now: number): boolean {
    // The rest of a multi-line paste must not turn into shortcuts once its first line is submitted.
    if (now === this.submittedAt) return true;
    if (this.textInput) return this.edit(k, now);
    if (this.repeats.isRepeat(k, now)) return true;
    const s = this.state;
    if (this.finished()) return false;
    const preparing = s.phase === 'ready' || s.phase === 'plan';
    if (isChar(k, ' ')) {
      this.startedAt ??= now;
      this.set(pressImpromptu(s), now);
    } else if (k.name === 'enter' && s.phase === 'round-1') this.set(endImpromptuRoundOne(s), now);
    else if (isChar(k, 'f') && preparing) this.set(cycleImpromptuFramework(s), now);
    else if (isChar(k, 'y') && preparing) {
      this.textInput = true;
      this.focus = 0;
    } else if (isChar(k, 'n') && s.phase === 'plan') this.set(rerollImpromptuPrompt(s), now);
    else if (isChar(k, 'u')) this.set(noteImpromptuStall(s), now);
    else if (isChar(k, 'w')) this.set(toggleImpromptuVoice(s), now);
    else return false;
    return true;
  }

  private edit(k: Key, now: number): boolean {
    const f = this.fields[this.focus];
    if (k.name === 'enter') {
      const [question, objection] = this.fields.map(({ chars }) => chars.join(''));
      if (!question.trim()) {
        this.focus = 0;
        return true;
      }
      this.set(setCustomImpromptuPrompt(this.state, question, objection), now);
      this.textInput = false;
      this.submittedAt = now;
    } else if (k.name === 'up' || k.name === 'backtab') this.focus = 0;
    else if (k.name === 'down') this.focus = 1;
    else if (k.name === 'left') f.cursor = Math.max(0, f.cursor - 1);
    else if (k.name === 'right') f.cursor = Math.min(f.chars.length, f.cursor + 1);
    else if (k.name === 'home' || isCtrl(k, 'a')) f.cursor = 0;
    else if (k.name === 'end' || isCtrl(k, 'e')) f.cursor = f.chars.length;
    else if (k.name === 'backspace') {
      if (f.cursor) f.chars.splice(--f.cursor, 1);
    } else if (k.name === 'delete') f.chars.splice(f.cursor, 1);
    else if (isCtrl(k, 'u')) {
      f.chars.length = 0;
      f.cursor = 0;
    } else if (isPrintable(k) && !/\p{Cc}/u.test(k.ch)) {
      if (f.chars.length < MAX_PROMPT_CHARS) f.chars.splice(f.cursor++, 0, k.ch);
    } else return false;
    return true;
  }

  body(c: Canvas, area: Rect, now: number): void {
    const p = this.app.palette;
    const s = this.state;
    if (this.textInput) return this.drawEditor(c, area, p);
    if (s.phase === 'beat') {
      return s.nextRound === 'round-2'
        ? beatCard(c, area, p, 'Round 2', 'LIVE OBJECTION', s.prompt.objection)
        : beatCard(c, area, p, 'Round 1', 'Initial brief', 'Start with your first point.');
    }
    if (this.finished()) {
      return stack(c, area, [
        { text: 'Complete', style: { fg: p.ink, attr: BOLD } },
        null,
        { text: this.summary(now).metricLabel, style: { fg: p.body } },
      ]);
    }

    const round = impromptuRound(s);
    const framework = IMPROMPTU_FRAMEWORKS[s.framework];
    const rail = round === 1 ? IMPROMPTU_RAILS[1] : framework.beats;
    const landed = round === null ? 0 : s.beats[round];
    const voice = s.voice === 'aloud' ? 'Aloud' : 'Whisper / mouthed';
    const beats = checklist(rail.map(({ letter, label }) => `${letter}  ${label}`), landed, p, round !== null);
    const prompt: Block = { text: s.prompt.prompt, style: { fg: p.ink, attr: BOLD } };

    if (round === null) {
      return stack(c, area, [
        prompt,
        null,
        { text: `Structure · ${framework.label}`, style: { fg: p.accent } },
        ...beats,
        null,
        { text: s.phase === 'ready' ? 'Take a moment to plan, then mark each beat as you speak.' : 'Plan your points. Space opens the cue when you’re ready.', style: { fg: p.body } },
        { text: voice, style: { fg: p.muted }, optional: true },
      ]);
    }

    const w = Math.min(area.w, 40);
    progress(c, area.x + Math.floor((area.w - w) / 2), area.y, w, impromptuRemainingMs(s) / impromptuRoundMs(s), p);
    stack(c, { ...area, y: area.y + 1, h: area.h - 1 }, [
      ...(round === 1 ? [
        { text: s.prompt.prompt, style: { fg: p.muted }, max: 1, optional: true },
        { text: s.prompt.objection, style: { fg: p.accent, attr: BOLD } },
      ] : [prompt]),
      null,
      ...beats,
      null,
      { text: isImpromptuExtending(s) ? 'Extend — add one nuance.' : rail[landed]?.cue ?? '', style: { fg: p.ink } },
      null,
      { text: `${voice} · ${s.stallsNoted} stall${s.stallsNoted === 1 ? '' : 's'} noted`, style: { fg: p.muted }, optional: true },
    ]);
  }

  private drawEditor(c: Canvas, area: Rect, p: Palette): void {
    const w = Math.min(area.w, 72);
    const x = area.x + Math.floor((area.w - w) / 2);
    c.text(x, area.y, 'Your own prompt', { fg: p.ink, attr: BOLD });
    ['Question', 'Round 2 objection (optional)'].forEach((label, i) => {
      const { chars, cursor } = this.fields[i];
      const active = i === this.focus;
      const y = area.y + 2 + i * 3;
      c.text(x, y, label, { fg: active ? p.accent : p.muted });
      if (chars.length >= MAX_PROMPT_CHARS) c.text(x + w - 14, y, `${MAX_PROMPT_CHARS} char limit`, { fg: p.danger });
      const room = w - 4;
      const offset = active ? Math.max(0, cursor - room + 1) : 0;
      c.fill(x, y + 1, w, 1, ' ', { bg: p.surface2 });
      c.text(x + 1, y + 1, offset ? '…' : '›', { fg: active ? p.accent : p.dim, bg: p.surface2 });
      c.text(x + 3, y + 1, chars.slice(offset, offset + room).join(''), { fg: p.ink, bg: p.surface2 });
      if (active) c.set(x + 3 + cursor - offset, y + 1, chars[cursor] ?? ' ', { fg: p.onAccent, bg: p.accent });
    });
    c.text(x, area.y + 8, this.state.phase === 'plan' ? 'Planning is paused. A new prompt restarts the timer.'
      : `You get ${IMPROMPTU_PLAN_MS / 1000} seconds to plan it. The text is not saved.`, { fg: p.muted }, w);
  }
}
