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
  SPATIAL_FLASH_PHASE_MS, SPATIAL_TOTAL_MS, startQuickConnections, startVelocityRush,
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
  assert.ok(rows.findIndex((row) => row.includes('keys')) < rows.findIndex((row) => row.includes('EXERCISES ·')));
  assert.equal(rows.some((row) => row.includes('Typing sprint')), false);
  for (const [index, id] of TERMINAL_DRILLS.entries()) {
    assert.ok(rows.some((line) => line.includes(` ${index + 1} `) && line.includes(DRILLS[id].name)));
    press(app, String(index + 1));
    assert.deepEqual(currentStage(app.run!), { kind: 'drill', drillId: id });
    const screen = render(app).split('\n');
    assert.ok(screen[0].includes(DRILLS[id].name));
    assert.ok(screen.slice(2, 5).some((row) => row.includes('Tab')));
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
  for (const [width, height] of [[60, 20], [100, 24], [112, 30]]) {
    const page = render(app, undefined, width, height);
    assert.match(page.split('\n')[1], /vtest.*Y\s+History/);
    assert.match(page.split('\n')[4], /Exercises.*Routines.*B\s+Reaction time off/);
  }
  press(app, '\x1b[C');
  press(app, 'b');
  assert.match(render(app), /Exercises.*Routines.*B\s+Reaction time on/);
  press(app, 'y');
  assert.match(render(app), /Session history/);
  press(app, '\x1b');
  press(app, '1\r');
  assert.match(render(app), /Reaction time · Before/);
  assert.match(render(app), /Press F when L appears on the left\./);
  assert.match(render(app), /Press J when R appears on the right\./);
  press(app, 's\t\t');
  assert.match(render(app), /Reaction time · After/);
  assert.match(render(app), /Same test as before, so you can compare reaction times\./);
});

test('at 60×20 the launcher builds and saves a custom sequence', (t) => {
  const app = terminal(t);
  press(app, '\x1b[F'); // End
  press(app, 'k');
  let page = render(app);
  assert.match(page, /▸\s+8\s+Nº 08: VIGILANCE/);
  press(app, 'a');
  press(app, '\x1b[A'.repeat(6));
  page = render(app);
  assert.match(page, /▸\s+2\s+Nº 02: ASSOCIATION/);
  press(app, 'a\x1b[Aa');
  assert.match(render(app, performance.now() + 5000), /R run · Nº 08 → Nº 02 → Nº 01/);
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
    for (const id of plan) if (page.includes(DRILLS[id].name)) seen.add(id);
    press(app, '\x1b[B');
  }
  assert.deepEqual([...seen], TERMINAL_DRILLS);
  const end = review();
  assert.match(end, /EXERCISES · 11–12 OF 12/);
  assert.match(end, /Nº 08: VIGILANCE.*partial/);
  assert.match(end, /Peak Level/);
  assert.equal(app.sessions().length, 0);
  press(app, '4');
  assert.match(review(), /EXERCISES · 11–12 OF 12/);
  assert.match(review(), /Saved · rated 4\/5/);
  assert.deepEqual(app.sessions()[0].drillSummaries.map(({ drillId }) => drillId), plan);
  press(app, '\x1b[H');
  assert.match(review(), /EXERCISES · 1–2 OF 12/);
});

test('Finish keeps measured results reviewable when resizing from compact rows to cards', (t) => {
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
    for (const _id of plan) press(app, '\t');
    app.completeProbe(probe(295));
  }
  for (let i = 0; i < 3; i++) {
    measuredRun();
    press(app, '\r');
  }
  measuredRun();
  let page = render(app);
  assert.match(page, /Before 330 ms → After 295 ms/);
  assert.match(page, /EXERCISES · 1–1 OF 3/);
  press(app, '\x1b[F');
  page = render(app);
  assert.match(page, /EXERCISES · 3–3 OF 3/);
  assert.match(page.split('\n').slice(2).join('\n'), /Nº 08: VIGILANCE/);
  page = render(app, undefined, 80, 26);
  assert.match(page, /Today.*330→295 ms/);
  assert.match(page, /┌─ Nº 08: VIGILANCE/);
  press(app, '\x1b[A');
  page = render(app, undefined, 80, 26);
  assert.match(page, /┌─ Nº 01: ARITHMETIC/);
  assert.match(page, /┌─ Nº 02: ASSOCIATION/);
  assert.match(page, /How sharp do you feel now\?/);
});

test('Nº 04: BREATH requires the seated acknowledgement and pauses the shared exercise clock', (t) => {
  const app = terminal(t);
  app.startRun('clear-the-fog');
  const now = performance.now();
  const before = render(app, now);
  assert.match(before, /Seated upright only/);
  assert.match(before, /Stop\s+immediately if lightheaded/);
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
  assert.ok(render(app, start).includes(first.prompt));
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

test('Nº 02: ASSOCIATION clears hints before each open check and separates them from the score', (t) => {
  const app = terminal(t);
  app.toggleTheme();
  t.mock.method(Math, 'random', () => 123 / 2 ** 32);
  app.startRun(['quick-connections']);
  const start = 1_000;
  assert.ok(app.screen.textInput);
  press(app, ' ', start);
  const deck = createQuickConnectionsState(false, 123);
  const item = connectionItem(startQuickConnections(deck, start))!;
  press(app, item.answer + '\r', start + 200);
  assert.match(render(app, start + 200), /Linked 1/);
  assert.match(render(app, start + 30_000), /Time up · finish this one/);
  const links = waitAtInterlude(app, start + 35_000, /Dual-clue links/);
  press(app, ' ', links);
  assert.match(render(app, links), /Linked 1/);
  assert.match(render(app, links + 60_000), /Time up · finish this one/);
  const open = waitAtInterlude(app, links + 65_000, /Open self-check/);
  press(app, ' ', open);
  for (const [index, item] of deck.decks[2].slice(0, 2).entries()) {
    const now = open + (index + 1) * 1_000;
    let page = render(app, now);
    assert.ok(page.includes(item.clue));
    assert.ok(!page.includes(item.explanation));
    assert.match(page, /Type your link/);
    press(app, 'my answer\r', now + 100);
    page = render(app, now + 100);
    assert.ok(page.includes(item.explanation));
    assert.ok(page.includes('You · my answer'));
    press(app, index === 0 ? 'j' : 'k', now + 300);
  }
  assert.match(render(app, open + 3_000), /Self-checks · 1\/2/);
  press(app, '\r', open + 3_500);
  const summary = app.run!.drillSummaries[0];
  assert.equal(summary.earlyExit, false);
  assert.ok(summary.metrics);
  assert.equal(summary.metrics.attempts, 1);
  assert.equal(summary.metrics.selfChecks, 2);
  assert.equal(summary.metrics.selfChecksHit, 1);
  assert.ok(!JSON.stringify(summary).includes('my answer'));
});

test('Nº 06: FLUENCY waits between rounds and holds results after the final Enter', (t) => {
  const app = terminal(t);
  app.startRun(['babble-burst']);
  const start = 1_000;
  press(app, ' ', start);
  const second = waitAtInterlude(app, start + 30_000, /Next · Round 2 · Disconnected/);
  press(app, '  ', second);
  press(app, ' ', second + 450);
  press(app, 'x', second + 500);
  assert.match(render(app, second + 500), /› x/, 'holding Space does not type into the next round');
  press(app, '\r', second + 500);
  const third = waitAtInterlude(app, second + 30_000, /Next · Round 3 · Open angles/);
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

test('Nº 03: ORIENTATION holds its ordered-path cue, then runs the real flash sequence', (t) => {
  const app = terminal(t);
  app.startRun(['spatial-grid']);
  const start = 1_000;
  press(app, ' ', start);
  assert.match(render(app, start), /Remember 3 cells/);
  const path = waitAtInterlude(app, start + SPATIAL_FLASH_PHASE_MS, /Phase 2 · Ordered path/);
  press(app, ' ', path);
  assert.match(render(app, path), /Watch the 3-step path/);
  assert.ok(app.screen.nextFrame(path) !== null);
  assert.match(render(app, path + 3_000), /Repeat in order · step 1 of 3/);
  const end = path + SPATIAL_TOTAL_MS - SPATIAL_FLASH_PHASE_MS;
  press(app, '\r', end);
  assert.equal(currentStage(app.run!).kind, 'drill', 'an Enter on the deadline does not dismiss the result');
  assert.match(render(app, end), /Nº 03: ORIENTATION complete/);
});

test('Nº 08: VIGILANCE flashes distinct deltas, clears both counters, and finishes after its final probe', (t) => {
  const app = terminal(t);
  t.mock.method(Math, 'random', () => 123 / 2 ** 32);
  app.startRun(['running-count']);
  press(app, ' ', 1_000);
  const delta = (s: string) => Number(s.replace('−', '-'));
  let main = 0;
  let side = 0;
  let frame = '';
  let now = 1_000;
  let wasUp = false;
  let sawSide = false;
  for (; now <= 80_000; now += 100) {
    frame = render(app, now);
    if (frame.includes(' dual cleared')) break;
    if (/Main count\?|Side count · ◆\?/.test(frame)) {
      wasUp = false;
      if (frame.includes('Wait a moment')) continue;
      const isSide = frame.includes('Side count · ◆?');
      if (isSide) sawSide = true;
      press(app, String(isSide ? side : main) + '\r', now);
      // Answering a set shows the first flip of the new leg immediately, which the next frame reads.
      continue;
    }
    const dual = frame.match(/Main ([+−]?\d) {4}Side ([+−]?\d)/u);
    const single = frame.match(/^\s*([+−]?\d)\s*$/mu);
    const isUp = !!(dual || single);
    if (isUp && !wasUp) {
      if (frame.includes('Start from 0')) main = side = 0;
      main += delta((dual ?? single)![1]);
      if (dual) side += delta(dual[2]);
    }
    wasUp = isUp;
  }
  assert.ok(sawSide);
  assert.match(frame, /[1-9]\d* dual cleared/);
  press(app, '\r', now + 1_000);
  const summary = app.run!.drillSummaries[0];
  assert.equal(summary.earlyExit, false);
  assert.equal(summary.durationSec, 75);
  assert.equal(summary.metrics?.accuracy, 1);
});

test('launcher readline navigation and default Vim shortcuts keep History on Y', t => {
  const app = terminal(t);
  press(app, '\x01\x0e\x0e\x10');
  assert.match(render(app), /▸\s+2\s/);
  press(app, '\x06');
  assert.match(render(app), /Rº 06: BEFORE A CALL/);
  press(app, '\x02\x05');
  assert.match(render(app), /▸\s+9\s/);
  press(app, '\x01jjk');
  assert.match(render(app), /▸\s+2\s/);
  press(app, 'l');
  assert.match(render(app), /Rº 06: BEFORE A CALL/);
  press(app, 'h');
  assert.match(render(app), /▸\s+2\s/);
  press(app, 'Y');
  const sessions = render(app);
  assert.match(sessions, /Session history/);
  press(app, 'h');
  assert.match(render(app), /Session history/);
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
  assert.ok(guide.includes('Ctrl+A/E ends · Ctrl+B/F char'));
  assert.ok(guide.includes('Alt+B/F word · Ctrl+U/K/W erase'));
  assert.ok(guide.includes('C  Customize keys    ? / Esc to close'));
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
  assert.match(render(app), /Session history/);
});

test('compact keyboard settings validate custom groups, apply presets and reset', t => {
  const app = terminal(t);
  press(app, '?');
  assert.match(render(app), /Customize keys/);
  press(app, 'c4v');
  assert.match(render(app), /Nº 03: ORIENTATION\s+789\/456\/123/);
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
  assert.match(render(app), /Press U when L[\s\S]*Press V when R/);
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
  const second = waitAtInterlude(app, 31_000, /Scored across every pair/);
  press(app, ' red car\rblue car\r', second);
  assert.match(render(app, second), /Close link/);
  press(app, 'ocean\r', second + 1000);
  const third = waitAtInterlude(app, second + 30_000, /Next · Round 3/);
  press(app, ' first idea\rlast idea\r', third);
  const end = third + 30_000;
  const page = render(app, end);
  assert.match(page, /Divergence \d+\/100 · 3 words · Farthest: .* ↔ .*/);
  assert.match(page, /Round 3 · Open angles[\s\S]*· first idea\s+· last idea/);
  assert.doesNotMatch(page, /….*Enter to continue/);
  press(app, '\r', end + 1000);
  const summary = app.run!.drillSummaries[0];
  const score = summary.metrics?.divergenceScore;
  assert.ok(typeof score === 'number' && score >= 0 && score <= 100);
  assert.ok(page.includes(`Divergence ${score}/100`));
  assert.equal(summary.metricLabel, `5 entries · 5 unique · Divergence ${score}`);
  assert.ok(render(app).includes(summary.metricLabel));
  press(app, '\rhy');
  const history = render(app);
  assert.match(history, /Session history/);
  assert.ok(history.includes(summary.metricLabel), history);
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
  assert.match(render(app, third + 30_000), /Round 2 divergence needs at least 3 recognized words/);
});
