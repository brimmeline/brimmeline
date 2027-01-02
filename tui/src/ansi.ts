/**
 * A tiny cell canvas plus a diffing truecolor renderer.
 *
 * Every frame is painted into an off-screen Canvas, then only the cells that
 * changed since the previous frame are written, wrapped in synchronized-output
 * markers (DEC mode 2026) so terminals that support it swap the frame atomically.
 * All glyphs used by the TUI are single-width, so one code point == one column.
 */

export const BOLD = 1;
export const DIM = 2;
export const ITALIC = 4;
export const UNDERLINE = 8;
export const STRIKE = 16;

export interface Style {
  fg?: number;
  bg?: number;
  attr?: number;
}

export class Canvas {
  readonly width: number;
  readonly height: number;
  readonly chars: string[];
  readonly fg: Int32Array;
  readonly bg: Int32Array;
  readonly attr: Uint8Array;

  constructor(width: number, height: number, bg = 0, fg = 0xffffff) {
    this.width = Math.max(0, width);
    this.height = Math.max(0, height);
    const size = this.width * this.height;
    this.chars = new Array<string>(size).fill(' ');
    this.fg = new Int32Array(size).fill(fg);
    this.bg = new Int32Array(size).fill(bg);
    this.attr = new Uint8Array(size);
  }

  clear(bg: number, fg: number): void {
    this.chars.fill(' ');
    this.fg.fill(fg);
    this.bg.fill(bg);
    this.attr.fill(0);
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  set(x: number, y: number, ch: string, style: Style = {}): void {
    if (!this.inBounds(x, y)) return;
    const i = y * this.width + x;
    this.chars[i] = ch;
    if (style.fg !== undefined) this.fg[i] = style.fg;
    if (style.bg !== undefined) this.bg[i] = style.bg;
    this.attr[i] = style.attr ?? 0;
  }

  /** Paint only the background, keeping glyphs. */
  tint(x: number, y: number, w: number, h: number, bg: number): void {
    for (let row = Math.max(0, y); row < Math.min(this.height, y + h); row++) {
      for (let col = Math.max(0, x); col < Math.min(this.width, x + w); col++) this.bg[row * this.width + col] = bg;
    }
  }

  fill(x: number, y: number, w: number, h: number, ch: string, style: Style = {}): void {
    for (let row = y; row < y + h; row++) for (let col = x; col < x + w; col++) this.set(col, row, ch, style);
  }

  /** Write a string; returns the column after the last glyph. Clips at maxWidth. */
  text(x: number, y: number, str: string, style: Style = {}, maxWidth = Infinity): number {
    let col = x;
    const limit = Math.min(this.width, x + maxWidth);
    for (const ch of str) {
      if (col >= limit) break;
      this.set(col, y, ch, style);
      col++;
    }
    return col;
  }

  /** Centre a string within [x, x + w). */
  center(x: number, w: number, y: number, str: string, style: Style = {}): number {
    const len = textWidth(str);
    return this.text(x + Math.max(0, Math.floor((w - len) / 2)), y, str, style, w);
  }

  hline(x: number, y: number, w: number, style: Style, ch = '─'): void {
    for (let col = x; col < x + w; col++) this.set(col, y, ch, style);
  }

  box(x: number, y: number, w: number, h: number, style: Style, heavy = false): void {
    if (w < 2 || h < 2) return;
    const [tl, tr, bl, br, hz, vt] = heavy ? ['┏', '┓', '┗', '┛', '━', '┃'] : ['┌', '┐', '└', '┘', '─', '│'];
    this.set(x, y, tl, style);
    this.set(x + w - 1, y, tr, style);
    this.set(x, y + h - 1, bl, style);
    this.set(x + w - 1, y + h - 1, br, style);
    for (let col = x + 1; col < x + w - 1; col++) {
      this.set(col, y, hz, style);
      this.set(col, y + h - 1, hz, style);
    }
    for (let row = y + 1; row < y + h - 1; row++) {
      this.set(x, row, vt, style);
      this.set(x + w - 1, row, vt, style);
    }
  }
}

export function textWidth(str: string): number {
  let n = 0;
  for (const _ of str) n++;
  return n;
}

export function truncate(str: string, width: number): string {
  if (width <= 0) return '';
  const chars = [...str];
  return chars.length <= width ? str : chars.slice(0, Math.max(0, width - 1)).join('') + '…';
}

export function padEnd(str: string, width: number): string {
  const len = textWidth(str);
  return len >= width ? truncate(str, width) : str + ' '.repeat(width - len);
}

/** Greedy word wrap that keeps words intact when they fit. */
export function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/u).filter(Boolean)) {
      if (!line) line = word;
      else if (textWidth(line) + 1 + textWidth(word) <= width) line += ' ' + word;
      else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines;
}

function srgbToLinear(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function linearToSrgb(c: number): number {
  const clamped = Math.max(0, Math.min(1, c));
  const s = clamped <= 0.0031308 ? clamped * 12.92 : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.round(Math.max(0, Math.min(255, s * 255)));
}

function rgbToOklab(rgb: number): [number, number, number] {
  const r = srgbToLinear((rgb >> 16) & 255);
  const g = srgbToLinear((rgb >> 8) & 255);
  const b = srgbToLinear(rgb & 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ];
}

function oklabToRgb(L: number, a: number, b: number): number {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  const r = linearToSrgb(+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
  const g = linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
  const bl = linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s);
  return (r << 16) | (g << 8) | bl;
}

/** Perceptual OKLab colour blend so warm forged steel & sand mid-tones never go muddy. */
export function mixOklab(a: number, b: number, t: number): number {
  if (t <= 0 || a === b) return a;
  if (t >= 1) return b;
  const [L0, a0, b0] = rgbToOklab(a);
  const [L1, a1, b1] = rgbToOklab(b);
  return oklabToRgb(L0 + (L1 - L0) * t, a0 + (a1 - a0) * t, b0 + (b1 - b0) * t);
}

/** Monotonic linear sRGB channel blend (preserves per-channel range bounds). */
export function mix(a: number, b: number, t: number): number {
  const k = Math.max(0, Math.min(1, t));
  const r = ((a >> 16) & 255) + ((((b >> 16) & 255) - ((a >> 16) & 255)) * k);
  const g = ((a >> 8) & 255) + ((((b >> 8) & 255) - ((a >> 8) & 255)) * k);
  const bl = (a & 255) + (((b & 255) - (a & 255)) * k);
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
}

/** Quantize RGB into coarse buckets during motion so DiffRenderer skips near-identical shades. */
export function quantizeRgb(color: number, step = 16): number {
  const q = (v: number) => Math.min(255, Math.round(v / step) * step);
  return (q((color >> 16) & 255) << 16) | (q((color >> 8) & 255) << 8) | q(color & 255);
}

export type ColorMode = 'truecolor' | '256' | 'mono';

export function detectColorMode(env: Record<string, string | undefined> = process.env): ColorMode {
  if (env.NO_COLOR) return 'mono';
  const ct = (env.COLORTERM ?? '').toLowerCase();
  if (ct === 'truecolor' || ct === '24bit') return 'truecolor';
  if (env.REX_BLOCK || env.KITTY_WINDOW_ID || env.GHOSTTY_RESOURCES_DIR || env.WT_SESSION) return 'truecolor';
  const prog = (env.TERM_PROGRAM ?? '').toLowerCase();
  if (prog === 'iterm.app' || prog === 'wezterm' || prog === 'ghostty' || prog === 'rex' || prog === 'vscode') return 'truecolor';
  const term = (env.TERM ?? '').toLowerCase();
  if (term === 'dumb') return 'mono';
  if (term.includes('256color')) return '256';
  return 'truecolor';
}

function rgbToAnsi256(color: number): number {
  const r = (color >> 16) & 255;
  const g = (color >> 8) & 255;
  const b = color & 255;
  if (Math.abs(r - g) < 10 && Math.abs(g - b) < 10) {
    if (r < 8) return 16;
    if (r > 248) return 231;
    return Math.round(((r - 8) / 247) * 24) + 232;
  }
  const ri = Math.round((r / 255) * 5);
  const gi = Math.round((g / 255) * 5);
  const bi = Math.round((b / 255) * 5);
  return 16 + 36 * ri + 6 * gi + bi;
}

export function hex(color: number): string {
  return '#' + color.toString(16).padStart(6, '0');
}

const ESC = '\x1b[';

function colorSgr(prefix: '38' | '48', color: number, mode: ColorMode): string {
  if (mode === 'truecolor') {
    return `${prefix};2;${(color >> 16) & 255};${(color >> 8) & 255};${color & 255}`;
  }
  if (mode === '256') return `${prefix};5;${rgbToAnsi256(color)}`;
  return '';
}

function sgrDelta(
  fg: number,
  bg: number,
  attr: number,
  lastFg: number,
  lastBg: number,
  lastAttr: number,
  mode: ColorMode = 'truecolor',
): string {
  if (attr !== lastAttr) {
    let code = '0';
    if (attr & BOLD) code += ';1';
    if (attr & DIM) code += ';2';
    if (attr & ITALIC) code += ';3';
    if (attr & UNDERLINE) code += ';4';
    if (attr & STRIKE) code += ';9';
    if (mode !== 'mono') {
      code += `;${colorSgr('38', fg, mode)};${colorSgr('48', bg, mode)}`;
    }
    return `${ESC}${code}m`;
  }
  if (mode === 'mono') return '';
  const parts: string[] = [];
  if (fg !== lastFg) parts.push(colorSgr('38', fg, mode));
  if (bg !== lastBg) parts.push(colorSgr('48', bg, mode));
  return parts.length ? `${ESC}${parts.join(';')}m` : '';
}

export const TERM = {
  altScreenOn: `${ESC}?1049h`,
  altScreenOff: `${ESC}?1049l`,
  hideCursor: `${ESC}?25l`,
  showCursor: `${ESC}?25h`,
  clear: `${ESC}2J${ESC}H`,
  reset: `${ESC}0m`,
  syncStart: `${ESC}?2026h`,
  syncEnd: `${ESC}?2026l`,
  wrapOff: `${ESC}?7l`,
  wrapOn: `${ESC}?7h`,
  pasteOn: `${ESC}?2004h`,
  pasteOff: `${ESC}?2004l`,
  focusOn: `${ESC}?1004h`,
  focusOff: `${ESC}?1004l`,
} as const;

/** Produces the minimal escape stream that turns the previous frame into the next one. */
export class DiffRenderer {
  private prev: Canvas | null = null;
  private readonly mode: ColorMode;

  constructor(mode: ColorMode = 'truecolor') {
    this.mode = mode;
  }

  invalidate(): void {
    this.prev = null;
  }

  frame(next: Canvas): string {
    const prev = this.prev && this.prev.width === next.width && this.prev.height === next.height ? this.prev : null;
    let out = prev ? '' : TERM.clear;
    let cursorX = -1;
    let cursorY = -1;
    let lastFg = -1;
    let lastBg = -1;
    let lastAttr = -1;
    for (let y = 0; y < next.height; y++) {
      for (let x = 0; x < next.width; x++) {
        const i = y * next.width + x;
        const ch = next.chars[i];
        const fg = next.fg[i];
        const bg = next.bg[i];
        const attr = next.attr[i];
        if (prev && prev.chars[i] === ch && prev.fg[i] === fg && prev.bg[i] === bg && prev.attr[i] === attr) continue;
        if (cursorX !== x || cursorY !== y) {
          if (cursorY === y && x > cursorX) {
            const dx = x - cursorX;
            out += dx === 1 ? `${ESC}C` : `${ESC}${dx}C`;
          } else {
            out += `${ESC}${y + 1};${x + 1}H`;
          }
        }
        if (fg !== lastFg || bg !== lastBg || attr !== lastAttr) {
          out += sgrDelta(fg, bg, attr, lastFg, lastBg, lastAttr, this.mode);
          lastFg = fg;
          lastBg = bg;
          lastAttr = attr;
        }
        out += ch;
        cursorX = x + 1;
        cursorY = y;
      }
    }
    this.prev = next;
    return out ? TERM.syncStart + out + TERM.reset + TERM.syncEnd : '';
  }
}

/** Plain-text (optionally truecolor) dump of a canvas, for non-interactive output. */
export function canvasToString(canvas: Canvas, color: boolean): string {
  const lines: string[] = [];
  for (let y = 0; y < canvas.height; y++) {
    let line = '';
    let last = '';
    for (let x = 0; x < canvas.width; x++) {
      const i = y * canvas.width + x;
      if (color) {
        const code = sgr(canvas.fg[i], canvas.bg[i], canvas.attr[i]);
        if (code !== last) line += code;
        last = code;
      }
      line += canvas.chars[i];
    }
    lines.push(color ? line + TERM.reset : line.replace(/\s+$/u, ''));
  }
  return lines.join('\n');
}
