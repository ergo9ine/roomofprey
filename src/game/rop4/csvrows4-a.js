/**
 * The CSV rows the Keyword / ProfileBase / CollectDetail frames read through `CSVData` (notebook agent A; the room / goal rows live in
 * csvrows4.js): `host.services.csvRows`. Built from the served content bundle (public/assets4/content.json -> catalogs4.js); every
 * `Set_Text` field is handed out as its stored CP949 bytes (cp949enc.js), the numeric cells as the signed / unsigned bytes the native
 * readers load (`ldrsb` / `ldrb`).
 *
 *  - Keyword rows = CSVData+0x34, pitch 0x10 (CSVData::Set_Keyword @0x4ec94): +0 b0 (the character the keyword belongs to: Keyword::
 *    KW_SetKeyInfo @0xa5074 indexes the CharData table with it), +1 flagA (the list type 0..2 the tabs filter on), +2 roomIdx (CSV 9 row),
 *    +3 flagB, +4 imgIdx (0xff = no picture), +8 subject, +0xc description.
 *  - Profile rows (CSV 4, Set_CharListData @0x4ee64) = CSVData+0x20, pitch 0x10: +0 character, +1 roomIdx, +4 subject, +8 picture byte
 *    (0xff = none), +0xc description.
 *  - CharData rows (CSV 3, Set_CharData @0x4ef7c) = CSVData+0x1c, pitch 0x18: the name is the field at +0xc.
 *  - Ending rows (CSV 6, Set_Ending @0x4ea78) = CSVData+0x30, pitch 0x18: +0 type, +1 category, +4 title, +8 category label, +0xc description,
 *    +0x10 hint, +0x14 scene (s16, -1 = none).
 *  - Mission rows (CSV 7, Set_Mission @0x4e988) = CSVData+0x40, pitch 0xc: +0 title, +4 description, +8 group byte.
 */
import { encodeCp949 } from '../../resources/rop4/cp949enc.js';

const memo = (fn) => { const cache = new Map(); return (i) => { if (!cache.has(i)) cache.set(i, fn(i)); return cache.get(i); }; };
const byteOf = (v) => (v === null || v === undefined || v < 0 ? 0xff : v & 0xff);

/** @param {object} content the loaded content bundle (loadRoP4Content) */
export function createCsvRowsA(content) {
  const enc = (s) => encodeCp949(s ?? '');
  const need = (list, i, what) => {
    const r = list[i];
    if (!r) throw new RangeError(`rop4 csv: ${what} row ${i} is outside the table (${list.length})`);
    return r;
  };
  return {
    keywordCount: content.keywords.length,
    keyword: memo((i) => {
      const r = need(content.keywords, i, 'keyword');
      return { b0: byteOf(r.tab), b1: byteOf(r.flagA), b2: byteOf(r.roomIdx), b3: byteOf(r.flagB), b4: byteOf(r.imgIdx), subject: enc(r.subject), desc: enc(r.dsc) };
    }),
    profileCount: content.profiles.length,
    profile: memo((i) => {
      const r = need(content.profiles, i, 'profile');
      return { b0: byteOf(r.char), b1: byteOf(r.roomIdx), pic: byteOf(r.reserved), subject: enc(r.subject), desc: enc(r.dsc) };
    }),
    endingCount: content.endings.length,
    ending: memo((i) => {
      const r = need(content.endings, i, 'ending');
      return { b0: byteOf(r.type), b1: byteOf(r.category), title: enc(r.title), label: enc(r.categoryLabel), desc: enc(r.dsc), hint: enc(r.hint ?? '없엉'), scene: r.scene ?? -1 };
    }),
    missionCount: content.missions.length,
    mission: memo((i) => {
      const r = need(content.missions, i, 'mission');
      return { title: enc(r.title), desc: enc(r.dsc), group: byteOf(r.group) };
    }),
    charCount: content.chars.length,
    charName: memo((i) => enc(need(content.chars, i, 'char').name)),
  };
}
