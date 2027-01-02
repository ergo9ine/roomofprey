// @ts-check
/** RoP4 room object STATE: the `AniObj` records `Objects` keeps (kinds 1 colAni /
 *  2 ncolAni) and the loaders that fill them from the GameData bit arrays.
 *  Replayed against the ORIGINAL ARM code by tests/rop4-parity-room-objects.test.js.
 *
 *  Records: +0 x, +2 y, +4 imgIdx, +0xa show, +0x16 action (motion), +0x17 dir,
 *  +0x18 stop (1 loop, 0 play once, -1 finished), +0x19 frame.
 *  `Scene::ObjectAutoSet 0xa7ba0` (GameData::SetColAniObjIdx 0x934d0,
 *  SetColAniObjMotIdx 0x9337c and the ncol twins) loads show + motion through
 *  `Objects::SetMotion 0xbb3bc` (frame := 0, action := mot, stop := 1).
 */
import { doorsOf, zonesOf, colAniOf, ncolAniOf, parOf } from './map-file.js';
import {
  setObjSwitch4, getObjSwitch4, setObjMotion4, getObjMotion4, objLaneOpen4, ROP4_OBJ_SWITCH_LANES, ROP4_OBJ_MOTION_LANES,
} from './state.js';

const S8 = /** @param {any} v */ (v) => ((v & 0xff) ^ 0x80) - 0x80;

/** `AniObj` record (the fields the draw path reads). */
/** @param {any} src @param {any} kind */
function makeRec(src, kind) {
  return {
    kind, x: src.x, y: src.y, imgIdx: src.imgIdx, evtIdx: src.evtIdx ?? -1,
    show: 0, action: 0, dir: 0, stop: 1, frame: 0,
  };
}

/**
 * @param {object} p
 * @param {Array<any>}  p.colAni  colAniOf(decodedMap): {imgIdx, x, y, evtIdx}
 * @param {Array<any>}  p.ncolAni ncolAniOf(decodedMap): {imgIdx, x, y}
 * @param {object | null} [p.bits]  GameData show/motion reads: {showCol(i), motCol(i), showNc(i), motNc(i)}
 * @param {number[] | null} [p.counts] [colAni, ncolAni, zones, doors, par] (`[map+0..4]`)
 */
export function createObjects4({ colAni, ncolAni, bits = null, counts = null }) {
  const rt = {
    col: colAni.map(/** @param {any} r */ (r) => makeRec(r, 1)),
    ncol: ncolAni.map(/** @param {any} r */ (r) => makeRec(r, 2)),
    counts: counts ?? [colAni.length, ncolAni.length, 0, 0, 0],
  };
  if (bits) objectAutoSet4(rt, bits);
  return rt;
}

/** `Objects::SetMotion 0xbb3bc` (kinds 1 and 2 only): frame := 0, action := mot, stop. */
/** @param {any} rt @param {any} kind @param {any} idx @param {any} mot @param {any} stop */
export function objectsSetMotion4(rt, kind, idx, mot, stop) {
  if (kind !== 1 && kind !== 2) return;
  const rec = (kind === 1 ? rt.col : rt.ncol)[idx];
  if (!rec) return;
  rec.frame = 0;
  rec.action = S8(mot);
  rec.stop = S8(stop);
}

/** `BaseObj::SetObjShow 0xbb0c0`. */
/** @param {any} rt @param {any} kind @param {any} idx @param {any} v */
export function objectsSetShow4(rt, kind, idx, v) {
  const rec = (kind === 1 ? rt.col : kind === 2 ? rt.ncol : null)?.[idx];
  if (rec) rec.show = v ? 1 : 0;
}

/** `Scene::ObjectAutoSet 0xa7ba0` for the animated kinds. `bits` reads the GameData
 *  arrays at `map slot * stride + index` (colAni show 0x38d / mot 0x550 stride 20,
 *  ncolAni show 0xc59 / mot 0xd3b stride 10). */
/** @param {any} rt @param {any} bits */
export function objectAutoSet4(rt, bits) {
  rt.col.forEach(/** @param {any} rec @param {any} i */ (rec, i) => {
    rec.show = bits.showCol(i) > 0 ? 1 : 0; // SetColAniObjIdx @0x934d0 (> 0)
    objectsSetMotion4(rt, 1, i, bits.motCol(i), 1); // SetColAniObjMotIdx @0x9337c
  });
  rt.ncol.forEach(/** @param {any} rec @param {any} i */ (rec, i) => {
    rec.show = bits.showNc(i) > 0 ? 1 : 0;
    objectsSetMotion4(rt, 2, i, bits.motNc(i), 1);
  });
}


/** The per-map object tables the VM and the paint share (decoded map file ->
 *  `Objects` arrays): colAni / ncolAni placements, zone and door event ids and the
 *  five record counts `[map+0..4]` = colAni, ncolAni, zones, doors, par. */
/** @param {any} decoded */
export function buildObjectTables4(decoded) {
  // an event-less colAni row reads back -1 (`AniObj::GetEvtIdx`, the 0xffff default)
  const colAni = colAniOf(decoded).map(/** @param {any} r */ (r) => Object.freeze({ ...r, evtIdx: r.evtIdx ?? -1 }));
  const ncolAni = ncolAniOf(decoded);
  const zones = zonesOf(decoded);
  const doors = doorsOf(decoded);
  return Object.freeze({
    colAni, ncolAni,
    zones: Object.freeze(zones.map(/** @param {any} z */ (z) => Object.freeze({ x: z.x, y: z.y, w: z.w, h: z.h }))),
    doors: Object.freeze(doors.map(/** @param {any} d */ (d) => Object.freeze({ x: d.x, y: d.y, w: d.w, h: d.h }))),
    zoneEvts: Object.freeze(zones.map(/** @param {any} z */ (z) => z.evtIdx)),
    doorEvts: Object.freeze(doors.map(/** @param {any} d */ (d) => d.evtIdx)),
    counts: Object.freeze([colAni.length, ncolAni.length, zones.length, doors.length, parOf(decoded).length]),
  });
}

/** `Objects::GetEventObjectIndex(kind, evt) 0xbb68c`: kind 1 = the colAni whose event id
 *  matches (first), kinds 2 / 5 = the token itself, kind 3 = first zone with the event id,
 *  kind 4 = first door with it; no match = -1. */
/** @param {any} tables @param {any} kind @param {any} evt */
export function objectIndex4(tables, kind, evt) {
  const first = /** @param {any} list */ (list) => { const i = list.indexOf(evt); return i < 0 ? -1 : i; };
  if (kind === 1) return first(tables.colAni.map(/** @param {any} r */ (r) => r.evtIdx));
  if (kind === 2 || kind === 5) return ((evt & 0xffff) ^ 0x8000) - 0x8000;
  if (kind === 3) return first(tables.zoneEvts);
  if (kind === 4) return first(tables.doorEvts);
  return -1;
}

/** Absolute GameData bit of a record: `mapFile * stride + index`
 *  (GameData::GetMapSwitch*Obj* 0x90ac8 family: stride 20 colAni, 10 ncolAni / doors,
 *  5 par, 40 zones). */
/** @param {any} mapFile @param {any} stride @param {any} index */
export function objectBit4(mapFile, stride, index) {
  return mapFile * stride + index;
}

const SHOW_LANE = /** @type {any} */ (Object.freeze({ 1: [0x38d, 20], 2: [0xc59, 10], 3: [0x1131, 40], 5: [0x10c0, 5] }));
const MOT_LANE = /** @type {any} */ (Object.freeze({ 1: [0x550, 20], 2: [0xd3b, 10] }));

/** `Objects::SetEvtObjectSetShow(kind, evt, show) 0xbc82c` for kinds 1/2/3/5 (kind 4 is the door
 *  path, `applyDoorBit4`): live `SetShow` + `GameData::SetSwitch*Obj(index, show, mapFile)`.
 *  Kinds 1/2/5 resolve one record (`GetEventObjectIndex`, -1 -> nothing); kind 3 writes EVERY zone
 *  whose event id matches. Returns the touched record indices. */
/** @param {any} game @param {{zoneEvts: any[]}} tables @param {any} rt @param {any} mapFile @param {any} kind @param {any} evt @param {any} show */
export function applyObjShow4(game, tables, rt, mapFile, kind, evt, show) {
  const lane = SHOW_LANE[kind];
  if (!lane) return [];
  const targets = kind === 3
    ? tables.zoneEvts.flatMap((e, i) => (e === evt ? [i] : []))
    : [objectIndex4(tables, kind, evt)].filter((i) => i >= 0);
  for (const rec of targets) {
    if (rt) objectsSetShow4(rt, kind, rec, show);
    const abs = objectBit4(mapFile, lane[1], rec);
    if (objLaneOpen4(ROP4_OBJ_SWITCH_LANES, lane[0], abs)) setObjSwitch4(game, lane[0], abs, show ? 1 : 0);
  }
  return targets;
}

/** `Objects::SetEvtObjectSetMotion(kind, evt, mot, stop) 0xbca88` (kinds 1/2): live `SetMotion`
 *  then `GameData::SetSwitch{,N}ColAniObjMot(index, mot, mapFile)`. Returns the record index or -1. */
/** @param {any} game @param {any} tables @param {any} rt @param {any} mapFile @param {any} kind @param {any} evt @param {any} mot @param {any} stop */
export function applyObjMotion4(game, tables, rt, mapFile, kind, evt, mot, stop) {
  const lane = MOT_LANE[kind];
  if (!lane) return -1;
  const rec = objectIndex4(tables, kind, evt);
  if (rec < 0) return -1;
  if (rt) objectsSetMotion4(rt, kind, rec, mot, stop);
  const abs = objectBit4(mapFile, lane[1], rec);
  if (objLaneOpen4(ROP4_OBJ_MOTION_LANES, lane[0], abs)) setObjMotion4(game, lane[0], abs, mot & 0xf);
  return rec;
}

/** `SetEvtDoorState 0xbc078` (lane 0x14b6) / `SetEvtDoorExist 0xbbf8c` (lane 0x1598): every door
 *  of the map with the event id gets the bit at `mapFile * 10 + doorIndex`. */
/** @param {any} game @param {any} tables @param {any} mapFile @param {any} base @param {any} evt @param {any} value */
export function applyDoorBit4(game, tables, mapFile, base, evt, value) {
  /** @type {any[]} */
  const hits = [];
  tables.doorEvts.forEach(/** @param {any} e @param {any} i */ (e, i) => {
    if (e !== evt) return;
    hits.push(i);
    const abs = objectBit4(mapFile, 10, i);
    if (objLaneOpen4(ROP4_OBJ_SWITCH_LANES, base, abs)) setObjSwitch4(game, base, abs, value ? 1 : 0);
  });
  return hits;
}

/** Persistence read for the object AutoSet loaders. */
/** @param {any} game @param {any} mapFile */
export function objectBitsFor4(game, mapFile) {
  return {
    showCol: /** @param {any} i */ (i) => getObjSwitch4(game, 0x38d, objectBit4(mapFile, 20, i)),
    motCol: /** @param {any} i */ (i) => getObjMotion4(game, 0x550, objectBit4(mapFile, 20, i)),
    showNc: /** @param {any} i */ (i) => getObjSwitch4(game, 0xc59, objectBit4(mapFile, 10, i)),
    motNc: /** @param {any} i */ (i) => getObjMotion4(game, 0xd3b, objectBit4(mapFile, 10, i)),
  };
}
