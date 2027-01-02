import { BOLD, type Canvas, textWidth, truncate, wrap } from '../ansi.ts';
import type { App, Screen } from '../app.ts';
import {
  availableSurfaces,
  computeRoutineStats,
  describeRunPlan,
  evaluateMeasuredPair,
  filterSessionsBySurface,
  formatSurfaceLabel,
  formatSurfaceShort,
  formatTierLabel,
  resolveDrillTier,
  resolveKeybindings,
  resolveSessionSurface,
  ROUTINES,
  type AppSurface,
  type SessionRecord,
} from '../core.ts';
import { CHLADNI_MODES } from '../../../app/src/core/chladniModes.ts';
import { navigationKey, isChar, type Key } from '../input.ts';
import {
  drawBrailleText, drawSeal, drawSparklineTrend, drawUpgradedDumbbell, LADDER_ROMAN, ladderPresetForCount, renderSeal,
} from '../plateGlyphs.ts';
import {
  booktabsBottomrule, booktabsMidrule, type DumbbellRow, folioBounds, folioFooter, folioHeader, folioTop, type Hint, PHI, SHORT_NAMES,
} from '../ui.ts';
import type { Palette } from '../theme.ts';

const stamp = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short' });

/** Open ring for a session with no completed exercise. */
export const PARTIAL_SEAL = ['⠀⣠⠤⠤⠤⣄⠀', '⢸⠁⠀⠀⠈⡇', '⢸⡀⠀⠀⢀⡇', '⠀⠙⠒⠒⠒⠋⠀'] as const;

const tabs = ['Sessions', 'Reaction', 'Routines'];

/**
 * Running header for the shell screens. folioHeader drops the version below 62 columns to
 * leave room for drill titles; shell titles are short, so the version always stays here.
 */
export function shellHeader(c: Canvas, p: Palette, x: number, w: number, version: string, right = ''): void {
  const brandW = textWidth(`BRIMMELINE v${version}`);
  folioHeader(c, p, x, w, version, truncate(right, Math.max(0, w - brandW - 2)));
  c.text(x + textWidth('BRIMMELINE'), 0, ` v${version}`, { fg: p.dim });
}

function change(ms: number): string {
  const d = Math.round(ms);
  return `${d < 0 ? '−' : d > 0 ? '+' : '±'}${Math.abs(d)} ms`;
}

function sessionWhen(s: SessionRecord, showSurface: boolean): string {
  const when = Number.isFinite(Date.parse(s.completedAtIso)) ? stamp.format(new Date(s.completedAtIso)) : s.completedAtIso;
  return truncate(showSurface ? `${when} · ${formatSurfaceShort(resolveSessionSurface(s))}` : when, 24);
}

/** One ledger record. `width` is the SESSION column, which holds every line but the date. */
function sessionRows(s: SessionRecord, width: number, height: number) {
  const plan = describeRunPlan(s.routineId, s.drillSummaries.map((d) => d.drillId));
  const pair = evaluateMeasuredPair(s);
  const details = [
    s.readinessBefore !== null ? `ready ${s.readinessBefore}→${s.readinessAfter ?? '·'}`
      : s.readinessAfter !== null ? `rated ${s.readinessAfter}/5` : '',
    pair.eligible ? `Δ ${change(pair.deltaMs)}` : '',
    s.earlyExit ? 'partial' : '',
  ].filter(Boolean).join('  ');
  const metrics = s.drillSummaries.map((d) => {
    const tier = resolveDrillTier(d);
    const label = d.metricLabel || 'No score';
    // A single exercise is already named on the line above.
    if (s.drillSummaries.length === 1 && plan === SHORT_NAMES[d.drillId]) return tier ? `${formatTierLabel(tier)}: ${label}` : label;
    return `${SHORT_NAMES[d.drillId]}${tier ? ` (${formatTierLabel(tier)})` : ''}: ${label}`;
  });
  const lines = metrics.flatMap((metric) => wrap(metric, width));
  const available = height - 1 - Number(!!details);
  return {
    plan, details, faster: pair.eligible && pair.deltaMs < 0,
    lines: lines.length <= available ? lines : metrics.map((metric) => truncate(metric, width)),
  };
}

/** Session history read straight from the shared v2 sessions.json. */
export class HistoryScreen implements Screen {
  private readonly app: App;
  private readonly allSessions: SessionRecord[];
  private readonly surfaces: AppSurface[];
  private scope: AppSurface | 'all';
  private tab = 0;
  private scroll = 0;
  private width = 37;
  private height = 14;
  /** Blank rows between records. */
  private gap = 0;
  private last = 0;

  constructor(app: App) {
    this.app = app;
    this.allSessions = app.sessions().sort((a, b) => Date.parse(b.completedAtIso) - Date.parse(a.completedAtIso));
    this.surfaces = availableSurfaces(this.allSessions);
    this.scope = this.surfaces.length > 1 && this.surfaces.includes('tui') ? 'tui' : 'all';
  }

  private get sessions(): SessionRecord[] {
    return filterSessionsBySurface(this.allSessions, this.scope);
  }

  private get mixedSurfaces(): boolean {
    return this.surfaces.length > 1;
  }

  nextFrame(): number | null {
    return null;
  }

  key(k: Key): void {
    k = navigationKey(k, resolveKeybindings(this.app.prefs).vimNav);
    if (k.name === 'escape' || isChar(k, 'y', 'q') || k.name === 'enter') return this.app.openLauncher();
    if (this.mixedSurfaces && isChar(k, 's')) {
      const order: readonly (AppSurface | 'all')[] = ['all', ...this.surfaces];
      this.scope = order[(order.indexOf(this.scope) + 1) % order.length];
      this.scroll = 0;
      return;
    }
    if (k.name === 'left') this.tab = (this.tab + tabs.length - 1) % tabs.length;
    if (k.name === 'right') this.tab = (this.tab + 1) % tabs.length;
    if (this.tab !== 0) return;
    if (k.name === 'home') this.scroll = 0;
    if (k.name === 'end') this.scroll = this.last;
    if (k.name === 'up') this.scroll = Math.max(0, this.scroll - 1);
    if (k.name === 'down') this.scroll = Math.min(this.last, this.scroll + 1);
    if (k.name === 'pageup') this.scroll = Math.max(0, this.scroll - this.pageSize(this.scroll - 1, -1));
    if (k.name === 'pagedown') this.scroll = Math.min(this.last, this.scroll + this.pageSize(this.scroll, 1));
  }

  // Count complete records from either edge, even for multiple keys between frames.
  private pageSize(start: number, direction: 1 | -1): number {
    const list = this.sessions;
    let remaining = this.height + this.gap;
    let count = 0;
    for (let i = start; i >= 0 && i < list.length; i += direction) {
      const row = sessionRows(list[i], this.width, this.height);
      remaining -= 1 + Number(!!row.details) + row.lines.length + this.gap;
      if (remaining < 0) break;
      count++;
    }
    return Math.max(1, count);
  }

  render(c: Canvas): void {
    const p = this.app.palette;
    const list = this.sessions;
    const { x, w } = folioBounds(c.width);
    const right = x + w;
    shellHeader(c, p, x, w, this.app.version, `HISTORY · ${list.length} session${list.length === 1 ? '' : 's'}`);
    const scopeHint: Hint[] = this.mixedSurfaces ? [['S', 'device']] : [];
    const bottom = folioFooter(c, p, x, w, this.tab === 0
      ? [['↑↓', 'scroll'], ['PgUp/PgDn', 'page'], ...scopeHint, ['Esc', 'back'], ['T', 'theme']]
      : [...scopeHint, ['Esc', 'back'], ['T', 'theme']]);

    // 60×20 gives its breathing rows to records; taller pages open up by phi.
    const airy = c.height >= 28;
    const tabY = c.height < 24 ? 2 : c.height < 30 ? 3 : folioTop(c.height);
    let tabX = x;
    tabs.forEach((name, i) => {
      const active = i === this.tab;
      c.text(tabX, tabY, name, { fg: active ? p.ink : p.muted, attr: active ? BOLD : 0 });
      if (active) c.hline(tabX, tabY + 1, textWidth(name), { fg: p.accent }, '━');
      tabX += textWidth(name) + 3;
    });

    let y = tabY + 2;
    if (this.mixedSurfaces) {
      if (airy) y++;
      const options = (['all', ...this.surfaces] as const).map((opt) => {
        const label = opt === 'all' ? 'All' : formatSurfaceLabel(opt);
        return opt === this.scope ? `[${label}]` : label;
      }).join(' · ');
      c.text(x, y++, truncate(`Device: ${options}`, w), { fg: p.muted });
    }
    // Only the Sessions list needs every row of a 20-row terminal.
    if (c.height >= 24 || this.tab !== 0) y++;

    if (this.tab === 1) return this.renderReaction(c, x, y, w, bottom);
    if (this.tab === 2) return this.renderRoutines(c, x, y, w, bottom);
    if (!list.length) {
      c.set(x, y, '┃', { fg: p.chartLink });
      c.text(x + 2, y, 'No sessions yet. Finish a routine or exercise.', { fg: p.muted });
      return;
    }

    // Column headings and a reserved bottomrule need 24 rows; 60×20 gives every row to records.
    const ruled = c.height >= 24;
    const pad = Number(c.height >= 24 * PHI); // Blank row inside each booktabs rule.
    const headY = y;
    if (ruled) {
      booktabsMidrule(c, x, y + 1, w, p);
      y += 2 + pad;
    }
    const end = bottom - Number(ruled) - pad;
    const showSeal = c.width >= 90 && end - y >= 7;
    const listW = showSeal ? w - 14 : w;
    const showSurface = this.mixedSurfaces && this.scope === 'all';
    const planX = x + 4 + Math.max(...list.map((session) => textWidth(sessionWhen(session, showSurface))));
    this.width = x + listW - planX;
    this.height = end - y;
    this.gap = Number(ruled);
    this.last = list.length - this.pageSize(list.length - 1, -1);
    this.scroll = Math.min(this.scroll, this.last);
    const limit = this.scroll + this.pageSize(this.scroll, 1);
    const page = list.slice(this.scroll, limit);
    if (ruled) {
      c.text(x + 2, headY, 'DATE', { fg: p.dim });
      c.text(planX, headY, 'SESSION', { fg: p.dim });
    }

    let sealEnd = y;
    if (showSeal) {
      // The seal stamps the newest session on the page, marked by the spine.
      const completed = list[this.scroll].drillSummaries.filter((d) => !d.earlyExit).length;
      const preset = ladderPresetForCount(completed);
      const sealX = right - 9;
      if (preset !== null) {
        const [n, m] = CHLADNI_MODES[preset];
        drawSeal(c, sealX, y, renderSeal(n, m, 8, 4), p.grain);
        c.center(sealX - 1, 10, y + 4, `Plate ${LADDER_ROMAN[preset]}`, { fg: p.dim });
      } else {
        drawSeal(c, sealX, y, PARTIAL_SEAL, p.dim);
        c.center(sealX - 1, 10, y + 4, 'Partial', { fg: p.dim });
      }
      sealEnd = y + 5;
    }
    page.forEach((session, i) => {
      const row = sessionRows(session, this.width, this.height);
      if (i === 0) c.set(x, y, '▌', { fg: p.accent, attr: BOLD });
      else y += this.gap;
      c.text(x + 2, y, sessionWhen(session, showSurface), { fg: p.muted });
      c.text(planX, y++, truncate(row.plan, this.width), { fg: p.ink, attr: BOLD });
      if (row.details && y < end) c.text(planX, y++, row.details, { fg: row.faster ? p.ink : p.body }, this.width);
      for (const line of row.lines) if (y < end) c.text(planX, y++, line, { fg: p.muted }, this.width);
    });
    y = Math.max(y, sealEnd) + pad;
    if (y < bottom) booktabsBottomrule(c, x, y, w, p);
    const range = `${this.scroll + 1}–${limit} of ${list.length}`;
    if (tabX + 1 + textWidth(range) <= right) c.text(right - textWidth(range), tabY, range, { fg: p.muted });
  }

  /** Hero stat, range-frame dumbbell of the latest six pairs, then the after-RT trend. */
  private renderReaction(c: Canvas, x: number, y: number, w: number, bottom: number): void {
    const p = this.app.palette;
    const pairs: DumbbellRow[] = [];
    for (const session of this.sessions) {
      const pair = evaluateMeasuredPair(session);
      if (!pair.eligible) continue;
      const date = new Date(session.completedAtIso);
      const label = Number.isFinite(date.getTime()) ? day.format(date) : '—';
      pairs.push({ label, beforeMs: pair.beforeMs, afterMs: pair.afterMs });
    }
    if (!pairs.length) {
      c.text(x, y, 'No comparable before/after reaction times yet.', { fg: p.body });
      c.set(x, y + 1, '┃', { fg: p.chartLink });
      c.text(x + 2, y + 1, 'Press B on the launcher to measure reaction time.', { fg: p.muted });
      return;
    }

    const rows = pairs.slice(0, 6);
    const trend = pairs.length >= 2;
    // Dumbbell: heading, midrule, rows, bottomrule, axis. Spare rows become gaps.
    let spare = bottom - y - (3 + rows.length + 4 + Number(trend));
    const chartH = rows.length + 4 + Math.min(0, spare);

    const latest = rows[0];
    const delta = Math.round(latest.afterMs - latest.beforeMs);
    const average = rows.reduce((sum, r) => sum + r.afterMs - r.beforeMs, 0) / rows.length;
    const tx = x + drawBrailleText(c, x, y, String(Math.round(latest.afterMs)), p.ink) + 2;
    c.text(tx, y, 'ms latest after', { fg: p.muted });
    const summary = `${change(delta)} vs before${trend ? `  ·  ${change(average)} avg of ${rows.length}` : ''}`;
    c.text(tx, y + 2, truncate(summary, x + w - tx), { fg: delta < 0 ? p.ink : p.muted, attr: delta < 0 ? BOLD : 0 });
    y += 3;
    const heroGap = Math.max(0, Math.min(c.height >= 24 * PHI ? 2 : 1, spare));
    y += heroGap;
    spare -= heroGap;
    y += drawUpgradedDumbbell(c, { x, y, w, h: chartH }, rows, p);
    if (!trend) return;
    if (spare > 0) y++;
    drawSparklineTrend(c, x, y, w, pairs.slice(0, 24).map((r) => r.afterMs).reverse(), p);
  }

  private renderRoutines(c: Canvas, x: number, y: number, w: number, bottom: number): void {
    const p = this.app.palette;
    const list = this.sessions;
    const rows = ROUTINES.map(({ id, name }) => {
      const stat = computeRoutineStats(list, id);
      const median = stat.medianDeltaMs === null ? '—' : change(stat.medianDeltaMs);
      return [name, String(stat.totalCompleted), String(stat.sharperCount), String(stat.measuredCount), median];
    });
    const headings = ['Routine', 'Runs', 'Ready ↑', 'Measured', 'Median Δ'];
    const widths = headings.map((label, i) => Math.max(textWidth(label), ...rows.map((row) => textWidth(row[i]))));
    const gap = Math.max(1, Math.min(6, Math.floor((w - widths.reduce((sum, width) => sum + width, 0)) / 4)));
    const draw = (row: readonly string[], fg: number): void => {
      c.text(x, y, row[0], { fg });
      let end = x + w;
      for (let i = row.length - 1; i > 0; i--) {
        c.text(end - textWidth(row[i]), y, row[i], { fg });
        end -= widths[i] + gap;
      }
      y++;
    };
    const pad = Number(c.height >= 24 * PHI);
    draw(headings, p.dim);
    booktabsMidrule(c, x, y, w, p);
    y += 1 + pad;
    for (const row of rows) if (y < bottom - 1) draw(row, row[1] === '0' ? p.dim : p.body);
    booktabsBottomrule(c, x, y + pad, w, p);
  }
}
