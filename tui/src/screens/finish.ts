import { BOLD, type Canvas, textWidth, truncate, wrap } from '../ansi.ts';
import type { App, Screen } from '../app.ts';
import {
  resolveKeybindings,
  buildDumbbellSeries, computeExercisePerformance, describeRunPlan, DRILLS, evaluateMeasuredPair, formatTierLabel,
  resolveDrillTier, SESSIONS_STORAGE_KEY, toRecord, tooShortForMeasure,
  type Run, type SessionRecord,
} from '../core.ts';
import { navigationKey, isChar, type Key } from '../input.ts';
import { dumbbell, type DumbbellRow, exerciseSequence, footer, header, type Hint, keycap, secondsLabel, section } from '../ui.ts';
import { readinessScale } from './readiness.ts';

function formatValue(value: number | null, unit: string): string {
  if (value === null) return '—';
  if (unit === '%') return `${Math.round(value)}%`;
  if (unit === 's') return `${value.toFixed(1)} s`;
  return `${Math.round(value)} ${unit}`;
}

/** Reaction check, scrollable exercise results, readiness rating and persistence. */
export class FinishScreen implements Screen {
  private readonly app: App;
  private readonly run: Run;
  private saved: { record: SessionRecord; sessions: SessionRecord[] } | null = null;
  private error: string | null = null;
  private resultOffset = 0;
  private lastOffset = 0;
  private resultsPerRow = 1;

  constructor(app: App, run: Run) {
    this.app = app;
    this.run = run;
  }

  nextFrame(): number | null {
    return null;
  }

  private save(readiness: number | null): void {
    if (this.saved) return;
    try {
      this.saved = this.app.recordRun(this.run, readiness);
      this.error = null;
    } catch (error) {
      this.error = `Could not save: ${(error as Error).message}`;
    }
  }

  onQuit(): void {
    this.save(null);
  }

  key(k: Key): void {
    const vim = resolveKeybindings(this.app.prefs).vimNav;
    k = navigationKey(k, vim);
    // Results scroll in whole rows (h/l or arrows/j/k).
    if (k.name === 'left') k = { ...k, name: 'up' };
    if (k.name === 'right') k = { ...k, name: 'down' };
    if (k.name === 'up' || k.name === 'down' || k.name === 'home' || k.name === 'end') {
      if (k.name === 'home') this.resultOffset = 0;
      else if (k.name === 'end') this.resultOffset = this.lastOffset;
      else this.resultOffset = Math.max(0, Math.min(this.lastOffset,
        this.resultOffset + (k.name === 'up' ? -1 : 1) * this.resultsPerRow));
      return;
    }
    if (!this.saved) {
      if (isChar(k, '1', '2', '3', '4', '5')) this.save(Number(k.ch));
      else if (k.name === 'enter') this.save(null);
      else if (k.name === 'escape' || isChar(k, 'q')) {
        this.save(null);
        this.app.openLauncher();
      }
      return;
    }
    if (k.name === 'enter' || k.name === 'escape') this.app.openLauncher();
    else if (isChar(k, 'y')) this.app.openHistory();
    else if (isChar(k, 'z')) this.app.openZen();
    else if (isChar(k, 'q')) this.app.quit();
  }

  render(c: Canvas): void {
    const app = this.app;
    const p = app.palette;
    const run = this.run;
    const record = this.saved?.record ?? toRecord(run, null, 'keyboard', { nowIso: () => new Date().toISOString() }, 'tui');
    const sessions = this.saved?.sessions ?? [...app.sessions().filter((s) => s.id !== record.id), record];

    const title = run.earlyExit ? 'Session ended early' : 'Session complete';
    const plan = describeRunPlan(run.routineId, run.plannedDrills);
    const space = c.width - textWidth(title) - 8;
    header(c, p, title, !run.routineId && textWidth(plan) > space
      ? exerciseSequence(run.plannedDrills, space) : plan);
    const hintsList: Hint[] = this.saved
      ? [['Enter', 'back to launcher'], ['Y', 'history'], ['Z', 'plate'], ['Q', 'quit']]
      : [['1-5', 'rate & save'], ['Enter', 'save without rating']];
    const bottom = footer(c, p, hintsList);
    const readinessY = bottom - (this.saved ? 2 : 4);
    const x = 2;
    const w = c.width - 4;
    const compact = c.width < 80 || c.height < 26;
    let y = 3;

    // Before → after
    section(c, x, y++, w, 'Reaction time · before → after', p);
    const pair = evaluateMeasuredPair(record);
    if (pair.eligible) {
      const delta = Math.round(pair.deltaMs);
      const verdict = delta < 0 ? `${-delta} ms faster than before` : delta > 0 ? `${delta} ms slower than before` : 'No change';
      c.text(x, y++, verdict, { fg: delta < 0 ? p.good : p.ink, attr: BOLD });
      if (compact) {
        c.text(x, y++, `Before ${Math.round(pair.beforeMs)} ms → After ${Math.round(pair.afterMs)} ms`, { fg: p.body });
      } else {
        const rows: DumbbellRow[] = [{ label: 'Today', beforeMs: pair.beforeMs, afterMs: pair.afterMs }];
        const history = buildDumbbellSeries(sessions).filter((pt) => !pt.isSample && pt.id !== record.id).slice(-3);
        for (const pt of history) rows.unshift({ label: pt.dateLabel, beforeMs: pt.beforeMs, afterMs: pt.afterMs });
        y += dumbbell(c, { x, y, w: Math.min(w, 90), h: rows.length + 1 }, rows, p);
      }
      c.text(x, y++, `Accuracy ${Math.round(pair.beforeAccuracy * 100)}% → ${Math.round(pair.afterAccuracy * 100)}%`, { fg: p.muted });
    } else {
      const reason = !run.measure ? 'Not measured · B on the launcher toggles before/after reaction time.'
        : tooShortForMeasure(run) ? 'Ended under 15 seconds — no before/after comparison was made.'
          : pair.reason === 'insufficient' ? 'One test had fewer than 4 correct responses, so they are not compared.'
            : pair.reason === 'input-method-mismatch' ? 'The two tests used different input methods.'
              : 'A reaction-time test was skipped, so there is nothing to compare.';
      c.text(x, y++, truncate(reason, w), { fg: p.muted });
    }
    y++;

    // Tight panes use text rows. Roomier panes keep the cards and their history.
    const summaries = record.drillSummaries;
    const cardW = Math.max(30, Math.min(40, Math.floor((w + 2) / Math.max(1, Math.min(3, summaries.length)) - 2)));
    const perRow = compact ? 1 : Math.max(1, Math.floor((w + 2) / (cardW + 2)));
    const rowH = compact ? 3 : 7;
    const resultHeight = readinessY - y - 2; // Skip the section heading and leave a gap above readiness.
    const visibleRows = Math.floor((resultHeight + (compact ? 0 : 1)) / rowH);
    this.resultsPerRow = perRow;
    this.lastOffset = Math.max(0, Math.ceil(summaries.length / perRow) - visibleRows) * perRow;
    this.resultOffset = Math.min(this.lastOffset, Math.floor(this.resultOffset / perRow) * perRow);
    const end = Math.min(summaries.length, this.resultOffset + visibleRows * perRow);
    if (this.lastOffset > 0) {
      const label = `Exercises · ${this.resultOffset + 1}–${end} of ${summaries.length}`;
      section(c, x, y, w - 12, label, p);
      const hintEnd = keycap(c, x + w - 11, y, '↑↓', p);
      c.text(hintEnd + 1, y, 'review', { fg: p.body });
    } else section(c, x, y, w, 'Exercises', p);
    y++;
    summaries.slice(this.resultOffset, end).forEach((summary, i) => {
      const name = DRILLS[summary.drillId].name;
      const status = `${secondsLabel(summary.durationSec)} · ${summary.earlyExit ? 'partial' : 'complete'}`;
      const cy = y + Math.floor(i / perRow) * rowH;
      if (compact) {
        const sx = x + w - textWidth(status);
        c.text(x, cy, truncate(name, sx - x - 2), { fg: p.ink, attr: BOLD });
        c.text(sx, cy, status, { fg: p.body });
        const [first, ...rest] = wrap(summary.metricLabel, w - 2);
        c.text(x + 2, cy + 1, truncate(first, w - 2), { fg: p.accent });
        if (rest.length) c.text(x + 2, cy + 2, truncate(rest.join(' '), w - 2), { fg: p.accent });
        return;
      }
      const cx = x + (i % perRow) * (cardW + 2);
      c.box(cx, cy, cardW, 6, { fg: summary.earlyExit ? p.line : p.dim });
      c.text(cx + 2, cy, ` ${name} `, { fg: p.ink, attr: BOLD }, cardW - 4);
      const metric = wrap(summary.metricLabel, cardW - 4);
      c.text(cx + 2, cy + 1, metric[0] ?? '', { fg: p.accent, attr: BOLD }, cardW - 4);
      if (metric[1]) c.text(cx + 2, cy + 2, metric[1], { fg: p.accent }, cardW - 4);
      const tier = resolveDrillTier(summary);
      const perf = computeExercisePerformance(sessions, summary.drillId, { tier, surface: 'tui' });
      if (perf && perf.runs > 0) {
        const prefix = tier ? `${formatTierLabel(tier)} · ` : '';
        const median = perf.trailingMedian === null ? 'median after 3 runs' : `median ${formatValue(perf.trailingMedian, perf.unit)}`;
        c.text(cx + 2, cy + 3, truncate(`${prefix}${median} · best ${formatValue(perf.bestValue, perf.unit)}`, cardW - 4), { fg: p.body });
      }
      c.text(cx + 2, cy + 4, status, { fg: summary.earlyExit ? p.dim : p.muted });
    });
    if (!summaries.length) c.text(x, y, 'No exercises were recorded.', { fg: p.muted });

    // Readiness + save state
    if (!this.saved) {
      c.center(0, c.width, readinessY, 'How ready do you feel now?', { fg: p.ink, attr: BOLD });
      readinessScale(c, app, readinessY + 1, null);
    } else {
      const { readinessBefore: b, readinessAfter: a } = this.saved.record;
      const ready = a === null ? 'not rated' : b === null ? `rated ${a}/5` : `readiness ${b} → ${a}`;
      const path = this.app.storage.pathFor(SESSIONS_STORAGE_KEY).replace(process.env.HOME ?? '\0', '~');
      const msg = `✓ Saved · ${ready} · ${this.saved.sessions.length} session${this.saved.sessions.length === 1 ? '' : 's'} in ${path}`;
      c.text(x, readinessY, truncate(msg, w), { fg: p.good });
    }
    if (this.error) c.text(x, readinessY + 1, truncate(this.error, w), { fg: p.danger, attr: BOLD });
  }
}
