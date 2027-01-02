// @ts-check
/** GAME-PACK 4 (RoP4) event-object lookups over the decoded room map file
 *  (`./mapfile4.js`), the `Objects::GetEvtObjectGetX/Y 0xbb85c/0xbb944` pair
 *  `EventMgr::SetMovePos 0x88a74` uses to aim the camera / zoom spotlight at an
 *  object (ops 0, 1, 5, 10, 12).
 *
 *  Native shape (`Objects::GetEventObjectIndex 0xbb68c` + the centre arms):
 *  - kind 1 (colAni, `[Objects+8]`, count `[map+0]`): index = the object whose
 *    event id equals the token (`AniObj::GetEvtIdx 0xbb2b8`); position = its own
 *    (x, y). No match -> index 0xffff -> (0, 0) (`cmn r2,#0x10000 0xbb87c`).
 *  - kind 2 (ncolAni) / kind 5 (par): the token IS the index (0xbb7f4), the
 *    position is the record (x, y) (`GetObjectX/Y 0xbb56c/0xbb5fc`, no bound
 *    check; a past-the-end index reads outside the table and answers (0, 0) here).
 *  - kind 3 (zones, `[Objects+4]`, count `[map+2]`) and kind 4 (doors, `[Objects+0]`,
 *    count `[map+3]`): matched by event id (`ZoneObj::GetEvtIdx 0xbb1bc`); the
 *    position is the rectangle's centre `x + (w >> 1)`, `y + (h >> 1)` (0xbb8e4).
 */
import { doorsOf, zonesOf, colAniOf, ncolAniOf, parOf } from './map-file.js';

/** @returns {{x:number,y:number}|null} null when the kind is not an object table. */
/** @param {any} mapFile @param {any} kind @param {any} evtId */
export function eventObjectPos4(mapFile, kind, evtId) {
  if (!mapFile || typeof mapFile !== 'object') return { x: 0, y: 0 };
  const zero = { x: 0, y: 0 };
  switch (kind) {
    case 1: {
      const t = colAniOf(mapFile).find(/** @param {any} e */ (e) => e.evtIdx === evtId);
      return t ? { x: t.x, y: t.y } : zero;
    }
    case 2: {
      const t = ncolAniOf(mapFile)[evtId];
      return t ? { x: t.x, y: t.y } : zero;
    }
    case 5: {
      const t = parOf(mapFile)[evtId];
      return t ? { x: t.x, y: t.y } : zero;
    }
    case 3: {
      const t = zonesOf(mapFile).find(/** @param {any} e */ (e) => e.evtIdx === evtId);
      return t ? { x: t.x + (t.w >> 1), y: t.y + (t.h >> 1) } : zero;
    }
    case 4: {
      const t = doorsOf(mapFile).find(/** @param {any} e */ (e) => e.evtIdx === evtId);
      return t ? { x: t.x + (t.w >> 1), y: t.y + (t.h >> 1) } : zero;
    }
    default:
      return null;
  }
}
