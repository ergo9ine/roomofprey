// S02-V01: GameOver_initGame 0x3e274 wipes every bag item of types 43..29 on
// the kind-0 retry (loop 0x3e2a8..0x3e2c0 calling Item_removeItemAll 0x4a2e8,
// only caller GameOver_end 0x3e490 for _overData == 0 -> map 16 / loader 7).
// EventMgr_increaseItem 0x364e0 ignores Item_insertItem 0x4a3b8's full-bag
// rejection (0x36514), so the APK simply drops that item and still notifies;
// nothing is held natively. Under Approved ROP1-B30 the port holds a full-bag
// acquisition, so the retry reset must drop held grants of types 29..43 too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { createPack1NativeRandom } from '../src/game/native-random.js';

const map = (id, entryFlag) => ({
  id, imageId: 0, musicId: 0, sprites: [], doors: [], zones: [],
  conditions: { chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: `37${entryFlag.toString(16).padStart(2, '0')}01` },
    { id: 1, hex: '1200370601' }] },
  strings: { entries: [] },
});
const context = () => ({
  mapsJson: { maps: [map(19, 4), map(16, 5), map(105, 7), map(2, 8)] },
  spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } },
  nativeRandom: createPack1NativeRandom(),
});
// 15 slots, including type 29 (removed by the retry) so the reset frees one.
const FULL_BAG = [0, 1, 2, 5, 7, 8, 9, 10, 12, 13, 14, 17, 18, 19, 29];

function holdInFullBag(item) {
  const s = new GameSession(context());
  s.game.itemSlots = [...FULL_BAG];
  s.loadMap(19);
  s.funcQueue = [{ id: 1, pc: 0, instructions: [{ opcode: 23, operands: Uint8Array.of(item), offset: 0 }] }];
  s.tick();
  assert.equal(s.wait, 'yield');
  assert.deepEqual(s.pendingAcquisitions, [item], 'Approved ROP1-B30 holds the full-bag grant');
  assert.deepEqual(s.game.itemSlots, FULL_BAG);
  s.tick();
  assert.equal(s.wait, null);
  s.drainEffects();
  return s;
}

function retryIntoMap16(s) {
  s.fireYieldAction({ op: 18, id: 0 });
  assert.deepEqual(s.pendingRequest, { type: 'gameover', id: 0 });
  s.resolveGameOver();
  assert.equal(s.wait, 'loader');
  assert.deepEqual(s.pendingLoader, { kind: 7, reason: 'gameover-retry', originMapId: 19, targetMapId: 16 });
  s.tick();
  assert.equal(s.mapId, 16);
  assert.equal(s.pendingLoader, null);
}

for (const item of [29, 33, 43]) {
  test(`S02-V01: kind-0 retry drops a held type ${item} grant like GameOver_initGame does`, () => {
    const s = holdInFullBag(item);
    retryIntoMap16(s);

    assert.deepEqual(s.pendingAcquisitions, [],
      'the APK keeps no item of types 29..43 across the retry');
    assert.equal(s.game.itemSlots.some(type => type >= 29 && type <= 43), false);
    assert.equal(s.popup, null, 'no acquisition popup after the retry');
    assert.equal(s.effects.some(effect => effect.type === 'acquire' && effect.itemId === item), false);
    assert.equal(s.game.itemSlots.includes(item), false);

    // A later idle drain must not resurrect the dropped grant either.
    for (let i = 0; i < 3 && s.wait === null; i++) s.tick();
    assert.deepEqual(s.pendingAcquisitions, []);
    assert.equal(s.game.itemSlots.includes(item), false);
  });
}

test('S02-V01: a held grant outside types 29..43 is still delivered after the retry', () => {
  const s = holdInFullBag(16);
  retryIntoMap16(s);

  assert.deepEqual(s.pendingAcquisitions, [], 'the held item was delivered');
  assert.equal(s.wait, 'popup', 'Approved ROP1-B30 keeps the popup path');
  assert.deepEqual(s.popup, { type: 0, itemId: 16, arg: 0, title: null, text: null });
  assert.equal(s.game.itemSlots.includes(16), true);
  assert.equal(s.game.itemSlots.some(type => type >= 29 && type <= 43), false);
});

test('S02-V01: packs 2..6 and a new run keep their existing held-acquisition behaviour', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const s = new GameSession({ ...context(), gamePack: { id: packId } });
    s.game.itemSlots = [...FULL_BAG];
    s.pendingAcquisitions = [33];
    s.pendingRequest = { type: 'gameover', id: 0 };
    s.wait = 'gameover';
    s.resolveGameOver();
    assert.deepEqual(s.pendingAcquisitions, [33], `pack ${packId} never holds natively; list untouched`);
  }

  const fresh = new GameSession(context());
  fresh.pendingAcquisitions = [33];
  fresh.startNewGame();
  assert.deepEqual(fresh.pendingAcquisitions, [], 'resetTransient still clears a new run');
});
