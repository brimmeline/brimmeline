/**
 * Terminal lifecycle, frame scheduling and the session-run state machine.
 *
 * Frames are rendered on demand: after a key press, on resize, or when the
 * active screen (or an unsettled plate) asks for one. When nothing animates,
 * no timer is armed at all, so an idle Brimmeline costs 0% CPU.
 */
import { randomUUID } from 'node:crypto';
import { BOLD, Canvas, DiffRenderer, TERM } from './ansi.ts';
import { drawPlate, PLATE_PARTICLES, PlateSim } from './braillePlate.ts';
import { KITTY_PARTICLES, KittyPlateRenderer, type KittyPlateRect } from './kittyPlate.ts';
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
  /** Optional headless frame sink (used by the Rex non-terminal block worker). */
  onFrame?: (canvas: Canvas, meta: { bg: number; settled: boolean; screen: string }) => void;
}

const MIN_W = 60;
const MIN_H = 20;
const PLATE_FRAME_MS = 33;

export class App {
  readonly storage: FileStorage;
  readonly version: string;
  readonly plate: PlateSim;
  palette: Palette;
  prefs: UserPreferences;
  run: Run | null = null;
  screen: Screen;
  syncStatus = '';
  syncBusy = false;
  private syncPending = false;
  private readonly syncOptions: SyncOptions;

  private readonly input: NodeJS.ReadStream;
  private readonly output: NodeJS.WriteStream;
  private readonly onFrame?: AppOptions['onFrame'];
  private readonly renderer = new DiffRenderer();
  private readonly kitty: KittyPlateRenderer | null;
  private readonly launcher: LauncherScreen;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private immediate: ReturnType<typeof setImmediate> | null = null;
  private plateShown = false;
  private plateDrawnThisFrame = false;
  private plateRect: KittyPlateRect | null = null;
  private plateClock: number | null = null;
  private running = false;
  private readonly onData = (data: Buffer | string) => this.handleInput(String(data));
  private readonly onResize = () => {
    this.renderer.invalidate();
    this.kitty?.invalidate();
    this.requestFrame();
  };

  constructor({ storage, version, input, output, theme, fetchImpl, onFrame, kittyPlate = false }: AppOptions) {
    this.syncOptions = { fetchImpl };
    this.storage = storage;
    this.version = version;
    this.input = input;
    this.output = output;
    this.onFrame = onFrame;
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

  /* ------------------------------ lifecycle ------------------------------ */

  start(): void {
    this.running = true;
    if (!this.onFrame) {
      this.output.write(TERM.altScreenOn + TERM.hideCursor + TERM.wrapOff + TERM.clear);
      if (this.input.isTTY) this.input.setRawMode(true);
      this.input.setEncoding('utf8');
      this.input.on('data', this.onData);
      this.input.resume();
      this.output.on('resize', this.onResize);
    }
    this.autoSync();
    this.requestFrame();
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
    if (this.timer) clearTimeout(this.timer);
    if (this.immediate) clearImmediate(this.immediate);
    if (!this.onFrame) {
      this.input.off('data', this.onData);
      this.output.off('resize', this.onResize);
      if (this.input.isTTY) this.input.setRawMode(false);
      this.input.pause();
      if (this.input !== process.stdin) this.input.destroy();
      const cleared = this.kitty?.clear() ?? '';
      this.output.write(cleared + TERM.reset + TERM.wrapOn + TERM.showCursor + TERM.altScreenOff);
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
    if (!this.running || this.immediate) return;
    this.immediate = setImmediate(() => {
      this.immediate = null;
      this.frame();
    });
  }

  show(screen: Screen): void {
    this.screen = screen;
    this.requestFrame();
  }

  /** Screens call this to place the live plate; the app keeps it simulating while visible. */
  drawPlate(c: Canvas, x: number, y: number, cols: number, rows: number): void {
    this.plateDrawnThisFrame = true;
    if (this.kitty) {
      this.plateRect = { x, y, cols, rows };
      return;
    }
    drawPlate(c, this.plate, x, y, cols, rows, this.palette);
  }

  private frame(): void {
    if (!this.running) return;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const now = performance.now();

    if (this.plateShown && !this.plate.settled) {
      this.plate.advance(this.plateClock === null ? 0 : now - this.plateClock);
      this.plateClock = now;
    } else {
      this.plateClock = null;
    }

    const p = this.palette;
    const c = new Canvas(this.width, this.height, p.bg, p.ink);
    this.plateDrawnThisFrame = false;
    this.plateRect = null;
    if (c.width < MIN_W || c.height < MIN_H) {
      c.center(0, c.width, Math.floor(c.height / 2) - 1, 'Brimmeline needs a little more room.', { fg: p.ink, attr: BOLD });
      c.center(0, c.width, Math.floor(c.height / 2) + 1, `${MIN_W}×${MIN_H} or larger · now ${c.width}×${c.height}`, { fg: p.muted });
    } else {
      this.screen.render(c, now);
    }
    this.plateShown = this.plateDrawnThisFrame;
    if (this.onFrame) {
      this.onFrame(c, { bg: p.bg, settled: this.plate.settled, screen: this.screen.constructor.name });
    } else {
      const out = this.renderer.frame(c);
      if (this.kitty) {
        if (!this.plateRect) {
          const cleared = this.kitty.clear();
          const combined = cleared + out;
          if (combined) this.output.write(combined);
        } else {
          const fullRepaint = out.includes(TERM.clear);
          if (fullRepaint) this.kitty.invalidate();
          const img = this.kitty.frame(this.plate, this.plateRect, p, fullRepaint);
          const combined = out + img;
          if (combined) this.output.write(combined);
        }
      } else if (out) {
        this.output.write(out);
      }
    }
    this.schedule(now);
  }

  private schedule(now: number): void {
    let delay = this.screen.nextFrame(now);
    if (this.plateShown && !this.plate.settled) delay = delay === null ? PLATE_FRAME_MS : Math.min(delay, PLATE_FRAME_MS);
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
    for (const k of parseKeys(data)) {
      if (!this.running) return;
      if (isCtrl(k, 'c')) {
        this.quit();
        return;
      }
      if (isCtrl(k, 't') || (!this.screen.textInput && !this.screen.capturesT && k.name === 'char' && !k.ctrl && !k.alt && k.ch === 't')) {
        this.toggleTheme();
        continue;
      }
      this.screen.key(k, now);
    }
    this.requestFrame();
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

  openZen(): void {
    this.show(new ZenScreen(this));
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
