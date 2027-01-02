import { BOLD, ITALIC, UNDERLINE, type Canvas, type Style, textWidth, truncate, wrap } from '../ansi.ts';
import type { ReadingWordToken } from '../core.ts';
import { brailleTextWidth, drawBrailleRight } from '../plateGlyphs.ts';
import type { Palette } from '../theme.ts';
import { PHI, type Rect } from '../ui.ts';
import { drillTop } from './drillBase.ts';

/** Text measure shared by the reading drills: Synthesis, Rhetoric and Diction. */
export function readingMeasure(area: Rect): { x: number; w: number } {
  const w = Math.min(area.w, 72);
  return { x: area.x + Math.floor((area.w - w) / 2), w };
}

/** A paced passage: cached word layout, follow-the-reader scrolling, and the word-by-word underline. */
export class PacedText {
  /** Lines scrolled away from the pacer while paused. */
  private scroll = 0;
  private min = 0;
  private max = 0;
  private cache: {
    tokens: readonly ReadingWordToken[];
    width: number;
    placed: { line: number; col: number; max: number }[];
    quoteLines: Set<number>;
    lines: number;
  } | null = null;

  get scrolls(): boolean { return this.max > this.min; }
  follow(): void { this.scroll = 0; }
  scrollBy(step: number): void { this.scroll = Math.max(this.min, Math.min(this.max, this.scroll + step)); }

  /** Advancing the highlight does not re-wrap the passage. */
  layout(tokens: readonly ReadingWordToken[], width: number) {
    if (this.cache?.tokens === tokens && this.cache.width === width) return this.cache;
    let line = 0;
    let col = 0;
    let paragraph = tokens[0]?.paragraphIndex ?? 0;
    const quoteLines = new Set<number>();
    const placed = tokens.map((token) => {
      if (token.paragraphIndex !== paragraph) {
        line += 2;
        col = 0;
        paragraph = token.paragraphIndex;
      }
      const indent = token.quote ? 2 : 0;
      const max = Math.max(8, width - indent);
      const size = Math.min(max, textWidth(token.text));
      if (col > 0 && col + 1 + size > max) {
        line++;
        col = 0;
      } else if (col > 0) col++;
      if (token.quote) quoteLines.add(line);
      const at = { line, col: indent + col, max };
      col += size;
      return at;
    });
    this.cache = { tokens, width, placed, quoteLines, lines: line + 1 };
    return this.cache;
  }

  /** Draws the visible lines and returns the scroll hint, '' when everything fits. */
  draw(c: Canvas, area: Rect, tokens: readonly ReadingWordToken[], index: number, p: Palette): string {
    const { placed, quoteLines, lines } = this.layout(tokens, area.w);
    const last = Math.max(0, lines - area.h);
    const active = placed[Math.min(index, placed.length - 1)]?.line ?? 0;
    const follow = Math.max(0, Math.min(last, active - Math.floor(area.h / 2)));
    this.min = -follow;
    this.max = last - follow;
    this.scrollBy(0);
    const top = follow + this.scroll;
    for (let r = 0; r < area.h; r++) if (quoteLines.has(top + r)) c.set(area.x, area.y + r, '│', { fg: p.dim });
    tokens.forEach((token, i) => {
      const pos = placed[i];
      const row = pos.line - top;
      if (row < 0 || row >= area.h) return;
      const style: Style = i === index ? { fg: p.accent, attr: BOLD | UNDERLINE }
        : i < index ? { fg: p.dim }
        : {
            fg: token.heading ? p.ink : p.body,
            attr: (token.heading ? BOLD : 0) | (token.quote ? ITALIC : 0),
          };
      c.text(area.x + pos.col, area.y + row, truncate(token.text, pos.max), style);
    });
    return [top > 0 && '↑', top < last && '↓', last > 0 && 'more'].filter(Boolean).join(' ');
  }
}

export interface EditorialPage {
  /** Everything beneath the title block, footer rows included. */
  body: Rect;
  passage: Rect;
  /** First of the two footer rows. */
  footY: number;
  /** Whether the pace is set in display numerals; otherwise it shares the title row. */
  large: boolean;
}

/**
 * The page both reading drills share: bold title over a muted source line, the live pace in
 * display numerals at the right edge, then the passage and two footer rows. Placement depends
 * on the passage alone, so the title holds its row from the first stage to the last.
 */
export function editorialPage(
  c: Canvas, area: Rect, p: Palette, text: { title: string; subtitle?: string }, passageLines: number, wpm: number | null,
): EditorialPage {
  const { x, w } = readingMeasure(area);
  const large = w >= 64 && area.h >= 14;
  const gap = c.height >= 24 * PHI ? 2 : 1;
  const head = large ? 3 : text.subtitle && area.h >= 11 ? 2 : 1;
  const fixed = head + 2 * gap + 2;
  const rows = Math.max(1, Math.min(passageLines, area.h - fixed));
  const y = area.y + Math.max(0, Math.min(drillTop(c, fixed + passageLines), area.h - fixed - rows));

  const pace = wpm === null ? '' : String(Math.round(wpm));
  const paceW = large ? brailleTextWidth('000') + 4 : pace.length + 4;
  const textW = w - paceW - 2;
  c.text(x, y, truncate(text.title, textW), { fg: p.ink, attr: BOLD });
  if (text.subtitle && head > 1) {
    wrap(text.subtitle, textW).slice(0, head - 1)
      .forEach((row, i) => c.text(x, y + 1 + i, truncate(row, textW), { fg: p.muted }));
  }
  if (pace && large) {
    drawBrailleRight(c, x + w - 4, y, pace, p.accent);
    c.text(x + w - 3, y + 2, 'WPM', { fg: p.muted });
  } else if (pace) {
    c.text(c.text(x + w - paceW, y, pace, { fg: p.accent, attr: BOLD }) + 1, y, 'WPM', { fg: p.muted });
  }
  const top = y + head + gap;
  return {
    body: { x, y: top, w, h: area.y + area.h - top },
    passage: { x, y: top, w, h: rows },
    footY: top + rows + gap,
    large,
  };
}

/** The two quiet rows beneath a passage: progress with any scroll hint, then pace settings. */
export function editorialFoot(c: Canvas, page: EditorialPage, p: Palette, progress: string, hint: string, pace: string): void {
  const { x, w } = page.passage;
  c.text(x, page.footY, truncate(progress, w), { fg: p.body });
  if (textWidth(progress) + 2 + textWidth(hint) <= w) c.text(x + w - textWidth(hint), page.footY, hint, { fg: p.dim });
  c.text(x, page.footY + 1, truncate(pace, w), { fg: p.accent });
}
