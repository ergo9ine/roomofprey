// @ts-check
/** RoP5 `cfl-ui` in-game Investigation adapter: Subs (Form 34, `1_33.bin`).
 *
 * Non-singleton per-call `createCflUiForm` wrapper for `cBaseFormSubs`:
 * - Default settled title (`phase: 'title'`) matches all 39 ops of
 *   `ingame_subs_34.json`: `#000000` alpha 153 scrim rect, `299:0` film frame
 *   at cut 0 (with link-FX scaling on offscreen parts), `67:6` strip (via `67:7`
 *   appear -> `SPRITE_END`), `67:0` hairline, `67:18` plate (via `67:19`,
 *   clipped to `[406, 234, 149, 54]`), and Slot-0 38px title text `'질문'` at
 *   native fade alpha 26 (`26 / 255`).
 * - Supports `title`, `intro`, `reel`, `answer`, `highlight`, `confirm`,
 *   `clear`, and `fail` phases.
 * - All appear -> idle transitions advance strictly through `SPRITE_END` and
 *   `processTick` (zero hardcoded `cutIdx` overrides). Draw is pure.
 * @module ui/rop5/cfl-ui/ingame/subs-form
 */

import { parseStyledRuns } from '../styled-runs.js';
import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from '../control.js';
import { createCflUiForm } from '../form.js';
import { rop5SubsClueRect } from '../../subs-clues.js';
import {
  cflUiAlphaByte,
  cflUiAnchoredBox,
  cflUiBlendMode,
  cflUiClipRect,
  cflUiIntersectClip,
  paintCflUiSprite,
} from '../index.js';
import { describeRoP5Cut, describeRoP5Frame } from '../../../render/sprite.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../../../core/sprite-anim.js';
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING, ROP5_ID_SELF_HIT } from '../../forms.js';
import { isRoP5SmallUi } from '../../dialogue.js';
import {
  ROP5_FONT_SLOTS,
  paintRop5TextBlock,
  rop5FontSlot,
  wrapRop5TextLines,
} from '../../../render/typography.js';

const DEFAULT_TITLE = '질문';
const DEFAULT_FILM_SET = 299;
const DEFAULT_TITLE_ALPHA = 26 / 255;
const SCRIM_COLOR = '#000000';
const SCRIM_ALPHA_TITLE = 153 / 255;
const SCRIM_ALPHA_END = 0.8;
const DEFAULT_TEXT_COLOR = '#ffffff';
const DEFAULT_OUTLINE_COLOR = '#000000';

/** Form 34 (`1_33.bin`) register map matching `ROP5_SUBS_WIRING`. */
const REGS = Object.freeze({
  cusBefDraw: 0,
  band297Idle: 1,
  band297Appear: 2,
  band297Close: 3,
  downInfo: 4,
  film: 5,
  cluePanel: 6,
  clues: Object.freeze([7, 8, 9, 10, 11]),
  subsGauge: 12,
  info: Object.freeze({ idle: 13, appear: 14, close: 15, pressed: 16 }),
  cusDraw1: 17,
  startContainer: 18,
  startBand: Object.freeze({ idle: 19, appear: 20, close: 21 }),
  startHairline: 22,
  startPlate: Object.freeze({ idle: 23, appear: 24, close: 25 }),
  startTxt: 26,
  endContainer: 27,
  clearBanner: Object.freeze({ idle: 28, appear: 29, close: 30 }),
  failBanner: Object.freeze({ idle: 31, appear: 32, close: 33 }),
  touchAll: 34,
  touchInfo: 35,
});

const APPEAR_PAIRS = Object.freeze([
  Object.freeze([REGS.band297Appear, REGS.band297Idle]),
  Object.freeze([REGS.info.appear, REGS.info.idle]),
  Object.freeze([REGS.startBand.appear, REGS.startBand.idle]),
  Object.freeze([REGS.startPlate.appear, REGS.startPlate.idle]),
  Object.freeze([REGS.clearBanner.appear, REGS.clearBanner.idle]),
  Object.freeze([REGS.failBanner.appear, REGS.failBanner.idle]),
]);

const VALID_PHASES = new Set([
  'title', 'intro', 'reel', 'intro-reel', 'answer', 'highlight',
  'zoom', 'confirm', 'film', 'damage', 'done', 'clear', 'end-success', 'fail',
]);

/** @param {any} value @returns {string} */
function textOf(value) {
  if (typeof value === 'string') return value;
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return textOf(value.text ?? value.label ?? '');
  return String(value);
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
  if (typeof value !== 'string') return 'title';
  const key = value.trim().toLowerCase();
  if (key === 'intro') return 'title';
  if (key === 'intro-reel') return 'reel';
  if (key === 'end-success') return 'clear';
  return VALID_PHASES.has(key) ? key : 'title';
}

/** @param {any} value @returns {number} */
function normalizeAlpha01(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  const scaled = n > 1 ? n / 255 : n;
  return Math.min(1, Math.max(0, scaled));
}

/** @param {any} value @returns {string | null} */
function normalizePressed(value) {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const key = value.trim();
  if (key === 'info' || key === 'pnlInfoBut') return 'pnlInfoBut';
  if (/^pnlClue_0[0-4]$/.test(key)) return key;
  return key;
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
  for (const part of frame.parts ?? []) {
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

/** Apply a parsed sprite link's scaleX/scaleY percent to one emitted op rect. */
function applyPartScale(op, part) {
  const sx = Number.isFinite(part?.fx?.scaleX) ? part.fx.scaleX : 100;
  const sy = Number.isFinite(part?.fx?.scaleY) ? part.fx.scaleY : 100;
  if (sx === 100 && sy === 100) return op;
  const w = Math.round(op.w * (sx / 100));
  const h = Math.round(op.h * (sy / 100));
  const originPivot = Array.isArray(part?.fx?.transforms)
    && part.fx.transforms.some((/** @type {any} */ t) => t.kind === 'scale' && t.tag === 0x101);
  const dx = Math.round((w - op.w) / 2);
  const dy = Math.round((h - op.h) / 2);
  return { ...op, x: originPivot ? op.x : op.x - dx, y: originPivot ? op.y : op.y - dy, w, h };
}

/** Paint the Form 34 film sprite with link-FX scaling and surface clip. */
function paintFilmSprite(arg, form, state, filmAnim) {
  if (!Number.isInteger(state.filmSetNo) || state.filmSetNo < 0) return;
  const view = viewSize(form);
  const pt = { x: Math.trunc(view.width / 2), y: Math.trunc(view.height / 2) };
  const clip = [0, 0, view.width, view.height];
  const cutIdx = state.phase === 'title' ? 0 : filmAnim.cutIdx;
  const parts = typeof arg?.traceSink === 'function'
    ? resolveVisibleParts(arg?.assets, state.filmSetNo, 0, cutIdx, pt)
    : [];
  let partIdx = 0;
  const sink = typeof arg?.traceSink === 'function' ? (/** @type {any} */ op) => {
    const scaled = applyPartScale(op, parts[partIdx]);
    partIdx += 1;
    arg.traceSink(scaled);
  } : null;
  paintCflUiSprite(arg?.ctx ?? null, arg?.assets ?? null, state.filmSetNo, 0, cutIdx, pt, {
    form,
    formId: form.formId ?? 34,
    role: 'subs-film',
    panel: 'pnlFilm',
    clip,
    traceSink: sink,
  });
}

/** @param {any} o @returns {any} */
function createInitialState(o) {
  const rawQuestions = Array.isArray(o.questions) ? o.questions : (Array.isArray(o.clues) ? o.clues : []);
  const rawTitle = o.title ?? o.text;
  return {
    phase: normalizePhase(o.phase ?? o.stage ?? 'title'),
    title: rawTitle !== undefined ? textOf(rawTitle) : DEFAULT_TITLE,
    questions: rawQuestions.map(textOf),
    clueImgSet: Number.isInteger(o.clueImgSet) ? o.clueImgSet : null,
    selectedIdx: Number.isInteger(o.selectedIdx) ? Math.max(0, o.selectedIdx) : 0,
    timerSec: Number.isFinite(o.timerSec) ? Math.max(0, Math.trunc(o.timerSec)) : null,
    filmSetNo: Number.isInteger(o.filmSetNo) ? o.filmSetNo : DEFAULT_FILM_SET,
    titleAlpha: normalizeAlpha01(o.titleAlpha, DEFAULT_TITLE_ALPHA),
    pressedPanel: normalizePressed(o.pressedPanel ?? o.pressed ?? null),
  };
}

/** @param {any} state @param {any} patch */
function patchContentState(state, patch) {
  if ('clueImgSet' in patch) state.clueImgSet = patch.clueImgSet;
  if ('title' in patch || 'text' in patch) state.title = textOf(patch.title ?? patch.text);
  if ('questions' in patch || 'clues' in patch) {
    const raw = patch.questions ?? patch.clues;
    state.questions = Array.isArray(raw) ? raw.map(textOf) : [];
  }
  if ('selectedIdx' in patch && Number.isInteger(patch.selectedIdx)) {
    state.selectedIdx = Math.max(0, patch.selectedIdx);
  }
}

/** @param {any} state @param {any} patch */
function patchMetaState(state, patch) {
  if ('timerSec' in patch) {
    state.timerSec = Number.isFinite(patch.timerSec) ? Math.max(0, Math.trunc(patch.timerSec)) : null;
  }
  if ('filmSetNo' in patch && Number.isInteger(patch.filmSetNo)) state.filmSetNo = patch.filmSetNo;
  if ('titleAlpha' in patch) state.titleAlpha = normalizeAlpha01(patch.titleAlpha, DEFAULT_TITLE_ALPHA);
  if ('pressedPanel' in patch || 'pressed' in patch) {
    state.pressedPanel = normalizePressed(patch.pressedPanel ?? patch.pressed);
  }
}

/** @param {any} state @param {any} patch */
function applyStatePatch(state, patch) {
  if (!patch || typeof patch !== 'object') return;
  if ('phase' in patch || 'stage' in patch) state.phase = normalizePhase(patch.phase ?? patch.stage);
  patchContentState(state, patch);
  patchMetaState(state, patch);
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

/** @param {any} form @param {any} group @param {boolean} enabled @param {boolean} pressed @param {Set<number>} appearDone */
function syncSpriteGroup(form, group, enabled, pressed, appearDone) {
  setHidden(form.controlByReg(group.close), true);
  stopPlaying(form.controlByReg(group.close));
  if (group.pressed !== undefined) {
    setHidden(form.controlByReg(group.pressed), !(enabled && pressed));
  }
  const appearCtrl = form.controlByReg(group.appear);
  const idleCtrl = form.controlByReg(group.idle);
  if (!enabled || (group.pressed !== undefined && pressed)) {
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

/** Sync band, clue rows, info card, start overlay, and clear/fail banners. */
function syncSubsVisibility(form, state, appearDone) {
  const phase = state.phase;
  const isTitle = phase === 'title';
  const isAnswer = ['answer', 'highlight', 'zoom', 'confirm'].includes(phase);
  const isEnd = phase === 'clear' || phase === 'fail';
  setHidden(form.controlByReg(REGS.touchAll), !(isTitle || isEnd || phase === 'confirm'));
  setHidden(form.controlByReg(REGS.touchInfo), !isAnswer);
  setHidden(form.controlByReg(REGS.cusBefDraw), false);
  setHidden(form.controlByReg(REGS.cusDraw1), true);
  setHidden(form.controlByReg(REGS.subsGauge), true);
  syncSpriteGroup(form, { idle: REGS.band297Idle, appear: REGS.band297Appear, close: REGS.band297Close }, isAnswer, false, appearDone);
  setHidden(form.controlByReg(REGS.downInfo), !isAnswer);
  setHidden(form.controlByReg(REGS.film), false);
  setHidden(form.controlByReg(REGS.cluePanel), !isAnswer || phase === 'confirm');
  const view = viewSize(form);
  for (const [i, reg] of REGS.clues.entries()) {
    const ctrl = form.controlByReg(reg);
    const active = phase === 'answer' && i < state.questions.length;
    setHidden(ctrl, !active);
    if (active && ctrl && Number.isInteger(state.clueImgSet)) {
      ctrl.rect = rop5SubsClueRect(i, state.questions.length, view.width, view.height);
    }
  }
  syncSpriteGroup(form, REGS.info, isAnswer, state.pressedPanel === 'pnlInfoBut', appearDone);
  setHidden(form.controlByReg(REGS.startContainer), !isTitle);
  syncSpriteGroup(form, REGS.startBand, isTitle, false, appearDone);
  setHidden(form.controlByReg(REGS.startHairline), !isTitle);
  syncSpriteGroup(form, REGS.startPlate, isTitle, false, appearDone);
  setHidden(form.controlByReg(REGS.startTxt), !isTitle || state.title === '');
  setHidden(form.controlByReg(REGS.endContainer), !isEnd);
  syncSpriteGroup(form, REGS.clearBanner, phase === 'clear', false, appearDone);
  syncSpriteGroup(form, REGS.failBanner, phase === 'fail', false, appearDone);
}

/** Emit one fullscreen scrim rect with surface clip (pure draw). */
function emitFullscreenScrim(arg, form, alpha01) {
  const view = viewSize(form);
  if (arg?.ctx && typeof arg.ctx.fillRect === 'function') {
    const canSave = typeof arg.ctx.save === 'function' && typeof arg.ctx.restore === 'function';
    if (canSave) arg.ctx.save();
    try {
      arg.ctx.globalAlpha = alpha01;
      arg.ctx.fillStyle = SCRIM_COLOR;
      arg.ctx.fillRect(0, 0, view.width, view.height);
    } finally {
      if (canSave) arg.ctx.restore();
    }
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'rect',
    formId: form.formId ?? 34,
    box: [0, 0, view.width, view.height],
    color: SCRIM_COLOR,
    alpha: cflUiAlphaByte(alpha01),
    blend: cflUiBlendMode(null),
    clip: [0, 0, view.width, view.height],
  });
}

/** Paint + emit one canonical `text` op (pure draw). */
function emitTextOp(arg, spec) {
  const font = spec.font;
  const topLeft = cflUiAnchoredBox(spec.anchorBox, spec.align, spec.valign);
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  const alpha01 = spec.alpha01 ?? 1;
  const wrappedLines = wrapRop5TextLines(arg?.ctx, spec.text, topLeft[2], font);
  if (arg?.ctx && typeof arg.ctx.fillText === 'function') {
    paintRop5TextBlock(arg.ctx, {
      text: spec.text,
      font,
      x: topLeft[0],
      y: topLeft[1],
      w: topLeft[2],
      h: topLeft[3],
      fill: DEFAULT_TEXT_COLOR,
      outline: DEFAULT_OUTLINE_COLOR,
      alpha: alpha01,
      align: spec.align,
      valign: spec.valign,
      wrap: spec.wrap === true,
    });
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'text',
    formId: arg?.form?.formId ?? 34,
    role: spec.role,
    panel: spec.panel,
    text: spec.text,
    box: topLeft,
    align: spec.align,
    fontSlot: font.id,
    fontSize: font.size,
    lineHeight: font.height,
    baselineOffset: font.baselineOffset,
    color: DEFAULT_TEXT_COLOR,
    outlineColor: DEFAULT_OUTLINE_COLOR,
    alpha: cflUiAlphaByte(alpha01),
    blend: cflUiBlendMode(null),
    clip,
    wrappedLines: [...wrappedLines],
    styledRuns: parseStyledRuns(spec.text),
  });
}

/** @param {any} form @param {number} reg @param {(arg: any) => void} action */
function wireKeypress(form, reg, action) {
  form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
    if (!isReleaseIn(arg)) return false;
    action(arg);
    return true;
  });
}

/** Wire all Form 34 release-inside keypress callbacks. */
function wireInputHandlers(form, state, o) {
  REGS.clues.forEach((reg, idx) => {
    wireKeypress(form, reg, (arg) => {
      if (typeof o.onSelect === 'function') o.onSelect(idx, { ...arg, panel: `pnlClue_0${idx}`, regIndex: reg });
    });
  });
  wireKeypress(form, REGS.touchAll, (arg) => {
    const payload = { ...arg, panel: 'pnlAllTouch', regIndex: REGS.touchAll };
    if (typeof o.onAllTouch === 'function') o.onAllTouch(payload);
    if (state.phase === 'confirm' && typeof o.onConfirm === 'function') o.onConfirm(payload);
  });
  wireKeypress(form, REGS.touchInfo, (arg) => {
    const payload = { ...arg, panel: 'pnlInfoBut', regIndex: REGS.touchInfo };
    if (typeof o.onInfo === 'function') o.onInfo(payload);
    if (typeof o.onCancel === 'function') o.onCancel(payload);
  });
}

/** Check whether an appear leg's rest partner should activate on `SPRITE_END`. */
function isAppearPartnerActive(state, appearReg) {
  const phase = state.phase;
  const isAnswer = ['answer', 'highlight', 'zoom', 'confirm'].includes(phase);
  if (appearReg === REGS.band297Appear) return isAnswer;
  if (appearReg === REGS.info.appear) return isAnswer && state.pressedPanel !== 'pnlInfoBut';
  if (appearReg === REGS.startBand.appear || appearReg === REGS.startPlate.appear) return phase === 'title';
  if (appearReg === REGS.clearBanner.appear) return phase === 'clear';
  if (appearReg === REGS.failBanner.appear) return phase === 'fail';
  return false;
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

// DrawEachClue draws the back (2*i + 1) before the face (2*i).
// The film covers the whole surface, so it can host the dynamically centred
// panels without clipping them to their original unpositioned form cells.
function drawClueCard(arg, state, view, i) {
  const box = rop5SubsClueRect(i, state.questions.length, view.width, view.height);
  const setNo = state.clueImgSet;
  const panel = `pnlClue_0${i}`;
  if (Number.isInteger(setNo) && setNo >= 0) {
    for (const imgNo of [i * 2 + 1, i * 2]) {
      const entry = arg.assets?.imageAt?.(setNo, imgNo);
      const drawable = entry && typeof entry === 'object' && 'drawable' in entry ? entry.drawable : entry;
      if (!drawable) continue;
      arg.ctx?.drawImage?.(drawable, box.x, box.y, box.w, box.h);
      arg.traceSink?.({
        kind: 'image', role: 'subs-clue', panel, formId: 34, setNo, imgNo, ...box,
        box: [box.x, box.y, box.w, box.h], alpha: 255, clip: [0, 0, view.width, view.height],
        srcRect: [0, 0, entry.w ?? drawable.width, entry.h ?? drawable.height],
        flip: false, blend: cflUiBlendMode(null),
      });
    }
  }
  const label = state.questions[i].split(':')[0];
  if (label) emitTextOp(arg, {
    role: 'subs-clue-label', panel, text: label,
    anchorBox: [box.x + (box.w >> 1), box.y + box.h, box.w, ROP5_FONT_SLOTS.slot1.height],
    align: 'center', valign: 'top', font: ROP5_FONT_SLOTS.slot1,
  });
}

function drawSubsChoices(arg, state, form) {
  if (!Number.isInteger(state.clueImgSet) || state.clueImgSet < 0) return;
  if (state.phase !== 'answer' && state.phase !== 'highlight') return;
  const view = viewSize(form);
  const font = rop5FontSlot(0, isRoP5SmallUi(view.width, view.height));
  if (state.title) emitTextOp(arg, {
    role: 'subs-prompt', panel: 'pnlFilm', text: state.title,
    anchorBox: [view.width >> 1, Math.round(view.height * 0.55), Math.round(view.width * 0.9), font.height * 2],
    align: 'center', valign: 'middle', font, wrap: true,
  });
  for (let i = 0; i < state.questions.length; i += 1) drawClueCard(arg, state, view, i);
}

/** Wire pure draw hooks for scrim, film sprite, start title, and answer band caption. */
function wireDrawHandlers(form, state, getFilmAnim) {
  form.setEventHandler(REGS.cusBefDraw, CFL_UI_EVENT.DRAW, (arg) => {
    if (arg?.stage === 0) {
      const end = state.phase === 'clear' || state.phase === 'fail';
      emitFullscreenScrim(arg, form, end ? SCRIM_ALPHA_END : SCRIM_ALPHA_TITLE);
    }
    return false;
  });
  form.setEventHandler(REGS.film, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 0) return false;
    paintFilmSprite(arg, form, state, getFilmAnim());
    drawSubsChoices(arg, state, form);
    return false;
  });

  form.setEventHandler(REGS.startTxt, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1 || state.phase !== 'title' || state.title === '') return false;
    const view = viewSize(form);
    const font = rop5FontSlot(0, isRoP5SmallUi(view.width, view.height));
    const r = arg?.sender?.rect ?? { x: 0, y: 291, w: 960, h: 100 };
    emitTextOp(arg, {
      role: 'subs-title',
      panel: 'pnlStart_Text',
      text: state.title,
      anchorBox: [Math.trunc(r.x + r.w / 2), r.y, r.w, font.height],
      align: 'center',
      valign: 'top',
      font,
      alpha01: state.titleAlpha,
    });
    return false;
  });

  form.setEventHandler(REGS.downInfo, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    if (state.phase === 'confirm' && state.title) {
      const view = viewSize(form);
      const font = rop5FontSlot(0, isRoP5SmallUi(view.width, view.height));
      const r = arg.sender.rect;
      emitTextOp(arg, {
        role: 'subs-prompt', panel: 'pnlDownInfo', text: state.title,
        anchorBox: [view.width >> 1, r.y + (r.h >> 1), view.width - 20, font.height],
        align: 'center', valign: 'middle', font,
      });
      return false;
    }
    if (state.phase !== 'answer') return false;
    const caption = state.questions[state.selectedIdx] ?? '';
    if (caption === '') return false;
    const view = viewSize(form);
    const font = ROP5_FONT_SLOTS.slot1;
    const y = Math.round(586 * (view.height / 640));
    emitTextOp(arg, {
      role: 'subs-question',
      panel: 'pnlDownInfo',
      text: caption,
      anchorBox: [Math.trunc(view.width / 2), y, view.width, font.height],
      align: 'center',
      valign: 'top',
      font,
      alpha01: 1,
    });
    return false;
  });
}

/** @param {any} state @returns {any} */
function snapshotState(state) {
  return {
    phase: state.phase,
    title: state.title,
    questions: [...state.questions],
    selectedIdx: state.selectedIdx,
    timerSec: state.timerSec,
    filmSetNo: state.filmSetNo,
    titleAlpha: state.titleAlpha,
    pressedPanel: state.pressedPanel,
  };
}

/**
 * Create an in-game Subs / Interrogation adapter (Form 34, `1_33.bin`) over a fresh `cfl-ui` form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_33.bin`
 * @param {{
 *   surface?: any,
 *   phase?: string,
 *   stage?: string,
 *   title?: string,
 *   text?: string,
 *   questions?: any[],
 *   clues?: any[],
 *   selectedIdx?: number,
 *   timerSec?: number | null,
 *   filmSetNo?: number,
 *   titleAlpha?: number,
 *   pressedPanel?: string | null,
 *   pressed?: string | null,
 *   onSelect?: ((index: number, arg: any) => void) | null,
 *   onConfirm?: ((arg: any) => void) | null,
 *   onCancel?: ((arg: any) => void) | null,
 *   onInfo?: ((arg: any) => void) | null,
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
export function createCflUiSubsForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const state = createInitialState(o);
  const appearDone = new Set();
  let filmAnim = freshRoP5Anim(0);

  const syncVisibility = () => syncSubsVisibility(form, state, appearDone);

  syncSpriteClips(form);
  for (const reg of [REGS.touchAll, REGS.touchInfo, ...REGS.clues]) {
    const ctrl = form.controlByReg(reg);
    if (ctrl) ctrl.idWord |= ROP5_ID_SELF_HIT;
  }
  wireInputHandlers(form, state, o);
  wireAppearHandlers(form, state, appearDone);
  wireDrawHandlers(form, state, () => filmAnim);
  syncVisibility();

  const baseProcessTick = form.processTick;
  form.presentationTick = (spriteLookup) => {
    if (['reel', 'film', 'answer', 'highlight', 'zoom', 'confirm'].includes(state.phase)) {
      const set = resolveSpriteSet(spriteLookup, state.filmSetNo);
      const data = set?.spriteDatas?.[0] ?? null;
      if (data) {
        const res = describeRoP5NextCut(data, filmAnim);
        filmAnim = res.state;
        return res.advanced || res.ended;
      }
    }
    return false;
  };
  form.processTick = (spriteLookup, present = true) => {
    const advanced = baseProcessTick(spriteLookup);
    return (present && form.presentationTick(spriteLookup)) || advanced;
  };

  const baseResize = form.resize;
  form.resize = (/** @type {number} */ w, /** @type {number} */ h) => {
    const changed = baseResize(w, h);
    if (changed) syncSpriteClips(form);
    return changed;
  };

  return {
    form,
    setState(patch) {
      const prevPhase = state.phase;
      applyStatePatch(state, patch);
      if (state.phase !== prevPhase && state.phase === 'reel') filmAnim = freshRoP5Anim(0);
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
