// @ts-check
/** sprite motion — split module (see facade for the full native-source header). */
import { s8 } from './shared.js';
import { getMaxFrame, getCell } from './parse-record.js';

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
