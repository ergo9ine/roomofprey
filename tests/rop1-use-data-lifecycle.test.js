// VM lifecycle regression for the original Pack1 process-global _useData.
// Empty synthetic maps isolate lifecycle operations; these are not route proofs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { createGameState, initUseData, insertItem, setUseItemSlot, setUseChar } from '../src/game/state.js';

function map(id, gameOver = false) {
  return { id, imageId: 0, doors: [],
    conditions: { chunks: [{ id: 0, hex: gameOver ? '01' : '' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: gameOver ? '1201' : '' }] },
    strings: { entries: [] } };
}
const deps = { mapsJson: { maps: [map(105), map(900), map(901, true)] },
  spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } } };
const fresh = options => new GameSession({ ...deps, ...options });
function arm(session) {
  insertItem(session.game, 7);
  setUseItemSlot(session.game, 0);
  setUseChar(session.game, 3);
  assert.deepEqual(session.game.useData, [7, 0, 3]);
}

test('Pack1 cold tuple starts at [-1, -1, -1], map transition resets it', () => {
  const s = fresh();
  assert.deepEqual(s.game.useData, [-1, -1, -1]);
  s.loadMap(900);
  assert.deepEqual(s.game.useData, [-1, -1, -1]);
  arm(s);
  assert.deepEqual(s.game.useData, [7, 0, 3]);
  s.loadMap(901);
  assert.deepEqual(s.game.useData, [-1, -1, -1], 'room change resets useData');
  s.startNewGame();
  assert.deepEqual(s.game.useData, [-1, -1, -1], 'new game starts from reset tuple');
  assert.deepEqual(createGameState().useData, [-1, -1, -1], 'shared state factory stays unchanged');
});

test('Pack1 host tuple option validates three signed bytes and makes a defensive copy', () => {
  const tuple = [-128, 0, 127], s = fresh({ nativeUseData: tuple });
  assert.deepEqual(s.game.useData, tuple);
  assert.notEqual(s.game.useData, tuple);
  tuple[0] = 4;
  assert.equal(s.game.useData[0], -128);
  s.game.useData[2] = 2;
  assert.equal(tuple[2], 127);
  for (const invalid of [null, {}, [], [0, 0], [0, 0, 0, 0]]) {
    assert.throws(() => fresh({ nativeUseData: invalid }), /nativeUseData must be a 3-tuple/);
  }
  for (const invalid of [[-129, 0, 0], [128, 0, 0], [0, 1.5, 0], [0, NaN, 0], [0, '1', 0], new Array(3)]) {
    assert.throws(() => fresh({ nativeUseData: invalid }), /nativeUseData must hold signed bytes/);
  }
});

for (const route of [0, 1]) test(`Pack1 new-game route${route} resets inventory and resets process tuple to [-1, -1, -1]`, () => {
  const s = fresh(); arm(s);
  s.startNewGame({ route });
  assert.equal(s.game.clearCount, route);
  assert.deepEqual(s.game.itemSlots, []);
  assert.deepEqual(s.game.useData, [-1, -1, -1]);
});

test('Pack1 GO1 reaches loader6 new-cycle semantics with useData reset to [-1, -1, -1]', () => {
  const s = fresh(); arm(s);
  s.loadMap(901); s.tick();
  assert.equal(s.wait, 'gameover');
  assert.deepEqual(s.pendingRequest, { type: 'gameover', id: 1 });
  s.resolveGameOver();
  assert.equal(s.mapId, 901); assert.equal(s.game.clearCount, 0); assert.equal(s.wait, 'loader');
  assert.deepEqual(s.pendingLoader, { kind: 6, reason: 'gameover-nextcycle', originMapId: 901, targetMapId: 105, route: 1 });
  assert.deepEqual(s.game.itemSlots, [7]); assert.deepEqual(s.game.useData, [7, 0, 3]);
  s.tick();
  assert.equal(s.mapId, 105);
  assert.equal(s.game.clearCount, 1);
  assert.deepEqual(s.game.itemSlots, []);
  assert.deepEqual(s.game.useData, [-1, -1, -1]);
});

test('Pack1 full deserialize preserves the serialized tuple rather than cold defaults', () => {
  const s = fresh({ nativeUseData: [-1, -1, 3] });
  s.loadMap(900);
  const saved = s.serialize(), restored = GameSession.deserialize(saved, deps);
  assert.deepEqual(restored.game.useData, [-1, -1, 3]);
  saved.game.useData[2] = 4;
  assert.equal(restored.game.useData[2], 3);
});

test('Pack1 checkpoint excludes useData and Continue starts with reset tuple [-1, -1, -1]', () => {
  const s = fresh({ nativeUseData: [29, 0, 0] });
  s.loadMap(900);
  const checkpoint = s.exportCheckpoint();
  assert.equal(Object.hasOwn(checkpoint, 'useData'), false);
  s.selectUseChar(-1);
  const liveTuple = s.game.useData;
  const restored = GameSession.importCheckpoint(checkpoint, { ...deps, nativeUseData: liveTuple });
  assert.deepEqual(restored.game.useData, [-1, -1, -1]);
  assert.equal(Object.hasOwn(restored.exportCheckpoint(), 'useData'), false);
  assert.deepEqual(GameSession.importCheckpoint(checkpoint, deps).game.useData, [-1, -1, -1], 'cold load has reset defaults');
});

test('Pack1 checkpoint validates the supplied process tuple before map entry', () => {
  const s = fresh(); s.loadMap(900);
  const checkpoint = s.exportCheckpoint();
  assert.throws(() => GameSession.importCheckpoint(checkpoint, { ...deps, nativeUseData: [0, 0] }), /3-tuple/);
  assert.throws(() => GameSession.importCheckpoint(checkpoint, { ...deps, nativeUseData: [128, 0, 0] }), /signed bytes/);
});

for (const id of [2, 3, 4, 5, 6]) test(`shared VM Pack${id} constructor/newgame tuple behavior is unchanged`, () => {
  const s = fresh({ gamePack: { id }, nativeUseData: [7, 0, 3] });
  assert.deepEqual(s.game.useData, [-1, -1, -1]);
  arm(s);
  s.startNewGame();
  assert.deepEqual(s.game.useData, [-1, -1, -1]);
});
