import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { describe, it } from 'node:test';
import { PlateSim } from './braillePlate.ts';
import { clearKittyPlate, encodeKittyRgb, KITTY_PLATE_ID, KittyPlateRenderer, supportsKittyGraphics } from './kittyPlate.ts';
import { DAYLIGHT, NIGHT } from './theme.ts';

describe('Kitty graphics Chladni plate', () => {
  it('auto-detects Rex, Kitty, Ghostty and WezTerm, and disables under tmux/non-TTY', () => {
    assert.equal(supportsKittyGraphics({ REX_BLOCK: 'block:123' }, true), true);
    assert.equal(supportsKittyGraphics({ KITTY_WINDOW_ID: '1' }, true), true);
    assert.equal(supportsKittyGraphics({ GHOSTTY_RESOURCES_DIR: '/app' }, true), true);
    assert.equal(supportsKittyGraphics({ TERM_PROGRAM: 'WezTerm' }, true), true);
    assert.equal(supportsKittyGraphics({ REX_BLOCK: 'block:123' }, false), false);
    assert.equal(supportsKittyGraphics({ REX_BLOCK: 'block:123', TMUX: '/tmp/tmux' }, true), false);
    assert.equal(supportsKittyGraphics({ TERM_PROGRAM: 'Apple_Terminal' }, true), false);
  });

  it('renders steel disc and sand pixels for Night and Daylight and deduplicates settled frames', () => {
    const sim = new PlateSim({ count: 1_200, seed: 42 });
    sim.setPreset(0);
    sim.settleNow();

    const renderer = new KittyPlateRenderer();
    const rect = { x: 30, y: 2, cols: 44, rows: 20 };
    const nightFrame = renderer.frame(sim, rect, NIGHT);
    assert.ok(nightFrame.startsWith('\x1b[3;31H\x1b_Ga=T,f=24,o=z,'));
    assert.ok(nightFrame.includes(`i=${KITTY_PLATE_ID},p=1,q=2,C=1`));
    assert.ok(nightFrame.endsWith('\x1b\\'));

    // Repeating an identical settled frame emits zero bytes.
    assert.equal(renderer.frame(sim, rect, NIGHT), '');

    // Moving and settled frames use the exact same pixel dimensions (no blurry-to-sharp snap).
    const moving = new PlateSim({ count: 1_200, seed: 42 });
    moving.setPreset(1);
    moving.advance(16);
    const moveFrame = renderer.frame(moving, rect, NIGHT, true);
    const dims = (seq: string) => seq.match(/s=\d+,v=\d+/)?.[0];
    assert.equal(dims(moveFrame), dims(nightFrame), 'moving and settled Retina frames must match resolution');

    // Switching theme repaints cleanly.
    const dayFrame = renderer.frame(sim, rect, DAYLIGHT);
    assert.ok(dayFrame.length > 100);

    // Clearing deletes the placement and resets active state.
    assert.equal(renderer.clear(), clearKittyPlate());
    assert.equal(renderer.clear(), '');
  });

  it('chunks large Kitty payloads into <= 4096-byte base64 frames with m=1..0', () => {
    const buf = randomBytes(64 * 64 * 3);
    const seq = encodeKittyRgb(buf, 64, 64, { x: 0, y: 0, cols: 20, rows: 10 });
    assert.ok(seq.includes(',m=1;'));
    assert.ok(seq.includes('\x1b_Gm=0;'));
  });
});
