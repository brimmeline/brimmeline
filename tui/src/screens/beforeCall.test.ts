import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../testHooks.ts';
import type { App } from '../app.ts';
import type { DrillSummary } from '../core.ts';

const { Canvas, canvasToString } = await import('../ansi.ts');
const { DEFAULT_PREFERENCES, READ_RETELL_PASSAGES } = await import('../core.ts');
const { parseKeys } = await import('../input.ts');
const { DAYLIGHT, NIGHT } = await import('../theme.ts');
const { ReadRetellDrill } = await import('./readRetell.ts');
const { ImpromptuBriefDrill } = await import('./impromptuBrief.ts');

type Drill = InstanceType<typeof ReadRetellDrill> | InstanceType<typeof ImpromptuBriefDrill>;

function setup(Kind: typeof ReadRetellDrill | typeof ImpromptuBriefDrill, { prefs = {}, palette = NIGHT, w = 60, h = 20 } = {}) {
  const log: { next: DrillSummary[]; early: DrillSummary[]; left: number } = { next: [], early: [], left: 0 };
  const app = {
    palette, prefs: { ...DEFAULT_PREFERENCES, ...prefs }, drillPosition: () => [1, 2],
    completeDrill: (s: DrillSummary) => log.next.push(s), finishEarly: (s: DrillSummary) => log.early.push(s),
    abandonRun: () => log.left++,
  } as unknown as App;
  let now = 1_000;
  const drill: Drill = new Kind(app, now);
  const screen = () => {
    const c = new Canvas(w, h, palette.bg, palette.ink);
    drill.render(c, now);
    const text = canvasToString(c, false);
    if (process.env.SHOW) console.log(text + '\n' + '='.repeat(w));
    return text;
  };
  return {
    drill, log, screen,
    flat: () => screen().replace(/\s+/gu, ' '),
    nextFrame: () => drill.nextFrame(now),
    /** One call is one stdin chunk, as in App.handleInput. */
    press(data: string, after = 200) {
      now += after;
      for (const k of parseKeys(data)) drill.key(k, now);
    },
    /** Follow the drill's own frame schedule, as the app does. */
    wait(ms: number) {
      const end = now + ms;
      while (now < end) {
        const delay = drill.nextFrame(now);
        now = Math.min(end, now + Math.max(1, Math.ceil(delay ?? Infinity)));
        drill.render(new Canvas(w, h), now);
      }
    },
  };
}

test('read-retell: full run hides the passage, peeks for 3 s and reports metrics', () => {
  const t = setup(ReadRetellDrill);
  assert.match(t.flat(), /PASSAGE TO READ.*Space to begin/u);
  t.wait(20_000); // setup time does not count
  const passage = READ_RETELL_PASSAGES.find(({ title }) => t.flat().includes(title))!;
  const words = passage.text.split(/\s+/u).length;
  t.press(' ');
  assert.match(t.flat(), /Read each highlighted word/u);
  t.press(' ');
  const paused = t.screen();
  t.wait(5_000);
  assert.equal(t.screen(), paused);
  t.press(' ');
  t.wait(words / 150 * 60_000 - 1_000);
  assert.match(t.flat(), /Read each highlighted word/u);
  while (!t.flat().includes('NOW RETELL')) t.wait(50);
  assert.match(t.flat(), /NOW RETELL.*Space to continue/u);
  const interlude = t.screen();
  assert.equal(t.nextFrame(), null);
  t.wait(90_000);
  assert.equal(t.screen(), interlude);
  t.press('  ', 10);
  t.press(' ', 400);
  assert.match(t.screen(), /Retell · 0\/4/u, 'holding Space to continue does not mark a keyword');
  const opening = passage.text.split(/\s+/u).slice(0, 5).join(' ');
  assert.ok(!t.flat().includes(opening));
  const columns = t.screen().split('\n').filter((l) => /^ +[›·] /u.test(l)).map((l) => l.search(/[›·]/u));
  assert.equal(columns.length, 4);
  assert.equal(new Set(columns).size, 1, 'keywords share a left edge');
  for (const anchor of passage.anchors) assert.ok(t.screen().includes(`${anchor}`));
  t.press('r');
  assert.ok(t.flat().includes(passage.text), 'the whole passage fits a 60×20 peek');
  t.wait(3_100);
  assert.ok(!t.flat().includes(opening));
  t.press(' ');
  t.press(' ', 30); // key repeat
  assert.match(t.screen(), /Retell · 1\/4/u);
  for (let i = 0; i < 3; i++) t.press(' ');
  assert.match(t.flat(), /Add two sentences.*Space to continue/u);
  t.press(' ', 400);
  t.press(' ', 30);
  assert.match(t.flat(), /Add two sentences/u, 'holding the last keyword cannot skip the interlude');
  t.press(' ', 800);
  assert.ok(t.screen().includes(passage.connectives[0]));
  t.press('c');
  assert.ok(t.screen().includes(passage.connectives[1]));
  t.press(' ', 300);
  assert.equal(t.drill.finished(), false, 'the first second of extend is guarded');
  t.press(' ', 1_000);
  assert.equal(t.drill.finished(), true);
  t.screen();
  t.wait(60_000);
  t.press('\r');
  const [summary] = t.log.next;
  assert.equal(summary.earlyExit, false);
  assert.ok(summary.durationSec < 80, `idle setup, interlude and results time excluded, got ${summary.durationSec}`);
  assert.deepEqual({ ...summary.metrics, wpm: 0 }, { wpm: 0, anchorsCovered: 4, anchorsTotal: 4, peeksUsed: 1, completedPhases: 3 });
  assert.ok(Math.abs(summary.metrics!.wpm - 150) <= 3);
});

test('read-retell: opener, saved text and scrolling a long passage', () => {
  const customArticleText = Array(20).fill('Interdepartmental representatives acknowledged extraordinarily complicated implementation responsibilities.').join(' ');
  const t = setup(ReadRetellDrill, { prefs: { customArticleText, customArticleTitle: 'Launch memo' } });
  t.press('y');
  assert.match(t.flat(), /Launch memo.*Your library/u);
  t.press('d');
  t.press('o');
  assert.match(t.flat(), /Auto-accelerate on · 15 s warm-up line on/u);
  t.press(' ');
  assert.match(t.flat(), /Slow drawl/u);
  t.press(' ');
  assert.match(t.flat(), /Emphasized/u);
  t.press('s');
  assert.match(t.flat(), /Follow the pacer.*Space to continue/u);
  t.press(' ');
  assert.match(t.flat(), /Read each highlighted word/u);
  t.press(' ', 800);
  const top = t.screen();
  assert.match(top, /↓ more/u);
  t.press('\x1b[6~');
  assert.notEqual(t.screen(), top);
  t.press('\x1b[D\x1b[D\x1b[D\x1b[D\x1b[D');
  assert.equal(t.screen(), top);
});

test('impromptu: full run marks beats, handles the objection and freezes on results', () => {
  const t = setup(ImpromptuBriefDrill);
  t.press('f');
  assert.match(t.flat(), /Structure · Pyramid/u);
  t.press(' ');
  t.press('n');
  t.press('w');
  assert.match(t.flat(), /Whisper/u);
  t.wait(10_100);
  assert.match(t.flat(), /Initial brief.*Space to continue/u);
  const interlude = t.screen();
  assert.equal(t.nextFrame(), null);
  t.wait(70_000);
  assert.equal(t.screen(), interlude);
  t.press('  ');
  assert.match(t.screen(), /Brief 0:45/u);
  t.press('u');
  for (let i = 0; i < 4; i++) {
    t.screen();
    t.press(' ', i === 0 ? 800 : 200);
  }
  assert.match(t.flat(), /Extend — add one nuance\..*1 stall noted/u);
  t.press('\r');
  assert.match(t.flat(), /LIVE OBJECTION.*Space to continue/u);
  assert.equal(t.nextFrame(), null);
  t.press(' ', 800);
  assert.match(t.flat(), /Acknowledge.*Hold conclusion/u);
  t.wait(46_000);
  assert.equal(t.drill.finished(), true);
  t.screen();
  t.press('\r');
  const [summary] = t.log.next;
  assert.equal(summary.earlyExit, false);
  assert.ok(summary.durationSec < 65, `idle interlude time excluded, got ${summary.durationSec}`);
  assert.deepEqual({ ...summary.metrics, speakSec: 0 }, {
    beatsHit: 4, beatsTotal: 8, r1Beats: 4, r2Beats: 0, roundsCompleted: 2, stallsNoted: 1, speakSec: 0,
  });
});

test('impromptu: the editor takes T, pauses planning, and survives a multi-line paste', () => {
  const t = setup(ImpromptuBriefDrill);
  assert.equal(t.drill.textInput, false);
  t.press(' ');
  t.wait(4_000);
  t.press('y');
  assert.equal(t.drill.textInput, true);
  t.wait(30_000);
  t.screen();
  t.press('\x1b');
  assert.equal(t.drill.textInput, false);
  assert.match(t.screen(), /Plan 0:06/u);
  t.press('y');
  t.press('\x1b[B' + 'Objection wording '.repeat(12));
  t.press('\x1b[A' + 'The question text '.repeat(12) + '\r w second line');
  assert.equal(t.drill.textInput, false);
  assert.match(t.screen(), /Plan 0:10/u);
  assert.match(t.flat(), /Aloud|Plan your points/u);
  t.press(' ');
  t.press(' ', 800);
  assert.match(t.flat(), /Point.*Reason.*Example.*Point.*Say where you stand/u);
  t.press('\r');
  t.press(' ', 800);
  assert.match(t.flat(), /Objection wording.*Hold conclusion.*Name what is fair/u);
});

for (const Kind of [ReadRetellDrill, ImpromptuBriefDrill]) {
  test(`${Kind.name}: Tab, Ctrl+F and Esc Esc work in every stage, in both themes and sizes`, () => {
    for (const palette of [NIGHT, DAYLIGHT]) for (const [w, h] of [[60, 20], [120, 40]]) {
      const t = setup(Kind, { palette, w, h });
      const check = () => {
        t.screen();
        const { next, early, left } = t.log;
        const n = [next.length, early.length, left];
        t.press('\t');
        t.press('\x06');
        t.press('\x1b');
        if (t.drill.textInput === false && t.log.left === n[2]) t.press('\x1b');
        assert.deepEqual([next.length, early.length, t.log.left], [n[0] + 1, n[1] + 1, n[2] + 1]);
        assert.equal(next.at(-1)!.earlyExit, true);
      };
      check();
      assert.equal(t.log.next[0].durationSec, 0);
      t.press(' ');
      check();
      if (Kind === ImpromptuBriefDrill) {
        t.press('y');
        t.press('\t');
        assert.equal(t.log.next.length, 3);
        t.press('\x1b');
        t.press(' ');
      } else t.wait(80_000);
      check();
    }
  });
}
