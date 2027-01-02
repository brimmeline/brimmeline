import { BOLD, type Canvas, type Style, textWidth, truncate, wrap } from './ansi.ts';
import { DRILLS, type DrillId } from './core.ts';
import type { Palette } from './theme.ts';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Hint = readonly [key: string, label: string];

export const SHORT_NAMES: Record<DrillId, string> = {
  reading: DRILLS.reading.name,
  'mental-math': 'Math',
  'cyclic-sighing': 'Sighing',
  typing: 'Typing',
  stroop: 'Stroop',
  'verbal-fluency': 'Fluency',
  'trail-making': 'Trails',
  'n-back': '2-back',
  ignition: DRILLS.ignition.name,
  'babble-burst': DRILLS['babble-burst'].name,
  'spatial-grid': DRILLS['spatial-grid'].name,
  'read-retell': DRILLS['read-retell'].name,
  'impromptu-brief': DRILLS['impromptu-brief'].name,
  'velocity-rush': DRILLS['velocity-rush'].name,
  'quick-connections': DRILLS['quick-connections'].name,
  'running-count': DRILLS['running-count'].name,
};

export function exerciseSequence(ids: readonly DrillId[], width: number): string {
  const names = ids.map(id => SHORT_NAMES[id]);
  const full = names.join(' → ');
  if (textWidth(full) <= width) return full;
  const numbers = names.map(name => name.split(':')[0]);
  const compact = numbers.join(' → ');
  if (textWidth(compact) <= width) return compact;
  return 'Nº ' + numbers.map(number => number.replace(/^Nº /, '')).join('→');
}

export function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function secondsLabel(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return s >= 60 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`;
}

export function wordmark(c: Canvas, x: number, y: number, p: Palette): number {
  return c.text(x, y, 'BRIMMELINE', { fg: p.accent, attr: BOLD });
}

/** Small-caps section label followed by a hairline rule. */
export function section(c: Canvas, x: number, y: number, w: number, label: string, p: Palette): void {
  const end = c.text(x, y, label.toUpperCase(), { fg: p.dim, attr: BOLD });
  if (end + 1 < x + w) c.hline(end + 1, y, x + w - end - 1, { fg: p.line });
}

export function keycap(c: Canvas, x: number, y: number, label: string, p: Palette, active = false): number {
  return c.text(x, y, ` ${label} `, active
    ? { fg: p.onAccent, bg: p.accent, attr: BOLD }
    : { fg: p.ink, bg: p.surface2, attr: BOLD });
}

/** Key hints laid out left-to-right, wrapping inside the rect. Returns rows used. */
export function hints(c: Canvas, area: Rect, items: readonly Hint[], p: Palette): number {
  let x = area.x;
  let y = area.y;
  for (const [key, label] of items) {
    const width = textWidth(key) + 2 + 1 + textWidth(label) + 2;
    if (x > area.x && x + width > area.x + area.w) {
      x = area.x;
      y++;
    }
    if (y >= area.y + area.h) break;
    x = keycap(c, x, y, key, p);
    x = c.text(x + 1, y, label, { fg: p.muted });
    x += 2;
  }
  return y - area.y + 1;
}

export function hintRows(width: number, items: readonly Hint[]): number {
  let x = 0;
  let rows = 1;
  for (const [key, label] of items) {
    const w = textWidth(key) + 2 + 1 + textWidth(label) + 2;
    if (x > 0 && x + w > width) {
      rows++;
      x = 0;
    }
    x += w;
  }
  return rows;
}

const EIGHTHS = ['', '▏', '▎', '▍', '▌', '▋', '▊', '▉'];

/** Smooth progress bar using eighth blocks. */
export function progress(c: Canvas, x: number, y: number, w: number, fraction: number, p: Palette, color = p.accent): void {
  const f = Math.max(0, Math.min(1, Number.isFinite(fraction) ? fraction : 0));
  const exact = f * w;
  const full = Math.floor(exact);
  const part = Math.floor((exact - full) * 8);
  for (let i = 0; i < w; i++) {
    if (i < full) c.set(x + i, y, '█', { fg: color, bg: p.surface2 });
    else if (i === full && part > 0) c.set(x + i, y, EIGHTHS[part], { fg: color, bg: p.surface2 });
    else c.set(x + i, y, ' ', { bg: p.surface2 });
  }
}

/** Quiet inline key hints (bright key + muted label, no filled pill spam). */
export function quietHints(c: Canvas, area: Rect, items: readonly Hint[], p: Palette, primaryFirst = false): number {
  let x = area.x;
  let y = area.y;
  items.forEach(([key, label], idx) => {
    const isPrimary = primaryFirst && idx === 0;
    const width = textWidth(key) + (isPrimary ? 2 : 0) + 1 + textWidth(label) + 2;
    if (x > area.x && x + width > area.x + area.w) {
      x = area.x;
      y++;
    }
    if (y >= area.y + area.h) return;
    if (isPrimary) {
      x = keycap(c, x, y, key, p, true);
      x = c.text(x + 1, y, label, { fg: p.body });
    } else {
      x = c.text(x, y, key, { fg: p.ink, attr: BOLD });
      x = c.text(x + 1, y, label, { fg: p.muted });
    }
    x += 2;
  });
  return y - area.y + 1;
}

export function quietHintRows(width: number, items: readonly Hint[], primaryFirst = false): number {
  let x = 0;
  let rows = 1;
  items.forEach(([key, label], idx) => {
    const isPrimary = primaryFirst && idx === 0;
    const w = textWidth(key) + (isPrimary ? 2 : 0) + 1 + textWidth(label) + 2;
    if (x > 0 && x + w > width) {
      rows++;
      x = 0;
    }
    x += w;
  });
  return rows;
}

/** Centered Swiss monograph page measure inside generous margins. */
export function folioBounds(canvasWidth: number, maxMeasure = 84): { x: number; w: number } {
  const usable = Math.max(52, canvasWidth - 4);
  const w = Math.min(usable, maxMeasure);
  return { x: Math.floor((canvasWidth - w) / 2), w };
}

/* ------------------------- Golden-ratio page rhythm ----------------------- */

export const PHI = (1 + Math.sqrt(5)) / 2;

/** First content row beneath the header rule: 1, 2, 3, then 5 blank rows as the page grows by phi. */
export function folioTop(height: number): number {
  return 2 + (height < 24 ? 1 : height < 24 * PHI ? 2 : height < 24 * PHI ** 2 ? 3 : 5);
}

/** Blank rows above a block of height `h` that leave spare space split 38.2% above, 61.8% below. */
export function phiOffset(room: number, h: number): number {
  return Math.max(0, Math.round((room - h) / PHI ** 2));
}

/** Blank rows above a block: 0 none, then small, medium and large. */
export type Gap = 0 | 1 | 2 | 3;
export interface FlowBlock { h: number; gap?: Gap }

/**
 * Blank rows for the small, medium and large gaps, roomiest first. Spacious steps are
 * consecutive Fibonacci numbers; each may fill only its share of the room, so the rest
 * stays open margin. Tight steps give up small gaps before large ones.
 */
const RHYTHM: readonly (readonly [s: number, m: number, l: number, share: number])[] = [
  [2, 3, 5, 1 / PHI],
  [1, 2, 3, 1 / Math.sqrt(PHI)],
  [1, 1, 2, 1],
  [1, 1, 1, 1],
  [0, 1, 1, 1],
  [0, 0, 1, 1],
  [0, 0, 0, Infinity],
];

/** Row offset of each block, in the roomiest rhythm that fits `room`, and the total height. */
export function phiFlow(room: number, blocks: readonly FlowBlock[]): { ys: number[]; h: number } {
  for (const [s, m, l, share] of RHYTHM) {
    const gaps = [0, s, m, l];
    let y = 0;
    const ys = blocks.map(({ h, gap = 0 }, i) => {
      if (i) y += gaps[gap];
      const at = y;
      y += h;
      return at;
    });
    if (y <= room * share) return { ys, h: y };
  }
  throw new Error('unreachable');
}

export interface CardLine { text: string; style: Style; gap?: Gap; max?: number; optional?: boolean }

/** Wrapped text lines in one phi flow. `top` is the preferred offset; a tall card moves up to fit. */
export function phiCard(
  c: Canvas, area: Rect, lines: readonly CardLine[], top?: number, align: 'center' | 'left' = 'center',
): void {
  const blocks = lines.filter(({ text }) => text).map((item) => {
    let rows = textWidth(item.text) <= area.w ? [item.text] : wrap(item.text, area.w);
    if (item.max && rows.length > item.max) {
      rows = [...rows.slice(0, item.max - 1), truncate(rows.slice(item.max - 1).join(' '), area.w)];
    }
    return { ...item, rows, h: rows.length };
  });
  for (let i = blocks.length - 1; i >= 0 && blocks.reduce((sum, b) => sum + b.h, 0) > area.h; i--) {
    if (blocks[i].optional) blocks.splice(i, 1);
  }
  const flow = phiFlow(area.h, blocks);
  const y = area.y + Math.max(0, Math.min(top ?? phiOffset(area.h, flow.h), area.h - flow.h));
  blocks.forEach(({ rows, style }, i) => rows.forEach((row, j) => {
    const at = y + flow.ys[i] + j;
    if (at >= area.y + area.h) return;
    if (align === 'left') c.text(area.x, at, row, style, area.w);
    else c.center(area.x, area.w, at, row, style);
  }));
}

/** Persistent `BRIMMELINE vX.Y.Z` running header with booktabs heavy top rule (or drill progress rule). */
export function folioHeader(
  c: Canvas,
  p: Palette,
  x: number,
  w: number,
  version: string,
  right = '',
  progressFrac?: number,
): void {
  const brand = `BRIMMELINE`;
  const ver = version ? ` v${version}` : '';
  const bx = c.text(x, 0, brand, { fg: p.accent, attr: BOLD });
  const end = ver && w >= 62 ? c.text(bx, 0, ver, { fg: p.dim }) : bx;
  const maxRight = Math.max(0, x + w - end - 2);
  if (right && maxRight > 0) {
    const rightText = truncate(right, maxRight);
    c.text(x + w - textWidth(rightText), 0, rightText, { fg: p.muted });
  }
  if (progressFrac !== undefined) {
    const f = Math.max(0, Math.min(1, Number.isFinite(progressFrac) ? progressFrac : 0));
    const filled = Math.round(w * f);
    if (filled > 0) c.hline(x, 1, filled, { fg: p.accent }, '━');
    if (filled < w) c.hline(x + filled, 1, w - filled, { fg: p.chartLink }, '─');
  } else {
    c.hline(x, 1, w, { fg: p.chartLink }, '━');
  }
}

/** Light `booktabs` horizontal midrule beneath column headings. */
export function booktabsMidrule(c: Canvas, x: number, y: number, w: number, p: Palette): void {
  c.hline(x, y, w, { fg: p.chartLink }, '─');
}

/** Heavy `booktabs` horizontal bottomrule closing a table or monograph ledger. */
export function booktabsBottomrule(c: Canvas, x: number, y: number, w: number, p: Palette): void {
  c.hline(x, y, w, { fg: p.chartLink }, '━');
}

/** Quiet borderless typographic footer (no bottom rule, no fake keycaps). Returns the top blank separator row. */
export function folioFooter(c: Canvas, p: Palette, x: number, w: number, items: readonly Hint[]): number {
  const rows = quietHintRows(w, items, false);
  const top = c.height - rows;
  quietHints(c, { x, y: top, w, h: rows }, items, p, false);
  return top - 1;
}

/** Top chrome: wordmark-ish title at left, status at right, booktabs top rule beneath. */
export function header(c: Canvas, p: Palette, left: string, right = ''): void {
  const { x, w } = folioBounds(c.width, 84);
  const leftText = truncate(left, Math.max(12, w - 2 - Math.min(textWidth(right), Math.floor(w / 2))));
  const end = c.text(x, 0, leftText, { fg: left.startsWith('BRIMMELINE') ? p.accent : p.ink, attr: BOLD });
  const rightText = truncate(right, Math.max(0, x + w - end - 2));
  if (rightText) c.text(x + w - textWidth(rightText), 0, rightText, { fg: p.muted });
  c.hline(x, 1, w, { fg: p.chartLink }, '━');
}

/** Bottom chrome: borderless quiet typographic hints anchored to the folio edge. Returns the blank row above hints. */
export function footer(c: Canvas, p: Palette, items: readonly Hint[], primaryFirst = false): number {
  const { x, w } = folioBounds(c.width, 84);
  const rows = quietHintRows(w, items, primaryFirst);
  const top = c.height - rows;
  quietHints(c, { x, y: top, w, h: rows }, items, p, primaryFirst);
  return top - 1;
}

export interface DumbbellRow {
  label: string;
  beforeMs: number;
  afterMs: number;
  sample?: boolean;
}

/**
 * Paired dumbbell: ○ before ──── ● after on a shared millisecond axis.
 * Left of the track is the row label; right of it, the values and the change.
 */
export function dumbbell(c: Canvas, area: Rect, rows: readonly DumbbellRow[], p: Palette): number {
  if (!rows.length || area.w < 30) return 0;
  const labelW = Math.min(12, Math.max(...rows.map((r) => textWidth(r.label))) + 1);
  const valueW = 22;
  const trackX = area.x + labelW + 1;
  const trackW = Math.max(8, area.w - labelW - valueW - 2);
  const values = rows.flatMap((r) => [r.beforeMs, r.afterMs]);
  const lo = Math.floor((Math.min(...values) - 15) / 10) * 10;
  const hi = Math.ceil((Math.max(...values) + 15) / 10) * 10;
  const at = (ms: number) => trackX + Math.round((ms - lo) / (hi - lo) * (trackW - 1));
  let y = area.y;
  for (const row of rows) {
    if (y >= area.y + area.h - 1) break;
    c.text(area.x, y, truncate(row.label, labelW), { fg: row.sample ? p.dim : p.body });
    c.hline(trackX, y, trackW, { fg: p.line }, '┈');
    const b = at(row.beforeMs);
    const a = at(row.afterMs);
    const delta = Math.round(row.afterMs - row.beforeMs);
    const linkColor = row.sample ? p.chartLink : delta < 0 ? p.good : delta > 0 ? p.danger : p.chartLink;
    for (let x = Math.min(a, b) + 1; x < Math.max(a, b); x++) c.set(x, y, '━', { fg: linkColor });
    c.set(b, y, '○', { fg: p.chartBefore, attr: BOLD });
    c.set(a, y, '●', { fg: row.sample ? p.dim : p.chartAfter, attr: BOLD });
    const sign = delta < 0 ? '−' : delta > 0 ? '+' : '±';
    const text = `${Math.round(row.beforeMs)}→${Math.round(row.afterMs)} ms ${sign}${Math.abs(delta)}`;
    c.text(trackX + trackW + 2, y, text, { fg: row.sample ? p.dim : delta < 0 ? p.good : p.body }, valueW);
    y++;
  }
  // Axis
  c.text(trackX, y, `${lo} ms`, { fg: p.dim });
  const hiLabel = `${hi} ms`;
  c.text(trackX + trackW - textWidth(hiLabel), y, hiLabel, { fg: p.dim });
  const legend = '○ before  ● after';
  if (trackW > 34) c.center(trackX, trackW, y, legend, { fg: p.dim });
  return y - area.y + 1;
}

/** 5-row block glyphs for the probe stimulus and other large labels. */
const BIG: Record<string, string[]> = {
  L: ['██    ', '██    ', '██    ', '██    ', '██████'],
  R: ['█████ ', '██  ██', '█████ ', '██ ██ ', '██  ██'],
  '+': ['      ', '  ██  ', '██████', '  ██  ', '      '],
};

export function bigGlyph(c: Canvas, x: number, y: number, ch: string, color: number): void {
  const rows = BIG[ch];
  if (!rows) return;
  rows.forEach((row, dy) => {
    [...row].forEach((cell, dx) => {
      if (cell !== ' ') c.set(x + dx, y + dy, '█', { fg: color });
    });
  });
}

export const BIG_GLYPH_SIZE = { w: 6, h: 5 } as const;

/** 5-row block font for problems and Stroop words. */
const FONT: Record<string, string[]> = {
  '0': ['███', '█ █', '█ █', '█ █', '███'],
  '1': [' █ ', '██ ', ' █ ', ' █ ', '███'],
  '2': ['███', '  █', '███', '█  ', '███'],
  '3': ['███', '  █', '███', '  █', '███'],
  '4': ['█ █', '█ █', '███', '  █', '  █'],
  '5': ['███', '█  ', '███', '  █', '███'],
  '6': ['███', '█  ', '███', '█ █', '███'],
  '7': ['███', '  █', '  █', '  █', '  █'],
  '8': ['███', '█ █', '███', '█ █', '███'],
  '9': ['███', '█ █', '███', '  █', '███'],
  '+': ['   ', ' █ ', '███', ' █ ', '   '],
  '-': ['   ', '   ', '███', '   ', '   '],
  '×': ['   ', '█ █', ' █ ', '█ █', '   '],
  '÷': [' █ ', '   ', '███', '   ', ' █ '],
  '=': ['   ', '███', '   ', '███', '   '],
  '?': ['███', '  █', ' ██', '   ', ' █ '],
  '_': ['   ', '   ', '   ', '   ', '███'],
  ' ': ['  ', '  ', '  ', '  ', '  '],
  R: ['██ ', '█ █', '██ ', '█ █', '█ █'],
  E: ['███', '█  ', '██ ', '█  ', '███'],
  D: ['██ ', '█ █', '█ █', '█ █', '██ '],
  B: ['██ ', '█ █', '██ ', '█ █', '██ '],
  L: ['█  ', '█  ', '█  ', '█  ', '███'],
  U: ['█ █', '█ █', '█ █', '█ █', '███'],
  G: ['███', '█  ', '█ █', '█ █', '███'],
  N: ['█  █', '██ █', '█ ██', '█  █', '█  █'],
  O: ['███', '█ █', '█ █', '█ █', '███'],
};

export const BIG_TEXT_HEIGHT = 5;

export function bigTextWidth(text: string): number {
  let w = 0;
  for (const ch of text) w += (FONT[ch]?.[0].length ?? 3) + 1;
  return Math.max(0, w - 1);
}

/** Draw block text; unknown glyphs fall back to a blank cell. Returns the width drawn. */
export function bigText(c: Canvas, x: number, y: number, text: string, color: number): number {
  let col = x;
  for (const ch of text) {
    const glyph = FONT[ch] ?? FONT[' '];
    glyph.forEach((row, dy) => {
      [...row].forEach((cell, dx) => {
        if (cell !== ' ') c.set(col + dx, y + dy, '█', { fg: color });
      });
    });
    col += glyph[0].length + 1;
  }
  return col - x - 1;
}
