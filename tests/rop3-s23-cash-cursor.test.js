/** S23-06 — the paid event-notice cursor switch reaches Cursor_initValue.
 *
 *  Native rule (guest3.arm32, re-read for this test):
 *    GameData_setCashSwitch @0x4f1a4 writes the 2-bit switch 0 = 1 for the
 *    event-notice purchase (slot 0: @0x4f264 jump table -> @0x4f318) and for
 *    the full item bundle (slot 4: @0x4f284-@0x4f294). Every map load runs
 *    Cursor_initValue @0x37200, whose @0x372d8-@0x372fc block calls
 *    GameData_getCashSwitch(0) @0x4cf68, tests the signed byte == 1 and
 *    stores _isCursorAllert (Cursor_drawCursor @0x35f10-@0x35f24 then picks
 *    the ordinary cursor motion+4 over a checkpoint).
 *
 *  The test drives the real VM map load and the real saves adapter (the c_d
 *  lane saveType(1) writes), never a hand-built cursor block.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import { createRoP3SavesAdapter } from '../src/ui/rop3/index.js';

function fakeStorage(init = {}) {
  const map = new Map(Object.entries(init));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

function makeSession(hooks = {}) {
  return new RoP3GameSession({
    maps: [{ id: 0, imageId: 0, conditions: { count: 0, chunks: [] }, functions: [], strings: [] }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK,
    clearCount: 0,
    world3Hooks: hooks,
  });
}

test('S23-06 Cursor_initValue @0x37200 seeds _isCursorAllert from the map-load cash switch', () => {
  const paid = makeSession({ cashSwitch0: () => 1 });
  paid.loadMap(0);
  assert.equal(paid.world3.isCursorAllert, 1, 'GameData_getCashSwitch(0)==1 -> _isCursorAllert=1 @0x372fc');
  assert.equal(paid.world3.bCursorCheckPoint, 0, 'Cursor_initValue clears the checkpoint latch @0x37300-@0x37304');

  const fresh = makeSession();
  fresh.loadMap(0);
  assert.equal(fresh.world3.isCursorAllert, 0, 'a fresh (zeroed) bank keeps the paid cursor off');

  const other = makeSession({ cashSwitch0: () => 2 });
  other.loadMap(0);
  assert.equal(other.world3.isCursorAllert, 0, 'the native test is signed byte == 1, not !0');
});

test('S23-06 the persisted c_d purchase lane is what the map load reads', async () => {
  const mod = await import('../src/ui/rop3/index.js');
  const w = mod.wireRoP3CashCursor;
  assert.equal(typeof w, 'function', 'the host must expose the saves->VM cash wiring');

  const saves = createRoP3SavesAdapter({ storage: fakeStorage(), session: {}, publish: () => {} });
  assert.equal(saves.loadCashData().cash[0], 0, 'fresh profile: zeroed c_d lane');
  // MTX_Result_CB @0x7f9d4 -> GameData_setCashSwitch(0,1) -> saveType(1),
  // the exact call the net adapter makes on a completed purchase.
  assert.equal(saves.saveCashPurchase({ itemSlots: [], cash: [1, 0, 0, 0, 2], collItem: [0, 0, 0, 0] }), true);
  assert.deepEqual(saves.loadCashData().cash, [1, 0, 0, 0, 2]);

  const session = makeSession();
  assert.equal(w(session, saves), true);
  session.loadMap(0);
  assert.equal(session.world3.isCursorAllert, 1, 'the bought 느낌표 cursor is live on the next map load');

  // The slot-4 bundle writes switch 0 too (@0x4f284-@0x4f294).
  const bundleSaves = createRoP3SavesAdapter({ storage: fakeStorage(), session: {}, publish: () => {} });
  bundleSaves.saveCashPurchase({ itemSlots: [], cash: [1, 1, 1, 1, 2], collItem: [1, 1, 1, 1] });
  const bundle = makeSession();
  w(bundle, bundleSaves);
  bundle.loadMap(0);
  assert.equal(bundle.world3.isCursorAllert, 1);
});
