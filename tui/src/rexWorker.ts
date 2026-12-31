/**
 * Headless stdio JSON-lines worker for the Rex non-terminal block plugin
 * (`com.brimmeline.warmup` in `rex-plugin/brimmeline.lua`).
 *
 * Activated via `brimmeline --rex-block [--cols N] [--rows N]`.
 * Reuses 100% of Brimmeline's TUI engine, shared core, GloVe vectors, v2
 * sessions storage, and Polar sync, encoding changed Canvas rows into compact
 * run-length spans for `rex.tui.frame`.
 */
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { parse } from 'node:path';
import { createInterface } from 'node:readline';
import { hex, type Canvas } from './ansi.ts';
import { App } from './app.ts';
import {
  ACTIVE_DRILL_IDS, ROUTINES, createCustomArticle, parsePastedNewsletter,
  type DrillId, type ReadingArticle, type RoutineId,
} from './core.ts';
import type { Key } from './input.ts';
import type { FileStorage } from './storage.ts';

export interface RexWorkerOptions {
  storage: FileStorage;
  version: string;
  cols?: number;
  rows?: number;
  theme?: 'dark' | 'light';
}

type Span = [x: number, fg: string, bg: string, attr: number, text: string];

function send(msg: Record<string, unknown>): void {
  process.stdout.write(JSON.stringify(msg) + '\n');
}

function mapRexKey(ev: Record<string, unknown>): Key {
  let raw = typeof ev.key === 'string' ? ev.key : '';
  let ctrl = Boolean(ev.ctrl);
  let alt = Boolean(ev.alt);
  let shift = Boolean(ev.shift);

  while (/^(ctrl|alt|shift|meta)\+/iu.test(raw)) {
    const idx = raw.indexOf('+');
    const mod = raw.slice(0, idx).toLowerCase();
    raw = raw.slice(idx + 1);
    if (mod === 'ctrl') ctrl = true;
    else if (mod === 'alt' || mod === 'meta') alt = true;
    else if (mod === 'shift') shift = true;
  }

  const lower = raw.toLowerCase();
  if (lower === 'enter' || lower === 'return') return { name: 'enter', ch: '', ctrl, alt };
  if (lower === 'tab') return { name: shift ? 'backtab' : 'tab', ch: '', ctrl, alt };
  if (lower === 'backtab') return { name: 'backtab', ch: '', ctrl, alt };
  if (lower === 'backspace' || lower === 'bs') return { name: 'backspace', ch: '', ctrl, alt };
  if (lower === 'delete' || lower === 'del') return { name: 'delete', ch: '', ctrl, alt };
  if (lower === 'esc' || lower === 'escape') return { name: 'escape', ch: '', ctrl, alt };
  if (lower === 'up') return { name: 'up', ch: '', ctrl, alt };
  if (lower === 'down') return { name: 'down', ch: '', ctrl, alt };
  if (lower === 'left') return { name: 'left', ch: '', ctrl, alt };
  if (lower === 'right') return { name: 'right', ch: '', ctrl, alt };
  if (lower === 'home') return { name: 'home', ch: '', ctrl, alt };
  if (lower === 'end') return { name: 'end', ch: '', ctrl, alt };
  if (lower === 'pageup' || lower === 'pgup') return { name: 'pageup', ch: '', ctrl, alt };
  if (lower === 'pagedown' || lower === 'pgdn') return { name: 'pagedown', ch: '', ctrl, alt };
  if (lower === 'space') return { name: 'char', ch: ' ', ctrl, alt };

  if (ctrl && raw.length === 1) {
    return { name: 'char', ch: lower, ctrl: true, alt };
  }
  const text = typeof ev.text === 'string' && ev.text.length > 0
    ? ev.text
    : (raw.length === 1 ? (shift ? raw.toUpperCase() : raw) : '');
  if (text) {
    const ch = [...text][0];
    return { name: 'char', ch, ctrl, alt };
  }
  return { name: 'unknown', ch: '', ctrl, alt };
}

function loadArticleFromPath(filePath: string): ReadingArticle {
  const bytes = readFileSync(filePath);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (text.includes('\0')) throw new Error('Expected a UTF-8 text or Markdown file.');
  const clean = text.replace(/[\x01-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/gu, '');
  const article = createCustomArticle(clean);
  if (!article || !article.paragraphs.some(line => /[\p{L}\p{N}]/u.test(line))) {
    throw new Error('No readable words found in file.');
  }
  const heading = parsePastedNewsletter(clean).sections[0]?.title;
  const fallback = parse(filePath).name.replace(/\p{Cc}/gu, '');
  const title = heading && heading !== 'Pasted passage' ? heading : fallback;
  return { ...article, title, subtitle: 'Local file' };
}

function encodeRow(c: Canvas, y: number, defaultBg: number): Span[] {
  const spans: Span[] = [];
  const rowOffset = y * c.width;
  let x = 0;
  while (x < c.width) {
    const idx = rowOffset + x;
    const ch = c.chars[idx];
    const fg = c.fg[idx];
    const bg = c.bg[idx];
    const attr = c.attr[idx];

    if (ch === ' ' && bg === defaultBg && attr === 0) {
      x++;
      continue;
    }

    const startX = x;
    let text = ch;
    x++;
    while (x < c.width) {
      const nIdx = rowOffset + x;
      const nCh = c.chars[nIdx];
      const nFg = c.fg[nIdx];
      const nBg = c.bg[nIdx];
      const nAttr = c.attr[nIdx];
      if (nFg !== fg || nBg !== bg || nAttr !== attr) break;
      if (nCh === ' ' && nBg === defaultBg && nAttr === 0) break;
      text += nCh;
      x++;
    }
    spans.push([startX, hex(fg), hex(bg), attr, text]);
  }
  return spans;
}

export function runRexWorker({ storage, version, cols = 80, rows = 24, theme }: RexWorkerOptions): void {
  const mockInput = Object.assign(new EventEmitter(), {
    isTTY: false,
    setRawMode() {},
    setEncoding() {},
    resume() {},
    pause() {},
    destroy() {},
  }) as unknown as NodeJS.ReadStream;

  const mockOutput = Object.assign(new EventEmitter(), {
    columns: Math.max(20, cols),
    rows: Math.max(8, rows),
    write() { return true; },
  }) as unknown as NodeJS.WriteStream & { columns: number; rows: number };

  let frameSeq = 0;
  let prevW = -1;
  let prevH = -1;
  let prevBg = -1;
  let prevRowHashes: string[] = [];
  let pendingPing: { id: number; t0: number } | null = null;

  const app = new App({
    storage,
    version,
    input: mockInput,
    output: mockOutput,
    theme,
    onFrame(c, meta) {
      const t0 = performance.now();
      const full = c.width !== prevW || c.height !== prevH || meta.bg !== prevBg;
      if (full) {
        prevW = c.width;
        prevH = c.height;
        prevBg = meta.bg;
        prevRowHashes = new Array<string>(c.height).fill('');
      }
      const changed: Array<[number, Span[]]> = [];
      for (let y = 0; y < c.height; y++) {
        const spans = encodeRow(c, y, meta.bg);
        const serialized = JSON.stringify(spans);
        if (full || serialized !== prevRowHashes[y]) {
          prevRowHashes[y] = serialized;
          changed.push([y, spans]);
        }
      }
      const encodeMs = performance.now() - t0;
      frameSeq++;
      const payload: Record<string, unknown> = {
        t: 'frame',
        seq: frameSeq,
        w: c.width,
        h: c.height,
        bg: hex(meta.bg),
        full,
        rows: changed,
        settled: meta.settled,
        screen: meta.screen,
        encodeMs: Number(encodeMs.toFixed(3)),
      };
      if (pendingPing) {
        payload.pingId = pendingPing.id;
        payload.t0 = pendingPing.t0;
        pendingPing = null;
      }
      send(payload);
    },
  });

  const routineIds = new Set<string>(ROUTINES.map(r => r.id));
  const drillIds = new Set<string>(ACTIVE_DRILL_IDS);

  const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', (line) => {
    if (!line.trim()) return;
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(line) as Record<string, unknown>;
    } catch {
      return;
    }

    switch (msg.t) {
      case 'resize': {
        const w = Math.max(20, Number(msg.w) || 80);
        const h = Math.max(8, Number(msg.h) || 24);
        if (w !== mockOutput.columns || h !== mockOutput.rows) {
          mockOutput.columns = w;
          mockOutput.rows = h;
          app.notifyResize();
        }
        break;
      }
      case 'key': {
        const k = mapRexKey(msg);
        if (typeof msg.pingId === 'number') pendingPing = { id: msg.pingId, t0: Number(msg.t0) || 0 };
        app.dispatchKey(k, performance.now());
        break;
      }
      case 'open_file': {
        try {
          const article = loadArticleFromPath(String(msg.path ?? ''));
          app.startRun(['reading'], article);
          send({ t: 'event', req: msg.req, ok: true, title: article.title, words: article.words });
        } catch (err) {
          send({ t: 'event', req: msg.req, ok: false, error: err instanceof Error ? err.message : String(err) });
        }
        break;
      }
      case 'start': {
        const id = String(msg.id ?? '');
        if (routineIds.has(id)) {
          app.startRun(id as RoutineId);
          send({ t: 'event', req: msg.req, ok: true, started: id });
        } else if (drillIds.has(id)) {
          app.startRun([id as DrillId]);
          send({ t: 'event', req: msg.req, ok: true, started: id });
        } else {
          send({ t: 'event', req: msg.req, ok: false, error: `Unknown routine or exercise "${id}".` });
        }
        break;
      }
      case 'ping': {
        const t0 = performance.now();
        if (msg.withFrame) {
          pendingPing = { id: Number(msg.id) || 0, t0: Number(msg.t0) || 0 };
          prevW = -1; // Force full Canvas encode + emit to measure worst-case render+IPC
          app.notifyResize();
        } else {
          send({ t: 'pong', id: msg.id, t0: msg.t0, workerMs: Number((performance.now() - t0).toFixed(3)) });
        }
        break;
      }
      case 'quit': {
        app.stop();
        process.exit(0);
      }
    }
  });

  rl.on('close', () => {
    app.stop();
    process.exit(0);
  });

  send({ t: 'ready', version, pid: process.pid });
  app.start();
}
