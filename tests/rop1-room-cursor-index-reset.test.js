// Controlled actual VM/helper tests. Not an original-APK or pixel replay.
// Native Cursor_InitCursorValue0x30e28 writes _iSelCursorIdx=-1 on load;
// Approved ROP1-B129: port resets _useData to [-1, -1, -1] on actual map reload (Cursor_InitCursorValue).
// Saved phase135 raw49 is type0->0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { pickUseSlot, resetUseActor } from '../src/game/player-actions.js';
import { ROP2_PACK, ROP3_PACK, ROP4_PACK } from '../src/game/registry.js';

const room = id => ({ id, imageId: 0, doors: [], sprites: [],
  conditions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }, { id: 2, hex: '01' }] },
  functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '1303' }] },
  strings: { entries: [] } });
const make = gamePack => new GameSession({ maps: [room(900), room(901)], sprites: [],
  imageDimensions: { 0: { w: 236, h: 206 } }, gamePack, nativeUseData: [43, 1, 0] });
function selectItem(session) {
  // Controlled fixture inventory, not an earned-story claim.
  session.game.itemSlots = [42, 43];
  pickUseSlot(session, 1);
  assert.equal(session.game.useCursorIdx, 43);
  assert.equal(session.snapshot().cursor.type, 1);
}

test('ROP1 new room resets cursor item index and resets use tuple (Approved ROP1-B129) while retaining bag', () => {
  const s = make(); s.loadMap(900); selectItem(s);
  const bag = s.game.itemSlots;
  s.loadMap(901);
  assert.equal(s.game.useCursorIdx, -1);
  assert.equal(s.snapshot().cursor.type, 0);
  assert.deepEqual(s.game.useData, [-1, -1, -1]);
  assert.equal(s.game.itemSlots, bag); assert.deepEqual(s.snapshot().inventory, [42, 43]);
});

test('ROP1 same-room reload followed by Digit1 reset leaves type0 and resets useData (Approved ROP1-B129)', () => {
  const s = make(); s.loadMap(900); selectItem(s); s.loadMap(900);
  assert.equal(s.snapshot().cursor.type, 0);
  // This is the actual helper invoked by app resetActorAction for raw49.
  const after = resetUseActor(s);
  assert.equal(after.cursor.type, 0, 'Saved phase135 native raw49 must not re-arm item cursor');
  assert.equal(s.game.useCursorIdx, -1);
  assert.deepEqual(after.useData, [-1, -1, -1]);
  assert.deepEqual(after.inventory, [42, 43]);
});

test('ROP1 mini3 cancel preserves item index until loader7 actually reloads the same room', () => {
  const s = make(); s.loadMap(900); selectItem(s);
  s.inspect(2); assert.equal(s.wait, 'yieldTo');
  s.tick(); assert.equal(s.wait, 'loader');
  s.tick(); assert.equal(s.wait, 'minigame');
  s.resolveMinigame({ id: 3, outcome: 'return' });
  assert.equal(s.wait, 'loader'); assert.equal(s.game.useCursorIdx, 43);
  assert.deepEqual(s.game.useData, [43, 1, 0]);
  s.tick();
  assert.equal(s.mapId, 900); assert.equal(s.wait, null);
  assert.equal(s.game.useCursorIdx, -1);
  assert.equal(s.snapshot().cursor.type, 0);
  assert.deepEqual(resetUseActor(s).useData, [-1, -1, -1]);
  assert.equal(s.snapshot().cursor.type, 0);
});

test('ROP1 first load clears a stale cursor index without clearing inherited process useData', () => {
  const s = make(); s.game.useCursorIdx = 43; s.game.itemSlots = [42, 43];
  s.loadMap(900);
  assert.equal(s.game.useCursorIdx, -1);
  assert.deepEqual(s.game.useData, [43, 1, 0]);
  assert.deepEqual(s.snapshot().inventory, [42, 43]);
});

test('ROP1 without reload still cycles a legitimately selected item', () => {
  const s = make(); s.loadMap(900); selectItem(s);
  assert.equal(resetUseActor(s).cursor.type, 0);
  assert.equal(s.game.useCursorIdx, 43);
  assert.equal(resetUseActor(s).cursor.type, 1);
});

for (const pack of [ROP2_PACK, ROP3_PACK, ROP4_PACK]) {
  test(`pack${pack.id} keeps its existing cursor index across first, same, and new room loads`, () => {
    const s = make(pack); s.game.useCursorIdx = 43;
    s.game.useData = [43, 1, 0]; s.game.itemSlots = [42, 43];
    for (const map of [900, 900, 901]) {
      s.loadMap(map);
      assert.equal(s.game.useCursorIdx, 43);
      assert.deepEqual(s.game.useData, [43, 1, 0]);
      assert.deepEqual(s.snapshot().inventory, [42, 43]);
    }
  });
}
