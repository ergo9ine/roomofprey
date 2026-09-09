import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession, GAMEOVER_RETRY_MAP } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';
import { getSwitchChar, getSwitchEvent, getSwitchKeyword, getSwitchQuest,
  insertItem, setSwitchChar, setSwitchEvent, setSwitchKeyword, setSwitchQuest } from '../src/game/state.js';
import { isRoomIdle } from '../src/game/player-actions.js';

// ARM GameOver_end @3e490 resets retry banks before @3e468 reserves loader7.
// The terminating Render retains its last GO image. Only the next public
// Process reaches onMsgLoadMap @4d728..73c and initializes map16/C0.
const map = (id, entryFlag) => ({
  id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
  conditions: { chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: `37${entryFlag.toString(16).padStart(2, '0')}01` },
    { id: 1, hex: '1200370601' }] },
  strings: { entries: [] },
});
function fixture({ pack = 1, clearCount = 0 } = {}) {
  const context = { mapsJson: { maps: [map(19, 4), map(16, 5), map(105, 7), map(2, 8)] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } },
    nativeRandom: createPack1NativeRandom() };
  const s = new GameSession({ ...context, clearCount });
  if (pack !== 1) s.gamePack = { ...s.gamePack, id: pack };
  s.loadMap(19); assert.equal(s.inspect(1), true); s.tick();
  assert.equal(s.wait, 'gameover'); assert.deepEqual(s.pendingRequest, { type: 'gameover', id: 0 });
  s.drainEffects(); return { s, context };
}
const loader = () => ({ kind: 7, reason: 'gameover-retry', originMapId: 19, targetMapId: 16 });
const boundaries = effects => effects.filter(e => e.type === 'frameBoundary');
function reserve(s) {
  const snap = s.resolveGameOver();
  assert.equal(snap.mapId, 19); assert.equal(snap.wait, 'loader');
  assert.deepEqual(s.pendingLoader, loader());
  assert.equal(s.pendingRequest, null); assert.equal(s.pendingMapId, null);
  assert.deepEqual(s.funcQueue, []); assert.equal(isRoomIdle(snap), false);
}

test('Pack1 GO0 reserves map16; only next outer tick consumes loader7 once', () => {
  const { s } = fixture(); let entries = 0;
  const enterMap = s.enterMap.bind(s);
  s.enterMap = id => { entries += 1; return enterMap(id); };
  reserve(s); assert.equal(entries, 0);
  assert.equal(getSwitchEvent(s.game, 5), 0, 'retry C0 has not run inside GO completion');
  assert.equal(getSwitchEvent(s.game, 6), 0, 'old opcode18 tail is discarded');
  assert.deepEqual(s.drainEffects(), [
    { type: 'gameoverResolve', mapId: 19, kind: 0 },
    { type: 'frameBoundary', owner: 'loader', phase: 'retired', ...loader() },
  ]);
  const held = s.serialize();
  s.tickNormal(); s.tickSkipping(); s.didRender(); s.setSkipEvent(true);
  assert.deepEqual(s.serialize(), held, 'render/skip helpers cannot consume Process-owned loader');
  assert.deepEqual(s.drainEffects(), []);
  assert.throws(() => s.resolveGameOver(), /not waiting for game over/);
  assert.deepEqual(s.serialize(), held, 'duplicate completion cannot reset banks or replace the owner');
  s.tick(); assert.equal(entries, 1); assert.equal(s.mapId, GAMEOVER_RETRY_MAP);
  assert.equal(s.wait, null); assert.equal(s.pendingLoader, null);
  assert.equal(getSwitchEvent(s.game, 5), 1); assert.equal(getSwitchEvent(s.game, 6), 0);
  const initialized = s.drainEffects();
  assert.deepEqual(boundaries(initialized), [{ type: 'frameBoundary', owner: 'loader', phase: 'initialized',
    ...loader(), destinationRenderOwner: 'room', dialogueReadyAtRenderStart: false }]);
  assert.equal(initialized.filter(e => e.type === 'mapEnter').length, 1);
  assert.ok(initialized.findIndex(e => e.type === 'frameBoundary') < initialized.findIndex(e => e.type === 'mapEnter'));
  s.tick(); assert.equal(entries, 1); assert.deepEqual(boundaries(s.drainEffects()), []);
});

for (const clearCount of [0, 1]) test(`GO0 reset occurs at reservation; unrelated banks survive (route ${clearCount})`, () => {
  const { s } = fixture({ clearCount });
  for (const id of [69, 70, 97, 98, 110, 112, 123, 124, 127, 128, 129]) setSwitchEvent(s.game, id, 1);
  for (const id of [0, 1, 21, 22, 25, 26]) setSwitchQuest(s.game, id, 2);
  for (const id of [36, 37, 44, 45, 69, 70]) setSwitchKeyword(s.game, id, 2);
  setSwitchChar(s.game, 12, 2); setSwitchChar(s.game, 21, 2); setSwitchChar(s.game, 22, 3);
  for (const item of [28, 29, 30, 43, 44]) insertItem(s.game, item);
  for (const id of [16, 17, 18, 19, 20, 21]) s.game.npcSwitches[String(id)] = { 0: 2, 7: 3, 8: 1 };
  s.game.useData = [28, 0, 0]; s.game.underBytes = [0x81]; s.game.minimapBytes = [0x42];
  s.profile.endings = [1, 2, 4]; s.profile.options = [4, 1, 0, 2, 0];
  const profile = s.exportProfile(); const game = s.game;
  reserve(s); assert.equal(s.game, game, 'partial retry does not replace the run');
  assert.equal(s.game.clearCount, clearCount); assert.deepEqual(s.exportProfile(), profile);
  assert.deepEqual(s.game.itemSlots, [28, 44]); assert.deepEqual(s.game.useData, [28, 0, 0]);
  assert.deepEqual(s.game.underBytes, [0x81]); assert.deepEqual(s.game.minimapBytes, [0x42]);
  for (const id of [70, 97, 112, 128]) assert.equal(getSwitchEvent(s.game, id), 0);
  for (const id of [69, 98, 110, 123, 129]) assert.equal(getSwitchEvent(s.game, id), 1);
  for (const id of [124, 127]) assert.equal(getSwitchEvent(s.game, id), clearCount ? 0 : 1);
  assert.equal(getSwitchQuest(s.game, 0), 0);
  for (const id of [1, 21, 26]) assert.equal(getSwitchQuest(s.game, id), 2);
  for (const id of [22, 25]) assert.equal(getSwitchQuest(s.game, id), clearCount ? 0 : 2);
  for (const id of [37, 44]) assert.equal(getSwitchKeyword(s.game, id), 0);
  for (const id of [36, 45]) assert.equal(getSwitchKeyword(s.game, id), 2);
  // Approved ROP1-B281 (S02-06): the second-cycle retry resets keyword 70
  // together with 69; both keep their state in the first cycle.
  assert.equal(getSwitchKeyword(s.game, 70), clearCount ? 0 : 2);
  assert.equal(getSwitchKeyword(s.game, 69), clearCount ? 0 : 2);
  // Approved ROP1-B279 (S02-04): the second-cycle retry restores 정은영 to
  // row 11, not row 12. Approved ROP1-B280 (S02-05): the first-cycle retry
  // restores rows 10 and 21. This catalog-free fixture models the degraded
  // mode (no profile clearing), so rows 12/22 keep their armed states.
  assert.equal(getSwitchChar(s.game, 12), 2);
  assert.equal(getSwitchChar(s.game, 21), 1);
  assert.equal(getSwitchChar(s.game, 11), clearCount ? 1 : 0);
  assert.equal(getSwitchChar(s.game, 10), clearCount ? 0 : 1);
  assert.equal(getSwitchChar(s.game, 22), 3);
  // Approved ROP1-B278 (S02-03): the retry also resets map 21's sprite motions.
  for (const id of [17, 18, 19, 20, 21]) assert.deepEqual(s.game.npcSwitches[String(id)], { 0: 0, 7: 0, 8: 1 });
  assert.deepEqual(s.game.npcSwitches['16'], { 0: 2, 7: 3, 8: 1 });
  assert.equal(getSwitchEvent(s.game, 5), 0, 'reset happened but target entry has not');
});

test('reservation preserves scene state until initialization and clears stale event admission', () => {
  const { s } = fixture();
  s.alpha = 210; s.game.titleCounter = 8; s.game.flashlight = true;
  s.effectSprite = { id: 0, seq: 0, frameCount: 4, counter: 2, frame: 2, mode: 1 };
  s.pendingMapId = 2; s.skipping = true; s.delayTicks = 7;
  const retained = { camera: { ...s.camera }, cursor: { ...s.game.cursor }, cursorVisible: s.game.cursorVisible,
    titleCounter: s.game.titleCounter, alpha: s.alpha, effectSprite: { ...s.effectSprite } };
  reserve(s); assert.equal(s.delayTicks, 0); assert.equal(s.skipping, false); assert.equal(s.yieldTo, null);
  assert.deepEqual({ camera: s.camera, cursor: s.game.cursor, cursorVisible: s.game.cursorVisible,
    titleCounter: s.game.titleCounter, alpha: s.alpha, effectSprite: s.effectSprite }, retained);
  s.didRender(); assert.equal(s.effectSprite.counter, 2); assert.equal(s.game.titleCounter, 8);
  s.tick(); assert.equal(s.alpha, -1); assert.equal(s.effectSprite, null);
  assert.equal(s.game.titleCounter, null); assert.equal(s.game.flashlight, false);
});

test('debug roundtrip copies the strict reservation; next restored Process initializes it', () => {
  const { s, context } = fixture(); reserve(s); s.drainEffects();
  assert.throws(() => s.exportCheckpoint(), /not idle/);
  const payload = s.serialize(); const snap = s.snapshot(); snap.pendingLoader.targetMapId = 2;
  assert.equal(s.pendingLoader.targetMapId, 16);
  const restored = GameSession.deserialize(payload, context);
  assert.deepEqual(restored.serialize(), payload); assert.notEqual(restored.pendingLoader, payload.pendingLoader);
  restored.tick(); assert.equal(restored.mapId, 16); assert.equal(restored.pendingLoader, null);
  assert.equal(s.wait, 'loader'); assert.equal(s.mapId, 19); assert.equal(getSwitchEvent(s.game, 5), 0);
});

for (const [name, corrupt] of [
  ['missing reservation', p => { delete p.pendingLoader; }],
  ['different known target', p => { p.pendingLoader.targetMapId = 2; }],
  ['unknown target', p => { p.pendingLoader.targetMapId = 404; }],
  ['string target', p => { p.pendingLoader.targetMapId = '16'; }],
  ['origin mismatch', p => { p.pendingLoader.originMapId = 2; }],
  ['stale map', p => { p.mapId = 2; }],
  ['wrong kind', p => { p.pendingLoader.kind = 8; }],
  ['unknown reason', p => { p.pendingLoader.reason = 'retry'; }],
  ['extra kind metadata', p => { p.pendingLoader.gameOverId = 0; }],
  ['old pending map', p => { p.pendingMapId = 2; }],
  ['live GO request', p => { p.pendingRequest = { type: 'gameover', id: 0 }; }],
  ['old script tail', p => { p.funcQueue = [{ id: 1, pc: 0 }]; }],
  ['skip flag', p => { p.skipping = true; }],
  ['old dialogue', p => { p.dialogue = { textId: 0 }; }],
  ['old popup', p => { p.popup = { id: 1 }; }],
  ['old choice', p => { p.select = { id: 'old' }; }],
  ['yield action', p => { p.yieldTo = { op: 18, id: 0 }; }],
  ['delay counter', p => { p.delayTicks = 1; }],
]) test(`GO0 loader debug restore rejects ${name}`, () => {
  const { s, context } = fixture(); reserve(s); const payload = s.serialize(); corrupt(payload);
  assert.throws(() => GameSession.deserialize(payload, context));
});

test('invalid live retry target fails before C0 and cannot be serialized', () => {
  const { s } = fixture(); reserve(s); s.drainEffects(); s.pendingLoader.targetMapId = 2;
  assert.throws(() => s.serialize(), /retry must load map16/);
  assert.throws(() => s.tick(), /retry must load map16/);
  assert.equal(s.mapId, 19); assert.equal(getSwitchEvent(s.game, 5), 0); assert.deepEqual(s.drainEffects(), []);
});

test('pending retry blocks manual map/menu admission; explicit restart invalidates it', () => {
  const { s } = fixture(); reserve(s); s.drainEffects();
  assert.throws(() => s.loadMap(2), /busy/); assert.throws(() => s.returnToMenu(), /pending loader/);
  s.startNewGame(); assert.equal(s.pendingLoader, null); assert.equal(s.mapId, 105);
  assert.equal(boundaries(s.drainEffects()).some(e => e.phase === 'initialized'), false);
});

for (const pack of [2, 3, 4]) test(`shared Pack${pack} base-method canary retains immediate GO0 retry`, () => {
  const { s } = fixture({ pack }); s.resolveGameOver();
  assert.equal(s.mapId, 16); assert.equal(getSwitchEvent(s.game, 5), 1);
  // S01-07: pack 2 owns the native LoadFrame slot (LoadFrame_setLoadWhat
  // @0x5b598 / LoadFrame_Process @0x5b6f8), so its snapshot always carries
  // pendingLoader with 0/empty = null; packs 3-6 keep the old shape.
  if (pack === 2) { assert.equal(Object.hasOwn(s.snapshot(), 'pendingLoader'), true); assert.equal(s.snapshot().pendingLoader, null); }
  else assert.equal(Object.hasOwn(s.snapshot(), 'pendingLoader'), false);
  const effects = s.drainEffects(); assert.equal(effects.filter(e => e.type === 'mapEnter').length, 1);
  assert.deepEqual(boundaries(effects), []);
});

for (const kind of [1, 2, 3]) test(`Pack1 GO${kind} preserves its non-retry destination with the native loader boundary`, () => {
  const { s } = fixture(); s.pendingRequest = { type: 'gameover', id: kind };
  // A GO branch retires its caller before these existing terminal handoffs.
  s.funcQueue = [];
  s.resolveGameOver();
  if (kind === 2) {
    const creditsLoader = { kind: 10, reason: 'gameover-credits', originMapId: 19, gameOverId: 2 };
    assert.equal(s.wait, 'loader'); assert.equal(s.pendingRequest, null); assert.deepEqual(s.pendingLoader, creditsLoader);
    assert.deepEqual(boundaries(s.drainEffects()), [{ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...creditsLoader }]);
    s.tick(); assert.equal(s.pendingLoader, null);
    assert.deepEqual(boundaries(s.drainEffects()), [{ type: 'frameBoundary', owner: 'loader', phase: 'initialized',
      ...creditsLoader, destinationRenderOwner: 'credits', dialogueReadyAtRenderStart: false }]);
  } else if (kind === 1) {
    const nextcycleLoader = { kind: 6, reason: 'gameover-nextcycle', originMapId: 19, targetMapId: 105, route: 1 };
    assert.equal(s.mapId, 19); assert.equal(s.game.clearCount, 0); assert.equal(s.wait, 'loader');
    assert.deepEqual(s.pendingLoader, nextcycleLoader);
    assert.deepEqual(boundaries(s.drainEffects()), [{ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...nextcycleLoader }]);
    s.tick(); assert.equal(s.pendingLoader, null);
    assert.deepEqual(boundaries(s.drainEffects()), [{ type: 'frameBoundary', owner: 'loader', phase: 'initialized',
      ...nextcycleLoader, destinationRenderOwner: 'room', dialogueReadyAtRenderStart: false }]);
  } else {
    const menuLoader = { kind: 5, reason: 'gameover-menu', originMapId: 19, gameOverId: 3 };
    assert.equal(s.mapId, 19); assert.equal(s.wait, 'loader'); assert.deepEqual(s.pendingLoader, menuLoader);
    assert.deepEqual(boundaries(s.drainEffects()), [{ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...menuLoader }]);
    s.tick(); assert.equal(s.pendingLoader, null);
    assert.deepEqual(boundaries(s.drainEffects()), [{ type: 'frameBoundary', owner: 'loader', phase: 'initialized',
      ...menuLoader, destinationRenderOwner: 'main', dialogueReadyAtRenderStart: false }]);
  }
  if (kind === 1) { assert.equal(s.mapId, 105); assert.equal(s.game.clearCount, 1); }
  if (kind === 2) { assert.equal(s.mapId, 19); assert.equal(s.wait, 'credits'); assert.deepEqual(s.pendingRequest, { type: 'credits', gameOverId: 2 }); }
  if (kind === 3) { assert.equal(s.mapId, null); assert.equal(s.wait, null); }
});
