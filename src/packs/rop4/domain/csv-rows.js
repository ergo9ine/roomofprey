// @ts-check
/**
 * The CSV rows the collection / notebook frames read through `CSVData` (gd+0x193e keywords, gd+0x1936 endings, the room / goal /
 * mission / timeline / profile / character tables, ...): `host.services.csvRows`. Built from the served content bundle
 * (`public/assets4/content.json`, decoded by `src/packs/rop4/domain/data/catalogs.js` from the shipped records) and every `Set_Text`
 * field is handed out as its stored CP949 bytes (`src/platform/primitives/cp949.js`; `tests/rop4-parity-notebook-csv*.test.js`
 * prove the round trip against the raw records), with numeric cells as the signed / unsigned bytes the native readers load
 * (`ldrsb` / `ldrb`).
 *
 *  - Keyword rows = CSVData+0x34, pitch 0x10 (CSVData::Set_Keyword 0x4ec94): +0 b0 (the character the keyword belongs to: Keyword::
 *    KW_SetKeyInfo 0xa5074 indexes the CharData table with it), +1 flagA (the list type 0..2 the tabs filter on), +2 roomIdx (CSV 9 row),
 *    +3 flagB, +4 imgIdx (0xff = no picture), +8 subject, +0xc description.
 *  - Profile rows (CSV 4, Set_CharListData 0x4ee64) = CSVData+0x20, pitch 0x10: +0 character, +1 roomIdx, +4 subject, +8 picture byte
 *    (0xff = none), +0xc description.
 *  - CharData rows (CSV 3, Set_CharData 0x4ef7c) = CSVData+0x1c, pitch 0x18: the name is the field at +0xc.
 *  - Ending rows (CSV 6, Set_Ending 0x4ea78) = CSVData+0x30, pitch 0x18: +0 type, +1 category, +4 title, +8 category label, +0xc description,
 *    +0x10 hint, +0x14 scene (s16, -1 = none).
 *  - Mission rows (CSV 7, Set_Mission 0x4e988) = CSVData+0x40, pitch 0xc: +0 title, +4 description, +8 group byte.
 */
import { encodeCp949 } from '../../../platform/primitives/cp949.js';

/**
 * @param {any} fn
 * @returns {any}
 */
const memo = (fn) => { const cache = new Map(); return (/** @type {any} */ i) => { if (!cache.has(i)) cache.set(i, fn(i)); return cache.get(i); }; };
/**
 * @param {any} v
 * @returns {any}
 */
const byteOf = (v) => (v === null || v === undefined || v < 0 ? 0xff : v & 0xff);

/**
 * @param {any} list
 * @param {any} i
 * @param {any} what
 * @returns {any}
 */
function rowAt(list, i, what) {
  const r = list[i];
  if (!r) throw new RangeError(`rop4 csv: ${what} row ${i} is outside the table (${list.length})`);
  return r;
}

/** @param {any} content the loaded content bundle (loadRoP4Content) */
export function createCsvRows(content) {
  /**
   * @param {any} s
   * @returns {any}
   */
  const enc = (s) => encodeCp949(s ?? '');
  return {
    /** CSVData Set_Room table (pitch 12): +0 episode / map id byte, +4 room name, +8 s16 marker x, +0xa s16 marker y. */
    room: memo((/** @type {any} */ i) => { const r = rowAt(content.rooms, i, 'room'); return { mapId: r.episode & 0xff, name: enc(r.name), markerX: r.bgIdx, markerY: r.sceneIdx }; }),
    /** CSVData Set_CharData table (pitch 0x18): +0xc the character name (the fifth field: age, height, sex, blood, name, job, talent). */
    char: memo((/** @type {any} */ i) => { const r = rowAt(content.chars, i, 'char'); return { name: enc(r.name) }; }),
    /** CSVData Set_TimeLine table (pitch 12): +0 s8 room index, +4 description, +8 s16 link. */
    timeline: memo((/** @type {any} */ i) => { const r = rowAt(content.timeline, i, 'timeline'); return { roomIdx: r.roomIdx, dsc: enc(r.dsc), link: r.link }; }),
    /** CSVData Set_Mission table (pitch 12): +0 title, +4 description, +8 s8 group (the tab the mission is listed under). */
    mission: memo((/** @type {any} */ i) => { const r = rowAt(content.missions, i, 'mission'); return { title: enc(r.title), dsc: enc(r.dsc), group: r.group }; }),
    /** CSVData Set_Ending table (pitch 0x18): +0 s8 type, +1 s8 category, +4 title. */
    ending: memo((/** @type {any} */ i) => { const r = rowAt(content.endings, i, 'ending'); return { type: r.type, category: r.category, title: enc(r.title) }; }),
    /** CSVData Set_Goal table (pitch 8): +0 title, +4 description. */
    goal: memo((/** @type {any} */ i) => { const r = rowAt(content.goals, i, 'goal'); return { title: enc(r.title), dsc: enc(r.dsc) }; }),
  };
}

/**
 * CSV rows for the Keyword / ProfileBase / CollectDetail frames (merged from csvrows4-a.js).
 * @param {any} content the loaded content bundle (loadRoP4Content)
 */
export function createCsvRowsA(content) {
  /**
   * @param {any} s
   * @returns {any}
   */
  const enc = (s) => encodeCp949(s ?? '');
  return {
    keywordCount: content.keywords.length,
    keyword: memo((/** @type {any} */ i) => {
      const r = rowAt(content.keywords, i, 'keyword');
      return { b0: byteOf(r.tab), b1: byteOf(r.flagA), b2: byteOf(r.roomIdx), b3: byteOf(r.flagB), b4: byteOf(r.imgIdx), subject: enc(r.subject), desc: enc(r.dsc) };
    }),
    profileCount: content.profiles.length,
    profile: memo((/** @type {any} */ i) => {
      const r = rowAt(content.profiles, i, 'profile');
      return { b0: byteOf(r.char), b1: byteOf(r.roomIdx), pic: byteOf(r.reserved), subject: enc(r.subject), desc: enc(r.dsc) };
    }),
    endingCount: content.endings.length,
    ending: memo((/** @type {any} */ i) => {
      const r = rowAt(content.endings, i, 'ending');
      return { b0: byteOf(r.type), b1: byteOf(r.category), title: enc(r.title), label: enc(r.categoryLabel), desc: enc(r.dsc), hint: enc(r.hint ?? '없엉'), scene: r.scene ?? -1 };
    }),
    missionCount: content.missions.length,
    mission: memo((/** @type {any} */ i) => {
      const r = rowAt(content.missions, i, 'mission');
      return { title: enc(r.title), desc: enc(r.dsc), group: byteOf(r.group) };
    }),
    charCount: content.chars.length,
    charName: memo((/** @type {any} */ i) => enc(rowAt(content.chars, i, 'char').name)),
  };
}
