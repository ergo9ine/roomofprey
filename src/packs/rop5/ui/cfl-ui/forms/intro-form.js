// @ts-check
/** RoP5 `cfl-ui` hub adapter: Episode Intro Form 44 (`1_43.bin`).
 *
 * A fresh `createCflUiForm` per call (non-singleton). Wiring regs are the
 * decoded Intro rows in `ui/wiring.js` (OnConstruct 0x105319): CancelBtn
 * 97, RightBottomBtn1 98 (new game / continue / replay), RightBottomBtn2
 * 99 (replay / new game when continue exists), VoiceBuyBtn 102,
 * VoiceDownloadBtn 103 (keypress, release-inside only).
 *
 * Supports two honest lifecycle modes:
 * - `'startup'` (default when `animatePanels` is omitted/false): settled
 *   form sprite controls + appear-seed cut-0 custom panels matching the
 *   static `episode_intro_startup` golden probe (34/34 ops, 0 diags).
 * - Live animated (`animatePanels: true` or `phase: 'appear' | 'rest' | 'disappear'`):
 *   genuine `processTick`-driven appear -> rest -> disappear transitions
 *   for both form sprite controls (CancelBtn `263:1 -> 263:0 -> 263:2`,
 *   disappear close sprites) and the 6 custom panel sprite legs
 *   (`face`, `title`, `partNum`, `chNum`, `rbb1`, `rbb2`) plus `bgFadeAlpha`
 *   / `fadeOutAlpha` transitions, with zero mutation during draw.
 *
 * Dynamic chapter updates (`sync(patch)`), MainEP/SubEP/Extra switching
 * (binding both `SUMMARY_REG` reg 9 and `SUB_SUMMARY_REG` reg 13),
 * `hasContinue`/`hasReplay`, and `rbbPressed`/`cancelPressed` visual
 * states are hydrated cleanly without restarting unchanged animations.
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
import { describeRoP5NextCut, freshRoP5Anim } from '../../../core/sprite-anim.js';
import { describeRoP5Cut, describeRoP5Frame } from '../../../render/sprite.js';
import {
  ROP5_FONT_SLOTS,
  paintRop5TextBlock,
  rop5FontSlot,
  wrapRop5TextLines,
} from '../../../render/typography.js';

const HOST_REG = 0;
const MID_STRIPE_REGS = Object.freeze([1, 2, 3]);
const FACE_REG = 4;
const TITLE_REG = 5;
const SUMMARY_REG = 9;
const SUB_SUMMARY_REG = 13;
const CANCEL_REST_REG = 14;
const CANCEL_APPEAR_REG = 15;
const CANCEL_DISAPPEAR_REG = 16;
const CANCEL_PRESSED_REG = 17;
const PART_NUM_REG = 21;
const CH_NUM_REG = 25;
const COMPLETION_REG = 38;
const VOICE_STATUS_REG = 64;
const RBB1_REG = 78;
const RBB2_REG = 80;
const FADE_OUT_REG = 95;
const TOUCH_ROOT_REG = 96;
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

/** Always-required Form 44 chrome sprite sets (RBB/badges, Cancel, vignette). */
export const ROP5_INTRO_BASE_SETS = Object.freeze([464, 263, 470]);

const DEFAULT_CHAPTER_SETS = Object.freeze([
  DEFAULT_BG_SET,
  DEFAULT_FACE_SET,
  DEFAULT_TITLE_SET,
  DEFAULT_PART_SET,
  DEFAULT_CH_NUM_SET,
]);

const SUMMARY_FILL = '#b8b8b8';
const SUMMARY_OUTLINE = '#000000';
const COMPLETE_FILL = '#ffffff';
const VOICE_FILL = '#878787';

const BG_FADE_STEP = 12;
const FADE_OUT_STEP = 13;

/** All toggleable Form 44 regs reset before re-hydrating active state. */
const INTRO_MANAGED_REGS = Object.freeze([
  1, 2, 3, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
  21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38,
  39, 46, 51, 56, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76,
  79, 80, 81, 82, 87, 92, 93, 95, 96, 97, 98, 99, 100, 101, 102, 103,
]);

/** Form 44 always-shown structural/panel regs (non-disappear & base). */
const INTRO_CORE_VISIBLE_REGS = Object.freeze([0, 4, 5, 77, 78, 94]);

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

/** Custom OnDraw panel sprite data legs (`appear`, `rest`, `disappear`). */
const PANEL_SLOT_SPECS = Object.freeze({
  face: Object.freeze({ appear: 1, rest: 0, disappear: 2 }),
  title: Object.freeze({ appear: 2, rest: 1, disappear: 3 }),
  partNum: Object.freeze({ appear: 0, rest: 1, disappear: 2 }),
  chNum: Object.freeze({ appear: 1, rest: 0, disappear: 2 }),
});

const PANEL_SLOTS = Object.freeze(['face', 'title', 'partNum', 'chNum', 'rbb1', 'rbb2']);

/**
 * Deduplicated sprite set IDs required to render Form 44 for `meta`.
 * Returns `[464, 263, 470, ...validChapterSets]` (supporting both
 * `rop5IntroRowMeta` keys `bg/face/title/partNum/chNum` and adapter
 * keys `bgSetNo/faceSetNo/titleSetNo/partSetNo/chNumSetNo`).
 * @param {any} [meta]
 * @returns {number[]}
 */
export function rop5IntroRequiredSets(meta = null) {
  if (!meta || typeof meta !== 'object') {
    return [...new Set([...ROP5_INTRO_BASE_SETS, ...DEFAULT_CHAPTER_SETS])];
  }
  const dynamic = [
    meta.bg ?? meta.bgSetNo,
    meta.face ?? meta.faceSetNo,
    meta.title ?? meta.titleSetNo,
    meta.partNum ?? meta.part ?? meta.partSetNo,
    meta.chNum ?? meta.chNumSetNo,
  ];
  const valid = dynamic.filter((id) => Number.isInteger(id) && id >= 0);
  return [...new Set([...ROP5_INTRO_BASE_SETS, ...valid])];
}

/** @param {any} arg @returns {boolean} true only for a release-inside touch. */
function isReleaseIn(arg) {
  return arg?.touchType === CFL_UI_TOUCH_TYPE.RELEASE_IN;
}

/** @param {any} value @returns {number} integer 0..100 percent. */
function normalizePct(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.trunc(n))) : 0;
}

/** @param {any} value @returns {number} clamped 0..100 fade percent. */
function normalizeFadeAlpha(value, fallback = 0) {
  if (value === undefined || value === null) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : fallback;
}

/** @param {any} value @returns {number} non-negative integer chapter. */
function normalizeChapter(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : 0;
}

/** @param {any} value @param {1 | 2 | 3} fallback @returns {1 | 2 | 3} */
function normalizeChapterKind(value, fallback = 1) {
  if (value === 1 || value === 2 || value === 3) return value;
  return fallback;
}

/**
 * Normalize one chapter sprite-set ID. `undefined`/`null` falls back to
 * `fallback`; an explicit negative integer (`-1` on SubEP/Extra rows) is
 * preserved as `-1` (no sprite set); non-negative integers pass through.
 * @param {any} value
 * @param {number} fallback
 * @returns {number}
 */
function normalizeSetId(value, fallback) {
  if (value === undefined || value === null) return fallback;
  if (!Number.isInteger(value)) return fallback;
  return value >= 0 ? value : -1;
}

/** @param {any} value @returns {0 | 1 | 2} */
function normalizeRbbPressed(value) {
  if (value === 1 || value === 'rbb1') return 1;
  if (value === 2 || value === 'rbb2') return 2;
  return 0;
}

/** @param {any} value @param {'startup' | 'appear' | 'rest' | 'disappear'} fallback @returns {'startup' | 'appear' | 'rest' | 'disappear'} */
function normalizePhase(value, fallback) {
  if (value === 'startup' || value === 'appear' || value === 'rest' || value === 'disappear') {
    return value;
  }
  return fallback;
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

/** @param {any} form @returns {{ width: number, height: number }} live size. */
function viewSize(form) {
  const surf = form?.surface ?? { width: 960, height: 640 };
  return {
    width: Number.isFinite(surf.width) && surf.width > 0 ? Math.trunc(surf.width) : 960,
    height: Number.isFinite(surf.height) && surf.height > 0 ? Math.trunc(surf.height) : 640,
  };
}

/** @param {any} spriteLookup @param {number} setNo @returns {any} */
function resolveSpriteSet(spriteLookup, setNo) {
  if (!spriteLookup || !Number.isInteger(setNo) || setNo < 0) return null;
  if (typeof spriteLookup === 'function') return spriteLookup(setNo) ?? null;
  if (typeof spriteLookup.spriteSet === 'function') return spriteLookup.spriteSet(setNo) ?? null;
  if (typeof spriteLookup.get === 'function') return spriteLookup.get(setNo) ?? null;
  if (typeof spriteLookup === 'object') return spriteLookup[setNo] ?? null;
  return null;
}

/** Compute native SET_464 RBB base data index (`3` new, `7` replay, `11` continue). */
function rbbBaseDataIdx(state, which) {
  if (which === 1) {
    if (state.hasContinue) return 11;
    return state.hasReplay ? 7 : 3;
  }
  return state.hasReplay ? 7 : 3;
}

/** @param {any} state @param {string} slot @returns {number} */
function setIdForSlot(state, slot) {
  if (slot === 'face') return state.faceSetNo;
  if (slot === 'title') return state.titleSetNo;
  if (slot === 'partNum') return state.partSetNo;
  if (slot === 'chNum') return state.chNumSetNo;
  return RBB_SPRITE_SET;
}

/** @param {any} state @param {string} slot @returns {{ appear: number, rest: number, disappear: number }} */
function slotDataTriplet(state, slot) {
  if (slot === 'rbb1' || slot === 'rbb2') {
    const base = rbbBaseDataIdx(state, slot === 'rbb1' ? 1 : 2);
    return { appear: base + 1, rest: base, disappear: base + 2 };
  }
  return PANEL_SLOT_SPECS[/** @type {keyof typeof PANEL_SLOT_SPECS} */ (slot)];
}

/** Build one panel runtime animation entry for `slot` at `phase`. */
function createPanelAnimEntry(state, slot, phase) {
  const triplet = slotDataTriplet(state, slot);
  let dataIdx = triplet.appear;
  let legPhase = 'appear';
  if (phase === 'rest') {
    dataIdx = triplet.rest;
    legPhase = 'rest';
  } else if (phase === 'disappear') {
    dataIdx = triplet.disappear;
    legPhase = 'disappear';
  }
  return {
    dataIdx,
    restDataIdx: triplet.rest,
    closeDataIdx: triplet.disappear,
    cutIdx: 0,
    phase: legPhase,
    anim: freshRoP5Anim(dataIdx),
  };
}

/** Seed all 6 custom panel sprite legs for `phase`. */
function seedPanelAnims(state, phase) {
  /** @type {Record<string, any>} */
  const entries = {};
  for (const slot of PANEL_SLOTS) entries[slot] = createPanelAnimEntry(state, slot, phase);
  state.panelAnims = entries;
}

/** Refresh RBB1/RBB2 data indices when `hasContinue` or `hasReplay` toggles. */
function refreshRbbPanelAnims(state) {
  if (!state.panelAnims) return;
  for (const slot of ['rbb1', 'rbb2']) {
    const entry = state.panelAnims[slot];
    if (!entry) continue;
    const triplet = slotDataTriplet(state, slot);
    entry.restDataIdx = triplet.rest;
    entry.closeDataIdx = triplet.disappear;
    let nextDataIdx = triplet.appear;
    if (entry.phase === 'rest') nextDataIdx = triplet.rest;
    else if (entry.phase === 'disappear') nextDataIdx = triplet.disappear;
    if (entry.dataIdx !== nextDataIdx) {
      entry.dataIdx = nextDataIdx;
      entry.cutIdx = 0;
      entry.anim = freshRoP5Anim(nextDataIdx);
    }
  }
}

/** Chapter badge rest reg by `chapterKind` (1 = MainEP, 2 = SubEP, 3 = Extra). */
function chapterBadgeRestReg(kind) {
  if (kind === 1) return 26;
  return kind === 2 ? 29 : 32;
}

/** Chapter badge disappear reg by `chapterKind`. */
function chapterBadgeDisappearReg(kind) {
  if (kind === 1) return 28;
  return kind === 2 ? 31 : 34;
}

/** Settled idle regs for the active chapter kind (used by `SPRITE_END` appear pairs). */
function activeIdleRegs(state) {
  const shown = new Set([...INTRO_CORE_VISIBLE_REGS, 1, CANCEL_REST_REG, 18, 61, VOICE_STATUS_REG]);
  if (state.chapterKind === 1) {
    for (const reg of [6, SUMMARY_REG, PART_NUM_REG, 22, CH_NUM_REG, 26, 35, COMPLETION_REG]) {
      shown.add(reg);
    }
  } else {
    shown.add(10);
    shown.add(SUB_SUMMARY_REG);
    shown.add(chapterBadgeRestReg(state.chapterKind));
  }
  if (state.hasContinue) shown.add(RBB2_REG);
  return shown;
}

/** Active CancelBtn sprite reg (`17` pressed, `15` appear, `16` disappear, `14` rest). */
function activeCancelSpriteReg(state) {
  if (state.phase === 'disappear') return CANCEL_DISAPPEAR_REG;
  if (state.cancelPressed) return CANCEL_PRESSED_REG;
  if (state.phase === 'appear' && !state.cancelAppearDone) return CANCEL_APPEAR_REG;
  return CANCEL_REST_REG;
}

/** Disappear-phase visible regs (`cGameMainMenuIntro::__CloseForm`). */
function activeDisappearRegs(state) {
  const shown = new Set([
    ...INTRO_CORE_VISIBLE_REGS,
    3,
    CANCEL_DISAPPEAR_REG,
    20,
    state.chapterKind === 1 ? 8 : 12,
    chapterBadgeDisappearReg(state.chapterKind),
    63,
  ]);
  if (state.chapterKind === 1) {
    for (const reg of [PART_NUM_REG, 24, CH_NUM_REG, 37]) shown.add(reg);
  }
  if (state.hasContinue) shown.add(RBB2_REG);
  if (state.fadeOutAlpha > 0) shown.add(FADE_OUT_REG);
  return shown;
}

/** Live visible regs for the current `chapterKind`, pressed state, and phase. */
function activeIntroRegs(state) {
  if (state.phase === 'disappear') return activeDisappearRegs(state);
  const shown = activeIdleRegs(state);
  const cancelReg = activeCancelSpriteReg(state);
  if (cancelReg !== CANCEL_REST_REG) {
    shown.delete(CANCEL_REST_REG);
    shown.add(cancelReg);
  }
  shown.add(TOUCH_ROOT_REG);
  shown.add(CANCEL_REG);
  shown.add(NEW_GAME_REG);
  if (state.hasContinue) shown.add(REPLAY_REG);
  if (state.fadeOutAlpha > 0) shown.add(FADE_OUT_REG);
  return shown;
}

/** @param {any} ctrl apply the parent container rect as `ctrl.clip` when valid. */
function applyParentClip(ctrl) {
  const rect = ctrl?.parent?.rect;
  if (!rect || !(rect.w > 0) || !(rect.h > 0)) return;
  ctrl.clip = { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
}

/** Hydrate Form 44 control visibility cleanly (never called inside draw). */
function hydrateIntroVisibility(form, state, opts = {}) {
  for (const reg of INTRO_MANAGED_REGS) setHidden(form.controlByReg(reg), true);
  const active = activeIntroRegs(state);
  for (const reg of active) setHidden(form.controlByReg(reg), false);
  for (const reg of MID_STRIPE_REGS) applyParentClip(form.controlByReg(reg));
  if (opts.startDisappear) {
    const disappearSprites = [
      3, CANCEL_DISAPPEAR_REG, 20,
      state.chapterKind === 1 ? 8 : 12,
      chapterBadgeDisappearReg(state.chapterKind),
      63,
      ...(state.chapterKind === 1 ? [24, 37] : []),
    ];
    for (const reg of disappearSprites) ensurePlaying(form.controlByReg(reg));
  }
  if (opts.startCancelAppear) {
    stopPlaying(form.controlByReg(CANCEL_REST_REG));
    ensurePlaying(form.controlByReg(CANCEL_APPEAR_REG));
  }
}

/** Step one custom panel sprite slot by one tick inside `processTick`. */
function stepOnePanelSlot(state, slot, spriteLookup) {
  const entry = state.panelAnims?.[slot];
  if (!entry) return false;
  if ((slot === 'partNum' || slot === 'chNum') && state.chapterKind !== 1) return false;
  if (slot === 'rbb2' && !state.hasContinue) return false;
  const setNo = setIdForSlot(state, slot);
  const parsed = resolveSpriteSet(spriteLookup, setNo);
  const cuts = parsed?.spriteDatas?.[entry.dataIdx]?.cuts;
  if (!cuts || cuts.length === 0) return false;
  const stepped = describeRoP5NextCut({ cuts, cutCount: cuts.length }, entry.anim);
  entry.anim = stepped.state;
  entry.cutIdx = stepped.state.cutIdx;
  const reachedFinal = cuts.length > 1 && stepped.state.cutIdx >= cuts.length - 1;
  if (entry.phase === 'appear' && (stepped.ended || stepped.wrapped || reachedFinal)) {
    entry.phase = 'rest';
    entry.dataIdx = entry.restDataIdx;
    entry.cutIdx = 0;
    entry.anim = freshRoP5Anim(entry.restDataIdx);
    return true;
  }
  if (entry.phase === 'disappear' && (stepped.ended || stepped.wrapped)) {
    entry.cutIdx = Math.max(0, cuts.length - 1);
    entry.anim.cutIdx = entry.cutIdx;
    return stepped.advanced;
  }
  return stepped.advanced;
}

/** Step all active custom panel sprite legs in `processTick`. */
function stepIntroPanelAnims(state, spriteLookup) {
  let advanced = false;
  for (const slot of PANEL_SLOTS) {
    if (stepOnePanelSlot(state, slot, spriteLookup)) advanced = true;
  }
  return advanced;
}

/** Step `bgFadeAlpha` and `fadeOutAlpha` inside `processTick`. */
function stepIntroFades(form, state) {
  if (!state.autoFade) return false;
  let changed = false;
  if (state.bgFadeAlpha > 0) {
    state.bgFadeAlpha = Math.max(0, state.bgFadeAlpha - BG_FADE_STEP);
    changed = true;
  }
  if (state.phase === 'disappear' && state.fadeOutAlpha < 100) {
    state.fadeOutAlpha = Math.min(100, state.fadeOutAlpha + FADE_OUT_STEP);
    setHidden(form.controlByReg(FADE_OUT_REG), !(state.fadeOutAlpha > 0));
    changed = true;
  }
  return changed;
}

/** Promote `state.phase` from `'appear'` -> `'rest'` once every active leg settles. */
function maybeSettleAppearPhase(state) {
  if (state.phase !== 'appear' || !state.cancelAppearDone) return;
  for (const slot of PANEL_SLOTS) {
    if ((slot === 'partNum' || slot === 'chNum') && state.chapterKind !== 1) continue;
    if (slot === 'rbb2' && !state.hasContinue) continue;
    if (setIdForSlot(state, slot) < 0) continue;
    if (state.panelAnims?.[slot]?.phase === 'appear') return;
  }
  state.phase = 'rest';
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

/** Resolve `(setNo, dataIdx, cutIdx)` for one custom chapter panel draw. */
function resolveChapterPanelSprite(state, assets, slot) {
  const setNo = setIdForSlot(state, slot);
  if (!Number.isInteger(setNo) || setNo < 0) return null;
  const spec = PANEL_SLOT_SPECS[/** @type {keyof typeof PANEL_SLOT_SPECS} */ (slot)];
  if (state.phase === 'startup') {
    const dataIdx = slot === 'partNum'
      ? 0
      : appearDataIdx(assets, setNo, spec.appear, spec.rest);
    return { setNo, dataIdx, cutIdx: 0 };
  }
  const entry = state.panelAnims?.[slot];
  const wantedIdx = entry ? entry.dataIdx : spec.rest;
  const safeIdx = appearDataIdx(assets, setNo, wantedIdx, spec.rest);
  const cutIdx = safeIdx === wantedIdx && entry ? entry.cutIdx : 0;
  return { setNo, dataIdx: safeIdx, cutIdx };
}

/** Resolve `(dataIdx, cutIdx)` for RBB1 (`which=1`) or RBB2 (`which=2`). */
function resolveRbbSprite(state, which) {
  const base = rbbBaseDataIdx(state, which);
  const slot = which === 1 ? 'rbb1' : 'rbb2';
  const entry = state.panelAnims?.[slot];
  if (state.phase === 'disappear') {
    return { dataIdx: base + 2, cutIdx: entry ? entry.cutIdx : 0 };
  }
  if (state.rbbPressed === which) {
    return { dataIdx: base + 3, cutIdx: 0 };
  }
  if (state.phase === 'startup') {
    return { dataIdx: base + 1, cutIdx: 0 };
  }
  return {
    dataIdx: entry ? entry.dataIdx : base,
    cutIdx: entry ? entry.cutIdx : 0,
  };
}

/** Resolve positive `(w, h)` dimensions for one sprite part image. */
function assetPartDims(assets, setNo, imageIdx) {
  const raw = assets?.spriteImage?.(setNo, imageIdx) ?? assets?.imageAt?.(setNo, imageIdx) ?? null;
  const drawable = raw?.drawable ?? raw;
  const w = drawable?.width ?? drawable?.w;
  const h = drawable?.height ?? drawable?.h;
  return drawable && w > 0 && h > 0 ? { w, h } : null;
}

/** Build the per-part image-dimensions map for one sprite frame. */
function buildFrameImageDims(assets, setNo, parts) {
  const images = new Map();
  for (const part of parts) {
    images.set(part.image, assetPartDims(assets, setNo, part.image));
  }
  return images;
}

/** Safely look up one parsed sprite set from an assets adapter. */
function safeAssetSpriteSet(assets, setNo) {
  if (!assets || typeof assets.spriteSet !== 'function') return null;
  try {
    return assets.spriteSet(setNo) ?? null;
  } catch {
    return null;
  }
}

/** Extract visible `framePlan.parts` for applying parsed link scale factors. */
function resolveVisibleParts(assets, setNo, dataIdx, cutIdx, pt) {
  const set = safeAssetSpriteSet(assets, setNo);
  const data = set?.spriteDatas?.[dataIdx] ?? set?.datas?.[dataIdx] ?? null;
  const cut = data?.cuts?.[cutIdx];
  if (!set || !cut) return [];
  const cutPlan = /** @type {any} */ (describeRoP5Cut(set, pt, cut, { set: setNo, dataUnknown1: data.unknown1 ?? 0 }));
  const frame = cutPlan ? set.frames?.[cutPlan.frameIdx] : null;
  if (!cutPlan || !frame) return [];
  const images = buildFrameImageDims(assets, setNo, frame.parts ?? []);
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

/** Paint a solid black fade overlay rect and emit its canonical trace op. */
function paintBlackFadeRect(arg, view, pct, role) {
  if (!(pct > 0)) return;
  const alpha01 = Math.min(1, Math.max(0, pct / 100));
  const box = [0, 0, view.width, view.height];
  const clip = cflUiClipRect(box, arg?.form ?? null);
  const ctx2d = arg?.ctx ?? null;
  if (ctx2d && typeof ctx2d.fillRect === 'function') {
    const canSave = typeof ctx2d.save === 'function' && typeof ctx2d.restore === 'function';
    const prevAlpha = ctx2d.globalAlpha;
    if (canSave) ctx2d.save();
    try {
      ctx2d.globalAlpha = alpha01;
      ctx2d.fillStyle = '#000000';
      ctx2d.fillRect(0, 0, view.width, view.height);
    } finally {
      ctx2d.globalAlpha = prevAlpha === undefined ? 1 : prevAlpha;
      if (canSave) ctx2d.restore();
    }
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'rect',
    formId: arg?.form?.formId ?? null,
    role,
    panel: role,
    box,
    color: '#000000',
    alpha: cflUiAlphaByte(alpha01),
    blend: cflUiBlendMode(null),
    flip: false,
    clip,
  });
}

/** Paint the panoramic chapter backdrop at native integer zoom (`floor(viewH*100/768)`). */
function paintBgLayer(arg, bgSetNo, view) {
  if (!Number.isInteger(bgSetNo) || bgSetNo < 0) return;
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

/** Vertical bounds height for a sprite frame's parts, or null when empty. */
function frameVerticalBoundsH(assets, setNo, parts) {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const part of parts) {
    const dims = assetPartDims(assets, setNo, part.image);
    if (!dims) continue;
    minY = Math.min(minY, part.dy);
    maxY = Math.max(maxY, part.dy + dims.h);
  }
  return Number.isFinite(minY) ? maxY - minY : null;
}

/** Vertical origin for portrait sprite (`center-y` rule). */
function portraitOriginY(assets, setNo, dataIdx, cutIdx, panelH) {
  const set = safeAssetSpriteSet(assets, setNo);
  const data = set?.spriteDatas?.[dataIdx] ?? set?.datas?.[dataIdx] ?? null;
  const cuts = data?.cuts;
  const cut = Array.isArray(cuts) && cuts.length > 0 ? cuts[Math.min(cutIdx, cuts.length - 1)] : null;
  const frame = cut ? set?.frames?.[cut.frame] : null;
  if (!frame || !Array.isArray(frame.parts) || frame.parts.length === 0) return 0;
  const boundsH = frameVerticalBoundsH(assets, setNo, frame.parts);
  if (boundsH === null) return 0;
  return panelH >= boundsH ? panelH - boundsH : ((panelH - boundsH) >> 1);
}

/** Paint text block clipped to the panel `clip` rect rather than a 1-line anchor box. */
function paintClippedTextBlock(ctx, clip, opts) {
  if (!(clip[2] > 0) || !(clip[3] > 0)) return;
  const canClip = typeof ctx.save === 'function' && typeof ctx.restore === 'function'
    && typeof ctx.beginPath === 'function' && typeof ctx.rect === 'function'
    && typeof ctx.clip === 'function';
  if (!canClip) {
    paintRop5TextBlock(ctx, { ...opts, clip: false });
    return;
  }
  ctx.save();
  try {
    ctx.beginPath();
    ctx.rect(clip[0], clip[1], clip[2], clip[3]);
    ctx.clip();
    paintRop5TextBlock(ctx, { ...opts, clip: false });
  } finally {
    ctx.restore();
  }
}

/**
 * Paint one text spec and emit its structured op (pure draw hook body).
 * @param {any} arg DRAW payload
 * @param {any} spec text spec
 */
function paintTextSpec(arg, spec) {
  const font = spec.font;
  const valign = spec.valign ?? 'top';
  const topLeft = cflUiAnchoredBox(spec.box, spec.align, valign);
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  const wrappedLines = wrapRop5TextLines(arg?.ctx, spec.text, topLeft[2], font);
  if (arg?.ctx && typeof arg.ctx.fillText === 'function') {
    paintClippedTextBlock(arg.ctx, clip, {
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

/** Compute centered-vertical summary anchor box from the panel rect. */
function summaryAnchorBox(senderRect, fallback, lineHeight) {
  const hasRect = senderRect && Number.isFinite(senderRect.x) && Number.isFinite(senderRect.y)
    && senderRect.w > 0 && senderRect.h > 0;
  if (!hasRect) return [fallback[0], fallback[1], fallback[2], lineHeight];
  return [
    Math.trunc(senderRect.x),
    Math.trunc(senderRect.y + senderRect.h / 2),
    Math.trunc(senderRect.w),
    lineHeight,
  ];
}

/** Text spec for one intro slot (MainEP summary, SubEP/Extra summary, completion, voice). */
function introTextSpecForSlot(meta, surface, slot, senderRect) {
  const slot0 = rop5FontSlot(0, isRoP5SmallUi(surface.width, surface.height));
  if (slot === 'summary' || slot === 'subSummary') {
    if (meta.summaryText === '') return null;
    const isSub = slot === 'subSummary';
    const fallback = isSub ? [227, 301, 733] : [315, 301, 645];
    return {
      slot,
      role: 'summary',
      panel: isSub ? 'pnlSummaryText_SubEP' : 'pnlSummaryText_MainEP',
      text: meta.summaryText,
      box: summaryAnchorBox(senderRect, fallback, slot0.height),
      align: 'left',
      valign: 'middle',
      font: slot0,
      fill: SUMMARY_FILL,
      outline: SUMMARY_OUTLINE,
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
function wireSpriteEndAndAppear(form, state, appearDone, callback) {
  const regs = Array.isArray(form.regOrder) ? form.regOrder : [];
  regs.forEach((/** @type {any} */ _ctrl, index) => {
    form.setEventHandler(index, CFL_UI_EVENT.SPRITE_END, () => {
      if (typeof callback === 'function') callback({ reason: 'sprite-end' });
      return false;
    });
  });
  for (const [appearReg, idleReg] of APPEAR_PAIRS) {
    form.setEventHandler(appearReg, CFL_UI_EVENT.SPRITE_END, () => {
      if (state.phase === 'disappear') return false;
      if (!activeIdleRegs(state).has(idleReg) || appearDone.has(appearReg)) return false;
      appearDone.add(appearReg);
      const appearCtrl = form.controlByReg(appearReg);
      const idleCtrl = form.controlByReg(idleReg);
      setHidden(appearCtrl, true);
      stopPlaying(appearCtrl);
      if (appearReg === CANCEL_APPEAR_REG) {
        state.cancelAppearDone = true;
        if (state.cancelPressed) return true;
      }
      setHidden(idleCtrl, false);
      ensurePlaying(idleCtrl);
      return true;
    });
    form.setEventHandler(idleReg, CFL_UI_EVENT.SPRITE_END, () => false);
  }
}

/** Wire background, mid-stripe, chapter-art, and fade-out panel draw hooks. */
function wireChapterPanelDraws(form, state) {
  form.setEventHandler(HOST_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 0) return false;
    const view = viewSize(form);
    paintBgLayer(arg, state.bgSetNo, view);
    paintBlackFadeRect(arg, view, state.bgFadeAlpha, 'pnlBGLayer');
    return false;
  });
  for (const stripeReg of MID_STRIPE_REGS) {
    form.setEventHandler(stripeReg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage !== 0) return false;
      const ctrl = arg?.sender;
      const cutIdx = Number.isInteger(ctrl?.anim?.cutIdx) ? ctrl.anim.cutIdx : 0;
      const pt = { x: ctrl.rect.x + (ctrl.originOffsetX ?? 0), y: ctrl.rect.y + (ctrl.originOffsetY ?? 0) };
      paintScaledSprite(arg, ctrl.spriteSetId, ctrl.spriteIndex, cutIdx, pt, {
        clip: arg?.clip, role: 'mid-stripe', panel: 'MidStripe',
      });
      return true;
    });
  }
  form.setEventHandler(FACE_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    const draw = resolveChapterPanelSprite(state, arg?.assets, 'face');
    if (!draw) return false;
    const panelH = arg?.sender?.rect?.h ?? viewSize(form).height;
    const originY = portraitOriginY(arg?.assets, draw.setNo, draw.dataIdx, draw.cutIdx, panelH);
    paintCflUiSprite(arg?.ctx ?? null, arg?.assets ?? null, draw.setNo, draw.dataIdx, draw.cutIdx, { x: 0, y: originY }, {
      form, clip: arg?.clip, role: 'pnlCharcterFace', panel: 'pnlCharcterFace', traceSink: arg?.traceSink,
    });
    return false;
  });
  form.setEventHandler(TITLE_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    const draw = resolveChapterPanelSprite(state, arg?.assets, 'title');
    if (!draw) return false;
    const rect = arg?.sender?.rect ?? { x: 263, y: 0 };
    paintCflUiSprite(arg?.ctx ?? null, arg?.assets ?? null, draw.setNo, draw.dataIdx, draw.cutIdx, { x: rect.x, y: rect.y }, {
      form, clip: arg?.clip, role: 'pnlChapterTitle', panel: 'pnlChapterTitle', traceSink: arg?.traceSink,
    });
    return false;
  });
  form.setEventHandler(PART_NUM_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    const draw = resolveChapterPanelSprite(state, arg?.assets, 'partNum');
    if (!draw) return false;
    paintCflUiSprite(arg?.ctx ?? null, arg?.assets ?? null, draw.setNo, draw.dataIdx, draw.cutIdx, { x: 0, y: 0 }, {
      form, clip: arg?.clip, role: 'pnlPartNumber', panel: 'pnlPartNumber', traceSink: arg?.traceSink,
    });
    return false;
  });
  form.setEventHandler(CH_NUM_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    const draw = resolveChapterPanelSprite(state, arg?.assets, 'chNum');
    if (!draw) return false;
    paintCflUiSprite(arg?.ctx ?? null, arg?.assets ?? null, draw.setNo, draw.dataIdx, draw.cutIdx, { x: 0, y: 0 }, {
      form, clip: arg?.clip, role: 'pnlChapterNumber', panel: 'pnlChapterNumber', traceSink: arg?.traceSink,
    });
    return false;
  });
  form.setEventHandler(FADE_OUT_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    paintBlackFadeRect(arg, viewSize(form), state.fadeOutAlpha, 'pnlFadeOut');
    return false;
  });
}

/** Wire RBB1/RBB2 and all 4 text panel draw hooks (regs 9, 13, 38, 64). */
function wireRbbAndTextDraws(form, meta, state) {
  form.setEventHandler(RBB1_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    const draw = resolveRbbSprite(state, 1);
    const rect = arg?.sender?.rect ?? { x: 621, y: 534 };
    paintCflUiSprite(arg?.ctx ?? null, arg?.assets ?? null, RBB_SPRITE_SET, draw.dataIdx, draw.cutIdx, { x: rect.x, y: rect.y }, {
      form, clip: arg?.clip, role: 'RightBottomBtn1', panel: 'RightBottomBtn1', traceSink: arg?.traceSink,
    });
    return false;
  });
  form.setEventHandler(RBB2_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    const draw = resolveRbbSprite(state, 2);
    const rect = arg?.sender?.rect ?? { x: 621, y: 446 };
    paintCflUiSprite(arg?.ctx ?? null, arg?.assets ?? null, RBB_SPRITE_SET, draw.dataIdx, draw.cutIdx, { x: rect.x, y: rect.y }, {
      form, clip: arg?.clip, role: 'RightBottomBtn2', panel: 'RightBottomBtn2', traceSink: arg?.traceSink,
    });
    return false;
  });
  const textBindings = [
    [SUMMARY_REG, 'summary'],
    [SUB_SUMMARY_REG, 'subSummary'],
    [COMPLETION_REG, 'completion'],
    [VOICE_STATUS_REG, 'voice'],
  ];
  for (const [reg, slot] of textBindings) {
    form.setEventHandler(Number(reg), CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage !== 1) return false;
      const spec = introTextSpecForSlot(meta, viewSize(form), String(slot), arg?.sender?.rect ?? null);
      if (spec) paintTextSpec(arg, spec);
      return false;
    });
  }
}

/** Merge nested `introMeta` and `menu` shorthand fields with explicit flat overrides. */
function flattenIntroPatch(patch) {
  const p = patch && typeof patch === 'object' ? patch : {};
  const row = p.introMeta && typeof p.introMeta === 'object' ? p.introMeta : null;
  const menu = p.menu && typeof p.menu === 'object' ? p.menu : null;
  /** @type {Record<string, any>} */
  const flat = {};
  if (row) {
    if (Number.isInteger(row.index)) flat.chapter = row.index;
    if (row.kind === 1 || row.kind === 2 || row.kind === 3) flat.chapterKind = row.kind;
    if ('bg' in row) flat.bgSetNo = row.bg;
    if ('face' in row) flat.faceSetNo = row.face;
    if ('title' in row) flat.titleSetNo = row.title;
    if ('partNum' in row) flat.partSetNo = row.partNum;
    if ('chNum' in row) flat.chNumSetNo = row.chNum;
    if (typeof row.summary === 'string') flat.summaryText = row.summary;
  }
  if (menu) {
    if (menu.b22c === 1 || menu.b22c === 2 || menu.b22c === 3) flat.chapterKind = menu.b22c;
    if ('b22d' in menu) flat.hasContinue = Boolean(menu.b22d);
    if ('b22e' in menu) flat.hasReplay = Boolean(menu.b22e);
  }
  return Object.assign(flat, p);
}

/** Build initial `(meta, state)` records from constructor options. */
function buildInitialIntroState(opts) {
  const flat = flattenIntroPatch(opts);
  const explicitPhase = flat.phase;
  const animatePanels = flat.animatePanels === true
    || explicitPhase === 'appear' || explicitPhase === 'rest' || explicitPhase === 'disappear';
  const defaultPhase = animatePanels ? 'appear' : 'startup';
  const phase = normalizePhase(explicitPhase, defaultPhase);
  const defaultBgFade = animatePanels && phase === 'appear' ? 100 : 0;
  const meta = {
    chapter: normalizeChapter(flat.chapter ?? 0),
    summaryText: textOf(flat.summaryText ?? ''),
    completionPct: normalizePct(flat.completionPct ?? 0),
    voiceStatus: textOf(flat.voiceStatus ?? '음성 적용중'),
  };
  const state = {
    chapterKind: normalizeChapterKind(flat.chapterKind, 1),
    hasContinue: Boolean(flat.hasContinue),
    hasReplay: Boolean(flat.hasReplay),
    bgSetNo: normalizeSetId(flat.bgSetNo, DEFAULT_BG_SET),
    faceSetNo: normalizeSetId(flat.faceSetNo, DEFAULT_FACE_SET),
    titleSetNo: normalizeSetId(flat.titleSetNo, DEFAULT_TITLE_SET),
    partSetNo: normalizeSetId(flat.partSetNo, DEFAULT_PART_SET),
    chNumSetNo: normalizeSetId(flat.chNumSetNo, DEFAULT_CH_NUM_SET),
    rbbPressed: normalizeRbbPressed(flat.rbbPressed),
    cancelPressed: Boolean(flat.cancelPressed),
    bgFadeAlpha: normalizeFadeAlpha(flat.bgFadeAlpha, defaultBgFade),
    fadeOutAlpha: normalizeFadeAlpha(flat.fadeOutAlpha, 0),
    animatePanels,
    autoFade: flat.autoFade !== false,
    phase,
    cancelAppearDone: phase !== 'appear',
    /** @type {Record<string, any> | null} */
    panelAnims: null,
  };
  seedPanelAnims(state, phase);
  return { meta, state };
}

/** Apply meta fields from a flattened patch; returns whether `chapter` changed. */
function applyMetaPatch(meta, flat) {
  let chapterChanged = false;
  if ('chapter' in flat) {
    const next = normalizeChapter(flat.chapter);
    if (next !== meta.chapter) chapterChanged = true;
    meta.chapter = next;
  }
  if ('summaryText' in flat) meta.summaryText = textOf(flat.summaryText);
  if ('completionPct' in flat) meta.completionPct = normalizePct(flat.completionPct);
  if ('voiceStatus' in flat) meta.voiceStatus = textOf(flat.voiceStatus);
  return chapterChanged;
}

/** Apply chapter sprite-set and kind fields; returns diff flags. */
function applyChapterPatch(state, flat) {
  let chapterChanged = false;
  let visChanged = false;
  const setFields = [
    ['bgSetNo', DEFAULT_BG_SET],
    ['faceSetNo', DEFAULT_FACE_SET],
    ['titleSetNo', DEFAULT_TITLE_SET],
    ['partSetNo', DEFAULT_PART_SET],
    ['chNumSetNo', DEFAULT_CH_NUM_SET],
  ];
  for (const [key, fallback] of setFields) {
    if (!(key in flat)) continue;
    const next = normalizeSetId(flat[key], Number(fallback));
    if (state[key] !== next) {
      state[key] = next;
      chapterChanged = true;
    }
  }
  if ('chapterKind' in flat) {
    const nextKind = normalizeChapterKind(flat.chapterKind, state.chapterKind);
    if (nextKind !== state.chapterKind) {
      state.chapterKind = nextKind;
      chapterChanged = true;
      visChanged = true;
    }
  }
  return { chapterChanged, visChanged };
}

/** Apply button, press, and fade fields; returns diff flags. */
function applyInteractivePatch(state, flat) {
  let rbbChanged = false;
  let visChanged = false;
  if ('hasContinue' in flat) {
    const next = Boolean(flat.hasContinue);
    if (next !== state.hasContinue) { state.hasContinue = next; rbbChanged = true; visChanged = true; }
  }
  if ('hasReplay' in flat) {
    const next = Boolean(flat.hasReplay);
    if (next !== state.hasReplay) { state.hasReplay = next; rbbChanged = true; }
  }
  if ('rbbPressed' in flat) state.rbbPressed = normalizeRbbPressed(flat.rbbPressed);
  if ('cancelPressed' in flat) {
    const next = Boolean(flat.cancelPressed);
    if (next !== state.cancelPressed) { state.cancelPressed = next; visChanged = true; }
  }
  if ('bgFadeAlpha' in flat) state.bgFadeAlpha = normalizeFadeAlpha(flat.bgFadeAlpha, state.bgFadeAlpha);
  if ('fadeOutAlpha' in flat) {
    const prevVisible = state.fadeOutAlpha > 0;
    state.fadeOutAlpha = normalizeFadeAlpha(flat.fadeOutAlpha, state.fadeOutAlpha);
    if ((state.fadeOutAlpha > 0) !== prevVisible) visChanged = true;
  }
  if ('autoFade' in flat) state.autoFade = flat.autoFade !== false;
  if ('animatePanels' in flat) state.animatePanels = Boolean(flat.animatePanels);
  return { rbbChanged, visChanged };
}

/** Snapshot adapter live state cleanly for callers and tests. */
function snapshotIntroState(meta, state) {
  return {
    chapter: meta.chapter,
    chapterKind: state.chapterKind,
    summaryText: meta.summaryText,
    completionPct: meta.completionPct,
    voiceStatus: meta.voiceStatus,
    hasContinue: state.hasContinue,
    hasReplay: state.hasReplay,
    bgSetNo: state.bgSetNo,
    faceSetNo: state.faceSetNo,
    titleSetNo: state.titleSetNo,
    partSetNo: state.partSetNo,
    chNumSetNo: state.chNumSetNo,
    rbbPressed: state.rbbPressed,
    cancelPressed: state.cancelPressed,
    bgFadeAlpha: state.bgFadeAlpha,
    fadeOutAlpha: state.fadeOutAlpha,
    phase: state.phase,
    animatePanels: state.animatePanels,
  };
}

/**
 * Create an Episode Intro hub adapter (Form 44) over a fresh cfl-ui form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_43.bin`
 * @param {{
 *   surface?: any,
 *   introMeta?: any,
 *   menu?: any,
 *   chapter?: number,
 *   chapterKind?: number,
 *   hasContinue?: boolean,
 *   hasReplay?: boolean,
 *   summaryText?: string,
 *   completionPct?: number,
 *   voiceStatus?: string,
 *   bgSetNo?: number,
 *   faceSetNo?: number,
 *   titleSetNo?: number,
 *   partSetNo?: number,
 *   chNumSetNo?: number,
 *   rbbPressed?: number,
 *   cancelPressed?: boolean,
 *   bgFadeAlpha?: number,
 *   fadeOutAlpha?: number,
 *   animatePanels?: boolean,
 *   autoFade?: boolean,
 *   phase?: 'startup' | 'appear' | 'rest' | 'disappear',
 *   onNewGame?: ((arg: any) => void) | null,
 *   onReplay?: ((arg: any) => void) | null,
 *   onCancel?: ((arg: any) => void) | null,
 *   onClose?: ((arg: any) => void) | null,
 * }} [opts]
 * @returns {{
 *   form: any,
 *   setMeta: (patch: any) => void,
 *   getMeta: () => any,
 *   sync: (patch: any) => void,
 *   getState: () => any,
 *   setPhase: (phase: 'startup' | 'appear' | 'rest' | 'disappear') => void,
 *   requiredSets: () => number[],
 * }}
 */
export function createCflUiIntroForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const { meta, state } = buildInitialIntroState(o);
  const appearDone = new Set();

  /** Transition Form 44 lifecycle phase cleanly (startup/appear/rest/disappear). */
  const applyPhase = (nextPhase) => {
    const resolved = normalizePhase(nextPhase, state.phase);
    state.phase = resolved;
    if (resolved !== 'startup') state.animatePanels = true;
    appearDone.clear();
    state.cancelAppearDone = resolved !== 'appear';
    seedPanelAnims(state, resolved);
    hydrateIntroVisibility(form, state, {
      startDisappear: resolved === 'disappear',
      startCancelAppear: resolved === 'appear' && !state.cancelPressed,
    });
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
  wireSpriteEndAndAppear(form, state, appearDone, o.onClose ?? null);
  hydrateIntroVisibility(form, state, {
    startDisappear: state.phase === 'disappear',
    startCancelAppear: state.phase === 'appear' && !state.cancelPressed,
  });
  wireChapterPanelDraws(form, state);
  wireRbbAndTextDraws(form, meta, state);

  const baseProcessTick = form.processTick;
  form.processTick = (/** @type {any} */ spriteLookup) => {
    const formAdvanced = baseProcessTick(spriteLookup);
    if (state.phase === 'startup') return formAdvanced;
    const panelsAdvanced = stepIntroPanelAnims(state, spriteLookup);
    const fadeAdvanced = stepIntroFades(form, state);
    maybeSettleAppearPhase(state);
    return formAdvanced || panelsAdvanced || fadeAdvanced;
  };

  const sync = (patch) => {
    const flat = flattenIntroPatch(patch);
    const metaChapterChanged = applyMetaPatch(meta, flat);
    const chap = applyChapterPatch(state, flat);
    const inter = applyInteractivePatch(state, flat);
    const chapterChanged = metaChapterChanged || chap.chapterChanged;
    if ('phase' in flat) {
      const targetPhase = normalizePhase(flat.phase, state.phase);
      if (targetPhase !== state.phase || flat.resetAppear === true) {
        applyPhase(targetPhase);
        return;
      }
    }
    if (chapterChanged && state.animatePanels && state.phase !== 'startup' && state.phase !== 'disappear') {
      applyPhase(flat.resetAppear === false ? state.phase : 'appear');
      return;
    }
    if (inter.rbbChanged) refreshRbbPanelAnims(state);
    if (chap.visChanged || inter.visChanged) hydrateIntroVisibility(form, state);
  };

  return {
    form,
    setMeta(patch) {
      applyMetaPatch(meta, patch && typeof patch === 'object' ? patch : {});
    },
    getMeta() {
      return { ...meta };
    },
    sync,
    getState() {
      return snapshotIntroState(meta, state);
    },
    setPhase(nextPhase) {
      applyPhase(nextPhase);
    },
    requiredSets() {
      return rop5IntroRequiredSets(state);
    },
  };
}
