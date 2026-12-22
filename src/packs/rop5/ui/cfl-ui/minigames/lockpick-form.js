// @ts-check
/** RoP5 `cfl-ui` minigame adapter: LockPick (Form 36, `1_35.bin`).
 *
 * Non-singleton per-call `createCflUiForm` wrapper for `cMiniGame_LockPick`:
 * - Default settled state (`phase: 'play'`, `SET_27` row 0, 15 `OnDraw`
 *   simulation warmup steps matching the native oracle capture in
 *   `ingame_minigames_qte.json`) emits all 18 canonical ops: `#000000`
 *   alpha-128 dim rect, rail `449:0` (`reg 1`), lock body `449:1` (`reg 28`),
 *   three active pin cylinders (`449:9`, `449:15`, `449:9`), pick `449:4`, and
 *   finger overlay `449:8` with link-FX scale centering.
 * - `reg 28` (`449:1` rest body) and `reg 29` (`449:2` lit success body,
 *   repeatMode 2) hydrate cleanly from the parsed tree; `SPRITE_END` handles
 *   clip completion with zero hardcoded `cutIdx` overrides.
 * - Release-inside `CFL_UI_EVENT.KEYPRESS` gates `onPinTap`, `onCancel`,
 *   `onHelp`, and `onAllTouch` (`PRESS` never fires activation callbacks).
 * - Draw is strictly pure: repeated draws never mutate anim, idWord,
 *   visibility, or adapter state.
 * @module ui/rop5/cfl-ui/minigames/lockpick-form
 */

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
import {
  ROP5_LOCKPICK_PICK_HOME_DX,
  ROP5_LOCKPICK_SPRITE_SET,
  ROP5_LOCKPICK_STATE,
  createRoP5LockPick,
  roP5LockPickCylinders,
  stepRoP5LockPick,
} from '../../../core/minigames/lockpick.js';
import { describeRoP5Cut, describeRoP5Frame } from '../../../render/sprite.js';

const LOCKPICK_FORM_ID = 36;
const BG_REG = 0;
const RAIL_REG = 1;
const PIN_TYPE0_START_REG = 2;
const PIN_TYPE0_COUNT = 10;
const PIN_TYPE1_START_REG = 12;
const PIN_TYPE1_COUNT = 8;
const PIN_TYPE2_START_REG = 20;
const PIN_TYPE2_COUNT = 8;
const BODY_REST_REG = 28;
const BODY_SUCCESS_REG = 29;
const ALLTOUCH_REG = 30;

const DIM_COLOR = '#000000';
const DIM_ALPHA = 0.5;
const DEFAULT_WARMUP_DRAWS = 15;
const LOCKPICK_SPRITES = Object.freeze({
  pick: 4,
  successPick: 5,
  failA: 6,
  failB: 7,
  finger: 8,
  successEnd: 18,
});
/** Native `SET_27` row 0 (3 pins: slot 1 type 0 p=30, slot 4 type 2 p=25, slot 8 type 0 p=20). */
const DEFAULT_ROW = Object.freeze([
  -1, 0, -1, -1, 2, -1, -1, -1, 0, -1,
  30, 30, 30, 0, 25, 0, 30, 0, 20, 0,
]);

const VALID_PHASES = new Set(['intro', 'play', 'success', 'fail', 'fail-a', 'fail-b', 'outro']);

const PRESSED_ALIASES = Object.freeze({
  pnlRail: 'pnlRail',
  rail: 'pnlRail',
  pnlBody: 'pnlBody',
  body: 'pnlBody',
  pnlCancel: 'pnlCancel',
  cancel: 'pnlCancel',
  pnlHelp: 'pnlHelp',
  help: 'pnlHelp',
  pnlAllTouch: 'pnlAllTouch',
  alltouch: 'pnlAllTouch',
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
function playWithMode(ctrl, repeatMode) {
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
  const w = Number.isFinite(surf.width) && surf.width > 0 ? Math.trunc(surf.width) : 960;
  const h = Number.isFinite(surf.height) && surf.height > 0 ? Math.trunc(surf.height) : 640;
  return { width: w, height: h };
}

/** @param {any} value @param {number} fallback @returns {number} */
function intOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

/** @param {any} value @returns {number} */
function clampTension(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

/** @param {any} value @param {string} fallback @returns {string} */
function normalizePhase(value, fallback) {
  if (typeof value === 'string') {
    const key = value.trim().toLowerCase();
    if (key === 'playing' || key === 'active') return 'play';
    if (key === 'faila' || key === 'fail_a') return 'fail-a';
    if (key === 'failb' || key === 'fail_b') return 'fail-b';
    return VALID_PHASES.has(key) ? key : fallback;
  }
  if (value === ROP5_LOCKPICK_STATE.INTRO) return 'intro';
  if (value === ROP5_LOCKPICK_STATE.PLAY) return 'play';
  if (value === ROP5_LOCKPICK_STATE.SUCCESS) return 'success';
  if (value === ROP5_LOCKPICK_STATE.FAIL_A) return 'fail-a';
  if (value === ROP5_LOCKPICK_STATE.FAIL_B) return 'fail-b';
  if (value === ROP5_LOCKPICK_STATE.OUTRO) return 'outro';
  return fallback;
}

/** @param {any} value @returns {string | null} */
function normalizePressed(value) {
  if (typeof value !== 'string') return null;
  const key = value.trim();
  if (key === '') return null;
  return PRESSED_ALIASES[key] ?? PRESSED_ALIASES[key.toLowerCase()] ?? key;
}

/** @param {any} row @returns {number[]} */
function normalizeRow(row) {
  if (!Array.isArray(row) || row.length !== 20) return [...DEFAULT_ROW];
  return row.map((v) => intOr(v, -1));
}

/** @param {any} pins @returns {any[] | null} */
function clonePins(pins) {
  if (!Array.isArray(pins)) return null;
  return pins.map((pin, i) => ({
    index: intOr(pin?.index, i),
    rawType: intOr(pin?.rawType ?? pin?.type, 0),
    type: intOr(pin?.type ?? pin?.rawType, 0),
    period: intOr(pin?.period, 30),
    subState: intOr(pin?.subState, 0),
    cut: Number.isInteger(pin?.cut) ? Math.max(0, pin.cut) : null,
    x: Number.isFinite(pin?.x) ? Math.trunc(pin.x) : null,
    y: Number.isFinite(pin?.y) ? Math.trunc(pin.y) : null,
    dataIdx: Number.isInteger(pin?.dataIdx) ? pin.dataIdx : null,
    passed: Boolean(pin?.passed),
  }));
}

/** @param {number} rawType @param {number} index @returns {number} */
function pinPanelReg(rawType, index) {
  if (rawType === 1) return 19 + Math.min(index - 7, 0);
  if (rawType === 2) return 27 + Math.min(index - 7, 0);
  return PIN_TYPE0_START_REG + index;
}

/** @param {number} rawType @returns {number} */
function pinBaseData(rawType) {
  if (rawType === 1) return 12;
  if (rawType === 2) return 15;
  return 9;
}

/** @param {any} assets @param {number} setNo @returns {any} */
function resolveSpriteSet(assets, setNo) {
  if (!assets || !Number.isInteger(setNo)) return null;
  if (typeof assets === 'function') return assets(setNo) ?? null;
  if (typeof assets.spriteSet === 'function') return assets.spriteSet(setNo) ?? null;
  if (typeof assets.get === 'function') return assets.get(setNo) ?? null;
  return typeof assets === 'object' ? (assets[setNo] ?? null) : null;
}

/** Build a `{ imageNo -> { w, h } | null }` map for one sprite frame. */
function buildFrameImageMap(assets, setNo, frame) {
  const images = new Map();
  for (const part of frame?.parts ?? []) {
    const raw = assets?.spriteImage?.(setNo, part.image) ?? assets?.imageAt?.(setNo, part.image) ?? null;
    const drawable = raw?.drawable ?? raw;
    const w = drawable?.width ?? drawable?.w;
    const h = drawable?.height ?? drawable?.h;
    images.set(part.image, drawable && w > 0 && h > 0 ? { w, h } : null);
  }
  return images;
}

/** Resolve visible frame parts so link-FX scaleX/scaleY matches native rects. */
function resolveVisibleParts(assets, setNo, dataIdx, cutIdx, pt) {
  const set = resolveSpriteSet(assets, setNo);
  const data = set?.spriteDatas?.[dataIdx] ?? set?.datas?.[dataIdx] ?? null;
  const cut = data?.cuts?.[cutIdx] ?? null;
  if (!set || !cut) return [];
  const cutPlan = /** @type {any} */ (describeRoP5Cut(set, pt, cut, { set: setNo, dataUnknown1: data.unknown1 ?? 0 }));
  const frame = cutPlan ? set.frames?.[cutPlan.frameIdx] : null;
  if (!cutPlan || !frame) return [];
  const images = buildFrameImageMap(assets, setNo, frame);
  const framePlan = describeRoP5Frame(set, cutPlan.frameIdx, {
    mode: 'fx', set: setNo, fx: cutPlan.fx, flipXbit: cutPlan.flipXbit,
    pt, extra: cutPlan.cutExtra, images,
  });
  return (framePlan?.parts ?? []).filter((part) => !(part.fx && part.fx.alpha <= 0));
}

/** Apply native link-FX scaleX/scaleY centering while preserving unscaled `srcRect`. */
function applyPartScale(op, part) {
  const sx = Number.isFinite(part?.fx?.scaleX) ? part.fx.scaleX : 100;
  const sy = Number.isFinite(part?.fx?.scaleY) ? part.fx.scaleY : 100;
  if (sx === 100 && sy === 100) return op;
  const w = Math.round(op.w * (sx / 100));
  const h = Math.round(op.h * (sy / 100));
  // Round the transformed origin independently of the destination size.
  const x = op.x + Math.round(op.w * (100 - sx) / 200);
  const y = op.y + Math.round(op.h * (100 - sy) / 200);
  return { ...op, x, y, w, h };
}

/** Paint one sprite cut through `paintCflUiSprite`, scaling any link-FX parts. */
function paintScaledSprite(arg, form, setNo, dataIdx, cutIdx, pt, meta) {
  const clip = cflUiClipRect(meta.clip ?? null, form);
  const rawSink = typeof arg?.traceSink === 'function' ? arg.traceSink : null;
  const parts = rawSink ? resolveVisibleParts(arg?.assets, setNo, dataIdx, cutIdx, pt) : [];
  let idx = 0;
  const scaledSink = rawSink
    ? (/** @type {any} */ op) => {
      const part = parts[idx] ?? null;
      idx += 1;
      rawSink(part ? applyPartScale(op, part) : op);
    }
    : undefined;
  paintCflUiSprite(arg?.ctx ?? null, arg?.assets ?? null, setNo, dataIdx, cutIdx, pt, {
    form,
    formId: form.formId ?? LOCKPICK_FORM_ID,
    clip,
    alpha: meta.alpha ?? 1,
    role: meta.role,
    panel: meta.panel,
    traceSink: scaledSink,
  });
}

/** Emit one fullscreen solid rect op with surface clip (pure draw). */
function emitFullscreenRect(arg, form, color, alpha01) {
  const view = viewSize(form);
  const alphaByte = cflUiAlphaByte(alpha01);
  if (arg?.ctx && typeof arg.ctx.fillRect === 'function') {
    const canSave = typeof arg.ctx.save === 'function' && typeof arg.ctx.restore === 'function';
    if (canSave) arg.ctx.save();
    try {
      arg.ctx.globalAlpha = alpha01;
      arg.ctx.fillStyle = color;
      arg.ctx.fillRect(0, 0, view.width, view.height);
    } finally {
      if (canSave) arg.ctx.restore();
    }
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'rect',
    formId: form.formId ?? LOCKPICK_FORM_ID,
    box: [0, 0, view.width, view.height],
    color,
    alpha: alphaByte,
    blend: cflUiBlendMode(null),
    clip: [0, 0, view.width, view.height],
  });
}

/** Compute lockpick geometry strictly from the live retained form tree and sprite set. */
function buildSimGeometry(form, set, row) {
  const railRect = form.controlByReg(RAIL_REG)?.rect ?? { x: 132, y: 332, w: 746, h: 82 };
  const bodyCtrl = form.controlByReg(BODY_REST_REG);
  const bodyRect = bodyCtrl?.rect ?? { x: 679, y: 223, w: 74, h: 71 };
  const endParent = bodyCtrl?.parent?.rect ?? bodyRect;
  const bodyCutFrame = set?.frames?.[set?.spriteDatas?.[1]?.cuts?.[0]?.frame];
  const endDx = bodyCutFrame?.parts?.[0]?.dx ?? 0;
  const endDy = bodyCutFrame?.parts?.[0]?.dy ?? 0;
  /** @type {Record<number, any>} */
  const cylinders = {};
  for (const cyl of roP5LockPickCylinders(row)) {
    const rawType = /** @type {any} */ (cyl).rawType ?? cyl.type;
    const base = pinBaseData(rawType);
    const variants = [base, base + 1, base + 2];
    const rect = form.controlByReg(pinPanelReg(rawType, cyl.index))?.rect ?? { x: 0, y: 0, w: 72, h: 300 };
    cylinders[cyl.index] = {
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
      variants,
      cuts: variants.map((idx) => set?.spriteDatas?.[idx]?.cutCount ?? 1),
    };
  }
  return {
    set,
    setNo: ROP5_LOCKPICK_SPRITE_SET,
    sprites: LOCKPICK_SPRITES,
    cylinders,
    pickHome: { x: railRect.x, y: railRect.y, w: railRect.w, h: railRect.h },
    endCapCentre: endParent.x + (endParent.w >> 1),
    endClipHome: {
      x: bodyRect.x + (bodyRect.w >> 1) + endDx,
      y: bodyRect.y + (bodyRect.h >> 1) + endDy,
    },
    clipFramesSuccess: set?.spriteDatas?.[LOCKPICK_SPRITES.successEnd]?.cutCount ?? 1,
    clipFramesFail: set?.spriteDatas?.[LOCKPICK_SPRITES.failA]?.cutCount ?? 1,
  };
}

/** Run a fresh local simulation `steps` times (pure: mutates zero form/adapter state). */
function simulateLockPickFrame(form, assets, state) {
  const set = resolveSpriteSet(assets, ROP5_LOCKPICK_SPRITE_SET);
  if (!set) return null;
  const geometry = buildSimGeometry(form, set, state.row);
  const game = createRoP5LockPick(
    { rowIndex: state.rowIndex, successScript: 1, failScript: 2 },
    { row: state.row, geometry },
  );
  const steps = Math.max(0, Math.trunc(state.simDraws));
  for (let i = 0; i < steps; i += 1) stepRoP5LockPick(game, {});
  return game;
}

/** Apply parent panel clips (intersected with surface) to every sprite leaf. */
function syncSpriteClips(form) {
  const view = viewSize(form);
  const surfaceClip = [0, 0, view.width, view.height];
  for (const ctrl of form.regOrder ?? []) {
    if (!ctrl || ctrl.kind !== 3 || !ctrl.parent?.rect) continue;
    ctrl.clip = cflUiIntersectClip(ctrl.parent.rect, surfaceClip);
  }
}

/** Sync Form 36 rest/success body sprites from the parsed tree. */
function syncVisibility(form, state) {
  const isSuccess = state.phase === 'success';
  const restCtrl = form.controlByReg(BODY_REST_REG);
  const successCtrl = form.controlByReg(BODY_SUCCESS_REG);
  setHidden(restCtrl, isSuccess);
  setHidden(successCtrl, !isSuccess);
  if (isSuccess) {
    stopPlaying(restCtrl);
    playWithMode(successCtrl, 2);
    return;
  }
  stopPlaying(successCtrl);
  playWithMode(restCtrl, 0);
}

/** Resolve pick sprite dataIdx from adapter phase. */
function pickDataForPhase(phase) {
  if (phase === 'success') return LOCKPICK_SPRITES.successPick;
  if (phase === 'fail-b') return LOCKPICK_SPRITES.failB;
  if (phase === 'fail' || phase === 'fail-a') return LOCKPICK_SPRITES.failA;
  return LOCKPICK_SPRITES.pick;
}

/** Resolve whether the finger overlay draws for the current phase/options. */
function shouldDrawHint(state, sim) {
  if (typeof state.showHint === 'boolean') return state.showHint;
  if (state.phase === 'success' || state.phase === 'intro' || state.phase === 'outro') return false;
  if (state.phase === 'fail' || state.phase === 'fail-a' || state.phase === 'fail-b') return true;
  return sim ? sim.hint === true : true;
}

/** Resolve draw parameters for one pin cylinder (explicit override or sim fallback). */
function resolvePinDrawSpec(form, pin, simPin, index) {
  const rawType = Number.isInteger(pin.rawType) ? pin.rawType : (simPin?.rawType ?? 0);
  const subState = Number.isInteger(pin.subState) ? pin.subState : (simPin?.subState ?? 0);
  const dataIdx = Number.isInteger(pin.dataIdx) ? pin.dataIdx : (pinBaseData(rawType) + subState);
  const cutIdx = Number.isInteger(pin.cut) ? pin.cut : (simPin?.cut ?? 0);
  const panelRect = form.controlByReg(pinPanelReg(rawType, pin.index))?.rect ?? { x: 0, y: 0 };
  const x = Number.isFinite(pin.x) ? pin.x : panelRect.x;
  const y = Number.isFinite(pin.y) ? pin.y : panelRect.y;
  return { dataIdx, cutIdx, pt: { x, y }, panel: `pin-${index}` };
}

/** @param {any} value @returns {number | null} */
function nonNegIntOrNull(value) {
  return Number.isInteger(value) ? Math.max(0, value) : null;
}

/** Paint pins, pick, optional finger overlay, optional success burst, and fade rect. */
function paintDynamicLayer(arg, form, state) {
  const sim = simulateLockPickFrame(form, arg?.assets ?? null, state);
  const view = viewSize(form);
  const surfaceClip = [0, 0, view.width, view.height];
  const pins = state.pins ?? (sim ? sim.cylinders : []);
  for (let i = 0; i < pins.length; i += 1) {
    const pin = pins[i];
    const simPin = sim?.cylinders?.find((c) => c.index === pin.index) ?? null;
    const spec = resolvePinDrawSpec(form, pin, simPin, i);
    paintScaledSprite(arg, form, ROP5_LOCKPICK_SPRITE_SET, spec.dataIdx, spec.cutIdx, spec.pt, {
      clip: surfaceClip, role: 'lockpick-pin', panel: spec.panel,
    });
  }
  const pickData = pickDataForPhase(state.phase);
  const pickCut = nonNegIntOrNull(state.pickCut) ?? 0;
  paintScaledSprite(arg, form, ROP5_LOCKPICK_SPRITE_SET, pickData, pickCut,
    { x: state.pickX, y: state.pickY }, { clip: surfaceClip, role: 'lockpick-pick', panel: 'pick' });
  if (shouldDrawHint(state, sim)) {
    const hintCut = nonNegIntOrNull(state.hintCut) ?? (sim?.hintFrame ?? 0);
    paintScaledSprite(arg, form, ROP5_LOCKPICK_SPRITE_SET, LOCKPICK_SPRITES.finger, hintCut,
      { x: state.pickX, y: state.pickY }, { clip: surfaceClip, role: 'lockpick-finger', panel: 'finger' });
  }
  if (state.phase === 'success' && sim?.geometry?.endClipHome) {
    const endCut = nonNegIntOrNull(state.endCut) ?? 0;
    paintScaledSprite(arg, form, ROP5_LOCKPICK_SPRITE_SET, LOCKPICK_SPRITES.successEnd, endCut,
      sim.geometry.endClipHome, { clip: surfaceClip, role: 'lockpick-success', panel: 'end' });
  }
  if (Number.isFinite(state.fadeAlpha) && state.fadeAlpha > 0) {
    emitFullscreenRect(arg, form, DIM_COLOR, Math.min(1, state.fadeAlpha));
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

/** Wire Form 36 pin taps, cancel, help, and all-touch release-inside handlers. */
function wireInputHandlers(form, o) {
  for (let i = 0; i < PIN_TYPE0_COUNT; i += 1) {
    const reg = PIN_TYPE0_START_REG + i;
    wireKeypress(form, reg, (arg) => {
      if (typeof o.onPinTap === 'function') o.onPinTap({ ...arg, pinIndex: i, pinType: 0, regIndex: reg, panel: `pin-0-${i}` });
    });
  }
  for (let i = 0; i < PIN_TYPE1_COUNT; i += 1) {
    const reg = PIN_TYPE1_START_REG + i;
    wireKeypress(form, reg, (arg) => {
      if (typeof o.onPinTap === 'function') o.onPinTap({ ...arg, pinIndex: i, pinType: 1, regIndex: reg, panel: `pin-1-${i}` });
    });
  }
  for (let i = 0; i < PIN_TYPE2_COUNT; i += 1) {
    const reg = PIN_TYPE2_START_REG + i;
    wireKeypress(form, reg, (arg) => {
      if (typeof o.onPinTap === 'function') o.onPinTap({ ...arg, pinIndex: i, pinType: 2, regIndex: reg, panel: `pin-2-${i}` });
    });
  }
  const cancelRegs = Number.isInteger(o.cancelReg) ? [o.cancelReg] : [BODY_REST_REG, BODY_SUCCESS_REG];
  for (const reg of cancelRegs) {
    wireKeypress(form, reg, (arg) => {
      if (typeof o.onCancel === 'function') o.onCancel({ ...arg, regIndex: reg, panel: 'pnlCancel' });
    });
  }
  const helpReg = Number.isInteger(o.helpReg) ? o.helpReg : RAIL_REG;
  wireKeypress(form, helpReg, (arg) => {
    if (typeof o.onHelp === 'function') o.onHelp({ ...arg, regIndex: helpReg, panel: 'pnlHelp' });
  });
  wireKeypress(form, ALLTOUCH_REG, (arg) => {
    if (typeof o.onAllTouch === 'function') o.onAllTouch({ ...arg, regIndex: ALLTOUCH_REG, panel: 'pnlAllTouch' });
  });
}

/** Resolve initial LockPick adapter state from options and parsed form rects. */
function createInitialState(form, o) {
  const railRect = form.controlByReg(RAIL_REG)?.rect ?? { x: 132, y: 332, w: 746, h: 82 };
  const rawFade = Number(o.fadeAlpha);
  return {
    phase: normalizePhase(o.phase ?? o.state, 'play'),
    row: normalizeRow(o.row),
    rowIndex: intOr(o.rowIndex, 0),
    simDraws: Number.isFinite(o.simDraws) ? Math.max(0, Math.trunc(o.simDraws)) : DEFAULT_WARMUP_DRAWS,
    pins: clonePins(o.pins),
    activePin: intOr(o.activePin, 0),
    pickX: Number.isFinite(o.pickX) ? Math.trunc(o.pickX) : (railRect.x + ROP5_LOCKPICK_PICK_HOME_DX),
    pickY: Number.isFinite(o.pickY) ? Math.trunc(o.pickY) : railRect.y,
    tension: clampTension(o.tension),
    showHint: typeof o.showHint === 'boolean' ? o.showHint : null,
    hintCut: Number.isInteger(o.hintCut) ? Math.max(0, o.hintCut) : null,
    pickCut: Number.isInteger(o.pickCut) ? Math.max(0, o.pickCut) : null,
    endCut: Number.isInteger(o.endCut) ? Math.max(0, o.endCut) : null,
    fadeAlpha: Number.isFinite(rawFade) ? Math.min(1, Math.max(0, rawFade)) : null,
    pressedPanel: normalizePressed(o.pressedPanel ?? o.pressed ?? null),
  };
}

/** Patch gameplay/pin fields onto LockPick state. */
function patchPlayFields(state, patch) {
  if ('phase' in patch || 'state' in patch) state.phase = normalizePhase(patch.phase ?? patch.state, state.phase);
  if ('row' in patch) state.row = normalizeRow(patch.row);
  if ('rowIndex' in patch) state.rowIndex = intOr(patch.rowIndex, state.rowIndex);
  if ('simDraws' in patch && Number.isFinite(patch.simDraws)) state.simDraws = Math.max(0, Math.trunc(patch.simDraws));
  if ('pins' in patch) state.pins = clonePins(patch.pins);
  if ('activePin' in patch) state.activePin = intOr(patch.activePin, state.activePin);
  if ('pickX' in patch && Number.isFinite(patch.pickX)) state.pickX = Math.trunc(patch.pickX);
  if ('pickY' in patch && Number.isFinite(patch.pickY)) state.pickY = Math.trunc(patch.pickY);
  if ('tension' in patch) state.tension = clampTension(patch.tension);
}

/** Patch overlay/presentation fields onto LockPick state. */
function patchOverlayFields(state, patch) {
  if ('showHint' in patch) state.showHint = typeof patch.showHint === 'boolean' ? patch.showHint : null;
  if ('hintCut' in patch) state.hintCut = nonNegIntOrNull(patch.hintCut);
  if ('pickCut' in patch) state.pickCut = nonNegIntOrNull(patch.pickCut);
  if ('endCut' in patch) state.endCut = nonNegIntOrNull(patch.endCut);
  if ('fadeAlpha' in patch) {
    const raw = Number(patch.fadeAlpha);
    state.fadeAlpha = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : null;
  }
  if ('pressedPanel' in patch || 'pressed' in patch) {
    state.pressedPanel = normalizePressed(patch.pressedPanel ?? patch.pressed);
  }
}

/** Apply patch keys onto LockPick state. */
function applyStatePatch(state, patch) {
  if (!patch || typeof patch !== 'object') return;
  patchPlayFields(state, patch);
  patchOverlayFields(state, patch);
}

/** @param {any} state @returns {any} */
function snapshotState(state) {
  return {
    phase: state.phase,
    rowIndex: state.rowIndex,
    simDraws: state.simDraws,
    pins: state.pins ? state.pins.map((p) => ({ ...p })) : null,
    activePin: state.activePin,
    pickX: state.pickX,
    pickY: state.pickY,
    tension: state.tension,
    showHint: state.showHint,
    fadeAlpha: state.fadeAlpha,
    pressedPanel: state.pressedPanel,
  };
}

/**
 * Create a LockPick minigame adapter (Form 36, `1_35.bin`) over a fresh `cfl-ui` form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_35.bin`
 * @param {{
 *   surface?: any,
 *   phase?: any,
 *   state?: any,
 *   row?: number[],
 *   rowIndex?: number,
 *   simDraws?: number,
 *   pins?: any[] | null,
 *   activePin?: number,
 *   pickX?: number,
 *   pickY?: number,
 *   tension?: number,
 *   showHint?: boolean | null,
 *   hintCut?: number | null,
 *   pickCut?: number | null,
 *   endCut?: number | null,
 *   fadeAlpha?: number | null,
 *   pressedPanel?: string | null,
 *   pressed?: string | null,
 *   cancelReg?: number,
 *   helpReg?: number,
 *   onContact?: ((arg: any) => boolean | void) | null,
 *   onPinTap?: ((arg: any) => void) | null,
 *   onCancel?: ((arg: any) => void) | null,
 *   onHelp?: ((arg: any) => void) | null,
 *   onAllTouch?: ((arg: any) => void) | null,
 * }} [opts]
 * @returns {{
 *   form: any,
 *   setState: (patch: Record<string, any>) => any,
 *   getState: () => any,
 *   setPressedPanel: (panel: string | null) => string | null,
 *   getPressedPanel: () => string | null,
 * }}
 */
export function createCflUiLockPickForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const state = createInitialState(form, o);

  syncSpriteClips(form);
  wireInputHandlers(form, o);
  bindCflUiContact(form, ALLTOUCH_REG, o.onContact);
  form.setEventHandler(BODY_REST_REG, CFL_UI_EVENT.SPRITE_END, () => false);
  form.setEventHandler(BODY_SUCCESS_REG, CFL_UI_EVENT.SPRITE_END, () => false);
  form.setEventHandler(BG_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 0) emitFullscreenRect(arg, form, DIM_COLOR, DIM_ALPHA);
    return false;
  });
  form.setEventHandler(ALLTOUCH_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) paintDynamicLayer(arg, form, state);
    return false;
  });
  syncVisibility(form, state);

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
      syncVisibility(form, state);
      return snapshotState(state);
    },
    getState() {
      return snapshotState(state);
    },
    setPressedPanel(panel) {
      state.pressedPanel = normalizePressed(panel);
      syncVisibility(form, state);
      return state.pressedPanel;
    },
    getPressedPanel() {
      return state.pressedPanel;
    },
  };
}
