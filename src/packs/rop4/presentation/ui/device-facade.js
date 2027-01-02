// @ts-check
/**
 * Pack-4 device seams of the ported front-end frames: the `host.fs` (FileSystem), `host.game` (GameData) and `host.csv` (CSVData)
 * facades the frames call (src/ui/rop4/frames/*.js document the calls), implemented over the port's persistence layer
 * (src/game/rop4/save4.js slots / K records / profile, src/game/rop4/common4.js Common lanes) and the staged catalogs.
 *
 *  - the Common record (`cdg_h`, 0x6a bytes) is the profile envelope's `common` image; the "resident" lanes (gd+0x100 endings, gd+0x10b
 *    keyword bank, gd+0x167a mission bits, gd+0x50 character bank, gd+0x192a completion percent) are the in-memory copy
 *    `FS_LoadCommonDGameData 0x8d4a4` fills and `FS_InitCommonDGameData 0x8ced0` zeroes;
 *  - GameData readers are the shipped ones: `Get2BitSwitch 0x8fe70` (MSB first) over the endings / keyword / character banks,
 *    `GetBitSwitch 0x8fefc` over the mission bits, the keyword / mission counts of the CSV tables (200 keywords, 24 missions: the
 *    Unicorn run of `GetCountAllKeywordType(3)` / `GetCountEnableMissionLevel(3)` outside a game, tests/rop4-parity-ui-device.test.js);
 *  - a slot row shows the DGame header (`FS_SaveDGameData 0x8eb30`: room row, hero character, level byte) and the K record's play time;
 *  - the Cash satellite record keeps the three buy bytes and 35 costume unlock bytes independently of game saves; the title and
 *    playing session read the same resident GameData through `residentGame` (FS_LoadCashData 0x8e6c4).
 */

import {
  decodeCommon4, encodeCommon4, emptyCommonLanes4, get2Bit4, getBit4, set2Bit4, setSwitchEnd4, setMissionSwitch4,
} from '../../domain/common-record.js';
import {
  loadRoP4Profile, saveRoP4Profile, wipeRoP4Common, peekRoP4Slot, loadRoP4KGame, rop4SlotKey, rop4KGameKey, rop4RunKey,
  loadRoP4Cash, loadRoP4CashHave, saveRoP4Cash, ROP4_CASH_HAVE_BYTES,
} from '../../application/save.js';
import { defaultCash4, getBuyItem4, setBuyItem4 } from '../../domain/bonus.js';

/** GetCountAllKeywordType(3) / GetCountEnableMissionLevel(3) outside a game (CSVData::Set_Keyword / Set_Mission row counts). */
export const ROP4_KEYWORD_COUNT = 200;
export const ROP4_MISSION_COUNT = 24;
/** The characters of GetCountEnableChar 0x9027c (`cmp r4,#9`). */
export const ROP4_CHAR_COUNT = 9;

const u8 = (/** @type {any} */ v) => v & 0xff;

/** The 0x46-byte DGame header the NewLoad rows read (decrypted): s16 room row at 0, hero character at 2, level byte at 0xb. */
export function slotHeaderBytes(/** @type {any} */ { room = 0, hero = 0, level = 0 } = {}) {
  const b = new Uint8Array(0x46);
  b[0] = room & 0xff; b[1] = (room >> 8) & 0xff;
  b[2] = hero & 0xff;
  b[0xb] = level & 0xff;
  return b;
}

/** The 9-byte K record: play time (int64 LE ms) + the all-clear byte. */
export function kRecordBytes(/** @type {any} */ { playTimeMs = 0, allClear = 0 } = {}) {
  const b = new Uint8Array(9);
  let v = BigInt.asUintN(64, BigInt(Math.max(0, Math.floor(playTimeMs))));
  for (let i = 0; i < 8; i += 1) { b[i] = Number(v & 0xffn); v >>= 8n; }
  b[8] = allClear & 0xff;
  return b;
}

function deviceReadCash(/** @type {any} */ S) {
  try { return loadRoP4Cash(S.storage); } catch { return null; }
}

function deviceReadCashHave(/** @type {any} */ S) {
  try { return loadRoP4CashHave(S.storage); } catch { return null; }
}

function deviceCashBytes(/** @type {any} */ S) {
  const g = S.residentGame();
  return g ? [(g.buyFlagCash4 ?? 0) & 0xff, (g.buyBonus4 ?? 0) & 0xff,
    (g.buyItems?.[0] === 1 ? 1 : 0) | (g.buyItems?.[1] === 1 ? 2 : 0)] : [...S.cash];
}

function deviceInstallCash(/** @type {any} */ S, /** @type {any} */ bytes, /** @type {any} */ have = null) {
  S.cash = [...bytes];
  if (have !== null) S.cashHave.splice(0, ROP4_CASH_HAVE_BYTES, ...have);
  const g = S.residentGame();
  if (!g) return;
  g.buyFlagCash4 = S.cash[0];
  g.buyBonus4 = S.cash[1];
  g.buyItems = [S.cash[2] & 1, (S.cash[2] >> 1) & 1];
  if (have !== null) {
    if (!Array.isArray(g.costumeHave4)) g.costumeHave4 = new Array(ROP4_CASH_HAVE_BYTES).fill(0);
    g.costumeHave4.splice(0, ROP4_CASH_HAVE_BYTES, ...have);
  }
}

function deviceHaveBytes(/** @type {any} */ S) {
  return S.residentGame()?.costumeHave4 ?? S.cashHave;
}

function devicePersistCommon(/** @type {any} */ S) {
  const common = encodeCommon4(S.lanes);
  saveRoP4Profile(S.storage, { options: loadRoP4Profile(S.storage).options, endings: common.slice(1, 12), common });
}

function deviceSlotEnvelope(/** @type {any} */ S, /** @type {any} */ slot) {
  const p = peekRoP4Slot(S.storage, { slot });
  return p && p.ok ? p.envelope : null;
}

/**
 * @param {object} o
 * @param {Storage} o.storage localStorage-like store
 * @param {object} o.content staged content.json (rooms / chars catalogs)
 * @param {(s: string) => Uint8Array} o.encode text -> CP949 bytes
 * @param {(mapId: number) => ({ room: number, level: number }|null)} [o.headerOfMap] scene header cells of a saved map
 * @param {(mode: number, slot: number) => void} [o.onLoadDataType] FS_LoadDataType(mode, slot): the app starts / continues the game
 * @param {() => (object|null)} [o.residentGame] the title or playing session's resident GameData (Cash buy and costume-have cells)
 * @param {(slot: number) => number} [o.buyBits] legacy GetBuyItem(0, n) reader used only when no resident GameData exists
 */
export function createRoP4Device(/** @type {any} */ { storage, content, encode, headerOfMap = () => null, onLoadDataType = () => {}, residentGame = () => null, buyBits = null }) {
  /** @type {any} */ const S = {
    storage, residentGame,
    lanes: emptyCommonLanes4(),
    cash: null, cashHave: null,
  };
  // A cold title has resident Cash cells even while its full VM boot is loading. Loading the file explicitly installs/persists the default.
  const storedCash = deviceReadCash(S);
  S.cash = storedCash ?? defaultCash4();
  S.cashHave = (storedCash === null ? null : deviceReadCashHave(S)) ?? new Array(ROP4_CASH_HAVE_BYTES).fill(0);

  const fs = {
    isExistCGData: () => loadRoP4Profile(storage).common !== null,
    /** @this {any} */ loadCommonDGameData() {
      const { common } = loadRoP4Profile(storage);
      S.lanes = common !== null ? decodeCommon4(common) : emptyCommonLanes4();
    },
    isExistCashData: () => deviceReadCash(S) !== null,
    /** FS_LoadCashData 0x8e6c4: stored cells, or Init + SetBuyItem(2,0,1) + Save 0x8e7b4..0x8e7d8. */
    /** @this {any} */ loadCashData() {
      const stored = deviceReadCash(S);
      deviceInstallCash(S, stored ?? defaultCash4(), stored === null ? new Array(ROP4_CASH_HAVE_BYTES).fill(0)
        : (deviceReadCashHave(S) ?? new Array(ROP4_CASH_HAVE_BYTES).fill(0)));
      if (stored === null) fs.saveCashData();
      return stored === null;
    },
    /** FS_SaveCashData 0x8e5e4: buy bytes gd+0x1845..7 and unlock bank gd+0x1802 x 0x23. */
    /** @this {any} */ saveCashData() {
      try { return saveRoP4Cash(storage, deviceCashBytes(S), { have: Array.from(deviceHaveBytes(S)).slice(0, ROP4_CASH_HAVE_BYTES) }); }
      catch { return false; }
    },
    /** FS_SaveDataType(1 / 2) 0x8f028 dispatches the Cash record. Other files belong to their own facade. */
    saveDataType: (/** @type {any} */ type) => ((type === 1 || type === 2) ? fs.saveCashData() : false),
    isExistDGData: (/** @type {any} */ slot) => deviceSlotEnvelope(S, slot) !== null,
    /** @this {any} */ loadSlotData(/** @type {any} */ slot) {
      const env = deviceSlotEnvelope(S, slot);
      if (!env) return new Uint8Array(0x46);
      const cp = env.checkpoint;
      const head = headerOfMap(cp.mapId) ?? { room: 0, level: 0 };
      // DGame +0xb is this slot's own cGVar+6 episode part (0-based), even when
      // it is 0 — never the live session's/provider's current level. A legacy
      // slot without the lane is the zero install (byte 0); slotHeaderBytes
      // masks the stored integer to the header byte.
      return slotHeaderBytes({ room: head.room, hero: cp.heroChar ?? 0, level: cp.epBuyPart4 ?? 0 });
    },
    /** @this {any} */ loadSlotKData(/** @type {any} */ slot) {
      let k = null;
      try { k = loadRoP4KGame(storage, { slot }); } catch { k = null; }
      return kRecordBytes({ playTimeMs: k?.playTimeMs ?? 0, allClear: k?.allClear192E ?? 0 });
    },
    loadDataType: (/** @type {any} */ mode, /** @type {any} */ slot) => onLoadDataType(mode, slot),
    /** @this {any} */ initKGameData() {},
    /** @this {any} */ initCommonDGameData() { S.lanes = emptyCommonLanes4(); },
    /** @this {any} */ removeAllDFile() {
      for (let s = 0; s < 3; s += 1) { try { storage.removeItem(rop4SlotKey(s)); } catch { /* expected: one storage key never fakes the rest */ } }
      try { storage.removeItem(rop4RunKey()); } catch { /* expected: legacy run key removal is best-effort */ }
    },
    /** @this {any} */ removeAllKFile() {
      for (let s = 0; s < 3; s += 1) { try { storage.removeItem(rop4KGameKey(s)); } catch { /* expected: one storage key never fakes the rest */ } }
    },
    /** @this {any} */ removeCommonDGameData() { wipeRoP4Common(storage); S.lanes = emptyCommonLanes4(); },
  };

  const game = {
    countEnableKeywordType: () => ROP4_KEYWORD_COUNT,
    keywordId: (/** @type {any} */ i) => i,
    getSwitchKeyword: (/** @type {any} */ id) => get2Bit4(S.lanes.keyword, id),
    /** @this {any} */ setSwitchKeyword(/** @type {any} */ id, /** @type {any} */ v) { set2Bit4(S.lanes.keyword, id, v); },
    getSwitchEnd: (/** @type {any} */ k) => get2Bit4(S.lanes.endings, k),
    /** @this {any} */ setSwitchEnd(/** @type {any} */ k, /** @type {any} */ v) { setSwitchEnd4(S.lanes.endings, S.lanes.mission, k, v, { inGame: false }); },
    countEnableMissionLevel: () => ROP4_MISSION_COUNT,
    missionId: (/** @type {any} */ i) => i,
    getMissionSwitch: (/** @type {any} */ id) => getBit4(S.lanes.mission, id),
    /** @this {any} */ setMissionSwitch(/** @type {any} */ id, /** @type {any} */ v) { setMissionSwitch4(S.lanes.mission, id, v, { inGame: false }); },
    /** GetCountEnableChar(true) 0x9027c outside a game: the characters whose collect switch (gd+0x50 bank) is 1 or 2. */
    /** @this {any} */ countEnableChar() {
      let n = 0;
      for (let c = 0; c < ROP4_CHAR_COUNT; c += 1) { const v = get2Bit4(S.lanes.charMirror, c); if (v === 1 || v === 2) n += 1; }
      return n;
    },
    /** @this {any} */ countOpenKeywordType() {
      let n = 0;
      for (let i = 0; i < ROP4_KEYWORD_COUNT; i += 1) if (get2Bit4(S.lanes.keyword, i) !== 0) n += 1;
      return n;
    },
    /** @this {any} */ storeCompletion(/** @type {any} */ pct) { S.lanes.compPercent = u8(pct); devicePersistCommon(S); },
    /** GameData::GetBuyItem 0x91404: read resident GameData at title or in play, including bonus and episode lanes. */
    /** @this {any} */ getBuyItem(/** @type {any} */ type, /** @type {any} */ n) {
      if (type === 0 && !residentGame() && typeof buyBits === 'function') return buyBits(n) & 0xff;
      return getBuyItem4(deviceCashBytes(S), type, n);
    },
    /** GameData::SetBuyItem 0x91388 mutates resident Cash; FS_SaveCashData remains the explicit persistence boundary. */
    /** @this {any} */ setBuyItem(/** @type {any} */ type, /** @type {any} */ n, /** @type {any} */ value) {
      const bytes = deviceCashBytes(S);
      setBuyItem4(bytes, type, n, value);
      deviceInstallCash(S, bytes);
    },
    /** @this {any} */ insertBonusItemInInventory() {},
  };

  const csv = {
    roomName: (/** @type {any} */ i) => encode(content?.rooms?.[i]?.name ?? ''),
    charName: (/** @type {any} */ i) => encode(content?.chars?.[i]?.name ?? ''),
  };

  return { fs, game, csv, /** @this {any} */ get lanes() { return S.lanes; }, /** @this {any} */ get cashHave() { return deviceHaveBytes(S); } };
}
