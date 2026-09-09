import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { connectRoP1Storage, getRoP1Storage, isRoP1SaveKey } from '../src/storage/rop1-storage.js';
import { createCloudSaveStorage } from '../src/storage/cloud-saves.js';
import { GameSession } from '../src/game/vm.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { fingerprintOf, loadGame, saveGame, QUICK_SLOT, slotKey, deleteSave } from '../src/storage/saves.js';
import { applyEndingUnlock, isEndingSet, loadProfile, loadRank, recordHappyEndClear, storeProfile } from '../src/storage/profile.js';

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const manifest = readJson('../public/assets/manifest.json');
const mapsJson = readJson('../public/assets/maps.json');
const spritesJson = readJson('../public/assets/sprites.json');
const fingerprint = fingerprintOf(manifest);
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name?.startsWith('mt/_IMG_M_')) continue;
  const image = manifest.images.find((candidate) => candidate.id === record.imageIds[0]);
  if (image) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
}
imageDimensions[23] = { ...imageDimensions[18] };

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

function service({ user = { id: 'alice', name: 'Alice' }, entries = {} } = {}) {
  const remote = { user, entries: { ...entries }, revision: 0, offline: false, failSession: false, calls: [] };
  remote.fetch = async (path, options = {}) => {
    const url = new URL(path, 'https://play.example');
    remote.calls.push({ path, method: options.method ?? 'GET', options });
    const response = (value, status = 200) => ({ ok: status === 200, status, json: async () => value });
    if (url.pathname === '/api/session') {
      if (remote.failSession) throw new Error('Session offline');
      const suffix = `?return_to=${encodeURIComponent(url.searchParams.get('return_to') ?? '/')}`;
      return response({ user: remote.user, loginUrl: `/signin-with-chatgpt${suffix}`, logoutUrl: `/signout-with-chatgpt${suffix}` });
    }
    assert.equal(url.pathname, '/api/saves');
    if (remote.offline) throw new Error('Offline');
    if (!remote.user || options.headers['X-Save-User-Id'] !== remote.user.id) return response({}, 401);
    if (options.method !== 'PUT') return response({ revision: remote.revision, entries: { ...remote.entries } });
    const body = JSON.parse(options.body);
    if (body.baseRevision !== remote.revision) return response({}, 409);
    for (const [key, value] of Object.entries(body.changes)) {
      if (value === null) delete remote.entries[key];
      else remote.entries[key] = value;
    }
    return response({ revision: ++remote.revision });
  };
  remote.writes = () => remote.calls.filter((call) => call.method === 'PUT');
  return remote;
}

function host(storage) {
  const win = new EventTarget();
  win.localStorage = storage;
  win.location = { href: 'https://play.example/series/?game=1&inspect=1#continue' };
  const doc = new EventTarget();
  doc.visibilityState = 'visible';
  return { win, doc };
}

async function connect(t, remote, backing = memoryStorage(), extra = {}) {
  const { win, doc } = host(backing);
  const connection = await connectRoP1Storage({ window: win, document: doc, storage: backing, fetch: remote.fetch,
    mountPanel: false, debounceMs: 60000, ...extra });
  t.after(() => connection.dispose());
  return { connection, cloud: connection.cloud, storage: connection.storage, backing, win, doc };
}

function idleSession() {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  for (let step = 0; step < 30000; step += 1) {
    const snapshot = session.snapshot();
    assert.equal(snapshot.error, null);
    if (isRoomIdle(snapshot)) return session;
    if (snapshot.wait === 'dialogue') session.advanceDialogue();
    else if (snapshot.wait === 'popup') session.dismissPopup();
    else if (snapshot.wait === 'animation' || snapshot.wait === 'title') { session.didRender(); session.tick(); }
    else session.tick();
  }
  throw new Error('Session did not reach stable idle');
}

test('ROP1 key boundary excludes every other pack and local chooser metadata', () => {
  for (const key of ['roomofprey.profile', 'roomofprey.rank', 'roomofprey.endings', slotKey(QUICK_SLOT), 'roomofprey.save.manual:2']) assert.equal(isRoP1SaveKey(key), true);
  for (const key of ['roomofprey.series.last', 'roomofprey2.profile', 'roomofprey6.save', 'roomofprey.save.manual:3']) assert.equal(isRoP1SaveKey(key), false);
});

test('actual ROP1 checkpoint, profile and rank codecs restore on a fresh device', async (t) => {
  const remote = service();
  const first = await connect(t, remote);
  assert.equal(getRoP1Storage(), first.storage);
  const session = idleSession();
  saveGame(first.storage, QUICK_SLOT, session, { fingerprint, playtimeMs: 123456, timerRemainingMs: 90000, mapTitle: '5층 시작의 관' });
  const profile = loadProfile(first.storage);
  profile.options = [4, 0, 0, 2, 0];
  storeProfile(first.storage, profile);
  applyEndingUnlock(first.storage, 1);
  recordHappyEndClear(first.storage, 754000);
  assert.equal((await first.connection.flush()).state, 'ready');
  first.connection.dispose();
  const second = await connect(t, remote);
  const restored = loadGame(second.storage, QUICK_SLOT, { mapsJson, spritesJson, imageDimensions }, { fingerprint });
  assert.equal(restored.mapId, session.snapshot().mapId);
  assert.equal(restored.playtimeMs, 123456);
  assert.equal(restored.timerRemainingMs, 90000);
  assert.equal(isEndingSet(loadProfile(second.storage), 1), 1);
  assert.equal(loadProfile(second.storage).options[0], 4);
  assert.equal(loadRank(second.storage).records[1], 754);
  deleteSave(second.storage, QUICK_SLOT);
  await second.connection.flush();
  second.connection.dispose();
  const third = await connect(t, remote);
  assert.equal(third.storage.getItem(slotKey(QUICK_SLOT)), null);
  assert.equal(isEndingSet(loadProfile(third.storage), 1), 1);
});

test('guest saves stay local; accounts do not import them and other packs stay local', async (t) => {
  const backing = memoryStorage({ 'roomofprey.profile': 'guest-profile', 'roomofprey2.profile': 'pack2-profile' });
  const remote = service({ user: null });
  const guest = await connect(t, remote, backing);
  assert.equal(guest.storage.getItem('roomofprey.profile'), 'guest-profile');
  guest.storage.setItem('roomofprey.profile', 'guest-later');
  await guest.connection.flush();
  assert.equal(remote.writes().length, 0);
  guest.connection.dispose();
  remote.user = { id: 'alice' };
  const account = await connect(t, remote, backing);
  assert.equal(account.storage.getItem('roomofprey.profile'), null);
  assert.equal(account.storage.getItem('roomofprey2.profile'), 'pack2-profile');
  account.storage.setItem('roomofprey2.profile', 'pack2-local-change');
  account.storage.setItem('roomofprey.profile', 'account-progress');
  await account.connection.flush();
  assert.equal(backing.getItem('roomofprey.profile'), 'guest-later');
  assert.equal(backing.getItem('roomofprey2.profile'), 'pack2-local-change');
  assert.equal(remote.entries['roomofprey2.profile'], undefined);
});

test('ROP1 does not recover or flush standalone multi-pack journals', async (t) => {
  const backing = memoryStorage();
  const remote = service({ entries: { 'roomofprey2.profile': 'remote-pack2' } });
  const generic = createCloudSaveStorage({ storage: backing, fetch: remote.fetch, debounceMs: 60000 });
  await generic.initialize();
  generic.setItem('roomofprey6.save', 'pending-pack6');
  generic.setItem('roomofprey.profile', 'unrelated-standalone-pending');
  generic.dispose();
  const scoped = await connect(t, remote, backing);
  assert.equal(scoped.cloud.getState().pendingCount, 0);
  assert.equal(scoped.storage.getItem('roomofprey.profile'), null);
  assert.equal(scoped.storage.getItem('roomofprey2.profile'), null);
  scoped.storage.setItem('roomofprey.rank', 'rank-only');
  await scoped.connection.flush();
  assert.equal(remote.entries['roomofprey6.save'], undefined);
  assert.equal(remote.entries['roomofprey.profile'], undefined);
  assert.equal(remote.entries['roomofprey2.profile'], 'remote-pack2');
  assert.deepEqual(Object.keys(JSON.parse(remote.writes()[0].options.body).changes), ['roomofprey.rank']);
});

test('login return destination preserves current pathname, query and hash', async (t) => {
  const remote = service();
  const connected = await connect(t, remote);
  const sessionRequest = remote.calls.find((call) => call.path.startsWith('/api/session'));
  assert.equal(new URL(sessionRequest.path, 'https://play.example').searchParams.get('return_to'), '/series/?game=1&inspect=1#continue');
  const login = new URL(connected.cloud.getState().loginUrl, 'https://play.example');
  assert.equal(login.searchParams.get('return_to'), '/series/?game=1&inspect=1#continue');
});

test('offline pending ROP1 saves survive disposal and retry on online lifecycle', async (t) => {
  const remote = service();
  const backing = memoryStorage();
  const first = await connect(t, remote, backing);
  remote.offline = true;
  first.storage.setItem('roomofprey.profile', 'offline-progress');
  await first.connection.flush();
  assert.equal(first.cloud.getState().state, 'offline');
  first.connection.dispose();
  const second = await connect(t, remote, backing);
  assert.equal(second.storage.getItem('roomofprey.profile'), 'offline-progress');
  assert.equal(second.cloud.getState().pendingCount, 1);
  remote.offline = false;
  const synchronized = new Promise((resolve) => {
    const unsubscribe = second.cloud.subscribe((state) => {
      if (state.state === 'ready' && state.pendingCount === 0) { unsubscribe(); resolve(); }
    });
  });
  second.win.dispatchEvent(new Event('online'));
  await synchronized;
  assert.equal(remote.entries['roomofprey.profile'], 'offline-progress');
});

test('page lifecycle flushes pending data without oversized keepalive and detaches on dispose', async (t) => {
  const remote = service();
  const connected = await connect(t, remote);
  const before = remote.calls.length;
  connected.win.dispatchEvent(new Event('pagehide'));
  await connected.connection.flush();
  assert.equal(remote.calls.length, before);
  connected.storage.setItem('roomofprey.profile', 'hidden-progress');
  connected.doc.visibilityState = 'hidden';
  connected.doc.dispatchEvent(new Event('visibilitychange'));
  await connected.cloud.flush();
  assert.equal(remote.entries['roomofprey.profile'], 'hidden-progress');
  assert.equal(remote.writes()[0].options.keepalive, false);
  connected.connection.dispose();
  const settled = remote.calls.length;
  connected.win.dispatchEvent(new Event('online'));
  connected.win.dispatchEvent(new Event('pagehide'));
  connected.doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(remote.calls.length, settled);
});

test('session startup failure retains guest data and panel mounts after initialization', async (t) => {
  const remote = service();
  remote.failSession = true;
  const backing = memoryStorage({ 'roomofprey.profile': 'guest' });
  let mounted = 0;
  const { win, doc } = host(backing);
  doc.body = {};
  const connection = await connectRoP1Storage({ window: win, document: doc, storage: backing, fetch: remote.fetch,
    mountPanel: ({ cloud }) => { mounted += 1; assert.equal(cloud.getState().state, 'guest'); return { dispose() {} }; } });
  t.after(() => connection.dispose());
  assert.equal(connection.storage.getItem('roomofprey.profile'), 'guest');
  assert.equal(connection.cloud.getState().loginUrl, null);
  assert.equal(mounted, 1);
  assert.equal((await connectRoP1Storage({ window: win, document: doc })).storage, connection.storage);
});

test('unverified old service worker never receives private API traffic', async (t) => {
  const remote = service();
  const backing = memoryStorage({ 'roomofprey.profile': 'guest-under-old-worker' });
  const { win, doc } = host(backing);
  const serviceWorker = new EventTarget();
  serviceWorker.controller = { postMessage(_message, ports) { ports[0].postMessage({ accountApiSafe: false }); } };
  serviceWorker.getRegistration = async () => { throw new Error('Old worker cannot update'); };
  win.navigator = { serviceWorker };
  const connection = await connectRoP1Storage({ window: win, document: doc, storage: backing, fetch: remote.fetch, mountPanel: false });
  t.after(() => connection.dispose());
  assert.equal(remote.calls.length, 0);
  assert.equal(connection.cloud.getState().state, 'guest');
  assert.equal(connection.cloud.getState().loginUrl, null);
  assert.equal(connection.storage.getItem('roomofprey.profile'), 'guest-under-old-worker');
});

test('concurrent connection calls share one initialization and one lifecycle owner', async (t) => {
  const remote = service();
  const { win, doc } = host(memoryStorage());
  const options = { window: win, document: doc, fetch: remote.fetch, mountPanel: false };
  const first = connectRoP1Storage(options);
  const second = connectRoP1Storage(options);
  assert.equal(first, second);
  const connection = await first;
  t.after(() => connection.dispose());
  assert.equal(remote.calls.filter((call) => call.path.startsWith('/api/session')).length, 1);
});

test('game storage initializes and syncs without mounting account controls by default', async (t) => {
  const remote = service();
  const { win, doc } = host(memoryStorage());
  let createdElements = 0;
  doc.body = {};
  doc.createElement = () => { createdElements += 1; throw new Error('game UI must stay unchanged'); };
  const connection = await connectRoP1Storage({ window: win, document: doc, fetch: remote.fetch });
  t.after(() => connection.dispose());
  assert.equal(connection.panel, null);
  assert.equal(createdElements, 0);
  connection.storage.setItem('roomofprey.profile', 'account update');
  await connection.flush();
  assert.equal(remote.entries['roomofprey.profile'], 'account update');
});
