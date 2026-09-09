/** Pack-4 native parity — the collection bonus and the Cash record (audit 2026-10-01, `[rop4-parity-saves]`).
 *
 *  Vectors: `tools/rop-audit/rop4-bonus-cpu.py` -> `tests/fixtures/rop4-parity-saves/bonus-vectors.json`
 *  (GameData::CheckCollectBonus @0x92b24, InsertBonusItemInInventory @0x91618, FS_SaveCashData @0x8e5e4,
 *  FS_LoadCashData @0x8e6c4, FS_LoadDataType @0x8fcf4 on a fresh device — the real instruction words).
 *
 *  1. CheckCollectBonus / InsertBonusItemInInventory replayed through src/game/rop4/bonus4.js.
 *  2. The Cash record: layout, the fresh-install default (bit 0 of gd+0x1847 is SET), and the port session
 *     installing it: scene 0 -> 48 on a fresh run, the chapter select after a cleared run.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  checkCollectBonus4, insertBonusItems4, defaultCash4, getBuyItem4, setBuyItem4,
  ROP4_CASH_RECORD_BYTES, ROP4_BONUS_ITEMS,
} from '../src/game/rop4/bonus4.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';

const ROOT = new URL('../', import.meta.url);
const BIN = fs.readFileSync(new URL('.analysis/rop4/native/libroomofprey4.arm32', ROOT));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const V = JSON.parse(fs.readFileSync(new URL('tests/fixtures/rop4-parity-saves/bonus-vectors.json', ROOT), 'utf8'));

test('native words: CheckCollectBonus awards missions 20 / 21 / 22 (+23) and stamps the bonus flags 0 / 1', () => {
  // SetMissionSwitch(0x14 / 0x15 / 0x16 / 0x17) and SetBuyItem(1, 0|1, 1)
  assert.equal(branchTarget(0x92dcc), 0x92a48, 'SetMissionSwitch(0x14) @0x92dcc');
  assert.equal(u32(0x92dc0), 0xe3a01014, 'mov r1,#0x14');
  assert.equal(branchTarget(0x92de0), 0x91388, 'SetBuyItem(1, 0, 1) @0x92de0');
  assert.equal(u32(0x92de4), 0xe3a05080, 'mov r5,#0x80 (profile award bit)');
  assert.equal(branchTarget(0x92d34), 0x92a48, 'SetMissionSwitch(0x15)');
  assert.equal(branchTarget(0x92d4c), 0x91388, 'SetBuyItem(1, 1, 1)');
  assert.equal(u32(0x92d48), 0xe3855040, 'orr r5,r5,#0x40 (keyword award bit)');
  assert.equal(u32(0x92d80), 0xe3855020, 'orr r5,r5,#0x20 (ending award bit)');
  assert.equal(u32(0x92dac), 0xe3855010, 'orr r5,r5,#0x10 (all-missions bit)');
  assert.equal(u32(0x92b40), 0xe3520605, 'cmp r2,#0x500000: 80 profile ids');
  // the caller: CharMenu::CM_CheckCollectBonus runs it only with the in-game flag clear
  assert.equal(branchTarget(0x4fffc), 0x92b24);
  assert.equal(u32(0x4ff64), 0xe5d8300a, 'ldrb r3,[r8,#0xa] (in-game flag)');
  assert.equal(u32(0x4ff68), 0xe3530000);
  assert.equal(u32(0x4ff6c), 0x0a000000, 'beq @0x4ff74 (run only when clear)');
});

test('Unicorn: CheckCollectBonus replays 260 random banks (return bits, mission bank, bonus flags, popups)', () => {
  const stats = { awarded: 0, zero: 0, ret: new Set() };
  V.collect.forEach((v, i) => {
    const s = {
      profile: [...v.pre.profile], keyword: [...v.pre.keyword], ending: [...v.pre.ending], mission: [...v.pre.mission],
      kwCount: v.pre.kwCount, endCount: v.pre.endCount, cash: [...v.pre.cash], inGame: v.inGame === 1, popups: [],
    };
    const ret = checkCollectBonus4(s);
    const at = `case ${i}`;
    assert.equal(ret, v.ret, `${at} return`);
    assert.deepEqual(s.mission, v.post.mission, `${at} mission bank`);
    assert.deepEqual(s.cash, v.post.cash, `${at} cash bytes`);
    assert.deepEqual(s.popups, v.popups, `${at} collect popups`);
    stats.ret.add(ret);
    if (ret === 0) stats.zero += 1; else stats.awarded += 1;
  });
  assert.ok(stats.awarded > 60 && stats.zero > 60, `both outcomes covered (${stats.awarded} / ${stats.zero})`);
  assert.ok(stats.ret.size >= 6, `distinct award sets: ${[...stats.ret].join(',')}`);
});

const fakeGame = (bag) => ({ itemSlots: bag.filter((v) => v >= 0) });

test('Unicorn: InsertBonusItemInInventory replays 160 random banks (bag, granted flags, cash saves)', () => {
  let inserted = 0;
  let saved = 0;
  V.insert.forEach((v, i) => {
    const game = fakeGame(v.bag);
    const cash = [...v.cash];
    const mission = [...v.mission];
    let saves = 0;
    const n = insertBonusItems4({ mission, cash, game, save: () => { saves += 1; } });
    const bag = Array.from({ length: 16 }, (_, k) => (k < game.itemSlots.length ? game.itemSlots[k] : -1));
    assert.deepEqual(bag, v.bagAfter, `case ${i} bag`);
    assert.deepEqual(cash, v.cashAfter, `case ${i} cash`);
    assert.equal(saves, v.saves.length, `case ${i} FS_SaveDataType(1) calls`);
    assert.equal(n, v.saves.length);
    if (v.bagAfter.filter((x) => x >= 0).length > v.bag.filter((x) => x >= 0).length) inserted += 1;
    saved += saves;
  });
  assert.ok(inserted > 30 && saved > 20, `inserted ${inserted}, saves ${saved}`);
  assert.deepEqual([...ROP4_BONUS_ITEMS], [174, 175, 176, 177]);
});

test('Unicorn: the Cash record (0x26 bytes: gd+0x1845, gd+0x1846, 0x23 pad from gd+0x1802, gd+0x1847)', () => {
  assert.equal(ROP4_CASH_RECORD_BYTES, 0x26);
  for (const c of V.cash.save) {
    // gd image starts at gd+0x1802: +0x43 = 0x1845, +0x44 = 0x1846, +0x45 = 0x1847
    assert.equal(c.record.length, 0x26);
    assert.equal(c.record[0], c.gd[0x43], 'rec[0] = gd+0x1845');
    assert.equal(c.record[1], c.gd[0x44], 'rec[1] = gd+0x1846');
    assert.deepEqual(c.record.slice(2, 0x25), c.gd.slice(0, 0x23), 'rec[2..0x24] = gd+0x1802..0x1824');
    assert.equal(c.record[0x25], c.gd[0x45], 'rec[0x25] = gd+0x1847');
  }
  for (const c of V.cash.load) {
    assert.equal(c.post[0x43], c.record[0]);
    assert.equal(c.post[0x44], c.record[1]);
    assert.deepEqual(c.post.slice(0, 0x23), c.record.slice(2, 0x25));
    assert.equal(c.post[0x45], c.record[0x25]);
  }
  // no cash file: zero install + SetBuyItem(2, 0, 1) + a save of exactly that
  const m = V.cash.missing;
  assert.deepEqual(m.post.slice(0x43, 0x46), [0, 0, 1], 'FS_LoadCashData default: bit 0 of gd+0x1847 set');
  assert.ok(m.post.slice(0, 0x23).every((b) => b === 0));
  assert.equal(m.saved[0x25], 1, 'the default is written back (FS_SaveCashData @0x8e7d8)');
  assert.deepEqual(V.fresh.cash, [0, 0, 1], 'FS_LoadDataType(0) on a fresh device installs the same default');
  assert.deepEqual(V.fresh.saved, ['c_g']);
  assert.equal(V.fresh.mapId, 0, 'FS_InitDGameData leaves map 0 (scene 0 = the funnel)');
  assert.deepEqual(defaultCash4(), [0, 0, 1]);
  // GetBuyItem / SetBuyItem rules
  const c = [0, 0, 0];
  setBuyItem4(c, 2, 2, 1); // idx past 1 for id 2: ignored
  setBuyItem4(c, 0, 3, 1); // idx past 2 for id 0: ignored
  setBuyItem4(c, 3, 0, 1); // unknown id
  assert.deepEqual(c, [0, 0, 0]);
  setBuyItem4(c, 0, 2, 1);
  setBuyItem4(c, 1, 1, 1);
  setBuyItem4(c, 2, 1, 1);
  assert.deepEqual(c, [4, 2, 2]);
  assert.equal(getBuyItem4(c, 7, 0), -1);
  assert.equal(getBuyItem4(c, 0, 2), 1);
});

const EP = JSON.parse(fs.readFileSync(new URL('tests/fixtures/rop4-parity-saves/epbuy-vectors.json', ROOT), 'utf8'));

test('native words: op22 is EventMgr::SetEpBuyPop; part 0 and a bought part run RunEpBuyEvent -> CheckAndDoEvent(-1, t1)', () => {
  assert.equal(u32(0x89274), 0xe3560000, 'cmp r6,#0 (part)');
  assert.equal(u32(0x89278), 0x0a000021, 'beq @0x89304: part 0 straight to RunEpBuyEvent(true)');
  assert.equal(branchTarget(0x892dc), 0x91404, 'GetBuyItem(2, part - 1): the cond-0 bit of gd+0x1847');
  assert.equal(branchTarget(0x89310), 0x88f1c, 'tail RunEpBuyEvent(true)');
  assert.equal(branchTarget(0x89320), 0x7fb24, 'unbought: ChangeEpBuyPopState(1), the retired purchase popup');
  assert.equal(branchTarget(0x88f70), 0x88eb8, 'RunEpBuyEvent tails CheckAndDoEvent(-1, [+0x7b6])');
  assert.equal(branchTarget(0x88f48), 0x847e8, 'StopScript first');
});

test('Unicorn: SetEpBuyPop(part, t1, t2) replays 240 vectors through op22 (parts 0..2 x the two modelled cash bits)', () => {
  let checked = 0;
  for (const v of EP) {
    if (v.mode < 0 || v.mode > 2 || v.cash > 3 || v.t1 > 5) continue; // the port models cash bits 0 / 1 and the corpus parts 0..2
    const hex = `16${[v.mode & 0xff, v.t1, v.t2].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
    const session = new RoP4GameSession({
      maps: [{
        id: 900, imageId: 0, doors: [],
        functions: { count: 1, chunks: [{ id: 0, hex }] },
        conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
        strings: { count: 0, entries: [] },
      }],
      sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: { id: 4 }, clearCount: 0,
    });
    session.game.buyItems = [v.cash & 1, (v.cash >> 1) & 1];
    session.loadMap(900);
    const fx = session.effects.find((e) => e.via === 'CameraWork22');
    const dispatched = v.log.some((e) => e[0] === 'checkAndDoEvent');
    assert.equal(fx.epBuy.bought, dispatched, `part ${v.mode} cash ${v.cash}: bought == native dispatch`);
    const goto = session.effects.find((e) => e.type === 'eventGoto' && e.via === 'RunEpBuyEvent');
    if (dispatched) {
      assert.equal(goto.eventId, v.log.find((e) => e[0] === 'checkAndDoEvent')[2], 'the event id is t1');
    } else {
      assert.equal(goto, undefined, 'the retired purchase popup never dispatches');
      assert.ok(v.log.some((e) => e[0] === 'popupState' && e[1] === 1));
    }
    checked += 1;
  }
  assert.ok(checked >= 70, `replayed ${checked}`);
});
