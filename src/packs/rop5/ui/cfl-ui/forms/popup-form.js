// @ts-check
/** RoP5 `cfl-ui` hub adapter: Popups Form 8 (`1_7.bin`) / Form 59 (`1_58.bin`).
 *
 * A fresh `createCflUiForm` per call (non-singleton). Form 8 wiring is
 * `POPUP_WIRING` in `ui/screens.js` (OnConstruct 0x10208c): AllTouch 43,
 * LeftButton 44 (yes), RightButton 45 (no). Form 59 wiring is
 * `ROP5_SMALLPOPUP_WIRING` in `ui/gameover.js` (OnConstruct 0x105944):
 * CloseBtn 76, LeftBtn 77 (yes), RightBtn 78 (no), CenterBtn 79 (ok).
 * Keypress acts only on release-inside; notice mode dismisses on touch,
 * yesno/ok modes confirm or cancel. Draw is pure and single-emission:
 * the host reg (reg 0) stage-0 hook emits the canonical backdrop scrim
 * rect; native tree hydration shows the settled rest sprites (`SET_27`
 * band/emblem/buttons and type-1 `SET_918` intuition chrome on Form 8,
 * `SET_906` card/close/buttons on Form 59) so `drawCflUiForm` traverses
 * them in exact native z-order without duplicate emission; per-panel
 * stage-1 hooks emit body/button labels (Form 8 slot 0 via
 * `rop5FontSlot`, 38px on 960x640; Form 59 slot 1) using
 * `cflUiAnchoredBox` top-left boxes and inherited `arg.clip`
 * (plus optional `SET_1183` intuition count on Form 8 reg 32).
 * @module ui/rop5/cfl-ui/forms/popup-form
 */

import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from '../control.js';
import { createCflUiForm } from '../form.js';
import { centeredDigitX, intuitionDigitBox } from '../bitmap-numbers.js';
import {
  cflUiAlphaByte,
  cflUiAnchoredBox,
  cflUiBlendMode,
  cflUiClipRect,
} from '../index.js';
import { withCflUiCanvasClip } from '../draw-container.js';
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING } from '../../forms.js';
import { isRoP5SmallUi } from '../../dialogue.js';
import {
  ROP5_FONT_SLOTS,
  paintRop5TextBlock,
  rop5FontSlot,
  wrapRop5TextLines,
} from '../../../render/typography.js';

const HOST_REG = 0;
const FORM8_BAND_SPR_REG = 6;
const FORM8_BODY_REG = 9;
const FORM8_EMBLEM_REST_REG = 11;
const FORM8_EMBLEM_APPEAR_REG = 12;
const FORM8_LEFT_SPR_REG = 14;
const FORM8_LEFT_TXT_REG = 18;
const FORM8_RIGHT_SPR_REG = 19;
const FORM8_RIGHT_TXT_REG = 23;
const FORM8_INTU_PANEL_REG = 25;
const FORM8_INTU_ICON_REG = 29;
const FORM8_INTU_COUNT_REG = 32;
const FORM8_INTU_RING_APPEAR_REG = 34;
const FORM8_INTU_APPEAR = [FORM8_INTU_PANEL_REG + 1, FORM8_INTU_ICON_REG + 1, FORM8_INTU_RING_APPEAR_REG];
const FORM8_ALLTOUCH_REG = 43;
const FORM8_LEFT_REG = 44;
const FORM8_RIGHT_REG = 45;

const FORM59_CARD_SPR_REG = 1;
const FORM59_CLOSE_SPR_REG = 4;
const FORM59_LEFT_PANEL_REG = 8;
const FORM59_LEFT_SPR_REG = 9;
const FORM59_LEFT_TXT_REG = 13;
const FORM59_RIGHT_PANEL_REG = 14;
const FORM59_RIGHT_SPR_REG = 15;
const FORM59_RIGHT_TXT_REG = 19;
const FORM59_CENTER_PANEL_REG = 20;
const FORM59_CENTER_SPR_REG = 21;
const FORM59_CENTER_TXT_REG = 25;
const FORM59_BODY_REG = 26;
const FORM59_CLOSE_REG = 76;
const FORM59_LEFT_REG = 77;
const FORM59_RIGHT_REG = 78;
const FORM59_CENTER_REG = 79;

const BODY_FILL = '#ffffff';
const BODY_OUTLINE = '#501b1a';
const BODY_ORANGE_FILL = '#ff7800';
const BODY_ORANGE_OUTLINE = '#080908';
const LABEL_FILL = '#ffffff';
const YES_OUTLINE = '#b96e35';
const NO_OUTLINE = '#8a3929';
/** Native Form 59 (`1_58.bin`, `ingame_smallpopup_59`) card clip and slot-1 colors. */
const FORM59_CARD_CLIP = Object.freeze({ x: 251, y: 116, w: 457, h: 391 });
const FORM59_BODY_OUTLINE = '#000000';
const FORM59_YESNO_FILL = '#ffd598';
const FORM59_YESNO_OUTLINE = '#3d560e';
const FORM59_OK_FILL = '#98d5ff';
const FORM59_OK_OUTLINE = '#0e563d';
/** Native Form 8 `SET_1183` intuition panel (`common_popup_yesno_08`): full
 * 60px panel at 1..99, narrowed 38px overflow box at panelX+1 above 99. */
const INTU_SET_NO = 1183;
const INTU_BASE_IMG = 9;
const INTU_PLUS_IMG = 10;
const INTU_MAX_VAL = 99;
const INTU_PANEL_X = 885;
const INTU_PANEL_Y = 107;
const INTU_DIGIT_W = 20;
const INTU_DIGIT_ADVANCE = 18;
const INTU_DIGIT_H = 27;
const INTU_PLUS_RECT = Object.freeze([924, 107, 20, 27]);
/** Native popup scrim alpha byte (80% black, fixtures `*_08`/`*_59`). */
const SCRIM_ALPHA_01 = 204 / 255;

/** @param {any} arg @returns {boolean} true only for a release-inside touch. */
function isReleaseIn(arg) {
  return arg?.touchType === CFL_UI_TOUCH_TYPE.RELEASE_IN;
}

/** @param {any} value @returns {string} one of notice/yesno/ok (default ok). */
function normalizeMode(value) {
  const mode = value === null || value === undefined ? '' : String(value);
  return mode === 'notice' || mode === 'yesno' || mode === 'ok' ? mode : 'ok';
}

/** @param {any} value @returns {number | null} integer popup type or null. */
function normalizePopupType(value) {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

/** @param {any} value @returns {number | null} non-negative integer count or null. */
function normalizeIntuitionCount(value) {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return n > 0 ? Math.trunc(n) : 0;
}

/** @param {any} value @returns {string} plain text form. */
function textOf(value) {
  return value === null || value === undefined ? '' : String(value);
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

/** @param {any} form @returns {{ width: number, height: number }} live size. */
function viewSize(form) {
  const surf = form?.surface ?? { width: 960, height: 640 };
  return {
    width: Number.isFinite(surf.width) && surf.width > 0 ? surf.width : 960,
    height: Number.isFinite(surf.height) && surf.height > 0 ? surf.height : 640,
  };
}

/** Resolve effective Form 8 popupType (explicit, else 1 for yesno/intuition). */
function effectivePopupType(state) {
  if (state.popupType !== null) return state.popupType;
  if (state.mode === 'yesno') return 1;
  if (state.intuitionCount !== null && state.intuitionCount > 0) return 1;
  return 0;
}

/** Trim leading empty wrapped lines so leading `\n` body text matches native oracle. */
function normalizeWrappedLines(lines) {
  let start = 0;
  while (start < lines.length - 1 && lines[start] === '') start += 1;
  return start > 0 ? lines.slice(start) : [...lines];
}

/**
 * Paint one text spec and emit its structured op (pure draw hook body).
 * @param {any} arg DRAW payload @param {any} spec text spec
 */
function paintTextSpec(arg, spec) {
  const font = spec.font;
  const valign = spec.valign ?? 'top';
  const topLeft = cflUiAnchoredBox(spec.box, spec.align, valign);
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  const wrappedLines = normalizeWrappedLines(
    wrapRop5TextLines(arg?.ctx, spec.text, topLeft[2], font),
  );
  if (arg?.ctx && typeof arg.ctx.fillText === 'function') {
    // Use inherited panel clip, not anchor-box clip: the 50px Form 8 anchor
    // would crop wrapped text that fits within the taller native panel.
    withCflUiCanvasClip(arg.ctx, clip, () => {
      paintRop5TextBlock(arg.ctx, {
        text: spec.text, font, x: topLeft[0], y: topLeft[1], w: topLeft[2], h: topLeft[3],
        fill: spec.fill, outline: spec.outline, align: spec.align, valign, wrap: true, clip: false,
      });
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
    rect: { x: topLeft[0], y: topLeft[1], w: topLeft[2], h: topLeft[3] },
    x: topLeft[0], y: topLeft[1], w: topLeft[2], h: topLeft[3],
    anchorX: spec.box[0],
    align: spec.align,
    fontSlot: font.id,
    fontSize: font.size,
    lineHeight: font.height,
    baselineOffset: font.baselineOffset,
    color: spec.fill,
    fill: spec.fill,
    outlineColor: spec.outline,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip,
    wrappedLines,
  });
}

/** @param {any} ctrl reset a sprite control to cut 0 and ensure its playing bit. */
function startControlFromCut0(ctrl) {
  if (!ctrl) return;
  if (typeof ctrl.setSprite === 'function') ctrl.setSprite(ctrl.spriteSetId, ctrl.spriteIndex, 0);
  else if (ctrl.anim) {
    ctrl.anim.cutIdx = 0;
    ctrl.anim.tick = 0;
    ctrl.anim.endFlag = 0;
  }
  if (typeof ctrl.startWithRepeatMode === 'function') {
    ctrl.startWithRepeatMode(ctrl.repeatMode ?? 0);
    return;
  }
  const idWord = Number.isFinite(ctrl.idWord) ? Math.trunc(ctrl.idWord) : 0;
  ctrl.idWord = (idWord | ROP5_ID_PLAYING) >>> 0;
}

/** @param {any} state @param {any} font @param {string} text body spec. */
function bodySpec(state, font, text) {
  const small = state.small;
  const orange = !small && effectivePopupType(state) !== 0;
  let outline = BODY_OUTLINE;
  if (small) outline = FORM59_BODY_OUTLINE;
  else if (orange) outline = BODY_ORANGE_OUTLINE;
  // Form 59 (`ingame_smallpopup_59`, align 18 HCENTRE|VCENTRE): body center
  // [479,268] with clip [315,161,328,214]; anchored-box conversion restores it.
  return {
    slot: 'body', role: 'body', panel: small ? 'NoticeText' : 'MediumTxt_B',
    text,
    box: small ? [479, 268, 328, 214] : [481, 322, 800, 50],
    align: 'center',
    valign: 'middle',
    font,
    fill: orange ? BODY_ORANGE_FILL : BODY_FILL,
    outline,
  };
}

/** @param {boolean} small @param {any} font @param {string} text yes spec. */
function yesSpec(small, font, text) {
  return {
    slot: 'confirm', role: 'yes', panel: small ? 'pnlLeftBtn_Text' : 'LeftButtonTxt',
    text,
    box: small ? [377, 430, 113, 40] : [324, 442, 190, 50],
    align: 'center',
    valign: 'middle',
    font,
    fill: small ? FORM59_YESNO_FILL : LABEL_FILL,
    outline: small ? FORM59_YESNO_OUTLINE : YES_OUTLINE,
  };
}

/** @param {boolean} small @param {any} font @param {string} text no spec. */
function noSpec(small, font, text) {
  return {
    slot: 'cancel', role: 'no', panel: small ? 'pnlRightBtn_Text' : 'RightButtonTxt',
    text,
    box: small ? [579, 430, 113, 40] : [664, 442, 190, 50],
    align: 'center',
    valign: 'middle',
    font,
    fill: small ? FORM59_YESNO_FILL : LABEL_FILL,
    outline: small ? FORM59_YESNO_OUTLINE : NO_OUTLINE,
  };
}

/** @param {boolean} small @param {any} font @param {string} text ok spec. */
function okSpec(small, font, text) {
  return {
    slot: 'confirm', role: 'ok', panel: small ? 'pnlCenterBtn_Text' : 'LeftButtonTxt',
    text,
    box: small ? [476, 430, 113, 40] : [324, 442, 190, 50],
    align: 'center',
    valign: 'middle',
    font,
    fill: small ? FORM59_OK_FILL : LABEL_FILL,
    outline: small ? FORM59_OK_OUTLINE : YES_OUTLINE,
  };
}

/** Resolve one text spec by slot name for the current state and surface. */
function textSpecForSlot(state, surface, slot) {
  const font = state.small
    ? ROP5_FONT_SLOTS.slot1
    : rop5FontSlot(0, isRoP5SmallUi(surface.width, surface.height));
  if (slot === 'body') return state.bodyText !== '' ? bodySpec(state, font, state.bodyText) : null;
  if (slot === 'yes') return state.mode === 'yesno' && state.yesLabel !== '' ? yesSpec(state.small, font, state.yesLabel) : null;
  if (slot === 'no') return state.mode === 'yesno' && state.noLabel !== '' ? noSpec(state.small, font, state.noLabel) : null;
  if (slot === 'ok') return state.mode === 'ok' && state.yesLabel !== '' ? okSpec(state.small, font, state.yesLabel) : null;
  if (slot === 'left') {
    if (state.mode === 'yesno' && state.yesLabel !== '') return yesSpec(state.small, font, state.yesLabel);
    if (state.mode === 'ok' && state.yesLabel !== '') return okSpec(state.small, font, state.yesLabel);
  }
  return null;
}

/** Resolve an image drawable from the optional asset adapter. */
function resolveImageDrawable(assets, setNo, imgNo) {
  if (!assets || typeof assets.imageAt !== 'function') return null;
  try {
    const raw = assets.imageAt(setNo, imgNo);
    return raw?.drawable ?? raw ?? null;
  } catch {
    return null;
  }
}

/** Paint optional Form 8 `SET_1183` intuition count digits/plus to ctx. */
function paintIntuitionDrawables(arg, count, clamped) {
  const ctx2d = arg?.ctx;
  if (!ctx2d || typeof ctx2d.drawImage !== 'function' || !arg?.assets) return;
  if (count > INTU_MAX_VAL) {
    const plus = resolveImageDrawable(arg.assets, INTU_SET_NO, INTU_PLUS_IMG);
    if (plus) ctx2d.drawImage(plus, INTU_PLUS_RECT[0], INTU_PLUS_RECT[1], INTU_PLUS_RECT[2], INTU_PLUS_RECT[3]);
  }
  const strip = resolveImageDrawable(arg.assets, INTU_SET_NO, INTU_BASE_IMG);
  if (!strip) return;
  const text = String(clamped);
  const box = intuitionDigitBox(INTU_PANEL_X, INTU_PANEL_Y, count);
  const startX = centeredDigitX(box[0], box[2], text.length, INTU_DIGIT_ADVANCE);
  for (let i = 0; i < text.length; i += 1) {
    const digit = text.charCodeAt(i) - 0x30;
    if (digit < 0 || digit > 9) continue;
    ctx2d.drawImage(
      strip, digit * INTU_DIGIT_W, 0, INTU_DIGIT_W, INTU_DIGIT_H,
      startX + i * INTU_DIGIT_ADVANCE, box[1], INTU_DIGIT_W, INTU_DIGIT_H,
    );
  }
}

/**
 * Emit optional Form 8 intuition count ops (`SET_1183:10` plus glyph when
 * `count > 99`, then `SET_1183` clamped number op on reg 32).
 * @param {any} arg DRAW payload @param {any} state popup state
 */
function emitIntuitionCount(arg, state) {
  const count = state.intuitionCount;
  if (count === null || count <= 0) return;
  const clamped = Math.min(INTU_MAX_VAL, count);
  paintIntuitionDrawables(arg, count, clamped);
  if (typeof arg?.traceSink !== 'function') return;
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  const formId = arg?.form?.formId ?? null;
  if (count > INTU_MAX_VAL) {
    arg.traceSink({
      kind: 'image',
      formId,
      role: 'intuition-plus',
      panel: 'IntuNum',
      setNo: INTU_SET_NO,
      imgNo: INTU_PLUS_IMG,
      x: INTU_PLUS_RECT[0], y: INTU_PLUS_RECT[1], w: INTU_PLUS_RECT[2], h: INTU_PLUS_RECT[3],
      srcRect: [0, 0, INTU_PLUS_RECT[2], INTU_PLUS_RECT[3]],
      alpha: cflUiAlphaByte(1),
      blend: cflUiBlendMode(null),
      flip: false,
      align: 9,
      clip: [...clip],
    });
  }
  const digitBox = intuitionDigitBox(INTU_PANEL_X, INTU_PANEL_Y, count);
  const displayText = count > INTU_MAX_VAL ? '99+' : String(clamped);
  arg.traceSink({
    kind: 'number',
    formId,
    role: 'intuition-count',
    panel: 'IntuNum',
    box: [...digitBox],
    rect: { x: digitBox[0], y: digitBox[1], w: digitBox[2], h: digitBox[3] },
    x: digitBox[0], y: digitBox[1], w: digitBox[2], h: digitBox[3],
    value: clamped,
    maxVal: INTU_MAX_VAL,
    displayText,
    text: displayText,
    setNo: INTU_SET_NO,
    baseImg: INTU_BASE_IMG,
    digits: 1,
    align: 2,
    leadingZero: true,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip: [...clip],
  });
}

/**
 * Paint + emit the canonical backdrop scrim rect (full view, alpha 204,
 * `source-over`) exactly once per draw.
 * @param {any} arg DRAW payload @param {any} form owner form (view size)
 */
function emitPopupScrim(arg, form) {
  const view = viewSize(form);
  const box = [0, 0, Math.trunc(view.width), Math.trunc(view.height)];
  const ctx2d = arg?.ctx;
  if (ctx2d && typeof ctx2d.fillRect === 'function') {
    const canSave = typeof ctx2d.save === 'function' && typeof ctx2d.restore === 'function';
    const prevAlpha = ctx2d.globalAlpha;
    if (canSave) ctx2d.save();
    try {
      ctx2d.globalAlpha = SCRIM_ALPHA_01;
      ctx2d.fillStyle = '#000000';
      ctx2d.fillRect(box[0], box[1], box[2], box[3]);
    } finally {
      ctx2d.globalAlpha = prevAlpha === undefined ? 1 : prevAlpha;
      if (canSave) ctx2d.restore();
    }
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'rect',
    formId: arg?.form?.formId ?? null,
    role: 'scrim',
    panel: 'ScrimFill',
    box: [...box],
    color: '#000000',
    alpha: cflUiAlphaByte(SCRIM_ALPHA_01),
    blend: cflUiBlendMode(null),
    flip: false,
    clip: [...box],
  });
}

/** Hydrate native Form 8 / Form 59 control visibility for the current mode/type. */
function syncPopupVisibility(form, state) {
  if (state.small) {
    const yesNo = state.mode === 'yesno';
    const isOk = state.mode === 'ok';
    const cardCtrl = form.controlByReg(FORM59_CARD_SPR_REG);
    if (cardCtrl) cardCtrl.clip = { ...FORM59_CARD_CLIP };
    setHidden(cardCtrl, false);
    setHidden(form.controlByReg(FORM59_CLOSE_SPR_REG), false);
    for (const reg of [FORM59_LEFT_PANEL_REG, FORM59_LEFT_SPR_REG, FORM59_LEFT_TXT_REG]) {
      setHidden(form.controlByReg(reg), !yesNo);
    }
    for (const reg of [FORM59_RIGHT_PANEL_REG, FORM59_RIGHT_SPR_REG, FORM59_RIGHT_TXT_REG]) {
      setHidden(form.controlByReg(reg), !yesNo);
    }
    for (const reg of [FORM59_CENTER_PANEL_REG, FORM59_CENTER_SPR_REG, FORM59_CENTER_TXT_REG]) {
      setHidden(form.controlByReg(reg), !isOk);
    }
    setHidden(form.controlByReg(FORM59_BODY_REG), false);
    return;
  }
  const showLeft = state.mode === 'yesno' || state.mode === 'ok';
  const showRight = state.mode === 'yesno';
  setHidden(form.controlByReg(FORM8_ALLTOUCH_REG), state.mode !== 'notice');
  setHidden(form.controlByReg(FORM8_LEFT_REG), !showLeft);
  setHidden(form.controlByReg(FORM8_RIGHT_REG), !showRight);
  const showIntuChrome = effectivePopupType(state) === 1 && state.intuitionCount !== 0;
  const showIntuCount = showIntuChrome && state.intuitionCount !== null && state.intuitionCount > 0;
  const playEmblemAppear = state.playAppear && !state.emblemAppearDone;
  setHidden(form.controlByReg(FORM8_BAND_SPR_REG), playEmblemAppear);
  setHidden(form.controlByReg(FORM8_BAND_SPR_REG + 1), !playEmblemAppear);
  setHidden(form.controlByReg(FORM8_BODY_REG), playEmblemAppear);
  setHidden(form.controlByReg(FORM8_EMBLEM_REST_REG), playEmblemAppear);
  setHidden(form.controlByReg(FORM8_EMBLEM_APPEAR_REG), !playEmblemAppear);
  for (const [reg, caption, visible] of [
    [FORM8_LEFT_SPR_REG, FORM8_LEFT_TXT_REG, showLeft],
    [FORM8_RIGHT_SPR_REG, FORM8_RIGHT_TXT_REG, showRight],
  ]) {
    setHidden(form.controlByReg(reg), !visible || playEmblemAppear);
    setHidden(form.controlByReg(Number(reg) + 1), !visible || !playEmblemAppear);
    setHidden(form.controlByReg(caption), !visible || playEmblemAppear);
  }
  for (const reg of FORM8_INTU_APPEAR) setHidden(form.controlByReg(reg), !showIntuChrome || !playEmblemAppear);
  setHidden(form.controlByReg(FORM8_INTU_PANEL_REG), !showIntuChrome || playEmblemAppear);
  setHidden(form.controlByReg(FORM8_INTU_ICON_REG), !showIntuChrome || playEmblemAppear);
  setHidden(form.controlByReg(FORM8_INTU_COUNT_REG), !showIntuCount || playEmblemAppear);
}

/** Route one release-inside press by kind and mode to the host callbacks. */
function routePopupPress(kind, mode, opts) {
  if (mode === 'notice') {
    if (typeof opts.onDismiss === 'function') opts.onDismiss({ reason: 'touch' });
  } else if (kind === 'confirm' && typeof opts.onConfirm === 'function') {
    opts.onConfirm();
  } else if (kind === 'cancel' && typeof opts.onCancel === 'function') {
    opts.onCancel();
  }
}

/** @param {any} form @param {number} reg @param {(arg: any) => void} action */
function wireKeypress(form, reg, action) {
  form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
    if (!isReleaseIn(arg)) return false;
    action(arg);
    return true;
  });
}

/** @param {any} form @param {number} reg @param {any} state @param {string} slot */
function wireTextPanel(form, reg, state, slot) {
  form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    const spec = textSpecForSlot(state, viewSize(form), slot);
    if (spec) paintTextSpec(arg, spec);
    return false;
  });
}

/**
 * Report sprite-end dismiss on every reg without taking over the
 * control's repeat disposition (returning false keeps the engine rule).
 * @param {any} form @param {any} callback
 */
function wireSpriteEnd(form, callback, state) {
  const regs = Array.isArray(form.regOrder) ? form.regOrder : [];
  regs.forEach((/** @type {any} */ _ctrl, index) => {
    form.setEventHandler(index, CFL_UI_EVENT.SPRITE_END, () => {
      if (typeof callback === 'function') callback({ reason: 'sprite-end' });
      return false;
    });
  });
  if (state.small || !state.playAppear) return;
  form.setEventHandler(FORM8_EMBLEM_APPEAR_REG, CFL_UI_EVENT.SPRITE_END, () => {
    if (state.emblemAppearDone) return false;
    state.emblemAppearDone = true;
    syncPopupVisibility(form, state);
    const appearCtrl = form.controlByReg(FORM8_EMBLEM_APPEAR_REG);
    const restCtrl = form.controlByReg(FORM8_EMBLEM_REST_REG);
    setHidden(appearCtrl, true);
    setHidden(restCtrl, false);
    startControlFromCut0(restCtrl);
    return true;
  });
}

/** Wire scrim on host reg (stage 0) and per-panel DRAW hooks in native tree order. */
function wirePopupDraw(form, state) {
  form.setEventHandler(HOST_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 0) emitPopupScrim(arg, form);
    return false;
  });
  if (state.small) {
    wireTextPanel(form, FORM59_LEFT_TXT_REG, state, 'yes');
    wireTextPanel(form, FORM59_RIGHT_TXT_REG, state, 'no');
    wireTextPanel(form, FORM59_CENTER_TXT_REG, state, 'ok');
    wireTextPanel(form, FORM59_BODY_REG, state, 'body');
    return;
  }
  wireTextPanel(form, FORM8_BODY_REG, state, 'body');
  wireTextPanel(form, FORM8_LEFT_TXT_REG, state, 'left');
  wireTextPanel(form, FORM8_RIGHT_TXT_REG, state, 'no');
  form.setEventHandler(FORM8_INTU_COUNT_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) emitIntuitionCount(arg, state);
    return false;
  });
}

/**
 * Create a Popup hub adapter (Form 8 or 59) over a fresh cfl-ui form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_7.bin`/`1_58.bin`
 * @param {{ surface?: any, formId?: number, bodyText?: string, mode?: string, popupType?: number | null, intuitionCount?: number | null, playAppear?: boolean, yesLabel?: string, noLabel?: string, onConfirm?: (() => void) | null, onCancel?: (() => void) | null, onDismiss?: ((arg: any) => void) | null }} [opts]
 * @returns {{ form: any, setBody: (text: string) => void, getBody: () => string, getMode: () => string, setMode: (next: string) => void, getIntuitionCount: () => number | null, setIntuitionCount: (n: number | null) => void }}
 */
export function createCflUiPopupForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const small = (form.formId ?? o.formId ?? 8) === 59;
  const state = {
    small,
    playAppear: o.playAppear === true,
    emblemAppearDone: false,
    bodyText: textOf(o.bodyText ?? ''),
    mode: normalizeMode(o.mode ?? 'ok'),
    popupType: normalizePopupType(o.popupType),
    intuitionCount: normalizeIntuitionCount(o.intuitionCount),
    yesLabel: textOf(o.yesLabel ?? '예'),
    noLabel: textOf(o.noLabel ?? '아니오'),
  };
  const press = (/** @type {string} */ kind) => routePopupPress(kind, state.mode, o);

  if (small) {
    wireKeypress(form, FORM59_CLOSE_REG, () => press('cancel'));
    wireKeypress(form, FORM59_LEFT_REG, () => press('confirm'));
    wireKeypress(form, FORM59_RIGHT_REG, () => press('cancel'));
    wireKeypress(form, FORM59_CENTER_REG, () => press('confirm'));
  } else {
    wireKeypress(form, FORM8_ALLTOUCH_REG, () => press('touch'));
    wireKeypress(form, FORM8_LEFT_REG, () => press('confirm'));
    wireKeypress(form, FORM8_RIGHT_REG, () => press('cancel'));
  }
  if (state.playAppear && !state.small) {
    const appear = [FORM8_BAND_SPR_REG + 1, FORM8_LEFT_SPR_REG + 1, FORM8_RIGHT_SPR_REG + 1];
    for (const reg of [...appear, ...FORM8_INTU_APPEAR]) {
      const ctrl = form.controlByReg(reg);
      if (ctrl?.parent?.rect) ctrl.clip = { ...ctrl.parent.rect };
      startControlFromCut0(ctrl);
    }
  }
  wirePopupDraw(form, state);
  wireSpriteEnd(form, o.onDismiss ?? null, state);
  syncPopupVisibility(form, state);

  return {
    form,
    setBody(text) {
      state.bodyText = textOf(text);
    },
    getBody() {
      return state.bodyText;
    },
    getMode() {
      return state.mode;
    },
    setMode(next) {
      state.mode = normalizeMode(next);
      syncPopupVisibility(form, state);
    },
    getIntuitionCount() {
      return state.intuitionCount;
    },
    setIntuitionCount(n) {
      state.intuitionCount = normalizeIntuitionCount(n);
      syncPopupVisibility(form, state);
    },
  };
}
