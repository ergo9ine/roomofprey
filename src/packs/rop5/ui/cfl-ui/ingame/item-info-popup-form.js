// @ts-check
/** RoP5 `cfl-ui` ingame adapter: Item/Info Popups Form 28 (`cFormItemPopup`,
 *  `1_27.bin`) and Form 29 (`cFormInfoPopup`, `1_28.bin`).
 *
 * A fresh `createCflUiForm` per call (non-singleton). Both forms hydrate
 * their authored `SET_85` (Form 28) / `SET_86` (Form 29) badge triples and
 * `SET_1022` skip sprites directly from the shipped blob register orders
 * and advance appear -> idle transitions purely through `CFL_UI_EVENT.SPRITE_END`
 * (zero hardcoded `cutIdx` overrides).
 *
 * Form 28 (`1_27.bin`, `SET_85` + `SET_1022`):
 * - Band (`85:3/4/5`, regs 1/2/3), badge (`85:0/1/2`, regs 4/5/6),
 *   frame (`85:6/7/8`, regs 7/8/9).
 * - Item icon panel (reg 10, `151,217,120,120`), name panel (reg 11,
 *   `310,225,530,55`, `#ecba22` on `#321c14`), desc panel (reg 12,
 *   `310,267,530,55`, `#eb7410` on `#321c14`).
 * - Skip sprites (`1022:0/2/1/3`, regs 13/14/15/16) start in idle (`1022:0`).
 * - `pnlAllTouch` (reg 17) / `pnlTouchSkip` (reg 18) fire `onDismiss` only
 *   on release-inside (`CFL_UI_TOUCH_TYPE.RELEASE_IN`).
 *
 * Form 29 (`1_28.bin`, `SET_86` + `SET_1022`):
 * - Band (`86:3/4/5`, regs 1/2/3), badge panel (reg 4, hidden when
 *   `pageFrameShown === false` / `kind === 5` / `page === 4`) wrapping
 *   badge (`86:0/1/2`, regs 5/6/7), frame (`86:6/7/8`, regs 8/9/10).
 * - Info icon panel (reg 11, `113,217,110,110`), title panel (reg 12,
 *   `240,220,600,55`, `#eb7410` on `#321c14`), desc panel (reg 13,
 *   `240,263,600,55`, `#ecba22` on `#321c14`).
 * - Skip sprites (`1022:0/2/1/3`, regs 14/15/16/17) start in appear
 *   (`1022:2`) and transition to idle (`1022:0`) on `SPRITE_END`.
 * - `pnlAllTouch` (reg 18) / `pnlTouchSkip` (reg 19) fire `onDismiss` only
 *   on release-inside (`CFL_UI_TOUCH_TYPE.RELEASE_IN`).
 *
 * Draw hooks are strictly pure: repeated draws never mutate anim, idWord,
 * or adapter state.
 * @module ui/rop5/cfl-ui/ingame/item-info-popup-form
 */

import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from '../control.js';
import { createCflUiForm } from '../form.js';
import {
  cflUiAlphaByte,
  cflUiAnchoredBox,
  cflUiBlendMode,
  cflUiClipRect,
} from '../index.js';
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING } from '../../forms.js';
import { isRoP5SmallUi } from '../../dialogue.js';
import { ROP5_INFO_PAGE_CHAR, ROP5_POPUP_KIND_CHAR } from '../../item-info-popup.js';
import {
  ROP5_FONT_SLOTS,
  paintRop5TextBlock,
  rop5FontSlot,
  wrapRop5TextLines,
} from '../../../render/typography.js';

/** Form 28 (`1_27.bin`) authored regs. */
const F28_BAND_GROUP = Object.freeze({ idle: 1, appear: 2, close: 3 });
const F28_BADGE_GROUP = Object.freeze({ idle: 4, appear: 5, close: 6 });
const F28_FRAME_GROUP = Object.freeze({ idle: 7, appear: 8, close: 9 });
const F28_ICON_REG = 10;
const F28_TITLE_REG = 11;
const F28_DESC_REG = 12;
const F28_SKIP_GROUP = Object.freeze({ idle: 13, appear: 14, close: 15, pressed: 16 });
const F28_ALLTOUCH_REG = 17;
const F28_SKIP_TOUCH_REG = 18;

/** Form 29 (`1_28.bin`) authored regs. */
const F29_BAND_GROUP = Object.freeze({ idle: 1, appear: 2, close: 3 });
const F29_BADGE_PANEL_REG = 4;
const F29_BADGE_GROUP = Object.freeze({ idle: 5, appear: 6, close: 7 });
const F29_FRAME_GROUP = Object.freeze({ idle: 8, appear: 9, close: 10 });
const F29_ICON_REG = 11;
const F29_TITLE_REG = 12;
const F29_DESC_REG = 13;
const F29_SKIP_GROUP = Object.freeze({ idle: 14, appear: 15, close: 16, pressed: 17 });
const F29_ALLTOUCH_REG = 18;
const F29_SKIP_TOUCH_REG = 19;

const TEXT_OUTLINE = '#321c14';
const YELLOW_FILL = '#ecba22';
const ORANGE_FILL = '#eb7410';
const ALIGN_CENTER_BOTH = 18;
const SKIP_CLIP_H_FALLBACK = 48;

/** @param {any} value @returns {string} */
function textOf(value) {
  return value === null || value === undefined ? '' : String(value);
}

/** @param {any} value @returns {number | null} */
function finiteOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** @param {any} value @returns {number | null} */
function nonNegIntOrNull(value) {
  const n = finiteOrNull(value);
  if (n === null || n < 0) return null;
  const i = Math.trunc(n);
  return i >= 0 ? i : null;
}

/** @param {any} value @param {string} fallback @returns {string} */
function normalizePhase(value, fallback) {
  if (typeof value === 'string') {
    const key = value.trim().toLowerCase();
    if (key === 'appear' || key === 'in' || key === 'show' || key === 'intro' || key === '1') return 'appear';
    if (key === 'idle' || key === 'hold' || key === 'rest' || key === '0') return 'idle';
    if (key === 'close' || key === 'out' || key === 'hide' || key === 'outro' || key === '2') return 'close';
    return fallback;
  }
  if (value === 1) return 'appear';
  if (value === 0) return 'idle';
  if (value === 2) return 'close';
  return fallback;
}

/** @param {any} alpha @returns {number | null} normalized 0..1 alpha or null. */
function normalizeAlpha01(alpha) {
  const n = finiteOrNull(alpha);
  if (n === null) return null;
  const scaled = n > 1 ? n / 255 : n;
  return Math.min(1, Math.max(0, scaled));
}

/** @param {any} alphaPct @returns {number | null} normalized 0..1 alpha from 0..100 pct or null. */
function normalizeAlphaPct(alphaPct) {
  const n = finiteOrNull(alphaPct);
  if (n === null) return null;
  return Math.min(1, Math.max(0, n / 100));
}

/** @param {any} state @returns {number} effective 0..1 alpha (GetAlpha clamp(100-10*c,0,100)). */
function resolveEffectiveAlpha(state) {
  if (state.alpha !== null) return state.alpha;
  if (state.fadeStep !== null) {
    return Math.min(1, Math.max(0, Math.trunc(state.fadeStep) / 10));
  }
  if (state.fadeCounter !== null) {
    return Math.min(1, Math.max(0, (10 - Math.trunc(state.fadeCounter)) / 10));
  }
  return 1;
}

/** @param {any} arg @returns {boolean} */
function isReleaseIn(arg) {
  return arg?.touchType === CFL_UI_TOUCH_TYPE.RELEASE_IN;
}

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

/** @param {any} ctrl @param {number} repeatMode */
function playFromStart(ctrl, repeatMode) {
  if (!ctrl) return;
  if (typeof ctrl.startWithRepeatMode === 'function') {
    ctrl.startWithRepeatMode(repeatMode);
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

/** @param {any} form @returns {{ width: number, height: number }} */
function viewSize(form) {
  const surf = form?.surface ?? { width: 960, height: 640 };
  return {
    width: Number.isFinite(surf.width) && surf.width > 0 ? surf.width : 960,
    height: Number.isFinite(surf.height) && surf.height > 0 ? surf.height : 640,
  };
}

/** Resolve font spec for a popup text panel (slot 0 38px default, slot 1 20px optional). */
function resolvePopupFont(form, slotOverride) {
  if (slotOverride === 1) return ROP5_FONT_SLOTS.slot1;
  const view = viewSize(form);
  return rop5FontSlot(0, isRoP5SmallUi(view.width, view.height));
}

/** Apply native TouchSkip clip height (48px) to every skip sprite in a group. */
function applySkipClip(form, group, touchReg) {
  const touchCtrl = form.controlByReg(touchReg);
  const maxH = Number.isFinite(touchCtrl?.rect?.h) && touchCtrl.rect.h > 0
    ? Math.trunc(touchCtrl.rect.h)
    : SKIP_CLIP_H_FALLBACK;
  for (const reg of [group.idle, group.appear, group.close, group.pressed]) {
    const ctrl = form.controlByReg(reg);
    if (!ctrl?.rect) continue;
    ctrl.clip = [
      Math.trunc(ctrl.rect.x),
      Math.trunc(ctrl.rect.y),
      Math.trunc(ctrl.rect.w),
      Math.min(Math.trunc(ctrl.rect.h), maxH),
    ];
  }
}

/** Show one member of a `(idle, appear, close[, pressed])` group and optionally restart it. */
function hydrateGroup(form, group, activeKey, restart, settledAppear = null) {
  const resolvedKey = activeKey === 'appear' && settledAppear?.has(group.appear)
    ? 'idle'
    : activeKey;
  const shouldRestart = restart && resolvedKey === activeKey;
  const keys = /** @type {const} */ (['idle', 'appear', 'close', 'pressed']);
  for (const key of keys) {
    const reg = group[key];
    if (reg === undefined) continue;
    const ctrl = form.controlByReg(reg);
    if (!ctrl) continue;
    if (key !== resolvedKey) {
      setHidden(ctrl, true);
      if (shouldRestart) stopPlaying(ctrl);
      continue;
    }
    setHidden(ctrl, false);
    if (shouldRestart) {
      const mode = key === 'appear' ? 2 : (key === 'close' ? 1 : 0);
      playFromStart(ctrl, mode);
    }
  }
}

/** Hide every sprite in a group and optionally stop playback. */
function hideGroup(form, group, stop) {
  for (const reg of [group.idle, group.appear, group.close, group.pressed]) {
    if (reg === undefined) continue;
    const ctrl = form.controlByReg(reg);
    setHidden(ctrl, true);
    if (stop) stopPlaying(ctrl);
  }
}

/** Hand off one appear sprite to its idle partner on SPRITE_END. */
function transitionAppearToIdle(form, group, extraAction) {
  setHidden(form.controlByReg(group.appear), true);
  stopPlaying(form.controlByReg(group.appear));
  const idleCtrl = form.controlByReg(group.idle);
  setHidden(idleCtrl, false);
  playFromStart(idleCtrl, 0);
  if (typeof extraAction === 'function') extraAction();
}

/** Resolve icon `{ setNo, imgNo }` from flat or nested `img` fields. */
function extractImageRef(src) {
  const nested = src?.img && typeof src.img === 'object' ? src.img : null;
  const setNo = nonNegIntOrNull(src?.imgSet ?? src?.imgSetNo ?? nested?.set ?? nested?.setNo);
  const imgNo = nonNegIntOrNull(src?.imgNo ?? src?.imgIndex ?? nested?.frame ?? nested?.imgNo);
  return { setNo, imgNo: imgNo ?? (setNo !== null ? 0 : null) };
}

/** Resolve whether the Form 29 badge panel is shown (`kind !== 5` / `page !== 4`). */
function resolvePageFrameShown(src, fallback) {
  if (typeof src?.pageFrameShown === 'boolean') return src.pageFrameShown;
  if (src?.kind === ROP5_POPUP_KIND_CHAR || src?.page === ROP5_INFO_PAGE_CHAR || src?.kind === 'char') return false;
  if (src?.kind !== undefined || src?.page !== undefined) return true;
  return fallback;
}

/** Resolve an image drawable + dimensions from common asset adapters. */
function resolveAssetDrawable(assets, setNo, imgNo) {
  if (!assets || setNo === null || imgNo === null) return null;
  let raw = null;
  try {
    if (typeof assets.imageAt === 'function') raw = assets.imageAt(setNo, imgNo);
    else if (typeof assets.image === 'function') raw = assets.image(setNo, imgNo);
  } catch {
    return null;
  }
  if (!raw) return null;
  const drawable = typeof raw === 'object' && 'drawable' in raw ? raw.drawable : raw;
  if (!drawable) return null;
  const w = raw.w ?? drawable.width ?? drawable.w;
  const h = raw.h ?? drawable.height ?? drawable.h;
  if (!Number.isFinite(w) || !(w > 0) || !Number.isFinite(h) || !(h > 0)) return null;
  return { drawable, w: Math.trunc(w), h: Math.trunc(h) };
}

/** Draw one icon drawable clipped to `clip` at `alpha01`. */
function blitClippedIcon(ctx, drawable, box, clip, alpha01) {
  if (!ctx || typeof ctx.drawImage !== 'function') return;
  const canSave = typeof ctx.save === 'function' && typeof ctx.restore === 'function';
  if (canSave) ctx.save();
  try {
    if (typeof ctx.beginPath === 'function' && typeof ctx.rect === 'function' && typeof ctx.clip === 'function') {
      ctx.beginPath();
      ctx.rect(clip[0], clip[1], clip[2], clip[3]);
      ctx.clip();
    }
    ctx.globalAlpha = alpha01;
    ctx.drawImage(drawable, box[0], box[1], box[2], box[3]);
  } finally {
    if (canSave) ctx.restore();
  }
}

/** Paint + emit the centered acquisition icon image (pure draw). */
function paintIconOp(arg, state, panel) {
  if (state.imgSet === null || state.imgNo === null) return;
  const alpha01 = resolveEffectiveAlpha(state);
  if (alpha01 <= 0) return;
  const resolved = resolveAssetDrawable(arg?.assets, state.imgSet, state.imgNo);
  if (!resolved) return;
  const r = arg?.sender?.rect ?? { x: 0, y: 0, w: resolved.w, h: resolved.h };
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  const box = cflUiAnchoredBox(
    [r.x + Math.round(r.w / 2), r.y + Math.round(r.h / 2), resolved.w, resolved.h],
    'center',
    'middle',
  );
  blitClippedIcon(arg?.ctx, resolved.drawable, box, clip, alpha01);
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'image',
    formId: arg?.form?.formId ?? null,
    role: 'popup-icon',
    panel,
    setNo: state.imgSet,
    imgNo: state.imgNo,
    x: box[0],
    y: box[1],
    w: box[2],
    h: box[3],
    srcRect: [0, 0, resolved.w, resolved.h],
    alpha: cflUiAlphaByte(alpha01),
    blend: cflUiBlendMode(null),
    flip: false,
    align: ALIGN_CENTER_BOTH,
    clip,
  });
}

/** Paint + emit one canonical popup text op (pure draw). */
function paintPopupTextOp(arg, spec) {
  if (spec.alpha01 <= 0) return;
  const font = spec.font;
  const topLeft = cflUiAnchoredBox(spec.anchorBox, 'left', 'middle');
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  const wrappedLines = wrapRop5TextLines(arg?.ctx, spec.text, topLeft[2], font);
  if (arg?.ctx && typeof arg.ctx.fillText === 'function') {
    paintRop5TextBlock(arg.ctx, {
      text: spec.text,
      font,
      x: topLeft[0],
      y: topLeft[1],
      w: topLeft[2],
      h: topLeft[3],
      fill: spec.fill,
      outline: TEXT_OUTLINE,
      alpha: spec.alpha01,
      align: 'left',
      valign: 'middle',
      wrap: true,
    });
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'text',
    formId: arg?.form?.formId ?? null,
    role: spec.role,
    panel: spec.panel,
    text: spec.text,
    box: topLeft,
    align: 'left',
    fontSlot: font.id,
    fontSize: font.size,
    lineHeight: font.height,
    baselineOffset: font.baselineOffset,
    color: spec.fill,
    outlineColor: TEXT_OUTLINE,
    alpha: cflUiAlphaByte(spec.alpha01),
    blend: cflUiBlendMode(null),
    flip: false,
    clip,
    wrappedLines: [...wrappedLines],
  });
}

/** @param {any} o @returns {string} */
function resolveInitialPhase(o) {
  if (o.closing === true) return 'close';
  if (o.appearing === true) return 'appear';
  return normalizePhase(o.phase ?? o.state, 'appear');
}

/** @param {any} value @returns {number | null} */
function resolveFadeStep(value) {
  const n = finiteOrNull(value);
  return n !== null ? Math.min(10, Math.max(0, Math.trunc(n))) : null;
}

/** @param {any} value @returns {number | null} */
function resolveFadeCounter(value) {
  const n = finiteOrNull(value);
  return n !== null ? Math.min(10, Math.max(0, Math.trunc(n))) : null;
}

/** @param {any} o @param {any} info @returns {number | null} */
function resolveInitialAlpha(o, info) {
  if (o.alpha !== undefined) return normalizeAlpha01(o.alpha);
  if (info.alpha !== undefined) return normalizeAlpha01(info.alpha);
  if (o.alphaPct !== undefined) return normalizeAlphaPct(o.alphaPct);
  if (info.alphaPct !== undefined) return normalizeAlphaPct(info.alphaPct);
  return null;
}

/** @param {any} value @returns {number} */
function normalizeFontSlot(value) {
  return value === 1 ? 1 : 0;
}

/** Resolve initial state object from options for Form 28 or Form 29. */
function buildInitialState(isInfo, o) {
  const info = o.info && typeof o.info === 'object' ? o.info : o;
  const img = extractImageRef(info);
  const phase = resolveInitialPhase(o);
  const skipPressed = Boolean(o.skipPressed);
  const skipAppearDefault = typeof o.skipAppear === 'boolean' ? o.skipAppear : isInfo;
  return {
    isInfo,
    phase,
    title: textOf(info.title ?? info.name ?? o.title ?? o.name ?? ''),
    desc: textOf(info.text ?? info.desc ?? info.description ?? o.desc ?? o.text ?? ''),
    imgSet: img.setNo,
    imgNo: img.imgNo,
    pageFrameShown: isInfo ? resolvePageFrameShown(info, resolvePageFrameShown(o, true)) : true,
    alpha: resolveInitialAlpha(o, info),
    fadeStep: resolveFadeStep(o.fadeStep ?? info.fadeStep),
    fadeCounter: resolveFadeCounter(o.fadeCounter ?? info.fadeCounter),
    showSkip: o.showSkip !== false && o.skippable !== false,
    skipPressed,
    skipAppearPending: skipAppearDefault && !skipPressed && phase !== 'close',
    titleFontSlot: normalizeFontSlot(o.titleFontSlot),
    bodyFontSlot: normalizeFontSlot(o.bodyFontSlot),
  };
}

/** Update phase fields from a patch object. */
function patchPhaseField(state, patch) {
  if (patch.closing === true) { state.phase = 'close'; return; }
  if (patch.appearing === true) { state.phase = 'appear'; return; }
  if (patch.phase !== undefined || patch.state !== undefined) {
    state.phase = normalizePhase(patch.phase ?? patch.state, state.phase);
  }
}

/** Update text, image, and page-frame fields from a patch object. */
function patchContentFields(state, patch) {
  const src = patch.info && typeof patch.info === 'object' ? { ...patch.info, ...patch } : patch;
  const nextTitle = src.title ?? src.name;
  if (nextTitle !== undefined) state.title = textOf(nextTitle);
  const nextDesc = src.text ?? src.desc ?? src.description;
  if (nextDesc !== undefined) state.desc = textOf(nextDesc);
  if ('imgSet' in src || 'imgSetNo' in src || 'imgNo' in src || 'imgIndex' in src || 'img' in src) {
    const img = extractImageRef(src);
    state.imgSet = img.setNo;
    state.imgNo = img.imgNo;
  }
  if (state.isInfo && ('pageFrameShown' in src || 'kind' in src || 'page' in src)) {
    state.pageFrameShown = resolvePageFrameShown(src, state.pageFrameShown);
  }
}

/** Update skip, alpha, fade, and font-slot fields from a patch object. */
function patchPresentationFields(state, patch) {
  if ('alpha' in patch && patch.alpha !== undefined) {
    state.alpha = normalizeAlpha01(patch.alpha);
  } else if ('alphaPct' in patch && patch.alphaPct !== undefined) {
    state.alpha = normalizeAlphaPct(patch.alphaPct);
  }
  if ('fadeStep' in patch) state.fadeStep = resolveFadeStep(patch.fadeStep);
  if ('fadeCounter' in patch) state.fadeCounter = resolveFadeCounter(patch.fadeCounter);
  if (patch.showSkip !== undefined) state.showSkip = Boolean(patch.showSkip);
  if (patch.skippable !== undefined) state.showSkip = Boolean(patch.skippable);
  if (patch.skipPressed !== undefined) {
    state.skipPressed = Boolean(patch.skipPressed);
    if (state.skipPressed) state.skipAppearPending = false;
  }
  if (patch.skipAppear !== undefined) {
    state.skipAppearPending = Boolean(patch.skipAppear) && !state.skipPressed && state.phase !== 'close';
  }
  if (patch.titleFontSlot !== undefined) state.titleFontSlot = normalizeFontSlot(patch.titleFontSlot);
  if (patch.bodyFontSlot !== undefined) state.bodyFontSlot = normalizeFontSlot(patch.bodyFontSlot);
}

/** Apply patch keys onto popup state; returns true if phase changed. */
function applyStatePatch(state, patch) {
  if (!patch || typeof patch !== 'object') return false;
  const prevPhase = state.phase;
  patchPhaseField(state, patch);
  patchContentFields(state, patch);
  patchPresentationFields(state, patch);
  const phaseChanged = state.phase !== prevPhase;
  if (phaseChanged && state.isInfo && patch.skipAppear === undefined) {
    state.skipAppearPending = state.phase === 'appear' && !state.skipPressed;
  }
  return phaseChanged;
}

/** Layout descriptor table for Form 28 vs Form 29. */
function layoutOf(isInfo) {
  if (isInfo) {
    return {
      formId: 29,
      band: F29_BAND_GROUP,
      badgePanel: F29_BADGE_PANEL_REG,
      badge: F29_BADGE_GROUP,
      frame: F29_FRAME_GROUP,
      iconReg: F29_ICON_REG,
      titleReg: F29_TITLE_REG,
      descReg: F29_DESC_REG,
      skip: F29_SKIP_GROUP,
      allTouchReg: F29_ALLTOUCH_REG,
      skipTouchReg: F29_SKIP_TOUCH_REG,
      dismissCloseReg: F29_BAND_GROUP.close,
      iconPanel: 'pnlImg',
      titlePanel: 'pnlFileNameTxt',
      descPanel: 'pnlFileDscTxt',
      titleFill: ORANGE_FILL,
      descFill: YELLOW_FILL,
    };
  }
  return {
    formId: 28,
    band: F28_BAND_GROUP,
    badgePanel: null,
    badge: F28_BADGE_GROUP,
    frame: F28_FRAME_GROUP,
    iconReg: F28_ICON_REG,
    titleReg: F28_TITLE_REG,
    descReg: F28_DESC_REG,
    skip: F28_SKIP_GROUP,
    allTouchReg: F28_ALLTOUCH_REG,
    skipTouchReg: F28_SKIP_TOUCH_REG,
    dismissCloseReg: F28_BADGE_GROUP.close,
    iconPanel: 'pnlItemImg',
    titlePanel: 'pnlItemNameTxt',
    descPanel: 'pnlItemDscTxt',
    titleFill: YELLOW_FILL,
    descFill: ORANGE_FILL,
  };
}

/** Resolve active skip sprite key for current state & form layout. */
function resolveSkipKey(state) {
  if (state.skipPressed) return 'pressed';
  if (state.phase === 'close') return 'close';
  if (state.skipAppearPending) return 'appear';
  return 'idle';
}

/** Apply native parent-panel clip width/height to Form 29 badge sprites. */
function applyBadgeClip(form, cfg) {
  if (cfg.badgePanel === null) return;
  const panel = form.controlByReg(cfg.badgePanel);
  if (!panel?.rect) return;
  const clip = [
    Math.trunc(panel.rect.x),
    Math.trunc(panel.rect.y),
    Math.trunc(panel.rect.w),
    Math.trunc(panel.rect.h),
  ];
  for (const reg of [cfg.badge.idle, cfg.badge.appear, cfg.badge.close]) {
    const ctrl = form.controlByReg(reg);
    if (ctrl) ctrl.clip = [...clip];
  }
}

/** Hydrate Form 28 or Form 29 sprite/panel visibility. */
function hydratePopup(form, state, cfg, restart, settledAppear) {
  hydrateGroup(form, cfg.band, state.phase, restart, settledAppear);
  if (cfg.badgePanel !== null) {
    setHidden(form.controlByReg(cfg.badgePanel), !state.pageFrameShown);
  }
  if (state.pageFrameShown) hydrateGroup(form, cfg.badge, state.phase, restart, settledAppear);
  else hideGroup(form, cfg.badge, restart);
  applyBadgeClip(form, cfg);
  hydrateGroup(form, cfg.frame, state.phase, restart, settledAppear);
  const showContent = state.phase === 'idle';
  setHidden(form.controlByReg(cfg.iconReg), !showContent);
  setHidden(form.controlByReg(cfg.titleReg), !showContent || state.title === '');
  setHidden(form.controlByReg(cfg.descReg), !showContent || state.desc === '');
  if (state.showSkip) hydrateGroup(form, cfg.skip, resolveSkipKey(state), restart);
  else hideGroup(form, cfg.skip, restart);
  applySkipClip(form, cfg.skip, cfg.skipTouchReg);
}

/** Wire pure icon & title/desc DRAW handlers on the popup content panels. */
function wireContentDraws(form, state, cfg) {
  form.setEventHandler(cfg.iconReg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) paintIconOp(arg, state, cfg.iconPanel);
    return false;
  });
  form.setEventHandler(cfg.titleReg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1 || state.title === '') return false;
    const r = arg?.sender?.rect ?? { x: 0, y: 0, w: 530, h: 55 };
    const font = resolvePopupFont(form, state.titleFontSlot);
    paintPopupTextOp(arg, {
      role: 'popup-title',
      panel: cfg.titlePanel,
      text: state.title,
      anchorBox: [r.x, r.y + Math.trunc(r.h / 2), r.w, font.height],
      font,
      fill: cfg.titleFill,
      alpha01: resolveEffectiveAlpha(state),
    });
    return false;
  });
  form.setEventHandler(cfg.descReg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1 || state.desc === '') return false;
    const r = arg?.sender?.rect ?? { x: 0, y: 0, w: 530, h: 55 };
    const font = resolvePopupFont(form, state.bodyFontSlot);
    paintPopupTextOp(arg, {
      role: 'popup-desc',
      panel: cfg.descPanel,
      text: state.desc,
      anchorBox: [r.x, r.y + Math.trunc(r.h / 2), r.w, font.height],
      font,
      fill: cfg.descFill,
      alpha01: resolveEffectiveAlpha(state),
    });
    return false;
  });
}

/** Wire pure SPRITE_END appear -> idle and close -> onDismiss handlers. */
function wireSpriteTransitions(form, state, cfg, settledAppear, onDismiss) {
  form.setEventHandler(cfg.band.appear, CFL_UI_EVENT.SPRITE_END, () => {
    settledAppear.add(cfg.band.appear);
    transitionAppearToIdle(form, cfg.band, () => {
      state.phase = 'idle';
      setHidden(form.controlByReg(cfg.iconReg), false);
      setHidden(form.controlByReg(cfg.titleReg), state.title === '');
      setHidden(form.controlByReg(cfg.descReg), state.desc === '');
    });
    return true;
  });
  for (const group of [cfg.badge, cfg.frame, cfg.skip]) {
    form.setEventHandler(group.appear, CFL_UI_EVENT.SPRITE_END, () => {
      settledAppear.add(group.appear);
      if (group === cfg.skip) state.skipAppearPending = false;
      transitionAppearToIdle(form, group, null);
      return true;
    });
  }
  form.setEventHandler(cfg.dismissCloseReg, CFL_UI_EVENT.SPRITE_END, () => {
    if (typeof onDismiss === 'function') onDismiss({ reason: 'sprite-end', formId: cfg.formId });
    return false;
  });
}

/** Wire release-inside AllTouch / TouchSkip KEYPRESS handlers. */
function wireDismissKeypress(form, reg, reason, formId, onDismiss) {
  form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
    if (!isReleaseIn(arg)) return false;
    if (typeof onDismiss === 'function') onDismiss({ reason, formId, regIndex: reg });
    return true;
  });
}

/** Snapshot popup state for `getState()`. */
function snapshotState(state) {
  return {
    phase: state.phase,
    title: state.title,
    desc: state.desc,
    imgSet: state.imgSet,
    imgNo: state.imgNo,
    pageFrameShown: state.pageFrameShown,
    alpha: state.alpha,
    fadeStep: state.fadeStep,
    fadeCounter: state.fadeCounter,
    effectiveAlpha: resolveEffectiveAlpha(state),
    showSkip: state.showSkip,
    skipPressed: state.skipPressed,
    titleFontSlot: state.titleFontSlot,
    bodyFontSlot: state.bodyFontSlot,
  };
}

/**
 * Create an Item/Info Popup adapter (Form 28 or Form 29) over a fresh `cfl-ui` form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_27.bin` or `1_28.bin`
 * @param {{ surface?: any, formId?: number, phase?: any, state?: any, appearing?: boolean, closing?: boolean, title?: string, name?: string, desc?: string, text?: string, info?: any, imgSet?: number | null, imgNo?: number | null, img?: { set?: number, frame?: number } | null, page?: number, kind?: any, pageFrameShown?: boolean, alpha?: number | null, alphaPct?: number | null, fadeStep?: number | null, fadeCounter?: number | null, showSkip?: boolean, skippable?: boolean, skipPressed?: boolean, skipAppear?: boolean, titleFontSlot?: number, bodyFontSlot?: number, onDismiss?: ((arg: any) => void) | null }} [opts]
 * @returns {{ form: any, setState: (patch: Record<string, any>) => any, getState: () => any }}
 */
export function createCflUiItemInfoPopupForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const isInfo = (form.formId ?? o.formId ?? 28) === 29;
  const cfg = layoutOf(isInfo);
  const state = buildInitialState(isInfo, o);
  /** @type {Set<number>} */
  const settledAppear = new Set();

  wireContentDraws(form, state, cfg);
  wireSpriteTransitions(form, state, cfg, settledAppear, o.onDismiss ?? null);
  wireDismissKeypress(form, cfg.allTouchReg, 'alltouch', cfg.formId, o.onDismiss ?? null);
  wireDismissKeypress(form, cfg.skipTouchReg, 'skip', cfg.formId, o.onDismiss ?? null);

  const baseResize = form.resize;
  form.resize = (/** @type {number} */ w, /** @type {number} */ h) => {
    const changed = baseResize(w, h);
    if (changed) {
      applyBadgeClip(form, cfg);
      applySkipClip(form, cfg.skip, cfg.skipTouchReg);
    }
    return changed;
  };

  hydratePopup(form, state, cfg, true, settledAppear);

  return {
    form,
    setState(patch) {
      const phaseChanged = applyStatePatch(state, patch);
      if (phaseChanged && state.phase === 'appear') settledAppear.clear();
      hydratePopup(form, state, cfg, phaseChanged, settledAppear);
      return snapshotState(state);
    },
    getState() {
      return snapshotState(state);
    },
  };
}
