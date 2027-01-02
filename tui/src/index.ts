/**
 * brimmeline — the terminal companion to the Brimmeline web app.
 * Zero dependencies: Node built-ins + app/src/core, bundled into one file.
 */
import { parse } from 'node:path';
import { buffer } from 'node:stream/consumers';
import { ReadStream } from 'node:tty';
import { openSync, readFileSync } from 'node:fs';
import pkg from '../package.json' with { type: 'json' };
import { Canvas, canvasToString } from './ansi.ts';
import { App } from './app.ts';
import { drawPlate, PlateSim, SETTLE_MS } from './braillePlate.ts';
import {
  buildCompactReceiptLines, drawStyledPlate, parsePlateStyle, type PlateStyle, renderLargePrint,
} from './plateGlyphs.ts';
import { createCustomArticle, parsePastedNewsletter, type ReadingArticle } from './core.ts';
import { exportSessionsJson, loadLicense, loadPreferences, importSessionsJson, loadSessions, SESSIONS_STORAGE_KEY } from './core.ts';
import { defaultDataDir, FileStorage } from './storage.ts';
import { supportsKittyGraphics } from './kittyPlate.ts';
import { REX_LUA_MODULE, resolveExerciseArg, resolveRoutineArg } from './rexIntegration.ts';
import { runRexWorker } from './rexWorker.ts';
import { activateLicense, canSyncLicense, deactivateLicense, maskedKey, sessionCount, syncNow } from './sync.ts';
import { DAYLIGHT, NIGHT } from './theme.ts';

const VERSION: string = pkg.version;

const HELP = `  ⠀⣠⣖⠺⠗⣲⣄⠀   BRIMMELINE ${VERSION}
  ⣸⡙⠑⢄⡠⠊⢋⣇   A short warm-up for words, numbers and attention.
  ⢹⣡⡠⠊⠑⢄⣌⡏
  ⠀⠙⠯⢴⡦⠽⠋⠀   brimmeline.com

Practice
  brimmeline                    open the launcher
  brimmeline NAME               exercise number or name, or routine id (4, breath, wake-up)
  brimmeline --routine ID       start a routine (1-6 or id, e.g. wake-up)
  brimmeline --exercise ID      start an exercise (1-9 or name, e.g. arithmetic)
  brimmeline --read FILE        practice Nº 09: DICTION with a text/Markdown file (- for stdin)

Plate & keepsake
  brimmeline --zen [SPEC]       open the interactive Chladni plate (0..4, scatter, or n,m)
  brimmeline --plate [SPEC]     print an art-only settled plate and exit
  brimmeline --last             print the keepsake stamp for your last session
  brimmeline --plate-demo [S]   print a settled plate with timing & nodal diagnostics

Data, sync & integration
  brimmeline --export           print all sessions as web-app–compatible v2 JSON
  brimmeline --import FILE      merge a web-app backup JSON into local history
  brimmeline --activate [KEY]   activate Polar license & sync (or BRIMMELINE_LICENSE_KEY)
  brimmeline --sync             merge sessions now · --sync-status · --deactivate
  brimmeline --rex-init         print the Rex Lua module (~/.config/rex/brimmeline.lua)

Options
  --style STYLE                 plate shader: dots (Beads ·•), retina (pixel), braille, sparse, ascii (G cycles)
  --light / --dark              start in Daylight or Night (T toggles at any time)
  --with-metrics                include reaction time & readiness in --last output
  --kitty-plate / --no-kitty-plate   toggle Kitty Graphics plate rendering
  --data-dir DIR                override data directory (default ~/.config/brimmeline)
  --no-color                    disable ANSI colour (also NO_COLOR=1)
  --help keys                   show all launcher, drill and Readline keyboard shortcuts
  --version                     print the version`;

const HELP_KEYS = `BRIMMELINE ${VERSION} · Keyboard shortcuts

Launcher
  ←→             switch Exercises / Routines
  ↑↓ / j k       select item (Home / End jump to first / last)
  Enter / Space  start selection · 1-9 exercise · 1-6 routine
  A / ⌫          add to sequence / remove last (or delete saved)
  R / S          run sequence / save sequence
  B              toggle before/after reaction time
  Y              session history · U sync & license
  P              open plate controls menu (shader, presets, n/m, kick, scatter)
  G              cycle plate shader (Beads ·• / Retina / Braille / Sparse / ASCII)
  Z              plate-only Zen mode · [ ] mode · Shift+K kick · X scatter
  ? then P       toggle automatic scrollback receipt on quit
  ? then C       keyboard layout settings · V toggles Vim h/j/k/l
  T              Night / Daylight theme · Q / Esc / Ctrl+C quit

In a drill
  Tab            next drill (saves effort so far)
  Ctrl+F         finish run early (moves right while editing text)
  Enter          continue once finished · Esc Esc leave without saving

Readline navigation & text editing
  Ctrl+P/N       up / down · Ctrl+B/F left / right · Ctrl+A/E start / end
  Alt+B/F        previous / next word · Ctrl+U/K/W erase left / right / word`;

const KNOWN_FLAGS = [
  '--help', '--version', '--routine', '--exercise', '--read', '--zen', '--plate',
  '--plate-demo', '--last', '--print-last', '--with-metrics', '--style', '--light',
  '--dark', '--kitty-plate', '--no-kitty-plate', '--no-color', '--data-dir',
  '--export', '--import', '--activate', '--sync', '--sync-status', '--deactivate',
  '--rex-init', '--preview',
] as const;

function suggestFlag(bad: string): string | null {
  let best: string | null = null;
  let bestDist = 4;
  for (const candidate of KNOWN_FLAGS) {
    const a = bad;
    const b = candidate;
    const dp = Array.from({ length: a.length + 1 }, (_, i) => i);
    for (let j = 1; j <= b.length; j++) {
      let prev = dp[0];
      dp[0] = j;
      for (let i = 1; i <= a.length; i++) {
        const cur = dp[i];
        dp[i] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[i], dp[i - 1]);
        prev = cur;
      }
    }
    if (dp[a.length] < bestDist) {
      bestDist = dp[a.length];
      best = candidate;
    }
  }
  return best;
}

interface Args {
  action?: '--activate' | '--sync' | '--sync-status' | '--deactivate';
  key?: string;
  help: boolean;
  helpKeys: boolean;
  version: boolean;
  preview: boolean;
  printLast: boolean;
  withMetrics: boolean;
  plateArt: string | null;
  plateStyle: PlateStyle | undefined;
  plateDemo: string | null;
  exportJson: boolean;
  readFile?: string;
  routine?: string;
  exercise?: string;
  zen: boolean;
  zenSpec: string | null;
  rexInit: boolean;
  kittyPlate: boolean | undefined;
  importFile: string | null;
  dataDir: string | null;
  theme: 'dark' | 'light' | undefined;
  color: boolean;
  rexBlock: boolean;
  cols: number;
  rows: number;
}

export function parseArgs(argv: readonly string[]): Args {
  const args: Args = {
    help: false, helpKeys: false, version: false, preview: false, printLast: false, withMetrics: false,
    plateArt: null, plateStyle: undefined, plateDemo: null, exportJson: false, zen: false, zenSpec: null, rexInit: false,
    kittyPlate: undefined, importFile: null, dataDir: null, theme: undefined,
    color: !process.env.NO_COLOR, rexBlock: false, cols: 80, rows: 24,
  };
  if (argv.length === 1 && !argv[0].startsWith('-')) {
    try {
      args.exercise = resolveExerciseArg(argv[0]);
    } catch {
      args.routine = resolveRoutineArg(argv[0]);
    }
    return args;
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const [flag, inline] = arg.includes('=') ? [arg.slice(0, arg.indexOf('=')), arg.slice(arg.indexOf('=') + 1)] : [arg, undefined];
    switch (flag) {
      case '-h': case '--help': {
        args.help = true;
        const next = argv[i + 1];
        if (inline === 'keys' || next === 'keys') {
          args.helpKeys = true;
          if (next === 'keys') i++;
        }
        break;
      }
      case '-v': case '--version': args.version = true; break;
      case '--plate-demo': {
        const next = argv[i + 1];
        args.plateDemo = inline ?? (next && !next.startsWith('-') ? (i++, next) : '0');
        break;
      }
      case '--plate': {
        const next = argv[i + 1];
        args.plateArt = inline ?? (next && !next.startsWith('-') ? (i++, next) : '0');
        break;
      }
      case '--style': {
        const raw = inline ?? argv[++i];
        const parsed = parsePlateStyle(raw);
        if (!parsed) throw new Error(`--style expects dots, braille, sparse or ascii (got "${raw ?? ''}").`);
        args.plateStyle = parsed;
        break;
      }
      case '--preview': args.preview = true; break;
      case '--last': case '--print-last': args.printLast = true; break;
      case '--with-metrics': args.withMetrics = true; break;
      case '--activate': case '--sync': case '--sync-status': case '--deactivate':
        if (args.action) throw new Error('Choose one license or sync command.');
        args.action = flag;
        if (flag === '--activate') {
          const next = argv[i + 1];
          args.key = inline ?? (next && !next.startsWith('-') ? argv[++i] : process.env.BRIMMELINE_LICENSE_KEY);
        }
        break;
      case '--read': {
        const file = inline ?? argv[++i];
        if (!file || (!inline && file !== '-' && file.startsWith('-'))) throw new Error('--read requires FILE or - for stdin.');
        args.readFile = file;
        break;
      }
      case '--routine': {
        const id = inline ?? argv[++i];
        if (!id || (!inline && id.startsWith('-'))) throw new Error('--routine requires an ID (1-6 or routine name).');
        args.routine = id;
        break;
      }
      case '--exercise': {
        const id = inline ?? argv[++i];
        if (!id || (!inline && id.startsWith('-'))) throw new Error('--exercise requires an ID (1-9 or exercise name).');
        args.exercise = id;
        break;
      }
      case '--zen': {
        args.zen = true;
        const next = argv[i + 1];
        if (inline !== undefined) args.zenSpec = inline;
        else if (next && !next.startsWith('-')) {
          args.zenSpec = next;
          i++;
        }
        break;
      }
      case '--rex-init': args.rexInit = true; break;
      case '--kitty-plate': args.kittyPlate = true; break;
      case '--no-kitty-plate': args.kittyPlate = false; break;
      case '--export': args.exportJson = true; break;
      case '--import': args.importFile = inline ?? argv[++i] ?? null; break;
      case '--data-dir': args.dataDir = inline ?? argv[++i] ?? null; break;
      case '--light': args.theme = 'light'; break;
      case '--dark': args.theme = 'dark'; break;
      case '--no-color': args.color = false; break;
      case '--rex-block': args.rexBlock = true; break;
      case '--cols': args.cols = Math.max(20, Number(inline ?? argv[++i]) || 80); break;
      case '--rows': args.rows = Math.max(8, Number(inline ?? argv[++i]) || 24); break;
      default: {
        const hint = suggestFlag(flag);
        throw new Error(hint
          ? `Unknown option "${flag}". Did you mean ${hint}?\nRun brimmeline --help for usage.`
          : `Unknown option "${flag}".\nRun brimmeline --help for usage.`);
      }
    }
  }
  return args;
}

function plateDemo(spec: string, color: boolean, theme: 'dark' | 'light', style?: PlateStyle, artOnly = false): string {
  const sim = new PlateSim({ seed: 0x5eed });
  const pair = /^(\d+)\s*,\s*(\d+)$/u.exec(spec);
  if (spec === 'scatter') sim.scatter();
  else if (pair) sim.setPair(Number(pair[1]), Number(pair[2]));
  else if (/^[0-4]$/u.test(spec)) sim.setPreset(Number(spec));
  else throw new Error(`--plate-demo expects 0-4, scatter or n,m (got "${spec}")`);
  const t0 = performance.now();
  const simulatedMs = sim.settleNow();
  const cpuMs = performance.now() - t0;
  const cols = 48;
  const rows = 24;
  const palette = theme === 'light' ? DAYLIGHT : NIGHT;
  const canvas = new Canvas(cols, rows, palette.bg, palette.ink);
  if (style) drawStyledPlate(canvas, sim, 0, 0, cols, rows, palette, style);
  else drawPlate(canvas, sim, 0, 0, cols, rows, palette);
  if (artOnly) {
    return `${canvasToString(canvas, color)}\n${sim.describeCompact()}`;
  }
  const nodal = sim.mode.kind === 'scatter' ? 'n/a' : `${Math.round(sim.nodalFraction() * 100)}%`;
  const advanced = sim.advance(1000);
  return [
    canvasToString(canvas, color),
    sim.describe(),
    `${sim.count} grains · settled after ${Math.round(simulatedMs)} ms simulated (target ${SETTLE_MS} ms) · ${cpuMs.toFixed(1)} ms CPU`,
    `on nodal lines: ${nodal} · asleep: ${sim.settled && !advanced ? 'yes (advance() is a no-op)' : 'no'}`,
  ].join('\n');
}

async function licenseCommand(storage: FileStorage, args: Args): Promise<void> {
  const fail = (message: string) => {
    process.stderr.write(message + '\n');
    process.exitCode = 1;
  };
  switch (args.action) {
    case '--sync-status': {
      const license = loadLicense(storage);
      const active = canSyncLicense(license);
      const enabled = active && loadPreferences(storage).syncEnabled;
      console.log(`License: ${active ? maskedKey(license) : 'locked'} · Auto-sync: ${enabled ? 'On' : 'Off'} · ${sessionCount(loadSessions(storage).length, true)}`);
      break;
    }
    case '--activate': {
      if (!args.key) return fail('Provide a key or set BRIMMELINE_LICENSE_KEY.');
      const result = await activateLicense(storage, args.key);
      if (!result.ok) return fail(result.error);
      console.log(`Activated ${result.keyMask} · ${sessionCount(loadSessions(storage).length, true)}`);
      if (!result.sync.ok) return fail('Initial sync failed. ' + result.sync.error);
      break;
    }
    case '--sync': {
      const result = await syncNow(storage);
      if (!result.ok) return fail(result.error);
      console.log(`${sessionCount(result.total)} synced · ${result.added} added`);
      break;
    }
    case '--deactivate': {
      const result = await deactivateLicense(storage);
      if (!result.ok) return fail(result.error);
      console.log('Deactivated · device slot released · auto-sync off');
      break;
    }
  }
}

export async function loadReadingArticle(file: string): Promise<ReadingArticle> {
  const stdin = file === '-';
  const bytes = stdin ? await buffer(process.stdin) : readFileSync(file);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (text.includes('\0')) throw new Error('Expected a UTF-8 text file.');
  const clean = text.replace(/[\x01-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/gu, '');
  const article = createCustomArticle(clean);
  if (!article || !article.paragraphs.some(line => /[\p{L}\p{N}]/u.test(line))) {
    throw new Error('No readable words found.');
  }
  const heading = parsePastedNewsletter(clean).sections[0]?.title;
  const fallback = stdin ? 'Standard input' : parse(file).name.replace(/\p{Cc}/gu, '');
  const title = heading && heading !== 'Pasted passage' ? heading : fallback;
  return { ...article, title, subtitle: stdin ? 'From stdin' : 'Local file' };
}

export async function main(argv: readonly string[] = process.argv.slice(2)): Promise<void> {
  let args: Args;
  try {
    args = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n`);
    process.exitCode = 2;
    return;
  }
  if (args.help) return void process.stdout.write((args.helpKeys ? HELP_KEYS : HELP) + '\n');
  if (args.version) return void process.stdout.write(VERSION + '\n');
  if (args.rexInit) return void process.stdout.write(REX_LUA_MODULE);
  if (args.plateDemo !== null) {
    try {
      process.stdout.write(plateDemo(args.plateDemo, args.color && Boolean(process.stdout.isTTY), args.theme ?? 'dark', args.plateStyle, false) + '\n');
    } catch (error) {
      process.stderr.write(`${(error as Error).message}\n`);
      process.exitCode = 2;
    }
    return;
  }
  if (args.plateArt !== null) {
    try {
      process.stdout.write(plateDemo(args.plateArt, args.color && Boolean(process.stdout.isTTY), args.theme ?? 'dark', args.plateStyle ?? 'dots', true) + '\n');
    } catch (error) {
      process.stderr.write(`${(error as Error).message}\n`);
      process.exitCode = 2;
    }
    return;
  }

  const storage = new FileStorage(args.dataDir ?? defaultDataDir());
  if (args.printLast) {
    const sessions = loadSessions(storage).sort((a, b) => Date.parse(b.completedAtIso) - Date.parse(a.completedAtIso));
    const latest = sessions[0];
    const fmt = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    const input = latest
      ? {
          completedAtLabel: Number.isFinite(Date.parse(latest.completedAtIso)) ? fmt.format(new Date(latest.completedAtIso)) : latest.completedAtIso,
          drillIds: latest.drillSummaries.filter((d) => !d.earlyExit).map((d) => d.drillId),
          partialIds: latest.drillSummaries.filter((d) => d.earlyExit).map((d) => d.drillId),
          totalSec: latest.drillSummaries.reduce((sum, d) => sum + d.durationSec, 0),
          beforeMs: latest.probeBefore?.medianMs ?? null,
          afterMs: latest.probeAfter?.medianMs ?? null,
          readinessBefore: latest.readinessBefore,
          readinessAfter: latest.readinessAfter,
          includeMetrics: args.withMetrics,
        }
      : {
          completedAtLabel: 'Sample session',
          drillIds: ['velocity-rush', 'spatial-grid', 'babble-burst'] as const,
          totalSec: 270,
          beforeMs: 312,
          afterMs: 291,
          readinessBefore: 3,
          readinessAfter: 4,
          includeMetrics: args.withMetrics,
        };
    const palette = (args.theme ?? 'dark') === 'light' ? DAYLIGHT : NIGHT;
    const out = args.plateStyle
      ? renderLargePrint(input, palette, args.plateStyle, args.color && Boolean(process.stdout.isTTY))
      : buildCompactReceiptLines(input).join('\n');
    process.stdout.write(out + '\n');
    return;
  }
  if (args.rexBlock) {
    runRexWorker({ storage, version: VERSION, cols: args.cols, rows: args.rows, theme: args.theme });
    return;
  }
  if (args.action) return licenseCommand(storage, args);
  if (args.exportJson) return void process.stdout.write(exportSessionsJson(storage) + '\n');
  if (args.importFile) {
    try {
      const before = loadSessions(storage).length;
      const merged = importSessionsJson(storage, readFileSync(args.importFile, 'utf8'));
      process.stdout.write(`Imported ${merged.length - before} new session(s); ${merged.length} total in ${storage.pathFor(SESSIONS_STORAGE_KEY)}\n`);
    } catch (error) {
      process.stderr.write(`Import failed: ${(error as Error).message}\n`);
      process.exitCode = 1;
    }
    return;
  }

  let startRoutine: ReturnType<typeof resolveRoutineArg> | undefined;
  let startExercise: ReturnType<typeof resolveExerciseArg> | undefined;
  try {
    if (args.routine) startRoutine = resolveRoutineArg(args.routine);
    if (args.exercise) startExercise = resolveExerciseArg(args.exercise);
  } catch (error) {
    process.stderr.write(`${(error as Error).message}\n`);
    process.exitCode = 2;
    return;
  }

  let input: NodeJS.ReadStream = process.stdin;
  let article: ReadingArticle | undefined;
  if (args.readFile) {
    try {
      article = await loadReadingArticle(args.readFile);
      if (args.readFile === '-') input = new ReadStream(openSync('/dev/tty', 'r'));
    } catch (error) {
      process.stderr.write(`--read failed: ${(error as Error).message}\n`);
      process.exitCode = 1;
      return;
    }
  }
  if (!input.isTTY || !process.stdout.isTTY) {
    process.stderr.write('brimmeline needs an interactive terminal. Try --help, or --plate-demo for a non-interactive preview.\n');
    process.exitCode = 1;
    return;
  }

  const kittyPlate = args.kittyPlate ?? supportsKittyGraphics();
  const app = new App({
    storage,
    version: VERSION,
    input,
    output: process.stdout,
    theme: args.theme,
    kittyPlate,
    plateStyle: args.plateStyle,
  });
  const bail = (code: number, error?: unknown) => {
    app.stop();
    if (error) process.stderr.write(`brimmeline: ${(error as Error)?.stack ?? String(error)}\n`);
    process.exit(code);
  };
  if (process.platform !== 'win32') {
    process.on('SIGTSTP', () => {
      app.suspend();
      // Keep the event loop alive until Node dispatches SIGCONT on the paused TTY.
      const keepAlive = setInterval(() => {}, 60_000);
      process.once('SIGCONT', () => clearInterval(keepAlive));
      process.kill(process.pid, 'SIGSTOP');
    });
    process.on('SIGCONT', () => app.resume());
  }
  process.on('SIGINT', () => bail(130));
  process.on('SIGTERM', () => bail(143));
  process.on('SIGHUP', () => bail(129));
  process.on('uncaughtException', (error) => bail(1, error));
  process.on('unhandledRejection', (error) => bail(1, error));
  process.on('exit', () => app.stop());
  if (args.preview) app.openPreview();
  else if (article) app.startRun(['reading'], article);
  else if (startRoutine) app.startRun(startRoutine);
  else if (startExercise) app.startRun([startExercise]);
  else if (args.zen) {
    if (args.zenSpec) {
      const pair = /^(\d+)\s*,\s*(\d+)$/u.exec(args.zenSpec);
      if (args.zenSpec === 'scatter') app.plate.scatter();
      else if (pair) app.plate.setPair(Number(pair[1]), Number(pair[2]));
      else if (/^[0-4]$/u.test(args.zenSpec)) app.plate.setPreset(Number(args.zenSpec));
    }
    app.openZen();
  }
  app.start();
}

if (import.meta.main !== false) await main();
