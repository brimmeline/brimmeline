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
import { createCustomArticle, parsePastedNewsletter, type ReadingArticle } from './core.ts';
import { exportSessionsJson, loadLicense, loadPreferences, importSessionsJson, loadSessions, SESSIONS_STORAGE_KEY } from './core.ts';
import { defaultDataDir, FileStorage } from './storage.ts';
import { supportsKittyGraphics } from './kittyPlate.ts';
import { REX_LUA_MODULE, resolveExerciseArg, resolveRoutineArg } from './rexIntegration.ts';
import { runRexWorker } from './rexWorker.ts';
import { activateLicense, canSyncLicense, deactivateLicense, maskedKey, sessionCount, syncNow } from './sync.ts';
import { DAYLIGHT, NIGHT } from './theme.ts';

const VERSION: string = pkg.version;

const HELP = `brimmeline ${VERSION} · a short warm-up for words, numbers and attention, in your terminal.

Usage
  brimmeline                 open the launcher (needs an interactive terminal)
  brimmeline --routine ID    start a routine directly (1-6 or id, e.g. wake-up)
  brimmeline --exercise ID   start an exercise directly (1-9 or name, e.g. arithmetic)
  brimmeline --zen           open straight into the interactive Chladni plate
  brimmeline --read FILE     start Nº 09: DICTION with a text or Markdown file
  brimmeline --read -        read UTF-8 text from stdin, then use /dev/tty for keys
  brimmeline --rex-init      print the Rex Lua module (~/.config/rex/brimmeline.lua)
  brimmeline --plate-demo    print a settled Braille Chladni plate and exit
             [=0..4|scatter|n,m]   choose a preset, scatter, or a custom (n, m) mode
  brimmeline --export        print all sessions as a v2 backup JSON (web-app compatible)
  brimmeline --import FILE   merge a web-app backup JSON into local history
  brimmeline --activate [KEY] activate Polar and sync (defaults to BRIMMELINE_LICENSE_KEY)
  brimmeline --sync          merge sessions now, even with auto-sync off
  brimmeline --sync-status   show local license, auto-sync and session count offline
  brimmeline --deactivate    release this device and turn off sync
  brimmeline --version       print the version
  brimmeline --help          this help

Options
  --data-dir DIR             where sessions, preferences and license live
                             (default: $BRIMMELINE_HOME, $XDG_CONFIG_HOME/brimmeline or ~/.config/brimmeline)
  --light / --dark           start in Daylight or Night (T toggles at any time)
  --kitty-plate              render the Chladni plate with Kitty graphics (auto in Rex/Kitty/Ghostty)
  --no-kitty-plate           force Unicode Braille plate rendering
  --no-color                 plate demo without ANSI colour (also NO_COLOR=1)

Launcher keys
  ←→ switch Exercises / Routines · ↑↓ select · Enter / Space start selection
  1-9 start an exercise · 1-6 start a routine (in Routines)
  A add to sequence · ⌫ remove last · R run sequence · ? show keys
  B before/after reaction time · Y history · Z plate-only mode · [ ] plate mode · Shift+K kick
  U sync & license (offline by default)
  ? then C keyboard settings · V toggles Vim h/j/k/l (on by default)
  T theme · Q / Esc / Ctrl+C quit

Readline navigation: Ctrl+P/N up/down · Ctrl+B/F left/right · Ctrl+A/E first/last
Text editing: Ctrl+A/E start/end · Ctrl+B/F character · Alt+B/F word
  Ctrl+U erase to start · Ctrl+K erase to end · Ctrl+W erase previous word
  While editing text, Ctrl+F moves right.

In a drill: Tab next · Ctrl+F I'm ready (skip the rest) · Enter continue when done · Esc Esc leave`;

interface Args {
  action?: '--activate' | '--sync' | '--sync-status' | '--deactivate';
  key?: string;
  help: boolean;
  version: boolean;
  plateDemo: string | null;
  exportJson: boolean;
  readFile?: string;
  routine?: string;
  exercise?: string;
  zen: boolean;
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
    help: false, version: false, plateDemo: null, exportJson: false, zen: false, rexInit: false,
    kittyPlate: undefined, importFile: null, dataDir: null, theme: undefined,
    color: !process.env.NO_COLOR, rexBlock: false, cols: 80, rows: 24,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const [flag, inline] = arg.includes('=') ? [arg.slice(0, arg.indexOf('=')), arg.slice(arg.indexOf('=') + 1)] : [arg, undefined];
    switch (flag) {
      case '-h': case '--help': args.help = true; break;
      case '-v': case '--version': args.version = true; break;
      case '--plate-demo': {
        const next = argv[i + 1];
        args.plateDemo = inline ?? (next && !next.startsWith('-') ? (i++, next) : '0');
        break;
      }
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
      case '--zen': args.zen = true; break;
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
      default:
        throw new Error(`Unknown option.\nRun brimmeline --help for usage.`);
    }
  }
  return args;
}

function plateDemo(spec: string, color: boolean, theme: 'dark' | 'light'): string {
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
  drawPlate(canvas, sim, 0, 0, cols, rows, palette);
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
  if (args.help) return void process.stdout.write(HELP + '\n');
  if (args.version) return void process.stdout.write(VERSION + '\n');
  if (args.rexInit) return void process.stdout.write(REX_LUA_MODULE);
  if (args.plateDemo !== null) {
    try {
      process.stdout.write(plateDemo(args.plateDemo, args.color && Boolean(process.stdout.isTTY), args.theme ?? 'dark') + '\n');
    } catch (error) {
      process.stderr.write(`${(error as Error).message}\n`);
      process.exitCode = 2;
    }
    return;
  }

  const storage = new FileStorage(args.dataDir ?? defaultDataDir());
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
  const app = new App({ storage, version: VERSION, input, output: process.stdout, theme: args.theme, kittyPlate });
  const bail = (code: number, error?: unknown) => {
    app.stop();
    if (error) process.stderr.write(`brimmeline: ${(error as Error)?.stack ?? String(error)}\n`);
    process.exit(code);
  };
  process.on('SIGINT', () => bail(130));
  process.on('SIGTERM', () => bail(143));
  process.on('SIGHUP', () => bail(129));
  process.on('uncaughtException', (error) => bail(1, error));
  process.on('unhandledRejection', (error) => bail(1, error));
  process.on('exit', () => app.stop());
  if (article) app.startRun(['reading'], article);
  else if (startRoutine) app.startRun(startRoutine);
  else if (startExercise) app.startRun([startExercise]);
  else if (args.zen) app.openZen();
  app.start();
}

if (import.meta.main !== false) await main();
