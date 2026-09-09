import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession, MINIGAME_SUCCESS_FLAGS } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { getSwitchEvent, setSwitchEvent } from '../src/game/state.js';
import { isRoomIdle } from '../src/game/player-actions.js';

// Independent ARM contract: MiniGame_ExitMiniGame @54234 writes its success
// bit and selects LoadFrame kind7/origin before Finalize. MiniGame_Render
// @54dcc returns without painting; next outer LoadFrame_Process @4d728
// reloads the room. These synthetic scripts exercise the actual VM seam.
const map = (id, miniId) => ({
  id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
  conditions: { chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: '370501' },
    { id: 1, hex: `13${miniId.toString(16).padStart(2, '0')}370601` }] },
  strings: { entries: [] },
});
function fixture(miniId = 6, pack = 1) {
  const context = { mapsJson: { maps: [map(105, miniId), map(2, 0)] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } },
    nativeRandom: createPack1NativeRandom() };
  const s = new GameSession(context);
  if (pack !== 1) s.gamePack = { ...s.gamePack, id: pack };
  s.loadMap(105);
  assert.equal(s.inspect(1), true);
  s.tick();
  if (pack === 1) s.tick();
  assert.equal(s.wait, 'minigame');
  assert.deepEqual(s.pendingRequest, { type: 'minigame', id: miniId });
  setSwitchEvent(s.game, 5, 0); // Entry writer proves when reload actually runs.
  s.drainEffects();
  return { s, context };
}
const loader = () => ({ kind: 7, reason: 'minigame-exit', originMapId: 105, targetMapId: 105 });
const boundaries = effects => effects.filter(e => e.type === 'frameBoundary');
function reserve(s, id = 6, outcome = 'failure') {
  const snap = s.resolveMinigame({ id, outcome });
  assert.equal(snap.wait, 'loader'); assert.equal(s.mapId, 105);
  assert.deepEqual(s.pendingLoader, loader());
  assert.equal(s.pendingMapId, null); assert.equal(s.pendingRequest, null);
  assert.deepEqual(s.funcQueue, []); assert.equal(isRoomIdle(snap), false);
}

for (let id = 0; id <= 6; id++) for (const outcome of ['success', 'failure', 'return']) {
  test(`Pack1 mini${id} ${outcome}: ACK reserves origin loader7; next outer tick reloads exactly once`, () => {
    const { s } = fixture(id);
    let entries = 0;
    const enterMap = s.enterMap.bind(s);
    s.enterMap = mapId => { entries += 1; return enterMap(mapId); };
    reserve(s, id, outcome);
    assert.equal(entries, 0);
    assert.equal(getSwitchEvent(s.game, 5), 0, 'origin C0 has not rerun inside ACK');
    assert.equal(getSwitchEvent(s.game, 6), 0, 'discarded old opcode19 tail stays discarded');
    assert.equal(getSwitchEvent(s.game, MINIGAME_SUCCESS_FLAGS[id]), outcome === 'success' ? 1 : 0);
    const retired = s.drainEffects();
    assert.deepEqual(retired, [
      { type: 'minigameResult', mapId: 105, minigameId: id, outcome,
        flagSet: outcome === 'success' ? MINIGAME_SUCCESS_FLAGS[id] : null, originMap: 105 },
      { type: 'frameBoundary', owner: 'loader', phase: 'retired', ...loader() },
    ]);
    const held = s.serialize();
    s.tickNormal(); s.tickSkipping(); s.didRender(); s.setSkipEvent(true);
    assert.deepEqual(s.serialize(), held, 'helpers/paint acknowledgement/NullKey cannot consume loader');
    assert.deepEqual(s.drainEffects(), []);
    assert.throws(() => s.resolveMinigame({ id, outcome }), /not waiting for minigame/);
    s.tick();
    assert.equal(entries, 1); assert.equal(s.pendingLoader, null); assert.equal(s.wait, null);
    assert.equal(getSwitchEvent(s.game, 5), 1);
    assert.equal(getSwitchEvent(s.game, 6), 0);
    const initialized = s.drainEffects();
    assert.deepEqual(boundaries(initialized), [{ type: 'frameBoundary', owner: 'loader', phase: 'initialized',
      ...loader(), destinationRenderOwner: 'room', dialogueReadyAtRenderStart: false }]);
    assert.equal(initialized.filter(e => e.type === 'mapEnter').length, 1);
    assert.ok(initialized.findIndex(e => e.type === 'frameBoundary') < initialized.findIndex(e => e.type === 'mapEnter'));
    s.tick(); assert.equal(entries, 1); assert.deepEqual(boundaries(s.drainEffects()), []);
  });
}

test('mini exit retains scene paint/phase until actual origin initialization', () => {
  const { s } = fixture();
  s.pendingMapId = 2; // Loader8 may retain this old request while a mini runs.
  s.alpha = 210; s.game.titleCounter = 8; s.game.flashlight = true;
  s.effectSprite = { id: 0, seq: 0, frameCount: 4, counter: 2, frame: 2, mode: 1 };
  const retained = { camera: { ...s.camera }, cursor: { ...s.game.cursor }, cursorVisible: s.game.cursorVisible,
    titleCounter: s.game.titleCounter, alpha: s.alpha, effectSprite: { ...s.effectSprite } };
  reserve(s);
  assert.deepEqual({ camera: s.camera, cursor: s.game.cursor, cursorVisible: s.game.cursorVisible,
    titleCounter: s.game.titleCounter, alpha: s.alpha, effectSprite: s.effectSprite }, retained);
  s.didRender(); assert.equal(s.effectSprite.counter, 2); assert.equal(s.game.titleCounter, 8);
  s.tick(); assert.equal(s.alpha, -1); assert.equal(s.effectSprite, null);
  assert.equal(s.game.titleCounter, null); assert.equal(s.game.flashlight, false);
});

test('debug save roundtrip copies strict mini-exit loader and consumes only the restored owner', () => {
  const { s, context } = fixture(); reserve(s); s.drainEffects();
  assert.throws(() => s.exportCheckpoint(), /not idle/);
  const payload = s.serialize(), snap = s.snapshot(); snap.pendingLoader.targetMapId = 2;
  assert.equal(s.pendingLoader.targetMapId, 105);
  const restored = GameSession.deserialize(payload, context);
  assert.deepEqual(restored.serialize(), payload); assert.notEqual(restored.pendingLoader, payload.pendingLoader);
  restored.tick(); assert.equal(restored.pendingLoader, null); assert.equal(restored.wait, null);
  assert.equal(s.wait, 'loader'); assert.equal(getSwitchEvent(s.game, 5), 0);
});

for (const [name, corrupt] of [
  ['missing reservation', p => { delete p.pendingLoader; }],
  ['different known destination', p => { p.pendingLoader.targetMapId = 2; }],
  ['unknown destination', p => { p.pendingLoader.targetMapId = 404; }],
  ['string destination', p => { p.pendingLoader.targetMapId = '105'; }],
  ['different origin', p => { p.pendingLoader.originMapId = 2; }],
  ['stale map', p => { p.mapId = 2; }],
  ['kind8 mixture', p => { p.pendingLoader.kind = 8; }],
  ['unknown reason', p => { p.pendingLoader.reason = 'mini'; }],
  ['extra miniId', p => { p.pendingLoader.miniId = 6; }],
  ['extra outcome', p => { p.pendingLoader.outcome = 'success'; }],
  ['old pending map', p => { p.pendingMapId = 2; }],
  ['live request', p => { p.pendingRequest = { type: 'minigame', id: 6 }; }],
  ['old script tail', p => { p.funcQueue = [{ id: 1, pc: 0 }]; }],
  ['skip flag', p => { p.skipping = true; }],
  ['dialogue', p => { p.dialogue = { textId: 0 }; }],
  ['popup', p => { p.popup = { id: 1 }; }],
  ['choice', p => { p.select = { id: 'old' }; }],
  ['yield action', p => { p.yieldTo = { op: 19, id: 6 }; }],
  ['delay counter', p => { p.delayTicks = 1; }],
]) test(`mini-exit debug restore fails closed on ${name}`, () => {
  const { s, context } = fixture(); reserve(s);
  const payload = s.serialize(); corrupt(payload);
  assert.throws(() => GameSession.deserialize(payload, context));
});

for (const corrupt of [s => { s.pendingLoader.targetMapId = 2; }, s => { s.mapId = 2; },
  s => { s.pendingLoader.miniId = 6; }, s => { s.pendingMapId = 2; }, s => { s.pendingLoader = null; }]) {
  test('malformed live mini-exit loader fails before initialization and cannot be saved', () => {
    const { s } = fixture(); reserve(s); s.drainEffects(); corrupt(s);
    assert.throws(() => s.serialize()); assert.throws(() => s.tick());
    assert.equal(getSwitchEvent(s.game, 5), 0); assert.deepEqual(s.drainEffects(), []);
  });
}

test('invalid ACKs leave the actual mini, flags and effects untouched', () => {
  const { s } = fixture();
  const before = s.serialize();
  for (const result of [null, { id: 5, outcome: 'success' }, { id: '6', outcome: 'success' },
    { id: 6, outcome: 'cheat' }, { id: 6, outcome: null }]) {
    assert.throws(() => s.resolveMinigame(result));
    assert.deepEqual(s.serialize(), before); assert.deepEqual(s.drainEffects(), []);
  }
});

test('failure reload can reenter the same mini without replaying the abandoned event tail', () => {
  const { s } = fixture(); reserve(s); s.tick(); s.drainEffects();
  assert.equal(s.inspect(1), true); s.tick(); s.tick();
  assert.deepEqual(s.pendingRequest, { type: 'minigame', id: 6 });
  assert.equal(s.wait, 'minigame'); assert.equal(getSwitchEvent(s.game, 6), 0);
  reserve(s, 6, 'success'); s.tick();
  assert.equal(getSwitchEvent(s.game, 109), 1); assert.equal(getSwitchEvent(s.game, 6), 0);
});

test('explicit cancellation or new map entry invalidates old exit reservation without consuming it', () => {
  for (const reset of [s => s.startNewGame(), s => s.enterMap(2), s => s.endEventToIdle()]) {
    const { s } = fixture(); reserve(s); s.drainEffects();
    assert.throws(() => s.loadMap(2), /busy/); assert.throws(() => s.returnToMenu(), /pending loader/);
    reset(s); assert.equal(s.pendingLoader, null);
    assert.equal(boundaries(s.drainEffects()).some(e => e.phase === 'initialized'), false);
  }
});

test('timeout keeps the separate gameover9 host request and never reserves origin loader7', () => {
  const { s } = fixture();
  s.resolveMinigame({ id: 6, outcome: 'timeout' });
  assert.equal(s.wait, 'gameover'); assert.deepEqual(s.pendingRequest, { type: 'gameover', id: 0 });
  assert.equal(s.pendingLoader, null); assert.equal(getSwitchEvent(s.game, 110), 1);
  assert.equal(getSwitchEvent(s.game, 109), 0); assert.deepEqual(s.game.timer, { minutes: 0, running: false });
  assert.deepEqual(boundaries(s.drainEffects()), []);
});

for (const pack of [2, 3, 4]) test(`shared Pack${pack} canary retains immediate origin reload`, () => {
  const { s } = fixture(0, pack);
  s.resolveMinigame({ id: 0, outcome: 'success' });
  assert.equal(s.wait, null); assert.equal(getSwitchEvent(s.game, 5), 1);
  // S01-07: pack 2 owns the native LoadFrame slot (LoadFrame_setLoadWhat
  // @0x5b598 / LoadFrame_Process @0x5b6f8; MiniGame_ExitMiniGame @0x67f48
  // writes it), so its snapshot always carries pendingLoader with 0/empty =
  // null; packs 3-6 keep the old shape.
  if (pack === 2) { assert.equal(Object.hasOwn(s.snapshot(), 'pendingLoader'), true); assert.equal(s.snapshot().pendingLoader, null); }
  else assert.equal(Object.hasOwn(s.snapshot(), 'pendingLoader'), false);
  const effects = s.drainEffects();
  assert.equal(effects.filter(e => e.type === 'mapEnter').length, 1); assert.deepEqual(boundaries(effects), []);
});
