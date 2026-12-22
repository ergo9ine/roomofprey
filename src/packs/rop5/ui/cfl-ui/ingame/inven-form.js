// @ts-check
/** RoP5 `cfl-ui` in-game adapter: Inventory Form 3 (`1_2.bin`, `cFormInven`).
 *
 * A fresh `createCflUiForm` per call (non-singleton). Hydrates Form 3 rest,
 * appear, close, pass-drawer, and pressed visibility from the parsed blob
 * tree and hands off appear legs (`230:14`->`230:13`, `230:17`->`230:16`,
 * `230:11`->`230:10`, `230:7`->`230:6`) strictly via `SPRITE_END` with zero
 * hardcoded `cutIdx` overrides for appear transitions. Carousel item icons,
 * 15 belt indicators, optional pass-char drawer portraits, slot names (slot 1
 * 20px), and selected item description (slot 0 38px big / 28px small) paint
 * and emit canonical `rop5-draw-trace-v1` ops once on the trailing full-surface
 * host panel (offset 3368, stage-1) using its inherited `arg.clip`.
 *
 * Release-inside `KEYPRESS` wiring: arrows (regs 20/21), belt slots
 * (regs 11..15 / 17..19), use/center (regs 49/99), cancel (regs 98/57),
 * and pass-char portrait panels (regs 92..97 / 69..71 / 62..64 / 79..84).
 * @module ui/rop5/cfl-ui/ingame/inven-form
 */

import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from '../control.js';
import { createCflUiForm } from '../form.js';
import {
  cflUiAlphaByte,
  cflUiAnchoredBox,
  cflUiBlendMode,
  cflUiClipRect,
  cflUiIntersectClip,
  paintCflUiSprite,
} from '../index.js';
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING } from '../../forms.js';
import { isRoP5SmallUi } from '../../dialogue.js';
import {
  ROP5_INVEN_SLOT_COUNT,
  ROP5_INVEN_SPRITE_SET,
  rop5InvenItemActionEventIds,
  rop5InvenSlotIndex,
} from '../../inven.js';
import { getRoP5Text } from '../../../core/tables.js';
import {
  ROP5_FONT_SLOTS,
  paintRop5TextBlock,
  rop5FontSlot,
  wrapRop5TextLines,
} from '../../../render/typography.js';

const INVEN_BG_REST = 0;
const INVEN_BG_APPEAR = 1;
const INVEN_BG_CLOSE = 2;
const INVEN_CANCEL_REST = 3;
const INVEN_CANCEL_SWEEP = 4;
const INVEN_CANCEL_PRESSED = 5;
const INVEN_STRIP_REST = 6;
const INVEN_STRIP_APPEAR = 7;
const INVEN_STRIP_CLOSE = 8;
const INVEN_DESC_REG = 9;
const INVEN_BELT_BIG_REG = 10;
const INVEN_BELT_SMALL_REG = 16;
const INVEN_LEFT_ARROW_REG = 20;
const INVEN_RIGHT_ARROW_REG = 21;
const INVEN_NAMES_BIG_REG = 22;
const INVEN_NAMES_SMALL_REG = 28;
const INVEN_INDICATOR_FIRST_REG = 32;
const INVEN_USE_PANEL_REG = 49;
const INVEN_USE_REST = 50;
const INVEN_USE_APPEAR = 51;
const INVEN_USE_CLOSE = 52;
const INVEN_CENTER_REST = 53;
const INVEN_CENTER_APPEAR = 54;
const INVEN_CENTER_CLOSE = 55;
const INVEN_CENTER_PRESSED = 56;
const INVEN_CANCEL_ZONE_REG = 57;
const INVEN_PASS_3V_REG = 58;
const INVEN_PASS_3H_REG = 65;
const INVEN_PASS_6G_REG = 72;
const INVEN_PASS_6R_REG = 85;
const INVEN_CANCEL_BTN_REG = 98;
const INVEN_CENTER_TOUCH_REG = 99;

const INVEN_SLOT_REGS_BIG = Object.freeze([11, 12, 13, 14, 15]);
const INVEN_SLOT_REGS_SMALL = Object.freeze([17, 18, 19]);
const INVEN_NAME_REGS_BIG = Object.freeze([23, 24, 25, 26, 27]);
const INVEN_NAME_REGS_SMALL = Object.freeze([29, 30, 31]);
const INVEN_PASS_TOUCH_3V = Object.freeze([62, 63, 64]);
const INVEN_PASS_TOUCH_3H = Object.freeze([69, 70, 71]);
const INVEN_PASS_TOUCH_6G = Object.freeze([79, 80, 81, 82, 83, 84]);
const INVEN_PASS_TOUCH_6R = Object.freeze([96, 94, 92, 93, 95, 97]);

const INVEN_OUTLINE = '#000000';
const INVEN_NAME_FILL = '#ffffff';
const INVEN_DESC_FILL = '#949494';

/** Shipped SET_03 row-0 empty-slot placeholder (`none` / `없당`, image `981:0`). */
const EMPTY_SLOT_ITEM = Object.freeze({
  itemIdx: 0,
  imgSet: 981,
  imgNo: 0,
  name: 'none',
  desc: '없당',
});

/** Appear -> idle sprite reg pairs handed off purely on `SPRITE_END`. */
const BASE_APPEAR_PAIRS = Object.freeze([
  Object.freeze([INVEN_BG_APPEAR, INVEN_BG_REST]),
  Object.freeze([INVEN_STRIP_APPEAR, INVEN_STRIP_REST]),
]);
const PASS_APPEAR_PAIRS = Object.freeze([
  Object.freeze([INVEN_USE_APPEAR, INVEN_USE_REST]),
  Object.freeze([INVEN_CENTER_APPEAR, INVEN_CENTER_REST]),
]);

const PRESSED_ALIASES = /** @type {Readonly<Record<string, string>>} */ (Object.freeze({
  prev: 'prev', 'l-arrow': 'prev', larrow: 'prev', left: 'prev',
  next: 'next', 'r-arrow': 'next', rarrow: 'next', right: 'next',
  use: 'use', usebutton: 'use',
  center: 'center', centeritem: 'center', centerdisplay: 'center',
  cancel: 'cancel', cancelbutton: 'cancel', cancelzone: 'cancel', close: 'cancel',
}));

/** @param {any} arg @returns {boolean} true only for a release-inside touch. */
function isReleaseIn(arg) {
  return arg?.touchType === CFL_UI_TOUCH_TYPE.RELEASE_IN;
}

/** @param {any} ctrl @param {boolean} hidden hide/show one control. */
function setHidden(ctrl, hidden) {
  if (!ctrl) return;
  if (typeof ctrl.setVisible === 'function') {
    ctrl.setVisible(!hidden);
    return;
  }
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (hidden ? idWord | ROP5_ID_HIDDEN : idWord & ~ROP5_ID_HIDDEN) >>> 0;
}

/** @param {any} ctrl ensure a sprite control plays from cut 0. */
function ensurePlaying(ctrl) {
  if (!ctrl) return;
  if (typeof ctrl.startWithRepeatMode === 'function') {
    ctrl.startWithRepeatMode(ctrl.repeatMode ?? 0);
    return;
  }
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (idWord | ROP5_ID_PLAYING) >>> 0;
}

/** @param {any} ctrl stop a sprite control's playing flag. */
function stopPlaying(ctrl) {
  if (!ctrl) return;
  if (typeof ctrl.stopSprite === 'function') {
    ctrl.stopSprite();
    return;
  }
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (idWord & ~ROP5_ID_PLAYING) >>> 0;
}

/** @param {any} panel @returns {string | null} normalized pressed panel key. */
function normalizePressedPanel(panel) {
  if (typeof panel !== 'string') return null;
  const raw = panel.trim().toLowerCase();
  if (raw === '') return null;
  if (raw.startsWith('pass:')) return raw;
  return PRESSED_ALIASES[raw] ?? raw;
}

/** @param {any} ctrl @returns {any | null} first descendant sprite leaf. */
function findDescendantSprite(ctrl) {
  if (!ctrl) return null;
  if (ctrl.kind === 3) return ctrl;
  for (const child of ctrl.children ?? []) {
    const found = findDescendantSprite(child);
    if (found) return found;
  }
  return null;
}

/** @param {any} tables @param {number} itemIdx @returns {{ imgSet: number, imgNo: number }} */
function itemImgFromTables(tables, itemIdx) {
  const sheet = tables?.sheets?.SET_03;
  if (!sheet?.rows || !Number.isInteger(itemIdx) || itemIdx < 0 || itemIdx >= sheet.count) {
    return { imgSet: -1, imgNo: 0 };
  }
  if (itemIdx * sheet.stride + 0x14 > sheet.rows.byteLength) return { imgSet: -1, imgNo: 0 };
  const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const imgNo = view.getInt16(itemIdx * sheet.stride + 0x12, true);
  return {
    imgSet: view.getInt16(itemIdx * sheet.stride + 0x10, true),
    imgNo: imgNo >= 0 ? imgNo : 0,
  };
}

/** @param {any} tables @param {number} itemIdx @returns {{ name: string | null, desc: string | null }} */
function itemTextFromTables(tables, itemIdx) {
  const sheet = tables?.sheets?.SET_03;
  if (!sheet?.rows || !Number.isInteger(itemIdx) || itemIdx < 0 || itemIdx >= sheet.count) {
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

/** @param {any} tables @param {number} charId @returns {number | null} */
function passCharSetNoOf(tables, charId) {
  const sheet = tables?.sheets?.SET_06;
  if (!Number.isInteger(charId) || charId < 0 || !sheet?.rows) return null;
  if (charId >= sheet.count || !Number.isInteger(sheet.stride) || sheet.stride < 0x28) return null;
  try {
    const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
    const at = charId * sheet.stride + 0x26;
    if (at + 2 > view.byteLength) return null;
    const setNo = view.getUint16(at, true);
    return Number.isInteger(setNo) && setNo >= 0 ? setNo : null;
  } catch {
    return null;
  }
}

/** @param {any} entry @param {number} index @param {any} tables @returns {{ charId: number, charSetNo: number | null } | null} */
function normalizePassEntry(entry, index, tables) {
  const charId = typeof entry === 'number'
    ? entry
    : (entry?.charId ?? entry?.id ?? entry?.char ?? entry?.index ?? index);
  if (!Number.isInteger(charId) || charId < 0) return null;
  const explicit = entry && typeof entry === 'object' ? (entry.charSetNo ?? entry.setNo) : null;
  const charSetNo = Number.isInteger(explicit) && explicit >= 0
    ? explicit
    : passCharSetNoOf(tables, charId);
  return { charId, charSetNo };
}

/** @param {any} raw @param {any} tables @returns {Array<{ charId: number, charSetNo: number | null }>} */
function normalizePassChars(raw, tables) {
  if (Array.isArray(raw)) {
    return /** @type {Array<{ charId: number, charSetNo: number | null }>} */ (
      raw.map((entry, idx) => normalizePassEntry(entry, idx, tables)).filter(Boolean)
    );
  }
  if (Number.isInteger(raw) && raw >= 0) {
    const single = normalizePassEntry(raw, 0, tables);
    return single ? [single] : [];
  }
  if (raw && Number.isInteger(raw.mask)) {
    const out = [];
    for (let bit = 0; bit < 31; bit += 1) {
      if ((raw.mask >>> bit) & 1) {
        const entry = normalizePassEntry(bit, bit, tables);
        if (entry) out.push(entry);
      }
    }
    return out;
  }
  return [];
}

/** @param {any} raw @param {number} slot @param {any} tables @returns {any | null} */
function normalizeItemRecord(raw, slot, tables) {
  if (raw === null || raw === undefined) return null;
  const isNum = typeof raw === 'number';
  const itemIdx = isNum ? Math.trunc(raw) : (Number.isInteger(raw.itemIdx) ? raw.itemIdx : 0);
  if (itemIdx < 0) return null;
  const resolvedSlot = !isNum && Number.isInteger(raw.slot) ? rop5InvenSlotIndex(raw.slot) : rop5InvenSlotIndex(slot);
  const tableRef = itemImgFromTables(tables, itemIdx);
  const tableTxt = itemTextFromTables(tables, itemIdx);
  const imgSet = !isNum && Number.isInteger(raw.imgSet) && raw.imgSet >= 0 ? raw.imgSet : tableRef.imgSet;
  const imgNo = !isNum && Number.isInteger(raw.imgNo) && raw.imgNo >= 0 ? raw.imgNo : tableRef.imgNo;
  const isPlaceholder = itemIdx === 0;
  const actionEvents = rop5InvenItemActionEventIds(tables, itemIdx);
  return {
    slot: resolvedSlot,
    itemIdx,
    imgSet: imgSet >= 0 ? imgSet : (isPlaceholder ? EMPTY_SLOT_ITEM.imgSet : -1),
    imgNo: imgNo >= 0 ? imgNo : 0,
    useEventId: actionEvents.useEventId,
    passEventId: actionEvents.passEventId,
    name: (!isNum && typeof raw.name === 'string') ? raw.name : (tableTxt.name ?? (isPlaceholder ? EMPTY_SLOT_ITEM.name : '')),
    desc: (!isNum && typeof raw.desc === 'string') ? raw.desc : (tableTxt.desc ?? (isPlaceholder ? EMPTY_SLOT_ITEM.desc : '')),
  };
}

/** Build normalized items list from `items` or `slots`/`imgSets`/`imgNos`. */
function buildItemsFromSource(source, tables) {
  if (Array.isArray(source?.items)) {
    return source.items
      .map((entry, idx) => normalizeItemRecord(entry, idx, tables))
      .filter(Boolean);
  }
  const slots = Array.isArray(source?.slots) ? source.slots : [];
  const imgSets = Array.isArray(source?.imgSets) ? source.imgSets : [];
  const imgNos = Array.isArray(source?.imgNos) ? source.imgNos : [];
  const out = [];
  for (let i = 0; i < slots.length; i += 1) {
    if (!Number.isInteger(slots[i]) || slots[i] < 0) continue;
    const item = normalizeItemRecord({
      slot: i,
      itemIdx: slots[i],
      imgSet: Number.isInteger(imgSets[i]) ? imgSets[i] : undefined,
      imgNo: Number.isInteger(imgNos[i]) ? imgNos[i] : undefined,
    }, i, tables);
    if (item) out.push(item);
  }
  return out;
}

/** @param {any} tables @param {number} slotIdx @returns {any} placeholder item for an empty belt slot. */
function emptySlotItem(tables, slotIdx) {
  const tableRef = itemImgFromTables(tables, 0);
  const tableTxt = itemTextFromTables(tables, 0);
  return {
    slot: rop5InvenSlotIndex(slotIdx),
    itemIdx: 0,
    imgSet: tableRef.imgSet >= 0 ? tableRef.imgSet : EMPTY_SLOT_ITEM.imgSet,
    imgNo: tableRef.imgNo >= 0 ? tableRef.imgNo : EMPTY_SLOT_ITEM.imgNo,
    useEventId: -1,
    passEventId: -1,
    name: tableTxt.name ?? EMPTY_SLOT_ITEM.name,
    desc: tableTxt.desc ?? EMPTY_SLOT_ITEM.desc,
  };
}

/** @param {any} assets @param {number} setNo @param {number} imgNo @returns {{ drawable: any, w: number, h: number } | null} */
function resolveImageEntry(assets, setNo, imgNo) {
  if (!assets || !Number.isInteger(setNo) || setNo < 0) return null;
  const raw = typeof assets.imageAt === 'function'
    ? assets.imageAt(setNo, imgNo)
    : (typeof assets.spriteImage === 'function' ? assets.spriteImage(setNo, imgNo) : null);
  if (!raw) return null;
  const drawable = typeof raw === 'object' && 'drawable' in raw ? (raw.drawable ?? null) : raw;
  if (!drawable) return null;
  const w = raw?.w ?? drawable?.w ?? drawable?.width ?? 0;
  const h = raw?.h ?? drawable?.h ?? drawable?.height ?? 0;
  if (!(Number.isFinite(w) && w > 0) || !(Number.isFinite(h) && h > 0)) return null;
  return { drawable, w: Math.trunc(w), h: Math.trunc(h) };
}

/** @param {number} dist @returns {number} native icon scale percent (`100/90/80`). */
function slotScalePct(dist) {
  if (dist === 0) return 100;
  return dist === 1 ? 90 : 80;
}

/** @param {number} dist @param {boolean} passOpen @returns {number} native alpha percent. */
function slotAlphaPct(dist, passOpen) {
  if (passOpen && dist > 0) return 30;
  if (dist === 0) return 100;
  return dist === 1 ? 70 : 40;
}

/** Paint a scaled centered image and emit its canonical `image` trace op. */
function paintCenteredImage(arg, entry, setNo, imgNo, anchorX, anchorY, scalePct, alphaPct) {
  // Anchors use integer division. The renderer rounds the destination size.
  const left = anchorX - Math.trunc((entry.w * scalePct) / 200);
  const top = anchorY - Math.trunc((entry.h * scalePct) / 200);
  const scaledW = Math.round((entry.w * scalePct) / 100);
  const scaledH = Math.round((entry.h * scalePct) / 100);
  const alpha01 = Math.min(1, Math.max(0, alphaPct / 100));
  const ctx = arg?.ctx;
  if (ctx && typeof ctx.drawImage === 'function') {
    const canSave = typeof ctx.save === 'function' && typeof ctx.restore === 'function';
    if (canSave) ctx.save();
    try {
      ctx.globalAlpha = alpha01;
      ctx.drawImage(entry.drawable, 0, 0, entry.w, entry.h, left, top, scaledW, scaledH);
    } finally {
      if (canSave) ctx.restore();
    }
  }
  if (typeof arg?.traceSink !== 'function') return;
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  arg.traceSink({
    kind: 'image',
    formId: arg?.form?.formId ?? null,
    setNo,
    imgNo,
    x: left,
    y: top,
    w: scaledW,
    h: scaledH,
    srcRect: [0, 0, entry.w, entry.h],
    alpha: cflUiAlphaByte(alpha01),
    blend: cflUiBlendMode(null),
    flip: false,
    clip,
  });
}

/** Paint one centered single-line inventory text op with native EFont alpha byte truncation. */
function paintInvenText(arg, spec) {
  if (!spec.text) return;
  const font = spec.font;
  const box = cflUiAnchoredBox(spec.anchorBox, 'center', 'middle');
  const alphaByte = Math.trunc((spec.alphaPct * 255) / 100);
  const alpha01 = Math.min(1, Math.max(0, alphaByte / 255));
  const ctx = arg?.ctx;
  const wrappedLines = wrapRop5TextLines(ctx, spec.text, box[2], font);
  if (ctx && typeof ctx.fillText === 'function') {
    paintRop5TextBlock(ctx, {
      text: spec.text,
      font,
      x: box[0],
      y: box[1],
      w: box[2],
      h: box[3],
      fill: spec.fill,
      outline: INVEN_OUTLINE,
      alpha: alpha01,
      align: 'center',
      valign: 'top',
      wrap: false,
    });
  }
  if (typeof arg?.traceSink !== 'function') return;
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  arg.traceSink({
    kind: 'text',
    formId: arg?.form?.formId ?? null,
    role: spec.role,
    panel: spec.panel,
    text: spec.text,
    box,
    fontSlot: font.id,
    fontSize: font.size,
    lineHeight: font.height,
    baselineOffset: font.baselineOffset,
    color: spec.fill,
    outlineColor: INVEN_OUTLINE,
    alpha: cflUiAlphaByte(alpha01),
    blend: cflUiBlendMode(null),
    flip: false,
    clip,
    wrappedLines: [...wrappedLines],
  });
}

/** Next occupied slot index along `dir` (`-1`/`+1`), wrapping inside 0..14. */
function stepOccupiedSlot(items, curSelSlot, dir) {
  if (items.length === 0) return curSelSlot;
  const bySlot = new Map();
  for (const item of items) bySlot.set(rop5InvenSlotIndex(item.slot), item);
  for (let step = 1; step <= ROP5_INVEN_SLOT_COUNT; step += 1) {
    const slot = rop5InvenSlotIndex(curSelSlot + dir * step);
    const hit = bySlot.get(slot);
    if (hit && hit.itemIdx > 0) return slot;
  }
  return curSelSlot;
}

/** Synchronize an appear->idle sprite pair against `appearDone` and visibility. */
function syncAppearPair(form, appearReg, idleReg, enabled, appearDone, idleSuppressed) {
  const appearCtrl = form.controlByReg(appearReg);
  const idleCtrl = form.controlByReg(idleReg);
  if (!enabled) {
    setHidden(appearCtrl, true);
    setHidden(idleCtrl, true);
    return;
  }
  const done = appearDone.has(appearReg);
  setHidden(appearCtrl, done);
  setHidden(idleCtrl, !done || idleSuppressed);
}

/**
 * Create an in-game Inventory adapter (Form 3) over a fresh `cfl-ui` form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_2.bin`
 * @param {{
 *   surface?: any,
 *   items?: any[],
 *   slots?: readonly number[],
 *   imgSets?: readonly number[],
 *   imgNos?: readonly number[],
 *   selected?: number,
 *   curSelSlot?: number,
 *   curSlot?: number,
 *   curItem?: number,
 *   passChars?: any,
 *   passOpen?: boolean | null,
 *   tables?: any,
 *   pressedPanel?: string | null,
 *   slideFrames?: number,
 *   slideDir?: number,
 *   onSelectItem?: ((arg: any) => void) | null,
 *   onUseItem?: ((arg: any) => void) | null,
 *   onPrev?: ((arg: any) => void) | null,
 *   onNext?: ((arg: any) => void) | null,
 *   onClosed?: (() => void) | null,
 *   onClose?: ((arg: any) => void) | null,
 * }} [opts]
 * @returns {{ form: any, setState: (patch: any) => void, getState: () => any, setPressedPanel: (panel: string | null) => void }}
 */
export function createCflUiInvenForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const appearDone = new Set();
  const arrowSprites = {
    prev: findDescendantSprite(form.controlByReg(INVEN_LEFT_ARROW_REG)),
    next: findDescendantSprite(form.controlByReg(INVEN_RIGHT_ARROW_REG)),
  };
  const drawHost = form.roots[form.roots.length - 1] ?? null;

  let tables = o.tables ?? null;
  // The uninitialised inventory is zero-filled (item 0). Once the
  // inventory is initialised, unoccupied slots are -1, not item 0.
  let initialized = Array.isArray(o.items) || Array.isArray(o.slots);
  let items = buildItemsFromSource(o, tables);
  let passChars = normalizePassChars(o.passChars ?? null, tables);
  let passOpenOverride = typeof o.passOpen === 'boolean' ? o.passOpen : null;
  let pressedPanel = normalizePressedPanel(o.pressedPanel ?? null);
  let slideFrames = Number.isFinite(o.slideFrames) ? Math.max(0, Math.min(4, Math.trunc(o.slideFrames))) : 0;
  let slideDir = Number.isFinite(o.slideDir) ? (Math.sign(o.slideDir) || 1) : 1;
  let curSelSlot = resolveInitialSlot(o, items);

  const isPassOpen = () => (passOpenOverride !== null ? passOpenOverride : passChars.length > 0);
  const viewSize = () => {
    const surf = form.surface ?? { width: 960, height: 640 };
    return {
      width: Number.isFinite(surf.width) && surf.width > 0 ? surf.width : 960,
      height: Number.isFinite(surf.height) && surf.height > 0 ? surf.height : 640,
    };
  };
  const smallUiNow = () => {
    const view = viewSize();
    return isRoP5SmallUi(view.width, view.height);
  };
  const itemBySlot = (slotIdx) => {
    const s = rop5InvenSlotIndex(slotIdx);
    const item = items.find((entry) => rop5InvenSlotIndex(entry.slot) === s);
    if (item) return item;
    if (!initialized) return emptySlotItem(tables, s);
    return {
      slot: s, itemIdx: -1, imgSet: ROP5_INVEN_SPRITE_SET, imgNo: 2,
      useEventId: -1, passEventId: -1, name: '', desc: '',
    };
  };
  const selectedIndexOf = () => {
    const idx = items.findIndex((item) => rop5InvenSlotIndex(item.slot) === curSelSlot);
    return idx >= 0 ? idx : 0;
  };
  const eventPayload = (extra) => {
    const item = itemBySlot(curSelSlot);
    const actionEvents = rop5InvenItemActionEventIds(tables, item.itemIdx);
    return {
      selected: selectedIndexOf(),
      curSelSlot,
      slot: curSelSlot,
      itemIdx: item.itemIdx,
      imgSet: item.imgSet,
      // Relative SET_03 close-action ids (+8 use / +12 pass). The host
      // queues them through RunEventScript (defOffset added there);
      // this adapter only reports them, it never fires a script.
      useEventId: actionEvents.useEventId,
      passEventId: actionEvents.passEventId,
      eventId: extra?.action === 'pass-char' ? actionEvents.passEventId : actionEvents.useEventId,
      item: { ...item },
      ...extra,
    };
  };

  /** Inherit parent panel clip (intersected with surface) onto sprite controls on construction. */
  const syncSpriteClips = () => {
    const view = viewSize();
    const surfaceClip = [0, 0, Math.trunc(view.width), Math.trunc(view.height)];
    const spriteRegs = [
      INVEN_BG_REST, INVEN_BG_APPEAR, INVEN_BG_CLOSE,
      INVEN_CANCEL_REST, INVEN_CANCEL_SWEEP, INVEN_CANCEL_PRESSED,
      INVEN_STRIP_REST, INVEN_STRIP_APPEAR, INVEN_STRIP_CLOSE,
      INVEN_USE_REST, INVEN_USE_APPEAR, INVEN_USE_CLOSE,
      INVEN_CENTER_REST, INVEN_CENTER_APPEAR, INVEN_CENTER_CLOSE, INVEN_CENTER_PRESSED,
    ];
    for (const reg of spriteRegs) {
      const ctrl = form.controlByReg(reg);
      if (!ctrl || ctrl.kind !== 3 || !ctrl.parent?.rect) continue;
      ctrl.clip = cflUiIntersectClip(ctrl.parent.rect, surfaceClip);
    }
  };

  /** Apply rest/appear/pressed/pass-drawer visibility across the blob tree. */
  const syncVisibility = () => {
    const small = smallUiNow();
    const passOpen = isPassOpen();
    syncAppearPair(form, INVEN_BG_APPEAR, INVEN_BG_REST, true, appearDone, false);
    setHidden(form.controlByReg(INVEN_BG_CLOSE), true);
    setHidden(form.controlByReg(INVEN_CANCEL_REST), pressedPanel === 'cancel');
    setHidden(form.controlByReg(INVEN_CANCEL_SWEEP), true);
    setHidden(form.controlByReg(INVEN_CANCEL_PRESSED), pressedPanel !== 'cancel');
    syncAppearPair(form, INVEN_STRIP_APPEAR, INVEN_STRIP_REST, true, appearDone, false);
    setHidden(form.controlByReg(INVEN_STRIP_CLOSE), true);
    setHidden(form.controlByReg(INVEN_BELT_BIG_REG), small);
    setHidden(form.controlByReg(INVEN_BELT_SMALL_REG), !small);
    setHidden(form.controlByReg(INVEN_NAMES_BIG_REG), small);
    setHidden(form.controlByReg(INVEN_NAMES_SMALL_REG), !small);
    syncPassGroupVisibility(passOpen);
    syncArrowPressed('prev', 0);
    syncArrowPressed('next', 1);
  };

  /** Toggle use/center/pass-portrait subtrees for the current `passOpen` state. */
  const syncPassGroupVisibility = (/** @type {boolean} */ passOpen) => {
    setHidden(form.controlByReg(INVEN_USE_PANEL_REG), !passOpen);
    syncAppearPair(form, INVEN_USE_APPEAR, INVEN_USE_REST, passOpen, appearDone, false);
    setHidden(form.controlByReg(INVEN_USE_CLOSE), true);
    const centerParent = form.controlByReg(INVEN_CENTER_REST)?.parent ?? null;
    setHidden(centerParent, !passOpen);
    const centerPressed = passOpen && (pressedPanel === 'use' || pressedPanel === 'center');
    syncAppearPair(form, INVEN_CENTER_APPEAR, INVEN_CENTER_REST, passOpen, appearDone, centerPressed);
    setHidden(form.controlByReg(INVEN_CENTER_CLOSE), true);
    setHidden(form.controlByReg(INVEN_CENTER_PRESSED), !centerPressed);
    setHidden(form.controlByReg(INVEN_PASS_3V_REG), true);
    setHidden(form.controlByReg(INVEN_PASS_6G_REG), true);
    const useThree = passOpen && passChars.length > 0 && passChars.length <= 3;
    const useSix = passOpen && passChars.length > 3;
    setHidden(form.controlByReg(INVEN_PASS_3H_REG), !useThree);
    setHidden(form.controlByReg(INVEN_PASS_6R_REG), !useSix);
  };

  /** Swap an unregistered arrow sprite to pressed cut 1 or rest cut 0 (outside draw). */
  const syncArrowPressed = (/** @type {'prev' | 'next'} */ role, /** @type {number} */ dataIdx) => {
    const spr = arrowSprites[role];
    if (!spr) return;
    if (pressedPanel === role) {
      spr.setSprite(ROP5_INVEN_SPRITE_SET, dataIdx, 1);
      stopPlaying(spr);
      return;
    }
    if (spr.anim && spr.anim.cutIdx === 1 && (spr.idWord & ROP5_ID_PLAYING) === 0) {
      spr.setSprite(ROP5_INVEN_SPRITE_SET, dataIdx, 0);
      ensurePlaying(spr);
    }
  };

  /** Paint belt icons, indicators, pass portraits, slot names, and desc text once. */
  const drawOverlay = (/** @type {any} */ arg) => {
    const small = smallUiNow();
    const passOpen = isPassOpen();
    const slotRegs = small ? INVEN_SLOT_REGS_SMALL : INVEN_SLOT_REGS_BIG;
    const nameRegs = small ? INVEN_NAME_REGS_SMALL : INVEN_NAME_REGS_BIG;
    const centerIdx = Math.trunc(slotRegs.length / 2);
    const slidePx = slideFrames * 32 * slideDir;
    const assets = arg?.assets ?? null;

    paintBeltIcons(arg, assets, slotRegs, centerIdx, slidePx, passOpen);
    paintIndicators(arg, assets);
    if (passOpen && passChars.length > 0) paintPassDrawer(arg, assets);
    paintSlotNames(arg, nameRegs, centerIdx, passOpen);
    paintDescText(arg, small);
  };

  /** Paint the 5 (big) or 3 (small) carousel item icons with native anchor math. */
  const paintBeltIcons = (arg, assets, slotRegs, centerIdx, slidePx, passOpen) => {
    for (let j = 0; j < slotRegs.length; j += 1) {
      const panel = form.controlByReg(slotRegs[j])?.rect;
      if (!panel) continue;
      const offset = j - centerIdx;
      const dist = Math.abs(offset);
      const item = itemBySlot(curSelSlot + offset);
      const entry = resolveImageEntry(assets, item.imgSet, item.imgNo);
      if (!entry) continue;
      const scalePct = slotScalePct(dist);
      const scaledW = Math.trunc((entry.w * scalePct) / 100);
      const scaledH = Math.trunc((entry.h * scalePct) / 100);
      const anchorX = panel.x + Math.trunc(panel.w / 2) + slidePx + Math.trunc((entry.w - scaledW) / 2);
      const anchorY = panel.y + Math.trunc(panel.h / 2) + Math.trunc((entry.h - scaledH) / 2);
      paintCenteredImage(arg, entry, item.imgSet, item.imgNo, anchorX, anchorY, scalePct, slotAlphaPct(dist, passOpen));
    }
  };

  /** Paint the 15 belt slot dot indicators (selected `230:3`, other `230:4`). */
  const paintIndicators = (arg, assets) => {
    for (let i = 0; i < ROP5_INVEN_SLOT_COUNT; i += 1) {
      const panel = form.controlByReg(INVEN_INDICATOR_FIRST_REG + i)?.rect;
      if (!panel) continue;
      const imgNo = i === curSelSlot ? 3 : (initialized && itemBySlot(i).itemIdx < 0 ? 5 : 4);
      const entry = resolveImageEntry(assets, ROP5_INVEN_SPRITE_SET, imgNo);
      if (!entry) continue;
      const cx = panel.x + Math.trunc(panel.w / 2);
      const cy = panel.y + Math.trunc(panel.h / 2);
      paintCenteredImage(arg, entry, ROP5_INVEN_SPRITE_SET, imgNo, cx, cy, 100, 100);
    }
  };

  /** Paint pass-drawer backing sprite and assigned character portraits. */
  const paintPassDrawer = (arg, assets) => {
    const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
    const backData = passChars.length > 3 ? 23 : 22;
    paintCflUiSprite(arg?.ctx, assets, ROP5_INVEN_SPRITE_SET, backData, 0, { x: 0, y: 219 }, {
      formId: arg?.form?.formId ?? null,
      form: arg?.form ?? null,
      role: 'pass-back',
      clip,
      traceSink: arg?.traceSink,
    });
    const regs = passChars.length > 3 ? INVEN_PASS_TOUCH_6R : INVEN_PASS_TOUCH_3H;
    for (let i = 0; i < passChars.length && i < regs.length; i += 1) {
      const rect = form.controlByReg(regs[i])?.rect;
      const setNo = passChars[i]?.charSetNo;
      if (!rect || !Number.isInteger(setNo) || setNo < 0) continue;
      paintCflUiSprite(arg?.ctx, assets, setNo, 0, 0, { x: rect.x, y: rect.y }, {
        formId: arg?.form?.formId ?? null, form: arg?.form ?? null, role: 'pass-char', clip, traceSink: arg?.traceSink,
      });
      paintCflUiSprite(arg?.ctx, assets, setNo, 3, 0, { x: rect.x, y: rect.y + rect.h - 24 }, {
        formId: arg?.form?.formId ?? null, form: arg?.form ?? null, role: 'pass-label', clip, traceSink: arg?.traceSink,
      });
    }
  };

  /** Paint carousel slot name labels (slot 1, 20px, `#ffffff`/`#000000`). */
  const paintSlotNames = (arg, nameRegs, centerIdx, passOpen) => {
    const font = ROP5_FONT_SLOTS.slot1;
    for (let j = 0; j < nameRegs.length; j += 1) {
      const panel = form.controlByReg(nameRegs[j])?.rect;
      if (!panel) continue;
      const offset = j - centerIdx;
      const dist = Math.abs(offset);
      const item = itemBySlot(curSelSlot + offset);
      paintInvenText(arg, {
        role: 'slotName',
        panel: `SlotName${j}`,
        text: item.name,
        anchorBox: [panel.x + Math.trunc(panel.w / 2), panel.y + Math.trunc(panel.h / 2), panel.w, font.height],
        font,
        fill: INVEN_NAME_FILL,
        alphaPct: slotAlphaPct(dist, passOpen),
      });
    }
  };

  /** Paint selected item description (slot 0, 38px big / 28px small, `#949494`). */
  const paintDescText = (arg, small) => {
    const panel = form.controlByReg(INVEN_DESC_REG)?.rect;
    if (!panel) return;
    const item = itemBySlot(curSelSlot);
    const font = rop5FontSlot(0, small);
    paintInvenText(arg, {
      role: 'itemDesc',
      panel: 'DescText',
      text: item.desc,
      anchorBox: [panel.x + Math.trunc(panel.w / 2), panel.y + Math.trunc(panel.h / 2), panel.w, font.height],
      font,
      fill: INVEN_DESC_FILL,
      alphaPct: 100,
    });
  };

  /** @param {number} reg @param {() => void} action release-inside handler */
  // The large backdrop (reg 57) and cancel button share a sweep. Ignore
  // new actions until the strip and background have finished sliding out.
  let closing = false;
  const playOut = (rest, exit) => {
    setHidden(form.controlByReg(rest), true);
    const ctrl = form.controlByReg(exit);
    setHidden(ctrl, false);
    ensurePlaying(ctrl);
  };
  form.setEventHandler(INVEN_CANCEL_SWEEP, CFL_UI_EVENT.SPRITE_END, () => {
    if (!closing) return false;
    setHidden(form.controlByReg(INVEN_CANCEL_SWEEP), true);
    playOut(INVEN_BG_REST, INVEN_BG_CLOSE);
    playOut(INVEN_STRIP_REST, INVEN_STRIP_CLOSE);
    if (isPassOpen()) {
      playOut(INVEN_USE_REST, INVEN_USE_CLOSE);
      playOut(INVEN_CENTER_REST, INVEN_CENTER_CLOSE);
    }
    return true;
  });
  form.setEventHandler(INVEN_STRIP_CLOSE, CFL_UI_EVENT.SPRITE_END, () => {
    if (!closing) return false;
    closing = false;
    o.onClosed?.();
    return true;
  });

  const wireKeypress = (reg, action) => {
    form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
      if (!isReleaseIn(arg)) return false;
      if (!closing) action();
      return true;
    });
  };

  const wireBeltSlots = (/** @type {readonly number[]} */ regs) => {
    const centerIdx = Math.trunc(regs.length / 2);
    regs.forEach((reg, idx) => {
      const offset = idx - centerIdx;
      wireKeypress(reg, () => {
        if (offset === 0) {
          if (typeof o.onUseItem === 'function') o.onUseItem(eventPayload({ action: 'use', regIndex: reg }));
          return;
        }
        curSelSlot = rop5InvenSlotIndex(curSelSlot + offset);
        if (typeof o.onSelectItem === 'function') o.onSelectItem(eventPayload({ action: 'select', regIndex: reg }));
      });
    });
  };

  const wirePassPanels = (/** @type {readonly number[]} */ regs) => {
    regs.forEach((reg, idx) => {
      wireKeypress(reg, () => {
        const entry = passChars[idx];
        if (!entry) return;
        if (typeof o.onUseItem === 'function') {
          o.onUseItem(eventPayload({ action: 'pass-char', charId: entry.charId, passChar: { ...entry }, regIndex: reg }));
        }
      });
    });
  };

  wireKeypress(INVEN_LEFT_ARROW_REG, () => {
    curSelSlot = stepOccupiedSlot(items, curSelSlot, -1);
    if (typeof o.onPrev === 'function') o.onPrev(eventPayload({ action: 'prev', dir: -1, regIndex: INVEN_LEFT_ARROW_REG }));
  });
  wireKeypress(INVEN_RIGHT_ARROW_REG, () => {
    curSelSlot = stepOccupiedSlot(items, curSelSlot, 1);
    if (typeof o.onNext === 'function') o.onNext(eventPayload({ action: 'next', dir: 1, regIndex: INVEN_RIGHT_ARROW_REG }));
  });
  wireBeltSlots(INVEN_SLOT_REGS_BIG);
  wireBeltSlots(INVEN_SLOT_REGS_SMALL);
  for (const reg of [INVEN_USE_PANEL_REG, INVEN_CENTER_TOUCH_REG]) {
    wireKeypress(reg, () => {
      if (typeof o.onUseItem === 'function') o.onUseItem(eventPayload({ action: 'use', regIndex: reg }));
    });
  }
  for (const reg of [INVEN_CANCEL_BTN_REG, INVEN_CANCEL_ZONE_REG]) {
    wireKeypress(reg, () => {
      if (o.onClosed) {
        closing = true;
        playOut(INVEN_CANCEL_REST, INVEN_CANCEL_SWEEP);
      }
      o.onClose?.({ reason: 'cancel', regIndex: reg });
    });
  }
  for (const group of [INVEN_PASS_TOUCH_3V, INVEN_PASS_TOUCH_3H, INVEN_PASS_TOUCH_6G, INVEN_PASS_TOUCH_6R]) {
    wirePassPanels(group);
  }

  /** @param {number} appearReg @param {number} idleReg */
  const wireAppearPair = (appearReg, idleReg) => {
    form.setEventHandler(appearReg, CFL_UI_EVENT.SPRITE_END, () => {
      if (appearDone.has(appearReg)) return false;
      appearDone.add(appearReg);
      const appearCtrl = form.controlByReg(appearReg);
      const idleCtrl = form.controlByReg(idleReg);
      setHidden(appearCtrl, true);
      stopPlaying(appearCtrl);
      const suppressCenter = idleReg === INVEN_CENTER_REST && (pressedPanel === 'use' || pressedPanel === 'center');
      if (!suppressCenter) {
        setHidden(idleCtrl, false);
        ensurePlaying(idleCtrl);
      }
      return true;
    });
    form.setEventHandler(idleReg, CFL_UI_EVENT.SPRITE_END, () => false);
  };
  for (const [appearReg, idleReg] of [...BASE_APPEAR_PAIRS, ...PASS_APPEAR_PAIRS]) {
    wireAppearPair(appearReg, idleReg);
  }
  for (const reg of [INVEN_CANCEL_REST, INVEN_CANCEL_PRESSED, INVEN_CENTER_PRESSED]) {
    form.setEventHandler(reg, CFL_UI_EVENT.SPRITE_END, () => false);
  }

  if (drawHost && typeof drawHost.setEventHandler === 'function') {
    drawHost.setEventHandler(CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage === 1) drawOverlay(arg);
      return false;
    });
  }

  syncSpriteClips();
  syncVisibility();
  for (const [appearReg] of BASE_APPEAR_PAIRS) {
    ensurePlaying(form.controlByReg(appearReg));
  }
  if (isPassOpen()) {
    for (const [appearReg] of PASS_APPEAR_PAIRS) ensurePlaying(form.controlByReg(appearReg));
  }

  return {
    form,
    setState(patch) {
      const p = patch && typeof patch === 'object' ? patch : {};
      if ('tables' in p) tables = p.tables ?? null;
      if ('items' in p || 'slots' in p || 'imgSets' in p || 'imgNos' in p) {
        initialized = true;
        items = buildItemsFromSource(p, tables);
      }
      if ('curSelSlot' in p || 'curSlot' in p || 'selected' in p || 'curItem' in p) {
        curSelSlot = resolveInitialSlot(p, items, curSelSlot);
      }
      if ('passChars' in p) passChars = normalizePassChars(p.passChars, tables);
      if ('passOpen' in p) passOpenOverride = typeof p.passOpen === 'boolean' ? p.passOpen : null;
      if ('pressedPanel' in p) pressedPanel = normalizePressedPanel(p.pressedPanel);
      if ('slideFrames' in p && Number.isFinite(p.slideFrames)) {
        slideFrames = Math.max(0, Math.min(4, Math.trunc(p.slideFrames)));
      }
      if ('slideDir' in p && Number.isFinite(p.slideDir)) slideDir = Math.sign(p.slideDir) || 1;
      syncVisibility();
    },
    getState() {
      return {
        items: items.map((item) => ({ ...item })),
        selected: selectedIndexOf(),
        curSelSlot,
        passChars: passChars.map((entry) => ({ ...entry })),
        passOpen: isPassOpen(),
        pressedPanel,
        slideFrames,
        slideDir,
      };
    },
    setPressedPanel(panel) {
      pressedPanel = normalizePressedPanel(panel);
      syncVisibility();
    },
  };
}

/** @param {any} source @param {any[]} items @param {number} [fallback] @returns {number} */
function resolveInitialSlot(source, items, fallback = 0) {
  if (Number.isInteger(source?.curSelSlot)) return rop5InvenSlotIndex(source.curSelSlot);
  if (Number.isInteger(source?.curSlot)) return rop5InvenSlotIndex(source.curSlot);
  if (Number.isInteger(source?.curItem)) {
    const byItem = items.find((item) => item.itemIdx === source.curItem);
    if (byItem) return rop5InvenSlotIndex(byItem.slot);
  }
  if (Number.isInteger(source?.selected)) {
    const item = items[source.selected];
    return item ? rop5InvenSlotIndex(item.slot) : rop5InvenSlotIndex(source.selected);
  }
  return rop5InvenSlotIndex(fallback);
}
