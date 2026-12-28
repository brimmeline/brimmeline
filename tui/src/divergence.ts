import { readFileSync } from 'node:fs';
import { parseDivergenceTable, type DivergenceTable } from './core.ts';

let cached: DivergenceTable | null | undefined;

export function getDivergenceTable(): DivergenceTable | null {
  if (cached !== undefined) return cached;
  for (const url of [
    new URL('./glove-dat.bin', import.meta.url),
    new URL('../data/glove-dat.bin', import.meta.url),
  ]) {
    try {
      return cached = parseDivergenceTable(readFileSync(url));
    } catch {
      // Missing or corrupt data leaves the drill playable with basic link checks.
    }
  }
  return cached = null;
}
