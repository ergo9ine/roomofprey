// @ts-check
/**
 * `GameData` readers / writers of the Keyword, ProfileBase and CollectDetail frames (notebook agent A), installed onto the collection
 * game seam of collect4.js (`createCollectGame`) by `installNotebookA(game, { rows, log })`. Ported from the shipped routines
 * (libroomofprey4.arm32) and replayed through the frames against the ARM code (tools/rop-audit/rop4-notebook-a-cpu.py,
 * tests/rop4-parity-notebook-a*.test.js).
 *
 *  - keyword bank = gd+0x10b (2-bit, MSB first: GetSwitchKeyword 0x90474 -> Get2BitSwitch 0x8fe70); SetSwitchKeyword 0x90494 drops ids
 *    above 0xc7 (`lsl r3,r1,#16 ; cmp r3,#0xc70000 ; bxhi lr`), then Set2BitSwitch 0x8fea8 ORs the UNMASKED value byte into the cell;
 *  - the keyword id list gd+0x138+6 (s16 ids) the Keyword frame pages through is filled by `GetCountEnableKeywordType 0x906cc`: outside a
 *    game (cGVar[0xa] == 0) by `GetCountAllKeywordType 0x905c4` (every row of the tab's flagA, tab 3 = all rows in order, the locked ones
 *    included), inside a game by `GetKeywordType 0x904c0` twice (rows whose switch is 1 = new first, then 2 = read);
 *  - the per-type row counters gd+0x1938 / 0x193a / 0x193c (flagA 0 / 1 / 2) and their sum gd+0x193e are set by `CSVData::Set_Keyword
 *    0x4ec94` (the CSV is loaded while any of the frames is up: KW_LoadRes 0xa58b4) and read by `KW_GetKeyListMaxCount 0xa4638`,
 *    `GetCountOpenKeywordType 0x90764` (rows of the tab with a non-zero switch) and `GetCountAllOpenKeyword 0x90838`;
 *  - profile bank = gd+0x2ce: GetSwitchProfile 0x908d0, SetSwitchProfile 0x90984 (ids above 0x59 dropped); the id list gd+0x2e6 is the
 *    one GetCountEnableProfile 0x908f0 (collect4.js) fills.
 */
import { get2Bit4 } from './common-record.js';

/**
 * @param {any} v
 * @returns {any}
 */
const s8 = (v) => ((v & 0xff) >= 0x80 ? (v & 0xff) - 0x100 : v & 0xff);
/**
 * @param {any} v
 * @returns {any}
 */
const s16 = (v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);

/** Set2BitSwitch(bank, id, v) 0x8fea8 for id >= 0: the 2-bit cell is cleared, then the (unmasked) value byte is shifted in and ORed. */
/**
 * @param {any} bank
 * @param {any} id
 * @param {any} value
 * @returns {any}
 */
function set2BitNative(bank, id, value) {
  const index = id >> 2;
  const s = 2 * (3 - (id & 3));
  for (let i = bank.length; i <= index; i += 1) bank[i] = 0;
  bank[index] = ((bank[index] & ~(3 << s)) | ((value & 0xff) << s)) & 0xff;
}

/**
 * @param {any} game the collection game seam (createCollectGame)
 * @param {any} o
 * the CSV row seam (csvrows4-a.js createCsvRowsA)
 * request logger (host.request)
 * cGVar[0xa]
 */
export function installNotebookA(game, { rows, log = () => {}, inGame = game.inGame }) {
  const { lanes, gd } = game;
  gd.kwList = new Array(0x100).fill(0); // gd+0x138+6: s16 keyword ids
  const total = () => rows.keywordCount;

  /** The four counters gd+0x1938..0x193e as Set_Keyword 0x4ec94 leaves them (flagA 0 / 1 / 2 rows, the sum). */
  const counts = () => {
    const c = [0, 0, 0, 0];
    for (let i = 0; i < total(); i += 1) { const t = s8(rows.keyword(i).b1); if (t >= 0 && t <= 3) c[t] += 1; }
    c[3] = (c[0] + c[1] + c[2]) & 0xffff;
    return c;
  };
  let cache = null;
  const cnt = () => (cache ??= counts());

  Object.assign(game, {
    /**
     * @param {any} id
     * @returns {any}
     */
    keywordRow: (id) => rows.keyword(id),
    /** GameData::GetSwitchKeyword(id) 0x90474. */
    /**
     * @param {any} id
     * @returns {any}
     */
    getSwitchKeyword: (id) => s8(get2Bit4(lanes.keyword, id)),
    /** GameData::SetSwitchKeyword(id, v) 0x90494 (the request is logged at entry, before the id guard). */
    /**
     * @param {any} id
     * @param {any} v
     * @returns {any}
     */
    setSwitchKeyword(id, v) {
      log('SetSwitchKeyword', s16(id), s8(v));
      if ((s16(id) & 0xffff) > 0xc7) return;
      set2BitNative(lanes.keyword, id, v);
    },
    /** GameData::GetSwitchProfile(id) 0x908d0 (`signed char` id). */
    /**
     * @param {any} id
     * @returns {any}
     */
    getSwitchProfile: (id) => s8(get2Bit4(lanes.profile, id)),
    /** GameData::SetSwitchProfile(id, v) 0x90984: ids above 0x59 (signed compare) are dropped. */
    /**
     * @param {any} id
     * @param {any} v
     * @returns {any}
     */
    setSwitchProfile(id, v) {
      log('SetSwitchProfile', s8(id), s8(v));
      if (s8(id) > 0x59) return;
      set2BitNative(lanes.profile, s8(id), v);
    },
    /** The profile id list cell gd+0x2e6+2i (s16; GetCountEnableProfile fills it). */
    /**
     * @param {any} i
     * @returns {any}
     */
    profileIdAt: (i) => s16(gd.profileList[i] ?? 0),
    /** The id list cell gd+0x138+6+2i (s16). */
    /**
     * @param {any} i
     * @returns {any}
     */
    keywordIdAt: (i) => s16(gd.kwList[i] ?? 0),
    /** KW_GetKeyListMaxCount(tab) 0xa4638: the counter of the tab (null: the cell [0xa8] keeps its value). */
    /**
     * @param {any} tab
     * @returns {any}
     */
    keywordListMax(tab) { const t = s8(tab); return t >= 0 && t <= 3 ? cnt()[t] : null; },
    /** GameData::GetCountOpenKeywordType(tab) 0x90764: rows of the tab whose switch is non-zero (tab 3 = every row; above 3 nothing). */
    /**
     * @param {any} tab
     * @returns {any}
     */
    countOpenKeywordType(tab) {
      const t = s8(tab);
      let n = 0;
      for (let i = 0; i < cnt()[3]; i += 1) {
        if (t !== 3) { if (t > 2) continue; if (s8(rows.keyword(i).b1) !== t) continue; }
        if (get2Bit4(lanes.keyword, i) !== 0) n = (n + 1) & 0xffff;
      }
      return s16(n);
    },
    /** GameData::GetCountAllOpenKeyword() 0x90838. */
    countAllOpenKeyword() {
      let n = 0;
      for (let i = 0; i < cnt()[3]; i += 1) if (get2Bit4(lanes.keyword, i) !== 0) n += 1;
      return s16(n);
    },
    /** GameData::GetKeywordType(start, type, sw) 0x904c0: rows whose switch is `sw` (and flagA == type unless type is -1) appended from list slot `start`. */
    /**
     * @param {any} start
     * @param {any} type
     * @param {any} sw
     * @returns {any}
     */
    getKeywordType(start, type, sw) {
      let fp = start & 0xffff;
      for (let i = 0; i < cnt()[3]; i += 1) {
        if (s8(get2Bit4(lanes.keyword, i)) !== s8(sw)) continue;
        if (s8(type) !== -1 && s8(rows.keyword(i).b1) !== s8(type)) continue;
        gd.kwList[fp] = i;
        fp = (fp + 1) & 0xffff;
      }
      return s16(fp);
    },
    /** GameData::GetCountAllKeywordType(tab) 0x905c4 (menu: the list of every row of the tab). */
    /**
     * @param {any} tab
     * @returns {any}
     */
    countAllKeywordType(tab) {
      const t = s8(tab);
      const n = s16(cnt()[3]);
      if (n <= 0) return 0;
      if (t === 3) { for (let i = 0; i < n; i += 1) gd.kwList[i] = i; return n; }
      let k = 0;
      for (let i = 0; i < n; i += 1) if (s8(rows.keyword(i).b1) === t) { gd.kwList[k] = i; k += 1; }
      return k;
    },
    /** GameData::GetCountEnableKeywordType(tab) 0x906cc. */
    /**
     * @param {any} tab
     * @returns {any}
     */
    countEnableKeywordType(tab) {
      if (!inGame()) return game.countAllKeywordType(tab);
      const t = s8(tab);
      if (t <= 2) return game.getKeywordType(game.getKeywordType(0, t, 1), t, 2);
      return game.getKeywordType(game.getKeywordType(0, -1, 1), -1, 2);
    },
  });
  return game;
}
