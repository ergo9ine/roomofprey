// Approved ROP1-B129 (S11-02, round 14): _useData starts as {-1,-1,-1} at boot and is
// reset (GameData_initUseData @0x3c298) where the cursor falls back to examine cursor
// on map load (Cursor_InitCursorValue @0x30d80, LoadFrame state 6 @0x4d6d4).
// First item-cycle key 3 (GameData_changeNextUseItem @0x3c2e0) starts at slot 0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { insertItem, setUseItemSlot, setUseChar, changeNextUseItem } from '../src/game/state.js';

function createMap(id, gameOver = false) {
  return {
    id,
    imageId: 0,
    doors: [],
    conditions: { chunks: [{ id: 0, hex: gameOver ? '01' : '' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: gameOver ? '1201' : '' }] },
    strings: { entries: [] },
  };
}

const deps = {
  mapsJson: { maps: [createMap(105), createMap(1), createMap(2), createMap(901, true)] },
  spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 275, h: 206 } },
};

test('Approved ROP1-B129: fresh session starts at [-1, -1, -1] and first key 3 arms slot 0', () => {
  // Native APK GameData_extern_init @0x3b538 left cold _useData @0x8bd90 as {0,0,0}.
  // In GameData_changeNextUseItem @0x3c2e0, next=(int8)_useData[1]+1: with slot 0, next was 1!
  // Approved correction: _useData starts as {-1,-1,-1}, so next=(-1)+1=0 (arms slot 0).
  const session = new GameSession({ ...deps, gamePack: { id: 1 } });
  assert.deepEqual(session.game.useData, [-1, -1, -1]);

  insertItem(session.game, 0); // slot 0: item 0
  insertItem(session.game, 13); // slot 1: item 13
  insertItem(session.game, 21); // slot 2: item 21
  assert.deepEqual(session.game.itemSlots, [0, 13, 21]);

  // First cycle on unselected inventory:
  const armed = changeNextUseItem(session.game);
  assert.deepEqual(armed, { slot: 0, type: 0 }, 'first key 3 arms slot 0');
  assert.deepEqual(session.game.useData, [0, 0, -1], 'useData names slot 0 and item 0');
});

test('Approved ROP1-B129: room change (map transition) resets _useData so next key 3 restarts at slot 0', () => {
  // Native Cursor_InitCursorValue @0x30d80 resets cursor type to 0 and _iSelCursorIdx to -1,
  // but left _useData intact. Key 3 would resume after the old slot instead of slot 0.
  // Approved correction: map transition with hadMap resets _useData via GameData_initUseData.
  const session = new GameSession({ ...deps, gamePack: { id: 1 } });
  session.loadMap(1);

  insertItem(session.game, 0);
  insertItem(session.game, 13);
  insertItem(session.game, 21);

  // Arm slot 1 (item 13)
  setUseItemSlot(session.game, 1);
  setUseChar(session.game, 2);
  assert.deepEqual(session.game.useData, [13, 1, 2]);

  // Transition to map 2 (hadMap is true)
  session.loadMap(2);
  assert.equal(session.game.cursorType, 0, 'cursor reset to examine');
  assert.equal(session.game.useCursorIdx, -1, 'useCursorIdx reset to -1');
  assert.deepEqual(session.game.useData, [-1, -1, -1], 'useData reset to [-1, -1, -1]');

  // Next key 3 starts at slot 0, not slot 2
  const nextArmed = changeNextUseItem(session.game);
  assert.deepEqual(nextArmed, { slot: 0, type: 0 }, 'key 3 after room change starts at slot 0');
});

test('Approved ROP1-B129: Continue (importCheckpoint) starts from reset tuple [-1, -1, -1]', () => {
  // Native GameData_LoadGame @0x3bcdc does not touch _useData; stale process tuple survived.
  // Approved correction: Continue starts from {-1,-1,-1}.
  const session = new GameSession({ ...deps, gamePack: { id: 1 } });
  session.loadMap(1);
  insertItem(session.game, 0);
  insertItem(session.game, 13);
  setUseItemSlot(session.game, 1);
  const checkpoint = session.exportCheckpoint();

  const restored = GameSession.importCheckpoint(checkpoint, { ...deps, gamePack: { id: 1 } });
  assert.deepEqual(restored.game.useData, [-1, -1, -1], 'Continue starts with reset tuple');

  const armed = changeNextUseItem(restored.game);
  assert.deepEqual(armed, { slot: 0, type: 0 }, 'key 3 after Continue arms slot 0');
});

test('Approved ROP1-B129: new game and next-cycle restart start from reset tuple [-1, -1, -1]', () => {
  // Native LoadFrame_Process state 6 @0x4d6d4 resets items but does not call GameData_initUseData.
  // Approved correction: newGame and gameover next-cycle start from {-1,-1,-1}.
  const session = new GameSession({ ...deps, gamePack: { id: 1 } });
  session.loadMap(1);
  insertItem(session.game, 7);
  setUseItemSlot(session.game, 0);
  setUseChar(session.game, 3);
  assert.deepEqual(session.game.useData, [7, 0, 3]);

  // Start new game
  session.startNewGame({ route: 0 });
  assert.deepEqual(session.game.useData, [-1, -1, -1], 'new game resets useData');

  // Arm item again and test gameover next-cycle
  insertItem(session.game, 7);
  setUseItemSlot(session.game, 0);
  session.loadMap(901);
  session.tick(); // enters gameover
  assert.equal(session.wait, 'gameover');
  session.resolveGameOver(); // kind 1 next-cycle
  assert.deepEqual(session.game.useData, [-1, -1, -1], 'gameover resolve resets useData');
});
