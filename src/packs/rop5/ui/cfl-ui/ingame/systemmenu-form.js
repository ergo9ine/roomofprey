// @ts-check
/** RoP5 `cfl-ui` InGame adapter: SystemMenu Form 13 (`cGameInSystemMenu`, `1_12.bin`).
 *
 * A fresh `createCflUiForm` per call (non-singleton). Wiring regs follow
 * `SYSTEMMENU_WIRING` in `ui/screens.js` (OnConstruct 0x102418):
 * - `NoneAppearDirection`: reg 46 (DRAW; black entry cover while active)
 * - `OptionBtn`: reg 52 (`SET_18:16` rest reg 4, `SET_18:18` pressed reg 6)
 * - `HelpBtn`: reg 53 (`SET_18:26` rest reg 14, `SET_18:28` pressed reg 16)
 * - `MainMenuBtn`: reg 54 (`SET_18:36` rest reg 24, `SET_18:38` pressed reg 26)
 * - `CancelBtn`: reg 55 (`SET_263:0` rest reg 47, `SET_263:2` pressed reg 49)
 * - `customTransMenu`: reg 56 (DRAW)
 *
 * Supports both native startup modes:
 * - Default (`appear: false`): matches `CreateForm(0, 0)` in
 *   `ingame_system_menu_13.json` (rest sprites `21:23`, `17:23`, `18:*`,
 *   `21:0/3`, `263:0` play immediately; `NoneAppearDirection` black rect
 *   covers ticks `< noneAppearTicks`, default 12, then hides by tick 45).
 * - Appear (`appear: true`): Stage-1 `17:24` (reg 2) plays once and triggers
 *   Stage-2 `21:*`/`18:*` appear legs strictly via pure `CFL_UI_EVENT.SPRITE_END`
 *   events, with zero hardcoded `cutIdx` overrides.
 *
 * Draw is strictly pure: repeated draws never mutate anim, idWord, or state.
 * @module ui/rop5/cfl-ui/ingame/systemmenu-form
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

const SYSTEMMENU_FORM_ID = 13;
const NONE_APPEAR_REG = 46;
const TOUCH_ROOT_REG = 51;
const OPTION_BTN_REG = 52;
const HELP_BTN_REG = 53;
const MAINMENU_BTN_REG = 54;
const CANCEL_BTN_REG = 55;
const DEFAULT_NONE_APPEAR_TICKS = 12;

/** Rest -> pressed sprite reg pairs (`SET_18` rows + `SET_263` cancel). */
const PRESS_PAIRS = Object.freeze([
  Object.freeze([4, 6]),
  Object.freeze([14, 16]),
  Object.freeze([24, 26]),
  Object.freeze([47, 49]),
]);
const REST_TO_PRESSED = Object.freeze(Object.fromEntries(PRESS_PAIRS.map(([rest, pressed]) => [rest, pressed])));
const PANEL_TO_PRESSED = Object.freeze({
  [OPTION_BTN_REG]: 6,
  [HELP_BTN_REG]: 16,
  [MAINMENU_BTN_REG]: 26,
  [CANCEL_BTN_REG]: 49,
});

/** Always-visible rest sprite regs (`1_12.bin`). */
const REST_REGS = Object.freeze([
  0, 1, 4, 8, 11, 14, 18, 21, 24, 28, 31, 34, 37, 40, 43, 47,
]);

/** Extra hover/close/duplicate sprite regs hidden at rest. */
const OVERLAY_REGS = Object.freeze([
  2, 3, 5, 6, 7, 9, 10, 12, 13, 15, 16, 17, 19, 20, 22, 23,
  25, 26, 27, 29, 30, 32, 33, 35, 36, 38, 39, 41, 42, 44, 45, 48, 49, 50,
]);

/** Stage-1 appear -> idle pair (`17:24` -> `17:23`). */
const STAGE1_APPEAR_PAIRS = Object.freeze([
  Object.freeze([2, 1]),
]);
const STAGE2_TRIGGER_REG = 2;

/** Stage-2 appear -> idle pairs (`SET_18`/`SET_21` chrome + button art). */
const STAGE2_APPEAR_PAIRS = Object.freeze([
  Object.freeze([5, 4]),
  Object.freeze([9, 8]),
  Object.freeze([12, 11]),
  Object.freeze([15, 14]),
  Object.freeze([19, 18]),
  Object.freeze([22, 21]),
  Object.freeze([25, 24]),
  Object.freeze([29, 28]),
  Object.freeze([32, 31]),
  Object.freeze([35, 34]),
  Object.freeze([38, 37]),
  Object.freeze([41, 40]),
  Object.freeze([44, 43]),
]);

/** Cancel appear -> idle pair (`263:1` -> `263:0`). */
const CANCEL_APPEAR_PAIRS = Object.freeze([
  Object.freeze([48, 47]),
]);

const BUTTON_SPECS = Object.freeze([
  Object.freeze({ reg: OPTION_BTN_REG, panel: 'OptionBtn', callbackKey: 'onOption' }),
  Object.freeze({ reg: HELP_BTN_REG, panel: 'HelpBtn', callbackKey: 'onHelp' }),
  Object.freeze({ reg: MAINMENU_BTN_REG, panel: 'MainMenuBtn', callbackKey: 'onMainMenu' }),
  Object.freeze({ reg: CANCEL_BTN_REG, panel: 'CancelBtn', callbackKey: 'onClose' }),
]);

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

/** @param {any} arg @returns {boolean} */
function isReleaseIn(arg) {
  return arg?.touchType === CFL_UI_TOUCH_TYPE.RELEASE_IN;
}

/** @param {any} parsedForm @param {any} opts @returns {number} */
function resolveFormId(parsedForm, opts) {
  if (Number.isInteger(opts?.formId)) return opts.formId;
  if (Number.isInteger(parsedForm?.formId)) return parsedForm.formId;
  if (Number.isInteger(parsedForm?.formIndex)) return parsedForm.formIndex + 1;
  return SYSTEMMENU_FORM_ID;
}

/** Normalize a pressed-reg argument (panel reg, rest reg, or pressed reg). */
function normalizePressedReg(reg) {
  if (!Number.isInteger(reg)) return null;
  const fromPanel = PANEL_TO_PRESSED[/** @type {keyof typeof PANEL_TO_PRESSED} */ (reg)];
  if (fromPanel !== undefined) return fromPanel;
  const fromRest = REST_TO_PRESSED[/** @type {any} */ (reg)];
  if (fromRest !== undefined) return fromRest;
  return PRESS_PAIRS.some(([, pressed]) => pressed === reg) ? reg : null;
}

/** @param {any} form inherit parent panel clips onto all sprite controls. */
function syncSpriteClips(form) {
  const surfaceClip = cflUiClipRect(null, form);
  for (const reg of [...REST_REGS, ...OVERLAY_REGS]) {
    const ctrl = form.controlByReg(reg);
    if (!ctrl || ctrl.kind !== 3 || !ctrl.parent?.rect) continue;
    ctrl.clip = cflUiIntersectClip(ctrl.parent.rect, surfaceClip);
  }
}

/** Paint + emit the full-surface `#000000` transition cover on `NoneAppearDirection`. */
function emitNoneAppearRect(arg) {
  const clip = cflUiClipRect(null, arg?.form ?? null);
  const ctx = arg?.ctx;
  if (ctx && typeof ctx.fillRect === 'function') {
    ctx.fillStyle = '#000000';
    ctx.fillRect(clip[0], clip[1], clip[2], clip[3]);
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'rect',
    formId: arg?.form?.formId ?? SYSTEMMENU_FORM_ID,
    box: [...clip],
    color: '#000000',
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    clip: [...clip],
  });
}

/** Sync one appear -> idle pair against `started`, `appearDone`, and `pressedReg`. */
function syncAppearPair(form, appearReg, idleReg, ctx) {
  const appearCtrl = form.controlByReg(appearReg);
  const idleCtrl = form.controlByReg(idleReg);
  const pressedPartner = REST_TO_PRESSED[/** @type {any} */ (idleReg)];
  if (!ctx.started || (pressedPartner !== undefined && ctx.pressedReg === pressedPartner)) {
    setHidden(appearCtrl, true);
    setHidden(idleCtrl, true);
    return;
  }
  const done = ctx.appearDone.has(appearReg);
  setHidden(appearCtrl, done);
  setHidden(idleCtrl, !done);
}

/**
 * Create an in-game SystemMenu adapter (Form 13, `1_12.bin`) over a fresh `cfl-ui` form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_12.bin`
 * @param {{
 *   surface?: any,
 *   formId?: number,
 *   appear?: boolean,
 *   noneAppear?: boolean,
 *   noneAppearTicks?: number,
 *   pressedReg?: number | null,
 *   onOption?: ((arg: any) => void) | null,
 *   onHelp?: ((arg: any) => void) | null,
 *   onMainMenu?: ((arg: any) => void) | null,
 *   onClose?: ((arg: any) => void) | null,
 * }} [opts]
 * @returns {{
 *   form: any,
 *   setState: (patch: any) => void,
 *   getState: () => any,
 *   setPressedReg: (reg: number | null) => void,
 *   getPressedReg: () => number | null,
 * }}
 */
export function createCflUiSystemMenuForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, {
    surface: o.surface,
    formId: resolveFormId(parsedForm, o),
  });
  const appearDone = new Set();
  const useAppear = Boolean(o.appear);
  /** @type {any} */
  const state = {
    appear: useAppear,
    stage2Started: !useAppear,
    noneAppear: o.noneAppear !== undefined ? Boolean(o.noneAppear) : !useAppear,
    noneAppearTicks: Number.isFinite(o.noneAppearTicks)
      ? Math.max(0, Math.trunc(o.noneAppearTicks))
      : DEFAULT_NONE_APPEAR_TICKS,
    pressedReg: normalizePressedReg(o.pressedReg ?? null),
  };
  let tickCount = 0;

  const isNoneAppearVisible = () => state.noneAppear && tickCount < state.noneAppearTicks;

  const syncVisibility = () => {
    for (const reg of OVERLAY_REGS) setHidden(form.controlByReg(reg), true);
    for (const reg of REST_REGS) {
      const pressedPartner = REST_TO_PRESSED[/** @type {any} */ (reg)];
      setHidden(form.controlByReg(reg), pressedPartner !== undefined && state.pressedReg === pressedPartner);
    }
    if (state.appear) {
      const s1 = { pressedReg: state.pressedReg, appearDone, started: true };
      for (const [appearReg, idleReg] of [...STAGE1_APPEAR_PAIRS, ...CANCEL_APPEAR_PAIRS]) {
        syncAppearPair(form, appearReg, idleReg, s1);
      }
      const s2 = { pressedReg: state.pressedReg, appearDone, started: state.stage2Started };
      for (const [appearReg, idleReg] of STAGE2_APPEAR_PAIRS) {
        syncAppearPair(form, appearReg, idleReg, s2);
      }
    }
    for (const [, pressedSpriteReg] of PRESS_PAIRS) {
      setHidden(form.controlByReg(pressedSpriteReg), state.pressedReg !== pressedSpriteReg);
    }
    setHidden(form.controlByReg(NONE_APPEAR_REG), !isNoneAppearVisible());
    setHidden(form.controlByReg(TOUCH_ROOT_REG), false);
  };

  const startStage2 = () => {
    if (state.stage2Started) return;
    state.stage2Started = true;
    for (const [appearReg, idleReg] of STAGE2_APPEAR_PAIRS) {
      appearDone.delete(appearReg);
      const appearCtrl = form.controlByReg(appearReg);
      const idleCtrl = form.controlByReg(idleReg);
      setHidden(idleCtrl, true);
      stopPlaying(idleCtrl);
      setHidden(appearCtrl, false);
      ensurePlaying(appearCtrl);
    }
  };

  const wireAppearPair = (appearReg, idleReg) => {
    form.setEventHandler(appearReg, CFL_UI_EVENT.SPRITE_END, () => {
      if (appearDone.has(appearReg)) return false;
      appearDone.add(appearReg);
      const appearCtrl = form.controlByReg(appearReg);
      const idleCtrl = form.controlByReg(idleReg);
      setHidden(appearCtrl, true);
      stopPlaying(appearCtrl);
      const pressedPartner = REST_TO_PRESSED[/** @type {any} */ (idleReg)];
      if (pressedPartner === undefined || state.pressedReg !== pressedPartner) {
        setHidden(idleCtrl, false);
        ensurePlaying(idleCtrl);
      }
      if (appearReg === STAGE2_TRIGGER_REG) startStage2();
      return true;
    });
    form.setEventHandler(idleReg, CFL_UI_EVENT.SPRITE_END, () => false);
  };

  for (const [appearReg, idleReg] of [...STAGE1_APPEAR_PAIRS, ...STAGE2_APPEAR_PAIRS, ...CANCEL_APPEAR_PAIRS]) {
    wireAppearPair(appearReg, idleReg);
  }

  for (const spec of BUTTON_SPECS) {
    form.setEventHandler(spec.reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
      if (!isReleaseIn(arg)) return false;
      const cb = o[/** @type {keyof typeof o} */ (spec.callbackKey)];
      if (typeof cb === 'function') {
        cb({
          panel: spec.panel,
          regIndex: spec.reg,
          form,
          sender: arg?.sender ?? form.controlByReg(spec.reg),
        });
      }
      return true;
    });
  }

  form.setEventHandler(NONE_APPEAR_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 0 && isNoneAppearVisible()) emitNoneAppearRect(arg);
    return false;
  });

  const baseProcessTick = form.processTick;
  form.processTick = (/** @type {any} */ spriteLookup) => {
    const advanced = baseProcessTick(spriteLookup);
    tickCount += 1;
    if (state.noneAppear && tickCount >= state.noneAppearTicks) {
      setHidden(form.controlByReg(NONE_APPEAR_REG), true);
    }
    return advanced;
  };

  syncSpriteClips(form);
  syncVisibility();
  if (state.appear) {
    for (const [appearReg] of [...STAGE1_APPEAR_PAIRS, ...CANCEL_APPEAR_PAIRS]) {
      ensurePlaying(form.controlByReg(appearReg));
    }
  } else {
    for (const reg of REST_REGS) ensurePlaying(form.controlByReg(reg));
  }

  return {
    form,
    setState(patch) {
      const p = patch && typeof patch === 'object' ? patch : {};
      if ('appear' in p) {
        state.appear = Boolean(p.appear);
        state.stage2Started = !state.appear;
      }
      if ('noneAppear' in p) state.noneAppear = Boolean(p.noneAppear);
      if ('noneAppearTicks' in p && Number.isFinite(p.noneAppearTicks)) {
        state.noneAppearTicks = Math.max(0, Math.trunc(p.noneAppearTicks));
      }
      if ('pressedReg' in p) state.pressedReg = normalizePressedReg(p.pressedReg);
      syncVisibility();
    },
    getState() {
      return {
        appear: state.appear,
        stage2Started: state.stage2Started,
        noneAppear: state.noneAppear,
        noneAppearTicks: state.noneAppearTicks,
        noneAppearVisible: isNoneAppearVisible(),
        tickCount,
        pressedReg: state.pressedReg,
      };
    },
    setPressedReg(reg) {
      state.pressedReg = normalizePressedReg(reg);
      syncVisibility();
    },
    getPressedReg() {
      return state.pressedReg;
    },
  };
}
