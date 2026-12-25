import type { Rng } from './types';

const UINT32_RANGE = 2 ** 32;

export function createDrillSeed(rng: Rng = Math.random): number {
  return Math.floor(rng() * UINT32_RANGE);
}

/** Keep the random stream in state so replaying a transition from a snapshot is deterministic. */
export function drawDrillRandom(seed: number, rng?: Rng): { seed: number; draw: number } {
  const nextSeed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0;
  return { seed: nextSeed, draw: rng ? rng() : nextSeed / UINT32_RANGE };
}
