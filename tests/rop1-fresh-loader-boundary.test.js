import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { createProfile } from '../src/game/profile.js';
import { getSwitchEvent, insertItem, setSwitchEvent } from '../src/game/state.js';

// Native title confirmation reserves loader6/NullKey. The following Process
// initializes the run and map105; its EventMgr Render services delay20 -> 19.
// These are actual VM contracts, not a native execution or pixel comparison.
const opening = { id: 105, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
  conditions: { chunks: [{ id: 0, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '3705010e14' }] },
  strings: { entries: [] } };
const loader = route => ({ kind: 6, reason: 'new-game', originMapId: null, targetMapId: 105, route });
function fixture(pack = 1) {
  const context = { mapsJson: { maps: [opening, { ...opening, id: 2 }] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } } };
  const s = new GameSession({ ...context, profile: createProfile(), gamePack: { id: pack } });
  return { s, context };
}
function reserve(s, route = 0) {
  const snapshot = s.startNewGame({ route, deferLoader: true });
  assert.equal(snapshot.mapId, null);
  assert.equal(snapshot.wait, 'loader');
  assert.deepEqual(s.pendingLoader, loader(route));
  assert.equal(s.delayTicks, 0);
  assert.equal(s.pendingRequest, null);
  assert.deepEqual(s.funcQueue, []);
  assert.deepEqual(s.drainEffects(), [], 'reservation cannot initialize a run or publish a map boundary');
}

for (const route of [0, 1]) test(`fresh loader route ${route} resets run banks only on the next Process, preserving profile and resetting useData (Approved ROP1-B129)`, () => {
  const { s } = fixture();
  setSwitchEvent(s.game, 9, 1); insertItem(s.game, 28);
  s.game.useData = [28, 3, 4]; s.game.clearCount = 1 - route;
  s.profile.endings = [1, 2, 4]; s.profile.options = [4, 1, 0, 2, 0];
  const priorGame = s.game, priorProfile = s.exportProfile();
  let entries = 0;
  const enterMap = s.enterMap.bind(s);
  s.enterMap = id => { entries += 1; return enterMap(id); };
  reserve(s, route);
  assert.equal(entries, 0);
  assert.equal(s.game, priorGame);
  assert.equal(getSwitchEvent(s.game, 9), 1);
  assert.equal(getSwitchEvent(s.game, 5), 0);
  assert.deepEqual(s.game.itemSlots, [28]);
  assert.equal(s.game.clearCount, 1 - route);
  assert.deepEqual(s.exportProfile(), priorProfile);
  s.tick();
  assert.equal(entries, 1);
  assert.notEqual(s.game, priorGame);
  assert.equal(s.mapId, 105);
  assert.equal(s.pendingLoader, null);
  assert.equal(s.game.clearCount, route);
  assert.equal(getSwitchEvent(s.game, 9), 0);
  assert.equal(getSwitchEvent(s.game, 5), 1);
  assert.deepEqual(s.game.itemSlots, []);
  // Approved ROP1-B129 (S11-02): the loader Process runs startNewGame, which
  // resets _useData to [-1,-1,-1] instead of retaining the pre-loader tuple.
  assert.deepEqual(s.game.useData, [-1, -1, -1]);
  assert.deepEqual(s.exportProfile(), priorProfile);
  assert.equal(s.wait, 'delay');
  assert.equal(s.delayTicks, 19, 'initial destination Render services the new delay exactly once');
  const effects = s.drainEffects();
  assert.deepEqual(effects[0], { type: 'frameBoundary', owner: 'loader', phase: 'initialized',
    ...loader(route), destinationRenderOwner: 'event', dialogueReadyAtRenderStart: false });
  assert.equal(effects.filter(e => e.type === 'newGame').length, 1);
  assert.equal(effects.filter(e => e.type === 'mapEnter').length, 1);
  s.tick();
  assert.equal(entries, 1);
  assert.equal(s.delayTicks, 18);
  assert.equal(s.drainEffects().some(e => e.type === 'frameBoundary' || e.type === 'newGame'), false);
});

test('pre-load input, incidental Render and non-Process helpers cannot consume loader6', () => {
  const { s } = fixture(); reserve(s);
  const held = s.serialize();
  s.cutDelay(); s.setSkipEvent(true); s.didRender(); s.tickNormal(); s.tickSkipping();
  assert.throws(() => s.advanceDialogue(), /not waiting/);
  assert.throws(() => s.loadMap(2), /busy/);
  assert.throws(() => s.exportCheckpoint(), /not idle/);
  assert.deepEqual(s.serialize(), held);
  assert.deepEqual(s.drainEffects(), []);
  s.tick();
  assert.equal(s.delayTicks, 19);
  assert.equal(s.skipping, false);
});

test('debug roundtrip preserves a null-map loader6 and initializes only the restored Process owner', () => {
  const { s, context } = fixture(); reserve(s, 1);
  const payload = s.serialize();
  const snapshot = s.snapshot(); snapshot.pendingLoader.route = 0;
  assert.equal(s.pendingLoader.route, 1);
  const restored = GameSession.deserialize(payload, context);
  assert.deepEqual(restored.serialize(), payload);
  assert.notEqual(restored.pendingLoader, payload.pendingLoader);
  restored.tick();
  assert.equal(restored.mapId, 105);
  assert.equal(restored.game.clearCount, 1);
  assert.equal(restored.delayTicks, 19);
  assert.equal(s.mapId, null);
  assert.deepEqual(s.pendingLoader, loader(1));
});

for (const [name, corrupt] of [
  ['missing reservation', p => { delete p.pendingLoader; }],
  ['wrong known target', p => { p.pendingLoader.targetMapId = 2; }],
  ['unknown target', p => { p.pendingLoader.targetMapId = 404; }],
  ['string target', p => { p.pendingLoader.targetMapId = '105'; }],
  ['non-null origin', p => { p.pendingLoader.originMapId = 2; }],
  ['non-null map', p => { p.mapId = 2; }],
  ['invalid route', p => { p.pendingLoader.route = 2; }],
  ['string route', p => { p.pendingLoader.route = '0'; }],
  ['missing route', p => { delete p.pendingLoader.route; }],
  ['extra union metadata', p => { p.pendingLoader.miniId = 0; }],
  ['wrong kind', p => { p.pendingLoader.kind = 7; }],
  ['wrong reason', p => { p.pendingLoader.reason = 'event-map'; }],
  ['old wait counter', p => { p.delayTicks = 1; }],
  ['old script queue', p => { p.funcQueue = [{ id: 1, pc: 0 }]; }],
]) test(`fresh-loader debug restore rejects ${name}`, () => {
  const { s, context } = fixture(); reserve(s);
  const payload = s.serialize(); corrupt(payload);
  assert.throws(() => GameSession.deserialize(payload, context));
});

test('invalid live fresh target fails before run reset or C0', () => {
  const { s } = fixture(); setSwitchEvent(s.game, 9, 1); reserve(s);
  const priorGame = s.game;
  s.pendingLoader.targetMapId = 2;
  assert.throws(() => s.serialize());
  assert.throws(() => s.tick());
  assert.equal(s.game, priorGame);
  assert.equal(getSwitchEvent(s.game, 9), 1);
  assert.equal(getSwitchEvent(s.game, 5), 0);
  assert.equal(s.mapId, null);
  assert.deepEqual(s.drainEffects(), []);
});

test('direct Pack1 bootstrap retains its immediate-map contract when deferLoader is omitted', () => {
  const { s } = fixture(); s.startNewGame({ route: 0 });
  assert.equal(s.mapId, 105);
  assert.equal(s.pendingLoader, null);
  assert.equal(s.delayTicks, 20);
  assert.equal(getSwitchEvent(s.game, 5), 1);
  assert.equal(s.drainEffects().some(e => e.type === 'frameBoundary'), false);
});

test('shared Pack2 startNewGame keeps immediate initialization even with deferLoader supplied', () => {
  // RoP2 owns a LoadFrame slot too (libroomofprey2.arm32:
  // LoadFrame_Process @0x5b6f8 / LoadFrame_setLoadWhat @0x5b598), so a live
  // pack-2 session carries pendingLoader with null as its EMPTY state. The
  // deferLoader title hand-off is pack 1's NewGameSub flow; pack 2 keeps the
  // immediate Loader6 initialization the host relies on.
  const { s } = fixture(2); s.startNewGame({ route: 0, deferLoader: true });
  assert.equal(s.mapId, 105);
  assert.equal(s.wait, 'delay');
  assert.equal(s.delayTicks, 20);
  assert.equal(Object.hasOwn(s.snapshot(), 'pendingLoader'), true,
    'pack 2 carries the native LoadFrame slot');
  assert.equal(s.snapshot().pendingLoader, null,
    'the pack-2 LoadFrame slot is empty after the immediate new game');
  assert.equal(s.drainEffects().some(e => e.type === 'frameBoundary'), false);
});
