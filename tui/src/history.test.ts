import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import type { SessionRecord } from './core.ts';
import './testHooks.ts';

const { App } = await import('./app.ts');
const { Canvas, canvasToString } = await import('./ansi.ts');
const { DRILLS, ROUTINES, SESSIONS_STORAGE_KEY } = await import('./core.ts');
const { parseKeys } = await import('./input.ts');
const { FileStorage } = await import('./storage.ts');

function record(i: number): SessionRecord {
  const iso = new Date(Date.UTC(2026, 0, i + 1)).toISOString();
  const probe = { inputMethod: 'keyboard', totalScored: 8, validCorrect: 8, accuracy: 1, iqrMs: 10, insufficient: false } as const;
  return {
    schemaVersion: 2, id: String(i), startedAtIso: iso, completedAtIso: iso,
    routineId: 'wake-up', inputMethod: 'keyboard', earlyExit: false, readinessBefore: 2, readinessAfter: 4,
    probeBefore: { ...probe, medianMs: 500 + i }, probeAfter: { ...probe, medianMs: 475 + i },
    drillSummaries: [{ drillId: 'velocity-rush', durationSec: 60, earlyExit: false, metricLabel: `result #${i}!` }],
  };
}

const left = '\x1b[D', right = '\x1b[C', up = '\x1b[A', down = '\x1b[B', pgUp = '\x1b[5~', pgDn = '\x1b[6~';

function history(t: TestContext, sessions: SessionRecord[]) {
  const dir = mkdtempSync(join(tmpdir(), 'brimmeline-history-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const storage = new FileStorage(dir);
  storage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions));
  const app = new App({ storage, input: process.stdin, output: process.stdout, version: 'test', theme: 'dark' });
  app.openHistory();
  return (input = '') => {
    for (const key of parseKeys(input)) app.screen.key(key, 0);
    const c = new Canvas(60, 20, app.palette.bg, app.palette.ink);
    app.screen.render(c, 0);
    const page = canvasToString(c, false);
    const rows = page.split('\n');
    assert.equal(app.screen.nextFrame(0), null);
    assert.match(rows[2], /Sessions\s+Reaction\s+Routines/);
    assert.equal(rows[18].trim(), '', page);
    assert.match(rows[19], /^\s*(↑↓\s+scroll\s+PgUp\/PgDn\s+page\s+)?Esc\s+back\s+T\s+theme$/, page);
    return page;
  };
}

test('60×20 empty History opens Sessions and explains how to get reaction results', t => {
  const show = history(t, []);
  assert.match(show(), /No sessions yet/);
  const chart = show(right);
  assert.match(chart, /No comparable before\/after reaction times yet/);
  assert.match(chart, /Press B on the launcher/);
  assert.doesNotMatch(chart, /SAMPLE|→\d+ ms/);
  assert.match(show(right), /Rº 02: WAKE UP\s+0\s+0\s+0\s+—/);
  assert.equal(show(left), chart);
});

test('60×20 partial sessions retain readiness, delta and wrapped metrics', t => {
  const s = record(0);
  s.earlyExit = true;
  s.drillSummaries[0].metricLabel = '32 solved with 94% accuracy in the first round';
  s.drillSummaries.push({ drillId: 'quick-connections', durationSec: 40, earlyExit: true, metricLabel: '17 links solved' });
  const page = history(t, [s])();
  assert.match(page, /Rº 02: WAKE UP[\s\S]*ready 2→4.*Δ −25 ms.*partial/);
  assert.match(page, /Nº 01: ARITHMETIC: 32 solved[\s\S]*first\s+round[\s\S]*Nº 02: ASSOCIATION: 17 links solved/);
});

test('60×20 History lists every exercise in a full twelve-step sequence', t => {
  const s = record(0);
  s.routineId = null;
  s.drillSummaries = Array.from({ length: 12 }, (_, i) => ({
    drillId: 'velocity-rush', durationSec: 60, earlyExit: false,
    metricLabel: `step ${i + 1}: 24 solved · 92% correct · best streak 9 · final check ✓`,
  }));
  const page = history(t, [s])();
  assert.equal(page.match(/Nº 01: ARITHMETIC: step \d+:/g)?.length, 12);
});

test('60×20 arrows and pages reach every session newest first and retain position across tabs', t => {
  const show = history(t, Array.from({ length: 23 }, (_, i) => record(i)));
  const first = show();
  assert.match(first, /result #22![\s\S]*result #21!/);
  assert.doesNotMatch(show(down), /result #22!/);
  assert.equal(show(up), first);
  const second = show(pgDn);
  assert.equal(show(pgUp), first);
  show(pgDn);
  show(right);
  assert.equal(show(left), second);
  const seen = new Set(first.match(/result #\d+!/g));
  for (let page = second; ; ) {
    for (const label of page.match(/result #\d+!/g) ?? []) seen.add(label);
    const next = show(pgDn);
    if (page === next) break;
    page = next;
  }
  assert.equal(seen.size, 23);
  assert.match(show(down), /result #0!/);
});

test('60×20 Reaction takes latest six measured pairs and Routines shows full statistics', t => {
  const sessions = Array.from({ length: 123 }, (_, i) => record(i));
  sessions[122].probeAfter = null;
  const show = history(t, sessions);
  const chart = show(right);
  assert.match(chart, /621\s+596\s+−25[\s\S]*616\s+591\s+−25/);
  assert.equal(chart.match(/\d{3}\s+\d{3}\s+−25/g)?.length, 6);
  assert.doesNotMatch(chart, /SAMPLE|500\s+475|615\s+590/);
  const stats = show(right);
  for (const routine of ROUTINES) assert.ok(stats.includes(routine.name));
  assert.match(stats, /Runs\s+Ready ↑\s+Measured\s+Median Δ/);
  assert.match(stats, /Rº 02: WAKE UP\s+123\s+123\s+122\s+−25 ms/);
});

test('mixed-height pages account for wrapped labels and repeated keys between frames', t => {
  const sessions = Array.from({ length: 18 }, (_, i) => {
    const s = record(i);
    if (i % 2) s.drillSummaries[0].metricLabel += ' 32 solved with 94% accuracy in the first round and 12 in the second';
    else {
      s.routineId = null;
      s.probeBefore = s.probeAfter = null;
      s.readinessBefore = s.readinessAfter = null;
    }
    return s;
  });
  const show = history(t, sessions);
  const first = show();
  assert.match(first, /1–4 of 18/);
  assert.ok(first.includes(DRILLS['velocity-rush'].name));
  assert.match(show(pgDn + pgDn), /9–12 of 18/);
  assert.equal(show(pgUp + pgUp), first);
});

test('Reaction adds an oldest-to-newest trend once two pairs exist and no screen draws a box', t => {
  const trend = /After trend\s+▁\s+.*█\s+475–480 ms/;
  assert.doesNotMatch(history(t, [record(0)])(right), /After trend/);
  const show = history(t, [record(0), record(5)]);
  assert.match(show(right), trend);
  for (const page of [show(), show(right), show(right)]) assert.doesNotMatch(page, /[│┌┐└┘┏┓┗┛]/);
});
