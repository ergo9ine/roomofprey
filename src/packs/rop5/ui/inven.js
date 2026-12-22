/** RoP5 Form 3 inventory (`cFormInven`, gameui set 2, `blobs/gameui.png/1_2.bin`).
 *
 * Canonical inventory form only: the 800x480 authored layout is anchored
 * onto the live surface (`roP5AnchoredLayout`, like Form 1 HUD) and painted
 * from the real `SET_230` sprite records. No synthetic grid fallback exists:
 * with no parsed form the exact anchored 1_2.bin defaults below apply, so
 * the synchronous open path works on frame 0.
 * - Background/strip/top-box triplets: regs 0..8 (SET_230 dataIdx 13..21).
 * - Carousel slots: regs 11..15 (160x120 @ y=57); selected item is centred.
 * - Arrows: touch regs 20/21 (58x120 @ y=60), art SET_230 dataIdx 0/1.
 * - Use: reg 49 button (SET_230 dataIdx 10) + centre panel reg 99.
 * - Cancel: reg 98 top-left panel; wider zone reg 57 bottom panel.
 * - Pass targets: regs 92..97 row (102x102 @ y=265) when passChars active.
 * - Text: selected item name/description from SET_03 ITEM (s0/s1 pool
 *   strings) inside the reg-57 bottom description box.
 * @module ui/rop5/inven
 */
import { describeCflBlit as describeRoP5Blit, paintCflBlit as paintRoP5Blit } from '../../../platform/primitives/cfl-draw.js';
import { roP5AnchoredLayout, truncHalf } from '../core/coords.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../core/sprite-anim.js';
import { getRoP5Text } from '../core/tables.js';
import { describeRoP5Cut, describeRoP5Frame, paintRoP5Frame } from '../render/sprite.js';
import { ROP5_FONT_SLOTS, paintRop5TextBlock } from '../render/typography.js';
import { parseRoP5Form } from './forms.js';

/**
 * @typedef {{ x: number, y: number, w: number, h: number }} InvenRect
 * @typedef {{ width: number, height: number }} InvenSurface
 * @typedef {{ slots?: readonly number[], imgSets?: readonly number[], imgNos?: readonly number[], curSlot?: number, curItem?: number, useMode?: number, passChar?: number }} InvenSnapshot
 * @typedef {{ slot: number, itemIdx: number, imgSet: number, imgNo: number }} InvenItem
 * @typedef {{ charId: number }} InvenPassChar
 */

export const ROP5_INVEN_FORM_ID = 3;
export const ROP5_INVEN_SPRITE_SET = 230;
export const ROP5_INVEN_CANCEL_SET = 230;
export const ROP5_INVEN_SLOT_COUNT = 15;

const FORM_W = 800;
const FORM_H = 480;
const DEFAULT_SURFACE = Object.freeze({ width: 960, height: 640 });
const INVEN_OUTLINE = '#000000';
const INVEN_FILL = '#ffffff';
const INVEN_TEXT_GAP = 4;
const INVEN_DESC_FILL = '#949494';
const INVEN_SLOT_POS_BIG = Object.freeze([
  Object.freeze([110, 62]), Object.freeze([270, 62]), Object.freeze([430, 62]),
  Object.freeze([590, 62]), Object.freeze([750, 62]),
]);
const INVEN_SLOT_POS_SMALL = Object.freeze([
  Object.freeze([270, 74]), Object.freeze([430, 74]), Object.freeze([590, 74]),
]);

/** Native Form-3 sprite actions from `1_2.bin` (`SET_230`). */
export const ROP5_INVEN_SPRITE_ACTIONS = Object.freeze({
  prev: Object.freeze({
    rest: Object.freeze({ setNo: 230, dataIdx: 0, cutIdx: 0 }),
    pressed: Object.freeze({ setNo: 230, dataIdx: 0, cutIdx: 1 }),
  }),
  next: Object.freeze({
    rest: Object.freeze({ setNo: 230, dataIdx: 1, cutIdx: 0 }),
    pressed: Object.freeze({ setNo: 230, dataIdx: 1, cutIdx: 1 }),
  }),
  use: Object.freeze({
    rest: Object.freeze({ setNo: 230, dataIdx: 10, cutIdx: 0 }),
    pressed: Object.freeze({ setNo: 230, dataIdx: 10, cutIdx: 0 }),
    appear: Object.freeze({ setNo: 230, dataIdx: 11, cutIdx: 0 }),
    close: Object.freeze({ setNo: 230, dataIdx: 12, cutIdx: 0 }),
  }),
  cancel: Object.freeze({
    rest: Object.freeze({ setNo: 230, dataIdx: 19, cutIdx: 0 }),
    pressed: Object.freeze({ setNo: 230, dataIdx: 20, cutIdx: 0 }),
    close: Object.freeze({ setNo: 230, dataIdx: 21, cutIdx: 0 }),
  }),
  background: Object.freeze({
    rest: Object.freeze({ setNo: 230, dataIdx: 13, cutIdx: 0 }),
    appear: Object.freeze({ setNo: 230, dataIdx: 14, cutIdx: 0 }),
    close: Object.freeze({ setNo: 230, dataIdx: 15, cutIdx: 0 }),
  }),
  strip: Object.freeze({
    rest: Object.freeze({ setNo: 230, dataIdx: 16, cutIdx: 0 }),
    appear: Object.freeze({ setNo: 230, dataIdx: 17, cutIdx: 0 }),
    close: Object.freeze({ setNo: 230, dataIdx: 18, cutIdx: 0 }),
  }),
  center: Object.freeze({
    rest: Object.freeze({ setNo: 230, dataIdx: 6, cutIdx: 0 }),
    appear: Object.freeze({ setNo: 230, dataIdx: 7, cutIdx: 0 }),
    close: Object.freeze({ setNo: 230, dataIdx: 8, cutIdx: 0 }),
    pressed: Object.freeze({ setNo: 230, dataIdx: 9, cutIdx: 0 }),
  }),
});

/** Wrap an inventory slot index into the native 15-slot belt (`cmp r6,#0xf`). */
export function rop5InvenSlotIndex(index) {
  const n = Number.isFinite(Number(index)) ? Math.trunc(Number(index)) : 0;
  return ((n % ROP5_INVEN_SLOT_COUNT) + ROP5_INVEN_SLOT_COUNT) % ROP5_INVEN_SLOT_COUNT;
}

/**
 * @param {InvenRect} rect
 * @returns {InvenRect}
 */
function freezeRect(rect) {
  return Object.freeze({
    x: Math.round(rect.x), y: Math.round(rect.y),
    w: Math.round(rect.w), h: Math.round(rect.h),
  });
}

/**
 * @param {any} surface
 * @returns {InvenSurface}
 */
function normSurface(surface) {
  const width = surface?.width ?? surface?.w;
  const height = surface?.height ?? surface?.h;
  return Object.freeze({
    width: Number.isFinite(width) && width > 0 ? Math.trunc(width) : DEFAULT_SURFACE.width,
    height: Number.isFinite(height) && height > 0 ? Math.trunc(height) : DEFAULT_SURFACE.height,
  });
}

/**
 * Anchored 1_2.bin defaults at 960x640, generalised by surface centre/size
 * exactly as `fnUiAdjustAreaByAnchor` places the centred panels.
 * @param {number} surfW
 * @param {number} surfH
 * @returns {Record<string, InvenRect | InvenRect[]>}
 */
function embeddedRects(surfW, surfH) {
  const cx = truncHalf(surfW);
  // Blob-anchored regs 11..15 at the 960 design size are
  // x = 81, 241, 400, 561, 721 (centre-anchored, not linear 160 steps).
  const slotStripOffsets = [-399, -239, -80, 81, 241];
  const slotStrip = [];
  for (let i = 0; i < 5; i += 1) {
    slotStrip.push(freezeRect({ x: cx + slotStripOffsets[i], y: 57, w: 160, h: 120 }));
  }
  const passBase = [];
  for (let i = 0; i < 6; i += 1) {
    passBase.push(freezeRect({ x: cx - 370 + i * 134, y: 265, w: 102, h: 102 }));
  }
  const indicators = [];
  for (let i = 0; i < ROP5_INVEN_SLOT_COUNT; i += 1) {
    indicators.push(freezeRect({ x: cx - 128 + i * 16, y: 197, w: 16, h: 22 }));
  }
  const descPanel = freezeRect({ x: 0, y: 281, w: surfW, h: Math.max(0, surfH - 351) });
  const LArrowTouch = freezeRect({ x: 0, y: 60, w: 58, h: 120 });
  const RArrowTouch = freezeRect({ x: surfW - 58, y: 60, w: 58, h: 120 });
  return {
    background: freezeRect({ x: cx - 671, y: 0, w: 1344, h: 320 }),
    strip: freezeRect({ x: cx - 674, y: surfH - 95, w: 1350, h: 95 }),
    topBox: freezeRect({ x: 0, y: 0, w: 162, h: 81 }),
    slotStrip,
    LArrow: freezeRect({ x: 0, y: 81, w: 51, h: 81 }),
    RArrow: freezeRect({ x: surfW - 51, y: 81, w: 51, h: 81 }),
    LArrowTouch,
    RArrowTouch,
    useButton: freezeRect({ x: cx - 23, y: 199, w: 47, h: 53 }),
    cancelButton: freezeRect({ x: 0, y: 0, w: 162, h: 81 }),
    cancelButtonTouch: freezeRect({ x: 0, y: 0, w: 160, h: 80 }),
    cancelZone: descPanel,
    descPanel,
    descBox: freezeRect({ x: 24, y: descPanel.y + 18, w: Math.max(0, surfW - 48), h: Math.max(0, descPanel.h - 36) }),
    descText: freezeRect({ x: 0, y: Math.max(0, surfH - 55), w: surfW, h: 42 }),
    centerItem: freezeRect({ x: cx - 115, y: 0, w: 230, h: 230 }),
    centerDisplay: freezeRect({ x: cx - 96, y: 0, w: 193, h: 285 }),
    centerTouch: freezeRect({ x: cx - 50, y: 62, w: 100, h: 100 }),
    passBase,
    indicators,
  };
}

/**
 * @param {any} form
 * @param {Map<any, InvenRect>} anchored
 * @param {number} reg
 * @returns {InvenRect | null}
 */
function anchoredReg(form, anchored, reg) {
  const ctrl = form?.regOrder?.[reg];
  const rect = ctrl ? anchored.get(ctrl) : null;
  return rect ? freezeRect(rect) : null;
}

/**
 * @param {any} form
 * @param {InvenSurface} surface
 * @returns {Record<string, InvenRect | InvenRect[]>}
 */
function baseRects(form, surface) {
  const base = embeddedRects(surface.width, surface.height);
  if (!form || !Array.isArray(form.regOrder) || form.regOrder.length === 0) return base;
  const anchored = roP5AnchoredLayout(form, surface.width, surface.height);
  const overlay = (key, reg) => {
    const rect = anchoredReg(form, anchored, reg);
    if (rect) base[key] = rect;
  };
  overlay('background', 0);
  overlay('strip', 6);
  overlay('topBox', 3);
  const LArrowTouch = anchoredReg(form, anchored, 20);
  const RArrowTouch = anchoredReg(form, anchored, 21);
  if (LArrowTouch) {
    base.LArrowTouch = LArrowTouch;
    base.LArrow = freezeRect({
      x: LArrowTouch.x, y: LArrowTouch.y + 21, w: 51, h: 81,
    });
  }
  if (RArrowTouch) {
    base.RArrowTouch = RArrowTouch;
    base.RArrow = freezeRect({
      x: RArrowTouch.x + RArrowTouch.w - 51, y: RArrowTouch.y + 21, w: 51, h: 81,
    });
  }
  overlay('useButton', 49);
  const cancelArt = anchoredReg(form, anchored, 3);
  if (cancelArt) base.cancelButton = cancelArt;
  base.cancelButtonTouch = freezeRect({ x: base.cancelButton.x, y: base.cancelButton.y, w: 160, h: 80 });
  overlay('cancelZone', 57);
  overlay('descPanel', 57);
  overlay('centerItem', 99);
  const centerArt = anchoredReg(form, anchored, 56);
  if (centerArt) base.centerDisplay = centerArt;
  base.descText = freezeRect({ x: 0, y: Math.max(0, surface.height - 55), w: surface.width, h: 42 });
  base.centerTouch = freezeRect({
    x: truncHalf(surface.width) - 50, y: 62, w: 100, h: 100,
  });
  base.indicators = embeddedRects(surface.width, surface.height).indicators;
  const strip = [11, 12, 13, 14, 15]
    .map((reg) => anchoredReg(form, anchored, reg))
    .filter(Boolean);
  if (strip.length === 5) base.slotStrip = strip;
  const pass = [92, 93, 94, 95, 96, 97]
    .map((reg) => anchoredReg(form, anchored, reg))
    .filter(Boolean)
    .sort((a, b) => a.x - b.x);
  if (pass.length === 6) base.passBase = pass;
  const desc = /** @type {InvenRect} */ (base.descPanel);
  base.descBox = freezeRect({
    x: desc.x + 24, y: desc.y + 18,
    w: Math.max(0, desc.w - 48), h: Math.max(0, desc.h - 36),
  });
  return base;
}

/**
 * @param {InvenRect} center
 * @param {number} count
 * @param {number} selected
 * @returns {InvenRect[]}
 */
function buildItemSlots(center, count, selected) {
  const slots = [];
  for (let k = 0; k < count; k += 1) {
    slots.push(freezeRect({
      x: center.x + (k - selected) * center.w,
      y: center.y, w: center.w, h: center.h,
    }));
  }
  return slots;
}

/**
 * @param {Record<string, InvenRect | InvenRect[]>} base
 * @param {number} passCount
 * @returns {InvenRect[]}
 */
function buildPassButtons(base, passCount) {
  const pool = /** @type {InvenRect[]} */ (base.passBase);
  const first = pool[0] ?? freezeRect({ x: 110, y: 265, w: 102, h: 102 });
  const out = [];
  for (let i = 0; i < passCount; i += 1) {
    out.push(pool[i] ?? freezeRect({
      x: first.x + i * (first.w + 32), y: first.y, w: first.w, h: first.h,
    }));
  }
  return out;
}

/**
 * @param {Record<string, InvenRect | InvenRect[]>} base
 * @param {InvenRect[]} itemSlots
 * @param {InvenRect[]} passButtons
 */
function buildRects(base, itemSlots, passButtons) {
  const LArrow = /** @type {InvenRect} */ (base.LArrow);
  const RArrow = /** @type {InvenRect} */ (base.RArrow);
  return Object.freeze({
    background: base.background,
    strip: base.strip,
    topBox: base.topBox,
    LArrow,
    lArrow: LArrow,
    RArrow,
    rArrow: RArrow,
    LArrowTouch: base.LArrowTouch ?? LArrow,
    RArrowTouch: base.RArrowTouch ?? RArrow,
    useButton: base.useButton,
    cancelButton: base.cancelButton,
    cancelButtonTouch: base.cancelButtonTouch ?? base.cancelButton,
    cancelZone: base.cancelZone,
    centerItem: base.centerItem,
    centerDisplay: base.centerDisplay,
    centerTouch: base.centerTouch ?? base.centerItem,
    descPanel: base.descPanel,
    descBox: base.descBox,
    desc: base.descBox,
    descText: base.descText,
    slotStrip: Object.freeze([.../** @type {InvenRect[]} */ (base.slotStrip)]),
    itemSlots: Object.freeze(itemSlots),
    passButtons: Object.freeze(passButtons),
    passBase: Object.freeze([.../** @type {InvenRect[]} */ (base.passBase)]),
    indicators: Object.freeze([.../** @type {InvenRect[]} */ (base.indicators)]),
  });
}

/**
 * @param {any} rects
 * @returns {any[]}
 */
function buildSprites(rects) {
  const A = ROP5_INVEN_SPRITE_ACTIONS;
  const sprite = (role, action, rect, reg, dy = 0) => Object.freeze({
    role,
    setNo: action.rest.setNo,
    dataIdx: action.rest.dataIdx,
    cutIdx: action.rest.cutIdx,
    pressedSetNo: action.pressed?.setNo ?? action.rest.setNo,
    pressedDataIdx: action.pressed?.dataIdx ?? action.rest.dataIdx,
    pressedCutIdx: action.pressed?.cutIdx ?? action.rest.cutIdx,
    x: rect.x, y: rect.y + dy, w: rect.w, h: rect.h, reg,
  });
  // Native Form 3 Draw order (`1_2.bin` reg order): background (reg 0),
  // cancel top-box (reg 3), bottom strip (reg 6), then the carousel
  // arrows. The centre-display/use sprites follow the arrows.
  return [
    sprite('background', A.background, rects.background, 0),
    sprite('cancel', A.cancel, rects.cancelButton, 3),
    sprite('strip', A.strip, rects.strip, 6),
    sprite('prev', A.prev, rects.LArrow, 20),
    sprite('next', A.next, rects.RArrow, 21),
    sprite('center', A.center, rects.centerDisplay, 56),
    sprite('use', A.use, rects.useButton, 50),
  ];
}

/**
 * Raw `SET_03` (`ITEM` sheet, stride 20) image ref: `+0x10` s16 `imgSet`,
 * `+0x12` s16 `imgNo` (negative `imgNo` normalises to `0`). This is a raw
 * `cGameImageSet` IMAGE asset, never a sprite set (`Item::DrawItemImg`).
 * @param {any} tables
 * @param {number} itemIdx
 * @returns {{ imgSet: number, imgNo: number }}
 */
/**
 * Raw `SET_03` close-action event ids for `itemIdx`: `+0x08` i32 is the
 * use event read by `cFormInven::CloseInven` @0x1540fe (`ldr.w [r8,#8]`)
 * and `+0x0c` i32 is the pass-char event read @0x15407a. Shipped rows store
 * both as i32 (`-1` = no event; see RunEventScript @0x150ef6). The ids are
 * relative: the session adds the current map `defOffset` (@0x150f0e), so
 * a row id lands on its map-band block without any hardcoding here.
 * @param {any} tables
 * @param {number} itemIdx
 * @returns {{ useEventId: number, passEventId: number }}
 */
export function rop5InvenItemActionEventIds(tables, itemIdx) {
  const fallback = Object.freeze({ useEventId: -1, passEventId: -1 });
  const sheet = tables?.sheets?.SET_03;
  if (!sheet?.rows || !Number.isInteger(itemIdx) || itemIdx < 0 || itemIdx >= sheet.count) return fallback;
  if (!Number.isInteger(sheet.stride) || itemIdx * sheet.stride + 0x10 > sheet.rows.byteLength) return fallback;
  try {
    const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
    const base = itemIdx * sheet.stride;
    return Object.freeze({
      useEventId: view.getInt32(base + 0x08, true),
      passEventId: view.getInt32(base + 0x0c, true),
    });
  } catch { return fallback; }
}

function imgRefFromTables(tables, itemIdx) {
  const fallback = { imgSet: -1, imgNo: 0 };
  const sheet = tables?.sheets?.SET_03;
  if (!sheet?.rows || !Number.isInteger(itemIdx) || itemIdx < 0 || itemIdx >= sheet.count) return fallback;
  if (itemIdx * sheet.stride + 0x14 > sheet.rows.byteLength) return fallback;
  const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const imgNo = view.getInt16(itemIdx * sheet.stride + 0x12, true);
  return Object.freeze({
    imgSet: view.getInt16(itemIdx * sheet.stride + 0x10, true),
    imgNo: imgNo >= 0 ? imgNo : 0,
  });
}

/**
 * @param {InvenSnapshot} snapshot
 * @param {any} tables
 * @param {number} i
 * @param {number} itemIdx
 * @returns {InvenItem}
 */
function resolveInvenItem(snapshot, tables, i, itemIdx) {
  const tableRef = imgRefFromTables(tables, itemIdx);
  const imgSets = Array.isArray(snapshot?.imgSets) ? snapshot.imgSets : [];
  const imgNos = Array.isArray(snapshot?.imgNos) ? snapshot.imgNos : [];
  const givenSet = Number.isInteger(imgSets[i]) ? imgSets[i] : tableRef.imgSet;
  const imgNo = Number.isInteger(imgNos[i]) && /** @type {number} */ (imgNos[i]) >= 0
    ? /** @type {number} */ (imgNos[i])
    : (tableRef.imgNo ?? 0);
  return Object.freeze({
    slot: i,
    itemIdx,
    imgSet: givenSet >= 0 ? givenSet : tableRef.imgSet,
    imgNo,
  });
}

/**
 * @param {InvenSnapshot} snapshot
 * @param {any} tables
 * @returns {InvenItem[]}
 */
function buildItems(snapshot, tables) {
  const slots = Array.isArray(snapshot?.slots) ? snapshot.slots : [];
  const items = [];
  for (let i = 0; i < slots.length; i += 1) {
    if (!Number.isInteger(slots[i]) || slots[i] < 0) continue;
    items.push(resolveInvenItem(snapshot, tables, i, slots[i]));
  }
  return items;
}

/**
 * @param {InvenItem[]} items
 * @param {InvenSnapshot} snapshot
 * @returns {number}
 */
function initialSelected(items, snapshot) {
  const bySlot = items.findIndex((item) => item.slot === snapshot?.curSlot);
  if (bySlot >= 0) return bySlot;
  const byItem = items.findIndex((item) => item.itemIdx === snapshot?.curItem);
  return byItem >= 0 ? byItem : 0;
}

/**
 * @param {any} passChars
 * @returns {InvenPassChar[]}
 */
function passCharSetNoOf(tables, charId) {
  const sheet = tables?.sheets?.SET_06;
  if (!Number.isInteger(charId) || charId < 0 || !sheet?.rows) return null;
  if (charId >= sheet.count || !Number.isInteger(sheet.stride) || sheet.stride < 0x28) return null;
  try {
    const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
    const at = charId * sheet.stride + 0x26;
    if (at + 2 > dv.byteLength) return null;
    const setNo = dv.getUint16(at, true);
    return Number.isInteger(setNo) && setNo >= 0 ? setNo : null;
  } catch {
    return null;
  }
}

function passCharEntry(entry, index, tables) {
  const charId = typeof entry === 'number'
    ? entry
    : (entry?.charId ?? entry?.id ?? entry?.char ?? entry?.index ?? index);
  if (!Number.isInteger(charId) || charId < 0) return null;
  const explicit = entry && typeof entry === 'object'
    ? (entry.charSetNo ?? entry.setNo) : null;
  const charSetNo = Number.isInteger(explicit) && explicit >= 0
    ? explicit
    : passCharSetNoOf(tables, charId);
  return Object.freeze({ charId, charSetNo });
}

function normalizePassChars(passChars, tables = null) {
  if (Array.isArray(passChars)) {
    return passChars
      .map((entry, index) => passCharEntry(entry, index, tables))
      .filter(Boolean);
  }
  if (Number.isInteger(passChars) && passChars >= 0) {
    return [passCharEntry(passChars, 0, tables)];
  }
  if (passChars && Number.isInteger(passChars.mask)) {
    const out = [];
    for (let bit = 0; bit < 31; bit += 1) {
      if ((passChars.mask >>> bit) & 1) out.push(passCharEntry(bit, bit, tables));
    }
    return out;
  }
  return [];
}

/**
 * @param {{ items: InvenItem[], selected: number, form: any, surface: InvenSurface, passChars: InvenPassChar[], tables?: any, passOpen?: boolean | null }} parts
 */
function buildOpenModel(parts) {
  const base = baseRects(parts.form, parts.surface);
  const strip = /** @type {InvenRect[]} */ (base.slotStrip);
  const center = strip[2] ?? freezeRect({ x: 400, y: 57, w: 160, h: 120 });
  const itemSlots = buildItemSlots(center, parts.items.length, parts.selected);
  const passButtons = buildPassButtons(base, parts.passChars.length);
  const rects = buildRects(base, itemSlots, passButtons);
  const formW = parts.form?.header?.w ?? FORM_W;
  const formH = parts.form?.header?.h ?? FORM_H;
  return Object.freeze({
    open: true,
    formId: ROP5_INVEN_FORM_ID,
    form: parts.form ?? null,
    surface: parts.surface,
    formW,
    formH,
    count: parts.items.length,
    items: Object.freeze(parts.items),
    selected: parts.selected,
    curSelSlot: parts.items[parts.selected]?.slot ?? -1,
    passChars: Object.freeze(parts.passChars),
    passOpen: parts.passOpen ?? null,
    drawerAnimStart: Number.isFinite(parts.drawerAnimStart) ? Math.trunc(parts.drawerAnimStart) : null,
    tables: parts.tables ?? null,
    rects,
    sprites: Object.freeze(buildSprites(rects)),
  });
}

/** Form-3 (`cFormInGame` sibling `blobs/gameui.png/1_2.bin`, 800x480) geometry loader. */
export async function rop5InvenFormGeometry(fetchBytes, surface = null) {
  if (typeof fetchBytes !== 'function') return null;
  try {
    const bytes = await fetchBytes('blobs/gameui.png/1_2.bin');
    if (!bytes) return null;
    const form = parseRoP5Form(bytes, { formIndex: 2 });
    if (form.formId !== ROP5_INVEN_FORM_ID) return null;
    return Object.freeze({ form, surface: surface ? normSurface(surface) : null });
  } catch {
    return null;
  }
}

/**
 * Open model for `cFormInven::OnOpen` @0x14b838: a closed `no-item` verdict
 * when every slot is empty, otherwise the centred carousel model.
 * @param {{ itemSnapshot?: InvenSnapshot, tables?: any, form?: any, surface?: any, passChars?: any, slots?: readonly number[], imgSets?: readonly number[], imgNos?: readonly number[] }} [opts]
 * @param {any} [surfaceArg]
 */
export function createRoP5InvenModel(opts = {}, surfaceArg = null) {
  const snapshot = /** @type {InvenSnapshot} */ (
    opts.itemSnapshot ?? (Array.isArray(opts.slots) ? opts : {})
  );
  const surface = normSurface(opts.surface ?? surfaceArg);
  const tables = opts.tables ?? null;
  const form = opts.form ?? null;
  const items = buildItems(snapshot, tables);
  if (items.length === 0) {
    return Object.freeze({
      open: false, reason: 'no-item', count: 0,
      formId: ROP5_INVEN_FORM_ID, formW: FORM_W, formH: FORM_H,
    });
  }
  return buildOpenModel({
    items,
    selected: initialSelected(items, snapshot),
    form,
    surface,
    passChars: normalizePassChars(opts.passChars ?? null, tables),
    tables,
    passOpen: opts.passOpen ?? null,
    drawerAnimStart: opts.drawerAnimStart ?? null,
  });
}

/**
 * Form 3 sprite sets only (`SET_230`). Item `imgSet`s are raw IMAGE sets
 * (`SET_03` `+0x10`), loaded via `rop5InvenRequiredImages`, never here.
 * @param {any} model
 * @returns {number[]}
 */
export function rop5InvenRequiredSets(model) {
  void model;
  return Object.freeze([ROP5_INVEN_SPRITE_SET]);
}

/**
 * Unique raw item images (`{ setNo, imgNo }`) for `mount.requestImage`.
 * @param {any} model
 * @returns {{ setNo: number, imgNo: number }[]}
 */
export function rop5InvenRequiredImages(model) {
  const seen = new Set();
  const out = [];
  for (const item of model?.items ?? []) {
    if (!Number.isInteger(item?.imgSet) || item.imgSet < 0) continue;
    const setNo = item.imgSet;
    const imgNo = Number.isInteger(item.imgNo) && item.imgNo >= 0 ? item.imgNo : 0;
    const key = `${setNo}:${imgNo}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(Object.freeze({ setNo, imgNo }));
  }
  return Object.freeze(out);
}

/**
 * @param {any} rect
 * @param {number} x
 * @param {number} y
 * @returns {boolean}
 */
function insideRect(rect, x, y) {
  return Boolean(rect && x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h);
}

/**
 * @param {any} model
 * @param {number} x
 * @param {number} y
 * @returns {string | null}
 */
function hitInven(model, x, y) {
  const rects = model.rects;
  for (let i = 0; i < rects.passButtons.length; i += 1) {
    if (insideRect(rects.passButtons[i], x, y)) return `pass:${i}`;
  }
  // The authored pass strip panels (regs 92..97) exist whether or not a
  // character is assigned: tapping an unassigned panel answers only the
  // UI click (guest probe) and never closes into the cancel zone below.
  const passBase = Array.isArray(rects.passBase) ? rects.passBase : [];
  for (let i = 0; i < passBase.length; i += 1) {
    if (insideRect(passBase[i], x, y)) return `pass-strip:${i}`;
  }
  if (insideRect(rects.useButton, x, y)) return 'use';
  if (insideRect(rects.LArrowTouch ?? rects.LArrow, x, y)) return 'lArrow';
  if (insideRect(rects.RArrowTouch ?? rects.RArrow, x, y)) return 'rArrow';
  for (let k = 0; k < rects.itemSlots.length; k += 1) {
    if (insideRect(rects.itemSlots[k], x, y)) return `item:${k}`;
  }
  if (insideRect(rects.centerTouch ?? rects.centerItem, x, y)) return 'use';
  if (insideRect(rects.cancelButtonTouch ?? rects.cancelButton, x, y)) return 'cancelButton';
  if (insideRect(rects.cancelZone, x, y)) return 'cancelZone';
  return null;
}

/**
 * @param {any} rec
 * @returns {string | null}
 */
function phaseOf(rec) {
  const phase = rec?.phase ?? rec?.kindPhase ?? null;
  if (phase === 'press' || phase === 'down') return 'press';
  if (phase === 'move' || phase === 'moved') return 'move';
  if (phase === 'release' || phase === 'up') return 'release';
  if (phase === 'cancelled' || phase === 'cancel') return 'cancelled';
  return null;
}

/**
 * @param {any} capture
 * @returns {string | null}
 */
function captureKeyOf(capture) {
  if (typeof capture === 'string' && capture !== '') return capture;
  if (typeof capture === 'number' && Number.isInteger(capture) && capture >= 0) return `item:${capture}`;
  if (capture && typeof capture === 'object') {
    return captureKeyOf(capture.captured ?? capture.capture ?? capture.nextCaptured ?? null);
  }
  return null;
}

/**
 * @param {any} model
 * @param {number} selected
 */
function withSelected(model, selected) {
  return buildOpenModel({
    items: [...model.items],
    selected,
    form: model.form ?? null,
    surface: normSurface(model.surface),
    passChars: [...model.passChars],
    tables: model.tables ?? null,
    passOpen: model.passOpen ?? null,
    drawerAnimStart: model.drawerAnimStart ?? null,
  });
}

/**
 * Rebuild the open model stamped with the tick its top-box (reg 3)
 * drawer animation started (a carousel select replays the
 * `230:21` sweep; see `paintModelSprites`).
 * @param {any} model
 * @param {number} startTick
 * @returns {any}
 */
export function rop5InvenWithDrawerAnimStart(model, startTick) {
  if (!model?.open || !Number.isFinite(startTick)) return model;
  return buildOpenModel({
    items: [...model.items],
    selected: model.selected,
    form: model.form ?? null,
    surface: normSurface(model.surface),
    passChars: [...model.passChars],
    tables: model.tables ?? null,
    passOpen: model.passOpen ?? null,
    drawerAnimStart: Math.trunc(startTick),
  });
}

/**
 * @param {any} model
 * @param {string} action
 * @param {any} nextModel
 * @param {number} selected
 */
function selectResult(model, action, nextModel, selected) {
  const item = nextModel.items[selected];
  return Object.freeze({
    action, model: nextModel, selected,
    curSelSlot: item?.slot ?? -1,
    slot: item?.slot ?? -1,
    itemIdx: item?.itemIdx ?? -1,
    imgSet: item?.imgSet ?? -1,
    close: false, handled: true, blocked: true,
    captured: null, capture: null, nextCaptured: null,
    status: 'release',
  });
}

/**
 * @param {any} model
 */
function useResult(model) {
  const item = model.items[model.selected];
  const events = rop5InvenItemActionEventIds(model.tables ?? null, item?.itemIdx ?? -1);
  return Object.freeze({
    action: 'use', model, selected: model.selected,
    slot: item?.slot ?? -1,
    itemIdx: item?.itemIdx ?? -1,
    imgSet: item?.imgSet ?? -1,
    useEventId: events.useEventId,
    passEventId: events.passEventId,
    eventId: events.useEventId,
    close: true, handled: true, blocked: true,
    captured: null, capture: null, nextCaptured: null,
    status: 'release',
  });
}

/**
 * @param {any} model
 */
function cancelResult(model) {
  const item = model.items[model.selected];
  return Object.freeze({
    action: 'cancel', model, selected: model.selected,
    slot: item?.slot ?? -1,
    itemIdx: item?.itemIdx ?? -1,
    close: true, handled: true, blocked: true,
    captured: null, capture: null, nextCaptured: null,
    status: 'release',
  });
}

/** Next belt index holding a real item (`itemIdx > 0`): the `SET_03` row-0
 *  placeholder (`none`) marks an empty slot for navigation — the native
 *  belt draws it in every empty slot but the arrows/wheel only stop on
 *  occupied slots, so an all-placeholder belt keeps its selection. */
function invenNextOccupiedIndex(items, from, dir) {
  const count = Array.isArray(items) ? items.length : 0;
  if (count <= 0) return from;
  const stepDir = dir < 0 ? -1 : 1;
  for (let step = 1; step <= count; step += 1) {
    const idx = (((from + stepDir * step) % count) + count) % count;
    if ((items[idx]?.itemIdx ?? 0) > 0) return idx;
  }
  return from;
}

/**
 * @param {any} model
 * @param {string} key
 * @param {number | null} startTick
 */
function activateInven(model, key, startTick = null) {
  const stamp = (/** @type {any} */ next) => (
    startTick !== null ? rop5InvenWithDrawerAnimStart(next, startTick) : next
  );
  if (key === 'lArrow') {
    const selected = invenNextOccupiedIndex(model.items, model.selected, -1);
    return selectResult(model, 'select', stamp(withSelected(model, selected)), selected);
  }
  if (key === 'rArrow') {
    const selected = invenNextOccupiedIndex(model.items, model.selected, 1);
    return selectResult(model, 'select', stamp(withSelected(model, selected)), selected);
  }
  if (key === 'use') return useResult(model);
  if (key === 'cancelButton' || key === 'cancelZone') return cancelResult(model);
  if (key.startsWith('pass-strip:')) {
    // Unassigned pass panel: the press answers with the UI click only
    // (host plays sound 15) and the drawer stays open.
    return selectResult(model, 'pass-strip', stamp(model), model.selected);
  }
  if (key.startsWith('pass:')) {
    const index = Number(key.slice(5));
    const item = model.items[model.selected];
    const events = rop5InvenItemActionEventIds(model.tables ?? null, item?.itemIdx ?? -1);
    return Object.freeze({
      action: 'pass-char', model, selected: model.selected,
      charId: model.passChars[index]?.charId ?? -1,
      slot: item?.slot ?? -1,
      itemIdx: item?.itemIdx ?? -1,
      useEventId: events.useEventId,
      passEventId: events.passEventId,
      eventId: events.passEventId,
      close: true, handled: true, blocked: true,
      captured: null, capture: null, nextCaptured: null,
      status: 'release',
    });
  }
  const index = Number(key.slice(5));
  if (index === model.selected) return useResult(model);
  return selectResult(model, 'select', stamp(withSelected(model, index)), index);
}

/**
 * @param {any} model
 * @param {string | null} captured
 * @param {string} status
 */
function heldResult(model, captured, status) {
  return Object.freeze({
    action: null, model, selected: model.selected,
    curSelSlot: model.curSelSlot,
    close: false, handled: true, blocked: true,
    captured, capture: captured, nextCaptured: captured,
    status,
  });
}

/**
 * Press captures, move tracks, release-inside activates (`CheckAreaTouchTypeState`).
 * @param {any} model
 * @param {any} rec
 * @param {any} [capture]
 */
export function handleRoP5InvenTouch(model, rec, capture = null) {
  if (!model?.open || !rec || !model.rects) return null;
  const phase = phaseOf(rec);
  if (!phase) return null;
  if (phase === 'cancelled') return heldResult(model, null, 'cancelled');
  const x = Number(rec.x);
  const y = Number(rec.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const cap = captureKeyOf(capture);
  if (phase === 'press') return heldResult(model, hitInven(model, x, y), 'down');
  if (phase === 'move') return heldResult(model, cap ?? hitInven(model, x, y), 'moved');
  const nowKey = hitInven(model, x, y);
  if (cap !== null && cap !== nowKey) return heldResult(model, null, 'release');
  const key = cap ?? nowKey;
  if (key === null) return heldResult(model, null, 'release');
  const rawTick = Number(rec.tick ?? rec.simTick ?? rec.timeTick);
  const startTick = Number.isFinite(rawTick) ? Math.trunc(rawTick) : null;
  return activateInven(model, key, startTick);
}

/**
 * Mouse-wheel carousel stepping for Form 3. Wheel down (`deltaY > 0`) advances
 * the selection, wheel up rewinds; the result clamps to `[0, count - 1]`
 * (no wrap, unlike arrow taps). Accepts a frozen inventory model (returns a
 * rebuilt model result) or a mutable selection state (`{ selected, max }`).
 * @param {any} state
 * @param {number} deltaY
 * @returns {any}
 */
export function rop5InvenWheel(state, deltaY) {
  if (!state || typeof state !== 'object') return false;
  const delta = typeof deltaY === 'object' && deltaY !== null
    ? invenWheelDelta(deltaY, null)
    : Number(deltaY);
  if (!Number.isFinite(delta) || delta === 0) return false;
  const steps = Math.max(1, Math.round(Math.abs(delta) / 100)) * (delta > 0 ? 1 : -1);
  if (Array.isArray(state.items)) {
    if (state.open === false || state.items.length === 0) return false;
    const cur = Number.isInteger(state.selected) ? state.selected : 0;
    const next = Math.max(0, Math.min(state.items.length - 1, cur + steps));
    if (next === cur) return state;
    const moved = withSelected(state, next);
    return Object.freeze({ ...moved, action: 'select', model: moved });
  }
  if (!Number.isInteger(state.selected)) return false;
  const max = Number.isInteger(state.max) ? state.max
    : (Number.isInteger(state.count) ? Math.max(0, state.count - 1) : 0);
  state.selected = Math.max(0, Math.min(max, state.selected + steps));
  return true;
}

/**
 * @param {any} tables
 * @param {number} itemIdx
 * @returns {{ name: string | null, desc: string | null }}
 */
function itemText(tables, itemIdx) {
  const sheet = tables?.sheets?.SET_03;
  if (!sheet || !Number.isInteger(itemIdx) || itemIdx < 0 || itemIdx >= sheet.count) {
    return { name: null, desc: null };
  }
  try {
    const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
    const base = itemIdx * sheet.stride;
    return {
      name: getRoP5Text(tables, 'pool', view.getUint32(base, true)),
      desc: getRoP5Text(tables, 'pool', view.getUint32(base + 4, true)),
    };
  } catch {
    return { name: null, desc: null };
  }
}

/**
 * @param {any} assets
 * @param {number} setNo
 * @param {number} image
 * @returns {any}
 */
function resolveDrawable(assets, setNo, image) {
  return assets?.spriteImage?.(setNo, image)
    ?? assets?.imageAt?.(setNo, image)
    ?? assets?.imageAt?.(image)
    ?? assets?.image?.(image)
    ?? null;
}

/**
 * @param {any} assets
 * @param {number} setNo
 * @param {number} image
 * @param {any} drawable
 * @param {number} scale
 * @returns {{ w: number, h: number }}
 */
function imageSizeOf(assets, setNo, image, drawable, scale) {
  const sized = assets?.imageSize?.(setNo, image);
  const w = sized?.w ?? sized?.width ?? drawable?.w ?? drawable?.width ?? 0;
  const h = sized?.h ?? sized?.height ?? drawable?.h ?? drawable?.height ?? 0;
  return { w: w * scale, h: h * scale };
}

/**
 * @param {any} ctx
 * @param {any} assets
 * @param {{ setNo: number, dataIdx: number, cutIdx: number, x: number, y: number, scale?: number }} record
 * @returns {number}
 */
function paintRecord(ctx, assets, record) {
  const { setNo, dataIdx, cutIdx, x, y, scale = 1 } = record;
  const parsed = assets?.spriteSet?.(setNo);
  if (!parsed) return 0;
  const data = parsed.spriteDatas?.[dataIdx];
  const cut = data?.cuts?.[cutIdx] ?? data?.cuts?.[0];
  if (!cut) return 0;
  try {
    const cutPlan = describeRoP5Cut(parsed, { x, y }, cut, { set: setNo });
    if (!cutPlan || cutPlan.frameIdx < 0) return 0;
    const images = new Map();
    for (const part of parsed.frames[cutPlan.frameIdx]?.parts ?? []) {
      if (!images.has(part.image)) {
        images.set(part.image, imageSizeOf(assets, setNo, part.image, resolveDrawable(assets, setNo, part.image), scale));
      }
    }
    const framePlan = describeRoP5Frame(parsed, cutPlan.frameIdx, {
      mode: 'fx', set: setNo, fx: cutPlan.fx,
      flipXbit: cutPlan.flipXbit, images, pt: cutPlan.origin,
    });
    if (!framePlan) return 0;
    return paintRoP5Frame(ctx, framePlan, {
      image: (/** @type {number} */ i) => resolveDrawable(assets, setNo, i),
    });
  } catch {
    return 0;
  }
}

/**
 * Paint one styled RoP5 text block through the shared typography module.
 * @param {any} ctx
 * @param {string | Uint8Array | null} text
 * @param {InvenRect} rect
 * @param {any} font
 * @param {Record<string, any>} [extra]
 * @returns {number}
 */
function paintInvenTextBlock(ctx, text, rect, font, extra = {}) {
  if (!ctx || typeof ctx.fillText !== 'function' || text === null || text === undefined) return 0;
  if (String(text).length === 0 || !(rect.w > 0) || !(rect.h > 0)) return 0;
  const safeText = typeof text === 'string' ? text.replace(/\t/g, ' ') : text;
  const base = {
    text: safeText, x: rect.x, y: rect.y, w: rect.w, h: rect.h,
    font, fill: INVEN_FILL, outline: INVEN_OUTLINE, strokeWidth: 2,
    align: 'left', ...extra,
  };
  if (typeof ctx.strokeText === 'function') return paintRop5TextBlock(ctx, base);
  let stub = null;
  try {
    stub = () => {};
    ctx.strokeText = stub;
  } catch {
    /* expected: frozen/non-extensible headless ctx paints fill-only */
    return paintRop5TextBlock(ctx, { ...base, outline: null, strokeWidth: 0 });
  }
  try {
    return paintRop5TextBlock(ctx, base);
  } finally {
    if (ctx.strokeText === stub) {
      try {
        delete ctx.strokeText;
      } catch {
        /* expected: non-extensible headless ctx keeps the temporary stub */
      }
    }
  }
}

const INVEN_PRESSED_ALIASES = Object.freeze({
  prev: 'prev', 'l-arrow': 'prev', larrow: 'prev', left: 'prev',
  next: 'next', 'r-arrow': 'next', rarrow: 'next', right: 'next',
  use: 'use', usebutton: 'use',
  cancel: 'cancel', cancelbutton: 'cancel', cancelzone: 'cancel', close: 'cancel',
});

/**
 * @param {any} pressedId
 * @returns {string | null}
 */
function normalizeInvenPressed(pressedId) {
  if (typeof pressedId !== 'string') return null;
  const raw = pressedId.trim().toLowerCase();
  if (raw === '') return null;
  if (raw.startsWith('pass:')) return raw;
  return INVEN_PRESSED_ALIASES[raw] ?? raw;
}

/**
 * @param {any} sprite
 * @param {string | null} pressedId
 * @returns {{ setNo: number, dataIdx: number, cutIdx: number }}
 */
function invenSpriteArt(sprite, pressedId) {
  let setNo = sprite.setNo ?? ROP5_INVEN_SPRITE_SET;
  let dataIdx = sprite.dataIdx ?? 0;
  let cutIdx = sprite.cutIdx ?? 0;
  if (pressedId !== null && sprite.role === pressedId && Number.isInteger(sprite.pressedDataIdx)) {
    setNo = Number.isInteger(sprite.pressedSetNo) ? sprite.pressedSetNo : setNo;
    dataIdx = sprite.pressedDataIdx;
    cutIdx = Number.isInteger(sprite.pressedCutIdx) ? sprite.pressedCutIdx : cutIdx;
  }
  return { setNo, dataIdx, cutIdx };
}

/**
 * @param {any} opts
 * @param {any} model
 * @returns {number}
 */
function invenTickOf(opts, model) {
  const raw = opts?.tick ?? opts?.animTick ?? model?.tick ?? 0;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
}

/**
 * Advance a multi-cut sprite with native `NextCut` timing at `tick`.
 * @param {any} assets
 * @param {{ setNo: number, dataIdx: number }} art
 * @param {number} tick
 * @param {number} fallback
 * @returns {number}
 */
function invenAnimatedCut(assets, art, tick, fallback) {
  if (!(tick > 0)) return fallback;
  const parsed = assets?.spriteSet?.(art.setNo);
  const data = parsed?.spriteDatas?.[art.dataIdx];
  const cuts = data?.cuts;
  if (!Array.isArray(cuts) || cuts.length <= 1) return fallback;
  const count = Math.min(cuts.length, Number.isInteger(data.cutCount) ? data.cutCount : cuts.length);
  if (count <= 1) return fallback;
  const list = cuts.slice(0, count);
  let cycle = 0;
  for (const cut of list) cycle += (Number(cut?.duration) || 0) + 1;
  if (cycle <= 0) return fallback;
  let steps = tick % cycle;
  let anim = freshRoP5Anim(art.dataIdx);
  const input = { cuts: list, cutCount: list.length };
  while (steps > 0) {
    anim = describeRoP5NextCut(input, anim).state;
    steps -= 1;
  }
  return anim.cutIdx;
}

/**
 * Total ticks a multi-cut sprite plays (`sum(duration + 1)`) from the
 * staged bytes; 0 when the set/data is unavailable.
 * @param {any} assets
 * @param {number} setNo
 * @param {number} dataIdx
 * @returns {number}
 */
function invenAnimTotal(assets, setNo, dataIdx) {
  const cuts = assets?.spriteSet?.(setNo)?.spriteDatas?.[dataIdx]?.cuts;
  if (!Array.isArray(cuts) || cuts.length === 0) return 0;
  let total = 0;
  for (const cut of cuts) total += (Number(cut?.duration) || 0) + 1;
  return total;
}

/**
 * @param {any} ctx
 * @param {any} model
 * @param {any} assets
 * @param {string | null} pressedId
 * @param {number} tick
 * @returns {number}
 */
function paintModelSprites(ctx, model, assets, pressedId = null, tick = 0, opts = {}) {
  const sprites = Array.isArray(model.sprites) && model.sprites.length > 0
    ? model.sprites
    : buildSprites(model.rects ?? buildRects(embeddedRects(960, 640), [], []));
  // The centre-display (regs 53-56) and Use-button (reg 49) sprite groups
  // are authored hidden in `1_2.bin` and only show while the pass-char
  // drawer is open; the rest frame carries neither.
  const passOpen = invenPassDrawerOpen(model, opts);
  let painted = 0;
  for (const sprite of sprites) {
    if (!passOpen && (sprite.role === 'center' || sprite.role === 'use')) continue;
    const art = invenSpriteArt(sprite, pressedId);
    // The reg-3 top-box replays its `230:21` drawer sweep for one anim
    // pass after a carousel select (stamped at the tap tick), then
    // settles back on the rest `230:19`. Elapsed counts the release
    // Process after the act plus the ticks since, matching the native
    // counter the settled frame samples (tap at 45 -> cut 11 at 55).
    let drawerAnim = false;
    if (sprite.role === 'cancel' && pressedId !== 'cancel'
      && Number.isFinite(model.drawerAnimStart)) {
      const elapsed = tick - model.drawerAnimStart + 1;
      const total = invenAnimTotal(assets, ROP5_INVEN_SPRITE_SET, 21);
      if (elapsed > 0 && total > 0 && elapsed < total) {
        art.setNo = ROP5_INVEN_SPRITE_SET;
        art.dataIdx = 21;
        art.cutIdx = invenAnimatedCut(assets, art, elapsed, 0);
        drawerAnim = true;
      } else if (elapsed >= total && total > 0) {
        art.setNo = sprite.setNo ?? ROP5_INVEN_SPRITE_SET;
        art.dataIdx = sprite.dataIdx ?? 19;
        art.cutIdx = sprite.cutIdx ?? 0;
        drawerAnim = true;
      }
    }
    if (!drawerAnim) art.cutIdx = invenAnimatedCut(assets, art, tick, art.cutIdx);
    painted += paintRecord(ctx, assets, {
      setNo: art.setNo, dataIdx: art.dataIdx, cutIdx: art.cutIdx,
      x: sprite.x, y: sprite.y,
    });
  }
  return painted;
}

/**
 * Draw the 15 belt slot indicators (`DrawItemBelt`): the selected slot
 * draws `230:3` and every other belt slot draws `230:4` (the native
 * empty-bag frame carries the selected marker plus fourteen `230:4`
 * markers; no cuts, silent skip).
 * @param {any} ctx
 * @param {any} model
 * @param {any} assets
 * @returns {number}
 */
function paintInvenIndicators(ctx, model, assets) {
  const rects = Array.isArray(model.rects?.indicators) ? model.rects.indicators : [];
  const selected = Number.isInteger(model.curSelSlot) && model.curSelSlot >= 0
    ? model.curSelSlot
    : model.selected;
  let painted = 0;
  for (let i = 0; i < rects.length; i += 1) {
    const rect = rects[i];
    const dataIdx = i === selected ? 3 : 4;
    const img = assets?.imageAt?.(ROP5_INVEN_SPRITE_SET, dataIdx);
    if (!img?.drawable || !(img.w > 0) || !(img.h > 0)) continue;
    const plan = describeRoP5Blit({
      imgW: img.w, imgH: img.h, sx: 0, sy: 0, sw: img.w, sh: img.h,
      dx: rect.x + (rect.w >> 1), dy: rect.y + (rect.h >> 1),
      align: 0x12,
      fx: { flags: 0x100, scaleX: 100, scaleY: 100, alpha: 100 },
    });
    painted += paintRoP5Blit(ctx, plan, img.drawable);
  }
  return painted;
}

function invenPassDrawerOpen(model, opts = {}) {
  if (opts.passOpen !== undefined) return Boolean(opts.passOpen);
  if (model.passOpen !== undefined && model.passOpen !== null) return Boolean(model.passOpen);
  return Array.isArray(model.passChars) && model.passChars.length > 0;
}

function paintInvenPassButtons(ctx, model, assets, pressedId = null, opts = {}) {
  void pressedId;
  const chars = Array.isArray(model.passChars) ? model.passChars : [];
  if (!invenPassDrawerOpen(model, opts) || chars.length === 0) return 0;
  const rects = Array.isArray(model.rects?.passButtons) ? model.rects.passButtons : [];
  const tables = opts.tables ?? model.tables ?? null;
  let painted = 0;
  const backData = chars.length > 3 ? 23 : 22;
  painted += paintRecord(ctx, assets, {
    setNo: ROP5_INVEN_SPRITE_SET, dataIdx: backData, cutIdx: 0, x: 0, y: 219,
  });
  for (let i = 0; i < rects.length && i < chars.length; i += 1) {
    const rect = rects[i];
    const entry = chars[i];
    const setNo = Number.isInteger(entry?.charSetNo) && entry.charSetNo >= 0
      ? entry.charSetNo
      : passCharSetNoOf(tables, entry?.charId);
    if (!Number.isInteger(setNo) || setNo < 0) continue;
    painted += paintRecord(ctx, assets, {
      setNo, dataIdx: 0, cutIdx: 0, x: rect.x, y: rect.y,
    });
    painted += paintRecord(ctx, assets, {
      setNo, dataIdx: 3, cutIdx: 0, x: rect.x, y: rect.y + rect.h - 24,
    });
  }
  return painted;
}

/**
 * `cFormInven::DrawItemBelt` scale: selected 100%, neighbours 90%, rest 80%.
 * @param {number} dist
 * @returns {number}
 */
function itemIconScalePct(dist) {
  if (dist === 0) return 100;
  return dist === 1 ? 90 : 80;
}

function itemIconAlphaPct(dist) {
  if (dist === 0) return 100;
  return dist === 1 ? 70 : 40;
}

function invenSlideOffset(opts, model) {
  const rawFrames = opts?.slideFrames ?? model?.slideFrames ?? 0;
  const frames = Math.max(0, Math.min(4, Number.isFinite(Number(rawFrames)) ? Math.trunc(Number(rawFrames)) : 0));
  if (frames === 0) return 0;
  const dir = Number.isFinite(Number(opts?.slideDir ?? model?.slideDir))
    ? Math.sign(Number(opts?.slideDir ?? model?.slideDir)) || 1 : 1;
  return frames * 32 * dir;
}

function invenBeltEntries(model, smallUi, opts) {
  const positions = smallUi ? INVEN_SLOT_POS_SMALL : INVEN_SLOT_POS_BIG;
  const centerIdx = Math.trunc(positions.length / 2);
  const centerSlot = Number.isInteger(model.curSelSlot) && model.curSelSlot >= 0
    ? rop5InvenSlotIndex(model.curSelSlot)
    : rop5InvenSlotIndex(model.items?.[model.selected]?.slot ?? model.selected ?? 0);
  const bySlot = new Map();
  for (const item of model.items ?? []) {
    if (Number.isInteger(item?.slot)) bySlot.set(rop5InvenSlotIndex(item.slot), item);
  }
  const passOpen = invenPassDrawerOpen(model, opts);
  const slidePx = invenSlideOffset(opts, model);
  const entries = [];
  for (let j = 0; j < positions.length; j += 1) {
    const offset = j - centerIdx;
    const dist = Math.abs(offset);
    const slotIdx = rop5InvenSlotIndex(centerSlot + offset);
    const [baseX, baseY] = positions[j];
    const slotX = baseX + slidePx;
    const alphaPct = passOpen && dist > 0 ? 30 : itemIconAlphaPct(dist);
    // Big-UI belt anchors come from the regs 11..15 panels themselves
    // (`DrawItemBelt` @0x154508 reads its slotX/slotY arrays and passes
    // them to `DrawItemImg` @0x11c8e8 as the 0x12-centre anchor): panel
    // centre at the design size. The icon painter adds the native
    // `(img - scaled) / 2` anchor term on top of this centre.
    const panel = !smallUi && Array.isArray(model.rects?.slotStrip)
      ? model.rects.slotStrip[j] : null;
    entries.push({
      j,
      item: bySlot.get(slotIdx) ?? null,
      slotIdx,
      offset,
      dist,
      slotX,
      slotY: baseY,
      beltAnchorX: panel ? panel.x + Math.trunc(panel.w / 2) + slidePx : null,
      beltAnchorY: panel ? panel.y + Math.trunc(panel.h / 2) : null,
      scalePct: itemIconScalePct(dist),
      alphaPct,
    });
  }
  return entries;
}

/**
 * Belt entry item, or the `SET_03` row-0 placeholder (`none` / `없당`,
 * image `981:0`) for an empty belt slot — the native carousel draws the
 * placeholder icon and name in every empty slot.
 * @param {any} entry
 * @param {any} model
 * @returns {InvenItem | null}
 */
function beltEntryItem(entry, model, tables = null) {
  if (entry.item) return entry.item;
  const ref = imgRefFromTables(tables ?? model?.tables ?? null, 0);
  if (!Number.isInteger(ref.imgSet) || ref.imgSet < 0) return null;
  return Object.freeze({ slot: entry.slotIdx, itemIdx: 0, imgSet: ref.imgSet, imgNo: ref.imgNo });
}

function paintBeltIcon(ctx, model, assets, entry) {
  const item = beltEntryItem(entry, model);
  if (!item || !Number.isInteger(item.imgSet) || item.imgSet < 0) return 0;
  const img = assets.imageAt(item.imgSet, item.imgNo ?? 0);
  if (!img?.drawable || !(img.w > 0) || !(img.h > 0)) return 0;
  // Native anchor (`DrawItemBelt` slot arrays -> `DrawItemImg` 0x12):
  // panel centre plus `(img - scaled) / 2` on each axis (120px icon:
  // +12 at 80%, +6 at 90%, +0 at 100%). The small-UI lane keeps the
  // legacy slot+50 anchor.
  const scaledW = Math.trunc((img.w * entry.scalePct) / 100);
  const scaledH = Math.trunc((img.h * entry.scalePct) / 100);
  const anchorX = entry.beltAnchorX != null
    ? entry.beltAnchorX + Math.trunc((img.w - scaledW) / 2)
    : entry.slotX + 50;
  const anchorY = entry.beltAnchorY != null
    ? entry.beltAnchorY + Math.trunc((img.h - scaledH) / 2)
    : entry.slotY + 50;
  const plan = describeRoP5Blit({
    imgW: img.w, imgH: img.h, sx: 0, sy: 0, sw: img.w, sh: img.h,
    dx: anchorX, dy: anchorY,
    align: 0x12,
    fx: {
      flags: 0x100, scaleX: entry.scalePct, scaleY: entry.scalePct,
      alpha: entry.alphaPct,
    },
  });
  return paintRoP5Blit(ctx, plan, img.drawable);
}

function paintItemIcons(ctx, model, assets, opts = {}) {
  if (typeof assets?.imageAt !== 'function') return 0;
  const smallUi = invenSmallUi(model, opts);
  const entries = invenBeltEntries(model, smallUi, opts);
  let painted = 0;
  for (const entry of entries) painted += paintBeltIcon(ctx, model, assets, entry);
  return painted;
}

function paintSlotNames(ctx, model, tables, opts = {}) {
  if (!ctx || typeof ctx.fillText !== 'function' || !tables) return 0;
  const smallUi = invenSmallUi(model, opts);
  const entries = invenBeltEntries(model, smallUi, opts);
  const font = ROP5_FONT_SLOTS.slot1;
  let painted = 0;
  for (const entry of entries) {
    const item = beltEntryItem(entry, model, tables);
    if (!item) continue;
    const text = itemText(tables, item.itemIdx ?? -1);
    if (!text.name) continue;
    const rect = freezeRect({ x: entry.slotX - 30, y: 18, w: 160, h: 30 });
    painted += paintInvenTextBlock(ctx, text.name, rect, font, {
      align: 'center', valign: 'middle', alpha: entry.alphaPct / 100,
      maxLines: 1, wrap: false, fill: INVEN_FILL, outline: INVEN_OUTLINE,
    });
  }
  return painted;
}

/**
 * @param {any} model
 * @returns {boolean}
 */
function invenSmallUi(model, opts = {}) {
  if (opts.smallUi === true || model.smallUi === true) return true;
  const surface = model.surface ?? DEFAULT_SURFACE;
  return surface.width < 960 || surface.height < 640;
}

/**
 * @param {any} ctx
 * @param {any} model
 * @param {any} tables
 * @param {any} [opts]
 * @returns {number}
 */
function paintModelText(ctx, model, tables, opts = {}) {
  const selectedItem = model.items[model.selected];
  if (!selectedItem || !tables) return 0;
  const surface = model.surface ?? DEFAULT_SURFACE;
  const descRect = model.rects?.descText ?? freezeRect({
    x: 0, y: Math.max(0, surface.height - 55), w: surface.width, h: 42,
  });
  const text = itemText(tables, selectedItem.itemIdx ?? -1);
  if (!text.desc) return 0;
  const slot0 = invenSmallUi(model, opts) ? ROP5_FONT_SLOTS.slot0.small : ROP5_FONT_SLOTS.slot0.big;
  return paintInvenTextBlock(ctx, text.desc, descRect, slot0, {
    align: 'center', valign: 'middle', maxLines: 1, wrap: false,
    fill: INVEN_DESC_FILL, outline: INVEN_OUTLINE,
  });
}

/**
 * @param {any} ctx2d
 * @param {any} model
 * @param {any} assets
 * @param {{ tables?: any, pressedId?: string, pressedControl?: string, pressed?: string, tick?: number, smallUi?: boolean }} [opts]
 * @returns {number}
 */
export function paintRoP5Inven(ctx2d, model, assets, opts = {}) {
  if (!ctx2d || !model?.open) return 0;
  const pressedId = normalizeInvenPressed(
    opts.pressedId ?? opts.pressedControl ?? opts.pressed ?? model.pressedId ?? model.pressedControl ?? null,
  );
  const tick = invenTickOf(opts, model);
  const tables = opts.tables ?? model.tables ?? null;
  // Native Form 3 Draw order: chrome sprites, belt item icons, belt
  // indicators, slot names, then the selected-item description.
  return paintModelSprites(ctx2d, model, assets, pressedId, tick, opts)
    + paintItemIcons(ctx2d, model, assets, opts)
    + paintInvenIndicators(ctx2d, model, assets)
    + paintInvenPassButtons(ctx2d, model, assets, pressedId, opts)
    + paintSlotNames(ctx2d, model, tables, opts)
    + paintModelText(ctx2d, model, tables, opts);
}

/**
 * @param {any} input
 * @param {any} opts
 * @returns {number}
 */
function invenWheelDelta(input, opts) {
  if (typeof input === 'number') return input;
  const rec = input && typeof input === 'object' ? input : {};
  const raw = rec.deltaY ?? rec.wheelDeltaY ?? rec.wheelDelta ?? rec.delta ?? rec.wheel
    ?? opts?.deltaY ?? opts?.delta ?? 0;
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Mouse-wheel carousel paging (used by `host/input-bridge.js`): wheel down
 * selects the next occupied inventory slot, wheel up the previous one, with
 * the same wrap/verdict shape as the native arrow buttons.
 * @param {any} model
 * @param {any} input wheel event or numeric delta
 * @param {{ deltaY?: number, delta?: number }} [opts]
 * @returns {any}
 */
export function rop5HandleInvenWheel(model, input, opts = {}) {
  if (!model?.open || !model.rects) return null;
  const count = Number.isInteger(model.count) ? model.count : (model.items?.length ?? 0);
  if (!Number.isInteger(count) || count <= 0) return null;
  const delta = invenWheelDelta(input, opts);
  if (!Number.isFinite(delta) || delta === 0) return null;
  const direction = delta < 0 ? -1 : 1;
  const selected = invenNextOccupiedIndex(model.items, model.selected, direction);
  const base = selectResult(model, 'select', withSelected(model, selected), selected);
  return Object.freeze({ ...base, wheel: true, delta, direction });
}

/** Prompt-compatible unprefixed alias for `rop5HandleInvenWheel`. */
export const handleInvenWheel = rop5HandleInvenWheel;
