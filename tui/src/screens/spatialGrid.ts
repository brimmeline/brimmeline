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
    if (s.phase === 'idle') return [[this.kb.vimNav ? '←→ / h l / 1-3' : '←→ / 1-3', 'level'], ['Space', 'start']];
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
        return true;
      }
      const nav = navigationKey(k, this.kb.vimNav);
      const cur = tiers.findIndex(tier => tier.id === s.difficulty);
      if (nav.name === 'left' || nav.name === 'up') {
        this.state = setTumbleDifficulty(s, tiers[(cur + tiers.length - 1) % tiers.length].id);
        return true;
      }
      if (nav.name === 'right' || nav.name === 'down' || isChar(k, 'd')) {
        this.state = setTumbleDifficulty(s, tiers[(cur + 1) % tiers.length].id);
        return true;
      }
      const index = bindingIndex(k, ['1', '2', '3']);
      if (index < 0) return false;
      this.state = setTumbleDifficulty(s, tiers[index].id);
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

  /** Classic spacious 3×3 cell boxes (9×3 each, matching the web drafting tiles). */
  private drawSpaced3x3(c: Canvas, area: Rect, top: number): void {
    const s = this.state;
    const p = this.app.palette;
    const keys = this.kb.spatialGrid;
    const boardW = 29;
    const left = area.x + Math.floor((area.w - boardW) / 2);
    const showPivot = s.stage !== 'feedback';
    const isFlipH = s.transform === 'flipH';
    const isFlipV = s.transform === 'flipV';
    const isRotate = !isFlipH && !isFlipV;

    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) {
        const cell = row * 3 + col;
        const cx = left + col * 10;
        const cy = top + row * 3;
        const mark = tumbleCellMark(s, cell);
        const focused = s.stage === 'stamp' && this.focus === cell;
        const filled = mark === 'source' || mark === 'stamp' || mark === 'correct';
        const isCenter = showPivot && isRotate && row === 1 && col === 1;
        const bg = filled ? p.accent : mark === 'extra' ? p.danger : p.surface2;
        const fg = filled || mark === 'extra' ? p.onAccent
          : mark === 'missed' ? p.accent : isCenter ? p.ink : p.muted;
        const borderFg = focused ? p.ink : filled ? p.accent : mark === 'extra' ? p.danger : mark === 'missed' ? p.accent : p.line;
        const glyph = mark === 'extra' ? '×' : mark === 'missed' ? '□' : filled ? '■' : isCenter ? '+' : ' ';
        const text = s.stage !== 'feedback' ? `${keys[cell]}  ${glyph} ` : `  ${glyph}  `;
        c.fill(cx, cy, 9, 3, ' ', { bg });
        c.box(cx, cy, 9, 3, { fg: borderFg, bg }, focused);
        c.text(cx + 2, cy + 1, text, { fg, bg, attr: BOLD });
      }
    }

    if (showPivot && isFlipH) {
      c.set(left + 14, top, '▼', { fg: p.ink, attr: BOLD });
      c.set(left + 14, top + 8, '▲', { fg: p.ink, attr: BOLD });
    } else if (showPivot && isFlipV) {
      c.set(left - 2, top + 4, '▸', { fg: p.ink, attr: BOLD });
      c.set(left + boardW + 1, top + 4, '◂', { fg: p.ink, attr: BOLD });
    }
  }

  /** Crisp 2D drafting grid with explicit horizontal & vertical dividers for 4×4 and 5×5 (and tight 3×3). */
  private drawBoxedGrid(c: Canvas, area: Rect, top: number): void {
    const s = this.state;
    const p = this.app.palette;
    const n = s.gridSize;
    const keys = this.kb.spatialGrid;
    const cellW = 5;
    const boardW = (cellW + 1) * n + 1;
    const left = area.x + Math.floor((area.w - boardW) / 2);
    const midX = left + Math.floor(boardW / 2);
    const midY = top + n;
    const showPivot = s.stage !== 'feedback';
    const isFlipH = s.transform === 'flipH';
    const isFlipV = s.transform === 'flipV';
    const isRotate = !isFlipH && !isFlipV;

    const seg = '─'.repeat(cellW);
    c.text(left, top, '┌' + Array(n).fill(seg).join('┬') + '┐', { fg: p.line });
    for (let row = 0; row < n; row++) {
      const y = top + row * 2 + 1;
      c.text(left, y, '│', { fg: p.line });
      for (let col = 0; col < n; col++) {
        const cell = row * n + col;
        const mark = tumbleCellMark(s, cell);
        const focused = s.stage === 'stamp' && this.focus === cell;
        const filled = mark === 'source' || mark === 'stamp' || mark === 'correct';
        const isCenterCell = showPivot && isRotate && n % 2 === 1 && row === Math.floor(n / 2) && col === Math.floor(n / 2);
        const bg = focused ? p.ink : filled ? p.accent : mark === 'extra' ? p.danger : p.surface2;
        const fg = focused ? p.bg : filled || mark === 'extra' ? p.onAccent
          : mark === 'missed' ? p.accent : isCenterCell ? p.ink : p.muted;
        const symbol = mark === 'extra' ? '×' : mark === 'missed' ? '□' : filled ? '■' : isCenterCell ? '+' : ' ';
        const inner = n === 3 && s.stage !== 'feedback'
          ? (focused ? `[${keys[cell]}${symbol}]` : ` ${keys[cell]} ${symbol} `)
          : (focused ? `[ ${symbol === ' ' ? '·' : symbol} ]` : `  ${symbol}  `);
        const x = left + col * (cellW + 1) + 1;
        c.text(x, y, inner, { fg, bg, attr: BOLD });
        c.text(x + cellW, y, '│', { fg: p.line });
      }
      if (row < n - 1) {
        c.text(left, y + 1, '├' + Array(n).fill(seg).join('┼') + '┤', { fg: p.line });
      }
    }
    c.text(left, top + n * 2, '└' + Array(n).fill(seg).join('┴') + '┘', { fg: p.line });

    if (showPivot && (isFlipH || isRotate)) {
      c.set(midX, top, isFlipH ? '▼' : '+', { fg: p.ink, attr: BOLD });
      c.set(midX, top + n * 2, isFlipH ? '▲' : '+', { fg: p.ink, attr: BOLD });
    }
    if (showPivot && (isFlipV || isRotate)) {
      c.set(left, midY, isFlipV ? '▸' : '+', { fg: p.ink, attr: BOLD });
      c.set(left + boardW - 1, midY, isFlipV ? '◂' : '+', { fg: p.ink, attr: BOLD });
    }
    if (showPivot && isRotate && n % 2 === 0) {
      c.set(midX, midY, '+', { fg: p.ink, attr: BOLD });
    }
  }

  body(c: Canvas, area: Rect): void {
    const p = this.app.palette;
    const s = this.state;
    const { x, w } = area;
    if (s.phase === 'idle') {
      const y = area.y + Math.max(0, Math.floor((area.h - 10) / 2));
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
      const y = area.y + Math.max(0, Math.floor((area.h - 4) / 2));
      c.center(x, w, y, 'Rotation complete', { fg: p.accent, attr: BOLD });
      c.center(x, w, y + 2, this.summary().metricLabel, { fg: p.ink });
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

    const useSpaced3 = s.gridSize === 3 && area.h >= 14;
    const gridH = useSpaced3 ? 9 : s.gridSize * 2 + 1;
    const footerLines = feedback && area.h >= gridH + 4 ? 2 : 1;
    const totalH = 2 + gridH + footerLines;
    const y = area.y + Math.max(0, Math.floor((area.h - totalH) / 2));

    c.center(x, w, y, TUMBLE_COMMANDS[s.transform] + blind, { fg: p.accent, attr: BOLD });
    c.center(x, w, y + 1, cue, { fg: feedback ? s.blindChain ? p.good : p.danger : p.body });
    const gridTop = y + 2;
    if (useSpaced3) this.drawSpaced3x3(c, area, gridTop);
    else this.drawBoxedGrid(c, area, gridTop);

    const footY = gridTop + gridH;
    if (feedback && footY + 1 < area.y + area.h) {
      c.center(x, w, footY, '■ hit   □ missed   × extra', { fg: p.body });
      c.center(x, w, footY + 1, `${TUMBLE_DIFFICULTIES[s.difficulty].label} · Clean ${s.cleanTurns}/${s.records.length} · Peak blind chain ${s.peakBlindChain}`, { fg: p.muted });
    } else if (footY < area.y + area.h) {
      c.center(x, w, footY, `${TUMBLE_DIFFICULTIES[s.difficulty].label} · Clean ${s.cleanTurns}/${s.records.length} · Peak blind chain ${s.peakBlindChain}`, { fg: p.muted });
    }
  }
}
