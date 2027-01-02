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
    press(data: string, after = 200) {
      now += after;
      for (const k of parseKeys(data)) drill.key(k, now);
    },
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

test('read-retell (Nº 05: SYNTHESIS): reads passage with pacer, peeks with Ctrl+R, distills into one ≤18-word sentence', () => {
  const t = setup(ReadRetellDrill);
  assert.match(t.flat(), /PASSAGE TO READ.*Space to begin/u);
  t.wait(20_000); // idle setup time excluded
  const passage = READ_RETELL_PASSAGES.find(({ title }) => t.flat().includes(title))!;
  const words = passage.text.split(/\s+/u).length;
  t.press(' ');
  assert.match(t.flat(), /Read each highlighted word/u);
  t.press(' '); // pause
  const paused = t.screen();
  t.wait(5_000);
  assert.equal(t.screen(), paused);
  t.press(' '); // resume
  t.wait(words / 150 * 60_000 - 1_000);
  while (!t.flat().includes('DISTILL')) t.wait(50);
  assert.match(t.flat(), /DISTILL.*Space to continue/u);
  const interlude = t.screen();
  assert.equal(t.nextFrame(), null);
  t.wait(30_000);
  assert.equal(t.screen(), interlude);
  t.press(' ', 400);
  assert.match(t.flat(), /18 words/u);
  // Ctrl+R peeks at the passage for 3 s
  t.press('\x12', 200);
  assert.ok(t.flat().includes(passage.text.slice(0, 30)));
  t.wait(3_100);
  // Type one crisp sentence using a couple of anchors
  t.press(`${passage.anchors[0]} shapes ${passage.anchors[1]} over time\r`, 300);
  assert.equal(t.drill.finished(), true);
  t.screen();
  t.press('\r', 1_000);
  const [summary] = t.log.next;
  assert.equal(summary.earlyExit, false);
  assert.equal(summary.metrics?.peeksUsed, 1);
  assert.equal(summary.metrics?.completedPhases, 2);
  assert.ok((summary.metrics?.wordsUsed ?? 0) >= 4);
  assert.ok(Math.abs((summary.metrics?.wpm ?? 0) - 150) <= 5);
});

test('read-retell: supports switching passages, auto-accelerate, and spoken distillation via Ctrl+O', () => {
  const t = setup(ReadRetellDrill);
  const firstTitle = READ_RETELL_PASSAGES.find(({ title }) => t.flat().includes(title))!.title;
  t.press('n');
  assert.ok(!t.flat().includes(firstTitle));
  t.press('o');
  assert.match(t.flat(), /Auto-accelerate on/u);
  t.press(' ');
  while (!t.flat().includes('DISTILL')) t.wait(50);
  t.press(' ', 400);
  t.press('\r', 300); // empty Enter no longer completes accidentally
  assert.equal(t.drill.finished(), false);
  t.press('\x0f', 300); // explicit Ctrl+O: spoke it aloud
  assert.equal(t.drill.finished(), true);
  t.screen();
  t.press('\r', 1_000);
  assert.equal(t.log.next[0].metrics?.wordsUsed, 0);
  assert.equal(t.log.next[0].metrics?.completedPhases, 2);
});

test('impromptu (Nº 07: RHETORIC): 5-choice argument flow runs end to end with peek and clean locks', () => {
  const t = setup(ImpromptuBriefDrill);
  assert.match(t.flat(), /Nº 07: RHETORIC.*5 choices each/u);
  t.press(' ');
  for (let i = 0; i < 4; i++) {
    assert.match(t.flat(), new RegExp(`Argument ${i + 1}/4`));
    t.press(' ', 300); // tuck passage & show 5 choices
    assert.match(t.flat(), /\[1\].*\[5\]/u);
    if (i === 0) t.press('p', 200); // peek
    t.press('1', 300); // lock choice 1
    assert.match(t.flat(), /Best answer:/u);
    t.press(' ', 300); // advance
  }
  assert.equal(t.drill.finished(), true);
  t.press('\r', 300);
  assert.equal(t.log.next[0].tier, undefined);
  assert.equal(t.log.next[0].metrics?.total, 4);
  assert.equal(t.log.next[0].metrics?.peeks, 1);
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
        t.press(' ', 300);
      } else {
        t.wait(80_000);
      }
      check();
    }
  });
}
