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
} from './sprite.js';
import { describeCflBlit as describeRoP5Blit, paintCflBlit as paintRoP5Blit } from '../../../platform/primitives/cfl-draw.js';
import { PackError } from '../../../platform/primitives/errors.js';
import { applyRoP5Patch } from '../core/patches/policy.js';

function fail(kind, message) {
  throw new PackError('ROP5_FIELD', `rop5-field/${kind}: ${message}`, { pack: 'rop5', kind });
}

/** Standard design viewport dimensions (Ux == Phy). */
export const ROP5_VIEWPORT_W = 960;
export const ROP5_VIEWPORT_H = 640;
export const ROP5_FIELD_VIEW_W = ROP5_VIEWPORT_W;
export const ROP5_FIELD_VIEW_H = ROP5_VIEWPORT_H;

/** Hit-test tolerance in pixels (`cflSlmEventable::CheckCollision` @0x193986). */
export const ROP5_TRIGGER_TOLERANCE = 15;

/** Clue icon FX fade ramp (`GameEvSpClue::UpdateState1` @0x17fb8a: `[0x2f] += 5`,
 * clamped at 0x32 = 50 @0x17fb9c; alpha arg to the icon FX @0x17fcbc). */
export const ROP5_CLUE_FADE_STEP = 5;
export const ROP5_CLUE_ALPHA_MAX = 50;

/** [p5-S04] P5-C05 the state-2 revealed-icon SCALE LUT (.rodata @0x27dd1b, ten
 *  bytes `6b 69 67 64 62 60 5f 60 62 64`, indexed by sxtb[0x2d] @0x17fd2c; the
 *  next byte 0x31 starts the `15GameEvSpInquiry` typeinfo string, so the LUT
 *  ends at index 9). Passed as the SetTBLIT_FX scale arg @0x17fd42 (@0x18161c);
 *  != 100 sets SetScale2D @0x1b1728 -> fx flag 0x100 @0x1b1742. */
export const ROP5_CLUE_REVEAL_SCALE = Object.freeze([107, 105, 103, 100, 98, 96, 95, 96, 98, 100]);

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

    // [p5-S12] P5-C17: cflSlmElement::Construct copies word0 to [elem+0x10] (@0x196844-48); cflSlmEventable::Construct
    // @0x196bee derives the touch gates from it and reads the event/collision words (§1.5 of the S12 design).
    elem.word0 = elemId; // NB: `id`/`eventId` above are this FLAG word, not the event id
    elem.action = (elemId >>> 15) & 7; // [0x54] ubfx #15,#3 @0x196bfa
    elem.armed = (elemId >>> 12) & 1; // [0x64] ubfx #12,#1 @0x196c10
    if ((type === 3 || type === 4 || type === 5) && off + 0x3c <= u8.byteLength) {
      elem.event = view.getInt32(off + 0x28, true); // [0x6c] @0x196c1c-1e
      elem.collision = Object.freeze([ // [0x70..0x7c] @0x196c20-2e: x/y inset, w/h shrink
        view.getInt32(off + 0x2c, true), view.getInt32(off + 0x30, true),
        view.getInt32(off + 0x34, true), view.getInt32(off + 0x38, true),
      ]);
    }
    if (type === 5 && off + 0x48 <= u8.byteLength) {
      elem.trigU44 = view.getUint16(off + 0x44, true) === 1; // cflSlmTrigger [0x89] @0x196c3c-4c
      elem.door = view.getUint16(off + 0x46, true) === 1; // [0x8a]/[0x8b] @0x196c50-64
    }

    if (type === 4) {
      // Sprite: `cflSlmSprite::Construct` @0x196b22 (setNo @+0x20, motion @+0x22)
      if (off + 0x24 <= u8.byteLength) {
        elem.setNo = view.getInt16(off + 0x20, true);
        elem.motion = view.getInt16(off + 0x22, true);
      }
    } else if (type === 5) {
      // Trigger hitbox
      elem.trigger = true;
    } else if (type === 8 || type === 3) {
      // SimpleImage / Image: `cflSlmSimpleImage::Construct` @0x196aee
      // (`ldrh [r5,#0x20]` -> +0x5e, `ldrh [r5,#0x22]` -> +0x60; +0x24 -> +0x62,
      // +0x26 -> +0x64/+0x68/+0x6c; [el+0x10] bits 0x15..0x17 -> +0x70
      // `ubfx r3,r3,#0x15,#3` @0x196b1a). Negative (setNo|imgNo) skips the
      // draw (`cflSlmSimpleImage::Draw` @0x195e4e -> DrawImage @0x195ce0).
      if (off + 0x24 <= u8.byteLength) {
        elem.setNo = view.getInt16(off + 0x20, true);
        elem.imgNo = view.getInt16(off + 0x22, true);
      }
      if (off + 0x26 <= u8.byteLength) elem.stretch = view.getUint16(off + 0x24, true);
      if (off + 0x28 <= u8.byteLength) elem.p26 = view.getUint16(off + 0x26, true);
      // [el+0x10] bits 0x15..0x17 (@0x196b1a `ubfx r3,r3,#0x15,#3`) are the
      // runtime element-word flag, not a raw tag byte — not modelled here.
    } else if (type === 7) {
      // Rect
      if (off + 0x28 <= u8.byteLength) {
        elem.color1 = view.getUint32(off + 0x20, true);
        elem.color2 = view.getUint32(off + 0x24, true);
      }
    }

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

  const cam = {
    viewW,
    viewH,
    x,
    y,
    offsetX: 0,
    offsetY: 0,
    zoom,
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

  for (const elem of field.elements) {
    // Transform coordinates relative to camera
    const vx = elem.x - camX;
    const vy = elem.y - camY;

    // Viewport culling
    if (vx + elem.w < 0 || vx > viewW || vy + elem.h < 0 || vy > viewH) {
      continue;
    }

    const plannedEl = {
      ...elem,
      screenX: vx,
      screenY: vy,
    };
    plannedElements.push(plannedEl);

    // Negative (setNo|imgNo) is the engine's skip order (`DrawImage`
    // @0x195ce0 via `cflSlmSimpleImage::Draw` @0x195e4e, K-scene §1.3).
    if (elem.setNo < 0 || (elem.imgNo ?? elem.motion ?? 0) < 0) continue;

    if (elem.type === 4 && elem.setNo != null) {
      // Sprite
      ops.push({
        kind: 'sprite',
        elemIndex: elem.index,
        setNo: elem.setNo,
        dataIdx: elem.motion ?? 0,
        cutIdx: 0,
        x: vx,
        y: vy,
        w: elem.w,
        h: elem.h,
      });
    } else if ((elem.type === 8 || elem.type === 3) && elem.setNo != null) {
      // SimpleImage / Image
      ops.push({
        kind: 'image',
        elemIndex: elem.index,
        setNo: elem.setNo,
        imgNo: elem.imgNo ?? 0,
        box: { x: vx, y: vy, w: elem.w, h: elem.h },
      });
    } else if (elem.type === 7 && elem.color1 != null) {
      // Coloured rect
      ops.push({
        kind: 'rect',
        elemIndex: elem.index,
        color: elem.color1,
        box: { x: vx, y: vy, w: elem.w, h: elem.h },
      });
    } else if (elem.type === 5) {
      // Trigger
      ops.push({
        kind: 'trigger',
        elemIndex: elem.index,
        eventId: elem.eventId ?? elem.id,
        box: { x: vx, y: vy, w: elem.w, h: elem.h },
        screenX: vx,
        screenY: vy,
        w: elem.w,
        h: elem.h,
      });
    }
  }

  // Clue overlays (`GameEvSpClue::DrawClue` @0x17fbf4: per-slot drawables
  // blitted through DrawImg @0x18161d with FX alpha from the [0x2f] ramp,
  // +5/frame clamped at 50/100 @0x17fb8a-@0x17fb9e). The icon drawables are
  // runtime-created, so the VM publishes them (setNo/imgNo or a sprite spec);
  // an entry without art is planned only, never invented-painted.
  if (opts.clues && Array.isArray(opts.clues)) {
    for (const clue of opts.clues) {
      // A clue STRIP entry (`roP5ClueStripEntries`) is screen-space:
      // `DrawClue` draws at @0x15166e, OUTSIDE the slm field pass (the strip
      // centres come from the slot layout @0x17fa10, not the field plane), so
      // the camera must not move it.
      const cx = clue.screenSpace === true ? clue.x : clue.x - camX;
      const cy = clue.screenSpace === true ? clue.y : clue.y - camY;
      ops.push({
        kind: 'clue',
        id: clue.id,
        box: { x: cx, y: cy, w: clue.w ?? 64, h: clue.h ?? 64 },
        active: clue.active ?? true,
        setNo: clue.setNo,
        imgNo: clue.imgNo,
        sprite: clue.sprite,
        align: clue.align ?? 0, // DrawClue align 0x12 (h+v centre) @0x17fcfa
        alpha: clue.alpha ?? ROP5_CLUE_ALPHA_MAX,
      });
    }
  }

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
  const cutPlan = describeRoP5Cut(parsed, { x, y }, cut, { set: setNo });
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

export function paintRoP5Field(ctx, plan, assets, opts = {}) {
  let painted = 0;
  for (const op of plan?.ops ?? []) {
    switch (op.kind) {
      case 'trigger': {
        if (opts.debugTriggers) {
          ctx.save();
          ctx.strokeStyle = '#00ff00';
          ctx.lineWidth = 1;
          const b = op.box ?? op;
          ctx.strokeRect(b.x ?? op.screenX ?? 0, b.y ?? op.screenY ?? 0, b.w ?? op.w ?? 0, b.h ?? op.h ?? 0);
          ctx.restore();
          painted += 1;
        }
        break;
      }
      case 'sprite': {
        painted += paintSpriteRecord(ctx, assets, { setNo: op.setNo, dataIdx: op.dataIdx, cutIdx: op.cutIdx ?? 0, x: op.x, y: op.y, alpha: op.alpha ?? 100 });
        break;
      }
      case 'image': {
        const img = assets?.imageAt?.(op.setNo, op.imgNo);
        if (!img?.drawable) break;
        const blitPlan = describeRoP5Blit({
          imgW: img.w,
          imgH: img.h,
          sx: 0,
          sy: 0,
          sw: img.w,
          sh: img.h,
          dx: op.box.x,
          dy: op.box.y,
          fx: op.fx ?? null,
        });
        painted += paintRoP5Blit(ctx, blitPlan, img.drawable);
        break;
      }
      case 'rect': {
        const r = (op.color >>> 16) & 0xff;
        const g = (op.color >>> 8) & 0xff;
        const b = op.color & 0xff;
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(op.box.x, op.box.y, op.box.w, op.box.h);
        painted += 1;
        break;
      }
      case 'clue': {
        painted += paintFieldClueOp(ctx, op, assets, opts);
        break;
      }
      case 'cursor': {
        // `DrawCursorMot` @0x14f2f4: sprite [state+0x6c] at s16[+0x64]/[+0x68],
        // mode 1 -> the sprite ticks its own cuts (@0x192ae8 `NextCut`).
        if (op.sprite && op.sprite.setNo != null) {
          painted += paintSpriteRecord(ctx, assets, {
            setNo: op.sprite.setNo, dataIdx: op.sprite.dataIdx ?? 0, cutIdx: op.sprite.cutIdx ?? 0, x: op.x, y: op.y,
          });
        }
        break;
      }
      default:
        break;
    }
  }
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
  let value = main.remainingMs > 0 ? Math.trunc(main.remainingMs) : 0;
  let x = (motionX + 30) & 0xffff; // @0x151288
  const y = 7; // @0x15128e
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

/**
 * Per-element share of the op127-129 poll `cSlmEngineController::procEvent`
 * @0x10d35a: iterate field children ([field+0x44]/count +0x48); elements with
 * an event slot ([el+0x40] != 0) switch on type (tbb @0x10d382, table bytes
 * 03 06 0d 0e 0e 09):
 *   type 3 -> `cflSlmImage::ProcChangeFade` @0x1960d8
 *   type 4 -> `cflSlmSprite::ProcChangeMot` @0x1962cc
 *   type 5 -> `movs r4,#1` (trigger: instantly done @0x10d39c)
 *   type 6/7 -> loop continue unchanged (@0x10d39e)
 *   type 8 -> `cflSlmSimpleImage::ProcChangeFade` @0x196658
 * The AND at @0x10d398 (`ands r4, r0`) makes the whole poll complete only when
 * EVERY processed element reports done; no field (or NULL controller,
 * `cmp r6,#0` @0x110344) -> instantly done.
 * @param {Array<{type:number, done:boolean}>} pending processed elements with
 *   their per-element result (fade finished / motion reached end).
 * @returns {{done: boolean}} done <=> nothing pending (r4 stays 1).
 */
export function roP5ProcObjEventDone(pending) {
  for (const p of pending ?? []) {
    if (p.done !== true) return { done: false };
  }
  return { done: true };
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

/** Idle radii (`__ChangeState` @0x117726 movs #0xe6 / @0x11773c mov #0x14a). */
export const ROP5_FLASH_RADIUS_SMALL = 0xe6; // 230 px
export const ROP5_FLASH_RADIUS_BIG = 0x14a; // 330 px
/** Transition step per Update tick (@0x1177ac adds #0xa / @0x1177d8 subs #0xa). */
export const ROP5_FLASH_RADIUS_STEP = 10;
/** Light-texture geometry: hole to 80/128, opaque from 99/128 of the tile
 *  half (@0x11756c cmp #0x50 / @0x117570 cmp #0x63, 256-px texture). */
export const ROP5_FLASH_HOLE_NUM = 80;
export const ROP5_FLASH_EDGE_NUM = 99;
export const ROP5_FLASH_TEX_SIZE = 256;

/**
 * Fresh flashlight model: {mode 0, state -1, radius 0, cx 0, cy 0,
 * instance false}. `instance` mirrors the singleton at 0x2b6a4c (nothing is
 * allocated by op247 until ActivateFlashLight runs).
 */
export function createRoP5FlashLight() {
  return {
    instance: false,
    mode: 0, // [inst+0x18]
    state: -1, // [inst+0x1c] s8
    radius: 0, // [inst+0x1e] u16
    cx: 0, // [inst+0x14] u16
    cy: 0, // [inst+0x16] u16
  };
}

/**
 * `GameFlashLightEffect::ActivateFlashLight(s8 a1)` @0x117818 — op247's
 * body. `center` = {x,y} the controller re-arms on activate (@0x117882-
 * @0x1178be: view centre or the field's live flash centre — runtime, fed by
 * the mount; absent keeps the current centre). Pure (returns the next
 * model). Unknown a1 -> untouched (@0x11782c).
 */
export function roP5FlashActivate(f, a1, center = null) {
  const s8 = a1 << 24 >> 24;
  if (s8 === 0) return { ...f, instance: false, mode: 0, state: -1, radius: 0 };
  if (s8 !== 1 && s8 !== 2) return { ...f };
  if (!f.instance) {
    const fresh = { ...f, instance: true, mode: s8 };
    if (s8 === 1) {
      fresh.state = 0;
      fresh.radius = ROP5_FLASH_RADIUS_SMALL;
    } else {
      fresh.state = 1;
      fresh.radius = ROP5_FLASH_RADIUS_BIG;
    }
    if (center) {
      fresh.cx = center.x & 0xffff;
      fresh.cy = center.y & 0xffff;
    }
    return fresh;
  }
  const next = { ...f, instance: true, mode: s8 };
  next.state = s8 === 1 ? 2 : 3;
  if (center) {
    next.cx = center.x & 0xffff;
    next.cy = center.y & 0xffff;
  }
  return next;
}

/**
 * One `Update` tick (@0x117390 calls the [0x20] state fn; [0x24] is always
 * 0 so the direct-call path is the only live one). `eventFlag8` =
 * u8[gClInGameEvent+8]: while != 0 a transition snaps to its idle state
 * (@0x11779e-@0x1177a2 / @0x1177ca-@0x1177d0, which also re-arms the idle
 * radius through the changeState arm).
 */
export function stepRoP5FlashLight(f, { eventFlag8 = 0 } = {}) {
  const next = { ...f };
  if (next.state === 2) {
    if (eventFlag8 !== 0) {
      next.state = 0;
      next.radius = ROP5_FLASH_RADIUS_SMALL;
    } else {
      next.radius = Math.max(0, (next.radius - ROP5_FLASH_RADIUS_STEP) & 0xffff);
      if (next.radius <= ROP5_FLASH_RADIUS_SMALL) {
        next.state = 0;
        next.radius = ROP5_FLASH_RADIUS_SMALL;
      }
    }
  } else if (next.state === 3) {
    if (eventFlag8 !== 0) {
      next.state = 1;
      next.radius = ROP5_FLASH_RADIUS_BIG;
    } else {
      next.radius = (next.radius + ROP5_FLASH_RADIUS_STEP) & 0xffff; // uxth
      if (next.radius >= ROP5_FLASH_RADIUS_BIG) {
        next.state = 1;
        next.radius = ROP5_FLASH_RADIUS_BIG;
      }
    }
  }
  return next;
}

/**
 * `ProcForScriptEvent` @0x117354 (op247's poll): done = no instance, or the
 * idle Dummy state fn (states 0/1) — transitions 2/3 keep the thread
 * running. (The [0x24]!=0 busy branch @0x11736c is unreachable here: the
 * field is 0 in the ctor @0x1176b2 and every changeState store zeroes it
 * @0x11777a-@0x11777c.)
 */
export function roP5FlashPollDone(f) {
  if (!f.instance) return true;
  return f.state === 0 || f.state === 1;
}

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
 * @param {{viewW?:number, viewH?:number}} [opts]
 */
export function createRoP5FieldView(fieldOrBytes, opts = {}) {
  const field = fieldOrBytes && fieldOrBytes.elements
    ? fieldOrBytes
    : parseRoP5Field(fieldOrBytes);
  const viewW = opts.viewW ?? ROP5_FIELD_VIEW_W;
  const viewH = opts.viewH ?? ROP5_FIELD_VIEW_H;
  const camera = createRoP5FieldCamera(field.initialX, field.initialY, {
    viewW, viewH, fieldW: field.width, fieldH: field.height,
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
      visible: true,
      fade: 100,
      fadeTo: 100,
      animating: false,
      fading: false,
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
  return {
    field,
    camera,
    viewW,
    viewH,
    objects,
    byUid,
    clues: [],
    cursor: null,
  };
}

/** Resolve an object target (uid number or element array index) to an index.
 *  uid wins when it exists (the engine addresses elements by their event id);
 *  otherwise the raw integer is treated as an array index. -> index | -1. */
export function roP5FieldObjectIndex(view, target) {
  if (!view || !Number.isFinite(target)) return -1;
  const t = target | 0;
  if (view.byUid && view.byUid.has(t)) return view.byUid.get(t);
  if (t >= 0 && t < view.objects.length) return t;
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
  return withObject(view, i, { motion: m, animating: true });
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
  if (view.objects[i].fade === to && !view.objects[i].fading) return view;
  return withObject(view, i, { fadeTo: to, fading: true });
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
    if (o.animating) pending.push({ type: o.type, kind: 'motion', done: !o.animating });
    if (o.fading) pending.push({ type: o.type, kind: 'fade', done: !o.fading });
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
      next = { ...next, animating: false };
      changed = true;
    }
    if (next.fading) {
      if (next.fade < next.fadeTo) {
        const f = Math.min(next.fadeTo, next.fade + ROP5_FIELD_FADE_STEP);
        next = { ...next, fade: f, fading: f < next.fadeTo };
      } else if (next.fade > next.fadeTo) {
        const f = Math.max(next.fadeTo, next.fade - ROP5_FIELD_FADE_STEP);
        next = { ...next, fade: f, fading: f > next.fadeTo };
      } else {
        next = { ...next, fading: false };
      }
      changed = true;
    }
    return next;
  });
  return changed ? { ...view, objects } : view;
}

/** The obj/field poll done flag (procEvent @0x10d35a / @0x110344, K §8,
 *  roP5ProcObjEventDone): done once nothing is in flight. */
export function roP5FieldPollDone(view) {
  return roP5ProcObjEventDone(roP5FieldPendingObjects(view)).done;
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
  const next = { ...cam };
  next.x = Math.round(tx - cam.viewW / 2);
  next.y = Math.round(ty - cam.viewH / 2);
  clampRoP5FieldCamera(next, view.field.width, view.field.height);
  return { ...view, camera: next };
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

function applyFieldViewRuntime(ops, view, opts) {
  const byIndex = new Map(view.objects.map((o) => [o.index, o]));
  const gate = typeof opts?.objShow === 'function' ? opts.objShow : null;
  const out = [];
  for (let i = 0; i < ops.length; i += 1) {
    const op = ops[i];
    const o = byIndex.get(op.elemIndex);
    if (o) {
      if (o.visible === false) continue;
      if (gate && Number.isInteger(o.uid) && gate(o.uid) !== 1) continue;
      if (o.fade < 100) {
        const alpha = Math.max(0, Math.min(100, o.fade));
        if (op.kind === 'image') {
          out.push({ ...op, fx: { flags: 0, scaleX: 100, scaleY: 100, rot: 0, alpha, plain: -1, transforms: [] } });
          continue;
        }
        if (op.kind === 'sprite') {
          out.push({ ...op, alpha });
          continue;
        }
      }
    }
    out.push(op);
  }
  return out;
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
  };
  const runtimeElements = view.objects.map((o) => ({
    ...o,
    kind: o.kind === 'image' ? 'image' : o.kind,
    type: o.type,
    ...(o.kind === 'sprite' ? { motion: o.motion } : {}),
    ...(o.kind === 'image' ? { imgNo: o.motion } : {}),
    ...(o.kind === 'trigger' ? { active: o.visible } : {}),
  }));
  const plan = planRoP5Field({ ...view.field, elements: runtimeElements }, cam, {
    clues: opts.clues ?? view.clues,
    cursor: opts.cursor ?? view.cursor,
    debugTriggers: opts.debugTriggers,
    debugClues: opts.debugClues,
  });
  plan.ops = applyFieldViewRuntime(plan.ops, view, opts);
  return plan;
}

function sceneElementFromFieldOp(op) {
  if (op.kind === 'sprite') {
    const fadeFx = op.alpha != null && op.alpha < 100 ? { alpha: op.alpha } : {};
    return {
      kind: 'sprite',
      setNo: op.setNo,
      screenX: op.x,
      screenY: op.y,
      ...fadeFx,
      sprite: { setNo: op.setNo, dataIdx: op.dataIdx, cutIdx: op.cutIdx, tick: 0, ...fadeFx },
    };
  }
  if (op.kind === 'image') {
    return { kind: 'image', setNo: op.setNo, imgNo: op.imgNo, box: op.box, fx: op.fx };
  }
  if (op.kind === 'rect') {
    return { kind: 'rect', box: op.box, color: op.color };
  }
  return null;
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
  return { slm: true, field: { elements }, fx };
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

export function createRoP5CursorState() {
  return {
    mode: -1,
    x: 0,
    y: 0,
    tick: 0,
    itemTick: 0,
    itemOnce: false,
    itemSetNo: null,
    itemImgNo: -1,
    spriteSetNo: null,
    spriteDataIdx: 0,
  };
}

export function setRoP5Cursor(cursor, mode, x, y, opts = {}) {
  const prev = cursor ?? createRoP5CursorState();
  const nextX = Number.isFinite(x) && x >= 0 ? x : prev.x;
  const nextY = Number.isFinite(y) && y >= 0 ? y : prev.y;
  const active = mode !== -1;
  return {
    ...prev,
    mode,
    x: nextX,
    y: nextY,
    tick: mode !== prev.mode ? 0 : prev.tick,
    itemTick: active ? 0 : prev.itemTick,
    itemOnce: active,
    itemSetNo: opts.itemSetNo !== undefined ? opts.itemSetNo : prev.itemSetNo,
    itemImgNo: opts.itemImgNo !== undefined ? opts.itemImgNo : prev.itemImgNo,
    spriteSetNo: opts.spriteSetNo !== undefined ? opts.spriteSetNo : prev.spriteSetNo,
    spriteDataIdx: opts.spriteDataIdx !== undefined ? opts.spriteDataIdx : prev.spriteDataIdx,
  };
}

export function stepRoP5Cursor(cursor, spriteEnd = false) {
  if (!cursor || cursor.mode === -1) return cursor;
  const itemActive = cursor.mode === 1 && cursor.itemImgNo >= 0;
  const next = { ...cursor, tick: cursor.tick + 1 };
  if (itemActive) {
    next.itemTick += 1;
    next.itemOnce = false;
    if (next.itemTick >= ROP5_CURSOR_ITEM_TICKS || spriteEnd) next.mode = -1;
  } else if (spriteEnd) {
    next.mode = -1;
  }
  return next;
}

export function planRoP5Cursor(cursor, opts = {}) {
  if (!cursor || cursor.mode === -1) return [];
  const ops = [];
  const itemActive = cursor.mode === 1 && cursor.itemImgNo >= 0;
  if (!itemActive || cursor.itemOnce) {
    const setNo = opts.spriteSetNo ?? cursor.spriteSetNo;
    if (Number.isInteger(setNo) && setNo >= 0) {
      ops.push({
        stage: 'cursorMot',
        kind: 'sprite',
        x: cursor.x,
        y: cursor.y,
        sprite: { setNo, dataIdx: cursor.spriteDataIdx ?? 0, cutIdx: opts.cutIdx ?? 0, tick: cursor.tick },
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
  if (op.kind === 'sprite' && op.sprite?.setNo != null) {
    return paintSpriteRecord(ctx, assets, {
      setNo: op.sprite.setNo,
      dataIdx: op.sprite.dataIdx ?? 0,
      cutIdx: op.sprite.cutIdx ?? 0,
      x: op.x ?? 0,
      y: op.y ?? 0,
    });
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
    coverTransition: null,
    blend: null,
    quickScroll: null,
    identifyScoop: null,
  };
}

function applyBgCover(next, mode, typeArg, frames) {
  const dur = Math.max(0, (frames ?? 0) | 0);
  if (mode === 'in') {
    return { ...next, covered: dur === 0, coverTransition: dur > 0 ? { dir: 'in', type: (typeArg ?? 0) | 0, tick: 0, total: dur } : null };
  }
  return { ...next, covered: false, coverTransition: dur > 0 ? { dir: 'out', type: (typeArg ?? 0) | 0, tick: 0, total: dur } : null };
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

export function applyRoP5BgEffectEvent(state, evt) {
  const cur = state ?? createRoP5BgEffectState();
  if (!evt) return cur;
  const name = String(evt.name ?? '');
  const args = Array.isArray(evt.args) ? evt.args : [];
  if (name === 'PlayBGEffect_QuickScrollLine') {
    const idx = Math.max(0, Math.min(7, (args[0] ?? 0) | 0));
    const total = Math.max(1, (args[1] ?? 30) | 0);
    return { ...cur, quickScroll: { type: idx, tick: 0, total, speed: (args[2] ?? 0) | 0 } };
  }
  if (name === 'PlayBGEffect_CoverIn') return applyBgCover(cur, 'in', args[0], args[1]);
  if (name === 'PlayBGEffect_CoverOut') return applyBgCover(cur, 'out', args[0], args[1]);
  if (name === 'PlayBGEffect_IdentifyScoop') {
    const on = evt.enabled !== undefined ? Boolean(evt.enabled) : ((args[0] ?? 0) | 0) !== 0;
    return { ...cur, identifyScoop: on ? { tick: 0 } : null };
  }
  if (name === 'PlayBGEffect_EnableBlending') return applyBgBlend(cur, args);
  if (name === 'PlayBGEffect_DisableBlending') {
    if (!cur.blend) return cur;
    const total = Math.max(0, (args[0] ?? 0) | 0);
    if (total === 0) return { ...cur, blend: null };
    return { ...cur, blend: { ...cur.blend, targetAlpha: 0, step: -cur.blend.alpha / total, tick: 0, total } };
  }
  return cur;
}

export function stepRoP5BgEffect(state) {
  if (!state) return state;
  let next = state;
  if (next.coverTransition) {
    const ct = next.coverTransition;
    const tick = ct.tick + 1;
    if (tick >= ct.total) {
      next = { ...next, covered: ct.dir === 'in', coverTransition: null };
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
    next = { ...next, identifyScoop: { tick: next.identifyScoop.tick + 1 } };
  }
  return next;
}

function planBgCoverOp(state, W, H) {
  if (!state.covered && !state.coverTransition) return null;
  const ct = state.coverTransition;
  let alpha = 1;
  if (ct) {
    alpha = ct.dir === 'in'
      ? Math.min(1, (ct.tick + 1) / ct.total)
      : Math.max(0, 1 - (ct.tick + 1) / ct.total);
  }
  if (alpha <= 0) return null;
  return { stage: 'slmBg', kind: 'rect', el: { box: { x: 0, y: 0, w: W, h: H }, color: 0xff000000, alpha } };
}

function resolveIdentifyScoopSprite(tables) {
  const rows = tables?.sheets?.SET_40?.rows;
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

export function planRoP5BgEffectOps(state, viewW = ROP5_FIELD_VIEW_W, viewH = ROP5_FIELD_VIEW_H, tables = null) {
  if (!state) return [];
  const ops = [];
  const W = Number.isFinite(viewW) && viewW > 0 ? viewW : ROP5_FIELD_VIEW_W;
  const H = Number.isFinite(viewH) && viewH > 0 ? viewH : ROP5_FIELD_VIEW_H;
  if (state.quickScroll) {
    const spec = ROP5_BGEFFECT_SPRITES.quickScroll[state.quickScroll.type] ?? ROP5_BGEFFECT_SPRITES.quickScroll[0];
    ops.push({ stage: 'slmBg', kind: 'sprite', x: W >> 1, y: H >> 1, sprite: { ...spec, cutIdx: 0, tick: state.quickScroll.tick } });
  }
  const coverOp = planBgCoverOp(state, W, H);
  if (coverOp) ops.push(coverOp);
  if (state.blend && state.blend.alpha > 0) {
    const comp = { 1: 'multiply', 2: 'lighter' }[state.blend.subType] ?? null;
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
    const { setNo, dataIdx } = resolveIdentifyScoopSprite(tables);
    ops.push({ stage: 'slmBg', kind: 'sprite', x: W >> 1, y: H >> 1, sprite: { setNo, dataIdx, cutIdx: 0, tick: state.identifyScoop.tick } });
  }
  return ops;
}

export function paintRoP5BgEffectOp(ctx, op) {
  if (!ctx || !op || op.kind !== 'bgeffect-rect') return 0;
  const r = (op.color >>> 16) & 0xff;
  const g = (op.color >>> 8) & 0xff;
  const b = op.color & 0xff;
  ctx.save();
  try {
    ctx.globalAlpha = Math.max(0, Math.min(1, op.alpha ?? 1));
    if (op.composite) ctx.globalCompositeOperation = op.composite;
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(op.box.x, op.box.y, op.box.w, op.box.h);
    return 1;
  } finally {
    ctx.restore();
  }
}
