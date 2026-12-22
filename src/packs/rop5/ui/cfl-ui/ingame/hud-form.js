// @ts-check
/** RoP5 `cfl-ui` InGame adapter: HUD Form 1 (`1_0.bin`, `cFormInGame`).
 *
 * A fresh `createCflUiForm` per call (non-singleton). Hydrates Form 1
 * (`OnConstruct 0x14be44`) rest, pressed, and appear-leg sprite groups
 * for Pass/Item (`SET_3`), MenuBut (`SET_231`), BackButton (`SET_6`, art
 * shifted by `SetBackButtonPosition 0x14aedc` = `-160` with matching web hit
 * target on reg 87), ObserveButton (`SET_919` normal `0..3` and
 * activated `4..7` plus `SET_1184:3` observe counter), TalkButton (`SET_8`),
 * optional equipped item icon + pass-character portrait/name slots, and the
 * `SET_30` / `SET_32:1` unread badge (`0x18b8f0`).
 * Appear legs play once and hand off to their idle partners via pure
 * `SPRITE_END` events with zero hardcoded `cutIdx` overrides. Draw hooks
 * are strictly pure and emit canonical `rop5-draw-trace-v1` ops.
 * @module ui/rop5/cfl-ui/ingame/hud-form
 */

import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from '../control.js';
import { createCflUiForm } from '../form.js';
import { centeredDigitX } from '../bitmap-numbers.js';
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

const HUD_FORM_ID = 1;
const HUD_BACK_SHIFT_X = -160;
const BACK_PANEL_REG = 57;
const BADGE_DIGIT_SET = 32;
const BADGE_DIGIT_IMG = 1;
const BADGE_DIGIT_W = 11;
const BADGE_DIGIT_H = 16;
const BADGE_DIGIT_ADVANCE = 9;
const OBSERVE_DIGIT_SET = 1184;
const OBSERVE_DIGIT_IMG = 3;
const OBSERVE_PLUS_IMG = 24;
const BADGE_REGS = Object.freeze({ d1: 55, d2: 54, d3: 56 });
const BADGE_TIER_KEYS = Object.freeze(['d1', 'd2', 'd3']);
const OBSERVE_COUNT_REGS = Object.freeze({ single: 70, double: 71 });
const ITEM_FRAME_REGS = Object.freeze({
  bigSlot: 1,
  smallSlot: 6,
  bigEquipped: 11,
  smallEquipped: 16,
  bigBox: 20,
  smallBox: 21,
});
const PASS_CHAR_REGS = Object.freeze({
  bigFrames: Object.freeze([33, 35]),
  smallFrames: Object.freeze([38, 40]),
  facePanel: 42,
  namePanel: 43,
  toggleOff: 83,
  toggleOn: 84,
});
const OBSERVE_ACTIVE_SPEC = Object.freeze({
  visKey: 'observeVisible',
  callbackKey: 'onObserve',
  rest: 66,
  appear: 67,
  pressed: 69,
  hide: Object.freeze([62, 63, 64, 65, 68]),
  touchReg: 89,
  hideTouchReg: 88,
});

const HUD_GROUPS = Object.freeze({
  itemBut: Object.freeze({
    visKey: 'itemVisible',
    callbackKey: 'onItem',
    rest: 44,
    appear: 45,
    pressed: 48,
    hide: Object.freeze([46, 47]),
    touchReg: 85,
  }),
  menuBut: Object.freeze({
    visKey: 'menuVisible',
    callbackKey: 'onMenu',
    rest: 49,
    appear: 50,
    pressed: 53,
    hide: Object.freeze([51, 52]),
    touchReg: 86,
  }),
  backBtn: Object.freeze({
    visKey: 'backVisible',
    callbackKey: 'onBack',
    rest: 58,
    appear: 59,
    pressed: 61,
    hide: Object.freeze([60]),
    touchReg: 87,
  }),
  observeBtn: Object.freeze({
    visKey: 'observeVisible',
    callbackKey: 'onObserve',
    rest: 62,
    appear: 63,
    pressed: 65,
    hide: Object.freeze([64, 66, 67, 68, 69]),
    touchReg: 88,
    hideTouchReg: 89,
  }),
  talkBtn: Object.freeze({
    visKey: 'talkVisible',
    callbackKey: 'onTalk',
    rest: 72,
    appear: 73,
    pressed: 75,
    hide: Object.freeze([74]),
    touchReg: 90,
  }),
});

const HUD_GROUP_KEYS = Object.freeze(Object.keys(HUD_GROUPS));

const PRESSED_PANEL_ALIASES = Object.freeze(Object.assign(Object.create(null), {
  menubut: 'menuBut',
  _pnlmenubut: 'menuBut',
  menu: 'menuBut',
  itembut: 'itemBut',
  _pnlitembut: 'itemBut',
  passbut: 'itemBut',
  passpanel: 'itemBut',
  item: 'itemBut',
  backbtn: 'backBtn',
  backbutton: 'backBtn',
  _pnlbackbut: 'backBtn',
  back: 'backBtn',
  talkbtn: 'talkBtn',
  _pnltalkbut: 'talkBtn',
  talk: 'talkBtn',
  observebtn: 'observeBtn',
  _pnltouch_observebtn: 'observeBtn',
  observe: 'observeBtn',
}));

const VIS_KEYS = Object.freeze([
  'hudVisible',
  'menuVisible',
  'itemVisible',
  'backVisible',
  'talkVisible',
  'observeVisible',
  'observeActive',
  'tutorialActive',
  'itemActive',
  'passToggleVisible',
  'passOpen',
]);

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

/** @param {any} ctrl @returns {boolean} whether the control is currently hidden. */
function isHidden(ctrl) {
  if (!ctrl) return true;
  if (typeof ctrl.isHidden === 'function') return ctrl.isHidden();
  return (ctrl.idWord & ROP5_ID_HIDDEN) !== 0;
}

/** @param {any} ctrl ensure a sprite control starts playing from cut 0. */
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

/** Show/hide a control; restart sprite playback only on hidden -> visible. */
function showControl(ctrl, visible) {
  if (!ctrl) return;
  const wasHidden = isHidden(ctrl);
  setHidden(ctrl, !visible);
  if (visible && wasHidden && ctrl.kind === 3) ensurePlaying(ctrl);
}

/** @param {any} value @returns {number} non-negative integer unread count. */
function normalizeCount(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
}

/** @param {any} value @returns {number | null} non-negative int or null. */
function normalizeOptionalCount(value) {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : null;
}

/** @param {any} value @returns {{ imgSet: number, imgNo: number, itemIdx: number } | null} */
function normalizeEquippedItem(value) {
  if (!value || typeof value !== 'object') return null;
  const imgSet = Number(value.imgSet);
  if (!Number.isInteger(imgSet) || imgSet < 0) return null;
  const imgNo = Number.isInteger(value.imgNo) && value.imgNo >= 0 ? value.imgNo : 0;
  const itemIdx = Number.isInteger(value.itemIdx) ? value.itemIdx : -1;
  return { imgSet, imgNo, itemIdx };
}

/** @param {any} panel @returns {string | null} canonical pressed panel key. */
function normalizePressedPanel(panel) {
  if (typeof panel !== 'string') return null;
  const key = panel.trim().toLowerCase();
  if (key === '') return null;
  return PRESSED_PANEL_ALIASES[key] ?? null;
}

/** @param {any} parsedForm @param {any} opts @returns {number} resolved Form 1 id. */
function normalizeFormId(parsedForm, opts) {
  if (Number.isInteger(opts?.formId)) return opts.formId;
  if (Number.isInteger(parsedForm?.formId)) return parsedForm.formId;
  if (Number.isInteger(parsedForm?.formIndex)) return parsedForm.formIndex + 1;
  return HUD_FORM_ID;
}

/** @param {any} state @param {any} form @returns {boolean} active small-UI flag. */
function isSmallLayout(state, form) {
  if (typeof state.smallUi === 'boolean') return state.smallUi;
  const surf = form?.surface ?? { width: 960, height: 640 };
  const w = Number.isFinite(surf.width) && surf.width > 0 ? Math.trunc(surf.width) : 960;
  const h = Number.isFinite(surf.height) && surf.height > 0 ? Math.trunc(surf.height) : 640;
  return isRoP5SmallUi(w, h);
}

/** @param {number} count @returns {'d1' | 'd2' | 'd3' | null} active badge width tier. */
function badgeTierForCount(count) {
  if (count <= 0) return null;
  if (count <= 9) return 'd1';
  if (count <= 99) return 'd2';
  return 'd3';
}

/** @param {any} form @returns {number[]} surface clip tuple `[0, 0, w, h]`. */
function viewClipOf(form) {
  return cflUiClipRect(null, form);
}

/**
 * Apply `SetBackButtonPosition 0x14aedc` horizontal offset (`-160`) to the
 * BackButton art container (reg 57) and its sprite children (regs 58..61).
 * On the web, move touch reg 87 with the visible arrow as in roP5HudLayout.
 * @param {any} form
 */
function applyBackShift(form) {
  const target = form.controlByReg(HUD_GROUPS.backBtn.touchReg);
  if (target?.rect) target.rect.x += HUD_BACK_SHIFT_X;
  const panel = form.controlByReg(BACK_PANEL_REG);
  if (!panel?.rect) return;
  panel.rect.x += HUD_BACK_SHIFT_X;
  for (const child of panel.children ?? []) {
    if (child?.rect) child.rect.x += HUD_BACK_SHIFT_X;
  }
}

/** Inherit parent panel clip intersected with surface onto HUD sprite leaves. */
function syncSpriteClips(form) {
  const surfaceClip = viewClipOf(form);
  for (const key of HUD_GROUP_KEYS) {
    const spec = HUD_GROUPS[/** @type {keyof typeof HUD_GROUPS} */ (key)];
    const regs = [spec.rest, spec.appear, spec.pressed, ...spec.hide];
    for (const reg of regs) {
      const ctrl = form.controlByReg(reg);
      if (!ctrl || ctrl.kind !== 3 || !ctrl.parent?.rect) continue;
      ctrl.clip = cflUiIntersectClip(ctrl.parent.rect, surfaceClip);
    }
  }
}

/** @param {any} arg @returns {boolean} true only for a release-inside touch. */
function isReleaseIn(arg) {
  return arg?.touchType === CFL_UI_TOUCH_TYPE.RELEASE_IN;
}

/** @param {any} result @returns {{ drawable: any, w: number, h: number } | null} */
function normalizeImageEntry(result) {
  if (!result) return null;
  const drawable = typeof result === 'object' && 'drawable' in result ? result.drawable : result;
  if (!drawable) return null;
  const w = result?.w ?? drawable?.width ?? drawable?.w;
  const h = result?.h ?? drawable?.height ?? drawable?.h;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  return { drawable, w: Math.trunc(w), h: Math.trunc(h) };
}

/** Resolve an image drawable + dimensions from common asset adapters. */
function resolveImageEntry(assets, setNo, imgNo) {
  if (!assets || typeof assets !== 'object') return null;
  if (typeof assets.imageAt === 'function') {
    const entry = normalizeImageEntry(assets.imageAt(setNo, imgNo));
    if (entry) return entry;
  }
  if (typeof assets.image === 'function') {
    const entry = normalizeImageEntry(assets.image(setNo, imgNo));
    if (entry) return entry;
  }
  return null;
}

/** Paint a centered unsigned integer from a 10-glyph horizontal digit strip. */
function paintStripDigits(ctx, entry, value, panelBox, plusEntry) {
  if (!ctx || typeof ctx.drawImage !== 'function' || !entry) return;
  const glyphW = Math.max(1, Math.round(entry.w / 10));
  const glyphH = panelBox[3] > 0 ? panelBox[3] : entry.h;
  const digits = String(value);
  const plusW = plusEntry ? plusEntry.w : 0;
  const totalW = digits.length * glyphW + plusW;
  const startX = panelBox[0] + Math.round((panelBox[2] - totalW) / 2);
  for (let i = 0; i < digits.length; i += 1) {
    const digit = digits.charCodeAt(i) - 48;
    if (digit < 0 || digit > 9) continue;
    ctx.drawImage(
      entry.drawable, digit * glyphW, 0, glyphW, entry.h,
      startX + i * glyphW, panelBox[1], glyphW, glyphH,
    );
  }
  if (plusEntry) {
    ctx.drawImage(
      plusEntry.drawable, 0, 0, plusEntry.w, plusEntry.h,
      startX + digits.length * glyphW, panelBox[1], plusEntry.w, glyphH,
    );
  }
}

/** Paint `SET_32:1` badge digits as native 11x16 glyphs at a 9px advance, centred in the panel. */
function paintBadgeDigits(ctx, entry, value, panelBox) {
  if (!ctx || typeof ctx.drawImage !== 'function' || !entry || !(entry.w > 0) || !(entry.h > 0)) return;
  const srcW = Math.max(1, Math.round(entry.w / 10));
  const digits = String(value);
  const startX = centeredDigitX(panelBox[0], panelBox[2], digits.length, BADGE_DIGIT_ADVANCE);
  for (let i = 0; i < digits.length; i += 1) {
    const digit = digits.charCodeAt(i) - 48;
    if (digit < 0 || digit > 9) continue;
    ctx.drawImage(
      entry.drawable, digit * srcW, 0, srcW, entry.h,
      startX + i * BADGE_DIGIT_ADVANCE, panelBox[1], BADGE_DIGIT_W, BADGE_DIGIT_H,
    );
  }
}

/** Paint + emit the Form 1 `SET_32:1` unread badge numeral on its active panel. */
function emitBadgeNumberOp(arg, count) {
  const value = normalizeCount(count);
  if (value <= 0) return;
  const r = arg?.sender?.rect ?? { x: 0, y: 0, w: 0, h: 0 };
  const box = cflUiAnchoredBox([r.x, r.y, r.w, r.h], 'left', 'top');
  const entry = resolveImageEntry(arg?.assets, BADGE_DIGIT_SET, BADGE_DIGIT_IMG);
  paintBadgeDigits(arg?.ctx, entry, value, box);
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'number',
    formId: arg?.form?.formId ?? HUD_FORM_ID,
    role: 'unreadBadge',
    panel: 'UnreadBadge',
    setNo: BADGE_DIGIT_SET,
    baseImg: BADGE_DIGIT_IMG,
    value,
    digits: String(value).length,
    align: 9,
    leadingZero: false,
    box,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip: cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null),
  });
}

/** Paint + emit the Form 1 `SET_1184:3` observe counter numeral (plus `1184:24` when `> 99`). */
function emitObserveCountOp(arg, count) {
  const value = normalizeOptionalCount(count);
  if (value === null) return;
  const r = arg?.sender?.rect ?? { x: 0, y: 0, w: 0, h: 0 };
  const box = cflUiAnchoredBox([r.x, r.y, r.w, r.h], 'left', 'top');
  const entry = resolveImageEntry(arg?.assets, OBSERVE_DIGIT_SET, OBSERVE_DIGIT_IMG);
  const plusEntry = value > 99 ? resolveImageEntry(arg?.assets, OBSERVE_DIGIT_SET, OBSERVE_PLUS_IMG) : null;
  const shown = Math.min(99, value);
  paintStripDigits(arg?.ctx, entry, shown, box, plusEntry);
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'number',
    formId: arg?.form?.formId ?? HUD_FORM_ID,
    role: 'observeCount',
    panel: 'ObserveCount',
    setNo: OBSERVE_DIGIT_SET,
    baseImg: OBSERVE_DIGIT_IMG,
    value,
    digits: String(shown).length,
    align: 9,
    leadingZero: false,
    box,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip: cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null),
  });
}

/** Paint + emit the equipped item icon centered inside `DrawItemDrawBox` (90% big / 50% small). */
function emitEquippedItemOp(arg, equipped, small) {
  if (!equipped) return;
  const r = arg?.sender?.rect ?? { x: 0, y: 0, w: 0, h: 0 };
  const entry = resolveImageEntry(arg?.assets, equipped.imgSet, equipped.imgNo);
  const scale = small ? 0.5 : 0.9;
  const srcW = entry ? entry.w : r.w;
  const srcH = entry ? entry.h : r.h;
  const dstW = Math.max(0, Math.round(srcW * scale));
  const dstH = Math.max(0, Math.round(srcH * scale));
  const dstX = Math.trunc(r.x + (r.w - dstW) / 2);
  const dstY = Math.trunc(r.y + (r.h - dstH) / 2);
  if (arg?.ctx && typeof arg.ctx.drawImage === 'function' && entry) {
    arg.ctx.drawImage(entry.drawable, 0, 0, entry.w, entry.h, dstX, dstY, dstW, dstH);
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'image',
    formId: arg?.form?.formId ?? HUD_FORM_ID,
    role: 'hud-equipped',
    panel: small ? 'ItemDrawBox_S' : 'ItemDrawBox_B',
    setNo: equipped.imgSet,
    imgNo: equipped.imgNo,
    x: dstX,
    y: dstY,
    w: dstW,
    h: dstH,
    srcRect: [0, 0, Math.trunc(srcW), Math.trunc(srcH)],
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip: cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null),
  });
}

/** @param {string} key @param {any} state @returns {boolean} whether group is allowed by guest/tuto gates. */
function isGroupAllowed(key, state) {
  if (key !== 'menuBut' && key !== 'observeBtn') return true;
  return state.guestFlag === 0 && !state.tutorialActive;
}

/** Synchronize one HUD button's rest/appear/pressed/hidden sprites and touch rect. */
function syncGroup(form, key, spec, state, appearDone) {
  const activeSpec = key === 'observeBtn' && state.observeActive ? OBSERVE_ACTIVE_SPEC : spec;
  const appearKey = key === 'observeBtn' && state.observeActive ? 'observeActive' : key;
  const shown = state.hudVisible && Boolean(state[activeSpec.visKey]) && isGroupAllowed(key, state);
  const pressed = shown && state.pressedPanel === key;
  const done = appearDone.has(appearKey);
  showControl(form.controlByReg(activeSpec.rest), shown && !pressed && done);
  showControl(form.controlByReg(activeSpec.appear), shown && !pressed && !done);
  showControl(form.controlByReg(activeSpec.pressed), pressed);
  for (const reg of activeSpec.hide) setHidden(form.controlByReg(reg), true);
  setHidden(form.controlByReg(activeSpec.touchReg), !shown);
  if (activeSpec.hideTouchReg !== undefined) {
    setHidden(form.controlByReg(activeSpec.hideTouchReg), true);
  }
}

/** Show only the matching `SET_30` unread badge container when HUD + MenuBut are visible. */
function syncBadges(form, state) {
  const visible = state.hudVisible && state.menuVisible && isGroupAllowed('menuBut', state);
  const tier = visible ? badgeTierForCount(state.unreadCount) : null;
  for (const key of BADGE_TIER_KEYS) {
    const reg = BADGE_REGS[/** @type {keyof typeof BADGE_REGS} */ (key)];
    setHidden(form.controlByReg(reg)?.parent ?? null, key !== tier);
  }
}

/** Show the active observe count panel (reg 70 single / reg 71 double) when observe is idle. */
function syncObserveCount(form, state) {
  const show = state.hudVisible
    && state.observeVisible
    && !state.observeActive
    && isGroupAllowed('observeBtn', state)
    && state.observeCount !== null;
  const isDouble = show && state.observeCount > 9;
  setHidden(form.controlByReg(OBSERVE_COUNT_REGS.single), !(show && !isDouble));
  setHidden(form.controlByReg(OBSERVE_COUNT_REGS.double), !isDouble);
}

/** Synchronize optional item slot frames and equipped draw box. */
function syncItemSlotExtras(form, passShown, small, state) {
  const hasEquipped = passShown && state.equippedItem !== null;
  const showSlot = passShown && (state.itemActive || hasEquipped);
  showControl(form.controlByReg(ITEM_FRAME_REGS.bigSlot), showSlot && !small);
  showControl(form.controlByReg(ITEM_FRAME_REGS.smallSlot), showSlot && small);
  showControl(form.controlByReg(ITEM_FRAME_REGS.bigEquipped), hasEquipped && !small);
  showControl(form.controlByReg(ITEM_FRAME_REGS.smallEquipped), hasEquipped && small);
  setHidden(form.controlByReg(ITEM_FRAME_REGS.bigBox), !(hasEquipped && !small));
  setHidden(form.controlByReg(ITEM_FRAME_REGS.smallBox), !(hasEquipped && small));
}

/** Synchronize optional pass-char portrait/name panels and pass toggle buttons. */
function syncPassCharExtras(form, passShown, small, state) {
  const hasPassChar = passShown && state.passCharSetNo !== null;
  for (const reg of PASS_CHAR_REGS.bigFrames) showControl(form.controlByReg(reg), hasPassChar && !small);
  for (const reg of PASS_CHAR_REGS.smallFrames) showControl(form.controlByReg(reg), hasPassChar && small);
  setHidden(form.controlByReg(PASS_CHAR_REGS.facePanel), !hasPassChar);
  setHidden(form.controlByReg(PASS_CHAR_REGS.namePanel), !hasPassChar);

  const showToggle = passShown && state.passToggleVisible;
  setHidden(form.controlByReg(PASS_CHAR_REGS.toggleOff), !(showToggle && !state.passOpen));
  setHidden(form.controlByReg(PASS_CHAR_REGS.toggleOn), !(showToggle && state.passOpen));
}

/** Synchronize optional item slot, equipped icon draw box, pass-char portraits, and pass toggle. */
function syncPassExtras(form, state) {
  const small = isSmallLayout(state, form);
  const passShown = state.hudVisible && state.itemVisible;
  syncItemSlotExtras(form, passShown, small, state);
  syncPassCharExtras(form, passShown, small, state);
}

/** Apply visibility state across Form 1 header, button groups, badges, and live pass extras. */
function syncAllVisibility(form, state, appearDone) {
  form.show(state.hudVisible);
  for (const key of HUD_GROUP_KEYS) {
    const spec = HUD_GROUPS[/** @type {keyof typeof HUD_GROUPS} */ (key)];
    syncGroup(form, key, spec, state, appearDone);
  }
  syncBadges(form, state);
  syncObserveCount(form, state);
  syncPassExtras(form, state);
}

/** Wire pure `SPRITE_END` appear -> idle transition for one HUD control group. */
function wireAppearGroup(form, appearKey, groupKey, spec, state, appearDone) {
  form.setEventHandler(spec.appear, CFL_UI_EVENT.SPRITE_END, () => {
    if (appearDone.has(appearKey)) return false;
    appearDone.add(appearKey);
    const appearCtrl = form.controlByReg(spec.appear);
    setHidden(appearCtrl, true);
    stopPlaying(appearCtrl);
    const modeMatches = groupKey !== 'observeBtn'
      || (appearKey === 'observeActive' ? state.observeActive : !state.observeActive);
    if (modeMatches && state.hudVisible && state[spec.visKey] && isGroupAllowed(groupKey, state)
      && state.pressedPanel !== groupKey) {
      const restCtrl = form.controlByReg(spec.rest);
      setHidden(restCtrl, false);
      ensurePlaying(restCtrl);
    }
    return true;
  });
  form.setEventHandler(spec.rest, CFL_UI_EVENT.SPRITE_END, () => false);
  form.setEventHandler(spec.pressed, CFL_UI_EVENT.SPRITE_END, () => false);
}

/** Wire release-inside `KEYPRESS` callback on one HUD touch panel. */
function wireButtonKeypress(form, key, spec, state, opts) {
  const bindTouch = (touchReg, activeOnly) => {
    form.setEventHandler(touchReg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
      if (!isReleaseIn(arg)) return false;
      if (!state.hudVisible || !state[spec.visKey] || !isGroupAllowed(key, state)) return false;
      if (activeOnly === true && !state.observeActive) return false;
      if (activeOnly === false && state.observeActive) return false;
      const cb = opts[spec.callbackKey];
      if (typeof cb === 'function') {
        cb({
          panel: key,
          button: key,
          regIndex: touchReg,
          form,
          sender: arg?.sender ?? form.controlByReg(touchReg),
        });
      }
      return true;
    });
  };
  bindTouch(spec.touchReg, key === 'observeBtn' ? false : null);
  if (key === 'observeBtn') bindTouch(OBSERVE_ACTIVE_SPEC.touchReg, true);
}

/** Wire release-inside `KEYPRESS` on pass-toggle regs 83 / 84 when enabled. */
function wirePassToggleKeypress(form, state, opts) {
  for (const reg of [PASS_CHAR_REGS.toggleOff, PASS_CHAR_REGS.toggleOn]) {
    form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
      if (!isReleaseIn(arg)) return false;
      if (!state.hudVisible || !state.itemVisible || !state.passToggleVisible) return false;
      if (typeof opts.onPassToggle === 'function') {
        opts.onPassToggle({
          panel: 'passToggle',
          button: 'passToggle',
          regIndex: reg,
          passOpen: !state.passOpen,
          form,
          sender: arg?.sender ?? form.controlByReg(reg),
        });
      }
      return true;
    });
  }
}

/** Wire pure stage-1 DRAW hooks on unread badges, observe counts, equipped icon, and pass char. */
function wireHudDraws(form, state) {
  for (const key of BADGE_TIER_KEYS) {
    const reg = BADGE_REGS[/** @type {keyof typeof BADGE_REGS} */ (key)];
    form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage !== 1) return false;
      emitBadgeNumberOp(arg, state.unreadCount);
      return false;
    });
  }
  for (const reg of [OBSERVE_COUNT_REGS.single, OBSERVE_COUNT_REGS.double]) {
    form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage !== 1) return false;
      emitObserveCountOp(arg, state.observeCount);
      return false;
    });
  }
  for (const [reg, small] of [[ITEM_FRAME_REGS.bigBox, false], [ITEM_FRAME_REGS.smallBox, true]]) {
    form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage !== 1) return false;
      emitEquippedItemOp(arg, state.equippedItem, /** @type {boolean} */ (small));
      return false;
    });
  }
  for (const [reg, dataIdx, role] of [
    [PASS_CHAR_REGS.facePanel, 0, 'hud-passchar-face'],
    [PASS_CHAR_REGS.namePanel, 3, 'hud-passchar-name'],
  ]) {
    form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage !== 1 || state.passCharSetNo === null) return false;
      const r = arg?.sender?.rect ?? { x: 0, y: 0, w: 0, h: 0 };
      paintCflUiSprite(arg?.ctx, arg?.assets, state.passCharSetNo, dataIdx, 0, { x: r.x, y: r.y }, {
        formId: arg?.form?.formId ?? HUD_FORM_ID,
        form: arg?.form ?? null,
        role,
        panel: role,
        clip: arg?.clip ?? arg?.sender ?? null,
        traceSink: arg?.traceSink,
      });
      return false;
    });
  }
}

/** Apply a partial state patch onto the mutable HUD adapter state. */
function applyControlsPatch(state, patch) {
  const p = patch && typeof patch === 'object' ? patch : {};
  for (const key of VIS_KEYS) {
    if (key in p) state[key] = Boolean(p[key]);
  }
  if ('unreadCount' in p) state.unreadCount = normalizeCount(p.unreadCount);
  if ('observeCount' in p) state.observeCount = normalizeOptionalCount(p.observeCount);
  if ('guestFlag' in p) state.guestFlag = Number.isFinite(Number(p.guestFlag)) ? Math.trunc(Number(p.guestFlag)) : 0;
  if ('equippedItem' in p) state.equippedItem = normalizeEquippedItem(p.equippedItem);
  if ('passCharSetNo' in p) state.passCharSetNo = normalizeOptionalCount(p.passCharSetNo);
  if ('smallUi' in p) state.smallUi = typeof p.smallUi === 'boolean' ? p.smallUi : null;
  if ('pressedPanel' in p) state.pressedPanel = normalizePressedPanel(p.pressedPanel);
}

/** @param {any} state @returns {any} detached snapshot of current HUD state. */
function snapshotState(state) {
  return {
    hudVisible: state.hudVisible,
    menuVisible: state.menuVisible,
    itemVisible: state.itemVisible,
    backVisible: state.backVisible,
    talkVisible: state.talkVisible,
    observeVisible: state.observeVisible,
    observeActive: state.observeActive,
    observeCount: state.observeCount,
    guestFlag: state.guestFlag,
    tutorialActive: state.tutorialActive,
    itemActive: state.itemActive,
    equippedItem: state.equippedItem ? { ...state.equippedItem } : null,
    passCharSetNo: state.passCharSetNo,
    passToggleVisible: state.passToggleVisible,
    passOpen: state.passOpen,
    smallUi: state.smallUi,
    unreadCount: state.unreadCount,
    pressedPanel: state.pressedPanel,
  };
}

/**
 * Create an InGame HUD adapter (Form 1, `1_0.bin`) over a fresh `cfl-ui` form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_0.bin`
 * @param {{
 *   surface?: any,
 *   formId?: number,
 *   playAppear?: boolean,
 *   hudVisible?: boolean,
 *   menuVisible?: boolean,
 *   itemVisible?: boolean,
 *   backVisible?: boolean,
 *   talkVisible?: boolean,
 *   observeVisible?: boolean,
 *   observeActive?: boolean,
 *   observeCount?: number | null,
 *   guestFlag?: number,
 *   tutorialActive?: boolean,
 *   itemActive?: boolean,
 *   equippedItem?: { imgSet: number, imgNo?: number, itemIdx?: number } | null,
 *   passCharSetNo?: number | null,
 *   passToggleVisible?: boolean,
 *   passOpen?: boolean,
 *   smallUi?: boolean | null,
 *   unreadCount?: number,
 *   pressedPanel?: string | null,
 *   onMenu?: ((arg: any) => void) | null,
 *   onItem?: ((arg: any) => void) | null,
 *   onBack?: ((arg: any) => void) | null,
 *   onTalk?: ((arg: any) => void) | null,
 *   onObserve?: ((arg: any) => void) | null,
 *   onPassToggle?: ((arg: any) => void) | null,
 * }} [opts]
 * @returns {{ form: any, setState: (patch: any) => void, getState: () => any, setPressedPanel: (panel: string | null) => void, getPressedPanel: () => string | null, setHudVisible: (visible: boolean) => void, beginDialogue: () => void, setControlsState: (patch: any) => void }}
 */
export function createCflUiHudForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, {
    surface: o.surface,
    formId: normalizeFormId(parsedForm, o),
  });
  const appearDone = new Set();
  if (o.playAppear === false) {
    for (const key of HUD_GROUP_KEYS) appearDone.add(key);
    appearDone.add('observeActive');
  }
  /** @type {any} */
  const state = {
    hudVisible: true,
    menuVisible: true,
    itemVisible: true,
    backVisible: true,
    talkVisible: true,
    observeVisible: true,
    observeActive: false,
    observeCount: null,
    guestFlag: 0,
    tutorialActive: false,
    itemActive: false,
    equippedItem: null,
    passCharSetNo: null,
    passToggleVisible: false,
    passOpen: false,
    smallUi: null,
    unreadCount: 0,
    pressedPanel: null,
  };
  applyControlsPatch(state, o);

  applyBackShift(form);
  syncSpriteClips(form);
  for (const key of HUD_GROUP_KEYS) {
    const spec = HUD_GROUPS[/** @type {keyof typeof HUD_GROUPS} */ (key)];
    wireAppearGroup(form, key, key, spec, state, appearDone);
    wireButtonKeypress(form, key, spec, state, o);
  }
  wireAppearGroup(form, 'observeActive', 'observeBtn', OBSERVE_ACTIVE_SPEC, state, appearDone);
  wirePassToggleKeypress(form, state, o);
  wireHudDraws(form, state);
  syncAllVisibility(form, state, appearDone);

  const setControlsState = (/** @type {any} */ patch) => {
    applyControlsPatch(state, patch);
    syncAllVisibility(form, state, appearDone);
  };

  return {
    form,
    setState: setControlsState,
    getState: () => snapshotState(state),
    setPressedPanel(panel) {
      state.pressedPanel = normalizePressedPanel(panel);
      syncAllVisibility(form, state, appearDone);
    },
    getPressedPanel: () => state.pressedPanel,
    setHudVisible(visible) {
      state.hudVisible = Boolean(visible);
      syncAllVisibility(form, state, appearDone);
    },
    // Entering conversation keeps the item tab and plays the authored
    // exit animations on the other buttons. Disable their hit regions now.
    beginDialogue() {
      const exits = [];
      for (const key of ['menuBut', 'backBtn', 'observeBtn', 'talkBtn']) {
        const group = key === 'observeBtn' && state.observeActive ? OBSERVE_ACTIVE_SPEC : HUD_GROUPS[key];
        if (!state[group.visKey] || !isGroupAllowed(key, state)) continue;
        state[group.visKey] = false;
        exits.push(group.appear + 1);
      }
      syncAllVisibility(form, state, appearDone);
      for (const reg of exits) {
        const ctrl = form.controlByReg(reg);
        showControl(ctrl, true);
        form.setEventHandler(reg, CFL_UI_EVENT.SPRITE_END, () => {
          showControl(ctrl, false);
          return true;
        });
      }
    },
    setControlsState,
  };
}
