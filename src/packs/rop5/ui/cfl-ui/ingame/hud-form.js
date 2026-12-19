// @ts-check
/** RoP5 `cfl-ui` InGame adapter: HUD Form 1 (`1_0.bin`, `cFormInGame`).
 *
 * A fresh `createCflUiForm` per call (non-singleton). Hydrates Form 1
 * (`OnConstruct 0x14be44`) rest, pressed, and appear-leg sprite groups
 * for Pass/Item (`SET_3`), MenuBut (`SET_231`), BackButton (`SET_6`, art
 * shifted by `SetBackButtonPosition 0x14aedc` = `-160` while touch reg 87
 * keeps its anchored rect), ObserveButton (`SET_919`), TalkButton
 * (`SET_8`), and the `SET_30` / `SET_32:1` unread badge (`0x18b8f0`).
 * Appear legs play once and hand off to their idle partners via pure
 * `SPRITE_END` events with zero hardcoded `cutIdx` overrides. Draw hooks
 * are strictly pure and emit canonical `rop5-draw-trace-v1` ops.
 * @module ui/rop5/cfl-ui/ingame/hud-form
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

const HUD_FORM_ID = 1;
const HUD_BACK_SHIFT_X = -160;
const BACK_PANEL_REG = 57;
const BADGE_DIGIT_SET = 32;
const BADGE_DIGIT_IMG = 1;
const BADGE_REGS = Object.freeze({ d1: 55, d2: 54, d3: 56 });
const BADGE_TIER_KEYS = Object.freeze(['d1', 'd2', 'd3']);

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
 * Touch panel reg 87 keeps its anchored rect.
 * @param {any} form
 */
function applyBackArtShift(form) {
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

/** Paint a centered unsigned integer from the 10-glyph horizontal `SET_32:1` strip. */
function paintBadgeDigits(ctx, assets, value, panelBox) {
  if (!ctx || typeof ctx.drawImage !== 'function') return;
  const entry = resolveImageEntry(assets, BADGE_DIGIT_SET, BADGE_DIGIT_IMG);
  if (!entry) return;
  const glyphW = Math.max(1, Math.round(entry.w / 10));
  const glyphH = panelBox[3] > 0 ? panelBox[3] : entry.h;
  const digits = String(normalizeCount(value));
  const startX = panelBox[0] + Math.round((panelBox[2] - digits.length * glyphW) / 2);
  for (let i = 0; i < digits.length; i += 1) {
    const digit = digits.charCodeAt(i) - 48;
    if (digit < 0 || digit > 9) continue;
    ctx.drawImage(
      entry.drawable, digit * glyphW, 0, glyphW, entry.h,
      startX + i * glyphW, panelBox[1], glyphW, glyphH,
    );
  }
}

/** Paint + emit the Form 1 `SET_32:1` unread badge numeral on its active panel. */
function emitBadgeNumberOp(arg, count) {
  const value = normalizeCount(count);
  if (value <= 0) return;
  const r = arg?.sender?.rect ?? { x: 0, y: 0, w: 0, h: 0 };
  const box = cflUiAnchoredBox([r.x, r.y, r.w, r.h], 'left', 'top');
  paintBadgeDigits(arg?.ctx, arg?.assets, value, box);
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

/** Synchronize one HUD button's rest/appear/pressed/hidden sprites and touch rect. */
function syncGroup(form, key, spec, state, appearDone) {
  const shown = state.hudVisible && Boolean(state[spec.visKey]);
  const pressed = shown && state.pressedPanel === key;
  const done = appearDone.has(key);
  showControl(form.controlByReg(spec.rest), shown && !pressed && done);
  showControl(form.controlByReg(spec.appear), shown && !pressed && !done);
  showControl(form.controlByReg(spec.pressed), pressed);
  for (const reg of spec.hide) setHidden(form.controlByReg(reg), true);
  setHidden(form.controlByReg(spec.touchReg), !shown);
}

/** Show only the matching `SET_30` unread badge container when HUD + MenuBut are visible. */
function syncBadges(form, state) {
  const visible = state.hudVisible && state.menuVisible;
  const tier = visible ? badgeTierForCount(state.unreadCount) : null;
  for (const key of BADGE_TIER_KEYS) {
    const reg = BADGE_REGS[/** @type {keyof typeof BADGE_REGS} */ (key)];
    setHidden(form.controlByReg(reg)?.parent ?? null, key !== tier);
  }
}

/** Apply visibility state across Form 1 header, button groups, and unread badges. */
function syncAllVisibility(form, state, appearDone) {
  form.show(state.hudVisible);
  for (const key of HUD_GROUP_KEYS) {
    const spec = HUD_GROUPS[/** @type {keyof typeof HUD_GROUPS} */ (key)];
    syncGroup(form, key, spec, state, appearDone);
  }
  syncBadges(form, state);
}

/** Wire pure `SPRITE_END` appear -> idle transition for one HUD control group. */
function wireAppearGroup(form, key, spec, state, appearDone) {
  form.setEventHandler(spec.appear, CFL_UI_EVENT.SPRITE_END, () => {
    if (appearDone.has(key)) return false;
    appearDone.add(key);
    const appearCtrl = form.controlByReg(spec.appear);
    setHidden(appearCtrl, true);
    stopPlaying(appearCtrl);
    if (state.hudVisible && state[spec.visKey] && state.pressedPanel !== key) {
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
  form.setEventHandler(spec.touchReg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
    if (!isReleaseIn(arg)) return false;
    if (!state.hudVisible || !state[spec.visKey]) return false;
    const cb = opts[spec.callbackKey];
    if (typeof cb === 'function') {
      cb({
        panel: key,
        button: key,
        regIndex: spec.touchReg,
        form,
        sender: arg?.sender ?? form.controlByReg(spec.touchReg),
      });
    }
    return true;
  });
}

/** Wire pure stage-1 DRAW hooks on the three `SET_30` unread badge digit panels. */
function wireBadgeDraws(form, state) {
  for (const key of BADGE_TIER_KEYS) {
    const reg = BADGE_REGS[/** @type {keyof typeof BADGE_REGS} */ (key)];
    form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage !== 1) return false;
      emitBadgeNumberOp(arg, state.unreadCount);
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
    unreadCount: state.unreadCount,
    pressedPanel: state.pressedPanel,
  };
}

/**
 * Create an InGame HUD adapter (Form 1, `1_0.bin`) over a fresh `cfl-ui` form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_0.bin`
 * @param {{ surface?: any, formId?: number, hudVisible?: boolean, menuVisible?: boolean, itemVisible?: boolean, backVisible?: boolean, talkVisible?: boolean, observeVisible?: boolean, unreadCount?: number, pressedPanel?: string | null, onMenu?: ((arg: any) => void) | null, onItem?: ((arg: any) => void) | null, onBack?: ((arg: any) => void) | null, onTalk?: ((arg: any) => void) | null, onObserve?: ((arg: any) => void) | null }} [opts]
 * @returns {{ form: any, setState: (patch: any) => void, getState: () => any, setPressedPanel: (panel: string | null) => void, getPressedPanel: () => string | null, setHudVisible: (visible: boolean) => void, setControlsState: (patch: any) => void }}
 */
export function createCflUiHudForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, {
    surface: o.surface,
    formId: normalizeFormId(parsedForm, o),
  });
  const appearDone = new Set();
  /** @type {any} */
  const state = {
    hudVisible: true,
    menuVisible: true,
    itemVisible: true,
    backVisible: true,
    talkVisible: true,
    observeVisible: true,
    unreadCount: 0,
    pressedPanel: null,
  };
  applyControlsPatch(state, o);

  applyBackArtShift(form);
  syncSpriteClips(form);
  for (const key of HUD_GROUP_KEYS) {
    const spec = HUD_GROUPS[/** @type {keyof typeof HUD_GROUPS} */ (key)];
    wireAppearGroup(form, key, spec, state, appearDone);
    wireButtonKeypress(form, key, spec, state, o);
  }
  wireBadgeDraws(form, state);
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
    setControlsState,
  };
}
