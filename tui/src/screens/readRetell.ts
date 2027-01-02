import { BOLD, type Canvas } from '../ansi.ts';
import type { App } from '../app.ts';
import {
  adjustReadRetellWpm, clampSynthesisWords, countSynthesisWords, createReadRetellState, matchedSynthesisAnchors,
  nextReadRetellPassage, peekReadRetell, pressReadRetell, READ_RETELL_GUIDE_MS, READ_RETELL_PASSAGES,
  readRetellEffectiveWpm, readRetellWordMs, resolveKeybindings, startReadRetellPhase, submitSynthesisDistillation,
  summarizeReadRetell, SYNTHESIS_MAX_WORDS, tickReadRetell, toggleReadRetellOverspeed, type DrillSummary,
  type ReadRetellState,
} from '../core.ts';
import { isChar, isCtrl, navigationKey, type Key } from '../input.ts';
import { line, lineEdit } from '../lineEdit.ts';
import { pickUnseenPassageIndex, recordSeenIds } from '../seenHistory.ts';
import { clock, type Hint, phiCard, phiFlow, type Rect } from '../ui.ts';
import { DrillScreen, RepeatFilter } from './drillBase.ts';
import { editorialFoot, editorialPage, PacedText, readingMeasure } from './editorial.ts';

/** Nº 05: SYNTHESIS — Read behind a pacer, then distill into one sharp sentence (≤ 18 words, typed or spoken). */
export class ReadRetellDrill extends DrillScreen {
  readonly drillId = 'read-retell' as const;
  private state: ReadRetellState;
  private lastTick: number;
  private startedAt: number | null = null;
  private finishedAt: number | null = null;
  private interludeAt = 0;
  private readonly repeats = new RepeatFilter();
  private readonly sentence = line();
  private readonly text = new PacedText();

  constructor(app: App, now: number) {
    super(app, now);
    const passageIndex = pickUnseenPassageIndex(app.storage, READ_RETELL_PASSAGES.map((p) => p.id));
    this.state = createReadRetellState({ passageIndex });
    this.lastTick = now;
  }

  get capturesT(): boolean { return this.state.phase === 'distill'; }
  protected override get editing(): boolean { return this.state.phase === 'distill'; }

  finished(): boolean {
    return this.state.phase === 'done';
  }

  summary(now: number): DrillSummary {
    if (this.state.phase !== 'intro') {
      recordSeenIds(this.app.storage, 'synthesis', [this.state.passage.id], READ_RETELL_PASSAGES.length);
    }
    const end = this.finishedAt ?? (this.isInterlude ? this.interludeAt : now);
    const sec = this.startedAt === null ? 0 : Math.round((end - this.startedAt) / 1000);
    return summarizeReadRetell(this.state, sec, !this.finished());
  }

  private set(next: ReadRetellState, now: number): void {
    const before = this.state;
    this.state = next;
    if (next.phase !== before.phase) {
      this.text.follow();
      if (next.phase === 'beat') this.interludeAt = now;
      if (next.phase === 'done') this.finishedAt = now;
    }
  }

  update(now: number): void {
    const delta = now - this.lastTick;
    this.lastTick = now;
    if (!this.isInterlude) this.set(tickReadRetell(this.state, delta), now);
  }

  protected override get isInterlude(): boolean { return this.state.phase === 'beat'; }

  protected override continueInterlude(now: number): void {
    if (this.startedAt !== null) this.startedAt += now - this.interludeAt;
    this.set(startReadRetellPhase(this.state), now);
  }

  frameDelay(): number | null {
    const s = this.state;
    if (s.phase === 'intro' || s.phase === 'done' || (s.phase === 'read' && !s.playing)) return null;
    if (s.phase === 'read') return Math.max(0, readRetellWordMs(s) - s.wordElapsedMs);
    return s.peekRemainingMs > 0 ? Math.min(100, s.peekRemainingMs) : 100;
  }

  protected progressFraction(): number | undefined {
    const s = this.state;
    if (s.phase === 'read') return s.wordIndex / s.tokens.length;
    if (s.phase === 'distill') return Math.min(1, s.phaseElapsedMs / READ_RETELL_GUIDE_MS.distill);
    return undefined;
  }

  status(): string {
    const s = this.state;
    switch (s.phase) {
      case 'intro': return 'Ready';
      case 'read': return s.playing ? 'Playing' : 'Paused';
      case 'beat': return '';
      case 'distill': return s.peekRemainingMs > 0
        ? `Peek ${clock(s.peekRemainingMs)}`
        : `${countSynthesisWords(this.sentence.chars.join(''))}/${SYNTHESIS_MAX_WORDS} words`;
      case 'done': return 'Complete';
    }
  }

  keyHints(): Hint[] {
    const s = this.state;
    const scroll: Hint[] = this.text.scrolls ? [['← →', 'scroll']] : [];
    switch (s.phase) {
      case 'intro': return [['Space', 'begin'], ['↑↓', 'pace'], ['N', 'passage'], ['O', 'accelerate']];
      case 'read': return [['Space', s.playing ? 'pause' : 'resume'], ['↑↓', 'pace'], ['O', 'accelerate'], ...(s.playing ? [] : scroll)];
      case 'beat': return [];
      case 'distill': return this.sentence.chars.length
        ? [['Enter', 'lock sentence'], ['Ctrl+R', 'peek 3 s']]
        : [['Type + Enter', 'distill'], ['Ctrl+O', 'spoke aloud'], ['Ctrl+R', 'peek 3 s']];
      case 'done': return [];
    }
  }

  handle(k: Key, now: number): boolean {
    const s = this.state;
    const pacing = s.phase === 'intro' || s.phase === 'read';
    if (s.phase === 'distill') {
      if (isCtrl(k, 'r')) {
        this.set(peekReadRetell(s), now);
        return true;
      }
      if (isCtrl(k, 'o') && this.sentence.chars.join('').trim() === '') {
        this.set(submitSynthesisDistillation(s, 'spoken', ''), now);
        return true;
      }
      if (k.name === 'enter') {
        const text = this.sentence.chars.join('').trim();
        if (!text) return true; // Prevent accidental empty Enter from completing as spoken aloud.
        this.set(submitSynthesisDistillation(s, 'typed', text), now);
        return true;
      }
      return lineEdit(this.sentence, k, (next) => clampSynthesisWords(next) === next);
    }

    const nav = navigationKey(k, resolveKeybindings(this.app.prefs).vimNav, true);
    if (pacing && (nav.name === 'up' || nav.name === 'down')) {
      this.set(adjustReadRetellWpm(s, nav.name === 'up' ? 1 : -1), now);
      return true;
    }

    const step = { left: -1, right: 1, pageup: -5, pagedown: 5 }[nav.name as string];
    if (step !== undefined) {
      if (!(s.phase === 'read' && !s.playing)) return false;
      this.text.scrollBy(step);
      return true;
    }
    if (this.repeats.isRepeat(k, now)) return true;

    if (isChar(k, ' ')) {
      if (this.finished()) return false;
      this.startedAt ??= now;
      if (s.phase === 'read') this.text.follow();
      this.set(pressReadRetell(s), now);
    } else if (isChar(k, 'o') && pacing) this.set(toggleReadRetellOverspeed(s), now);
    else if (isChar(k, 'n') && s.phase === 'intro') this.set(nextReadRetellPassage(s), now);
    else return false;
    return true;
  }

  body(c: Canvas, area: Rect, now: number): void {
    const p = this.app.palette;
    const s = this.state;
    const { title, author, source } = s.passage;
    const pacing = s.phase === 'intro' || s.phase === 'read';
    const { lines } = this.text.layout(s.tokens, readingMeasure(area).w);
    const page = editorialPage(c, area, p, { title, subtitle: `${author} · ${source}` }, lines,
      pacing ? readRetellEffectiveWpm(s) : null);
    const accelerate = `Auto-accelerate ${s.overspeed ? 'on' : 'off'}`;
    const label = { fg: p.dim, attr: BOLD };
    const strong = { fg: p.ink, attr: BOLD };
    const action = { fg: p.accent, attr: BOLD };

    switch (s.phase) {
      case 'intro':
        return phiCard(c, page.body, [
          { text: `PASSAGE TO READ · ${s.tokens.length} words`, style: label, optional: true },
          { text: `Read the passage with the pacer, then distill its core point into one sentence of ${SYNTHESIS_MAX_WORDS} words or fewer (type or speak aloud).`, style: { fg: p.body }, gap: 2 },
          { text: page.large ? accelerate : `${s.wpm} WPM · ${accelerate}`, style: { fg: p.muted }, gap: 2 },
          { text: 'Space to begin', style: action, gap: 2 },
        ], 0, 'left');
      case 'beat':
        return phiCard(c, page.body, [
          { text: 'NEXT · DISTILL', style: label },
          { text: `One sentence · ${SYNTHESIS_MAX_WORDS} words max`, style: action, gap: 2 },
          { text: 'Type the core point in one sentence — or press Ctrl+O if spoken aloud.', style: { fg: p.body }, gap: 2 },
          { text: 'Space to continue', style: action, gap: 2 },
        ], 0, 'left');
      case 'read': {
        const hint = this.text.draw(c, page.passage, s.tokens, s.wordIndex, p);
        const pace = `${accelerate} · ${s.playing ? 'Read each highlighted word' : 'Paused · Space to resume'}`;
        const percent = Math.round(100 * s.wordIndex / s.tokens.length);
        return editorialFoot(c, page, p, `${s.wordIndex} / ${s.tokens.length} words · ${percent}% complete`, hint, pace);
      }
      case 'distill':
        // The peek shows the passage where it was read, without the pacer's underline.
        if (s.peekRemainingMs > 0) this.text.draw(c, page.passage, s.tokens, -1, p);
        else this.drawSentence(c, page.body);
        return;
      case 'done': {
        const matched = s.delivery === 'typed' ? matchedSynthesisAnchors(s.distilledText, s.anchors) : [];
        const anchorsLine = s.anchors.map((a) => (matched.includes(a) ? `[${a}]` : a)).join(' · ');
        return phiCard(c, page.body, [
          { text: 'Synthesis complete', style: action },
          { text: s.distilledText && `“${s.distilledText}”`, style: strong, gap: 2 },
          { text: `Key concepts: ${anchorsLine}`, style: { fg: p.body }, gap: 2 },
          { text: this.summary(now).metricLabel, style: { fg: p.muted }, gap: 1 },
        ], 0, 'left');
      }
    }
  }

  private drawSentence(c: Canvas, { x, y, w, h }: Rect): void {
    const p = this.app.palette;
    const { chars, cursor } = this.sentence;
    const { ys: [promptY, inputY, countY] } = phiFlow(h, [{ h: 1 }, { h: 1, gap: 2 }, { h: 1, gap: 2 }]);
    c.text(x, y + promptY, `Distill into one sentence (${SYNTHESIS_MAX_WORDS} words max)`, { fg: p.ink, attr: BOLD });
    const room = w - 4;
    const offset = Math.max(0, cursor - room + 1);
    c.fill(x, y + inputY, w, 1, ' ', { bg: p.surface2 });
    c.text(x + 1, y + inputY, offset ? '…' : '›', { fg: p.accent });
    c.text(x + 3, y + inputY, chars.slice(offset, offset + room).join(''), { fg: p.ink });
    c.set(x + 3 + cursor - offset, y + inputY, chars[cursor] ?? ' ', { bg: p.accent, fg: p.onAccent });
    c.text(x, y + countY, `${countSynthesisWords(chars.join(''))} / ${SYNTHESIS_MAX_WORDS} words · Enter locks · Ctrl+O spoke aloud · Ctrl+R peek`, { fg: p.muted }, w);
  }
}
