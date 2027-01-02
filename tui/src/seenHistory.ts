/**
 * Persistent CLI non-repeat history stored via FileStorage (`seen.json`).
 * Keeps Association triads, Rhetoric arguments, Synthesis passages, and Diction
 * openings fresh across CLI launches without touching browser localStorage.
 */
import type { StorageLike } from './core.ts';

export const SEEN_HISTORY_KEY = 'brimmeline.seen';

export interface SeenStore {
  association: string[];
  rhetoric: string[];
  synthesis: string[];
  dictionCursor: number;
}

const EMPTY: SeenStore = {
  association: [],
  rhetoric: [],
  synthesis: [],
  dictionCursor: -1,
};

function readStore(storage: StorageLike): SeenStore {
  try {
    const raw = storage.getItem(SEEN_HISTORY_KEY);
    if (!raw) return { ...EMPTY, association: [], rhetoric: [], synthesis: [] };
    const parsed = JSON.parse(raw) as Partial<SeenStore>;
    return {
      association: Array.isArray(parsed.association) ? parsed.association.filter((v): v is string => typeof v === 'string') : [],
      rhetoric: Array.isArray(parsed.rhetoric) ? parsed.rhetoric.filter((v): v is string => typeof v === 'string') : [],
      synthesis: Array.isArray(parsed.synthesis) ? parsed.synthesis.filter((v): v is string => typeof v === 'string') : [],
      dictionCursor: typeof parsed.dictionCursor === 'number' && Number.isInteger(parsed.dictionCursor) ? parsed.dictionCursor : -1,
    };
  } catch {
    return { ...EMPTY, association: [], rhetoric: [], synthesis: [] };
  }
}

function writeStore(storage: StorageLike, store: SeenStore): void {
  try {
    storage.setItem(SEEN_HISTORY_KEY, JSON.stringify(store, null, 2));
  } catch {
    // Read-only config dir must never break a session.
  }
}

export type SeenCategory = 'association' | 'rhetoric' | 'synthesis';

export function loadSeenSet(storage: StorageLike, category: SeenCategory): Set<string> {
  return new Set(readStore(storage)[category]);
}

export function recordSeenIds(
  storage: StorageLike,
  category: SeenCategory,
  ids: readonly string[],
  bankSize: number,
): void {
  if (!ids.length) return;
  const store = readStore(storage);
  const next = new Set(store[category]);
  for (const id of ids) next.add(id);
  // Once an entire bank has been traversed, reset cleanly to just this run's IDs.
  store[category] = bankSize > 0 && next.size >= bankSize ? [...new Set(ids)] : [...next];
  writeStore(storage, store);
}

/** Pick the next unseen Synthesis passage index, rotating cleanly through the bank. */
export function pickUnseenPassageIndex(storage: StorageLike, ids: readonly string[]): number {
  if (!ids.length) return 0;
  const seen = loadSeenSet(storage, 'synthesis');
  const unseen: number[] = [];
  for (let i = 0; i < ids.length; i++) {
    if (!seen.has(ids[i])) unseen.push(i);
  }
  const pool = unseen.length ? unseen : ids.map((_, i) => i);
  return pool[Math.floor(Math.random() * pool.length)];
}

/** Rotate Diction's opening built-in passage on each launch (exempts user --read files). */
export function nextDictionIndex(storage: StorageLike, count: number): number {
  if (count <= 1) return 0;
  const store = readStore(storage);
  const next = (store.dictionCursor + 1) % count;
  store.dictionCursor = next;
  writeStore(storage, store);
  return next;
}
