// @ts-check
/** RoP5 `cfl-ui` minigame adapter: Keypad (Form 40, `1_39.bin`).
 *
 * Non-singleton per-call `createCflUiForm` wrapper for `cMiniGame_Keypad`:
 * - Settled default (`phase: 'play'`, `digits: ''`, `maxDigits: 4`, `fade: 0`)
 *   reproduces the native 17-op frame at tick 45: BGLayer dim rect (alpha 128),
 *   `457:0` plate (4 parts), 4 display slots (`457:16` cursor at cut 3 + three
 *   `457:17` empties at cut 3), `457:34` panel-top glow (cut 4), `457:1` metal
 *   frame (4 parts), and `263:0` cancel cluster (3 parts, cut 18).
 * - Display slots attach real `cfl-ui` Sprite children inside `reg=1` slot
 *   panels so `form.processTick` genuinely advances every active digit, cursor
 *   (`repeatMode: 2`), and empty (`repeatMode: 0`) sprite with zero hardcoded
 *   `cutIdx` overrides.
 * - Cancel intro (`263:1` -> `263:0`) and verdict reveals (`457:30` -> `457:31`,
 *   `457:32` -> `457:33`) transition strictly through `CFL_UI_EVENT.SPRITE_END`.
 * - Keypress activation callbacks (`onKey`, `onClear`, `onConfirm`, `onCancel`)
 *   fire strictly on `CFL_UI_TOUCH_TYPE.RELEASE_IN`; `PRESS` never activates.
 * - Draw hooks are strictly pure: repeated draws never mutate anim, idWord,
 *   visibility, or adapter state.
 * @module ui/rop5/cfl-ui/minigames/keypad-form
 */

import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE, createCflUiControl } from '../control.js';
import { createCflUiForm } from '../form.js';
import {
  cflUiAlphaByte,
  cflUiBlendMode,
  cflUiClipRect,
  paintCflUiSprite,
} from '../index.js';
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING } from '../../forms.js';
import {
  roP5KeypadSlotCut,
  ROP5_KEYPAD_CHARS,
  ROP5_KEYPAD_DIM_ALPHA,
  ROP5_KEYPAD_DISPLAY,
  ROP5_KEYPAD_FADE_MAX,
  ROP5_KEYPAD_SLOTS,
  ROP5_KEYPAD_SPRITE_SET,
} from '../../../core/minigames/keypad.js';

const FORM_ID = 40;
const SLOT_CURSOR_DATA = 16;
const SLOT_EMPTY_DATA = 17;
// SET_40 digit sprite rows, indexed by ROP5_KEYPAD_CHARS.
const SLOT_DIGITS = Object.freeze([28, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 29]);
const DIM_ALPHA01 = ROP5_KEYPAD_DIM_ALPHA / 100;

const REGS = Object.freeze({
  bgLayer: 0,
  display: 1,
  successPanel: 2,
  successStatic: 3,
  successAnim: 4,
  failPanel: 5,
  failStatic: 6,
  failAnim: 7,
  cancelIdle: 22,
  cancelIntro: 23,
  cancelOutro: 24,
  cancelPressed: 25,
  touchLayer: 26,
  touchBack: 39,
  touchEnter: 40,
  touchCancel: 41,
  foreLayer: 42,
});

const KEY_ROUTES = Object.freeze([
  Object.freeze({ key: '1', touchReg: 27, faceReg: 8, panel: 'pnlTouch_Key1' }),
  Object.freeze({ key: '2', touchReg: 28, faceReg: 9, panel: 'pnlTouch_Key2' }),
  Object.freeze({ key: '3', touchReg: 29, faceReg: 10, panel: 'pnlTouch_Key3' }),
  Object.freeze({ key: '4', touchReg: 30, faceReg: 11, panel: 'pnlTouch_Key4' }),
  Object.freeze({ key: '5', touchReg: 31, faceReg: 12, panel: 'pnlTouch_Key5' }),
  Object.freeze({ key: '6', touchReg: 32, faceReg: 13, panel: 'pnlTouch_Key6' }),
  Object.freeze({ key: '7', touchReg: 33, faceReg: 14, panel: 'pnlTouch_Key7' }),
  Object.freeze({ key: '8', touchReg: 34, faceReg: 15, panel: 'pnlTouch_Key8' }),
  Object.freeze({ key: '9', touchReg: 35, faceReg: 16, panel: 'pnlTouch_Key9' }),
  Object.freeze({ key: '*', touchReg: 36, faceReg: 17, panel: 'pnlTouch_Star' }),
  Object.freeze({ key: '0', touchReg: 37, faceReg: 18, panel: 'pnlTouch_Key0' }),
  Object.freeze({ key: '#', touchReg: 38, faceReg: 19, panel: 'pnlTouch_Sharp' }),
  Object.freeze({ key: 'back', touchReg: 39, faceReg: 20, panel: 'pnlTouch_Back' }),
  Object.freeze({ key: 'enter', touchReg: 40, faceReg: 21, panel: 'pnlTouch_Enter' }),
  Object.freeze({ key: 'cancel', touchReg: 41, faceReg: null, panel: 'pnlCancelBtn' }),
]);

const ROUTE_BY_KEY = Object.freeze(Object.fromEntries(KEY_ROUTES.map((r) => [r.key, r])));

const PRESSED_ALIASES = Object.freeze({
  '0': '0',
  '1': '1',
  '2': '2',
  '3': '3',
  '4': '4',
  '5': '5',
  '6': '6',
  '7': '7',
  '8': '8',
  '9': '9',
  '*': '*',
  '#': '#',
  star: '*',
  sharp: '#',
  back: 'back',
  clear: 'back',
  backspace: 'back',
  enter: 'enter',
  confirm: 'enter',
  ok: 'enter',
  cancel: 'cancel',
  pnltouch_key0: '0',
  pnltouch_key1: '1',
  pnltouch_key2: '2',
  pnltouch_key3: '3',
  pnltouch_key4: '4',
  pnltouch_key5: '5',
  pnltouch_key6: '6',
  pnltouch_key7: '7',
  pnltouch_key8: '8',
  pnltouch_key9: '9',
  pnltouch_star: '*',
  pnltouch_sharp: '#',
  pnltouch_back: 'back',
  pnltouch_clear: 'back',
  pnltouch_enter: 'enter',
  pnltouch_confirm: 'enter',
  pnlcancelbtn: 'cancel',
  pnltouch_cancel: 'cancel',
});

const VALID_PHASES = new Set(['intro', 'play', 'success', 'fail', 'exit']);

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

/** @param {any} value @returns {string} */
function normalizePhase(value) {
  if (typeof value !== 'string') return 'play';
  const key = value.trim().toLowerCase();
  if (key === 'closing') return 'exit';
  return VALID_PHASES.has(key) ? key : 'play';
}

/** @param {any} value @returns {number} */
function normalizeMaxDigits(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 4;
  return Math.min(ROP5_KEYPAD_SLOTS, Math.max(1, Math.trunc(n)));
}

/** @param {any} raw @param {number} maxDigits @returns {string} */
function normalizeDigits(raw, maxDigits) {
  if (Array.isArray(raw)) {
    const joined = raw.map((ch) => (ch === null || ch === undefined ? '' : String(ch))).join('');
    return filterKeypadChars(joined, maxDigits);
  }
  if (typeof raw === 'string' || typeof raw === 'number') {
    return filterKeypadChars(String(raw), maxDigits);
  }
  return '';
}

/** @param {string} raw @param {number} maxDigits @returns {string} */
function filterKeypadChars(raw, maxDigits) {
  let out = '';
  for (let i = 0; i < raw.length && out.length < maxDigits; i += 1) {
    const ch = raw[i];
    if (ROP5_KEYPAD_CHARS.indexOf(ch) >= 0) out += ch;
  }
  return out;
}

/** @param {any} value @returns {string | null} */
function normalizePressedKey(value) {
  if (value === null || value === undefined) return null;
  const raw = String(value).trim();
  if (raw === '') return null;
  return PRESSED_ALIASES[raw] ?? PRESSED_ALIASES[raw.toLowerCase()] ?? null;
}

/** @param {any} value @param {string} phase @returns {number} */
function normalizeFade(value, phase) {
  const n = Number(value);
  if (Number.isFinite(n)) return Math.min(ROP5_KEYPAD_FADE_MAX, Math.max(0, Math.trunc(n)));
  if (phase === 'intro' || phase === 'exit') return ROP5_KEYPAD_FADE_MAX;
  return 0;
}

/** @param {any} o @returns {any} */
function createInitialState(o) {
  const phase = normalizePhase(o.phase ?? o.stage ?? 'play');
  const maxDigits = normalizeMaxDigits(o.maxDigits ?? o.len ?? 4);
  const digits = normalizeDigits(o.digits ?? o.entered ?? '', maxDigits);
  const pressedKey = normalizePressedKey(o.pressedKey ?? o.pressedPanel ?? o.pressed ?? null);
  return {
    phase,
    digits,
    maxDigits,
    slotAges: o.slotAges ?? null,
    fade: normalizeFade(o.fade, phase),
    pressedKey,
    pressedPanel: pressedKey ? (ROUTE_BY_KEY[pressedKey]?.panel ?? null) : null,
  };
}

/** @param {any} state @param {any} patch @returns {{ phaseChanged: boolean, digitsChanged: boolean }} */
function applyStatePatch(state, patch) {
  if (!patch || typeof patch !== 'object') return { phaseChanged: false, digitsChanged: false };
  const prevPhase = state.phase;
  const prevDigits = state.digits;
  if ('slotAges' in patch) state.slotAges = patch.slotAges;
  const prevMax = state.maxDigits;
  if ('phase' in patch || 'stage' in patch) {
    state.phase = normalizePhase(patch.phase ?? patch.stage);
    if (!('fade' in patch)) state.fade = normalizeFade(undefined, state.phase);
  }
  if ('maxDigits' in patch || 'len' in patch) {
    state.maxDigits = normalizeMaxDigits(patch.maxDigits ?? patch.len);
  }
  if ('digits' in patch || 'entered' in patch) {
    state.digits = normalizeDigits(patch.digits ?? patch.entered, state.maxDigits);
  } else if (state.digits.length > state.maxDigits) {
    state.digits = state.digits.slice(0, state.maxDigits);
  }
  if ('fade' in patch) {
    state.fade = normalizeFade(patch.fade, state.phase);
  }
  if ('pressedKey' in patch || 'pressedPanel' in patch || 'pressed' in patch) {
    let rawPressed = patch.pressed;
    if ('pressedKey' in patch) rawPressed = patch.pressedKey;
    else if ('pressedPanel' in patch) rawPressed = patch.pressedPanel;
    state.pressedKey = normalizePressedKey(rawPressed);
    state.pressedPanel = state.pressedKey ? (ROUTE_BY_KEY[state.pressedKey]?.panel ?? null) : null;
  }
  return {
    phaseChanged: state.phase !== prevPhase,
    digitsChanged: state.digits !== prevDigits || state.maxDigits !== prevMax,
  };
}

/** Attach one real Sprite child control per authored display slot panel (`reg=1`). */
function createSlotSprites(form) {
  const displayCtrl = form.controlByReg(REGS.display);
  const slotPanels = Array.isArray(displayCtrl?.children) ? displayCtrl.children : [];
  /** @type {any[]} */
  const sprites = [];
  for (let i = 0; i < ROP5_KEYPAD_SLOTS; i += 1) {
    const parent = slotPanels[i] ?? displayCtrl ?? null;
    if (!parent) {
      sprites.push(null);
      continue;
    }
    const ctrl = createCflUiControl({
      kind: 3,
      kindName: 'Sprite',
      idWord: ROP5_ID_HIDDEN,
      id16: 0xffff,
      x: 0,
      y: 0,
      w: ROP5_KEYPAD_DISPLAY.slotW,
      h: 68,
      tail: {
        spriteSetId: ROP5_KEYPAD_SPRITE_SET,
        spriteIndex: SLOT_EMPTY_DATA,
        spriteRepeatMode: 0,
        spriteAutoStart: false,
        originOffsetX: 0,
        originOffsetY: 0,
      },
    }, parent, form);
    parent.children.push(ctrl);
    sprites.push(ctrl);
  }
  return sprites;
}

/** Position the slot sprites centered inside `reg=1`. */
function layoutSlotSprites(form, slotSprites, maxDigits) {
  const displayCtrl = form.controlByReg(REGS.display);
  if (!displayCtrl?.rect) return;
  const r = displayCtrl.rect;
  const view = viewSize(form);
  const slotW = Math.max(1, Math.round(ROP5_KEYPAD_DISPLAY.slotW * (view.width / 960)));
  const x0 = r.x + ((r.w - slotW * maxDigits) >> 1);
  for (let i = 0; i < slotSprites.length; i += 1) {
    const ctrl = slotSprites[i];
    if (!ctrl) continue;
    ctrl.rect = { x: x0 + i * slotW, y: r.y, w: slotW, h: r.h };
  }
}

/** Determine the sprite dataIdx + repeatMode for slot `i`. */
function slotSpriteSpec(state, i) {
  if (i >= state.maxDigits) return null;
  if (i < state.digits.length) {
    const code = ROP5_KEYPAD_CHARS.indexOf(state.digits[i]);
    return { dataIdx: SLOT_DIGITS[code], repeatMode: 0 };
  }
  if (i === state.digits.length) {
    if (state.phase === 'intro') return null;
    return { dataIdx: SLOT_CURSOR_DATA, repeatMode: 2 };
  }
  return { dataIdx: SLOT_EMPTY_DATA, repeatMode: 0 };
}

/** Synchronize the display panel (`reg=1`) and its child slot sprites. */
function syncDisplaySlots(form, slotSprites, state) {
  const inVerdict = state.phase === 'success' || state.phase === 'fail';
  setHidden(form.controlByReg(REGS.display), inVerdict);
  layoutSlotSprites(form, slotSprites, state.maxDigits);
  for (let i = 0; i < slotSprites.length; i += 1) {
    const ctrl = slotSprites[i];
    if (!ctrl) continue;
    const spec = inVerdict ? null : slotSpriteSpec(state, i);
    if (!spec) {
      setHidden(ctrl, true);
      stopPlaying(ctrl);
      continue;
    }
    const changed = ctrl.spriteIndex !== spec.dataIdx || ctrl.repeatMode !== spec.repeatMode;
    const wasHidden = !isVisibleCtrl(ctrl);
    setHidden(ctrl, false);
    if (changed) {
      ctrl.setSprite(ROP5_KEYPAD_SPRITE_SET, spec.dataIdx, 0);
      playFromStart(ctrl, spec.repeatMode);
    } else if (wasHidden && !isPlayingCtrl(ctrl)) {
      playFromStart(ctrl, spec.repeatMode);
    }
  }
}

/** Synchronize one verdict container (appear anim -> static on SPRITE_END). */
function syncVerdictGroup(form, panelReg, animReg, staticReg, active, animDone, restart) {
  const panelCtrl = form.controlByReg(panelReg);
  const animCtrl = form.controlByReg(animReg);
  const staticCtrl = form.controlByReg(staticReg);
  setHidden(panelCtrl, !active);
  if (!active) {
    setHidden(animCtrl, true);
    stopPlaying(animCtrl);
    setHidden(staticCtrl, true);
    stopPlaying(staticCtrl);
    return;
  }
  const showStatic = animDone.has(animReg);
  setHidden(animCtrl, showStatic);
  setHidden(staticCtrl, !showStatic);
  if (showStatic) {
    stopPlaying(animCtrl);
    if (restart || !isPlayingCtrl(staticCtrl)) playFromStart(staticCtrl, 0);
    return;
  }
  stopPlaying(staticCtrl);
  if (restart || !isPlayingCtrl(animCtrl)) playFromStart(animCtrl, 2);
}

/** Synchronize cancel cluster (`263:1` intro -> `263:0` idle, `263:2` outro, `263:4` pressed). */
function syncCancelCluster(form, state, animDone, restart) {
  const idleCtrl = form.controlByReg(REGS.cancelIdle);
  const introCtrl = form.controlByReg(REGS.cancelIntro);
  const outroCtrl = form.controlByReg(REGS.cancelOutro);
  const pressedCtrl = form.controlByReg(REGS.cancelPressed);
  if (state.phase === 'exit') {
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
  if (state.phase === 'play' && state.pressedKey === 'cancel') {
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

/** Show key press overlays and touch layer matching the current phase + pressed key. */
function syncKeysAndTouch(form, state) {
  const live = state.phase === 'play';
  setHidden(form.controlByReg(REGS.touchLayer), !live);
  for (const route of KEY_ROUTES) {
    if (route.faceReg === null) continue;
    setHidden(form.controlByReg(route.faceReg), !(live && state.pressedKey === route.key));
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
    formId: form.formId ?? FORM_ID,
    box: [0, 0, view.width, view.height],
    color: '#000000',
    alpha: cflUiAlphaByte(alpha01),
    blend: cflUiBlendMode(null),
    clip,
  });
}

/** Wire pure stage-0 draw hooks for BG dim, digit display slots, and ForeLayer fade. */
function wireDrawHandlers(form, state, slotSprites) {
  form.setEventHandler(REGS.bgLayer, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 0) return false;
    emitFullscreenRect(arg, form, DIM_ALPHA01);
    return true;
  });

  form.setEventHandler(REGS.display, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 0) return false;
    const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, form);
    for (const [i, ctrl] of slotSprites.entries()) {
      if (!ctrl || !isVisibleCtrl(ctrl) || ctrl.spriteIndex === null) continue;
      const cutIdx = Number.isInteger(state.slotAges?.[i])
        ? roP5KeypadSlotCut(ctrl.spriteIndex, state.slotAges[i])
        : ctrl.anim?.cutIdx ?? 0;
      paintCflUiSprite(
        arg?.ctx ?? null,
        arg?.assets ?? null,
        ROP5_KEYPAD_SPRITE_SET,
        ctrl.spriteIndex,
        cutIdx,
        { x: ctrl.rect.x, y: ctrl.rect.y },
        {
          form,
          alpha: ctrl.alpha,
          clip,
          traceSink: arg?.traceSink,
        },
      );
    }
    return true;
  });

  form.setEventHandler(REGS.foreLayer, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 0) return false;
    if (state.fade > 0 || state.phase === 'intro') {
      emitFullscreenRect(arg, form, state.fade / ROP5_KEYPAD_FADE_MAX);
    }
    return true;
  });
}

/** Wire `SPRITE_END` transitions for cancel intro and verdict appear sprites. */
function wireSpriteEndHandlers(form, state, animDone) {
  const pairs = [
    [REGS.cancelIntro, REGS.cancelIdle, () => state.phase !== 'exit' && state.pressedKey !== 'cancel'],
    [REGS.successAnim, REGS.successStatic, () => state.phase === 'success'],
    [REGS.failAnim, REGS.failStatic, () => state.phase === 'fail'],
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

/** @param {any} route @param {any} o @returns {Function | null} */
function callbackForRoute(route, o) {
  if (route.key === 'back') return typeof o.onClear === 'function' ? o.onClear : null;
  if (route.key === 'enter') return typeof o.onConfirm === 'function' ? o.onConfirm : null;
  if (route.key === 'cancel') return typeof o.onCancel === 'function' ? o.onCancel : null;
  return typeof o.onKey === 'function' ? o.onKey : null;
}

/** Wire release-inside keypress callbacks (Form 40 has no authored help button; `opts.onHelp` reserved). */
function wireInputHandlers(form, o) {
  for (const route of KEY_ROUTES) {
    form.setEventHandler(route.touchReg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
      if (!isReleaseIn(arg)) return false;
      const cb = callbackForRoute(route, o);
      if (cb) cb({ ...arg, key: route.key, panel: route.panel, regIndex: route.touchReg });
      return true;
    });
  }
}

/** @param {any} state @returns {any} */
function snapshotState(state) {
  return {
    phase: state.phase,
    digits: state.digits,
    maxDigits: state.maxDigits,
    fade: state.fade,
    pressedKey: state.pressedKey,
    pressedPanel: state.pressedPanel,
  };
}

/**
 * Create a Keypad minigame adapter (Form 40, `1_39.bin`) over a fresh `cfl-ui` form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_39.bin`
 * @param {{
 *   surface?: any,
 *   digits?: string | Array<string | number>,
 *   slotAges?: number[],
 *   entered?: string | Array<string | number>,
 *   maxDigits?: number,
 *   len?: number,
 *   pressedKey?: string | null,
 *   pressedPanel?: string | null,
 *   pressed?: string | null,
 *   phase?: string,
 *   stage?: string,
 *   fade?: number,
 *   onKey?: ((arg: any) => void) | null,
 *   onClear?: ((arg: any) => void) | null,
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
export function createCflUiKeypadForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const state = createInitialState(o);
  const animDone = new Set();
  const slotSprites = createSlotSprites(form);

  const syncAll = (/** @type {boolean} */ restart) => {
    if (restart && state.phase === 'success') animDone.delete(REGS.successAnim);
    if (restart && state.phase === 'fail') animDone.delete(REGS.failAnim);
    syncDisplaySlots(form, slotSprites, state);
    syncVerdictGroup(form, REGS.successPanel, REGS.successAnim, REGS.successStatic, state.phase === 'success', animDone, restart);
    syncVerdictGroup(form, REGS.failPanel, REGS.failAnim, REGS.failStatic, state.phase === 'fail', animDone, restart);
    syncCancelCluster(form, state, animDone, restart);
    syncKeysAndTouch(form, state);
  };

  wireInputHandlers(form, o);
  wireSpriteEndHandlers(form, state, animDone);
  wireDrawHandlers(form, state, slotSprites);
  syncAll(true);

  const baseResize = form.resize;
  form.resize = (/** @type {number} */ w, /** @type {number} */ h) => {
    const changed = baseResize(w, h);
    if (changed) layoutSlotSprites(form, slotSprites, state.maxDigits);
    return changed;
  };

  return {
    form,
    setState(patch) {
      const { phaseChanged } = applyStatePatch(state, patch);
      syncAll(phaseChanged);
      return snapshotState(state);
    },
    getState() {
      return snapshotState(state);
    },
    setPressedPanel(panel) {
      state.pressedKey = normalizePressedKey(panel);
      state.pressedPanel = state.pressedKey ? (ROUTE_BY_KEY[state.pressedKey]?.panel ?? null) : null;
      syncAll(false);
      return state.pressedPanel;
    },
    getPressedPanel() {
      return state.pressedPanel;
    },
  };
}
