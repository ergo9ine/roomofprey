// @ts-check
/** RoP5 (Gray City) `cfl-ui` control: one retained per-instance element.
 *
 * A fresh object per `createCflUiControl` call: no shared mutable module
 * state, so two forms built from the same parsed blob never alias. Field
 * decode mirrors `src/packs/rop5/ui/forms.js` tails (ARM32 proven); the
 * sprite step mirrors `cflUiSprite::ProcessTick 0x19cdb0`.
 * @module ui/rop5/cfl-ui/control
 */

import {
  ROP5_CONTROL_KINDS,
  ROP5_ID_AUTO_DIGITS,
  ROP5_ID_HIDDEN,
  ROP5_ID_PLAYING,
  ROP5_ID_SELF_HIT,
  ROP5_ID_SINGLE_CHILD,
  ROP5_ID_SKIP_DRAW,
  ROP5_ID_SWALLOW,
  ROP5_ID_TOUCHABLE_MASK,
} from '../forms.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../../core/sprite-anim.js';

/** Engine event ids (`FireEvent`): keypress / draw-stage / sprite-end. */
export const CFL_UI_EVENT = Object.freeze({ KEYPRESS: 1, DRAW: 3, SPRITE_END: 4 });

/** Touch phases of `cflUi::ProcessInputEvent_Touch 0x199c05`. */
export const CFL_UI_TOUCH_TYPE = Object.freeze({
  NONE: 0, PRESS: 1, MOVE_OUT: 2, RELEASE_IN: 3, RELEASE_OUT: 4,
});

/** Forward pointer samples to a draw-polled control. Capture and clipping
 * remain in the form manager, including the release outside a drag target.
 * @param {any} form @param {number} reg @param {any} onContact
 */
export function bindCflUiContact(form, reg, onContact) {
  if (typeof onContact !== 'function') return;
  const ctrl = form.controlByReg(reg);
  if (!ctrl) return;
  ctrl.setVisible(true);
  ctrl.idWord |= ROP5_ID_SELF_HIT;
  form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (arg) => {
    const phase = arg.touchType === CFL_UI_TOUCH_TYPE.PRESS ? (arg.moving ? 'move' : 'press') : 'release';
    return onContact({ phase, x: arg.x, y: arg.y, regIndex: reg }) !== false;
  });
}

/**
 * @typedef {object} CflUiControl
 * @property {number} kind
 * @property {string} kindName
 * @property {number} offset
 * @property {number} idWord
 * @property {number} id16
 * @property {number | null} regIndex
 * @property {any} parent
 * @property {any} form
 * @property {CflUiControl[]} children
 * @property {{ x: number, y: number, w: number, h: number }} rect
 * @property {number} alpha
 * @property {any} clip
 * @property {number} activeChildIndex
 * @property {Map<number, Function>} handlers
 * @property {any} tail
 * @property {number | null} spriteSetId
 * @property {number | null} spriteIndex
 * @property {any} anim
 * @property {(spriteLookup: any) => boolean} processTick
 * @property {number} repeatMode
 * @property {number} originOffsetX
 * @property {number} originOffsetY
 * @property {number | null} buttonMode
 * @property {number | null} imageSetId
 * @property {number | null} imageIndex
 * @property {number} drawFlagA
 * @property {number} drawFlagB
 * @property {number} alignFlags
 * @property {number} numberValue
 * @property {number} baseImg
 * @property {number} digitSpacing
 * @property {boolean} leadingZero
 * @property {boolean} autoDigits
 * @property {number} lineParam
 * @property {number} textColor
 * @property {string} textColorHex
 * @property {boolean} multiline
 * @property {number} shadowFlags
 * @property {string} text
 * @property {number} fontSlot
 * @property {number} fontSize
 * @property {number} rectFlags
 * @property {number} colorRgb
 * @property {any} gradient
 * @property {number} scroller
 * @property {number} scrollX
 * @property {number} scrollY
 */

/** @param {any} value @returns {number} */
function intOr(value, fallback) {
  return Number.isFinite(value) ? Math.trunc(Number(value)) : fallback;
}

/** @param {number} textColor @returns {string} */
function hexFromTextColor(textColor) {
  const rgb = (Number.isFinite(textColor) ? Math.trunc(textColor) : 0) & 0xffffff;
  return `#${rgb.toString(16).padStart(6, '0')}`;
}

/** @param {any} rgb @returns {number} */
function parseRgbValue(rgb) {
  if (typeof rgb === 'string') {
    const parsed = Number.parseInt(rgb.replace(/^#/, ''), 16);
    return Number.isFinite(parsed) ? parsed & 0xffffff : 0;
  }
  return Number.isFinite(rgb) ? Math.trunc(rgb) & 0xffffff : 0;
}

/** @param {number} alpha @returns {number} clamped 0..1 (byte >1 scales). */
function normalizeAlpha(alpha) {
  const value = Number(alpha);
  if (!Number.isFinite(value)) return 1;
  const scaled = value > 1 ? value / 255 : value;
  return Math.min(1, Math.max(0, scaled));
}

/**
 * Resolve a sprite-set object from a lookup function, Map-like, assets
 * adapter (`spriteSet`), or plain record keyed by set number.
 * @param {any} spriteLookup
 * @param {number | null} setNo
 * @returns {any}
 */
export function resolveSpriteSet(spriteLookup, setNo) {
  if (!spriteLookup || setNo === null || setNo === undefined) return null;
  if (typeof spriteLookup === 'function') return spriteLookup(setNo) ?? null;
  if (typeof spriteLookup.spriteSet === 'function') return spriteLookup.spriteSet(setNo) ?? null;
  if (typeof spriteLookup.get === 'function') return spriteLookup.get(setNo) ?? null;
  if (typeof spriteLookup === 'object') return spriteLookup[setNo] ?? null;
  return null;
}

/** @param {any} set @param {any} anim @returns {any} sprite data or null. */
function resolveSpriteData(set, anim) {
  if (!set || !anim) return null;
  if (Array.isArray(set.cuts)) return set;
  return set.spriteDatas?.[anim.dataIdx] ?? set.datas?.[anim.dataIdx] ?? null;
}

/**
 * Repeat disposition after a wrapped animation, mirroring ProcessTick.
 * Mode 1 hides only: PLAYING is retained, a hidden sprite does not tick
 * until shown, then it can resume. Mode 2 holds the last cut: PLAYING is
 * retained and the wrapping NextCut already left tick/countA at 0 with
 * endFlag set, so only the cut index moves; on a later tick the held cut
 * can wrap again and the end handler may run again. Explicit stopSprite()
 * still disarms separately.
 */
function applyRepeatDisposition(ctrl, data) {
  if (ctrl.repeatMode === 1) {
    ctrl.setVisible(false);
    return;
  }
  if (ctrl.repeatMode === 2) {
    const count = data.cutCount ?? data.cuts?.length ?? 1;
    if (ctrl.anim) ctrl.anim.cutIdx = Math.max(0, count - 1);
  }
  // Mode 0 (and any other bit pair): keep looping, nothing to apply.
}

/** Sprite fields for kind 3 (and button mode 2 via `applySpriteFields`). */
function applySpriteFields(ctrl, kind, tail, idWord) {
  const isButtonSprite = kind === 4 && tail.buttonMode === 2;
  if (kind !== 3 && !isButtonSprite) return;
  const setNo = kind === 3 ? tail.spriteSetId : tail.buttonSpriteSetId;
  const dataIdx = kind === 3 ? tail.spriteIndex : tail.buttonSpriteIndex;
  ctrl.spriteSetId = Number.isFinite(setNo) ? Math.trunc(setNo) : null;
  ctrl.spriteIndex = Number.isFinite(dataIdx) ? Math.trunc(dataIdx) : null;
  ctrl.anim = ctrl.spriteIndex !== null && ctrl.spriteIndex >= 0
    ? freshRoP5Anim(ctrl.spriteIndex)
    : null;
  ctrl.repeatMode = Number.isFinite(tail.spriteRepeatMode)
    ? Math.trunc(tail.spriteRepeatMode) & 3
    : (idWord >>> 24) & 3;
  ctrl.originOffsetX = intOr(tail.originOffsetX, 0);
  ctrl.originOffsetY = intOr(tail.originOffsetY, 0);
  if (kind === 3 && tail.spriteAutoStart) ctrl.idWord = (ctrl.idWord | ROP5_ID_PLAYING) >>> 0;
}

/** Image fields for kinds 0 (Image) and 12 (DEImage). */
function applyImageFields(ctrl, kind, tail) {
  if (kind !== 0 && kind !== 12) return;
  ctrl.imageSetId = Number.isFinite(tail.imageSetId) ? Math.trunc(tail.imageSetId) : null;
  ctrl.imageIndex = Number.isFinite(tail.imageIndex) ? Math.trunc(tail.imageIndex) : null;
  ctrl.drawFlagA = intOr(tail.drawFlagA, 0);
  ctrl.drawFlagB = intOr(tail.drawFlagB, 0);
}

/** LabelNum fields for kinds 1 (LabelNum) and 15 (DockLabelNum). */
function applyLabelNumFields(ctrl, kind, tail, idWord) {
  if (kind !== 1 && kind !== 15) return;
  ctrl.alignFlags = intOr(tail.alignFlags, 0) >>> 0;
  ctrl.numberValue = intOr(tail.labelNumValue ?? tail.numberValue, 0);
  ctrl.imageSetId = Number.isFinite(tail.imageSetId) ? Math.trunc(tail.imageSetId) : null;
  ctrl.baseImg = intOr(tail.baseImg, 0);
  ctrl.digitSpacing = Number.isFinite(tail.digitSpacing)
    ? Math.trunc(tail.digitSpacing)
    : (idWord >>> 24) & 0x7f;
  ctrl.leadingZero = typeof tail.leadingZero === 'boolean'
    ? tail.leadingZero
    : (idWord & ROP5_ID_SINGLE_CHILD) !== 0;
  ctrl.autoDigits = typeof tail.autoDigits === 'boolean'
    ? tail.autoDigits
    : (idWord & ROP5_ID_AUTO_DIGITS) !== 0;
}

/** LabelStr fields for kinds 2 (LabelStr) and 16 (DockLabelStr). */
function applyLabelStrFields(ctrl, kind, tail, idWord) {
  if (kind !== 2 && kind !== 16) return;
  ctrl.alignFlags = intOr(tail.alignFlags, 0) >>> 0;
  ctrl.lineParam = intOr(tail.lineParam, 0);
  ctrl.textColor = intOr(tail.textColor, 0) >>> 0;
  ctrl.textColorHex = typeof tail.textColorHex === 'string' && tail.textColorHex !== ''
    ? tail.textColorHex
    : hexFromTextColor(ctrl.textColor);
  ctrl.multiline = typeof tail.multiline === 'boolean'
    ? tail.multiline
    : (idWord & ROP5_ID_AUTO_DIGITS) !== 0;
  ctrl.shadowFlags = Number.isFinite(tail.shadowFlags)
    ? Math.trunc(tail.shadowFlags)
    : (idWord >>> 27) & 3;
}

/** DERect fields for kind 11 (alpha byte in the tail scales by 255). */
function applyDerectFields(ctrl, kind, tail) {
  if (kind !== 11) return;
  ctrl.rectFlags = intOr(tail.rectFlags, 0) >>> 0;
  ctrl.colorRgb = Number.isFinite(tail.colorRgb)
    ? Math.trunc(tail.colorRgb) & 0xffffff
    : ((intOr(tail.colorRgba, 0) >>> 8) & 0xffffff);
  ctrl.alpha = Math.min(1, Math.max(0, (tail.alpha ?? 255) / 255));
  ctrl.gradient = null;
}

/** Container fields for kinds 8 / 9 / 14 / 17. */
function applyContainerFields(ctrl, kind, tail) {
  if (kind !== 8 && kind !== 9 && kind !== 14 && kind !== 17) return;
  ctrl.scroller = intOr(tail.scroller, 0);
}

/** Attach flag/handler methods (ARM32 bit checks verbatim). */
function attachFlagMethods(ctrl) {
  ctrl.isHidden = () => (ctrl.idWord & ROP5_ID_HIDDEN) !== 0;
  ctrl.setVisible = (visible) => {
    ctrl.idWord = (visible
      ? ctrl.idWord & ~ROP5_ID_HIDDEN
      : ctrl.idWord | ROP5_ID_HIDDEN) >>> 0;
    return ctrl;
  };
  ctrl.isSkipDraw = () => (ctrl.idWord & ROP5_ID_SKIP_DRAW) !== 0;
  ctrl.isSingleActiveChild = () => (ctrl.idWord & ROP5_ID_SINGLE_CHILD) !== 0;
  ctrl.isTouchable = () => (ctrl.idWord & ROP5_ID_TOUCHABLE_MASK) === ROP5_ID_SELF_HIT;
  ctrl.swallowsTouch = () => (ctrl.idWord & ROP5_ID_SWALLOW) !== 0;
  ctrl.setEventHandler = (eventId, fn) => {
    if (typeof fn === 'function') ctrl.handlers.set(eventId, fn);
    else if (fn === null || fn === undefined) ctrl.handlers.delete(eventId);
    return ctrl;
  };
  ctrl.clearEventHandler = (eventId) => {
    ctrl.handlers.delete(eventId);
    return ctrl;
  };
  ctrl.fireEvent = (eventId, payload) => {
    const handler = ctrl.handlers.get(eventId);
    return typeof handler === 'function' ? handler(payload) : false;
  };
  ctrl.beenHit = (x, y) => (
    Number.isFinite(x) && Number.isFinite(y)
    && x >= ctrl.rect.x && x < ctrl.rect.x + ctrl.rect.w
    && y >= ctrl.rect.y && y < ctrl.rect.y + ctrl.rect.h
  );
}

/** Attach sprite lifecycle methods (`StartWithRepeatMode 0x19ec26`). */
function attachSpriteMethods(ctrl) {
  ctrl.startWithRepeatMode = (mode = 0) => {
    ctrl.repeatMode = intOr(mode, 0) & 3;
    ctrl.idWord = (ctrl.idWord | ROP5_ID_PLAYING) >>> 0;
    if (ctrl.anim) {
      ctrl.anim.cutIdx = 0;
      ctrl.anim.tick = 0;
      ctrl.anim.endFlag = 0;
    }
    return true;
  };
  ctrl.stopSprite = () => {
    ctrl.idWord = (ctrl.idWord & ~ROP5_ID_PLAYING) >>> 0;
    return ctrl;
  };
  ctrl.setSprite = (setNo, dataIdx, cutIdx = 0) => {
    ctrl.spriteSetId = Number.isFinite(setNo) ? Math.trunc(setNo) : null;
    ctrl.spriteIndex = Number.isFinite(dataIdx) ? Math.trunc(dataIdx) : null;
    ctrl.anim = ctrl.spriteIndex !== null && ctrl.spriteIndex >= 0
      ? freshRoP5Anim(ctrl.spriteIndex)
      : null;
    if (ctrl.anim) ctrl.anim.cutIdx = Math.max(0, intOr(cutIdx, 0));
    return ctrl;
  };
  ctrl.processTick = (spriteLookup) => {
    if (!ctrl.anim) return false;
    if ((ctrl.idWord & ROP5_ID_PLAYING) === 0) return false;
    if (ctrl.isHidden()) return false;
    if (!spriteLookup) return false;
    const data = resolveSpriteData(resolveSpriteSet(spriteLookup, ctrl.spriteSetId), ctrl.anim);
    if (!data) return false;
    const res = describeRoP5NextCut(data, ctrl.anim);
    ctrl.anim = res.state;
    if (!res.ended) return res.advanced;
    const handler = ctrl.handlers.get(CFL_UI_EVENT.SPRITE_END);
    if (typeof handler === 'function') {
      const intercepted = handler({
        sender: ctrl,
        form: ctrl.form,
        eventId: CFL_UI_EVENT.SPRITE_END,
        setNo: ctrl.spriteSetId,
        dataIdx: ctrl.anim.dataIdx,
        repeatMode: ctrl.repeatMode,
      });
      if (intercepted) return true;
    }
    applyRepeatDisposition(ctrl, data);
    return true;
  };
}

/** Attach leaf setters (image / numbers / text / rect / container). */
function attachLeafSetters(ctrl) {
  ctrl.setImage = (setNo, imgNo) => {
    ctrl.imageSetId = Number.isFinite(setNo) ? Math.trunc(setNo) : null;
    ctrl.imageIndex = Number.isFinite(imgNo) ? Math.trunc(imgNo) : null;
    return ctrl;
  };
  ctrl.setNumber = (value, opts = {}) => {
    ctrl.numberValue = intOr(value, 0);
    const o = /** @type {any} */ (opts && typeof opts === 'object' ? opts : {});
    if (o.leadingZero !== undefined) ctrl.leadingZero = Boolean(o.leadingZero);
    if (o.autoDigits !== undefined) ctrl.autoDigits = Boolean(o.autoDigits);
    if (o.digitSpacing !== undefined) ctrl.digitSpacing = intOr(o.digitSpacing, ctrl.digitSpacing);
    if (o.imageSetId !== undefined) ctrl.imageSetId = intOr(o.imageSetId, ctrl.imageSetId);
    if (o.baseImg !== undefined) ctrl.baseImg = intOr(o.baseImg, ctrl.baseImg);
    if (o.alignFlags !== undefined) ctrl.alignFlags = intOr(o.alignFlags, ctrl.alignFlags) >>> 0;
    return ctrl;
  };
  ctrl.setText = (text, style) => {
    ctrl.text = text === null || text === undefined ? '' : String(text);
    const s = style && typeof style === 'object' ? style : null;
    if (!s) return ctrl;
    if (s.fontSlot !== undefined) ctrl.fontSlot = intOr(s.fontSlot, ctrl.fontSlot);
    if (s.fontSize !== undefined) ctrl.fontSize = intOr(s.fontSize, ctrl.fontSize);
    if (s.textColorHex !== undefined) ctrl.textColorHex = String(s.textColorHex);
    if (s.textColor !== undefined) {
      ctrl.textColor = intOr(s.textColor, ctrl.textColor) >>> 0;
      if (s.textColorHex === undefined) ctrl.textColorHex = hexFromTextColor(ctrl.textColor);
    }
    if (s.align !== undefined) ctrl.textAlign = String(s.align);
    if (s.multiline !== undefined) ctrl.multiline = Boolean(s.multiline);
    return ctrl;
  };
  ctrl.setColor = (rgb, alpha) => {
    ctrl.colorRgb = parseRgbValue(rgb);
    if (alpha !== undefined) ctrl.alpha = normalizeAlpha(alpha);
    return ctrl;
  };
  ctrl.setActiveChild = (idx) => {
    const wanted = Math.max(0, intOr(idx, 0));
    ctrl.activeChildIndex = ctrl.children.length > 0
      ? Math.min(wanted, ctrl.children.length - 1)
      : wanted;
    return ctrl.activeChildIndex;
  };
}

/** Core identity/rect fields shared by every control kind. */
function coreControlFields(parsedControl, parent, form, kind, idWord) {
  return {
    kind,
    kindName: typeof parsedControl.kindName === 'string'
      ? parsedControl.kindName
      : (ROP5_CONTROL_KINDS[kind] ?? `Kind${kind}`),
    offset: intOr(parsedControl.offset, 0),
    idWord,
    id16: intOr(parsedControl.id16, 0),
    regIndex: null,
    parent: parent ?? null,
    form: form ?? null,
    children: [],
    rect: {
      x: intOr(parsedControl.x, 0),
      y: intOr(parsedControl.y, 0),
      w: intOr(parsedControl.w, 0),
      h: intOr(parsedControl.h, 0),
    },
    alpha: 1,
    clip: null,
    activeChildIndex: 0,
    handlers: new Map(),
    tail: parsedControl.tail ?? null,
    depth: intOr(parsedControl.depth, 0),
  };
}

/** Neutral kind-specific defaults (overwritten by the apply* helpers). */
function neutralKindFields(kind, tail) {
  return {
    spriteSetId: null,
    spriteIndex: null,
    anim: null,
    repeatMode: 0,
    originOffsetX: 0,
    originOffsetY: 0,
    buttonMode: kind === 4 ? intOr(tail.buttonMode, 0) : null,
    imageSetId: null,
    imageIndex: null,
    drawFlagA: 0,
    drawFlagB: 0,
    alignFlags: 0,
    numberValue: 0,
    baseImg: 0,
    digitSpacing: 0,
    leadingZero: false,
    autoDigits: false,
    lineParam: 0,
    textColor: 0,
    textColorHex: '#ffffff',
    multiline: false,
    shadowFlags: 0,
    text: '',
    fontSlot: 0,
    fontSize: 38,
    textAlign: 'left',
    rectFlags: 0,
    colorRgb: 0,
    gradient: null,
    scroller: 0,
    scrollX: 0,
    scrollY: 0,
  };
}

/**
 * Create one retained control from a parsed control record.
 * @param {any} parsedControl output of `parseRoP5Form`
 * @param {any} [parent] parent control (filled by `form.js` for trees)
 * @param {any} [form] owning form (filled by `form.js` for trees)
 * @returns {CflUiControl}
 */
export function createCflUiControl(parsedControl, parent = null, form = null) {
  if (!parsedControl || typeof parsedControl !== 'object') {
    throw new TypeError('createCflUiControl: parsedControl object required');
  }
  const kind = intOr(parsedControl.kind, -1);
  const idWord = intOr(parsedControl.idWord, 0) >>> 0;
  const tail = parsedControl.tail && typeof parsedControl.tail === 'object' ? parsedControl.tail : {};
  /** @type {any} */
  const ctrl = {
    ...coreControlFields(parsedControl, parent, form, kind, idWord),
    ...neutralKindFields(kind, tail),
  };
  applySpriteFields(ctrl, kind, tail, idWord);
  applyImageFields(ctrl, kind, tail);
  applyLabelNumFields(ctrl, kind, tail, idWord);
  applyLabelStrFields(ctrl, kind, tail, idWord);
  applyDerectFields(ctrl, kind, tail);
  applyContainerFields(ctrl, kind, tail);
  attachFlagMethods(ctrl);
  attachSpriteMethods(ctrl);
  attachLeafSetters(ctrl);
  return ctrl;
}
