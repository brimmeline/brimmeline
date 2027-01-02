import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import './testHooks.ts';

const { App } = await import('./app.ts');
const { Canvas, canvasToString } = await import('./ansi.ts');
const { PlateSim } = await import('./braillePlate.ts');
const { parseKeys } = await import('./input.ts');
const {
  buildCompactReceiptLines,
  drawBreathAperture,
  drawBreathBanks,
  drawHalfBlockText,
  drawPlateCrop,
  drawStyledPlate,
  drawUpgradedDumbbell,
  PLATE_STYLES,
  renderLargePrint,
  renderSeal,
  seedForSequence,
} = await import('./plateGlyphs.ts');
const { FileStorage } = await import('./storage.ts');
const { DAYLIGHT, NIGHT } = await import('./theme.ts');

describe('plateGlyphs and preview studio', () => {
  test('renders all four glyph styles from the same settled PlateSim', () => {
    const sim = new PlateSim({ seed: 0x5eed });
    sim.setPreset(1);
    sim.settleNow();

    for (const style of PLATE_STYLES) {
      const c = new Canvas(44, 18, NIGHT.bg, NIGHT.ink);
      drawStyledPlate(c, sim, 0, 0, 44, 18, NIGHT, style);
      const out = canvasToString(c, false);
      assert.ok(out.trim().length > 40, `style ${style} should draw visible glyphs`);
      if (style === 'dots') assert.match(out, /[.·•]/u);
      if (style === 'ascii') assert.match(out, /[.:+o]/u);
    }
  });

  test('renders distinct cached 8×4 Chladni seals and magnified crossing crop', () => {
    const s1 = renderSeal(2, 1);
    const s2 = renderSeal(4, 2);
    assert.equal(s1.length, 4);
    assert.equal([...s1[0]].length, 8);
    assert.notEqual(s1.join('\n'), s2.join('\n'));
    assert.equal(renderSeal(2, 1), s1); // cached reference

    const sim = new PlateSim({ seed: 0x5eed });
    sim.setPreset(0);
    sim.settleNow();
    const crop = new Canvas(72, 3, NIGHT.bg, NIGHT.ink);
    drawPlateCrop(crop, sim, 0, 0, 72, 3, NIGHT, 'dots');
    assert.match(canvasToString(crop, false), /[.·•○]/u);
  });

  test('Breath pacers draw in guided mode and vanish completely in carry mode', () => {
    const guided = new Canvas(40, 12, NIGHT.bg, NIGHT.ink);
    drawBreathAperture(guided, 20, 6, { level: 0.8, stage: 'inhale-2', guided: true }, NIGHT);
    assert.match(canvasToString(guided, false), /[·•]/u);

    const silentA = new Canvas(40, 12, NIGHT.bg, NIGHT.ink);
    drawBreathAperture(silentA, 20, 6, { level: 0.8, stage: 'inhale', guided: false }, NIGHT);
    assert.equal(canvasToString(silentA, false).trim(), '');

    const banks = new Canvas(40, 6, NIGHT.bg, NIGHT.ink);
    drawBreathBanks(banks, 20, 3, { level: 0.6, stage: 'inhale', guided: true }, NIGHT);
    assert.match(canvasToString(banks, false), /[•○]/u);

    const silentB = new Canvas(40, 6, NIGHT.bg, NIGHT.ink);
    drawBreathBanks(silentB, 20, 3, { level: 0.6, stage: 'inhale', guided: false }, NIGHT);
    assert.equal(canvasToString(silentB, false).trim(), '');
  });

  test('half-block numerals, upgraded dumbbell tie mark, and keepsake receipts render cleanly', () => {
    const c = new Canvas(68, 12, DAYLIGHT.bg, DAYLIGHT.ink);
    drawHalfBlockText(c, 2, 1, '291', DAYLIGHT.ink);
    drawUpgradedDumbbell(c, { x: 2, y: 5, w: 62, h: 6 }, [
      { label: 'Mon 28', beforeMs: 328, afterMs: 301 },
      { label: 'Tue 29', beforeMs: 313, afterMs: 313 },
    ], DAYLIGHT);
    const text = canvasToString(c, false);
    assert.match(text, /[⠀-⣿]{3}/u);
    assert.match(text, /◎/u);

    const receipt = buildCompactReceiptLines({
      completedAtLabel: '31 Dec, 09:04',
      drillIds: ['velocity-rush', 'spatial-grid', 'babble-burst'],
      totalSec: 270,
      beforeMs: 312,
      afterMs: 291,
      includeMetrics: false,
    }).join('\n');
    assert.match(receipt, /Plate III \(4,2\)/u);
    assert.doesNotMatch(receipt, /291 ms/u);

    const large = renderLargePrint({
      completedAtLabel: '31 Dec, 09:04',
      drillIds: ['velocity-rush', 'spatial-grid'],
      totalSec: 180,
    }, NIGHT, 'dots', false);
    assert.match(large, /PLATE II/u);
    assert.equal(seedForSequence(['velocity-rush']), seedForSequence(['velocity-rush']));
  });

  test('PreviewScreen renders all five tabs cleanly at wide and compact sizes', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'brimmeline-preview-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const app = new App({
      storage: new FileStorage(dir),
      version: '0.7.3',
      input: process.stdin,
      output: process.stdout,
      onFrame: () => {},
    });
    app.openPreview();
    const now = performance.now();

    for (const [w, h] of [[140, 34], [80, 24]] as const) {
      for (const tabKey of ['1', '2', '3', '4', '5']) {
        for (const k of parseKeys(tabKey)) app.screen.key(k, now);
        const c = new Canvas(w, h, app.palette.bg, app.palette.ink);
        app.screen.render(c, now);
        const out = canvasToString(c, false);
        assert.match(out, /BRIMMELINE PREVIEW STUDIO/u);
      }
    }
  });

  test('persists TUI shader style and receipt preference via FileStorage', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'brimmeline-tuiprefs-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const storage = new FileStorage(dir);
    const app1 = new App({ storage, version: '0.7.3', input: process.stdin, output: process.stdout, onFrame: () => {} });
    assert.equal(app1.plateStyle, 'dots');
    assert.equal(app1.tuiPrefs.receiptOnQuit, true);
    app1.cyclePlateStyle();
    assert.equal(app1.plateStyle, 'braille');
    assert.equal(app1.toggleReceiptOnQuit(), false);

    const app2 = new App({ storage, version: '0.7.3', input: process.stdin, output: process.stdout, onFrame: () => {} });
    assert.equal(app2.plateStyle, 'braille');
    assert.equal(app2.tuiPrefs.receiptOnQuit, false);

    // Retina ('pixel') style is selectable & persisted when Kitty graphics is available,
    // and falls back gracefully to 'dots' when launched without Kitty graphics.
    const appKitty = new App({ storage, version: '0.7.3', input: process.stdin, output: process.stdout, kittyPlate: true });
    assert.equal(appKitty.supportsRetinaPlate, true);
    appKitty.cyclePlateStyle(-1); // from braille -> pixel
    assert.equal(appKitty.plateStyle, 'pixel');
    const appKittyReload = new App({ storage, version: '0.7.3', input: process.stdin, output: process.stdout, kittyPlate: true });
    assert.equal(appKittyReload.plateStyle, 'pixel');
    const appNoKitty = new App({ storage, version: '0.7.3', input: process.stdin, output: process.stdout, kittyPlate: false });
    assert.equal(appNoKitty.plateStyle, 'dots');
    assert.equal(appNoKitty.tuiPrefs.plateStyle, 'pixel');
  });

  test('v2 invariants: continuous metallic glint (no settle pop), lossless byte budget, honest partial receipts, and M2 Breath Carry silence', async (t) => {
    const { DiffRenderer } = await import('./ansi.ts');
    const { IgnitionDrill } = await import('./screens/ignition.ts');

    // 1. Metallic steel glint must be 100% identical while animating and once settled (no matte pop),
    //    and lossless delta-SGR + CUF transport stays well within budget at 140×40 (30fps).
    const sim = new PlateSim({ seed: 0x5eed });
    sim.setPreset(2);
    const diff = new DiffRenderer('truecolor');
    let bytes = 0;
    let midBg: number[] | null = null;
    while (!sim.settled) {
      sim.advance(33);
      const c = new Canvas(140, 40, NIGHT.bg, NIGHT.ink);
      drawStyledPlate(c, sim, 2, 2, 136, 36, NIGHT, 'dots');
      if (!midBg && !sim.settled) midBg = Array.from(c.bg);
      bytes += Buffer.byteLength(diff.frame(c));
    }
    const settledCanvas = new Canvas(140, 40, NIGHT.bg, NIGHT.ink);
    drawStyledPlate(settledCanvas, sim, 2, 2, 136, 36, NIGHT, 'dots');
    assert.deepEqual(midBg, Array.from(settledCanvas.bg), 'steel plate glint/bg must stay identical between motion and settle');
    assert.ok(bytes < 1600 * 1024, `expected Beads 140×40 settle <1600 KB, got ${(bytes / 1024).toFixed(1)} KB`);

    // 2. Honest partial receipt (0 completed drills never awards Plate I)
    const partialReceipt = buildCompactReceiptLines({
      completedAtLabel: '31 Dec, 09:04',
      drillIds: [],
      partialIds: ['velocity-rush'],
      totalSec: 18,
    }).join('\n');
    assert.match(partialReceipt, /Partial/u);
    assert.doesNotMatch(partialReceipt, /Plate I/u);

    // 3. M2 Breath Carry silence: frozen header clock and byte-identical frames across carry ticks
    const dir = mkdtempSync(join(tmpdir(), 'brimmeline-carry-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const app = new App({ storage: new FileStorage(dir), version: '0.7.3', input: process.stdin, output: process.stdout, onFrame: () => {} });
    const breath = new IgnitionDrill(app, 0);
    breath.key(parseKeys(' ')[0], 0); // acknowledge & start (Energize: carry is breaths 6–10 = 8.5s..17.0s)
    const c1 = new Canvas(80, 24, NIGHT.bg, NIGHT.ink);
    breath.render(c1, 9_500);
    const f1 = canvasToString(c1, false);
    const c2 = new Canvas(80, 24, NIGHT.bg, NIGHT.ink);
    breath.render(c2, 13_200);
    const f2 = canvasToString(c2, false);
    assert.equal(f1, f2, 'Carry window should produce zero ticking counter or clock leaks');
    assert.match(f1, /Set 1 · carry/u);
  });

  test('v2 input & Association: bracketed paste safety, focus/blur, ? reveal + Vertical Seam Spine, positional CLI', async (t) => {
    const { QuickConnectionsDrill } = await import('./screens/quickConnections.ts');
    const { parseArgs } = await import('./index.ts');

    // Bracketed paste produces one paste event without firing launcher shortcuts or quit.
    const pasted = parseKeys('\x1b[200~1234q\x1b[201~');
    assert.equal(pasted.length, 1);
    assert.equal(pasted[0].name, 'paste');
    assert.equal(pasted[0].ch, '1234q');

    // Terminal focus/blur sequences parse cleanly.
    assert.equal(parseKeys('\x1b[O')[0].name, 'blur');
    assert.equal(parseKeys('\x1b[I')[0].name, 'focus');

    // Association: ? reveals the answer and renders the Vertical Seam Spine (│).
    const dir = mkdtempSync(join(tmpdir(), 'brimmeline-assoc-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const app = new App({ storage: new FileStorage(dir), version: '0.7.3', input: process.stdin, output: process.stdout, onFrame: () => {} });
    const assoc = new QuickConnectionsDrill(app, 0);
    assoc.key(parseKeys(' ')[0], 10); // begin
    const before = new Canvas(80, 24, NIGHT.bg, NIGHT.ink);
    assoc.render(before, 100);
    assert.match(canvasToString(before, false), /┐/u, 'searching state should show converging joint');
    for (const k of parseKeys('zzzz\r')) assoc.key(k, 150);
    const afterWrong = new Canvas(80, 24, NIGHT.bg, NIGHT.ink);
    assoc.render(afterWrong, 160);
    assert.match(canvasToString(afterWrong, false), /zzzz/u, 'wrong guess should remain visible below input');
    assoc.key(parseKeys('?')[0], 200);
    const after = new Canvas(80, 24, NIGHT.bg, NIGHT.ink);
    assoc.render(after, 250);
    const afterText = canvasToString(after, false);
    assert.match(afterText, /┃/u, 'revealed/solved state should render the vertical seam spine');
    assert.match(afterText, /Revealed/u);

    // Positional CLI shortcuts resolve exercises and routines cleanly.
    assert.equal(parseArgs(['breath']).exercise, 'ignition');
    assert.equal(parseArgs(['4']).exercise, 'ignition');
    assert.equal(parseArgs(['wake-up']).routine, 'wake-up');
  });

  test('CLI parseArgs handles --help keys, --style, --last, and suggests closest flag on typos', async () => {
    const { parseArgs } = await import('./index.ts');
    assert.equal(parseArgs(['--help', 'keys']).helpKeys, true);
    assert.equal(parseArgs(['--style', 'sparse']).plateStyle, 'sparse');
    assert.equal(parseArgs(['--last', '--with-metrics']).printLast, true);
    assert.throws(() => parseArgs(['--stlye']), /Did you mean --style\?/u);
  });
});
