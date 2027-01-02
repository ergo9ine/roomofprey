// @ts-check
/** GAME-PACK 4 (RoP4) map-file SEMANTICS: what the A-band tables ARE and who reads them.
 *
 * Native source: `Objects::LoadObject 0xbcf78` (wire + placement stores),
 * `Objects::GetEvtObjectCol 0xbc164` (kind -> table/field dispatch),
 * `Cursor::CheckObject 0x5ea0c` (the hit test: doors -> colAni -> zones),
 * `Cursor::CheckCollision 0x5e468` (inclusive AABB),
 * `Cursor::{GetCursorColX,Y,W,H} 0x5e648/5e65c/5e670/5e678` (cursor rect),
 * `Cursor::DoingOkKey 0x5f38c` -> `EventMgr::OnEventMsgOkKey 0x8a428`
 * (trigger 2) -> `CheckAndDoEvent 0x88eb8` -> `Interpreter::DoEvent 0xa0010`
 * -> `doEvent 0x9fc94` -> `TickEvent 0x8935c` -> `SetGFState 0x96d00`
 * (runs the func chunk) -> op80 0x8b32c -> `ChangeLoadRes 0x96944` ->
 * `Scene::LoadScene 0xab4bc`.
 *
 * Table identities (established by initialiser + consumer, not by shape):
 * - n0/ids0 -> Objects+0x14: COL-ANI sprite family (def 938+id, img 614+id;
 *   SP_LoadSpriteRes 0xbd06c, id+0x3AA / id+0x266 0xbd038-44). Placement is
 *   keyedA/C1 -> Objects+8 (0x1C AniObj records 0xbd66c-768). Hit-tested as
 *   kind 1, CheckObject phase 2 (count = map byte +0 0xbd600; scan 0x5ec4c).
 *   Hit rect = placement + live sprite collision cell
 *   (0xbc424/0xbc46c via SP_GetCol* 0xc9940-0xc99d4).
 * - n1/ids1 -> Objects+0x18: N col-ANI (draw-only) sprite family (def
 *   1361+id, img 1262+id; 0xbd164, id+0x551 / id+0x4EE 0xbd130-3c).
 *   Placement is keyedB/C2 -> Objects+0xc (0x1C records, NO event setter
 *   0xbd89c-94c). NEVER hit-tested (no CheckObject phase reads kind 2 or
 *   Objects+0xc); rendered by DrawObjects 0xbc4bc.
 * - n2/imgIds -> Objects+0x1c/0x20: IMAGE-TABLE family (raw table 1481+id =
 *   0x5C9+id via 0xc1768 0xbd284; sprite 1470+id, img 1460+id 0xbd29c-2bc).
 *   Placement is keyedC/C3 -> Objects+0x10 (0x18 ParObj records 0xbda18-b4).
 *   NEVER hit-tested (no CheckObject phase reads kind 5 or Objects+0x10).
 * - sections X=0 -> Objects+4: ZONE placement (0x1C ZoneObj records
 *   0xbd3d8-460). Hit-tested as kind 3, CheckObject phase 3 (count = map
 *   byte +2 0xbd360; scan 0x5edf8). Rect = X/Y/W/H Wayback, no sprite.
 * - sections X=1 -> Objects+0: DOOR placement (0x1C DoorObj records
 *   0xbd514-5a4). Hit-tested as kind 4, CheckObject phase 1 (count = map
 *   byte +3 0xbd7a0; scan 0x5ea88), TOP priority (hit returns straight to
 *   the 0x5ea80 epilogue). Rect = X/Y/W/H, no sprite.
 *
 * Placement field map (both section kinds; the keyedA row differs, see
 * colAniOf): X = v0 & 0x7FFF (`bic` 0xbd700 for keyedA; lsl#0x11/lsr#0x11
 * for sections 0xbd498-508), Y = v1, W = v2, H = v3, evtIdx = trailing s8
 * iff the flag bit is set (v0<0 for sections 0xbd4e0, v1 bit15 for keyedA
 * 0xbd740 `tst fp,#0x8000`), else -1 (SetEvtIdx skipped: 0xbd744 beq for
 * keyedA; sl=0xFFFF via `subge sl,sl,#1` 0xbd4f4 for sections). The setters
 * are BaseObj::SetX 0xbb090 / SetY 0xbb09c / ZoneObj::SetW 0xbb184 /
 * SetH 0xbb194 / SetEvtIdx 0xbb1a4 (sections) and BaseObj::SetImgIdx
 * 0xbb0a8 / SetX / SetY / AniObj::SetEvtIdx 0xbb2b0 (keyedA).
 *
 * Coordinate convention: top-left origin, +x right, +y down, w/h extents
 * (GetW/GetH 0xbb1ac/0xbb1b4 feed CheckCollision's adder path 0x5e468, not
 * a corner compare). Landscape: room bgs decode 400x240 / 324x240
 * (committed image codec; scene4 bg test), door X spans 0..357, zone X
 * 0..401, Y <= 223 -- this is NOT RoP3's portrait 240x400. The hit test
 * compares cursor world pos against placement coords with no camera term in
 * the CheckObject extent (camera applies at draw time, as in RoP2/RoP3).
 *
 * UNKNOWN (fenced, not guessed): how EvtIdx resolves to a cond/func chunk
 * (doEvent 0x9fc94 walks token bytes with an id match; the static table
 * build is not established -- extras are NOT bounded by the scene's own
 * cond/func counts, and no extra in 0..5 is ever used by room objects);
 * scene map-record byte 5 (entry parameter); the live ani action/dir cell
 * (switch-driven via Scene::ObjectAutoSet 0xa7ba0); keyedB show semantics.
 *
 * Pack-scoped sibling of `./scene4.js` (wire decode) and `./scenario.js`;
 * pure decode, no DOM, no images. Consumes scene4's decoded output.
 */
import { FUNCTION_WIDTHS_ROP4 } from './opcode.js';

/** A-band asset id range (map files referenced by scene header byte 3). */
export const MAP_FILE_LO_ROP4 = 0;
export const MAP_FILE_HI_ROP4 = 171;

/** Col-Ani sprite family: def = 938+id, img = 614+id (0xbd038-06c). */
export const COL_ANI_DEF_BASE_ROP4 = 938;
export const COL_ANI_IMG_BASE_ROP4 = 614;
/** NCol-Ani sprite family: def = 1361+id, img = 1262+id (0xbd130-164). */
export const NCOL_ANI_DEF_BASE_ROP4 = 1361;
export const NCOL_ANI_IMG_BASE_ROP4 = 1262;
/** Image-table family: raw = 1481+id (0xbd260), sprite = 1470+id, img =
 * 1460+id (0xbd29c-2bc). */
export const IMG_TABLE_RAW_BASE_ROP4 = 1481;
export const IMG_TABLE_DEF_BASE_ROP4 = 1470;
export const IMG_TABLE_IMG_BASE_ROP4 = 1460;

/** Map-struct count bytes written by LoadObject: +0 C1, +1 C2, +2 X0 zones,
 * +3 X1 doors, +4 C3 (0xbd600/0xbd828/0xbd360/0xbd7a0/0xbd9a4). */
export const MAP_COUNT_OFFSETS_ROP4 = Object.freeze({
  colAni: 0, ncolAni: 1, zones: 2, doors: 3, par: 4,
});

/** CheckObject scan phases in priority order (hit returns immediately).
 * kind = GetEvtObjectCol selector (0xbc188 addls, base 0xbc190). */
export const CHECK_PHASES_ROP4 = Object.freeze([
  Object.freeze({ name: 'doors', kind: 4, countByte: 3, scan: 0x5ea88 }),
  Object.freeze({ name: 'colAni', kind: 1, countByte: 0, scan: 0x5ec4c }),
  Object.freeze({ name: 'zones', kind: 3, countByte: 2, scan: 0x5edf8 }),
]);

/** Cursor collision rect (0x5e648 X=cursorX-8, 0x5e65c Y=cursorY-12,
 * 0x5e670 W=18, 0x5e678 H=22). */
export const CURSOR_COL_ROP4 = Object.freeze({ dx: -8, dy: -12, w: 18, h: 22 });

/** Hotspot trigger id (`mov r1,#2` in OnEventMsgOkKey 0x8a42c). */
export const TRIGGER_OK_ROP4 = 2;

/** No-event sentinel (SetEvtIdx skipped when the flag bit is clear). */
export const NO_EVT_ROP4 = -1;

/**
 * @param {any} o
 * @returns {any}
 */
function freezeRect(o) {
  return Object.freeze(o);
}

/**
 * @param {any} decoded
 * @param {any} x
 * @returns {any}
 */
function sectionEntries(decoded, x) {
  const out = [];
  for (const sec of decoded.sections ?? []) {
    if (sec.x !== x) continue;
    for (const e of sec.entries) {
      out.push({
        x: e.f[0] & 0x7fff,
        y: e.f[1],
        w: e.f[2],
        h: e.f[3],
        evtIdx: e.extra,
        hasEvent: e.f[0] < 0,
      });
    }
  }
  return Object.freeze(out.map(freezeRect));
}

/** Door placements (sections X=1 -> Objects+0, kind 4 0xbc1d4). Rect is
 * fully static (no sprite term). evtIdx null never occurs in the corpus
 * (door v0 is always flag-set) but the shape allows it. */
/**
 * @param {any} decoded
 * @returns {any}
 */
export function doorsOf(decoded) {
  return sectionEntries(decoded, 1);
}

/** Zone placements (sections X=0 -> Objects+4, kind 3 0xbc1f0). */
/**
 * @param {any} decoded
 * @returns {any}
 */
export function zonesOf(decoded) {
  return sectionEntries(decoded, 0);
}

/** Col-Ani placements (keyedA/C1 -> Objects+8, kind 1 0xbc20c/0xbc424):
 * `{imgIdx, x, y, evtIdx}`. The HIT rect adds the live sprite collision
 * cell (placement + SP_GetCol*); x/y here are the placement terms. */
/**
 * @param {any} decoded
 * @returns {any}
 */
export function colAniOf(decoded) {
  const out = [];
  for (const e of decoded.keyedA ?? []) {
    out.push({
      imgIdx: e.f[0],
      x: e.f[1] & 0x7fff,
      y: e.f[2],
      evtIdx: e.extra,
      hasEvent: e.f[1] < 0,
    });
  }
  return Object.freeze(out.map(freezeRect));
}

/** NCol-Ani placements (keyedB/C2 -> Objects+0xc): `{imgIdx, x, y}`.
 * Draw-only: no event row, never hit-tested. */
/**
 * @param {any} decoded
 * @returns {any}
 */
export function ncolAniOf(decoded) {
  const out = [];
  for (const e of decoded.keyedB ?? []) {
    out.push({ imgIdx: e[0], x: e[1], y: e[2] });
  }
  return Object.freeze(out.map(freezeRect));
}

/** Par placements (keyedC/C3 -> Objects+0x10, kind 5 0xbc1b8):
 * `{imgIdx, x, y}`. Draw-only; W/H read as constant 3
 * (`mov r8,#3` 0xbc264). */
/**
 * @param {any} decoded
 * @returns {any}
 */
export function parOf(decoded) {
  const out = [];
  for (const e of decoded.keyedC ?? []) {
    out.push({ imgIdx: e[0], x: e[1], y: e[2], w: 3, h: 3 });
  }
  return Object.freeze(out.map(freezeRect));
}

/** Cursor collision rect for a cursor world position (pure 0x5e648-678). */
/**
 * @param {any} cursorX
 * @param {any} cursorY
 * @returns {any}
 */
export function cursorRect4(cursorX, cursorY) {
  return freezeRect({
    x: cursorX + CURSOR_COL_ROP4.dx,
    y: cursorY + CURSOR_COL_ROP4.dy,
    w: CURSOR_COL_ROP4.w,
    h: CURSOR_COL_ROP4.h,
  });
}

/** `Cursor::CheckCollision 0x5e468` as a pure predicate: a zero dimension
 * on the object rect misses (`cmp r0,#0 / cmpne ip,#0 -> beq miss`), else
 * inclusive overlap on all four sides (`bge`/`ble` hit, `bgt`/`blt` miss).
 * rects are {x,y,w,h} extents (NOT x2/y2). */
/**
 * @param {any} obj
 * @param {any} cur
 * @returns {any}
 */
export function rectsOverlap4(obj, cur) {
  if (obj.w === 0 || obj.h === 0) return false;
  if (obj.x > cur.x + cur.w) return false;
  if (cur.x > obj.x + obj.w) return false;
  if (obj.y > cur.y + cur.h) return false;
  if (cur.y > obj.y + obj.h) return false;
  return true;
}

/** Scan one func-chunk hex string for op80 (N=2 0x8b32c, s16le operand).
 * Returns `[{offset, target}]` in chunk order. Throws fail-closed on bad
 * opcodes or truncation (same contract as the corpus walk). */
/**
 * @param {any} chunkHex
 * @returns {any}
 */
export function findOp80Targets(chunkHex) {
  if (typeof chunkHex !== 'string' || chunkHex.length % 2 !== 0) {
    throw new RangeError('rop4 mapfile: chunk hex must be an even-length string');
  }
  const bytes = new Uint8Array(chunkHex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    const v = Number.parseInt(chunkHex.slice(i * 2, i * 2 + 2), 16);
    if (!Number.isInteger(v)) throw new RangeError('rop4 mapfile: chunk hex has non-hex bytes');
    bytes[i] = v;
  }
  const out = [];
  let cur = 0;
  while (cur < bytes.length) {
    const op = bytes[cur];
    const off = cur;
    cur += 1;
    if (op >= FUNCTION_WIDTHS_ROP4.length) {
      throw new RangeError(`rop4 mapfile: opcode ${op} outside 0..120 at offset ${off}`);
    }
    const w = FUNCTION_WIDTHS_ROP4[op];
    if (cur + w > bytes.length) {
      throw new RangeError(`rop4 mapfile: opcode ${op} truncates at offset ${off}`);
    }
    if (op === 80) {
      const word = bytes[cur] | (bytes[cur + 1] << 8);
      out.push(Object.freeze({ offset: off, target: word >= 0x8000 ? word - 0x10000 : word }));
    }
    cur += w;
  }
  return Object.freeze(out);
}

/** Asset names for an object's sprite family (integer-ID pairing per
 * sprite-grammar §3-4; table deltas ignored for n=1 loads). */
/**
 * @param {any} imgIdx
 * @returns {any}
 */
export function colAniAssets(imgIdx) {
  return Object.freeze({
    def: `df${COL_ANI_DEF_BASE_ROP4 + imgIdx}_0`,
    img: `df${COL_ANI_IMG_BASE_ROP4 + imgIdx}_0`,
  });
}

/**
 * @param {any} imgIdx
 * @returns {any}
 */
export function ncolAniAssets(imgIdx) {
  return Object.freeze({
    def: `df${NCOL_ANI_DEF_BASE_ROP4 + imgIdx}_0`,
    img: `df${NCOL_ANI_IMG_BASE_ROP4 + imgIdx}_0`,
  });
}
