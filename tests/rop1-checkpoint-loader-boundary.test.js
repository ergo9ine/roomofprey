import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { createProfile } from '../src/game/profile.js';
import { getSwitchEvent, insertItem, setSwitchEvent } from '../src/game/state.js';
import { loadGame, saveGame, QUICK_SLOT, slotKey } from '../src/storage/saves.js';

// Native Continue installs loader6/NullKey in its callback. LoadFrame_Process
// restores the saved map, then that frame's EventMgr_Render services C0 once.
// These actual VM/storage contracts do not claim native pixels or OS I/O.
const map = (id, hex) => ({ id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
  conditions: { chunks: [{ id: 0, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex }] }, strings: { entries: [] } });
const context = { mapsJson: { maps: [map(19, '2f0005'), map(105, '0e14'), map(2, '')] },
  spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } } };
const loader = { kind: 6, reason: 'checkpoint-load', originMapId: null, targetMapId: 19 };
function fixture(route = 1) {
  const source = new GameSession({ ...context, clearCount: route });
  source.enterMap(19);
  for (let n = 0; source.wait !== null && n < 100; n += 1) source.tick();
  assert.equal(source.wait, null);
  setSwitchEvent(source.game, 9, 1); insertItem(source.game, 28);
  source.game.underBytes[0] = 3; source.game.charBytes[0] = 5;
  source.game.questBytes[0] = 7; source.game.keywordBytes[0] = 9;
  source.game.minimapBytes[0] = 11; source.game.npcSwitches = { 19: { 0: 2 } };
  source.game.timer = { minutes: 10, running: true };
  const checkpoint = source.exportCheckpoint({ timerRemainingMs: 598900 });
  const profile = createProfile(); profile.endings = [1, 2, 4];
  const live = { ...context, profile, nativeUseData: [28, 3, 4] };
  return { source, checkpoint, live };
}
function persistent(s) {
  return { route: s.game.clearCount, eventBytes: [...s.game.eventBytes],
    underBytes: [...s.game.underBytes], charBytes: [...s.game.charBytes],
    questBytes: [...s.game.questBytes], keywordBytes: [...s.game.keywordBytes],
    minimapBytes: [...s.game.minimapBytes], npcSwitches: structuredClone(s.game.npcSwitches),
    inventory: [...s.game.itemSlots], timer: { ...s.game.timer } };
}
function memStorage() {
  const data = new Map(); let writes = 0;
  return { data, get writes() { return writes; }, getItem: k => data.get(k) ?? null,
    setItem(k, v) { writes += 1; data.set(k, String(v)); }, removeItem(k) { data.delete(k); } };
}

for (const route of [0, 1]) test(`checkpoint loader route ${route} preserves saved banks and services the first destination fade once`, () => {
  const { source, checkpoint, live } = fixture(route);
  const s = GameSession.importCheckpoint(checkpoint, { ...live, deferLoader: true });
  assert.equal(s.mapId, null); assert.equal(s.wait, 'loader');
  assert.deepEqual(s.pendingLoader, loader);
  assert.deepEqual(persistent(s), persistent(source));
  // Approved ROP1-B129 (S11-02): importCheckpoint resets _useData to [-1,-1,-1]
  // (the checkpoint carries no tuple) instead of keeping the live process tuple.
  assert.deepEqual(s.game.useData, [-1, -1, -1]);
  assert.deepEqual(s.exportProfile(), live.profile);
  assert.equal(s.fade, null);
  assert.deepEqual(s.drainEffects(), [{ type: 'checkpointLoad', mapId: 19, route, timerRemainingMs: 598900 }]);
  let entries = 0;
  const enterMap = s.enterMap.bind(s);
  s.enterMap = id => { entries += 1; return enterMap(id); };
  const banks = persistent(s), restoredGame = s.game;
  s.tick();
  assert.equal(s.game, restoredGame, 'Continue cannot use the fresh-run reset');
  assert.equal(entries, 1); assert.equal(s.mapId, 19); assert.equal(s.pendingLoader, null);
  assert.equal(s.wait, 'fade'); assert.equal(s.fade.alpha, 13);
  assert.deepEqual(persistent(s), banks);
  assert.equal(getSwitchEvent(s.game, 9), 1);
  // Approved ROP1-B129 (S11-02): the first tick enters the saved map through
  // the loader, so the tuple stays at the reset [-1,-1,-1].
  assert.deepEqual(s.game.useData, [-1, -1, -1]);
  const effects = s.drainEffects();
  assert.deepEqual(effects[0], { type: 'frameBoundary', owner: 'loader', phase: 'initialized',
    ...loader, destinationRenderOwner: 'event', dialogueReadyAtRenderStart: false });
  assert.equal(effects.filter(e => e.type === 'mapEnter').length, 1);
  assert.equal(effects.some(e => e.type === 'newGame'), false);
  s.tick();
  assert.equal(entries, 1); assert.equal(s.fade.alpha, 31, 'native step accelerates 12 -> 18 after the first service');
  assert.equal(s.drainEffects().some(e => e.type === 'frameBoundary'), false);
});

test('checkpoint loader is inert to pre-load input and incidental render helpers', () => {
  const { checkpoint, live } = fixture();
  const s = GameSession.importCheckpoint(checkpoint, { ...live, deferLoader: true });
  s.drainEffects(); const before = s.serialize();
  s.cutDelay(); s.setSkipEvent(true); s.didRender(); s.tickNormal(); s.tickSkipping();
  assert.throws(() => s.advanceDialogue(), /not waiting/);
  assert.throws(() => s.loadMap(2), /busy/);
  assert.throws(() => s.exportCheckpoint(), /not idle/);
  assert.deepEqual(s.serialize(), before); assert.deepEqual(s.drainEffects(), []);
  s.tick(); assert.equal(s.fade.alpha, 13); assert.equal(s.skipping, false);
});

test('checkpoint-loader debug roundtrip preserves the null-map reservation and copied banks', () => {
  const { checkpoint, live } = fixture();
  const s = GameSession.importCheckpoint(checkpoint, { ...live, deferLoader: true });
  const payload = s.serialize();
  const restored = GameSession.deserialize(payload, live);
  assert.deepEqual(restored.serialize(), payload);
  assert.notEqual(restored.pendingLoader, payload.pendingLoader);
  assert.notEqual(restored.game.eventBytes, payload.game.eventBytes);
  restored.tick(); assert.equal(restored.mapId, 19); assert.equal(restored.fade.alpha, 13);
  assert.equal(s.mapId, null); assert.deepEqual(s.pendingLoader, loader);
  assert.deepEqual(persistent(restored), persistent(s));
});

for (const [name, corrupt] of [
  ['missing reservation', p => { delete p.pendingLoader; }],
  ['unknown target', p => { p.pendingLoader.targetMapId = 404; }],
  ['string target', p => { p.pendingLoader.targetMapId = '19'; }],
  ['missing target', p => { delete p.pendingLoader.targetMapId; }],
  ['non-null origin', p => { p.pendingLoader.originMapId = 19; }],
  ['non-null map', p => { p.mapId = 19; }],
  ['pending map', p => { p.pendingMapId = 19; }],
  ['extra new-game route', p => { p.pendingLoader.route = 1; }],
  ['wrong kind', p => { p.pendingLoader.kind = 7; }],
  ['wrong reason', p => { p.pendingLoader.reason = 'new-game'; }],
  ['old wait counter', p => { p.delayTicks = 1; }],
  ['old script queue', p => { p.funcQueue = [{ id: 1, pc: 0 }]; }],
]) test(`checkpoint-loader debug restore rejects ${name}`, () => {
  const { checkpoint, live } = fixture();
  const s = GameSession.importCheckpoint(checkpoint, { ...live, deferLoader: true });
  const payload = s.serialize(); corrupt(payload);
  assert.throws(() => GameSession.deserialize(payload, live));
});

test('malformed checkpoint still fails before a staged load can be published', () => {
  const { checkpoint, live } = fixture();
  for (const bad of [{ mapId: 404 }, { mapId: '19' }, { route: 2 }, { inventory: [100] }]) {
    assert.throws(() => GameSession.importCheckpoint({ ...checkpoint, ...bad }, { ...live, deferLoader: true }));
  }
});

for (const deferLoader of [undefined, false]) test(`ordinary checkpoint import deferLoader=${deferLoader} retains immediate map entry`, () => {
  const { checkpoint, live } = fixture();
  const s = GameSession.importCheckpoint(checkpoint, { ...live, deferLoader });
  assert.equal(s.mapId, 19); assert.equal(s.pendingLoader, null);
  assert.equal(s.fade.alpha, 1);
  assert.equal(s.drainEffects().some(e => e.type === 'frameBoundary'), false);
});

test('loadGame opt-in preserves saved playtime, timer and storage bytes through the deferred map entry', () => {
  const { source, live } = fixture(); const storage = memStorage();
  saveGame(storage, QUICK_SLOT, source, { timerRemainingMs: 598900, playtimeMs: 7890 });
  const raw = storage.getItem(slotKey(QUICK_SLOT));
  const loaded = loadGame(storage, QUICK_SLOT, live, { deferLoader: true });
  assert.equal(loaded.playtimeMs, 7890); assert.equal(loaded.timerRemainingMs, 598900);
  assert.equal(loaded.mapId, 19); assert.equal(loaded.routeFlag, 1);
  assert.equal(loaded.session.mapId, null); assert.deepEqual(loaded.session.pendingLoader, loader);
  loaded.session.tick(); assert.equal(loaded.session.fade.alpha, 13);
  assert.deepEqual(persistent(loaded.session), persistent(source));
  assert.equal(storage.writes, 1); assert.equal(storage.getItem(slotKey(QUICK_SLOT)), raw);
  const immediate = loadGame(storage, QUICK_SLOT, live);
  assert.equal(immediate.session.mapId, 19); assert.equal(immediate.session.fade.alpha, 1);
});

for (const badSave of [null, '{not-json']) test(`fallback ${badSave === null ? 'empty' : 'corrupt'} save uses a fresh loader rather than checkpoint-load`, () => {
  const storage = memStorage(); if (badSave !== null) storage.data.set(slotKey(QUICK_SLOT), badSave);
  const loaded = loadGame(storage, QUICK_SLOT, context, { fallbackToNewGame: true, deferLoader: true });
  assert.equal(loaded.fallback, true); assert.equal(loaded.playtimeMs, 0); assert.equal(loaded.timerRemainingMs, 0);
  assert.equal(loaded.mapId, 105); assert.equal(loaded.session.mapId, null);
  assert.deepEqual(loaded.session.pendingLoader, { kind: 6, reason: 'new-game', originMapId: null, targetMapId: 105, route: 0 });
  loaded.session.tick(); assert.equal(loaded.session.mapId, 105); assert.equal(loaded.session.delayTicks, 19);
  assert.equal(storage.writes, 0); assert.equal(storage.getItem(slotKey(QUICK_SLOT)), badSave);
});

test('legacy fallback without opt-in remains immediate and does not write storage', () => {
  const storage = memStorage();
  const loaded = loadGame(storage, QUICK_SLOT, context, { fallbackToNewGame: true });
  assert.equal(loaded.session.mapId, 105); assert.equal(loaded.session.pendingLoader, null);
  assert.equal(loaded.session.delayTicks, 20); assert.equal(storage.writes, 0);
});
