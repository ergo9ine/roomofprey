// @ts-check
/** RoP5 `cfl-ui` hub adapter: RouteMap Form 43 (`1_42.bin`).
 *
 * A fresh `createCflUiForm` per call (non-singleton). Wiring regs are the
 * decoded `ROUTE_WIRING` rows in `ui/screens.js` (OnConstruct 0x105058):
 * ExtraBtn 104, OptionBtn 107, CollectionBtn 108 (keypress). Form 43 has
 * no CancelBtn row in that wiring, so close completion arrives through
 * the sprite-end handler (`OnSpriteEnd_MainForm`, 8-tick close parity).
 * Episode nodes are tapped on the RouteMapArea panel (reg 5, the native
 * InputProc lane).
 *
 * Rest visibility is hydrated on construction (`setHidden` on inactive
 * hover/pressed/appear, offline-gated, and duplicate `SET_30` badge regs),
 * and active appear-leg sprites hand off to their idle partners through
 * `SPRITE_END`. Draw is pure and single-emission: stage hooks paint the
 * scaled `SET_72:0` backdrop (reg 0), `SET_545:0` watermark (reg 1),
 * scaled `SET_460:37` shelf (reg 2, stage-0 intercept), timeline sprites
 * + key-count `SET_505:19` / `SET_505:20` glyph (reg 5), `SET_32` resource
 * counters (`1155:0` / `1157:2` / `1157:3` on regs 30/31/32/43/52),
 * `SET_512:1` numeral (reg 83), and the `SET_30` unread badge when
 * `unreadCount > 0` (reg 0 stage 1).
 * @module ui/rop5/cfl-ui/forms/routemap-form
 */

import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from '../control.js';
import { createCflUiForm } from '../form.js';
import {
  cflUiAlphaByte,
  cflUiBlendMode,
  cflUiClipRect,
  paintCflUiSprite,
} from '../index.js';
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING } from '../../forms.js';
import { describeRoP5Cut, describeRoP5Frame } from '../../../render/sprite.js';
import { ROP5_FONT_SLOTS, paintRop5TextBlock } from '../../../render/typography.js';

const HOST_REG = 0;
const TITLE_REG = 1;
const SHELF_REST_REG = 2;
const ROUTE_AREA_REG = 5;
const FILM_NUM_REG = 30;
const MAX_FILM_NUM_REG = 31;
const FILM_SLASH_REG = 32;
const TOKEN_NUM_REG = 43;
const CASH_NUM_REG = 52;
const NUMERAL_REG = 83;
const EXTRA_REG = 104;
const OPTION_REG = 107;
const COLLECTION_REG = 108;

const DEFAULT_BG_SET = 72;
const DEFAULT_NUM_SET = 512;
const DEFAULT_TITLE_SET = 545;
const EMBLEM_SET_NO = 463;
const PORTRAIT_SET_NO = 471;

const KEY_SET_NO = 505;
const KEY_BASE_IMG = 19;
const KEY_SUFFIX_IMG = 20;
const KEY_MAX_VAL = 99;
const KEY_CENTER_X = 471;
const KEY_Y = 360;
const KEY_H = 18;
const KEY_DIGIT_W = 9;
const KEY_PLUS_W = 18;
const BADGE_SET_NO = 30;
const BADGE_NUM_SET_NO = 32;
const BADGE_NUM_BASE_IMG = 1;
const BADGE_NUM_DIGIT_W = 11;
const BADGE_NUM_DIGIT_H = 16;
const BADGE_NUM_BOX_DX = 11;
const BADGE_NUM_BOX_DY = 9;
const BADGE_X = 10;
const BADGE_Y = 442;
const BADGE_H = 34;
/** `SET_30` unread badge widths by variant data index. */
const BADGE_W = Object.freeze({ 0: 46, 1: 35, 2: 57 });
/** Form 43 corner unread badge panels in `[2-digit (30:0), 1-digit (30:1), 3-digit (30:2)]` order. */
const CORNER_BADGE_SPECS = Object.freeze({
  extra: Object.freeze({
    role: 'extra-unread-badge',
    panel: 'ExtraUnreadNum',
    childRegs: Object.freeze([61, 62, 63]),
  }),
  collection: Object.freeze({
    role: 'collection-unread-badge',
    panel: 'CollectionUnreadNum',
    childRegs: Object.freeze([80, 81, 82]),
  }),
});

/** Form 43 rest-visible regs (`routemap_hub_rest` tree order). */
const REST_VISIBLE_REGS = Object.freeze([
  0, 1, 2, 5, 6, 10, 17, 24, 27, 30, 31, 32, 35, 39, 40,
  43, 44, 48, 49, 52, 53, 57, 64, 72, 76, 83, 84,
]);
/** Form 43 inactive hover/pressed/appear/disappear/offline regs. */
const REST_HIDDEN_REGS = Object.freeze([
  3, 4, 7, 8, 9, 11, 12, 13, 18, 19, 20, 25, 26, 28, 29,
  33, 34, 36, 37, 38, 41, 42, 45, 46, 47, 50, 51, 54, 55, 56,
  58, 59, 60, 65, 66, 67, 68, 69, 70, 71, 73, 74, 75, 77, 78, 79,
  85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 110, 111,
]);
/** Child regs whose parent containers hold duplicate `SET_30` badge sprites. */
const DUP_BADGE_CHILD_REGS = Object.freeze([14, 15, 16, 21, 22, 23, 61, 62, 63, 80, 81, 82]);
/** Active Form 43 appear -> idle sprite reg pairs (offline buttons excluded). */
const APPEAR_PAIRS = Object.freeze([
  Object.freeze([3, 2]),
  Object.freeze([7, 6]),
  Object.freeze([11, 10]),
  Object.freeze([18, 17]),
  Object.freeze([25, 24]),
  Object.freeze([28, 27]),
  Object.freeze([36, 35]),
  Object.freeze([41, 40]),
  Object.freeze([45, 44]),
  Object.freeze([50, 49]),
  Object.freeze([54, 53]),
  Object.freeze([58, 57]),
  Object.freeze([65, 64]),
  Object.freeze([73, 72]),
  Object.freeze([77, 76]),
  Object.freeze([85, 84]),
]);

/** Native `SET_32` resource counter layouts (`routemap_hub_rest` ops 40/41/47/52). */
const RESOURCE_NUM_SPECS = Object.freeze({
  film: Object.freeze({
    reg: FILM_NUM_REG, role: 'film-count', panel: 'FilmNum',
    setNo: 1155, baseImg: 0, digitW: 12, digitH: 20, stepX: 12,
    align: 4, leadingZero: false, box: Object.freeze([509, 31, 48, 20]),
  }),
  maxFilm: Object.freeze({
    reg: MAX_FILM_NUM_REG, role: 'max-film-count', panel: 'MaxFilmNum',
    setNo: 1157, baseImg: 2, digitW: 12, digitH: 20, stepX: 12,
    align: 1, leadingZero: false, box: Object.freeze([619, 31, 12, 20]),
  }),
  token: Object.freeze({
    reg: TOKEN_NUM_REG, role: 'token-count', panel: 'TokenNum',
    setNo: 1155, baseImg: 0, digitW: 12, digitH: 20, stepX: 12,
    align: 4, leadingZero: false, box: Object.freeze([711, 31, 72, 20]),
  }),
  cash: Object.freeze({
    reg: CASH_NUM_REG, role: 'cash-count', panel: 'CashNum',
    setNo: 1155, baseImg: 0, digitW: 12, digitH: 20, stepX: 12,
    align: 4, leadingZero: false, box: Object.freeze([922, 31, 48, 20]),
  }),
});

/** Native rest EP.1 timeline sprites in `RouteMapArea` (`route-paint.js` geometry). */
const REST_TIMELINE_SPRITES = Object.freeze([
  Object.freeze({ setNo: EMBLEM_SET_NO, dataIdx: 29, x: 322, y: 320, role: 'route-spine' }),
  Object.freeze({ setNo: EMBLEM_SET_NO, dataIdx: 30, x: 636, y: 320, role: 'route-spine' }),
  Object.freeze({ setNo: EMBLEM_SET_NO, dataIdx: 30, x: 950, y: 320, role: 'route-spine' }),
  Object.freeze({ setNo: EMBLEM_SET_NO, dataIdx: 0, x: 127, y: 320, role: 'route-part-medallion' }),
  Object.freeze({ setNo: EMBLEM_SET_NO, dataIdx: 23, x: 480, y: 320, role: 'route-emblem' }),
  Object.freeze({ setNo: PORTRAIT_SET_NO, dataIdx: 0, x: 480, y: 320, role: 'route-face' }),
  Object.freeze({ setNo: EMBLEM_SET_NO, dataIdx: 35, x: 480, y: 320, role: 'route-focus' }),
]);
const REST_TAIL_EMBLEM = Object.freeze({
  setNo: EMBLEM_SET_NO, dataIdx: 23, x: 794, y: 320, role: 'route-emblem',
});

/** @param {any} arg @returns {boolean} true only for a release-inside touch. */
function isReleaseIn(arg) {
  return arg?.touchType === CFL_UI_TOUCH_TYPE.RELEASE_IN;
}

/** @param {any} value @returns {number} non-negative integer count. */
function normalizeCount(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
}

/** @param {any} value @param {number} fallback @returns {number} positive integer set id. */
function normalizeSetId(value, fallback) {
  return Number.isInteger(value) && value > 0 ? value : fallback;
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

/** @param {any} ctrl ensure a sprite control has its playing flag enabled. */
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

/** @param {any} form @returns {{ width: number, height: number }} live surface size. */
function viewSize(form) {
  const surf = form?.surface ?? { width: 960, height: 640 };
  return {
    width: Number.isFinite(surf.width) && surf.width > 0 ? Math.trunc(surf.width) : 960,
    height: Number.isFinite(surf.height) && surf.height > 0 ? Math.trunc(surf.height) : 640,
  };
}

/** @param {number} count @returns {number} badge variant data index (SET_30). */
function badgeDataIdx(count) {
  if (count >= 100) return 2;
  if (count >= 10) return 0;
  return 1;
}

/** @param {number} count @returns {string} clamped key-count display text. */
function keyDisplayText(count) {
  return count > KEY_MAX_VAL ? '99+' : String(Math.max(0, count));
}

/** Golden 505 number box: centred on x 471 at y 360 (digit step 9, plus 18). */
function keyNumberBox(count) {
  const digits = keyDisplayText(count).replace('+', '').length;
  const w = digits * KEY_DIGIT_W + (count > KEY_MAX_VAL ? KEY_PLUS_W : 0);
  return { x: Math.round(KEY_CENTER_X - w / 2), y: KEY_Y, w, h: KEY_H };
}

/** Sprite regs whose parent container rect defines their native clip (`1_42.bin`). */
const PARENT_CLIPPED_REGS = Object.freeze([6, 10, 17, 57, 72, 76]);

/** @param {any} ctrl apply the parent container rect as `ctrl.clip` when valid. */
function applyParentClip(ctrl) {
  const rect = ctrl?.parent?.rect;
  if (!rect || !(rect.w > 0) || !(rect.h > 0)) return;
  ctrl.clip = { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
}

/** Hydrate Form 43 rest visibility: show base chrome, hide overlays/duplicates. */
function hydrateForm43Rest(form) {
  for (const reg of REST_VISIBLE_REGS) setHidden(form.controlByReg(reg), false);
  for (const reg of REST_HIDDEN_REGS) setHidden(form.controlByReg(reg), true);
  for (const reg of DUP_BADGE_CHILD_REGS) setHidden(form.controlByReg(reg)?.parent ?? null, true);
  for (const reg of PARENT_CLIPPED_REGS) applyParentClip(form.controlByReg(reg));
}

/**
 * Show only the active digit-width `SET_30` badge parent per corner button
 * (`10..99` -> slot 0, `1..9` -> slot 1, `100+` -> slot 2, `0` -> hidden).
 * @param {any} form @param {{ extra: number, collection: number }} cornerCounts
 */
function syncCornerBadges(form, cornerCounts) {
  for (const [key, spec] of Object.entries(CORNER_BADGE_SPECS)) {
    const count = normalizeCount(cornerCounts[key]);
    const activeSlot = count > 0 ? badgeDataIdx(count) : -1;
    spec.childRegs.forEach((reg, slot) => {
      setHidden(form.controlByReg(reg)?.parent ?? null, slot !== activeSlot);
    });
  }
}

/** Resolve `{ w, h }` dimensions for one sprite frame part image, or null. */
function spriteImageDims(assets, setNo, imageNo) {
  const raw = assets.spriteImage?.(setNo, imageNo) ?? assets.imageAt?.(setNo, imageNo) ?? null;
  const drawable = raw?.drawable ?? raw;
  const w = drawable?.width ?? drawable?.w;
  const h = drawable?.height ?? drawable?.h;
  return drawable && w > 0 && h > 0 ? { w, h } : null;
}

/** Extract visible `framePlan.parts` for applying parsed link scale factors. */
function resolveVisibleParts(assets, setNo, dataIdx, cutIdx, pt) {
  if (!assets || typeof assets.spriteSet !== 'function') return [];
  let set;
  try {
    set = assets.spriteSet(setNo);
  } catch {
    return [];
  }
  const data = set?.spriteDatas?.[dataIdx] ?? set?.datas?.[dataIdx] ?? null;
  const cut = data?.cuts?.[cutIdx];
  if (!set || !cut) return [];
  const cutPlan = /** @type {any} */ (describeRoP5Cut(set, pt, cut, { set: setNo, dataUnknown1: data.unknown1 ?? 0 }));
  if (!cutPlan) return [];
  const frame = set.frames?.[cutPlan.frameIdx];
  if (!frame) return [];
  const images = new Map();
  for (const part of frame.parts ?? []) {
    images.set(part.image, spriteImageDims(assets, setNo, part.image));
  }
  const framePlan = describeRoP5Frame(set, cutPlan.frameIdx, {
    mode: 'fx', set: setNo, fx: cutPlan.fx, flipXbit: cutPlan.flipXbit,
    pt, extra: cutPlan.cutExtra, images,
  });
  return (framePlan?.parts ?? []).filter((part) => !(part.fx && part.fx.alpha <= 0));
}

/** Apply a parsed sprite link's scaleX/scaleY percent to one emitted op rect. */
function applyPartScale(op, part) {
  const sx = Number.isFinite(part?.fx?.scaleX) ? part.fx.scaleX : 100;
  const sy = Number.isFinite(part?.fx?.scaleY) ? part.fx.scaleY : 100;
  if (sx === 100 && sy === 100) return op;
  const w = Math.round(op.w * (sx / 100));
  const h = Math.round(op.h * (sy / 100));
  const originPivot = Array.isArray(part?.fx?.transforms)
    && part.fx.transforms.some((/** @type {any} */ t) => t.kind === 'scale' && t.tag === 0x101);
  const x = originPivot ? op.x : Math.round(op.x + op.w / 2 - w / 2);
  const y = originPivot ? op.y : Math.round(op.y + op.h / 2 - h / 2);
  return { ...op, x, y, w, h };
}

/** Paint one sprite cut and scale trace part rects from its real link FX. */
function paintScaledSprite(arg, setNo, dataIdx, cutIdx, pt, opts = {}) {
  const parts = typeof arg?.traceSink === 'function'
    ? resolveVisibleParts(arg?.assets, setNo, dataIdx, cutIdx, pt)
    : [];
  let partIdx = 0;
  const sink = typeof arg?.traceSink === 'function' ? (/** @type {any} */ op) => {
    const scaled = applyPartScale(op, parts[partIdx]);
    partIdx += 1;
    arg.traceSink(scaled);
  } : null;
  paintCflUiSprite(arg?.ctx ?? null, arg?.assets ?? null, setNo, dataIdx, cutIdx, pt, {
    ...opts, form: arg?.form ?? null, traceSink: sink,
  });
}

/** Paint the panoramic `SET_72:0` backdrop at native integer zoom (`floor(viewH*100/768)`). */
function paintBgLayer(arg, bgSetNo, view) {
  const zoomPct = Math.max(1, Math.floor((view.height * 100) / 768));
  const scale = zoomPct / 100;
  const tileW = Math.max(1, Math.round(512 * scale));
  const originX = Math.trunc((view.width - tileW * 3) / 2);
  const clip = cflUiClipRect([0, 0, view.width, view.height], arg?.form ?? null);
  const ctx2d = arg?.ctx ?? null;
  const canScale = Boolean(ctx2d && typeof ctx2d.save === 'function'
    && typeof ctx2d.scale === 'function' && typeof ctx2d.restore === 'function');
  const scaledPt = canScale ? { x: Math.ceil(originX / scale), y: 1 } : { x: originX, y: 1 };
  const sink = typeof arg?.traceSink === 'function' ? (/** @type {any} */ op) => {
    const col = Math.trunc((op.x - scaledPt.x) / 512);
    const row = Math.trunc((op.y - scaledPt.y) / 512);
    arg.traceSink({
      ...op,
      x: originX + col * tileW,
      y: 1 + row * tileW,
      w: Math.round(op.w * scale),
      h: Math.round(op.h * scale),
      clip,
    });
  } : null;
  if (canScale) {
    ctx2d.save();
    try {
      ctx2d.scale(scale, scale);
      paintCflUiSprite(ctx2d, arg?.assets ?? null, bgSetNo, 0, 0, scaledPt, {
        traceSink: sink, form: arg?.form ?? null, role: 'backdrop', panel: 'BGArea',
      });
    } finally {
      ctx2d.restore();
    }
    return;
  }
  paintCflUiSprite(ctx2d, arg?.assets ?? null, bgSetNo, 0, 0, scaledPt, {
    traceSink: sink, form: arg?.form ?? null, clip, role: 'backdrop', panel: 'BGArea',
  });
}

/** Resolve an image entry (`{ drawable, w, h }`) from the optional asset adapter. */
function resolveImageEntry(assets, setNo, imgNo) {
  if (!assets || typeof assets.imageAt !== 'function') return null;
  try {
    const raw = assets.imageAt(setNo, imgNo);
    if (!raw) return null;
    const drawable = raw.drawable ?? raw;
    const w = Number.isFinite(raw.w) ? raw.w : (drawable?.width ?? drawable?.w ?? 0);
    const h = Number.isFinite(raw.h) ? raw.h : (drawable?.height ?? drawable?.h ?? 0);
    return { drawable, w: Math.trunc(w), h: Math.trunc(h) };
  } catch {
    return null;
  }
}

/** Paint a bitmap decimal strip onto `ctx` (no-op when ctx or image missing). */
function paintBitmapDigits(ctx2d, assets, spec, value, drawRect) {
  if (!ctx2d || typeof ctx2d.drawImage !== 'function') return;
  const strip = resolveImageEntry(assets, spec.setNo, spec.baseImg)?.drawable ?? null;
  if (!strip) return;
  const text = String(Math.max(0, Math.trunc(value)));
  const totalW = text.length * spec.stepX;
  const startX = (spec.align & 4) !== 0
    ? drawRect[0] + drawRect[2] - totalW
    : ((spec.align & 2) !== 0 ? Math.trunc(drawRect[0] + (drawRect[2] - totalW) / 2) : drawRect[0]);
  for (let i = 0; i < text.length; i += 1) {
    const digit = text.charCodeAt(i) - 0x30;
    if (digit < 0 || digit > 9) continue;
    ctx2d.drawImage(
      strip, digit * spec.digitW, 0, spec.digitW, spec.digitH,
      startX + i * spec.stepX, drawRect[1], spec.digitW, spec.digitH,
    );
  }
}

/** Paint + emit one canonical image glyph (`505:20` suffix or `1157:3` slash). */
function emitGlyphImage(arg, spec) {
  const entry = resolveImageEntry(arg?.assets, spec.setNo, spec.imgNo);
  const w = entry && entry.w > 0 ? entry.w : spec.w;
  const h = entry && entry.h > 0 ? entry.h : spec.h;
  if (entry?.drawable && arg?.ctx && typeof arg.ctx.drawImage === 'function') {
    arg.ctx.drawImage(entry.drawable, spec.x, spec.y, w, h);
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'image',
    formId: arg?.form?.formId ?? null,
    role: spec.role,
    panel: spec.panel,
    setNo: spec.setNo,
    imgNo: spec.imgNo,
    x: spec.x, y: spec.y, w, h,
    srcRect: [0, 0, w, h],
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    align: spec.align,
    clip: cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null),
  });
}

/** Paint + emit one native `SET_32` resource counter (`1155:0` / `1157:2`). */
function emitResourceNumber(arg, spec, value) {
  const normalized = normalizeCount(value);
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  paintBitmapDigits(arg?.ctx ?? null, arg?.assets ?? null, spec, normalized, clip);
  if (typeof arg?.traceSink !== 'function') return;
  const [x, y, w, h] = spec.box;
  arg.traceSink({
    kind: 'number',
    formId: arg?.form?.formId ?? null,
    role: spec.role,
    panel: spec.panel,
    box: [x, y, w, h],
    rect: { x, y, w, h },
    x, y, w, h,
    value: normalized,
    setNo: spec.setNo,
    baseImg: spec.baseImg,
    digits: 1,
    align: spec.align,
    leadingZero: spec.leadingZero,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip,
  });
}

/** Paint + emit one native Form 43 `SET_32:1` corner unread badge number op. */
function emitCornerBadgeNumber(arg, spec, value) {
  const count = normalizeCount(value);
  if (count <= 0) return;
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  paintBitmapDigits(arg?.ctx ?? null, arg?.assets ?? null, {
    setNo: BADGE_NUM_SET_NO, baseImg: BADGE_NUM_BASE_IMG,
    digitW: BADGE_NUM_DIGIT_W, digitH: BADGE_NUM_DIGIT_H, stepX: BADGE_NUM_DIGIT_W, align: 0,
  }, count, clip);
  if (typeof arg?.traceSink !== 'function') return;
  const box = [clip[0] + BADGE_NUM_BOX_DX, clip[1] + BADGE_NUM_BOX_DY, clip[2], clip[3]];
  arg.traceSink({
    kind: 'number',
    formId: arg?.form?.formId ?? null,
    role: spec.role,
    panel: spec.panel,
    box,
    rect: { x: box[0], y: box[1], w: box[2], h: box[3] },
    x: box[0], y: box[1], w: box[2], h: box[3],
    value: count,
    setNo: BADGE_NUM_SET_NO,
    baseImg: BADGE_NUM_BASE_IMG,
    digits: 1,
    align: 2,
    leadingZero: false,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip,
  });
}

/** Paint + emit the clamped key-count number op plus its `505:20` suffix glyph. */
function emitKeyCount(arg, count, scrollX) {
  const displayText = keyDisplayText(count);
  const digitChars = displayText.replace('+', '').length;
  const clamped = Math.min(KEY_MAX_VAL, Math.max(0, count));
  const box = keyNumberBox(count);
  paintBitmapDigits(arg?.ctx ?? null, arg?.assets ?? null, {
    setNo: KEY_SET_NO, baseImg: KEY_BASE_IMG, digitW: 11, digitH: KEY_H, stepX: KEY_DIGIT_W, align: 0,
  }, clamped, [box.x, box.y, digitChars * KEY_DIGIT_W, box.h]);
  if (typeof arg?.traceSink === 'function') {
    arg.traceSink({
      kind: 'number',
      formId: arg?.form?.formId ?? null,
      role: 'key-count',
      panel: 'ChapterNumer',
      value: count,
      maxVal: KEY_MAX_VAL,
      displayText,
      text: displayText,
      setNo: KEY_SET_NO,
      baseImg: KEY_BASE_IMG,
      digits: 1,
      box: [box.x, box.y, box.w, box.h],
      rect: { ...box },
      x: box.x, y: box.y, w: box.w, h: box.h,
      align: 2,
      leadingZero: true,
      scrollX,
      alpha: cflUiAlphaByte(1),
      blend: cflUiBlendMode(null),
      flip: false,
      clip: cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null),
    });
  }
  emitGlyphImage(arg, {
    role: 'key-suffix', panel: 'ChapterNumer', setNo: KEY_SET_NO, imgNo: KEY_SUFFIX_IMG,
    x: box.x + digitChars * KEY_DIGIT_W, y: KEY_Y, w: KEY_PLUS_W, h: KEY_H, align: 9,
  });
}

/** Paint + emit the unread badge text op while `count > 0`. */
function emitBadge(arg, count) {
  if (count <= 0) return;
  const dataIdx = badgeDataIdx(count);
  const box = { x: BADGE_X, y: BADGE_Y, w: BADGE_W[dataIdx] ?? 46, h: BADGE_H };
  if (arg?.ctx && typeof arg.ctx.fillText === 'function') {
    paintRop5TextBlock(arg.ctx, {
      text: String(count), font: ROP5_FONT_SLOTS.slot1, x: box.x, y: box.y, w: box.w, h: box.h,
      fill: '#ffffff', outline: '#000000', align: 'center', valign: 'middle', wrap: true,
    });
  }
  if (typeof arg?.traceSink !== 'function') return;
  const badgeFont = ROP5_FONT_SLOTS.slot1;
  arg.traceSink({
    kind: 'text',
    formId: arg?.form?.formId ?? null,
    role: 'unread-badge',
    panel: 'CollectionBtn',
    count,
    text: String(count),
    setNo: BADGE_SET_NO,
    dataIdx,
    variant: dataIdx,
    box: [box.x, box.y, box.w, box.h],
    rect: { ...box },
    x: box.x, y: box.y, w: box.w, h: box.h,
    fontSlot: badgeFont.id,
    fontSize: badgeFont.size,
    lineHeight: badgeFont.height,
    baselineOffset: badgeFont.baselineOffset,
    color: '#ffffff',
    fill: '#ffffff',
    outlineColor: '#000000',
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip: cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null),
    wrappedLines: [String(count)],
  });
}

/** @param {any} form @param {number} reg @param {(arg: any) => void} action */
function wireKeypress(form, reg, action) {
  form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
    if (!isReleaseIn(arg)) return false;
    action(arg);
    return true;
  });
}

/** Wire non-appear `SPRITE_END` close reporting and appear -> idle handoffs. */
function wireSpriteEndAndAppear(form, callback) {
  const regs = Array.isArray(form.regOrder) ? form.regOrder : [];
  regs.forEach((/** @type {any} */ _ctrl, index) => {
    form.setEventHandler(index, CFL_UI_EVENT.SPRITE_END, () => {
      if (typeof callback === 'function') callback({ reason: 'sprite-end' });
      return false;
    });
  });
  const appearDone = new Set();
  for (const [appearReg, idleReg] of APPEAR_PAIRS) {
    form.setEventHandler(appearReg, CFL_UI_EVENT.SPRITE_END, () => {
      if (appearDone.has(appearReg)) return false;
      appearDone.add(appearReg);
      const appearCtrl = form.controlByReg(appearReg);
      const idleCtrl = form.controlByReg(idleReg);
      setHidden(appearCtrl, true);
      stopPlaying(appearCtrl);
      setHidden(idleCtrl, false);
      ensurePlaying(idleCtrl);
      return true;
    });
    form.setEventHandler(idleReg, CFL_UI_EVENT.SPRITE_END, () => false);
  }
}

/** @param {string} action @param {any} arg @param {any} opts host callbacks */
function notifyRouteAction(action, arg, opts) {
  if (action === 'extra' && typeof opts.onOpenExtra === 'function') opts.onOpenExtra(arg);
  else if (action === 'options' && typeof opts.onOpenOptions === 'function') opts.onOpenOptions(arg);
  else if (action === 'collection' && typeof opts.onOpenCollection === 'function') opts.onOpenCollection(arg);
}

/** @param {any} arg @param {any[]} nodes @returns {number} node index or -1. */
function resolveNodeIndex(arg, nodes) {
  if (!Array.isArray(nodes) || nodes.length === 0) return -1;
  if (Number.isInteger(arg?.nodeIndex) && nodes[arg.nodeIndex]) return arg.nodeIndex;
  if (Number.isInteger(arg?.index) && nodes[arg.index]) return arg.index;
  const byNode = nodes.findIndex((node) => node === arg?.node);
  if (byNode >= 0) return byNode;
  if (Number.isInteger(arg?.index)) return nodes.findIndex((node) => node?.index === arg.index);
  return 0;
}

/** @param {any} arg @param {any[]} nodes @param {any} callback */
function notifyNodeSelect(arg, nodes, callback) {
  if (typeof callback !== 'function') return;
  const nodeIndex = resolveNodeIndex(arg, nodes);
  if (nodeIndex < 0) return;
  callback({ nodeIndex, node: nodes[nodeIndex] });
}

/** Normalize optional top-bar currency values to non-negative integers. */
function normalizeCurrencies(opts) {
  const src = opts?.currencies && typeof opts.currencies === 'object' ? opts.currencies : {};
  return {
    film: normalizeCount(opts?.film ?? src.film ?? 0),
    maxFilm: normalizeCount(opts?.maxFilm ?? src.maxFilm ?? 0),
    token: normalizeCount(opts?.token ?? src.token ?? 0),
    cash: normalizeCount(opts?.cash ?? src.cash ?? 0),
  };
}

/** Normalize optional Form 43 corner badge counts (`extra`, `collection`). */
function normalizeCornerBadges(opts) {
  const hasExtra = Number.isFinite(opts?.extraCount) || Number.isFinite(opts?.extraUnreadCount);
  const hasCollection = Number.isFinite(opts?.collectionCount) || Number.isFinite(opts?.collectionUnreadCount);
  return {
    enabled: hasExtra || hasCollection,
    extra: normalizeCount(opts?.extraCount ?? opts?.extraUnreadCount ?? 0),
    collection: normalizeCount(opts?.collectionCount ?? opts?.collectionUnreadCount ?? 0),
  };
}

/** Wire all RouteMap stage hooks in native Form 43 Z-order (pure draw). */
function wireRouteDraw(form, state) {
  form.setEventHandler(HOST_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 0) paintBgLayer(arg, state.bgSetNo, viewSize(form));
    if (arg?.stage === 1 && !state.cornerBadges.enabled) emitBadge(arg, state.getUnreadCount());
    return false;
  });
  form.setEventHandler(TITLE_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    const rect = arg?.sender?.rect ?? { x: 352, y: 60 };
    paintCflUiSprite(arg?.ctx ?? null, arg?.assets ?? null, state.titleSetNo, 0, 0, { x: rect.x, y: rect.y }, {
      form, clip: arg?.clip, role: 'route-title', panel: 'ChapterTitle', traceSink: arg?.traceSink,
    });
    return false;
  });
  form.setEventHandler(SHELF_REST_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 0) return false;
    const ctrl = arg?.sender;
    const cutIdx = Number.isInteger(ctrl?.anim?.cutIdx) ? ctrl.anim.cutIdx : 0;
    const pt = { x: ctrl.rect.x + (ctrl.originOffsetX ?? 0), y: ctrl.rect.y + (ctrl.originOffsetY ?? 0) };
    paintScaledSprite(arg, ctrl.spriteSetId, ctrl.spriteIndex, cutIdx, pt, {
      clip: arg?.clip, role: 'form-shelf', panel: 'Shelf',
    });
    return true;
  });
  form.setEventHandler(ROUTE_AREA_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    for (const sp of REST_TIMELINE_SPRITES) {
      paintScaledSprite(arg, sp.setNo, sp.dataIdx, 0, { x: sp.x, y: sp.y }, {
        clip: arg?.clip, role: sp.role, panel: 'RouteMapArea',
      });
    }
    emitKeyCount(arg, state.getKeyCount(), state.getScrollX());
    paintScaledSprite(arg, REST_TAIL_EMBLEM.setNo, REST_TAIL_EMBLEM.dataIdx, 0, { x: REST_TAIL_EMBLEM.x, y: REST_TAIL_EMBLEM.y }, {
      clip: arg?.clip, role: REST_TAIL_EMBLEM.role, panel: 'RouteMapArea',
    });
    return false;
  });
  for (const [key, spec] of Object.entries(RESOURCE_NUM_SPECS)) {
    form.setEventHandler(spec.reg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage === 1) emitResourceNumber(arg, spec, state.currencies[key]);
      return false;
    });
  }
  form.setEventHandler(FILM_SLASH_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    emitGlyphImage(arg, {
      role: 'film-slash', panel: 'FilmSlash', setNo: 1157, imgNo: 3,
      x: 499, y: 17, w: 9, h: 20, align: 9,
    });
    return false;
  });
  form.setEventHandler(NUMERAL_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    paintCflUiSprite(arg?.ctx ?? null, arg?.assets ?? null, state.numSetNo, 1, 0, { x: 0, y: 0 }, {
      form, clip: arg?.clip, role: 'route-numeral', panel: 'ChapterNumer', traceSink: arg?.traceSink,
    });
    return false;
  });
  for (const [key, spec] of Object.entries(CORNER_BADGE_SPECS)) {
    for (const reg of spec.childRegs) {
      form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
        if (arg?.stage === 1) emitCornerBadgeNumber(arg, spec, state.cornerBadges[key]);
        return false;
      });
    }
  }
}

/**
 * Create a RouteMap hub adapter (Form 43) over a fresh cfl-ui form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_42.bin`
 * @param {{ surface?: any, nodes?: any[], keyCount?: number, unreadCount?: number, extraCount?: number, extraUnreadCount?: number, collectionCount?: number, collectionUnreadCount?: number, currencies?: any, film?: number, maxFilm?: number, token?: number, cash?: number, bgSetNo?: number, numSetNo?: number, titleSetNo?: number, onSelectNode?: ((arg: any) => void) | null, onOpenOptions?: ((arg: any) => void) | null, onOpenExtra?: ((arg: any) => void) | null, onOpenCollection?: ((arg: any) => void) | null, onClose?: ((arg: any) => void) | null }} [opts]
 * @returns {{ form: any, getScrollX: () => number, setScrollX: (x: number) => void, getKeyCount: () => number, setKeyCount: (n: number) => void, getUnreadCount: () => number, setUnreadCount: (n: number) => void }}
 */
export function createCflUiRouteMapForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const nodes = Array.isArray(o.nodes) ? [...o.nodes] : [];
  let scrollX = 0;
  let keyCount = normalizeCount(o.keyCount ?? 0);
  let unreadCount = normalizeCount(o.unreadCount ?? 0);
  const currencies = normalizeCurrencies(o);
  const cornerBadges = normalizeCornerBadges(o);

  wireKeypress(form, EXTRA_REG, (arg) => notifyRouteAction('extra', arg, o));
  wireKeypress(form, OPTION_REG, (arg) => notifyRouteAction('options', arg, o));
  wireKeypress(form, COLLECTION_REG, (arg) => notifyRouteAction('collection', arg, o));
  wireKeypress(form, ROUTE_AREA_REG, (arg) => notifyNodeSelect(arg, nodes, o.onSelectNode ?? null));
  wireSpriteEndAndAppear(form, o.onClose ?? null);
  hydrateForm43Rest(form);
  if (cornerBadges.enabled) syncCornerBadges(form, cornerBadges);

  wireRouteDraw(form, {
    bgSetNo: normalizeSetId(o.bgSetNo, DEFAULT_BG_SET),
    numSetNo: normalizeSetId(o.numSetNo, DEFAULT_NUM_SET),
    titleSetNo: normalizeSetId(o.titleSetNo, DEFAULT_TITLE_SET),
    currencies,
    cornerBadges,
    getScrollX: () => scrollX,
    getKeyCount: () => keyCount,
    getUnreadCount: () => unreadCount,
  });

  return {
    form,
    getScrollX() {
      return scrollX;
    },
    setScrollX(x) {
      scrollX = Number.isFinite(x) ? Math.trunc(Number(x)) : 0;
    },
    getKeyCount() {
      return keyCount;
    },
    setKeyCount(n) {
      keyCount = normalizeCount(n);
    },
    getUnreadCount() {
      return unreadCount;
    },
    setUnreadCount(n) {
      unreadCount = normalizeCount(n);
    },
  };
}
