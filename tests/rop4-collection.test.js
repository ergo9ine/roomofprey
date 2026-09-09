/** RoP4 collection hub model — tab rule + unlock states against real data.
 *
 *  No browser, no images: asserts on ids, tab membership, unlock bits, counts.
 *  Ground: src/render/rop4/collection.js (address per rule). Real data:
 *  public/assets4/content.json (read-only) + tests/fixtures/rop4-collection/.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP4_ENDING_TOTAL, ROP4_ENDING_BANK_BYTES, ROP4_TAB_SOURCE,
  ROP4_GALLERY_TABS, getRoP4EndSwitch, tabForCat, buildRoP4CollectionModel,
} from '../src/render/rop4/collection.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-collection');
const BANKS = JSON.parse(fs.readFileSync(path.join(FIX, 'banks.json'), 'utf8'));
const MEMBERS = JSON.parse(fs.readFileSync(path.join(FIX, 'membership.json'), 'utf8'));

const endings = CONTENT.endings;

test('served catalog carries all 40 endings with the tab-source field', () => {
  assert.equal(endings.length, 40);
  assert.equal(ROP4_ENDING_TOTAL, 40);
  assert.equal(ROP4_TAB_SOURCE, 'type');
  const ids = endings.map((r) => r.id).sort((a, b) => a - b);
  assert.deepEqual(ids, [...Array(40).keys()]);
});

test('ending-0 disagreement pinned: category 2 is NOT the tab, type 0 is', () => {
  const zero = endings.find((r) => r.id === 0);
  assert.equal(zero.category, 2); // catalog byte 1 (runtime +1): never tabs
  assert.equal(zero.type, 0); // catalog byte 0 (runtime +0): the gallery arm
  assert.equal(tabForCat(zero.type), 0);
  const model = buildRoP4CollectionModel({ endings, endingBank: BANKS.full });
  assert.equal(model.entries[0].tab, 0);
  assert.ok(model.tabs[0].members.includes(0));
  assert.ok(!model.tabs[1].members.includes(0) && !model.tabs[2].members.includes(0));
});

test('all 40 endings tabbed: 32/4/4/40 with real membership', () => {
  const model = buildRoP4CollectionModel({ endings, endingBank: BANKS.empty });
  assert.deepEqual(model.tabs.map((t) => [t.id, t.total]), [
    ['e01', 32], ['e02', 4], ['e03', 4], ['tep_all', 40],
  ]);
  assert.deepEqual([...model.tabs[0].members], MEMBERS.e01);
  assert.deepEqual([...model.tabs[1].members], MEMBERS.e02);
  assert.deepEqual([...model.tabs[2].members], MEMBERS.e03);
  assert.deepEqual([...model.tabs[3].members], MEMBERS.tep_all);
  assert.deepEqual([...model.tabs[1].members], [6, 18, 25, 35]);
  assert.deepEqual([...model.tabs[2].members], [36, 37, 38, 39]);
});

test('bank is 2-bit MSB: slot positions per the native table', () => {
  // coverage table: id0 +0x100 shift6, id3 shift0, id4 +0x101 shift6.
  const bank = new Array(ROP4_ENDING_BANK_BYTES).fill(0);
  assert.equal(ROP4_ENDING_BANK_BYTES, 11);
  bank[0] = 0x40; // id0 = value 1 at shift 6
  assert.equal(getRoP4EndSwitch(bank, 0), 1);
  assert.equal(getRoP4EndSwitch(bank, 1), 0);
  bank[0] = 0x01; // id3 = value 1 at shift 0
  assert.equal(getRoP4EndSwitch(bank, 3), 1);
  assert.equal(getRoP4EndSwitch(bank, 0), 0);
  bank[1] = 0x40; // id4 = value 1 at next byte shift 6
  assert.equal(getRoP4EndSwitch(bank, 4), 1);
  assert.throws(() => getRoP4EndSwitch(bank, 40), /outside 0\.\.39/);
});

test('unlock state 1 (nothing): all locked, titles withheld, none cleared', () => {
  const model = buildRoP4CollectionModel({ endings, endingBank: BANKS.empty });
  assert.equal(model.summary.unlocked, 0);
  assert.equal(model.summary.locked, 40);
  assert.equal(model.summary.cleared, false);
  assert.equal(model.summary.mission22, false);
  for (const tab of model.tabs) assert.equal(tab.unlocked, 0);
  for (const entry of model.entries) {
    assert.equal(entry.unlocked, false);
    assert.equal(entry.lockedDisplay.showsTitle, false);
    assert.equal(entry.lockedDisplay.title, null);
    assert.equal(entry.lockedDisplay.dsc, null);
  }
});

test('unlock state 2 (partial bank: ids 0, 6, 36): per-tab counts, locked stay hidden', () => {
  const model = buildRoP4CollectionModel({ endings, endingBank: BANKS.partial });
  assert.equal(model.summary.unlocked, 3);
  assert.equal(model.summary.cleared, false);
  assert.deepEqual(model.tabs.map((t) => t.unlocked), [1, 1, 1, 3]);
  assert.equal(model.entries[0].unlocked, true); // e01 death, the disputed id
  assert.equal(model.entries[6].unlocked, true); // e02 clear
  assert.equal(model.entries[36].unlocked, true); // e03 special (192E side byte)
  assert.equal(model.entries[1].unlocked, false);
  assert.equal(model.entries[0].lockedDisplay.showsTitle, true);
  assert.equal(model.entries[0].lockedDisplay.title, model.entries[0].title);
  assert.equal(model.entries[1].lockedDisplay.title, null);
  assert.equal(model.summary.flag192E, null); // bank-external: never derived
});

test('unlock state 3 (all forty incl. mission-22 stamp): cleared, mission22, everything shown', () => {
  const model = buildRoP4CollectionModel({
    endings, endingBank: BANKS.full, flag192E: 1, mission22: 1,
  });
  assert.equal(model.summary.unlocked, 40);
  assert.equal(model.summary.locked, 0);
  assert.equal(model.summary.cleared, true); // all-40 loop @0x93000
  assert.equal(model.summary.mission22, 1); // SetMissionSwitch(22,1) @0x92a48
  assert.equal(model.summary.flag192E, 1); // id-36 stamp gd+0x192E, passed through
  assert.deepEqual(model.tabs.map((t) => t.unlocked), [32, 4, 4, 40]);
  for (const entry of model.entries) {
    assert.equal(entry.unlocked, true);
    assert.equal(entry.lockedDisplay.title, entry.title);
  }
});

test('fail closed: bad catalog, bad bank, unknown cat', () => {
  assert.throws(
    () => buildRoP4CollectionModel({ endings: endings.slice(0, 39), endingBank: BANKS.full }),
    /exactly 40/,
  );
  assert.throws(
    () => buildRoP4CollectionModel({ endings, endingBank: new Array(5).fill(0) }),
    /11-byte/,
  );
  assert.throws(() => tabForCat(9), /no gallery arm/);
  const bad = endings.map((r) => ({ ...r }));
  bad[5] = { ...bad[5], type: 9 };
  assert.throws(() => buildRoP4CollectionModel({ endings: bad, endingBank: BANKS.full }), /no gallery arm/);
});

test('tab constants match the native tab order (e01/e02/e03/tep_all)', () => {
  assert.deepEqual(ROP4_GALLERY_TABS.map((t) => [t.index, t.id]), [
    [0, 'e01'], [1, 'e02'], [2, 'e03'], [3, 'tep_all'],
  ]);
});
