import { hostname } from 'node:os';
import {
  canSyncLicense, isSavedSequence, isSessionRecord, loadLicense, loadPreferences, loadSessions,
  mergeSavedSequences, mergeSyncedSessions, prepareSyncPayload, saveLicense, savePreferences, saveSessions,
  type LicenseState, type StorageLike,
} from './core.ts';

export { canSyncLicense };

export interface SyncOptions {
  fetchImpl?: typeof fetch;
}

type Failure = { ok: false; error: string };
const failure = (error: string): Failure => ({ ok: false, error });
const locked = failure('Activate a license first.');

export function sessionCount(count: number, local = false): string {
  return `${count} ${local ? 'local ' : ''}${count === 1 ? 'session' : 'sessions'}`;
}

export function maskedKey({ keyMask, key }: LicenseState): string {
  return keyMask && key && !keyMask.includes(key) && !/\p{Cc}/u.test(keyMask) ? keyMask : '••••';
}

type Reply = Failure | { ok: true; data: Record<string, unknown> };

async function post(path: string, body: object, { fetchImpl = fetch }: SyncOptions): Promise<Reply> {
  const invalid = failure('Invalid BRIMMELINE_SYNC_URL.');
  const url = URL.parse(process.env.BRIMMELINE_SYNC_URL ?? 'https://brimmeline.com');
  if (!url || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return invalid;
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) {
    return invalid;
  }
  try {
    const response = await fetchImpl(url.origin + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      redirect: 'error', signal: AbortSignal.timeout(15000),
    });
    // Server errors and thrown messages may contain the submitted key.
    if (!response.ok) return failure(`Request failed (HTTP ${response.status}).`);
    const data = await response.json() as Record<string, unknown>;
    return data?.ok === true ? { ok: true, data } : failure('Request rejected.');
  } catch {
    return failure('Request failed. Check your connection and retry.');
  }
}

export async function syncNow(storage: StorageLike, opts: SyncOptions = {}) {
  const license = loadLicense(storage);
  if (!canSyncLicense(license)) return locked;
  const { key, activationId } = license;
  const localPrefs = loadPreferences(storage);
  const prepared = prepareSyncPayload(loadSessions(storage), localPrefs.savedSequences ?? []);
  const result = await post('/api/sync', {
    action: 'push', key, activationId, sessions: prepared.sessions,
    ...(prepared.savedSequences.length ? { savedSequences: prepared.savedSequences } : {}),
  }, opts);
  if (!result.ok) return result;
  const { sessions, savedSequences, revision, updatedAt } = result.data;
  if (!Array.isArray(sessions) || !sessions.every(isSessionRecord)) return failure('Invalid sync response.');
  const current = loadLicense(storage);
  if (!canSyncLicense(current) || current.activationId !== activationId || current.key !== key) {
    return failure('License changed during sync.');
  }
  try {
    // Merge against the latest disk state using freshness-aware conflict resolution.
    const latestLocal = loadSessions(storage);
    const before = latestLocal.length;
    const merged = mergeSyncedSessions(latestLocal, sessions);
    const total = saveSessions(storage, merged).length;
    if (Array.isArray(savedSequences) && savedSequences.every(isSavedSequence)) {
      const latestPrefs = loadPreferences(storage);
      savePreferences(storage, {
        ...latestPrefs,
        savedSequences: mergeSavedSequences(savedSequences, latestPrefs.savedSequences ?? []),
      });
    }
    return { ok: true as const, total, added: total - before, revision, updatedAt };
  } catch {
    return failure('Could not merge sessions. Check local storage.');
  }
}

export async function activateLicense(storage: StorageLike, key: string, label = `Brimmeline CLI (${hostname()})`, opts: SyncOptions = {}) {
  key = key.trim();
  if (!key) return failure('Enter a license key.');
  if (canSyncLicense(loadLicense(storage))) return failure('Deactivate the current license first.');
  const result = await post('/api/license/activate', { key, label }, opts);
  if (!result.ok) return result;
  const { unlocked, activationId, keyMask, activatedAtIso } = result.data;
  if (unlocked !== true || typeof activationId !== 'string' || !activationId.trim()
    || typeof keyMask !== 'string' || typeof activatedAtIso !== 'string') return failure('Invalid activation response.');
  const license = { unlocked, key, activationId, keyMask, activatedAtIso };
  license.keyMask = maskedKey(license);
  try {
    saveLicense(storage, license);
    savePreferences(storage, { ...loadPreferences(storage), syncEnabled: true });
  } catch {
    return failure('Activated remotely. Check local license storage.');
  }
  // Activation remains valid even when the initial push fails.
  return { ok: true as const, keyMask: license.keyMask, sync: await syncNow(storage, opts) };
}

export async function deactivateLicense(storage: StorageLike, opts: SyncOptions = {}) {
  const license = loadLicense(storage);
  if (!canSyncLicense(license)) return locked;
  const { key, activationId } = license;
  const result = await post('/api/license/deactivate', { key, activationId }, opts);
  if (!result.ok) return result;
  try {
    saveLicense(storage, { unlocked: false, key: null, keyMask: null, activationId: null, activatedAtIso: null });
    savePreferences(storage, { ...loadPreferences(storage), syncEnabled: false });
    return { ok: true as const };
  } catch {
    return failure('Slot released. Check local license storage.');
  }
}
