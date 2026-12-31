import {
  isFresherSession, isSavedSequence, isSessionRecord, MAX_SAVED_SEQUENCES, MAX_SEQUENCE_TOMBSTONES, mergeSavedSequences,
} from './storage';
import { isIsoDay } from './isoDay';
import type { LicenseState, ProbeSummary, SavedSequence, SessionRecord } from './types';

export const MAX_SYNC_SESSIONS = 500;
export const MAX_SYNC_BYTES = 512 * 1024;
const MAX_SYNC_SEQUENCES = MAX_SAVED_SEQUENCES + MAX_SEQUENCE_TOMBSTONES;

const SESSION_FIELDS = ['schemaVersion', 'id', 'startedAtIso', 'completedAtIso', 'updatedAtIso', 'routineId', 'inputMethod', 'surface',
  'earlyExit', 'readinessBefore', 'readinessAfter', 'probeBefore', 'probeAfter', 'drillSummaries'];
const PROBE_FIELDS = ['inputMethod', 'totalScored', 'validCorrect', 'accuracy', 'medianMs', 'iqrMs', 'insufficient'];
const DRILL_FIELDS = ['drillId', 'tier', 'durationSec', 'earlyExit', 'metricLabel', 'metrics'];
const FLUENCY_FIELDS = [...DRILL_FIELDS, 'mode', 'promptId', 'promptLabel'];
const SEQUENCE_FIELDS = ['id', 'name', 'drills', 'updatedAtIso', 'deletedAtIso'];
const VAULT_FIELDS = ['sessions', 'savedSequences'];

export function canSyncLicense(
  license: LicenseState,
): license is LicenseState & { key: string; activationId: string } {
  return Boolean(license.unlocked && license.key?.trim() && license.activationId?.trim());
}

function hasOnlyFields(value: object, fields: readonly string[]): boolean {
  return Object.keys(value).every((field) => fields.includes(field));
}

function isSyncTimestamp(value: string): boolean {
  return isIsoDay(value.slice(0, 10))
    && /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value);
}

function isSyncSession(value: unknown): value is SessionRecord {
  return isSessionRecord(value)
    && hasOnlyFields(value, SESSION_FIELDS)
    && isSyncTimestamp(value.startedAtIso)
    && isSyncTimestamp(value.completedAtIso)
    && (value.updatedAtIso === undefined || isSyncTimestamp(value.updatedAtIso))
    && [value.probeBefore, value.probeAfter].every((probe) => probe === null || hasOnlyFields(probe, PROBE_FIELDS))
    && value.drillSummaries.every((drill) => {
      if (hasOnlyFields(drill, DRILL_FIELDS)) return true;
      if (drill.drillId !== 'verbal-fluency' || !hasOnlyFields(drill, FLUENCY_FIELDS)) return false;
      const { mode, promptId, promptLabel } = drill as typeof drill & Record<string, unknown>;
      return (mode === 'aloud' || mode === 'type') && typeof promptId === 'string' && typeof promptLabel === 'string';
    });
}

function sanitizeProbe(probe: ProbeSummary | null): ProbeSummary | null {
  if (!probe) return null;
  return {
    inputMethod: probe.inputMethod,
    totalScored: probe.totalScored,
    validCorrect: probe.validCorrect,
    accuracy: probe.accuracy,
    medianMs: probe.medianMs,
    iqrMs: probe.iqrMs,
    insufficient: probe.insufficient,
  };
}

/** Strip unknown fields from a local session record so legacy extras can never reject an entire sync push. */
export function sanitizeSyncSession(session: SessionRecord): SessionRecord | null {
  const clean: SessionRecord = {
    schemaVersion: 2,
    id: session.id,
    startedAtIso: session.startedAtIso,
    completedAtIso: session.completedAtIso,
    ...(session.updatedAtIso !== undefined ? { updatedAtIso: session.updatedAtIso } : {}),
    routineId: session.routineId,
    inputMethod: session.inputMethod,
    ...(session.surface !== undefined ? { surface: session.surface } : {}),
    earlyExit: session.earlyExit,
    readinessBefore: session.readinessBefore,
    readinessAfter: session.readinessAfter,
    probeBefore: sanitizeProbe(session.probeBefore),
    probeAfter: sanitizeProbe(session.probeAfter),
    drillSummaries: session.drillSummaries.map((drill) => {
      const base = {
        drillId: drill.drillId,
        ...(drill.tier !== undefined ? { tier: drill.tier } : {}),
        durationSec: drill.durationSec,
        earlyExit: drill.earlyExit,
        metricLabel: drill.metricLabel,
        ...(drill.metrics !== undefined ? { metrics: drill.metrics } : {}),
      };
      if (drill.drillId === 'verbal-fluency') {
        const extra = drill as typeof drill & Record<string, unknown>;
        if ((extra.mode === 'aloud' || extra.mode === 'type') && typeof extra.promptId === 'string' && typeof extra.promptLabel === 'string') {
          return { ...base, mode: extra.mode, promptId: extra.promptId, promptLabel: extra.promptLabel };
        }
      }
      return base;
    }),
  };
  return isSyncSession(clean) ? clean : null;
}

export function validateSyncPayload(value: unknown): value is SessionRecord[] {
  if (!Array.isArray(value) || value.length > MAX_SYNC_SESSIONS) return false;
  for (const session of value) {
    if (!isSyncSession(session)) return false;
  }
  return new TextEncoder().encode(JSON.stringify(value)).byteLength <= MAX_SYNC_BYTES;
}

export function validateSyncedSequences(value: unknown): value is SavedSequence[] {
  if (!Array.isArray(value) || value.length > MAX_SYNC_SEQUENCES) return false;
  for (const seq of value) {
    if (
      !isSavedSequence(seq)
      || !hasOnlyFields(seq, SEQUENCE_FIELDS)
      || !isSyncTimestamp(seq.updatedAtIso)
      || (seq.deletedAtIso !== undefined && !isSyncTimestamp(seq.deletedAtIso))
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Sanitize and window sessions + sequences to guarantee the payload fits within
 * MAX_SYNC_SESSIONS and MAX_SYNC_BYTES (dropping oldest synced sessions first if needed,
 * never blocking sequence sync or deleting older local records).
 */
export function prepareSyncPayload(
  sessions: readonly SessionRecord[],
  savedSequences: readonly SavedSequence[] = [],
): { sessions: SessionRecord[]; savedSequences: SavedSequence[]; serialized: string; trimmed: number; skipped: number } {
  const cleanSequences = savedSequences.filter((seq) => (
    isSavedSequence(seq) && isSyncTimestamp(seq.updatedAtIso)
    && (seq.deletedAtIso === undefined || isSyncTimestamp(seq.deletedAtIso))
  )).map((seq) => ({
    id: seq.id,
    name: seq.name,
    drills: [...seq.drills],
    updatedAtIso: seq.updatedAtIso,
    ...(seq.deletedAtIso ? { deletedAtIso: seq.deletedAtIso } : {}),
  })).slice(0, MAX_SYNC_SEQUENCES);

  const sanitized: SessionRecord[] = [];
  let skipped = 0;
  for (const s of sessions) {
    const clean = sanitizeSyncSession(s);
    if (clean) sanitized.push(clean);
    else skipped++;
  }

  // Keep newest sessions if count exceeds MAX_SYNC_SESSIONS while preserving original order for smaller histories.
  let trimmed = 0;
  let kept = sanitized;
  if (kept.length > MAX_SYNC_SESSIONS) {
    const sorted = [...kept].sort((a, b) => Date.parse(a.completedAtIso) - Date.parse(b.completedAtIso));
    trimmed += sorted.length - MAX_SYNC_SESSIONS;
    kept = sorted.slice(-MAX_SYNC_SESSIONS);
  }

  const enc = new TextEncoder();
  const serialize = (list: readonly SessionRecord[]) =>
    JSON.stringify(cleanSequences.length > 0 ? { sessions: list, savedSequences: cleanSequences } : list);

  let serialized = serialize(kept);
  if (enc.encode(serialized).byteLength > MAX_SYNC_BYTES) {
    // Sort oldest-first and drop oldest sessions until within MAX_SYNC_BYTES.
    const sorted = [...kept].sort((a, b) => Date.parse(a.completedAtIso) - Date.parse(b.completedAtIso));
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      const candidate = serialize(sorted.slice(mid));
      if (enc.encode(candidate).byteLength <= MAX_SYNC_BYTES) hi = mid;
      else lo = mid + 1;
    }
    trimmed += lo;
    kept = sorted.slice(lo);
    serialized = serialize(kept);
  }

  return { sessions: kept, savedSequences: cleanSequences, serialized, trimmed, skipped };
}

export function parseSyncVault(value: unknown): { sessions: SessionRecord[]; savedSequences: SavedSequence[] } | null {
  if (Array.isArray(value)) {
    return validateSyncPayload(value) ? { sessions: value, savedSequences: [] } : null;
  }
  if (!value || typeof value !== 'object' || !hasOnlyFields(value, VAULT_FIELDS)) return null;
  const { sessions, savedSequences = [] } = value as Record<string, unknown>;
  if (!validateSyncPayload(sessions) || !validateSyncedSequences(savedSequences)) return null;
  if (new TextEncoder().encode(JSON.stringify({ sessions, savedSequences })).byteLength > MAX_SYNC_BYTES) return null;
  return { sessions, savedSequences };
}

export function serializeSyncVault(
  sessions: readonly SessionRecord[],
  savedSequences: readonly SavedSequence[] = [],
): string | null {
  const payload = savedSequences.length > 0 ? { sessions, savedSequences } : sessions;
  const encoded = JSON.stringify(payload);
  return new TextEncoder().encode(encoded).byteLength <= MAX_SYNC_BYTES ? encoded : null;
}

export function mergeSyncedSessions(
  server: readonly SessionRecord[], incoming: readonly SessionRecord[],
): SessionRecord[] {
  const byId = new Map<string, SessionRecord>();
  for (const session of [...server, ...incoming]) {
    const current = byId.get(session.id);
    if (!current || isFresherSession(session, current)) {
      byId.set(session.id, session);
    }
  }
  return [...byId.values()];
}

export function mergeSyncedSequences(
  server: readonly SavedSequence[], incoming: readonly SavedSequence[],
): SavedSequence[] {
  return mergeSavedSequences(server, incoming);
}
