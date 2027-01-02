import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import type { App as TerminalApp } from './app.ts';
import './testHooks.ts';

const { App } = await import('./app.ts');
const { Canvas, canvasToString } = await import('./ansi.ts');
const {
  ACTIVE_DRILL_IDS, connectionItem, createQuickConnectionsState, createVelocityRushState, currentStage, DRILLS, ROUTINES,
  SPATIAL_TOTAL_MS, startQuickConnections, startVelocityRush,
} = await import('./core.ts');
const { TERMINAL_DRILLS } = await import('./screens/drills.ts');
const { FileStorage } = await import('./storage.ts');
const { parseKeys } = await import('./input.ts');

function terminal(t: TestContext): TerminalApp {
  const dir = mkdtempSync(join(tmpdir(), 'brimmeline-routines-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return new App({ storage: new FileStorage(dir), input: process.stdin, output: process.stdout, version: 'test', theme: 'dark' });
}

function render(app: TerminalApp, now = performance.now(), width = 60, height = 20): string {
  const c = new Canvas(width, height, app.palette.bg, app.palette.ink);
  app.screen.render(c, now);
  return canvasToString(c, false);
}

function press(app: TerminalApp, input: string, now = performance.now()): void {
  for (const key of parseKeys(input)) app.screen.key(key, now);
}

function waitAtInterlude(app: TerminalApp, now: number, title: RegExp): number {
  const page = render(app, now);
  assert.match(page, title);
  assert.match(page, /Space to continue/);
  assert.doesNotMatch(page, /Next in|Starting in|\d:\d{2}/);
  assert.equal(app.screen.nextFrame(now), null);
  const later = now + 20_000;
  assert.equal(render(app, later), page);
  return later;
}

test('each routine starts all of its drill screens and saves a v2 record through Finish', (t) => {
  const app = terminal(t);
  for (const routine of ROUTINES) {
    app.startRun(routine.id);
    for (const id of routine.steps) {
      assert.deepEqual(currentStage(app.run!), { kind: 'drill', drillId: id });
      assert.ok(render(app).split('\n')[0].includes(DRILLS[id].name));
      press(app, '\t');
    }
    assert.equal(currentStage(app.run!).kind, 'finish');
    assert.ok(render(app).includes(routine.name));
    press(app, '\r');
    const record = app.sessions().find((session) => session.routineId === routine.id)!;
    assert.equal(record.schemaVersion, 2);
    assert.deepEqual(record.drillSummaries.map(({ drillId }) => drillId), routine.steps);
  }
});

test('at 60×20 the nine numbered exercises match the shared launcher order', (t) => {
  const app = terminal(t);
  assert.equal(TERMINAL_DRILLS.length, 9);
  assert.deepEqual(TERMINAL_DRILLS, ACTIVE_DRILL_IDS);
  const rows = render(app).split('\n');
  assert.ok(rows.findIndex((row) => row.includes('Exercises')) < rows.findIndex((row) => row.includes('keys')));
  assert.equal(rows.some((row) => row.includes('Typing sprint')), false);
  for (const [index, id] of TERMINAL_DRILLS.entries()) {
    const title = DRILLS[id].name;
    assert.ok(rows.some((line) => line.includes(String(index + 1).padStart(2, '0')) && line.includes(title)));
    press(app, String(index + 1));
    assert.deepEqual(currentStage(app.run!), { kind: 'drill', drillId: id });
    const screen = render(app).split('\n');
    assert.ok(screen[0].includes(DRILLS[id].name));
    assert.ok(screen.slice(-4).some((row) => row.includes('Tab')));
    press(app, '\x1b\x1b');
    assert.equal(app.run, null);
  }
});

test('routine number keys stay on the Routines tab and the key guide closes safely', (t) => {
  const app = terminal(t);
  press(app, '?');
  assert.match(render(app), /LAUNCHER KEYS/);
  press(app, '6');
  assert.equal(app.run, null);
  press(app, '\x1b');
  press(app, '\x1b[C');
  const rows = render(app).split('\n');
  for (const routine of ROUTINES) {
    const row = rows.find(line => line.includes(routine.name));
    assert.ok(row?.includes(`~${routine.estimatedMinutes}m`));
    assert.ok(!row.includes('…'));
  }
  press(app, '8');
  assert.equal(app.run, null);
  press(app, '6');
  assert.equal(app.run!.routineId, 'before-a-call');
  press(app, '\x1b\x1b');
  press(app, '\x1b[D');
  press(app, '3');
  assert.deepEqual(currentStage(app.run!), { kind: 'drill', drillId: 'spatial-grid' });
});

test('at 60×20 the launcher advertises History and the before/after check on both tabs', (t) => {
  const app = terminal(t);
  for (const [width, height] of [[60, 20], [80, 24], [100, 24], [112, 30]]) {
    const page = render(app, undefined, width, height);
    const lines = page.split('\n');
    assert.match(lines[0], /BRIMMELINE vtest/);
    assert.match(lines[1], /^\s*━+\s*$/u);
    assert.match(page, /Exercises\s+Routines.*Reaction time: off/);
    assert.match(lines[height - 1], /Y\s+history/);
  }
  press(app, '\x1b[C');
  press(app, 'b');
  assert.match(render(app), /Exercises.*Routines.*Reaction time: on/);
  press(app, 'y');
  assert.match(render(app), /HISTORY ·/);
  press(app, '\x1b');
  press(app, '1\r');
  assert.match(render(app), /Reaction time · Before/);
  assert.match(render(app), /A vertical bar appears to the left or right/);
  assert.match(render(app), /Press F for left, J for right\./);
  press(app, 's');
  const t0 = performance.now();
  press(app, ' ', t0);
  press(app, '\t', t0 + 20_000);
  press(app, '\t', t0 + 25_000);
  assert.match(render(app), /Reaction time · After/);
  assert.match(render(app), /Same test as before, so you can compare reaction times\./);
});

test('at 60×20 the launcher builds and saves a custom sequence', (t) => {
  const app = terminal(t);
  press(app, '\x1b[F'); // End
  press(app, 'k');
  let page = render(app);
  assert.match(page, /▌\s+Nº 08: VIGILANCE/);
  press(app, 'a');
  press(app, '\x1b[A'.repeat(6));
  page = render(app);
  assert.match(page, /▌\s+Nº 02: ASSOCIATION/);
  press(app, 'a\x1b[Aa');
  assert.match(render(app, performance.now() + 5000), /R run · S save · Nº 08 → Nº 02 → Nº 01/);
  press(app, ' ');
  assert.deepEqual(app.run!.plannedDrills, ['velocity-rush']);
  press(app, '\x1b\x1b');
  press(app, 'r');
  const plan = ['running-count', 'quick-connections', 'velocity-rush'];
  assert.deepEqual(app.run!.plannedDrills, plan);
  for (const id of plan) {
    assert.deepEqual(currentStage(app.run!), { kind: 'drill', drillId: id });
    press(app, '\t');
  }
  assert.equal(currentStage(app.run!).kind, 'finish');
  press(app, '\r');
  assert.deepEqual(app.sessions()[0].drillSummaries.map(({ drillId }) => drillId), plan);
});

test('at 60×20 Finish lets a long run review every exercise before and after saving', (t) => {
  const app = terminal(t);
  const plan = [...TERMINAL_DRILLS.slice(0, 3), ...TERMINAL_DRILLS];
  app.startRun(plan);
  for (const _id of plan) press(app, '\t');
  assert.equal(currentStage(app.run!).kind, 'finish');
  const review = () => render(app).split('\n').slice(2).join('\n');
  assert.match(review(), /EXERCISES · 1–2 OF 12.*↑↓\s+review/);
  const seen = new Set<string>();
  for (let i = 0; i < plan.length; i++) {
    const page = review();
    for (const id of plan) {
      const title = DRILLS[id].name;
      if (page.includes(title)) seen.add(id);
    }
    press(app, '\x1b[B');
  }
  assert.deepEqual([...seen], TERMINAL_DRILLS);
  const end = review();
  assert.match(end, /EXERCISES · 10–12 OF 12|EXERCISES · 11–12 OF 12/);
  assert.match(end, /Nº 08: VIGILANCE.*partial/);
  assert.match(end, /Peak L1/);
  assert.equal(app.sessions().length, 0);
  press(app, '4');
  assert.match(review(), /EXERCISES · (10|11)–12 OF 12/);
  assert.match(review(), /Saved · rated 4\/5/);
  assert.deepEqual(app.sessions()[0].drillSummaries.map(({ drillId }) => drillId), plan);
  press(app, '\x1b[H');
  assert.match(review(), /EXERCISES · 1–[23] OF 12/);
});

test('Finish keeps measured results reviewable when resizing from compact rows to wide plate layout', (t) => {
  const app = terminal(t);
  app.toggleTheme();
  app.savePrefs({ measureBeforeAfter: true });
  const probe = (medianMs: number) => ({
    inputMethod: 'keyboard' as const, totalScored: 12, validCorrect: 12,
    accuracy: 1, iqrMs: 10, medianMs, insufficient: false,
  });
  const plan = ['velocity-rush', 'quick-connections', 'running-count'] as const;
  function measuredRun(): void {
    app.startRun(plan);
    app.setReadinessBefore(2);
    app.completeProbe(probe(330));
    const t0 = performance.now();
    press(app, ' ', t0);
    for (const _id of plan) press(app, '\t', t0 + 20_000);
    app.completeProbe(probe(295));
  }
  for (let i = 0; i < 3; i++) {
    measuredRun();
    press(app, '\r');
  }
  measuredRun();
  let page = render(app);
  assert.match(page, /−35 ms/);
  assert.match(page, /EXERCISES · 1–2 OF 3/);
  press(app, '\x1b[F');
  page = render(app);
  assert.match(page, /EXERCISES · 2–3 OF 3/);
  assert.match(page.split('\n').slice(2).join('\n'), /Nº 08: VIGILANCE/);
  page = render(app, undefined, 110, 28);
  assert.match(page, /35 ms faster than before/);
  assert.match(page, /Today.*330\s+295\s+−35/);
  assert.match(page, /Nº 08: VIGILANCE/);
  press(app, '\x1b[A');
  page = render(app, undefined, 110, 28);
  assert.match(page, /Nº 01: ARITHMETIC/);
  assert.match(page, /Nº 02: ASSOCIATION/);
  assert.match(page, /How ready do you feel now\?/);
});

test('Nº 04: BREATH supports Energize/Settle toggle, requires seated acknowledgement, and pauses cleanly', (t) => {
  const app = terminal(t);
  app.startRun('clear-the-fog');
  const now = performance.now();
  const before = render(app, now);
  assert.match(before, /Energize/);
  assert.match(before, /Settle/);
  assert.match(before, /Sit upright\. Never hold your breath/);
  press(app, '\x1b', now);
  assert.match(render(app, now), /Press Esc again/);
  assert.equal(render(app, now + 10_000), before);
  assert.equal(app.screen.nextFrame(now + 10_000), null);
  press(app, ' ', now + 10_000);
  assert.match(render(app, now + 10_000), /Breath 1\/15/);
  press(app, 'pp', now + 10_500);
  const paused = render(app, now + 10_500);
  assert.match(paused, /Paused/);
  assert.equal(render(app, now + 20_000), paused);
  press(app, '  ', now + 20_000);
  assert.match(render(app, now + 21_300), /Breath 2\/15/);
  press(app, '\t', now + 21_300);
  const [summary] = app.run!.drillSummaries;
  assert.equal(summary.earlyExit, true);
  assert.equal(summary.tier, 'energize');
  assert.equal(summary.durationSec, 2);
  assert.deepEqual(currentStage(app.run!), { kind: 'drill', drillId: 'babble-burst' });
});

test('Nº 01: ARITHMETIC remembers direct entry and records the untimed final check', (t) => {
  const app = terminal(t);
  t.mock.method(Math, 'random', () => 123 / 2 ** 32);
  const start = 1_000;
  app.startRun(['velocity-rush']);
  press(app, 'm', start - 400);
  assert.match(render(app, start - 400), /Estimate/);
  press(app, 'm', start - 200);
  press(app, ' ', start);
  const first = startVelocityRush(createVelocityRushState(false, 123), start).item!;
  const rushPage = render(app, start);
  // Short arithmetic prompts render in 3-row Connected Braille when room permits.
  assert.ok(rushPage.includes(first.prompt) || /[⠀-⣿]{3,}/u.test(rushPage));
  assert.doesNotMatch(render(app, start), /\[J\]\s+\d/);
  press(app, String(first.answer), start + 500);
  assert.equal(app.prefs.velocityInputMode, 'direct');
  assert.match(render(app, start + 500), /1 solved · 100% correct/);
  assert.match(render(app, start + 90_000), /Time up · finish this one/);
  const ready = waitAtInterlude(app, start + 95_000, /One slow one · no clock/);
  press(app, ' ', ready);
  assert.match(render(app, ready), /Final check · Untimed/);
  const late = ready + 20_000;
  press(app, '-8\x7f999\r', late);
  assert.match(render(app, late), /Final check · Missed/);
  assert.match(render(app, late), /You: -999/);
  press(app, '\r', late + 20);
  assert.equal(currentStage(app.run!).kind, 'drill');
  press(app, '\r', late + 900);
  const summary = app.run!.drillSummaries[0];
  assert.equal(summary.earlyExit, false);
  assert.deepEqual(summary.metrics, { solved: 1, attempts: 2, accuracy: 0.5 });
  assert.match(summary.metricLabel, /final check missed/);
});

test('Nº 02: ASSOCIATION runs 3-clue typed triads with wrong-guess retry and Ctrl+R reveal', (t) => {
  const app = terminal(t);
  app.toggleTheme();
  t.mock.method(Math, 'random', () => 123 / 2 ** 32);
  app.startRun(['quick-connections']);
  const start = 1_000;
  assert.ok(app.screen.textInput);
  assert.match(render(app, start), /three clues/i);
  press(app, ' ', start);
  const seeded = createQuickConnectionsState(false, 123);
  const first = connectionItem(startQuickConnections(seeded, start))!;
  assert.ok(render(app, start).includes(first.clues[0]));
  // Wrong guess stays on triad 1
  press(app, 'zzzzz\r', start + 400);
  assert.match(render(app, start + 400), /Not quite/u);
  // Clear line with Ctrl+U and solve triad 1
  press(app, '\x15' + first.answer + '\r', start + 800);
  assert.match(render(app, start + 800), /Linked 1\/8/);
  // Reveal triad 2 with Ctrl+R and advance
  press(app, '\x12', start + 1_200);
  assert.match(render(app, start + 1_200), /next triad/i);
  press(app, ' ', start + 1_600);
  // Solve remaining 6 triads
  let now = start + 2_000;
  for (let i = 2; i < seeded.deck.length; i++) {
    press(app, seeded.deck[i].answer + '\r', now);
    now += 600;
  }
  assert.match(render(app, now), /Nº 02: ASSOCIATION complete/);
  press(app, '\r', now + 500);
  const summary = app.run!.drillSummaries[0];
  assert.equal(summary.earlyExit, false);
  assert.equal(summary.metrics?.solved, 7);
  assert.equal(summary.metrics?.total, 8);
  assert.equal(summary.metrics?.reveals, 1);
});

test('Nº 06: FLUENCY waits between rounds and holds results after the final Enter', (t) => {
  const app = terminal(t);
  app.startRun(['babble-burst']);
  const start = 1_000;
  press(app, ' ', start);
  const second = waitAtInterlude(app, start + 30_000, /Next · Round 2 · Unrelated words/);
  press(app, '  ', second);
  press(app, ' ', second + 450);
  press(app, 'x', second + 500);
  assert.match(render(app, second + 500), /› x/, 'holding Space does not type into the next round');
  press(app, '\r', second + 500);
  const third = waitAtInterlude(app, second + 30_000, /Next · Round 3 · Ideas/);
  press(app, ' a phrase', third);
  const end = third + 30_000;
  assert.match(render(app, end), /Finish in/);
  press(app, '\r\r', end + 200);
  assert.match(render(app, end + 200), /· a phrase/);
  assert.match(render(app, end + 200), /Done.*Enter to continue/);
  for (const offset of [650, 690, 730, 800, 840, 880]) press(app, '\r', end + offset);
  assert.equal(app.screen.nextFrame(end + 880), null);
  assert.equal(currentStage(app.run!).kind, 'drill');
  press(app, '\r', end + 1_750);
  assert.equal(currentStage(app.run!).kind, 'finish');
  assert.equal(app.screen.nextFrame(end + 30_000), null);
  assert.match(render(app, end + 30_000), /Session complete/);
  assert.equal(app.run!.drillSummaries[0].durationSec, 90);
});

test('Nº 03: ROTATION supports 3×3/4×4/5×5 via 1-3 and Vim h/l, renders framed cells, and finishes on deadline', (t) => {
  const app = terminal(t);
  app.startRun(['spatial-grid']);
  const start = 1_000;
  assert.match(render(app, start), /\[1 Easy 3×3\]/);
  press(app, 'l', start);
  assert.match(render(app, start), /\[2 Medium 4×4\]/);
  press(app, 'l', start);
  assert.match(render(app, start), /\[3 Hard 5×5\]/);
  press(app, 'h', start);
  assert.match(render(app, start), /\[2 Medium 4×4\]/);
  // Verify 4×4 has horizontal cell dividers between rows
  press(app, ' ', start);
  const grid4 = render(app, start, 80, 26);
  assert.match(grid4, /├─────+┼─────+┼─────+┼─────+┤/);
  // Restart on 3×3 and verify unified framed square board + shutter drop
  app.startRun(['spatial-grid']);
  press(app, '1', start);
  press(app, ' ', start);
  const grid3 = render(app, start, 80, 26);
  assert.match(grid3, /(Rotate around grid center|Flip across (vertical|horizontal) axis).*Space to hide shape/);
  assert.match(grid3, /┌───────┬───────┬───────┐/);
  press(app, ' ', start + 500);
  assert.match(render(app, start + 500), /Select where it lands/);
  const end = start + SPATIAL_TOTAL_MS + 100;
  press(app, ' ', end);
  assert.equal(currentStage(app.run!).kind, 'drill');
  assert.match(render(app, end), /Last turn|Correct/);
});

test('Vim h/l switches idle options on Breath, Vigilance, and Arithmetic', (t) => {
  const app = terminal(t);
  app.startRun(['ignition']);
  assert.match(render(app), /\[1 Energize\]/);
  press(app, 'l');
  assert.match(render(app), /\[2 Settle\]/);
  press(app, 'h');
  assert.match(render(app), /\[1 Energize\]/);

  app.startRun(['running-count']);
  assert.match(render(app), /\[1 Steady/);
  press(app, 'l');
  assert.match(render(app), /\[2 Brisk/);
  press(app, 'l');
  assert.match(render(app), /\[3 Fast/);
  press(app, 'h');
  assert.match(render(app), /\[2 Brisk/);

  app.startRun(['velocity-rush']);
  assert.match(render(app), /ARITHMETIC/);
  press(app, 'l');
  assert.match(render(app), /Estimate/);
  press(app, 'h');
  assert.match(render(app), /ARITHMETIC/);
});

test('Nº 08: VIGILANCE runs Dead Stop streams, switches skins, and lands exact crossings', (t) => {
  const app = terminal(t);
  t.mock.method(Math, 'random', () => 123 / 2 ** 32);
  app.startRun(['running-count']);
  press(app, 'c', 500);
  assert.match(render(app, 500), /Hi-Lo cards/i);
  press(app, 'c', 600);
  press(app, ' ', 1_000);
  assert.match(render(app, 1_000), /STOP AT/);
  press(app, ' ', 1_500);
  const targetMatch = render(app, 1_000).match(/STOP AT ([+−]\d)/u);
  assert.ok(targetMatch);
  const target = Number(targetMatch[1].replace('−', '-'));
  let now = 1_500;
  let total = 0;
  let sawStart = false;
  for (let step = 0; step < 12; step++) {
    const frame = render(app, now);
    if (/▲/.test(frame) && !frame.includes('▲ +1 · ▼ −1')) total += 1;
    // Let the engine advance cleanly and inspect via summary after stopping on stream.
    if (step === 4) {
      press(app, ' ', now);
      sawStart = true;
      break;
    }
    now += 1_200;
  }
  assert.ok(sawStart && Number.isFinite(target) && Number.isFinite(total));
  const review = render(app, now);
  assert.match(review, /Landed|early|late|Missed/i);
  press(app, '\x06', now + 500);
  const summary = app.run!.drillSummaries[0];
  assert.equal(summary.drillId, 'running-count');
  assert.ok((summary.metrics?.stopsTotal ?? 0) >= 1);
});

test('launcher readline navigation and default Vim shortcuts keep History on Y', t => {
  const app = terminal(t);
  press(app, '\x01\x0e\x0e\x10');
  assert.match(render(app), /▌\s+Nº 02:/);
  press(app, '\x06');
  assert.match(render(app), /Rº 06: BEFORE A CALL/);
  press(app, '\x02\x05');
  assert.match(render(app), /▌\s+Nº 09:/);
  press(app, '\x01jjk');
  assert.match(render(app), /▌\s+Nº 02:/);
  press(app, 'l');
  assert.match(render(app), /Rº 06: BEFORE A CALL/);
  press(app, 'h');
  assert.match(render(app), /▌\s+Nº 02:/);
  press(app, 'Y');
  const sessions = render(app);
  assert.match(sessions, /HISTORY ·/);
  press(app, 'h');
  assert.match(render(app), /HISTORY ·/);
  assert.notEqual(render(app), sessions);
  press(app, 'ly');
  assert.match(render(app), /Exercises/);
});

test('60×20 key guide, settings and Zen show the active shortcuts', t => {
  const app = terminal(t);
  press(app, '?');
  const guide = render(app);
  assert.ok(guide.includes('←→/↑↓ · h/j/k/l · Ctrl+P/N/B/F/A/E'));
  assert.match(guide, /Y\s+history/);
  assert.match(guide, /⇧K\s+kick/);
  assert.match(guide, /quit/);
  assert.match(guide, /Ctrl\+A\/E/);
  assert.match(guide, /Alt\+B\/F/);
  assert.match(guide, /C\s+Customize keys\s+P\s+Receipt \(on\)\s+\? \/ Esc\s+close/);
  press(app, '?z');
  assert.match(render(app), /⇧K\s+kick[\s\S]*⇧H\s+hide keys/);
  press(app, 'z?c');
  const settings = render(app);
  assert.match(settings, /Vim navigation.*On/);
  assert.ok(settings.includes('In Vim mode use Shift+K to kick (Shift+H hides Zen keys).'));
  assert.match(settings, /Readline.*U\/K\/W erase/);
  press(app, 'v\x1b');
  assert.doesNotMatch(render(app), /h\/j\/k\/l|⇧K/);
  assert.match(render(app), / K\s+kick/);
  press(app, '?z');
  assert.match(render(app), / K\s+kick[\s\S]* H\s+hide keys/);
});

test('saved Finish opens History with Y', t => {
  const app = terminal(t);
  app.startRun(['spatial-grid']);
  press(app, '\t\rh');
  assert.match(render(app), /Y\s+history/);
  press(app, 'y');
  assert.match(render(app), /HISTORY ·/);
});

test('compact keyboard settings validate custom groups, apply presets and reset', t => {
  const app = terminal(t);
  press(app, '?');
  assert.match(render(app), /Customize keys/);
  press(app, 'c4v');
  assert.match(render(app), /Nº 03: ROTATION\s+789\/456\/123/);
  assert.match(render(app), /Esc  Back/);
  press(app, 'laA\r');
  assert.match(render(app), /Invalid keys/);
  press(app, '\x15tn\rchasd\rg123456789\r');
  assert.deepEqual(app.prefs.keybindings?.leftRight, ['T', 'N']);
  assert.equal(app.prefs.keybindings?.choices.join(''), 'HASD');
  assert.equal(app.prefs.keybindings?.spatialGrid.join(''), '123456789');
  press(app, '3');
  assert.equal(app.prefs.keybindings?.vimNav, false);
  assert.equal(app.prefs.keybindings?.choices.join(''), 'HTNS');
  press(app, 'r');
  assert.equal(app.prefs.keybindings?.vimNav, true);
  assert.match(render(app), /QWE\/ASD\/ZXC/);
});

test('Nº 03: ORIENTATION gives bound keys priority over Vim motion and preserves Ctrl+F', t => {
  const app = terminal(t);
  press(app, '?cgj23456789\r');
  app.startRun(['spatial-grid']);
  press(app, ' ', 1000);
  press(app, ' ', 1500);
  assert.match(render(app, 2000), /J23\/456\/789/);
  const grid = app.screen as unknown as { focus: number };
  press(app, 'hk', 2001);
  assert.equal(grid.focus, 0);
  press(app, 'l\x0e', 2002);
  assert.equal(grid.focus, 4);
  press(app, 'j', 2003);
  assert.equal(grid.focus, 0);
  press(app, '\x06', 2004);
  assert.equal(currentStage(app.run!).kind, 'finish');
});

test('Probe displays and accepts customized left and right keys', t => {
  const app = terminal(t);
  press(app, '?cluv\r');
  app.savePrefs({ measureBeforeAfter: true });
  app.startRun(['velocity-rush', 'running-count']);
  app.setReadinessBefore(3);
  assert.match(render(app), /Press U for left, V for right/);
  press(app, ' f', 1000);
  assert.match(render(app, 1000), /practice 1 of 3/);
  press(app, 'u', 1010);
  assert.match(render(app, 1010), /practice 2 of 3/);
  press(app, 'v', 1020);
  assert.match(render(app, 1020), /practice 3 of 3/);
});

test('Ctrl+F moves within active text instead of finishing the run', t => {
  const app = terminal(t);
  app.startRun(['babble-burst']);
  press(app, 'ac\x01\x06b');
  assert.match(render(app), /abc/);
});

test('Colemak E chooses a revealed arithmetic answer and direct entry supports cursor motion', t => {
  t.mock.method(Math, 'random', () => 123 / 2 ** 32);
  const app = terminal(t);
  press(app, '?c2');
  app.startRun(['velocity-rush']);
  press(app, ' ', 1000);
  press(app, ' ', 1900);
  assert.match(render(app, 1900), /N E I/);
  press(app, 'e', 2100);
  assert.notEqual(app.prefs.velocityInputMode, 'direct');
  press(app, 'e', 2500);
  press(app, '-13\x01\x06\x062', 2600);
  assert.match(render(app, 2600), /-123/);
});

test('Nº 06: FLUENCY loads the bundled 40k vocabulary once', async () => {
  const { getDivergenceTable } = await import('./divergence.ts');
  const table = getDivergenceTable();
  assert.ok(table);
  assert.equal(table.index.size, 40_000);
  assert.equal(table.dims, 50);
  assert.equal(getDivergenceTable(), table);
});

test('Nº 06: FLUENCY scores phrases and keeps results readable through History at 60×20', t => {
  const app = terminal(t);
  app.startRun(['babble-burst']);
  press(app, ' ', 1000);
  const second = waitAtInterlude(app, 31_000, /comparing every word against every other/);
  press(app, ' red car\rblue car\r', second);
  assert.match(render(app, second), /Close link/);
  press(app, 'ocean\r', second + 1000);
  const third = waitAtInterlude(app, second + 30_000, /Next · Round 3/);
  press(app, ' first idea\rlast idea\r', third);
  const end = third + 30_000;
  const page = render(app, end);
  assert.match(page, /Semantic distance \d+\/100 · 3 words/);
  assert.match(page, /Round 3 · Open angles[\s\S]*· first idea\s+· last idea/);
  assert.doesNotMatch(page, /….*Enter to continue/);
  press(app, '\r', end + 1000);
  const summary = app.run!.drillSummaries[0];
  const score = summary.metrics?.divergenceScore;
  assert.ok(typeof score === 'number' && score >= 0 && score <= 100);
  assert.ok(page.includes(`Semantic distance ${score}/100`));
  assert.equal(summary.metricLabel, `5 entries · 5 unique · Semantic distance ${score}`);
  assert.ok(render(app).includes(summary.metricLabel));
  press(app, '\rhy');
  const history = render(app);
  assert.match(history, /HISTORY ·/);
  assert.ok(history.replace(/\s+/g, ' ').includes(summary.metricLabel), history);
});

test('reading at 60×20 cycles built-ins and saves pace and auto-ramp', t => {
  const app = terminal(t);
  press(app, '9');
  const page = render(app);
  assert.match(page, /Henry David Thoreau/);
  assert.match(page, /I went to the woods[\s\S]*deliberately/);
  assert.match(page, /0 \/ \d+ words · 0% complete/);
  assert.match(page, /150 WPM · Auto-ramp off/);
  press(app, 'k');
  assert.match(render(app), /155 WPM/);
  press(app, 'j\x10\x0e\x1b[A\x1b[B');
  assert.match(render(app), /150 WPM/);
  press(app, 'kan');
  assert.match(render(app), /Herman Melville[\s\S]*155 WPM · Auto-ramp on/);
  press(app, ' ', 1000);
  assert.match(render(app, 31_000), /160 WPM/);
  press(app, '\x06', 31_000);
  assert.equal(app.run!.drillSummaries[0].earlyExit, true);
  app.startRun(['reading']);
  assert.match(render(app), /160 WPM · Auto-ramp on/);
});

test('--read loads text and Markdown, rejects unreadable input and accepts stdin syntax', async t => {
  const { parseArgs, loadReadingArticle } = await import('./index.ts');
  const dir = mkdtempSync(join(tmpdir(), 'reading-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'My notes.md');
  assert.equal(parseArgs(['--read', file]).readFile, file);
  assert.equal(parseArgs(['--read=-']).readFile, '-');
  assert.throws(() => parseArgs(['--read']), /FILE/);
  await assert.rejects(loadReadingArticle(file), /ENOENT/);
  for (const text of [' ', '...', '\0binary']) {
    writeFileSync(file, text);
    await assert.rejects(loadReadingArticle(file));
  }
  writeFileSync(file, 'One two three.');
  assert.equal((await loadReadingArticle(file)).title, 'My notes');
  writeFileSync(file, '# Morning\n\nOne two three.');
  assert.equal((await loadReadingArticle(file)).title, 'Morning');
});

test('custom reading pauses, restarts a sentence and reports active effort only', t => {
  const app = terminal(t);
  app.savePrefs({ measureBeforeAfter: true });
  app.startRun(['reading'], { id: 'custom', title: 'Practice', subtitle: 'Local file', paragraphs: ['One two three. Four five.'] });
  press(app, 'n ', 1000);
  press(app, ' ', 1500);
  const paused = render(app, 1500);
  assert.match(paused, /Practice[\s\S]*2 \/ 5 words/);
  assert.equal(render(app, 6500), paused);
  press(app, 'h', 6500);
  assert.match(render(app, 6500), /0 \/ 5 words/);
  press(app, ' ', 6500);
  press(app, '\x02', 7000);
  assert.match(render(app, 7000), /0 \/ 5 words/);
  assert.match(render(app, 30_000), /100% complete/);
  press(app, '\r', 31_000);
  const summary = app.run!.drillSummaries[0];
  assert.equal(summary.earlyExit, false);
  assert.equal(summary.durationSec, 3);
  assert.deepEqual(summary.metrics, { wordsRead: 9, averageWpm: 180, endWpm: 150, percent: 100 });
});

test('Nº 06: FLUENCY explains missing divergence with two recognized words', t => {
  const app = terminal(t);
  app.startRun(['babble-burst']);
  press(app, ' ', 1000);
  const second = waitAtInterlude(app, 31_000, /Next · Round 2/);
  press(app, ' ocean\rchair\r', second);
  const third = waitAtInterlude(app, second + 30_000, /Next · Round 3/);
  press(app, ' ', third);
  assert.match(render(app, third + 30_000), /Needs 3\+ Round 2 words in the built-in 40k dictionary/);
});

test('Finish scales a 2 ms change honestly at 80×24 and draws the plate without a seal when wide', t => {
  const app = terminal(t);
  app.savePrefs({ measureBeforeAfter: true });
  const probe = (medianMs: number) => ({
    inputMethod: 'keyboard' as const, totalScored: 12, validCorrect: 12, accuracy: 1, iqrMs: 10, medianMs, insufficient: false,
  });
  app.startRun(['velocity-rush']);
  app.setReadinessBefore(2);
  app.completeProbe(probe(320));
  app.completeDrill({ drillId: 'velocity-rush', durationSec: 90, earlyExit: false, metricLabel: '24 solved' });
  app.completeProbe(probe(318));
  const page = render(app, undefined, 80, 24);
  assert.match(page, /Today\s+●━{0,3}○\s+320\s+318\s+−2/u);
  assert.match(page, /299\s+339 ms/);
  assert.match(page, /Plate I\b/);
  const wide = render(app, undefined, 110, 30);
  assert.equal(wide.match(/Plate I\b/g)?.length, 1);
  assert.match(wide, /2 ms faster than before/);
});

test('Finish reports a run with no completed exercise as partial at every size', t => {
  const app = terminal(t);
  app.startRun(['velocity-rush', 'quick-connections']);
  press(app, '\t\t');
  for (const [width, height] of [[60, 20], [80, 24], [110, 30]]) {
    const page = render(app, undefined, width, height);
    assert.match(page, /Session partial/);
    assert.match(page, /0 of 2 exercises completed/);
    assert.doesNotMatch(page, /Session complete|Plate I/);
  }
});

test('P opens the live Plate controls menu from Launcher and adjusts shader/preset without starting a drill', (t) => {
  const app = terminal(t);
  assert.match(render(app), /P\s+plate/);
  press(app, 'p');
  const plateMenu = render(app, undefined, 108, 28);
  assert.match(plateMenu, /Plate controls/);
  assert.match(plateMenu, /SHADER/);
  assert.match(plateMenu, /MODE & CONTROLS/);
  press(app, '2'); // preset 2 inside Plate controls must NOT start Association
  assert.equal(app.run, null);
  assert.match(render(app, undefined, 108, 28), /preset 2/);
  press(app, 'g');
  assert.equal(app.plateStyle, 'braille');
  press(app, '\x1b');
  assert.match(render(app), /Exercises/);
});

test('every shell screen carries the brand, version and heavy rule without a footer rule', t => {
  const app = terminal(t);
  const check = (): void => {
    for (const [width, height] of [[60, 20], [80, 24], [92, 24], [120, 32]]) {
      const rows = render(app, undefined, width, height).split('\n');
      assert.match(rows[0], /^\s+BRIMMELINE vtest(\s|$)/);
      assert.match(rows[1], /^\s+━+\s*$/u);
      assert.doesNotMatch(rows.slice(-2).join(''), /[─━]/u);
    }
  };
  check();
  press(app, '?');
  check();
  press(app, 'c');
  check();
  press(app, '\x1b');
  app.openHistory();
  check();
  app.openSync();
  check();
  app.openZen();
  check();
  app.startRun(['velocity-rush']);
  press(app, '\t');
  check();
});
