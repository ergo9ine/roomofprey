/** Pack-4 native-parity pins - the costume banks in the VM and their save lanes (notebook agent C):
 *  - op24 `GameData::ChangeEventCostume @0x91040` banks the event bank gd+8 / the mode bytes gd+0x187f+c in the session (400 seeded
 *    native calls) and `RoP4GameSession.costume4` resolves `GetCostume(true, c, k) @0x9110c` through them (b = 1 vectors incl. the
 *    event switch 107 arm);
 *  - the event bank is a DGame record lane: `FS_SaveDGameData @0x8eb30` stores gd+8..0x2b at record +0x1559, `FS_LoadDGameData
 *    @0x8d90c` restores it verbatim and leaves the mode bytes alone (tools/rop-audit/rop4-notebook-c-cpu.py `gd-dgame-costume`);
 *  - the Cash record (`FS_SaveCashData @0x8e5e4`, 0x26 bytes) carries the 35 costume unlock bytes gd+0x1802 between its buy bytes, the
 *    Costume record (`FS_SaveCostumeData @0x8e0c0`) the 36 equip bytes gd+0x2c (`gd-cash-costume`).
 *  Fixtures: tests/fixtures/rop4-parity-notebook-c/gd-*.json. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { ROOT } from './helpers/rop4-ui-assets.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import {
  saveRoP4Cash, loadRoP4Cash, loadRoP4CashHave, saveRoP4Costume, loadRoP4Costume, ROP4_SAVED_LANES, diffRoP4Checkpoint,
} from '../src/game/rop4/save4.js';

const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-notebook-c');
const load = (n) => JSON.parse(fs.readFileSync(path.join(FIX, n), 'utf8'));

const synthMap = (id, hex) => ({
  id, imageId: 0, doors: [],
  functions: { count: 2, chunks: [{ id: 0, hex }, { id: 1, hex: '11' }] },
  conditions: { count: 2, chunks: [{ id: 0, hex: '00' }, { id: 1, hex: '01' }] },
  strings: { count: 0, entries: [] },
});
const fresh = (maps) => new RoP4GameSession({
  maps, sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: { id: 4 }, clearCount: 0,
});
const hex2 = (n) => (n & 0xff).toString(16).padStart(2, '0');
const memStore = () => {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

test('op24 banks the event costume bank and the mode byte: 400 native ChangeEventCostume calls (operands c, mode, a, b, d = t0..t4)', () => {
  const doc = load('gd-eventcostume.json');
  assert.equal(doc.vectors.length, 400);
  for (const v of doc.vectors) {
    const s = fresh([synthMap(316, `18${[v.c, v.mode, v.a, v.b, v.d].map(hex2).join('')}`)]);
    const g = s.game;
    v.equip.forEach((x, i) => { g.costumeEquip4[i] = x; });
    v.event.forEach((x, i) => { g.eventCostume4[i] = x; });
    v.flags.forEach((x, i) => { g.eventCostumeMode4[i] = x; });
    s.loadMap(316);
    assert.deepEqual(g.eventCostume4, v.eventAfter, JSON.stringify([v.c, v.mode, v.a, v.b, v.d]));
    assert.deepEqual(g.eventCostumeMode4, v.flagsAfter);
    assert.equal(s.effects.filter((e) => e.type === 'costume').length, 1, 'the effect log keeps the call');
  }
});

test('the in-game reader costume4(k, c) = GetCostume(true, c, k): every b = 1 vector (mode 2, event switch 107, wraps by 5 / 6)', () => {
  const doc = load('gd-getcostume.json');
  let n = 0;
  for (const [b, c, k, flag, sw107, equip, event, want] of doc.vectors) {
    if (b !== 1) continue;
    const s = fresh([synthMap(316, '11')]);
    const g = s.game;
    for (let i = 0; i < 4; i += 1) { g.costumeEquip4[c * 4 + i] = equip[i]; g.eventCostume4[c * 4 + i] = event[i]; }
    g.eventCostumeMode4[c] = flag;
    g.eventBytes = new Array(0xa3).fill(0);
    if (sw107) g.eventBytes[107 >> 3] |= 1 << (107 & 7);
    assert.equal(s.costume4(k, c), want, JSON.stringify([c, k, flag, sw107, equip, event]));
    assert.equal(s.getCostume4(true, c, k), want);
    n += 1;
  }
  assert.ok(n > 2000);
});

test('Unicorn: the DGame record carries gd+8..0x2b at +0x1559 (raw) and leaves the mode bytes gd+0x187f alone; the checkpoint lane matches', () => {
  const doc = load('gd-dgame-costume.json');
  assert.equal(doc.recordOffset, 0x1559);
  assert.ok(ROP4_SAVED_LANES.includes('eventCostume4'));
  for (const v of doc.vectors) {
    assert.deepEqual(v.recordAt, v.event, 'native record bytes = gd+8..0x2b');
    assert.deepEqual(v.after, v.event, 'native load restores them');
    assert.deepEqual(v.flagsAfter, v.flagsBefore, 'the mode bytes are in no record');
    const s = fresh([synthMap(316, '11')]);
    s.loadMap(316);
    v.event.forEach((x, i) => { s.game.eventCostume4[i] = x; });
    s.game.eventCostumeMode4 = v.flagsBefore.slice();
    const cp = s.exportRoP4Checkpoint();
    assert.deepEqual(cp.eventCostume4, v.recordAt, 'the exported lane = the native record bytes');
    const other = fresh([synthMap(316, '11')]);
    other.loadMap(316);
    other.game.eventCostumeMode4 = v.flagsBefore.slice();
    other.importRoP4Checkpoint(JSON.parse(JSON.stringify(cp)));
    assert.deepEqual(other.game.eventCostume4, v.after);
    assert.deepEqual(other.game.eventCostumeMode4, v.flagsAfter, 'a Continue leaves the mode bytes');
    assert.deepEqual(diffRoP4Checkpoint(cp, other.exportRoP4Checkpoint()), []);
  }
  // a legacy checkpoint without the lane is the zero install
  const s = fresh([synthMap(316, '11')]);
  s.loadMap(316);
  s.game.eventCostume4[9] = 3;
  const legacy = s.exportRoP4Checkpoint();
  delete legacy.eventCostume4;
  s.importRoP4Checkpoint(legacy);
  assert.equal(s.game.eventCostume4.every((x) => x === 0), true);
});

test('Unicorn: the Cash record is [buy0, buy1, 35 unlock bytes, buy2] (0x26 B) and the Costume record the 36 equip bytes; a missing file installs the defaults', () => {
  const doc = load('gd-cash-costume.json');
  for (const v of doc.cash) {
    assert.deepEqual(v.record, [v.buy[0], v.buy[1], ...v.have, v.buy[2]], 'native record layout');
    assert.deepEqual(v.afterBuy, v.buy);
    assert.deepEqual(v.afterHave, v.have);
    const store = memStore();
    saveRoP4Cash(store, v.buy, { have: v.have });
    assert.deepEqual(loadRoP4Cash(store), v.buy);
    assert.deepEqual(loadRoP4CashHave(store), v.have);
    const s = fresh([synthMap(316, '11')]);
    s.installCash4(loadRoP4Cash(store), loadRoP4CashHave(store));
    assert.deepEqual(s.cashHave4(), v.afterHave, 'FS_LoadCashData brings the unlock bytes back');
    // the buy bytes the session keeps: flag cash, bonus, and the two cond-0 bits of gd+0x1847 (only bits 0 / 1 are modelled)
    assert.deepEqual(s.cashBytes4().slice(0, 2), v.afterBuy.slice(0, 2));
    assert.equal(s.cashBytes4()[2], v.afterBuy[2] & 3);
  }
  // a writer that has no unlock bytes keeps the stored ones (the bonus path re-saves its three bytes only)
  const store = memStore();
  const have = Array.from({ length: 35 }, (_, i) => (i * 7) & 0xff);
  saveRoP4Cash(store, [1, 2, 3], { have });
  saveRoP4Cash(store, [4, 5, 6]);
  assert.deepEqual(loadRoP4CashHave(store), have);
  // a record from before the lane has no unlock bytes (null: nothing unlocked)
  const old = memStore();
  old.setItem('roomofprey4.save.cash', JSON.stringify({ format: 'roomofprey4-cash-v1', savedAtMs: 1, record: [0, 0, 1] }));
  assert.equal(loadRoP4CashHave(old), null);
  // defaults of a missing file
  const d = fresh([synthMap(316, '11')]);
  d.game.costumeHave4[3] = 9;
  assert.equal(d.installCash4(null), true);
  assert.deepEqual(d.cashHave4(), doc.defaultCash.have, 'FS_InitCashData zeroes the unlock bytes');
  assert.deepEqual(d.cashBytes4().slice(0, 2), doc.defaultCash.buy.slice(0, 2));
  assert.equal(d.cashBytes4()[2], doc.defaultCash.buy[2] & 3);
  for (const v of doc.costume) {
    assert.deepEqual(v.record, v.equip, 'native record = the 36 equip bytes');
    assert.deepEqual(v.after, v.equip);
    const store2 = memStore();
    saveRoP4Costume(store2, v.equip);
    assert.deepEqual(loadRoP4Costume(store2), v.equip);
    const s = fresh([synthMap(316, '11')]);
    s.installCostume4(loadRoP4Costume(store2));
    assert.deepEqual(s.costumeBytes4(), v.after);
  }
  const z = fresh([synthMap(316, '11')]);
  z.game.costumeEquip4[5] = 7;
  z.installCostume4(null);
  assert.deepEqual(z.costumeBytes4(), doc.defaultCostume, 'FS_InitCostumeData zeroes the equip bank');
});

test('New Game: FS_InitDGameData @0x8f8e8 zeroes gd+2..0x2b (the event bank) and leaves the mode bytes gd+0x187f (Unicorn perturbation map)', () => {
  const s = fresh([synthMap(316, '11')]);
  s.loadMap(316);
  s.game.eventCostume4.fill(5);
  s.game.eventCostumeMode4.fill(2);
  s.game.costumeEquip4.fill(3);
  s.game.costumeHave4.fill(0xff);
  s.initNewGame4(() => 0);
  assert.equal(s.game.eventCostume4.every((x) => x === 0), true);
  assert.deepEqual(s.game.eventCostumeMode4, new Array(9).fill(2));
  assert.equal(s.game.costumeEquip4.every((x) => x === 3), true, 'the equip bank is the Costume file, not DGame');
  assert.equal(s.game.costumeHave4.every((x) => x === 0xff), true, 'the unlock bits are the Cash file, not DGame');
});

test('Unicorn perturbation map: which GameData bytes the Init functions write (gd-init)', () => {
  const doc = load('gd-init.json');
  const touched = (name) => new Set(doc.runs[name].flatMap(([a, n]) => Array.from({ length: n }, (_, i) => a + i)));
  const inRange = (set, lo, hi) => { for (let i = lo; i <= hi; i += 1) if (!set.has(i)) return false; return true; };
  const none = (set, lo, hi) => { for (let i = lo; i <= hi; i += 1) if (set.has(i)) return false; return true; };
  const d = touched('FS_InitDGameData');
  assert.ok(inRange(d, 0x2, 0x2b), 'a New Game zeroes the character switches and the event costume bank gd+8..0x2b');
  assert.ok(none(d, 0x2c, 0x4f), 'not the equip bank (the Costume file)');
  assert.ok(none(d, 0x1802, 0x1824) && none(d, 0x1845, 0x1847), 'not the Cash file lanes (unlock bits / buy bytes)');
  assert.ok(none(d, 0x187f, 0x1887), 'not the event mode bytes');
  assert.deepEqual(doc.runs.FS_InitCostumeData, [[0x2c, 0x24]]);
  const c = touched('FS_InitCashData');
  assert.ok(inRange(c, 0x1802, 0x1824) && inRange(c, 0x1845, 0x1847));
  assert.ok(none(touched('InitializeUseGD'), 0x187f, 0x1887));
});
