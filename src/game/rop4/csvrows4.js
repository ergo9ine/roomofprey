/**
 * The CSV rows the collection frames read through `CSVData` (gd+0x193e keywords, gd+0x1936 endings, the room / goal / mission /
 * timeline tables, ...): `host.services.csvRows`. The rows are built from the served content bundle (public/assets4/content.json,
 * decoded by src/resources/rop4/catalogs4.js from the shipped records) and every `Set_Text` field is handed out as its stored
 * CP949 bytes (src/resources/rop4/cp949enc.js; tests/rop4-parity-notebook-csv.test.js proves the round trip against the raw records).
 * Field names follow the RAM struct the native readers index (offsets in each accessor's comment).
 */
import { encodeCp949 } from '../../resources/rop4/cp949enc.js';

const memo = (fn) => { const cache = new Map(); return (i) => { if (!cache.has(i)) cache.set(i, fn(i)); return cache.get(i); }; };

function rowAt(list, i, what) {
  const r = list[i];
  if (!r) throw new RangeError(`rop4 csv: ${what} row ${i} is outside the table (${list.length})`);
  return r;
}

/** @param {object} content the loaded content bundle (loadRoP4Content) */
export function createCsvRows(content) {
  const enc = (s) => encodeCp949(s ?? '');
  return {
    /** CSVData Set_Room table (pitch 12): +0 episode / map id byte, +4 room name, +8 s16 marker x, +0xa s16 marker y. */
    room: memo((i) => { const r = rowAt(content.rooms, i, 'room'); return { mapId: r.episode & 0xff, name: enc(r.name), markerX: r.bgIdx, markerY: r.sceneIdx }; }),
    /** CSVData Set_CharData table (pitch 0x18): +0xc the character name (the fifth field: age, height, sex, blood, name, job, talent). */
    char: memo((i) => { const r = rowAt(content.chars, i, 'char'); return { name: enc(r.name) }; }),
    /** CSVData Set_TimeLine table (pitch 12): +0 s8 room index, +4 description, +8 s16 link. */
    timeline: memo((i) => { const r = rowAt(content.timeline, i, 'timeline'); return { roomIdx: r.roomIdx, dsc: enc(r.dsc), link: r.link }; }),
    /** CSVData Set_Mission table (pitch 12): +0 title, +4 description, +8 s8 group (the tab the mission is listed under). */
    mission: memo((i) => { const r = rowAt(content.missions, i, 'mission'); return { title: enc(r.title), dsc: enc(r.dsc), group: r.group }; }),
    /** CSVData Set_Ending table (pitch 0x18): +0 s8 type, +1 s8 category, +4 title. */
    ending: memo((i) => { const r = rowAt(content.endings, i, 'ending'); return { type: r.type, category: r.category, title: enc(r.title) }; }),
    /** CSVData Set_Goal table (pitch 8): +0 title, +4 description. */
    goal: memo((i) => { const r = rowAt(content.goals, i, 'goal'); return { title: enc(r.title), dsc: enc(r.dsc) }; }),
  };
}
