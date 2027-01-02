// @ts-check
/** `Cursor::CheckObject 0x5ea0c`: the cursor's hit scan over the room objects, writing the
 *  latched event cell `[cursor+0x20]` (s16, -1 = none) and the style byte `[+0x26]`.
 *  Replayed against the ARM code by tests/rop4-parity-room-checkobject.test.js.
 *
 *  Gate: `[+0x22] != 0x64` (an armed map edge) -> style := 0, nothing scanned (0x5ea64).
 *  The cursor collision cell is (x - 8, y - 12, 18 x 22) (GetCursorCol* 0x5e648-0x5e678) and
 *  `CheckCollision 0x5e468` is the inclusive overlap with a non-empty rect.
 *  Phases (first hit wins):
 *   1. doors: a door that does not EXIST (`[rec+0x1a]`, GameData lane 0x1598) or is not under the
 *      cursor latches event -1 and runs `SetBeforeCursor 0x5e5c8`; a hit runs `ChangeFootCursor
 *      0x5e2e8` when the door STATE (`[rec+0xa]`, lane 0x14b6) is set, then style := 1 and the
 *      event := the door's event id;
 *   2. colAni: SHOWN records only, rect = placement + the sprite's collision cell for the live
 *      action; style := 1, event := the record's event id; an event-less (-1) record clears the
 *      style again and stops (0x5ea78);
 *   3. zones: SHOWN (lane 0x1131) zones; style := 1, event := the zone's event id.
 *  No hit: style := 0, event := -1 (0x5ef98).
 */
import { spriteColRect } from './sprite-col.js';
import { getObjSwitch4 } from './state.js';
import { objectBit4 } from './object-state.js';
import {
  CUR4, cu8, cu16, cw8, cw16, changeFootCursor4, setBeforeCursor4,
} from './cursor-move.js';

/**
 * @param {any} v
 * @returns {any}
 */
const S8 = (v) => ((v & 0xff) ^ 0x80) - 0x80;
/**
 * @param {any} v
 * @returns {any}
 */
const S16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;

/** `Cursor::CheckCollision 0x5e468`. */
/**
 * @param {any[]} args
 * @returns {any}
 */
export function checkCollision4(...args) {
  const [ax, ay, aw, ah, bx, by, bw, bh] = args;
  if (bw === 0 || bh === 0) return false;
  return by + bh >= ay && by <= ay + ah && bx + bw >= ax && bx <= ax + aw;
}

/**
 * @param {Uint8Array} c cursor block
 * @param {any} ctx { tables (objstate4 buildObjectTables4 + doors/zones rects), game, mapFile,
 *                       rt (objects4 runtime), defOf(kind, imgIdx) }
 * @returns {{kind: 'gate'|'door'|'colAni'|'zone'|'none', index?: number, evtIdx?: number}}
 */
export function checkObject4(c, ctx) {
  const ax = S16(cu16(c, CUR4.x) - 8);
  const ay = S16(cu16(c, CUR4.y) - 12);
  const aw = 18;
  const ah = 22;
  if (cu8(c, CUR4.gate) !== 0x64) {
    cw8(c, CUR4.style, 0);
    return { kind: 'gate' };
  }
  const { tables, game, mapFile, rt } = ctx;
  // 1. doors
  const doors = tables.doors ?? [];
  for (let i = 0; i < doors.length; i += 1) {
    const d = doors[i];
    const exist = getObjSwitch4(game, 0x1598, objectBit4(mapFile, 10, i)) > 0;
    const hit = exist && checkCollision4(ax, ay, aw, ah, S16(d.x), S16(d.y), S16(d.w), S16(d.h));
    if (!hit) {
      cw16(c, CUR4.evt, 0xffff);
      setBeforeCursor4(c);
      continue;
    }
    if (getObjSwitch4(game, 0x14b6, objectBit4(mapFile, 10, i)) > 0) changeFootCursor4(c);
    cw8(c, CUR4.style, 1);
    cw16(c, CUR4.evt, tables.doorEvts[i]);
    return { kind: 'door', index: i, evtIdx: tables.doorEvts[i] };
  }
  // 2. colAni
  if (rt) {
    for (let i = 0; i < rt.col.length && i < rt.counts[0]; i += 1) {
      const rec = rt.col[i];
      if (!rec.show) continue;
      const def = ctx.defOf ? ctx.defOf(1, rec.imgIdx) : null;
      const col = (def && spriteColRect(def, S8(rec.action))) || { x: 0, y: 0, w: 0, h: 0 };
      if (!checkCollision4(ax, ay, aw, ah, S16(rec.x + col.x), S16(rec.y + col.y), col.w, col.h)) continue;
      cw8(c, CUR4.style, 1);
      const evt = tables.colAni[i].evtIdx;
      cw16(c, CUR4.evt, evt);
      if (S16(evt) === -1) cw8(c, CUR4.style, 0); // 0x5ea78
      return { kind: 'colAni', index: i, evtIdx: S16(evt) };
    }
  }
  // 3. zones
  const zones = tables.zones ?? [];
  for (let i = 0; i < zones.length; i += 1) {
    const z = zones[i];
    if (getObjSwitch4(game, 0x1131, objectBit4(mapFile, 40, i)) <= 0) continue;
    if (!checkCollision4(ax, ay, aw, ah, S16(z.x), S16(z.y), S16(z.w), S16(z.h))) continue;
    cw8(c, CUR4.style, 1);
    cw16(c, CUR4.evt, tables.zoneEvts[i]);
    return { kind: 'zone', index: i, evtIdx: tables.zoneEvts[i] };
  }
  cw8(c, CUR4.style, 0);
  cw16(c, CUR4.evt, 0xffff);
  return { kind: 'none' };
}
