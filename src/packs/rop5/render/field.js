/** RoP5 (회색도시) Field / Map View rendering and interaction (SLM engine).
 *
 * Settle the field format from binary ground:
 * - Container: `slm.png` holds index `0.bin` (fieldCount u32 + field IDs)
 *   and 198 scene-field blobs `1_<fieldId>.bin`.
 * - Loader: `cflSlm::CreateField(fieldId)` @0x10cc94,
 *   `cflSlm::SetSlmFieldData(fieldId, buf)` @0x193374.
 * - Element constructor: `cflSlmField::Construct` @0x19690d,
 *   `cflSlmContainer::ConstructElement` @0x196465 (`tbb` @0x196498).
 * - Field camera: `cflSlmField::Draw` @0x194788 sets zoom and position relative
 *   to `cflCameraCtrl` (@0x194588), bounds clamped within field bounds.
 * - Interaction / Hit-testing: `cflSlmEventable::CheckCollision` @0x193959
 *   (15 px tolerance on trigger bounding boxes).
 * - Clue & Cursor: `GameEvSpClue::DrawClue` @0x17fbf4 and
 *   `cGameInGameState::DrawCursorMot` @0x14f2f4.
 *
 * @module render/rop5/field
 */

import {
  describeRoP5Cut,
  describeRoP5Frame,
  paintRoP5Frame,
  rop5PixelBleedRect,
} from './sprite.js';
import {
  normalizeRoP5FieldFootprintSource,
  roP5FieldElementCullRect,
  roP5FieldRectVisibleInViewport,
} from './field-plan.js';
import { describeCflBlit as describeRoP5Blit, paintCflBlit as paintRoP5Blit } from '../../../platform/primitives/cfl-draw.js';
import { PackError } from '../../../platform/primitives/errors.js';
import { applyRoP5Patch } from '../core/patches/policy.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../core/sprite-anim.js';
import {
  ROP5_CAMERA_SPOT_RADIUS_BIG,
  ROP5_CAMERA_SPOT_RADIUS_NORMAL,
  rop5ProcObjEventDone,
} from '../core/field-state.js';

function fail(kind, message) {
  throw new PackError('ROP5_FIELD', `rop5-field/${kind}: ${message}`, { pack: 'rop5', kind });
}

export {
  normalizeRoP5FieldFootprintSource,
  resolveRoP5ImageFootprint,
  resolveRoP5SpriteFootprint,
  roP5FieldElementCullRect,
  roP5FieldRectVisibleInViewport,
} from './field-plan.js';

/** Standard design viewport dimensions (Ux == Phy). */
export const ROP5_VIEWPORT_W = 960;
export const ROP5_VIEWPORT_H = 640;
export const ROP5_FIELD_VIEW_W = ROP5_VIEWPORT_W;
export const ROP5_FIELD_VIEW_H = ROP5_VIEWPORT_H;

/** Hit-test tolerance in pixels (`cflSlmEventable::CheckCollision` @0x193986). */
export const ROP5_TRIGGER_TOLERANCE = 15;

/** Field layers are 512px mosaic tiles; a 1px overlap hides the integer
 *  camera/tile boundary (the reported `y=112px` sky/fence luminance seam). */
export const ROP5_FIELD_TILE_BLEED = 1;

/** Integer-snap + bleed a field layer/tile rect for seam-free tile joins. */
export function rop5FieldLayerRect(rect, bleed = ROP5_FIELD_TILE_BLEED) {
  return rop5PixelBleedRect(rect, bleed);
}

/** Clue icon FX fade ramp (`GameEvSpClue::UpdateState1` @0x17fb8a: `[0x2f] += 5`,
 * clamped at 0x32 = 50 @0x17fb9c; alpha arg to the icon FX @0x17fcbc). */
export const ROP5_CLUE_FADE_STEP = 5;
export const ROP5_CLUE_ALPHA_MAX = 50;

/** [p5-S04] P5-C05 the clue dim colour: `FillFullAlphaRect(gfx,0xff,0xff,0xff,
 *  alpha)` @0x17fc80-90 — WHITE, only in state 2 with reveal <= 4; alpha is the
 *  percent value (50 - 10*reveal). The old black full-screen dim was wrong. */
export const ROP5_CLUE_DIM_COLOR = 0xffffffff;

/** Per-slot icon stride inside the clue set (`DrawClue` @0x17fce6:
 *  `lsls r2,r6,#1; adds r2,#1` with r6 = the slot index (`adds r6,#1`
 *  @0x17fd7e) -> slot i draws image `2*i + 1`); the slot flags live at
 *  +0x25..+0x29 stride 1 (@0x17fd08 `adds r3,r4,r6; ldrb [r3,#0x25]`), so the
 *  row's `slots` field caps at 5 (a SET_25 row's image count is 10 -> 0..9). */
export const ROP5_CLUE_IMG_STRIDE = 2;
export const ROP5_CLUE_IMG_BASE = 1;
export const ROP5_CLUE_MAX_SLOTS = 5;

/**
 * The CLUE-LAYER icon art, resolved from the shipped bytes (retires
 * `rop5-play-clue-art-unpainted` as a DATA question: the icon set and slot
 * count are table columns, not runtime mysteries).
 *
 * `GameEvSpClue::AddClue(this, row, val)` @0x17fac0 reads SET_25 (stride 24,
 * `[xls+0x50]` @0x17fad2 = `ROP5_SET_FIELDS[25].field`):
 *  - u16@0 = the icon IMAGE set (sxth @0x17fade; -1 -> no drawable, silent);
 *  - u16@2 = the slot count (sxtb @0x17fae0; stored @0x2a by the layout ctor
 *    @0x17f9b8 `strb r5,[r4,#0x2a]` @0x17fa2a);
 *  - the drawable is `cGameImageSet`-loaded from the s16@0 value when absent
 *    (@0x17fa32 `cbnz r3` -> @0x17fa3c `bl #0x1815c8(set, 1)` -> `str [r4]`).
 * Each slot's icon at draw time is image `2*slot + 1` (@0x17fce6-ec:
 * `lsls r2,r6,#1; adds r2,#1`, r6 = the slot index, `adds r6,#1` @0x17fd7e),
 * alpha from the [0x2f] ramp (base draw @0x17fcbc) with the slot's [0x25]
 * byte gating the second (revealed) pass @0x17fd0a-10.
 *
 * @param {object} tables parsed xlsx tables
 * @param {number} row the SET_25 row the op's `a` operand selects
 * @returns {{setNo:number, slots:number}|null} null = out of range / -1 set
 */
export function roP5ClueIconArt(tables, row) {
  const sheet = tables?.sheets?.SET_25;
  if (!sheet || !Number.isInteger(row) || row < 0 || row >= sheet.count) return null;
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const setNo = dv.getInt16(row * sheet.stride, true);
  if (setNo < 0) return null;
  const slots = dv.getInt8(row * sheet.stride + 2);
  return { setNo, slots: slots > 0 ? slots : 0 };
}

/** One slot's icon image index (`2*slot + 1`, @0x17fce6-ec with the slot
 *  counter `adds r6,#1` @0x17fd7e). Out-of-range slots are the engine's
 *  silent no-draw (the loop bound is `[this+0x2a]`). */
export function roP5ClueSlotImage(slot) {
  if (!Number.isInteger(slot) || slot < 0) return null;
  return ROP5_CLUE_IMG_BASE + ROP5_CLUE_IMG_STRIDE * slot;
}

/**
 * The clue icon STRIP layout, from the slot constructor @0x17f9b8 (called by
 * `AddClue` @0x17faac with the row's slot count). `count` icons, pitch 135
 * (`ip = [this+0x1c] + 5`, and `[this+0x1c] = 0x82 = 130` @0x17f9c4/@0x17f9ce),
 * first centre `x0 = (logW>>1) - 70 - ((5*(count-1) + 130*count)>>1)`
 * (@0x17fa00-@0x17fa10), every centre on the bottom strip at
 * `y = logH - 65` (@0x17f9e0-@0x17f9ea: `(logH - 0x82) + (0x82>>1)`), drawn
 * with align 0x12 (h-centre + v-centre @0x17fcfa) — a fixed screen-space
 * strip, NOT a field-space object (stage `clue` @0x15166e).
 */
export function roP5ClueIconLayout(count, logW = ROP5_FIELD_VIEW_W, logH = ROP5_FIELD_VIEW_H) {
  const n = Math.max(0, Math.min(ROP5_CLUE_MAX_SLOTS, count | 0));
  if (n === 0) return [];
  const span = 5 * (n - 1) + 130 * n;
  const x0 = ((logW >> 1) - 70 - (span >> 1)) | 0;
  const y = (logH - 65) | 0;
  return Array.from({ length: n }, (_, i) => ({ cx: x0 + 135 * i, cy: y }));
}

/** Align bits the icon strip draws with (h-centre + v-centre @0x17fcfa `0x12`). */
export const ROP5_CLUE_ICON_ALIGN = 0x12;

/**
 * The bridge-shaped clue ENTRIES for one SET_25 row: one entry per slot at
 * the strip centre (`x = cx, y = cy` with the centre align — the blit then
 * draws the native icon centred there, exactly like the engine's align 0x12),
 * image `2*i+1` of the row's icon set, alpha from the ramp. `null` when the
 * row has no art (a -1 set or an out-of-range row -> the engine draws nothing;
 * the caller emits no clue ops).
 */
export function roP5ClueStripEntries(tables, row, opts = {}) {
  const art = roP5ClueIconArt(tables, row);
  if (!art) return null;
  const alpha = opts.alpha ?? ROP5_CLUE_ALPHA_MAX;
  const layout = roP5ClueIconLayout(art.slots, opts.logW, opts.logH);
  return layout.map((p, i) => ({
    id: i,
    x: p.cx,
    y: p.cy,
    screenSpace: true, // the strip draws outside the camera (@0x15166e)
    align: ROP5_CLUE_ICON_ALIGN,
    setNo: art.setNo,
    imgNo: roP5ClueSlotImage(i),
    alpha,
    active: true,
  }));
}

/**
 * [p5-S04] P5-C05 the clue dim `DrawClue` fills (`FillFullAlphaRect(gfx, 0xff,
 * 0xff, 0xff, alpha)` @0x17fc80-90) — WHITE, only in state 2 with the reveal
 * counter <= 4 (@0x17fc66-76), alpha = percent (50 - 10*reveal). The old black
 * full-screen dim was wrong (native draws NO dim outside state 2). A
 * `roP5FieldSceneView`-compatible rect op for the `clue` stage.
 */
export function roP5ClueStripDim(alpha = ROP5_CLUE_ALPHA_MAX, viewW = ROP5_FIELD_VIEW_W, viewH = ROP5_FIELD_VIEW_H) {
  return {
    stage: 'clue',
    kind: 'rect',
    el: {
      box: { x: 0, y: 0, w: viewW, h: viewH },
      color: ROP5_CLUE_DIM_COLOR,
      alpha: Math.max(0, Math.min(100, alpha | 0)) / 100,
    },
  };
}

/**
 * The clue strip icons as ready SCENE-COMPOSER fx ops (stage 'clue', the base
 * pass of DrawClue @0x17fce2-@0x17fd04: one icon per slot at the [0x2f]/0x32
 * alpha, image `2i+1`). No dim — the white state-2 dim is a separate op
 * (`roP5ClueDrawFx`). `null` = the row has no art (silent, @0x17fa32). Icons
 * blit their NATIVE size centred on the slot (align 0x12).
 */
export function roP5ClueStripFx(tables, row, opts = {}) {
  const entries = roP5ClueStripEntries(tables, row, opts);
  if (!entries) return null;
  return entries.map((e) => ({
    stage: 'clue',
    kind: 'blit',
    el: {
      setNo: e.setNo,
      imgNo: e.imgNo,
      box: { x: e.x, y: e.y, w: e.w ?? 64, h: e.h ?? 64 },
      align: e.align,
      fx: { flags: 0, scaleX: 100, scaleY: 100, rot: 0, alpha: e.alpha, plain: -1, transforms: [] },
    },
  }));
}

/**
 * [p5-S04] P5-C05 DrawClue @0x17fbf4 as scene-composer ops, in engine order:
 * the state-2 white dim first (@0x17fc90, reveal <= 4), then the per-slot base
 * icon (@0x17fce6, image `2i+1`, alpha 50 outside state 1) and the revealed
 * second pass (@0x17fd5c, image `2i`, alpha/scale from the [0x2f] ramp and the
 * @0x27dd1b LUT). `draw` is the record `session.drawClue()` publishes; null =
 * nothing to paint. A null icon set emits only the dim (DrawImg draws nothing).
 */
export function roP5ClueDrawFx(tables, draw, opts = {}) {
  if (!draw) return [];
  const W = opts.logW ?? ROP5_FIELD_VIEW_W;
  const H = opts.logH ?? ROP5_FIELD_VIEW_H;
  const ops = [];
  if (Number.isInteger(draw.dimAlpha)) ops.push(roP5ClueStripDim(draw.dimAlpha, W, H)); // @0x17fc90
  const art = roP5ClueIconArt(tables, draw.row);
  if (!art) return ops; // null set: DrawImg draws nothing
  const lay = roP5ClueIconLayout(draw.slots, W, H);
  const rev = new Map(draw.revealed.map((r) => [r.slot, r]));
  const blit = (img, p, alpha, scale) => ({
    stage: 'clue',
    kind: 'blit',
    el: {
      setNo: art.setNo,
      imgNo: img,
      box: { x: p.cx, y: p.cy, w: 64, h: 64 },
      align: ROP5_CLUE_ICON_ALIGN,
      // 0x100 = SetScale2D @0x1b1728 -> fx flag @0x1b1742 (scale != 100)
      fx: { flags: scale !== 100 ? 0x100 : 0, scaleX: scale, scaleY: scale, rot: 0, alpha, plain: -1, transforms: [] },
    },
  });
  for (const ic of draw.icons) {
    const p = lay[ic.slot];
    if (!p) continue;
    ops.push(blit(2 * ic.slot + 1, p, ic.alpha, 100)); // @0x17fce6-d04
    const r = rev.get(ic.slot);
    if (r) ops.push(blit(2 * ic.slot, p, r.alpha, r.scale)); // @0x17fd5c-7a
  }
  return ops;
}

/** Element type names corresponding to `tbb` @0x196498 cases 1..10. */
export const ROP5_SLM_TYPES = Object.freeze({
  1: 'ClipContainer',
  2: 'FuncPool',
  3: 'Image',
  4: 'Sprite',
  5: 'Trigger',
  6: 'Custom',
  7: 'Rect',
  8: 'SimpleImage',
  9: 'FuncTimer',
  10: 'FuncAnimation',
});

/** `cflSlmEventable::Construct` @0x196bee: event @+0x28, collision @+0x2c..+0x38. */
function decodeSlmEventableCommon(elem, view, off, u8) {
  if (off + 0x3c > u8.byteLength) return;
  elem.event = view.getInt32(off + 0x28, true); // [0x6c] @0x196c1c-1e
  elem.collision = Object.freeze([ // [0x70..0x7c] @0x196c20-2e: x/y inset, w/h shrink
    view.getInt32(off + 0x2c, true), view.getInt32(off + 0x30, true),
    view.getInt32(off + 0x34, true), view.getInt32(off + 0x38, true),
  ]);
}

/** `cflSlmSprite::Construct` @0x196b22-0x196bec (record 0x54): calls
 *  `cflSlmDrawable::Construct` @0x196a84, NOT the Eventable ctor, so no
 *  `collision` is set — +0x28..+0x38 are animation/scale fields and
 *  `CheckCollision` @0x193fe2 uses resolved sprite cut areas. */
function decodeSlmSpriteElem(elem, view, off, u8) {
  if (off + 0x28 <= u8.byteLength) {
    elem.setNo = view.getInt32(off + 0x20, true); // @0x196b2c-34
    elem.motion = view.getInt32(off + 0x24, true);
  }
  if (off + 0x48 <= u8.byteLength) elem.event = view.getInt32(off + 0x44, true); // [r4+0x6c] @0x196bae-b0
  if (off + 0x54 <= u8.byteLength) {
    elem.trigU44 = view.getUint16(off + 0x50, true) === 1; // [r4+0xc0] @0x196bb2-c0
    elem.door = view.getUint16(off + 0x52, true) === 1; // [r4+0xc1]/[r4+0xc2] @0x196bc4-d8
  }
}

/** `cflSlmTrigger::Construct` @0x196c32-0x196c68 (record 0x48). */
function decodeSlmTriggerElem(elem, view, off, u8) {
  decodeSlmEventableCommon(elem, view, off, u8);
  elem.trigger = true;
  if (off + 0x48 <= u8.byteLength) {
    elem.trigU44 = view.getUint16(off + 0x44, true) === 1; // @0x196c3c-4c
    elem.door = view.getUint16(off + 0x46, true) === 1; // @0x196c50-64
  }
}

/** `cflSlmImage::Construct` @0x196c6a-0x196cae (record 0x4c): Eventable
 *  fields, then image fields at +0x44.. (not the SimpleImage +0x20 offsets). */
function decodeSlmImageElem(elem, view, off, u8) {
  decodeSlmEventableCommon(elem, view, off, u8);
  if (off + 0x48 <= u8.byteLength) {
    elem.setNo = view.getInt16(off + 0x44, true); // @0x196c74-80
    elem.imgNo = view.getInt16(off + 0x46, true);
  }
  if (off + 0x4a <= u8.byteLength) elem.stretch = view.getUint16(off + 0x48, true); // @0x196c84-88
  if (off + 0x4c <= u8.byteLength) elem.p26 = view.getUint16(off + 0x4a, true); // @0x196c8c-a0
}

/** `cflSlmSimpleImage::Construct` @0x196aee-0x196b20: does NOT call the
 *  Eventable ctor. Negative (setNo|imgNo) skips the draw
 *  (`cflSlmSimpleImage::Draw` @0x195e4e -> DrawImage @0x195ce0). */
function decodeSlmSimpleImageElem(elem, view, off, u8) {
  if (off + 0x24 <= u8.byteLength) {
    elem.setNo = view.getInt16(off + 0x20, true);
    elem.imgNo = view.getInt16(off + 0x22, true);
  }
  if (off + 0x26 <= u8.byteLength) elem.stretch = view.getUint16(off + 0x24, true);
  if (off + 0x28 <= u8.byteLength) elem.p26 = view.getUint16(off + 0x26, true);
}

/** Rect (`type === 7`): the two colours at +0x20/+0x24. */
function decodeSlmRectElem(elem, view, off, u8) {
  if (off + 0x28 <= u8.byteLength) {
    elem.color1 = view.getUint32(off + 0x20, true);
    elem.color2 = view.getUint32(off + 0x24, true);
  }
}

const SLM_TYPE_DECODERS = Object.freeze({
  3: decodeSlmImageElem,
  4: decodeSlmSpriteElem,
  5: decodeSlmTriggerElem,
  7: decodeSlmRectElem,
  8: decodeSlmSimpleImageElem,
});

function decodeSlmElementExtras(elem, view, off, u8, type) {
  // [p5-S12] P5-C17: cflSlmElement::Construct copies word0 to [elem+0x10] (@0x196844-48); the type ctors
  // derive the touch gates from it (Eventable ctors read event/collision per their own layouts above).
  elem.word0 = elem.id; // NB: `id`/`eventId` above are this FLAG word, not the event id
  elem.action = (elem.id >>> 15) & 7; // [0x54] ubfx #15,#3 @0x196bfa
  elem.armed = (elem.id >>> 12) & 1; // [0x64] ubfx #12,#1 @0x196c10
  SLM_TYPE_DECODERS[type]?.(elem, view, off, u8);
}

/**
 * Parse an SLM field binary blob (`1_<fieldId>.bin`).
 *
 * @param {ArrayBuffer|Uint8Array} input
 * @returns {object} parsed field object
 */
export function parseRoP5Field(input) {
  if (!input) fail('short-blob', 'null or empty input');
  const u8 = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (u8.byteLength < 0x24) fail('short-header', `buffer length ${u8.byteLength} < 36`);

  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const tag = view.getUint32(0, true);
  const initialX = view.getInt16(4, true);
  const initialY = view.getInt16(6, true);
  const width = view.getUint16(8, true);
  const height = view.getUint16(10, true);
  const fieldId = view.getUint16(12, true);
  const flags = view.getUint16(14, true);
  const elementCount = view.getUint32(16, true);

  if (width === 0 || height === 0) {
    fail('zero-dimension', `invalid field dimensions ${width}x${height}`);
  }

  const offsetTableEnd = 0x24 + elementCount * 2;
  if (offsetTableEnd > u8.byteLength) {
    fail('short-offsets', `offset table exceeds blob size: want ${offsetTableEnd}, have ${u8.byteLength}`);
  }

  const elements = [];
  for (let i = 0; i < elementCount; i += 1) {
    const off = view.getUint16(0x24 + i * 2, true);
    if (off === 0xffff) continue;
    if (off + 16 > u8.byteLength) {
      fail('element-overrun', `element ${i} offset ${off} + 16 > ${u8.byteLength}`);
    }

    const elemId = view.getUint32(off, true);
    const x = view.getInt16(off + 4, true);
    const y = view.getInt16(off + 6, true);
    const w = view.getUint16(off + 8, true);
    const h = view.getUint16(off + 10, true);
    const type = view.getUint16(off + 12, true);
    const uid = view.getUint16(off + 14, true);

    const kind = type === 2 ? 'func' : type === 4 ? 'sprite' : type === 5 ? 'trigger' : type === 7 ? 'rect' : (type === 8 || type === 3) ? 'image' : 'unknown';
    const elem = {
      index: i,
      offset: off,
      id: elemId,
      eventId: elemId,
      x,
      y,
      w,
      h,
      type,
      kind,
      typeName: ROP5_SLM_TYPES[type] ?? `Unknown_${type}`,
      uid,
    };

    decodeSlmElementExtras(elem, view, off, u8, type);

    elements.push(elem);
  }

  return Object.freeze({
    tag,
    fieldId,
    initialX,
    initialY,
    width,
    height,
    flags,
    elementCount,
    elements: Object.freeze(elements),
  });
}

/**
 * Create and initialize a field camera.
 */
export function createRoP5FieldCamera(opts = {}, yArg = 0, extraOpts = {}) {
  let x = 0;
  let y = 0;
  let viewW = ROP5_VIEWPORT_W;
  let viewH = ROP5_VIEWPORT_H;
  let zoom = 1;
  let fieldW = null;
  let fieldH = null;

  if (typeof opts === 'number') {
    x = opts;
    y = typeof yArg === 'number' ? yArg : 0;
    viewW = extraOpts.viewW ?? ROP5_VIEWPORT_W;
    viewH = extraOpts.viewH ?? ROP5_VIEWPORT_H;
    zoom = extraOpts.zoom ?? 1;
    fieldW = extraOpts.fieldW;
    fieldH = extraOpts.fieldH;
  } else if (opts && typeof opts === 'object') {
    x = opts.x ?? 0;
    y = opts.y ?? 0;
    viewW = opts.viewW ?? ROP5_VIEWPORT_W;
    viewH = opts.viewH ?? ROP5_VIEWPORT_H;
    zoom = opts.zoom ?? 1;
    fieldW = opts.fieldW;
    fieldH = opts.fieldH;
  }

  let zoomPct = Math.round((Number.isFinite(zoom) && zoom > 0 ? zoom : 1) * 100);
  if (Number.isFinite(opts?.zoomPct)) zoomPct = opts.zoomPct;
  if (Number.isFinite(extraOpts?.zoomPct)) zoomPct = extraOpts.zoomPct;
  const cam = {
    viewW,
    viewH,
    x,
    y,
    offsetX: 0,
    offsetY: 0,
    zoom: zoomPct / 100,
    zoomPct,
    zoomTarget: null,
    zoomStep: 0,
  };
  if (fieldW != null && fieldH != null) {
    clampRoP5FieldCamera(cam, fieldW, fieldH);
  }
  return cam;
}

/**
 * Clamp camera coordinates within the valid field bounds.
 */
export function clampRoP5FieldCamera(cam, fieldW, fieldH) {
  const vW = cam.viewW ?? ROP5_VIEWPORT_W;
  const vH = cam.viewH ?? ROP5_VIEWPORT_H;
  const maxX = Math.max(0, fieldW - vW);
  const maxY = Math.max(0, fieldH - vH);
  cam.x = Math.max(0, Math.min(maxX, cam.x));
  cam.y = Math.max(0, Math.min(maxY, cam.y));
  return cam;
}

/**
 * Move camera by delta (dx, dy), clamped to field boundaries.
 */
export function moveRoP5FieldCamera(cam, dx, dy, fieldW, fieldH) {
  cam.x += dx;
  cam.y += dy;
  if (fieldW != null && fieldH != null) {
    clampRoP5FieldCamera(cam, fieldW, fieldH);
  }
  return cam;
}

/**
 * Build the ordered drawing plan for a field viewport.
 *
 * @param {object} field parsed field
 * @param {object} camera camera state
 * @param {number|object} [arg3] viewW or opts
 * @param {number} [arg4] viewH
 * @param {object} [arg5] opts if arg3 was viewW
 * @returns {object} plan
 */
function fieldCameraZoomPct(camera) {
  if (Number.isFinite(camera?.zoomPct)) return camera.zoomPct;
  return Number.isFinite(camera?.zoom) ? camera.zoom * 100 : 100;
}

/** Screen origin for one element; at zero zoom native GetPosition collapses it to the centre. */
function fieldElemScreenPos(elem, camX, camY, viewW, viewH, collapsed) {
  if (collapsed) return { vx: Math.round(viewW / 2), vy: Math.round(viewH / 2) };
  return { vx: Math.round(elem.x - camX), vy: Math.round(elem.y - camY) };
}

/** Draw op for one field element, or null for the engine's negative-art skip. */
function fieldElementOp(elem, vx, vy) {
  if (elem.setNo < 0 || (elem.imgNo ?? elem.motion ?? 0) < 0) return null;
  if (elem.type === 4 && elem.setNo != null) {
    return {
      kind: 'sprite',
      elemIndex: elem.index,
      setNo: elem.setNo,
      dataIdx: elem.motion ?? 0,
      cutIdx: 0,
      x: vx,
      y: vy,
      w: elem.w,
      h: elem.h,
    };
  }
  if ((elem.type === 8 || elem.type === 3) && elem.setNo != null) {
    return {
      kind: 'image',
      elemIndex: elem.index,
      setNo: elem.setNo,
      imgNo: elem.imgNo ?? 0,
      box: { x: vx, y: vy, w: elem.w, h: elem.h },
    };
  }
  if (elem.type === 7 && elem.color1 != null) {
    return {
      kind: 'rect',
      elemIndex: elem.index,
      color: elem.color1,
      box: { x: vx, y: vy, w: elem.w, h: elem.h },
    };
  }
  if (elem.type === 5) {
    return {
      kind: 'trigger',
      elemIndex: elem.index,
      eventId: elem.eventId ?? elem.id,
      box: { x: vx, y: vy, w: elem.w, h: elem.h },
      screenX: vx,
      screenY: vy,
      w: elem.w,
      h: elem.h,
    };
  }
  return null;
}

function fieldClueOps(clues, camX, camY) {
  if (!clues || !Array.isArray(clues)) return [];
  return clues.map((clue) => {
    // Screen-space strip entries draw outside the camera (@0x15166e).
    const cx = clue.screenSpace === true ? clue.x : clue.x - camX;
    const cy = clue.screenSpace === true ? clue.y : clue.y - camY;
    return {
      kind: 'clue',
      id: clue.id,
      box: { x: cx, y: cy, w: clue.w ?? 64, h: clue.h ?? 64 },
      active: clue.active ?? true,
      setNo: clue.setNo,
      imgNo: clue.imgNo,
      sprite: clue.sprite,
      align: clue.align ?? 0,
      alpha: clue.alpha ?? ROP5_CLUE_ALPHA_MAX,
    };
  });
}

export function planRoP5Field(field, camera, arg3 = {}, arg4 = undefined, arg5 = {}) {
  if (!field) fail('null-field', 'field is required');
  if (!camera) fail('null-camera', 'camera is required');

  let viewW = camera.viewW ?? ROP5_VIEWPORT_W;
  let viewH = camera.viewH ?? ROP5_VIEWPORT_H;
  let opts = {};

  if (typeof arg3 === 'number' && typeof arg4 === 'number') {
    viewW = arg3;
    viewH = arg4;
    opts = arg5 ?? {};
  } else if (arg3 && typeof arg3 === 'object') {
    opts = arg3;
  }

  const camX = camera.x + (camera.offsetX ?? 0);
  const camY = camera.y + (camera.offsetY ?? 0);
  const ops = [];
  const plannedElements = [];

  // Issue #07: cull by painted footprint, not the 64x64 placement box.
  // Art resolvers arrive via opts.assets / opts.spriteSet+imageSize (the
  // painter-assets shape); without them the record box is the fallback.
  const footprintSource = normalizeRoP5FieldFootprintSource(opts);
  const footprintCache = footprintSource ? new Map() : null;
  const collapsed = fieldCameraZoomPct(camera) === 0;
  const cullZoomPct = collapsed ? 100 : fieldCameraZoomPct(camera);
  for (const elem of field.elements) {
    const { vx, vy } = fieldElemScreenPos(elem, camX, camY, viewW, viewH, collapsed);
    const shake = fieldObjectShakeOffset(elem);
    // A visible placement needs no art lookup. Only ask for the painted
    // bounds when the record alone would discard the element.
    const x = vx + shake.dx;
    const y = vy + shake.dy;
    const rect = roP5FieldElementCullRect(elem, x, y);
    if (!roP5FieldRectVisibleInViewport(rect, viewW, viewH, cullZoomPct)) {
      if (!footprintSource) continue;
      const painted = roP5FieldElementCullRect(elem, x, y, footprintSource, footprintCache);
      if (!roP5FieldRectVisibleInViewport(painted, viewW, viewH, cullZoomPct)) continue;
    }
    plannedElements.push({ ...elem, screenX: vx, screenY: vy });
    const op = fieldElementOp(elem, vx, vy);
    if (op) ops.push(op);
  }

  ops.push(...fieldClueOps(opts.clues, camX, camY));

  // Cursor overlay (cGameInGameState::DrawCursorMot @0x14f2f4)
  if (opts.cursor && opts.cursor.visible !== false) {
    ops.push({
      kind: 'cursor',
      x: opts.cursor.x ?? 0,
      y: opts.cursor.y ?? 0,
      sprite: opts.cursor.sprite,
    });
  }

  return {
    ops,
    elements: plannedElements,
    viewW,
    viewH,
    camX,
    camY,
    fieldW: field.width,
    fieldH: field.height,
  };
}

function applyFrameAlpha(framePlan, alphaPct) {
  if (alphaPct == null || alphaPct >= 100 || !framePlan?.parts) return framePlan;
  const pct = Math.max(0, Math.min(100, alphaPct));
  return {
    ...framePlan,
    parts: framePlan.parts.map((p) => ({
      ...p,
      fx: { ...p.fx, alpha: Math.round((p.fx.alpha * pct) / 100) },
    })),
  };
}

function paintSpriteRecord(ctx, assets, { setNo, dataIdx, cutIdx = 0, x, y, alpha = 100 }) {
  if (alpha <= 0) return 0;
  const parsed = assets?.spriteSet?.(setNo);
  if (!parsed) return 0;
  const data = parsed.spriteDatas?.[dataIdx] ?? parsed.datas?.[dataIdx];
  if (!data || !data.cuts?.[cutIdx]) return 0; // engine silent skip @0x192aac
  const cut = data.cuts[cutIdx];
  const cutPlan = describeRoP5Cut(parsed, { x, y }, cut, { set: setNo, dataUnknown1: data.unknown1 });
  if (!cutPlan || cutPlan.frameIdx < 0) return 0;
  const images = new Map();
  const frame = parsed.frames[cutPlan.frameIdx];
  for (const part of frame?.parts ?? []) {
    if (!images.has(part.image)) {
      const sz = assets.imageSize?.(setNo, part.image);
      images.set(part.image, sz ?? { w: 0, h: 0 });
    }
  }
  const framePlan = describeRoP5Frame(parsed, cutPlan.frameIdx, {
    mode: 'fx',
    set: setNo,
    fx: cutPlan.fx,
    flipXbit: cutPlan.flipXbit,
    images,
    pt: cutPlan.origin,
  });
  if (!framePlan) return 0;
  return paintRoP5Frame(ctx, applyFrameAlpha(framePlan, alpha), {
    image: (i) => assets.spriteImage?.(setNo, i),
  });
}

/**
 * Paint a field plan onto a 2D rendering context.
 * Pure: the CURRENT cut/frame is resolved from the published anim state; the
 * frame driver ticks anims outside (K-scene §3 marker contract).
 * @returns parts/rects drawn (painted count).
 */
function paintFieldClueOp(ctx, op, assets, opts) {
  if (op.active === false) return 0;
  if (op.setNo != null && op.imgNo != null) {
    const img = assets?.imageAt?.(op.setNo, op.imgNo);
    if (img?.drawable) {
      const blitPlan = describeRoP5Blit({
        imgW: img.w,
        imgH: img.h,
        sx: 0,
        sy: 0,
        sw: img.w,
        sh: img.h,
        dx: op.box.x,
        dy: op.box.y,
        align: op.align ?? 0,
        fx: { flags: 0, scaleX: 100, scaleY: 100, rot: 0, alpha: op.alpha ?? ROP5_CLUE_ALPHA_MAX, plain: -1, transforms: [] },
      });
      return paintRoP5Blit(ctx, blitPlan, img.drawable);
    }
  }
  if (op.sprite && op.sprite.setNo != null) {
    return paintSpriteRecord(ctx, assets, {
      setNo: op.sprite.setNo,
      dataIdx: op.sprite.dataIdx ?? 0,
      cutIdx: op.sprite.cutIdx ?? 0,
      x: op.box.x,
      y: op.box.y,
    });
  }
  if (opts.debugClues) {
    ctx.save();
    ctx.globalAlpha = (op.alpha ?? ROP5_CLUE_ALPHA_MAX) / 100;
    ctx.strokeStyle = '#ffe400';
    ctx.lineWidth = 2;
    ctx.strokeRect(op.box.x, op.box.y, op.box.w, op.box.h);
    ctx.restore();
    return 1;
  }
  return 0;
}

function fieldImageBox(box, img) {
  if (img.w >= 256 && img.h >= 256) {
    return rop5FieldLayerRect({ x: box.x, y: box.y, w: img.w, h: img.h });
  }
  return { x: Math.round(box.x), y: Math.round(box.y), w: img.w, h: img.h };
}

const FIELD_SPOTLIGHT_KINDS = new Set(['camera-spotlight', 'spotlight', 'camera-focus', 'cameraFocus']);

function paintFieldHighlightOp(ctx, op, assets) {
  if (op.kind === 'cursor') return paintRoP5Cursor(ctx, op, assets);
  if (FIELD_SPOTLIGHT_KINDS.has(op.kind)) return paintRoP5CameraSpotlight(ctx, op);
  if (op.kind === 'observe-hotspot') return paintRoP5ObserveHotspot(ctx, op, assets);
  if (op.kind === 'tutorial-icon') return paintRoP5TutorialIcon(ctx, op, assets);
  return null;
}

function paintFieldPrimaryOp(ctx, op, assets, opts) {
  const highlightPainted = paintFieldHighlightOp(ctx, op, assets);
  if (highlightPainted !== null) return highlightPainted;
  switch (op.kind) {
    case 'trigger': {
      if (!opts.debugTriggers) return 0;
      ctx.save();
      ctx.strokeStyle = '#00ff00';
      ctx.lineWidth = 1;
      const b = op.box ?? op;
      ctx.strokeRect(b.x ?? op.screenX ?? 0, b.y ?? op.screenY ?? 0, b.w ?? op.w ?? 0, b.h ?? op.h ?? 0);
      ctx.restore();
      return 1;
    }
    case 'sprite':
      return paintSpriteRecord(ctx, assets, { setNo: op.setNo, dataIdx: op.dataIdx, cutIdx: op.cutIdx ?? 0, x: op.x, y: op.y, alpha: op.alpha ?? 100 });
    case 'image': {
      const img = assets?.imageAt?.(op.setNo, op.imgNo);
      if (!img?.drawable) return 0;
      const box = fieldImageBox(op.box, img);
      const blitPlan = describeRoP5Blit({
        imgW: box.w, imgH: box.h, sx: 0, sy: 0, sw: img.w, sh: img.h,
        dx: box.x, dy: box.y, fx: op.fx ?? null,
      });
      return paintRoP5Blit(ctx, blitPlan, img.drawable);
    }
    case 'rect': {
      const r = (op.color >>> 16) & 0xff;
      const g = (op.color >>> 8) & 0xff;
      const b = op.color & 0xff;
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(op.box.x, op.box.y, op.box.w, op.box.h);
      return 1;
    }
    case 'clue':
      return paintFieldClueOp(ctx, op, assets, opts);
    default:
      return 0;
  }
}

export function paintRoP5Field(ctx, plan, assets, opts = {}) {
  let painted = 0;
  for (const op of plan?.ops ?? []) painted += paintFieldPrimaryOp(ctx, op, assets, opts);
  return painted;
}

/**
 * Hit-test a touch point against the field triggers.
 *
 * Can be called as:
 * - `hitTestRoP5Field(field, camera, touchX, touchY)`
 * - `hitTestRoP5Field(field, touchX, touchY, camera)`
 * Matches `cflSlmEventable::CheckCollision` @0x193959 with 15 px tolerance.
 */
function parseHitTestArgs(arg2, arg3, arg4, arg5) {
  if (typeof arg2 === 'number' && typeof arg3 === 'number') {
    const cam = (arg4 && ('x' in arg4 || 'y' in arg4)) ? arg4 : { x: 0, y: 0 };
    const opts = (arg5 && typeof arg5 === 'object') ? arg5 : (arg4 && !('x' in arg4 || 'y' in arg4) ? arg4 : {});
    return { touchX: arg2, touchY: arg3, cam, opts };
  }
  return { cam: arg2 ?? { x: 0, y: 0 }, touchX: arg3 ?? 0, touchY: arg4 ?? 0, opts: arg5 ?? {} };
}

function decodeRoP5AreaRect(rawArea) {
  if (!rawArea) return null;
  if (Number.isFinite(rawArea.dx) && Number.isFinite(rawArea.dy)) {
    return { dx: rawArea.dx, dy: rawArea.dy, w: rawArea.w ?? 0, h: rawArea.h ?? 0 };
  }
  const raw = rawArea.raw;
  if (!raw || raw.length < 8) return null;
  const s16 = (lo, hi) => {
    const v = lo | (hi << 8);
    return v >= 0x8000 ? v - 0x10000 : v;
  };
  return {
    dx: s16(raw[0], raw[1]),
    dy: s16(raw[2], raw[3]),
    w: s16(raw[4], raw[5]),
    h: s16(raw[6], raw[7]),
  };
}

function lookupSpriteSet(spriteSet, setNo) {
  if (setNo == null || setNo < 0 || !spriteSet) return null;
  if (typeof spriteSet === 'function') return spriteSet(setNo) ?? null;
  if (typeof spriteSet.get === 'function') return spriteSet.get(setNo) ?? null;
  return spriteSet[setNo] ?? null;
}

function lookupCutForElem(parsed, elem) {
  const dataIdx = elem.motion ?? elem.dataIdx ?? 0;
  const data = parsed.spriteDatas?.[dataIdx] ?? parsed.datas?.[dataIdx];
  return data?.cuts?.[elem.cutIdx ?? 0] ?? data?.cuts?.[0] ?? null;
}

function resolveCutAreaSlots(parsed, cut) {
  const slots = [cut.unknown9, cut.unknown10, cut.unknown11];
  const rects = [];
  for (let i = 0; i < slots.length; i += 1) {
    const idx = slots[i];
    if (!Number.isInteger(idx) || idx < 0 || idx === 0xff || idx >= parsed.areas.length) continue;
    const rect = decodeRoP5AreaRect(parsed.areas[idx]);
    if (rect) rects.push(rect);
  }
  return rects;
}

/** Resolve active collision area rects for a `type === 4` SLM sprite (`GetAreaData` @0x192afc). */
export function resolveRoP5SpriteAreas(elem, spriteSet) {
  if (Array.isArray(elem?.areas) && elem.areas.length > 0) {
    return elem.areas.map(decodeRoP5AreaRect).filter(Boolean);
  }
  const parsed = lookupSpriteSet(spriteSet, elem?.setNo);
  if (!parsed || !Array.isArray(parsed.areas) || parsed.areas.length === 0) return [];
  const cut = lookupCutForElem(parsed, elem);
  return cut ? resolveCutAreaSlots(parsed, cut) : [];
}

function hitRoP5SpriteAreas({ tx, ty, ox, oy, zoom, areas, axisTest }) {
  const z = (Number.isFinite(zoom) && zoom > 0 ? zoom : 100) / 100;
  for (let i = 0; i < areas.length; i += 1) {
    const a = areas[i];
    const rx = ox + Math.trunc(a.dx * z);
    const ry = oy + Math.trunc(a.dy * z);
    const rw = Math.trunc(a.w * z);
    const rh = Math.trunc(a.h * z);
    if (rw <= 0 || rh <= 0) continue;
    if (axisTest(tx, rx, rw) && axisTest(ty, ry, rh)) return true;
  }
  return false;
}

function hitFieldTriggerElem(elem, fieldX, fieldY) {
  if (elem.active === false) return false;
  const x0 = elem.x - ROP5_TRIGGER_TOLERANCE;
  const x1 = elem.x + elem.w + ROP5_TRIGGER_TOLERANCE;
  const y0 = elem.y - ROP5_TRIGGER_TOLERANCE;
  const y1 = elem.y + elem.h + ROP5_TRIGGER_TOLERANCE;
  return fieldX >= x0 && fieldX < x1 && fieldY >= y0 && fieldY < y1;
}

function hitFieldSpriteElem(elem, fieldX, fieldY, spriteSet) {
  if (elem.active === false || elem.visible === false) return false;
  if ((elem.action ?? 1) !== 1 || (elem.armed ?? 1) !== 1) return false;
  if (Number.isInteger(elem.event) && elem.event < 0) return false;
  const areas = resolveRoP5SpriteAreas(elem, spriteSet);
  if (areas.length > 0) {
    return hitRoP5SpriteAreas({
      tx: fieldX,
      ty: fieldY,
      ox: elem.x,
      oy: elem.y,
      zoom: elem.zoom ?? 100,
      areas,
      axisTest: (t, r0, len) => t >= r0 - ROP5_TRIGGER_TOLERANCE && t < r0 + len + ROP5_TRIGGER_TOLERANCE,
    });
  }
  if (elem.touchable === true && elem.w > 0 && elem.h > 0) {
    return hitFieldTriggerElem(elem, fieldX, fieldY);
  }
  return false;
}

export function hitTestRoP5Field(field, arg2, arg3, arg4, arg5) {
  if (!field) return null;
  const { cam, touchX, touchY, opts } = parseHitTestArgs(arg2, arg3, arg4, arg5);
  const camX = (cam.x ?? 0) + (cam.offsetX ?? 0);
  const camY = (cam.y ?? 0) + (cam.offsetY ?? 0);
  const fieldX = touchX + camX;
  const fieldY = touchY + camY;

  for (const elem of field.elements ?? []) {
    if (elem.type === 5 || elem.kind === 'trigger') {
      if (hitFieldTriggerElem(elem, fieldX, fieldY)) return elem;
    } else if (elem.type === 4 || elem.kind === 'sprite') {
      if (hitFieldSpriteElem(elem, fieldX, fieldY, opts?.spriteSet)) return elem;
    }
  }
  return null;
}

/** [p5-S12] cflSlmEventable::CheckCollision's per-axis test (x @0x193984-ae, y @0x1939b0-da): the ±15 px band
 *  (A = t-15, B = t+15) against [r0, r0+len], with ROP5-B06 inclusive bounds for small targets. */
export function rop5TouchAxisHit(t, r0, len, policy = null) {
  const a = t - ROP5_TRIGGER_TOLERANCE;
  const b = t + ROP5_TRIGGER_TOLERANCE;
  const r1 = r0 + len;
  const strictHit = (r0 < a && a < r1) || (r0 < b && b < r1) || (r0 > a && b > r1);
  if (strictHit) return true;
  if (len > 0 && a <= r1 && b >= r0 && applyRoP5Patch(policy, 'ROP5-B06', 'field.touchAxisHit', { t, r0, len })) {
    return true;
  }
  return false;
}

function matchTouchTarget(o, x, y, cam, opts) {
  const { spriteSet, patchPolicy } = opts;
  if (o.type === 4) {
    const areas = resolveRoP5SpriteAreas(o, spriteSet);
    if (areas.length === 0) return false;
    return hitRoP5SpriteAreas({
      tx: x,
      ty: y,
      ox: o.x - cam.x,
      oy: o.y - cam.y,
      zoom: o.zoom ?? 100,
      areas,
      axisTest: (t, r0, len) => rop5TouchAxisHit(t, r0, len, patchPolicy),
    });
  }
  const c = o.collision ?? [0, 0, 0, 0];
  const rx = o.x - cam.x + c[0];
  const ry = o.y - cam.y + c[1];
  return rop5TouchAxisHit(x, rx, o.w - c[2], patchPolicy) && rop5TouchAxisHit(y, ry, o.h - c[3], patchPolicy);
}

function isFieldObjectTouchable(o, objShow) {
  if (o.type !== 5 && o.type !== 3 && o.type !== 4) return false;
  if (o.action !== 1 || o.armed !== 1) return false; // @0x19395c-66 / @0x193968-6c / @0x193ff6-194002
  if (o.visible === false) return false;
  if (typeof objShow === 'function' && objShow(o.uid) !== 1) return false; // @0x194322-2a
  return Number.isInteger(o.event) && o.event >= 0; // @0x19435c blt -> next element
}

/** [p5-S12] P5-C17: the slm field tap target — cflSlmField::ProcessCollision @0x194c2c -> cflSlmContainer::CheckCollision
 *  @0x1942d0 (action 1, forward scan, first hit with event >= 0 wins; a negative event keeps scanning @0x19435c) ->
 *  cflSlmEventable::CheckCollision @0x193958 and cflSlmSprite::CheckCollision @0x193fe2 (`type === 4` per-cut art boxes).
 *  `objShow(uid)` = GameSwitch::GetSwitchObjShow (@0x194322). Coordinates are plan screen space. null = no hit. */
export function rop5FieldTouchTarget(view, x, y, {
  phase = 0, objShow = null, spriteSet = null, patchPolicy = null,
} = {}) {
  if (!view || !Array.isArray(view.objects) || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  const shake = roP5FieldShakeOffsets(view, phase);
  const cam = view.camera ?? {};
  const camPos = {
    x: (cam.x ?? 0) + shake.x + (cam.offsetX ?? 0),
    y: (cam.y ?? 0) + shake.y + (cam.offsetY ?? 0),
  };
  const opts = { spriteSet: spriteSet ?? view.spriteSet ?? null, patchPolicy };
  for (const o of view.objects) {
    if (!isFieldObjectTouchable(o, objShow)) continue;
    if (!matchTouchTarget(o, x, y, camPos, opts)) continue;
    return Object.freeze({ index: o.index, uid: o.uid, type: o.type, event: o.event, trigU44: o.trigU44 === true, door: o.door === true });
  }
  return null;
}

// ---------------------------------------------------------------------------
// op127-129 "field object" ops — settled P5-Z from the SetThreadFunc case
// bodies and the shared per-frame poll branchlet @0x110344
// (`cGameScript::SetThreadFunc` @0x1108c8; ops 127/128/129 all poll through
// @0x11034a `bl #0x10d35a` and finish when it returns 1):
// ---------------------------------------------------------------------------

/**
 * op127 case @0x1131e6: only armed while the item cursor is active
 * (`IsItemCursorState` @0x14f1cc); compares each of the four u16@8..0xe
 * operands (var-selectable via flag @5 bit0) against the held item
 * s16[event+0x4c] (@0x11323e); any match -> the op does nothing; with no
 * match it tail-fires `cGameManager::FireScript(10)` (@0x11325c-@0x113264).
 * @param {number[]|null} operands four held-item ids (from cmd+8..0xe)
 * @param {number} heldItem s16[event+0x4c] (-1 = nothing held)
 * @param {boolean} itemCursorActive result of IsItemCursorState
 * @returns {{fireScript: number|null}} script id 10 when the engine fires it
 */
export function roP5Op127ItemCursor(operands, heldItem, itemCursorActive) {
  if (!itemCursorActive) return { fireScript: null };
  for (const op of operands ?? []) {
    if ((op | 0) === (heldItem | 0)) return { fireScript: null };
  }
  return { fireScript: 10 };
}

/**
 * op128 case @0x113268: `var[s8@8] = s8[gameStateBase + 0x1b0]`
 * (@0x113288 `add r0,#0x2c000` / @0x11328c `ldrsb r3,[r0,#0x1b0]` /
 * @0x113292-4 two-word store into the selected var array) — reads the FIGHT
 * damage counter byte (the accumulator `AddFightValue` @0x1409e8 clamps to
 * 0..10; see minigame.js `addRoP5FightValue`). Interpreter-side read
 * (P5-W); modelled as a pure extractor for the census tests.
 */
export function roP5Op128ReadDamage(counterByte) {
  const v = counterByte >= 0x80 ? counterByte - 0x100 : counterByte;
  return v;
}

/**
 * [p5-S03] P5-C20 correction: case @0x11329a is op228, not op129 (the old
 * `roP5Op129Timer` name and its `|a0-1| != 0` bool were both wrong). The
 * dispatch computes `bool = (u16@8 == 1)` via `sub r1,#1; rsbs r4,r1,#0;
 * adc r4,r4,r1` (@0x1132cc-0x1132d8: r4 ends as the rsbs carry, 1 iff
 * a0-1 == 0), `ms = s16(u16@0xa) * 1000` (`smulbb` @0x1132de), id = u32@0xc,
 * then `StartTimer(bool, ms, id)` @0x1501b4 — the countdown `DrawTimer(1)`
 * @0x1511cc paints (K-scene §1.1 step 10). The live lane lives in the VM
 * session (`vmTimerState`); this pure decode mirrors its case for tests.
 */
export function roP5Op228Timer(a0, a1, a2) {
  const s16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;
  return { show: (a0 & 0xffff) === 1, ms: s16(a1) * 1000, id: a2 | 0 };
}

// ---------------------------------------------------------------------------
// [p5-S03] P5-C20: DrawTimer readout art + digit plan (`DrawTimer` @0x1511cc,
// `DrawTimerNumber` @0x1504b4). SET_40 row-0 slots (byte-verified against
// the shipped sheet): motion sprite set s16@+0x94 = 11, motion action
// s8@+0x96 = 0, digit image set s16@+0xf4 = 656 (big variant s16@+0xf8 =
// 658), colon image s16@+0xfe = 1, digit strip image s16@+0x102 = 0.
// ---------------------------------------------------------------------------

/** Shipped SET_40 timer defaults (see header; live sheet wins when present). */
export const ROP5_TIMER_ART_DEFAULTS = Object.freeze({
  motionSet: 11, // s16@+0x94 (SetTimerMotion @0x1500b2)
  motionAction: 0, // s8@+0x96 (StartTimer tail @0x150210)
  digitSet: 656, // s16@+0xf4 (DrawTimerNumber a=0 @0x1504d4, colon @0x1514fa)
  colonImg: 1, // s16@+0xfe (colon DrawImg @0x1514fe)
  digitImg: 0, // s16@+0x102 (digit strip frame @0x1504da)
});

/** Read the timer art slots from SET_40 row 0 (defaults when the sheet is short). */
export function roP5TimerArt(tables) {
  const rows = tables?.sheets?.SET_40?.rows;
  if (!rows || rows.byteLength < 0x104) return { ...ROP5_TIMER_ART_DEFAULTS, fromData: false };
  const dv = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
  return {
    motionSet: dv.getInt16(0x94, true),
    motionAction: dv.getInt8(0x96),
    digitSet: dv.getInt16(0xf4, true),
    colonImg: dv.getInt16(0xfe, true),
    digitImg: dv.getInt16(0x102, true),
    fromData: true,
  };
}

/**
 * Plan the DrawTimer(1) paint (both native call sites — state Draw
 * @0x1516c6 and form _cusAfterDraw @0x14ac8a — pass arg 1): only while
 * `IsTimerDraw` (@0x150082: show byte && on), the motion sprite at
 * (`GetViewBoxHW() - 92`, 0) (@0x15123a-0x15125c; HW = width>>1 @0x181302),
 * then, if the motion action is 0 (@0x151282), the mm:ss:cc readout: groups by
 * divisors 60000/1000/10 (@0x15143a), each a 2-digit DrawTimerNumber
 * (DrawImgClip @0x1817a4: sx = digit*19, 19x28, step 17 @0x1504d4-0x150570)
 * from base (motionX + 30, 7), a colon DrawImg (align 9, @0x1514e2) at
 * x += 34 after each of the first two groups and x += 9 before the next.
 * Negative remaining clamps to 0 (@0x1514ac). `main` is `vmTimerState().main`.
 */
function pushTimerDigitsFx(fx, remainingMs, art, startX, y, policy = null) {
  const sx16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;
  let value = Number.isFinite(remainingMs) && remainingMs > 0 ? Math.trunc(remainingMs) : 0;
  let x = startX & 0xffff;
  const divisors = [60000, 1000, 10];
  for (let g = 0; g < 3; g += 1) {
    if (g > 0) x = (x + 9) & 0xffff; // @0x15142c
    const div = divisors[g];
    const inclusive = value === div && applyRoP5Patch(policy, 'ROP5-B03', 'field.drawTimerBoundary', { group: g, value, div });
    const group = (value > div || inclusive) ? Math.floor(value / div) : 0;
    value -= group * div;
    // DrawTimerNumber: tens = v>9 ? v/10 : 0, ones = v - 10*tens (@0x150506-3c)
    const tens = group > 9 ? Math.floor(group / 10) : 0;
    const ones = group - tens * 10;
    let dx = x;
    for (const rawD of [tens, ones]) {
      const d = rawD > 9 && applyRoP5Patch(policy, 'ROP5-B03', 'field.drawTimerDigitClamp', { rawD, group }) ? 9 : rawD;
      fx.push({
        stage: 'timer',
        kind: 'clip',
        el: {
          setNo: art.digitSet, imgNo: art.digitImg,
          sx: sx16(d * 19), sy: 0, sw: 19, sh: 28, box: { x: sx16(dx), y },
        },
      });
      dx = (dx + 17) & 0xffff; // digit step @0x15056c
    }
    if (g < 2) {
      x = (x + 34) & 0xffff; // @0x1514e2
      fx.push({
        stage: 'timer',
        kind: 'blit',
        el: {
          setNo: art.digitSet, imgNo: art.colonImg, box: { x: sx16(x), y }, align: 9, // @0x15150a
          fx: { flags: 0, scaleX: 100, scaleY: 100, rot: 0, alpha: 100, blend: null, gray: 0, tintColor: null, transforms: [] },
        },
      });
    }
  }
  return fx;
}

export function planRoP5TimerFx(main, art, viewW, tick = 0, policy = null) {
  if (!main || !main.on || !main.show || !main.motion) return [];
  const sx16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;
  const motionX = sx16(((viewW >> 1) - 92) & 0xffff); // uxth+sxth @0x151258-5a
  const fx = [{
    stage: 'timer',
    kind: 'sprite',
    x: motionX,
    y: 0,
    sprite: { setNo: main.motion.set, dataIdx: main.motion.action, cutIdx: 0, tick },
  }];
  if (main.motion.action !== 0) return fx; // visible action gate @0x151282
  return pushTimerDigitsFx(fx, main.remainingMs, art, (motionX + 30) & 0xffff, 7, policy); // @0x151288/8e
}

function choiceTimerRemainingMs(ct) {
  const values = [
    ct.remainingMs, ct.remainMs, ct.remaining, ct.ms, ct.timeLeftMs,
    ct.leftMs, ct.remainingTimeMs, ct.left,
  ];
  for (const v of values) {
    if (Number.isFinite(v)) return v;
  }
  if (Number.isFinite(ct.durationMs) && Number.isFinite(ct.elapsedMs)) {
    return Math.max(0, ct.durationMs - ct.elapsedMs);
  }
  if (Number.isFinite(ct.duration) && Number.isFinite(ct.elapsed)) {
    return Math.max(0, ct.duration - ct.elapsed);
  }
  return 0;
}

const CHOICE_TIMER_STATE_DATA = Object.freeze({
  in: 1, appear: 1, show: 1, open: 1,
  out: 2, close: 2, hide: 2,
});

function firstIntegerOf(values) {
  for (const value of values) {
    if (Number.isInteger(value)) return value;
  }
  return null;
}

function choiceTimerMotionRaw(ct) {
  const motion = ct.motion;
  if (motion && typeof motion === 'object') return firstIntegerOf([motion.action, motion.dataIdx, motion.index]);
  if (Number.isInteger(motion)) return motion;
  return null;
}

function choiceTimerStateRaw(ct) {
  const state = ct.state ?? ct.phase ?? null;
  if (typeof state === 'string') return CHOICE_TIMER_STATE_DATA[state.toLowerCase()] ?? 0;
  if (Number.isInteger(state) && state >= 1 && state <= 2) return state;
  return null;
}

function choiceTimerDataIdx(ct) {
  let raw = choiceTimerMotionRaw(ct);
  if (raw === null) raw = firstIntegerOf([ct.motionIdx, ct.dataIdx, ct.action, ct.motionState, ct.cut]);
  if (raw === null) raw = choiceTimerStateRaw(ct);
  if (raw === null) {
    raw = Number.isInteger(ct.cutIdx) && ct.cutIdx >= 1 && ct.cutIdx <= 2 ? ct.cutIdx : 0;
  }
  return raw >= 0 && raw <= 3 ? raw : 0;
}

/**
 * Choice/Select timer (`ETimerDraw(0)` lane): SET_11 motion at
 * `((W>>1)-92, 0)` and the mm:ss:cc digit readout at `((W>>1)-61, 8)`
 * (`SET_40` digit defaults 656/0/1).
 */
function resolveChoiceTimerInput(choiceTimer) {
  const ct = choiceTimer?.main ?? choiceTimer;
  if (!ct) return null;
  if (typeof ct === 'object'
    && (ct.active === false || ct.on === false || ct.show === false || ct.enabled === false)) {
    return null;
  }
  return ct;
}

function choiceTimerArtUse(ct, art) {
  return {
    ...ROP5_TIMER_ART_DEFAULTS,
    ...(ct && typeof ct === 'object' && ct.art ? ct.art : {}),
    ...(art && typeof art === 'object' ? art : {}),
  };
}

function choiceTimerSpriteData(ct, tick) {
  const isObj = Boolean(ct) && typeof ct === 'object';
  return {
    dataIdx: isObj ? choiceTimerDataIdx(ct) : 0,
    cutIdx: Number.isInteger(ct?.cutIdx) ? ct.cutIdx : 0,
    tick: Number.isFinite(ct?.tick) ? ct.tick : tick,
    remainingMs: isObj ? choiceTimerRemainingMs(ct) : 0,
  };
}

export function planRoP5ChoiceTimerFx(choiceTimer, art, viewW, tick = 0, policy = null) {
  const ct = resolveChoiceTimerInput(choiceTimer);
  if (!ct) return [];
  const W = Number.isFinite(viewW) && viewW > 0 ? viewW : ROP5_FIELD_VIEW_W;
  const artUse = choiceTimerArtUse(ct, art);
  const sprite = choiceTimerSpriteData(ct, tick);
  const motionX = (W >> 1) - 92;
  const fx = [{
    stage: 'timer',
    kind: 'sprite',
    x: motionX,
    y: 0,
    sprite: {
      setNo: 11,
      dataIdx: sprite.dataIdx,
      cutIdx: sprite.cutIdx,
      tick: sprite.tick,
    },
  }];
  pushTimerDigitsFx(fx, sprite.remainingMs, artUse, (W >> 1) - 61, 8, policy);
  return fx;
}

// ---------------------------------------------------------------------------
// op247 FLASHLIGHT (`GameFlashLightEffect`) — opened P5-AB.
//
// Install: SetThreadFunc case @0x113728 (`ldrsb.w r1,[r0,#8]` + tail
// `b.w #0x10d4b4` = `cSlmEngineController::ActivateFlashLight(s8)` ->
// `GameFlashLightEffect::ActivateFlashLight` @0x117818).
// Poll: RunOneTickImpl tbh @0x11013e idx 182 (=op-65) -> @0x110478
// `bl #0x10d4ba` = `cSlmEngineController::ProcFlashLight` ->
// `GameFlashLightEffect::ProcForScriptEvent` @0x117354.
// Draw: `cSlmEngineController::Draw` @0x10cab4 tail `bl #0x1173ac` (@0x10cb90)
// — inside the slm layer, after the field objects, before DrawDoorOpen.
// Update: `cSlmEngineController::Update` @0x10d004 `bl #0x117390` (@0x10d056)
// once per frame while the singleton exists (@0x10d052 cbz).
//
// Instance fields (ctor @0x11767c, singleton storage 0x2b6a4c):
// [0x14]/[0x16] u16 centre x/y, [0x18] s8 request mode, [0x1c] s8 state
// (-1 none), [0x1e] u16 radius, [0x20] state-fn, [0x24] aux (0).
// State machine `__ChangeState` @0x117704 (tbb @0x117722 bytes 02 0c 17 20,
// fn slots 0x2b49c4/c8/cc = Dummy/TransToNormal/TransToBig):
//   0 = small idle (radius 0xe6=230 @0x117726, fn Dummy),
//   1 = big idle (radius 0x14a=330 @0x11773c, fn Dummy),
//   2 = to-small (fn TransToNormal @0x1177c0: -10/frame @0x1177d8 until
//       radius <= 230 then state 0),
//   3 = to-big (fn TransToBig @0x117794: +10/frame @0x1177ac until radius
//       >= 330 then state 1).
// `ActivateFlashLight(a1)` @0x117818: a1==0 destroys the instance
// (@0x11782e-40 vcall dtor + null store); a1==1: fresh (state -1) -> 0,
// else -> 2 (@0x117842-56); a1==2: fresh -> 1, else -> 3 (@0x117858-7a);
// other a1 -> nothing (@0x11782c bne @0x1178c0). On a1 1/2 the centre
// [0x14/0x16] re-arms (@0x117882-@0x1178be): field s8[+0xe4]==1 ->
// (viewW>>1, viewH>>1) via flGetViewBox @0x1b1c7c; else the field's live
// flash centre via @0x1944e4 (runtime; the mount publishes it as `center`).
// Transition shortcut @0x11779c-@0x1177a2/@0x1177c8-@0x1177d0: while
// u8[gClGameInGameEvent+8] != 0 (the same byte the DrawTalkChar gate reads,
// K §6) a transition SNAPS to its idle state next Update tick (radius jumps
// to the target via the changeState arm); gradual ±10 only while it is 0.
// Poll done @0x117354-@0x117386: no instance -> 1; state fn != Dummy
// (slot 0x2b49c4) -> 0; Dummy + [0x24]==0 -> 1.
//
// Art (ctor @0x11767c -> @0x1174ec/@0x117614): BOTH textures are
// PROCEDURAL 256x256 (0x10000 bytes, 1 B/px, format byte +0x12=3) —
// `__CreateLightImage` @0x1174ec builds an ALPHA RAMP from the centre:
// LUT[19]@sp+0x1b=0xff (@0x11751a), LUT[0]=0, LUT[i]=round(0.5+i*255/19)
// (f32 13.421053 = 255/19 @0x117608); per pixel d = sqrt((x-128)^2 +
// (y-128)^2) (`bl #0x1c1a98` @0x117568): d<=80 (0x50) -> LUT[0] (transparent
// hole), 80<d<=99 -> LUT[d-80] (linear ramp), d>99 -> LUT[19]=255 (opaque).
// `__CreateSideImage` @0x117614: memset 0xff — fully opaque. Black because
// a 1-byte-per-pixel image carries ALPHA only (RGB base 0 — same packing the
// fades use at @0x181850).
// `Draw` @0x1173ac: gate s8[0x1c] == -1 -> nothing (@0x1173b8); tile px =
// round(radius*256/100 + 0.5) (f32 100.0 @0x1174e0, @0x1173c8-@0x1173f4);
// FX scale = radius (`str r2,[sp,#8]` @0x1173dc -> SetTBLIT_FX @0x1813c0);
// light tile centred at (cx-tile/2, cy-tile/2) (@0x117404-@0x11743a); then
// every OTHER 256-grid tile covering the viewBox paints the opaque side
// image (@0x117448-@0x1174c4; the centre cell is skipped by the flag at
// @0x117484-@0x117494). Net pixel contract: the whole viewport is OPAQUE
// BLACK except the circular hole: fully transparent to radius*80/100,
// LINEAR alpha 0->255 from radius*0.8 to radius*0.99 (255/19 per pixel of
// radius), opaque beyond — exactly one radial alpha ramp. The tiling is an
// implementation detail of that same gradient (documented equivalence, not
// claimed per-pixel-identical).
// ---------------------------------------------------------------------------

/** Light-texture geometry: hole to 80/128, opaque from 99/128 of the tile
 *  half (@0x11756c cmp #0x50 / @0x117570 cmp #0x63, 256-px texture). */
export const ROP5_FLASH_HOLE_NUM = 80;
export const ROP5_FLASH_EDGE_NUM = 99;
export const ROP5_FLASH_TEX_SIZE = 256;

/**
 * Plan the slm-layer flashlight mask (`Draw` @0x1173ac): returns null when
 * nothing draws (no instance / state -1), else the scene op
 * `{stage:'flashlight', kind:'flashlight', ...}`. rHole/rEdge are the
 * screen radii from the texture ramp (@0x11756c/@0x117570 scaled by the
 * radius/100 tile scale, tile = 256*radius/100 px): hole = radius*80/100,
 * opaque from radius*99/100.
 */
export function planRoP5FlashLight(f, viewW = ROP5_FIELD_VIEW_W, viewH = ROP5_FIELD_VIEW_H) {
  if (!f || !f.instance) return null;
  if (f.state === -1) return null; // @0x1173b8 adds #1; beq -> return
  const r = f.radius & 0xffff;
  return {
    stage: 'flashlight',
    kind: 'flashlight',
    state: f.state,
    radius: r,
    cx: f.cx & 0xffff,
    cy: f.cy & 0xffff,
    tile: Math.round((r * ROP5_FLASH_TEX_SIZE) / 100 + 0.5), // @0x1173c8-@0x1173f4
    rHole: (r * ROP5_FLASH_HOLE_NUM) / 100, // 0.8 * radius
    rEdge: (r * ROP5_FLASH_EDGE_NUM) / 100, // 0.99 * radius
    viewW,
    viewH,
  };
}

/* ------------------------------------------------------------------------ */
/*  Map edge — the field record IS the node->scene leg (P5-FB).              */
/*                                                                          */
/*  Full chain, every link re-read from the guest bytes 2026-09-23:         */
/*   op75 SetLoadNextMap (u16@8) case @0x110f35 ->                          */
/*     cGameInGameEvent::SetLoadNextMap(s16) @0x13f4c4:                     */
/*       u8[event+0xe9]=1 (@0x13f4c8); slot != -1 ->                        */
/*       state+0x14 = slot via the gClInGameState GOT pp (@0x13f4d6).       */
/*   op77 SetWorldMap (u32@8) case @0x110fd7 ->                             */
/*     cGameInGameEvent::SetWorldMap(int) @0x13f4e0: event+0xf0 = param,    */
/*     u8[event+0xea] = 1 (@0x13f4e6).                                      */
/*   cGameInGameEvent::Proc @0x149705 reads the flags: +0xe9 -> @0x1496d8(  */
/*     ...,4); +0xea -> SetWorldMapParam(s8[event+0xf0], s16[state+0x14], 0)*/
/*     @0x179fac (@0x149760-72): copies the SET_14 row (stride 0x34,        */
/*     [xls+0x58] @0x179fee, count via GetXlsCount(set 14) @0x179fb4-@      */
/*     0x18d454) into form+0xd8: s16 locations row+2..0xa -> form+0xd8..e0, */
/*     u32 mapNos row+0xc+4i -> form+0xe4.., u32 seconds row+0x10+4i ->     */
/*     form+0xf8.. (@0x17a004-@0x17a058).                                   */
/*   GameWorldMapForm::__GetLocationMapNo @0x17aec0 (cursor s8[form+0xd7])  */
/*     finds the location among the 5 (form+0xd8+2i) and returns            */
/*     (form+0xe4+4i, form+0xf8+4i) -> __ProcState_DisappearMap @0x17aef0   */
/*     calls SetLoadMapForWorldMap(mapNo, second) @0x150e58: state+0x14 =   */
/*     mapNo (@0x150e60); SetGameState(4,1); second == -1 -> defOffset :=   */
/*     [mapRec+0x58] (@0x150e88-90 -> tail @0x14f0fa), else defOffset :=    */
/*     second (@0x150e92-96).                                               */
/*   cGameInGameState::LoadState(3|4) TAIL-CALLS LoadField @0x14f110        */
/*     (b.w @0x150d44 — invisible to the ARM-only dis and to the 0xD400     */
/*     BL mask; that is why the tail B.W leg looked caller-less).           */
/*   LoadField: gp_slmEngineController GOT 0x2b48c8 vtable +0x18 =          */
/*     cSlmEngineController::ShowField @0x10df19 (vtable image 0x2a5ab8,    */
/*     GOT 0x2b48d8; slot +0x14 = Draw @0x10cab5 pins the table) ->         */
/*     cflSlm::ShowField @0x10de98: std::map<id,slot> find @0x10dcf4, then  */
/*     CreateField @0x10cc94: new cflSlmField(0x10c), vtable+8 =            */
/*     cflSlmField::Construct @0x19690d (vtable 0x2acce0: +0x14 = Draw      */
/*     @0x194789), which STORES the record fields (blob = SetSlmFieldData   */
/*     @0x193374 slot ptr):                                                 */
/*       field+0x50 = blob base            (@0x196914)                      */
/*       field+0x58 = u32[blob+0x1c]       (@0x196962-@0x196964)  <-- EDGE  */
/*       field+0x5c = u32[blob+0x20] != 0  (@0x196966-@0x19696e)            */
/*     LoadField then: state+0x28 = record (@0x14f140); SetDefScriptOffset  */
/*     inline @0x14f144-146 (arm @0x14f0fa: write state+0x20 only while     */
/*     u8[+0x24] defLock == 0 AND value != -1 @0x14f100-04); record+0x8c =  */
/*     0 (@0x14f150); InitField tail (@0x14f15a -> @0x14f094).              */
/*   The map<id,slot> itself is the staged slm.png /0 index: cflSlm::       */
/*   LoadInfo @0x193710 — u32[0]=count, ids u32@4+4i, insert pair{key,value */
/*   =i} per entry (@0x193724-32); staged ids are the identity 0..197, so   */
/*   mapId == slot.                                                         */
/*   CONSEQUENCE (the round-7 label is dead): every blob header at +0x1c    */
/*   carries the map's own script band (196 round-thousand values 2000 ..  */
/*   197000, -1 for the one band-less map), i.e. RunEventScript(local)      */
/*   resolves at local + band — the node->scene edge is pure staged data.   */
/* ------------------------------------------------------------------------ */

/** slm.png /0 index blob layout (`cflSlm::LoadInfo` @0x193710). */
export const ROP5_SLM_INDEX_LAYOUT = Object.freeze({
  count: 0x00, // u32 [0x19371a-20]
  ids: 0x04, // u32[count] mapId -> slot (insert pair {id, i} @0x19372c-32)
});

/** slm.png /1_<slot>.bin field-record header (blob base = field+0x50). */
export const ROP5_SLM_RECORD_LAYOUT = Object.freeze({
  bytes: 0x24, // Construct memcpy size (@0x196934 movs r2,#0x24)
  slotU16: 0x0e, // data invariant: u16@0x0e == slot (all 198 staged records)
  elementCountU32: 0x10, // uid table size (elements follow at 0x24, u16 each)
  defOffsetU32: 0x1c, // -> field+0x58 -> SetDefScriptOffset (@0x196962-64)
  subfieldFlagU32: 0x20, // -> field+0x5c != 0 (@0x196966-6e)
  noBand: 0xffffffff, // s32 -1: NEVER arms (@0x14f100-02)
});

/**
 * Parse the staged slm.png index blob (public/assets5/blobs/slm.png/0.bin).
 * @returns {{count:number, ids:number[]}}
 */
export function parseRoP5SlmIndex(input) {
  const u8 = input instanceof Uint8Array ? input : new Uint8Array(input ?? []);
  if (u8.byteLength < 8) fail('slm-index-short', `index blob ${u8.byteLength} bytes`);
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const count = view.getUint32(ROP5_SLM_INDEX_LAYOUT.count, true);
  if (u8.byteLength < ROP5_SLM_INDEX_LAYOUT.ids + count * 4) {
    fail('slm-index-short', `need ${8 + count * 4} bytes for ${count} ids, have ${u8.byteLength}`);
  }
  const ids = [];
  for (let i = 0; i < count; i += 1) ids.push(view.getUint32(ROP5_SLM_INDEX_LAYOUT.ids + i * 4, true));
  return { count, ids };
}

/**
 * Parse the cited header of one staged field record (`1_<slot>.bin`).
 * `defOffset` is the value LoadField arms cGameInGameState+0x20 with
 * (@0x14f144 `[mapRec+0x58]` after Construct copied blob+0x1c there);
 * null means 0xffffffff (the engine refuses to arm, @0x14f100-04).
 */
export function parseRoP5SlmRecord(input) {
  const u8 = input instanceof Uint8Array ? input : new Uint8Array(input ?? []);
  if (u8.byteLength < ROP5_SLM_RECORD_LAYOUT.bytes) {
    fail('slm-record-short', `record ${u8.byteLength} bytes < 0x24`);
  }
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const raw = view.getUint32(ROP5_SLM_RECORD_LAYOUT.defOffsetU32, true);
  return {
    slot: view.getUint16(ROP5_SLM_RECORD_LAYOUT.slotU16, true),
    elementCount: view.getUint32(ROP5_SLM_RECORD_LAYOUT.elementCountU32, true),
    defOffset: raw === ROP5_SLM_RECORD_LAYOUT.noBand ? null : raw | 0,
    subfieldFlag: view.getUint32(ROP5_SLM_RECORD_LAYOUT.subfieldFlagU32, true) !== 0,
  };
}

/**
 * The whole map-edge table from staged bytes: slot -> band, plus the owner
 * band of a block id (`floor(id/1000)*1000`, the band the RUNEVENTSCRIPT add
 * @0x150f0e resolves against). bandOfBlock REFUSES (null) outside 2000..
 * 197999 or when NO staged record carries the band — e.g. band 58xxx ships
 * script blocks but no record names 58000, and 1xxx is the boot band with
 * no map at all; callers must then hold the offset they can cite, not guess.
 *
 * @param {{index:Uint8Array, readRecord:(slot:number)=>Uint8Array}} opts
 */
export function createRoP5MapEdgeTable({ index, readRecord } = {}) {
  if (!index || typeof readRecord !== 'function') {
    fail('map-edge-input', 'need { index, readRecord }');
  }
  const { count, ids } = parseRoP5SlmIndex(index);
  const bySlot = new Map();
  const byBand = new Map();
  for (let i = 0; i < count; i += 1) {
    const rec = parseRoP5SlmRecord(readRecord(i));
    if (rec.slot !== i || ids[i] !== i) {
      fail('map-edge-slot', `record ${i} header slot ${rec.slot}, index id ${ids[i]}`);
    }
    bySlot.set(i, rec.defOffset);
    if (rec.defOffset !== null) {
      if (!byBand.has(rec.defOffset)) byBand.set(rec.defOffset, []);
      byBand.get(rec.defOffset).push(i);
    }
  }
  return {
    size: count,
    bandOfSlot: (slot) => (bySlot.has(slot) ? bySlot.get(slot) : null),
    slotsOfBand: (band) => (byBand.has(band) ? [...byBand.get(band)] : []),
    isBand: (band) => byBand.has(band),
    bands: () => [...byBand.keys()].sort((a, b) => a - b),
    bandOfBlock: (id) => {
      if (!Number.isInteger(id) || id < 2000) return null; // boot band / junk
      const floor = Math.floor(id / 1000) * 1000;
      return byBand.has(floor) ? floor : null;
    },
  };
}

/**
 * The SET_14 world-map rows as the engine copies them (`SetWorldMapParam`
 * @0x179fac, stride 0x34 @0x179fe0, [xls+0x58] @0x179fee): u16@0 cursor,
 * s16 locations @2+2i -> form+0xd8+2i (@0x17a004-1c), and per i the pair
 * (mapNo u32@0xc+8i -> form+0xe4+4i, second u32@0x10+8i -> form+0xf8+4i)
 * (@0x17a020-58). -1 mapNo/second are the engine's padding. A tapped
 * location resolves through __GetLocationMapNo @0x17aec0 to (mapNo, second);
 * second == -1 (ALL staged rows) means SetLoadMapForWorldMap @0x150e8e arms
 * defOffset from the map record — the band — never a caller number.
 */
export function roP5WorldMapRows(tables) {
  const s14 = tables?.sheets?.SET_14;
  if (!s14) fail('worldmap-sheet', 'SET_14 missing');
  const dv = new DataView(s14.rows.buffer, s14.rows.byteOffset, s14.rows.byteLength);
  const rows = [];
  for (let r = 0; r < s14.count; r += 1) {
    const o = r * s14.stride;
    if (o + 0x34 > dv.byteLength) fail('worldmap-stride', `row ${r} past the leaf`);
    const entries = [];
    for (let i = 0; i < 5; i += 1) {
      const mapNo = dv.getUint32(o + 0xc + i * 8, true) | 0;
      const second = dv.getUint32(o + 0x10 + i * 8, true) | 0;
      entries.push({
        loc: dv.getInt16(o + 2 + i * 2, true),
        mapNo,
        second,
      });
    }
    rows.push({ row: r, cursor: dv.getUint16(o, true), entries });
  }
  return rows;
}

/**
 * `SetDefScriptOffset` arm @0x14f0fa (code 0x14f0f8..): the write to state
 * +0x20 happens ONLY while the one-shot lock u8[+0x24] == 0 AND the value is
 * not -1 (adds #1; beq). SetNewGame @0x14f0d8 reopens the lock (+0x24 = 0).
 * Pure model of the arming legs (LoadField / SetLoadMapForWorldMap / op76/78).
 */
export function rop5ArmDefOffset(st, value) {
  const locked = !!st?.locked;
  const v = value | 0;
  if (locked || v === -1) return { defOffset: st?.defOffset ?? -1, locked };
  return { defOffset: v, locked: false };
}

/**
 * Paint the flashlight op: full-target OPAQUE BLACK with the radial alpha
 * ramp (transparent inside rHole, opaque from rEdge) — the documented
 * equivalent of the light-tile + side-tile grid (§header). Pure Canvas:
 * one `createRadialGradient` + `fillRect`; alpha = level/255 so the packed
 * colour semantics (@0x181850) and the 255/19 linear LUT (@0x117608) carry
 * over. Never throws on a missing gradient API (returns 0, painted=false).
 */
export function paintRoP5FlashLight(ctx, op) {
  if (!op || op.kind !== 'flashlight') return 0;
  if (typeof ctx.createRadialGradient !== 'function') return 0;
  const grad = ctx.createRadialGradient(op.cx, op.cy, op.rHole, op.cx, op.cy, op.rEdge);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,1)');
  const prev = ctx.globalAlpha;
  try {
    ctx.globalAlpha = 1;
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, op.viewW, op.viewH);
  } finally {
    ctx.globalAlpha = prev;
  }
  return 1;
}

/**
 * Plan the camera-focus spotlight iris (`GameCameraFocus::Draw` @0x116c44,
 * op90/91): a field-space centre translated into viewport space, radius
 * scaled by the spotlight state. Null when inactive.
 */
function spotlightOptsFrom(value) {
  if (!value || typeof value !== 'object') return null;
  if ('cam' in value || 'camera' in value || 'targetPos' in value) return value;
  return null;
}

function spotlightSizeFromObject(value, W, H) {
  if (!value || typeof value !== 'object') return { W, H };
  let nw = W;
  let nh = H;
  if (Number.isFinite(value.viewW)) nw = value.viewW;
  else if (Number.isFinite(value.width)) nw = value.width;
  if (Number.isFinite(value.viewH)) nh = value.viewH;
  else if (Number.isFinite(value.height)) nh = value.height;
  return { W: nw, H: nh };
}

function spotlightFrameSize(state, viewOrW, viewH, opts) {
  let W = ROP5_FIELD_VIEW_W;
  let H = ROP5_FIELD_VIEW_H;
  if (typeof viewOrW === 'number') W = viewOrW;
  else ({ W, H } = spotlightSizeFromObject(viewOrW, W, H));
  if (typeof viewH === 'number') H = viewH;
  else if (!spotlightOptsFrom(viewH)) ({ W, H } = spotlightSizeFromObject(viewH, W, H));
  if (Number.isFinite(state.viewW)) W = state.viewW;
  if (Number.isFinite(state.viewH)) H = state.viewH;
  if (Number.isFinite(opts?.viewW)) W = opts.viewW;
  if (Number.isFinite(opts?.viewH)) H = opts.viewH;
  return { W, H };
}

function spotlightFrameOpts(viewOrW, viewH, camera) {
  const fromCamera = spotlightOptsFrom(camera);
  if (fromCamera) return fromCamera;
  const fromH = spotlightOptsFrom(viewH);
  if (fromH) return fromH;
  return spotlightOptsFrom(viewOrW);
}

function spotlightFrameCam(viewOrW, viewH, camera, opts) {
  for (const value of [camera, viewH, viewOrW]) {
    if (!value || typeof value !== 'object') continue;
    if (value.cam) return value.cam;
    if (value.camera) return value.camera;
  }
  if (opts) return null;
  if (camera && typeof camera === 'object') return camera;
  if (viewH && typeof viewH === 'object') return viewH;
  if (viewOrW && typeof viewOrW === 'object') return viewOrW;
  return null;
}

function resolveSpotlightFrame(state, viewOrW, viewH, camera) {
  const opts = spotlightFrameOpts(viewOrW, viewH, camera);
  const cam = spotlightFrameCam(viewOrW, viewH, camera, opts);
  const { W, H } = spotlightFrameSize(state, viewOrW, viewH, opts);
  return { W, H, cam, opts };
}

function spotlightZoom(cam) {
  if (Number.isFinite(cam?.zoom) && cam.zoom > 0) return cam.zoom;
  if (Number.isFinite(cam?.zoomPct) && cam.zoomPct > 0) return cam.zoomPct / 100;
  return 1;
}

function spotFiniteCoord(primary, alternate) {
  if (Number.isFinite(primary)) return primary;
  if (Number.isFinite(alternate)) return alternate;
  return null;
}

function spotTargetCoord(tgt, axis) {
  if (!tgt) return null;
  if (axis === 'x') return spotFiniteCoord(tgt.x, tgt.cx);
  return spotFiniteCoord(tgt.y, tgt.cy);
}

function spotFallbackCoord(state, obj, axis) {
  if (axis === 'x') return state.cx ?? state.x ?? obj?.x ?? null;
  return state.cy ?? state.y ?? obj?.y ?? null;
}

function spotCenterForTarget(state, opts, axis) {
  const tgt = opts?.targetPos ?? state.targetPos ?? null;
  const obj = state.target && typeof state.target === 'object' ? state.target : null;
  const direct = spotTargetCoord(tgt, axis);
  if (direct != null) return direct;
  return spotFallbackCoord(state, obj, axis);
}

function spotProjectCoord(coord, camPos, zoom) {
  return Math.round((coord - camPos) * zoom);
}

function spotlightPoint(state, opts, cam, W, H, screen) {
  const camX = Number.isFinite(cam?.x) ? cam.x : 0;
  const camY = Number.isFinite(cam?.y) ? cam.y : 0;
  const wxRaw = spotCenterForTarget(state, opts, 'x');
  const wyRaw = spotCenterForTarget(state, opts, 'y');
  const wx = wxRaw == null ? camX + W / 2 : wxRaw;
  const wy = wyRaw == null ? camY + H / 2 : wyRaw;
  if (screen) return { x: Math.round(wx), y: Math.round(wy), projected: false };
  const zoom = spotlightZoom(cam);
  return {
    x: spotProjectCoord(wx, camX, zoom),
    y: spotProjectCoord(wy, camY, zoom),
    projected: zoom !== 1,
  };
}

function spotlightRadius(state) {
  let r = state.r ?? state.radius ?? null;
  if (r == null) {
    const base = state.big === true || state.state === 1 ? ROP5_CAMERA_SPOT_RADIUS_BIG : ROP5_CAMERA_SPOT_RADIUS_NORMAL;
    let prog = 1;
    if (Number.isFinite(state.progress)) prog = state.progress;
    if (Number.isFinite(state.pct)) prog = state.pct / 100;
    r = base * Math.max(0.05, Math.min(1, prog));
  }
  if (Number.isFinite(state.scale)) r *= state.scale;
  return Math.max(1, Math.round(r));
}

function isNativeSpotlightState(state) {
  return typeof state.state === 'string' || 'enabled' in state || 'radiusByte' in state;
}

function spotlightIsHidden(state) {
  if (!state || state.active === false || state.on === false) return true;
  if (!isNativeSpotlightState(state)) return false;
  if (state.state === 'idle' || state.enabled === false) return true;
  return !(Number.isFinite(state.radiusByte) && state.radiusByte > 0);
}

function spotlightAlpha(state) {
  const raw = Number.isFinite(state.radiusByte) ? state.radiusByte / 100 : 0;
  return Math.max(0, Math.min(0.8, raw));
}

export function planRoP5CameraSpotlight(state, viewOrW, viewH, camera) {
  if (spotlightIsHidden(state)) return null;
  const { W, H, cam, opts } = resolveSpotlightFrame(state, viewOrW, viewH, camera);
  const screen = state.screenSpace === true || state.viewport === true;
  const pt = spotlightPoint(state, opts, cam, W, H, screen);
  const r = spotlightRadius(state);
  return {
    stage: 'flashlight', kind: 'camera-spotlight', cx: pt.x, cy: pt.y, r, radius: r,
    rInner: Math.round(r * 0.8), viewW: W, viewH: H,
    alpha: spotlightAlpha(state), progress: state.progress ?? null,
  };
}

function opAxisCentre(op, axis, fallback) {
  const direct = axis === 'x' ? op?.cx : op?.cy;
  if (Number.isFinite(direct)) return direct;
  const pos = axis === 'x' ? op?.x : op?.y;
  const size = axis === 'x' ? op?.w : op?.h;
  if (Number.isFinite(pos) && Number.isFinite(size)) return pos + size / 2;
  if (op?.box) return (axis === 'x' ? op.box.x + op.box.w / 2 : op.box.y + op.box.h / 2);
  return Number.isFinite(pos) ? pos : fallback;
}

function opTargetCentre(op, fallbackW, fallbackH) {
  return { cx: opAxisCentre(op, 'x', fallbackW / 2), cy: opAxisCentre(op, 'y', fallbackH / 2) };
}

/**
 * Paint the spotlight iris: transparent hole to `rInner`, opaque black
 * from `r` (`GameCameraFocus::Draw` @0x116c44 radial ramp).
 */
export function paintRoP5CameraSpotlight(ctx, op) {
  if (!ctx || !op) return 0;
  const kinds = ['camera-spotlight', 'spotlight', 'camera-focus', 'cameraFocus'];
  if (!kinds.includes(op.kind)) return 0;
  const W = op.viewW ?? ctx.canvas?.width ?? ROP5_FIELD_VIEW_W;
  const H = op.viewH ?? ctx.canvas?.height ?? ROP5_FIELD_VIEW_H;
  const { cx, cy } = opTargetCentre(op, W, H);
  const r = Math.max(1, op.r ?? op.radius ?? ROP5_CAMERA_SPOT_RADIUS_BIG);
  const rInner = Math.max(0, op.rInner ?? op.innerRadius ?? r * 0.8);
  const alphaRaw = Number.isFinite(op.alpha) ? op.alpha : 1;
  const alpha = Math.max(0, Math.min(0.8, alphaRaw));
  const black = `rgba(0,0,0,${alpha})`;
  const canSave = typeof ctx.save === 'function' && typeof ctx.restore === 'function';
  const prev = ctx.globalAlpha;
  if (canSave) ctx.save();
  try {
    ctx.globalAlpha = 1;
    if (typeof ctx.createRadialGradient === 'function') {
      const grad = ctx.createRadialGradient(cx, cy, rInner, cx, cy, r);
      if (grad && typeof grad.addColorStop === 'function') {
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, black);
      }
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = black;
    }
    if (typeof ctx.fillRect !== 'function') return 0;
    ctx.fillRect(0, 0, W, H);
    return 1;
  } finally {
    if (canSave) ctx.restore();
    else ctx.globalAlpha = prev;
  }
}

function readSet40S16(assets, offset) {
  const tables = assets?.tables ?? assets;
  const rows = tables?.sheets?.SET_40?.rows;
  if (!rows || rows.byteLength < offset + 2) return null;
  const dv = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
  const v = dv.getInt16(offset, true);
  return v >= 0 ? v : null;
}

function pushHighlightCandidate(list, seen, setNo, dataIdx, cutIdx) {
  if (!Number.isFinite(setNo) || setNo < 0) return;
  const spec = { setNo: setNo | 0, dataIdx: dataIdx | 0, cutIdx: cutIdx | 0 };
  const key = `${spec.setNo}:${spec.dataIdx}:${spec.cutIdx}`;
  if (seen.has(key)) return;
  seen.add(key);
  list.push(spec);
}

function highlightSet40Candidates(assets, kind) {
  const offsetsByKind = {
    observe: [0x2e, 0x32, 0x36],
    tutorial: [0x32, 0x36, 0x2e],
    cursor: [0x36, 0x32, 0x2e],
  };
  const offsets = offsetsByKind[kind] ?? offsetsByKind.observe;
  const out = [];
  for (const off of offsets) {
    const v = readSet40S16(assets, off);
    if (v != null) out.push(v);
  }
  return out;
}

function highlightFallbackSets(kind) {
  if (kind === 'tutorial') return [34, 36, 919, 762];
  if (kind === 'cursor') return [79, 36, 34, 5, 919, 762];
  return [919, 34, 36, 762];
}

function highlightSpriteCandidates(op, assets, kind) {
  const list = [];
  const seen = new Set();
  const spr = op.sprite;
  if (spr && spr.setNo != null) {
    pushHighlightCandidate(list, seen, spr.setNo, spr.dataIdx ?? spr.data ?? 0, spr.cutIdx ?? 0);
    return list;
  }
  if (op.setNo != null) {
    pushHighlightCandidate(list, seen, op.setNo, op.dataIdx ?? 0, op.cutIdx ?? 0);
    return list;
  }
  if (assets) {
    for (const setNo of highlightSet40Candidates(assets, kind)) {
      pushHighlightCandidate(list, seen, setNo, op.dataIdx ?? 0, op.cutIdx ?? 0);
    }
    for (const setNo of highlightFallbackSets(kind)) {
      pushHighlightCandidate(list, seen, setNo, op.dataIdx ?? 0, op.cutIdx ?? 0);
    }
  }
  return list;
}

function tryPaintHighlightSprite(ctx, op, assets, cx, cy) {
  if (!assets) return 0;
  const kind = op.kind === 'tutorial-icon' ? 'tutorial'
    : op.kind === 'cursor' || op.kind === 'sprite' ? 'cursor' : 'observe';
  const candidates = highlightSpriteCandidates(op, assets, kind);
  for (const spec of candidates) {
    let painted = 0;
    try {
      painted = paintSpriteRecord(ctx, assets, {
        setNo: spec.setNo,
        dataIdx: spec.dataIdx,
        cutIdx: spec.cutIdx,
        x: Number.isFinite(op.x) ? op.x : cx,
        y: Number.isFinite(op.y) ? op.y : cy,
        alpha: op.alpha ?? 100,
      });
    } catch { /* expected: unmounted/stub sprite cache skips silently */ painted = 0; }
    if (painted > 0) return painted;
  }
  return 0;
}

function strokeHighlightCircle(ctx, cx, cy, r, style, width) {
  if (typeof ctx.beginPath !== 'function' || typeof ctx.arc !== 'function'
    || typeof ctx.stroke !== 'function') return false;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.stroke();
  return true;
}

function withHighlightStyle(ctx, op, paint) {
  const canSave = typeof ctx.save === 'function' && typeof ctx.restore === 'function';
  const prev = { alpha: ctx.globalAlpha, stroke: ctx.strokeStyle, width: ctx.lineWidth, fill: ctx.fillStyle };
  if (canSave) ctx.save();
  try {
    if (Number.isFinite(op.alpha)) ctx.globalAlpha = op.alpha > 1 ? op.alpha / 100 : op.alpha;
    return paint();
  } finally {
    if (canSave) ctx.restore();
    else {
      ctx.globalAlpha = prev.alpha;
      ctx.strokeStyle = prev.stroke;
      ctx.lineWidth = prev.width;
      ctx.fillStyle = prev.fill;
    }
  }
}

function paintRoP5DebugHighlight(ctx, op, cx, cy, kind) {
  if (op.debugHighlight !== true && op.debugWireframe !== true) return 0;
  const style = op.colorCss ?? op.css ?? 'rgba(255,255,255,0.6)';
  const size = kind === 'tutorial'
    ? (Number.isFinite(op.size) ? op.size : 20)
    : Math.max(14, Number.isFinite(op.radius) ? op.radius : 24);
  return withHighlightStyle(ctx, { ...op, alpha: op.alpha ?? 0.6 }, () => {
    const tick = op.tick ?? op.phase ?? 0;
    const pulse = kind === 'tutorial' ? ((tick % 8) + 8) % 8 : 0;
    const painted = strokeHighlightCircle(ctx, cx, cy, size + pulse, style, 2);
    return painted ? 1 : 0;
  });
}

function highlightAssetsLive(assets, op, kind) {
  if (!assets) return false;
  if (typeof assets.drawSprite === 'function') return true;
  if (typeof assets.spriteSet !== 'function') return false;
  for (const spec of highlightSpriteCandidates(op, assets, kind)) {
    try {
      if (assets.spriteSet(spec.setNo) != null) return true;
    } catch {
      return true;
    }
  }
  return false;
}

function allowsHeadlessHighlight(op, assets, _kind) {
  if (op.sprite) return false;
  if (assets) return false;
  return true;
}

function paintHeadlessObserveRing(ctx, op, cx, cy) {
  const w = op.w ?? op.box?.w ?? 64;
  const h = op.h ?? op.box?.h ?? 64;
  const baseR = Number.isFinite(op.radius) ? op.radius
    : Number.isFinite(op.r) ? op.r : Math.max(14, Math.max(w, h) / 2 + 4);
  const tick = op.tick ?? op.phase ?? 0;
  const pulse = ((tick % 8) + 8) % 8;
  const style = op.colorCss ?? op.css ?? '#ffd84d';
  return withHighlightStyle(ctx, op, () => {
    const outer = strokeHighlightCircle(ctx, cx, cy, baseR + pulse, style, 2);
    const inner = strokeHighlightCircle(ctx, cx, cy, Math.max(2, baseR * 0.62), style, 2);
    return outer || inner ? 1 : 0;
  });
}

function fillHeadlessPointer(ctx, cx, cy, size, bob, style) {
  if (typeof ctx.beginPath !== 'function' || typeof ctx.moveTo !== 'function'
    || typeof ctx.lineTo !== 'function' || typeof ctx.fill !== 'function') return false;
  ctx.beginPath();
  ctx.moveTo(cx - size, cy - size - 10 + bob);
  ctx.lineTo(cx + size, cy - size - 10 + bob);
  ctx.lineTo(cx, cy + bob);
  if (typeof ctx.closePath === 'function') ctx.closePath();
  ctx.fillStyle = style;
  ctx.fill();
  return true;
}

function paintHeadlessTutorialRing(ctx, op, cx, cy) {
  const tick = op.tick ?? op.phase ?? 0;
  const ph = ((tick % 16) + 16) % 16;
  const bob = ph < 8 ? ph - 4 : 11 - ph;
  const size = Number.isFinite(op.size) ? op.size : 20;
  const style = op.colorCss ?? op.css ?? '#ffd84d';
  return withHighlightStyle(ctx, op, () => {
    const ring = strokeHighlightCircle(ctx, cx, cy, size + 8 + bob, style, 2);
    const triangle = fillHeadlessPointer(ctx, cx, cy, size, bob, style);
    return ring || triangle ? 1 : 0;
  });
}

function paintRoP5Highlight(ctx, op, assets, kind) {
  if (!ctx || !op) return 0;
  const W = op.viewW ?? ctx.canvas?.width ?? ROP5_FIELD_VIEW_W;
  const H = op.viewH ?? ctx.canvas?.height ?? ROP5_FIELD_VIEW_H;
  const { cx, cy } = opTargetCentre(op, W, H);
  const sprPainted = tryPaintHighlightSprite(ctx, op, assets, cx, cy);
  if (sprPainted > 0) return sprPainted;
  const debugPainted = paintRoP5DebugHighlight(ctx, op, cx, cy, kind);
  if (debugPainted > 0) return debugPainted;
  if (!allowsHeadlessHighlight(op, assets, kind)) return 0;
  if (kind === 'tutorial') return paintHeadlessTutorialRing(ctx, op, cx, cy);
  return paintHeadlessObserveRing(ctx, op, cx, cy);
}

/**
 * Observe-mode highlight (`kind: 'observe-hotspot'`): native sprite when
 * mounted or a live sprite cache exists; a minimal ring only in assetless
 * headless stub contexts.
 */
export function paintRoP5ObserveHotspot(ctx, op, assets) {
  return paintRoP5Highlight(ctx, op, assets, 'observe');
}

/**
 * Tutorial pointer (op253, `kind: 'tutorial-icon'`): native sprite draw when
 * mounted or a live sprite cache exists; a minimal ring + pointer only in
 * assetless headless stub contexts.
 */
export function paintRoP5TutorialIcon(ctx, op, assets) {
  return paintRoP5Highlight(ctx, op, assets, 'tutorial');
}

/**
 * Plan the op253 tutorial pointer over a uid target or a field point.
 * `source` = {objects?, plannedElements?, camera?|camX/camY, tick?/phase?}.
 */
function tutorialUid(tut) {
  if (tut.uid != null) return tut.uid;
  if (tut.targetUid != null) return tut.targetUid;
  if (Number.isInteger(tut.target)) return tut.target;
  return tut.target?.uid ?? null;
}

function tutorialObjectCentre(obj, planned, camX, camY) {
  const pl = planned.find((e) => e.index === obj.index || e.uid === obj.uid) ?? null;
  if (pl && Number.isFinite(pl.screenX)) {
    return { cx: pl.screenX + (obj.w ?? pl.w ?? 0) / 2, cy: pl.screenY + (obj.h ?? pl.h ?? 0) / 2 };
  }
  if (Number.isFinite(obj.screenX) && !Number.isFinite(obj.x)) return { cx: obj.screenX, cy: obj.screenY };
  return {
    cx: (obj.x ?? 0) + (obj.w ?? 64) / 2 - camX,
    cy: (obj.y ?? 0) + (obj.h ?? 64) / 2 - camY,
  };
}

function tutorialPointCentre(tut, source, camX, camY) {
  const scr = tut.screenSpace === true || source.screenSpace === true;
  if (Number.isFinite(tut.cx) || Number.isFinite(tut.cy)) {
    return { cx: scr ? tut.cx : tut.cx - camX, cy: scr ? tut.cy : tut.cy - camY };
  }
  if (Number.isFinite(tut.x) || Number.isFinite(tut.y)) {
    return { cx: scr ? tut.x : tut.x - camX, cy: scr ? tut.y : tut.y - camY };
  }
  return null;
}

function tutorialIconOp(tut, source, uid, centre) {
  const tick = tut.tick ?? source.tick ?? source.phase ?? 0;
  return {
    stage: 'tutorial',
    kind: 'tutorial-icon',
    x: Math.round(centre.cx),
    y: Math.round(centre.cy),
    cx: Math.round(centre.cx),
    cy: Math.round(centre.cy),
    uid: uid ?? null,
    tick,
    sprite: tut.sprite ?? null,
    setNo: tut.sprite?.setNo ?? tut.setNo ?? null,
  };
}

export function planRoP5TutorialIcon(tut, source = {}) {
  if (!tut || tut.active === false) return null;
  const objects = source.objects ?? source.field?.elements ?? [];
  const planned = source.plannedElements ?? source.planned ?? [];
  const camX = source.camX ?? source.camera?.x ?? 0;
  const camY = source.camY ?? source.camera?.y ?? 0;
  const uid = tutorialUid(tut);
  const obj = uid != null ? objects.find((o) => o.uid === uid) : null;
  const centre = obj
    ? tutorialObjectCentre(obj, planned, camX, camY)
    : tutorialPointCentre(tut, source, camX, camY);
  if (!centre || !Number.isFinite(centre.cx) || !Number.isFinite(centre.cy)) return null;
  return tutorialIconOp(tut, source, uid, centre);
}

/* ===========================================================================
 *  FIELD VIEW RUNTIME (P5-GB, round 13) — the investigation surface.
 *
 *  Round 12 settled the record underneath this: a `cflSlmField` (0x10c B) built
 *  by `Construct` @0x19690d from `slm.png/1_<slot>.bin`, its element count at
 *  blob+0x10 (base ctor @0x1968a0 `ldr r1,[r5,#0x10]; str r1,[r4,#0x48]`), the
 *  child array at field+0x44, the u16 element offset table at blob+0x24, and
 *  each element's TYPE at element+0xc (ConstructElement @0x196465 `ldrh sl,
 *  [r3,#0xc]`, `sub #1; cmp #9; bhi`, tbb @0x196498 cases 1..10). `parseRoP5Field`
 *  already reads all of it against real bytes.
 *
 *  What the frame draws, per `cGameInGameState::Draw` @0x1515dc (K-scene §1.1):
 *    @0x15163a slm bg/objects  (cSlmEngineController::Draw @0x10cab4 ->
 *             cflSlmField::Draw @0x194788 camera/zoom + cflSlmContainer::Draw
 *             @0x19427c child list, each child's Draw when [child+0x18] set),
 *    @0x15166e GameEvSpClue::DrawClue @0x17fbf4 (clue icons at the [0x2f]
 *             ramp alpha, +5/frame clamp 50 @0x17fb8a),
 *    @0x1516a4 DrawCursorMot @0x14f2f4 (the item/hand cursor sprite),
 *  with the CAMERA (`cflCameraCtrl::SetZoom` @0x194588) translating the field
 *  plane (a room is 1536/1650 x 768, the viewport 960 x 640) and
 *  `GameSwitch::SetShake` @0x10cf10 jittering it (op93 `field-shake`).
 *
 *  The "room" is the field's OWN large sprite element (e.g. field 0 = sprite
 *  set 72 at (0,0), whose art is a 6-tile 512x512 mosaic totalling 1536x768;
 *  field 1 = set 73, 10 tiles) plus the small (64x64) interactive object
 *  sprites. The object opcodes the VM publishes (field-move ops 84..89/92/94
 *  -> SetMoveFieldEvent; obj ops 127..129 -> procEvent @0x10d35a, whose done
 *  rule is `roP5ProcObjEventDone`) mutate THIS surface: they show/hide an
 *  object, change its motion (dataIdx), and fade it. This module models that
 *  runtime state as pure data and folds it back into the plan/paint so the
 *  composer shows the room, the objects at their positions, and the clue +
 *  cursor the frame draws at @0x15166e/@0x1516a4, all under the camera.
 *
 *  Op->element targeting is the VM/host's job (the settled records own which
 *  opcode reaches which element id); these reducers take an already-resolved
 *  target (uid or array index) so the render surface never invents an operand.
 *  =========================================================================== */

/** Per-frame fade step for a field object fade (`cflSlmImage::ProcChangeFade`
 *  @0x1960d8 / `cflSlmSimpleImage::ProcChangeFade` @0x196658 sweep the level a
 *  fixed delta per DRAW toward the target; the field uses the same 10/frame
 *  step the close-up ramp uses @0x141e84 — engine parity, cited once). */
export const ROP5_FIELD_FADE_STEP = 10;

/**
 * Build the live field-view model from a parsed field (or raw blob). Objects
 * are indexed by element array index and addressed by uid; triggers get a
 * runtime entry too (visibility gates the hit-test). Pure data, no assets.
 *
 * @param {Uint8Array|object} fieldOrBytes parsed `parseRoP5Field` result or blob
 * @param {{viewW?:number, viewH?:number, zoomPct?:number, centerOrigin?:boolean, fitBackdrop?:boolean,
 *   assets?:object, spriteSet?:Function|object, imageSize?:Function}} [opts]
 *   assets/spriteSet/imageSize, when supplied, are kept on the view as the
 *   painted-footprint source for plan culling (issue #07).
 */
export function createRoP5FieldView(fieldOrBytes, opts = {}) {
  const field = fieldOrBytes && fieldOrBytes.elements
    ? fieldOrBytes
    : parseRoP5Field(fieldOrBytes);
  const viewW = opts.viewW ?? ROP5_FIELD_VIEW_W;
  const viewH = opts.viewH ?? ROP5_FIELD_VIEW_H;
  // Default playable camera: the spawn point is the top-left camera at
  // 100% zoom (clamped to the field). Only an explicit `centerOrigin`
  // request reproduces the bare pre-`ShowField` SLM constructor, whose
  // spawn is centre-origin and whose zoom member is zero-initialised
  // until a SetZoom/ShowField leg sets it (`GetPosition` scales element
  // positions by zoom/100, collapsing them to the parent centre; that
  // zero-zoom collapse is honoured by `fieldElemScreenPos`).
  const camera = opts.fitBackdrop === true
    ? createBackdropCamera(field, viewW, viewH)
    : opts.centerOrigin === true
    ? createRoP5FieldCamera(
        field.initialX - Math.round(viewW / 2),
        field.initialY - Math.round(viewH / 2),
        { viewW, viewH, zoomPct: opts.zoomPct ?? 0 },
      )
    : createRoP5FieldCamera(field.initialX, field.initialY, {
        viewW, viewH, fieldW: field.width, fieldH: field.height, zoomPct: opts.zoomPct ?? 100,
      });
  const objects = [];
  const byUid = new Map();
  field.elements.forEach((el, index) => {
    const kind = el.type === 4 ? 'sprite'
      : (el.type === 8 || el.type === 3) ? 'image'
        : el.type === 7 ? 'rect'
          : el.type === 5 ? 'trigger' : 'other';
    const obj = {
      index,
      uid: el.uid,
      kind,
      type: el.type,
      x: el.x,
      y: el.y,
      w: el.w,
      h: el.h,
      setNo: el.setNo ?? null,
      // sprite motion / image imgNo are the same "which frame" slot per type
      motion: el.motion ?? el.imgNo ?? 0,
      baseMotion: el.motion ?? el.imgNo ?? 0,
      loop: 1,
      cutIdx: 0,
      tick: 0,
      motionDone: true,
      visible: true,
      fade: 100,
      fadeTarget: 100,
      fadeStep: 0,
      fadeDone: true,
      fadeTo: 100,
      shake: null,
      doorOpen: false,
      doorAnim: null,
      observable: true,
      pendingTicks: 0,
      animating: false,
      fading: false,
      eventActive: false,
      eventMode: null,
      eventFramesLeft: 0,
      eventId: el.eventId ?? el.id,
      word0: el.word0 ?? 0,
      action: el.action ?? 0,
      armed: el.armed ?? 0,
      event: Number.isInteger(el.event) ? el.event : null,
      collision: el.collision ?? null,
      trigU44: el.trigU44 === true,
      door: el.door === true,
    };
    objects.push(obj);
    if (Number.isInteger(el.uid) && !byUid.has(el.uid)) byUid.set(el.uid, index);
  });
  const view = {
    field,
    camera,
    viewW,
    viewH,
    objects,
    byUid,
    clues: [],
    cursor: null,
  };
  // Optional painted-footprint resolvers for the plan cull (#07): only
  // attached when supplied, so the bare view shape is unchanged.
  if (opts.assets != null) view.assets = opts.assets;
  if (opts.spriteSet != null) view.spriteSet = opts.spriteSet;
  if (opts.imageSize != null) view.imageSize = opts.imageSize;
  return view;
}

/** Resolve an object target (uid number or element array index) to an index.
 *  uid wins when it exists (the engine addresses elements by their event id);
 *  otherwise the raw integer is treated as an array index. -> index | -1. */
export function roP5FieldObjectIndex(view, target) {
  if (!view || !Number.isFinite(target)) return -1;
  const t = target | 0;
  if (view.byUid && view.byUid.has(t)) return view.byUid.get(t);
  if (Array.isArray(view.objects)) {
    for (let i = 0; i < view.objects.length; i += 1) {
      if (view.objects[i]?.uid === t) return i;
    }
    if (t >= 0 && t < view.objects.length) return t;
  }
  return -1;
}

function withObject(view, index, patch) {
  const objects = view.objects.slice();
  objects[index] = { ...objects[index], ...patch };
  return { ...view, objects };
}

/**
 * Show / hide a field object (`SetMoveFieldEvent` family visibility leg; the
 * trigger arm also gates the hit-test, so a hidden trigger stops answering).
 * Returns a fresh view; an unresolved target is a silent no-op (the reducer
 * never throws out of the frame loop — INVARIANT: nothing reachable throws).
 */
export function roP5FieldSetObjectVisible(view, target, visible) {
  const i = roP5FieldObjectIndex(view, target);
  if (i < 0) return view;
  return withObject(view, i, { visible: visible !== false });
}

/**
 * Change a field object's MOTION (`cflSlmSprite::ProcChangeMot` @0x1962cc — the
 * type-4 arm of procEvent @0x10d35a; the poll runs until the sprite reaches its
 * list end). Sets the current motion/dataIdx, resets the anim, and flags it
 * `animating` so `roP5FieldPendingObjects` reports it until the host (which owns
 * the cutData) marks it settled. An out-of-range dataIdx is the engine's
 * "keep" (`ChangeAction` @0x1814ac) — motion is retained, not invented.
 */
export function roP5FieldSetObjectMotion(view, target, motion) {
  const i = roP5FieldObjectIndex(view, target);
  if (i < 0) return view;
  const m = motion | 0;
  const cur = view.objects[i].motion;
  if (m === cur) return view; // no change -> nothing to poll
  // op127/op129 one-shot motions poll until the cut list ends: loop 0,
  // cut/tick restart, motionDone cleared (stepRoP5FieldView drives them).
  return withObject(view, i, {
    motion: m, loop: 0, cutIdx: 0, tick: 0, pendingTicks: 0, motionDone: false, animating: true,
  });
}

/**
 * Fade a field object toward `level` (0..100) — the type-3/8 ProcChangeFade
 * arm of procEvent (@0x1960d8/@0x196658). The step runs in
 * `roP5FieldStepObjects`; the object flags `fading` until it reaches the target.
 */
export function roP5FieldFadeObject(view, target, level) {
  const i = roP5FieldObjectIndex(view, target);
  if (i < 0) return view;
  const to = Math.max(0, Math.min(100, level | 0));
  const fade = clampFieldFade(view.objects[i].fade ?? 100);
  const fadeDone = fade === to;
  if (fadeDone && !view.objects[i].fading && view.objects[i].fadeDone !== false) return view;
  return withObject(view, i, {
    fadeTarget: to, fadeTo: to, fadeStep: view.objects[i].fadeStep ?? 0, fadeDone, fading: !fadeDone,
  });
}

function clampFieldFade(v) {
  const n = Number.isFinite(v) ? v : 100;
  return Math.max(0, Math.min(100, n));
}

function objMoveDataFromPayload(cur, payload) {
  const x1 = Number.isFinite(payload.x1) ? payload.x1 : (cur.x ?? 0);
  const y1 = Number.isFinite(payload.y1) ? payload.y1 : (cur.y ?? 0);
  const x2 = Number.isFinite(payload.x2) ? payload.x2 : x1;
  const y2 = Number.isFinite(payload.y2) ? payload.y2 : y1;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  return {
    x1, y1, x2, y2,
    vx: dist > 0 ? dx / dist : 0,
    vy: dist > 0 ? dy / dist : 0,
    dist,
    traveled: 0,
    delay: Math.max(0, Math.trunc(Number.isFinite(payload.delay) ? payload.delay : 0)),
    loop: payload.loop === 0 ? 0 : 1,
    tick: 0,
    done: dist <= 0,
  };
}

/** op134 `SetEventMoveData`: arm/clear one object's 1px-per-cadence move. */
export function rop5FieldSetObjMove(view, payload = {}) {
  const idx = roP5FieldObjectIndex(view, payload?.uid);
  if (idx < 0) return view;
  if (payload?.enabled === 0 || payload?.enabled === false) {
    return withObject(view, idx, { moveData: null });
  }
  const cur = view.objects[idx];
  const moveData = objMoveDataFromPayload(cur, payload);
  return withObject(view, idx, { x: moveData.x1, y: moveData.y1, moveData });
}

function stepFieldObjectMoveData(o) {
  const md = o?.moveData;
  if (!md || md.done) return o;
  const delay = Math.max(0, Math.trunc(Number.isFinite(md.delay) ? md.delay : 0));
  const tick = (Number.isFinite(md.tick) ? md.tick : 0) + 1;
  if (tick < delay + 1) return { ...o, moveData: { ...md, tick } };
  const traveled = (Number.isFinite(md.traveled) ? md.traveled : 0) + 1;
  if (!(md.dist > 0) || traveled >= md.dist) {
    if (md.loop !== 0 && md.dist > 0) {
      return { ...o, x: md.x1, y: md.y1, moveData: { ...md, traveled: 0, tick: 0 } };
    }
    return {
      ...o, x: md.x2, y: md.y2,
      moveData: { ...md, traveled: md.dist, tick: 0, done: true },
    };
  }
  return {
    ...o,
    x: md.x1 + md.vx * traveled,
    y: md.y1 + md.vy * traveled,
    moveData: { ...md, traveled, tick: 0 },
  };
}

function isSpriteObject(o) {
  return o?.type === 4 || o?.kind === 'sprite'
    || (o?.type == null && o?.kind == null && o?.setNo != null);
}

function isFieldObjEventType(o) {
  return o?.type === 3 || o?.type === 4 || o?.type === 8;
}

function fieldObjectEventCountdownPending(o) {
  return o?.eventActive === true
    || (Number.isInteger(o?.eventFramesLeft) && o.eventFramesLeft > 0);
}

function fieldObjectLegacyMotionPending(o) {
  return isSpriteObject(o) && o.visible !== false && o.loop === 0 && fieldObjectMotionPending(o);
}

/**
 * The `pending` view of procEvent @0x10d35a: every element with an in-flight
 * motion or fade, as `{type, done}`. The type drives the tbb @0x10d382 arm
 * (3/8 -> fade, 4 -> motion, 5 -> trigger instantly done). `roP5FieldStepObjects`
 * clears the flags as each element settles; when nothing is pending the AND
 * at @0x10d398 completes and the obj/field park releases.
 */
export function roP5FieldPendingObjects(view) {
  const pending = [];
  for (const o of view?.objects ?? []) {
    if (!isFieldObjEventType(o)) continue;
    if (fieldObjectEventCountdownPending(o)) {
      const kind = o.eventMode === 0 || o.eventMode === 1 ? 'fade' : 'motion';
      pending.push({ type: o.type, kind, done: false });
      continue;
    }
    if (fieldObjectLegacyMotionPending(o)) pending.push({ type: o.type, kind: 'motion', done: false });
    if (fieldObjectFadePending(o)) pending.push({ type: o.type, kind: 'fade', done: false });
  }
  return pending;
}

function fieldObjectMotionPending(o) {
  return o?.animating === true || o?.motionDone === false;
}

function fieldObjectFadePending(o) {
  return o?.fading === true || o?.fadeDone === false;
}

function fieldObjectPending(o) {
  if (!isFieldObjEventType(o)) return false;
  if (fieldObjectEventCountdownPending(o)) return true;
  if (fieldObjectFadePending(o)) return true;
  return fieldObjectLegacyMotionPending(o);
}

/**
 * The `gs.objEventPending` shape for `pollObjEvent127` (procEvent
 * @0x10d35a): one `{type, done}` per object still in motion or fade.
 * Only types 3/4/8 can be pending (type 5 triggers are instantly done);
 * the bounded `eventFramesLeft` countdown lane always counts, while the
 * legacy direct setters count only a visible loop-0 sprite motion or a
 * fade in flight.
 */
export function rop5FieldObjEventPending(view) {
  const pending = [];
  for (const o of view?.objects ?? []) {
    if (fieldObjectPending(o)) {
      pending.push({ type: o.type, done: false });
    }
  }
  return pending;
}

/**
 * Advance the field runtime ONE frame: fades sweep toward their target at
 * +/-ROP5_FIELD_FADE_STEP and clear `fading` on arrival. Motion is cleared by
 * the host through `settled` (a Set/array of element indices whose sprite
 * reached its list end — the cutData-dependent part the render layer cannot
 * resolve alone), exactly like the QTE/flashlight split. Never throws.
 * @param {number[]|Set<number>} [opts.settled] indices whose motion finished
 */
export function roP5FieldStepObjects(view, { settled = null } = {}) {
  const doneSet = settled instanceof Set ? settled : new Set(settled ?? []);
  let changed = false;
  const objects = view.objects.map((o) => {
    let next = o;
    if (o.animating && doneSet.has(o.index)) {
      next = { ...next, animating: false, motionDone: true };
      changed = true;
    }
    if (next.fading) {
      if (next.fade < next.fadeTo) {
        const f = Math.min(next.fadeTo, next.fade + ROP5_FIELD_FADE_STEP);
        next = { ...next, fade: f, fading: f < next.fadeTo, fadeDone: f >= next.fadeTo };
      } else if (next.fade > next.fadeTo) {
        const f = Math.max(next.fadeTo, next.fade - ROP5_FIELD_FADE_STEP);
        next = { ...next, fade: f, fading: f > next.fadeTo, fadeDone: f <= next.fadeTo };
      } else {
        next = { ...next, fading: false, fadeDone: true };
      }
      changed = true;
    }
    return next;
  });
  return changed ? { ...view, objects } : view;
}

/** Bounded fallback (ticks) while a sprite set is still loading
 *  (`spriteSetLookup` -> undefined): a pending motion always settles. */
export const ROP5_FIELD_OBJECT_PENDING_TICK_LIMIT = 30;

function normalizeSpriteLookup(arg) {
  if (arg && typeof arg === 'object' && !(arg instanceof Map)
    && ('spriteSetLookup' in arg || 'spriteSet' in arg)) {
    return arg.spriteSetLookup ?? arg.spriteSet ?? null;
  }
  return arg ?? null;
}

function lookupSpriteSetForStep(lookup, setNo) {
  if (lookup == null) return { provided: false, set: null, loading: false };
  let set;
  if (typeof lookup === 'function') set = lookup(setNo);
  else if (typeof lookup.get === 'function') set = lookup.get(setNo);
  else set = lookup[setNo];
  return { provided: true, set: set ?? null, loading: set === undefined };
}

function fieldSpriteCuts(set, o) {
  const data = set?.spriteDatas?.[o.motion] ?? set?.datas?.[o.motion] ?? null;
  return Array.isArray(data?.cuts) ? data.cuts : [];
}

function stepMultiCutFieldObject(o, cuts, loop) {
  const len = cuts.length;
  let cur = Number.isInteger(o.cutIdx) ? o.cutIdx : 0;
  if (cur < 0 || cur >= len) cur = 0;
  const durRaw = cuts[cur]?.duration;
  const dur = Number.isFinite(durRaw) ? durRaw : 0;
  const tick = (Number.isFinite(o.tick) ? o.tick : 0) + 1;
  if (tick <= dur) return tick === o.tick ? o : { ...o, tick, cutIdx: cur, pendingTicks: 0 };
  let nextIdx = cur + 1;
  let { motionDone, animating } = o;
  if (nextIdx >= len) {
    if (loop === 0) {
      nextIdx = len - 1;
      motionDone = true;
      animating = false;
    } else {
      nextIdx %= len;
    }
  } else if (loop === 0 && nextIdx === len - 1) {
    motionDone = true;
    animating = false;
  }
  return { ...o, cutIdx: nextIdx, tick: 0, pendingTicks: 0, motionDone, animating };
}

function stepFieldObjectMotion(o, lookup) {
  if (o.visible === false) return o;
  if (!isSpriteObject(o)) return o;
  const pending = fieldObjectMotionPending(o);
  const loop = o.loop === 0 ? 0 : 1;
  const res = lookupSpriteSetForStep(lookup, o.setNo);
  if (res.loading) {
    if (!pending) return o;
    const pendingTicks = (Number.isFinite(o.pendingTicks) ? o.pendingTicks : 0) + 1;
    const done = pendingTicks >= ROP5_FIELD_OBJECT_PENDING_TICK_LIMIT;
    return {
      ...o,
      tick: (Number.isFinite(o.tick) ? o.tick : 0) + 1,
      pendingTicks,
      motionDone: done ? true : o.motionDone,
      animating: done ? false : o.animating,
    };
  }
  const cuts = fieldSpriteCuts(res.set, o);
  if (cuts.length > 1) return stepMultiCutFieldObject(o, cuts, loop);
  if (!pending) return o;
  return { ...o, cutIdx: 0, pendingTicks: 0, motionDone: true, animating: false };
}

function stepFieldObjectFade(o) {
  const fade = clampFieldFade(o.fade ?? 100);
  const target = clampFieldFade(o.fadeTarget ?? o.fadeTo ?? fade);
  const active = fade !== target || o.fadeDone === false || o.fading === true;
  if (!active) {
    const settled = o.fade === fade && o.fadeTarget === target && o.fadeDone === true;
    return settled ? o : { ...o, fade, fadeTarget: target, fadeTo: target, fadeDone: true, fading: false };
  }
  const stepRaw = o.fadeStep;
  const step = Number.isFinite(stepRaw) && stepRaw > 0 ? stepRaw : ROP5_FIELD_FADE_STEP;
  const f = fade < target ? Math.min(target, fade + step) : Math.max(target, fade - step);
  const fadeDone = f === target;
  let { visible } = o;
  if (f === 0) visible = false;
  else if (fade === 0 && f > 0) visible = true;
  return {
    ...o, fade: f, fadeTarget: target, fadeTo: target,
    fadeStep: o.fadeStep ?? 0, fadeDone, fading: !fadeDone, visible,
  };
}

function fieldObjEventFadeStep(next, orig) {
  if (Number.isFinite(next.fadeStep) && next.fadeStep > 0) return next.fadeStep;
  return Math.max(1, Math.trunc(100 / Math.max(1, orig)));
}

function stepFieldObjEventHide(next, left, orig) {
  if (left <= 0) {
    return {
      ...next, visible: false, fade: 0, fadeTarget: 0, fadeTo: 0, fadeStep: 0, fadeDone: true,
      fading: false, eventActive: false, eventMode: null, eventFramesLeft: 0, animating: false, motionDone: true,
    };
  }
  const fade = clampFieldFade(next.fade ?? 100);
  const nextFade = Math.max(0, fade - fieldObjEventFadeStep(next, orig));
  return {
    ...next, visible: true, fade: nextFade, fadeDone: false, fading: true, eventFramesLeft: left,
  };
}

function stepFieldObjEventShow(next, left, orig) {
  if (left <= 0) {
    return {
      ...next, visible: true, fade: 100, fadeTarget: 100, fadeTo: 100, fadeStep: 0, fadeDone: true,
      fading: false, eventActive: false, eventMode: null, eventFramesLeft: 0, animating: false, motionDone: true,
    };
  }
  const fade = clampFieldFade(next.fade ?? 100);
  const nextFade = Math.min(100, fade + fieldObjEventFadeStep(next, orig));
  return {
    ...next, visible: true, fade: nextFade, fadeDone: false, fading: true, eventFramesLeft: left,
  };
}

/**
 * The bounded `[el+0xcc]` countdown lane (SetChangeObjMot @0x10d28c):
 * runs BEFORE any `visible === false` bailout (the motion step above is
 * not its gate), so a hidden or looping object still settles in exactly
 * `fadeFrames` ticks. With no active countdown, the legacy fade sweep runs.
 */
function stepFieldObjEvent(next) {
  if (!fieldObjectEventCountdownPending(next)) return stepFieldObjectFade(next);
  const orig = Number.isFinite(next.eventFramesLeft) ? next.eventFramesLeft : 0;
  const left = Math.max(0, orig - 1);
  if (next.eventMode === 0) return stepFieldObjEventHide(next, left, orig);
  if (next.eventMode === 1) return stepFieldObjEventShow(next, left, orig);
  if (left <= 0) {
    return {
      ...next, fadeDone: true, fading: false, eventActive: false, eventMode: null,
      eventFramesLeft: 0, animating: false, motionDone: true,
    };
  }
  return { ...next, eventFramesLeft: left };
}

const FIELD_SHAKE_COUNT_KEYS = Object.freeze([
  'timer', 'ticks', 'ticksLeft', 'remaining', 'count', 'frames', 'duration', 'left',
]);

function stepFieldObjectShake(o) {
  const s = o.shake;
  if (!s || typeof s !== 'object') return o;
  let key = null;
  for (const k of FIELD_SHAKE_COUNT_KEYS) {
    if (Number.isFinite(s[k])) { key = k; break; }
  }
  if (!key) return o;
  const nextVal = s[key] - 1;
  if (nextVal <= 0) return { ...o, shake: null };
  return { ...o, shake: { ...s, [key]: nextVal } };
}

function fieldObjectShakeOffset(o) {
  const s = o?.shake;
  if (!s) return { dx: 0, dy: 0 };
  if (typeof s === 'number') return { dx: s, dy: s };
  const dx = s.dx ?? s.x ?? s.amp ?? 0;
  const dy = s.dy ?? s.y ?? s.amp ?? 0;
  return {
    dx: Number.isFinite(dx) ? dx : 0,
    dy: Number.isFinite(dy) ? dy : 0,
  };
}

const ROP5_DOOR_SPRITE_SET = 6;
const ROP5_DOOR_ANIM = Object.freeze({
  appear: Object.freeze({ phase: 'appear', dataIdx: 8, cutCount: 12 }),
  loop: Object.freeze({ phase: 'loop', dataIdx: 7, cutCount: 36 }),
  disappear: Object.freeze({ phase: 'disappear', dataIdx: 9, cutCount: 12 }),
});

function doorStartAnim(phase) {
  const spec = ROP5_DOOR_ANIM[phase];
  return {
    phase: spec.phase,
    state: spec.phase,
    setNo: ROP5_DOOR_SPRITE_SET,
    dataIdx: spec.dataIdx,
    cutIdx: 0,
    tick: 0,
    cutCount: spec.cutCount,
    count: spec.cutCount,
  };
}

function doorCutsFor(dataIdx, lookup) {
  const res = lookupSpriteSetForStep(lookup, ROP5_DOOR_SPRITE_SET);
  const data = res.set?.spriteDatas?.[dataIdx] ?? res.set?.datas?.[dataIdx] ?? null;
  return Array.isArray(data?.cuts) && data.cuts.length > 0 ? data.cuts : null;
}

function doorAnimPhase(anim) {
  if (anim.phase) return anim.phase;
  if (anim.state) return anim.state;
  if (anim.dataIdx === 8) return 'appear';
  if (anim.dataIdx === 7) return 'loop';
  if (anim.dataIdx === 9) return 'disappear';
  return null;
}

function advanceDoorAnim(anim, lookup) {
  const phase = doorAnimPhase(anim);
  const cuts = doorCutsFor(anim.dataIdx, lookup);
  const count = cuts ? cuts.length : (anim.cutCount ?? anim.count ?? ROP5_DOOR_ANIM[phase]?.cutCount ?? 1);
  const tick0 = Number.isFinite(anim.tick) ? anim.tick : 0;
  const tick = tick0 + 1;
  const durRaw = cuts ? cuts[anim.cutIdx ?? 0]?.duration : 0;
  const dur = Number.isFinite(durRaw) ? durRaw : 0;
  if (tick <= dur) return { ...anim, tick, cutCount: count, count };
  const nextCut = (Number.isFinite(anim.cutIdx) ? anim.cutIdx : 0) + 1;
  if (nextCut < count) {
    return { ...anim, tick: 0, cutIdx: nextCut, cutCount: count, count };
  }
  if (phase === 'appear') return doorStartAnim('loop');
  if (phase === 'loop') return { ...anim, tick: 0, cutIdx: 0, cutCount: count, count };
  return null;
}

/** Advance one door object's open/close animation (`SET_6:8 -> 7 -> 9`). */
export function stepRoP5DoorAnim(obj, lookup = null) {
  if (!obj || obj.door !== true) return obj;
  const open = obj.doorOpen === true;
  let anim = obj.doorAnim && typeof obj.doorAnim === 'object' ? obj.doorAnim : null;
  if (!anim) {
    if (!open) return obj.doorAnim === null ? obj : { ...obj, doorAnim: null };
    anim = doorStartAnim('appear');
  } else {
    const phase = doorAnimPhase(anim);
    if (open && (phase === 'disappear' || phase === null)) anim = doorStartAnim('appear');
    else if (!open && (phase === 'appear' || phase === 'loop')) anim = doorStartAnim('disappear');
    else if (!open && phase !== 'disappear') return { ...obj, doorAnim: null };
  }
  const next = advanceDoorAnim(anim, normalizeSpriteLookup(lookup));
  return { ...obj, doorAnim: next };
}

/**
 * Advance the live field view ONE frame (pure): visible type-4 sprite
 * motions walk their cut list (native durations, `NextCut` @0x192977),
 * fades sweep to `fadeTarget`, shakes count down. A still-loading sprite
 * set (`undefined` from the lookup) settles via the bounded pending tick.
 */
export function stepRoP5FieldView(view, spriteSetLookup) {
  if (!view || !Array.isArray(view.objects)) return view;
  const lookup = normalizeSpriteLookup(spriteSetLookup);
  let changed = false;
  const objects = view.objects.map((o) => {
    let next = stepFieldObjectMotion(o, lookup);
    next = stepFieldObjectMoveData(next);
    next = stepFieldObjEvent(next);
    next = stepFieldObjectShake(next);
    next = stepRoP5DoorAnim(next, lookup);
    if (next !== o) changed = true;
    return next;
  });
  return changed ? { ...view, objects } : view;
}

/** The obj/field poll done flag (procEvent @0x10d35a / @0x110344, K §8,
 *  roP5ProcObjEventDone): done once nothing is in flight. */
export function roP5FieldPollDone(view) {
  return rop5ProcObjEventDone(roP5FieldPendingObjects(view)).done;
}

// ---------------------------------------------------------------------------
//  Camera / events the field view consumes (task #3: camera, bgeffect, goal).
// ---------------------------------------------------------------------------

/**
 * Pan the camera so `tx,ty` (FIELD coords) sit at the viewport centre, clamped
 * to the field bounds — the `cflCameraCtrl` follow that the focus ops drive
 * (op90/91 `ProcCameraFocus` @0x10d454). Pure: returns a fresh view.
 */
export function roP5FieldCameraFocus(view, tx, ty) {
  const cam = view.camera;
  const next = { ...cam, focusTarget: null };
  next.x = Math.round(tx - cam.viewW / 2);
  next.y = Math.round(ty - cam.viewH / 2);
  clampRoP5FieldCamera(next, view.field.width, view.field.height);
  return { ...view, camera: next };
}

/** Per-frame camera pan step (px/axis) for a scripted focus move. */
export const ROP5_FIELD_CAMERA_PAN_STEP = 48;

/**
 * Arm a smooth pan toward `tx,ty` (FIELD coords): the clamped destination
 * camera origin is stored as `camera.focusTarget` and `rop5FieldCameraStep`
 * walks the live camera there over successive frames (op90 `CameraFocusOn`
 * @0x10d3c0 -> `ProcCameraFocus` @0x10d454 poll). Pure: fresh view.
 */
function scrollLockBoundsFor(view, mode, halfW, halfH) {
  const cam = view.camera ?? {};
  const viewW = cam.viewW ?? view.viewW ?? ROP5_FIELD_VIEW_W;
  const viewH = cam.viewH ?? view.viewH ?? ROP5_FIELD_VIEW_H;
  const fieldW = view.field?.width;
  const fieldH = view.field?.height;
  const cx = (cam.x ?? 0) + viewW / 2;
  const cy = (cam.y ?? 0) + viewH / 2;
  const hw = Math.abs(Number.isFinite(halfW) ? halfW : 0);
  const hh = Math.abs(Number.isFinite(halfH) ? halfH : 0);
  const lock = { mode, minX: null, maxX: null, minY: null, maxY: null };
  if (mode & 1) {
    let lo = cx - hw;
    let hi = cx + hw;
    if (Number.isFinite(fieldW)) {
      lo = Math.max(0, Math.min(fieldW, lo));
      hi = Math.max(0, Math.min(fieldW, hi));
    }
    lock.minX = lo;
    lock.maxX = Math.max(lo, hi);
  }
  if (mode & 2) {
    let lo = cy - hh;
    let hi = cy + hh;
    if (Number.isFinite(fieldH)) {
      lo = Math.max(0, Math.min(fieldH, lo));
      hi = Math.max(0, Math.min(fieldH, hi));
    }
    lock.minY = lo;
    lock.maxY = Math.max(lo, hi);
  }
  return lock;
}

/** op254 `SetScrollLock`: structured per-axis camera range around the view centre. */
export function rop5FieldSetScrollLock(view, mode, halfW, halfH) {
  if (!view) return view;
  const m = Number.isFinite(mode) ? (mode | 0) : 0;
  if (m === 0) return { ...view, scrollLock: null };
  return { ...view, scrollLock: scrollLockBoundsFor(view, m, halfW, halfH) };
}

function clampPointToScrollLock(lock, tx, ty) {
  let x = tx;
  let y = ty;
  if (Number.isFinite(x) && Number.isFinite(lock?.minX)) x = Math.max(lock.minX, x);
  if (Number.isFinite(x) && Number.isFinite(lock?.maxX)) x = Math.min(lock.maxX, x);
  if (Number.isFinite(y) && Number.isFinite(lock?.minY)) y = Math.max(lock.minY, y);
  if (Number.isFinite(y) && Number.isFinite(lock?.maxY)) y = Math.min(lock.maxY, y);
  return { x, y };
}

function clampCameraToScrollLock(cam, lock, viewW, viewH) {
  if (!lock) return cam;
  const pt = clampPointToScrollLock(lock, (cam.x ?? 0) + viewW / 2, (cam.y ?? 0) + viewH / 2);
  cam.x = Math.round(pt.x - viewW / 2);
  cam.y = Math.round(pt.y - viewH / 2);
  return cam;
}

function clampedCameraDest(view, tx, ty) {
  const cam = view.camera;
  const viewW = cam.viewW ?? view.viewW ?? ROP5_FIELD_VIEW_W;
  const viewH = cam.viewH ?? view.viewH ?? ROP5_FIELD_VIEW_H;
  const pt = clampPointToScrollLock(view.scrollLock, tx, ty);
  const dest = {
    x: Math.round(pt.x - viewW / 2), y: Math.round(pt.y - viewH / 2), viewW, viewH,
  };
  clampRoP5FieldCamera(dest, view.field.width, view.field.height);
  return { x: dest.x, y: dest.y };
}

/** Drag the camera by (dx, dy) in camera-origin pixels, respecting scroll lock. */
export function rop5FieldDragBy(view, dx, dy) {
  if (!view?.camera || !view?.field) return view;
  const cam = { ...view.camera };
  const viewW = cam.viewW ?? view.viewW ?? ROP5_FIELD_VIEW_W;
  const viewH = cam.viewH ?? view.viewH ?? ROP5_FIELD_VIEW_H;
  cam.x = (cam.x ?? 0) + (Number.isFinite(dx) ? dx : 0);
  cam.y = (cam.y ?? 0) + (Number.isFinite(dy) ? dy : 0);
  cam.focusTarget = null;
  clampRoP5FieldCamera(cam, view.field.width, view.field.height);
  clampCameraToScrollLock(cam, view.scrollLock, viewW, viewH);
  clampRoP5FieldCamera(cam, view.field.width, view.field.height);
  return { ...view, camera: cam };
}

function cameraZoomPct(cam) {
  if (Number.isFinite(cam?.zoomPct)) return cam.zoomPct;
  if (Number.isFinite(cam?.zoom)) return cam.zoom * 100;
  return 100;
}

function clampZoomPct(v) {
  const n = Number.isFinite(v) ? v : 100;
  return Math.max(1, Math.min(1000, Math.round(n)));
}

export function rop5FieldCameraFocusTarget(view, tx, ty) {
  if (!view?.camera || !view?.field) return view;
  const cam = { ...view.camera };
  cam.focusTarget = clampedCameraDest(view, tx, ty);
  return { ...view, camera: cam };
}

function normalizeFieldEaseMode(easeMode) {
  const n = Number.isFinite(easeMode) ? Math.trunc(easeMode) : 0;
  return n >= 0 && n <= 3 ? n : 0;
}

function initialEaseSpeed(mode) {
  if (mode === 2) return 30;
  if (mode === 1 || mode === 3) return 2;
  return null;
}

/**
 * Smooth pan (op84..87 `SetMoveFieldEvent`): arm `focusTarget` at the
 * clamped destination for field point (tx, ty) with a per-frame `speed`
 * (px/axis) and native easing mode 0..3; `rop5FieldCameraStep` walks
 * the camera there. `speed <= 0` snaps on the first step.
 */
export function rop5FieldCameraMove(view, tx, ty, speed, easeMode = 0) {
  if (!view?.camera || !view?.field) return view;
  if (!Number.isFinite(tx) || !Number.isFinite(ty)) return view;
  const cam = { ...view.camera };
  const mode = normalizeFieldEaseMode(easeMode);
  const rawSpeed = Number.isFinite(speed) ? speed : ROP5_FIELD_CAMERA_PAN_STEP;
  cam.focusTarget = clampedCameraDest(view, tx, ty);
  cam.moveEase = mode;
  cam.moveTick = 0;
  cam.moveStart = { x: cam.x ?? 0, y: cam.y ?? 0 };
  cam.moveSpeed = initialEaseSpeed(mode) ?? rawSpeed;
  cam.moveSnap = Number.isFinite(speed) && speed <= 0;
  return { ...view, camera: cam };
}

/**
 * Instant snap (op88 `SetJumpFieldEvent`): place the camera so field point
 * (tx, ty) sits at the viewport centre, clamped, clearing any armed pan.
 */
export function rop5FieldCameraJump(view, tx, ty) {
  if (!view?.camera || !view?.field) return view;
  if (!Number.isFinite(tx) || !Number.isFinite(ty)) return view;
  const dest = clampedCameraDest(view, tx, ty);
  const cam = {
    ...view.camera, x: dest.x, y: dest.y, focusTarget: null,
    moveSpeed: 0, moveEase: 0, moveTick: 0, moveSnap: false, moveStart: null,
  };
  return { ...view, camera: cam };
}

/** Per-frame zoom step (percent) when `SetZoom` carries no explicit speed. */
export const ROP5_FIELD_ZOOM_STEP = 10;

/**
 * Zoom target + per-frame step (op89 `SetZoomFieldEvent`): records
 * `zoomTarget`/`zoomStep` (% per frame); `rop5FieldCameraStep`
 * interpolates `zoomPct`, snapping when speed <= 0 or skip is set.
 */
export function rop5FieldCameraSetZoom(view, zoomPct, speed) {
  if (!view?.camera) return view;
  const cam = { ...view.camera };
  const target = clampZoomPct(zoomPct);
  const explicit = Number.isFinite(speed);
  if (explicit && speed <= 0) {
    cam.zoomPct = target;
    cam.zoom = target / 100;
    cam.zoomTarget = null;
    cam.zoomStep = 0;
    cam.zoomSnap = false;
    return { ...view, camera: cam };
  }
  cam.zoomPct = cameraZoomPct(cam);
  cam.zoom = cam.zoomPct / 100;
  cam.zoomTarget = target;
  cam.zoomStep = explicit ? speed : 0;
  cam.zoomSnap = false;
  return { ...view, camera: cam };
}

/** True while a pan or zoom interpolation is in flight (the field poll). */
export function rop5FieldCameraBusy(view) {
  const cam = view?.camera;
  return !!(cam?.focusTarget || cam?.zoomTarget != null);
}

function panAxisStep(cur, dest, step) {
  const d = dest - cur;
  if (Math.abs(d) <= step) return dest;
  return cur + Math.sign(d) * step;
}

function movePassedTwoThirds(cam, target) {
  const start = cam.moveStart;
  if (!start) return false;
  const total = Math.hypot(target.x - start.x, target.y - start.y);
  if (!(total > 0)) return true;
  const remain = Math.hypot(target.x - (cam.x ?? 0), target.y - (cam.y ?? 0));
  return 1 - remain / total >= 2 / 3;
}

function updateFieldMoveEaseSpeed(cam, target) {
  const mode = normalizeFieldEaseMode(cam.moveEase);
  if (mode === 0) return;
  const tick = Number.isFinite(cam.moveTick) ? cam.moveTick : 0;
  if (tick % 3 !== 0) return;
  const speed = Number.isFinite(cam.moveSpeed) ? cam.moveSpeed : 2;
  if (mode === 1) cam.moveSpeed = Math.min(30, speed + 4);
  else if (mode === 2) cam.moveSpeed = Math.max(2, speed - 1);
  else if (movePassedTwoThirds(cam, target)) cam.moveSpeed = Math.max(2, speed - 2);
  else cam.moveSpeed = Math.min(30, speed + 4);
}

function stepCameraPan(cam, view, target, opts) {
  const hasSpeed = Number.isFinite(cam.moveSpeed);
  if (opts?.skip === true || cam.moveSnap === true || (hasSpeed && cam.moveSpeed <= 0)) {
    cam.x = target.x;
    cam.y = target.y;
    clampRoP5FieldCamera(cam, view.field.width, view.field.height);
    cam.focusTarget = null;
    cam.moveSpeed = 0;
    cam.moveSnap = false;
    cam.moveEase = 0;
    cam.moveTick = 0;
    cam.moveStart = null;
    return;
  }
  const raw = hasSpeed ? cam.moveSpeed : (cam.focusSpeed ?? ROP5_FIELD_CAMERA_PAN_STEP);
  const step = Number.isFinite(raw) && raw > 0 ? raw : ROP5_FIELD_CAMERA_PAN_STEP;
  cam.x = panAxisStep(cam.x, target.x, step);
  cam.y = panAxisStep(cam.y, target.y, step);
  clampRoP5FieldCamera(cam, view.field.width, view.field.height);
  const moveTick = (Number.isFinite(cam.moveTick) ? cam.moveTick : 0) + 1;
  if (cam.x === target.x && cam.y === target.y) {
    cam.focusTarget = null;
    cam.moveSpeed = 0;
    cam.moveEase = 0;
    cam.moveTick = 0;
    cam.moveSnap = false;
    cam.moveStart = null;
    return;
  }
  cam.moveTick = moveTick - 1;
  updateFieldMoveEaseSpeed(cam, target);
  cam.moveTick = moveTick;
}

function stepCameraZoom(cam, opts) {
  const target = cam.zoomTarget;
  if (target == null) return;
  const cur = cameraZoomPct(cam);
  if (opts?.skip === true || cam.zoomSnap === true) {
    cam.zoomPct = target;
    cam.zoom = target / 100;
    cam.zoomTarget = null;
    cam.zoomStep = 0;
    cam.zoomSnap = false;
    return;
  }
  const stepRaw = cam.zoomStep;
  const step = Number.isFinite(stepRaw) && stepRaw > 0 ? stepRaw : ROP5_FIELD_ZOOM_STEP;
  const next = cur < target ? Math.min(target, cur + step) : Math.max(target, cur - step);
  cam.zoomPct = next;
  cam.zoom = next / 100;
  if (next === target) {
    cam.zoomTarget = null;
    cam.zoomStep = 0;
    cam.zoomSnap = false;
  }
}

/**
 * Advance an armed focus pan and zoom interpolation one frame
 * (`ProcMove` @0x195448): move each axis by the current eased/constant
 * speed toward the destination, clearing `focusTarget` on arrival; zoom
 * steps toward `zoomTarget` by `zoomStep`. `opts.skip` snaps both in 1 tick.
 */
export function rop5FieldCameraStep(view, opts = {}) {
  if (!view?.camera || !view?.field) return view;
  const target = view.camera.focusTarget;
  if (!target && view.camera.zoomTarget == null) return view;
  const cam = { ...view.camera };
  if (target) stepCameraPan(cam, view, target, opts);
  stepCameraZoom(cam, opts);
  return { ...view, camera: cam };
}

/** Advance objects and camera together for one frame. */
export function rop5FieldStep(view, opts = {}) {
  if (!view) return view;
  const next = stepRoP5FieldView(view, opts?.spriteSetLookup);
  return rop5FieldCameraStep(next, opts);
}

/** Release an armed focus pan in place (op91 `CameraFocusOff` @0x10d41c). */
export function rop5FieldCameraReleaseFocus(view) {
  if (!view?.camera?.focusTarget) return view;
  return { ...view, camera: { ...view.camera, focusTarget: null } };
}

function normalizeFieldCameraEvent(eventOrOp, maybeArgs) {
  if (eventOrOp && typeof eventOrOp === 'object') {
    const op = Number.isFinite(eventOrOp.op) ? eventOrOp.op : null;
    const args = Array.isArray(eventOrOp.args) ? eventOrOp.args : [];
    return { op, args };
  }
  const op = Number.isFinite(eventOrOp) ? eventOrOp : null;
  return { op, args: Array.isArray(maybeArgs) ? maybeArgs : [] };
}

function fieldObjectCentrePoint(view, raw) {
  let o = null;
  const idx = roP5FieldObjectIndex(view, raw);
  if (idx >= 0) o = view.objects[idx];
  if (!o && Array.isArray(view.objects) && Number.isFinite(raw)) {
    o = view.objects.find((item) => item?.uid === (raw | 0)) ?? null;
  }
  if (!o || !Number.isFinite(o.x) || !Number.isFinite(o.y)) return null;
  return {
    tx: Math.round(o.x + (o.w ?? 0) / 2),
    ty: Math.round(o.y + (o.h ?? 0) / 2),
  };
}

function applyFieldCameraMoveEvent(view, event) {
  const { op, args } = event;
  if (op === 84) {
    const target = fieldObjectCentrePoint(view, args[0]);
    if (!target) return view;
    return rop5FieldCameraMove(view, target.tx, target.ty, args[1], 0);
  }
  if (op === 85) {
    return rop5FieldCameraMove(view, args[0], args[1], args[2], 0);
  }
  if (op === 86) {
    const target = fieldObjectCentrePoint(view, args[0]);
    if (!target) return view;
    return rop5FieldCameraMove(view, target.tx, target.ty, 2, (args[1] | 0) + 1);
  }
  if (op === 87) {
    return rop5FieldCameraMove(view, args[0], args[1], 2, (args[2] | 0) + 1);
  }
  return null;
}

function applyFieldCameraJumpZoomEvent(view, event) {
  const { op, args } = event;
  if (op === 88) {
    const target = fieldObjectCentrePoint(view, args[0]);
    if (target) return rop5FieldCameraJump(view, target.tx, target.ty);
    if (Number.isFinite(args[0]) && Number.isFinite(args[1]) && args.length > 1) {
      return rop5FieldCameraJump(view, args[0], args[1]);
    }
    return view;
  }
  if (op !== 89) return null;
  let next = view;
  const target = fieldObjectCentrePoint(view, args[0]);
  if (target) next = rop5FieldCameraFocusTarget(next, target.tx, target.ty);
  if (Number.isFinite(args[1])) next = rop5FieldCameraSetZoom(next, args[1], args[2]);
  return next;
}

/**
 * Apply one decoded field camera event (op84..89 SetMove/Jump/Zoom):
 * speeds are px/frame (mode 0) and zoom speeds are %-per-frame;
 * `speed <= 0` snaps on the first step.
 */
export function applyRoP5FieldCameraEvent(view, eventOrOp, maybeArgs) {
  if (!view?.camera || !view?.field) return view;
  const event = normalizeFieldCameraEvent(eventOrOp, maybeArgs);
  if (!Number.isFinite(event.op)) return view;
  const moved = applyFieldCameraMoveEvent(view, event);
  if (moved) return moved;
  const other = applyFieldCameraJumpZoomEvent(view, event);
  return other ?? view;
}

/**
 * Arm / release the field shake (op93 `field-shake` -> `GameSwitch::SetShake`
 * @0x10cf10: cam+0x18 on, cam+0x1a amplitude). The engine's per-frame offset is
 * `cflRandom::RandN(amp)` (K §6) — a PRNG the port does not replicate — so this
 * records the intent ({on, amp}) and `roP5FieldShakeOffsets` turns it into the
 * deterministic ±amp box the composer can apply for a given phase. Returning a
 * fresh view; never throws.
 */
export function roP5FieldSetShake(view, on, amp) {
  const cam = { ...view.camera };
  cam.shake = on ? { on: true, amp: Math.max(0, amp | 0) } : { on: false, amp: 0 };
  return { ...view, camera: cam };
}

/**
 * A deterministic shake offset for one frame from the armed {on,amp} — the
 * host passes a monotonically increasing `phase` (frame index); the box
 * oscillates within +/-amp. amp<=0 or off -> {0,0}.
 */
export function roP5FieldShakeOffsets(view, phase = 0) {
  const s = view?.camera?.shake;
  if (!s || !s.on || s.amp <= 0) return { x: 0, y: 0 };
  const k = phase | 0;
  const odd = (k & 1) ? -1 : 1;
  const x = odd * Math.round(s.amp * ((k % 3) / 2));
  const y = -odd * Math.round(s.amp * ((k % 2) / 1.5));
  return { x: Math.max(-s.amp, Math.min(s.amp, x)), y: Math.max(-s.amp, Math.min(s.amp, y)) };
}

function offsetOpByShake(op, dx, dy) {
  if (dx === 0 && dy === 0) return op;
  const next = { ...op };
  if (Number.isFinite(next.x)) next.x += dx;
  if (Number.isFinite(next.y)) next.y += dy;
  if (next.box) next.box = { ...next.box, x: next.box.x + dx, y: next.box.y + dy };
  return next;
}

function applyFieldViewRuntime(ops, view, opts) {
  const byIndex = new Map(view.objects.map((o) => [o.index, o]));
  const gate = typeof opts?.objShow === 'function' ? opts.objShow : null;
  const out = [];
  for (let i = 0; i < ops.length; i += 1) {
    const op = ops[i];
    const o = byIndex.get(op.elemIndex);
    if (!o) { out.push(op); continue; }
    if (o.visible === false) continue;
    if (gate && Number.isInteger(o.uid) && gate(o.uid) !== 1) continue;
    const { dx, dy } = fieldObjectShakeOffset(o);
    const fade = clampFieldFade(o.fade ?? 100);
    if (op.kind === 'sprite') {
      const next = {
        ...op,
        dataIdx: o.motion ?? op.dataIdx ?? 0,
        cutIdx: o.cutIdx ?? op.cutIdx ?? 0,
      };
      if (o.tick != null) next.tick = o.tick;
      if (fade < 100) next.alpha = fade;
      out.push(offsetOpByShake(next, dx, dy));
      continue;
    }
    if (op.kind === 'image') {
      const next = { ...op };
      if (o.motion != null && (o.kind === 'image' || o.type === 8 || o.type === 3)) next.imgNo = o.motion;
      if (fade < 100) {
        const fx = {
          flags: 0, scaleX: 100, scaleY: 100, rot: 0, alpha: fade, plain: -1, transforms: [],
          ...(op.fx ?? {}),
        };
        fx.alpha = fade;
        next.fx = fx;
      }
      out.push(offsetOpByShake(next, dx, dy));
      continue;
    }
    out.push(offsetOpByShake(op, dx, dy));
  }
  return out;
}

function zoomFieldBox(box, scale, cx, cy) {
  if (!box) return box;
  return {
    x: Math.round(cx + (box.x - cx) * scale),
    y: Math.round(cy + (box.y - cy) * scale),
    w: Math.round(box.w * scale),
    h: Math.round(box.h * scale),
  };
}

// ShowField fits a whole background to the viewport before a playable
// camera is attached. GetPosition (0x193794) truncates the scaled element
// offset separately from its parent's screen origin.
function createBackdropCamera(field, viewW, viewH) {
  const zoomPct = Math.max(1, Math.round(100 * Math.max(viewW / field.width, viewH / field.height)));
  const x = Math.trunc((field.width - viewW) / 2);
  const y = Math.trunc((field.height - viewH) / 2);
  return { ...createRoP5FieldCamera(x, y, { viewW, viewH, zoomPct }), fitBackdrop: true };
}

function zoomFieldOp(op, scale, cx, cy, zoomPct, camera) {
  const next = { ...op, zoomPct };
  const project = (n, center, offset) => {
    if (!camera.fitBackdrop) return Math.round(center + (n - center) * scale);
    return Math.trunc(center - (center + offset) * scale) + Math.trunc(Math.fround((n + offset) * Math.fround(scale)));
  };
  if (Number.isFinite(next.x)) next.x = project(next.x, cx, camera.x);
  if (Number.isFinite(next.y)) next.y = project(next.y, cy, camera.y);
  if (Number.isFinite(next.cx)) next.cx = Math.round(cx + (next.cx - cx) * scale);
  if (Number.isFinite(next.cy)) next.cy = Math.round(cy + (next.cy - cy) * scale);
  if (Number.isFinite(next.screenX)) next.screenX = Math.round(cx + (next.screenX - cx) * scale);
  if (Number.isFinite(next.screenY)) next.screenY = Math.round(cy + (next.screenY - cy) * scale);
  if (next.box) next.box = zoomFieldBox(next.box, scale, cx, cy);
  if (Number.isFinite(next.w)) next.w = Math.round(next.w * scale);
  if (Number.isFinite(next.h)) next.h = Math.round(next.h * scale);
  if (Number.isFinite(next.r)) next.r = Math.round(next.r * scale);
  if (Number.isFinite(next.radius)) next.radius = Math.round(next.radius * scale);
  if (Number.isFinite(next.rInner)) next.rInner = Math.round(next.rInner * scale);
  return next;
}

function applyFieldPlanZoom(plan, view) {
  // Zero zoom is already folded into the plan's collapsed origins.
  if (cameraZoomPct(view.camera) === 0) {
    plan.zoomPct = 0;
    plan.zoomApplied = true;
    return plan;
  }
  const zoomPct = clampZoomPct(cameraZoomPct(view.camera));
  if (zoomPct === 100) return plan;
  const scale = zoomPct / 100;
  const cx = plan.viewW / 2;
  const cy = plan.viewH / 2;
  plan.ops = plan.ops.map((op) => (
    op.kind === 'clue' || op.kind === 'cursor' ? op : zoomFieldOp(op, scale, cx, cy, zoomPct, view.camera)
  ));
  plan.zoomPct = zoomPct;
  plan.zoomApplied = true;
  return plan;
}

function observeFirstFinite(values) {
  for (const value of values) {
    if (Number.isFinite(value)) return value;
  }
  return 0;
}

function observeHotspotState(view, opts) {
  const baseSprite = opts.observeSprite ?? view.observeSprite ?? null;
  const rawTick = observeFirstFinite([opts.phase, opts.tick, view.phase, view.tick, 0]);
  const tick = Math.max(0, Math.trunc(rawTick));
  const explicitCut = opts.observeCutIdx ?? opts.cutIdx ?? view.observeCutIdx;
  const cutCountRaw = opts.observeCutCount ?? opts.cutCount ?? baseSprite?.cutCount ?? view.observeCutCount;
  const cutCount = Number.isFinite(cutCountRaw) && cutCountRaw > 0 ? Math.trunc(cutCountRaw) : 127;
  const baseCut = Number.isFinite(explicitCut)
    ? Math.trunc(explicitCut)
    : (Number.isFinite(baseSprite?.cutIdx) ? Math.trunc(baseSprite.cutIdx) : 0);
  const rawCut = explicitCut != null ? baseCut : baseCut + tick;
  const cutIdx = Math.max(0, Math.min(cutCount - 1, rawCut));
  const observeDone = cutIdx >= Math.max(0, cutCount - 2);
  const sprite = {
    ...(baseSprite ?? {}),
    setNo: baseSprite?.setNo ?? opts.observeSetNo ?? 919,
    dataIdx: baseSprite?.dataIdx ?? opts.observeDataIdx ?? 8,
    cutIdx,
    tick,
  };
  return { tick, cutIdx, observeDone, sprite };
}

function observeHotspotPlan(view, plan, opts) {
  if (!opts.observeActive) return { ops: [], cutIdx: 0, observeDone: false };
  const plannedByIndex = new Map((plan.elements ?? []).map((e) => [e.index, e]));
  const state = observeHotspotState(view, opts);
  const ops = [];
  for (const o of view.objects) {
    const p = plannedByIndex.get(o.index);
    if (!p) continue;
    if (o.action === 0 || o.observable === false || o.visible === false) continue;
    const w = o.w ?? p.w ?? 0;
    const h = o.h ?? p.h ?? 0;
    const cx = p.screenX + w / 2;
    const cy = p.screenY + h / 2;
    const isTrigger = o.kind === 'trigger' || o.type === 5;
    const x = isTrigger ? cx : p.screenX;
    const y = isTrigger ? cy : p.screenY;
    ops.push({
      kind: 'observe-hotspot',
      elemIndex: o.index,
      index: o.index,
      uid: o.uid,
      action: o.action,
      x,
      y,
      screenX: p.screenX,
      screenY: p.screenY,
      w,
      h,
      box: { x: p.screenX, y: p.screenY, w, h },
      cx,
      cy,
      tick: state.tick,
      phase: state.tick,
      cutIdx: state.cutIdx,
      observeDone: state.observeDone,
      sprite: state.sprite,
      setNo: state.sprite.setNo,
    });
  }
  return { ops, cutIdx: state.cutIdx, observeDone: state.observeDone };
}

function doorAnimSpriteSpec(o) {
  const anim = o.doorAnim && typeof o.doorAnim === 'object' ? o.doorAnim : null;
  if (!anim && o.doorOpen !== true) return null;
  const phase = anim ? doorAnimPhase(anim) : 'appear';
  const dataIdx = Number.isInteger(anim?.dataIdx)
    ? anim.dataIdx
    : (ROP5_DOOR_ANIM[phase]?.dataIdx ?? 8);
  const cutIdx = Number.isFinite(anim?.cutIdx) ? Math.max(0, Math.trunc(anim.cutIdx)) : 0;
  const tick = Number.isFinite(anim?.tick) ? Math.max(0, Math.trunc(anim.tick)) : 0;
  return { dataIdx, cutIdx, tick };
}

function doorOpPosition(o, p) {
  const w = o.w ?? p.w ?? 0;
  const h = o.h ?? p.h ?? 0;
  if (o.kind === 'trigger' || o.type === 5) {
    return { x: p.screenX + w / 2, y: p.screenY + h / 2, w, h };
  }
  return { x: p.screenX, y: p.screenY, w, h };
}

function doorSpriteOpFor(o, p) {
  const spec = doorAnimSpriteSpec(o);
  if (!spec) return null;
  const pos = doorOpPosition(o, p);
  const sprite = { setNo: ROP5_DOOR_SPRITE_SET, dataIdx: spec.dataIdx, cutIdx: spec.cutIdx, tick: spec.tick };
  return {
    stage: 'slmDoor',
    role: 'slmDoor',
    kind: 'sprite',
    elemIndex: o.index,
    uid: o.uid,
    door: true,
    setNo: ROP5_DOOR_SPRITE_SET,
    ...spec,
    ...pos,
    sprite,
  };
}

function doorSpriteOps(view, plan, opts) {
  const rawMode = opts.inGameMode ?? view.inGameMode ?? 0;
  const mode = Number.isFinite(rawMode) ? (rawMode | 0) : 0;
  if (mode !== 0) return [];
  const plannedByIndex = new Map((plan.elements ?? []).map((e) => [e.index, e]));
  const ops = [];
  for (const o of view.objects ?? []) {
    if (!o || o.door !== true || o.visible === false) continue;
    const p = plannedByIndex.get(o.index);
    if (!p) continue;
    const op = doorSpriteOpFor(o, p);
    if (op) ops.push(op);
  }
  return ops;
}

function tutorialFieldOp(view, plan, tut, opts) {
  return planRoP5TutorialIcon(tut, {
    objects: view.objects,
    plannedElements: plan.elements ?? [],
    camX: plan.camX ?? 0,
    camY: plan.camY ?? 0,
    tick: opts.phase ?? 0,
    phase: opts.phase ?? 0,
  });
}

/**
 * Fold the per-object runtime into a plan: delegates to `planRoP5Field` and
 * applies visibility, `objShow` draw gate, and fade alpha to images/sprites.
 */
export function roP5FieldViewPlan(view, opts = {}) {
  const shake = roP5FieldShakeOffsets(view, opts.phase ?? 0);
  const cam = {
    x: view.camera.x + shake.x + (view.camera.offsetX ?? 0),
    y: view.camera.y + shake.y + (view.camera.offsetY ?? 0),
    offsetX: 0,
    offsetY: 0,
    viewW: view.camera.viewW,
    viewH: view.camera.viewH,
    zoomPct: fieldCameraZoomPct(view.camera),
  };
  const runtimeElements = view.objects.map((o) => ({
    ...o,
    kind: o.kind === 'image' ? 'image' : o.kind,
    type: o.type,
    ...(o.kind === 'sprite' ? { motion: o.motion } : {}),
    ...(o.kind === 'image' ? { imgNo: o.motion } : {}),
    ...(o.kind === 'trigger' ? { active: o.visible } : {}),
  }));
  const footprintAssets = normalizeRoP5FieldFootprintSource(opts) ?? normalizeRoP5FieldFootprintSource(view);
  const plan = planRoP5Field({ ...view.field, elements: runtimeElements }, cam, {
    clues: opts.clues ?? view.clues,
    cursor: opts.cursor ?? view.cursor,
    debugTriggers: opts.debugTriggers,
    debugClues: opts.debugClues,
    assets: footprintAssets,
  });
  plan.ops = applyFieldViewRuntime(plan.ops, view, opts);
  const tut = opts.tutorial ?? opts.tutorialIcon ?? view.tutorial ?? view.tutorialIcon ?? null;
  if (tut) {
    const tutOp = tutorialFieldOp(view, plan, tut, opts);
    if (tutOp) plan.ops.push(tutOp);
  }
  const observe = observeHotspotPlan(view, plan, opts);
  plan.observeCutIdx = observe.cutIdx;
  plan.observeDone = observe.observeDone;
  plan.ops.push(...observe.ops);
  plan.ops.push(...doorSpriteOps(view, plan, opts));
  const spotState = opts.cameraSpotlight ?? view.cameraSpotlight
    ?? opts.spotlight ?? view.spotlight ?? null;
  if (spotState) {
    const spotOp = planRoP5CameraSpotlight(spotState, plan.viewW, plan.viewH, {
      x: plan.camX ?? 0, y: plan.camY ?? 0,
    });
    if (spotOp) plan.ops.push(spotOp);
  }
  applyFieldPlanZoom(plan, view);
  const cursor = opts.cursor ?? view.cursor;
  if (cursor && Number.isInteger(cursor.mode) && !cursor.sprite) {
    plan.ops = plan.ops.filter((op) => op.kind !== 'cursor');
    plan.ops.push(...planRoP5Cursor(cursor, opts));
  }
  return plan;
}

function sceneElementFromFieldOp(op) {
  const zoomFx = op.zoomPct != null ? { zoomPct: op.zoomPct } : {};
  if (op.kind === 'sprite') {
    const fadeFx = op.alpha != null && op.alpha < 100 ? { alpha: op.alpha } : {};
    return {
      kind: 'sprite',
      setNo: op.setNo,
      screenX: op.x,
      screenY: op.y,
      ...fadeFx,
      ...zoomFx,
      sprite: {
        setNo: op.setNo, dataIdx: op.dataIdx ?? op.motion ?? 0,
        cutIdx: op.cutIdx ?? 0, tick: op.tick ?? 0, ...fadeFx,
      },
    };
  }
  if (op.kind === 'image') {
    return { kind: 'image', setNo: op.setNo, imgNo: op.imgNo, box: op.box, fx: op.fx, ...zoomFx };
  }
  if (op.kind === 'rect') {
    return { kind: 'rect', box: op.box, color: op.color, ...zoomFx };
  }
  return null;
}

function doorSceneFxFromFieldOp(op) {
  const sprite = op.sprite ?? {
    setNo: op.setNo ?? ROP5_DOOR_SPRITE_SET,
    dataIdx: op.dataIdx ?? 8,
    cutIdx: op.cutIdx ?? 0,
    tick: op.tick ?? 0,
  };
  return {
    stage: 'slmDoor',
    kind: 'sprite',
    x: op.x,
    y: op.y,
    sprite,
    ...(op.zoomPct != null ? { zoomPct: op.zoomPct } : {}),
  };
}

function observeFxFromFieldOp(op) {
  return {
    stage: 'fixedEff', kind: op.kind, x: op.x, y: op.y, cx: op.cx, cy: op.cy,
    w: op.w, h: op.h, box: op.box, tick: op.tick ?? 0, phase: op.phase ?? op.tick ?? 0,
    cutIdx: op.cutIdx ?? 0, observeDone: Boolean(op.observeDone),
    uid: op.uid, elemIndex: op.elemIndex, sprite: op.sprite ?? null,
    ...(op.zoomPct != null ? { zoomPct: op.zoomPct } : {}),
  };
}

function sceneFxFromFieldOp(op) {
  if (op.kind === 'clue') {
    if (op.setNo != null && op.imgNo != null) {
      return {
        stage: 'clue',
        kind: 'blit',
        el: {
          setNo: op.setNo,
          imgNo: op.imgNo,
          box: op.box,
          align: op.align ?? 0,
          fx: { flags: 0, scaleX: 100, scaleY: 100, rot: 0, alpha: op.alpha ?? ROP5_CLUE_ALPHA_MAX, plain: -1, transforms: [] },
        },
      };
    }
    if (op.sprite && op.sprite.setNo != null) {
      return { stage: 'clue', kind: 'sprite', x: op.box.x, y: op.box.y, sprite: op.sprite };
    }
  } else if (op.kind === 'cursor' && op.sprite && op.sprite.setNo != null) {
    return { stage: 'cursorMot', kind: 'sprite', x: op.x, y: op.y, sprite: op.sprite };
  }
  if (op.kind === 'observe-hotspot') return observeFxFromFieldOp(op);
  if (op.kind === 'tutorial-icon') {
    return {
      stage: 'tutorial', kind: op.kind, x: op.x, y: op.y, cx: op.cx, cy: op.cy,
      tick: op.tick ?? 0, uid: op.uid ?? null, sprite: op.sprite ?? null,
      ...(op.zoomPct != null ? { zoomPct: op.zoomPct } : {}),
    };
  }
  if (op.kind === 'camera-spotlight' || op.kind === 'spotlight') {
    return {
      stage: 'flashlight', kind: 'camera-spotlight', cx: op.cx, cy: op.cy,
      r: op.r, radius: op.radius, rInner: op.rInner, viewW: op.viewW, viewH: op.viewH,
      ...(op.alpha != null ? { alpha: op.alpha } : {}),
    };
  }
  return null;
}

/**
 * The scene-composer bridge: turn the live field view into the `view` fields
 * `planRoP5Scene` consumes (`{ slm:true, field:{ elements }, fx }`).
 */
export function roP5FieldSceneView(view, opts = {}) {
  const plan = roP5FieldViewPlan(view, opts);
  const elements = [];
  const fx = [];
  for (const op of plan.ops) {
    if (op.stage === 'slmDoor' || op.role === 'slmDoor') {
      fx.push(doorSceneFxFromFieldOp(op));
      continue;
    }
    if (op.stage === 'cursorMot') {
      fx.push(op.kind === 'item-cursor'
        ? { ...op }
        : { stage: 'cursorMot', kind: 'sprite', x: op.x, y: op.y, sprite: op.sprite });
      continue;
    }
    const el = sceneElementFromFieldOp(op);
    if (el) {
      elements.push(el);
      continue;
    }
    const f = sceneFxFromFieldOp(op);
    if (f) fx.push(f);
  }
  for (const bgOp of planRoP5BgEffectOps(view.bgeffect, plan.viewW, plan.viewH, opts.tables)) {
    fx.push(bgOp);
  }
  const bridge = {
    slm: true,
    field: { elements },
    fx,
    ...(plan.observeDone !== undefined ? { observeDone: plan.observeDone, observeCutIdx: plan.observeCutIdx } : {}),
  };
  if (plan.zoomPct != null) {
    bridge.zoomPct = plan.zoomPct;
    bridge.zoomApplied = true;
  }
  return bridge;
}

// ---------------------------------------------------------------------------
// SetAutoObjSetting @0x19339c (PG-38)
// ---------------------------------------------------------------------------

function readAutoStore(autoState, fid) {
  if (!autoState) return null;
  return autoState instanceof Map ? (autoState.get(fid) ?? null) : (autoState[fid] ?? null);
}

function writeAutoStore(autoState, fid, entry) {
  if (!autoState) return;
  if (autoState instanceof Map) autoState.set(fid, entry);
  else autoState[fid] = entry;
}

/**
 * Record per-uid mutation into persistent field auto-obj state (`@0x11a168/210/384/3fc`).
 */
export function rop5RecordAutoObjState(autoState, fieldId, uid, patch = {}) {
  if (!autoState || !Number.isInteger(uid)) return null;
  const fid = (fieldId ?? 0) | 0;
  let entry = readAutoStore(autoState, fid);
  if (!entry) {
    entry = { initialized: true, items: {} };
    writeAutoStore(autoState, fid, entry);
  }
  entry.items[uid] = { ...(entry.items[uid] ?? {}), ...patch };
  return entry.items[uid];
}

/**
 * Apply or initialize persistent field object overrides (`cflSlm::SetAutoObjSetting` @0x19339c).
 * On first visit (`!initialized`), snapshots object visibility (`objShow`), pos, fade, motion and marks
 * `initialized = true`; on revisit, restores saved state back onto `view.objects`.
 */
export function rop5ApplyAutoObjSetting(view, autoState, fieldId = view?.field?.fieldId, opts = {}) {
  if (!view || !Array.isArray(view.objects)) return view;
  const fid = (fieldId ?? view.field?.fieldId ?? 0) | 0;
  const existing = readAutoStore(autoState, fid);
  if (existing?.initialized) {
    const objects = view.objects.map((o) => {
      const saved = Number.isInteger(o.uid) ? existing.items?.[o.uid] : null;
      if (!saved) return o;
      return {
        ...o,
        visible: saved.visible ?? o.visible,
        x: saved.x ?? o.x,
        y: saved.y ?? o.y,
        fade: saved.fade ?? o.fade,
        fadeTo: saved.fade ?? o.fadeTo,
        motion: saved.motion ?? o.motion,
        loop: saved.loop !== undefined ? saved.loop : o.loop,
      };
    });
    return { ...view, objects };
  }
  const items = {};
  const gate = typeof opts?.objShow === 'function' ? opts.objShow : null;
  for (const o of view.objects) {
    if (!Number.isInteger(o.uid)) continue;
    const vis = gate ? gate(o.uid) === 1 : (o.visible !== false);
    items[o.uid] = { visible: vis, x: o.x, y: o.y, fade: o.fade ?? 100, motion: o.motion ?? 0 };
  }
  writeAutoStore(autoState, fid, { initialized: true, items });
  return view;
}

// ---------------------------------------------------------------------------
// DrawItemCursor @0x14f268 & DrawCursorMot @0x14f2f4 (PG-38)
// ---------------------------------------------------------------------------

export const ROP5_CURSOR_ITEM_TICKS = 18;

/** Compute held-item cursor bounce scale & fade alpha for tick `0..17` (`DrawItemCursor` @0x14f268). */
export function rop5ItemCursorPose(tick) {
  const t = tick | 0;
  if (t < 0 || t >= ROP5_CURSOR_ITEM_TICKS) return null;
  if (t === 0) return { scale: 95, alpha: 100 };
  if (t <= 5) return { scale: 90 + (t - 1) * 5, alpha: 100 };
  if (t <= 7) return { scale: t === 6 ? 100 : 95, alpha: 100 };
  const alpha = 170 - t * 10;
  return alpha > 0 ? { scale: 100, alpha } : null;
}

export const ROP5_CURSOR_SPRITE_SET = 69;

function cursorItemActive(cursor) {
  return Number.isInteger(cursor?.itemSetNo) && cursor.itemSetNo >= 0
    && Number.isInteger(cursor?.itemImgNo) && cursor.itemImgNo >= 0;
}

function normalizeCursorCutData(cutData, dataIdx) {
  if (!cutData) return null;
  let data = cutData;
  if (typeof cutData === 'function') {
    data = cutData.length === 1
      ? cutData(dataIdx)
      : cutData(ROP5_CURSOR_SPRITE_SET, dataIdx);
  } else if (cutData.spriteDatas) data = cutData.spriteDatas[dataIdx] ?? cutData.spriteDatas[0] ?? null;
  else if (Array.isArray(cutData)) data = cutData[dataIdx] ?? cutData[0] ?? null;
  if (!data || !Array.isArray(data.cuts) || data.cuts.length === 0) return null;
  return data.cutCount ? data : { ...data, cutCount: data.cuts.length };
}

/**
 * Advance the cursor motion animation one tick with the native
 * `NextCut` rule (`describeRoP5NextCut`, 69:0/1/2). `inGame` may be a cursor
 * state or a bare animation record.
 */
export function stepRoP5CursorAnim(inGame, cutData) {
  if (typeof inGame === 'number' && Number.isInteger(inGame)) {
    return stepRoP5CursorAnim({ spriteDataIdx: inGame }, cutData);
  }
  if (!inGame || typeof inGame !== 'object') {
    const anim = freshRoP5Anim(0);
    return { anim, cutIdx: 0, tick: 0, spriteDataIdx: 0, ended: false, wrapped: false };
  }
  const dataIdxRaw = firstIntegerOf([
    inGame.spriteDataIdx, inGame.cursorDataIdx, inGame.dataIdx, inGame.mot, inGame.mode,
  ]);
  const dataIdx = dataIdxRaw ?? 0;
  const baseAnim = inGame.anim && typeof inGame.anim === 'object'
    ? inGame.anim
    : freshRoP5Anim(dataIdx);
  const anim = { ...freshRoP5Anim(dataIdx), ...baseAnim, dataIdx };
  const data = normalizeCursorCutData(cutData, dataIdx);
  if (!data) {
    return {
      ...inGame,
      spriteDataIdx: dataIdx,
      cutIdx: anim.cutIdx,
      tick: anim.tick,
      anim,
      advanced: false,
      wrapped: false,
      ended: false,
    };
  }
  const res = describeRoP5NextCut(data, anim);
  const nextAnim = res.state;
  return {
    ...inGame,
    spriteDataIdx: dataIdx,
    cutIdx: nextAnim.cutIdx,
    tick: nextAnim.tick,
    anim: nextAnim,
    advanced: res.advanced,
    wrapped: res.wrapped,
    ended: res.ended,
  };
}

export function createRoP5CursorState() {
  return {
    mode: -1,
    x: 0,
    y: 0,
    tick: 0,
    cutIdx: 0,
    anim: freshRoP5Anim(0),
    itemTick: 0,
    itemOnce: false,
    itemSetNo: null,
    itemImgNo: -1,
    spriteSetNo: ROP5_CURSOR_SPRITE_SET,
    spriteDataIdx: 0,
  };
}

function nonNegativeIntOrNull(value) {
  return Number.isInteger(value) && value >= 0 ? value : null;
}

function resolveCursorSpriteSpec(prev, mode, opts) {
  const explicitSetNo = nonNegativeIntOrNull(opts.spriteSetNo);
  const prevSetNo = nonNegativeIntOrNull(prev.spriteSetNo);
  const spriteSetNo = explicitSetNo ?? prevSetNo ?? ROP5_CURSOR_SPRITE_SET;
  const motData = Number.isInteger(mode) && mode >= 0 && mode <= 2 ? mode : prev.spriteDataIdx;
  const spriteDataIdx = opts.spriteDataIdx !== undefined ? opts.spriteDataIdx : motData;
  return {
    spriteSetNo,
    spriteDataIdx,
    dataChanged: spriteDataIdx !== prev.spriteDataIdx,
  };
}

export function setRoP5Cursor(cursor, mode, x, y, opts = {}) {
  const prev = cursor ?? createRoP5CursorState();
  const nextX = Number.isFinite(x) && x >= 0 ? x : prev.x;
  const nextY = Number.isFinite(y) && y >= 0 ? y : prev.y;
  const active = mode !== -1;
  const modeChanged = mode !== prev.mode;
  const spec = resolveCursorSpriteSpec(prev, mode, opts);
  const resetAnim = modeChanged || spec.dataChanged;
  return {
    ...prev,
    mode,
    x: nextX,
    y: nextY,
    tick: resetAnim ? 0 : prev.tick,
    cutIdx: resetAnim ? 0 : (prev.cutIdx ?? 0),
    anim: resetAnim ? freshRoP5Anim(spec.spriteDataIdx) : (prev.anim ?? freshRoP5Anim(spec.spriteDataIdx)),
    itemTick: active ? 0 : prev.itemTick,
    itemOnce: active,
    itemSetNo: opts.itemSetNo !== undefined ? opts.itemSetNo : prev.itemSetNo,
    itemImgNo: opts.itemImgNo !== undefined ? opts.itemImgNo : prev.itemImgNo,
    spriteSetNo: spec.spriteSetNo,
    spriteDataIdx: spec.spriteDataIdx,
  };
}

export function stepRoP5Cursor(cursor, spriteEnd = false, cutData = null) {
  if (!cursor) return cursor;
  const itemActive = cursorItemActive(cursor);
  if (cursor.mode === -1 && !itemActive) return cursor;
  let next = { ...cursor, tick: (cursor.tick ?? 0) + 1 };
  if (cutData) {
    const stepped = stepRoP5CursorAnim(next, cutData);
    next = { ...next, ...stepped };
  } else if (Number.isInteger(cursor.cutCount) && cursor.cutCount > 0) {
    next.cutIdx = ((cursor.cutIdx ?? 0) + 1) % cursor.cutCount;
  }
  if (itemActive) {
    next.itemTick = (cursor.itemTick ?? 0) + 1;
    next.itemOnce = false;
    if (next.itemTick >= ROP5_CURSOR_ITEM_TICKS || spriteEnd) next.mode = -1;
  } else if (spriteEnd) {
    next.mode = -1;
  }
  return next;
}

export function planRoP5Cursor(cursor, opts = {}) {
  if (!cursor) return [];
  const itemActiveEarly = cursorItemActive(cursor);
  if (cursor.mode === -1 && !itemActiveEarly) return [];
  const ops = [];
  const itemActive = cursorItemActive(cursor);
  if (!itemActive || cursor.itemOnce) {
    const setNo = opts.spriteSetNo ?? cursor.spriteSetNo ?? ROP5_CURSOR_SPRITE_SET;
    if (Number.isInteger(setNo) && setNo >= 0) {
      ops.push({
        stage: 'cursorMot',
        kind: 'sprite',
        x: cursor.x,
        y: cursor.y,
        sprite: {
          setNo,
          dataIdx: cursor.spriteDataIdx ?? 0,
          cutIdx: opts.cutIdx ?? cursor.cutIdx ?? 0,
          tick: cursor.tick,
        },
      });
    }
  }
  if (itemActive) {
    const pose = rop5ItemCursorPose(cursor.itemTick);
    const setNo = opts.itemSetNo ?? cursor.itemSetNo;
    if (pose && Number.isInteger(setNo) && setNo >= 0) {
      ops.push({
        stage: 'cursorMot',
        kind: 'item-cursor',
        setNo,
        imgNo: cursor.itemImgNo,
        x: cursor.x,
        y: cursor.y,
        scale: pose.scale,
        alpha: pose.alpha,
      });
    }
  }
  return ops;
}

export function paintRoP5Cursor(ctx, op, assets) {
  if (!ctx || !op) return 0;
  if (op.kind === 'sprite' || op.kind === 'cursor') {
    return tryPaintHighlightSprite(ctx, { ...op, kind: op.kind === 'cursor' ? 'cursor' : 'sprite' }, assets, op.x ?? 0, op.y ?? 0);
  }
  if (op.kind === 'item-cursor') {
    const img = assets?.imageAt?.(op.setNo, op.imgNo);
    if (!img?.drawable) return 0;
    const scale = op.scale ?? 100;
    const blitPlan = describeRoP5Blit({
      imgW: img.w,
      imgH: img.h,
      sx: 0,
      sy: 0,
      sw: img.w,
      sh: img.h,
      dx: op.x ?? 0,
      dy: op.y ?? 0,
      align: 0x12,
      fx: { flags: scale !== 100 ? 0x100 : 0, scaleX: scale, scaleY: scale, rot: 0, alpha: op.alpha ?? 100, blend: null, gray: 0, tintColor: null, transforms: [] },
    });
    return paintRoP5Blit(ctx, blitPlan, img.drawable);
  }
  return 0;
}

// ---------------------------------------------------------------------------
// GameBackGroundEffect (op170/174/175/183/184/185, PG-35)
// ---------------------------------------------------------------------------

/** Native `PlayBGEffect_QuickScrollLine` duration: one 8-cut stripe pass. */
export const ROP5_QUICK_SCROLL_FRAMES = 8;
export const ROP5_IDENTIFY_SCOOP_MAX_CUTS = 22;

/** Shipped `SET_40 @0x774..0x7de` & `@0x68` / `@0x7dc` sprite indices for SLM BGEffects. */
export const ROP5_BGEFFECT_SPRITES = Object.freeze({
  quickScroll: Object.freeze([
    { setNo: 204, dataIdx: 0 }, { setNo: 204, dataIdx: 1 },
    { setNo: 205, dataIdx: 0 }, { setNo: 206, dataIdx: 0 },
    { setNo: 206, dataIdx: 1 }, { setNo: 207, dataIdx: 0 },
    { setNo: 208, dataIdx: 0 }, { setNo: 208, dataIdx: 1 },
  ]),
  coverTransition: Object.freeze({ setNo: 762, dataIdx: 0 }),
  identifyScoop: Object.freeze({ setNo: 553, dataIdx: 2 }),
});

export function createRoP5BgEffectState() {
  return {
    covered: false,
    coverHoldBlack: false,
    coverTransition: null,
    blend: null,
    quickScroll: null,
    identifyScoop: null,
  };
}

function applyBgCover(next, mode, typeArg, frames) {
  const dur = Math.max(0, (frames ?? 0) | 0);
  const type = (typeArg ?? 0) | 0;
  if (mode === 'in') {
    if (dur === 0) {
      return {
        ...next, covered: true, coverHoldBlack: true, coverType: type, coverTransition: null,
      };
    }
    return {
      ...next, covered: false, coverHoldBlack: false, coverType: type,
      coverTransition: { dir: 'in', type, tick: 0, total: dur },
    };
  }
  return {
    ...next, covered: false, coverHoldBlack: false, coverType: type,
    coverTransition: dur > 0 ? { dir: 'out', type, tick: 0, total: dur } : null,
  };
}

function applyBgBlend(next, args) {
  const r = (args[0] ?? 0) & 0xff;
  const g = (args[1] ?? 0) & 0xff;
  const b = (args[2] ?? 0) & 0xff;
  const total = Math.max(1, (args[3] ?? 0) | 0);
  const subType = (args[4] ?? 0) | 0;
  const targetAlpha = Math.max(0, Math.min(100, (args[5] ?? 100) | 0));
  const color = ((0xff << 24) | (b << 16) | (g << 8) | r) >>> 0;
  const prevAlpha = next.blend?.alpha ?? 0;
  return {
    ...next,
    blend: {
      active: true,
      color: (0xff000000 | (r << 16) | (g << 8) | b) >>> 0,
      alpha: args[3] <= 0 ? targetAlpha : prevAlpha,
      targetAlpha,
      step: (targetAlpha - prevAlpha) / total,
      subType,
      tick: 0,
      total: Math.max(0, (args[3] ?? 0) | 0),
      argbPacked: color,
    },
  };
}

function bgOffState(cur) {
  return { ...cur, covered: false, coverHoldBlack: false, coverTransition: null };
}

function applyBgQuickScroll(cur, args) {
  const idx = Math.max(0, Math.min(7, (args[0] ?? 0) | 0));
  // [P5-G15] The native effect (`PlayEffect_QuickScroll` @0x116450) is an
  // 8-frame scroll stripe: duration is HARDCODED 8 (@0x11647a), NOT
  // args[1] (xSpeed — 200 in EP.1 block 2002, which froze one static cut
  // for ~6.6s at 30fps). args[1]/args[2] are the x/y scroll speeds.
  return {
    ...cur,
    quickScroll: {
      type: idx, tick: 0, total: ROP5_QUICK_SCROLL_FRAMES,
      xSpeed: (args[1] ?? 0) | 0, ySpeed: (args[2] ?? 0) | 0,
    },
  };
}

function applyBgIdentifyScoop(cur, evt, args) {
  const argMode = Number.isFinite(args[0]) ? (args[0] | 0) : null;
  const explicit = evt.enabled !== undefined ? evt.enabled : evt.on;
  const on = explicit !== undefined ? Boolean(explicit) : (argMode !== 0);
  const off = evt.op === 183 ? !on : on === false;
  if (off) return { ...cur, identifyScoop: null };
  const explicitMode = Number.isFinite(evt.mode) ? (evt.mode | 0) : null;
  const argMode2 = Number.isFinite(args[1]) ? (args[1] | 0) : null;
  let mode = explicitMode ?? (argMode === 2 ? 2 : argMode2);
  if (mode == null && evt.oneShot === true) mode = 2;
  if (mode === 0) return { ...cur, identifyScoop: null };
  if (mode !== 2) mode = 1;
  return { ...cur, identifyScoop: { tick: 0, mode, cutIdx: 0 } };
}

function applyBgDisableBlending(cur, args) {
  if (!cur.blend) return cur;
  const total = Math.max(0, (args[0] ?? 0) | 0);
  if (total === 0) return { ...cur, blend: null };
  return { ...cur, blend: { ...cur.blend, targetAlpha: 0, step: -cur.blend.alpha / total, tick: 0, total } };
}

const ROP5_BG_EVENT_HANDLERS = Object.freeze({
  PlayBGEffect_QuickScrollLine: (cur, _evt, args) => applyBgQuickScroll(cur, args),
  PlayBGEffect_CoverIn: (cur, _evt, args) => applyBgCover(cur, 'in', args[0], args[1]),
  PlayBGEffect_CoverOut: (cur, _evt, args) => applyBgCover(cur, 'out', args[0], args[1]),
  PlayBGEffect_Off: (cur) => bgOffState(cur),
  PlayBGEffect_IdentifyScoop: (cur, evt, args) => applyBgIdentifyScoop(cur, evt, args),
  PlayBGEffect_EnableBlending: (cur, _evt, args) => applyBgBlend(cur, args),
  PlayBGEffect_DisableBlending: (cur, _evt, args) => applyBgDisableBlending(cur, args),
});

const ROP5_BG_EVENT_NAMES = Object.freeze({
  170: 'PlayBGEffect_QuickScrollLine',
  174: 'PlayBGEffect_CoverIn',
  175: 'PlayBGEffect_CoverOut',
  183: 'PlayBGEffect_IdentifyScoop',
  184: 'PlayBGEffect_EnableBlending',
  185: 'PlayBGEffect_DisableBlending',
});

export function applyRoP5BgEffectEvent(state, evt) {
  const cur = state ?? createRoP5BgEffectState();
  if (!evt) return cur;
  const name = String(evt.name ?? '') || ROP5_BG_EVENT_NAMES[evt.op] || '';
  const args = Array.isArray(evt.args) ? evt.args : [];
  if (evt.op === 183 && name !== 'PlayBGEffect_IdentifyScoop') return bgOffState(cur);
  const handler = ROP5_BG_EVENT_HANDLERS[name];
  if (handler) return handler(cur, evt, args);
  if (/Off$/i.test(name) && name !== 'PlayBGEffect_CoverOut') return bgOffState(cur);
  return cur;
}

export function stepRoP5BgEffect(state) {
  if (!state) return state;
  let next = state;
  if (next.coverTransition) {
    const ct = next.coverTransition;
    const tick = ct.tick + 1;
    if (tick >= ct.total) {
      const hold = ct.dir === 'in' ? true : false;
      next = { ...next, covered: hold, coverHoldBlack: hold, coverTransition: null };
    } else {
      next = { ...next, coverTransition: { ...ct, tick } };
    }
  }
  if (next.blend) {
    const bl = next.blend;
    const tick = bl.tick + 1;
    const alpha = tick >= bl.total ? bl.targetAlpha : Math.max(0, Math.min(100, bl.alpha + bl.step));
    const done = tick >= bl.total && alpha <= 0;
    next = { ...next, blend: done ? null : { ...bl, tick: Math.min(tick, bl.total), alpha } };
  }
  if (next.quickScroll) {
    const qs = next.quickScroll;
    const tick = qs.tick + 1;
    next = { ...next, quickScroll: tick >= qs.total ? null : { ...qs, tick } };
  }
  if (next.identifyScoop) {
    const sc = next.identifyScoop;
    const mode = Number.isFinite(sc.mode) ? (sc.mode | 0) : (sc.oneShot === true ? 2 : 1);
    const tick = (Number.isFinite(sc.tick) ? sc.tick : 0) + 1;
    if (mode === 0 || (mode === 2 && tick >= ROP5_IDENTIFY_SCOOP_MAX_CUTS)) {
      next = { ...next, identifyScoop: null };
    } else {
      const cutIdx = mode === 2
        ? Math.min(tick, ROP5_IDENTIFY_SCOOP_MAX_CUTS - 1)
        : tick % ROP5_IDENTIFY_SCOOP_MAX_CUTS;
      next = { ...next, identifyScoop: { ...sc, tick, mode, cutIdx } };
    }
  }
  return next;
}

const ROP5_COVER_DIRS = Object.freeze([
  [0, -1], [0, 1], [-1, 0], [1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1],
]);

function coverDirForType(type) {
  let t = ((type | 0) % 10 + 10) % 10;
  if (t === 8 || t === 9) t = 0; // side subtypes: fall back to the vertical sweep
  return ROP5_COVER_DIRS[t] ?? [0, 1];
}

function coverBoxForProgress(W, H, dirX, dirY, p) {
  const w = Math.round(W * p);
  const h = Math.round(H * p);
  return {
    x: dirX > 0 ? 0 : dirX < 0 ? W - w : 0,
    y: dirY > 0 ? 0 : dirY < 0 ? H - h : 0,
    w: dirX !== 0 ? w : W,
    h: dirY !== 0 ? h : H,
  };
}

function coverPlaneValue(W, H, dirX, dirY, x, y) {
  const u = dirX > 0 ? x / W : (W - x) / W;
  const v = dirY > 0 ? y / H : (H - y) / H;
  return u + v;
}

function clipCoverPolygon(pts, W, H, dirX, dirY, limit) {
  if (!pts.length) return [];
  const out = [];
  let prev = pts[pts.length - 1];
  let prevVal = coverPlaneValue(W, H, dirX, dirY, prev.x, prev.y) - limit;
  let prevIn = prevVal <= 0;
  for (const cur of pts) {
    const curVal = coverPlaneValue(W, H, dirX, dirY, cur.x, cur.y) - limit;
    const curIn = curVal <= 0;
    if (curIn !== prevIn) {
      const t = prevVal / (prevVal - curVal);
      out.push({
        x: Math.round(prev.x + (cur.x - prev.x) * t),
        y: Math.round(prev.y + (cur.y - prev.y) * t),
      });
    }
    if (curIn) out.push({ x: Math.round(cur.x), y: Math.round(cur.y) });
    prev = cur;
    prevVal = curVal;
    prevIn = curIn;
  }
  return out;
}

function coverPolygonForProgress(W, H, dirX, dirY, progress) {
  const p = Math.max(0, Math.min(1, progress));
  const rect = [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }];
  return clipCoverPolygon(rect, W, H, dirX, dirY, 2 * p);
}

function coverBoundsFromPoints(pts, W, H) {
  if (!pts.length) return { x: 0, y: 0, w: 0, h: 0 };
  let minX = W;
  let minY = H;
  let maxX = 0;
  let maxY = 0;
  for (const pt of pts) {
    minX = Math.min(minX, pt.x);
    minY = Math.min(minY, pt.y);
    maxX = Math.max(maxX, pt.x);
    maxY = Math.max(maxY, pt.y);
  }
  return { x: minX, y: minY, w: Math.max(0, maxX - minX), h: Math.max(0, maxY - minY) };
}

function coverHoldBlackOp(state, W, H) {
  const box = { x: 0, y: 0, w: W, h: H };
  return {
    stage: 'slmBg', kind: 'rect', progress: 1, dir: 'in', holdBlack: true, alpha: 1,
    type: state.coverType ?? 0, dirX: 0, dirY: 0, box: { ...box },
    el: { box: { ...box }, color: 0xff000000, alpha: 1 },
  };
}

function coverProgressFor(ct) {
  if (!ct || !(ct.total > 0)) return 1;
  const raw = Math.min(1, (ct.tick + 1) / ct.total);
  return ct.dir === 'in' ? raw : Math.max(0, 1 - raw);
}

function diagonalCoverOp(ct, geom) {
  const { W, H, progress, type, dirX, dirY } = geom;
  const polygon = coverPolygonForProgress(W, H, dirX, dirY, progress);
  if (polygon.length < 3) return null;
  const box = coverBoundsFromPoints(polygon, W, H);
  return {
    stage: 'slmBg', kind: 'bgeffect-cover', progress,
    dir: ct?.dir ?? 'in', type, dirX, dirY,
    polygon, points: polygon, clip: true, box,
    el: { box: { ...box }, color: 0xff000000, alpha: 1, polygon },
  };
}

function planBgCoverOp(state, W, H) {
  if (state.coverHoldBlack && !state.coverTransition) return coverHoldBlackOp(state, W, H);
  if (!state.covered && !state.coverTransition) return null;
  const ct = state.coverTransition;
  const progress = coverProgressFor(ct);
  if (progress <= 0) return null;
  const type = ct?.type ?? state.coverType ?? 0;
  const [dirX, dirY] = coverDirForType(type);
  if (dirX !== 0 && dirY !== 0) {
    return diagonalCoverOp(ct, { W, H, progress, type, dirX, dirY });
  }
  const box = coverBoxForProgress(W, H, dirX, dirY, progress);
  return {
    stage: 'slmBg',
    kind: 'rect',
    progress,
    dir: ct?.dir ?? 'in',
    type,
    dirX,
    dirY,
    box: { ...box },
    el: { box: { ...box }, color: 0xff000000, alpha: 1 },
  };
}

function resolveBgTables(arg) {
  if (!arg || typeof arg !== 'object') return null;
  if (arg.sheets) return arg;
  if (arg.tables && typeof arg.tables === 'object') return arg.tables;
  return arg;
}

function resolveIdentifyScoopSprite(tables) {
  const rows = resolveBgTables(tables)?.sheets?.SET_40?.rows;
  let setNo = ROP5_BGEFFECT_SPRITES.identifyScoop.setNo;
  let dataIdx = ROP5_BGEFFECT_SPRITES.identifyScoop.dataIdx;
  if (rows && rows.byteLength >= 0x7ea + 2) {
    const dv = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
    const s = dv.getInt16(0x7dc, true);
    const d = dv.getInt16(0x7ea, true);
    if (s >= 0) setNo = s;
    if (d >= 0) dataIdx = d;
  }
  return { setNo, dataIdx };
}

function resolveCoverEdgeSprite(tablesArg) {
  const rows = resolveBgTables(tablesArg)?.sheets?.SET_40?.rows;
  let setNo = ROP5_BGEFFECT_SPRITES.coverTransition.setNo;
  const dataIdx = ROP5_BGEFFECT_SPRITES.coverTransition.dataIdx;
  if (rows && rows.byteLength >= 0x6a) {
    const dv = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
    const s = dv.getInt16(0x68, true);
    if (s > 0) setNo = s;
  }
  return { setNo, dataIdx };
}

function coverEdgePose(W, H, dirX, dirY, progress, box) {
  if (dirX !== 0 && dirY !== 0) {
    const x = dirX > 0 ? W * progress : W * (1 - progress);
    const y = dirY > 0 ? H * progress : H * (1 - progress);
    return { x: Math.round(x), y: Math.round(y), rotation: Math.atan2(-dirY * H, dirX * W) };
  }
  if (dirX !== 0) {
    return { x: Math.round(dirX > 0 ? box.x + box.w : box.x), y: Math.round(H / 2), rotation: Math.PI / 2 };
  }
  return { x: Math.round(W / 2), y: Math.round(dirY > 0 ? box.y + box.h : box.y), rotation: 0 };
}

function coverEdgeOp(tablesArg, W, H, coverOp, ct) {
  const spec = resolveCoverEdgeSprite(tablesArg);
  const pose = coverEdgePose(W, H, coverOp.dirX, coverOp.dirY, coverOp.progress, coverOp.box);
  const tick = Math.max(0, (ct?.tick ?? 0) | 0);
  return {
    stage: 'slmBg', kind: 'sprite', edge: true,
    x: pose.x, y: pose.y, rotation: pose.rotation, angleDeg: (pose.rotation * 180) / Math.PI,
    sprite: { setNo: spec.setNo, dataIdx: spec.dataIdx, cutIdx: tick, tick },
  };
}

function modWrap(value, span) {
  if (!(span > 0)) return value;
  return ((value % span) + span) % span;
}

function quickScrollAxisPositions(base, speed, span) {
  if (!speed) return [base];
  const wrapped = modWrap(base, span);
  return [wrapped, wrapped - span];
}

function pushQuickScrollOps(ops, qs, W, H) {
  const spec = ROP5_BGEFFECT_SPRITES.quickScroll[qs.type] ?? ROP5_BGEFFECT_SPRITES.quickScroll[0];
  const total = Math.max(1, qs.total | 0);
  const tick = qs.tick | 0;
  const cutIdx = modWrap(tick, total);
  const sx = qs.xSpeed ?? qs.speed ?? 0;
  const sy = qs.ySpeed ?? 0;
  const baseX = (W >> 1) + tick * sx;
  const baseY = (H >> 1) + tick * sy;
  const highSpeed = Math.abs(sx) >= W / 4 || Math.abs(sy) >= H / 4;
  if (!highSpeed) {
    ops.push({ stage: 'slmBg', kind: 'sprite', x: baseX, y: baseY, sprite: { ...spec, cutIdx, tick: qs.tick } });
    return;
  }
  const spanX = Number.isFinite(qs.bgW) && qs.bgW > 0 ? qs.bgW : W;
  const spanY = Number.isFinite(qs.bgH) && qs.bgH > 0 ? qs.bgH : H;
  const xs = quickScrollAxisPositions(baseX, sx, spanX);
  const ys = quickScrollAxisPositions(baseY, sy, spanY);
  for (const y of ys) {
    for (const x of xs) {
      ops.push({ stage: 'slmBg', kind: 'sprite', x, y, tile: true, sprite: { ...spec, cutIdx, tick: qs.tick } });
    }
  }
}

export function planRoP5BgEffectOps(state, viewW = ROP5_FIELD_VIEW_W, viewH = ROP5_FIELD_VIEW_H, tablesOrAssets = null) {
  if (!state) return [];
  const ops = [];
  const W = Number.isFinite(viewW) && viewW > 0 ? viewW : ROP5_FIELD_VIEW_W;
  const H = Number.isFinite(viewH) && viewH > 0 ? viewH : ROP5_FIELD_VIEW_H;
  if (state.quickScroll) pushQuickScrollOps(ops, state.quickScroll, W, H);
  const coverOp = planBgCoverOp(state, W, H);
  if (coverOp) ops.push(coverOp);
  const ct = state.coverTransition;
  if (coverOp && ct && coverOp.progress > 0 && coverOp.progress < 1) {
    ops.push(coverEdgeOp(tablesOrAssets, W, H, coverOp, ct));
  }
  if (state.blend && state.blend.alpha > 0) {
    const comp = BGEFFECT_BLEND_SUBTYPES[state.blend.subType] ?? null;
    ops.push({
      stage: 'slmBg',
      kind: 'bgeffect-rect',
      color: state.blend.color,
      alpha: Math.min(1, state.blend.alpha / 100),
      composite: comp,
      box: { x: 0, y: 0, w: W, h: H },
    });
  }
  if (state.identifyScoop) {
    pushIdentifyScoopOps(ops, state.identifyScoop, W, H, tablesOrAssets);
  }
  return ops;
}

const BGEFFECT_BLEND_SUBTYPES = Object.freeze({
  0: 'source-over',
  1: 'multiply',
  2: 'screen',
  3: 'overlay',
  4: 'hard-light',
  5: 'color-burn',
  6: 'color-dodge',
  7: 'difference',
});

const IDENTIFY_SCOOP_PANES = Object.freeze([
  Object.freeze({ dataIdx: 0, cuts: 22, x: (_W) => 0, y: (H) => H >> 1 }),
  Object.freeze({ dataIdx: 1, cuts: 13, x: (W) => W, y: (H) => H >> 1 }),
  Object.freeze({ dataIdx: 2, cuts: 10, x: (W) => W >> 1, y: (H) => H >> 1 }),
  Object.freeze({ dataIdx: 3, cuts: 22, x: (W) => W >> 1, y: (H) => H >> 1 }),
]);

function pushIdentifyScoopOps(ops, scoop, W, H, tables) {
  const mode = Number.isFinite(scoop.mode) ? (scoop.mode | 0) : (scoop.oneShot === true ? 2 : 1);
  if (mode === 0) return;
  const rawTick = Number.isFinite(scoop.tick) ? scoop.tick : scoop.cutIdx;
  const tick = Math.max(0, Math.trunc(Number.isFinite(rawTick) ? rawTick : 0));
  const { setNo } = resolveIdentifyScoopSprite(tables);
  for (const pane of IDENTIFY_SCOOP_PANES) {
    let cutIdx;
    if (mode === 2) {
      if (tick >= ROP5_IDENTIFY_SCOOP_MAX_CUTS) continue;
      cutIdx = Math.min(tick, pane.cuts - 1);
    } else {
      cutIdx = modWrap(tick, pane.cuts);
    }
    ops.push({
      stage: 'slmBg',
      kind: 'sprite',
      x: pane.x(W),
      y: pane.y(H),
      sprite: { setNo, dataIdx: pane.dataIdx, cutIdx, tick },
    });
  }
}

function paintBgPolygon(ctx, pts, box) {
  if (!Array.isArray(pts) || pts.length < 3) return false;
  if (typeof ctx.beginPath !== 'function' || typeof ctx.moveTo !== 'function'
    || typeof ctx.lineTo !== 'function') return false;
  const xy = (p) => (Array.isArray(p) ? p : [p.x, p.y]);
  const first = xy(pts[0]);
  ctx.beginPath();
  ctx.moveTo(first[0], first[1]);
  for (let i = 1; i < pts.length; i += 1) {
    const pt = xy(pts[i]);
    ctx.lineTo(pt[0], pt[1]);
  }
  if (typeof ctx.closePath === 'function') ctx.closePath();
  if (typeof ctx.clip === 'function') {
    ctx.clip();
    ctx.fillRect(box.x, box.y, box.w, box.h);
    return true;
  }
  if (typeof ctx.fill === 'function') {
    ctx.fill();
    return true;
  }
  return false;
}

export function paintRoP5BgEffectOp(ctx, op) {
  if (!ctx || !op) return 0;
  const kinds = ['bgeffect-rect', 'bgeffect-cover', 'rect'];
  if (!kinds.includes(op.kind)) return 0;
  const box = op.box ?? op.el?.box;
  if (!box || typeof ctx.fillRect !== 'function') return 0;
  const color = op.color ?? op.el?.color ?? 0xff000000;
  const r = (color >>> 16) & 0xff;
  const g = (color >>> 8) & 0xff;
  const b = color & 0xff;
  const alpha = Math.max(0, Math.min(1, op.alpha ?? op.el?.alpha ?? 1));
  const canSave = typeof ctx.save === 'function' && typeof ctx.restore === 'function';
  const prev = { alpha: ctx.globalAlpha, composite: ctx.globalCompositeOperation };
  if (canSave) ctx.save();
  try {
    ctx.globalAlpha = alpha;
    if (op.composite) ctx.globalCompositeOperation = op.composite;
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    const pts = op.polygon ?? op.points ?? op.el?.polygon;
    if (paintBgPolygon(ctx, pts, box)) return 1;
    ctx.fillRect(box.x, box.y, box.w, box.h);
    return 1;
  } finally {
    if (canSave) ctx.restore();
    else {
      ctx.globalAlpha = prev.alpha;
      ctx.globalCompositeOperation = prev.composite;
    }
  }
}
