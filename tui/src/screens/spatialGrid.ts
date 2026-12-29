import { BOLD, type Canvas } from '../ansi.ts';
import {
  resolveKeybindings, formatSpatialGridHint,
  createSpatialGridState, SPATIAL_FEEDBACK_CLEAN_MS, SPATIAL_FEEDBACK_MISS_MS,
  SPATIAL_FLASH_PHASE_MS, SPATIAL_TOTAL_MS, spatialLitCells,
  startSpatialGrid, startSpatialNextMode, summarizeSpatialGrid, tapSpatialCell, tickSpatialGrid,
  type DrillSummary,
} from '../core.ts';
import { navigationKey, bindingIndex, isChar, type Key } from '../input.ts';
import { clock, type Hint, type Rect } from '../ui.ts';
import { DrillScreen } from './drillBase.ts';

export class SpatialGridDrill extends DrillScreen {
  get capturesT(): boolean { return this.kb.spatialGrid.includes('T'); }
  private get kb() { return resolveKeybindings(this.app.prefs); }
  readonly drillId = 'spatial-grid';
  private state = createSpatialGridState();
  private focus = 4;

  finished(): boolean {
    return this.state.phase === 'done';
  }

  summary(): DrillSummary {
    return summarizeSpatialGrid(this.state);
  }

  update(now: number): void {
    const s = this.state;
    if (s.phase === 'beat') return;
    this.state = tickSpatialGrid(s, now);
    if (this.state.phase === 'beat' || (s.stage === 'feedback' && this.state.stage === 'show')) this.focus = 4;
  }

  protected override get isInterlude(): boolean { return this.state.phase === 'beat'; }

  protected override continueInterlude(now: number): void {
    this.state = startSpatialNextMode(this.state, now);
  }

  frameDelay(): number | null {
    return this.state.phase === 'idle' || this.finished() ? null : 32;
  }

  status(): string {
    const s = this.state;
    const end = s.phase === 'flash' ? SPATIAL_FLASH_PHASE_MS : SPATIAL_TOTAL_MS;
    return (s.phase === 'idle' ? 'Total ' : '') + clock(end - s.elapsedMs);
  }

  keyHints(): Hint[] {
    if (this.state.phase === 'idle') return [['Space', 'start']];
    return [[formatSpatialGridHint(this.kb.spatialGrid), 'pick'], ['Arrows', 'move'], ['Enter', 'pick']];
  }

  handle(k: Key, now: number): boolean {
    const s = this.state;
    if (s.phase === 'idle' && isChar(k, ' ')) {
      this.state = startSpatialGrid(s, now);
      return true;
    }
    if (s.stage !== 'input' || this.finished()) return false;
    const cellKey = bindingIndex(k, this.kb.spatialGrid);
    if (cellKey < 0) k = navigationKey(k, this.kb.vimNav, true);
    if (k.name === 'home') this.focus = 0;
    else if (k.name === 'end') this.focus = 8;
    else if (k.name === 'left' && this.focus % 3 > 0) this.focus--;
    else if (k.name === 'right' && this.focus % 3 < 2) this.focus++;
    else if (k.name === 'up' && this.focus >= 3) this.focus -= 3;
    else if (k.name === 'down' && this.focus < 6) this.focus += 3;
    else {
      const cell = k.name === 'enter' ? this.focus : cellKey;
      if (cell < 0) return false;
      this.focus = cell;
      this.state = tapSpatialCell(s, cell, now);
    }
    return true;
  }

  private cue(): string {
    const s = this.state;
    if (s.phase === 'idle') return 'Press Space, then watch for the lit cells.';
    if (s.stage === 'show') return s.phase === 'flash' ? `Remember ${s.span} cells` : `Watch the ${s.span}-step path`;
    if (s.stage === 'input') return s.phase === 'flash'
      ? `Pick ${s.span - s.entered.length} more · any order`
      : `Repeat in order · step ${s.entered.length + 1} of ${s.span}`;
    const delay = s.lastCorrect ? SPATIAL_FEEDBACK_CLEAN_MS : SPATIAL_FEEDBACK_MISS_MS;
    const next = tickSpatialGrid(s, s.stageAtMs + delay);
    const result = s.lastCorrect ? '✓ Clean' : '× Missed';
    return next.phase === s.phase ? `${result} · ${next.span} next` : result;
  }

  body(c: Canvas, area: Rect, now: number): void {
    const p = this.app.palette;
    const s = this.state;
    const { x, w } = area;
    const clean = s.records.filter(record => record.correct).length;
    const stats = `Span ${s.span} · Peak ${s.peakSpan || '—'} · Clean ${clean}/${s.records.length} · Streak ${s.streak}`;
    if (this.finished() || s.phase === 'beat') {
      const y = area.y + Math.floor(area.h / 2) - 2;
      c.center(x, w, y, this.finished() ? 'No. 03: Orientation complete' : 'Phase 2 · Ordered path', { fg: p.accent, attr: BOLD });
      c.center(x, w, y + 2, this.finished() ? stats : 'Watch each cell light up, then repeat in exact order.', { fg: p.ink });
      c.center(x, w, y + 4, this.finished()
        ? `${s.cellsCleared} cells · Best streak ${s.bestStreak}`
        : `Use ${formatSpatialGridHint(this.kb.spatialGrid).replaceAll('/', ' / ')} or arrows and Enter.`, { fg: p.body });
      if (s.phase === 'beat') c.center(x, w, y + 6, 'Space to continue', { fg: p.accent, attr: BOLD });
      return;
    }

    const idle = s.phase === 'idle';
    const path = s.phase === 'path';
    const feedback = s.stage === 'feedback';
    const { cells, pathIndex } = spatialLitCells(s, now);
    const trace = s.stage === 'show' ? s.targets.slice(0, (pathIndex ?? -1) + 1)
      : feedback ? s.targets : s.entered;
    const y = area.y + Math.floor((area.h - 13) / 2);
    c.center(x, w, y, idle ? 'Pattern flash (any order) → Ordered path (exact order)'
      : path ? 'Phase 2 · Ordered path' : 'Phase 1 · Pattern flash', { fg: p.body });
    c.center(x, w, y + 1, this.cue(), { fg: feedback ? s.lastCorrect ? p.good : p.danger : p.accent, attr: BOLD });

    const left = x + Math.floor((w - 29) / 2);
    this.kb.spatialGrid.forEach((key, index) => {
      const col = left + index % 3 * 10;
      const row = y + 2 + Math.floor(index / 3) * 3;
      const lit = cells.includes(index);
      const entered = s.entered.includes(index);
      const wrong = s.wrongCell === index;
      const missed = feedback && !entered && s.targets.includes(index);
      const focused = s.stage === 'input' && this.focus === index;
      const order = path ? trace.indexOf(index) + 1 : 0;
      const mark = wrong ? '×' : lit ? '●' : entered ? '✓' : missed ? '!' : ' ';
      const fg = lit ? p.onAccent : wrong || missed ? p.danger : entered ? p.good : p.ink;
      const bg = lit ? p.accent : p.surface2;
      c.fill(col, row, 9, 3, ' ', { bg });
      c.box(col, row, 9, 3, { fg: focused ? p.accent : lit || wrong || entered || missed ? fg : p.line }, focused);
      c.text(col + 2, row + 1, `${mark} ${key} ${order || ' '}`, { fg, attr: BOLD });
    });

    const label = feedback ? 'Target' : s.stage === 'show' ? 'Path' : 'Your path';
    const line = path && trace.length ? label + '   ' + trace.map(i => this.kb.spatialGrid[i]).join(' → ')
      : idle ? 'Use the letter keys shown or arrows and Enter.'
      : feedback && !s.lastCorrect ? '× wrong   ! missed   ✓ correct'
      : s.stage === 'input' ? 'Choose a key or move the bold border.' : '';
    c.center(x, w, y + 11, line, { fg: p.body });
    c.center(x, w, y + 12, stats, { fg: p.muted });
  }
}
