import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { isRoomIdle } from '../src/game/player-actions.js';
import { forkSession, stateKey } from '../tools/rop-audit/rop1-route-branches-review.mjs';

// ARM-derived owner stages, not a synthetic claim of full guest parity:
// EventMgr_tickEvent op19 @395e4 -> LoadMini/TimerPause/loadWhat8,
// endEvent(0) @395ec -> initTextBox, current Render returns with no paint;
// NEXT outer Process @4d7ec -> LoadRes/Initialize -> MiniGame Render.
const map = (id, code) => ({ id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
  conditions: { chunks: [{ id: 0, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: code }] },
  strings: { entries: [] } });
function fixture(id = 0, { code = `13${id.toString(16).padStart(2, '0')}370601`, pack = 1 } = {}) {
  const context = { mapsJson: { maps: [map(105, code), map(2, '')] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } }, nativeRandom: createPack1NativeRandom() };
  const s = new GameSession(context);
  if (pack !== 1) s.gamePack = { ...s.gamePack, id: pack }; // shared VM scope canary, not another APK
  s.loadMap(105); s.drainEffects();
  return { s, context };
}
const loader = id => ({ kind: 8, reason: 'event-minigame', originMapId: 105, miniId: id });
const boundary = effects => effects.filter(e => e.type === 'frameBoundary');
function reserve(s, id) {
  assert.equal(s.wait, 'yieldTo'); s.tick();
  assert.equal(s.wait, 'loader'); assert.deepEqual(s.pendingLoader, loader(id));
  assert.equal(s.pendingRequest, null); assert.equal(s.skipping, false);
  assert.deepEqual(s.funcQueue, []); assert.equal(isRoomIdle(s.snapshot()), false);
}

for (let id = 0; id <= 6; id++) {
  for (const skip of [false, true]) test(`Pack1 mini${id} ${skip ? 'skip' : 'normal'} reserves loader8 and only next public tick initializes once`, () => {
    const { s } = fixture(id); if (skip) s.setSkipEvent(true);
    reserve(s, id);
    const retired = s.drainEffects();
    assert.deepEqual(boundary(retired), [{ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...loader(id) }]);
    assert.equal(retired.some(e => e.type === 'minigame' || e.type === 'mapEnter'), false);
    const held = s.serialize();
    s.tickNormal(); s.tickSkipping(); s.didRender(); s.setSkipEvent(true);
    assert.deepEqual(s.serialize(), held, 'helpers/paint acknowledgement/NullKey cannot consume or alter loader');
    assert.deepEqual(s.drainEffects(), []);
    s.tick();
    assert.equal(s.wait, 'minigame'); assert.equal(s.pendingLoader, null);
    assert.deepEqual(s.pendingRequest, { type: 'minigame', id }); assert.equal(s.mapId, 105);
    assert.deepEqual(boundary(s.drainEffects()), [{ type: 'frameBoundary', owner: 'loader', phase: 'initialized',
      ...loader(id), destinationRenderOwner: 'minigame', dialogueReadyAtRenderStart: false }]);
    assert.equal((s.game.eventBytes[0] ?? 0) & (1 << 6), 0, 'old opcode19 tail remains discarded');
    const ready = s.serialize(); s.tick(); s.tickNormal(); s.tickSkipping();
    assert.deepEqual(s.serialize(), ready); assert.deepEqual(s.drainEffects(), []);
  });
}

test('loader8 holds sprite/title paint state and original cursor, overlay, and pending map', () => {
  const { s } = fixture(4, { code: '19021304370601' });
  assert.equal(s.wait, 'yield'); s.tick(); assert.equal(s.wait, 'yieldTo');
  assert.equal(s.pendingMapId, 2);
  s.alpha = 210; s.effectSprite = { id: 0, seq: 0, frameCount: 4, counter: 2, frame: 2, mode: 1 };
  s.game.titleCounter = 8;
  const cursor = s.game.cursorVisible;
  reserve(s, 4); s.drainEffects();
  assert.equal(s.pendingMapId, 2); assert.equal(s.alpha, 210); assert.equal(s.game.cursorVisible, cursor);
  s.didRender(); assert.equal(s.effectSprite.counter, 2); assert.equal(s.game.titleCounter, 8);
  s.tick(); assert.equal(s.pendingMapId, 2); assert.equal(s.alpha, 210);
});

test('strict debug continuation restores independent loader8; checkpoint slot export stays forbidden', () => {
  const { s, context } = fixture(6); reserve(s, 6); s.drainEffects();
  const payload = s.serialize(), copy = s.snapshot(); copy.pendingLoader.miniId = 0;
  assert.equal(s.pendingLoader.miniId, 6);
  const restored = GameSession.deserialize(payload, context);
  assert.deepEqual(restored.serialize(), payload); assert.notEqual(restored.pendingLoader, payload.pendingLoader);
  assert.throws(() => s.exportCheckpoint(), /not idle/);
  const fork = forkSession(s); assert.equal(stateKey(fork), stateKey(s));
  assert.notEqual(fork.pendingLoader, s.pendingLoader);
  restored.tick(); assert.deepEqual(restored.pendingRequest, { type: 'minigame', id: 6 });
  assert.equal(s.wait, 'loader', 'restoring another continuation cannot consume original owner');
});

for (const [name, corrupt] of [
  ['absent payload', p => { delete p.pendingLoader; }],
  ['mini ID7', p => { p.pendingLoader.miniId = 7; }],
  ['negative mini', p => { p.pendingLoader.miniId = -1; }],
  ['fraction mini', p => { p.pendingLoader.miniId = 1.5; }],
  ['string mini', p => { p.pendingLoader.miniId = '0'; }],
  ['extra phase', p => { p.pendingLoader.frame = 1; }],
  ['map-loader mixture', p => { p.pendingLoader.targetMapId = 2; }],
  ['wrong kind', p => { p.pendingLoader.kind = 7; }],
  ['wrong reason', p => { p.pendingLoader.reason = 'event-map'; }],
  ['wrong origin', p => { p.pendingLoader.originMapId = 2; }],
  ['live request', p => { p.pendingRequest = { type: 'minigame', id: 0 }; }],
  ['live dialogue', p => { p.dialogue = { textId: 0 }; }],
  ['queue not drained', p => { p.funcQueue = [{ id: 1, pc: 0 }]; }],
  ['skip carried', p => { p.skipping = true; }],
  ['leftover yield action', p => { p.yieldTo = { op: 19, id: 0 }; }],
  ['unknown retained map', p => { p.pendingMapId = 404; }],
]) test(`loader8 restore fails closed on ${name}`, () => {
  const { s, context } = fixture(); reserve(s, 0);
  const payload = s.serialize(); corrupt(payload);
  assert.throws(() => GameSession.deserialize(payload, context));
});

for (const corrupt of [s => { s.pendingLoader.miniId = 7; }, s => { s.mapId = 2; },
  s => { s.pendingRequest = { type: 'minigame', id: 0 }; }, s => { s.pendingLoader = null; }]) {
  test('malformed live loader fails before initialization/effects and cannot be serialized', () => {
    const { s } = fixture(); reserve(s, 0); s.drainEffects(); corrupt(s);
    assert.throws(() => s.serialize()); assert.throws(() => s.tick());
    assert.equal(s.wait, 'loader'); assert.deepEqual(s.drainEffects(), []);
  });
}

test('new-game, explicit map entry and event cancellation discard the pending loader without initializing', () => {
  for (const reset of [s => s.startNewGame(), s => s.enterMap(2), s => s.endEventToIdle()]) {
    const { s } = fixture(); reserve(s, 0); s.drainEffects();
    assert.throws(() => s.loadMap(2), /busy/);
    assert.throws(() => s.returnToMenu(), /pending loader/);
    assert.throws(() => s.resolveMinigame({ id: 0, outcome: 'success' }), /not waiting/);
    reset(s); assert.equal(s.pendingLoader, null);
    assert.equal(s.drainEffects().some(e => e.type === 'frameBoundary' && e.phase === 'initialized'), false);
  }
});

for (const id of [-1, 7, 1.5, NaN]) test(`invalid opcode19 ID ${String(id)} fails before reservation`, () => {
  const { s } = fixture();
  assert.throws(() => s.fireYieldAction({ op: 19, id }));
  assert.equal(s.pendingLoader, null); assert.equal(s.pendingRequest, null); assert.deepEqual(s.drainEffects(), []);
});

for (const pack of [2, 3]) test(`shared Pack${pack} control retains immediate existing mini handoff; no Pack1 loader state`, () => {
  const { s } = fixture(0, { pack }); s.tick();
  assert.equal(s.wait, 'minigame'); assert.deepEqual(s.pendingRequest, { type: 'minigame', id: 0 });
  assert.deepEqual(boundary(s.drainEffects()), []);
  // S01-07: pack 2 owns the native LoadFrame slot (LoadFrame_setLoadWhat
  // @0x5b598 / LoadFrame_Process @0x5b6f8; MiniGame_LoadMiniGame @0x67d18
  // writes it), so its snapshot always carries pendingLoader with 0/empty =
  // null; pack 3 keeps the old shape. No Pack1 loader state in either.
  if (pack === 2) { assert.equal(Object.hasOwn(s.snapshot(), 'pendingLoader'), true); assert.equal(s.snapshot().pendingLoader, null); }
  else assert.equal(Object.hasOwn(s.snapshot(), 'pendingLoader'), false);
});
