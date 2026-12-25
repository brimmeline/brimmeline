/**
 * brimmeline — the terminal companion to the Brimmeline web app.
 * Zero dependencies: Node built-ins + app/src/core, bundled into one file.
 */
import { readFileSync } from 'node:fs';
import pkg from '../package.json' with { type: 'json' };
import { Canvas, canvasToString } from './ansi.ts';
import { App } from './app.ts';
import { drawPlate, PlateSim, SETTLE_MS } from './braillePlate.ts';
import { exportSessionsJson, importSessionsJson, loadSessions, SESSIONS_STORAGE_KEY } from './core.ts';
import { defaultDataDir, FileStorage } from './storage.ts';
import { DAYLIGHT, NIGHT } from './theme.ts';

const VERSION: string = pkg.version;

const HELP = `brimmeline ${VERSION} — a short warm-up for words, numbers and attention, in your terminal.

Usage
  brimmeline                 open the launcher (needs an interactive terminal)
  brimmeline --plate-demo    print a settled Braille Chladni plate and exit
             [=0..4|scatter|n,m]   choose a preset, scatter, or a custom (n, m) mode
  brimmeline --export        print all sessions as a v2 backup JSON (web-app compatible)
  brimmeline --import FILE   merge a web-app backup JSON into local history
  brimmeline --version       print the version
  brimmeline --help          this help

Options
  --data-dir DIR             where sessions.json / preferences.json live
                             (default: $BRIMMELINE_HOME, $XDG_CONFIG_HOME/brimmeline or ~/.config/brimmeline)
  --light / --dark           start in Daylight or Night (T toggles at any time)
  --no-color                 plate demo without ANSI colour (also NO_COLOR=1)

Launcher keys
  ←→ switch Exercises / Routines · ↑↓ select · Enter / Space start selection
  1-8 start an exercise · 1-6 start a routine (in Routines)
  A add to sequence · ⌫ remove last · R run sequence · ? show keys
  B before/after reaction time · H history · Z plate-only mode · [ ] plate mode · K kick
  T theme · Q / Esc / Ctrl+C quit

In a drill: Tab next · Ctrl+F I'm ready (skip the rest) · Enter continue when done · Esc Esc leave`;

interface Args {
  help: boolean;
  version: boolean;
  plateDemo: string | null;
  exportJson: boolean;
  importFile: string | null;
  dataDir: string | null;
  theme: 'dark' | 'light' | undefined;
  color: boolean;
}

export function parseArgs(argv: readonly string[]): Args {
  const args: Args = {
    help: false, version: false, plateDemo: null, exportJson: false, importFile: null, dataDir: null, theme: undefined,
    color: !process.env.NO_COLOR,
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
      case '--export': args.exportJson = true; break;
      case '--import': args.importFile = inline ?? argv[++i] ?? null; break;
      case '--data-dir': args.dataDir = inline ?? argv[++i] ?? null; break;
      case '--light': args.theme = 'light'; break;
      case '--dark': args.theme = 'dark'; break;
      case '--no-color': args.color = false; break;
      default:
        throw new Error(`Unknown option: ${arg}\nRun brimmeline --help for usage.`);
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

export function main(argv: readonly string[] = process.argv.slice(2)): void {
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

  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    process.stderr.write('brimmeline needs an interactive terminal. Try --help, or --plate-demo for a non-interactive preview.\n');
    process.exitCode = 1;
    return;
  }

  const app = new App({ storage, version: VERSION, input: process.stdin, output: process.stdout, theme: args.theme });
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
  app.start();
}

main();
