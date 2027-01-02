import { CHLADNI_MODES } from '../../../app/src/core/chladniModes.ts';
import { BOLD, type Canvas, textWidth, truncate } from '../ansi.ts';
import type { App, Screen } from '../app.ts';
import { PlateSim } from '../braillePlate.ts';
import {
  buildDumbbellSeries, computeExercisePerformance, describeRunPlan, DRILLS, evaluateMeasuredPair, formatTierLabel,
  resolveDrillTier, resolveKeybindings, SESSIONS_STORAGE_KEY, toRecord, tooShortForMeasure,
  type Run, type SessionRecord,
} from '../core.ts';
import { isChar, navigationKey, type Key } from '../input.ts';
import {
  drawBrailleText, drawSeal, drawUpgradedDumbbell, LADDER_ROMAN, ladderPresetForCount,
  PLATE_STYLE_LABELS, renderSeal, seedForSequence,
} from '../plateGlyphs.ts';
import {
  booktabsBottomrule, booktabsMidrule, clock, exerciseSequence, folioBounds, folioFooter, type Hint, phiOffset, secondsLabel,
} from '../ui.ts';
import { PARTIAL_SEAL, shellHeader } from './history.ts';
import { readinessScale } from './readiness.ts';

function formatValue(value: number | null, unit: string): string {
  if (value === null) return '—';
  if (unit === '%') return `${Math.round(value)}%`;
  if (unit === 's') return `${value.toFixed(1)} s`;
  return `${Math.round(value)} ${unit}`;
}

function durationLabel(summary: SessionRecord['drillSummaries'][number]): string {
  return `${secondsLabel(summary.durationSec)}${summary.earlyExit ? ' · partial' : ''}`;
}

/** Personal median and best for one exercise, or '' before there is anything to compare. */
function personalStats(summary: SessionRecord['drillSummaries'][number], sessions: SessionRecord[]): string {
  const tier = resolveDrillTier(summary);
  const perf = computeExercisePerformance(sessions, summary.drillId, { tier, surface: 'tui' });
  if (!perf || perf.runs === 0) return '';
  const median = perf.trailingMedian === null ? 'median after 3 runs' : `median ${formatValue(perf.trailingMedian, perf.unit)}`;
  return `${tier ? `${formatTierLabel(tier)} · ` : ''}${median} · best ${formatValue(perf.bestValue, perf.unit)}`;
}

/** Recent sessions that set the dumbbell scale, and the narrowest scale it may use. */
const RANGE_SESSIONS = 7;
const MIN_RANGE_MS = 40;

/** Scale one session against recent ones, so a 2 ms change never fills the track. */
function recentRange(sessions: SessionRecord[], record: SessionRecord): { range: [number, number]; count: number } {
  const recent = buildDumbbellSeries([...sessions.filter((s) => s.id !== record.id), record])
    .filter((point) => !point.isSample).slice(-RANGE_SESSIONS);
  const values = recent.flatMap((point) => [point.beforeMs, point.afterMs]);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = Math.max(0, MIN_RANGE_MS - (hi - lo)) / 2;
  return { range: [Math.max(0, lo - pad), hi + pad], count: recent.length };
}

/**
 * Session Finish screen:
 * - Wide (≥104 columns): unboxed live 5-rung Chladni completion plate `(2,1) → (8,3)`
 * - Compact: the same rung as an 8×4 medallion seal
 * - 3-row Connected Braille headline stat (median RT or session duration)
 * - Reaction dumbbell scaled against recent measured sessions
 * - Booktabs exercise ledger
 * - Auto-on-quit privacy-clean scrollback receipt (toggleable with P)
 */
export class FinishScreen implements Screen {
  private readonly app: App;
  private readonly run: Run;
  private readonly finishPlate: PlateSim;
  private readonly ladderPreset: number | null;
  private saved: { record: SessionRecord; sessions: SessionRecord[] } | null = null;
  private error: string | null = null;
  private resultOffset = 0;
  private lastOffset = 0;

  constructor(app: App, run: Run) {
    this.app = app;
    this.run = run;
    const completed = run.drillSummaries.filter((d) => !d.earlyExit).map((d) => d.drillId);
    const seed = seedForSequence(completed.length ? completed : run.plannedDrills);
    this.finishPlate = new PlateSim({ seed });
    this.ladderPreset = ladderPresetForCount(completed.length);
    if (this.ladderPreset !== null) this.finishPlate.setPreset(this.ladderPreset);
    else this.finishPlate.scatter();
  }

  nextFrame(): number | null {
    return null; // App schedules the visible plate.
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
    if (k.name === 'left') k = { ...k, name: 'up' };
    if (k.name === 'right') k = { ...k, name: 'down' };
    if (k.name === 'up' || k.name === 'down' || k.name === 'home' || k.name === 'end') {
      if (k.name === 'home') this.resultOffset = 0;
      else if (k.name === 'end') this.resultOffset = this.lastOffset;
      else this.resultOffset = Math.max(0, Math.min(this.lastOffset, this.resultOffset + (k.name === 'up' ? -1 : 1)));
      return;
    }
    if (isChar(k, 'z')) {
      const source = this.finishPlate;
      const clone = new PlateSim({ count: source.count });
      clone.pos.set(source.pos);
      clone.vel.set(source.vel);
      clone.mode = { ...source.mode };
      clone.field = source.field; // Mode fields are read-only during simulation.
      clone.age = source.age;
      clone.settled = source.settled;
      this.app.openZen(clone, this);
      return;
    }
    if (isChar(k, 'g')) {
      this.app.cyclePlateStyle();
      return;
    }
    if (isChar(k, 'k')) {
      this.finishPlate.kick();
      return;
    }
    if (isChar(k, 'p')) {
      const on = this.app.toggleReceiptOnQuit();
      if (on && this.saved) this.app.queueSessionReceipt(this.saved.record);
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
    else if (isChar(k, 'q')) this.app.quit();
  }

  render(c: Canvas, _now: number): void {
    const app = this.app;
    const p = app.palette;
    const run = this.run;
    const record = this.saved?.record ?? toRecord(run, null, 'keyboard', { nowIso: () => new Date().toISOString() }, 'tui');
    const sessions = this.saved?.sessions ?? [...app.sessions().filter((s) => s.id !== record.id), record];
    const summaries = record.drillSummaries;
    const done = summaries.filter((d) => !d.earlyExit).length;
    const mode = this.ladderPreset !== null ? CHLADNI_MODES[this.ladderPreset] : null;
    const plateCaption = mode ? `Plate ${LADDER_ROMAN[this.ladderPreset!]}  (${mode[0]},${mode[1]})` : 'Partial';
    const title = !done ? 'Session partial' : run.earlyExit ? 'Session ended early' : 'Session complete';

    const wide = c.width >= 104 && c.height >= 24;
    const { x, w } = folioBounds(c.width, wide ? 104 : 84);
    const plan = describeRunPlan(run.routineId, run.plannedDrills);
    const space = w - textWidth(`BRIMMELINE v${app.version}`) - 2;
    shellHeader(c, p, x, w, app.version, !run.routineId && textWidth(plan) > space
      ? exerciseSequence(run.plannedDrills, space) : plan);

    const receiptTag = app.tuiPrefs.receiptOnQuit ? 'receipt: on' : 'receipt: off';
    const hintsList: Hint[] = this.saved
      ? [['Enter', 'launcher'], ['Y', 'history'], ['Z', 'plate'], ['G', 'shader'], ['P', receiptTag], ['Q', 'quit']]
      : [['1-5', 'rate & save'], ['Enter', 'save'], ['Z', 'plate'], ['P', receiptTag]];
    const bottom = folioFooter(c, p, x, w, hintsList);
    const readinessY = bottom - (this.saved ? 1 : 3);
    const bodyEnd = readinessY - 1; // Blank row, also used for save errors.

    let rx = x;
    let rw = w;
    if (wide) {
      const plateW = Math.floor(w * 0.44);
      const plateH = bodyEnd - 5;
      app.drawPlate(c, x, 3, plateW, plateH, this.finishPlate);
      c.center(x, plateW, 3 + plateH, `${plateCaption} · ${PLATE_STYLE_LABELS[app.plateStyle]}`, { fg: p.dim });
      if (summaries.length) {
        c.center(x, plateW, 4 + plateH, truncate(exerciseSequence(summaries.map((s) => s.drillId), plateW), plateW), { fg: p.muted });
      }
      rx = x + plateW + 4;
      rw = x + w - rx;
    }

    const inline = this.fitsOneLine(rw);
    const pair = evaluateMeasuredPair(record);
    // Headline, chart and the whole ledger with personal stats, as one golden-ratio block.
    const full = 5 + (pair.eligible ? 6 : 0) + 3 + Math.max(1, summaries.length) * (inline ? 2 : 3);
    let y = this.renderHero(c, record, rx, 3 + phiOffset(bottom - 7, full), rw, title, plateCaption, wide);
    // Spend spare rows on the chart only after the ledger can show three exercises.
    const ledgerMin = 3 + Math.min(3, Math.max(1, summaries.length)) * (inline ? 1 : 2);
    if (pair.eligible) {
      const room = bodyEnd - y - ledgerMin - 1;
      const chartH = Math.min(5, room);
      if (chartH >= 4) {
        if (room > chartH) y++;
        const { range, count } = recentRange(sessions, record);
        const used = drawUpgradedDumbbell(c, { x: rx, y, w: rw, h: chartH },
          [{ label: 'Today', beforeMs: pair.beforeMs, afterMs: pair.afterMs }], p, range);
        if (count > 1) c.text(rx, y + used - 1, `last ${count}`, { fg: p.dim });
        y += used;
      }
    }
    if (bodyEnd - y > ledgerMin) y++;
    this.renderLedger(c, summaries, sessions, rx, y, rw, bodyEnd, inline);

    if (!this.saved) {
      c.center(0, c.width, readinessY, 'How ready do you feel now?', { fg: p.ink, attr: BOLD });
      readinessScale(c, app, readinessY + 1, null);
    } else {
      const { readinessBefore: b, readinessAfter: a } = this.saved.record;
      const ready = a === null ? 'not rated' : b === null ? `rated ${a}/5` : `readiness ${b} → ${a}`;
      const path = app.storage.pathFor(SESSIONS_STORAGE_KEY).replace(process.env.HOME ?? '\0', '~');
      const msg = `✓ Saved · ${ready} · ${this.saved.sessions.length} session${this.saved.sessions.length === 1 ? '' : 's'} in ${path}`;
      c.text(x, readinessY, truncate(msg, w), { fg: p.good });
    }
    if (this.error) c.text(x, bodyEnd, truncate(this.error, w), { fg: p.danger, attr: BOLD });
  }

  /** Headline stat, with the seal on compact pages only. Returns the next free row. */
  private renderHero(c: Canvas, record: SessionRecord, x: number, y: number, w: number, title: string, plateCaption: string, wide: boolean): number {
    const p = this.app.palette;
    const pair = evaluateMeasuredPair(record);
    const summaries = record.drillSummaries;
    const done = summaries.filter((d) => !d.earlyExit).length;
    const right = x + w;
    let sx = x;
    if (!wide) {
      const mode = this.ladderPreset !== null ? CHLADNI_MODES[this.ladderPreset] : null;
      drawSeal(c, x, y, mode ? renderSeal(mode[0], mode[1], 8, 4) : PARTIAL_SEAL, mode ? p.grain : p.dim);
      sx += 11;
    }
    const totalSec = summaries.reduce((sum, s) => sum + s.durationSec, 0);
    const figure = pair.eligible ? String(Math.round(pair.afterMs)) : clock(totalSec * 1000);
    const tx = sx + drawBrailleText(c, sx, y, figure, p.ink) + 2;
    const line = (row: number, text: string, fg: number, attr = 0): void => {
      c.text(tx, y + row, truncate(text, right - tx), { fg, attr });
    };
    line(0, title, p.ink, BOLD);
    let note = wide ? '' : plateCaption;
    if (pair.eligible) {
      const delta = Math.round(pair.deltaMs);
      const accuracy = `accuracy ${Math.round(pair.beforeAccuracy * 100)}% → ${Math.round(pair.afterAccuracy * 100)}%`;
      line(1, 'ms median after', p.muted);
      const verdict = wide
        ? delta < 0 ? `${-delta} ms faster than before` : delta > 0 ? `${delta} ms slower than before` : 'No change'
        : `${delta < 0 ? `−${-delta}` : delta > 0 ? `+${delta}` : '±0'} ms vs ${Math.round(pair.beforeMs)} before`;
      line(2, verdict, delta < 0 ? p.ink : p.muted, delta < 0 ? BOLD : 0);
      note = note ? `${note} · ${accuracy}` : accuracy;
    } else {
      line(1, `${done} of ${summaries.length} exercise${summaries.length === 1 ? '' : 's'} completed`, p.muted);
      if (this.run.measure) {
        line(2, tooShortForMeasure(this.run) ? 'Under 15s · reaction check skipped'
          : pair.reason === 'insufficient' ? 'Fewer than 4 valid hits · not compared'
            : pair.reason === 'input-method-mismatch' ? 'Different input methods · not compared'
              : 'Reaction check skipped', p.dim);
      }
    }
    if (note) c.text(sx, y + 3, truncate(note, right - sx), { fg: p.dim });
    return y + (note ? 4 : 3);
  }

  private static readonly resultCol = 26;

  /** Whether every result fits beside its exercise name instead of on its own line. */
  private fitsOneLine(w: number): boolean {
    return w >= 72 && this.run.drillSummaries.every((s) => (
      textWidth(s.metricLabel) <= w - FinishScreen.resultCol - textWidth(durationLabel(s)) - 2
    ));
  }

  private renderLedger(
    c: Canvas, summaries: SessionRecord['drillSummaries'], sessions: SessionRecord[],
    x: number, y: number, w: number, end: number, inline: boolean,
  ): void {
    const p = this.app.palette;
    const room = Math.max(1, end - y - 3);
    const baseH = inline ? 1 : 2;
    // Personal median and best join each entry when they do not push exercises off the page.
    const stats = summaries.map((summary) => personalStats(summary, sessions));
    const withStats = stats.some(Boolean) && Math.floor(room / (baseH + 1)) >= Math.min(3, Math.max(1, summaries.length));
    const rowH = baseH + Number(withStats);
    const visible = Math.max(1, Math.floor(room / rowH));
    this.lastOffset = Math.max(0, summaries.length - visible);
    this.resultOffset = Math.min(this.lastOffset, this.resultOffset);
    const limit = Math.min(summaries.length, this.resultOffset + visible);
    const scrolls = this.lastOffset > 0;
    const resultX = inline ? x + FinishScreen.resultCol : x + 2;

    c.text(x, y, scrolls ? `EXERCISES · ${this.resultOffset + 1}–${limit} OF ${summaries.length}` : 'EXERCISES', { fg: p.dim });
    if (inline) c.text(resultX, y, 'RESULT', { fg: p.dim });
    const heading = scrolls ? '↑↓ review' : 'DURATION';
    c.text(x + w - textWidth(heading), y++, heading, { fg: p.dim });
    booktabsMidrule(c, x, y++, w, p);

    if (!summaries.length) c.text(x, y++, 'No exercises were recorded.', { fg: p.muted });
    for (let i = this.resultOffset; i < limit; i++) {
      const summary = summaries[i];
      const status = durationLabel(summary);
      const statusX = x + w - textWidth(status);
      c.text(x, y, truncate(DRILLS[summary.drillId].name, statusX - x - 2), { fg: p.ink, attr: BOLD });
      c.text(statusX, y, status, { fg: summary.earlyExit ? p.dim : p.muted });
      const metricY = inline ? y : y + 1;
      c.text(resultX, metricY, truncate(summary.metricLabel, (inline ? statusX - 2 : x + w) - resultX), { fg: p.body });
      if (withStats) c.text(resultX, metricY + 1, truncate(stats[i], x + w - resultX), { fg: p.dim });
      y += rowH;
    }
    booktabsBottomrule(c, x, y, w, p);
  }
}
