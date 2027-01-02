import { BOLD, type Canvas } from '../ansi.ts';
import {
  advanceTumbleFeedback, createSpatialGridState, dropTumbleShutter, formatSpatialGridHint,
  moveTumbleCursor, resolveKeybindings, setTumbleDifficulty, SPATIAL_TOTAL_MS, startSpatialGrid,
  summarizeSpatialGrid, tickSpatialGrid, toggleTumbleCell, tumbleCellMark, TUMBLE_COMMANDS,
  TUMBLE_DIFFICULTIES, type DrillSummary,
} from '../core.ts';
import { bindingIndex, isChar, navigationKey, type Key } from '../input.ts';
import { clock, type Hint, phiCard, phiOffset, type Rect } from '../ui.ts';
import { DrillScreen, drillTop, stageRoom } from './drillBase.ts';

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

  protected progressFraction(): number | undefined {
    return this.state.phase === 'idle' ? undefined : Math.min(1, this.state.elapsedMs / SPATIAL_TOTAL_MS);
  }

  status(): string {
    const s = this.state;
    if (s.phase === 'active' && s.elapsedMs >= SPATIAL_TOTAL_MS) return 'Last turn';
    return (s.phase === 'idle' ? 'Total ' : '') + clock(SPATIAL_TOTAL_MS - s.elapsedMs);
  }

  keyHints(): Hint[] {
    const s = this.state;
    if (s.phase === 'idle') return [[this.kb.vimNav ? '←→ / h l / 1-3' : '←→ / 1-3', 'level'], ['Space', 'start']];
    if (s.stage === 'encode') return [['Space', 'hide shape']];
    if (s.stage === 'feedback') return s.blindChain ? [['Space', 'continue']] : [];
    const hints: Hint[] = [[this.kb.vimNav ? 'Arrows/hjkl' : 'Arrows', 'move'], ['Space/Enter', 'select']];
    if (s.gridSize === 3) hints.unshift([formatSpatialGridHint(this.kb.spatialGrid), 'select']);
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

  /**
   * Unified square drafting grid matching the web app's Rotation board:
   * crisp 1-cell hairline borders on canvas background, solid interior cell fills,
   * subtle top-left keycap labels on 3×3, heavy cursor frame during stamping, and
   * an unambiguous center pivot (+) or flip axis arrows.
   */
  private drawBoard(c: Canvas, area: Rect, top: number, cellW: number, cellH: number): void {
    const s = this.state;
    const p = this.app.palette;
    const n = s.gridSize;
    const keys = this.kb.spatialGrid;
    const boardW = n * (cellW + 1) + 1;
    const boardH = n * (cellH + 1) + 1;
    const left = area.x + Math.floor((area.w - boardW) / 2);
    const showPivot = s.stage !== 'feedback';
    const isFlipH = s.transform === 'flipH';
    const isFlipV = s.transform === 'flipV';
    const isRotate = !isFlipH && !isFlipV;

    // 1. Uniform outer & inner hairline grid on p.bg (never tinted by adjacent cells).
    const seg = '─'.repeat(cellW);
    c.text(left, top, '┌' + Array(n).fill(seg).join('┬') + '┐', { fg: p.line, bg: p.bg });
    for (let row = 0; row < n; row++) {
      const rowTop = top + row * (cellH + 1) + 1;
      for (let dy = 0; dy < cellH; dy++) {
        const y = rowTop + dy;
        for (let col = 0; col <= n; col++) {
          c.set(left + col * (cellW + 1), y, '│', { fg: p.line, bg: p.bg });
        }
      }
      if (row < n - 1) {
        c.text(left, rowTop + cellH, '├' + Array(n).fill(seg).join('┼') + '┤', { fg: p.line, bg: p.bg });
      }
    }
    c.text(left, top + boardH - 1, '└' + Array(n).fill(seg).join('┴') + '┘', { fg: p.line, bg: p.bg });

    // 2. Interior square fills & subtle labels.
    let focusRect: { x: number; y: number } | null = null;
    for (let row = 0; row < n; row++) {
      const rowTop = top + row * (cellH + 1) + 1;
      for (let col = 0; col < n; col++) {
        const cell = row * n + col;
        const cx = left + col * (cellW + 1) + 1;
        const mark = tumbleCellMark(s, cell);
        const focused = s.stage === 'stamp' && this.focus === cell;
        if (focused) focusRect = { x: cx - 1, y: rowTop - 1 };
        const filled = mark === 'source' || mark === 'stamp' || mark === 'correct';
        const isCenterCell = showPivot && isRotate && n % 2 === 1 && row === Math.floor(n / 2) && col === Math.floor(n / 2);

        const bg = filled ? p.accent : mark === 'extra' ? p.danger : p.surface;
        const fg = filled || mark === 'extra' ? p.onAccent
          : mark === 'missed' ? p.accent : isCenterCell ? p.ink : p.muted;

        c.fill(cx, rowTop, cellW, cellH, ' ', { bg });

        // Top-left key label on 3×3 (just like the web app), or centered on 1-row tight grids.
        if (n === 3 && s.stage !== 'feedback') {
          if (cellH >= 2) {
            c.text(cx + 1, rowTop, keys[cell], { fg, bg, attr: filled ? BOLD : 0 });
          } else {
            c.text(cx + 1, rowTop, keys[cell], { fg, bg, attr: BOLD });
          }
        }

        // Centered status mark (extra ×, missed □, or rotate pivot + on odd grids).
        const midRow = rowTop + Math.floor(cellH / 2);
        const midCol = cx + Math.floor(cellW / 2);
        if (mark === 'extra') {
          c.set(midCol, midRow, '×', { fg, bg, attr: BOLD });
        } else if (mark === 'missed') {
          c.set(midCol, midRow, '□', { fg, bg, attr: BOLD });
        } else if (isCenterCell) {
          c.set(midCol, midRow, '+', { fg: filled ? p.onAccent : p.ink, bg, attr: BOLD });
        }
      }
    }

    // 3. Heavy highlight frame around the active cursor cell during stamping.
    if (focusRect) {
      const fx = focusRect.x;
      const fy = focusRect.y;
      const fw = cellW + 2;
      const fh = cellH + 2;
      c.box(fx, fy, fw, fh, { fg: p.ink, bg: p.bg }, true);
    }

    // 4. Center pivot (even grids) or flip axis indicators outside the frame.
    const midX = left + Math.floor(boardW / 2);
    const midY = top + Math.floor(boardH / 2);
    if (showPivot && isRotate && n % 2 === 0) {
      c.set(midX, midY, '+', { fg: p.ink, bg: p.bg, attr: BOLD });
    } else if (showPivot && isFlipH) {
      if (top - 1 >= area.y) c.set(midX, top - 1, '▼', { fg: p.ink, bg: p.bg, attr: BOLD });
      if (top + boardH < area.y + area.h) c.set(midX, top + boardH, '▲', { fg: p.ink, bg: p.bg, attr: BOLD });
    } else if (showPivot && isFlipV) {
      if (left - 2 >= area.x) c.set(left - 2, midY, '▸', { fg: p.ink, bg: p.bg, attr: BOLD });
      if (left + boardW + 1 < area.x + area.w) c.set(left + boardW + 1, midY, '◂', { fg: p.ink, bg: p.bg, attr: BOLD });
    }
  }

  private boardCellSize(n: number, availH: number, availW: number): [number, number] {
    if (n * 4 + 1 <= availH && n * 8 + 1 <= availW) return [7, 3];
    if (n * 3 + 1 <= availH && n * 6 + 1 <= availW) return [5, 2];
    return [5, 1];
  }

  body(c: Canvas, area: Rect): void {
    const p = this.app.palette;
    const s = this.state;
    const { x, w } = area;
    const heading = { fg: p.accent, attr: BOLD };
    if (s.phase === 'idle') {
      const levels = tiers.map(({ id, label, gridSize: n }, i) => {
        const name = `${i + 1} ${label} ${n}×${n}`;
        return id === s.difficulty ? `[${name}]` : name;
      });
      return phiCard(c, area, [
        { text: 'Nº 03: ROTATION', style: heading },
        { text: levels.join('   '), style: { fg: p.ink, attr: BOLD }, gap: 2 },
        { text: 'Picture the whole grid rotated or flipped around its center (+).', style: { fg: p.body }, gap: 2 },
        { text: 'Press Space to hide the shape, then mark where it lands.', style: { fg: p.body } },
        { text: 'Each correct turn continues from memory.', style: { fg: p.body } },
        { text: 'Space to start', style: heading, gap: 3 },
      ], drillTop(c, 11));
    }
    if (this.finished()) {
      return phiCard(c, area, [
        { text: 'Nº 03: ROTATION complete', style: heading },
        { text: this.summary().metricLabel, style: { fg: p.ink, attr: BOLD }, gap: 2 },
      ], drillTop(c, 11));
    }

    const feedback = s.stage === 'feedback';
    const blind = s.blind && !feedback ? `   FROM MEMORY · ${s.blindChain} IN A ROW` : '';
    const pivotCue = s.transform === 'flipH' ? 'Flip across vertical axis ▼▲'
      : s.transform === 'flipV' ? 'Flip across horizontal axis ▸◂'
      : 'Rotate around grid center (+)';
    const cue = s.stage === 'encode' ? `${pivotCue} · Space to hide shape`
      : s.stage === 'stamp' ? `Select where it lands · ${s.entered.length}/${s.targetShape.length} (last submits)`
      : s.blindChain ? `Correct · ${s.blindChain} in a row` : 'Not quite · New shape next';

    // Sized for the tallest stage (feedback adds a legend), so the board keeps its place and scale throughout.
    const room = Math.min(area.h, stageRoom(c));
    const text = c.height < 24 ? 3 : 4; // Command, cue and footer rows around the board.
    const [cellW, cellH] = this.boardCellSize(s.gridSize, room - text, w - 4);
    const gridH = s.gridSize * (cellH + 1) + 1;
    const spare = Math.max(0, room - text - gridH);
    const padTop = Math.min(1, spare);
    const padBottom = Math.min(1, spare - padTop);
    const totalH = text + gridH + padTop + padBottom;
    // A 5×5 board on a 20-row terminal needs the blank row beneath the header rule.
    const y = totalH > room ? area.y - 1 : area.y + phiOffset(room, totalH);

    c.center(x, w, y, TUMBLE_COMMANDS[s.transform] + blind, { fg: p.accent, attr: BOLD });
    c.center(x, w, y + 1, cue, { fg: feedback ? s.blindChain ? p.good : p.danger : p.body });
    const gridTop = y + 2 + padTop;
    this.drawBoard(c, area, gridTop, cellW, cellH);

    const footY = gridTop + gridH + padBottom;
    if (feedback && footY + 1 < area.y + area.h) {
      c.center(x, w, footY, '■ hit   □ missed   × extra', { fg: p.body });
      c.center(x, w, footY + 1, `${TUMBLE_DIFFICULTIES[s.difficulty].label} · Clean ${s.cleanTurns}/${s.records.length} · Peak blind chain ${s.peakBlindChain}`, { fg: p.muted });
    } else if (footY < area.y + area.h) {
      c.center(x, w, footY, `${TUMBLE_DIFFICULTIES[s.difficulty].label} · Clean ${s.cleanTurns}/${s.records.length} · Peak blind chain ${s.peakBlindChain}`, { fg: p.muted });
    }
  }
}
