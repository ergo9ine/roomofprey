// @ts-check
/** RoP5 `cfl-ui` minigame adapter: Scratch (Form 38, `1_37.bin`).
 *
 * Non-singleton per-call `createCflUiForm` wrapper for `cMiniGame_Scratch`:
 * - Default settled state (`phase: 'play'`, `imgSet: 1355`, `bgImgNo: 0`,
 *   `fgImgNo: 2`) matches all 10 ops of `minigame_scratch_38.json` at tick 45
 *   under strict `compareTraces({ strict: true, coordTol: 0, alphaTol: 0 })`:
 *   fullscreen `#000000` alpha-128 scrim (`reg[0]`), `SET_451:0` frame card,
 *   `SET_263:0` cancel cluster (hydrated from `SET_263:1` via `SPRITE_END`),
 *   and 4 `SET_1355` cover/fore images drawn after cancel (`reg[7]` stage 1).
 * - Release-inside `CFL_UI_EVENT.KEYPRESS` wiring on `reg[1]` (`onScratch`),
 *   `reg[6]` (`onCancel`), and `reg[7]` (`onAllTouch`); `PRESS` never fires
 *   activation callbacks. `1_37.bin` has no dedicated help button register,
 *   so `onHelp` is accepted as an optional callback without binding to an
 *   unrelated panel.
 * - Zero hardcoded `cutIdx` overrides; pure draw (never mutates `anim`,
 *   `idWord`, visibility, or adapter state).
 * @module ui/rop5/cfl-ui/minigames/scratch-form
 */

import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from '../control.js';
import { createCflUiForm } from '../form.js';
import {
  cflUiAlphaByte,
  cflUiBlendMode,
  cflUiClipRect,
  cflUiIntersectClip,
} from '../index.js';
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING } from '../../forms.js';

const SCRIM_COLOR = '#000000';
const SCRIM_ALPHA_01 = 128 / 255;
const DEFAULT_IMG_SET = 1355;
const DEFAULT_BG_IMG_NO = 0;
const DEFAULT_FG_IMG_NO = 2;
const DEFAULT_TILE_SIZE = Object.freeze({ w: 274, h: 300 });
const DEFAULT_FORE_OFFSETS = Object.freeze([
  Object.freeze({ x: 0, y: 0 }),
  Object.freeze({ x: 274, y: 0 }),
]);

/** Form 38 (`1_37.bin`) register map. */
const REGS = Object.freeze({
  bgScrim: 0,
  proc: 1,
  cancel: Object.freeze({ idle: 2, appear: 3, close: 4, pressed: 5 }),
  cancelHit: 6,
  allTouch: 7,
});

const VALID_PHASES = new Set(['intro', 'play', 'complete', 'success', 'hold', 'exit', 'done']);
const HIDE_CANCEL_PHASES = new Set(['complete', 'success', 'hold', 'done']);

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
  if (typeof value !== 'string') return 'play';
  const key = value.trim().toLowerCase();
  return VALID_PHASES.has(key) ? key : 'play';
}

/** @param {any} value @returns {string | null} */
function normalizePressed(value) {
  if (typeof value !== 'string') return null;
  const key = value.trim().toLowerCase();
  return PRESSED_ALIASES[key] ?? null;
}

/** @param {any} value @param {number} fallback @returns {number} */
function nonNegInt(value, fallback) {
  return Number.isInteger(value) && value >= 0 ? value : fallback;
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

/** @param {any} offsets @returns {Array<{ x: number, y: number }>} */
function normalizeForeOffsets(offsets) {
  if (!Array.isArray(offsets) || offsets.length === 0) {
    return DEFAULT_FORE_OFFSETS.map((p) => ({ x: p.x, y: p.y }));
  }
  return offsets.map((p) => ({
    x: Number.isFinite(p?.x) ? Math.trunc(p.x) : 0,
    y: Number.isFinite(p?.y) ? Math.trunc(p.y) : 0,
  }));
}

/** @param {any} cells @returns {any[] | null} */
function cloneMaskCells(cells) {
  if (!Array.isArray(cells)) return null;
  return cells.map((entry) => (Array.isArray(entry) ? [...entry] : entry));
}

/** @param {any} o @returns {any} */
function createInitialState(o) {
  return {
    phase: normalizePhase(o.phase ?? o.stage ?? 'play'),
    imgSet: nonNegInt(o.imgSet ?? o.imageSetId, DEFAULT_IMG_SET),
    bgImgNo: nonNegInt(o.bgImgNo, DEFAULT_BG_IMG_NO),
    fgImgNo: nonNegInt(o.fgImgNo, DEFAULT_FG_IMG_NO),
    foreOffsets: normalizeForeOffsets(o.foreOffsets),
    maskCells: cloneMaskCells(o.maskCells),
    clearedRatio: clampNumber(o.clearedRatio, 0, 1, 0),
    fade: clampNumber(o.fade, 0, 100, 0),
    fadeColor: normalizeColor(o.fadeColor),
    pressedPanel: normalizePressed(o.pressedPanel ?? o.pressed ?? null),
  };
}

/** @param {any} state @param {any} patch */
function applyImagePatch(state, patch) {
  if ('imgSet' in patch || 'imageSetId' in patch) {
    state.imgSet = nonNegInt(patch.imgSet ?? patch.imageSetId, DEFAULT_IMG_SET);
  }
  if ('bgImgNo' in patch) state.bgImgNo = nonNegInt(patch.bgImgNo, DEFAULT_BG_IMG_NO);
  if ('fgImgNo' in patch) state.fgImgNo = nonNegInt(patch.fgImgNo, DEFAULT_FG_IMG_NO);
  if ('foreOffsets' in patch) state.foreOffsets = normalizeForeOffsets(patch.foreOffsets);
}

/** @param {any} state @param {any} patch */
function applyStatePatch(state, patch) {
  if (!patch || typeof patch !== 'object') return;
  if ('phase' in patch || 'stage' in patch) state.phase = normalizePhase(patch.phase ?? patch.stage);
  applyImagePatch(state, patch);
  if ('maskCells' in patch) state.maskCells = cloneMaskCells(patch.maskCells);
  if ('clearedRatio' in patch) state.clearedRatio = clampNumber(patch.clearedRatio, 0, 1, state.clearedRatio);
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
    imgSet: state.imgSet,
    bgImgNo: state.bgImgNo,
    fgImgNo: state.fgImgNo,
    foreOffsets: state.foreOffsets.map((p) => ({ x: p.x, y: p.y })),
    maskCells: cloneMaskCells(state.maskCells),
    clearedRatio: state.clearedRatio,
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

/** Sync cancel cluster visibility across appear/idle/close/pressed states. */
function syncCancelCluster(form, state, appearDone) {
  const group = REGS.cancel;
  const appearCtrl = form.controlByReg(group.appear);
  const idleCtrl = form.controlByReg(group.idle);
  const closeCtrl = form.controlByReg(group.close);
  const pressedCtrl = form.controlByReg(group.pressed);
  if (HIDE_CANCEL_PHASES.has(state.phase)) {
    for (const reg of [group.appear, group.idle, group.close, group.pressed]) {
      const ctrl = form.controlByReg(reg);
      setHidden(ctrl, true);
      stopPlaying(ctrl);
    }
    return;
  }
  if (state.phase === 'exit') {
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
  if (pressed) {
    setHidden(appearCtrl, true);
    stopPlaying(appearCtrl);
    setHidden(idleCtrl, true);
    stopPlaying(idleCtrl);
    return;
  }
  const done = appearDone.has(group.appear);
  const wasAppearHidden = !isVisibleCtrl(appearCtrl);
  const wasIdleHidden = !isVisibleCtrl(idleCtrl);
  setHidden(appearCtrl, done);
  setHidden(idleCtrl, !done);
  if (done) {
    stopPlaying(appearCtrl);
    if (wasIdleHidden) ensurePlaying(idleCtrl);
    return;
  }
  stopPlaying(idleCtrl);
  if (wasAppearHidden) ensurePlaying(appearCtrl);
}

/** Resolve one image entry `{ drawable, w, h }` from common asset adapters. */
function resolveImageEntry(assets, setNo, imgNo, fallback) {
  if (!assets || typeof assets.imageAt !== 'function') {
    return { drawable: null, w: fallback.w, h: fallback.h };
  }
  try {
    const raw = assets.imageAt(setNo, imgNo);
    const drawable = raw && typeof raw === 'object' && 'drawable' in raw ? raw.drawable : raw;
    const rawW = raw?.w ?? drawable?.width ?? drawable?.w;
    const rawH = raw?.h ?? drawable?.height ?? drawable?.h;
    const w = Number.isFinite(rawW) && rawW > 0 ? Math.trunc(rawW) : fallback.w;
    const h = Number.isFinite(rawH) && rawH > 0 ? Math.trunc(rawH) : fallback.h;
    return { drawable: drawable ?? null, w, h };
  } catch {
    return { drawable: null, w: fallback.w, h: fallback.h };
  }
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
    formId: form.formId ?? 38,
    box,
    color,
    alpha: cflUiAlphaByte(alpha01),
    blend: cflUiBlendMode(null),
    clip: [...box],
  });
}

/** Paint + emit one raw scratch image op (pure draw). */
function emitScratchImage(arg, form, setNo, imgNo, x, y, clip) {
  const entry = resolveImageEntry(arg?.assets, setNo, imgNo, DEFAULT_TILE_SIZE);
  const ctx = arg?.ctx;
  if (entry.drawable && ctx && typeof ctx.drawImage === 'function') {
    const canSave = typeof ctx.save === 'function' && typeof ctx.restore === 'function';
    if (canSave) ctx.save();
    try {
      ctx.globalAlpha = 1;
      ctx.drawImage(entry.drawable, x, y, entry.w, entry.h);
    } finally {
      if (canSave) ctx.restore();
    }
  }
  if (typeof arg?.traceSink === 'function') {
    arg.traceSink({
      kind: 'image',
      formId: form.formId ?? 38,
      setNo,
      imgNo,
      x,
      y,
      w: entry.w,
      h: entry.h,
      srcRect: [0, 0, entry.w, entry.h],
      alpha: cflUiAlphaByte(1),
      blend: cflUiBlendMode(null),
      flip: false,
      align: 0,
      clip: [...clip],
    });
  }
  return entry;
}

/** Emit the 2 cover images followed by the 2 fore images (exact native Z-order). */
function emitScratchImages(arg, form, state) {
  const procRect = form.controlByReg(REGS.proc)?.rect ?? { x: 200, y: 169, w: 548, h: 300 };
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, form);
  let cursorX = Math.trunc(procRect.x);
  const originY = Math.trunc(procRect.y);
  for (let i = 0; i < 2; i += 1) {
    const entry = emitScratchImage(arg, form, state.imgSet, state.bgImgNo + i, cursorX, originY, clip);
    cursorX += entry.w;
  }
  for (let i = 0; i < state.foreOffsets.length; i += 1) {
    const off = state.foreOffsets[i];
    emitScratchImage(arg, form, state.imgSet, state.fgImgNo + i, Math.trunc(procRect.x) + off.x, originY + off.y, clip);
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

/** Wire Form 38 release-inside keypress callbacks. */
function wireInputHandlers(form, o) {
  const routes = [
    [REGS.proc, 'pnlProc', o.onScratch],
    [REGS.cancelHit, 'pnlCancelBtn', o.onCancel],
    [REGS.allTouch, 'pnlAllTouch', o.onAllTouch],
  ];
  for (const [reg, panel, cb] of routes) {
    wireKeypress(form, reg, (arg) => {
      if (typeof cb === 'function') cb({ ...arg, panel, regIndex: reg });
    });
  }
}

/** Wire appear -> idle `SPRITE_END` transition for the cancel button (zero hardcoded cutIdx). */
function wireAppearHandlers(form, state, appearDone) {
  const { appear, idle } = REGS.cancel;
  form.setEventHandler(appear, CFL_UI_EVENT.SPRITE_END, () => {
    if (appearDone.has(appear)) return false;
    appearDone.add(appear);
    const appearCtrl = form.controlByReg(appear);
    const idleCtrl = form.controlByReg(idle);
    setHidden(appearCtrl, true);
    stopPlaying(appearCtrl);
    if (!HIDE_CANCEL_PHASES.has(state.phase) && state.phase !== 'exit' && state.pressedPanel !== 'cancel') {
      setHidden(idleCtrl, false);
      ensurePlaying(idleCtrl);
    }
    return true;
  });
  form.setEventHandler(idle, CFL_UI_EVENT.SPRITE_END, () => false);
}

/** Wire pure draw hooks for scrim rect, cover/fore images, and optional fade veil. */
function wireDrawHandlers(form, state) {
  form.setEventHandler(REGS.bgScrim, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 0) emitFullscreenRect(arg, form, SCRIM_COLOR, SCRIM_ALPHA_01);
    return false;
  });
  form.setEventHandler(REGS.allTouch, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    emitScratchImages(arg, form, state);
    if (state.fade > 0) emitFullscreenRect(arg, form, state.fadeColor, state.fade / 100);
    return false;
  });
}

/**
 * Create a Scratch minigame adapter (Form 38, `1_37.bin`) over a fresh `cfl-ui` form.
 * `1_37.bin` has no dedicated help button register, so `onHelp` is accepted without
 * binding to an unrelated panel.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_37.bin`
 * @param {{
 *   surface?: any,
 *   phase?: string,
 *   stage?: string,
 *   imgSet?: number,
 *   imageSetId?: number,
 *   bgImgNo?: number,
 *   fgImgNo?: number,
 *   foreOffsets?: Array<{ x: number, y: number }>,
 *   maskCells?: any[] | null,
 *   clearedRatio?: number,
 *   fade?: number,
 *   fadeColor?: string,
 *   pressedPanel?: string | null,
 *   pressed?: string | null,
 *   onScratch?: ((arg: any) => void) | null,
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
export function createCflUiScratchForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const state = createInitialState(o);
  const appearDone = new Set();

  const syncVisibility = () => {
    setHidden(form.controlByReg(REGS.bgScrim), false);
    setHidden(form.controlByReg(REGS.proc), false);
    setHidden(form.controlByReg(REGS.cancelHit), HIDE_CANCEL_PHASES.has(state.phase));
    setHidden(form.controlByReg(REGS.allTouch), false);
    syncCancelCluster(form, state, appearDone);
  };

  syncSpriteClips(form);
  wireInputHandlers(form, o);
  wireAppearHandlers(form, state, appearDone);
  wireDrawHandlers(form, state);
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
