// @ts-check
/** RoP5 `cfl-ui` hub adapter: Episode Intro Form 44 (`1_43.bin`).
 *
 * A fresh `createCflUiForm` per call (non-singleton). Wiring regs are the
 * decoded Intro rows in `ui/wiring.js` (OnConstruct 0x105319): CancelBtn
 * 97, RightBottomBtn1 98 (new game), RightBottomBtn2 99 (replay),
 * VoiceBuyBtn 102, VoiceDownloadBtn 103 (keypress, release-inside only).
 *
 * Startup/rest visibility is hydrated on construction (`setHidden` on
 * inactive pressed/appear/disappear/replay/locked/currency overlays), and
 * active appear-leg sprites hand off to their idle partners through
 * `SPRITE_END`. Draw is pure and single-emission: stage hooks paint the
 * scaled `SET_72:0` backdrop (reg 0), scaled `SET_464:31` mid-stripe
 * (reg 1, stage-0 intercept), `SET_472:1` portrait (reg 4, center-y),
 * `SET_545:2` title (reg 5), `SET_976:0` part numeral (reg 21),
 * `SET_512:1` chapter numeral (reg 25), `SET_464:4` RBB1 (reg 78), and
 * the 3 text ops on regs 9/38/64 matching `episode_intro_startup` exact
 * top-left `box`, `clip`, `color`, `outlineColor`, `fontSlot`, and
 * `wrappedLines` in canonical `rop5-draw-trace-v1` schema.
 * @module ui/rop5/cfl-ui/forms/intro-form
 */

import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from '../control.js';
import { createCflUiForm } from '../form.js';
import {
  cflUiAlphaByte,
  cflUiAnchoredBox,
  cflUiBlendMode,
  cflUiClipRect,
  paintCflUiSprite,
} from '../index.js';
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING } from '../../forms.js';
import { isRoP5SmallUi } from '../../dialogue.js';
import { describeRoP5Cut, describeRoP5Frame } from '../../../render/sprite.js';
import {
  ROP5_FONT_SLOTS,
  paintRop5TextBlock,
  rop5FontSlot,
  wrapRop5TextLines,
} from '../../../render/typography.js';

const HOST_REG = 0;
const MID_STRIPE_REG = 1;
const FACE_REG = 4;
const TITLE_REG = 5;
const SUMMARY_REG = 9;
const SUB_SUMMARY_REG = 13;
const PART_NUM_REG = 21;
const CH_NUM_REG = 25;
const COMPLETION_REG = 38;
const VOICE_STATUS_REG = 64;
const RBB1_REG = 78;
const RBB2_REG = 80;
const CANCEL_REG = 97;
const NEW_GAME_REG = 98;
const REPLAY_REG = 99;
const VOICE_BUY_REG = 102;
const VOICE_DOWNLOAD_REG = 103;

const DEFAULT_BG_SET = 72;
const DEFAULT_FACE_SET = 472;
const DEFAULT_TITLE_SET = 545;
const DEFAULT_PART_SET = 976;
const DEFAULT_CH_NUM_SET = 512;
const RBB_SPRITE_SET = 464;

const SUMMARY_FILL = '#b8b8b8';
const SUMMARY_OUTLINE = '#000000';
const COMPLETE_FILL = '#ffffff';
const VOICE_FILL = '#878787';

/** Form 44 inactive appear/disappear/pressed/currency/voice/replay/cost/fade regs. */
const INTRO_HIDDEN_REGS = Object.freeze([
  2, 3, 7, 8, 10, 11, 12, 13, 15, 16, 17, 19, 20, 23, 24,
  27, 28, 29, 30, 31, 32, 33, 34, 36, 37, 39, 46, 51, 56,
  62, 63, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76,
  79, 80, 81, 82, 87, 92, 93, 95,
]);
/** Form 44 always-shown startup/rest regs (kind-specific regs added in helper). */
const INTRO_BASE_VISIBLE_REGS = Object.freeze([0, 1, 4, 5, 14, 18, 61, 64, 77, 78, 94]);
/** Form 44 appear -> idle sprite reg pairs (`1_43.bin`). */
const APPEAR_PAIRS = Object.freeze([
  Object.freeze([2, 1]),
  Object.freeze([7, 6]),
  Object.freeze([11, 10]),
  Object.freeze([15, 14]),
  Object.freeze([19, 18]),
  Object.freeze([23, 22]),
  Object.freeze([27, 26]),
  Object.freeze([30, 29]),
  Object.freeze([33, 32]),
  Object.freeze([36, 35]),
  Object.freeze([62, 61]),
  Object.freeze([66, 65]),
  Object.freeze([70, 69]),
  Object.freeze([74, 73]),
]);

/** @param {any} arg @returns {boolean} true only for a release-inside touch. */
function isReleaseIn(arg) {
  return arg?.touchType === CFL_UI_TOUCH_TYPE.RELEASE_IN;
}

/** @param {any} value @returns {number} integer 0..100 percent. */
function normalizePct(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.trunc(n))) : 0;
}

/** @param {any} value @returns {number} non-negative integer chapter. */
function normalizeChapter(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
}

/** @param {any} value @param {number} fallback @returns {number} positive integer set id. */
function normalizeSetId(value, fallback) {
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

/** @param {any} value @returns {string} plain text form. */
function textOf(value) {
  return value === null || value === undefined ? '' : String(value);
}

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

/** @param {any} ctrl ensure a sprite control has its playing flag enabled. */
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

/** @param {any} form @returns {{ width: number, height: number }} live size. */
function viewSize(form) {
  const surf = form?.surface ?? { width: 960, height: 640 };
  return {
    width: Number.isFinite(surf.width) && surf.width > 0 ? Math.trunc(surf.width) : 960,
    height: Number.isFinite(surf.height) && surf.height > 0 ? Math.trunc(surf.height) : 640,
  };
}

/** Visible regs for the active chapter kind (1 = MainEP, 2 = SubEP, 3 = Extra). */
function activeIntroRegs(state) {
  const shown = new Set(INTRO_BASE_VISIBLE_REGS);
  if (state.chapterKind === 1) {
    for (const reg of [6, 9, 21, 22, 25, 26, 35, 38]) shown.add(reg);
  } else {
    shown.add(10);
    shown.add(SUB_SUMMARY_REG);
    shown.add(state.chapterKind === 2 ? 29 : 32);
  }
  if (state.hasContinue) shown.add(RBB2_REG);
  return shown;
}

/** Sprite regs whose parent container rect defines their native clip (`1_43.bin`). */
const PARENT_CLIPPED_REGS = Object.freeze([MID_STRIPE_REG]);

/** @param {any} ctrl apply the parent container rect as `ctrl.clip` when valid. */
function applyParentClip(ctrl) {
  const rect = ctrl?.parent?.rect;
  if (!rect || !(rect.w > 0) || !(rect.h > 0)) return;
  ctrl.clip = { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
}

/** Hydrate Form 44 startup/rest visibility (hide inactive overlays cleanly). */
function hydrateIntroVisibility(form, state) {
  for (const reg of INTRO_HIDDEN_REGS) setHidden(form.controlByReg(reg), true);
  for (const reg of activeIntroRegs(state)) setHidden(form.controlByReg(reg), false);
  for (const reg of PARENT_CLIPPED_REGS) applyParentClip(form.controlByReg(reg));
}

/** Prefer `appearIdx` when present in the parsed sprite set, else `restIdx`, else 0. */
function appearDataIdx(assets, setNo, appearIdx, restIdx) {
  let len = 0;
  try {
    len = assets?.spriteSet?.(setNo)?.spriteDatas?.length ?? 0;
  } catch {
    return 0;
  }
  if (appearIdx < len) return appearIdx;
  return restIdx < len ? restIdx : 0;
}

/** Extract visible `framePlan.parts` for applying parsed link scale factors. */
function resolveVisibleParts(assets, setNo, dataIdx, cutIdx, pt) {
  if (!assets || typeof assets.spriteSet !== 'function') return [];
  let set;
  try {
    set = assets.spriteSet(setNo);
  } catch {
    return [];
  }
  const data = set?.spriteDatas?.[dataIdx] ?? set?.datas?.[dataIdx] ?? null;
  const cut = data?.cuts?.[cutIdx];
  if (!set || !cut) return [];
  const cutPlan = /** @type {any} */ (describeRoP5Cut(set, pt, cut, { set: setNo, dataUnknown1: data.unknown1 ?? 0 }));
  if (!cutPlan) return [];
  const frame = set.frames?.[cutPlan.frameIdx];
  if (!frame) return [];
  const images = new Map();
  for (const part of frame.parts ?? []) {
    const raw = assets.spriteImage?.(setNo, part.image) ?? assets.imageAt?.(setNo, part.image) ?? null;
    const drawable = raw?.drawable ?? raw;
    const w = drawable?.width ?? drawable?.w;
    const h = drawable?.height ?? drawable?.h;
    images.set(part.image, drawable && w > 0 && h > 0 ? { w, h } : null);
  }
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
  const x = originPivot ? op.x : Math.round(op.x + op.w / 2 - w / 2);
  const y = originPivot ? op.y : Math.round(op.y + op.h / 2 - h / 2);
  return { ...op, x, y, w, h };
}

/** Paint one sprite cut and scale trace part rects from its real link FX. */
function paintScaledSprite(arg, setNo, dataIdx, cutIdx, pt, opts = {}) {
  const parts = typeof arg?.traceSink === 'function'
    ? resolveVisibleParts(arg?.assets, setNo, dataIdx, cutIdx, pt)
    : [];
  let partIdx = 0;
  const sink = typeof arg?.traceSink === 'function' ? (/** @type {any} */ op) => {
    const scaled = applyPartScale(op, parts[partIdx]);
    partIdx += 1;
    arg.traceSink(scaled);
  } : null;
  paintCflUiSprite(arg?.ctx ?? null, arg?.assets ?? null, setNo, dataIdx, cutIdx, pt, {
    ...opts, form: arg?.form ?? null, traceSink: sink,
  });
}

/** Paint the panoramic `SET_72:0` backdrop at native integer zoom (`floor(viewH*100/768)`). */
function paintBgLayer(arg, bgSetNo, view) {
  const zoomPct = Math.max(1, Math.floor((view.height * 100) / 768));
  const scale = zoomPct / 100;
  const tileW = Math.max(1, Math.round(512 * scale));
  const originX = Math.trunc((view.width - tileW * 3) / 2);
  const clip = cflUiClipRect([0, 0, view.width, view.height], arg?.form ?? null);
  const ctx2d = arg?.ctx ?? null;
  const canScale = Boolean(ctx2d && typeof ctx2d.save === 'function'
    && typeof ctx2d.scale === 'function' && typeof ctx2d.restore === 'function');
  const scaledPt = canScale ? { x: Math.ceil(originX / scale), y: 1 } : { x: originX, y: 1 };
  const sink = typeof arg?.traceSink === 'function' ? (/** @type {any} */ op) => {
    const col = Math.trunc((op.x - scaledPt.x) / 512);
    const row = Math.trunc((op.y - scaledPt.y) / 512);
    arg.traceSink({
      ...op,
      x: originX + col * tileW,
      y: 1 + row * tileW,
      w: Math.round(op.w * scale),
      h: Math.round(op.h * scale),
      clip,
    });
  } : null;
  if (canScale) {
    ctx2d.save();
    try {
      ctx2d.scale(scale, scale);
      paintCflUiSprite(ctx2d, arg?.assets ?? null, bgSetNo, 0, 0, scaledPt, {
        traceSink: sink, form: arg?.form ?? null, role: 'pnlBGLayer', panel: 'pnlBGLayer',
      });
    } finally {
      ctx2d.restore();
    }
    return;
  }
  paintCflUiSprite(ctx2d, arg?.assets ?? null, bgSetNo, 0, 0, scaledPt, {
    traceSink: sink, form: arg?.form ?? null, clip, role: 'pnlBGLayer', panel: 'pnlBGLayer',
  });
}

/** Vertical origin for portrait sprite (`center-y` rule in `title-paint.js`). */
function portraitOriginY(assets, setNo, dataIdx, panelH) {
  let set;
  try {
    set = typeof assets?.spriteSet === 'function' ? assets.spriteSet(setNo) : null;
  } catch {
    return 0;
  }
  const data = set?.spriteDatas?.[dataIdx] ?? set?.datas?.[dataIdx] ?? null;
  const cut = data?.cuts?.[0];
  const frame = cut ? set?.frames?.[cut.frame] : null;
  if (!frame || !Array.isArray(frame.parts) || frame.parts.length === 0) return 0;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const part of frame.parts) {
    const raw = assets?.spriteImage?.(setNo, part.image) ?? assets?.imageAt?.(setNo, part.image) ?? null;
    const img = raw?.drawable ?? raw;
    const h = Number.isFinite(img?.height ?? img?.h) ? (img.height ?? img.h) : 0;
    if (!(h > 0)) continue;
    minY = Math.min(minY, part.dy);
    maxY = Math.max(maxY, part.dy + h);
  }
  if (!Number.isFinite(minY)) return 0;
  const boundsH = maxY - minY;
  return panelH >= boundsH ? panelH - boundsH : ((panelH - boundsH) >> 1);
}

/**
 * Paint one text spec and emit its structured op (pure draw hook body).
 * @param {any} arg DRAW payload @param {any} spec text spec
 */
function paintTextSpec(arg, spec) {
  const font = spec.font;
  const valign = spec.valign ?? 'top';
  const topLeft = cflUiAnchoredBox(spec.box, spec.align, valign);
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  const wrappedLines = wrapRop5TextLines(arg?.ctx, spec.text, topLeft[2], font);
  if (arg?.ctx && typeof arg.ctx.fillText === 'function') {
    paintRop5TextBlock(arg.ctx, {
      text: spec.text, font, x: topLeft[0], y: topLeft[1], w: topLeft[2], h: topLeft[3],
      fill: spec.fill, outline: spec.outline, align: spec.align, valign, wrap: true,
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
    rect: { x: topLeft[0], y: topLeft[1], w: topLeft[2], h: topLeft[3] },
    x: topLeft[0], y: topLeft[1], w: topLeft[2], h: topLeft[3],
    anchorX: spec.box[0],
    align: spec.align,
    fontSlot: font.id,
    fontSize: font.size,
    lineHeight: font.height,
    baselineOffset: font.baselineOffset,
    color: spec.fill,
    fill: spec.fill,
    outlineColor: spec.outline,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip,
    wrappedLines: [...wrappedLines],
  });
}

/** Text spec for one intro slot (native `episode_intro_startup` anchors). */
function introTextSpecForSlot(meta, surface, slot) {
  const slot0 = rop5FontSlot(0, isRoP5SmallUi(surface.width, surface.height));
  if (slot === 'summary') {
    if (meta.summaryText === '') return null;
    return {
      slot: 'summary', role: 'summary', panel: 'pnlSummaryText_MainEP',
      text: meta.summaryText, box: [315, 301, 645, 50], align: 'left', valign: 'middle',
      font: slot0, fill: SUMMARY_FILL, outline: SUMMARY_OUTLINE,
    };
  }
  if (slot === 'completion') {
    return {
      slot: 'completion', role: 'completion', panel: 'pnlComlateRateText',
      text: `${meta.completionPct}%`, box: [928, 421, 64, 24], align: 'center', valign: 'middle',
      font: ROP5_FONT_SLOTS.slot1, fill: COMPLETE_FILL, outline: SUMMARY_OUTLINE,
    };
  }
  if (slot === 'voice' && meta.voiceStatus !== '') {
    return {
      slot: 'voice', role: 'voice-status', panel: 'VoiceStatusText',
      text: meta.voiceStatus, box: [61, 587, 123, 24], align: 'center', valign: 'middle',
      font: ROP5_FONT_SLOTS.slot1, fill: VOICE_FILL, outline: SUMMARY_OUTLINE,
    };
  }
  return null;
}

/** @param {any} form @param {number} reg @param {(arg: any) => void} action */
function wireKeypress(form, reg, action) {
  form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
    if (!isReleaseIn(arg)) return false;
    action(arg);
    return true;
  });
}

/** Voice presses are consumed on release-inside; this adapter has no voice callback. */
function consumeVoicePress() {
  return true;
}

/** Wire non-appear `SPRITE_END` close reporting and appear -> idle handoffs. */
function wireSpriteEndAndAppear(form, state, callback) {
  const regs = Array.isArray(form.regOrder) ? form.regOrder : [];
  regs.forEach((/** @type {any} */ _ctrl, index) => {
    form.setEventHandler(index, CFL_UI_EVENT.SPRITE_END, () => {
      if (typeof callback === 'function') callback({ reason: 'sprite-end' });
      return false;
    });
  });
  const appearDone = new Set();
  for (const [appearReg, idleReg] of APPEAR_PAIRS) {
    form.setEventHandler(appearReg, CFL_UI_EVENT.SPRITE_END, () => {
      if (!activeIntroRegs(state).has(idleReg) || appearDone.has(appearReg)) return false;
      appearDone.add(appearReg);
      const appearCtrl = form.controlByReg(appearReg);
      const idleCtrl = form.controlByReg(idleReg);
      setHidden(appearCtrl, true);
      stopPlaying(appearCtrl);
      setHidden(idleCtrl, false);
      ensurePlaying(idleCtrl);
      return true;
    });
    form.setEventHandler(idleReg, CFL_UI_EVENT.SPRITE_END, () => false);
  }
}

/** Wire per-panel stage-0/stage-1 sprite + text hooks in native `1_43.bin` tree order. */
function wireIntroDraws(form, meta, state) {
  form.setEventHandler(HOST_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 0) paintBgLayer(arg, state.bgSetNo, viewSize(form));
    return false;
  });
  form.setEventHandler(MID_STRIPE_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 0) return false;
    const ctrl = arg?.sender;
    const cutIdx = Number.isInteger(ctrl?.anim?.cutIdx) ? ctrl.anim.cutIdx : 0;
    const pt = { x: ctrl.rect.x + (ctrl.originOffsetX ?? 0), y: ctrl.rect.y + (ctrl.originOffsetY ?? 0) };
    paintScaledSprite(arg, ctrl.spriteSetId, ctrl.spriteIndex, cutIdx, pt, {
      clip: arg?.clip, role: 'mid-stripe', panel: 'MidStripe',
    });
    return true;
  });
  form.setEventHandler(FACE_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    const dataIdx = appearDataIdx(arg?.assets, state.faceSetNo, 1, 0);
    const panelH = arg?.sender?.rect?.h ?? viewSize(form).height;
    const originY = portraitOriginY(arg?.assets, state.faceSetNo, dataIdx, panelH);
    paintCflUiSprite(arg?.ctx ?? null, arg?.assets ?? null, state.faceSetNo, dataIdx, 0, { x: 0, y: originY }, {
      form, clip: arg?.clip, role: 'pnlCharcterFace', panel: 'pnlCharcterFace', traceSink: arg?.traceSink,
    });
    return false;
  });
  form.setEventHandler(TITLE_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    const dataIdx = appearDataIdx(arg?.assets, state.titleSetNo, 2, 1);
    const rect = arg?.sender?.rect ?? { x: 263, y: 0 };
    paintCflUiSprite(arg?.ctx ?? null, arg?.assets ?? null, state.titleSetNo, dataIdx, 0, { x: rect.x, y: rect.y }, {
      form, clip: arg?.clip, role: 'pnlChapterTitle', panel: 'pnlChapterTitle', traceSink: arg?.traceSink,
    });
    return false;
  });
  form.setEventHandler(PART_NUM_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    paintCflUiSprite(arg?.ctx ?? null, arg?.assets ?? null, state.partSetNo, 0, 0, { x: 0, y: 0 }, {
      form, clip: arg?.clip, role: 'pnlPartNumber', panel: 'pnlPartNumber', traceSink: arg?.traceSink,
    });
    return false;
  });
  form.setEventHandler(CH_NUM_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    const dataIdx = appearDataIdx(arg?.assets, state.chNumSetNo, 1, 0);
    paintCflUiSprite(arg?.ctx ?? null, arg?.assets ?? null, state.chNumSetNo, dataIdx, 0, { x: 0, y: 0 }, {
      form, clip: arg?.clip, role: 'pnlChapterNumber', panel: 'pnlChapterNumber', traceSink: arg?.traceSink,
    });
    return false;
  });
  const rbb1DataIdx = state.hasContinue ? 12 : 4;
  form.setEventHandler(RBB1_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    const rect = arg?.sender?.rect ?? { x: 621, y: 534 };
    paintCflUiSprite(arg?.ctx ?? null, arg?.assets ?? null, RBB_SPRITE_SET, rbb1DataIdx, 0, { x: rect.x, y: rect.y }, {
      form, clip: arg?.clip, role: 'RightBottomBtn1', panel: 'RightBottomBtn1', traceSink: arg?.traceSink,
    });
    return false;
  });
  form.setEventHandler(RBB2_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    const rect = arg?.sender?.rect ?? { x: 621, y: 446 };
    paintCflUiSprite(arg?.ctx ?? null, arg?.assets ?? null, RBB_SPRITE_SET, 4, 0, { x: rect.x, y: rect.y }, {
      form, clip: arg?.clip, role: 'RightBottomBtn2', panel: 'RightBottomBtn2', traceSink: arg?.traceSink,
    });
    return false;
  });
  const textBindings = [
    [SUMMARY_REG, 'summary'],
    [COMPLETION_REG, 'completion'],
    [VOICE_STATUS_REG, 'voice'],
  ];
  for (const [reg, slot] of textBindings) {
    form.setEventHandler(Number(reg), CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage !== 1) return false;
      const spec = introTextSpecForSlot(meta, viewSize(form), String(slot));
      if (spec) paintTextSpec(arg, spec);
      return false;
    });
  }
}

/**
 * Create an Episode Intro hub adapter (Form 44) over a fresh cfl-ui form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_43.bin`
 * @param {{ surface?: any, chapter?: number, chapterKind?: number, hasContinue?: boolean, summaryText?: string, completionPct?: number, voiceStatus?: string, bgSetNo?: number, faceSetNo?: number, titleSetNo?: number, partSetNo?: number, chNumSetNo?: number, onNewGame?: ((arg: any) => void) | null, onReplay?: ((arg: any) => void) | null, onCancel?: ((arg: any) => void) | null, onClose?: ((arg: any) => void) | null }} [opts]
 * @returns {{ form: any, setMeta: (patch: any) => void, getMeta: () => any }}
 */
export function createCflUiIntroForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const meta = {
    chapter: normalizeChapter(o.chapter ?? 0),
    summaryText: textOf(o.summaryText ?? ''),
    completionPct: normalizePct(o.completionPct ?? 0),
    voiceStatus: textOf(o.voiceStatus ?? '음성 적용중'),
  };
  const chapterKind = o.chapterKind === 2 || o.chapterKind === 3 ? o.chapterKind : 1;
  const state = {
    chapterKind,
    hasContinue: Boolean(o.hasContinue),
    bgSetNo: normalizeSetId(o.bgSetNo, DEFAULT_BG_SET),
    faceSetNo: normalizeSetId(o.faceSetNo, DEFAULT_FACE_SET),
    titleSetNo: normalizeSetId(o.titleSetNo, DEFAULT_TITLE_SET),
    partSetNo: normalizeSetId(o.partSetNo, DEFAULT_PART_SET),
    chNumSetNo: normalizeSetId(o.chNumSetNo, DEFAULT_CH_NUM_SET),
  };

  wireKeypress(form, CANCEL_REG, () => {
    if (typeof o.onCancel === 'function') o.onCancel({ reason: 'cancel' });
  });
  wireKeypress(form, NEW_GAME_REG, (arg) => {
    if (typeof o.onNewGame === 'function') o.onNewGame(arg);
  });
  wireKeypress(form, REPLAY_REG, (arg) => {
    if (typeof o.onReplay === 'function') o.onReplay(arg);
  });
  wireKeypress(form, VOICE_BUY_REG, () => consumeVoicePress());
  wireKeypress(form, VOICE_DOWNLOAD_REG, () => consumeVoicePress());
  wireSpriteEndAndAppear(form, state, o.onClose ?? null);
  hydrateIntroVisibility(form, state);
  wireIntroDraws(form, meta, state);

  return {
    form,
    setMeta(patch) {
      const p = patch && typeof patch === 'object' ? patch : {};
      if ('chapter' in p) meta.chapter = normalizeChapter(p.chapter);
      if ('summaryText' in p) meta.summaryText = textOf(p.summaryText);
      if ('completionPct' in p) meta.completionPct = normalizePct(p.completionPct);
      if ('voiceStatus' in p) meta.voiceStatus = textOf(p.voiceStatus);
    },
    getMeta() {
      return { ...meta };
    },
  };
}
