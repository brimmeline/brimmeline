/**
 * Terminal lifecycle, frame scheduling and the session-run state machine.
 *
 * Frames are rendered on demand: after a key press, on resize, or when the
 * active screen (or an unsettled plate) asks for one. When nothing animates,
 * no timer is armed at all, so an idle Brimmeline costs 0% CPU.
 */
import { randomUUID } from 'node:crypto';
import { BOLD, Canvas, detectColorMode, DiffRenderer, TERM } from './ansi.ts';
import { PLATE_PARTICLES, PlateSim } from './braillePlate.ts';
import { KITTY_PARTICLES, KittyPlateRenderer, type KittyPlateRect } from './kittyPlate.ts';
import {
  buildCompactReceiptLines, drawPlateCrop, drawStyledPlate, loadTuiPrefs, nextPlateStyle,
  type PlateStyle, saveTuiPrefs, type TuiPrefs,
} from './plateGlyphs.ts';
import { PreviewScreen } from './screens/preview.ts';
import {
  appendSession, completeDrill, completeProbe, createRun, currentStage, finishEarly, loadLicense, loadPreferences, loadSessions,
  resolveTheme, savePreferences, toRecord, tooShortForMeasure,
  type ReadingArticle, type DrillSummary, type ProbeSummary, type Run, type RunPlan, type SessionRecord, type UserPreferences,
} from './core.ts';
import { isCtrl, parseKeys, type Key } from './input.ts';
import { createDrillScreen } from './screens/drills.ts';
import { FinishScreen } from './screens/finish.ts';
import { HistoryScreen } from './screens/history.ts';
import { PacedReadingDrill } from './screens/reading.ts';
import { LauncherScreen } from './screens/launcher.ts';
import { ProbeScreen } from './screens/probe.ts';
import { ReadinessScreen } from './screens/readiness.ts';
import { SyncScreen } from './screens/sync.ts';
import { activateLicense, canSyncLicense, deactivateLicense, sessionCount, syncNow, type SyncOptions } from './sync.ts';
import { ZenScreen } from './screens/zen.ts';
import type { FileStorage } from './storage.ts';
import { paletteFor, systemPrefersDark, type Palette } from './theme.ts';

export interface Screen {
  /** When true, letters are text input, so single-letter globals (T) stay off. */
  readonly textInput?: boolean;
  readonly capturesT?: boolean;
  render(c: Canvas, now: number): void;
  key(k: Key, now: number): void;
  /** Milliseconds until this screen next needs a frame, or null when static. */
  nextFrame(now: number): number | null;
  /** Last chance to persist work when the app quits. */
  onBlur?(): void;
  onQuit?(): void;
}

export interface AppOptions extends SyncOptions {
  storage: FileStorage;
  version: string;
  input: NodeJS.ReadStream;
  output: NodeJS.WriteStream;
  theme?: 'dark' | 'light';
  /** Render the Chladni plate via Kitty Graphics Protocol when supported. */
  kittyPlate?: boolean;
  /** Terminal-native glyph style when drawing the text plate (dots, braille, sparse, ascii). */
  plateStyle?: PlateStyle;
  /** Optional headless frame sink (used by the Rex non-terminal block worker). */
  onFrame?: (canvas: Canvas, meta: { bg: number; settled: boolean; screen: string }) => void;
}

const MIN_W = 60;
const MIN_H = 20;
const PLATE_FRAME_MS = process.env.SSH_CONNECTION || process.env.SSH_TTY ? 33 : 16;

export class App {
  readonly storage: FileStorage;
  readonly version: string;
  readonly plate: PlateSim;
  tuiPrefs: TuiPrefs;
  get plateStyle(): PlateStyle {
    return this.tuiPrefs.plateStyle === 'pixel' && !this.kitty ? 'dots' : this.tuiPrefs.plateStyle;
  }
  get supportsRetinaPlate(): boolean { return this.kitty !== null; }
  palette: Palette;
  prefs: UserPreferences;
  run: Run | null = null;
  screen: Screen;
  syncStatus = '';
  syncBusy = false;
  private syncPending = false;
  private readonly syncOptions: SyncOptions;
  private exitPrint = '';

  private readonly input: NodeJS.ReadStream;
  private readonly output: NodeJS.WriteStream;
  private readonly onFrame?: AppOptions['onFrame'];
  private readonly renderer = new DiffRenderer(detectColorMode());
  private readonly kitty: KittyPlateRenderer | null;
  private readonly launcher: LauncherScreen;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private immediate: ReturnType<typeof setImmediate> | null = null;
  private visiblePlate: PlateSim | null = null;
  private suspended = false;
  private draining = false;
  private pendingPaste = '';
  private escapeTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly onDrain = () => {
    this.draining = false;
    this.requestFrame();
  };
  private plateRect: KittyPlateRect | null = null;
  private plateClock: number | null = null;
  private running = false;
  private readonly onData = (data: Buffer | string) => this.handleInput(String(data));
  private readonly onResize = () => {
    this.renderer.invalidate();
    this.kitty?.invalidate();
    this.requestFrame();
  };

  constructor({ storage, version, input, output, theme, fetchImpl, onFrame, kittyPlate = false, plateStyle }: AppOptions) {
    this.syncOptions = { fetchImpl };
    this.storage = storage;
    this.version = version;
    this.input = input;
    this.output = output;
    this.onFrame = onFrame;
    this.tuiPrefs = loadTuiPrefs(storage);
    if (plateStyle !== undefined) {
      this.tuiPrefs = { ...this.tuiPrefs, plateStyle };
    }
    this.kitty = kittyPlate && !onFrame ? new KittyPlateRenderer() : null;
    this.plate = new PlateSim({
      seed: (Date.now() >>> 0) || 7,
      count: this.kitty ? KITTY_PARTICLES : PLATE_PARTICLES,
    });
    this.prefs = loadPreferences(storage);
    this.palette = paletteFor(theme ?? resolveTheme(this.prefs.theme, systemPrefersDark()));
    this.plate.setPreset(0);
    this.launcher = new LauncherScreen(this);
    this.screen = this.launcher;
  }

  /** Cycle plate shader style (including Retina pixel mode when supported) and persist choice. */
  cyclePlateStyle(delta = 1): void {
    const next = nextPlateStyle(this.plateStyle, delta, this.kitty !== null);
    this.tuiPrefs = { ...this.tuiPrefs, plateStyle: next };
    saveTuiPrefs(this.storage, this.tuiPrefs);
    this.kitty?.invalidate();
    this.renderer.invalidate();
    this.requestFrame();
  }

  toggleReceiptOnQuit(): boolean {
    this.tuiPrefs = { ...this.tuiPrefs, receiptOnQuit: !this.tuiPrefs.receiptOnQuit };
    saveTuiPrefs(this.storage, this.tuiPrefs);
    if (!this.tuiPrefs.receiptOnQuit) this.exitPrint = '';
    this.requestFrame();
    return this.tuiPrefs.receiptOnQuit;
  }

  /** Queue a clean scrollback keepsake to print immediately after leaving alternate screen. */
  setExitPrint(text: string): void {
    this.exitPrint = text;
  }

  /** Record a completed session's privacy-clean 4-line stamp for scrollback on quit. */
  queueSessionReceipt(record: SessionRecord): void {
    if (!this.tuiPrefs.receiptOnQuit) {
      this.exitPrint = '';
      return;
    }
    const fmt = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    const when = Number.isFinite(Date.parse(record.completedAtIso))
      ? fmt.format(new Date(record.completedAtIso))
      : record.completedAtIso;
    const drillIds = record.drillSummaries.filter((d) => !d.earlyExit).map((d) => d.drillId);
    const partialIds = record.drillSummaries.filter((d) => d.earlyExit).map((d) => d.drillId);
    const totalSec = record.drillSummaries.reduce((sum, d) => sum + d.durationSec, 0);
    const lines = buildCompactReceiptLines({
      completedAtLabel: when,
      drillIds,
      partialIds,
      totalSec,
      includeMetrics: false,
      wordmarkCase: 'caps',
    });
    this.exitPrint = '\n' + lines.join('\n') + '\n\n';
  }

  /* ------------------------------ lifecycle ------------------------------ */

  start(): void {
    this.running = true;
    this.enterTerminal();
    this.autoSync();
  }

  private write(data: string): void {
    if (!this.output.write(data)) {
      this.draining = true;
      this.output.once('drain', this.onDrain);
    }
  }

  private enterTerminal(): void {
    if (!this.onFrame) {
      this.write(TERM.altScreenOn + TERM.hideCursor + TERM.wrapOff + TERM.clear + TERM.pasteOn + TERM.focusOn);
      if (this.input.isTTY) this.input.setRawMode(true);
      this.input.setEncoding('utf8');
      this.input.on('data', this.onData);
      this.input.resume();
      this.output.on('resize', this.onResize);
    }
    this.onResize();
  }

  private leaveTerminal(): void {
    if (this.timer) clearTimeout(this.timer);
    if (this.immediate) clearImmediate(this.immediate);
    if (this.escapeTimer) clearTimeout(this.escapeTimer);
    this.escapeTimer = null;
    this.pendingPaste = '';
    this.timer = this.immediate = null;
    this.plateClock = null;
    if (this.onFrame) return;
    this.input.off('data', this.onData);
    this.output.off('resize', this.onResize);
    this.output.off('drain', this.onDrain);
    this.draining = false;
    if (this.input.isTTY) this.input.setRawMode(false);
    this.input.pause();
    const cleared = this.kitty?.clear() ?? '';
    this.output.write(cleared + TERM.pasteOff + TERM.focusOff + TERM.reset + TERM.wrapOn + TERM.showCursor + TERM.altScreenOff);
  }

  suspend(): void {
    if (!this.running || this.suspended) return;
    this.suspended = true;
    this.leaveTerminal();
  }

  resume(): void {
    if (!this.running || !this.suspended) return;
    this.suspended = false;
    this.enterTerminal();
  }

  /** Restore the terminal exactly as we found it. Safe to call more than once. */
  stop(): void {
    if (!this.running) return;
    this.running = false;
    try {
      this.screen.onQuit?.();
    } catch {
      // Never let a persistence error leave the terminal in raw mode.
    }
    if (!this.suspended) this.leaveTerminal();
    if (!this.onFrame) {
      if (this.input !== process.stdin) this.input.destroy();
      if (this.exitPrint) {
        this.output.write(this.exitPrint);
        this.exitPrint = '';
      }
    }
  }

  quit(): void {
    this.stop();
    process.exitCode = 0;
  }

  get width(): number {
    return this.output.columns || 80;
  }

  get height(): number {
    return this.output.rows || 24;
  }

  /* ------------------------------- frames -------------------------------- */

  requestFrame(): void {
    if (!this.running || this.suspended || this.draining || this.immediate) return;
    this.immediate = setImmediate(() => {
      this.immediate = null;
      this.frame();
    });
  }

  show(screen: Screen): void {
    this.visiblePlate = null;
    this.plateClock = null;
    this.screen = screen;
    this.requestFrame();
  }

  /** Screens call this to place the live plate; the app keeps it simulating while visible. */
  drawPlate(c: Canvas, x: number, y: number, cols: number, rows: number, sim = this.plate): void {
    this.visiblePlate = sim;
    if (this.kitty && this.plateStyle === 'pixel' && sim === this.plate) {
      this.plateRect = { x, y, cols, rows };
      return;
    }
    drawStyledPlate(c, sim, x, y, cols, rows, this.palette, this.plateStyle);
  }

  /** Draw the magnified 3-row (2,1) crossing crop for narrow 80×24 terminals. */
  drawPlateStrip(c: Canvas, x: number, y: number, cols: number, rows: number): void {
    this.visiblePlate = this.plate;
    drawPlateCrop(c, this.plate, x, y, cols, rows, this.palette, this.plateStyle);
  }

  private frame(): void {
    if (!this.running || this.suspended || this.draining) return;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const now = performance.now();

    if (this.visiblePlate && !this.visiblePlate.settled) {
      this.visiblePlate.advance(this.plateClock === null ? 0 : now - this.plateClock);
      this.plateClock = now;
    } else {
      this.plateClock = null;
    }

    const p = this.palette;
    const c = new Canvas(this.width, this.height, p.bg, p.ink);
    this.visiblePlate = null;
    this.plateRect = null;
    if (c.width < MIN_W || c.height < MIN_H) {
      c.center(0, c.width, Math.floor(c.height / 2) - 1, 'Brimmeline needs a little more room.', { fg: p.ink, attr: BOLD });
      c.center(0, c.width, Math.floor(c.height / 2) + 1, `${MIN_W}×${MIN_H} or larger · now ${c.width}×${c.height}`, { fg: p.muted });
    } else {
      this.screen.render(c, now);
    }
    if (this.onFrame) {
      this.onFrame(c, { bg: p.bg, settled: (this.visiblePlate ?? this.plate).settled, screen: this.screen.constructor.name });
    } else {
      const out = this.renderer.frame(c);
      if (this.kitty) {
        if (!this.plateRect) {
          const cleared = this.kitty.clear();
          const combined = cleared + out;
          if (combined) this.write(combined);
        } else {
          const fullRepaint = out.includes(TERM.clear);
          if (fullRepaint) this.kitty.invalidate();
          const img = this.kitty.frame(this.plate, this.plateRect, p, fullRepaint);
          const combined = out + img;
          if (combined) this.write(combined);
        }
      } else if (out) {
        this.write(out);
      }
    }
    if (!this.draining) this.schedule(now);
  }

  private schedule(now: number): void {
    let delay = this.screen.nextFrame(now);
    if (this.visiblePlate && !this.visiblePlate.settled) delay = delay === null ? PLATE_FRAME_MS : Math.min(delay, PLATE_FRAME_MS);
    if (delay === null) return; // idle: no timers, no CPU
    this.timer = setTimeout(() => {
      this.timer = null;
      this.frame();
    }, Math.max(1, Math.ceil(delay)));
  }

  /* -------------------------------- input -------------------------------- */

  /** Dispatch a parsed Key directly (used by the Rex block worker). */
  dispatchKey(k: Key, now = performance.now()): void {
    if (!this.running) return;
    if (k.name === 'paste') {
      const target = this.screen;
      if (!target.textInput) return;
      for (const ch of k.ch) {
        if (!this.running || target !== this.screen || !target.textInput) break;
        if (/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(ch)) continue;
        target.key({ name: 'char', ch, ctrl: false, alt: false }, now);
      }
      this.requestFrame();
      return;
    }
    if (k.name === 'blur') {
      this.screen.onBlur?.();
      this.requestFrame();
      return;
    }
    if (k.name === 'focus') return;
    if (isCtrl(k, 'z') && !this.onFrame && process.platform !== 'win32') {
      process.kill(process.pid, 'SIGTSTP');
      return;
    }
    if (isCtrl(k, 'c')) {
      this.quit();
      return;
    }
    if (isCtrl(k, 't') || (!this.screen.textInput && !this.screen.capturesT && k.name === 'char' && !k.ctrl && !k.alt && k.ch === 't')) {
      this.toggleTheme();
    } else {
      this.screen.key(k, now);
    }
    this.requestFrame();
  }

  /** Trigger a synchronous resize repaint (used by the Rex block worker). */
  notifyResize(): void {
    this.renderer.invalidate();
    this.requestFrame();
  }

  private handleInput(data: string): void {
    const now = performance.now();
    // Either bracketed paste marker can straddle stdin chunks.
    if (this.escapeTimer) clearTimeout(this.escapeTimer);
    this.escapeTimer = null;
    data = this.pendingPaste + data;
    this.pendingPaste = '';
    const opener = '\x1b[200~';
    const start = data.lastIndexOf(opener);
    if (start > data.lastIndexOf('\x1b[201~')) {
      this.pendingPaste = data.slice(start);
      data = data.slice(0, start);
    } else {
      const esc = data.lastIndexOf('\x1b');
      if (esc >= 0 && opener.startsWith(data.slice(esc))) {
        this.pendingPaste = data.slice(esc);
        data = data.slice(0, esc);
        // A standalone Escape must still reach the screen.
        this.escapeTimer = setTimeout(() => {
          this.escapeTimer = null;
          const pending = this.pendingPaste;
          this.pendingPaste = '';
          for (const k of parseKeys(pending)) this.dispatchKey(k);
        }, 30);
      }
    }
    for (const k of parseKeys(data)) this.dispatchKey(k, now);
  }

  toggleTheme(): void {
    this.palette = paletteFor(this.palette.name === 'dark' ? 'light' : 'dark');
    this.savePrefs({ theme: this.palette.name });
    this.requestFrame();
  }

  savePrefs(patch: Partial<UserPreferences>): void {
    this.prefs = { ...this.prefs, ...patch };
    try {
      savePreferences(this.storage, this.prefs);
    } catch {
      // Preferences are a convenience; a read-only config dir must not break a session.
    }
  }

  sessions(): SessionRecord[] {
    return loadSessions(this.storage);
  }

  /* ----------------------------- navigation ------------------------------ */

  openLauncher(): void {
    this.show(this.launcher);
  }

  openSync(): void {
    this.show(new SyncScreen(this));
  }

  syncIfEnabled(): void {
    this.autoSync();
  }

  private autoSync(): void {
    if (!this.prefs.syncEnabled || !loadPreferences(this.storage).syncEnabled || !canSyncLicense(loadLicense(this.storage))) return;
    if (this.syncBusy) this.syncPending = true;
    else void this.runSync('sync');
  }

  async runSync(action: 'activate' | 'sync' | 'deactivate', key = ''): Promise<void> {
    if (this.syncBusy) return;
    this.syncBusy = true;
    this.syncStatus = { activate: 'Activating…', sync: 'Syncing…', deactivate: 'Deactivating…' }[action];
    this.requestFrame();
    try {
      if (action === 'deactivate') {
        const result = await deactivateLicense(this.storage, this.syncOptions);
        this.syncStatus = result.ok ? 'Deactivated · device slot released' : result.error;
      } else if (action === 'activate') {
        const result = await activateLicense(this.storage, key, undefined, this.syncOptions);
        this.syncStatus = !result.ok ? result.error : result.sync.ok
          ? `Activated · ${sessionCount(result.sync.total)} synced` : 'Activated · ' + result.sync.error;
      } else {
        const result = await syncNow(this.storage, this.syncOptions);
        this.syncStatus = result.ok ? `${sessionCount(result.total)} synced · ${result.added} added` : result.error;
      }
    } catch {
      this.syncStatus = 'Could not complete request. Try again.';
    } finally {
      this.prefs = loadPreferences(this.storage);
      this.syncBusy = false;
      this.requestFrame();
      if (this.syncPending) {
        this.syncPending = false;
        this.autoSync();
      }
    }
  }

  openZen(plate?: PlateSim, returnTo?: Screen): void {
    this.show(new ZenScreen(this, plate, returnTo));
  }

  openPreview(): void {
    this.preferGlyphs = true;
    this.show(new PreviewScreen(this));
  }

  openHistory(): void {
    this.show(new HistoryScreen(this));
  }

  /* ------------------------------ run flow ------------------------------- */

  startRun(plan: RunPlan, article?: ReadingArticle): void {
    this.run = createRun(plan, !article && this.prefs.measureBeforeAfter, {
      nowIso: () => new Date().toISOString(),
      nextId: () => randomUUID(),
    });
    // Like the web app: remember where the user last started.
    if (typeof plan === 'string') this.savePrefs({ lastRoutineId: plan });
    else if (plan.length > 1) this.savePrefs({ lastCustomDrills: [...plan] });
    else this.savePrefs({ lastExerciseId: plan[0] });
    if (article) this.show(new PacedReadingDrill(this, performance.now(), article));
    else if (this.run.measure) this.show(new ReadinessScreen(this));
    else this.enterStage();
  }

  setReadinessBefore(value: number | null): void {
    if (!this.run) return;
    this.run = { ...this.run, readinessBefore: value };
    this.enterStage();
  }

  enterStage(): void {
    const run = this.run;
    if (!run) return this.openLauncher();
    const stage = currentStage(run);
    const now = performance.now();
    switch (stage.kind) {
      case 'probe-before':
        return this.show(new ProbeScreen(this, stage.kind));
      case 'probe-after':
        if (tooShortForMeasure(run)) {
          this.run = { ...run, index: run.stages.length - 1 };
          return this.show(new FinishScreen(this, this.run));
        }
        return this.show(new ProbeScreen(this, stage.kind));
      case 'drill':
        return this.show(createDrillScreen(this, stage.drillId, now));
      case 'finish':
        return this.show(new FinishScreen(this, run));
    }
  }

  completeProbe(summary: ProbeSummary | null): void {
    if (!this.run) return;
    this.run = completeProbe(this.run, summary);
    this.enterStage();
  }

  completeDrill(summary: DrillSummary): void {
    if (!this.run) return;
    this.run = completeDrill(this.run, summary);
    this.enterStage();
  }

  finishEarly(summary: DrillSummary): void {
    if (!this.run) return;
    const { earlyExit: _, ...rest } = summary;
    this.run = finishEarly(this.run, rest);
    this.enterStage();
  }

  abandonRun(): void {
    this.run = null;
    this.openLauncher();
  }

  /** Build the v2 SessionRecord exactly as the web app does and persist it. */
  recordRun(run: Run, readinessAfter: number | null): { record: SessionRecord; sessions: SessionRecord[] } {
    const record = toRecord(run, readinessAfter, 'keyboard', { nowIso: () => new Date().toISOString() }, 'tui');
    const sessions = appendSession(this.storage, record);
    this.queueSessionReceipt(record);
    this.autoSync();
    if (this.run === run) this.run = null;
    return { record, sessions };
  }

  /** Stage position among drills, e.g. [2, 3] for “Step 2 of 3”. */
  drillPosition(): [number, number] {
    const run = this.run;
    if (!run) return [1, 1];
    const drills = run.stages.filter((s) => s.kind === 'drill').length;
    const done = run.stages.slice(0, run.index).filter((s) => s.kind === 'drill').length;
    return [done + 1, drills];
  }
}
