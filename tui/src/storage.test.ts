import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, beforeEach, describe, test } from 'node:test';
// Must run before anything that reaches app/src/core (extensionless imports).
import './testHooks.ts';

const core = await import('./core.ts');
const { defaultDataDir, FileStorage, fileNameForKey } = await import('./storage.ts');
const {
  appendSession, completeDrill, createRun, exportSessionsJson, importSessionsJson, loadPreferences, loadSessions,
  PREFERENCES_STORAGE_KEY, savePreferences, SESSIONS_STORAGE_KEY, toRecord, DEFAULT_PREFERENCES,
} = core;
type SessionRecord = import('./core.ts').SessionRecord;

const roots: string[] = [];
let dir = '';

function tempDir(): string {
  const root = mkdtempSync(join(tmpdir(), 'brimmeline-test-'));
  roots.push(root);
  return join(root, 'brimmeline');
}

beforeEach(() => {
  dir = tempDir();
});

after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

/** A measured session exactly as the web app would record it. */
function webSession(id: string, completedAtIso: string, beforeMs = 452, afterMs = 431): SessionRecord {
  const probe = (medianMs: number) => ({
    inputMethod: 'keyboard' as const, totalScored: 12, validCorrect: 11, accuracy: 11 / 12, medianMs, iqrMs: 38, insufficient: false,
  });
  return {
    schemaVersion: 2,
    id,
    startedAtIso: '2026-12-01T08:00:00.000Z',
    completedAtIso,
    routineId: 'find-words',
    inputMethod: 'keyboard',
    earlyExit: false,
    readinessBefore: 2,
    readinessAfter: 4,
    probeBefore: probe(beforeMs),
    probeAfter: probe(afterMs),
    drillSummaries: [
      { drillId: 'reading', durationSec: 121, earlyExit: false, metricLabel: '312 words aloud · ~155 wpm' },
      {
        drillId: 'verbal-fluency', durationSec: 60, earlyExit: false, metricLabel: '17 words',
        mode: 'type', promptId: 'letter-f', promptLabel: 'Words starting with F',
        metrics: { count: 17, wordsPerMin: 17, duplicates: 1, invalidLetter: 0 },
      } as SessionRecord['drillSummaries'][number],
    ],
  };
}

describe('data directory', () => {
  test('prefers $BRIMMELINE_HOME, then $XDG_CONFIG_HOME, then ~/.config', () => {
    assert.equal(defaultDataDir({ BRIMMELINE_HOME: '/x/b', XDG_CONFIG_HOME: '/x/xdg' }, '/home/u'), '/x/b');
    assert.equal(defaultDataDir({ XDG_CONFIG_HOME: '/x/xdg' }, '/home/u'), join('/x/xdg', 'brimmeline'));
    assert.equal(defaultDataDir({}, '/home/u'), join('/home/u', '.config', 'brimmeline'));
  });

  test('maps the web app storage keys onto readable file names', () => {
    assert.equal(fileNameForKey(SESSIONS_STORAGE_KEY), 'sessions.json');
    assert.equal(fileNameForKey(PREFERENCES_STORAGE_KEY), 'preferences.json');
    assert.equal(fileNameForKey('brimmeline.readingQueue.v1'), 'brimmeline.readingQueue.v1.json');
    assert.equal(fileNameForKey('../../etc/passwd'), '.._.._etc_passwd.json');
  });
});

describe('FileStorage', () => {
  test('implements StorageLike with private, atomic writes', () => {
    const storage = new FileStorage(dir);
    assert.equal(storage.getItem('missing'), null);
    storage.setItem('dialled.sessions', '{"a":1}');
    assert.equal(storage.getItem('dialled.sessions')?.trim(), '{"a":1}');
    storage.setItem('dialled.sessions', '{"a":2}');
    assert.equal(JSON.parse(storage.getItem('dialled.sessions')!).a, 2);
    assert.deepEqual(readdirSync(dir), ['sessions.json'], 'no temp files left behind');
    assert.equal(statSync(join(dir, 'sessions.json')).mode & 0o777, 0o600);
    assert.equal(statSync(dir).mode & 0o777, 0o700);
    storage.removeItem('dialled.sessions');
    assert.equal(storage.getItem('dialled.sessions'), null);
  });
});

describe('v2 SessionRecord persistence (web-app compatible)', () => {
  test('a run built by the shared session runner round-trips through sessions.json', () => {
    const storage = new FileStorage(dir);
    let run = createRun(['velocity-rush', 'running-count'], false, { nowIso: () => '2026-12-21T09:00:00.000Z', nextId: () => 'tui-1' }, 3);
    run = completeDrill(run, {
      drillId: 'velocity-rush', durationSec: 90, earlyExit: false, metricLabel: '12 solved · 92%',
      metrics: { solved: 12, accuracy: 0.92, bestStreak: 8 },
    });
    run = completeDrill(run, {
      drillId: 'running-count', durationSec: 75, earlyExit: false, metricLabel: 'Level 4 · 80%',
      metrics: { peakLevel: 4, accuracy: 0.8 },
    });
    const record = toRecord(run, 4, 'keyboard', { nowIso: () => '2026-12-21T09:02:05.000Z' });
    appendSession(storage, record);

    const onDisk = JSON.parse(readFileSync(join(dir, 'sessions.json'), 'utf8'));
    assert.equal(onDisk.schemaVersion, 2);
    assert.deepEqual(onDisk.sessions, [record]);
    assert.deepEqual(Object.keys(onDisk.sessions[0]), [
      'schemaVersion', 'id', 'startedAtIso', 'completedAtIso', 'routineId', 'inputMethod', 'earlyExit',
      'readinessBefore', 'readinessAfter', 'probeBefore', 'probeAfter', 'drillSummaries',
    ]);
    // The file is byte-for-byte the web app's export format.
    assert.equal(readFileSync(join(dir, 'sessions.json'), 'utf8'), exportSessionsJson(storage) + '\n');
    assert.deepEqual(loadSessions(new FileStorage(dir)), [record]);
  });

  test('sessions.json is directly importable by the web app, and vice versa', () => {
    const storage = new FileStorage(dir);
    const a = webSession('web-a', '2026-12-01T08:04:00.000Z');
    appendSession(storage, a);
    // Web → TUI: the browser's backup imports here (merge by id; last record wins).
    const browserBackup = JSON.stringify({ schemaVersion: 2, sessions: [webSession('web-b', '2026-12-02T08:04:00.000Z'), a] }, null, 2);
    const merged = importSessionsJson(storage, browserBackup);
    assert.deepEqual(merged.map((s) => s.id), ['web-a', 'web-b']);
    // TUI → web: the file on disk parses with the web app's own importer.
    const parsed = importSessionsJson(readFileSync(join(dir, 'sessions.json'), 'utf8'));
    assert.deepEqual(parsed, merged);
  });

  test('a browser backup dropped in place is read as-is, including legacy verbal-fluency metrics', () => {
    const legacy = webSession('legacy', '2026-11-30T08:00:00.000Z');
    const fluency = legacy.drillSummaries[1] as unknown as Record<string, unknown>;
    // Earlier v2 builds stored prompt info inside metrics; the core normalizer lifts it out.
    const { mode, promptId, promptLabel, ...rest } = fluency;
    legacy.drillSummaries[1] = { ...rest, metrics: { ...(rest.metrics as object), mode, promptId, promptLabel } } as never;
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'sessions.json'), JSON.stringify({ schemaVersion: 2, sessions: [legacy] }));
    const [session] = loadSessions(new FileStorage(dir));
    assert.equal((session.drillSummaries[1] as unknown as { promptId: string }).promptId, 'letter-f');
    assert.deepEqual(session.drillSummaries[1].metrics, { count: 17, wordsPerMin: 17, duplicates: 1, invalidLetter: 0 });
  });

  test('invalid records are rejected before anything is written', () => {
    const storage = new FileStorage(dir);
    appendSession(storage, webSession('ok', '2026-12-03T08:00:00.000Z'));
    const before = readFileSync(join(dir, 'sessions.json'), 'utf8');
    const bad = { ...webSession('bad', '2026-12-03T09:00:00.000Z'), readinessAfter: 9 } as SessionRecord;
    assert.throws(() => appendSession(storage, bad), TypeError);
    assert.throws(() => importSessionsJson(storage, JSON.stringify({ schemaVersion: 2, sessions: [bad] })), TypeError);
    assert.equal(readFileSync(join(dir, 'sessions.json'), 'utf8'), before);
  });

  test('a corrupt sessions.json reads as empty history instead of crashing', () => {
    new FileStorage(dir).setItem(SESSIONS_STORAGE_KEY, '{not json');
    assert.deepEqual(loadSessions(new FileStorage(dir)), []);
  });

  test('preferences persist through the shared normalizer', () => {
    const storage = new FileStorage(dir);
    assert.equal(loadPreferences(storage).theme, DEFAULT_PREFERENCES.theme);
    savePreferences(storage, { ...loadPreferences(storage), theme: 'light', defaultWpm: 9_999, measureBeforeAfter: true });
    const prefs = loadPreferences(new FileStorage(dir));
    assert.equal(prefs.theme, 'light');
    assert.equal(prefs.defaultWpm, 280, 'clamped by core');
    assert.equal(prefs.measureBeforeAfter, true);
    assert.ok(readdirSync(dir).includes('preferences.json'));
  });
});
