import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  besselJ, buildModeFieldForPair, CHLADNI_M_RANGE, CHLADNI_MODES, CHLADNI_N_RANGE, nodalRings,
} from '../../app/src/core/chladniModes.ts';
import { Canvas } from './ansi.ts';
import {
  BRAILLE_BASE, BrailleBitmap, brailleChar, drawPlate, PLATE_DEPTH, PLATE_FACE_RADIUS, PLATE_PARTICLES,
  PLATE_STEP_MS, plateGeometry, PlateSim, projectPlate, rasterizePlate, SAND_RADIUS, SETTLE_MS,
} from './braillePlate.ts';
import { DAYLIGHT, NIGHT } from './theme.ts';


describe('braille raster', () => {
  test('maps each 2×4 sub-pixel dot to the Unicode braille bit layout', () => {
    const expected: [number, number, string][] = [
      [0, 0, '⠁'], [0, 1, '⠂'], [0, 2, '⠄'], [0, 3, '⡀'],
      [1, 0, '⠈'], [1, 1, '⠐'], [1, 2, '⠠'], [1, 3, '⢀'],
    ];
    for (const [x, y, ch] of expected) {
      const bitmap = new BrailleBitmap(1, 1);
      bitmap.set(x, y);
      assert.equal(bitmap.charAt(0, 0), ch, `dot (${x}, ${y})`);
    }
    const full = new BrailleBitmap(1, 1);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) full.set(x, y);
    assert.equal(full.charAt(0, 0), '⣿');
    assert.equal(brailleChar(0), '\u2800');
    for (let bits = 0; bits < 256; bits++) {
      const code = brailleChar(bits).codePointAt(0)!;
      assert.ok(code >= 0x2800 && code <= 0x28ff);
      assert.equal(code - BRAILLE_BASE, bits);
    }
  });

  test('addresses dots across cells, counts hits and ignores out-of-range dots', () => {
    const bitmap = new BrailleBitmap(3, 2);
    assert.equal(bitmap.width, 6);
    assert.equal(bitmap.height, 8);
    bitmap.set(5, 7);
    bitmap.set(5.9, 7.2);
    bitmap.set(-1, 0);
    bitmap.set(6, 0);
    bitmap.set(0, 8);
    assert.equal(bitmap.charAt(2, 1), '⢀');
    assert.equal(bitmap.counts[1 * 3 + 2], 2);
    assert.ok(bitmap.has(5, 7));
    assert.ok(!bitmap.has(4, 7));
    assert.equal(bitmap.bits.reduce((sum, bits) => sum + Number(bits !== 0), 0), 1);
  });

  test('matches the production web camera in physical coordinates', () => {
    // From the mirrored plateRenderer.ts projection: [u, v, elevation, sx, sy],
    // where sx/sy are relative to the world origin and divided by web view scale.
    const points = [
      [0, 0, 0, 0, 0],
      [0.6, 0.2, 0, -0.647304267, 0.111006875],
      [0.45, -0.72, 0, 0.041849987, 0.739818142],
      [-0.7, 0.55, -0.085, 0.207199254, -0.345421056],
    ];
    for (const [cols, rows] of [[50, 26], [108, 25], [20, 40]]) {
      for (const cellAspect of [0.45, 0.5, 0.62]) {
        const g = plateGeometry(cols, rows, cellAspect);
        assert.equal(g.scaleY, g.scaleX * 2 * cellAspect);
        for (const [u, v, elevation, sx, sy] of points) {
          const [px, py] = projectPlate(g, u, v, elevation);
          assert.ok(Math.abs((px - g.cx) / g.scaleX - sx) < 1e-9);
          assert.ok(Math.abs((py - g.cy) / g.scaleY - sy) < 1e-9);
        }
      }
    }
  });
});

describe('PlateSim physics', () => {
  test('defaults to 3,200 grains spread over the unit disc', () => {
    const sim = new PlateSim({ seed: 1 });
    assert.equal(sim.count, PLATE_PARTICLES);
    assert.equal(sim.mode.kind, 'scatter');
    let meanR2 = 0;
    for (let i = 0; i < sim.count; i++) {
      const r2 = sim.pos[2 * i] ** 2 + sim.pos[2 * i + 1] ** 2;
      assert.ok(r2 <= 1 + 1e-6);
      meanR2 += r2 / sim.count;
    }
    // Uniform on a disc ⇒ E[r²] = 1/2.
    assert.ok(Math.abs(meanR2 - 0.5) < 0.03, `mean r² ${meanR2}`);
  });

  test('uses the exact J_n(kr)·cos(nθ) field from the web app', () => {
    const sim = new PlateSim({ seed: 2 });
    sim.setPreset(2);
    const [n, m] = CHLADNI_MODES[2];
    assert.deepEqual(sim.pair, [n, m]);
    assert.equal(sim.field, buildModeFieldForPair(n, m, sim.field!.gridSize));
    // Every nodal ring of J_n is a zero of the field, whatever the angle.
    for (const ring of nodalRings(2)) {
      for (const theta of [0.1, 1.3, 2.9, 4.4]) {
        assert.ok(sim.amplitudeAt(ring * Math.cos(theta), ring * Math.sin(theta)) < 0.06, `ring ${ring} θ ${theta}`);
      }
    }
    // And every nodal diameter of cos(nθ).
    for (let k = 0; k < 2 * n; k++) {
      const theta = (k + 0.5) * Math.PI / n;
      assert.ok(sim.amplitudeAt(0.6 * Math.cos(theta), 0.6 * Math.sin(theta)) < 0.06, `diameter ${k}`);
    }
    assert.ok(Math.abs(besselJ(0, 0) - 1) < 1e-12);
  });

  test('every preset settles onto the nodal lines in ~2.5 s, then sleeps', () => {
    for (let index = 0; index < CHLADNI_MODES.length; index++) {
      const sim = new PlateSim({ seed: 100 + index });
      sim.setPreset(index);
      const before = sim.nodalFraction();
      const simulated = sim.settleNow();
      assert.ok(simulated <= SETTLE_MS + PLATE_STEP_MS * 2, `preset ${index} took ${simulated} ms`);
      assert.ok(simulated >= SETTLE_MS - PLATE_STEP_MS, `preset ${index} settled early`);
      const after = sim.nodalFraction();
      assert.ok(after >= 0.85, `preset ${index}: only ${after} on nodal lines`);
      assert.ok(after > before + 0.3, `preset ${index}: ${before} → ${after}`);

      // Asleep: advancing does nothing and costs no steps.
      const steps = sim.steps;
      const snapshot = Float32Array.from(sim.pos);
      assert.equal(sim.advance(10_000), false);
      assert.equal(sim.steps, steps);
      assert.deepEqual(sim.pos, snapshot);
      assert.ok(sim.vel.every((v) => v === 0));
    }
  });

  test('is deterministic for a given seed', () => {
    const a = new PlateSim({ seed: 42 });
    const b = new PlateSim({ seed: 42 });
    a.setPair(5, 2);
    b.setPair(5, 2);
    a.settleNow();
    b.settleNow();
    assert.deepEqual(a.pos, b.pos);
  });

  test('advances on a fixed 60 Hz step and clamps long frame gaps', () => {
    const sim = new PlateSim({ seed: 3 });
    sim.setPreset(0);
    assert.equal(sim.advance(PLATE_STEP_MS / 2), false);
    assert.equal(sim.advance(PLATE_STEP_MS / 2 + 0.01), true);
    assert.equal(sim.steps, 1);
    sim.advance(5_000); // a suspended terminal must not fast-forward the whole settle
    assert.ok(sim.steps <= 1 + Math.ceil(250 / PLATE_STEP_MS));
    assert.equal(sim.settled, false);
  });

  test('custom (n, m) steppers clamp to the supported ranges and label presets', () => {
    const sim = new PlateSim({ seed: 4 });
    sim.setPair(CHLADNI_N_RANGE[1], CHLADNI_M_RANGE[1]);
    sim.stepN(1);
    sim.stepM(1);
    assert.deepEqual(sim.pair, [CHLADNI_N_RANGE[1], CHLADNI_M_RANGE[1]]);
    sim.setPair(1, 1);
    sim.stepN(-1);
    sim.stepM(-1);
    assert.deepEqual(sim.pair, [1, 1]);
    assert.match(sim.describe(), /custom/u);
    sim.setPair(...CHLADNI_MODES[3]);
    assert.deepEqual(sim.mode, { kind: 'mode', n: CHLADNI_MODES[3][0], m: CHLADNI_MODES[3][1], preset: 3 });
    assert.match(sim.describe(), /preset 3/u);
    assert.match(sim.describe(), /^J₆\(kr\)·cos 6θ/u);
  });

  test('cycles presets 0..4, then Scatter, then wraps', () => {
    const sim = new PlateSim({ seed: 5 });
    const seen: string[] = [];
    for (let i = 0; i < 7; i++) {
      sim.cycle(1);
      seen.push(sim.mode.kind === 'scatter' ? 'S' : String(sim.mode.preset));
    }
    assert.deepEqual(seen, ['0', '1', '2', '3', '4', 'S', '0']);
    sim.cycle(-1);
    assert.equal(sim.mode.kind, 'scatter');
  });

  test('a kick wakes a sleeping plate, scatters the sand, and it re-settles', () => {
    const sim = new PlateSim({ seed: 6 });
    sim.setPreset(1);
    sim.settleNow();
    const settled = sim.nodalFraction();
    sim.kick(1);
    assert.equal(sim.settled, false);
    for (let i = 0; i < 12; i++) sim.advance(PLATE_STEP_MS);
    assert.ok(sim.nodalFraction() < settled - 0.15, 'the kick should throw grains off the lines');
    sim.settleNow();
    assert.ok(sim.nodalFraction() >= 0.85);
    assert.ok(sim.settled);
  });
});

describe('drawing', () => {
  test('fits the projected rim and exposes the lower steel edge in front of the face', () => {
    const sim = new PlateSim({ count: 0 });
    for (const [cols, rows, cellAspect] of [[50, 26, 0.5], [108, 25, 0.62], [20, 40, 0.45]]) {
      const { geometry: g, rim, lip } = rasterizePlate(sim, cols, rows, cellAspect);
      let nearY = 0;
      let farY = rim.height;
      for (let i = 0; i < 360; i++) {
        const a = i * Math.PI / 180;
        const u = Math.cos(a);
        const v = Math.sin(a);
        const [outerX, outerY] = projectPlate(g, u, v, PLATE_DEPTH);
        assert.ok(outerX >= 1 && outerX <= rim.width - 1 && outerY >= 1 && outerY <= rim.height - 1);
        const [x, y] = projectPlate(g, PLATE_FACE_RADIUS * u, PLATE_FACE_RADIUS * v);
        if (!rim.has(x, y)) assert.ok(rim.has(x - 1, y) || rim.has(x + 1, y) || rim.has(x, y - 1) || rim.has(x, y + 1));
        nearY = Math.max(nearY, y);
        farY = Math.min(farY, y);
      }
      // The near edge projects farther from the world origin than the far edge.
      assert.ok(nearY - g.cy > 1.8 * (g.cy - farY));
      const theta = -34 * Math.PI / 180;
      const [frontX, frontY] = projectPlate(g, -Math.sin(theta), -Math.cos(theta), PLATE_DEPTH);
      assert.ok(frontY > nearY);
      assert.ok((frontY - nearY) / (nearY - farY) < 0.05, 'the rim reads as a thin edge');
      assert.ok(lip.has(frontX, frontY) || lip.has(frontX, frontY - 1));
      assert.ok(!lip.has(g.cx, farY - 1));
    }
  });

  test('projects grains onto the same face and preserves repeated-hit density', () => {
    const sim = new PlateSim({ count: 6 });
    sim.pos.set([0, 0, 0, 0, 0.7, 0.3, -0.7, -0.3, -0.5, 0.6, 0.5, -0.6]);
    const { geometry, grains } = rasterizePlate(sim, 50, 26);
    for (let i = 0; i < sim.pos.length; i += 2) {
      const [x, y] = projectPlate(geometry, sim.pos[i] * SAND_RADIUS, sim.pos[i + 1] * SAND_RADIUS);
      assert.ok(grains.has(x, y), `grain at ${sim.pos[i]},${sim.pos[i + 1]}`);
    }
    assert.equal(grains.counts.reduce((sum, hits) => sum + hits, 0), sim.count);
    assert.equal(Math.max(...grains.counts), 2);
  });

  test('layers ASCII tool marks under legible Braille grains in Night and Daylight', () => {
    const sim = new PlateSim({ seed: 8 });
    sim.setPreset(0);
    sim.settleNow();
    const { grains, rim, lip } = rasterizePlate(sim, 40, 20);
    const bare = new PlateSim({ count: 0 });
    for (const p of [NIGHT, DAYLIGHT]) {
      const canvas = new Canvas(40, 20, p.bg, p.ink);
      const etched = new Canvas(40, 20, p.bg, p.ink);
      drawPlate(canvas, sim, 0, 0, 40, 20, p);
      drawPlate(etched, bare, 0, 0, 40, 20, p);
      let brailleCells = 0;
      let markCells = 0;
      for (let i = 0; i < canvas.chars.length; i++) {
        const bits = grains.bits[i] | rim.bits[i] | lip.bits[i];
        if (bits) {
          assert.equal(canvas.chars[i], brailleChar(bits));
          brailleCells++;
        } else {
          assert.equal(canvas.chars[i], etched.chars[i]);
          if (canvas.chars[i] !== ' ') {
            assert.match(canvas.chars[i], /^[.,/\\|-]$/u);
            assert.notEqual(canvas.bg[i], p.bg);
            markCells++;
          }
        }
      }
      assert.ok(brailleCells > 100);
      assert.ok(markCells > 15);
      assert.equal(canvas.bg[0], p.bg);
      const steel = canvas.bg[10 * 40 + 20];
      assert.notEqual(steel, p.bg);
      for (const shift of [16, 8, 0]) {
        const channel = (steel >> shift) & 255;
        assert.ok(channel >= Math.min((p.steelLo >> shift) & 255, (p.steelHi >> shift) & 255));
        assert.ok(channel <= Math.max((p.steelLo >> shift) & 255, (p.steelHi >> shift) & 255));
      }
    }
  });
});
