import { isActiveDrillId, isDrillId, ROUTINES } from './catalog';
import { MATH_DIFFICULTIES } from './mentalMath';
import { clampReadingWpm, DEFAULT_READING_WPM } from './reading';
import { isIsoDay } from './isoDay';
import { isDefaultKeybindings, normalizeKeybindings } from './keybindings';
import type {
  AppSurface, AppTheme, DrillSummary, InputMethod, LicenseState, ProbeSummary, RoutineId, SavedSequence, SessionRecord, ThemePreference, UserPreferences,
} from './types';

export const MAX_SAVED_SEQUENCES = 12;
export const MAX_SEQUENCE_NAME_LEN = 40;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export const PREFERENCES_STORAGE_KEY = 'dialled.preferences';
export const SESSIONS_STORAGE_KEY = 'dialled.sessions';
export const LICENSE_STORAGE_KEY = 'brimmeline.license.v1';

const LOCKED_LICENSE: Readonly<LicenseState> = {
  unlocked: false,
  keyMask: null,
  activationId: null,
  activatedAtIso: null,
};

export const DEFAULT_PREFERENCES: Readonly<UserPreferences> = {
  schemaVersion: 1,
  theme: 'system',
  defaultWpm: DEFAULT_READING_WPM,
  autoRamp: false,
  mathMode: 'solve-reveal',
  mathDifficulty: 'standard',
  velocityInputMode: 'reveal',
  measureBeforeAfter: false,
  soundEnabled: false,
  syncEnabled: false,
  telemetryEnabled: false,
  lastRoutineId: null,
  lastExerciseId: null,
  ritualDismissed: false,
  customArticleText: null,
};

export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): AppTheme {
  return preference === 'system' ? (systemPrefersDark ? 'dark' : 'light') : preference;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRoutineId(value: unknown): value is RoutineId {
  return ROUTINES.some(({ id }) => id === value);
}

function isInputMethod(value: unknown): value is InputMethod {
  return value === 'keyboard' || value === 'touch';
}

export function isAppSurface(value: unknown): value is AppSurface {
  return value === 'desktop' || value === 'mobile' || value === 'tui';
}

export function isDrillTier(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 24 && /^[a-z0-9-]+$/.test(value);
}

function isNumberBetween(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function isReadiness(value: unknown): boolean {
  return value === null || (isNumberBetween(value, 1, 5) && Number.isInteger(value));
}

function isProbeSummary(value: unknown): value is ProbeSummary {
  return isRecord(value)
    && isInputMethod(value.inputMethod)
    && isNumberBetween(value.totalScored, 0, 12) && Number.isInteger(value.totalScored)
    && isNumberBetween(value.validCorrect, 0, value.totalScored) && Number.isInteger(value.validCorrect)
    && isNumberBetween(value.accuracy, 0, 1)
    && (value.medianMs === null || isNumberBetween(value.medianMs, 0, Number.MAX_VALUE))
    && (value.iqrMs === null || isNumberBetween(value.iqrMs, 0, Number.MAX_VALUE))
    && typeof value.insufficient === 'boolean';
}

function isDrillSummary(value: unknown): value is DrillSummary {
  return isRecord(value)
    && isDrillId(value.drillId)
    && (value.tier === undefined || isDrillTier(value.tier))
    && isNumberBetween(value.durationSec, 0, Number.MAX_VALUE)
    && typeof value.earlyExit === 'boolean'
    && typeof value.metricLabel === 'string'
    && (value.metrics === undefined || (isRecord(value.metrics)
      && Object.values(value.metrics).every((metric) => typeof metric === 'number' && Number.isFinite(metric))));
}

function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/u.test(value) && Number.isFinite(Date.parse(value));
}

function isLicenseState(value: unknown): value is LicenseState {
  return isRecord(value) && typeof value.unlocked === 'boolean'
    && (value.keyMask === null || typeof value.keyMask === 'string')
    && (value.activationId === null || typeof value.activationId === 'string')
    && (value.activatedAtIso === null || isIsoDate(value.activatedAtIso))
    && (value.key === undefined || value.key === null || typeof value.key === 'string');
}

function licenseFields({ unlocked, keyMask, activationId, activatedAtIso, key }: LicenseState): LicenseState {
  return { unlocked, keyMask, activationId, activatedAtIso, ...(typeof key === 'string' && key ? { key } : {}) };
}

export function loadLicense(storage: StorageLike): LicenseState {
  try {
    const json = storage.getItem(LICENSE_STORAGE_KEY);
    const license: unknown = json === null ? null : JSON.parse(json);
    return isLicenseState(license) ? licenseFields(license) : { ...LOCKED_LICENSE };
  } catch {
    return { ...LOCKED_LICENSE };
  }
}

export function saveLicense(storage: StorageLike, license: LicenseState): void {
  if (!isLicenseState(license)) throw new TypeError('Invalid license state.');
  storage.setItem(LICENSE_STORAGE_KEY, JSON.stringify(licenseFields(license)));
}

export function clearLicense(storage: StorageLike): void {
  if (storage.removeItem) storage.removeItem(LICENSE_STORAGE_KEY);
  else saveLicense(storage, LOCKED_LICENSE);
}

export function isSessionRecord(value: unknown): value is SessionRecord {
  return isRecord(value)
    && value.schemaVersion === 2
    && typeof value.id === 'string' && value.id.trim().length > 0
    && isIsoDate(value.startedAtIso)
    && isIsoDate(value.completedAtIso)
    && (value.routineId === null || isRoutineId(value.routineId))
    && isInputMethod(value.inputMethod)
    && (value.surface === undefined || isAppSurface(value.surface))
    && typeof value.earlyExit === 'boolean'
    && isReadiness(value.readinessBefore)
    && isReadiness(value.readinessAfter)
    && (value.probeBefore === null || isProbeSummary(value.probeBefore))
    && (value.probeAfter === null || isProbeSummary(value.probeAfter))
    && Array.isArray(value.drillSummaries) && value.drillSummaries.every(isDrillSummary);
}

function normalizeDrillSummary(value: unknown): unknown {
  if (!isRecord(value) || value.drillId !== 'verbal-fluency' || !isRecord(value.metrics)) return value;
  // Earlier v2 summaries stored prompt information alongside the numeric scores.
  const { mode, promptId, promptLabel, ...metrics } = value.metrics;
  return (mode === 'aloud' || mode === 'type') && typeof promptId === 'string' && typeof promptLabel === 'string'
    ? { ...value, mode, promptId, promptLabel, metrics }
    : value;
}

function normalizeSession(value: unknown): SessionRecord | null {
  if (isRecord(value) && value.schemaVersion === 1) {
    if (!isRoutineId(value.routineId) || !Array.isArray(value.drillSummaries)) return null;
    // Older sessions can also contain the retired opening-line cue and its drill.
    const { openingLine, drillSummaries, ...session } = value;
    value = {
      ...session,
      schemaVersion: 2,
      drillSummaries: drillSummaries.filter((summary: unknown) => (
        !isRecord(summary) || summary.drillId !== 'articulation'
      )),
    };
  }
  if (isRecord(value) && Array.isArray(value.drillSummaries)) {
    value = { ...value, drillSummaries: value.drillSummaries.map(normalizeDrillSummary) };
  }
  return isSessionRecord(value) ? value : null;
}

export function isSavedSequence(value: unknown): value is SavedSequence {
  return isRecord(value)
    && typeof value.id === 'string' && value.id.trim().length > 0 && value.id.length <= 64
    && typeof value.name === 'string' && value.name.trim().length > 0 && value.name.trim().length <= MAX_SEQUENCE_NAME_LEN
    && Array.isArray(value.drills) && value.drills.length >= 1 && value.drills.length <= 12
    && value.drills.every(isActiveDrillId)
    && isIsoDate(value.updatedAtIso);
}

export function normalizeSavedSequences(value: unknown): SavedSequence[] {
  if (!Array.isArray(value)) return [];
  const byId = new Map<string, SavedSequence>();
  for (const item of value) {
    if (!isRecord(item)) continue;
    const id = typeof item.id === 'string' ? item.id.trim().slice(0, 64) : '';
    const name = typeof item.name === 'string' ? item.name.trim().replace(/\s+/g, ' ').slice(0, MAX_SEQUENCE_NAME_LEN) : '';
    const drills = Array.isArray(item.drills) ? item.drills.filter(isActiveDrillId).slice(0, 12) : [];
    const updatedAtIso = isIsoDate(item.updatedAtIso) ? item.updatedAtIso : '';
    if (!id || !name || drills.length === 0 || !updatedAtIso) continue;
    byId.set(id, { id, name, drills, updatedAtIso });
    if (byId.size >= MAX_SAVED_SEQUENCES) break;
  }
  return [...byId.values()];
}

export function mergeSavedSequences(
  server: readonly SavedSequence[],
  incoming: readonly SavedSequence[],
): SavedSequence[] {
  const byId = new Map<string, SavedSequence>();
  for (const seq of [...server, ...incoming]) {
    const current = byId.get(seq.id);
    if (!current || Date.parse(seq.updatedAtIso) >= Date.parse(current.updatedAtIso)) {
      byId.set(seq.id, seq);
    }
  }
  return [...byId.values()]
    .sort((a, b) => Date.parse(b.updatedAtIso) - Date.parse(a.updatedAtIso))
    .slice(0, MAX_SAVED_SEQUENCES);
}

function normalizePreferences(value: unknown): UserPreferences {
  const defaults = DEFAULT_PREFERENCES;
  if (!isRecord(value) || value.schemaVersion !== 1) return { ...defaults };
  const savedPlan: unknown[] = Array.isArray(value.lastCustomDrills) ? Array.from(value.lastCustomDrills) : [];
  const activePlan = savedPlan.every(isDrillId) ? savedPlan.filter(isActiveDrillId) : [];
  const savedSequences = normalizeSavedSequences(value.savedSequences);
  const keybindings = value.keybindings !== undefined ? normalizeKeybindings(value.keybindings) : null;
  return {
    schemaVersion: 1,
    theme: value.theme === 'dark' || value.theme === 'light' ? value.theme : defaults.theme,
    defaultWpm: typeof value.defaultWpm === 'number' ? clampReadingWpm(value.defaultWpm) : defaults.defaultWpm,
    autoRamp: typeof value.autoRamp === 'boolean' ? value.autoRamp : defaults.autoRamp,
    mathMode: value.mathMode === 'exact' ? 'exact' : defaults.mathMode,
    mathDifficulty: MATH_DIFFICULTIES.find(({ id }) => id === value.mathDifficulty)?.id ?? defaults.mathDifficulty,
    velocityInputMode: value.velocityInputMode === 'direct' ? 'direct' : defaults.velocityInputMode,
    measureBeforeAfter: typeof value.measureBeforeAfter === 'boolean' ? value.measureBeforeAfter : defaults.measureBeforeAfter,
    soundEnabled: typeof value.soundEnabled === 'boolean' ? value.soundEnabled : defaults.soundEnabled,
    syncEnabled: value.syncEnabled === true,
    telemetryEnabled: typeof value.telemetryEnabled === 'boolean' ? value.telemetryEnabled : defaults.telemetryEnabled,
    ...(value.telemetryFirstDay === null || isIsoDay(value.telemetryFirstDay)
      ? { telemetryFirstDay: value.telemetryFirstDay }
      : {}),
    lastRoutineId: isRoutineId(value.lastRoutineId) ? value.lastRoutineId : defaults.lastRoutineId,
    lastExerciseId: isActiveDrillId(value.lastExerciseId) ? value.lastExerciseId : defaults.lastExerciseId,
    ...(activePlan.length ? { lastCustomDrills: activePlan } : {}),
    ...(savedSequences.length ? { savedSequences } : {}),
    ritualDismissed: typeof value.ritualDismissed === 'boolean' ? value.ritualDismissed : defaults.ritualDismissed,
    customArticleText: typeof value.customArticleText === 'string' ? value.customArticleText : defaults.customArticleText,
    ...(typeof value.customArticleText === 'string' && typeof value.customArticleTitle === 'string' && value.customArticleTitle.trim()
      ? { customArticleTitle: value.customArticleTitle.trim().slice(0, 160) }
      : {}),
    ...(keybindings && !isDefaultKeybindings(keybindings) ? { keybindings } : {}),
  };
}

export function loadPreferences(storage: StorageLike): UserPreferences {
  try {
    const json = storage.getItem(PREFERENCES_STORAGE_KEY);
    const stored: unknown = json === null ? null : JSON.parse(json);
    const preferences = normalizePreferences(stored);
    // Earlier saves could contain telemetryEnabled: true without an opt-in.
    return isRecord(stored) && stored.telemetryOptIn === true
      ? preferences
      : { ...preferences, telemetryEnabled: false };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(storage: StorageLike, preferences: UserPreferences): void {
  const normalized = normalizePreferences(preferences);
  storage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify({
    ...normalized,
    telemetryOptIn: normalized.telemetryEnabled,
  }));
}

function decodeSessionArray(json: string): unknown[] {
  const value: unknown = JSON.parse(json);
  if (Array.isArray(value)) return value;
  if (isRecord(value) && (value.schemaVersion === 1 || value.schemaVersion === 2) && Array.isArray(value.sessions)) {
    return value.sessions;
  }
  throw new TypeError('Unsupported session data format or schema version.');
}

function readSessions(storage: StorageLike): SessionRecord[] {
  const json = storage.getItem(SESSIONS_STORAGE_KEY);
  if (json === null) return [];
  return mergeSessions(decodeSessionArray(json).map(normalizeSession).filter((session) => session !== null));
}

function mergeSessions(sessions: readonly SessionRecord[]): SessionRecord[] {
  const byId = new Map(sessions.map((session) => [session.id, session]));
  return [...byId.values()];
}

export function loadSessions(storage: StorageLike): SessionRecord[] {
  try {
    return readSessions(storage);
  } catch {
    return [];
  }
}

export function appendSession(storage: StorageLike, session: SessionRecord): SessionRecord[] {
  const record = normalizeSession(session);
  if (!record) throw new TypeError('Invalid session record.');
  const sessions = mergeSessions([...readSessions(storage), record]);
  storage.setItem(SESSIONS_STORAGE_KEY, exportSessionsJson(sessions));
  return sessions;
}

export function exportSessionsJson(source: StorageLike | readonly SessionRecord[]): string {
  const sessions = 'getItem' in source ? readSessions(source) : source.map(normalizeSession);
  if (sessions.some((session) => session === null)) throw new TypeError('Invalid session record.');
  return JSON.stringify({ schemaVersion: 2, sessions }, null, 2);
}

/** Parse a backup, or merge it into storage by session ID. Invalid backups throw before any write. */
export function importSessionsJson(json: string): SessionRecord[];
export function importSessionsJson(storage: StorageLike, json: string): SessionRecord[];
export function importSessionsJson(source: StorageLike | string, json?: string): SessionRecord[] {
  const parsed = decodeSessionArray(typeof source === 'string' ? source : json!).map(normalizeSession);
  if (!parsed.every((session) => session !== null)) throw new TypeError('Invalid session record in backup.');

  if (typeof source === 'string') return mergeSessions(parsed);
  const sessions = mergeSessions([...readSessions(source), ...parsed]);
  source.setItem(SESSIONS_STORAGE_KEY, exportSessionsJson(sessions));
  return sessions;
}
