// @ts-check
/** sprite parse-record — split module (see facade for the full native-source header). */
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
import { PART_SKIP_BYTE, EFFECT_MODE, s8, toHex, cellWordIndex, fail } from './shared.js';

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
