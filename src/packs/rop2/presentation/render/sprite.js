// @ts-check
/* GAME-PACK 2 (RoP2) sprite frame/motion model — `SP_loadSprite @0x72440`
 * grammar, `SP_drawSprite @0x71fc4` / `SP_drawSpriteEff @0x71a20` addressing
 * and `Objects_drawObject @0x6d6b4` motion.
 *
 * Grammar is byte-verified against `.analysis/rop2/spec-sprites/`
 * (sprite-grammar.md; 351/351 definitions parse to exact EOF, see
 * tests/rop2-sprite-render.test.js which reproduces sprites-parsed.json from
 * wire bytes parsed by THIS module).
 *
 *   record := flags u8 (bit7=hasCollision, low7=N) | table[N] | G u8 actions
 *            | per action: dirCount s8 (<=4; <=0 = empty)
 *            | per dir: cellCount u8
 *            | per cell: partCount s8 | parts (4B narrow / 9B wide bit7 /
 *              4B 0x7F skip) | collision box when hasCollision
 *              (colX s8 == -1 ? 1B : colX,colY,colW,colH 4B s8)
 *
 * Motion: action -> direction (<=4) -> cell (anim frame; word index
 * 50*dir+cell inside a per-action 401-word region at block+0x1c+action*0x644
 * — SP_drawSprite 0x7203c-0x7205c, cells >=50 spill into the next dir's
 * 50-word region, native quirk preserved, see `wordIndex`) -> parts.
 *
 * Tick rule (Objects_drawObject @0x6d6b4, driver GameFrame_Render 0x45854-0x45858
 * -> Map_drawMap walk calling with animate=0 at 0x5f284/0x5f36c/0x5f550/0x5f694):
 *   - kind 3 (room `sno` sprites, cell counter at record+0x44, 0x6d7cc/0x6d7f4):
 *     the cell advances +1 on EVERY drawn frame;
 *   - kind 1 (`sao` overlays + cursors, cell counter at desc+0x1A, 0x6d948):
 *     the advance is gated by `MainFrame_Get()->counter & 1` (0x6d97c-0x6d9a8;
 *     the counter increments once per main frame at 0x5bfa4-0x5bfb4, resetting
 *     past 1000), so the cell advances once every 2nd frame.
 * The old "cell advances every 2nd tick" note is therefore only true on the
 * kind-1 path; room sprites animate at full rate.
 *
 * Hold byte (desc+0x19; 0x6d814/0x6d9c0): 0 = animate with end detection,
 * 1 = animate but NEVER detect the end (infinite loop — this is what
 * Objects_loadObject writes for every loaded object, 0x6de0c kind1 /
 * 0x6e1cc kind3), 0xFF = frozen (no advance; only reached from hold=0 at the
 * end). End: kind 3 sets hold=0xFF AND clamps the counter to maxFrame (single
 * playback freezes on the last cell, 0x6d84c-0x6d870); kind 1 sets hold=0xFF
 * WITHOUT rewriting the counter (0x6d9e0-0x6d9ec) so the overrun cell clamps
 * to 0 in the next draw and the animation loops from cell 0. There is no
 * automatic action fallback: state is only reset by Objects_setMotion
 * @0x6d2b4 (desc+0x17=action, +0x19=hold, +0x1A=0, record+0x44=0), driven by
 * EventMgr_setObjScript 0x3ae68 / GameData_setNpcObjectIdx 0x41d9c.
 *
 * Out-of-range action (s8 desc+0x17 >= s8 block+0x10 action count,
 * 0x6d7a0-0x6d7c0): Objects_drawObject returns BEFORE drawing — no parts,
 * counter not stored, no advance (see `resolveRuntimeTarget`). A zeroed
 * runtime word (unused dir / empty action / cell 0 of a cellCount-0 dir in
 * the calloc'd 401-word region) is a valid blob offset 0: the draw emits the
 * record's FIRST parsed cell (SP_drawSprite 0x72050-0x720b0; grammar §0).
 *
 * Room scene draw order (Map_drawMap @0x5f0a8): background fill
 * (DM_FillRectRGB 0x5f0d0) -> bgi room image (Map_drawMapImg 0x5f1e0) ->
 * def list = sprites+doors Y-sorted (0x5f1f0, LinkedList_sort key node+2,
 * 0x5b194-0x5b1f0) -> top list = overlays Y-sorted (0x5f4b8) -> fgi
 * (Map_drawFgi via 0x603f8) / flashlight mask (0x603ac) + cursor
 * (Cursor_drawCursor 0x5f6e4) -> screen effects (EventMgr_Render:
 * drawSkyImg/drawScreenEffect 0x3fbd8-0x3fbe8, GameFrame UI afterwards).
 * Sprite screen origin = u16 world x + s8 mapState+0x22 + (Map_getShowX
 * [ms+8] - Map_getCameraX [ms+0x14]) (0x5f190-0x5f198 + 0x5f338-0x5f354;
 * identical formula in Cursor_drawCursor 0x30ee8-0x30f78) — see
 * `roomObjectDrawOrigin`.
 *
 * Nothing here touches the DOM: `drawSpriteCell()` returns the ordered
 * draw-command list a canvas renderer consumes, mirroring how RoP1's scene
 * emits `{op:'sprite', parts:[{image,x,y}]}` and `renderer.drawSpriteParts`
 * (src/render/renderer.js:322) executes it.
 */

import { ANCHOR_CENTER, applyAnchor } from '../../../../platform/primitives/anchors.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../domain/patches/policy.js';

/**
 * @typedef {object} SpriteCollisionBox
 * @property {number} colX
 * @property {number} [colY]
 * @property {number} [colW]
 * @property {number} [colH]
 *
 * @typedef {object} SpriteCollisionAcc
 * @property {number} colX
 * @property {number} colY
 * @property {number} colW
 * @property {number} colH
 *
 * @typedef {object} SpritePart
 * @property {boolean} skip
 * @property {boolean} [wide]
 * @property {number} [type]
 * @property {number} [image]
 * @property {number} [child]
 * @property {number} [x]
 * @property {number} [y]
 * @property {number} [param]
 * @property {number} [p5]
 * @property {number} [p6]
 * @property {number} [p7]
 * @property {number} [p8]
 * @property {string} [effectArgs]
 * @property {number} [mode]
 * @property {number} [scale]
 *
 * @typedef {object} SpriteCell
 * @property {number} index
 * @property {number} wordIndex
 * @property {number} blobOffset
 * @property {number} partCount
 * @property {SpritePart[]} parts
 * @property {SpriteCollisionBox|null} box
 *
 * @typedef {object} SpriteDir
 * @property {number} index
 * @property {number} cellCount
 * @property {SpriteCell[]} cells
 *
 * @typedef {object} SpriteAction
 * @property {number} index
 * @property {number} dirCount
 * @property {boolean} empty
 * @property {SpriteDir[]} dirs
 *
 * @typedef {object} SpriteRecordHeader
 * @property {number} flagsByte
 * @property {boolean} hasCollision
 * @property {number} tableLen
 * @property {number[]} table
 * @property {number} actionCount
 *
 * @typedef {object} SpriteRecord
 * @property {string} name
 * @property {number} byteLength
 * @property {number} consumed
 * @property {boolean} exactEof
 * @property {SpriteRecordHeader} header
 * @property {number} partStreamOrigin
 * @property {SpriteAction[]} actions
 * @property {Array<SpriteCollisionAcc|null>|null} collision
 * @property {(action: number, dir: number) => number} getMaxFrame
 * @property {(action: number, dir: number, cell: number) => SpriteCell|null} getCell
 *
 * @typedef {object} SpriteChildMeta
 * @property {number} [width]
 * @property {number} [height]
 * @property {number} [w]
 * @property {number} [h]
 *
 * @typedef {{children?: SpriteChildMeta[]}|SpriteChildMeta[]} SpriteContainer
 * @typedef {Array<SpriteContainer|null|undefined>|null|undefined} SpriteImages
 *
 * @typedef {object} SpriteMotionState
 * @property {number} cell
 * @property {number} hold
 * @property {number} [gen]
 * @property {number|null} [drawnCell]
 *
 * @typedef {object} SpriteParseCursor
 * @property {Uint8Array} bytes
 * @property {string} name
 * @property {boolean} hasCollision
 * @property {number} pos
 * @property {number} origin
 *
 * @typedef {object} CellExtentAcc
 * @property {number} minX
 * @property {number} maxX
 * @property {number} maxXChild
 * @property {number} minY
 * @property {number} maxY
 * @property {number} maxYChild
 *
 * @typedef {object} SpritePartLoopCtx
 * @property {SpriteImages} images
 * @property {SpriteContainer|null} sticky
 * @property {number} originX
 * @property {number} originY
 * @property {string} bindings
 * @property {string} name
 * @property {number} drawnCell
 *
 * @typedef {object} SpriteFrame
 * @property {string} op
 * @property {string} name
 * @property {number} action
 * @property {number} dir
 * @property {number|null} drawnCell
 * @property {boolean} wordZero
 * @property {boolean} skipped
 * @property {number} x
 * @property {number} y
 * @property {number} flags
 * @property {Array<Record<string, any>>} parts
 * @property {SpriteCollisionBox|null} box
 *
 * @typedef {{skipped:true, maxFrame:number, drawnCell:null, target:null, wordZero:boolean}} SpriteRuntimeSkipped
 * @typedef {{skipped:false, maxFrame:number, drawnCell:number, target:SpriteCell|null, wordZero:boolean}} SpriteRuntimeTarget
 *
 * @typedef {object} SpriteParseOptions
 * @property {any} [policy]
 *
 * @typedef {object} SpriteDrawOptions
 * @property {number} [action]
 * @property {number} [dir]
 * @property {number} [cell]
 * @property {number} [x]
 * @property {number} [y]
 * @property {number} [flags]
 * @property {{extentX:number, extentY:number}|null} [extents]
 * @property {boolean} [firstFrame]
 * @property {string} [bindings]
 */

/** GbmImage child records inside an image container are 16 bytes apart. */
export const IMAGE_CHILD_STRIDE = 16;

/** Narrow part b0 value marking a 4-byte skip record (no draw op). */
export const PART_SKIP_BYTE = 0x7F;

/** Caller flag byte (SP_drawSprite stack arg 8, tested at 0x72060-0x72338). */
export const DRAW_FLAGS = {
  EXTENT_Y_POS: 0x01,  // y += s16(extentY(word)) >> 1   (0x72074-0x72088)
  EXTENT_Y_NEG: 0x04,  // y -= (extentY >> 1)            (0x7230c-0x7232c)
  EXTENT_X_POS: 0x08,  // x += s16(extentX(word)) >> 1   (0x7208c-0x720ac)
  EXTENT_X_NEG: 0x20,  // x -= (extentX >> 1)            (0x72330-0x72358)
};

/** Room objects always draw plain-positioned (Objects_drawObject passes
 * #0x12 at 0x6d7e0/0x6d960; extent bits stay clear so extents are unused). */
export const ROOM_DRAW_FLAGS = 0x12;

/** DM_DrawEffect mode/scale selector for wide parts. The grammar doc says
 * "p4&3"; the disasm reads the wide part's FINAL byte (p8): SP_drawSprite
 * 0x72124 `ldrb r0,[r4,lr]` with lr = partStart+8, 0x72134 `ands r0,#3` ->
 * mode, 0x72154 `lsr r0,#2` -> scale. Effect size/offset args are
 * p4<<2 (0x7213c), p5<<2 (0x72140), p6<<1 (0x72150), p7 verbatim (0x7214c). */
/** @type {Record<number, number>} */
export const EFFECT_MODE = { 0: 0x10, 1: 8, 2: 4, 3: 4 };

/* Anchor SP_drawSprite hardcodes for EVERY part path into the GM/DM blit
 * family (RoP2: `mov r0,#0x12 @0x72184 / str r0,[sp,#0x28] @0x72194` and
 * `mov r0,#0x12 @0x7228c / str r0,[sp,#0x10] @0x72290`): 0x12 =
 * HCENTER|VCENTER in GM_CalcAnchor — each part is centred on its own anchor
 * point (per-part `-(w>>1), -(h>>1)`; at scale != 100 the *StretchClip565
 * blitters centre on the SCALED destination box). NOT a mode word:
 * DM_DrawImage's flip slot is the hardcoded 0x10. */
export const PART_ANCHOR = ANCHOR_CENTER;

/** Narrow part render type (b0>>5)&3 -> blit op + DM flip slot. Type 0's
 * value is DM_DrawImage's hardcoded flip word (0x10), NOT the 0x12 anchor
 * (that is the hardcoded a9, modelled as PART_ANCHOR on every part). */
/** @type {Record<number, {op: string, mode: number}>} */
export const NARROW_OPS = {
  0: { op: 'drawImage', mode: 0x10 },
  1: { op: 'drawImageMirror', mode: 8 },
  2: { op: 'drawImageMirror', mode: 4 },
  3: { op: 'drawImageMirror', mode: 4 }, // never observed in data
};

/** @type {(v: number) => number} */
const s8 = (v) => (v >= 128 ? v - 256 : v);
/** @type {(v: number) => number} */
const s16 = (v) => (((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : (v & 0xffff)) | 0);

/** @type {(bytes: Uint8Array) => string} */
const toHex = (bytes) => Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join('');

/** Runtime cell-word index of a cell (SP_loadSprite writes the u32 blob
 * offset at block+4+4*word; words >=50 spill into the NEXT dir's region —
 * 117 such cells exist, max cellCount 76, harmless while that dir is unused).
 * @param {number} dir
 * @param {number} cell
 * @returns {number} */
export function cellWordIndex(dir, cell) {
  return dir * 50 + cell;
}

/**
 * @param {Uint8Array} bytes
 * @param {number} pos
 * @param {string} msg
 * @returns {Error & {pos: number}}
 */
function fail(bytes, pos, msg) {
  const error = /** @type {Error & {pos: number}} */ (new Error(`rop2 sprite: ${msg} at byte ${pos}/${bytes.length}`));
  error.pos = pos;
  return error;
}

/**
 * @param {Uint8Array} bytes
 * @param {number} pos
 * @param {number} count
 * @param {string} name
 * @returns {{parts: SpritePart[], pos: number}}
 */
function readParts(bytes, pos, count, name) {
  const parts = [];
  for (let p = 0; p < count; p += 1) {
    if (pos >= bytes.length) throw fail(bytes, pos, `${name}: part ${p} missing`);
    const b0 = bytes[pos];
    const wide = (b0 & 0x80) !== 0;
    const size = b0 === PART_SKIP_BYTE ? 4 : wide ? 9 : 4;
    if (pos + size > bytes.length) throw fail(bytes, pos, `${name}: part ${p} truncated`);
    if (b0 === PART_SKIP_BYTE) {
      parts.push({ skip: true });
    } else if (wide) {
      const rawType = (b0 >> 5) & 3;
      const tail = bytes[pos + 8];
      parts.push({
        skip: false,
        wide: true,
        type: rawType === 1 ? 1 : 2,          // normalized like the native draw (0x72238-0x72240)
        image: b0 & 0x1f,                     // always 0 in all 351 records
        child: bytes[pos + 1],
        x: s8(bytes[pos + 2]),
        y: s8(bytes[pos + 3]),
        param: bytes[pos + 4],
        p5: bytes[pos + 5],
        p6: bytes[pos + 6],
        p7: bytes[pos + 7],
        p8: tail,
        effectArgs: toHex(bytes.subarray(pos + 5, pos + 9)),
        mode: EFFECT_MODE[tail & 3],
        scale: tail >> 2,
      });
    } else {
      parts.push({
        skip: false,
        wide: false,
        type: (b0 >> 5) & 3,
        image: b0 & 0x1f,
        child: bytes[pos + 1],
        x: s8(bytes[pos + 2]),
        y: s8(bytes[pos + 3]),
      });
    }
    pos += size;
  }
  return { parts, pos };
}

/**
 * One cell's collision box (SP_loadSprite per-cell writes): colX==-1 is the
 * 1-byte sentinel form; any other colX carries colY/colW/colH (s8 x3).
 * @param {SpriteParseCursor} cursor
 * @param {number} actIdx
 * @param {number} dirIdx
 * @param {number} cellIdx
 * @returns {SpriteCollisionBox|null}
 */
function readCollisionBox(cursor, actIdx, dirIdx, cellIdx) {
  if (!cursor.hasCollision) return null;
  const { bytes, name } = cursor;
  if (cursor.pos >= bytes.length) throw fail(bytes, cursor.pos, `${name}: act${actIdx} dir${dirIdx} cell${cellIdx} box missing`);
  const colX = s8(bytes[cursor.pos]);
  cursor.pos += 1;
  /** @type {SpriteCollisionBox} */
  const box = { colX };
  if (colX !== -1) {
    if (cursor.pos + 3 > bytes.length) throw fail(bytes, cursor.pos, `${name}: act${actIdx} dir${dirIdx} cell${cellIdx} box body missing`);
    box.colY = s8(bytes[cursor.pos]);
    box.colW = s8(bytes[cursor.pos + 1]);
    box.colH = s8(bytes[cursor.pos + 2]);
    cursor.pos += 3;
  }
  return box;
}

/**
 * One parsed cell: F byte (partCount s8), its part stream, and the optional
 * collision box (the record's first F byte fixes `partStreamOrigin`).
 * @param {SpriteParseCursor} cursor
 * @param {number} actIdx
 * @param {number} dirIdx
 * @param {number} cellIdx
 * @returns {SpriteCell}
 */
function parseSpriteCell(cursor, actIdx, dirIdx, cellIdx) {
  const { bytes, name } = cursor;
  if (cursor.pos >= bytes.length) throw fail(bytes, cursor.pos, `${name}: act${actIdx} dir${dirIdx} cell${cellIdx} F missing`);
  if (cursor.origin < 0) cursor.origin = cursor.pos;
  const cellStart = cursor.pos;
  const partCount = s8(bytes[cursor.pos]);
  cursor.pos += 1;
  const { parts, pos: afterParts } = readParts(bytes, cursor.pos, Math.max(partCount, 0), name);
  cursor.pos = afterParts;
  const box = readCollisionBox(cursor, actIdx, dirIdx, cellIdx);
  return {
    index: cellIdx,
    wordIndex: cellWordIndex(dirIdx, cellIdx),
    blobOffset: cellStart - cursor.origin,
    partCount: Math.max(partCount, 0),
    parts,
    box,
  };
}

/**
 * One direction: cellCount byte followed by that many parsed cells.
 * @param {SpriteParseCursor} cursor
 * @param {number} actIdx
 * @param {number} dirIdx
 * @returns {SpriteDir}
 */
function parseSpriteDir(cursor, actIdx, dirIdx) {
  const { bytes, name } = cursor;
  if (cursor.pos >= bytes.length) throw fail(bytes, cursor.pos, `${name}: act${actIdx} dir${dirIdx} header missing`);
  const cellCount = bytes[cursor.pos];
  cursor.pos += 1;
  /** @type {SpriteCell[]} */
  const cells = [];
  for (let k = 0; k < cellCount; k += 1) {
    cells.push(parseSpriteCell(cursor, actIdx, dirIdx, k));
  }
  return { index: dirIdx, cellCount, cells };
}

/**
 * One action: dirCount s8 (<=0 = empty action, nothing follows) + its dirs.
 * @param {SpriteParseCursor} cursor
 * @param {number} actIdx
 * @returns {SpriteAction}
 */
function parseSpriteAction(cursor, actIdx) {
  const { bytes, name } = cursor;
  if (cursor.pos >= bytes.length) throw fail(bytes, cursor.pos, `${name}: action ${actIdx} header missing`);
  const dirCount = s8(bytes[cursor.pos]);
  cursor.pos += 1;
  /** @type {SpriteDir[]} */
  const dirs = [];
  /** @type {SpriteAction} */
  const action = { index: actIdx, dirCount, empty: dirCount <= 0, dirs };
  if (dirCount <= 0) return action;
  for (let j = 0; j < dirCount; j += 1) {
    dirs.push(parseSpriteDir(cursor, actIdx, j));
  }
  return action;
}

/**
 * Parse one sprite definition record (the `sno`/`sao`/`s` payload bytes).
 * Returns the frame/motion model plus runtime-geometry metadata:
 * `exactEof` reproduces the spec's parsed-exact-eof property per record.
 * @param {Uint8Array} bytes
 * @param {string} [name]
 * @param {SpriteParseOptions|null} [opts]
 * @returns {SpriteRecord}
 */
export function parseSpriteRecord(bytes, name = '', opts = null) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('rop2 sprite: bytes must be a Uint8Array');
  if (bytes.length < 1) throw fail(bytes, 0, `${name}: empty record`);
  const flagsByte = bytes[0];
  const hasCollision = (flagsByte & 0x80) !== 0;
  const tableLen = flagsByte & 0x7f;
  let pos = 1;
  if (pos + tableLen > bytes.length) throw fail(bytes, pos, `${name}: table truncated`);
  const table = Array.from(bytes.subarray(pos, pos + tableLen));
  pos += tableLen;
  if (pos >= bytes.length) throw fail(bytes, pos, `${name}: missing action count`);
  const actionCount = bytes[pos];
  pos += 1;

  // The cursor's origin is the first F byte of the record (blob-offset
  // fixed point); the action/dir/cell walk lives in the parse helpers.
  /** @type {SpriteParseCursor} */
  const cursor = { bytes, name, hasCollision, pos, origin: -1 };
  /** @type {SpriteAction[]} */
  const actions = [];
  for (let g = 0; g < actionCount; g += 1) {
    actions.push(parseSpriteAction(cursor, g));
  }

  /** @type {SpriteRecord} */
  const record = {
    name,
    byteLength: bytes.length,
    consumed: cursor.pos,
    exactEof: cursor.pos === bytes.length,
    header: { flagsByte, hasCollision, tableLen, table, actionCount },
    partStreamOrigin: cursor.origin,
    actions,
    collision: null,
    getMaxFrame: (action, dir) => getMaxFrame(record, action, dir),
    getCell: (action, dir, cell) => getCell(record, action, dir, cell),
  };
  if (hasCollision) record.collision = simulateRuntimeCollision(record, opts);
  return record;
}

/** `SP_getMaxFrame 0x719b4`: `ldrb` cellCount, `sub #1`, s8 sign-extended
 * (`lsl #0x18; asr #0x18` 0x719cc-0x719d0) — so cellCount 0 yields -1 and the
 * native compares/returns it as s8. Invalid action/dir reads a zeroed block
 * byte -> -1.
 * @param {SpriteRecord} record
 * @param {number} action
 * @param {number} dir
 * @returns {number} */
export function getMaxFrame(record, action, dir) {
  if (action < 0) return -1;
  const act = record.actions[action];
  if (!act || act.empty || dir < 0 || dir >= act.dirCount) return -1;
  return s8(act.dirs[dir].cellCount - 1);
}

/** Cell lookup; null when the addressing is out of range.
 * @param {SpriteRecord} record
 * @param {number} action
 * @param {number} dir
 * @param {number} cell
 * @returns {SpriteCell|null} */
export function getCell(record, action, dir, cell) {
  const act = record.actions[action];
  if (!act || act.empty || dir < 0 || dir >= act.dirCount) return null;
  const dr = act.dirs[dir];
  if (cell < 0 || cell >= dr.cells.length) return null;
  return dr.cells[cell];
}

/** True when a cell puts at least one blit on screen (a cell whose parts are
 * all 0x7F skip records is as empty as F==0: the draw loop emits nothing).
 * @param {SpriteCell|null} cell
 * @returns {boolean} */
export function cellHasDrawables(cell) {
  return !!cell && cell.partCount > 0 && cell.parts.some((p) => !p.skip);
}

/** Index of the first cell of (action, dir) with drawable parts within
 * [0, getMaxFrame], -1 when the whole direction is empty. 11 dirs in the
 * corpus have empty leading cells (e.g. `sao/SPR_AO_00` action 2 cell 0,
 * `s/SPR_EVT_05` action 0 cells 0..17) — the animation's first real frame
 * is at a cell index > 0.
 * @param {SpriteRecord} record
 * @param {number} action
 * @param {number} dir
 * @returns {number} */
export function firstNonEmptyCell(record, action, dir) {
  const maxFrame = getMaxFrame(record, action, dir);
  const dr = record.actions[action]?.dirs[dir];
  if (!dr) return -1;
  for (let k = 0; k <= maxFrame && k < dr.cells.length; k += 1) {
    if (cellHasDrawables(dr.cells[k])) return k;
  }
  return -1;
}

/**
 * Runtime per-action collision arrays, reproducing the native overwrite
 * quirk (sprite-grammar.md §2, SP_loadSprite per-cell box writes):
 * colX[action] = LAST parsed cell wins (all cells refresh it);
 * colY/colW/colH[action] refresh only on a dir's FIRST cell (k==0) whose
 * colX != -1 — so multi-cell dirs only refresh X, single-cell dirs refresh all.
 */
/**
 * @param {number} colX
 * @param {number} colY
 * @param {number} colW
 * @param {number} colH
 * @param {SpriteRecord} record
 * @param {SpriteParseOptions|null} opts
 * @returns {SpriteCollisionAcc}
 */
function resolveSimulatedCollisionBox(colX, colY, colW, colH, record, opts) {
  if (colX === -1 && (colY !== 0 || colW !== 0 || colH !== 0)
    && applyRoP2Patch(resolveRoP2PatchPolicy(opts?.policy ?? null), 'ROP2-B17', 'SP_loadSprite:colX-sentinel', { name: record?.name ?? '' })) {
    return { colX: 0, colY: 0, colW: 0, colH: 0 };
  }
  return { colX, colY, colW, colH };
}

/**
 * Fold one parsed cell into the runtime collision accumulator (the native
 * overwrite quirk: every cell refreshes colX — last wins; colY/colW/colH
 * refresh only on a dir's first cell whose colX != -1).
 * @param {SpriteCollisionAcc} acc
 * @param {SpriteCell} cell
 * @returns {void}
 */
function applyCellToCollision(acc, cell) {
  if (!cell.box) return;
  acc.colX = cell.box.colX;
  if (cell.index === 0 && cell.box.colX !== -1) {
    acc.colY = /** @type {number} */ (cell.box.colY);
    acc.colW = /** @type {number} */ (cell.box.colW);
    acc.colH = /** @type {number} */ (cell.box.colH);
  }
}

/**
 * Runtime collision accumulator for one action. The runtime arrays are
 * zero-initialised u16[G]; cells overwrite them as parsed.
 * @param {SpriteAction} act
 * @returns {SpriteCollisionAcc}
 */
function simulateActionCollision(act) {
  /** @type {SpriteCollisionAcc} */
  const acc = { colX: 0, colY: 0, colW: 0, colH: 0 };
  if (act.empty) return acc;
  for (const dr of act.dirs) {
    for (const c of dr.cells) applyCellToCollision(acc, c);
  }
  return acc;
}

/**
 * @param {SpriteRecord} record
 * @param {SpriteParseOptions|null} [opts]
 * @returns {Array<SpriteCollisionAcc|null>|null}
 */
export function simulateRuntimeCollision(record, opts = null) {
  if (!record.header.hasCollision) return null;
  return record.actions.map((act) => {
    const acc = simulateActionCollision(act);
    return resolveSimulatedCollisionBox(acc.colX, acc.colY, acc.colW, acc.colH, record, opts);
  });
}

/** B17-suppressed (all-zero) or raw mixed-sentinel (`colX=-1` with a live
 * Y/W/H component) collision for one action.
 * @param {SpriteCollisionAcc} base
 * @returns {boolean} */
function isMixedSentinelCollision(base) {
  const suppressed = base.colX === 0 && base.colY === 0 && base.colW === 0 && base.colH === 0;
  const rawMixed = base.colX === -1 && (base.colY !== 0 || base.colW !== 0 || base.colH !== 0);
  return suppressed || rawMixed;
}

/**
 * @param {number} eventId
 * @returns {boolean}
 */
function isInteractiveEventId(eventId) {
  return Number.isInteger(eventId) && eventId >= 0 && eventId !== 0xfc19;
}

/** A first-cell box is restorable only when the action still ends on the
 * sentinel, and the box has positive integer dimensions/origin.
 * @param {number|null} lastColX
 * @param {SpriteCollisionBox|null} firstBox
 * @returns {boolean} */
function isValidMixedFirstCellBox(lastColX, firstBox) {
  if (lastColX !== -1 || !firstBox) return false;
  if (!((/** @type {number} */ (firstBox.colW)) > 0 && (/** @type {number} */ (firstBox.colH)) > 0)) return false;
  return Number.isInteger(firstBox.colX) && Number.isInteger(firstBox.colY);
}

/**
 * @param {SpriteRecord} record
 * @param {number} action
 * @returns {SpriteCollisionBox|null}
 */
function findMixedFirstCellBox(record, action) {
  const act = record?.actions?.[action];
  if (!act || act.empty || !Array.isArray(act.dirs)) return null;
  let firstBox = null;
  let lastColX = null;
  for (const dr of act.dirs) {
    for (const c of dr.cells) {
      if (!c.box) continue;
      lastColX = c.box.colX;
      if (c.index === 0 && c.box.colX !== -1) firstBox = c.box;
    }
  }
  return isValidMixedFirstCellBox(lastColX, firstBox) ? firstBox : null;
}

/**
 * Placed-object collision resolver shared by `world-input.js` and `room.js` cull.
 * Returns `record.collision[action]` by default; only when B17 suppressed (or
 * would suppress) a mixed valid-first-cell / later-sentinel box on an interactive
 * placement with positive first-cell dimensions, restores that first cell's box.
 * @param {SpriteRecord} record
 * @param {number} action
 * @param {number} eventId
 * @param {any} [policy]
 * @returns {SpriteCollisionAcc|null}
 */
export function resolvePlacedSpriteCollision(record, action, eventId, policy = null) {
  const base = Number.isInteger(action) && action >= 0 ? (record?.collision?.[action] ?? null) : null;
  if (!base) return null;
  if (!isMixedSentinelCollision(base)) return base;
  if (!isInteractiveEventId(eventId)) return base;
  const firstBox = findMixedFirstCellBox(record, action);
  if (!firstBox) return base;
  if (!applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B17', 'Objects_getEvtObjCol:preserve-mixed-first-cell-box', {
    name: record?.name ?? '', action, eventId,
  })) {
    return base;
  }
  return { colX: firstBox.colX, colY: /** @type {number} */ (firstBox.colY), colW: /** @type {number} */ (firstBox.colW), colH: /** @type {number} */ (firstBox.colH) };
}

/* ------------------------------------------------------------------ motion */

/* Hold byte (desc+0x19) regimes, Objects_drawObject 0x6d814-0x6d874 (kind 3)
 * and 0x6d9c0-0x6d9ec (kind 1):
 *  0   animate, end detection on  (Objects_setMotion @0x6d2b4 scripted value;
 *      kind 3 freezes at maxFrame once the end is reached)
 *  1   animate, end detection off (Objects_loadObject loader default for EVERY
 *      placed object: 0x6de0c kind1 / 0x6e1cc kind3 — room sprites loop forever)
 *  255 frozen: no advance at all (0x6d81c; written by the end path via `mvn`) */
export const MOTION_HOLD = Object.freeze({ ANIMATED: 0, LOADER: 1, FROZEN: 0xff });

/** Loader default (0x6de0c/0x6e1cc): every placed room object/overlay starts
 * action 0, dir 0, cell 0, hold = 1 -> animates and loops forever.
 * @returns {SpriteMotionState} */
export function createLoadedMotionState() {
  return { cell: 0, hold: MOTION_HOLD.LOADER };
}

/** Motion state for a scripted `Objects_setMotion(kind, slot, action, hold)`
 * reset (0x6d2b4: desc+0x19=hold, +0x1A=0, record+0x44=0). Default hold 0 =
 * "animate with end detection"; pass MOTION_HOLD.LOADER for the native
 * placed-object default (or use `createLoadedMotionState`).
 * @param {{hold?: number}} [options]
 * @returns {SpriteMotionState} */
export function createMotionState({ hold = 0 } = {}) {
  return { cell: 0, hold };
}

/**
 * SP_drawSprite cell selection (0x72024-0x72058): cells outside
 * [0, maxFrame] draw cell 0 and the function RETURNS 0 — the caller stores
 * that back into the counter (Objects_drawObject 0x6d7f4 `strb r0,[r7,#0x44]`).
 * @param {SpriteRecord} record
 * @param {number} action
 * @param {number} dir
 * @param {number} cell
 * @returns {{maxFrame:number, drawnCell:number, valid:boolean}}
 */
export function resolveDrawnCell(record, action, dir, cell) {
  const maxFrame = getMaxFrame(record, action, dir);
  if (maxFrame < 0) return { maxFrame, drawnCell: 0, valid: false };
  if (cell < 0 || cell > maxFrame) return { maxFrame, drawnCell: 0, valid: false };
  return { maxFrame, drawnCell: cell, valid: true };
}

/** The record's first parsed cell — the one at blob offset 0 (partStreamOrigin
 * byte, SP_loadSprite copies the part stream verbatim). SP_drawSprite reads the
 * cell word's u32 blob offset without any "is it written" test (0x72050-0x72068):
 * an unwritten word (unused dir, cellCount-0 dir, dirCount<=0 action) is 0 =
 * this cell, so such addressing draws the first parsed cell's parts.
 * @param {SpriteRecord} record
 * @returns {SpriteCell|null} */
export function firstParsedCell(record) {
  for (const act of record.actions) {
    if (act.empty) continue;
    for (const dr of act.dirs) {
      for (const c of dr.cells) {
        if (c.blobOffset === 0) return c;
      }
    }
  }
  return null;
}

/**
 * Full native addressing decision for one draw call, mirroring
 * Objects_drawObject + SP_drawSprite/SP_drawSpriteEff entry order:
 *  - s8(action) >= s8(actionCount) -> SKIPPED: Objects_drawObject returns at
 *    0x6d7b4-0x6d7c0 BEFORE the draw; nothing is emitted and the counter is
 *    not stored or advanced;
 *  - dir < 0 -> SP_drawSprite returns 0 before addressing (0x71ff4-0x72008):
 *    drawnCell 0 (stored back by the caller), no parts;
 *  - cell clamped to 0 when outside [0, maxFrame] (s8 semantics);
 *  - parsed cell for the clamped (action, dir, drawnCell), else the zeroed
 *    word's blob offset 0 -> `firstParsedCell` (native quirk; `cell` is then
 *    reported with `wordZero: true`).
 * @param {SpriteRecord} record
 * @param {number} actionArg
 * @param {number} dirArg
 * @param {number} cell
 * @returns {SpriteRuntimeSkipped|SpriteRuntimeTarget}
 */
export function resolveRuntimeTarget(record, actionArg, dirArg, cell) {
  const action = s8(actionArg);            // ldrsb desc+0x17 (0x6d7b8)
  const dir = s8(dirArg);                  // ldrsb desc+0x18 (0x6d7d0)
  const actionCount = s8(record.header.actionCount); // SP_getActionCnt ldrsb (0x719d8)
  if (action < 0 || action >= actionCount) {
    return { skipped: true, maxFrame: -1, drawnCell: null, target: null, wordZero: false };
  }
  const { maxFrame, drawnCell } = resolveDrawnCell(record, action, dir, cell);
  if (dir < 0) return { skipped: false, maxFrame, drawnCell: 0, target: null, wordZero: false };
  const target = getCell(record, action, dir, drawnCell);
  if (target) return { skipped: false, maxFrame, drawnCell, target, wordZero: false };
  const wordTarget = firstParsedCell(record);
  return { skipped: false, maxFrame, drawnCell: 0, target: wordTarget, wordZero: !!wordTarget };
}

/**
 * Advance the motion state after one draw, faithful to Objects_drawObject.
 * kind 'object' (room `sno` sprites, cell at record+0x44, 0x6d7f8-0x6d874):
 * advances every drawn frame; hold=1 (loader default) loops forever, hold=0
 * freezes permanently at maxFrame via the hold byte once the counter passes
 * the end.
 * kind 'cursor' (`sao` overlays / cursors, cell at desc+0x1A, 0x6d974-0x6d9f0):
 * advance is skipped while `gateOpen === false` (MainFrame counter bit0 set,
 * 0x6d984 — every-other-frame motion, `gateOpen` must be
 * `(mainFrameCounter & 1) === 0`); at the end the hold byte is set WITHOUT
 * rewriting the counter and the increment precedes the hold check, so overrun
 * cells clamp to 0 inside the next draw and the animation keeps cycling
 * 0..maxFrame instead of freezing (native quirk).
 * @param {SpriteMotionState} state
 * @param {SpriteRecord} record
 * @param {number} action
 * @param {number} dir
 * @param {number} drawnCell
 * @param {{kind?: string, animate?: boolean, gateOpen?: boolean}} [options]
 * @returns {SpriteMotionState}
 */
export function advanceMotion(state, record, action, dir, drawnCell, options = {}) {
  const { kind = 'object', animate = true, gateOpen = true } = options;
  const maxFrame = getMaxFrame(record, action, dir);
  state.cell = drawnCell;                 // strb r0 of the draw return value
  state.drawnCell = drawnCell;            // pre-step snapshot for live room paint (S03-11)
  if (!animate) return state;
  if (kind === 'object') {
    if (state.hold === 0xff) return state; // frozen (0x6d81c)
    state.cell = (drawnCell + 1) & 0xff;   // u8 wrap (0x6d828-0x6d830)
    if (state.hold !== 0) return state;    // (0x6d834)
    if (((state.cell << 24) >> 24) > maxFrame) { // s8 compare (0x6d84c-0x6d854)
      state.hold = 0xff;                   // mvn/strb (0x6d858-0x6d85c)
      state.cell = maxFrame & 0xff;        // strb r0 of SP_getMaxFrame (0x6d870)
    }
    return state;
  }
  // cursor path: the increment happens BEFORE the hold check (0x6d98c-0x6d9a8),
  // gated only by MainFrame counter bit0 (0x6d97c-0x6d988); once hold is set
  // the end check is gone, so overrun cells keep cycling (SP_drawSprite clamps
  // them to 0 -> loops).
  if (gateOpen) state.cell = (state.cell + 1) & 0xff;
  if (state.hold !== 0) return state;
  if (((state.cell << 24) >> 24) > maxFrame) state.hold = 0xff; // s8 compare, NO counter rewrite
  return state;
}

/* ------------------------------------------------------------------- draw */

/** Container child resolution: `images[b0 & 0x1f] + child*16` (16-byte Gbm
 * records: +0 pixels, +4 w, +8 h). Containers are `{children:[...]}` (or bare
 * arrays). `childByteOffset` is the native address delta inside the container.
 * @param {SpriteImages} images
 * @param {SpritePart} part
 * @param {SpriteContainer|null} [previous]
 * @returns {{container: SpriteContainer|null, childRecord: SpriteChildMeta|null}} */
export function resolvePartImage(images, part, previous = null) {
  const entry = images ? images[/** @type {number} */ (part.image)] : null;
  // native sticky: `movne r6, r3` (0x72258) — a null slot keeps the previous
  // part's container; slot 0 is always loaded by the callers, so data never hits it.
  const container = entry || previous;
  const children = Array.isArray(container) ? container : container?.children || null;
  const childRecord = children && children[/** @type {number} */ (part.child)] !== undefined
    ? children[/** @type {number} */ (part.child)] : null;
  return { container: container || null, childRecord };
}

/*
 * Compute runtime per-cell extents for an action/dir/cell
 * (SP_loadSprite @0x72440, lines 0x72698-0x72920):
 *
 *   extentX = (max_dx + width_of_child_with_max_dx) - min_dx
 *   extentY = (max_dy + height_of_child_with_max_dy) - min_dy
 *
 * Narrow parts (4B) and wide parts (9B) contribute their s8 dx/dy offsets;
 * 0x7F skip records do not contribute. Unused/empty cells return { extentX: 0, extentY: 0 }.
 */
/**
 * One part's extent contribution (skip records contribute nothing; the
 * caller filters them). Tracks min/max s8 offsets and the child index at
 * each max, whose size closes the extent span.
 * @param {CellExtentAcc} acc
 * @param {SpritePart} part
 * @returns {void}
 */
function extentPartStep(acc, part) {
  const px = /** @type {number} */ (part.x);
  const py = /** @type {number} */ (part.y);
  if (px < acc.minX) acc.minX = px;
  if (py < acc.minY) acc.minY = py;
  if (px > acc.maxX) {
    acc.maxX = px;
    acc.maxXChild = /** @type {number} */ (part.child);
  }
  if (py > acc.maxY) {
    acc.maxY = py;
    acc.maxYChild = /** @type {number} */ (part.child);
  }
}

/**
 * Width/height of one container child (long key first, short-key fallback,
 * 0 when the child record is unresolved).
 * @param {SpriteChildMeta[]|undefined} children
 * @param {number} idx
 * @param {'width'|'height'} sizeKey
 * @param {'w'|'h'} shortKey
 * @returns {number}
 */
function extentChildSize(children, idx, sizeKey, shortKey) {
  const child = children ? children[idx] : null;
  if (!child) return 0;
  return child[sizeKey] ?? child[shortKey] ?? 0;
}

/**
 * @param {SpriteRecord} record
 * @param {SpriteImages} images
 * @param {number} [action]
 * @param {number} [dir]
 * @param {number} [cell]
 * @returns {{extentX:number, extentY:number}}
 */
export function computeCellExtents(record, images, action = 0, dir = 0, cell = 0) {
  const act = record?.actions?.[action];
  if (!act) return { extentX: 0, extentY: 0 };
  const d = act.dirs?.[dir];
  if (!d) return { extentX: 0, extentY: 0 };
  const c = d.cells?.[cell];
  if (!c || !c.parts || c.parts.length === 0) return { extentX: 0, extentY: 0 };

  /** @type {CellExtentAcc} */
  const acc = { minX: 999, maxX: 0, maxXChild: 0, minY: 999, maxY: 0, maxYChild: 0 };
  /** @type {SpriteContainer|null} */
  let sticky = null;

  for (const part of c.parts) {
    if (part.skip) continue;
    const entry = images ? images[/** @type {number} */ (part.image)] : null;
    if (entry) sticky = entry;
    extentPartStep(acc, part);
  }

  const container = sticky || (images ? images[0] : null);
  const children = Array.isArray(container) ? container : container?.children;
  const w = extentChildSize(children, acc.maxXChild, 'width', 'w');
  const h = extentChildSize(children, acc.maxYChild, 'height', 'h');

  const extentX = (acc.maxX + w) - acc.minX;
  const extentY = (acc.maxY + h) - acc.minY;
  return {
    extentX: extentX > 0 ? extentX : 0,
    extentY: extentY > 0 ? extentY : 0,
  };
}

/**
 * Child box size for one part dimension (long key, then short key, else
 * null when the child record is unresolved — lenient bindings).
 * @param {SpriteChildMeta|null} childRecord
 * @param {'width'|'height'} sizeKey
 * @param {'w'|'h'} shortKey
 * @returns {number|null}
 */
function partChildSize(childRecord, sizeKey, shortKey) {
  if (!childRecord) return null;
  return childRecord[sizeKey] ?? childRecord[shortKey] ?? null;
}

/**
 * Post-scale destination box of one part (wide parts scale by param/p5 %).
 * @param {SpritePart} part
 * @param {number|null} anchorWidth
 * @param {number|null} anchorHeight
 * @returns {[number|null, number|null]}
 */
function scaledPartBox(part, anchorWidth, anchorHeight) {
  let boxWidth = anchorWidth;
  let boxHeight = anchorHeight;
  if (part.wide && Number.isInteger(boxWidth) && Number.isInteger(boxHeight)) {
    const aw = /** @type {number} */ (anchorWidth);
    const ah = /** @type {number} */ (anchorHeight);
    boxWidth = Math.trunc((aw * ((/** @type {number} */ (part.param)) << 2)) / 100);
    boxHeight = Math.trunc((ah * ((/** @type {number} */ (part.p5)) << 2)) / 100);
  }
  return [boxWidth, boxHeight];
}

/**
 * Centred top-left for a resolved box; [null, null] when unresolved.
 * @param {number} partX
 * @param {number} partY
 * @param {number|null} boxWidth
 * @param {number|null} boxHeight
 * @returns {[number|null, number|null]}
 */
function anchorTopLeft(partX, partY, boxWidth, boxHeight) {
  return Number.isInteger(boxWidth) && (/** @type {number} */ (boxWidth)) >= 0
    && Number.isInteger(boxHeight) && (/** @type {number} */ (boxHeight)) >= 0
    ? applyAnchor(partX, partY, /** @type {number} */ (boxWidth), /** @type {number} */ (boxHeight), ANCHOR_CENTER)
    : [null, null];
}

/**
 * Wide (drawEffect) part command: post-transpose footprint, centred place.
 * Placement: SP_drawSprite 0x71fc4 pushes anchor 0x12 -> DM_DrawEffect ->
 * GM_DrawEffectClip -> plain/blend/rotated/stretch leaves, each calling
 * GM_CalcAnchor 0x4ad64 with anchor 0x12; angle 0/180/90/270 no-op the
 * rotated anchor helper, so EVERY wide part is centred on its post-scale,
 * post-transpose footprint: (partX - footW>>1, partY - footH>>1).
 * @param {Record<string, any>} base
 * @param {SpritePart} part
 * @param {number} partX
 * @param {number} partY
 * @param {number|null} boxWidth
 * @param {number|null} boxHeight
 * @returns {Record<string, any>}
 */
function buildWideSpritePart(base, part, partX, partY, boxWidth, boxHeight) {
  const angle = (/** @type {number} */ (part.p6)) << 1;
  const transposed = angle === 90 || angle === 270;
  const footW = Number.isInteger(boxWidth) ? (transposed ? boxHeight : boxWidth) : null;
  const footH = Number.isInteger(boxHeight) ? (transposed ? boxWidth : boxHeight) : null;
  const resolved = Number.isInteger(footW) && Number.isInteger(footH);
  const [placedLeft, placedTop] = !resolved
    ? [null, null] // unresolved box -> no blit coordinate (fail closed)
    : applyAnchor(partX, partY, /** @type {number} */ (footW), /** @type {number} */ (footH), ANCHOR_CENTER);
  return {
    ...base,
    op: 'drawEffect',
    mode: part.mode,
    mirror: part.mode !== 0x10,        // effect mode 8/4 = DM_DrawImageMirror flips
    scale: part.scale,
    alpha255: part.p7,
    angle,
    transposed,
    boxW: Number.isInteger(footW) ? footW : null,   // blit footprint (post-transpose)
    boxH: Number.isInteger(footH) ? footH : null,
    left: placedLeft,                  // native placement: top-left or centred
    top: placedTop,
    // DM_DrawEffect size/offset args (0x72114-0x721a0): p4<<2, p5<<2,
    // p6<<1, p7; mode/scale split from p8 (mode | scale<<2).
    effectArgs: part.effectArgs,
    effectParams: { arg4: (/** @type {number} */ (part.param)) << 2, arg5: (/** @type {number} */ (part.p5)) << 2, arg6: (/** @type {number} */ (part.p6)) << 1, arg7: part.p7, p8: part.p8 },
  };
}

/**
 * Shared per-part command base (anchor point + centred box). Native
 * SP_drawSprite hardcodes anchor 0x12 on EVERY part path -> GM_CalcAnchor
 * centring: each part's top-left is its anchor point MINUS half its own
 * box. Wide scaling and the strict-binding fail-closed live here.
 * @param {SpritePart} part
 * @param {SpritePartLoopCtx} ctx
 * @param {number} partsCount
 * @returns {{base: Record<string, any>, boxWidth: number|null, boxHeight: number|null, partX: number, partY: number}}
 */
function buildSpritePartBase(part, ctx, partsCount) {
  // Image binding `images[b0 & 0x1F] + child*16` (Gbm child stride), the
  // container being the sticky one when the slot is null (0x72248/0x72258).
  const { container, childRecord } = resolvePartImage(ctx.images, part, ctx.sticky);
  if (ctx.bindings === 'strict' && !childRecord) {
    // Native keeps reading `container + child*16` past the container's real
    // children (Gbm stride, 0x72294) — a malformed binding is silent memory
    // garbage there. The port fails closed instead of emitting a command
    // that can never blit.
    throw new Error(`rop2 sprite: ${ctx.name} cell ${ctx.drawnCell} part ${partsCount}: `
      + `images[${part.image}]+child*${IMAGE_CHILD_STRIDE} (child ${part.child}) does not resolve `
      + `(container ${container ? 'present' : 'MISSING'})`);
  }
  const anchorWidth = partChildSize(childRecord, 'width', 'w');
  const anchorHeight = partChildSize(childRecord, 'height', 'h');
  const partX = ctx.originX + (/** @type {number} */ (part.x)); // native ANCHOR POINT (s8 dx)
  const partY = ctx.originY + (/** @type {number} */ (part.y)); // native ANCHOR POINT (s8 dy)
  const [boxWidth, boxHeight] = scaledPartBox(part, anchorWidth, anchorHeight);
  const [left, top] = anchorTopLeft(partX, partY, boxWidth, boxHeight);
  const base = {
    image: part.image,                   // slot index as RoP1 drawSpriteParts consumes it
    imageSlot: part.image,
    child: part.child,
    childByteOffset: (/** @type {number} */ (part.child)) * IMAGE_CHILD_STRIDE,
    container: container || null,
    width: anchorWidth,
    height: anchorHeight,
    x: partX,                            // ANCHOR POINT — consumers draw at left/top
    y: partY,                            // (narrow: centred; wide: §1.3 per-case)
    anchor: ANCHOR_CENTER,               // the 0x12 SP_drawSprite hardcodes (PART_ANCHOR)
    anchorWidth: Number.isInteger(boxWidth) ? boxWidth : null,   // box GM_CalcAnchor centres on
    anchorHeight: Number.isInteger(boxHeight) ? boxHeight : null,
    left,                                // x - anchorWidth>>1
    top,                                 // y - anchorHeight>>1
  };
  return { base, boxWidth, boxHeight, partX, partY };
}

/**
 * Append one part's draw command to the frame (sticky container update,
 * then wide/narrow dispatch onto the shared base).
 * @param {SpriteFrame} frame
 * @param {SpritePart} part
 * @param {SpritePartLoopCtx} ctx
 * @returns {void}
 */
function appendSpritePart(frame, part, ctx) {
  const entry = ctx.images ? ctx.images[/** @type {number} */ (part.image)] : null;
  if (entry) ctx.sticky = entry;             // sticky-null: `cmp r3,#0; movne r6,r3` (0x72254-0x72258)
  const { base, boxWidth, boxHeight, partX, partY } = buildSpritePartBase(part, ctx, frame.parts.length);
  if (part.wide) {
    frame.parts.push(buildWideSpritePart(base, part, partX, partY, boxWidth, boxHeight));
  } else {
    // Narrow 4B part: type (b0>>5)&3 selects the blit — 0x72228-0x72230 decode,
    // mirror mode select at 0x72274-0x72284 (`cmp #1 -> #8`, else `#4`) with
    // DM_DrawImageMirror bl (0x722f0); type 0 -> DM_DrawImage (bl 0x723bc),
    // whose flip word is 0x10 — the 0x12 anchor is PART_ANCHOR on the base.
    const { op, mode } = NARROW_OPS[/** @type {number} */ (part.type)];
    frame.parts.push({ ...base, op, mode, mirror: part.type !== 0 });
  }
}

/**
 * Draw origin after the DRAW_FLAGS extent bits shift it by half extents
 * (SP_drawSprite 0x72074-0x72358); no-op without computed extents.
 * @param {number} flags
 * @param {{extentX:number, extentY:number}|null} cellExtents
 * @param {number} x
 * @param {number} y
 * @returns {{originX:number, originY:number}}
 */
function spriteExtentOrigin(flags, cellExtents, x, y) {
  let originX = x;
  let originY = y;
  if (cellExtents) {
    if (flags & DRAW_FLAGS.EXTENT_Y_POS) originY += cellExtents.extentY >> 1;
    if (flags & DRAW_FLAGS.EXTENT_Y_NEG) originY -= cellExtents.extentY >> 1;
    if (flags & DRAW_FLAGS.EXTENT_X_POS) originX += cellExtents.extentX >> 1;
    if (flags & DRAW_FLAGS.EXTENT_X_NEG) originX -= cellExtents.extentX >> 1;
  }
  return { originX, originY };
}

/**
 * First-frame redirect (PORT policy for static repaints): an empty clamped
 * cell 0 surfaces the first real cell of the direction. Never fires on
 * the zeroed-word quirk target (`wordZero`), which native renders verbatim.
 * @param {SpriteRecord} record
 * @param {SpriteRuntimeTarget} runtime
 * @param {boolean} firstFrame
 * @param {number} action
 * @param {number} dir
 * @returns {{drawnCell:number, target:SpriteCell|null}}
 */
function resolveFirstFrameCell(record, runtime, firstFrame, action, dir) {
  let drawnCell = runtime.drawnCell;
  let target = runtime.target;
  if (firstFrame && !runtime.wordZero && drawnCell === 0 && !cellHasDrawables(target)) {
    const first = firstNonEmptyCell(record, action, dir);
    if (first > 0) {
      drawnCell = first;
      target = getCell(record, action, dir, drawnCell);
    }
  }
  return { drawnCell, target };
}

/**
 * Build the draw-command list for one (action, dir, cell) — the canvas
 * renderer's per-object per-tick work. Parts carry the native ANCHOR POINT
 * in `x`/`y` and the DRAW BOX top-left in `left`/`top` (per-part centring:
 * `applyAnchor(x, y, anchorWidth, anchorHeight, PART_ANCHOR)` — consumers
 * blit at left/top; wide parts anchor on the scaled destination box).
 * Out-of-range cells draw cell 0
 * (SP_drawSprite clamp); the returned `drawnCell` is what the native draw
 * function returns and the object motion state stores back.
 *
 * `extents` (optional): {extentX, extentY} u16 cell extents for the cell word
 * (runtime arrays at struct+804/+1204); only consulted when the caller flags
 * carry extent bits — room objects pass ROOM_DRAW_FLAGS (0x12) where they are
 * unused. The native extent VALUES come from SP_loadSprite range math and are
 * still untraced (spec §7.3); the port supplies them when parity demands.
 *
 * `firstFrame` (default true): first-frame selection (PORT policy for static
 * repaints, off the native byte path). When the clamped target is a parsed
 * cell 0 and that cell is empty (all cells drawable only from index > 0 —
 * `sao/SPR_AO_00` action 2, `s/SPR_EVT_05` action 0, 11 dirs in the corpus),
 * the frame shown is the FIRST REAL CELL, bounded by getMaxFrame exactly like
 * the draw-time clamp range test (0x72024-0x72058 compares against
 * SP_getMaxFrame 0x719b4): the native counter starts at 0 and the same walk
 * through the in-range cells surfaces exactly this frame, so an idle/static
 * first paint must not render the empty cell 0. Pass `firstFrame: false` for
 * raw native cell-0 behaviour. The selected index is reported as `drawnCell`,
 * so `stepSprite`/`advanceMotion` continue the animation from real content.
 * The redirect never fires on the zeroed-word quirk target (`wordZero`),
 * which native renders verbatim.
 *
 * `bindings` (default 'lenient'): with 'strict' a drawable part whose
 * `images[b0&0x1F] + child*16` child record cannot resolve THROWS (fail
 * closed) instead of emitting a never-blittable command.
 *
 * Frames report `skipped: true` (drawnCell null, no parts) for an
 * out-of-range action — Objects_drawObject returns before even calling the
 * draw there (0x6d7b4-0x6d7c0), so the caller must not touch the counter.
 * @param {SpriteRecord} record
 * @param {SpriteImages} images
 * @param {SpriteDrawOptions} [options]
 * @returns {SpriteFrame}
 */
export function drawSpriteCell(record, images, {
  action = 0, dir = 0, cell = 0, x = 0, y = 0,
  flags = ROOM_DRAW_FLAGS, extents = null, firstFrame = true, bindings = 'lenient',
} = {}) {
  const runtime = resolveRuntimeTarget(record, action, dir, cell);
  if (runtime.skipped === true) {
    // Objects_drawObject 0x6d7b4-0x6d7c0: return before the draw call.
    return {
      op: 'sprite', name: record.name, action, dir, drawnCell: null, wordZero: false,
      skipped: true, x, y, flags, parts: [], box: null,
    };
  }
  const { drawnCell, target } = resolveFirstFrameCell(record, runtime, firstFrame, action, dir);
  /** @type {SpriteFrame} */
  const frame = {
    op: 'sprite', name: record.name, action, dir, drawnCell, wordZero: runtime.wordZero,
    skipped: false, x, y, flags, parts: [], box: target ? target.box : null,
  };
  if (!target || target.partCount === 0) return frame;

  const cellExtents = extents ?? ((flags & (DRAW_FLAGS.EXTENT_Y_POS | DRAW_FLAGS.EXTENT_Y_NEG
    | DRAW_FLAGS.EXTENT_X_POS | DRAW_FLAGS.EXTENT_X_NEG)) ? computeCellExtents(record, images, action, dir, drawnCell) : null);
  const { originX, originY } = spriteExtentOrigin(flags, cellExtents, x, y);

  /** @type {SpritePartLoopCtx} */
  const loopCtx = { images, sticky: null, originX, originY, bindings, name: record.name, drawnCell };
  for (const part of target.parts) {
    if (part.skip) continue; // 0x7F: consumed 4 bytes, emits nothing
    appendSpritePart(frame, part, loopCtx);
  }
  return frame;
}

/**
 * One full render tick exactly like Objects_drawObject(kind, ...): draw the
 * current cell, store the returned cell back, then advance. Returns the frame
 * (command list) and mutates `state` — EXCEPT for an out-of-range action,
 * where native returns at 0x6d7b4-0x6d7c0 before the draw and the counter
 * store, so `state` is left untouched (frame.skipped === true).
 * `kind`: 'object' = room sprite (record+0x44 counter, advances every frame),
 * 'cursor' = overlay/cursor (desc+0x1A counter, advances only when
 * `gateOpen` — `(MainFrame counter & 1) === 0`, 0x6d97c-0x6d9a8).
 * `hold` regimes: 0 end-detect, 1 loader default (endless loop), 0xFF frozen.
 * @param {SpriteRecord} record
 * @param {SpriteMotionState} state
 * @param {SpriteImages} images
 * @param {{action?:number, dir?:number, x?:number, y?:number, flags?:number, kind?:string, animate?:boolean, gateOpen?:boolean, extents?:{extentX:number, extentY:number}|null, firstFrame?:boolean, bindings?:string}} [options]
 * @returns {SpriteFrame}
 */
export function stepSprite(record, state, images, {
  action = 0, dir = 0, x = 0, y = 0, flags = ROOM_DRAW_FLAGS,
  kind = 'object', animate = true, gateOpen = true, extents = null,
  firstFrame = true, bindings = 'lenient',
} = {}) {
  const frame = drawSpriteCell(record, images, {
    action, dir, cell: state.cell, x, y, flags, extents, firstFrame, bindings,
  });
  if (frame.skipped) return frame;
  advanceMotion(state, record, action, dir, /** @type {number} */ (frame.drawnCell), { kind, animate, gateOpen });
  return frame;
}

/* ------------------------------------------------------- room scene layers */

/** Map_drawMap per-frame layer order (see the file header for the sites).
 * `objects` = LinkedList def list: sno sprite instances (kind 3, drawn) merged
 * with door descs (kind 2, Objects_drawObject returns without drawing),
 * ascending s16 y. `overlays` = top list: sao overlays (kind 1), ascending
 * s16 y, half-rate gated advance. fgi/flashlight/cursor then screens. */
export const ROOM_DRAW_SEQUENCE = Object.freeze({
  layers: Object.freeze(['bgFill', 'bgi', 'objects', 'overlays', 'fgi', 'cursor', 'screenFx']),
  spriteKind: 3,
  doorKind: 2,
  overlayKind: 1,
});

/** LinkedList_sort key 0x5b194-0x5b1f0: node+2 (the placement's u16 y read
 * as s16) ASCENDING; addNodes inserts at the tail of equal keys, so equal-y
 * entries keep their load-order (wire) sequence. `keyOf` extracts the u16 y
 * (default: the entry's own `y`).
 * @template T
 * @param {T[]} entries
 * @param {(e: T) => number} [keyOf]
 * @returns {T[]} */
export function sortByNativeDrawOrder(entries, keyOf = /** @type {(e: any) => number} */ ((e) => e.y)) {
  return entries
    .map((entry, seq) => ({ entry, seq }))
    .sort((a, b) => (s16(keyOf(a.entry)) - s16(keyOf(b.entry))) || (a.seq - b.seq))
    .map((w) => w.entry);
}

/**
 * Native room draw order for one mf room (Objects_loadObject inserts sprites
 * then doors into the def list 0x6e1f0-0x6e244, overlays into the top list
 * 0x6e29c-0x6e2c4; Map_drawMap walks def 0x5f1f0 before top 0x5f4b8).
 * `sprites` = maps.json room.sprites (kind 3), `doors` = room.doors (kind 2,
 * emitted but NEVER drawn by Objects_drawObject 0x6d6e0-0x6d6ec),
 * `overlays` = room.objects.default ++ room.objects.top ++ room.objects.bottom
 * in THAT wire order (all three 5B lists feed the single kind-1 overlay
 * table, Objects_loadObject 0x6dd70 list-index loop).
 * Returns the ordered draw plan entries { layer, kind, entry }.
 * @param {{sprites?: any[], doors?: any[], overlays?: any[]}} plan
 * @returns {Array<{layer:string, kind:number, entry:any}>}
 */
export function nativeRoomDrawOrder({ sprites = [], doors = [], overlays = [] }) {
  const yOf = (/** @type {any} */ plan) => plan.entry.y;
  const objects = sortByNativeDrawOrder([
    ...sprites.map((entry) => ({ layer: 'objects', kind: ROOM_DRAW_SEQUENCE.spriteKind, entry })),
    ...doors.map((entry) => ({ layer: 'objects', kind: ROOM_DRAW_SEQUENCE.doorKind, entry })),
  ], yOf);
  const overlayList = sortByNativeDrawOrder(
    overlays.map((entry) => ({ layer: 'overlays', kind: ROOM_DRAW_SEQUENCE.overlayKind, entry })),
    yOf,
  );
  return [...objects, ...overlayList];
}

/**
 * Native room-object draw ORIGIN (the `x`/`y` arguments Map_drawMap passes to
 * Objects_drawObject): screenX = u16 world x + s8 mapState+0x22 +
 * (showX - cameraX), screenY = u16 world y + s8 mapState+0x23 +
 * (showY - cameraY), s16-wrapped at the call (0x5f190-0x5f198 computes
 * showX-camX / showY-camY from Map_getShowX/CameraX (ms+8 / ms+0x14);
 * 0x5f338-0x5f354 adds rec.x + mapState s8 bytes; overlays use the identical
 * formula at 0x5f664-0x5f688; Cursor_drawCursor 0x30ee8-0x30f78 likewise).
 * `view` carries showX/showY/camX/camY (see rop2MapView in ../viewport.js);
 * `mapStateOffset` is { x, y } s8 (usually 0,0).
 * @param {number} worldX
 * @param {number} worldY
 * @param {{showX:number, showY:number, camX:number, camY:number}} view
 * @param {{x:number, y:number}} [mapStateOffset]
 * @returns {{x:number, y:number}}
 */
export function roomObjectDrawOrigin(worldX, worldY, view, mapStateOffset = { x: 0, y: 0 }) {
  return {
    x: s16((worldX & 0xffff) + s8(mapStateOffset.x) + (s16(view.showX) - s16(view.camX))),
    y: s16((worldY & 0xffff) + s8(mapStateOffset.y) + (s16(view.showY) - s16(view.camY))),
  };
}
