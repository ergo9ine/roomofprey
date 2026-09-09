import test from 'node:test';
import assert from 'node:assert/strict';
import { createCloudSaveStorage, cloudSaveCacheKey, isCloudSaveKey } from '../src/storage/cloud-saves.js';

const SAVE = 'roomofprey.save.quick:0';
const PROFILE = 'roomofprey.profile';
const A = { id: 'chatgpt-user-a', name: 'A' };
const B = { id: 'chatgpt-user-b', name: 'B' };

function memoryStorage(seed = {}) {
  const values = new Map(Object.entries(seed));
  return {
    getItem: (key) => values.get(String(key)) ?? null,
    setItem: (key, value) => { values.set(String(key), String(value)); },
    removeItem: (key) => { values.delete(String(key)); },
    key: (index) => [...values.keys()][index] ?? null,
    get length() { return values.size; },
  };
}

const response = (value, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => value });

function server({ user = A, entries = {}, revision = 0 } = {}) {
  const remote = { user, entries: { ...entries }, revision, calls: [], failRead: false, failWrite: false, onWrite: null };
  remote.fetch = async (path, options = {}) => {
    const method = options.method ?? 'GET';
    remote.calls.push({ path, method, options });
    if (path === '/api/session') return response({ user: remote.user, loginUrl: '/signin-with-chatgpt', logoutUrl: '/logout' });
    assert.equal(path, '/api/saves');
    assert.equal(options.credentials, 'same-origin');
    if (!remote.user || options.headers['X-Save-User-Id'] !== remote.user.id) return response({}, 401);
    if (method === 'GET') {
      if (remote.failRead) throw new Error('network offline');
      return response({ revision: remote.revision, entries: { ...remote.entries } });
    }
    assert.equal(method, 'PUT');
    if (remote.onWrite) await remote.onWrite(options);
    if (remote.failWrite) throw new Error('network offline');
    const body = JSON.parse(options.body);
    if (body.baseRevision !== remote.revision) return response({}, 409);
    for (const [key, value] of Object.entries(body.changes)) {
      if (value === null) delete remote.entries[key];
      else remote.entries[key] = value;
    }
    remote.revision += 1;
    return response({ revision: remote.revision });
  };
  remote.writes = () => remote.calls.filter((call) => call.method === 'PUT');
  return remote;
}

function client(t, remote, storage = memoryStorage(), options = {}) {
  const cloud = createCloudSaveStorage({ storage, fetch: remote.fetch, debounceMs: 60000, ...options });
  t.after(() => cloud.dispose());
  return cloud;
}

function journalRecords(storage) {
  const records = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (!key.startsWith('roomofprey.cloud-journal.') || key.endsWith('.ack')) continue;
    records.push({ key, ...JSON.parse(storage.getItem(key)) });
  }
  return records;
}

test('allowlist covers every gameplay storage lane and excludes local metadata', () => {
  for (const key of [
    SAVE, 'roomofprey.save.manual:2', PROFILE, 'roomofprey.rank', 'roomofprey.endings',
    'roomofprey2.profile', 'roomofprey2.save.at', 'roomofprey2.save.sob',
    'roomofprey3.profile', 'roomofprey3.save.run', 'roomofprey3.save.o_g',
    'roomofprey4.profile', 'roomofprey4.save.run', 'roomofprey4.save.slot0',
    'roomofprey4.save.slotEvent2', 'roomofprey4.save.kgame1', 'roomofprey4.save.first',
    'roomofprey4.save.cash', 'roomofprey4.save.costume', 'roomofprey5.sfa',
    'roomofprey5.agree', 'roomofprey5.b.0', 'roomofprey5.dg.999', 'roomofprey5.pos',
    'roomofprey6.save', 'roomofprey6.pos', 'rop6.theater.dat.v1',
    'roomofprey6.files.moderncity_state_v1.dat', 'roomofprey6.files.roomofprey6.port.json',
    'roomofprey6.files.roomofprey6.pos.json',
  ]) assert.equal(isCloudSaveKey(key), true, key);
  for (const key of [
    'roomofprey.series.last', 'roomofprey2.save.qa', 'roomofprey6.probe', 'roomofprey6.ph2.probe',
    'roomofprey6.files.last_http_error.txt', 'roomofprey6.files.last_runtime_error.txt',
    'roomofprey6.nobackup.cityofmist2_last_pre_import.zip', cloudSaveCacheKey(A.id),
    'roomofprey.save.manual:3', 'roomofprey4.save.slot3', 'roomofprey5.b.1000',
    'roomofprey5.b.-1', 'roomofprey5.dg.01', 'roomofprey6.files.../outside', '__proto__', null,
  ]) assert.equal(isCloudSaveKey(key), false, String(key));
});

test('constructing adapter is inert and guests keep local saves without network writes', async (t) => {
  const remote = server({ user: null });
  const storage = memoryStorage({ [SAVE]: 'guest-progress', unrelated: 'keep' });
  const cloud = client(t, remote, storage);
  assert.equal(remote.calls.length, 0);
  await cloud.initialize();
  assert.equal(cloud.getState().state, 'guest');
  assert.equal(cloud.getItem(SAVE), 'guest-progress');
  cloud.setItem(SAVE, 'guest-new');
  await cloud.flush();
  assert.equal(storage.getItem(SAVE), 'guest-new');
  assert.equal(remote.writes().length, 0);
  assert.equal(storage.getItem('unrelated'), 'keep');
});

test('authenticated saves do not read or auto-upload guest progress', async (t) => {
  const remote = server({ entries: { [PROFILE]: 'cloud-profile' } });
  const storage = memoryStorage({ [SAVE]: 'guest-progress', unrelated: 'keep' });
  const cloud = client(t, remote, storage);
  await cloud.initialize();
  assert.equal(cloud.getItem(SAVE), null);
  assert.equal(cloud.getItem(PROFILE), 'cloud-profile');
  assert.equal(remote.writes().length, 0);
  cloud.setItem(SAVE, 'account-progress');
  assert.equal(storage.getItem(SAVE), 'guest-progress');
  assert.equal(cloud.getState().pendingCount, 1);
  await cloud.flush();
  assert.equal(remote.entries[SAVE], 'account-progress');
  assert.equal(cloud.getState().state, 'ready');
  assert.equal(cloud.getState().pendingCount, 0);
  assert.equal(remote.writes()[0].options.headers['X-Save-User-Id'], A.id);
});

test('account-specific caches isolate A, B and anonymous sessions', async (t) => {
  const storage = memoryStorage({ [SAVE]: 'guest' });
  const remoteA = server({ entries: { [SAVE]: 'a-progress' } });
  const cloudA = client(t, remoteA, storage);
  await cloudA.initialize();
  const remoteB = server({ user: B });
  const cloudB = client(t, remoteB, storage);
  await cloudB.initialize();
  assert.equal(cloudB.getItem(SAVE), null);
  assert.equal(cloudB.getItem(cloudSaveCacheKey(A.id)), null);
  assert.equal([...Array(cloudB.length)].some((_, index) => cloudB.key(index) === cloudSaveCacheKey(A.id)), false);
  assert.notEqual(cloudSaveCacheKey(A.id), cloudSaveCacheKey(B.id));
  const guest = client(t, server({ user: null }), storage);
  await guest.initialize();
  assert.equal(guest.getItem(SAVE), 'guest');
  assert.equal(guest.getItem(cloudSaveCacheKey(A.id)), null);
  assert.equal(cloudA.getItem(SAVE), 'a-progress');
});

test('failed writes and deletes survive reload in a pending journal and retry', async (t) => {
  const storage = memoryStorage();
  const remote = server({ entries: { [SAVE]: 'old', [PROFILE]: 'profile' } });
  const first = client(t, remote, storage);
  await first.initialize();
  first.setItem(SAVE, 'new');
  first.removeItem(PROFILE);
  remote.failWrite = true;
  await first.flush();
  assert.equal(first.getState().state, 'offline');
  assert.equal(first.getItem(SAVE), 'new');
  assert.equal(first.getItem(PROFILE), null);
  first.dispose();
  remote.failRead = true;
  const second = client(t, remote, storage);
  await second.initialize();
  assert.equal(second.getState().state, 'offline');
  assert.equal(second.getState().pendingCount, 2);
  assert.equal(second.getItem(SAVE), 'new');
  assert.equal(second.getItem(PROFILE), null);
  remote.failRead = false;
  remote.failWrite = false;
  await second.retry();
  assert.deepEqual(remote.entries, { [SAVE]: 'new' });
  assert.equal(second.getState().pendingCount, 0);
});

test('writes made while request is in flight are serialized and do not disappear', async (t) => {
  const remote = server();
  const cloud = client(t, remote);
  await cloud.initialize();
  let release;
  let entered;
  const started = new Promise((resolve) => { entered = resolve; });
  const blocked = new Promise((resolve) => { release = resolve; });
  let count = 0;
  remote.onWrite = async () => { if (++count === 1) { entered(); await blocked; } };
  cloud.setItem(SAVE, 'first');
  const flushing = cloud.flush();
  await started;
  cloud.setItem(SAVE, 'second');
  assert.equal(cloud.flush(), flushing);
  release();
  await flushing;
  assert.equal(remote.entries[SAVE], 'second');
  assert.equal(remote.writes().length, 2);
  assert.deepEqual(remote.writes().map((call) => JSON.parse(call.options.body).baseRevision), [0, 1]);
  assert.equal(cloud.getState().pendingCount, 0);
});

test('revision conflicts automatically merge changes to different keys', async (t) => {
  const remote = server({ entries: { [SAVE]: 'old', [PROFILE]: 'old-profile' } });
  const cloud = client(t, remote);
  await cloud.initialize();
  cloud.setItem(SAVE, 'new-save');
  remote.entries[PROFILE] = 'other-device-profile';
  remote.revision += 1;
  await cloud.flush();
  assert.equal(remote.entries[SAVE], 'new-save');
  assert.equal(remote.entries[PROFILE], 'other-device-profile');
  assert.equal(cloud.getItem(PROFILE), 'other-device-profile');
  assert.equal(cloud.getState().state, 'ready');
});

test('overlapping revision conflicts preserve both versions and require explicit resolution', async (t) => {
  const remote = server({ entries: { [SAVE]: 'old' } });
  const storage = memoryStorage();
  const cloud = client(t, remote, storage);
  await cloud.initialize();
  cloud.setItem(SAVE, 'local-progress');
  remote.entries[SAVE] = 'other-device-progress';
  remote.revision += 1;
  await cloud.flush();
  assert.equal(cloud.getState().state, 'conflict');
  assert.deepEqual(cloud.getState().conflictKeys, [SAVE]);
  assert.equal(cloud.getItem(SAVE), 'local-progress');
  assert.equal(remote.entries[SAVE], 'other-device-progress');
  const attemptedWrites = remote.writes().length;
  await cloud.retry();
  assert.equal(remote.writes().length, attemptedWrites);
  cloud.dispose();
  const reloaded = client(t, remote, storage);
  await reloaded.initialize();
  assert.equal(reloaded.getState().state, 'conflict');
  reloaded.resolveConflicts('cloud');
  assert.equal(reloaded.getItem(SAVE), 'other-device-progress');
  assert.equal(reloaded.getState().pendingCount, 0);
  assert.equal(reloaded.getState().state, 'ready');
});

test('choosing local conflict version commits against the newly observed revision', async (t) => {
  const remote = server({ entries: { [SAVE]: 'old' } });
  const cloud = client(t, remote);
  await cloud.initialize();
  cloud.setItem(SAVE, 'local-progress');
  remote.entries[SAVE] = 'other-progress';
  remote.revision = 2;
  await cloud.flush();
  cloud.resolveConflicts('local');
  await cloud.flush();
  assert.equal(remote.entries[SAVE], 'local-progress');
  assert.equal(remote.revision, 3);
  assert.equal(cloud.getState().state, 'ready');
});

test('lost successful response reconciles acknowledged journal after reload', async (t) => {
  const remote = server();
  const storage = memoryStorage();
  const cloud = client(t, remote, storage);
  await cloud.initialize();
  cloud.setItem(SAVE, 'accepted');
  const originalFetch = remote.fetch;
  let loseResponse = true;
  const fetched = client(t, { fetch: async (path, options) => {
    const result = await originalFetch(path, options);
    if (options?.method === 'PUT' && loseResponse) { loseResponse = false; throw new Error('connection lost'); }
    return result;
  } }, storage);
  cloud.dispose();
  await fetched.initialize();
  await fetched.flush();
  assert.equal(fetched.getState().state, 'offline');
  assert.equal(remote.entries[SAVE], 'accepted');
  const reloaded = client(t, remote, storage);
  await reloaded.initialize();
  assert.equal(reloaded.getState().state, 'ready');
  assert.equal(reloaded.getState().pendingCount, 0);
  assert.equal(remote.writes().length, 1);
});

test('login change stops old account writes without leaking its journal to new account', async (t) => {
  const remote = server();
  const storage = memoryStorage();
  const cloud = client(t, remote, storage);
  await cloud.initialize();
  cloud.setItem(SAVE, 'a-pending');
  remote.user = B;
  await cloud.flush();
  assert.equal(cloud.getState().state, 'signed-out');
  assert.equal(cloud.getState().user.id, A.id);
  assert.equal(cloud.getState().pendingCount, 1);
  assert.equal(remote.writes().length, 0);
  assert.equal(journalRecords(storage).some((record) => record.userId === A.id && record.changes[SAVE]?.value === 'a-pending'), true);
  remote.user = A;
  await cloud.retry();
  assert.equal(remote.writes().length, 0);
});

test('server identity binding catches a login change between session check and PUT', async (t) => {
  const remote = server();
  const fetched = async (path, options) => {
    if (path === '/api/saves' && options?.method === 'PUT') remote.user = B;
    return remote.fetch(path, options);
  };
  const cloud = client(t, { fetch: fetched });
  await cloud.initialize();
  cloud.setItem(SAVE, 'a-pending');
  await cloud.flush();
  assert.equal(cloud.getState().state, 'signed-out');
  assert.equal(cloud.getState().pendingCount, 1);
  assert.equal(remote.entries[SAVE], undefined);
});

test('unknown identity never reads a previously authenticated account cache', async (t) => {
  const storage = memoryStorage({ [SAVE]: 'guest' });
  const cloudA = client(t, server({ entries: { [SAVE]: 'private-a' } }), storage);
  await cloudA.initialize();
  const anonymous = client(t, { fetch: async () => { throw new Error('session offline'); } }, storage);
  await anonymous.initialize();
  assert.equal(anonymous.getState().state, 'guest');
  assert.equal(anonymous.getItem(SAVE), 'guest');
  assert.equal(anonymous.getState().user, null);
});

test('unavailable local storage still permits cloud saving and advertises memory-only cache', async (t) => {
  const remote = server();
  const cloud = client(t, remote, null);
  await cloud.initialize();
  cloud.setItem(SAVE, 'memory-progress');
  assert.equal(cloud.getItem(SAVE), 'memory-progress');
  assert.equal(cloud.getState().cacheAvailable, false);
  await cloud.flush();
  assert.equal(remote.entries[SAVE], 'memory-progress');
  assert.equal(cloud.getState().state, 'ready');
});

test('quota failures preserve latest guest values in memory rather than returning stale data', async (t) => {
  const storage = memoryStorage({ [SAVE]: 'stale' });
  storage.setItem = () => { throw new Error('quota'); };
  storage.removeItem = () => { throw new Error('quota'); };
  const cloud = client(t, server({ user: null }), storage);
  await cloud.initialize();
  cloud.setItem(SAVE, 'new');
  assert.equal(cloud.getItem(SAVE), 'new');
  assert.equal(cloud.getState().cacheAvailable, false);
  cloud.removeItem(SAVE);
  assert.equal(cloud.getItem(SAVE), null);
  assert.equal(cloud.length, 0);
});

test('manual guest import keeps existing cloud progress and leaves original guest data intact', async (t) => {
  const remote = server({ entries: { [PROFILE]: 'cloud-profile' } });
  const storage = memoryStorage({ [SAVE]: 'guest-progress', [PROFILE]: 'guest-profile', 'roomofprey2.save.qa': 'debug' });
  const cloud = client(t, remote, storage);
  await cloud.initialize();
  assert.equal(cloud.importGuestSaves(), 1);
  assert.equal(cloud.getItem(PROFILE), 'cloud-profile');
  await cloud.flush();
  assert.equal(remote.entries[SAVE], 'guest-progress');
  assert.equal(remote.entries['roomofprey2.save.qa'], undefined);
  assert.equal(storage.getItem(SAVE), 'guest-progress');
  assert.equal(storage.getItem(PROFILE), 'guest-profile');
});

test('Storage enumeration and clear keep local caches, guest saves and unrelated data', async (t) => {
  const remote = server({ entries: { [SAVE]: 'account', [PROFILE]: 'profile' } });
  const storage = memoryStorage({ [SAVE]: 'guest', unrelated: 'keep', 'roomofprey.series.last': '6' });
  const cloud = client(t, remote, storage);
  await cloud.initialize();
  assert.deepEqual([...Array(cloud.length)].map((_, index) => cloud.key(index)).sort(), [SAVE, PROFILE, 'unrelated', 'roomofprey.series.last'].sort());
  assert.equal(cloud.key(-1), null);
  cloud.clear();
  await cloud.flush();
  assert.deepEqual(remote.entries, {});
  assert.equal(storage.getItem(SAVE), 'guest');
  assert.equal(storage.getItem('unrelated'), 'keep');
  assert.notEqual(storage.getItem(cloudSaveCacheKey(A.id)), null);
});

test('large save sets obey both maximum changes and encoded request body limits', async (t) => {
  const remote = server();
  const cloud = client(t, remote, memoryStorage(), { maxChanges: 2, maxBodyBytes: 230 });
  await cloud.initialize();
  for (let index = 0; index < 5; index += 1) cloud.setItem(`roomofprey5.dg.${index}`, '진행'.repeat(8));
  await cloud.flush();
  assert.equal(Object.keys(remote.entries).length, 5);
  assert.equal(cloud.getState().pendingCount, 0);
  assert.equal(remote.writes().length >= 3, true);
  for (const { options } of remote.writes()) {
    assert.equal(Object.keys(JSON.parse(options.body).changes).length <= 2, true);
    assert.equal(new TextEncoder().encode(options.body).byteLength <= 230, true);
  }
});

test('oversized single request retains pending data and reports failure', async (t) => {
  const remote = server();
  const cloud = client(t, remote, memoryStorage(), { maxBodyBytes: 100 });
  await cloud.initialize();
  cloud.setItem(SAVE, 'value'.repeat(100));
  await cloud.flush();
  assert.equal(cloud.getState().state, 'error');
  assert.equal(cloud.getState().pendingCount, 1);
  assert.equal(cloud.getState().errorCode, 'body_too_large');
  assert.equal(cloud.getItem(SAVE), 'value'.repeat(100));
  assert.equal(remote.writes().length, 0);
});

test('invalid server snapshot preserves locally journaled data instead of replacing it', async (t) => {
  const storage = memoryStorage();
  const remote = server();
  const first = client(t, remote, storage);
  await first.initialize();
  first.setItem(SAVE, 'pending');
  first.dispose();
  const broken = client(t, { fetch: async (path) => path === '/api/session'
    ? response({ user: A }) : response({ revision: 1, entries: { '__proto__.invalid': 'unsafe' } }) }, storage);
  await broken.initialize();
  assert.equal(broken.getState().state, 'offline');
  assert.equal(broken.getItem(SAVE), 'pending');
  assert.equal(broken.getState().pendingCount, 1);
});

test('server validation rejection is actionable and retains journal for correction', async (t) => {
  const remote = server();
  const cloud = client(t, { fetch: async (path, options) => options?.method === 'PUT'
    ? response({ error: 'account_too_large' }, 413) : remote.fetch(path, options) });
  await cloud.initialize();
  cloud.setItem(SAVE, 'retained');
  await cloud.flush();
  assert.equal(cloud.getState().state, 'error');
  assert.equal(cloud.getState().errorCode, 'account_too_large');
  assert.equal(cloud.getState().pendingCount, 1);
  assert.equal(cloud.getItem(SAVE), 'retained');
});

test('single values above server limits are retained without sending doomed requests', async (t) => {
  const remote = server();
  const cloud = client(t, remote, memoryStorage(), { maxValueBytes: 10 });
  await cloud.initialize();
  cloud.setItem(SAVE, '진행'.repeat(5));
  await cloud.flush();
  assert.equal(cloud.getState().state, 'error');
  assert.equal(cloud.getState().errorCode, 'value_too_large');
  assert.equal(cloud.getState().pendingCount, 1);
  assert.equal(remote.writes().length, 0);
});

test('default batches fit the D1 Free query budget even when callers request more', async (t) => {
  const remote = server();
  const cloud = client(t, remote, memoryStorage(), { maxChanges: 128 });
  await cloud.initialize();
  for (let index = 0; index < 70; index += 1) cloud.setItem(`roomofprey5.dg.${index}`, 'progress');
  await cloud.flush();
  assert.equal(Object.keys(remote.entries).length, 70);
  assert.deepEqual(remote.writes().map(({ options }) => Object.keys(JSON.parse(options.body).changes).length), [32, 32, 6]);
});

test('two offline tabs retain disjoint pending saves through a third reload', async (t) => {
  const remote = server();
  const storage = memoryStorage();
  const first = client(t, remote, storage);
  const second = client(t, remote, storage);
  await first.initialize();
  await second.initialize();
  remote.failRead = true;
  first.setItem(SAVE, 'first-tab-save');
  second.setItem(PROFILE, 'second-tab-profile');
  await first.flush();
  await second.flush();
  assert.equal(journalRecords(storage).length, 2);
  first.dispose(); second.dispose();
  const third = client(t, remote, storage);
  await third.initialize();
  assert.equal(third.getItem(SAVE), 'first-tab-save');
  assert.equal(third.getItem(PROFILE), 'second-tab-profile');
  assert.equal(third.getState().pendingCount, 2);
  remote.failRead = false;
  await third.retry();
  assert.deepEqual(remote.entries, { [SAVE]: 'first-tab-save', [PROFILE]: 'second-tab-profile' });
  assert.equal(third.getState().pendingCount, 0);
  assert.equal(journalRecords(storage).length, 0);
});

test('two offline tabs editing the same key preserve both variants until an explicit choice', async (t) => {
  const remote = server();
  const storage = memoryStorage();
  const first = client(t, remote, storage);
  const second = client(t, remote, storage);
  await first.initialize(); await second.initialize();
  remote.failRead = true;
  first.setItem(SAVE, 'first-tab');
  second.setItem(SAVE, 'second-tab');
  first.dispose(); second.dispose();
  const recovered = client(t, remote, storage);
  await recovered.initialize();
  assert.equal(recovered.getState().state, 'conflict');
  assert.deepEqual(recovered.getState().localConflictValues[SAVE].sort(), ['first-tab', 'second-tab']);
  assert.deepEqual(journalRecords(storage).map((record) => record.changes[SAVE].value).sort(), ['first-tab', 'second-tab']);
  assert.equal(remote.writes().length, 0);
  remote.failRead = false;
  await recovered.retry();
  assert.throws(() => recovered.resolveConflicts('local'), /보존할 값을/);
  assert.throws(() => recovered.resolveLocalConflicts({ [SAVE]: 'unknown' }), /existing local/);
  recovered.resolveLocalConflicts({ [SAVE]: 'second-tab' });
  await recovered.flush();
  assert.equal(remote.entries[SAVE], 'second-tab');
  assert.equal(journalRecords(storage).length, 0);
  const again = client(t, remote, storage);
  await again.initialize();
  assert.equal(again.getState().pendingCount, 0);
  assert.equal(again.getItem(SAVE), 'second-tab');
});

test('foreign newer journal generations survive acknowledgement of an older in-flight version', async (t) => {
  const remote = server();
  const storage = memoryStorage();
  const owner = client(t, remote, storage);
  const recovery = client(t, remote, storage);
  await owner.initialize(); await recovery.initialize();
  owner.setItem(SAVE, 'first-version');
  let entered;
  let release;
  const started = new Promise((resolve) => { entered = resolve; });
  const wait = new Promise((resolve) => { release = resolve; });
  remote.onWrite = async () => { entered(); await wait; };
  const saving = recovery.flush();
  await started;
  owner.setItem(SAVE, 'newer-version');
  release();
  await saving;
  assert.equal(remote.entries[SAVE], 'first-version');
  assert.equal(recovery.getState().state, 'conflict');
  assert.equal(recovery.getItem(SAVE), 'newer-version');
  assert.equal(journalRecords(storage).some((record) => record.changes[SAVE]?.value === 'newer-version'), true);
  owner.dispose(); recovery.dispose();
  const reloaded = client(t, remote, storage);
  await reloaded.initialize();
  assert.equal(reloaded.getItem(SAVE), 'newer-version');
  assert.equal(reloaded.getState().pendingCount, 1);
});

test('stale offline tab cannot replace a newer shared cached baseline', async (t) => {
  const remote = server({ entries: { [PROFILE]: 'old-profile' } });
  const storage = memoryStorage();
  const oldTab = client(t, remote, storage);
  const newTab = client(t, remote, storage);
  await oldTab.initialize(); await newTab.initialize();
  newTab.setItem(PROFILE, 'new-profile');
  await newTab.flush();
  assert.equal(newTab.getState().revision, 1);
  remote.failRead = true;
  oldTab.setItem(SAVE, 'old-tab-pending');
  await oldTab.flush();
  oldTab.dispose(); newTab.dispose();
  const third = client(t, remote, storage);
  await third.initialize();
  assert.equal(third.getItem(PROFILE), 'new-profile');
  assert.equal(third.getItem(SAVE), 'old-tab-pending');
  assert.equal(third.getState().revision, 1);
});

test('settled writer snapshots clean up and acknowledgements do not duplicate large values', async (t) => {
  const remote = server();
  const storage = memoryStorage();
  const owner = client(t, remote, storage);
  await owner.initialize();
  owner.setItem(SAVE, 'large-value'.repeat(100));
  owner.dispose();
  const recovered = client(t, remote, storage);
  await recovered.initialize(); await recovered.flush();
  assert.equal(journalRecords(storage).length, 0);
  const ackKeys = [...Array(storage.length)].map((_, index) => storage.key(index)).filter((key) => key.endsWith('.ack'));
  assert.equal(ackKeys.length, 1);
  assert.equal(storage.getItem(ackKeys[0]).includes('large-value'), false);
  const count = storage.length;
  for (let index = 0; index < 5; index += 1) {
    const next = client(t, remote, storage);
    await next.initialize();
  }
  assert.equal(storage.length, count);
});

test('failed conflict replacement journal never acknowledges or deletes durable prior variants', async (t) => {
  const remote = server();
  const storage = memoryStorage();
  const first = client(t, remote, storage);
  const second = client(t, remote, storage);
  await first.initialize(); await second.initialize();
  first.setItem(PROFILE, 'first-variant');
  second.setItem(PROFILE, 'second-variant');
  first.dispose(); second.dispose();
  const resolver = client(t, remote, storage);
  await resolver.initialize();
  assert.equal(resolver.getState().state, 'conflict');
  const durableKeys = journalRecords(storage).map((record) => record.key).sort();
  const originalSet = storage.setItem;
  storage.setItem = (key, value) => {
    if (key.startsWith('roomofprey.cloud-journal.') && !key.endsWith('.ack')) throw new Error('QuotaExceededError');
    originalSet(key, value);
  };
  resolver.resolveLocalConflicts({ [PROFILE]: 'first-variant' });
  assert.equal(resolver.getState().cacheAvailable, false);
  assert.equal(resolver.getItem(PROFILE), 'first-variant');
  assert.deepEqual(journalRecords(storage).map((record) => record.key).sort(), durableKeys);
  resolver.dispose();
  storage.setItem = originalSet;
  const reloaded = client(t, remote, storage);
  await reloaded.initialize();
  assert.equal(reloaded.getState().state, 'conflict');
  assert.deepEqual(reloaded.getState().localConflictValues[PROFILE].sort(), ['first-variant', 'second-variant']);
  assert.equal(remote.writes().length, 0);
});
