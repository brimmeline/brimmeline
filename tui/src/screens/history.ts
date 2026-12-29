import { BOLD, type Canvas, textWidth, truncate, wrap } from '../ansi.ts';
import type { App, Screen } from '../app.ts';
import {
  resolveKeybindings,
  computeRoutineStats, describeRunPlan, evaluateMeasuredPair, ROUTINES, SESSIONS_STORAGE_KEY,
  type SessionRecord,
} from '../core.ts';
import { navigationKey, isChar, type Key } from '../input.ts';
import { dumbbell, type DumbbellRow, footer, header, keycap, section, SHORT_NAMES } from '../ui.ts';

const stamp = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short' });

const tabs = ['Sessions', 'Reaction', 'Routines'];

function change(ms: number): string {
  const d = Math.round(ms);
  return `${d < 0 ? '−' : d > 0 ? '+' : '±'}${Math.abs(d)} ms`;
}

function sessionRows(s: SessionRecord, width: number, height: number) {
  const when = Number.isFinite(Date.parse(s.completedAtIso)) ? stamp.format(new Date(s.completedAtIso)) : s.completedAtIso;
  const plan = describeRunPlan(s.routineId, s.drillSummaries.map((d) => d.drillId));
  const pair = evaluateMeasuredPair(s);
  const details = [
    s.readinessBefore !== null ? `ready ${s.readinessBefore}→${s.readinessAfter ?? '·'}`
      : s.readinessAfter !== null ? `rated ${s.readinessAfter}/5` : '',
    pair.eligible ? `Δ ${change(pair.deltaMs)}` : '',
    s.earlyExit ? 'partial' : '',
  ].filter(Boolean).join('  ');
  const metrics = s.drillSummaries.map((d) => `${SHORT_NAMES[d.drillId]}: ${d.metricLabel || 'No score'}`);
  const lines = metrics.flatMap((metric) => {
    const [first, ...rest] = wrap(metric, width - 4);
    return [first, ...rest.map((line) => '  ' + line)];
  });
  const available = height - 1 - Number(!!details);
  return {
    when, plan, details, faster: pair.eligible && pair.deltaMs < 0,
    lines: lines.length <= available ? lines : metrics.map((metric) => truncate(metric, width - 2)),
  };
}

/** Session history read straight from the shared v2 sessions.json. */
export class HistoryScreen implements Screen {
  private readonly app: App;
  private readonly sessions: SessionRecord[];
  private tab = 0;
  private scroll = 0;
  private width = 56;
  private height = 14;
  private last = 0;

  constructor(app: App) {
    this.app = app;
    this.sessions = app.sessions().sort((a, b) => Date.parse(b.completedAtIso) - Date.parse(a.completedAtIso));
  }

  nextFrame(): number | null {
    return null;
  }

  key(k: Key): void {
    k = navigationKey(k, resolveKeybindings(this.app.prefs).vimNav);
    if (k.name === 'escape' || isChar(k, 'y', 'q') || k.name === 'enter') return this.app.openLauncher();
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
    let remaining = this.height;
    let count = 0;
    for (let i = start; i >= 0 && i < this.sessions.length; i += direction) {
      const row = sessionRows(this.sessions[i], this.width, this.height);
      remaining -= 1 + Number(!!row.details) + row.lines.length;
      if (remaining < 0) break;
      count++;
    }
    return Math.max(1, count);
  }

  render(c: Canvas): void {
    const p = this.app.palette;
    const path = this.app.storage.pathFor(SESSIONS_STORAGE_KEY).replace(process.env.HOME ?? '\0', '~');
    const count = `${this.sessions.length} session${this.sessions.length === 1 ? '' : 's'}`;
    header(c, p, 'Session history', c.width >= 80 ? `${count} · ${path}` : count);
    const bottom = footer(c, p, this.tab === 0
      ? [['↑↓', 'scroll'], ['PgUp/PgDn', 'page'], ['Esc', 'back'], ['T', 'theme']]
      : [['Esc', 'back'], ['T', 'theme']]);
    let x = c.text(2, 2, '← →', { fg: p.accent });
    tabs.forEach((name, i) => {
      x = keycap(c, x + 1, 2, name, p, i === this.tab);
    });

    const w = c.width - 4;
    let y = 4;
    if (this.tab === 1) {
      const rows: DumbbellRow[] = [];
      for (const session of this.sessions) {
        const pair = evaluateMeasuredPair(session);
        if (!pair.eligible) continue;
        const date = new Date(session.completedAtIso);
        const label = Number.isFinite(date.getTime()) ? day.format(date) : '—';
        rows.push({ label, beforeMs: pair.beforeMs, afterMs: pair.afterMs });
        if (rows.length === 6) break;
      }
      if (!rows.length) {
        section(c, 2, y++, w, 'Reaction time', p);
        c.text(2, y++, 'No comparable before/after reaction times yet.', { fg: p.body });
        c.text(2, y, 'Press B on the launcher to measure reaction time.', { fg: p.muted });
        return;
      }
      section(c, 2, y++, w, 'Latest measured · ○ before → ● after', p);
      dumbbell(c, { x: 2, y, w: Math.min(w, 96), h: bottom - y }, rows, p);
      return;
    }

    if (this.tab === 2) {
      const rows = ROUTINES.map(({ id, name }) => {
        const stat = computeRoutineStats(this.sessions, id);
        const median = stat.medianDeltaMs === null ? '—' : change(stat.medianDeltaMs);
        return [name, String(stat.totalCompleted), String(stat.sharperCount), String(stat.measuredCount), median];
      });
      const headings = ['Routine', 'Runs', 'Sharper', 'Measured', 'Median Δ'];
      const widths = headings.map((label, i) => Math.max(textWidth(label), ...rows.map(row => textWidth(row[i]))));
      const gap = widths.reduce((sum, width) => sum + width, 0) + 8 <= w ? 2 : 1;
      for (const row of [headings, ...rows]) {
        if (y >= bottom) break;
        let col = 2;
        row.forEach((value, i) => {
          c.text(col + (i ? widths[i] - textWidth(value) : 0), y, value,
            row === headings ? { fg: p.muted, attr: BOLD } : { fg: row[1] === '0' ? p.dim : p.body });
          col += widths[i] + gap;
        });
        y++;
      }
      return;
    }

    if (!this.sessions.length) {
      c.text(2, y, 'No sessions yet. Finish a routine or exercise.', { fg: p.muted });
      return;
    }

    this.width = w;
    this.height = bottom - y;
    this.last = this.sessions.length - this.pageSize(this.sessions.length - 1, -1);
    this.scroll = Math.min(this.scroll, this.last);
    const limit = this.scroll + this.pageSize(this.scroll, 1);
    for (let i = this.scroll; i < limit; i++) {
      const row = sessionRows(this.sessions[i], w, this.height);
      const end = c.text(2, y, row.when, { fg: p.muted });
      c.text(end + 2, y++, truncate(row.plan, w - end), { fg: p.ink, attr: BOLD });
      if (row.details && y < bottom) c.text(4, y++, row.details, { fg: row.faster ? p.good : p.body });
      for (const line of row.lines) {
        if (y >= bottom) break;
        c.text(4, y++, line, { fg: p.muted }, w - 2);
      }
    }
    const range = `${this.scroll + 1}–${limit} of ${this.sessions.length}`;
    if (x + 1 + textWidth(range) <= c.width - 2) c.text(c.width - 2 - textWidth(range), 2, range, { fg: p.muted });
  }
}
