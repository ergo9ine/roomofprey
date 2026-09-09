import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { getSwitchEvent, setSwitchEvent, insertItem } from '../src/game/state.js';

// Public GO2 completion reserves loader10 at phase149. The next Process
// installs credits at phase150 without entering a map or resetting a textbox.
// Host frame/paint ownership and APK pixels are tested independently.
const map = id => ({ id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
  conditions: { chunks: [{ id: 0, hex: '00' }] },
  functions: { chunks: [{ id: 0, hex: '' }] }, strings: { entries: [] } });
const loader = originMapId => ({ kind: 10, reason: 'gameover-credits', originMapId, gameOverId: 2 });
function fixture({ origin = 33, pack = 1, kind = 2 } = {}) {
  const context = { mapsJson: { maps: [map(33), map(16), map(105)] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 240, h: 206 } } };
  const s = new GameSession(context);
  if (pack !== 1) s.gamePack = { ...s.gamePack, id: pack };
  if (origin !== null) s.loadMap(origin);
  // Same public method as the actual GO2 component replay; no wait/map writes.
  s.fireYieldAction({ op: 18, id: kind }); s.drainEffects();
  return { s, context };
}
function reserve(s) {
  const origin = s.mapId, snap = s.resolveGameOver();
  assert.equal(snap.mapId, origin); assert.equal(snap.wait, 'loader');
  assert.deepEqual(snap.pendingLoader, loader(origin)); assert.equal(snap.pendingRequest, null);
  assert.deepEqual(s.drainEffects(), [{ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...loader(origin) }]);
}

for (const origin of [33, null]) test(`GO2 origin ${origin}: only next tick installs credits exactly once`, () => {
  const { s } = fixture({ origin }); let entries = 0;
  const enter = s.enterMap.bind(s); s.enterMap = id => { entries++; return enter(id); };
  const game = s.game; setSwitchEvent(s.game, 9, 1); insertItem(s.game, 28);
  s.profile.endings = [1, 2, 4]; const profile = s.exportProfile();
  reserve(s); assert.equal(entries, 0); assert.equal(s.game, game);
  const held = s.serialize();
  s.cutDelay(); s.setSkipEvent(true); s.tickNormal(); s.tickSkipping(); s.didRender();
  assert.throws(() => s.advanceDialogue(), /not waiting/);
  assert.throws(() => s.resolveGameOver(), /not waiting/);
  assert.throws(() => s.loadMap(16), /busy/);
  assert.throws(() => s.returnToMenu(), /pending loader/);
  assert.throws(() => s.exportCheckpoint(), /not idle/);
  assert.deepEqual(s.serialize(), held); assert.deepEqual(s.drainEffects(), []);
  const snap = s.tick();
  assert.equal(entries, 0); assert.equal(snap.mapId, origin); assert.equal(snap.wait, 'credits');
  assert.equal(snap.pendingLoader, null); assert.deepEqual(snap.pendingRequest, { type: 'credits', gameOverId: 2 });
  assert.deepEqual(s.drainEffects(), [
    { type: 'frameBoundary', owner: 'loader', phase: 'initialized', ...loader(origin),
      destinationRenderOwner: 'credits', dialogueReadyAtRenderStart: false },
    { type: 'credits', mapId: origin, gameOverId: 2 },
  ]);
  assert.equal(s.game, game); assert.equal(getSwitchEvent(s.game, 9), 1);
  assert.deepEqual(s.game.itemSlots, [28]); assert.deepEqual(s.exportProfile(), profile);
  s.tick(); assert.equal(entries, 0); assert.deepEqual(s.drainEffects(), []);
  assert.throws(() => s.resolveGameOver(), /not waiting/);
  assert.throws(() => s.exportCheckpoint(), /not idle/);
});

test('GO2 reservation preserves scene state while discarding old event admission', () => {
  const { s } = fixture(); s.alpha = 210; s.game.titleCounter = 8;
  s.effectSprite = { id: 0, seq: 0, frameCount: 4, counter: 2, frame: 2, mode: 1 };
  s.delayTicks = 7; s.skipping = true; s.pendingMapId = 16;
  const retained = { alpha: s.alpha, effectSprite: { ...s.effectSprite }, title: s.game.titleCounter, camera: { ...s.camera } };
  reserve(s);
  assert.deepEqual(s.funcQueue, []); assert.equal(s.delayTicks, 0); assert.equal(s.skipping, false);
  assert.equal(s.pendingMapId, null); assert.equal(s.yieldTo, null);
  s.didRender();
  assert.deepEqual({ alpha: s.alpha, effectSprite: s.effectSprite, title: s.game.titleCounter, camera: s.camera }, retained);
  s.tick();
  assert.deepEqual({ alpha: s.alpha, effectSprite: s.effectSprite, title: s.game.titleCounter, camera: s.camera }, retained);
});

for (const origin of [33, null]) test(`GO2 origin ${origin}: debug reservation copies and resumes, never a room checkpoint`, () => {
  const { s, context } = fixture({ origin }); reserve(s);
  const payload = s.serialize(), snap = s.snapshot(); snap.pendingLoader.gameOverId = 0;
  assert.equal(s.pendingLoader.gameOverId, 2);
  const restored = GameSession.deserialize(payload, context);
  assert.deepEqual(restored.serialize(), payload); assert.notEqual(restored.pendingLoader, payload.pendingLoader);
  assert.throws(() => restored.exportCheckpoint(), /not idle/);
  restored.tick(); assert.equal(restored.wait, 'credits'); assert.equal(s.wait, 'loader');
  assert.equal(restored.drainEffects().filter(e => e.type === 'credits').length, 1);
});

for (const origin of [33, null]) test(`credits origin ${origin}: completion reserves loader5 until the next public tick`, () => {
  const { s, context } = fixture({ origin }); reserve(s); s.tick(); s.drainEffects();
  const game = s.game, profile = s.exportProfile();
  const request = { kind: 5, reason: 'credits-menu', originMapId: origin, gameOverId: 2 };
  s.resolveCredits();
  assert.equal(s.mapId, origin);
  assert.equal(s.wait, 'loader');
  assert.equal(s.pendingRequest, null);
  assert.deepEqual(s.pendingLoader, request);
  assert.equal(s.game, game);
  assert.deepEqual(s.exportProfile(), profile);
  assert.deepEqual(s.drainEffects(), [{ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...request }]);
  assert.throws(() => s.resolveCredits(), /not waiting/);
  const payload = s.serialize(), restored = GameSession.deserialize(payload, context);
  s.tickNormal(); s.didRender();
  assert.deepEqual(s.serialize(), payload);
  restored.tick();
  assert.equal(restored.mapId, null);
  assert.equal(restored.wait, null);
  assert.deepEqual(restored.drainEffects(), [
    { type: 'frameBoundary', owner: 'loader', phase: 'initialized', ...request,
      destinationRenderOwner: 'main', dialogueReadyAtRenderStart: false },
    { type: 'menu', mapId: null, gameOverId: 2 },
  ]);
  s.tick();
  assert.equal(s.mapId, null);
  s.drainEffects(); s.tick();
  assert.deepEqual(s.drainEffects(), []);
});

test('credits completion rejects an unrelated request and invalid loader identity', () => {
  const { s, context } = fixture();
  assert.throws(() => s.resolveCredits(), /not waiting/);
  reserve(s); s.tick(); s.drainEffects();
  s.pendingRequest.gameOverId = 3;
  assert.throws(() => s.resolveCredits(), /not waiting/);
  s.pendingRequest.gameOverId = 2; s.resolveCredits();
  const payload = s.serialize(); payload.pendingLoader.gameOverId = 3;
  assert.throws(() => GameSession.deserialize(payload, context), /invalid credits loader/);
});

for (const [name, corrupt] of [
  ['missing request', p => { delete p.pendingLoader; }],
  ['wrong kind', p => { p.pendingLoader.kind = 8; }],
  ['wrong reason', p => { p.pendingLoader.reason = 'credits'; }],
  ['wrong gameOverId', p => { p.pendingLoader.gameOverId = 1; }],
  ['string gameOverId', p => { p.pendingLoader.gameOverId = '2'; }],
  ['extra target', p => { p.pendingLoader.targetMapId = 33; }],
  ['different origin', p => { p.pendingLoader.originMapId = 16; }],
  ['unknown origin', p => { p.mapId = p.pendingLoader.originMapId = 404; }],
  ['mapless mismatch', p => { p.mapId = null; }],
  ['pending map', p => { p.pendingMapId = 16; }],
  ['live request', p => { p.pendingRequest = { type: 'credits', gameOverId: 2 }; }],
  ['live script', p => { p.funcQueue = [{ id: 0, pc: 0 }]; }],
  ['skip', p => { p.skipping = true; }],
  ['delay', p => { p.delayTicks = 1; }],
  ['dialogue', p => { p.dialogue = { textId: 0 }; }],
  ['popup', p => { p.popup = { id: 0 }; }],
  ['choice', p => { p.select = { id: 'stale' }; }],
  ['yield', p => { p.yieldTo = { op: 18, id: 2 }; }],
]) test(`GO2 debug loader rejects ${name}`, () => {
  const { s, context } = fixture(); reserve(s); const payload = s.serialize(); corrupt(payload);
  assert.throws(() => GameSession.deserialize(payload, context));
});

test('invalid live GO2 loader cannot emit credits or serialize', () => {
  const { s } = fixture({ origin: null }); reserve(s); s.pendingLoader.gameOverId = 3;
  assert.throws(() => s.serialize(), /invalid credits loader/);
  assert.throws(() => s.tick(), /invalid credits loader/);
  assert.equal(s.wait, 'loader'); assert.deepEqual(s.drainEffects(), []);
});

for (const pack of [2, 3, 4]) test(`Pack${pack} shared base-method canary retains immediate GO2 credits`, () => {
  const { s } = fixture({ pack }); const snap = s.resolveGameOver();
  assert.equal(snap.wait, 'credits');
  // S01-07: pack 2 owns the native LoadFrame slot (LoadFrame_setLoadWhat
  // @0x5b598 / LoadFrame_Process @0x5b6f8; GameFrame_freeGameOver @0x43788
  // writes it), so its snapshot carries pendingLoader with 0/empty = null.
  // Packs 3-6 keep the shared base shape without the slot.
  if (pack === 2) { assert.equal(Object.hasOwn(snap, 'pendingLoader'), true); assert.equal(snap.pendingLoader, null); }
  else assert.equal(Object.hasOwn(snap, 'pendingLoader'), false);
  assert.deepEqual(snap.pendingRequest, { type: 'credits', gameOverId: 2 });
  assert.deepEqual(s.drainEffects(), [{ type: 'credits', mapId: 33, gameOverId: 2 }]);
});

for (const kind of [0, 1, 3]) test(`Pack1 GO${kind} keeps its non-credits destination through its native loader`, () => {
  const { s } = fixture({ kind }); s.resolveGameOver();
  if (kind === 0) { assert.equal(s.wait, 'loader'); assert.equal(s.pendingLoader.kind, 7); s.tick(); assert.equal(s.mapId, 16); }
  if (kind === 1) {
    assert.equal(s.mapId, 33); assert.equal(s.game.clearCount, 0); assert.equal(s.wait, 'loader');
    assert.deepEqual(s.pendingLoader, { kind: 6, reason: 'gameover-nextcycle', originMapId: 33, targetMapId: 105, route: 1 });
    s.tick(); assert.equal(s.mapId, 105); assert.equal(s.game.clearCount, 1); assert.equal(s.pendingLoader, null);
  }
  if (kind === 3) {
    assert.equal(s.mapId, 33); assert.equal(s.wait, 'loader');
    assert.deepEqual(s.pendingLoader, { kind: 5, reason: 'gameover-menu', originMapId: 33, gameOverId: 3 });
    s.tick(); assert.equal(s.mapId, null); assert.equal(s.wait, null); assert.equal(s.pendingLoader, null);
  }
  assert.equal(s.drainEffects().some(e => e.type === 'credits'), false);
});
