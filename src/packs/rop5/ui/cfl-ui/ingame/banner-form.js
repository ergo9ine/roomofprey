// @ts-check
/** RoP5 `cfl-ui` ingame adapter: Banners Form 26 (`cFormMapName`, `1_25.bin`)
 *  and Form 27 (`cFormBigGoal`, `1_26.bin`).
 *
 * A fresh `createCflUiForm` per call (non-singleton). Both forms hydrate
 * their authored `SET_70` / `SET_1022` sprite groups from the shipped blob
 * register orders and advance appear -> idle transitions purely through
 * `CFL_UI_EVENT.SPRITE_END` (zero hardcoded `cutIdx` overrides).
 *
 * Form 26 (`1_25.bin`):
 * - Backdrop panel (`roots[1]`) holds unregistered `70:18` (rest), `70:19`
 *   (glow, repeat mode 2), and `70:20` (close, repeat mode 1) at
 *   `(trunc((W - 794)/2), trunc((H - 400)/2))`.
 * - Upper ribbon (`70:0/1/2`, regs 1/2/3) + `UTxt` panel (reg 4, slot 0,
 *   `#ffb400` on `#390200`, center/middle).
 * - Lower ribbon (`70:3/4/5`, regs 5/6/7) + `DTxt` panel (reg 8, slot 1,
 *   `#ffffff` on `#353535`, center/top; hidden when `subName` is empty).
 * - Skip button (`1022:0/2/1/3`, regs 9/10/11/12) clipped to the 48px
 *   TouchSkip height (`reg 14`).
 * - `CalcAlphaValue 10*c` fade support synced via `setState`.
 *
 * Form 27 (`1_26.bin`):
 * - Band (`70:6/7/8`, regs 1/2/3, y=208), divider (`70:9/11/10`, regs
 *   4/5/6, y=276), label (`70:12/13/14`, regs 7/8/9, y=253), goal text
 *   panel (reg 10, slot 0, center/top, glyph box y=277 clipped to y=282).
 * - Optional achieved emblem (`70:15/16/17`, regs 11/12/13) and optional
 *   TouchSkip cluster (reg 14, children regs 15..18; hidden by default).
 *
 * Draw hooks are strictly pure: repeated draws never mutate anim, idWord,
 * or adapter state.
 * @module ui/rop5/cfl-ui/ingame/banner-form
 */

import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from '../control.js';
import { createCflUiForm } from '../form.js';
import {
  cflUiAlphaByte,
  cflUiAnchoredBox,
  cflUiBlendMode,
  cflUiClipRect,
} from '../index.js';
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING } from '../../forms.js';
import { isRoP5SmallUi } from '../../dialogue.js';
import {
  ROP5_FONT_SLOTS,
  paintRop5TextBlock,
  rop5FontSlot,
  wrapRop5TextLines,
} from '../../../render/typography.js';

/** Form 26 (`1_25.bin`) authored regs. */
const F26_BG_PANEL_ROOT_INDEX = 1;
const F26_UPPER_GROUP = Object.freeze({ idle: 1, appear: 2, close: 3 });
const F26_UPPER_TXT_REG = 4;
const F26_LOWER_GROUP = Object.freeze({ idle: 5, appear: 6, close: 7 });
const F26_LOWER_TXT_REG = 8;
const F26_SKIP_GROUP = Object.freeze({ idle: 9, appear: 10, close: 11, pressed: 12 });
const F26_ALLTOUCH_REG = 13;
const F26_SKIP_TOUCH_REG = 14;

const F26_UPPER_FILL = '#ffb400';
const F26_UPPER_OUTLINE = '#390200';
const F26_LOWER_FILL = '#ffffff';
const F26_LOWER_OUTLINE = '#353535';
const F26_BG_SET = 70;
const F26_BG_REST_DATA = 18;
const F26_BG_GLOW_DATA = 19;
const F26_BG_CLOSE_DATA = 20;

/** Form 27 (`1_26.bin`) authored regs (note divider close=5, appear=6). */
const F27_BAND_GROUP = Object.freeze({ idle: 1, appear: 2, close: 3 });
const F27_DIVIDER_GROUP = Object.freeze({ idle: 4, appear: 6, close: 5 });
const F27_LABEL_GROUP = Object.freeze({ idle: 7, appear: 8, close: 9 });
const F27_GOAL_TXT_REG = 10;
const F27_EMBLEM_GROUP = Object.freeze({ idle: 11, appear: 12, close: 13 });
const F27_SKIP_PANEL_REG = 14;
const F27_SKIP_GROUP = Object.freeze({ idle: 15, appear: 16, close: 17, pressed: 18 });
const F27_ALLTOUCH_REG = 19;
const F27_SKIP_TOUCH_REG = 20;

const F27_DEFAULT_FILL = '#ffffff';
const F27_DEFAULT_OUTLINE = '#000000';
const F27_GOAL_GLYPH_OFFSET_Y = -5;

const SKIP_CLIP_H_FALLBACK = 48;

/** @param {any} value @returns {string} */
function textOf(value) {
  return value === null || value === undefined ? '' : String(value);
}

/** @param {any} value @returns {number | null} */
function finiteOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** @param {any} value @param {string} fallback @returns {string} */
function normalizePhase(value, fallback) {
  if (typeof value === 'string') {
    const key = value.trim().toLowerCase();
    if (key === 'appear' || key === 'in' || key === 'show' || key === 'intro' || key === '0') return 'appear';
    if (key === 'idle' || key === 'hold' || key === 'rest' || key === '1') return 'idle';
    if (key === 'close' || key === 'out' || key === 'hide' || key === 'outro' || key === '2') return 'close';
    return fallback;
  }
  if (value === 0) return 'appear';
  if (value === 1) return 'idle';
  if (value === 2) return 'close';
  return fallback;
}

/** @param {any} alpha @returns {number | null} normalized 0..1 alpha or null. */
function normalizeAlpha01(alpha) {
  const n = finiteOrNull(alpha);
  if (n === null) return null;
  const scaled = n > 1 ? n / 255 : n;
  return Math.min(1, Math.max(0, scaled));
}

/** @param {any} alphaPct @returns {number | null} normalized 0..1 alpha from 0..100 pct or null. */
function normalizeAlphaPct(alphaPct) {
  const n = finiteOrNull(alphaPct);
  if (n === null) return null;
  return Math.min(1, Math.max(0, n / 100));
}

/** @param {any} state @returns {number} effective 0..1 alpha (CalcAlphaValue 10*c supported). */
function resolveEffectiveAlpha(state) {
  if (state.alpha !== null) return state.alpha;
  if (state.fadeStep === null) return 1;
  if (!state.isBigGoal && state.phase === 'appear') return 0;
  const c = Math.max(0, Math.trunc(state.fadeStep));
  const pct = state.phase === 'close'
    ? Math.max(0, (6 - c) * 10)
    : Math.min(100, (c + 1) * 10);
  return pct / 100;
}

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

/** @param {any} form @returns {{ width: number, height: number }} */
function viewSize(form) {
  const surf = form?.surface ?? { width: 960, height: 640 };
  return {
    width: Number.isFinite(surf.width) && surf.width > 0 ? surf.width : 960,
    height: Number.isFinite(surf.height) && surf.height > 0 ? surf.height : 640,
  };
}

/** Apply native TouchSkip clip height (48px) to every skip sprite in a group. */
function applySkipClip(form, group, touchReg) {
  const touchCtrl = form.controlByReg(touchReg);
  const maxH = Number.isFinite(touchCtrl?.rect?.h) && touchCtrl.rect.h > 0
    ? Math.trunc(touchCtrl.rect.h)
    : SKIP_CLIP_H_FALLBACK;
  for (const reg of [group.idle, group.appear, group.close, group.pressed]) {
    const ctrl = form.controlByReg(reg);
    if (!ctrl?.rect) continue;
    ctrl.clip = [
      Math.trunc(ctrl.rect.x),
      Math.trunc(ctrl.rect.y),
      Math.trunc(ctrl.rect.w),
      Math.min(Math.trunc(ctrl.rect.h), maxH),
    ];
  }
}

/** Locate Form 26 authored unregistered backdrop sprites inside `roots[1]`. */
function resolveBackdropSprites(form) {
  const children = form?.roots?.[F26_BG_PANEL_ROOT_INDEX]?.children ?? [];
  const find = (dataIdx) => children.find(
    (/** @type {any} */ c) => c?.spriteSetId === F26_BG_SET && c?.spriteIndex === dataIdx,
  ) ?? null;
  return {
    rest: find(F26_BG_REST_DATA),
    glow: find(F26_BG_GLOW_DATA),
    close: find(F26_BG_CLOSE_DATA),
  };
}

/** Hydrate Form 26 authored backdrop sprites (`70:18` rest, `70:19` glow, `70:20` close). */
function hydrateBackdropSprites(bg, phase, restart) {
  if (phase === 'close') {
    setHidden(bg.rest, true);
    setHidden(bg.glow, true);
    setHidden(bg.close, false);
    if (restart) {
      stopPlaying(bg.rest);
      stopPlaying(bg.glow);
      playFromStart(bg.close, 1);
    }
    return;
  }
  setHidden(bg.close, true);
  setHidden(bg.rest, false);
  setHidden(bg.glow, phase !== 'idle');
  if (!restart) return;
  stopPlaying(bg.close);
  playFromStart(bg.rest, 0);
  if (phase === 'idle') playFromStart(bg.glow, 2);
  else stopPlaying(bg.glow);
}

/** Show one member of a `(idle, appear, close[, pressed])` group and optionally restart it. */
function hydrateGroup(form, group, activeKey, restart, settledAppear = null) {
  const resolvedKey = activeKey === 'appear' && settledAppear?.has(group.appear)
    ? 'idle'
    : activeKey;
  const shouldRestart = restart && resolvedKey === activeKey;
  const keys = /** @type {const} */ (['idle', 'appear', 'close', 'pressed']);
  for (const key of keys) {
    const reg = group[key];
    if (reg === undefined) continue;
    const ctrl = form.controlByReg(reg);
    if (!ctrl) continue;
    if (key !== resolvedKey) {
      setHidden(ctrl, true);
      if (shouldRestart) stopPlaying(ctrl);
      continue;
    }
    setHidden(ctrl, false);
    if (shouldRestart) {
      const mode = key === 'appear' ? 2 : (key === 'close' ? 1 : 0);
      playFromStart(ctrl, mode);
    }
  }
}

/** Hide every sprite in a group and optionally stop playback. */
function hideGroup(form, group, stop) {
  for (const reg of [group.idle, group.appear, group.close, group.pressed]) {
    if (reg === undefined) continue;
    const ctrl = form.controlByReg(reg);
    setHidden(ctrl, true);
    if (stop) stopPlaying(ctrl);
  }
}

/** @param {any} state @returns {string} */
function resolveSkipKey(state) {
  if (state.skipPressed) return 'pressed';
  if (state.phase === 'close') return 'close';
  if (state.skipAppear) return 'appear';
  return 'idle';
}

/** Paint + emit one canonical text op (strictly pure draw). */
function paintTextOp(arg, spec) {
  const font = spec.font;
  const topLeft = cflUiAnchoredBox(spec.anchorBox, spec.align, spec.valign);
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  const wrappedLines = wrapRop5TextLines(arg?.ctx, spec.text, topLeft[2], font);
  if (arg?.ctx && typeof arg.ctx.fillText === 'function') {
    paintRop5TextBlock(arg.ctx, {
      text: spec.text,
      font,
      x: topLeft[0],
      y: topLeft[1],
      w: topLeft[2],
      h: topLeft[3],
      fill: spec.fill,
      outline: spec.outline,
      alpha: spec.alpha01,
      align: spec.align,
      valign: spec.valign,
      wrap: true,
    });
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'text',
    formId: arg?.form?.formId ?? null,
    role: spec.role,
    panel: spec.panel,
    text: spec.text,
    box: topLeft,
    align: spec.align,
    fontSlot: font.id,
    fontSize: font.size,
    lineHeight: font.height,
    baselineOffset: font.baselineOffset,
    color: spec.fill,
    outlineColor: spec.outline,
    alpha: cflUiAlphaByte(spec.alpha01),
    blend: cflUiBlendMode(null),
    flip: false,
    clip,
    wrappedLines: [...wrappedLines],
  });
}

/** @param {any} o @returns {string} */
function resolveInitialPhase(o) {
  if (o.closing === true) return 'close';
  if (o.appearing === true) return 'appear';
  return normalizePhase(o.phase ?? o.state, 'appear');
}

/** @param {boolean} isBigGoal @param {any} o @returns {string} */
function resolveInitialName(isBigGoal, o) {
  if (isBigGoal) return textOf(o.text ?? o.goal ?? o.goalText ?? o.label ?? o.name ?? '');
  return textOf(o.name ?? o.title ?? o.uText ?? o.text ?? '');
}

/** @param {any} o @returns {number | null} */
function resolveInitialFade(o) {
  const fadeStep = finiteOrNull(o.fadeStep ?? o.counter ?? o.stateTicks);
  return fadeStep !== null ? Math.max(0, Math.trunc(fadeStep)) : null;
}

/** @param {boolean} isBigGoal @param {any} o @returns {boolean} */
function resolveInitialShowSkip(isBigGoal, o) {
  if (isBigGoal) return o.showSkip === true || o.skippable === true;
  return o.showSkip !== false && o.skippable !== false;
}

/** @param {any} value @param {string} fallback @returns {string} */
function colorOr(value, fallback) {
  return typeof value === 'string' && value !== '' ? value : fallback;
}

/** @param {any} o @returns {number | null} */
function resolveInitialAlpha(o) {
  if (o.alpha !== undefined) return normalizeAlpha01(o.alpha);
  if (o.alphaPct !== undefined) return normalizeAlphaPct(o.alphaPct);
  return null;
}

/** Resolve initial state object from options for Form 26 or Form 27. */
function buildInitialState(isBigGoal, o) {
  const skipPressed = Boolean(o.skipPressed);
  const phase = resolveInitialPhase(o);
  return {
    isBigGoal,
    phase,
    name: resolveInitialName(isBigGoal, o),
    subName: isBigGoal ? '' : textOf(o.subName ?? o.dText ?? o.subText ?? ''),
    alpha: resolveInitialAlpha(o),
    fadeStep: resolveInitialFade(o),
    achieved: Boolean(o.achieved),
    showSkip: resolveInitialShowSkip(isBigGoal, o),
    skipPressed,
    skipAppear: Boolean(o.skipAppear) && !skipPressed && phase !== 'close',
    color: colorOr(o.color, F27_DEFAULT_FILL),
    outlineColor: colorOr(o.outlineColor, F27_DEFAULT_OUTLINE),
  };
}

/** Apply string/numeric patch keys onto banner state; returns true if phase changed. */
function mergeTextPatch(state, patch) {
  if (state.isBigGoal) {
    const nextText = patch.text ?? patch.goal ?? patch.goalText ?? patch.label ?? patch.name;
    if (nextText !== undefined) state.name = textOf(nextText);
    if (typeof patch.color === 'string' && patch.color !== '') state.color = patch.color;
    if (typeof patch.outlineColor === 'string' && patch.outlineColor !== '') state.outlineColor = patch.outlineColor;
    if (patch.achieved !== undefined) state.achieved = Boolean(patch.achieved);
    return;
  }
  const nextName = patch.name ?? patch.title ?? patch.uText ?? patch.text;
  if (nextName !== undefined) state.name = textOf(nextName);
  const nextSub = patch.subName ?? patch.dText ?? patch.subText;
  if (nextSub !== undefined) state.subName = textOf(nextSub);
}

/** Apply alpha/fade/skip patch fields onto banner state. */
function mergePresentationPatch(state, patch) {
  if ('alpha' in patch && patch.alpha !== undefined) {
    state.alpha = normalizeAlpha01(patch.alpha);
  } else if ('alphaPct' in patch && patch.alphaPct !== undefined) {
    state.alpha = normalizeAlphaPct(patch.alphaPct);
  }
  const rawFade = patch.fadeStep ?? patch.counter ?? patch.stateTicks;
  if (rawFade !== undefined) {
    const n = finiteOrNull(rawFade);
    state.fadeStep = n !== null ? Math.max(0, Math.trunc(n)) : null;
  }
  if (patch.showSkip !== undefined) state.showSkip = Boolean(patch.showSkip);
  if (patch.skippable !== undefined) state.showSkip = Boolean(patch.skippable);
  if (patch.skipPressed !== undefined) {
    state.skipPressed = Boolean(patch.skipPressed);
    if (state.skipPressed) state.skipAppear = false;
  }
  if (patch.skipAppear !== undefined) {
    state.skipAppear = Boolean(patch.skipAppear) && !state.skipPressed && state.phase !== 'close';
  }
}

/** Apply alpha/fade/skip/phase patch fields onto banner state. */
function applyStatePatch(state, patch) {
  if (!patch || typeof patch !== 'object') return false;
  const prevPhase = state.phase;
  if (patch.closing === true) state.phase = 'close';
  else if (patch.appearing === true) state.phase = 'appear';
  else if (patch.phase !== undefined || patch.state !== undefined) {
    state.phase = normalizePhase(patch.phase ?? patch.state, state.phase);
  }
  mergeTextPatch(state, patch);
  mergePresentationPatch(state, patch);
  return state.phase !== prevPhase;
}

/** Hydrate Form 26 controls and authored backdrop sprites. */
function hydrateForm26(form, state, bg, restart, settledAppear) {
  const showLower = state.subName !== '';
  hydrateGroup(form, F26_UPPER_GROUP, state.phase, restart, settledAppear);
  if (showLower) hydrateGroup(form, F26_LOWER_GROUP, state.phase, restart, settledAppear);
  else hideGroup(form, F26_LOWER_GROUP, restart);
  const showText = state.phase === 'idle' || state.phase === 'close';
  setHidden(form.controlByReg(F26_UPPER_TXT_REG), !showText || state.name === '');
  setHidden(form.controlByReg(F26_LOWER_TXT_REG), !showText || !showLower);
  if (state.showSkip) hydrateGroup(form, F26_SKIP_GROUP, resolveSkipKey(state), restart);
  else hideGroup(form, F26_SKIP_GROUP, restart);
  applySkipClip(form, F26_SKIP_GROUP, F26_SKIP_TOUCH_REG);
  hydrateBackdropSprites(bg, state.phase, restart);
}

/** Hydrate Form 27 controls. */
function hydrateForm27(form, state, restart, settledAppear) {
  hydrateGroup(form, F27_BAND_GROUP, state.phase, restart, settledAppear);
  hydrateGroup(form, F27_DIVIDER_GROUP, state.phase, restart, settledAppear);
  hydrateGroup(form, F27_LABEL_GROUP, state.phase, restart, settledAppear);
  setHidden(form.controlByReg(F27_GOAL_TXT_REG), state.phase === 'close' || state.name === '');
  if (state.achieved) hydrateGroup(form, F27_EMBLEM_GROUP, state.phase, restart, settledAppear);
  else hideGroup(form, F27_EMBLEM_GROUP, restart);
  setHidden(form.controlByReg(F27_SKIP_PANEL_REG), !state.showSkip);
  if (state.showSkip) hydrateGroup(form, F27_SKIP_GROUP, resolveSkipKey(state), restart);
  else hideGroup(form, F27_SKIP_GROUP, restart);
  applySkipClip(form, F27_SKIP_GROUP, F27_SKIP_TOUCH_REG);
}

/** Hand off one appear sprite to its idle partner on SPRITE_END. */
function transitionAppearToIdle(form, group, extraAction) {
  setHidden(form.controlByReg(group.appear), true);
  stopPlaying(form.controlByReg(group.appear));
  const idleCtrl = form.controlByReg(group.idle);
  setHidden(idleCtrl, false);
  playFromStart(idleCtrl, 0);
  if (typeof extraAction === 'function') extraAction();
}

/** Wire Form 26 text panels, keypresses, and SPRITE_END hand-offs. */
function wireForm26(form, state, bg, settledAppear, o) {
  form.setEventHandler(F26_UPPER_TXT_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1 || state.name === '') return false;
    const alpha01 = resolveEffectiveAlpha(state);
    if (alpha01 <= 0) return false;
    const r = arg?.sender?.rect ?? { x: 316, y: 253, w: 355, h: 43 };
    const view = viewSize(form);
    const font = rop5FontSlot(0, isRoP5SmallUi(view.width, view.height));
    paintTextOp(arg, {
      role: 'mapname-upper-text', panel: 'UTxt', text: state.name,
      anchorBox: [Math.trunc(r.x + r.w / 2), Math.trunc(r.y + r.h / 2), r.w, font.height],
      align: 'center', valign: 'middle', font,
      fill: F26_UPPER_FILL, outline: F26_UPPER_OUTLINE, alpha01,
    });
    return false;
  });
  form.setEventHandler(F26_LOWER_TXT_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1 || state.subName === '') return false;
    const alpha01 = resolveEffectiveAlpha(state);
    if (alpha01 <= 0) return false;
    const r = arg?.sender?.rect ?? { x: 328, y: 302, w: 355, h: 30 };
    const font = ROP5_FONT_SLOTS.slot1;
    paintTextOp(arg, {
      role: 'mapname-lower-text', panel: 'DTxt', text: state.subName,
      anchorBox: [Math.trunc(r.x + r.w / 2), r.y, r.w, font.height],
      align: 'center', valign: 'top', font,
      fill: F26_LOWER_FILL, outline: F26_LOWER_OUTLINE, alpha01,
    });
    return false;
  });
  form.setEventHandler(F26_UPPER_GROUP.appear, CFL_UI_EVENT.SPRITE_END, () => {
    settledAppear.add(F26_UPPER_GROUP.appear);
    transitionAppearToIdle(form, F26_UPPER_GROUP, () => {
      state.phase = 'idle';
      setHidden(form.controlByReg(F26_UPPER_TXT_REG), state.name === '');
      setHidden(bg.glow, false);
      playFromStart(bg.glow, 2);
    });
    return true;
  });
  form.setEventHandler(F26_LOWER_GROUP.appear, CFL_UI_EVENT.SPRITE_END, () => {
    settledAppear.add(F26_LOWER_GROUP.appear);
    transitionAppearToIdle(form, F26_LOWER_GROUP, () => {
      setHidden(form.controlByReg(F26_LOWER_TXT_REG), state.subName === '');
    });
    return true;
  });
  form.setEventHandler(F26_SKIP_GROUP.appear, CFL_UI_EVENT.SPRITE_END, () => {
    settledAppear.add(F26_SKIP_GROUP.appear);
    state.skipAppear = false;
    transitionAppearToIdle(form, F26_SKIP_GROUP, null);
    return true;
  });
  form.setEventHandler(F26_UPPER_GROUP.close, CFL_UI_EVENT.SPRITE_END, () => {
    if (typeof o.onDismiss === 'function') o.onDismiss({ reason: 'sprite-end', formId: 26 });
    return false;
  });
  wireDismissKeypress(form, F26_ALLTOUCH_REG, 'alltouch', 26, o.onDismiss);
  wireDismissKeypress(form, F26_SKIP_TOUCH_REG, 'skip', 26, o.onDismiss);
}

/** Wire Form 27 goal text panel, keypresses, and SPRITE_END hand-offs. */
function wireForm27(form, state, settledAppear, o) {
  form.setEventHandler(F27_GOAL_TXT_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1 || state.name === '') return false;
    const alpha01 = resolveEffectiveAlpha(state);
    if (alpha01 <= 0) return false;
    const r = arg?.sender?.rect ?? { x: 0, y: 282, w: 960, h: 66 };
    const view = viewSize(form);
    const font = rop5FontSlot(0, isRoP5SmallUi(view.width, view.height));
    paintTextOp(arg, {
      role: 'biggoal-text', panel: 'GoalTxt', text: state.name,
      anchorBox: [Math.trunc(r.x + r.w / 2), r.y + F27_GOAL_GLYPH_OFFSET_Y, r.w, font.height],
      align: 'center', valign: 'top', font,
      fill: state.color, outline: state.outlineColor, alpha01,
    });
    return false;
  });
  for (const group of [F27_BAND_GROUP, F27_DIVIDER_GROUP, F27_LABEL_GROUP, F27_EMBLEM_GROUP, F27_SKIP_GROUP]) {
    form.setEventHandler(group.appear, CFL_UI_EVENT.SPRITE_END, () => {
      settledAppear.add(group.appear);
      const completesAppear = (group === F27_DIVIDER_GROUP && !state.achieved)
        || (group === F27_EMBLEM_GROUP && state.achieved);
      const onIdle = () => {
        if (group === F27_SKIP_GROUP) state.skipAppear = false;
        if (completesAppear) state.phase = 'idle';
      };
      transitionAppearToIdle(form, group, onIdle);
      return true;
    });
  }
  form.setEventHandler(F27_DIVIDER_GROUP.close, CFL_UI_EVENT.SPRITE_END, () => {
    if (typeof o.onDismiss === 'function') o.onDismiss({ reason: 'sprite-end', formId: 27 });
    return false;
  });
  wireDismissKeypress(form, F27_ALLTOUCH_REG, 'alltouch', 27, o.onDismiss);
  wireDismissKeypress(form, F27_SKIP_TOUCH_REG, 'skip', 27, o.onDismiss);
}

/** @param {any} form @param {number} reg @param {string} reason @param {number} formId @param {any} onDismiss */
function wireDismissKeypress(form, reg, reason, formId, onDismiss) {
  form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
    if (!isReleaseIn(arg)) return false;
    if (typeof onDismiss === 'function') onDismiss({ reason, formId, regIndex: reg });
    return true;
  });
}

/** Snapshot adapter state for `getState()`. */
function snapshotState(state) {
  return {
    phase: state.phase,
    name: state.name,
    subName: state.subName,
    alpha: state.alpha,
    fadeStep: state.fadeStep,
    effectiveAlpha: resolveEffectiveAlpha(state),
    achieved: state.achieved,
    showSkip: state.showSkip,
    skipPressed: state.skipPressed,
    skipAppear: state.skipAppear,
    color: state.color,
    outlineColor: state.outlineColor,
  };
}

/**
 * Create an InGame Banner adapter (Form 26 MapName or Form 27 BigGoal)
 * over a fresh `cfl-ui` form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_25.bin` or `1_26.bin`
 * @param {{ surface?: any, formId?: number, phase?: any, state?: any, appearing?: boolean, closing?: boolean, name?: string, title?: string, text?: string, goal?: string, goalText?: string, subName?: string, dText?: string, alpha?: number | null, alphaPct?: number | null, fadeStep?: number | null, counter?: number | null, stateTicks?: number | null, achieved?: boolean, showSkip?: boolean, skippable?: boolean, skipPressed?: boolean, skipAppear?: boolean, color?: string, outlineColor?: string, onDismiss?: ((arg: any) => void) | null }} [opts]
 * @returns {{ form: any, setState: (patch: Record<string, any>) => any, getState: () => any }}
 */
export function createCflUiBannerForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const isBigGoal = (form.formId ?? o.formId ?? 26) === 27;
  const state = buildInitialState(isBigGoal, o);
  const bg = resolveBackdropSprites(form);
  /** @type {Set<number>} */
  const settledAppear = new Set();

  const hydrate = (/** @type {boolean} */ restart) => {
    if (isBigGoal) hydrateForm27(form, state, restart, settledAppear);
    else hydrateForm26(form, state, bg, restart, settledAppear);
  };

  if (isBigGoal) wireForm27(form, state, settledAppear, o);
  else wireForm26(form, state, bg, settledAppear, o);

  const baseResize = form.resize;
  form.resize = (/** @type {number} */ w, /** @type {number} */ h) => {
    const changed = baseResize(w, h);
    if (changed) {
      applySkipClip(form, isBigGoal ? F27_SKIP_GROUP : F26_SKIP_GROUP, isBigGoal ? F27_SKIP_TOUCH_REG : F26_SKIP_TOUCH_REG);
    }
    return changed;
  };

  hydrate(true);

  return {
    form,
    setState(patch) {
      const phaseChanged = applyStatePatch(state, patch);
      if (phaseChanged && state.phase === 'appear') settledAppear.clear();
      hydrate(phaseChanged);
      return snapshotState(state);
    },
    getState() {
      return snapshotState(state);
    },
  };
}
