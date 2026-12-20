// @ts-check
/** RoP5 `cfl-ui` minigame adapter: Jigsaw (Form 37, `1_36.bin`).
 *
 * Non-singleton per-call `createCflUiForm` wrapper for `cMiniGame_JigsowPuzzle`:
 * - Default settled state (`phase: 'playing'`, `SET_28` row 0, 4x3 grid on
 *   `SET_452`) matches all 18 ops of `minigame_jigsaw_37.json` after 45 genuine
 *   `processTick` calls: `#000000` alpha-128 dim rect, card frame `451:0`
 *   (parent clip `[37, 62, 886, 516]`), 12 `SET_452` piece sprites at the
 *   board-relative scatter coordinates, and cancel button `263:0` handed off
 *   from appear `263:1` strictly via `CFL_UI_EVENT.SPRITE_END` (zero
 *   hardcoded `cutIdx` overrides).
 * - Release-inside `CFL_UI_EVENT.KEYPRESS` gates `onSelectPiece`,
 *   `onPlacePiece`, `onRotate`, `onCancel`, `onHelp`, and `onAllTouch`
 *   (`PRESS` never fires activation callbacks).
 * - Draw is strictly pure: repeated draws never mutate anim, idWord,
 *   visibility, or adapter state.
 * @module ui/rop5/cfl-ui/minigames/jigsaw-form
 */

import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from '../control.js';
import { createCflUiForm } from '../form.js';
import {
  cflUiAlphaByte,
  cflUiBlendMode,
  cflUiClipRect,
  cflUiIntersectClip,
  paintCflUiSprite,
} from '../index.js';
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING } from '../../forms.js';
import { ROP5_JIGSOW_STATE } from '../../../core/minigames/jigsaw.js';

const JIGSAW_FORM_ID = 37;
const BG_REG = 0;
const TRAY_REG = 1;
const BOARD_REG = 2;
const PIECES_DRAW_REG = 3;
const CANCEL_GROUP = Object.freeze({ idle: 4, appear: 5, close: 6, pressed: 7 });
const CANCEL_TOUCH_REG = 8;
const ALLTOUCH_REG = 9;

const DIM_COLOR = '#000000';
const DIM_ALPHA = 0.5;
const DEFAULT_PIECE_SET = 452;
const DEFAULT_COLS = 4;
const DEFAULT_ROWS = 3;

/** Native `SET_28` row 0 settled scatter positions (board-relative `16px` grid). */
const DEFAULT_PIECES = Object.freeze([
  Object.freeze({ id: 0, x: 192, y: 64, placed: false, state: 0, alpha: 0, rotation: 0 }),
  Object.freeze({ id: 1, x: 80, y: 128, placed: false, state: 0, alpha: 0, rotation: 0 }),
  Object.freeze({ id: 2, x: 208, y: 128, placed: false, state: 0, alpha: 0, rotation: 0 }),
  Object.freeze({ id: 3, x: 352, y: 64, placed: false, state: 0, alpha: 0, rotation: 0 }),
  Object.freeze({ id: 4, x: 224, y: 0, placed: false, state: 0, alpha: 0, rotation: 0 }),
  Object.freeze({ id: 5, x: 368, y: 16, placed: false, state: 0, alpha: 0, rotation: 0 }),
  Object.freeze({ id: 6, x: 32, y: 144, placed: false, state: 0, alpha: 0, rotation: 0 }),
  Object.freeze({ id: 7, x: 112, y: 96, placed: false, state: 0, alpha: 0, rotation: 0 }),
  Object.freeze({ id: 8, x: 256, y: 64, placed: false, state: 0, alpha: 0, rotation: 0 }),
  Object.freeze({ id: 9, x: 304, y: 0, placed: false, state: 0, alpha: 0, rotation: 0 }),
  Object.freeze({ id: 10, x: 0, y: 48, placed: false, state: 0, alpha: 0, rotation: 0 }),
  Object.freeze({ id: 11, x: 192, y: 0, placed: false, state: 0, alpha: 0, rotation: 0 }),
]);

const VALID_PHASES = new Set(['intro', 'playing', 'complete', 'settle', 'exit', 'done']);

const PRESSED_ALIASES = Object.freeze({
  pnlCancelBtn: 'pnlCancelBtn',
  CancelBtn: 'pnlCancelBtn',
  cancel: 'pnlCancelBtn',
  pnlBoard: 'pnlBoard',
  board: 'pnlBoard',
  pnlTray: 'pnlTray',
  tray: 'pnlTray',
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

/** @param {any} ctrl @returns {boolean} */
function isVisibleCtrl(ctrl) {
  if (!ctrl) return false;
  if (typeof ctrl.isHidden === 'function') return !ctrl.isHidden();
  return (ctrl.idWord & ROP5_ID_HIDDEN) === 0;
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

/** @param {any} value @param {string} fallback @returns {string} */
function normalizePhase(value, fallback) {
  if (typeof value === 'string') {
    const key = value.trim().toLowerCase();
    if (key === 'play' || key === 'active') return 'playing';
    if (key === 'close' || key === 'outro') return 'exit';
    return VALID_PHASES.has(key) ? key : fallback;
  }
  if (value === ROP5_JIGSOW_STATE.PLAYING) return 'playing';
  if (value === ROP5_JIGSOW_STATE.COMPLETE) return 'complete';
  if (value === ROP5_JIGSOW_STATE.SETTLE) return 'settle';
  if (value === ROP5_JIGSOW_STATE.INTRO) return 'intro';
  if (value === ROP5_JIGSOW_STATE.EXIT) return 'exit';
  return fallback;
}

/** @param {any} value @returns {string | null} */
function normalizePressed(value) {
  if (typeof value !== 'string') return null;
  const key = value.trim();
  if (key === '') return null;
  return PRESSED_ALIASES[key] ?? PRESSED_ALIASES[key.toLowerCase()] ?? key;
}

/** @param {any} pieces @returns {any[]} */
function normalizePieces(pieces) {
  const source = Array.isArray(pieces) ? pieces : DEFAULT_PIECES;
  return source.map((piece, i) => {
    const state = intOr(piece?.state, piece?.placed ? 1 : 0);
    return {
      id: intOr(piece?.id, i),
      x: intOr(piece?.x, 0),
      y: intOr(piece?.y, 0),
      placed: Boolean(piece?.placed) || state !== 0,
      state,
      alpha: Math.min(100, Math.max(0, intOr(piece?.alpha, 0))),
      rotation: intOr(piece?.rotation, 0),
    };
  });
}

/** @param {any} state @returns {number} */
function resolvePlacedCount(state) {
  if (Number.isInteger(state.placedCountOverride)) {
    return Math.min(state.pieces.length, Math.max(0, state.placedCountOverride));
  }
  let count = 0;
  for (const piece of state.pieces) {
    if (piece.placed || piece.state !== 0) count += 1;
  }
  return count;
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
    formId: form.formId ?? JIGSAW_FORM_ID,
    box: [0, 0, view.width, view.height],
    color,
    alpha: alphaByte,
    blend: cflUiBlendMode(null),
    clip: [0, 0, view.width, view.height],
  });
}

/** Resolve whether the cancel button cluster is visible for the current phase. */
function isCancelClusterEnabled(state) {
  return state.phase !== 'complete' && state.phase !== 'settle' && state.phase !== 'done';
}

/** Sync Form 37 cancel button sprite cluster (`263:0/1/2/4`). */
function syncCancelGroup(form, state, appearDone) {
  const idleCtrl = form.controlByReg(CANCEL_GROUP.idle);
  const appearCtrl = form.controlByReg(CANCEL_GROUP.appear);
  const closeCtrl = form.controlByReg(CANCEL_GROUP.close);
  const pressedCtrl = form.controlByReg(CANCEL_GROUP.pressed);
  const enabled = isCancelClusterEnabled(state);
  if (!enabled) {
    for (const ctrl of [idleCtrl, appearCtrl, closeCtrl, pressedCtrl]) {
      setHidden(ctrl, true);
      stopPlaying(ctrl);
    }
    return;
  }
  if (state.pressedPanel === 'pnlCancelBtn') {
    setHidden(idleCtrl, true);
    stopPlaying(idleCtrl);
    setHidden(appearCtrl, true);
    stopPlaying(appearCtrl);
    setHidden(closeCtrl, true);
    stopPlaying(closeCtrl);
    setHidden(pressedCtrl, false);
    playWithMode(pressedCtrl, 0);
    return;
  }
  if (state.phase === 'exit') {
    setHidden(idleCtrl, true);
    stopPlaying(idleCtrl);
    setHidden(appearCtrl, true);
    stopPlaying(appearCtrl);
    setHidden(pressedCtrl, true);
    stopPlaying(pressedCtrl);
    setHidden(closeCtrl, false);
    playWithMode(closeCtrl, 1);
    return;
  }
  setHidden(closeCtrl, true);
  stopPlaying(closeCtrl);
  setHidden(pressedCtrl, true);
  stopPlaying(pressedCtrl);
  const done = appearDone.has(CANCEL_GROUP.appear);
  const wasAppearHidden = !isVisibleCtrl(appearCtrl);
  const wasIdleHidden = !isVisibleCtrl(idleCtrl);
  setHidden(appearCtrl, done);
  setHidden(idleCtrl, !done);
  if (done) {
    stopPlaying(appearCtrl);
    if (wasIdleHidden) playWithMode(idleCtrl, 0);
    return;
  }
  stopPlaying(idleCtrl);
  if (wasAppearHidden) playWithMode(appearCtrl, 2);
}

/** Paint placed pieces then unplaced pieces at board-relative coordinates (pure draw). */
function paintPiecesLayer(arg, form, state) {
  const board = form.controlByReg(BOARD_REG)?.rect ?? { x: 200, y: 169, w: 548, h: 300 };
  const clip = cflUiClipRect(null, form);
  const placed = state.pieces.filter((p) => p.placed || p.state !== 0);
  const unplaced = state.pieces.filter((p) => !p.placed && p.state === 0);
  const ordered = [...placed, ...unplaced];
  for (const piece of ordered) {
    paintCflUiSprite(
      arg?.ctx ?? null,
      arg?.assets ?? null,
      state.pieceSetNo,
      piece.id,
      0,
      { x: board.x + piece.x, y: board.y + piece.y },
      {
        form,
        formId: form.formId ?? JIGSAW_FORM_ID,
        clip,
        alpha: 1,
        role: 'jigsow-piece',
        panel: `piece-${piece.id}`,
        traceSink: arg?.traceSink,
      },
    );
  }
  if (state.fade > 0) {
    emitFullscreenRect(arg, form, state.fadeColor, Math.min(1, state.fade / 100));
  }
}

/** Wire appear -> idle `SPRITE_END` transition for Form 37 cancel button. */
function wireAppearHandlers(form, state, appearDone) {
  form.setEventHandler(CANCEL_GROUP.appear, CFL_UI_EVENT.SPRITE_END, () => {
    if (appearDone.has(CANCEL_GROUP.appear)) return false;
    appearDone.add(CANCEL_GROUP.appear);
    const appearCtrl = form.controlByReg(CANCEL_GROUP.appear);
    const idleCtrl = form.controlByReg(CANCEL_GROUP.idle);
    setHidden(appearCtrl, true);
    stopPlaying(appearCtrl);
    if (isCancelClusterEnabled(state) && state.pressedPanel !== 'pnlCancelBtn' && state.phase !== 'exit') {
      setHidden(idleCtrl, false);
      playWithMode(idleCtrl, 0);
    }
    return true;
  });
  form.setEventHandler(CANCEL_GROUP.idle, CFL_UI_EVENT.SPRITE_END, () => false);
  form.setEventHandler(CANCEL_GROUP.close, CFL_UI_EVENT.SPRITE_END, () => false);
  form.setEventHandler(CANCEL_GROUP.pressed, CFL_UI_EVENT.SPRITE_END, () => false);
}

/** @param {any} form @param {number} reg @param {(arg: any) => void} action */
function wireKeypress(form, reg, action) {
  form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
    if (!isReleaseIn(arg)) return false;
    action(arg);
    return true;
  });
}

/** Wire Form 37 release-inside keypress callbacks. */
function wireInputHandlers(form, state, o) {
  const routes = [
    [TRAY_REG, 'pnlTray', o.onSelectPiece],
    [BOARD_REG, 'pnlBoard', o.onPlacePiece],
    [Number.isInteger(o.rotateReg) ? o.rotateReg : PIECES_DRAW_REG, 'pnlRotate', o.onRotate],
    [CANCEL_TOUCH_REG, 'pnlCancelBtn', o.onCancel],
    [Number.isInteger(o.helpReg) ? o.helpReg : BG_REG, 'pnlHelp', o.onHelp],
    [ALLTOUCH_REG, 'pnlAllTouch', o.onAllTouch],
  ];
  for (const [reg, panel, cb] of routes) {
    wireKeypress(form, reg, (arg) => {
      if (typeof cb === 'function') {
        cb({ ...arg, panel, regIndex: reg, selectedPiece: state.selectedPiece });
      }
    });
  }
}

/** Resolve initial Jigsaw adapter state from options. */
function createInitialState(o) {
  const pieces = normalizePieces(o.pieces);
  return {
    phase: normalizePhase(o.phase ?? o.state, 'playing'),
    pieceSetNo: Number.isInteger(o.pieceSetNo ?? o.image) ? (o.pieceSetNo ?? o.image) : DEFAULT_PIECE_SET,
    cols: Number.isInteger(o.cols) && o.cols > 0 ? o.cols : DEFAULT_COLS,
    rows: Number.isInteger(o.rows) && o.rows > 0 ? o.rows : DEFAULT_ROWS,
    pieces,
    selectedPiece: Number.isInteger(o.selectedPiece) ? o.selectedPiece : null,
    placedCountOverride: Number.isInteger(o.placedCount) ? o.placedCount : null,
    glow: Math.min(100, Math.max(0, intOr(o.glow, 0))),
    fade: Math.min(100, Math.max(0, intOr(o.fade, 0))),
    fadeColor: typeof o.fadeColor === 'string' && o.fadeColor !== '' ? o.fadeColor : DIM_COLOR,
    pressedPanel: normalizePressed(o.pressedPanel ?? o.pressed ?? null),
  };
}

/** @param {any} value @returns {number | null} */
function intOrNull(value) {
  return Number.isInteger(value) ? value : null;
}

/** Patch puzzle grid and piece fields onto Jigsaw state. */
function patchBoardFields(state, patch) {
  if ('phase' in patch || 'state' in patch) state.phase = normalizePhase(patch.phase ?? patch.state, state.phase);
  if ('pieceSetNo' in patch || 'image' in patch) {
    const raw = patch.pieceSetNo ?? patch.image;
    if (Number.isInteger(raw)) state.pieceSetNo = raw;
  }
  if ('cols' in patch && Number.isInteger(patch.cols) && patch.cols > 0) state.cols = patch.cols;
  if ('rows' in patch && Number.isInteger(patch.rows) && patch.rows > 0) state.rows = patch.rows;
  if ('pieces' in patch) state.pieces = normalizePieces(patch.pieces);
  if ('selectedPiece' in patch) state.selectedPiece = intOrNull(patch.selectedPiece);
  if ('placedCount' in patch) state.placedCountOverride = intOrNull(patch.placedCount);
}

/** Patch glow/fade/pressed fields onto Jigsaw state. */
function patchVisualFields(state, patch) {
  if ('glow' in patch) state.glow = Math.min(100, Math.max(0, intOr(patch.glow, state.glow)));
  if ('fade' in patch) state.fade = Math.min(100, Math.max(0, intOr(patch.fade, state.fade)));
  if (typeof patch.fadeColor === 'string' && patch.fadeColor !== '') state.fadeColor = patch.fadeColor;
  if ('pressedPanel' in patch || 'pressed' in patch) {
    state.pressedPanel = normalizePressed(patch.pressedPanel ?? patch.pressed);
  }
}

/** Apply patch keys onto Jigsaw state. */
function applyStatePatch(state, patch) {
  if (!patch || typeof patch !== 'object') return;
  patchBoardFields(state, patch);
  patchVisualFields(state, patch);
}

/** @param {any} state @returns {any} */
function snapshotState(state) {
  return {
    phase: state.phase,
    pieceSetNo: state.pieceSetNo,
    cols: state.cols,
    rows: state.rows,
    pieces: state.pieces.map((p) => ({ ...p })),
    selectedPiece: state.selectedPiece,
    placedCount: resolvePlacedCount(state),
    glow: state.glow,
    fade: state.fade,
    fadeColor: state.fadeColor,
    pressedPanel: state.pressedPanel,
  };
}

/**
 * Create a Jigsaw minigame adapter (Form 37, `1_36.bin`) over a fresh `cfl-ui` form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_36.bin`
 * @param {{
 *   surface?: any,
 *   phase?: any,
 *   state?: any,
 *   pieceSetNo?: number,
 *   image?: number,
 *   cols?: number,
 *   rows?: number,
 *   pieces?: any[],
 *   selectedPiece?: number | null,
 *   placedCount?: number | null,
 *   glow?: number,
 *   fade?: number,
 *   fadeColor?: string,
 *   pressedPanel?: string | null,
 *   pressed?: string | null,
 *   rotateReg?: number,
 *   helpReg?: number,
 *   onSelectPiece?: ((arg: any) => void) | null,
 *   onPlacePiece?: ((arg: any) => void) | null,
 *   onRotate?: ((arg: any) => void) | null,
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
export function createCflUiJigsawForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const state = createInitialState(o);
  const appearDone = new Set();

  syncSpriteClips(form);
  wireAppearHandlers(form, state, appearDone);
  wireInputHandlers(form, state, o);
  form.setEventHandler(BG_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 0) emitFullscreenRect(arg, form, DIM_COLOR, DIM_ALPHA);
    return false;
  });
  form.setEventHandler(PIECES_DRAW_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) paintPiecesLayer(arg, form, state);
    return false;
  });
  syncCancelGroup(form, state, appearDone);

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
      syncCancelGroup(form, state, appearDone);
      return snapshotState(state);
    },
    getState() {
      return snapshotState(state);
    },
    setPressedPanel(panel) {
      state.pressedPanel = normalizePressed(panel);
      syncCancelGroup(form, state, appearDone);
      return state.pressedPanel;
    },
    getPressedPanel() {
      return state.pressedPanel;
    },
  };
}
