/**
 * File-backed StorageLike for the shared core storage module.
 *
 * The web app keeps sessions in localStorage under `dialled.sessions` as the
 * exact text of exportSessionsJson(): `{ "schemaVersion": 2, "sessions": [...] }`.
 * Here each storage key becomes one JSON file in ~/.config/brimmeline/, so
 * sessions.json *is* a web-app backup: import it in the browser, or drop a
 * browser backup in place (or use --import) and the TUI reads it as-is.
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { LICENSE_STORAGE_KEY, PREFERENCES_STORAGE_KEY, SESSIONS_STORAGE_KEY, type StorageLike } from '../../app/src/core/storage.ts';

export const KEY_FILES: Readonly<Record<string, string>> = {
  [SESSIONS_STORAGE_KEY]: 'sessions.json',
  [PREFERENCES_STORAGE_KEY]: 'preferences.json',
  [LICENSE_STORAGE_KEY]: 'license.json',
};

/** $BRIMMELINE_HOME, else $XDG_CONFIG_HOME/brimmeline, else ~/.config/brimmeline. */
export function defaultDataDir(env: Record<string, string | undefined> = process.env, home = homedir()): string {
  if (env.BRIMMELINE_HOME) return env.BRIMMELINE_HOME;
  return join(env.XDG_CONFIG_HOME || join(home, '.config'), 'brimmeline');
}

export function fileNameForKey(key: string): string {
  return KEY_FILES[key] ?? `${key.replace(/[^a-z0-9._-]+/giu, '_')}.json`;
}

export class FileStorage implements StorageLike {
  readonly dir: string;

  constructor(dir: string) {
    this.dir = dir;
  }

  pathFor(key: string): string {
    return join(this.dir, fileNameForKey(key));
  }

  getItem(key: string): string | null {
    try {
      return readFileSync(this.pathFor(key), 'utf8');
    } catch (error) {
      if ((error as { code?: string }).code === 'ENOENT') return null;
      throw error;
    }
  }

  /** Atomic write: a sibling temp file renamed over the target, private to the user. */
  setItem(key: string, value: string): void {
    mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    const target = this.pathFor(key);
    const temp = `${target}.${process.pid}.${Date.now().toString(36)}.tmp`;
    try {
      writeFileSync(temp, value.endsWith('\n') ? value : value + '\n', { encoding: 'utf8', mode: 0o600 });
      renameSync(temp, target);
      chmodSync(target, 0o600);
    } catch (error) {
      rmSync(temp, { force: true });
      throw error;
    }
  }

  removeItem(key: string): void {
    rmSync(this.pathFor(key), { force: true });
  }

  has(key: string): boolean {
    return existsSync(this.pathFor(key));
  }
}
