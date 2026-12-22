// @ts-check
/** RoP5 `cfl-ui` minigame adapter: Roll / Combination Cylinder (Form 41, `1_40.bin`).
 *
 * Non-singleton per-call `createCflUiForm` wrapper for `cMiniGame_RollNumberLock`:
 * - Settled default (`phase: 'closing'`, `open: true`, `wheels: [0, 0, 0, 0]`,
 *   `wheelCount: 4`, `fade: 100`) reproduces the native 65-op frame at tick 45:
 *   BGLayer dim rect (alpha 128), `458:42` static frame (10 parts), four locked
 *   `458:30` wheel strips (40 parts total, cut 8, with center-pivoted `scaleY`
 *   applied to `img=20` and `img=12`), 8 animated dial arrows (`458:44`/`458:45`,
 *   cut 3), 2 side ornaments (`458:40`/`458:41`), `263:0` cancel cluster (3 parts,
 *   cut 18), and ForeLayer fade rect (alpha 255).
 * - Mutual exclusion between `458:42` (`reg=1` static frame) and `458:43`
 *   (`reg=2` opening plate) is preserved strictly via `CFL_UI_EVENT.SPRITE_END`
 *   (zero hardcoded `cutIdx` overrides).
 * - Cancel intro (`263:1` -> `263:0`) transitions strictly through `SPRITE_END`.
 * - Each wheel attaches a real `cfl-ui` Sprite child inside `reg=3..6` so
 *   `form.processTick` genuinely advances every wheel strip (`repeatMode: 2`
 *   for locked mode `458:30+digit`, `repeatMode: 0` otherwise).
 * - Activation callbacks (`onSpinWheel`, `onCancel`) fire strictly on
 *   `CFL_UI_TOUCH_TYPE.RELEASE_IN`; `PRESS` never activates.
 * - Draw hooks are strictly pure: repeated draws never mutate anim, idWord,
 *   visibility, or adapter state.
 * @module ui/rop5/cfl-ui/minigames/roll-form
 */

import { bindCflUiContact, CFL_UI_EVENT, CFL_UI_TOUCH_TYPE, createCflUiControl } from '../control.js';
import { createCflUiForm } from '../form.js';
import {
  cflUiAlphaByte,
  cflUiBlendMode,
  cflUiClipRect,
} from '../index.js';
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING } from '../../forms.js';
import {
  describeRoP5Cut,
  describeRoP5Frame,
  paintRoP5Frame,
} from '../../../render/sprite.js';
import {
  ROP5_ROLL_FORM_ID,
  ROP5_ROLL_MODE,
  ROP5_ROLL_SPRITE,
} from '../../../core/minigames/roll.js';

const MAX_WHEELS = 4;
const DIM_ALPHA01 = 0x32 / 100;
const VALID_PHASES = new Set(['opening', 'play', 'success', 'closing', 'closed']);

const REGS = Object.freeze({
  bgLayer: 0,
  frameStatic: 1,
  frameIntro: 2,
  wheelPanels: Object.freeze([3, 4, 5, 6]),
  cancelIdle: 7,
  cancelIntro: 8,
  cancelOutro: 9,
  cancelPressed: 10,
  touchLayer: 11,
  wheelTouch: Object.freeze([12, 13, 14, 15]),
  touchCancel: 16,
  foreLayer: 17,
});

const PRESSED_ALIASES = Object.freeze({
  cancel: 'pnlCancelBtn',
  pnlcancelbtn: 'pnlCancelBtn',
  pnltouch_cancel: 'pnlCancelBtn',
  wheel0: 'pnlTouch_RollNumber1',
  wheel1: 'pnlTouch_RollNumber1',
  wheel2: 'pnlTouch_RollNumber2',
  wheel3: 'pnlTouch_RollNumber3',
  wheel4: 'pnlTouch_RollNumber4',
  pnltouch_rollnumber1: 'pnlTouch_RollNumber1',
  pnltouch_rollnumber2: 'pnlTouch_RollNumber2',
  pnltouch_rollnumber3: 'pnlTouch_RollNumber3',
  pnltouch_rollnumber4: 'pnlTouch_RollNumber4',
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

/** @param {any} ctrl @returns {boolean} */
function isPlayingCtrl(ctrl) {
  return Boolean(ctrl) && (ctrl.idWord & ROP5_ID_PLAYING) !== 0;
}

/** @param {any} ctrl @returns {boolean} */
function isVisibleCtrl(ctrl) {
  if (!ctrl) return false;
  if (typeof ctrl.isHidden === 'function') return !ctrl.isHidden();
  return (ctrl.idWord & ROP5_ID_HIDDEN) === 0;
}

/** @param {any} form @returns {{ width: number, height: number }} */
function viewSize(form) {
  const surf = form?.surface ?? { width: 960, height: 640 };
  return {
    width: Number.isFinite(surf.width) && surf.width > 0 ? Math.trunc(surf.width) : 960,
    height: Number.isFinite(surf.height) && surf.height > 0 ? Math.trunc(surf.height) : 640,
  };
}

/** @param {any} value @returns {string | null} */
function normalizePressedPanel(value) {
  if (value === null || value === undefined) return null;
  const raw = String(value).trim();
  if (raw === '') return null;
  return PRESSED_ALIASES[raw] ?? PRESSED_ALIASES[raw.toLowerCase()] ?? null;
}

/** @param {any} value @returns {string | null} */
function normalizePhase(value) {
  if (typeof value !== 'string') return null;
  const key = value.trim().toLowerCase();
  return VALID_PHASES.has(key) ? key : null;
}

/** @param {any} value @returns {number} */
function normalizeWheelCount(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return MAX_WHEELS;
  return Math.min(MAX_WHEELS, Math.max(1, Math.trunc(n)));
}

/** @param {any} raw @returns {number} */
function normalizeDigit(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  const wrapped = Math.trunc(n) % 10;
  return wrapped < 0 ? wrapped + 10 : wrapped;
}

/** @param {any} raw @param {number[]} fallback @returns {number[]} */
function normalizeWheels(raw, fallback) {
  if (!Array.isArray(raw)) return [...fallback];
  return Array.from({ length: MAX_WHEELS }, (_, i) => normalizeDigit(raw[i] ?? fallback[i] ?? 0));
}

/** @param {any} raw @param {number} fallback @returns {number} */
function normalizeMode(raw, fallback) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const mode = Math.trunc(n);
  return mode >= 0 && mode <= 3 ? mode : fallback;
}

/** @param {any} raw @param {number} fallback @returns {number[]} */
function normalizeWheelModes(raw, fallback) {
  if (Array.isArray(raw)) {
    return Array.from({ length: MAX_WHEELS }, (_, i) => normalizeMode(raw[i], fallback));
  }
  return Array.from({ length: MAX_WHEELS }, () => fallback);
}

/** @param {string} phase @returns {number} */
function defaultFadeForPhase(phase) {
  if (phase === 'opening' || phase === 'closing' || phase === 'closed') return 100;
  return 0;
}

/** @param {any} value @param {string} phase @returns {number} */
function normalizeFade(value, phase) {
  const n = Number(value);
  if (Number.isFinite(n)) return Math.min(100, Math.max(0, Math.trunc(n)));
  return defaultFadeForPhase(phase);
}

/** @param {any} o @returns {any} */
function createInitialState(o) {
  const explicitPhase = normalizePhase(o.phase ?? o.stage);
  const hasOpen = typeof o.open === 'boolean';
  let phase = explicitPhase ?? 'closing';
  if (!explicitPhase && hasOpen) phase = o.open ? 'success' : 'play';
  const open = hasOpen ? o.open : (phase === 'success' || phase === 'closing' || phase === 'closed');
  const defaultMode = open ? ROP5_ROLL_MODE.LOCKED : ROP5_ROLL_MODE.IDLE;
  return {
    phase,
    open,
    wheels: normalizeWheels(o.wheels ?? o.digits, [0, 0, 0, 0]),
    wheelCount: normalizeWheelCount(o.wheelCount),
    wheelModes: normalizeWheelModes(o.wheelModes ?? o.modes, defaultMode),
    wheelCuts: o.wheelCuts ?? null,
    fade: normalizeFade(o.fade ?? o.fore, phase),
    cancelled: Boolean(o.cancelled),
    pressedPanel: normalizePressedPanel(o.pressedPanel ?? o.pressed ?? null),
  };
}

/** @param {any} state @param {any} patch */
function applyPhaseAndOpenPatch(state, patch) {
  const explicitPhase = 'phase' in patch || 'stage' in patch ? normalizePhase(patch.phase ?? patch.stage) : null;
  if (explicitPhase) {
    state.phase = explicitPhase;
    state.open = 'open' in patch
      ? Boolean(patch.open)
      : (explicitPhase === 'success' || explicitPhase === 'closing' || explicitPhase === 'closed');
    if (!('fade' in patch) && !('fore' in patch)) {
      state.fade = defaultFadeForPhase(explicitPhase);
    }
    return;
  }
  if ('open' in patch) {
    state.open = Boolean(patch.open);
    state.phase = state.open ? 'success' : 'play';
    if (!('fade' in patch) && !('fore' in patch)) {
      state.fade = defaultFadeForPhase(state.phase);
    }
  }
}

/** @param {any} state @param {any} patch @returns {{ phaseChanged: boolean, enteredOpening: boolean }} */
function applyStatePatch(state, patch) {
  if (!patch || typeof patch !== 'object') return { phaseChanged: false, enteredOpening: false };
  const prevPhase = state.phase;
  const prevOpen = state.open;
  applyPhaseAndOpenPatch(state, patch);
  if ('wheelCuts' in patch) state.wheelCuts = patch.wheelCuts;
  if ('wheelCount' in patch) state.wheelCount = normalizeWheelCount(patch.wheelCount);
  if ('wheels' in patch || 'digits' in patch) {
    state.wheels = normalizeWheels(patch.wheels ?? patch.digits, state.wheels);
  }
  if ('wheelModes' in patch || 'modes' in patch) {
    const defMode = state.open ? ROP5_ROLL_MODE.LOCKED : ROP5_ROLL_MODE.IDLE;
    state.wheelModes = normalizeWheelModes(patch.wheelModes ?? patch.modes, defMode);
  } else if (state.open !== prevOpen) {
    const nextMode = state.open ? ROP5_ROLL_MODE.LOCKED : ROP5_ROLL_MODE.IDLE;
    state.wheelModes = Array.from({ length: MAX_WHEELS }, () => nextMode);
  }
  if ('fade' in patch || 'fore' in patch) {
    state.fade = normalizeFade(patch.fade ?? patch.fore, state.phase);
  }
  if ('cancelled' in patch) state.cancelled = Boolean(patch.cancelled);
  if ('pressedPanel' in patch || 'pressed' in patch) {
    state.pressedPanel = normalizePressedPanel(patch.pressedPanel ?? patch.pressed);
  }
  return {
    phaseChanged: state.phase !== prevPhase,
    enteredOpening: state.phase === 'opening' && prevPhase !== 'opening',
  };
}

/** @param {any} assets @param {number} setNo @returns {any} */
function resolveSpriteSet(assets, setNo) {
  if (!assets) return null;
  if (typeof assets === 'function') return assets(setNo) ?? null;
  if (typeof assets.spriteSet === 'function') return assets.spriteSet(setNo) ?? null;
  if (typeof assets.get === 'function') return assets.get(setNo) ?? null;
  return typeof assets === 'object' ? (assets[setNo] ?? null) : null;
}

/** @param {any} result @returns {any} */
function unwrapDrawable(result) {
  if (!result) return null;
  if (typeof result === 'object' && 'drawable' in result) return result.drawable ?? null;
  return result;
}

/** @param {any} assets @param {number} setNo @param {number} imgNo @returns {any} */
function resolveSpriteImage(assets, setNo, imgNo) {
  if (!assets) return null;
  const thunks = [
    () => (typeof assets === 'function' ? assets(setNo, imgNo) : null),
    () => assets.spriteImage?.(setNo, imgNo),
    () => assets.imageAt?.(setNo, imgNo),
    () => assets.image?.(setNo, imgNo),
  ];
  for (const thunk of thunks) {
    let raw;
    try { raw = thunk(); } catch { continue; }
    const drawable = unwrapDrawable(raw);
    if (drawable) return drawable;
  }
  return null;
}

/** @param {any} drawable @returns {{ w: number, h: number }} */
function drawableDims(drawable) {
  const w = drawable?.width ?? drawable?.w;
  const h = drawable?.height ?? drawable?.h;
  return {
    w: Number.isFinite(w) && w > 0 ? Math.trunc(w) : 0,
    h: Number.isFinite(h) && h > 0 ? Math.trunc(h) : 0,
  };
}

/** Compute center-pivoted destination box matching native tag 0x100 scale. */
function scaledPartBox(part) {
  const sx = Number.isFinite(part.fx?.scaleX) ? part.fx.scaleX : 100;
  const sy = Number.isFinite(part.fx?.scaleY) ? part.fx.scaleY : 100;
  const srcW = Math.trunc(part.imgW);
  const srcH = Math.trunc(part.imgH);
  if (sx === 100 && sy === 100) {
    return { x: part.x, y: part.y, w: part.imgW, h: part.imgH, srcRect: [0, 0, srcW, srcH] };
  }
  const w = Math.round((part.imgW * sx) / 100);
  const h = Math.round((part.imgH * sy) / 100);
  const x = part.x + Math.round(part.imgW * (100 - sx) / 200);
  const y = part.y + Math.round(part.imgH * (100 - sy) / 200);
  return { x, y, w, h, srcRect: [0, 0, srcW, srcH] };
}

/** Paint + emit one wheel sprite cut with exact center-pivoted part scaling (pure draw). */
function paintWheelCut(arg, form, ctrl, activeClip, wheelCut) {
  const setNo = ROP5_ROLL_SPRITE.setNo;
  const dataIdx = ctrl.spriteIndex;
  if (dataIdx === null || dataIdx === undefined) return;
  const set = resolveSpriteSet(arg?.assets ?? null, setNo);
  const data = set?.spriteDatas?.[dataIdx] ?? set?.datas?.[dataIdx] ?? null;
  if (!data || !Array.isArray(data.cuts)) return;
  const cutIdx = wheelCut ?? ctrl.anim?.cutIdx ?? 0;
  const cut = data.cuts[cutIdx];
  if (!cut) return;
  const pt = { x: ctrl.rect.x, y: ctrl.rect.y };
  const cutPlan = /** @type {any} */ (describeRoP5Cut(set, pt, cut, { set: setNo, dataUnknown1: data.unknown1 ?? 0 }));
  if (!cutPlan) return;
  const frame = set.frames?.[cutPlan.frameIdx];
  if (!frame) return;
  const images = new Map();
  const drawables = new Map();
  for (const part of frame.parts ?? []) {
    const drawable = resolveSpriteImage(arg?.assets ?? null, setNo, part.image);
    drawables.set(part.image, drawable);
    images.set(part.image, drawable ? drawableDims(drawable) : null);
  }
  const framePlan = describeRoP5Frame(set, cutPlan.frameIdx, {
    mode: 'fx', set: setNo, fx: cutPlan.fx, flipXbit: cutPlan.flipXbit, pt, extra: cutPlan.cutExtra, images,
  });
  if (!framePlan) return;
  paintWheelFrame(arg?.ctx ?? null, framePlan, drawables, activeClip);
  if (typeof arg?.traceSink !== 'function') return;
  emitWheelParts(arg.traceSink, form, setNo, dataIdx, cutIdx, ctrl.alpha, framePlan.parts, activeClip);
}

/** Paint a planned wheel frame clipped to `activeClip` when `ctx` supports Canvas2D. */
function paintWheelFrame(ctx, framePlan, drawables, activeClip) {
  const canPaint = Boolean(ctx)
    && typeof ctx.drawImage === 'function'
    && typeof ctx.save === 'function'
    && typeof ctx.restore === 'function';
  if (!canPaint) return;
  const canClip = typeof ctx.beginPath === 'function'
    && typeof ctx.rect === 'function'
    && typeof ctx.clip === 'function';
  ctx.save();
  try {
    if (canClip) {
      ctx.beginPath();
      ctx.rect(activeClip[0], activeClip[1], activeClip[2], activeClip[3]);
      ctx.clip();
    }
    paintRoP5Frame(ctx, framePlan, { image: (i) => drawables.get(i) ?? null });
  } finally {
    ctx.restore();
  }
}

/** Emit canonical `sprite` trace ops for every visible part of a wheel frame. */
function emitWheelParts(traceSink, form, setNo, dataIdx, cutIdx, ctrlAlpha, parts, clip) {
  const baseAlpha = Number.isFinite(ctrlAlpha) ? ctrlAlpha : 1;
  for (const part of parts) {
    if (part.fx && part.fx.alpha <= 0) continue;
    const fxAlpha = Number.isFinite(part.fx?.alpha) ? part.fx.alpha : 100;
    const box = scaledPartBox(part);
    traceSink({
      kind: 'sprite',
      formId: form.formId ?? ROP5_ROLL_FORM_ID,
      setNo,
      dataIdx,
      cutIdx,
      imgNo: part.image,
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h,
      srcRect: box.srcRect,
      alpha: cflUiAlphaByte(baseAlpha * (fxAlpha / 100)),
      blend: cflUiBlendMode(part.fx?.blend),
      flip: Boolean(part.flip),
      clip: [...clip],
    });
  }
}

/** Attach one real Sprite child control per wheel draw panel (`reg=3..6`). */
function createWheelSprites(form) {
  /** @type {any[]} */
  const sprites = [];
  for (let i = 0; i < MAX_WHEELS; i += 1) {
    const panel = form.controlByReg(REGS.wheelPanels[i]);
    if (!panel) {
      sprites.push(null);
      continue;
    }
    const ctrl = createCflUiControl({
      kind: 3,
      kindName: 'Sprite',
      idWord: 0,
      id16: 0xffff,
      x: 0,
      y: 0,
      w: panel.rect.w,
      h: panel.rect.h,
      tail: {
        spriteSetId: ROP5_ROLL_SPRITE.setNo,
        spriteIndex: 0,
        spriteRepeatMode: 0,
        spriteAutoStart: false,
        originOffsetX: 0,
        originOffsetY: 0,
      },
    }, panel, form);
    ctrl.rect = { ...panel.rect };
    panel.children.push(ctrl);
    sprites.push(ctrl);
  }
  return sprites;
}

/** Synchronize wheel sprite positions after resize. */
function layoutWheelSprites(form, wheelSprites) {
  for (let i = 0; i < wheelSprites.length; i += 1) {
    const ctrl = wheelSprites[i];
    const panel = form.controlByReg(REGS.wheelPanels[i]);
    if (ctrl && panel?.rect) ctrl.rect = { ...panel.rect };
  }
}

/** Synchronize the 4 wheel panels and their Sprite child controls. */
function syncWheels(form, wheelSprites, state) {
  for (let i = 0; i < MAX_WHEELS; i += 1) {
    const panel = form.controlByReg(REGS.wheelPanels[i]);
    const ctrl = wheelSprites[i];
    const active = i < state.wheelCount;
    setHidden(panel, !active);
    if (!ctrl) continue;
    if (!active) {
      setHidden(ctrl, true);
      stopPlaying(ctrl);
      continue;
    }
    const mode = state.wheelModes[i] ?? ROP5_ROLL_MODE.IDLE;
    const digit = state.wheels[i] ?? 0;
    const dataIdx = ROP5_ROLL_SPRITE.bases[mode] + digit;
    const repeatMode = mode === ROP5_ROLL_MODE.LOCKED ? 2 : 0;
    const changed = ctrl.spriteIndex !== dataIdx || ctrl.repeatMode !== repeatMode;
    const wasHidden = !isVisibleCtrl(ctrl);
    setHidden(ctrl, false);
    if (changed) {
      ctrl.setSprite(ROP5_ROLL_SPRITE.setNo, dataIdx, 0);
      playFromStart(ctrl, repeatMode);
    } else if (wasHidden && !isPlayingCtrl(ctrl)) {
      playFromStart(ctrl, repeatMode);
    }
  }
}

/** Strictly mutually exclusive frame plate pair: `458:43` (intro) -> `458:42` (static). */
function syncFramePlates(form, animDone, restart) {
  const staticCtrl = form.controlByReg(REGS.frameStatic);
  const introCtrl = form.controlByReg(REGS.frameIntro);
  const done = animDone.has(REGS.frameIntro);
  setHidden(introCtrl, done);
  setHidden(staticCtrl, !done);
  if (done) {
    stopPlaying(introCtrl);
    if (restart || !isPlayingCtrl(staticCtrl)) playFromStart(staticCtrl, 0);
    return;
  }
  stopPlaying(staticCtrl);
  if (restart || !isPlayingCtrl(introCtrl)) playFromStart(introCtrl, 2);
}

/** Synchronize cancel cluster (`263:1` intro -> `263:0` idle, `263:2` outro, `263:4` pressed). */
function syncCancelCluster(form, state, animDone, restart) {
  const idleCtrl = form.controlByReg(REGS.cancelIdle);
  const introCtrl = form.controlByReg(REGS.cancelIntro);
  const outroCtrl = form.controlByReg(REGS.cancelOutro);
  const pressedCtrl = form.controlByReg(REGS.cancelPressed);
  if (state.phase === 'closing' && state.cancelled) {
    setHidden(idleCtrl, true);
    stopPlaying(idleCtrl);
    setHidden(introCtrl, true);
    stopPlaying(introCtrl);
    setHidden(pressedCtrl, true);
    setHidden(outroCtrl, false);
    if (restart || !isPlayingCtrl(outroCtrl)) playFromStart(outroCtrl, 1);
    return;
  }
  setHidden(outroCtrl, true);
  stopPlaying(outroCtrl);
  if (state.phase === 'play' && state.pressedPanel === 'pnlCancelBtn') {
    setHidden(idleCtrl, true);
    stopPlaying(idleCtrl);
    setHidden(introCtrl, true);
    stopPlaying(introCtrl);
    setHidden(pressedCtrl, false);
    return;
  }
  setHidden(pressedCtrl, true);
  const done = animDone.has(REGS.cancelIntro);
  setHidden(introCtrl, done);
  setHidden(idleCtrl, !done);
  if (done) {
    stopPlaying(introCtrl);
    if (restart || !isPlayingCtrl(idleCtrl)) playFromStart(idleCtrl, 0);
    return;
  }
  stopPlaying(idleCtrl);
  if (restart || !isPlayingCtrl(introCtrl)) playFromStart(introCtrl, 2);
}

/** Show touch layer and cancel touch panel only during `play` phase. */
function syncTouchLayer(form, state) {
  const live = state.phase === 'play';
  setHidden(form.controlByReg(REGS.touchLayer), !live);
  setHidden(form.controlByReg(REGS.touchCancel), !live);
  for (let i = 0; i < MAX_WHEELS; i += 1) {
    setHidden(form.controlByReg(REGS.wheelTouch[i]), !(live && i < state.wheelCount));
  }
}

/** Paint + emit one fullscreen black rect with `alpha01` (pure draw). */
function emitFullscreenRect(arg, form, alpha01) {
  const view = viewSize(form);
  const clip = [0, 0, view.width, view.height];
  if (arg?.ctx && typeof arg.ctx.fillRect === 'function') {
    const canSave = typeof arg.ctx.save === 'function' && typeof arg.ctx.restore === 'function';
    if (canSave) arg.ctx.save();
    try {
      arg.ctx.globalAlpha = alpha01;
      arg.ctx.fillStyle = '#000000';
      arg.ctx.fillRect(0, 0, view.width, view.height);
    } finally {
      if (canSave) arg.ctx.restore();
    }
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'rect',
    formId: form.formId ?? ROP5_ROLL_FORM_ID,
    box: [0, 0, view.width, view.height],
    color: '#000000',
    alpha: cflUiAlphaByte(alpha01),
    blend: cflUiBlendMode(null),
    clip,
  });
}

/** Wire pure stage-0 draw hooks for BG dim, wheel sprites, and ForeLayer fade. */
function wireDrawHandlers(form, state, wheelSprites) {
  form.setEventHandler(REGS.bgLayer, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 0) return false;
    emitFullscreenRect(arg, form, DIM_ALPHA01);
    return true;
  });

  for (const [i, ctrl] of wheelSprites.entries()) {
    if (!ctrl) continue;
    ctrl.setEventHandler(CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage !== 0) return false;
      const clip = cflUiClipRect(arg?.clip ?? ctrl.rect, form);
      paintWheelCut(arg, form, ctrl, clip, state.wheelCuts?.[i]);
      return true;
    });
  }

  form.setEventHandler(REGS.foreLayer, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 0) return false;
    emitFullscreenRect(arg, form, state.fade / 100);
    return true;
  });
}

/** Wire `SPRITE_END` transitions for opening plate (`458:43` -> `458:42`) and cancel intro (`263:1` -> `263:0`). */
function wireSpriteEndHandlers(form, state, animDone) {
  const pairs = [
    [REGS.frameIntro, REGS.frameStatic, () => true],
    [REGS.cancelIntro, REGS.cancelIdle, () => !(state.phase === 'closing' && state.cancelled) && state.pressedPanel !== 'pnlCancelBtn'],
  ];
  for (const [appearReg, idleReg, isActive] of pairs) {
    form.setEventHandler(/** @type {number} */ (appearReg), CFL_UI_EVENT.SPRITE_END, () => {
      if (animDone.has(appearReg)) return false;
      animDone.add(appearReg);
      const appearCtrl = form.controlByReg(appearReg);
      const idleCtrl = form.controlByReg(idleReg);
      setHidden(appearCtrl, true);
      stopPlaying(appearCtrl);
      if (/** @type {() => boolean} */ (isActive)()) {
        setHidden(idleCtrl, false);
        playFromStart(idleCtrl, 0);
      }
      return true;
    });
    form.setEventHandler(/** @type {number} */ (idleReg), CFL_UI_EVENT.SPRITE_END, () => false);
  }
}

/** Wire release-inside keypress callbacks (Form 41 has no authored confirm/help touch panels; opts reserved). */
function wireInputHandlers(form, o) {
  for (let i = 0; i < MAX_WHEELS; i += 1) {
    const reg = REGS.wheelTouch[i];
    const panel = `pnlTouch_RollNumber${i + 1}`;
    form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
      if (!isReleaseIn(arg)) return false;
      if (typeof o.onSpinWheel === 'function') {
        o.onSpinWheel({ ...arg, wheel: i, panel, regIndex: reg });
      }
      return true;
    });
  }
  form.setEventHandler(REGS.touchCancel, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
    if (!isReleaseIn(arg)) return false;
    if (typeof o.onCancel === 'function') {
      o.onCancel({ ...arg, panel: 'pnlCancelBtn', regIndex: REGS.touchCancel });
    }
    return true;
  });
}

/** @param {any} state @returns {any} */
function snapshotState(state) {
  return {
    phase: state.phase,
    open: state.open,
    wheels: [...state.wheels],
    wheelCount: state.wheelCount,
    wheelModes: [...state.wheelModes],
    fade: state.fade,
    cancelled: state.cancelled,
    pressedPanel: state.pressedPanel,
  };
}

/**
 * Create a Roll / Combination Cylinder adapter (Form 41, `1_40.bin`) over a fresh `cfl-ui` form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_40.bin`
 * @param {{
 *   surface?: any,
 *   wheels?: number[],
 *   digits?: number[],
 *   wheelCount?: number,
 *   wheelModes?: number[],
 *   modes?: number[],
 *   open?: boolean,
 *   phase?: string,
 *   stage?: string,
 *   fade?: number,
 *   fore?: number,
 *   cancelled?: boolean,
 *   pressedPanel?: string | null,
 *   pressed?: string | null,
 *   wheelCuts?: number[],
 *   onContact?: ((arg: any) => boolean | void) | null,
 *   onSpinWheel?: ((arg: any) => void) | null,
 *   onConfirm?: ((arg: any) => void) | null,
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
export function createCflUiRollForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const state = createInitialState(o);
  const animDone = new Set();
  const wheelSprites = createWheelSprites(form);

  const syncAll = (/** @type {boolean} */ restart, /** @type {boolean} */ resetIntro) => {
    if (resetIntro) animDone.delete(REGS.frameIntro);
    syncFramePlates(form, animDone, resetIntro);
    syncWheels(form, wheelSprites, state);
    syncCancelCluster(form, state, animDone, restart && state.phase !== 'play');
    syncTouchLayer(form, state);
  };

  wireInputHandlers(form, o);
  if (o.onContact) {
    REGS.wheelTouch.forEach((reg, wheel) => bindCflUiContact(form, reg, (arg) => o.onContact({ ...arg, wheel })));
  }
  wireSpriteEndHandlers(form, state, animDone);
  wireDrawHandlers(form, state, wheelSprites);
  syncAll(true, false);

  const baseResize = form.resize;
  form.resize = (/** @type {number} */ w, /** @type {number} */ h) => {
    const changed = baseResize(w, h);
    if (changed) layoutWheelSprites(form, wheelSprites);
    return changed;
  };

  return {
    form,
    setState(patch) {
      const { phaseChanged, enteredOpening } = applyStatePatch(state, patch);
      syncAll(phaseChanged, enteredOpening);
      return snapshotState(state);
    },
    getState() {
      return snapshotState(state);
    },
    setPressedPanel(panel) {
      state.pressedPanel = normalizePressedPanel(panel);
      syncAll(false, false);
      return state.pressedPanel;
    },
    getPressedPanel() {
      return state.pressedPanel;
    },
  };
}
