import { BOLD, type Canvas, textWidth, truncate } from './ansi.ts';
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
  return c.text(x, y, 'B R I M M E L I N E', { fg: p.accent, attr: BOLD });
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

/** Top chrome: wordmark-ish title at left, status at right, hairline beneath. */
export function header(c: Canvas, p: Palette, left: string, right = ''): void {
  c.text(2, 0, '◖', { fg: p.accent });
  const leftText = truncate(left, Math.max(12, c.width - 8 - Math.min(textWidth(right), Math.floor(c.width / 2))));
  const end = c.text(4, 0, leftText, { fg: p.ink, attr: BOLD });
  const rightText = truncate(right, Math.max(0, c.width - end - 4));
  if (rightText) c.text(c.width - 2 - textWidth(rightText), 0, rightText, { fg: p.muted });
  c.hline(0, 1, c.width, { fg: p.line });
}

/** Bottom chrome: hairline then hints. Returns the first row used. */
export function footer(c: Canvas, p: Palette, items: readonly Hint[]): number {
  const rows = hintRows(c.width - 4, items);
  const top = c.height - rows;
  c.hline(0, top - 1, c.width, { fg: p.line });
  hints(c, { x: 2, y: top, w: c.width - 4, h: rows }, items, p);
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
