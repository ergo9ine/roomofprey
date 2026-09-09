/** Pack-4 native-parity pins - the CSV tables behind the Item object (src/game/rop4/invtables4.js, built from the served catalog) against the
 *  tables the SHIPPED game loads ([_cGVar+0xa8] CSVData +0x24 item rows / +0x28 merge rows / +0x2c disassemble rows, dumped under Unicorn by
 *  tools/rop-audit/rop4-inventory-cpu.py -> tests/fixtures/rop4-parity-inventory/tables.json): every item row (merge recipe bytes, the
 *  disassemble row byte, the CP949 name and description bytes), every merge row, every disassemble row.  Also pins the Item routines
 *  (src/game/rop4/itemobj4.js) that the frame replays do not reach with the shipped data: the 3-output notice sequence, the full-bag drop. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT } from './helpers/rop4-ui-assets.js';
import { createInvTables4 } from '../src/game/rop4/invtables4.js';
import { oracleTables } from './helpers/rop4-inv-host.js';
import { createMxFont, createCp949Encoder } from '../src/render/rop4/mxtext.js';
import { Item4, arrayBag, itemSlotsBag } from '../src/game/rop4/itemobj4.js';

const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const enc = createCp949Encoder(createMxFont(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'font-mx.json'), 'utf8'))));
const tables = createInvTables4(content, enc);
const native = oracleTables();
const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-inventory', 'tables.json'), 'utf8'));

test('every item row of the catalog is the native row (merge recipe bytes, disassemble row, name / description bytes)', () => {
  for (let id = 0; id < raw.items.length; id += 1) {
    const a = tables.itemRow(id);
    const b = native.itemRow(id);
    assert.deepEqual(a.mix, b.mix, `item ${id} mix`);
    assert.equal(a.type, b.type, `item ${id} disassemble row`);
    assert.deepEqual(Array.from(a.name), Array.from(b.name), `item ${id} name`);
    assert.deepEqual(Array.from(a.desc), Array.from(b.desc), `item ${id} description`);
  }
});

test('every merge row and disassemble row of the catalog is the native row', () => {
  for (let i = 0; i < raw.merge.length; i += 1) assert.deepEqual(tables.mergeRow(i), native.mergeRow(i).slice(0, 4), `merge row ${i}`);
  for (let i = 0; i < raw.dis.length; i += 1) assert.deepEqual(tables.disRow(i), native.disRow(i), `disassemble row ${i}`);
});

const makeItem = (cells, patch = null, extra = {}) => {
  const bag = arrayBag(cells.concat(new Array(16 - cells.length).fill(-1)));
  const notices = [];
  const t = oracleTables(patch);
  const item = new Item4({
    bag, tables: t,
    ctx: {
      inv: () => ({ setInvenState() {}, mergeDisassembleSuc() {}, uiSetPopupSingle() {}, getSelectedItem: () => 0, getSelectedItemIdx: () => bag.get(0), getMergeCurItemSel: () => 1 }),
      evt: { setEvtPopup: (k, k2, id) => notices.push(id) }, cursor: { initItemCursor() {} }, playSound() {}, ...extra,
    },
  });
  return { item, bag, notices };
};

test('Item::CheckGetItemList @0xa4040 walks the remaining disassemble outputs (a 3-output row, one notice per result)', () => {
  const { item, notices } = makeItem([5], { dis: { 0: [6, 7, 9] } });
  item.temp[2] = 0; // SetInvenSelItemIdx stored the picked item's disassemble row
  item.setNotifyItem(3, 6); // ProcessItemDisassemble's first notice: 2 more follow
  assert.equal(item.b2c, 2);
  assert.equal(item.checkGetItemList(), 1);
  assert.equal(item.checkGetItemList(), 1);
  assert.equal(item.checkGetItemList(), 0, 'the list is exhausted');
  assert.deepEqual(notices, [6, 7, 9]);
});

test('Item::InsertItem @0xa3b74 drops the item of a full bag; RemoveItem @0xa3bf0 compacts (the VM view keeps the compact prefix)', () => {
  const full = makeItem(Array.from({ length: 16 }, (_, i) => i + 20));
  assert.equal(full.item.insertItem(5), 0);
  assert.equal(full.item.getCountAll(), 16);
  full.item.removeItem(3);
  assert.deepEqual(Array.from({ length: 16 }, (_, i) => full.bag.get(i)), [...Array.from({ length: 16 }, (_, i) => i + 20).filter((v) => v !== 23), -1]);
  const game = { itemSlots: [1, 2, 6] };
  const view = itemSlotsBag(game);
  const it = new Item4({ bag: view, tables: native, ctx: {} });
  assert.equal(it.insertItem(9), 1);
  it.removeItem(0);
  assert.deepEqual(game.itemSlots, [2, 6, 9]);
  assert.equal(it.getItemSlotNum(6), 1);
  assert.equal(it.getCountAll(), 3);
});
