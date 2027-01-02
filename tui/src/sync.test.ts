import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { test, type TestContext } from 'node:test';
import { setImmediate as tick } from 'node:timers/promises';
import './testHooks.ts';

const { App } = await import('./app.ts');
const { Canvas, canvasToString } = await import('./ansi.ts');
const { FileStorage } = await import('./storage.ts');
const { parseKeys } = await import('./input.ts');
const { activateLicense, canSyncLicense, deactivateLicense, syncNow } = await import('./sync.ts');
const { appendSession, loadLicense, loadPreferences, loadSessions, saveLicense, savePreferences } = await import('./core.ts');

const key = 'TEST-private-1234';
const activationId = 'device-id';
const iso = '2026-01-01T00:00:00.000Z';
const active = { unlocked: true, activationId, activatedAtIso: iso, keyMask: 'TEST…1234' };
const session = (id: string): import('./core.ts').SessionRecord => ({
  schemaVersion: 2, id, startedAtIso: iso, completedAtIso: iso, inputMethod: 'keyboard',
  routineId: null, earlyExit: false, readinessBefore: null, readinessAfter: null,
  probeBefore: null, probeAfter: null, drillSummaries: [],
});
const merged = { ok: true, sessions: [session('phone')], revision: 2, updatedAt: iso };

function fixture(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'brimmeline-sync-'));
  const previous = process.env.BRIMMELINE_SYNC_URL;
  delete process.env.BRIMMELINE_SYNC_URL;
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
    if (previous === undefined) delete process.env.BRIMMELINE_SYNC_URL;
    else process.env.BRIMMELINE_SYNC_URL = previous;
  });
  const storage = new FileStorage(dir);
  const calls: { url: string; body: unknown; method?: string }[] = [];
  const fetchImpl: typeof fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body)), method: init?.method });
    if (String(url).endsWith('/activate')) return Response.json({ ok: true, ...active });
    if (String(url).endsWith('/deactivate')) return Response.json({ ok: true, deactivated: true });
    return Response.json(merged);
  };
  const terminal = () => new App({
    storage, version: 'test', fetchImpl,
    input: new PassThrough() as unknown as NodeJS.ReadStream,
    output: new PassThrough() as unknown as NodeJS.WriteStream,
  });
  return { storage, fetchImpl, calls, terminal };
}

test('activation registers this host, saves private credentials and immediately merges local and phone history', async t => {
  const { storage, calls, fetchImpl } = fixture(t);
  appendSession(storage, session('local'));
  const result = await activateLicense(storage, key, undefined, { fetchImpl });
  assert.deepEqual(calls, [
    { url: 'https://brimmeline.com/api/license/activate', method: 'POST', body: { key, label: `Brimmeline CLI (${hostname()})` } },
    { url: 'https://brimmeline.com/api/sync', method: 'POST', body: { key, activationId, action: 'push', sessions: [session('local')] } },
  ]);
  assert.deepEqual(loadLicense(storage), { ...active, key });
  assert.equal(statSync(join(storage.dir, 'license.json')).mode & 0o777, 0o600);
  assert.equal(loadPreferences(storage).syncEnabled, true);
  assert.equal(JSON.stringify(result).includes(key), false);
  assert.deepEqual(loadSessions(storage).map(s => s.id), ['local', 'phone']);
  assert.deepEqual(await syncNow(storage, { fetchImpl }), { ok: true, total: 2, added: 0, revision: 2, updatedAt: iso });
});

test('manual push preserves a run saved during the request and counts only imported IDs', async t => {
  const { storage } = fixture(t);
  saveLicense(storage, { ...active, key });
  const result = await syncNow(storage, { fetchImpl: async () => {
    appendSession(storage, session('during'));
    return Response.json(merged);
  } });
  assert.deepEqual(result, { ok: true, total: 2, added: 1, revision: 2, updatedAt: iso });
  assert.deepEqual(loadSessions(storage).map(s => s.id), ['during', 'phone']);
});

test('offline, rejected and malformed responses preserve local history and never echo credentials', async t => {
  const { storage } = fixture(t);
  appendSession(storage, session('local'));
  const offline = async () => { throw new Error(key); };
  const activation = await activateLicense(storage, key, 'Test', {
    fetchImpl: async url => String(url).endsWith('/activate') ? Response.json({ ok: true, ...active }) : offline(),
  });
  assert.ok(activation.ok && !activation.sync.ok);
  for (const fetchImpl of [
    offline, async () => Response.json({ error: key }, { status: 403 }),
    async () => Response.json({ ok: true, sessions: {} }),
    async () => Response.json({ ok: true, sessions: [session('phone'), {}] }),
    async () => new Response('bad JSON'),
  ]) {
    const result = await syncNow(storage, { fetchImpl });
    assert.equal(result.ok, false);
    assert.ok(!JSON.stringify(result).includes(key));
    assert.deepEqual(loadSessions(storage), [session('local')]);
  }
  assert.equal((await deactivateLicense(storage, { fetchImpl: offline })).ok, false);
  assert.ok(canSyncLicense(loadLicense(storage)));
  assert.ok(loadPreferences(storage).syncEnabled);
});

test('deactivate releases the device and clears only license and sync opt-in', async t => {
  const { storage, fetchImpl, calls } = fixture(t);
  await activateLicense(storage, key, 'Test', { fetchImpl });
  assert.ok((await deactivateLicense(storage, { fetchImpl })).ok);
  assert.deepEqual(calls.at(-1), { url: 'https://brimmeline.com/api/license/deactivate', method: 'POST', body: { key, activationId } });
  assert.deepEqual(loadLicense(storage), { unlocked: false, keyMask: null, activationId: null, activatedAtIso: null });
  assert.equal(loadPreferences(storage).syncEnabled, false);
  assert.deepEqual(loadSessions(storage), [session('phone')]);
});

test('invalid origins fail closed, HTTPS and loopback origins work', async t => {
  const { storage, fetchImpl, calls } = fixture(t);
  saveLicense(storage, { ...active, key });
  for (const origin of ['http://example.org', 'http://localhost.example.org', 'file:///tmp', 'bad']) {
    process.env.BRIMMELINE_SYNC_URL = origin;
    assert.equal((await syncNow(storage, { fetchImpl })).ok, false);
  }
  assert.equal(calls.length, 0);
  for (const origin of ['https://example.org', 'http://localhost:3000', 'http://127.0.0.1']) {
    process.env.BRIMMELINE_SYNC_URL = origin;
    assert.ok((await syncNow(storage, { fetchImpl })).ok);
    assert.equal(calls.at(-1)?.url, origin + '/api/sync');
  }
});

function press(app: InstanceType<typeof App>, input: string) {
  for (const k of parseKeys(input)) app.screen.key(k, performance.now());
}

test('startup and Finish only push with both opt-ins, coalescing saves during startup', async t => {
  const { storage, fetchImpl, calls, terminal } = fixture(t);
  await syncNow(storage, { fetchImpl });
  await deactivateLicense(storage, { fetchImpl });
  assert.equal(calls.length, 0);
  for (const [unlocked, syncEnabled] of [[false, true], [true, false], [true, true]]) {
    saveLicense(storage, { ...active, key, unlocked });
    savePreferences(storage, { ...loadPreferences(storage), syncEnabled });
    const app = terminal();
    app.start();
    try {
      assert.equal(calls.length, unlocked && syncEnabled ? 1 : 0);
      app.startRun(['spatial-grid']);
      press(app, '\t\r');
      await tick();
      assert.equal(calls.length, unlocked && syncEnabled ? 2 : 0);
    } finally {
      app.stop();
    }
  }
});

test('60×20 Sync screen masks input, activates, toggles, syncs manually and confirms release', async t => {
  const { terminal, calls } = fixture(t);
  const app = terminal();
  const page = () => {
    const c = new Canvas(60, 20, app.palette.bg, app.palette.ink);
    app.screen.render(c, performance.now());
    const text = canvasToString(c, false);
    assert.ok(!text.includes(key));
    return text;
  };
  press(app, '?');
  assert.match(page(), /U\s+sync & license/);
  assert.match(page(), /C\s+customize keys\s+P\s+receipt \(on\)\s+\? \/ Esc\s+close/i);
  press(app, '?u' + key);
  assert.equal(app.screen.textInput, true);
  assert.match(page(), /offline by default/);
  assert.match(page(), /••••/);
  assert.match(page(), /Esc  Back/);
  assert.equal(calls.length, 0);
  press(app, '\r');
  assert.match(page(), /Activating…/);
  await tick();
  assert.match(page(), /Activated · 1 session synced/);
  assert.match(page(), /TEST…1234/);
  assert.match(page(), /Auto-sync +On/);
  press(app, 'o  ');
  assert.match(page(), /Auto-sync +Off/);
  press(app, 's');
  await tick();
  assert.equal(calls.length, 3);
  press(app, 'd');
  assert.match(page(), /Press D again/);
  assert.equal(calls.length, 3);
  press(app, 'd');
  await tick();
  assert.match(page(), /device slot released/);
  assert.equal(app.screen.textInput, true);
  press(app, '\x1b');
  assert.match(page(), /Exercises/);
});

test('CLI accepts all key forms, masks output and reads status without fetching', t => {
  const { storage } = fixture(t);
  const mock = `
    globalThis.fetch = async (url, init) => {
      if (process.argv.includes('--sync-status')) process.exit(99);
      if (JSON.parse(init.body).key !== process.env.EXPECTED_KEY) process.exit(98);
      if (url.endsWith('/activate')) return Response.json(${JSON.stringify({ ok: true, ...active })});
      if (url.endsWith('/deactivate')) return Response.json({ ok: true, deactivated: true });
      return Response.json(${JSON.stringify(merged)});
    };
  `;
  function cli(...args: string[]) {
    const result = spawnSync(process.execPath, [
      '--import', new URL('./testHooks.ts', import.meta.url).href,
      '--import', 'data:text/javascript,' + encodeURIComponent(mock),
      fileURLToPath(new URL('./index.ts', import.meta.url)), '--data-dir', storage.dir, ...args,
    ], {
      encoding: 'utf8',
      env: { ...process.env, EXPECTED_KEY: key, BRIMMELINE_LICENSE_KEY: args.length === 1 ? key : '' },
    });
    assert.ok(!(result.stdout + result.stderr).includes(key));
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  }
  assert.match(cli('--sync-status'), /locked.*Off.*0 local sessions/);
  for (const args of [['--activate'], ['--activate', key], ['--activate=' + key]]) {
    assert.match(cli(...args), /TEST…1234.*1 local session/);
    assert.match(cli('--sync-status'), /TEST…1234.*On.*1 local session/);
    assert.match(cli('--sync'), /1 session synced/);
    assert.match(cli('--deactivate'), /slot released/);
  }
});
