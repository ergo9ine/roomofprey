// @ts-check
/** RoP5 `cfl-ui` InGame adapter: StaffRoll Form 72 (`1_71.bin`).
 *
 * A fresh `createCflUiForm` per call (non-singleton). Hydrates Form 72's
 * `SET_1022` TouchSkip sprites (regs 0..3 inside `roots[0]`, hidden by default
 * per `cFormStaffroll::OnConstruct 0x13e302`), touch panels `pnlAllTouch`
 * (reg 4) and `pnlTouchSkip` (reg 5), and `cusDraw` (reg 6).
 *
 * Draw is strictly pure (never mutates anim, idWord, or state):
 * - `reg 6` stage-0 paints the opaque `#000000` backdrop (`FillFullAlphaRect`
 *   alpha 100%), optional scrolling credit images, and each visible scrolling
 *   credits text row (`fontSlot: 1`, `color: '#989898'`, `outlineColor: '#1d1d1d'`,
 *   `align: 10`, centered at `viewW >> 1`, wrap width `viewW - 60`).
 * - Raw `\u0007<d>` / `\u000b` inline color tags are preserved in `text`,
 *   stripped in `wrappedLines`, and decoded into `styledRuns`.
 * - Holding `pnlAllTouch` (reg 4) switches scroll speed between
 *   `ROP5_STAFF_SCROLL_STEP` (5) and `ROP5_STAFF_SCROLL_FAST` (10).
 * - Release-inside (`CFL_UI_TOUCH_TYPE.RELEASE_IN`) on `pnlTouchSkip` (reg 5)
 *   fires `onSkip`.
 * @module ui/rop5/cfl-ui/ingame/staffroll-form
 */

import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from '../control.js';
import { createCflUiForm } from '../form.js';
import {
  cflUiAlphaByte,
  cflUiAnchoredBox,
  cflUiBlendMode,
  cflUiClipRect,
  cflUiIntersectClip,
} from '../index.js';
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING } from '../../forms.js';
import {
  ROP5_STAFF_ALIGN,
  ROP5_STAFF_COLOR_IN,
  ROP5_STAFF_COLOR_OUT,
  ROP5_STAFF_SCROLL_FAST,
  ROP5_STAFF_SCROLL_STEP,
} from '../../../render/staff.js';
import {
  ROP5_FONT_SLOTS,
  paintRop5TextBlock,
} from '../../../render/typography.js';

const STAFFROLL_FORM_ID = 72;
const SKIP_IDLE_REG = 0;
const SKIP_APPEAR_REG = 1;
const SKIP_CLOSE_REG = 2;
const SKIP_PRESSED_REG = 3;
const ALLTOUCH_REG = 4;
const SKIP_TOUCH_REG = 5;
const DRAW_REG = 6;
const SLOT1_NATIVE_LINE_H = 24;
const SLOT1_NATIVE_BASELINE = 19;
const DECODER = new TextDecoder();

/** @param {number} word @returns {string} `#rrggbb` hex from ARGB word. */
function argbToHex(word) {
  return `#${(word & 0xffffff).toString(16).padStart(6, '0')}`;
}

const TEXT_COLOR_HEX = argbToHex(ROP5_STAFF_COLOR_IN);
const OUTLINE_COLOR_HEX = argbToHex(ROP5_STAFF_COLOR_OUT);

/** @param {any} ctrl @param {boolean} hidden */
function setHidden(ctrl, hidden) {
  if (!ctrl) return;
  if (typeof ctrl.setVisible === 'function') {
    ctrl.setVisible(!hidden);
    return;
  }
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (hidden ? idWord | ROP5_ID_HIDDEN : idWord & ~ROP5_ID_HIDDEN) >>> 0;
}

/** @param {any} ctrl */
function ensurePlaying(ctrl) {
  if (!ctrl) return;
  if (typeof ctrl.startWithRepeatMode === 'function') {
    ctrl.startWithRepeatMode(ctrl.repeatMode ?? 0);
    return;
  }
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (idWord | ROP5_ID_PLAYING) >>> 0;
}

/** @param {any} ctrl */
function stopPlaying(ctrl) {
  if (!ctrl) return;
  if (typeof ctrl.stopSprite === 'function') {
    ctrl.stopSprite();
    return;
  }
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (idWord & ~ROP5_ID_PLAYING) >>> 0;
}

/** @param {any} value @param {number} fallback @returns {number} */
function posOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : fallback;
}

/** @param {any} form @returns {{ width: number, height: number }} */
function viewSizeOf(form) {
  const surf = form?.surface ?? { width: 960, height: 640 };
  return {
    width: posOr(surf.width ?? surf.w, 960),
    height: posOr(surf.height ?? surf.h, 640),
  };
}

/** @param {any} parsedForm @param {any} opts @returns {number} */
function resolveFormId(parsedForm, opts) {
  if (Number.isInteger(opts?.formId)) return opts.formId;
  if (Number.isInteger(parsedForm?.formId)) return parsedForm.formId;
  if (Number.isInteger(parsedForm?.formIndex)) return parsedForm.formIndex + 1;
  return STAFFROLL_FORM_ID;
}

/** Strip inline `\x07<d>` color changes and `\x0b` pops. */
function stripInlineTags(text) {
  const str = String(text ?? '');
  let out = '';
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (ch === '\u0007') {
      const next = str[i + 1];
      if (next !== undefined && next >= '0' && next <= '9') i += 1;
      continue;
    }
    if (ch === '\u000b') continue;
    out += ch;
  }
  return out;
}

/** Parse `\x07<digit>` / `\x0b` tags into canonical `styledRuns`. */
function parseStyledRuns(text) {
  const raw = String(text ?? '');
  /** @type {Array<{ colorIndex: number | null, text: string }>} */
  const out = [];
  /** @type {Array<number | null>} */
  const stack = [];
  /** @type {number | null} */
  let colorIndex = null;
  let cur = '';
  const flush = () => {
    if (cur === '') return;
    const last = out[out.length - 1];
    if (last && last.colorIndex === colorIndex) last.text += cur;
    else out.push({ colorIndex, text: cur });
    cur = '';
  };
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '\u0007') {
      const d = raw[i + 1];
      if (d !== undefined && d >= '0' && d <= '9') {
        flush();
        stack.push(colorIndex);
        colorIndex = Number(d);
        i += 1;
      }
      continue;
    }
    if (ch === '\u000b') {
      flush();
      colorIndex = stack.length > 0 ? (stack.pop() ?? null) : null;
      continue;
    }
    cur += ch;
  }
  flush();
  return out;
}

/** Decode visible wrapped line strings (non-empty lines after stripping tags). */
function wrappedLinesOf(text) {
  const parts = stripInlineTags(text).split('\n').filter((line) => line.length > 0);
  return parts.length > 0 ? parts : [''];
}

/** Decode one text string from a string or UTF-8 byte array. */
function decodeRowText(entry) {
  if (typeof entry === 'string') return entry;
  if (entry?.bytes instanceof Uint8Array) return DECODER.decode(entry.bytes);
  if (typeof entry?.text === 'string') return entry.text;
  return '';
}

/** Read SET_38 rows from a parsed tables bundle if supplied. */
function linesFromTables(tables) {
  const sheet = tables?.sheets?.SET_38;
  const pool = tables?.pool;
  if (!sheet?.rows || !(pool instanceof Uint8Array)) return [];
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const out = [];
  for (let r = 0; r < sheet.count; r += 1) {
    const off = dv.getUint32(r * sheet.stride, true);
    if (off >= pool.length) {
      out.push('');
      continue;
    }
    const end = pool.indexOf(0, off);
    out.push(DECODER.decode(pool.subarray(off, end < 0 ? pool.length : end)));
  }
  return out;
}

/** Normalize credit lines/rows into `{ text, y, h }` records. */
function normalizeRows(source, tables, viewH) {
  const raw = Array.isArray(source) ? source : linesFromTables(tables);
  const out = [];
  let cursorY = viewH;
  for (let i = 0; i < raw.length; i += 1) {
    const entry = raw[i];
    const text = decodeRowText(entry);
    const lines = Math.max(1, (text.match(/\n/g) ?? []).length + (text ? 1 : 0));
    const h = Number.isFinite(entry?.h) && entry.h > 0
      ? Math.trunc(entry.h)
      : SLOT1_NATIVE_LINE_H + (lines - 1);
    const y = Number.isFinite(entry?.y) ? Math.trunc(entry.y) : cursorY;
    out.push({ text, y, h });
    cursorY = y + h;
  }
  return out;
}

/** Normalize optional scrolling credit image entries. */
function normalizeImages(source, viewH) {
  if (!Array.isArray(source)) return [];
  return source
    .filter((entry) => entry && typeof entry === 'object')
    .map((entry) => ({
      setNo: Number.isInteger(entry.setNo) ? entry.setNo : 0,
      imgNo: Number.isInteger(entry.imgNo) ? entry.imgNo : 0,
      x: Number.isFinite(entry.x) ? Math.trunc(entry.x) : 0,
      y: Number.isFinite(entry.y) ? Math.trunc(entry.y) : viewH,
      w: Number.isFinite(entry.w) ? Math.trunc(entry.w) : 0,
      h: Number.isFinite(entry.h) ? Math.trunc(entry.h) : 0,
    }));
}

/** @param {any[]} values @returns {number} first finite number or 0. */
function firstFinite0(values) {
  for (const val of values) {
    if (Number.isFinite(val)) return Number(val);
  }
  return 0;
}

/** @param {any} result @returns {{ drawable: any, w: number, h: number } | null} */
function unwrapImage(result) {
  if (!result) return null;
  const drawable = typeof result === 'object' && 'drawable' in result ? (result.drawable ?? null) : result;
  if (!drawable) return null;
  const w = firstFinite0([result.w, drawable.width, drawable.w]);
  const h = firstFinite0([result.h, drawable.height, drawable.h]);
  return { drawable, w: Math.max(0, Math.trunc(w)), h: Math.max(0, Math.trunc(h)) };
}

/** Paint opaque `#000000` staffroll backdrop (`FillFullAlphaRect(0,0,0,100)`). */
function paintBackdrop(arg, view, clip) {
  if (arg?.ctx && typeof arg.ctx.fillRect === 'function') {
    arg.ctx.fillStyle = '#000000';
    arg.ctx.fillRect(0, 0, view.width, view.height);
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'rect',
    formId: arg?.form?.formId ?? STAFFROLL_FORM_ID,
    box: [0, 0, view.width, view.height],
    color: '#000000',
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    clip: [...clip],
  });
}

/** Emit one canonical `image` trace op for a scrolling credit graphic. */
function emitCreditImageOp(arg, img, drawY, w, h, clip) {
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'image',
    formId: arg?.form?.formId ?? STAFFROLL_FORM_ID,
    setNo: img.setNo,
    imgNo: img.imgNo,
    x: img.x,
    y: drawY,
    w,
    h,
    srcRect: [0, 0, w, h],
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip: [...clip],
  });
}

/** Paint + emit one scrolling credit image entry if intersecting the viewport. */
function paintCreditImage(arg, img, drawY, clip) {
  const assets = arg?.assets;
  const raw = typeof assets?.imageAt === 'function' ? assets.imageAt(img.setNo, img.imgNo) : null;
  const entry = unwrapImage(raw);
  const w = posOr(img.w, entry?.w ?? 0);
  const h = posOr(img.h, entry?.h ?? 0);
  if (!(w > 0) || !(h > 0)) return;
  if (entry?.drawable && typeof arg?.ctx?.drawImage === 'function') {
    arg.ctx.drawImage(entry.drawable, img.x, drawY, w, h);
  }
  emitCreditImageOp(arg, img, drawY, w, h, clip);
}

/** Paint + emit one scrolling credit text row using Slot 1 native styling. */
function paintCreditRow(arg, row, drawY, view, clip) {
  if (row.text === '') return;
  const wrapW = Math.max(0, view.width - 0x3c);
  const anchorX = view.width >> 1;
  const box = cflUiAnchoredBox([anchorX, drawY, wrapW, SLOT1_NATIVE_LINE_H], 'center', 'top');
  const wrappedLines = wrappedLinesOf(row.text);
  const styledRuns = parseStyledRuns(row.text);
  const font = ROP5_FONT_SLOTS.slot1;
  if (arg?.ctx && typeof arg.ctx.fillText === 'function') {
    paintRop5TextBlock(arg.ctx, {
      text: row.text,
      font,
      x: box[0],
      y: box[1],
      w: box[2],
      h: box[3],
      align: 'center',
      valign: 'top',
      fill: TEXT_COLOR_HEX,
      outline: OUTLINE_COLOR_HEX,
      strokeWidth: 2,
      wrap: true,
      clip: false,
    });
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'text',
    formId: arg?.form?.formId ?? STAFFROLL_FORM_ID,
    text: row.text,
    box,
    align: ROP5_STAFF_ALIGN,
    fontSlot: font.id,
    fontSize: font.size,
    lineHeight: SLOT1_NATIVE_LINE_H,
    baselineOffset: SLOT1_NATIVE_BASELINE,
    color: TEXT_COLOR_HEX,
    outlineColor: OUTLINE_COLOR_HEX,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    clip: [...clip],
    wrappedLines,
    styledRuns,
  });
}

/** Inherit parent panel clip onto Form 72 skip sprite controls. */
function syncSpriteClips(form) {
  const surfaceClip = cflUiClipRect(null, form);
  for (const reg of [SKIP_IDLE_REG, SKIP_APPEAR_REG, SKIP_CLOSE_REG, SKIP_PRESSED_REG]) {
    const ctrl = form.controlByReg(reg);
    if (!ctrl || ctrl.kind !== 3 || !ctrl.parent?.rect) continue;
    ctrl.clip = cflUiIntersectClip(ctrl.parent.rect, surfaceClip);
  }
}

/**
 * Create an in-game StaffRoll adapter (Form 72, `1_71.bin`) over a fresh `cfl-ui` form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_71.bin`
 * @param {{
 *   surface?: any,
 *   formId?: number,
 *   rows?: any[],
 *   lines?: any[],
 *   images?: any[],
 *   tables?: any,
 *   scrollY?: number,
 *   active?: boolean,
 *   touchSkip?: boolean,
 *   skipPressed?: boolean,
 *   held?: boolean,
 *   onSkip?: ((arg: any) => void) | null,
 * }} [opts]
 * @returns {{
 *   form: any,
 *   setState: (patch: any) => void,
 *   getState: () => any,
 *   setScrollY: (scrollY: number) => void,
 * }}
 */
export function createCflUiStaffRollForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, {
    surface: o.surface,
    formId: resolveFormId(parsedForm, o),
  });
  const view0 = viewSizeOf(form);
  const appearDone = new Set();

  /** @type {any} */
  const state = {
    active: o.active !== false,
    rows: normalizeRows(o.rows ?? o.lines, o.tables, view0.height),
    images: normalizeImages(o.images, view0.height),
    scrollY: Number.isFinite(o.scrollY) ? Math.trunc(o.scrollY) : 0,
    held: Boolean(o.held),
    touchSkip: Boolean(o.touchSkip),
    skipPressed: Boolean(o.skipPressed),
  };

  const syncVisibility = () => {
    const skipHost = form.roots?.[0] ?? null;
    setHidden(skipHost, !state.touchSkip);
    setHidden(form.controlByReg(SKIP_CLOSE_REG), true);
    if (!state.touchSkip) {
      setHidden(form.controlByReg(SKIP_IDLE_REG), true);
      setHidden(form.controlByReg(SKIP_APPEAR_REG), true);
      setHidden(form.controlByReg(SKIP_PRESSED_REG), true);
      setHidden(form.controlByReg(SKIP_TOUCH_REG), true);
    } else {
      const done = appearDone.has(SKIP_APPEAR_REG);
      setHidden(form.controlByReg(SKIP_APPEAR_REG), state.skipPressed || done);
      setHidden(form.controlByReg(SKIP_IDLE_REG), state.skipPressed || !done);
      setHidden(form.controlByReg(SKIP_PRESSED_REG), !state.skipPressed);
      setHidden(form.controlByReg(SKIP_TOUCH_REG), false);
    }
    setHidden(form.controlByReg(ALLTOUCH_REG), false);
  };

  form.setEventHandler(SKIP_APPEAR_REG, CFL_UI_EVENT.SPRITE_END, () => {
    if (appearDone.has(SKIP_APPEAR_REG)) return false;
    appearDone.add(SKIP_APPEAR_REG);
    const appearCtrl = form.controlByReg(SKIP_APPEAR_REG);
    const idleCtrl = form.controlByReg(SKIP_IDLE_REG);
    setHidden(appearCtrl, true);
    stopPlaying(appearCtrl);
    if (state.touchSkip && !state.skipPressed) {
      setHidden(idleCtrl, false);
      ensurePlaying(idleCtrl);
    }
    return true;
  });
  form.setEventHandler(SKIP_IDLE_REG, CFL_UI_EVENT.SPRITE_END, () => false);
  form.setEventHandler(SKIP_PRESSED_REG, CFL_UI_EVENT.SPRITE_END, () => false);

  form.setEventHandler(ALLTOUCH_REG, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
    if (arg?.touchType === CFL_UI_TOUCH_TYPE.PRESS) {
      state.held = true;
      return true;
    }
    if (
      arg?.touchType === CFL_UI_TOUCH_TYPE.RELEASE_IN
      || arg?.touchType === CFL_UI_TOUCH_TYPE.RELEASE_OUT
      || arg?.touchType === CFL_UI_TOUCH_TYPE.MOVE_OUT
    ) {
      state.held = false;
      return true;
    }
    return false;
  });

  form.setEventHandler(SKIP_TOUCH_REG, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
    if (arg?.touchType === CFL_UI_TOUCH_TYPE.PRESS) {
      state.skipPressed = true;
      syncVisibility();
      return true;
    }
    if (arg?.touchType !== CFL_UI_TOUCH_TYPE.RELEASE_IN) {
      state.skipPressed = false;
      syncVisibility();
      return false;
    }
    state.skipPressed = false;
    syncVisibility();
    if (typeof o.onSkip === 'function') {
      o.onSkip({
        reason: 'skip',
        regIndex: SKIP_TOUCH_REG,
        form,
        sender: arg?.sender ?? form.controlByReg(SKIP_TOUCH_REG),
      });
    }
    return true;
  });

  form.setEventHandler(DRAW_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 0 || !state.active) return false;
    const view = viewSizeOf(form);
    const clip = cflUiClipRect(null, form);
    paintBackdrop(arg, view, clip);
    for (const img of state.images) {
      const drawY = img.y - state.scrollY;
      if (drawY + Math.max(1, img.h) < 0 || drawY > view.height) continue;
      paintCreditImage(arg, img, drawY, clip);
    }
    for (const row of state.rows) {
      const drawY = row.y - state.scrollY;
      if (drawY + row.h < 0 || drawY > view.height) continue;
      paintCreditRow(arg, row, drawY, view, clip);
    }
    return false;
  });

  const baseProcessTick = form.processTick;
  form.processTick = (/** @type {any} */ spriteLookup) => {
    const advanced = baseProcessTick(spriteLookup);
    if (state.active) {
      state.scrollY += state.held ? ROP5_STAFF_SCROLL_FAST : ROP5_STAFF_SCROLL_STEP;
    }
    return advanced;
  };

  syncSpriteClips(form);
  syncVisibility();
  if (state.touchSkip) ensurePlaying(form.controlByReg(SKIP_APPEAR_REG));

  return {
    form,
    setState(patch) {
      const p = patch && typeof patch === 'object' ? patch : {};
      const view = viewSizeOf(form);
      if ('active' in p) state.active = Boolean(p.active);
      if ('rows' in p || 'lines' in p || 'tables' in p) {
        state.rows = normalizeRows(p.rows ?? p.lines, p.tables, view.height);
      }
      if ('images' in p) state.images = normalizeImages(p.images, view.height);
      if ('scrollY' in p && Number.isFinite(p.scrollY)) state.scrollY = Math.trunc(p.scrollY);
      if ('held' in p) state.held = Boolean(p.held);
      if ('touchSkip' in p) state.touchSkip = Boolean(p.touchSkip);
      if ('skipPressed' in p) state.skipPressed = Boolean(p.skipPressed);
      syncVisibility();
    },
    getState() {
      return {
        active: state.active,
        rows: state.rows.map((r) => ({ ...r })),
        images: state.images.map((i) => ({ ...i })),
        scrollY: state.scrollY,
        speed: state.held ? ROP5_STAFF_SCROLL_FAST : ROP5_STAFF_SCROLL_STEP,
        held: state.held,
        touchSkip: state.touchSkip,
        skipPressed: state.skipPressed,
      };
    },
    setScrollY(scrollY) {
      if (!Number.isFinite(scrollY)) return;
      state.scrollY = Math.trunc(scrollY);
    },
  };
}
