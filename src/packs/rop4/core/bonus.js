// @ts-check
/** GAME-PACK 4 (RoP4) collection bonus + the Cash buy flags — pure, no DOM, no VM import.
 *
 * Native (all `libroomofprey4.arm32`, replayed under Unicorn by `tools/rop-audit/rop4-bonus-cpu.py`, vectors in
 * `tests/fixtures/rop4-parity-saves/bonus-vectors.json`, tests in `tests/rop4-parity-bonus.test.js`):
 *
 * - The Cash record (`FS_SaveCashData 0x8e5e4` / `FS_LoadCashData 0x8e6c4`, file `c_g`, 0x26 bytes) carries the
 *   three buy bytes `gd+0x1845` (id 0: the extra save slots 2 / 3, `GetBuyItem(0, slot-1)`), `gd+0x1846` (id 1: the
 *   two "bonus item granted" flags this module writes) and `gd+0x1847` (id 2: the two cond-0 flags of scene 0).
 *   A device with NO cash file takes the default install `FS_InitCashData 0x8cfe0` (everything zero) followed by
 *   `SetBuyItem(2, 0, 1) 0x8e7d0` and a save: bit 0 of `gd+0x1847` is SET on every fresh install
 *   (`FS_LoadDataType 0x8fcf4` runs it for New Game `0x8fd4c` and Continue `0x8fdc8`, `TitleFrame::LoadDataFile
 *   0xcccac` at boot). Scene 0's entry gate therefore takes its F1 arm (-> scene 48) on every run.
 * - `GameData::GetBuyItem 0x91404` / `SetBuyItem 0x91388`: ids 0 / 1 / 2 select the byte, the s16 index the
 *   LSB-first bit; `SetBuyItem` ignores an index past 2 (id 0 / 1) or 1 (id 2); `GetBuyItem` of any other id is -1.
 * - `GameData::CheckCollectBonus 0x92b24` (`CharMenu::CM_CheckCollectBonus 0x4ff4c`, title-side char menu only,
 *   `[_cGVar+0xa] == 0`): awards mission 20 / 21 / 22 when the 80 profile ids / the keyword bank (`gd+0x193e`
 *   entries) / the ending bank (`gd+0x1936` entries) are complete, stamps the bonus flag `SetBuyItem(1, 0|1, 1)`
 *   for 20 / 21, and returns the awarded set as bits 0x80 / 0x40 / 0x20 (+ 0x10 for mission 23).
 * - `GameData::InsertBonusItemInInventory 0x91618` (`NewLoad` `0xb9b4c` / `0xba104`, after
 *   `FS_LoadDataType`): the bonus items 174 / 175 / 176 / 177 for missions 20 / 21 / 22 / 23 (items 174 / 175 also
 *   for the granted flags), each inserted once while the bag lacks it; the two flags are stamped (and the Cash
 *   record saved, `FS_SaveDataType(1) 0x8f028`) the first time their item goes in.
 */

import { get2Bit4, getBit4, setBit4, setMissionSwitch4 } from './common-record.js';
import { applyRoP4Patch } from './patches/policy.js';
import { gainItem4, hasItem4 } from './inventory.js';

/** `FS_SaveCashData` record width (`mov r1,#0x26 0x8e690`). */
export const ROP4_CASH_RECORD_BYTES = 0x26;
/** Cash buy byte ids (`gd+0x1845 + id`). */
export const ROP4_BUY_SLOT_ID = 0;
export const ROP4_BUY_BONUS_ID = 1;
export const ROP4_BUY_FLAG_ID = 2;
/** The bonus items: missions 20 / 21 / 22 / 23. */
export const ROP4_BONUS_ITEMS = Object.freeze([0xae, 0xaf, 0xb0, 0xb1]);
export const ROP4_PROFILE_ID_COUNT = 0x50; // `cmp r2,#0x500000 0x92b40`
export const ROP4_COLLECT_BONUS_BITS = Object.freeze({ profile: 0x80, keyword: 0x40, ending: 0x20, all: 0x10 });

/**
 * @param {any} v
 * @returns {any}
 */
const s8 = (v) => ((v & 0xff) << 24) >> 24;

/** The default Cash install: zero bytes + `SetBuyItem(2, 0, 1)` (`FS_LoadCashData 0x8e7b4-0x8e7d0`). */
export function defaultCash4() {
  const cash = [0, 0, 0];
  setBuyItem4(cash, ROP4_BUY_FLAG_ID, 0, 1);
  return cash;
}

/** `GameData::GetBuyItem(id, idx) 0x91404` (an s8 result: 0 / 1, or -1 for an unknown id). */
/**
 * @param {any} cash
 * @param {any} id
 * @param {any} idx
 * @returns {any}
 */
export function getBuyItem4(cash, id, idx) {
  if (id !== 0 && id !== 1 && id !== 2) return -1;
  return s8(getBit4([cash[id] ?? 0], idx));
}

/** `GameData::SetBuyItem(id, idx, value) 0x91388`. */
/**
 * @param {any} cash
 * @param {any} id
 * @param {any} idx
 * @param {any} value
 * @returns {any}
 */
export function setBuyItem4(cash, id, idx, value) {
  let limit;
  if (id === 1 || id === 0) limit = 2; // `cmp r2,#2 / bgt`
  else if (id === 2) limit = 1; // `cmp r2,#1 / bgt`
  else return;
  if (idx > limit) return;
  const bank = [cash[id] ?? 0];
  setBit4(bank, idx, value & 0xff);
  cash[id] = bank[0];
}

/**
 * `GameData::CheckCollectBonus 0x92b24`.
 * `s` = { profile, keyword, ending, mission (4 B), kwCount, endCount, cash (3 B), inGame } — the banks are
 * mutated in place exactly like the guest's `gd`. Returns the s8 result (awarded bits).
 */
/**
 * @param {any} s
 * @param {any} optsArg
 * @returns {any}
 */
export function checkCollectBonus4(s, optsArg = {}) {
  const opts = { inGame: s.inGame === true };
  /**
   * @param {any} id
   * @returns {any}
   */
  const mission = (id) => {
    const popups = setMissionSwitch4(s.mission, id, 1, opts);
    if (Array.isArray(s.popups)) s.popups.push(...popups);
  };
  const hadM23 = getBit4(s.mission, 0x17) !== 0;
  let r5 = 0;
  // profile: ids 0..0x4f all non-zero
  let all = true;
  for (let i = 0; i < ROP4_PROFILE_ID_COUNT; i += 1) {
    if (get2Bit4(s.profile, i) === 0) { all = false; break; }
  }
  const m20 = getBit4(s.mission, 0x14);
  if (m20 === 0 && all) {
    mission(0x14);
    setBuyItem4(s.cash, ROP4_BUY_BONUS_ID, 0, 1);
    r5 = 0x80;
  } else {
    r5 = 0;
  }
  // keywords: ids 0..count-1 (a count <= 0 is vacuously complete)
  /**
   * @param {any} bank
   * @param {any} count
   * @returns {any}
   */
  const loopAll = (bank, count) => {
    for (let i = 0; i < count; i += 1) if (get2Bit4(bank, i) === 0) return false;
    return true;
  };
  all = loopAll(s.keyword, s.kwCount);
  if (getBit4(s.mission, 0x15) === 0 && all) {
    mission(0x15);
    setBuyItem4(s.cash, ROP4_BUY_BONUS_ID, 1, 1);
    r5 |= 0x40;
  }
  // endings
  all = loopAll(s.ending, s.endCount);
  if (getBit4(s.mission, 0x16) === 0 && all) {
    mission(0x16);
    r5 |= 0x20;
  }
  // missions 0..22 all set
  all = true;
  for (let i = 0; i < 0x17; i += 1) if (getBit4(s.mission, i) === 0) { all = false; break; }
  const nativeM23 = getBit4(s.mission, 0x17) === 0 && (r5 & 0x80) !== 0 && (r5 & 0x60) === 0x60 && all;
  if (nativeM23 || (!hadM23 && all && applyRoP4Patch(optsArg?.patchPolicy ?? s.patchPolicy, 'ROP4-B15', 'bonus.checkCollectBonusM23', { r5, hadM23 }))) {
    mission(0x17);
    r5 |= 0x10;
  }
  return s8(r5);
}

/**
 * `GameData::InsertBonusItemInInventory 0x91618`. `s` = { mission, cash, game (the bag owner), save() } —
 * `save()` is `FS_SaveDataType(1)` (the Cash record). Returns the number of saves it requested.
 */
/**
 * @param {any} s
 * @returns {any}
 */
export function insertBonusItems4(s) {
  let saves = 0;
  /**
   * @param {any} id
   * @returns {any}
   */
  const have = (id) => hasItem4(s.game, id);
  /**
   * @param {any} id
   * @returns {any}
   */
  const put = (id) => { gainItem4(s.game, id); };
  /**
   * @param {any} idx
   * @returns {any}
   */
  const stamp = (idx) => {
    if (getBuyItem4(s.cash, ROP4_BUY_BONUS_ID, idx) === 0) {
      setBuyItem4(s.cash, ROP4_BUY_BONUS_ID, idx, 1);
      s.save();
      saves += 1;
    }
  };
  // item 174 (mission 20 or the granted flag 0)
  if (getBuyItem4(s.cash, ROP4_BUY_BONUS_ID, 0) !== 0 || getBit4(s.mission, 0x14) !== 0) {
    if (!have(0xae)) {
      put(0xae);
      stamp(0);
    }
  }
  // item 175 (mission 21 or the granted flag 1)
  if (getBuyItem4(s.cash, ROP4_BUY_BONUS_ID, 1) !== 0 || getBit4(s.mission, 0x15) !== 0) {
    if (!have(0xaf)) {
      put(0xaf);
      stamp(1);
    }
  }
  // item 176 (mission 22)
  if (getBit4(s.mission, 0x16) !== 0 && !have(0xb0)) put(0xb0);
  // item 177 (mission 23)
  if (getBit4(s.mission, 0x17) !== 0 && !have(0xb1)) put(0xb1);
  return saves;
}
