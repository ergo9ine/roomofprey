// @ts-check
/** sprite draw-cell — split module (see facade for the full native-source header). */
import { ANCHOR_CENTER, applyAnchor } from '../../../../../platform/primitives/anchors.js';
import { IMAGE_CHILD_STRIDE, DRAW_FLAGS, ROOM_DRAW_FLAGS, NARROW_OPS } from './shared.js';
import { getCell, cellHasDrawables, firstNonEmptyCell } from './parse-record.js';
import { resolveRuntimeTarget, advanceMotion, resolvePartImage } from './motion.js';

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
