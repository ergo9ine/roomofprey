// @ts-check
/** RoP5 `cfl-ui` in-game adapter: Choice Select Form 18 (`1_17.bin`,
 * `cFormSelectTwo`) and Form 19 (`1_18.bin`, `cFormSelectThree`).
 *
 * A fresh `createCflUiForm` per call (non-singleton). Wiring matches
 * `SELECT_TWO_WIRING` (OnConstruct 0x102d04) and `SELECT_THREE_WIRING`
 * (OnConstruct 0x102eb8) in `ui/dialogue.js`:
 * - Form 18: Ans0..1 text (6, 13), TalkBox_B/S text (26, 27), TimerNum (31),
 *   IntuitionItem_Count (36), TouchAns0..1 (60, 61), InfoBut (62),
 *   Touch_IntuitionBtn1..2 (63, 64).
 * - Form 19: Ans0..2 text (7, 14, 21), TalkBox_B/S text (34, 35), TimerNum
 *   (39), IntuitionItem_Count (43), TouchAns0..2 (77, 78, 79), InfoBut (80),
 *   Touch_IntuitionBtn1..3 (81, 82, 83).
 *
 * Construction hydrates rest/appear/pressed/intuition/timer visibility and
 * parent-panel clips without hardcoded `cutIdx` overrides: every appear leg
 * (`32:2`, `564:1`, `5:1`, `5:4`, `11:1`, `918:11`, `918:1`, `918:14`) plays
 * from cut 0 and hands off to its rest partner through `SPRITE_END` (at tick
 * 45 `5:1` -> `5:0` reaches cut 9 and `918:1` -> `918:0` reaches cut 30).
 * Draw is pure and emits canonical `rop5-draw-trace-v1` ops (zero duplicate
 * text ops, zero state mutation).
 * @module ui/rop5/cfl-ui/ingame/select-form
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
  ROP5_FORM_SELECT_THREE,
  ROP5_FORM_SELECT_TWO,
  choiceRowColors,
  isRoP5SmallUi,
} from '../../dialogue.js';
import { describeRoP5Cut, describeRoP5Frame, paintRoP5Frame } from '../../../render/sprite.js';
import {
  paintRop5TextBlock,
  rop5FontSlot,
  wrapRop5TextLines,
} from '../../../render/typography.js';

const INTU_SET_NO = 1183;
const INTU_BASE_IMG = 9;
const INTU_PLUS_IMG = 10;
const INTU_MAX_VAL = 99;
const INTU_DIGIT_W = 19;
const INTU_DIGIT_H = 27;
const INTU_BOX_W = 38;
const INTU_PLUS_W = 20;

const TIMER_DIGIT_SET = 656;
const TIMER_COLON_IMG = 0;
const TIMER_DIGIT_IMG = 1;
const TIMER_DIGIT_W = 19;
const TIMER_DIGIT_H = 28;
const TIMER_DIGIT_STEP = 17;
const TIMER_COLON_GAP = 9;
const TIMER_GROUP_W = 34;
const TIMER_COLON_W = 9;
const TIMER_DIVISORS = Object.freeze([60000, 1000, 10]);

/** Form 18 (`1_17.bin`) register map matching `SELECT_TWO_WIRING`. */
const SELECT_TWO_SPEC = Object.freeze({
  formId: ROP5_FORM_SELECT_TWO,
  rowCount: 2,
  rows: Object.freeze([
    Object.freeze({
      containerReg: 0, pressedReg: 1, restReg: 2, appearReg: 3, selectedReg: 4, unselectedReg: 5,
      textReg: 6, touchReg: 60, intuTouchReg: 63,
      intu: Object.freeze({ restReg: 37, appearReg: 38, timedReg: 39, extraRegs: Object.freeze([40, 41, 42, 43, 44, 45, 46]) }),
    }),
    Object.freeze({
      containerReg: 7, pressedReg: 8, restReg: 9, appearReg: 10, selectedReg: 11, unselectedReg: 12,
      textReg: 13, touchReg: 61, intuTouchReg: 64,
      intu: Object.freeze({ restReg: 47, appearReg: 48, timedReg: 49, extraRegs: Object.freeze([50, 51, 52, 53, 54, 55, 56]) }),
    }),
  ]),
  info: Object.freeze({ restReg: 14, appearReg: 15, closeReg: 16, pressedReg: 17, touchReg: 62 }),
  talkB: Object.freeze({ containerReg: 18, restReg: 19, appearReg: 20, closeReg: 21, textReg: 26 }),
  talkS: Object.freeze({ containerReg: 22, restReg: 23, appearReg: 24, closeReg: 25, textReg: 27 }),
  timer: Object.freeze({ restReg: 28, appearReg: 29, closeReg: 30, numReg: 31 }),
  intuIcon: Object.freeze({ containerReg: 32, restReg: 33, appearReg: 34, timedReg: 35 }),
  intuCountReg: 36,
  intuPlate: Object.freeze({ restReg: 57, appearReg: 58, timedReg: 59 }),
});

/** Form 19 (`1_18.bin`) register map matching `SELECT_THREE_WIRING`. */
const SELECT_THREE_SPEC = Object.freeze({
  formId: ROP5_FORM_SELECT_THREE,
  rowCount: 3,
  rows: Object.freeze([
    Object.freeze({
      containerReg: 1, pressedReg: 2, restReg: 3, appearReg: 4, selectedReg: 5, unselectedReg: 6,
      textReg: 7, touchReg: 77, intuTouchReg: 81,
      intu: Object.freeze({ restReg: 44, appearReg: 45, timedReg: 46, extraRegs: Object.freeze([47, 48, 49, 50, 51, 52, 53]) }),
    }),
    Object.freeze({
      containerReg: 8, pressedReg: 9, restReg: 10, appearReg: 11, selectedReg: 12, unselectedReg: 13,
      textReg: 14, touchReg: 78, intuTouchReg: 82,
      intu: Object.freeze({ restReg: 54, appearReg: 55, timedReg: 56, extraRegs: Object.freeze([57, 58, 59, 60, 61, 62, 63]) }),
    }),
    Object.freeze({
      containerReg: 15, pressedReg: 16, restReg: 17, appearReg: 18, selectedReg: 19, unselectedReg: 20,
      textReg: 21, touchReg: 79, intuTouchReg: 83,
      intu: Object.freeze({ restReg: 64, appearReg: 65, timedReg: 66, extraRegs: Object.freeze([67, 68, 69, 70, 71, 72, 73]) }),
    }),
  ]),
  info: Object.freeze({ restReg: 22, appearReg: 23, closeReg: 24, pressedReg: 25, touchReg: 80 }),
  talkB: Object.freeze({ containerReg: 26, restReg: 27, appearReg: 28, closeReg: 29, textReg: 34 }),
  talkS: Object.freeze({ containerReg: 30, restReg: 31, appearReg: 32, closeReg: 33, textReg: 35 }),
  timer: Object.freeze({ restReg: 36, appearReg: 37, closeReg: 38, numReg: 39 }),
  intuIcon: Object.freeze({ containerReg: null, restReg: 40, appearReg: 41, timedReg: 42 }),
  intuCountReg: 43,
  intuPlate: Object.freeze({ restReg: 74, appearReg: 75, timedReg: 76 }),
});

/** @param {any} form @param {any} opts @returns {any} Form 18 or 19 register spec. */
function resolveSelectSpec(form, opts) {
  const id = form?.formId ?? opts?.formId ?? null;
  if (id === ROP5_FORM_SELECT_THREE) return SELECT_THREE_SPEC;
  if (id === ROP5_FORM_SELECT_TWO) return SELECT_TWO_SPEC;
  const regCount = Array.isArray(form?.regOrder) ? form.regOrder.length : 0;
  return regCount >= 80 ? SELECT_THREE_SPEC : SELECT_TWO_SPEC;
}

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

/** @param {any} ctrl start a sprite playing from cut 0 without overriding repeat mode. */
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

/** @param {any} ctrl @returns {boolean} whether a sprite is currently visible. */
function isVisibleCtrl(ctrl) {
  if (!ctrl) return false;
  if (typeof ctrl.isHidden === 'function') return !ctrl.isHidden();
  return (ctrl.idWord & ROP5_ID_HIDDEN) === 0;
}

/** @param {number} word little-endian 0xAABBGGRR color word @returns {string} `#rrggbb`. */
function abgrToHex(word) {
  const r = word & 0xff;
  const g = (word >>> 8) & 0xff;
  const b = (word >>> 16) & 0xff;
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/** @param {any} value @returns {string} */
function textOf(value) {
  return value === null || value === undefined ? '' : String(value);
}

/** @param {any} form @returns {{ width: number, height: number }} */
function viewSize(form) {
  const surf = form?.surface ?? { width: 960, height: 640 };
  return {
    width: Number.isFinite(surf.width) && surf.width > 0 ? Math.trunc(surf.width) : 960,
    height: Number.isFinite(surf.height) && surf.height > 0 ? Math.trunc(surf.height) : 640,
  };
}

/** @param {any} value @param {number} rowCount @returns {number | null} */
function normalizeRowIndex(value, rowCount) {
  if (!Number.isInteger(value) || value < 0 || value >= rowCount) return null;
  return value;
}

/** @param {any} value @returns {number | null} */
function normalizeIntuitionCount(value) {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return n > 0 ? Math.trunc(n) : 0;
}

/** @param {any} raw @returns {number | null} */
function normalizeTimerMs(raw) {
  if (raw === null || raw === undefined) return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return n > 0 ? Math.trunc(n) : 0;
}

/** @param {any} o @returns {boolean} */
function initialTimerActive(o) {
  if (typeof o.timerActive === 'boolean') return o.timerActive;
  if (Number.isFinite(o.timerMs) && o.timerMs > 0) return true;
  return Number.isFinite(o.timerSec) && o.timerSec > 0;
}

/** @param {any} o @returns {number | null} */
function initialTimerMs(o) {
  if (o.timerMs !== undefined) return normalizeTimerMs(o.timerMs);
  if (Number.isFinite(o.timerSec)) return normalizeTimerMs(Math.round(o.timerSec * 1000));
  return null;
}

/** @param {any} o @returns {number | null} */
function initialIntuitionCount(o) {
  if (o.intuitionCount !== undefined) return normalizeIntuitionCount(o.intuitionCount);
  if (typeof o.intuition === 'number') return normalizeIntuitionCount(o.intuition);
  return null;
}

/** @param {any} o @returns {boolean | null} */
function initialShowIntuition(o) {
  if (typeof o.showIntuition === 'boolean') return o.showIntuition;
  if (typeof o.intuition === 'boolean') return o.intuition;
  return null;
}

/** @param {any} entry @returns {{ text: string, branch: any, visible: boolean, firstAns: boolean }} */
function normalizeChoiceEntry(entry) {
  if (typeof entry === 'string') {
    return { text: entry, branch: null, visible: true, firstAns: false };
  }
  if (!entry || typeof entry !== 'object') {
    return { text: '', branch: null, visible: false, firstAns: false };
  }
  const text = textOf(entry.text ?? entry.label ?? '');
  return {
    text,
    branch: entry.branch ?? null,
    visible: entry.visible !== false,
    firstAns: Boolean(entry.firstAns),
  };
}

/** @param {any} input @param {number} rowCount @returns {Array<{ text: string, branch: any, visible: boolean, firstAns: boolean }>} */
function normalizeChoiceList(input, rowCount) {
  const hasList = Array.isArray(input);
  const out = [];
  for (let i = 0; i < rowCount; i += 1) {
    if (!hasList) {
      out.push({ text: '', branch: null, visible: true, firstAns: false });
      continue;
    }
    out.push(i < input.length ? normalizeChoiceEntry(input[i]) : { text: '', branch: null, visible: false, firstAns: false });
  }
  return out;
}

/** Whether intuition chrome (icon, buttons, plate) is active for the current state. */
function isIntuitionShown(state) {
  if (state.showIntuition === false) return false;
  if (state.intuitionCount !== null) return state.intuitionCount > 0;
  return state.showIntuition === true;
}

/** Whether `SET_1183` digits/plus draw (only on the no-timer intuition variant). */
function isIntuitionCountShown(state) {
  return isIntuitionShown(state) && !state.timerActive
    && state.intuitionCount !== null && state.intuitionCount > 0;
}

/** Build the ordered `[appearReg, restReg]` pairs for `SPRITE_END` transitions. */
function collectAppearPairs(spec) {
  const pairs = [];
  for (const row of spec.rows) {
    pairs.push([row.appearReg, row.restReg]);
    pairs.push([row.intu.appearReg, row.intu.restReg]);
  }
  pairs.push([spec.info.appearReg, spec.info.restReg]);
  pairs.push([spec.talkB.appearReg, spec.talkB.restReg]);
  pairs.push([spec.talkS.appearReg, spec.talkS.restReg]);
  pairs.push([spec.timer.appearReg, spec.timer.restReg]);
  pairs.push([spec.intuIcon.appearReg, spec.intuIcon.restReg]);
  pairs.push([spec.intuPlate.appearReg, spec.intuPlate.restReg]);
  return pairs;
}

/** Apply parent panel clips (intersected with surface) to all sprite leaves once. */
function syncSpriteClips(form) {
  const view = viewSize(form);
  const surfaceClip = [0, 0, view.width, view.height];
  for (const ctrl of form.regOrder ?? []) {
    if (!ctrl || ctrl.kind !== 3 || !ctrl.parent?.rect) continue;
    ctrl.clip = cflUiIntersectClip(ctrl.parent.rect, surfaceClip);
  }
}

/** Synchronize one `[appearReg, restReg]` sprite pair when enabled (never resets running anims). */
function syncPair(form, appearReg, restReg, enabled, appearDone) {
  const appearCtrl = form.controlByReg(appearReg);
  const restCtrl = form.controlByReg(restReg);
  if (!enabled) {
    setHidden(appearCtrl, true);
    setHidden(restCtrl, true);
    return;
  }
  const done = appearDone.has(appearReg);
  const showAppear = !done;
  const wasAppearHidden = !isVisibleCtrl(appearCtrl);
  setHidden(appearCtrl, done);
  setHidden(restCtrl, showAppear);
  if (showAppear && wasAppearHidden) ensurePlaying(appearCtrl);
}

/** Synchronize one choice row (plate sprites, text panel, touch panel, intuition button). */
function syncRow(form, row, idx, choices, state, appearDone) {
  const entry = choices[idx];
  const visible = Boolean(entry?.visible);
  setHidden(form.controlByReg(row.containerReg), !visible);
  setHidden(form.controlByReg(row.touchReg), !visible);
  setHidden(form.controlByReg(row.textReg), !visible);
  const pressed = visible && state.pressedIndex === idx;
  const selected = visible && state.selectedIndex === idx;
  const unselected = visible && state.closing && state.selectedIndex !== null && state.selectedIndex !== idx;
  const showRest = visible && !pressed && !selected && !unselected;
  setHidden(form.controlByReg(row.pressedReg), !pressed);
  setHidden(form.controlByReg(row.selectedReg), !selected);
  setHidden(form.controlByReg(row.unselectedReg), !unselected);
  syncPair(form, row.appearReg, row.restReg, showRest, appearDone);
  const intuShown = visible && isIntuitionShown(state);
  for (const extraReg of row.intu.extraRegs) setHidden(form.controlByReg(extraReg), true);
  setHidden(form.controlByReg(row.intuTouchReg), !intuShown);
  const timed = intuShown && state.timerActive;
  setHidden(form.controlByReg(row.intu.timedReg), !timed);
  syncPair(form, row.intu.appearReg, row.intu.restReg, intuShown && !state.timerActive, appearDone);
}

/** Synchronize info button, TalkBox B/S, timer chrome, and intuition icon/plate/count. */
function syncChrome(form, spec, state, appearDone) {
  setHidden(form.controlByReg(spec.info.closeReg), true);
  setHidden(form.controlByReg(spec.info.pressedReg), !state.infoPressed);
  syncPair(form, spec.info.appearReg, spec.info.restReg, !state.infoPressed, appearDone);

  const useSmall = state.talkBox === 'S';
  setHidden(form.controlByReg(spec.talkB.containerReg), useSmall);
  setHidden(form.controlByReg(spec.talkB.closeReg), true);
  setHidden(form.controlByReg(spec.talkB.textReg), useSmall);
  syncPair(form, spec.talkB.appearReg, spec.talkB.restReg, !useSmall, appearDone);

  setHidden(form.controlByReg(spec.talkS.containerReg), !useSmall);
  setHidden(form.controlByReg(spec.talkS.closeReg), true);
  setHidden(form.controlByReg(spec.talkS.textReg), !useSmall);
  syncPair(form, spec.talkS.appearReg, spec.talkS.restReg, useSmall, appearDone);

  const timerOn = state.timerActive;
  setHidden(form.controlByReg(spec.timer.closeReg), !(timerOn && state.closing));
  setHidden(form.controlByReg(spec.timer.numReg), !timerOn);
  syncPair(form, spec.timer.appearReg, spec.timer.restReg, timerOn && !state.closing, appearDone);

  const intuShown = isIntuitionShown(state);
  const timed = intuShown && timerOn;
  if (spec.intuIcon.containerReg !== null) setHidden(form.controlByReg(spec.intuIcon.containerReg), !intuShown);
  setHidden(form.controlByReg(spec.intuIcon.timedReg), !timed);
  syncPair(form, spec.intuIcon.appearReg, spec.intuIcon.restReg, intuShown && !timerOn, appearDone);

  setHidden(form.controlByReg(spec.intuPlate.timedReg), !timed);
  syncPair(form, spec.intuPlate.appearReg, spec.intuPlate.restReg, intuShown && !timerOn, appearDone);
  setHidden(form.controlByReg(spec.intuCountReg), !isIntuitionCountShown(state));
}

/** Resolve an image entry (`{ drawable, w, h }`) from the optional assets adapter. */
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

/** Paint + emit one text op using `cflUiAnchoredBox` and inherited `arg.clip`. */
function emitText(arg, spec, textSpec) {
  const font = textSpec.font;
  const box = cflUiAnchoredBox(textSpec.anchorBox, textSpec.align, textSpec.valign);
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  const wrappedLines = wrapRop5TextLines(arg?.ctx, textSpec.text, box[2], font);
  if (arg?.ctx && typeof arg.ctx.fillText === 'function') {
    paintRop5TextBlock(arg.ctx, {
      text: textSpec.text, font, x: box[0], y: box[1], w: box[2], h: box[3],
      fill: textSpec.fill, outline: textSpec.outline, align: textSpec.align, valign: textSpec.valign, wrap: true,
    });
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'text',
    formId: arg?.form?.formId ?? spec.formId,
    role: textSpec.role,
    panel: textSpec.panel,
    text: textSpec.text,
    box,
    rect: { x: box[0], y: box[1], w: box[2], h: box[3] },
    x: box[0], y: box[1], w: box[2], h: box[3],
    anchorX: textSpec.anchorBox[0],
    align: textSpec.align,
    fontSlot: font.id,
    fontSize: font.size,
    lineHeight: font.height,
    baselineOffset: font.baselineOffset,
    color: textSpec.fill,
    fill: textSpec.fill,
    outlineColor: textSpec.outline,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip,
    wrappedLines: [...wrappedLines],
  });
}

/** Paint `SET_1183` bitmap intuition count digits and optional `+` glyph. */
function paintIntuitionDrawables(arg, panelX, panelY, count, clamped) {
  const ctx2d = arg?.ctx;
  if (!ctx2d || typeof ctx2d.drawImage !== 'function' || !arg?.assets) return;
  const text = String(clamped);
  const totalW = text.length * INTU_DIGIT_W;
  const startX = panelX + Math.trunc((INTU_BOX_W - totalW) / 2);
  if (count > INTU_MAX_VAL) {
    const plus = resolveImageEntry(arg.assets, INTU_SET_NO, INTU_PLUS_IMG);
    if (plus?.drawable) {
      ctx2d.drawImage(plus.drawable, startX + totalW + 1, panelY, plus.w || INTU_PLUS_W, plus.h || INTU_DIGIT_H);
    }
  }
  const strip = resolveImageEntry(arg.assets, INTU_SET_NO, INTU_BASE_IMG);
  if (!strip?.drawable) return;
  for (let i = 0; i < text.length; i += 1) {
    const digit = text.charCodeAt(i) - 0x30;
    if (digit < 0 || digit > 9) continue;
    ctx2d.drawImage(
      strip.drawable, digit * INTU_DIGIT_W, 0, INTU_DIGIT_W, INTU_DIGIT_H,
      startX + i * INTU_DIGIT_W, panelY, INTU_DIGIT_W, INTU_DIGIT_H,
    );
  }
}

/** Emit the `SET_1183` intuition count (`+` glyph first when `count > 99`, then number op). */
function emitIntuitionCount(arg, spec, state) {
  if (!isIntuitionCountShown(state)) return;
  const count = /** @type {number} */ (state.intuitionCount);
  const clamped = Math.min(INTU_MAX_VAL, count);
  const rect = arg?.sender?.rect ?? { x: 900, y: spec.rowCount >= 3 ? 79 : 99, w: 60, h: 27 };
  paintIntuitionDrawables(arg, rect.x, rect.y, count, clamped);
  if (typeof arg?.traceSink !== 'function') return;
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  const formId = arg?.form?.formId ?? spec.formId;
  const text = String(clamped);
  const totalW = text.length * INTU_DIGIT_W;
  const startX = rect.x + Math.trunc((INTU_BOX_W - totalW) / 2);
  if (count > INTU_MAX_VAL) {
    arg.traceSink({
      kind: 'image',
      formId,
      role: 'choice-intuition-plus',
      panel: 'pnlIntuitionItem_Count',
      setNo: INTU_SET_NO,
      imgNo: INTU_PLUS_IMG,
      x: startX + totalW + 1,
      y: rect.y,
      w: INTU_PLUS_W,
      h: INTU_DIGIT_H,
      srcRect: [0, 0, INTU_PLUS_W, INTU_DIGIT_H],
      alpha: cflUiAlphaByte(1),
      blend: cflUiBlendMode(null),
      flip: false,
      align: 9,
      clip: [...clip],
    });
  }
  const numBox = [rect.x + 1, rect.y, INTU_BOX_W, INTU_DIGIT_H];
  const displayText = count > INTU_MAX_VAL ? '99+' : text;
  arg.traceSink({
    kind: 'number',
    formId,
    role: 'choice-intuition-count',
    panel: 'pnlIntuitionItem_Count',
    box: numBox,
    rect: { x: numBox[0], y: numBox[1], w: numBox[2], h: numBox[3] },
    x: numBox[0], y: numBox[1], w: numBox[2], h: numBox[3],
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

/** Emit one timer digit or colon image op (canonical `rop5-draw-trace-v1`). */
function emitTimerGlyph(arg, spec, imgNo, sx, x, y, w, h, clip) {
  const entry = resolveImageEntry(arg?.assets, TIMER_DIGIT_SET, imgNo);
  if (entry?.drawable && arg?.ctx && typeof arg.ctx.drawImage === 'function') {
    arg.ctx.drawImage(entry.drawable, sx, 0, w, h, x, y, w, h);
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'image',
    formId: arg?.form?.formId ?? spec.formId,
    role: imgNo === TIMER_COLON_IMG ? 'choice-timer-colon' : 'choice-timer-digit',
    panel: 'pnlTimerNum',
    setNo: TIMER_DIGIT_SET,
    imgNo,
    x, y, w, h,
    srcRect: [sx, 0, w, h],
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip: [...clip],
  });
}

/** Paint + emit `mm:ss:cc` timer digits when `11:0` rest sprite is visible. */
function emitTimerDigits(arg, form, spec, state) {
  if (!state.timerActive || state.timerMs === null) return;
  if (!isVisibleCtrl(form.controlByReg(spec.timer.restReg))) return;
  const rect = arg?.sender?.rect ?? { x: 419, y: 8, w: 123, h: 28 };
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  let remaining = Math.max(0, Math.trunc(state.timerMs));
  let x = rect.x;
  for (let g = 0; g < 3; g += 1) {
    if (g > 0) x += TIMER_COLON_GAP;
    const div = TIMER_DIVISORS[g];
    const group = Math.floor(remaining / div);
    remaining -= group * div;
    const tens = Math.min(9, Math.floor(group / 10));
    const ones = group % 10;
    emitTimerGlyph(arg, spec, TIMER_DIGIT_IMG, tens * TIMER_DIGIT_W, x, rect.y, TIMER_DIGIT_W, TIMER_DIGIT_H, clip);
    emitTimerGlyph(arg, spec, TIMER_DIGIT_IMG, ones * TIMER_DIGIT_W, x + TIMER_DIGIT_STEP, rect.y, TIMER_DIGIT_W, TIMER_DIGIT_H, clip);
    if (g < 2) {
      x += TIMER_GROUP_W;
      emitTimerGlyph(arg, spec, TIMER_COLON_IMG, 0, x, rect.y, TIMER_COLON_W, TIMER_DIGIT_H, clip);
    }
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

/** Wire row, info, and intuition release-inside keypress callbacks. */
function wireSelectInput(form, spec, choices, opts) {
  spec.rows.forEach((row, idx) => {
    wireKeypress(form, row.touchReg, () => {
      if (!choices[idx]?.visible) return;
      if (typeof opts.onSelect === 'function') opts.onSelect(idx);
    });
    wireKeypress(form, row.intuTouchReg, () => {
      if (!choices[idx]?.visible) return;
      if (typeof opts.onIntuition === 'function') opts.onIntuition(idx);
    });
  });
  wireKeypress(form, spec.info.touchReg, () => {
    if (typeof opts.onInfo === 'function') opts.onInfo({ panel: 'pnlInfoBut', regIndex: spec.info.touchReg });
  });
}

/** Wire genuine `SPRITE_END` transitions for every `[appearReg, restReg]` pair. */
function wireAppearTransitions(form, appearPairs, appearDone, isStillActive) {
  for (const [appearReg, restReg] of appearPairs) {
    form.setEventHandler(appearReg, CFL_UI_EVENT.SPRITE_END, () => {
      if (appearDone.has(appearReg)) return false;
      appearDone.add(appearReg);
      const appearCtrl = form.controlByReg(appearReg);
      const restCtrl = form.controlByReg(restReg);
      setHidden(appearCtrl, true);
      stopPlaying(appearCtrl);
      if (isStillActive(appearReg)) {
        setHidden(restCtrl, false);
        ensurePlaying(restCtrl);
      }
      return true;
    });
    form.setEventHandler(restReg, CFL_UI_EVENT.SPRITE_END, () => false);
  }
}

/** @param {any} value @returns {number} truncated integer (0 when non-finite). */
function truncInt(value) {
  return Number.isFinite(value) ? Math.trunc(value) : 0;
}

/** @param {any} assets @param {any} setNo @returns {any} parsed sprite set. */
function resolveSpriteSet(assets, setNo) {
  if (!assets || setNo === null || setNo === undefined) return null;
  if (typeof assets === 'function') return assets(setNo) ?? null;
  if (typeof assets.spriteSet === 'function') return assets.spriteSet(setNo) ?? null;
  if (typeof assets.get === 'function') return assets.get(setNo) ?? null;
  return typeof assets === 'object' ? (assets[setNo] ?? null) : null;
}

/** @param {any} result @returns {any} drawable (unwraps `{ drawable, w, h }`). */
function unwrapDrawable(result) {
  if (!result) return null;
  return typeof result === 'object' && 'drawable' in result ? (result.drawable ?? null) : result;
}

/** Resolve one sprite part drawable from common asset adapters. */
function resolvePartDrawable(assets, setNo, imgNo) {
  if (!assets) return null;
  const lookups = [
    () => (typeof assets === 'function' ? assets(setNo, imgNo) : null),
    () => assets.spriteImage?.(setNo, imgNo),
    () => assets.imageAt?.(setNo, imgNo),
    () => assets.image?.(imgNo),
    () => assets.image?.(setNo, imgNo),
  ];
  for (const lookup of lookups) {
    try {
      const drawable = unwrapDrawable(lookup());
      if (drawable) return drawable;
    } catch {
      continue;
    }
  }
  return null;
}

/** @param {any} drawable @returns {{ w: number, h: number }} */
function drawableSize(drawable) {
  const w = drawable?.width ?? drawable?.w;
  const h = drawable?.height ?? drawable?.h;
  return {
    w: Number.isFinite(w) && w > 0 ? Math.trunc(w) : 0,
    h: Number.isFinite(h) && h > 0 ? Math.trunc(h) : 0,
  };
}

/** Build the per-part size and drawable maps for one sprite frame. */
function collectFramePartImages(set, frameIdx, assets, setNo) {
  const images = new Map();
  const drawables = new Map();
  const frame = set?.frames?.[frameIdx];
  if (!frame) return { images, drawables };
  for (const part of frame.parts ?? []) {
    const drawable = resolvePartDrawable(assets, setNo, part.image);
    drawables.set(part.image, drawable);
    images.set(part.image, drawable ? drawableSize(drawable) : null);
  }
  return { images, drawables };
}

/** @param {any} set @param {any} dataIdx @returns {any} sprite data entry. */
function resolveSpriteData(set, dataIdx) {
  if (!set) return null;
  const entry = set.spriteDatas?.[dataIdx] ?? set.datas?.[dataIdx];
  if (entry) return entry;
  return Array.isArray(set.cuts) ? set : null;
}

/** @param {any} ctrl @returns {{ x: number, y: number }} */
function controlOrigin(ctrl) {
  const ox = Number.isFinite(ctrl.originOffsetX) ? ctrl.originOffsetX : 0;
  const oy = Number.isFinite(ctrl.originOffsetY) ? ctrl.originOffsetY : 0;
  return { x: ctrl.rect.x + ox, y: ctrl.rect.y + oy };
}

/** Plan a sprite leaf's live animated cut so trace preserves native zero-alpha parts. */
function planLiveSpriteFrame(ctrl, assets) {
  const setNo = ctrl?.spriteSetId;
  const dataIdx = ctrl?.spriteIndex;
  if (setNo == null || dataIdx == null) return null;
  const set = resolveSpriteSet(assets, setNo);
  const data = resolveSpriteData(set, dataIdx);
  if (!data || !Array.isArray(data.cuts)) return null;
  const cutIdx = Number.isInteger(ctrl.anim?.cutIdx) ? ctrl.anim.cutIdx : 0;
  const cut = data.cuts[cutIdx];
  if (!cut) return null;
  const pt = controlOrigin(ctrl);
  const cutPlan = /** @type {any} */ (describeRoP5Cut(set, pt, cut, { set: setNo, dataUnknown1: data.unknown1 ?? 0 }));
  if (!cutPlan) return null;
  const built = collectFramePartImages(set, cutPlan.frameIdx, assets, setNo);
  const framePlan = describeRoP5Frame(set, cutPlan.frameIdx, {
    mode: 'fx', set: setNo, fx: cutPlan.fx, flipXbit: cutPlan.flipXbit, pt, extra: cutPlan.cutExtra, images: built.images,
  });
  return framePlan ? { setNo, dataIdx, cutIdx, framePlan, drawables: built.drawables } : null;
}

/** Compute effective 0..1 alpha for one sprite part without dropping zero-alpha trace ops. */
function spritePartAlpha(ctrl, part) {
  const base = Number.isFinite(ctrl?.alpha) ? ctrl.alpha : 1;
  const fxAlpha = Number.isFinite(part?.fx?.alpha) ? part.fx.alpha : 100;
  return Math.min(1, Math.max(0, base * (fxAlpha / 100)));
}

/** Emit canonical trace ops for every part of a planned sprite frame (including alpha 0). */
function emitSpriteFrameTrace(arg, spec, ctrl, planned) {
  if (typeof arg?.traceSink !== 'function') return;
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  const formId = arg?.form?.formId ?? spec.formId;
  for (const part of planned.framePlan.parts) {
    arg.traceSink({
      kind: 'sprite',
      formId,
      setNo: planned.setNo,
      dataIdx: planned.dataIdx,
      cutIdx: planned.cutIdx,
      imgNo: part.image,
      x: part.x,
      y: part.y,
      w: part.imgW,
      h: part.imgH,
      srcRect: [0, 0, truncInt(part.imgW), truncInt(part.imgH)],
      alpha: cflUiAlphaByte(spritePartAlpha(ctrl, part)),
      blend: cflUiBlendMode(part.fx?.blend),
      flip: Boolean(part.flip),
      clip: [...clip],
    });
  }
}

/** Intercept intuition rest sprites at stage 0 so trace matches native Z-order with alpha-0 parts. */
function wireIntuitionRestDraw(form, spec) {
  for (const row of spec.rows) {
    form.setEventHandler(row.intu.restReg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage !== 0) return false;
      const ctrl = arg?.sender;
      const planned = planLiveSpriteFrame(ctrl, arg?.assets);
      if (!planned) return false;
      const ctx = arg?.ctx;
      if (ctx && typeof ctx.drawImage === 'function' && typeof ctx.save === 'function' && typeof ctx.restore === 'function') {
        paintRoP5Frame(ctx, planned.framePlan, { image: (i) => planned.drawables.get(i) ?? null });
      }
      emitSpriteFrameTrace(arg, spec, ctrl, planned);
      return true;
    });
  }
}

/** Wire per-panel stage-1 DRAW hooks in native tree order (pure draw). */
function wireSelectDraw(form, spec, choices, state) {
  wireIntuitionRestDraw(form, spec);
  spec.rows.forEach((row, idx) => {
    form.setEventHandler(row.textReg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage !== 1) return false;
      const entry = choices[idx];
      if (!entry?.visible || entry.text === '') return false;
      const colors = choiceRowColors({
        rowVisible: true,
        pressed: state.pressedIndex === idx,
        selected: state.selectedIndex === idx,
        firstAns: entry.firstAns,
      });
      if (!colors) return false;
      const view = viewSize(form);
      const font = rop5FontSlot(0, isRoP5SmallUi(view.width, view.height));
      const rect = arg?.sender?.rect ?? { x: -159, y: 171, w: 1280, h: 57 };
      emitText(arg, spec, {
        role: `choice-ans-${idx}`,
        panel: `pnlAns${idx}Text`,
        text: entry.text,
        anchorBox: [rect.x + Math.trunc(rect.w / 2), rect.y + Math.trunc(rect.h / 2), rect.w, font.height],
        align: 'center',
        valign: 'middle',
        font,
        fill: abgrToHex(colors.fill),
        outline: abgrToHex(colors.outline),
      });
      return false;
    });
  });

  const wireQuestion = (reg, panelName) => {
    form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage !== 1 || state.question === '') return false;
      const view = viewSize(form);
      const font = rop5FontSlot(0, isRoP5SmallUi(view.width, view.height));
      const rect = arg?.sender?.rect ?? { x: 71, y: 478, w: 839, h: 117 };
      emitText(arg, spec, {
        role: 'choice-question',
        panel: panelName,
        text: state.question,
        anchorBox: [rect.x, rect.y, rect.w, font.height],
        align: 'left',
        valign: 'top',
        font,
        fill: '#ffffff',
        outline: '#000000',
      });
      return false;
    });
  };
  wireQuestion(spec.talkB.textReg, 'pnlTalkBox_B');
  wireQuestion(spec.talkS.textReg, 'pnlTalkBox_S');

  form.setEventHandler(spec.timer.numReg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) emitTimerDigits(arg, form, spec, state);
    return false;
  });
  form.setEventHandler(spec.intuCountReg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) emitIntuitionCount(arg, spec, state);
    return false;
  });
}

/** Check whether an appear reg's rest partner is still allowed to show on wrap. */
function isAppearPartnerActive(spec, choices, state, appearReg) {
  for (let i = 0; i < spec.rows.length; i += 1) {
    const row = spec.rows[i];
    if (appearReg === row.appearReg) {
      return Boolean(choices[i]?.visible) && state.pressedIndex !== i
        && state.selectedIndex !== i && !(state.closing && state.selectedIndex !== null);
    }
    if (appearReg === row.intu.appearReg) {
      return Boolean(choices[i]?.visible) && isIntuitionShown(state) && !state.timerActive;
    }
  }
  if (appearReg === spec.info.appearReg) return !state.infoPressed;
  if (appearReg === spec.talkB.appearReg) return state.talkBox !== 'S';
  if (appearReg === spec.talkS.appearReg) return state.talkBox === 'S';
  if (appearReg === spec.timer.appearReg) return state.timerActive && !state.closing;
  if (appearReg === spec.intuIcon.appearReg || appearReg === spec.intuPlate.appearReg) {
    return isIntuitionShown(state) && !state.timerActive;
  }
  return false;
}

/** Apply a partial state patch onto the mutable adapter state object. */
function applyStatePatch(state, patch, rowCount) {
  if ('question' in patch) state.question = textOf(patch.question);
  if ('talkBox' in patch) state.talkBox = patch.talkBox === 'S' ? 'S' : 'B';
  if ('timerActive' in patch) state.timerActive = Boolean(patch.timerActive);
  if ('timerMs' in patch) state.timerMs = normalizeTimerMs(patch.timerMs);
  if ('timerSec' in patch) {
    state.timerMs = Number.isFinite(patch.timerSec) ? normalizeTimerMs(Math.round(patch.timerSec * 1000)) : null;
  }
  if ('intuitionCount' in patch) state.intuitionCount = normalizeIntuitionCount(patch.intuitionCount);
  if ('intuition' in patch) {
    if (typeof patch.intuition === 'boolean') state.showIntuition = patch.intuition;
    else state.intuitionCount = normalizeIntuitionCount(patch.intuition);
  }
  if ('showIntuition' in patch) state.showIntuition = typeof patch.showIntuition === 'boolean' ? patch.showIntuition : null;
  if ('infoPressed' in patch) state.infoPressed = Boolean(patch.infoPressed);
  if ('pressedIndex' in patch) state.pressedIndex = normalizeRowIndex(patch.pressedIndex, rowCount);
  if ('selectedIndex' in patch) state.selectedIndex = normalizeRowIndex(patch.selectedIndex, rowCount);
  if ('closing' in patch) state.closing = Boolean(patch.closing);
}

/**
 * Create an in-game Choice Select adapter (Form 18 or 19) over a fresh cfl-ui form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_17.bin` or `1_18.bin`
 * @param {{ surface?: any, formId?: number, choices?: any[], question?: string, talkBox?: 'B' | 'S', timerActive?: boolean, timerMs?: number | null, timerSec?: number | null, intuitionCount?: number | null, intuition?: number | boolean | null, showIntuition?: boolean | null, pressedIndex?: number | null, selectedIndex?: number | null, closing?: boolean, infoPressed?: boolean, onSelect?: ((index: number) => void) | null, onInfo?: ((arg: any) => void) | null, onCancel?: ((arg: any) => void) | null, onIntuition?: ((index: number) => void) | null }} [opts]
 * @returns {{ form: any, setChoices: (next: any[]) => void, getChoices: () => any[], setState: (patch: any) => void, getState: () => any, setPressedIndex: (idx: number | null) => void }}
 */
export function createCflUiSelectForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const spec = resolveSelectSpec(form, o);
  const choices = normalizeChoiceList(o.choices, spec.rowCount);
  const appearDone = new Set();
  const state = {
    question: textOf(o.question ?? ''),
    talkBox: o.talkBox === 'S' ? 'S' : 'B',
    timerActive: initialTimerActive(o),
    timerMs: initialTimerMs(o),
    intuitionCount: initialIntuitionCount(o),
    showIntuition: initialShowIntuition(o),
    infoPressed: Boolean(o.infoPressed),
    pressedIndex: normalizeRowIndex(o.pressedIndex ?? null, spec.rowCount),
    selectedIndex: normalizeRowIndex(o.selectedIndex ?? null, spec.rowCount),
    closing: Boolean(o.closing),
  };
  const appearPairs = collectAppearPairs(spec);

  const syncVisibility = () => {
    spec.rows.forEach((row, idx) => syncRow(form, row, idx, choices, state, appearDone));
    syncChrome(form, spec, state, appearDone);
  };

  syncSpriteClips(form);
  wireSelectInput(form, spec, choices, o);
  wireAppearTransitions(form, appearPairs, appearDone, (reg) => isAppearPartnerActive(spec, choices, state, reg));
  wireSelectDraw(form, spec, choices, state);
  syncVisibility();
  for (const [appearReg] of appearPairs) {
    if (isAppearPartnerActive(spec, choices, state, appearReg)) ensurePlaying(form.controlByReg(appearReg));
  }

  return {
    form,
    setChoices(next) {
      const normalized = normalizeChoiceList(Array.isArray(next) ? next : [], spec.rowCount);
      for (let i = 0; i < spec.rowCount; i += 1) choices[i] = normalized[i];
      syncVisibility();
    },
    getChoices() {
      return choices.map((entry) => ({ ...entry }));
    },
    setState(patch) {
      if (patch && typeof patch === 'object') applyStatePatch(state, patch, spec.rowCount);
      syncVisibility();
    },
    getState() {
      return {
        formId: spec.formId,
        rowCount: spec.rowCount,
        question: state.question,
        talkBox: state.talkBox,
        timerActive: state.timerActive,
        timerMs: state.timerMs,
        intuitionCount: state.intuitionCount,
        showIntuition: state.showIntuition,
        infoPressed: state.infoPressed,
        pressedIndex: state.pressedIndex,
        selectedIndex: state.selectedIndex,
        closing: state.closing,
      };
    },
    setPressedIndex(idx) {
      state.pressedIndex = normalizeRowIndex(idx, spec.rowCount);
      syncVisibility();
    },
  };
}
