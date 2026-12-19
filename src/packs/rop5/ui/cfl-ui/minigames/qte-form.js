// @ts-check
/** RoP5 `cfl-ui` QTE overlay adapter over Form 1 (`1_0.bin`, `cFormInGame`).
 *
 * A fresh `createCflUiForm` per call (non-singleton). Hydrates Form 1 HUD
 * sprite groups (`SET_3`, `SET_231`, `SET_6`, `SET_919`, `SET_8`) with pure
 * `SPRITE_END` appear-to-rest hand-offs and FX-scaled part bounds, then
 * composites the native `GameQuickTimeEvent` dim rect and active element
 * sprite(s) (`SET_68`, `SET_215`, `SET_216`, `SET_84`) on top of the HUD
 * without mutating control or animation state during draw.
 *
 * Supports all native QTE modes (`idle`, `tap`/`tab`, `minirush`, `drag`/`slide`,
 * `timing`, `mash`/`rush`/`fight`, `hold`/`release`) through `roP5QteArtTables`
 * and `freshRoP5Anim` (zero hardcoded `cutIdx` overrides). Activation callbacks
 * (`onHit`, `onMiss`, `onTap`) fire strictly on `CFL_UI_TOUCH_TYPE.RELEASE_IN`;
 * bare `PRESS` only updates hold tracking for `hold`/`release`.
 * @module ui/rop5/cfl-ui/minigames/qte-form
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
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING, ROP5_ID_SELF_HIT } from '../../forms.js';
import { freshRoP5Anim } from '../../../core/sprite-anim.js';
import {
  ROP5_QTE_DIM_ALPHA_PCT,
  ROP5_QTE_ELEMENT_TAG,
  ROP5_QTE_ENGINE_STATE,
  ROP5_QTE_RADIUS,
  ROP5_QTE_SLIDE_TEXT_INDEX,
  roP5QteArtTables,
} from '../../../core/minigames/qte-engine.js';
import { describeRoP5Cut, describeRoP5Frame } from '../../../render/sprite.js';

const HUD_FORM_ID = 1;
const HUD_BACK_SHIFT_X = -160;
const BACK_PANEL_REG = 57;
const BADGE_REGS = Object.freeze([54, 55, 56]);
const DEFAULT_RADIUS = 140;
const DEFAULT_DIM_ALPHA01 = ROP5_QTE_DIM_ALPHA_PCT / 100;
const QTE_ART = roP5QteArtTables(null);

const HUD_GROUPS = Object.freeze({
  itemBut: Object.freeze({
    rest: 44,
    appear: 45,
    pressed: 48,
    hide: Object.freeze([46, 47]),
    touchReg: 85,
  }),
  menuBut: Object.freeze({
    rest: 49,
    appear: 50,
    pressed: 53,
    hide: Object.freeze([51, 52]),
    touchReg: 86,
  }),
  backBtn: Object.freeze({
    rest: 58,
    appear: 59,
    pressed: 61,
    hide: Object.freeze([60]),
    touchReg: 87,
  }),
  observeBtn: Object.freeze({
    rest: 62,
    appear: 63,
    pressed: 65,
    hide: Object.freeze([64, 66, 67, 68, 69]),
    touchReg: 88,
  }),
  talkBtn: Object.freeze({
    rest: 72,
    appear: 73,
    pressed: 75,
    hide: Object.freeze([74]),
    touchReg: 90,
  }),
});

const HUD_GROUP_KEYS = Object.freeze(Object.keys(HUD_GROUPS));

const MODE_SPECS = Object.freeze(Object.assign(Object.create(null), {
  idle: Object.freeze({ mode: 'idle', nativeKind: 'idle', stateByte: ROP5_QTE_ENGINE_STATE.IDLE }),
  hold: Object.freeze({ mode: 'hold', nativeKind: 'release', stateByte: ROP5_QTE_ENGINE_STATE.RELEASE }),
  release: Object.freeze({ mode: 'hold', nativeKind: 'release', stateByte: ROP5_QTE_ENGINE_STATE.RELEASE }),
  mash: Object.freeze({ mode: 'mash', nativeKind: 'rush', stateByte: ROP5_QTE_ENGINE_STATE.RUSH }),
  rush: Object.freeze({ mode: 'mash', nativeKind: 'rush', stateByte: ROP5_QTE_ENGINE_STATE.RUSH }),
  fight: Object.freeze({ mode: 'fight', nativeKind: 'rush', stateByte: ROP5_QTE_ENGINE_STATE.RUSH }),
  timing: Object.freeze({ mode: 'timing', nativeKind: 'timing', stateByte: ROP5_QTE_ENGINE_STATE.TIMING }),
  drag: Object.freeze({ mode: 'drag', nativeKind: 'slide', stateByte: ROP5_QTE_ENGINE_STATE.SLIDE }),
  slide: Object.freeze({ mode: 'drag', nativeKind: 'slide', stateByte: ROP5_QTE_ENGINE_STATE.SLIDE }),
  minirush: Object.freeze({ mode: 'minirush', nativeKind: 'tab', stateByte: ROP5_QTE_ENGINE_STATE.MINI_RUSH }),
  'mini-rush': Object.freeze({ mode: 'minirush', nativeKind: 'tab', stateByte: ROP5_QTE_ENGINE_STATE.MINI_RUSH }),
  mini_rush: Object.freeze({ mode: 'minirush', nativeKind: 'tab', stateByte: ROP5_QTE_ENGINE_STATE.MINI_RUSH }),
  tap: Object.freeze({ mode: 'tap', nativeKind: 'tab', stateByte: ROP5_QTE_ENGINE_STATE.TAB }),
  tab: Object.freeze({ mode: 'tap', nativeKind: 'tab', stateByte: ROP5_QTE_ENGINE_STATE.TAB }),
}));

const MODE_BY_STATE_BYTE = Object.freeze(Object.assign(Object.create(null), {
  [-1]: 'idle',
  0: 'hold',
  1: 'mash',
  2: 'timing',
  3: 'drag',
  4: 'minirush',
  5: 'tap',
}));

/** @param {any} parsedForm @param {any} opts @returns {number} */
function normalizeFormId(parsedForm, opts) {
  if (Number.isInteger(opts?.formId)) return opts.formId;
  if (Number.isInteger(parsedForm?.formId)) return parsedForm.formId;
  if (Number.isInteger(parsedForm?.formIndex)) return parsedForm.formIndex + 1;
  return HUD_FORM_ID;
}

/** @param {any} form @returns {{ width: number, height: number }} */
function viewSize(form) {
  const surf = form?.surface ?? { width: 960, height: 640 };
  const width = Number.isFinite(surf.width) && surf.width > 0 ? Math.trunc(surf.width) : 960;
  const height = Number.isFinite(surf.height) && surf.height > 0 ? Math.trunc(surf.height) : 640;
  return { width, height };
}

/** @param {any} form @returns {{ x: number, y: number }} */
function defaultCenter(form) {
  const view = viewSize(form);
  return { x: Math.trunc(view.width / 2), y: Math.trunc(view.height / 2) };
}

/** @param {any} raw @param {any} fallback @returns {{ x: number, y: number }} */
function normalizeTargetPos(raw, fallback) {
  if (Array.isArray(raw) && raw.length >= 2 && Number.isFinite(raw[0]) && Number.isFinite(raw[1])) {
    return { x: Math.trunc(raw[0]), y: Math.trunc(raw[1]) };
  }
  if (raw && typeof raw === 'object' && Number.isFinite(raw.x) && Number.isFinite(raw.y)) {
    return { x: Math.trunc(raw.x), y: Math.trunc(raw.y) };
  }
  return { x: fallback.x, y: fallback.y };
}

/** @param {any} value @returns {number} clamped 0..1 progress. */
function normalizeProgress(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

/** @param {any} value @returns {number} positive scale multiplier (default 1). */
function normalizeScale(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/** @param {any} value @returns {number} clamped slide direction 0..5. */
function normalizeDirection(value) {
  const n = Math.trunc(Number(value));
  return Number.isFinite(n) && n >= 0 && n <= 5 ? n : 0;
}

/** @param {any} value @returns {number} clamped element state 0..3. */
function normalizeElementState(value) {
  const n = Math.trunc(Number(value));
  return Number.isFinite(n) && n >= 0 && n <= 3 ? n : 0;
}

/** @param {any} value @returns {number} integer timerStart (default -1). */
function normalizeTimerStart(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : -1;
}

/** @param {any} alpha @returns {number} normalized 0..1 dim alpha. */
function normalizeDimAlpha(alpha) {
  if (alpha === undefined || alpha === null) return DEFAULT_DIM_ALPHA01;
  const n = Number(alpha);
  if (!Number.isFinite(n)) return DEFAULT_DIM_ALPHA01;
  const scaled = n > 1 ? n / 255 : n;
  return Math.min(1, Math.max(0, scaled));
}

/** @param {any} mode @param {any} stateByte @returns {{ mode: string, nativeKind: string, stateByte: number }} */
function resolveModeSpec(mode, stateByte) {
  if (typeof mode === 'string') {
    const key = mode.trim().toLowerCase();
    const spec = MODE_SPECS[key];
    if (spec) return spec;
  }
  if (Number.isFinite(stateByte)) {
    const name = MODE_BY_STATE_BYTE[Math.trunc(stateByte)];
    if (name && MODE_SPECS[name]) return MODE_SPECS[name];
  }
  return MODE_SPECS.idle;
}

/** @param {{ set: number, mot: number } | null | undefined} entry @returns {{ set: number, mot: number } | null} */
function validSpriteRef(entry) {
  return entry && entry.set >= 0 && entry.mot >= 0 ? entry : null;
}

/** @param {any} state @returns {{ main: { set: number, mot: number } | null, text: { set: number, mot: number } | null }} */
function resolveQteSprites(state) {
  if (state.qteStateByte === ROP5_QTE_ENGINE_STATE.IDLE || state.nativeKind === 'idle') {
    return { main: null, text: null };
  }
  const elState = state.elementState;
  if (state.nativeKind === 'slide') {
    const dir = state.direction;
    const textIdx = ROP5_QTE_SLIDE_TEXT_INDEX[elState] ?? 1;
    return {
      main: validSpriteRef(QTE_ART.slide[dir * 4 + elState]),
      text: validSpriteRef(QTE_ART.text[dir * 3 + textIdx]),
    };
  }
  const tag = state.qteStateByte === ROP5_QTE_ENGINE_STATE.MINI_RUSH
    ? 4
    : (ROP5_QTE_ELEMENT_TAG[state.nativeKind] ?? 5);
  return {
    main: validSpriteRef(QTE_ART.state[tag * 4 + elState]),
    text: null,
  };
}

/** Reset overlay animation descriptors whenever mode/elementState/direction changes. */
function syncOverlayAnims(state) {
  const sprites = resolveQteSprites(state);
  state.overlaySprite = sprites.main;
  state.textSprite = sprites.text;
  state.overlayAnim = sprites.main ? freshRoP5Anim(sprites.main.mot) : null;
  state.textAnim = sprites.text ? freshRoP5Anim(sprites.text.mot) : null;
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
function isHidden(ctrl) {
  if (!ctrl) return true;
  if (typeof ctrl.isHidden === 'function') return ctrl.isHidden();
  return (ctrl.idWord & ROP5_ID_HIDDEN) !== 0;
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

/** Show/hide a control; start sprite playback only on hidden -> visible. */
function showControl(ctrl, visible) {
  if (!ctrl) return;
  const wasHidden = isHidden(ctrl);
  setHidden(ctrl, !visible);
  if (visible && wasHidden && ctrl.kind === 3) ensurePlaying(ctrl);
}

/** Apply BackButton art container horizontal shift (`-160`). */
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
  const surfaceClip = cflUiClipRect(null, form);
  for (const key of HUD_GROUP_KEYS) {
    const spec = HUD_GROUPS[/** @type {keyof typeof HUD_GROUPS} */ (key)];
    for (const reg of [spec.rest, spec.appear, spec.pressed, ...spec.hide]) {
      const ctrl = form.controlByReg(reg);
      if (!ctrl || ctrl.kind !== 3 || !ctrl.parent?.rect) continue;
      ctrl.clip = cflUiIntersectClip(ctrl.parent.rect, surfaceClip);
    }
  }
}

/** @param {any} assets @param {number} setNo @returns {any} */
function resolveSpriteSet(assets, setNo) {
  if (!assets || !Number.isInteger(setNo)) return null;
  if (typeof assets === 'function') return assets(setNo) ?? null;
  if (typeof assets.spriteSet === 'function') return assets.spriteSet(setNo) ?? null;
  if (typeof assets.get === 'function') return assets.get(setNo) ?? null;
  return typeof assets === 'object' ? (assets[setNo] ?? null) : null;
}

/** @param {any} assets @param {number} setNo @param {number} imgNo @returns {any} */
function resolveSpriteImage(assets, setNo, imgNo) {
  if (!assets) return null;
  const raw = typeof assets.spriteImage === 'function'
    ? assets.spriteImage(setNo, imgNo)
    : (typeof assets.imageAt === 'function' ? assets.imageAt(setNo, imgNo) : null);
  if (!raw) return null;
  if (typeof raw === 'object' && 'drawable' in raw) return raw.drawable ?? null;
  return raw;
}

/** @param {any} drawable @returns {{ w: number, h: number } | null} */
function drawableDims(drawable) {
  if (!drawable) return null;
  const w = drawable.width ?? drawable.w;
  const h = drawable.height ?? drawable.h;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  return { w: Math.trunc(w), h: Math.trunc(h) };
}

/** Collect visible planned frame parts so link-FX scale transforms apply accurately. */
function resolveVisibleParts(assets, setNo, dataIdx, cutIdx, pt) {
  const set = resolveSpriteSet(assets, setNo);
  const data = set?.spriteDatas?.[dataIdx] ?? set?.datas?.[dataIdx] ?? null;
  const cut = data?.cuts?.[cutIdx] ?? null;
  if (!set || !cut) return [];
  const cutPlan = /** @type {any} */ (describeRoP5Cut(set, pt, cut, { set: setNo, dataUnknown1: data.unknown1 ?? 0 }));
  const frame = cutPlan ? set.frames?.[cutPlan.frameIdx] : null;
  if (!cutPlan || !frame) return [];
  const images = new Map();
  for (const part of frame.parts ?? []) {
    images.set(part.image, drawableDims(resolveSpriteImage(assets, setNo, part.image)));
  }
  const framePlan = describeRoP5Frame(set, cutPlan.frameIdx, {
    mode: 'fx',
    set: setNo,
    fx: cutPlan.fx,
    flipXbit: cutPlan.flipXbit,
    pt,
    extra: cutPlan.cutExtra,
    images,
  });
  return (framePlan?.parts ?? []).filter((part) => !(part.fx && part.fx.alpha <= 0));
}

/** Round half up (`floor(v + 0.5)`), matching native sprite transform math. */
function roundHalfUp(v) {
  return Math.floor(v + 0.5);
}

/** Apply link-FX scale transforms (tag 0x100 center, 0x101 top-left) onto an op box. */
function applyPartTransforms(op, part) {
  const txs = Array.isArray(part?.fx?.transforms) ? part.fx.transforms : [];
  let { x, y, w, h } = op;
  for (const t of txs) {
    if (t?.kind !== 'scale') continue;
    const sx = Number(t.sx);
    const sy = Number(t.sy);
    if ((t.tag !== 0x100 && t.tag !== 0x101) || (sx === 100 && sy === 100) || !(sx > 0) || !(sy > 0)) continue;
    const px = t.tag === 0x100 ? x + w / 2 : x;
    const py = t.tag === 0x100 ? y + h / 2 : y;
    x = roundHalfUp(px + ((x - px) * sx) / 100);
    y = roundHalfUp(py + ((y - py) * sy) / 100);
    w = roundHalfUp((w * sx) / 100);
    h = roundHalfUp((h * sy) / 100);
  }
  return x === op.x && y === op.y && w === op.w && h === op.h ? op : { ...op, x, y, w, h };
}

/** Apply optional caller `ringScale` around the sprite origin point. */
function applyRingScale(op, pt, scale) {
  if (scale === 1) return op;
  return {
    ...op,
    x: roundHalfUp(pt.x + (op.x - pt.x) * scale),
    y: roundHalfUp(pt.y + (op.y - pt.y) * scale),
    w: roundHalfUp(op.w * scale),
    h: roundHalfUp(op.h * scale),
  };
}

/** Paint a sprite cut and emit FX-scaled canonical `rop5-draw-trace-v1` sprite ops. */
function paintScaledSprite(ctx, assets, setNo, dataIdx, cutIdx, pt, opts, scale = 1) {
  if (!Number.isInteger(setNo) || !Number.isInteger(dataIdx)) return 0;
  const parts = typeof opts?.traceSink === 'function'
    ? resolveVisibleParts(assets, setNo, dataIdx, cutIdx, pt)
    : [];
  let partIdx = 0;
  const sink = typeof opts?.traceSink === 'function' ? (/** @type {any} */ op) => {
    const scaled = applyRingScale(applyPartTransforms(op, parts[partIdx]), pt, scale);
    partIdx += 1;
    opts.traceSink(scaled);
  } : null;
  const useTransform = scale !== 1 && ctx && typeof ctx.save === 'function'
    && typeof ctx.restore === 'function' && typeof ctx.translate === 'function'
    && typeof ctx.scale === 'function';
  if (useTransform) {
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.scale(scale, scale);
    ctx.translate(-pt.x, -pt.y);
  }
  try {
    return paintCflUiSprite(ctx, assets, setNo, dataIdx, cutIdx, pt, { ...opts, traceSink: sink });
  } finally {
    if (useTransform) ctx.restore();
  }
}

/** Paint + emit the full-screen dim rect behind active QTE elements. */
function paintDimRect(arg, view, dimAlpha01) {
  const clip = cflUiClipRect(arg?.clip ?? null, arg?.form ?? null);
  const box = [0, 0, view.width, view.height];
  const ctx = arg?.ctx;
  if (ctx && typeof ctx.fillRect === 'function') {
    const canSave = typeof ctx.save === 'function' && typeof ctx.restore === 'function';
    if (canSave) ctx.save();
    try {
      ctx.globalAlpha = dimAlpha01;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, view.width, view.height);
    } finally {
      if (canSave) ctx.restore();
    }
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'rect',
    formId: arg?.form?.formId ?? HUD_FORM_ID,
    box,
    color: '#000000',
    alpha: cflUiAlphaByte(dimAlpha01),
    blend: cflUiBlendMode(null),
    clip,
  });
}

/** Synchronize Form 1 HUD sprites, appear state, and touch panels. */
function syncHudVisibility(form, state, appearDone) {
  for (const key of HUD_GROUP_KEYS) {
    const spec = HUD_GROUPS[/** @type {keyof typeof HUD_GROUPS} */ (key)];
    const done = appearDone.has(key);
    showControl(form.controlByReg(spec.rest), done);
    showControl(form.controlByReg(spec.appear), !done);
    showControl(form.controlByReg(spec.pressed), false);
    for (const reg of spec.hide) setHidden(form.controlByReg(reg), true);
    setHidden(form.controlByReg(spec.touchReg), state.active);
  }
  for (const reg of BADGE_REGS) {
    setHidden(form.controlByReg(reg)?.parent ?? null, true);
  }
}

/** Synchronize overlay root hit-test flags so active QTE captures viewport touches. */
function syncOverlayRootFlags(overlayRoot, baseIdWord, active) {
  if (!overlayRoot) return;
  overlayRoot.idWord = active
    ? ((baseIdWord & ~ROP5_ID_HIDDEN) | ROP5_ID_SELF_HIT) >>> 0
    : baseIdWord;
}

/** Draw one Form 1 HUD sprite control using link-FX-scaled part bounds. */
function handleHudSpriteDraw(form, arg) {
  if (arg?.stage !== 0) return false;
  const ctrl = arg?.sender;
  if (!ctrl || ctrl.spriteSetId === null || ctrl.spriteIndex === null) return true;
  const cutIdx = Number.isInteger(ctrl.anim?.cutIdx) ? ctrl.anim.cutIdx : 0;
  const pt = {
    x: ctrl.rect.x + (ctrl.originOffsetX ?? 0),
    y: ctrl.rect.y + (ctrl.originOffsetY ?? 0),
  };
  const owner = arg?.form ?? form;
  paintScaledSprite(arg?.ctx, arg?.assets, ctrl.spriteSetId, ctrl.spriteIndex, cutIdx, pt, {
    form: owner,
    formId: owner.formId ?? HUD_FORM_ID,
    alpha: ctrl.alpha,
    clip: arg?.clip ?? ctrl.clip,
    traceSink: arg?.traceSink,
  });
  return true;
}

/** Wire pure `SPRITE_END` appear -> rest transitions and FX-scaled HUD draws. */
function wireHudGroups(form, appearDone) {
  for (const key of HUD_GROUP_KEYS) {
    const spec = HUD_GROUPS[/** @type {keyof typeof HUD_GROUPS} */ (key)];
    form.setEventHandler(spec.appear, CFL_UI_EVENT.SPRITE_END, () => {
      if (appearDone.has(key)) return false;
      appearDone.add(key);
      const appearCtrl = form.controlByReg(spec.appear);
      setHidden(appearCtrl, true);
      stopPlaying(appearCtrl);
      const restCtrl = form.controlByReg(spec.rest);
      setHidden(restCtrl, false);
      ensurePlaying(restCtrl);
      return true;
    });
    for (const reg of [spec.rest, spec.appear, spec.pressed]) {
      form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => handleHudSpriteDraw(form, arg));
    }
  }
}

/** @param {any} state @param {any} arg @returns {boolean} */
function isHitInside(state, arg) {
  if (typeof arg?.inside === 'boolean') return arg.inside;
  const x = arg?.x;
  const y = arg?.y;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return true;
  const r = ROP5_QTE_RADIUS[state.nativeKind] ?? DEFAULT_RADIUS;
  const dx = x - state.targetPos.x;
  const dy = y - state.targetPos.y;
  return dx * dx + dy * dy <= r * r;
}

/** Build callback payload for QTE input events. */
function buildInputPayload(state, form, sender, inside, arg) {
  return {
    mode: state.mode,
    nativeKind: state.nativeKind,
    qteStateByte: state.qteStateByte,
    inside,
    hit: inside,
    x: Number.isFinite(arg?.x) ? arg.x : state.targetPos.x,
    y: Number.isFinite(arg?.y) ? arg.y : state.targetPos.y,
    targetPos: { ...state.targetPos },
    radius: ROP5_QTE_RADIUS[state.nativeKind] ?? DEFAULT_RADIUS,
    progress: state.progress,
    direction: state.direction,
    form,
    sender,
  };
}

/** Paint one active QTE sprite layer (element or slide text) onto the overlay. */
function paintOverlayLayer(arg, form, sprite, anim, role, state, clip) {
  if (!sprite || !anim) return;
  paintScaledSprite(
    arg?.ctx, arg?.assets, sprite.set, sprite.mot, anim.cutIdx, state.targetPos,
    { form, formId: form.formId ?? HUD_FORM_ID, role, panel: 'QteOverlay', clip, traceSink: arg?.traceSink },
    state.ringScale,
  );
}

/** Handle one QTE overlay touch event; activation callbacks fire only on RELEASE_IN. */
function handleOverlayKeypress(overlayRoot, form, state, callbacks, arg) {
  if (!state.active) return false;
  if (arg?.touchType === CFL_UI_TOUCH_TYPE.PRESS) {
    if (state.nativeKind === 'release') state.holding = true;
    return false;
  }
  if (arg?.touchType === CFL_UI_TOUCH_TYPE.RELEASE_OUT || arg?.touchType === CFL_UI_TOUCH_TYPE.MOVE_OUT) {
    state.holding = false;
    return false;
  }
  if (arg?.touchType !== CFL_UI_TOUCH_TYPE.RELEASE_IN) return false;
  state.holding = false;
  const inside = isHitInside(state, arg);
  const payload = buildInputPayload(state, form, arg?.sender ?? overlayRoot, inside, arg);
  if (typeof callbacks.onTap === 'function') callbacks.onTap(payload);
  if (inside && typeof callbacks.onHit === 'function') callbacks.onHit(payload);
  if (!inside && typeof callbacks.onMiss === 'function') callbacks.onMiss(payload);
  return true;
}

/** Wire pure stage-1 overlay draw and release-inside `KEYPRESS` callbacks. */
function wireOverlayHandlers(overlayRoot, form, state, callbacks) {
  if (!overlayRoot) return;
  overlayRoot.setEventHandler(CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1 || !state.active || state.qteStateByte === ROP5_QTE_ENGINE_STATE.IDLE) return false;
    const clip = cflUiClipRect(arg?.clip ?? null, form);
    paintDimRect(arg, viewSize(form), state.dimAlpha);
    paintOverlayLayer(arg, form, state.overlaySprite, state.overlayAnim, 'qte-element', state, clip);
    paintOverlayLayer(arg, form, state.textSprite, state.textAnim, 'qte-slide-text', state, clip);
    return false;
  });
  overlayRoot.setEventHandler(CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => (
    handleOverlayKeypress(overlayRoot, form, state, callbacks, arg)
  ));
}

/** Build detached state snapshot for `getState()`. */
function snapshotState(state) {
  return {
    mode: state.mode,
    nativeKind: state.nativeKind,
    qteStateByte: state.qteStateByte,
    elementState: state.elementState,
    timerStart: state.timerStart,
    active: state.active,
    targetPos: { x: state.targetPos.x, y: state.targetPos.y },
    ringScale: state.ringScale,
    progress: state.progress,
    direction: state.direction,
    holding: state.holding,
    dimAlpha: state.dimAlpha,
  };
}

/** Apply a partial state patch onto mutable QTE adapter state; returns true if sprite refs changed. */
function applyStatePatch(state, form, patch) {
  if (!patch || typeof patch !== 'object') return false;
  const prevKey = `${state.mode}|${state.qteStateByte}|${state.elementState}|${state.direction}`;
  const hasMode = 'mode' in patch;
  const hasByte = 'qteStateByte' in patch;
  if (hasMode || hasByte) {
    const spec = resolveModeSpec(hasMode ? patch.mode : undefined, hasByte ? patch.qteStateByte : undefined);
    state.mode = spec.mode;
    state.nativeKind = spec.nativeKind;
    state.qteStateByte = spec.stateByte;
    if (!('active' in patch)) state.active = spec.mode !== 'idle';
    if (!('elementState' in patch)) state.elementState = 0;
  }
  if ('active' in patch) state.active = Boolean(patch.active);
  if ('timerStart' in patch) state.timerStart = normalizeTimerStart(patch.timerStart);
  if ('elementState' in patch) state.elementState = normalizeElementState(patch.elementState);
  if ('direction' in patch) state.direction = normalizeDirection(patch.direction);
  if ('targetPos' in patch) state.targetPos = normalizeTargetPos(patch.targetPos, defaultCenter(form));
  if ('ringScale' in patch) state.ringScale = normalizeScale(patch.ringScale);
  if ('progress' in patch) state.progress = normalizeProgress(patch.progress);
  if ('dimAlpha' in patch) state.dimAlpha = normalizeDimAlpha(patch.dimAlpha);
  if ('holding' in patch) state.holding = Boolean(patch.holding);
  const nextKey = `${state.mode}|${state.qteStateByte}|${state.elementState}|${state.direction}`;
  return nextKey !== prevKey;
}

/**
 * Create a QTE overlay adapter over a fresh Form 1 (`1_0.bin`) `cfl-ui` form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_0.bin`
 * @param {{ surface?: any, formId?: number, mode?: string, qteStateByte?: number, elementState?: number, timerStart?: number, active?: boolean, targetPos?: { x: number, y: number } | [number, number], ringScale?: number, progress?: number, direction?: number, dimAlpha?: number, onHit?: ((arg: any) => void) | null, onMiss?: ((arg: any) => void) | null, onTap?: ((arg: any) => void) | null }} [opts]
 * @returns {{ form: any, setState: (patch: Record<string, any>) => any, getState: () => any, setMode: (mode: string, modeOpts?: Record<string, any>) => any }}
 */
export function createCflUiQteForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  form.formId = normalizeFormId(parsedForm, o);

  const spec = resolveModeSpec(o.mode, o.qteStateByte);
  const center = defaultCenter(form);
  /** @type {any} */
  const state = {
    mode: spec.mode,
    nativeKind: spec.nativeKind,
    qteStateByte: spec.stateByte,
    elementState: normalizeElementState(o.elementState),
    timerStart: normalizeTimerStart(o.timerStart),
    active: o.active !== undefined ? Boolean(o.active) : spec.mode !== 'idle',
    targetPos: normalizeTargetPos(o.targetPos, center),
    ringScale: normalizeScale(o.ringScale),
    progress: normalizeProgress(o.progress),
    direction: normalizeDirection(o.direction),
    holding: false,
    dimAlpha: normalizeDimAlpha(o.dimAlpha),
    overlaySprite: null,
    textSprite: null,
    overlayAnim: null,
    textAnim: null,
  };

  const appearDone = new Set();
  const overlayRoot = form.roots.length > 0 ? form.roots[form.roots.length - 1] : null;
  const baseOverlayIdWord = overlayRoot ? overlayRoot.idWord >>> 0 : 0;
  const callbacks = { onHit: o.onHit ?? null, onMiss: o.onMiss ?? null, onTap: o.onTap ?? null };

  applyBackArtShift(form);
  syncSpriteClips(form);
  syncOverlayAnims(state);
  wireHudGroups(form, appearDone);
  wireOverlayHandlers(overlayRoot, form, state, callbacks);
  syncHudVisibility(form, state, appearDone);
  syncOverlayRootFlags(overlayRoot, baseOverlayIdWord, state.active);

  const baseResize = form.resize;
  form.resize = (/** @type {number} */ w, /** @type {number} */ h) => {
    const changed = baseResize(w, h);
    if (changed) {
      applyBackArtShift(form);
      syncSpriteClips(form);
      syncOverlayRootFlags(overlayRoot, baseOverlayIdWord, state.active);
    }
    return changed;
  };

  const setState = (/** @type {Record<string, any>} */ patch) => {
    const changed = applyStatePatch(state, form, patch);
    if (changed) syncOverlayAnims(state);
    syncHudVisibility(form, state, appearDone);
    syncOverlayRootFlags(overlayRoot, baseOverlayIdWord, state.active);
    return snapshotState(state);
  };

  return {
    form,
    setState,
    getState: () => snapshotState(state),
    setMode(mode, modeOpts = {}) {
      const extra = modeOpts && typeof modeOpts === 'object' ? modeOpts : {};
      return setState({ ...extra, mode });
    },
  };
}
