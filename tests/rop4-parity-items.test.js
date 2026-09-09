/** Pack-4 (RoP4) item bag parity: class Item (@0xa3aac-0xa45a4) replayed against vectors produced by running the
 *  shipped game's own routines under unicorn (tools/rop-audit/rop4-items-cpu.py ->
 *  tests/fixtures/rop4-parity-items/bag-vectors.json).  40 random sequences of 120 calls on a fresh 16-slot bag.
 *
 *  Native facts pinned (each cited to its instructions):
 *   - the bag is 16 s16 slots at Item+0x2e, -1 = free (CreateItemBag @0xa3ae4); InsertItem @0xa3b74 writes
 *     `id & 0xff` into the FIRST free slot (FindBlankSlot @0xa3b14) and returns 0 when the bag is full;
 *   - RemoveItem(slot) @0xa3bf0 shifts the tail down (compaction) and re-frees the last slot; RemoveItemIndex(id)
 *     @0xa3c84 removes EVERY slot holding the id (top down), HaveItem @0xa3d00 only looks at the counted slots.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { gainItem4, removeItemAll4, removeItemAt4, hasItem4, ROP4_ITEM_SLOT_COUNT } from '../src/game/rop4/inventory4.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-items', 'bag-vectors.json'), 'utf8'));
const word = (a) => BIN.readUInt32LE(a);

const padBag = (game) => {
  const out = game.itemSlots.slice();
  while (out.length < ROP4_ITEM_SLOT_COUNT) out.push(-1);
  return out;
};

test('the item bag helpers replay the native bag (insert / remove at / remove id / have)', () => {
  let checked = 0;
  for (const [ri, run] of V.runs.entries()) {
    const game = { itemSlots: [] };
    for (const [si, [op, native, bag]] of run.entries()) {
      const [name, a, b] = op;
      let got = null;
      if (name === 'insert') got = gainItem4(game, a & 0xff).stored ? 1 : 0; // InsertItem stores `id & 0xff` (@0xa3b90)
      else if (name === 'removeAt') { if (a < game.itemSlots.length) removeItemAt4(game, a); got = 0; }
      else if (name === 'removeId') { removeItemAll4(game, a & 0xff); got = 0; } // RemoveItemIndex masks the id: `and r7,r7,#0xff0000` @0xa3c8c
      else if (name === 'have') got = a >= 0 && a <= 255 && hasItem4(game, a) ? 1 : 0;
      else if (name === 'count') got = game.itemSlots.length;
      else if (name === 'get') got = a < game.itemSlots.length ? game.itemSlots[a] : -1;
      else if (name === 'slotNum') got = game.itemSlots.indexOf(a);
      else if (name === 'blank') { const n = game.itemSlots.length; got = a <= n && n < ROP4_ITEM_SLOT_COUNT ? Math.max(a, n) : -1; if (a > 15) got = -1; if (a > n && a <= 15) got = a; }
      else if (name === 'same') got = padBag(game)[b] === a ? 1 : 0; // IsSameTypeItem @0xa3c6c compares the raw s16 slot (free = -1)
      assert.equal(got, native, `run ${ri} step ${si} ${JSON.stringify(op)}`);
      assert.deepEqual(padBag(game), bag, `run ${ri} step ${si} ${JSON.stringify(op)} bag`);
      checked += 1;
    }
  }
  assert.ok(checked >= 4800);
});

test('guest words behind the bag (InsertItem / RemoveItem / RemoveItemIndex / HaveItem)', (t) => {
  if (!BIN) return t.skip('libroomofprey4.arm32 not present');
  const pins = [
    [0xa3b90, 0x520440ff, 'InsertItem: andpl r4,r4,#0xff (id stored as u8)'],
    [0xa3b98, 0x51c042be, 'InsertItem: strhpl r4,[r0,#0x2e] into the first blank slot'],
    [0xa3af4, 0xe3e02000, 'CreateItemBag: mvn r2,#0 (-1)'],
    [0xa3afc, 0xe1c022be, 'CreateItemBag: strh r2,[r0,#0x2e] (slots from +0x2e)'],
    [0xa3b14, 0xe351000f, 'FindBlankSlot: cmp r1,#0xf (16 slots)'],
    [0xa3bf0, 0xe351000e, 'RemoveItem: cmp r1,#0xe (compaction up to slot 14)'],
    [0xa3c60, 0xe1c034bc, 'RemoveItem: strh -1,[r0,#0x4c] re-frees slot 15'],
    [0xa3ca0, 0xe3a0400f, 'RemoveItemIndex: starts at slot 15 and walks down'],
    [0xa3d0c, 0xebffffa8, 'HaveItem: bl GetCountAll (only counted slots)'],
  ];
  for (const [a, w, why] of pins) assert.equal(word(a) >>> 0, w >>> 0, `${why} @0x${a.toString(16)}`);
});
