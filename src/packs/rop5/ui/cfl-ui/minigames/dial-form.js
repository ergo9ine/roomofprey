// @ts-check
/** RoP5 `cfl-ui` minigame adapter: Dial-Lock (Form 42, `1_41.bin`).
 *
 * Non-singleton per-call `createCflUiForm` wrapper for `cMiniGame_DialLock`:
 * - Default settled state (`phase: 'idle'`, `slotCount: 4`, `angle: 0`) matches
 *   all 13 ops of `minigame_dial_42.json` at tick 45 under strict
 *   `compareTraces({ strict: true, coordTol: 0, alphaTol: 0 })`: fullscreen
 *   `#000000` alpha-128 scrim (`reg[0]`), `SET_459:24` frame under `SET_501:1`
 *   rotating dial face (`reg[1]` stage 1) under `SET_459:25` ring (multiply +
 *   overlay), `SET_459:31` 4-digit number box with centered FX scaleY (`reg[20]`,
 *   held stopped while untouched so genuine `anim.cutIdx` stays 0), and
 *   `SET_263:0` cancel cluster (hydrated from `SET_263:1` via `SPRITE_END`).
 * - Supports `idle`, `input`, `fade-in`, `success`, `fail`, `fade-out`, `done`
 *   and 2/3/4-digit number-box groups (`targetCode` / `digits` / `slotCount`).
 * - Release-inside `CFL_UI_EVENT.KEYPRESS` wiring on `reg[1]` (`onTurn`),
 *   `reg[40]` (`onConfirm`), and `reg[41]` (`onCancel`); `PRESS` never fires
 *   activation callbacks. `1_41.bin` has no dedicated reset or help button
 *   registers, so `onReset` and `onHelp` are accepted without binding to
 *   unrelated panels.
 * - Zero hardcoded `cutIdx` overrides; pure draw (never mutates `anim`,
 *   `idWord`, visibility, or adapter state).
 * @module ui/rop5/cfl-ui/minigames/dial-form
 */

import { roP5DialNumberData } from '../../../core/minigames/dial.js';
import { bindCflUiContact, CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from '../control.js';
import { createCflUiForm } from '../form.js';
import {
  cflUiAlphaByte,
  cflUiBlendMode,
  cflUiClipRect,
  cflUiIntersectClip,
  paintCflUiSprite,
} from '../index.js';
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING } from '../../forms.js';
import { describeRoP5Cut, describeRoP5Frame } from '../../../render/sprite.js';

const SCRIM_COLOR = '#000000';
const SCRIM_ALPHA_01 = 128 / 255;
const DIAL_IMG_SET = 501;
const DIAL_FACE_IMG_NO = 1;
const DIAL_FACE_FALLBACK = Object.freeze({ w: 311, h: 311 });
const DIAL_DIGIT_SPRITE_SET = 459;
const DIAL_DIGIT_STATIC_BASE = 4;

/** Form 42 (`1_41.bin`) register map. */
const REGS = Object.freeze({
  bgScrim: 0,
  dialFace: 1,
  num2: Object.freeze({ panel: 2, idle: 3, appear: 4, slots: Object.freeze([5, 6, 7, 8]) }),
  num3: Object.freeze({ panel: 9, idle: 10, appear: 11, slots: Object.freeze([12, 13, 14, 15, 16, 17]) }),
  num4: Object.freeze({ panel: 18, idle: 19, appear: 20, slots: Object.freeze([21, 22, 23, 24, 25, 26, 27, 28]) }),
  success: Object.freeze({ idle: 29, appear: 30, close: 31 }),
  fail: Object.freeze({ idle: 32, appear: 33, close: 34 }),
  cancel: Object.freeze({ idle: 35, appear: 36, close: 37, pressed: 38 }),
  touchRoot: 39,
  touchAll: 40,
  cancelHit: 41,
  customStub: 42,
  foreOverlay: 43,
});

const NUM_GROUPS = Object.freeze({
  2: REGS.num2,
  3: REGS.num3,
  4: REGS.num4,
});

const APPEAR_PAIRS = Object.freeze([
  Object.freeze([REGS.num2.appear, REGS.num2.idle]),
  Object.freeze([REGS.num3.appear, REGS.num3.idle]),
  Object.freeze([REGS.num4.appear, REGS.num4.idle]),
  Object.freeze([REGS.success.appear, REGS.success.idle]),
  Object.freeze([REGS.fail.appear, REGS.fail.idle]),
  Object.freeze([REGS.cancel.appear, REGS.cancel.idle]),
]);

const VALID_PHASES = new Set(['idle', 'input', 'fade-in', 'success', 'fail', 'fade-out', 'done']);
const HIDE_CANCEL_PHASES = new Set(['success', 'fail', 'done']);

const PRESSED_ALIASES = Object.freeze({
  cancel: 'cancel',
  cancelbtn: 'cancel',
  pnlcancelbtn: 'cancel',
});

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

/** @param {any} ctrl @returns {boolean} */
function isVisibleCtrl(ctrl) {
  if (!ctrl) return false;
  if (typeof ctrl.isHidden === 'function') return !ctrl.isHidden();
  return (ctrl.idWord & ROP5_ID_HIDDEN) === 0;
}

/** @param {any} ctrl @returns {boolean} */
function isPlayingCtrl(ctrl) {
  if (!ctrl) return false;
  return (ctrl.idWord & ROP5_ID_PLAYING) !== 0;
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

/** @param {any} form @returns {{ width: number, height: number }} */
function viewSize(form) {
  const surf = form?.surface ?? { width: 960, height: 640 };
  return {
    width: Number.isFinite(surf.width) && surf.width > 0 ? Math.trunc(surf.width) : 960,
    height: Number.isFinite(surf.height) && surf.height > 0 ? Math.trunc(surf.height) : 640,
  };
}

/** @param {any} value @returns {string} */
function normalizePhase(value) {
  if (typeof value !== 'string') return 'idle';
  const key = value.trim().toLowerCase();
  return VALID_PHASES.has(key) ? key : 'idle';
}

/** @param {any} value @returns {string | null} */
function normalizePressed(value) {
  if (typeof value !== 'string') return null;
  const key = value.trim().toLowerCase();
  return PRESSED_ALIASES[key] ?? null;
}

/** @param {any} value @param {number} min @param {number} max @param {number} fallback @returns {number} */
function clampNumber(value, min, max, fallback) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

/** @param {any} value @returns {string} */
function normalizeColor(value) {
  if (typeof value !== 'string') return SCRIM_COLOR;
  const trimmed = value.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed.toLowerCase() : SCRIM_COLOR;
}

/** @param {any} values @returns {number[]} */
function normalizeIntArray(values) {
  if (!Array.isArray(values)) return [];
  return values.filter((v) => Number.isInteger(v));
}

/** @param {any} rawSlotCount @param {number[]} targetCode @returns {2 | 3 | 4} */
function resolveSlotCount(rawSlotCount, targetCode) {
  if (rawSlotCount === 2 || rawSlotCount === 3 || rawSlotCount === 4) return rawSlotCount;
  if (targetCode.length === 2 || targetCode.length === 3 || targetCode.length === 4) {
    return /** @type {2 | 3 | 4} */ (targetCode.length);
  }
  return 4;
}

/** @param {any} o @returns {any} */
function createInitialState(o) {
  const targetCode = normalizeIntArray(o.targetCode);
  return {
    phase: normalizePhase(o.phase ?? o.stage ?? 'idle'),
    angle: Number.isFinite(o.angle) ? Number(o.angle) : 0,
    targetCode,
    digits: normalizeIntArray(o.digits),
    numberSprites: Array.isArray(o.numberSprites) ? o.numberSprites : [],
    numberOffsetY: Number.isFinite(o.numberOffsetY) ? o.numberOffsetY : 0,
    slotCount: resolveSlotCount(o.slotCount, targetCode),
    stepIndex: Number.isInteger(o.stepIndex) && o.stepIndex >= 0 ? o.stepIndex : 0,
    fade: clampNumber(o.fade, 0, 100, 0),
    fadeColor: normalizeColor(o.fadeColor),
    pressedPanel: normalizePressed(o.pressedPanel ?? o.pressed ?? null),
  };
}

/** @param {any} state @param {any} patch */
function applyDialPatch(state, patch) {
  if ('angle' in patch && Number.isFinite(patch.angle)) state.angle = Number(patch.angle);
  if ('targetCode' in patch) state.targetCode = normalizeIntArray(patch.targetCode);
  if ('digits' in patch) state.digits = normalizeIntArray(patch.digits);
  if (Array.isArray(patch.numberSprites)) state.numberSprites = patch.numberSprites;
  if (Number.isFinite(patch.numberOffsetY)) state.numberOffsetY = patch.numberOffsetY;
  if ('slotCount' in patch) {
    state.slotCount = resolveSlotCount(patch.slotCount, state.targetCode);
  } else if ('targetCode' in patch) {
    state.slotCount = resolveSlotCount(undefined, state.targetCode);
  }
  if ('stepIndex' in patch && Number.isInteger(patch.stepIndex) && patch.stepIndex >= 0) {
    state.stepIndex = patch.stepIndex;
  }
}

/** @param {any} state @param {any} patch */
function applyStatePatch(state, patch) {
  if (!patch || typeof patch !== 'object') return;
  if ('phase' in patch || 'stage' in patch) state.phase = normalizePhase(patch.phase ?? patch.stage);
  applyDialPatch(state, patch);
  if ('fade' in patch) state.fade = clampNumber(patch.fade, 0, 100, state.fade);
  if ('fadeColor' in patch) state.fadeColor = normalizeColor(patch.fadeColor);
  if ('pressedPanel' in patch || 'pressed' in patch) {
    state.pressedPanel = normalizePressed(patch.pressedPanel ?? patch.pressed);
  }
}

/** @param {any} state @returns {any} */
function snapshotState(state) {
  return {
    phase: state.phase,
    angle: state.angle,
    targetCode: [...state.targetCode],
    digits: [...state.digits],
    slotCount: state.slotCount,
    stepIndex: state.stepIndex,
    fade: state.fade,
    fadeColor: state.fadeColor,
    pressedPanel: state.pressedPanel,
  };
}

/** Apply parent panel clip (intersected with surface) to every sprite control. */
function syncSpriteClips(form) {
  const view = viewSize(form);
  const surfaceClip = [0, 0, view.width, view.height];
  const visit = (/** @type {any} */ ctrl) => {
    if (!ctrl) return;
    if (ctrl.kind === 3 && ctrl.parent?.rect) {
      ctrl.clip = cflUiIntersectClip(ctrl.parent.rect, surfaceClip);
    }
    for (const child of ctrl.children ?? []) visit(child);
  };
  for (const root of form.roots ?? []) visit(root);
}

/** Hide one appear/idle/close sprite triple and stop playback. */
function hideTriple(form, group) {
  for (const reg of [group.appear, group.idle, group.close]) {
    const ctrl = form.controlByReg(reg);
    setHidden(ctrl, true);
    stopPlaying(ctrl);
  }
}

/** Sync one appear/idle sprite pair cleanly via `appearDone`. */
function syncAppearPair(form, appearReg, idleReg, enabled, holdAppearStopped, appearDone) {
  const appearCtrl = form.controlByReg(appearReg);
  const idleCtrl = form.controlByReg(idleReg);
  if (!enabled) {
    setHidden(appearCtrl, true);
    stopPlaying(appearCtrl);
    setHidden(idleCtrl, true);
    stopPlaying(idleCtrl);
    return;
  }
  const done = appearDone.has(appearReg);
  const wasAppearHidden = !isVisibleCtrl(appearCtrl);
  const wasAppearPlaying = isPlayingCtrl(appearCtrl);
  const wasIdleHidden = !isVisibleCtrl(idleCtrl);
  setHidden(appearCtrl, done);
  setHidden(idleCtrl, !done);
  if (done) {
    stopPlaying(appearCtrl);
    if (wasIdleHidden) ensurePlaying(idleCtrl);
    return;
  }
  stopPlaying(idleCtrl);
  if (holdAppearStopped) {
    stopPlaying(appearCtrl);
    return;
  }
  if (wasAppearHidden || !wasAppearPlaying) ensurePlaying(appearCtrl);
}

/** Sync 2/3/4-digit number box groups (`reg[2..28]`). */
function syncNumberBoxes(form, state, appearDone) {
  const showBoxes = state.phase !== 'fade-in' && state.phase !== 'done';
  const holdStopped = state.phase === 'idle';
  for (const count of /** @type {const} */ ([2, 3, 4])) {
    const group = NUM_GROUPS[count];
    const active = showBoxes && state.slotCount === count;
    setHidden(form.controlByReg(group.panel), !active);
    syncAppearPair(form, group.appear, group.idle, active, holdStopped, appearDone);
    for (const slotReg of group.slots) setHidden(form.controlByReg(slotReg), true);
  }
}

/** Sync success (`reg[29..31]`) and fail (`reg[32..34]`) verdict sprite clusters. */
function syncVerdicts(form, state, appearDone) {
  if (state.phase === 'success') {
    hideTriple(form, REGS.fail);
    setHidden(form.controlByReg(REGS.success.close), true);
    stopPlaying(form.controlByReg(REGS.success.close));
    syncAppearPair(form, REGS.success.appear, REGS.success.idle, true, false, appearDone);
    return;
  }
  if (state.phase === 'fail') {
    hideTriple(form, REGS.success);
    setHidden(form.controlByReg(REGS.fail.close), true);
    stopPlaying(form.controlByReg(REGS.fail.close));
    syncAppearPair(form, REGS.fail.appear, REGS.fail.idle, true, false, appearDone);
    return;
  }
  hideTriple(form, REGS.success);
  hideTriple(form, REGS.fail);
}

/** Sync cancel cluster (`reg[35..38]`). */
function syncCancelCluster(form, state, appearDone) {
  const group = REGS.cancel;
  const closeCtrl = form.controlByReg(group.close);
  const pressedCtrl = form.controlByReg(group.pressed);
  if (HIDE_CANCEL_PHASES.has(state.phase)) {
    for (const reg of [group.appear, group.idle, group.close, group.pressed]) {
      setHidden(form.controlByReg(reg), true);
      stopPlaying(form.controlByReg(reg));
    }
    return;
  }
  if (state.phase === 'fade-out') {
    const wasCloseHidden = !isVisibleCtrl(closeCtrl);
    for (const reg of [group.appear, group.idle, group.pressed]) {
      setHidden(form.controlByReg(reg), true);
      stopPlaying(form.controlByReg(reg));
    }
    setHidden(closeCtrl, false);
    if (wasCloseHidden) ensurePlaying(closeCtrl);
    return;
  }
  setHidden(closeCtrl, true);
  stopPlaying(closeCtrl);
  const pressed = state.pressedPanel === 'cancel';
  setHidden(pressedCtrl, !pressed);
  syncAppearPair(form, group.appear, group.idle, !pressed, false, appearDone);
}

/** Resolve one sprite set from common asset adapters. */
function resolveSpriteSet(assets, setNo) {
  if (!assets || !Number.isInteger(setNo)) return null;
  if (typeof assets === 'function') return assets(setNo) ?? null;
  if (typeof assets.spriteSet === 'function') return assets.spriteSet(setNo) ?? null;
  if (typeof assets.get === 'function') return assets.get(setNo) ?? null;
  return typeof assets === 'object' ? (assets[setNo] ?? null) : null;
}

/** Resolve one image entry `{ drawable, w, h }` from common asset adapters. */
function resolveImageEntry(assets, setNo, imgNo, preferSprite, fallback) {
  if (!assets) return fallback ? { drawable: null, w: fallback.w, h: fallback.h } : null;
  const first = preferSprite ? assets.spriteImage : assets.imageAt;
  const second = preferSprite ? assets.imageAt : assets.spriteImage;
  for (const fn of [first, second]) {
    if (typeof fn !== 'function') continue;
    let raw;
    try { raw = fn.call(assets, setNo, imgNo); } catch { continue; }
    if (!raw) continue;
    const drawable = typeof raw === 'object' && 'drawable' in raw ? raw.drawable : raw;
    const rawW = raw?.w ?? drawable?.width ?? drawable?.w;
    const rawH = raw?.h ?? drawable?.height ?? drawable?.h;
    if (Number.isFinite(rawW) && rawW > 0 && Number.isFinite(rawH) && rawH > 0) {
      return { drawable: drawable ?? null, w: Math.trunc(rawW), h: Math.trunc(rawH) };
    }
  }
  return fallback ? { drawable: null, w: fallback.w, h: fallback.h } : null;
}

/** Compute centered/top-left scaled destination box for one frame part. */
function scaledPartBox(part) {
  const srcW = Math.trunc(part.imgW ?? 0);
  const srcH = Math.trunc(part.imgH ?? 0);
  const fx = part?.fx;
  const sx = Number.isFinite(fx?.scaleX) ? fx.scaleX : 100;
  const sy = Number.isFinite(fx?.scaleY) ? fx.scaleY : 100;
  if (sx === 100 && sy === 100) return { x: part.x, y: part.y, w: srcW, h: srcH, srcW, srcH };
  const scaleTx = Array.isArray(fx?.transforms) ? fx.transforms.find((t) => t?.kind === 'scale') : null;
  const topLeft = scaleTx?.tag === 0x101;
  const dw = Math.round((srcW * sx) / 100);
  const dh = Math.round((srcH * sy) / 100);
  const x = topLeft ? part.x : Math.round(part.x - (dw - srcW) / 2);
  const y = topLeft ? part.y : Math.round(part.y - (dh - srcH) / 2);
  return { x, y, w: dw, h: dh, srcW, srcH };
}

/** Paint + emit one fullscreen solid rect op (pure draw). */
function emitFullscreenRect(arg, form, color, alpha01) {
  const view = viewSize(form);
  const box = [0, 0, view.width, view.height];
  const ctx = arg?.ctx;
  if (ctx && typeof ctx.fillRect === 'function') {
    const canSave = typeof ctx.save === 'function' && typeof ctx.restore === 'function';
    if (canSave) ctx.save();
    try {
      ctx.globalAlpha = alpha01;
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, view.width, view.height);
    } finally {
      if (canSave) ctx.restore();
    }
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'rect',
    formId: form.formId ?? 42,
    box,
    color,
    alpha: cflUiAlphaByte(alpha01),
    blend: cflUiBlendMode(null),
    clip: [...box],
  });
}

/** Paint + emit the rotating `SET_501:1` dial face image (pure draw). */
function emitDialFaceImage(arg, form, state) {
  const rect = arg?.sender?.rect ?? { x: 326, y: 196, w: 311, h: 311 };
  const entry = resolveImageEntry(arg?.assets, DIAL_IMG_SET, DIAL_FACE_IMG_NO, false, DIAL_FACE_FALLBACK);
  if (!entry) return;
  const x = Math.trunc(rect.x);
  const y = Math.trunc(rect.y);
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, form);
  const ctx = arg?.ctx;
  if (entry.drawable && ctx && typeof ctx.drawImage === 'function') {
    const canSave = typeof ctx.save === 'function' && typeof ctx.restore === 'function';
    if (canSave) ctx.save();
    try {
      ctx.globalAlpha = 1;
      if (state.angle !== 0 && typeof ctx.translate === 'function' && typeof ctx.rotate === 'function') {
        ctx.translate(x + entry.w / 2, y + entry.h / 2);
        ctx.rotate((state.angle * Math.PI) / 180);
        ctx.drawImage(entry.drawable, -entry.w / 2, -entry.h / 2, entry.w, entry.h);
      } else {
        ctx.drawImage(entry.drawable, x, y, entry.w, entry.h);
      }
    } finally {
      if (canSave) ctx.restore();
    }
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'image',
    formId: form.formId ?? 42,
    setNo: DIAL_IMG_SET,
    imgNo: DIAL_FACE_IMG_NO,
    x,
    y,
    w: entry.w,
    h: entry.h,
    srcRect: [0, 0, entry.w, entry.h],
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    align: 9,
    clip,
  });
}

/** Paint + emit a scaled number-box appear sprite without double emission. */
function emitScaledSprite(arg, form) {
  const ctrl = arg?.sender;
  const setNo = ctrl?.spriteSetId;
  const dataIdx = ctrl?.spriteIndex;
  const set = resolveSpriteSet(arg?.assets, setNo);
  const data = set?.spriteDatas?.[dataIdx] ?? set?.datas?.[dataIdx] ?? null;
  const cutIdx = Number.isInteger(ctrl?.anim?.cutIdx) ? ctrl.anim.cutIdx : 0;
  const cut = data?.cuts?.[cutIdx] ?? null;
  if (!set || !cut) return true;
  const pt = { x: ctrl.rect.x + (ctrl.originOffsetX ?? 0), y: ctrl.rect.y + (ctrl.originOffsetY ?? 0) };
  const cutPlan = /** @type {any} */ (describeRoP5Cut(set, pt, cut, { set: setNo, dataUnknown1: data.unknown1 ?? 0 }));
  const frame = cutPlan ? set.frames?.[cutPlan.frameIdx] : null;
  if (!cutPlan || !frame) return true;
  const images = new Map();
  const drawables = new Map();
  for (const part of frame.parts ?? []) {
    const entry = resolveImageEntry(arg?.assets, setNo, part.image, true, null);
    drawables.set(part.image, entry?.drawable ?? null);
    images.set(part.image, entry ? { w: entry.w, h: entry.h } : null);
  }
  const framePlan = describeRoP5Frame(set, cutPlan.frameIdx, {
    mode: 'fx', set: setNo, fx: cutPlan.fx, flipXbit: cutPlan.flipXbit, pt, extra: cutPlan.cutExtra, images,
  });
  if (!framePlan) return true;
  const clip = cflUiClipRect(arg?.clip ?? ctrl, form);
  paintScaledParts(arg, form, setNo, dataIdx, cutIdx, ctrl, framePlan.parts, drawables, clip);
  return true;
}

/** Draw and trace each visible scaled part of a frame plan. */
function paintScaledParts(arg, form, setNo, dataIdx, cutIdx, ctrl, parts, drawables, clip) {
  const ctx = arg?.ctx;
  const canSave = Boolean(ctx) && typeof ctx.save === 'function' && typeof ctx.restore === 'function';
  for (const part of parts) {
    if (part.fx && part.fx.alpha <= 0) continue;
    const box = scaledPartBox(part);
    const fxAlpha = Number.isFinite(part?.fx?.alpha) ? part.fx.alpha : 100;
    const alpha01 = Math.min(1, Math.max(0, (Number.isFinite(ctrl.alpha) ? ctrl.alpha : 1) * (fxAlpha / 100)));
    const blend = cflUiBlendMode(part.fx?.blend);
    const drawable = drawables.get(part.image);
    if (drawable && ctx && typeof ctx.drawImage === 'function') {
      if (canSave) ctx.save();
      try {
        ctx.globalAlpha = alpha01;
        if ('globalCompositeOperation' in ctx) ctx.globalCompositeOperation = blend;
        ctx.drawImage(drawable, box.x, box.y, box.w, box.h);
      } finally {
        if (canSave) ctx.restore();
      }
    }
    if (typeof arg?.traceSink !== 'function') continue;
    arg.traceSink({
      kind: 'sprite',
      formId: form.formId ?? 42,
      setNo,
      dataIdx,
      cutIdx,
      imgNo: part.image,
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h,
      srcRect: [0, 0, box.srcW, box.srcH],
      alpha: cflUiAlphaByte(alpha01),
      blend,
      flip: Boolean(part.flip),
      clip: [...clip],
    });
  }
}

/** The core provides one sprite per digit, including the blinking current pair. */
function emitInputDigits(arg, form, state, group, appearDone) {
  if (state.phase !== 'input' || !appearDone.has(group.appear)) return;
  if (state.numberSprites.length > 0) {
    const clip = cflUiClipRect(arg?.clip ?? arg?.sender, form);
    for (const [i, reg] of group.slots.entries()) {
      const sprite = state.numberSprites[i];
      const rect = form.controlByReg(reg)?.rect;
      if (!sprite || !rect) continue;
      const dest = { ...rect, y: rect.y + state.numberOffsetY };
      paintCflUiSprite(arg.ctx, arg.assets, DIAL_DIGIT_SPRITE_SET, roP5DialNumberData(sprite), sprite.cut, dest, {
        form, formId: form.formId, clip: cflUiIntersectClip(dest, clip), traceSink: arg.traceSink,
      });
    }
    return;
  }
  const maxSlots = Math.min(state.digits.length, group.slots.length);
  for (let i = 0; i < maxSlots; i += 1) {
    const digit = state.digits[i];
    if (digit < 0 || digit > 9) continue;
    const slotRect = form.controlByReg(group.slots[i])?.rect;
    if (!slotRect) continue;
    paintCflUiSprite(arg?.ctx ?? null, arg?.assets ?? null, DIAL_DIGIT_SPRITE_SET, DIAL_DIGIT_STATIC_BASE + digit, 0, slotRect, {
      form,
      formId: form.formId ?? 42,
      clip: arg?.clip ?? arg?.sender?.rect ?? null,
      traceSink: arg?.traceSink,
    });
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

/** Wire Form 42 release-inside keypress callbacks. */
function wireInputHandlers(form, o) {
  const routes = [
    [REGS.dialFace, 'cusDialProc', o.onTurn],
    [REGS.touchAll, 'pnlAllTouch', o.onConfirm],
    [REGS.cancelHit, 'pnlCancelBtn', o.onCancel],
  ];
  for (const [reg, panel, cb] of routes) {
    wireKeypress(form, reg, (arg) => {
      if (typeof cb === 'function') cb({ ...arg, panel, regIndex: reg });
    });
  }
}

/** Check whether an appear leg's rest partner should activate on `SPRITE_END`. */
function isAppearPartnerActive(state, appearReg) {
  if (appearReg === REGS.cancel.appear) {
    return !HIDE_CANCEL_PHASES.has(state.phase) && state.phase !== 'fade-out' && state.pressedPanel !== 'cancel';
  }
  if (appearReg === REGS.success.appear) return state.phase === 'success';
  if (appearReg === REGS.fail.appear) return state.phase === 'fail';
  const group = NUM_GROUPS[state.slotCount];
  return state.phase !== 'fade-in' && state.phase !== 'done' && appearReg === group.appear;
}

/** Wire appear -> idle `SPRITE_END` transitions (zero hardcoded cutIdx). */
function wireAppearHandlers(form, state, appearDone) {
  for (const [appearReg, idleReg] of APPEAR_PAIRS) {
    form.setEventHandler(appearReg, CFL_UI_EVENT.SPRITE_END, () => {
      if (appearDone.has(appearReg)) return false;
      appearDone.add(appearReg);
      const appearCtrl = form.controlByReg(appearReg);
      const idleCtrl = form.controlByReg(idleReg);
      setHidden(appearCtrl, true);
      stopPlaying(appearCtrl);
      if (isAppearPartnerActive(state, appearReg)) {
        setHidden(idleCtrl, false);
        ensurePlaying(idleCtrl);
      }
      return true;
    });
    form.setEventHandler(idleReg, CFL_UI_EVENT.SPRITE_END, () => false);
  }
}

/** Wire pure draw hooks for scrim rect, dial face, scaled number boxes, and fade overlay. */
function wireDrawHandlers(form, state, appearDone) {
  form.setEventHandler(REGS.bgScrim, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 0) emitFullscreenRect(arg, form, SCRIM_COLOR, SCRIM_ALPHA_01);
    return false;
  });
  form.setEventHandler(REGS.dialFace, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) emitDialFaceImage(arg, form, state);
    return false;
  });
  for (const count of /** @type {const} */ ([2, 3, 4])) {
    const group = NUM_GROUPS[count];
    form.setEventHandler(group.appear, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage !== 0) return false;
      return emitScaledSprite(arg, form);
    });
    form.setEventHandler(group.panel, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage === 1) emitInputDigits(arg, form, state, group, appearDone);
      return false;
    });
  }
  form.setEventHandler(REGS.foreOverlay, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1 && state.fade > 0) emitFullscreenRect(arg, form, state.fadeColor, state.fade / 100);
    return false;
  });
}

/**
 * Create a Dial-Lock minigame adapter (Form 42, `1_41.bin`) over a fresh `cfl-ui` form.
 * `1_41.bin` has no dedicated reset or help button registers, so `onReset` and `onHelp`
 * are accepted without binding to unrelated panels.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_41.bin`
 * @param {{
 *   surface?: any,
 *   phase?: string,
 *   stage?: string,
 *   angle?: number,
 *   targetCode?: number[],
 *   digits?: number[],
 *   numberSprites?: Array<{mode:number, digit:number, cut:number}>,
 *   numberOffsetY?: number,
 *   onContact?: ((arg: any) => boolean | void) | null,
 *   slotCount?: 2 | 3 | 4,
 *   stepIndex?: number,
 *   fade?: number,
 *   fadeColor?: string,
 *   pressedPanel?: string | null,
 *   pressed?: string | null,
 *   onTurn?: ((arg: any) => void) | null,
 *   onConfirm?: ((arg: any) => void) | null,
 *   onReset?: ((arg: any) => void) | null,
 *   onCancel?: ((arg: any) => void) | null,
 *   onHelp?: ((arg: any) => void) | null,
 * }} [opts]
 * @returns {{
 *   form: any,
 *   setState: (patch: Record<string, any>) => any,
 *   getState: () => any,
 *   setPressedPanel: (panel: string | null) => string | null,
 *   getPressedPanel: () => string | null,
 * }}
 */
export function createCflUiDialForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const state = createInitialState(o);
  const appearDone = new Set();

  const syncVisibility = () => {
    setHidden(form.controlByReg(REGS.bgScrim), false);
    setHidden(form.controlByReg(REGS.dialFace), false);
    setHidden(form.controlByReg(REGS.touchRoot), false);
    setHidden(form.controlByReg(REGS.touchAll), false);
    setHidden(form.controlByReg(REGS.cancelHit), HIDE_CANCEL_PHASES.has(state.phase));
    setHidden(form.controlByReg(REGS.customStub), true);
    setHidden(form.controlByReg(REGS.foreOverlay), false);
    syncNumberBoxes(form, state, appearDone);
    syncVerdicts(form, state, appearDone);
    syncCancelCluster(form, state, appearDone);
  };

  syncSpriteClips(form);
  wireInputHandlers(form, o);
  bindCflUiContact(form, REGS.touchAll, o.onContact);
  wireAppearHandlers(form, state, appearDone);
  wireDrawHandlers(form, state, appearDone);
  syncVisibility();

  const baseResize = form.resize;
  form.resize = (/** @type {number} */ w, /** @type {number} */ h) => {
    const changed = baseResize(w, h);
    if (changed) syncSpriteClips(form);
    return changed;
  };

  return {
    form,
    setState(patch) {
      applyStatePatch(state, patch);
      syncVisibility();
      return snapshotState(state);
    },
    getState() {
      return snapshotState(state);
    },
    setPressedPanel(panel) {
      state.pressedPanel = normalizePressed(panel);
      syncVisibility();
      return state.pressedPanel;
    },
    getPressedPanel() {
      return state.pressedPanel;
    },
  };
}
