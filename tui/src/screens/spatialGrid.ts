import { BOLD, type Canvas } from '../ansi.ts';
import {
  advanceTumbleFeedback, createSpatialGridState, dropTumbleShutter, formatSpatialGridHint,
  moveTumbleCursor, resolveKeybindings, setTumbleDifficulty, SPATIAL_TOTAL_MS, startSpatialGrid,
  summarizeSpatialGrid, tickSpatialGrid, toggleTumbleCell, tumbleCellMark, TUMBLE_COMMANDS,
  TUMBLE_DIFFICULTIES, type DrillSummary,
} from '../core.ts';
import { bindingIndex, isChar, navigationKey, type Key } from '../input.ts';
import { clock, type Hint, type Rect } from '../ui.ts';
import { DrillScreen } from './drillBase.ts';

const tiers = Object.values(TUMBLE_DIFFICULTIES);

export class SpatialGridDrill extends DrillScreen {
  readonly drillId = 'spatial-grid';
  private state = createSpatialGridState();
  private focus = 4;
  private get kb() { return resolveKeybindings(this.app.prefs); }
  get capturesT(): boolean { return this.state.gridSize === 3 && this.kb.spatialGrid.includes('T'); }

  finished(): boolean {
    return this.state.phase === 'done';
  }

  summary(): DrillSummary {
    return summarizeSpatialGrid(this.state);
  }

  update(now: number): void {
    this.state = tickSpatialGrid(this.state, now);
  }

  frameDelay(): number | null {
    return this.state.phase === 'active' ? 32 : null;
  }

  status(): string {
    const s = this.state;
    if (s.phase === 'active' && s.elapsedMs >= SPATIAL_TOTAL_MS) return 'Last turn';
    return (s.phase === 'idle' ? 'Total ' : '') + clock(SPATIAL_TOTAL_MS - s.elapsedMs);
  }

  keyHints(): Hint[] {
    const s = this.state;
    if (s.phase === 'idle') return [['1/2/3', 'level'], ['D', 'cycle'], ['Space', 'start']];
    if (s.stage === 'encode') return [['Space', 'drop shutter']];
    if (s.stage === 'feedback') return s.blindChain ? [['Space', 'continue']] : [];
    const hints: Hint[] = [[this.kb.vimNav ? 'Arrows/hjkl' : 'Arrows', 'move'], ['Space/Enter', 'toggle']];
    if (s.gridSize === 3) hints.unshift([formatSpatialGridHint(this.kb.spatialGrid), 'stamp']);
    return hints;
  }

  handle(k: Key, now: number): boolean {
    const s = this.state;
    const space = isChar(k, ' ');
    if (s.phase === 'idle') {
      if (space) {
        this.focus = Math.floor(s.gridSize / 2) * (s.gridSize + 1);
        this.state = startSpatialGrid(s, now);
      } else {
        const index = isChar(k, 'd')
          ? (tiers.findIndex(tier => tier.id === s.difficulty) + 1) % tiers.length
          : bindingIndex(k, ['1', '2', '3']);
        if (index < 0) return false;
        this.state = setTumbleDifficulty(s, tiers[index].id);
      }
      return true;
    }
    if (s.phase !== 'active') return false;
    if (s.stage !== 'stamp') {
      if (!space) return false;
      this.state = s.stage === 'encode' ? dropTumbleShutter(s, now) : advanceTumbleFeedback(s, now);
      return true;
    }

    const direct = s.gridSize === 3 ? bindingIndex(k, this.kb.spatialGrid) : -1;
    if (space || k.name === 'enter' || direct >= 0) {
      if (direct >= 0) this.focus = direct;
      this.state = toggleTumbleCell(s, this.focus, now);
      return true;
    }
    const { name } = navigationKey(k, this.kb.vimNav, true);
    switch (name) {
      case 'left': case 'right': case 'up': case 'down': case 'home': case 'end':
        this.focus = moveTumbleCursor(this.focus, s.gridSize, name);
        return true;
      default: return false;
    }
  }

  private grid(c: Canvas, area: Rect, top: number): void {
    const s = this.state;
    const p = this.app.palette;
    const n = s.gridSize;
    const keys = this.kb.spatialGrid;
    const boardW = 6 * n + 1;
    const left = area.x + Math.floor((area.w - boardW) / 2);
    const midX = left + Math.floor(boardW / 2);
    const midY = top + 1 + Math.floor(n / 2);
    const showPivot = s.stage !== 'feedback';
    const isFlipH = s.transform === 'flipH';
    const isFlipV = s.transform === 'flipV';
    const isRotate = !isFlipH && !isFlipV;
    c.text(left, top, '┌' + Array(n).fill('─────').join('┬') + '┐', { fg: p.line });
    c.text(left, top + n + 1, '└' + Array(n).fill('─────').join('┴') + '┘', { fg: p.line });
    if (showPivot && (isFlipH || isRotate)) {
      c.set(midX, top, isFlipH ? '▼' : '+', { fg: p.ink, attr: BOLD });
      c.set(midX, top + n + 1, isFlipH ? '▲' : '+', { fg: p.ink, attr: BOLD });
    }
    for (let row = 0; row < n; row++) {
      const y = top + row + 1;
      c.text(left, y, '│', { fg: p.line });
      for (let col = 0; col < n; col++) {
        const cell = row * n + col;
        const mark = tumbleCellMark(s, cell);
        const focused = s.stage === 'stamp' && this.focus === cell;
        const isCenterCell = showPivot && isRotate && n % 2 === 1 && row === Math.floor(n / 2) && col === Math.floor(n / 2);
        const symbol = mark === 'blank' ? (isCenterCell ? '+' : ' ') : mark === 'extra' ? '×' : mark === 'missed' ? '□' : '■';
        const label = n === 3 && s.stage !== 'feedback' ? keys[cell] + ' ' + symbol : ' ' + symbol + ' ';
        const fg = focused ? p.onAccent : mark === 'extra' ? p.danger : mark === 'correct' ? p.good
          : mark === 'blank' ? (isCenterCell ? p.ink : p.muted) : p.accent;
        const x = left + col * 6 + 1;
        c.text(x, y, focused ? '[' + label + ']' : ' ' + label + ' ', {
          fg, bg: focused ? p.accent : p.surface2, attr: BOLD,
        });
        c.text(x + 5, y, '│', { fg: p.line });
      }
      if (showPivot && (isFlipV || isRotate) && (n % 2 === 1 ? y === midY : row === n / 2 - 1 || row === n / 2)) {
        const markL = isFlipV ? '▸' : '+';
        const markR = isFlipV ? '◂' : '+';
        if (n % 2 === 1 || isFlipV) {
          c.set(left, y, markL, { fg: p.ink, attr: BOLD });
          c.set(left + boardW - 1, y, markR, { fg: p.ink, attr: BOLD });
        }
      }
    }
    if (showPivot && n % 2 === 0 && isRotate) {
      c.set(midX, top + n / 2, '+', { fg: p.ink, attr: BOLD });
      c.set(midX, top + n / 2 + 1, '+', { fg: p.ink, attr: BOLD });
    }
  }

  body(c: Canvas, area: Rect): void {
    const p = this.app.palette;
    const s = this.state;
    const { x, w } = area;
    const y = area.y + Math.floor((area.h - 11) / 2);
    if (s.phase === 'idle') {
      c.center(x, w, y + 1, 'ROTATION', { fg: p.accent, attr: BOLD });
      const levels = tiers.map(({ id, label, gridSize: n }, i) => {
        const name = `${i + 1} ${label} ${n}×${n}`;
        return id === s.difficulty ? `[${name}]` : ` ${name} `;
      });
      c.center(x, w, y + 3, levels.join('  '), { fg: p.ink, attr: BOLD });
      c.center(x, w, y + 5, 'Rotate or flip the whole grid around its center (+).', { fg: p.body });
      c.center(x, w, y + 6, 'Drop the shutter, then stamp the new shape.', { fg: p.body });
      c.center(x, w, y + 7, 'Each clean turn continues from memory.', { fg: p.body });
      c.center(x, w, y + 9, 'Space to start', { fg: p.accent });
      return;
    }
    if (this.finished()) {
      c.center(x, w, y + 4, 'Rotation complete', { fg: p.accent, attr: BOLD });
      c.center(x, w, y + 6, this.summary().metricLabel, { fg: p.ink });
      return;
    }

    const feedback = s.stage === 'feedback';
    const blind = s.blind && !feedback ? `   BLIND · CHAIN ${s.blindChain}` : '';
    const pivotCue = s.transform === 'flipH' ? 'Flip across vertical axis ▼▲'
      : s.transform === 'flipV' ? 'Flip across horizontal axis ▸◂'
      : 'Rotate around grid center (+)';
    const cue = s.stage === 'encode' ? `${pivotCue} · Space to drop shutter`
      : s.stage === 'stamp' ? `Stamp the result · ${s.entered.length}/${s.targetShape.length}`
      : s.blindChain ? `Clean · Blind chain ${s.blindChain}` : 'Miss · Re-indexing';
    c.center(x, w, y, TUMBLE_COMMANDS[s.transform] + blind, { fg: p.accent, attr: BOLD });
    c.center(x, w, y + 1, cue, { fg: feedback ? s.blindChain ? p.good : p.danger : p.body });
    this.grid(c, area, y + 2 + Math.floor((5 - s.gridSize) / 2));
    if (feedback) c.center(x, w, y + 9, '■ hit   □ missed   × extra', { fg: p.body });
    c.center(x, w, y + 10, `${TUMBLE_DIFFICULTIES[s.difficulty].label} · Clean ${s.cleanTurns}/${s.records.length} · Peak blind chain ${s.peakBlindChain}`, { fg: p.muted });
  }
}
