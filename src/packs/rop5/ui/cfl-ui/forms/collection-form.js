// @ts-check
/** RoP5 `cfl-ui` hub adapter: Collection forms 55-58 (`1_54.bin`-`1_57.bin`).
 *
 * A fresh `createCflUiForm` per call (non-singleton). Wiring regs are the
 * decoded Common-rail rows in `ui/screens.js` (`COLLECTION_COMMON_WIRING`:
 * cancel 50, tabs 51-54, scrolls 65-74). Draw is pure: Form 55 paints
 * the total-completion title/percentage (slot 0 via `rop5FontSlot`, 38px
 * on 960x640, plus slot-1 20px) and empty-goal status line when no target
 * goal is set, Form 56 paints profile/detail texts at slot 0, and Form 58
 * hydrates the common tab rail (appear-to-idle sprites plus unread tab
 * counter badges from `SET_32:1`). Each text/number paints once on its
 * native panel as a canonical `rop5-draw-trace-v1` op. Leaving
 * Form 56 marks only the top two visible unlocked/unread notes read
 * (ARM32 `__DisappearForm` count-2 rule) before closing.
 * @module ui/rop5/cfl-ui/forms/collection-form
 */

import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from '../control.js';
import { createCflUiForm } from '../form.js';
import { centeredDigitX } from '../bitmap-numbers.js';
import { scrollPipY } from '../scroll-pips.js';
import {
  cflUiAlphaByte,
  cflUiAnchoredBox,
  cflUiBlendMode,
  cflUiClipRect,
  paintCflUiSprite,
} from '../index.js';
import { ROP5_ID_HIDDEN } from '../../forms.js';
import { isRoP5SmallUi } from '../../dialogue.js';
import { COLLECTION_BODY, collectionBodyLayout, wrapCflTextLines } from '../../collection-reader.js';
import {
  ROP5_FONT_SLOTS,
  paintRop5TextBlock,
  rop5FontSlot,
} from '../../../render/typography.js';

const CANCEL_REG = 50;
const TITLE_PANEL_REG = 15;
const PCT_PANEL_REG = 16;
const EMPTY_GOAL_REG = 17;
const PROFILE_LEFT_REG = 25;
const PROFILE_RIGHT_REG = 26;
const PROFILE_TOGGLE_REG = 71;
const TITLE_FILL = '#f2fa18';
const TITLE_OUTLINE = '#343a10';
const PCT_FILL = '#99b113';
const PCT_OUTLINE = '#4f560a';
const EMPTY_GOAL_FILL = '#7a6f69';
const EMPTY_GOAL_OUTLINE = '#262121';
const EMPTY_GOAL_TEXT = '현재 목표와 관련된 정보가 없습니다.';
const PROFILE_FILL = '#f4f7a2';
const PROFILE_OUTLINE = '#373906';
const BADGE_DIGIT_SET = 32;
const BADGE_DIGIT_IMG = 1;
const BADGE_DIGIT_W = 11;
const BADGE_DIGIT_H = 16;
const BADGE_DIGIT_ADVANCE = 9;
const SET18_DIGIT_W = 17;
const SET18_DIGIT_H = 22;
const SET18_DIGIT_ADVANCE = 12;
const SET18_FOLDER_DIGIT_W = 11;
const SET18_FOLDER_DIGIT_H = 15;
const SET18_FOLDER_DIGIT_ADVANCE = 10;
const FORM12_APPEAR_TO_IDLE = Object.freeze({ 3: 2, 6: 5, 9: 8, 12: 11, 15: 14, 18: 17 });
const FORM12_IDLE_REGS = Object.freeze([2, 5, 8, 11, 14, 17]);
const FORM15_REST_REGS = Object.freeze([4, 13, 17]);
const FORM15_HIDDEN_REGS = Object.freeze([
  5, 6, 14, 15, 16, 18, 19, 20, 21, 23, 24,
]);
const FORM15_APPEAR_TO_IDLE = Object.freeze({ 5: 4, 14: 13, 18: 17, 22: 21 });
const FORM15_PANEL_CLIP = Object.freeze([32, 75, 896, 545]);
const FORM15_BOTTOM_CLIP = Object.freeze([0, 562, 960, 78]);
const FORM15_INDEX_CLIP = Object.freeze([35, 3, 106, 53]);
const FORM15_TOTAL_CLIP = Object.freeze([146, 15, 55, 24]);
const FORM15_TITLE_CLIP = Object.freeze([210, 5, 500, 45]);
const FORM15_CAT_CLIP = Object.freeze([710, 5, 150, 45]);
const FORM56_CHAR_CLIP = Object.freeze([186, 141, 162, 440]);
const FORM56_CHAR_PIPS_CLIP = Object.freeze([188, 209, 24, 310]);
const FORM56_CARD_PIPS_CLIP = Object.freeze([340, 209, 24, 310]);
const FORM56_CARD_CLIP = Object.freeze([376, 118, 549, 472]);
const FORM56_COUNTER_LEFT_CLIP = Object.freeze([795, 608, 34, 22]);
const FORM56_COUNTER_RIGHT_CLIP = Object.freeze([842, 608, 34, 22]);
const FORM56_APPEAR_TO_IDLE = Object.freeze({
  11: 10, 16: 15, 36: 35, 41: 40,
});
const FORM56_HIDDEN_REGS = Object.freeze([
  1, 2, 3, 10, 11, 12, 13, 15, 17, 18, 35, 36, 37, 38, 40, 42, 43, 63, 64, 65, 66, 67,
]);
const FORM57_FOLDER_CLIP = Object.freeze([186, 166, 162, 394]);
const FORM57_FOLDER_PIPS_CLIP = Object.freeze([165, 209, 24, 310]);
const FORM57_LIST_PIPS_CLIP = Object.freeze([390, 203, 24, 310]);
const FORM57_ROW_CLIP = Object.freeze([415, 179, 545, 360]);
const FORM57_COUNTER_LEFT_CLIP = Object.freeze([855, 608, 44, 22]);
const FORM57_COUNTER_RIGHT_CLIP = Object.freeze([912, 608, 44, 22]);
const FORM57_APPEAR_TO_IDLE = Object.freeze({
  1: 0, 16: 15, 21: 20, 26: 25, 40: 39, 45: 44,
});
const FORM57_HIDDEN_REGS = Object.freeze([
  1, 2, 15, 16, 17, 18, 20, 22, 23, 26, 27, 28, 29, 30, 31, 32, 33,
  35, 36, 37, 39, 40, 41, 42, 44, 46, 47,
]);
/** Form 55 (`1_54.bin`) rest sprites vs hover/pressed overlays. */
const FORM55_REST_SPRITE_REGS = Object.freeze([0, 3, 6]);
const FORM55_OVERLAY_SPRITE_REGS = Object.freeze([1, 2, 4, 5, 7, 8]);
/** Form 58 (`1_57.bin`) shared rail idle sprites vs appear/disappear/press overlays. */
const FORM58_IDLE_SPRITE_REGS = Object.freeze([0, 3, 6, 76]);
const FORM58_HIDDEN_SPRITE_REGS = Object.freeze([1, 2, 4, 5, 7, 8, 77, 78, 79]);
const FORM58_APPEAR_TO_IDLE = Object.freeze({
  1: 0, 4: 3, 7: 6, 10: 9, 20: 19, 30: 29, 40: 39, 77: 76,
});
const FORM58_TABS = Object.freeze([
  Object.freeze({
    index: 0, rest: 9, active: 13,
    hide: Object.freeze([10, 11, 12, 14, 15]),
    badgeRegs: Object.freeze({ d2: 16, d1: 17, d3: 18 }),
  }),
  Object.freeze({
    index: 1, rest: 19, active: 23,
    hide: Object.freeze([20, 21, 22, 24, 25]),
    badgeRegs: Object.freeze({ d2: 26, d1: 27, d3: 28 }),
  }),
  Object.freeze({
    index: 2, rest: 29, active: 33,
    hide: Object.freeze([30, 31, 32, 34, 35]),
    badgeRegs: Object.freeze({ d2: 36, d1: 37, d3: 38 }),
  }),
  Object.freeze({
    index: 3, rest: 39, active: 43,
    hide: Object.freeze([40, 41, 42, 44, 45]),
    badgeRegs: Object.freeze({ d2: 46, d1: 47, d3: 48 }),
  }),
]);
const TAB_KEY_TO_INDEX = Object.freeze({
  character: 0, case: 1, location: 2, misc: 3,
});

/** Form 58 tab-rail regs (`COLLECTION_COMMON_WIRING` tab rows). */
const TAB_BY_REG = Object.freeze({
  51: Object.freeze({ category: 0, tab: 'character', key: 'character', panel: 'CharacterBtn' }),
  52: Object.freeze({ category: 1, tab: 'case', key: 'case', panel: 'CaseFileBtn' }),
  53: Object.freeze({ category: 2, tab: 'location', key: 'location', panel: 'RegionBtn' }),
  54: Object.freeze({ category: 3, tab: 'misc', key: 'misc', panel: 'MiscellanyBtn' }),
});
/** Scroll regs on the Common rail; dir 1 = up (scrollIndex -1). */
const SCROLL_BY_REG = Object.freeze({
  14: Object.freeze({ dir: 1, kind: 'folder-scroll' }),
  19: Object.freeze({ dir: -1, kind: 'folder-scroll' }),
  65: Object.freeze({ dir: 1, kind: 'folder-scroll' }),
  66: Object.freeze({ dir: -1, kind: 'folder-scroll' }),
  67: Object.freeze({ dir: 1, kind: 'file-scroll' }),
  68: Object.freeze({ dir: -1, kind: 'file-scroll' }),
  71: Object.freeze({ dir: 1, kind: 'folder-scroll' }),
  72: Object.freeze({ dir: -1, kind: 'folder-scroll' }),
  73: Object.freeze({ dir: 1, kind: 'file-scroll' }),
  74: Object.freeze({ dir: -1, kind: 'file-scroll' }),
});

/** @param {any} arg @returns {boolean} true only for a release-inside touch. */
function isReleaseIn(arg) {
  return arg?.touchType === CFL_UI_TOUCH_TYPE.RELEASE_IN;
}

/** @param {any} parsedForm @param {any} value @param {number} fallback @returns {number} */
function effectiveFormId(parsedForm, value, fallback) {
  if (Number.isInteger(value)) return value;
  if (Number.isInteger(parsedForm?.formId)) return parsedForm.formId;
  if (Number.isInteger(parsedForm?.formIndex)) return parsedForm.formIndex + 1;
  return fallback;
}

/** @param {any} value @returns {number} non-negative integer count. */
function normalizeCount(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
}

/** @param {any} source @param {boolean} fallback @returns {boolean} target-goal flag. */
function normalizeHasTargetGoal(source, fallback) {
  if (!source || typeof source !== 'object') return fallback;
  if ('hasTargetGoal' in source) return Boolean(source.hasTargetGoal);
  if ('targetGoals' in source) return Array.isArray(source.targetGoals) && source.targetGoals.length > 0;
  return fallback;
}

/** @param {any} raw @returns {number[]} 4-slot tab unread counts. */
function normalizeTabCounts(raw) {
  if (Array.isArray(raw)) {
    return [0, 1, 2, 3].map((i) => normalizeCount(raw[i]));
  }
  if (raw && typeof raw === 'object') {
    const keys = ['character', 'case', 'location', 'misc'];
    return [0, 1, 2, 3].map((i) => normalizeCount(raw[i] ?? raw[keys[i]]));
  }
  return [0, 0, 0, 0];
}

/** @param {any} raw @returns {number | null} active tab index 0..3 or null. */
function normalizeActiveTab(raw) {
  if (Number.isInteger(raw) && raw >= 0 && raw < 4) return raw;
  if (typeof raw === 'string' && raw in TAB_KEY_TO_INDEX) return TAB_KEY_TO_INDEX[raw];
  return null;
}

/** @param {number} count @returns {'d1' | 'd2' | 'd3' | null} badge width tier. */
function badgeTierForCount(count) {
  if (count >= 100) return 'd3';
  if (count >= 10) return 'd2';
  if (count > 0) return 'd1';
  return null;
}

/** @param {any} note @returns {any} shallow copy of object notes. */
function cloneNote(note) {
  return note && typeof note === 'object' ? { ...note } : note;
}

/** @param {any} notes @returns {any[]} fresh note copies. */
function cloneNotes(notes) {
  return Array.isArray(notes) ? notes.map(cloneNote) : [];
}

/**
 * First non-empty string field of `note` among `keys`.
 * @param {any} note @param {string[]} keys @returns {string}
 */
function textFromKeys(note, keys) {
  if (!note || typeof note !== 'object') return '';
  for (const key of keys) {
    if (typeof note[key] === 'string' && note[key] !== '') return note[key];
  }
  return '';
}

/** @param {any} note @returns {string} primary (label/title) text of a note. */
function notePrimary(note) {
  if (typeof note === 'string') return note;
  return textFromKeys(note, ['label', 'title', 'name', 'text']);
}

/** @param {any} note @returns {string} secondary (value/description) text. */
function noteSecondary(note) {
  return textFromKeys(note, ['value', 'description', 'desc', 'detail', 'explanation']);
}

/**
 * Stable id of a note for `onMarkRead`: explicit id, then sheet index/row,
 * then its absolute position in the notes list.
 * @param {any} note @param {number} absoluteIndex @returns {any}
 */
function noteId(note, absoluteIndex) {
  if (note && typeof note === 'object') {
    if (note.id !== undefined && note.id !== null) return note.id;
    if (Number.isInteger(note.index)) return note.index;
    if (Number.isInteger(note.row)) return note.row;
  }
  return absoluteIndex;
}

/** @param {number} unlocked @param {number} total @returns {number} floor pct. */
function percentOf(unlocked, total) {
  return total > 0 ? Math.floor((unlocked * 100) / total) : 0;
}

/** Hydrate Form 55 rest art: show base rail/panel/header sprites and hide overlays. */
function hydrateForm55Rest(form) {
  for (const reg of FORM55_REST_SPRITE_REGS) setHidden(form.controlByReg(reg), false);
  for (const reg of FORM55_OVERLAY_SPRITE_REGS) setHidden(form.controlByReg(reg), true);
}

/** Inherit a sprite leaf's clip from its parent panel so offset parts are not cropped to the sprite rect. */
function syncSpriteParentClip(ctrl) {
  const r = ctrl?.parent?.rect;
  if (!r || !(r.w > 0) || !(r.h > 0)) return;
  ctrl.clip = [Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h)];
}

/** Hydrate one Form 58 tab slot (rest/active sprite plus matching unread badge container). */
function hydrateForm58Tab(form, tab, count, isActive) {
  const restCtrl = form.controlByReg(tab.rest);
  const activeCtrl = form.controlByReg(tab.active);
  syncSpriteParentClip(restCtrl);
  syncSpriteParentClip(activeCtrl);
  setHidden(restCtrl, isActive);
  setHidden(activeCtrl, !isActive);
  for (const reg of tab.hide) setHidden(form.controlByReg(reg), true);
  const tier = badgeTierForCount(count);
  for (const key of ['d1', 'd2', 'd3']) {
    setHidden(form.controlByReg(tab.badgeRegs[key])?.parent ?? null, key !== tier);
  }
}

/** Hydrate Form 58 common rail rest art, active tab state, and unread badge tiers. */
function hydrateForm58Rest(form, tabCounts, activeTab) {
  for (const reg of FORM58_IDLE_SPRITE_REGS) {
    const ctrl = form.controlByReg(reg);
    syncSpriteParentClip(ctrl);
    setHidden(ctrl, false);
  }
  for (const reg of FORM58_HIDDEN_SPRITE_REGS) setHidden(form.controlByReg(reg), true);
  for (const tab of FORM58_TABS) {
    hydrateForm58Tab(form, tab, tabCounts[tab.index] ?? 0, activeTab === tab.index);
  }
}

/** Resolve a drawable and size entry from the assets adapter for a bitmap image. */
function resolveImageEntry(assets, setNo, imgNo) {
  if (!assets) return null;
  const raw = typeof assets.imageAt === 'function'
    ? assets.imageAt(setNo, imgNo)
    : (typeof assets.spriteImage === 'function' ? assets.spriteImage(setNo, imgNo) : null);
  if (!raw) return null;
  const drawable = typeof raw === 'object' && 'drawable' in raw ? (raw.drawable ?? null) : raw;
  if (!drawable) return null;
  const w = raw?.w ?? drawable?.w ?? drawable?.width ?? 0;
  const h = raw?.h ?? drawable?.h ?? drawable?.height ?? 0;
  return {
    drawable,
    w: Number.isFinite(w) && w > 0 ? Math.trunc(w) : 0,
    h: Number.isFinite(h) && h > 0 ? Math.trunc(h) : 0,
  };
}

/** Paint a centered unsigned integer from the 10-glyph horizontal `SET_32:1` strip. */
function paintBadgeDigits(ctx, assets, value, panelRect) {
  if (!ctx || typeof ctx.drawImage !== 'function' || !panelRect) return;
  const entry = resolveImageEntry(assets, BADGE_DIGIT_SET, BADGE_DIGIT_IMG);
  if (!entry || !(entry.w > 0) || !(entry.h > 0)) return;
  const srcW = Math.max(1, Math.round(entry.w / 10));
  const digits = String(normalizeCount(value));
  const startX = centeredDigitX(panelRect.x, panelRect.w, digits.length, BADGE_DIGIT_ADVANCE);
  for (let i = 0; i < digits.length; i += 1) {
    const digit = digits.charCodeAt(i) - 48;
    if (digit < 0 || digit > 9) continue;
    ctx.drawImage(
      entry.drawable, digit * srcW, 0, srcW, entry.h,
      startX + i * BADGE_DIGIT_ADVANCE, panelRect.y, BADGE_DIGIT_W, BADGE_DIGIT_H,
    );
  }
}

/** Paint one Form 58 unread badge counter and emit its canonical `number` trace op. */
function paintNumberOp(arg, count) {
  if (!(count > 0)) return;
  const panelRect = arg?.sender?.rect ?? { x: 0, y: 0, w: 0, h: 0 };
  paintBadgeDigits(arg?.ctx, arg?.assets, count, panelRect);
  if (typeof arg?.traceSink !== 'function') return;
  const rawClip = arg?.clip ?? cflUiClipRect(arg?.sender ?? null, arg?.form ?? null);
  const clip = cflUiClipRect(rawClip, arg?.form ?? null);
  const box = [
    panelRect.x + Math.round(panelRect.w / 2),
    panelRect.y + Math.round(panelRect.h / 2) + 1,
    Math.trunc(panelRect.w),
    Math.trunc(panelRect.h),
  ];
  arg.traceSink({
    kind: 'number',
    formId: arg?.form?.formId ?? null,
    role: 'tabCount',
    panel: 'TabBadgeNum',
    setNo: BADGE_DIGIT_SET,
    baseImg: BADGE_DIGIT_IMG,
    value: count,
    digits: 1,
    align: 2,
    leadingZero: false,
    box,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip,
  });
}

/** Wire Form 58 appear->idle `SPRITE_END` transitions, loop suppression, and badge draws. */
function wireForm58Handlers(form, getTabCounts, getActiveTab) {
  const tabByAppear = new Map();
  for (const tab of FORM58_TABS) tabByAppear.set(tab.hide[0], tab);
  for (const [appearText, idleReg] of Object.entries(FORM58_APPEAR_TO_IDLE)) {
    const appearReg = Number(appearText);
    const tab = tabByAppear.get(appearReg) ?? null;
    form.setEventHandler(appearReg, CFL_UI_EVENT.SPRITE_END, () => {
      setHidden(form.controlByReg(appearReg), true);
      const targetReg = tab && getActiveTab() === tab.index ? tab.active : idleReg;
      const idleCtrl = form.controlByReg(targetReg);
      setHidden(idleCtrl, false);
      if (typeof idleCtrl?.startWithRepeatMode === 'function') {
        idleCtrl.startWithRepeatMode(idleCtrl.repeatMode ?? 0);
      }
      return true;
    });
  }
  const loopingRegs = [
    ...FORM58_IDLE_SPRITE_REGS,
    ...FORM58_TABS.flatMap((tab) => [tab.rest, tab.active]),
  ];
  for (const reg of loopingRegs) {
    form.setEventHandler(reg, CFL_UI_EVENT.SPRITE_END, () => false);
  }
  for (const tab of FORM58_TABS) {
    for (const key of ['d1', 'd2', 'd3']) {
      form.setEventHandler(tab.badgeRegs[key], CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
        if (arg?.stage === 1) paintNumberOp(arg, getTabCounts()[tab.index] ?? 0);
        return false;
      });
    }
  }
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

/**
 * Show a native DRAW panel and any hidden ancestors so the draw walk
 * reaches its stage-1 hook exactly once (construction-time hydration
 * only, never inside a draw). Siblings of a flipped ancestor stay
 * hidden, preserving the subtree the hidden ancestor used to prune.
 * @param {any} ctrl @returns {void}
 */
function showDrawPanel(ctrl) {
  if (!ctrl) return;
  const path = [];
  let node = ctrl;
  while (node) {
    path.push(node);
    node = node.parent ?? null;
  }
  for (let i = path.length - 1; i >= 0; i -= 1) {
    const current = path[i];
    const childOnPath = i > 0 ? path[i - 1] : null;
    const hidden = typeof current.isHidden === 'function' ? current.isHidden() : false;
    if (!hidden) continue;
    if (childOnPath && Array.isArray(current.children)) {
      for (const sibling of current.children) {
        if (sibling !== childOnPath) setHidden(sibling, true);
      }
    }
    setHidden(current, false);
  }
}

/**
 * Paint one text spec and emit its structured op (pure draw hook body).
 * @param {any} arg DRAW payload @param {any} spec text spec
 */
function paintTextSpec(arg, spec) {
  const font = spec.font;
  const valign = spec.valign ?? 'top';
  const box = cflUiAnchoredBox(spec.box, spec.align, valign);
  const [left, top, width, height] = box;
  // The native text op records the whole paragraph, including lines outside
  // the viewport. Keep the full layout and draw just the current window.
  const wrappedLines = spec.layout?.lines ?? wrapCflTextLines(arg?.ctx, spec.text, width, font);
  const visible = spec.layout?.visible ?? wrappedLines;
  if (arg?.ctx && typeof arg.ctx.fillText === 'function') {
    const hasTags = !spec.layout?.max && /\x07/.test(String(spec.text ?? ''));
    const pitch = spec.lineHeight ?? font.height;
    const paintHeight = spec.role === 'detailBody' ? pitch * visible.length : height;
    paintRop5TextBlock(arg.ctx, {
      text: hasTags ? spec.text : visible.join('\n'),
      font, x: left, y: top, w: width, h: paintHeight,
      fill: spec.fill, outline: spec.outline, align: spec.align, valign: 'top',
      wrap: hasTags,
      lineGap: spec.role === 'detailBody' ? pitch - font.height - (font.lineHeight ?? 0) : 0,
    });
  }
  if (typeof arg?.traceSink !== 'function') return;
  const rawClip = Array.isArray(spec.clip)
    ? spec.clip
    : (arg?.clip ?? cflUiClipRect(arg?.sender ?? null, arg?.form ?? null));
  const clip = cflUiClipRect(rawClip, arg?.form ?? null);
  arg.traceSink({
    kind: 'text',
    formId: arg?.form?.formId ?? null,
    role: spec.role,
    panel: spec.panel,
    text: spec.text,
    box,
    rect: { x: left, y: top, w: width, h: height },
    x: left, y: top, w: width, h: height,
    anchorX: spec.box[0],
    align: spec.align,
    fontSlot: font.id,
    fontSize: font.size,
    lineHeight: Number.isFinite(spec.lineHeight) ? spec.lineHeight : font.height,
    baselineOffset: font.baselineOffset,
    color: spec.fill,
    fill: spec.fill,
    outlineColor: spec.outline,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(spec.blend ?? null),
    flip: false,
    clip,
    wrappedLines: [...wrappedLines],
    ...(spec.layout ? { visibleLines: [...visible], firstLine: spec.layout.start } : {}),
  });
}

/** Paint a bitmap image entry to Canvas2D (no-op on missing asset/ctx) and emit canonical `image` op. */
function emitImageOp(arg, spec) {
  const ctx2d = arg?.ctx;
  const entry = resolveImageEntry(arg?.assets, spec.setNo, spec.imgNo);
  const srcRect = spec.srcRect ?? [0, 0, spec.w, spec.h];
  if (ctx2d && typeof ctx2d.drawImage === 'function' && entry?.drawable) {
    if (spec.srcRect) {
      ctx2d.drawImage(
        entry.drawable,
        srcRect[0], srcRect[1], srcRect[2], srcRect[3],
        spec.x, spec.y, spec.w, spec.h,
      );
    } else {
      ctx2d.drawImage(entry.drawable, spec.x, spec.y, spec.w, spec.h);
    }
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'image',
    formId: arg?.form?.formId ?? null,
    role: spec.role,
    panel: spec.panel,
    setNo: spec.setNo,
    imgNo: spec.imgNo,
    x: spec.x,
    y: spec.y,
    w: spec.w,
    h: spec.h,
    srcRect: [...srcRect],
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    align: spec.align ?? 18,
    clip: [...spec.clip],
  });
}

/** Paint a 10-glyph horizontal digit strip and emit its canonical `number` trace op. */
function emitNumberOp(arg, spec) {
  const ctx2d = arg?.ctx;
  const entry = resolveImageEntry(arg?.assets, spec.setNo, spec.baseImg);
  if (ctx2d && typeof ctx2d.drawImage === 'function' && entry?.drawable && entry.w > 0 && entry.h > 0) {
    const cellW = Math.max(1, Math.round(entry.w / 10));
    const raw = String(Math.max(0, Math.trunc(spec.value)));
    const minDigits = Math.max(
      spec.leadingZero ? spec.digits : 0,
      Number.isInteger(spec.minDigits) && spec.minDigits > 0 ? spec.minDigits : 0,
    );
    const text = raw.padStart(minDigits, '0');
    const advance = Number.isInteger(spec.advance) && spec.advance > 0 ? spec.advance : spec.cellW;
    for (let i = 0; i < text.length; i += 1) {
      const digit = text.charCodeAt(i) - 48;
      if (digit < 0 || digit > 9) continue;
      ctx2d.drawImage(
        entry.drawable, digit * cellW, 0, cellW, entry.h,
        spec.x + i * advance, spec.y, spec.cellW, spec.cellH,
      );
    }
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'number',
    formId: arg?.form?.formId ?? null,
    role: spec.role,
    panel: spec.panel,
    box: [...spec.box],
    value: spec.value,
    setNo: spec.setNo,
    baseImg: spec.baseImg,
    digits: spec.digits,
    align: spec.align ?? 2,
    leadingZero: Boolean(spec.leadingZero),
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip: [...spec.clip],
  });
}

/**
 * Paint one collection counter number centred inside its clip.
 * @param {any} arg DRAW payload
 * @param {{ role: string, panel: string, box: number[], value: any, clip: readonly number[] }} spec counter metadata
 * @returns {void}
 */
function paintCollectionCounter(arg, spec) {
  const count = Math.max(2, String(normalizeCount(spec.value)).length);
  emitNumberOp(arg, {
    role: spec.role, panel: spec.panel, box: spec.box,
    value: spec.value, setNo: 18, baseImg: 19, digits: 2, align: 2, leadingZero: false,
    minDigits: 2,
    x: centeredDigitX(spec.clip[0], spec.clip[2], count, SET18_DIGIT_ADVANCE),
    y: spec.clip[1], cellW: SET18_DIGIT_W, cellH: SET18_DIGIT_H,
    advance: SET18_DIGIT_ADVANCE, clip: spec.clip,
  });
}

/** Paint a solid opaque rect (Form 15 black backing) and emit its canonical `rect` op. */
function emitSolidRectOp(arg, color, w, h, role, panel, x = 0, y = 0) {
  if (arg?.ctx && typeof arg.ctx.fillRect === 'function') {
    arg.ctx.fillStyle = color;
    arg.ctx.fillRect(x, y, w, h);
  }
  if (typeof arg?.traceSink !== 'function') return;
  const box = [x, y, Math.trunc(w), Math.trunc(h)];
  arg.traceSink({
    kind: 'rect',
    formId: arg?.form?.formId ?? null,
    role,
    panel,
    box: [...box],
    rect: { x, y, w: box[2], h: box[3] },
    x, y, w: box[2], h: box[3],
    color,
    fill: color,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip: [...box],
  });
}

/** Emit a vertical run of `SET_18` scroll pips (active `imgNo=10`, inactive `11`). */
function emitCollectionPips(arg, spec) {
  const count = Math.max(1, Math.min(500, Math.trunc(Number(spec.count) || 1)));
  const active = Math.max(0, Math.min(count - 1, Math.trunc(Number(spec.active) || 0)));
  for (let i = 0; i < count; i += 1) {
    emitImageOp(arg, {
      role: spec.role, panel: spec.panel,
      setNo: 18, imgNo: i === active ? 10 : 11,
      x: spec.x, y: scrollPipY(spec.clip[1], spec.clip[3], count, i), w: 24, h: 22,
      align: 9, clip: spec.clip,
    });
  }
}

/** Wire genuine `appear -> idle` `SPRITE_END` transitions for a map of regs. */
function wireAppearToIdleMap(form, appearMap, loopingRegs) {
  for (const [appearText, idleReg] of Object.entries(appearMap)) {
    const appearReg = Number(appearText);
    form.setEventHandler(appearReg, CFL_UI_EVENT.SPRITE_END, () => {
      setHidden(form.controlByReg(appearReg), true);
      const idleCtrl = form.controlByReg(idleReg);
      syncSpriteParentClip(idleCtrl);
      setHidden(idleCtrl, false);
      if (typeof idleCtrl?.startWithRepeatMode === 'function') {
        idleCtrl.startWithRepeatMode(idleCtrl.repeatMode ?? 0);
      }
      return true;
    });
  }
  for (const reg of loopingRegs) {
    form.setEventHandler(reg, CFL_UI_EVENT.SPRITE_END, () => false);
  }
}

/** Start one sprite's appear leg (`repeatMode=2`) while hiding its idle partner. */
function startAppearLeg(form, appearReg, idleReg, visible = true) {
  const appearCtrl = form.controlByReg(appearReg);
  const idleCtrl = form.controlByReg(idleReg);
  setHidden(idleCtrl, true);
  if (!visible) {
    setHidden(appearCtrl, true);
    return;
  }
  syncSpriteParentClip(idleCtrl);
  syncSpriteParentClip(appearCtrl);
  setHidden(appearCtrl, false);
  if (typeof appearCtrl?.startWithRepeatMode === 'function') {
    appearCtrl.startWithRepeatMode(2);
  }
}

/** Wire Form 12 (`1_11.bin`): keep backdrop/chrome hidden at rest; handle appear->idle transitions. */
function wireForm12(form, overlay) {
  for (const root of form.roots ?? []) setHidden(root, !overlay);
  for (const reg of FORM12_IDLE_REGS) syncSpriteParentClip(form.controlByReg(reg));
  wireAppearToIdleMap(form, FORM12_APPEAR_TO_IDLE, FORM12_IDLE_REGS);
  if (!overlay) return;
  for (const root of form.roots ?? []) {
    for (const ctrl of root.children) {
      if (ctrl.regIndex === null) continue;
      const idle = FORM12_IDLE_REGS.includes(ctrl.regIndex);
      setHidden(ctrl, !idle);
      if (idle) ctrl.startWithRepeatMode?.(ctrl.repeatMode ?? 0);
    }
  }
}

/** Hydrate Form 15 (`1_14.bin`) rest sprites and start the `263:1 -> 263:0` close appear leg. */
function hydrateForm15(form) {
  for (const reg of FORM15_REST_REGS) {
    const ctrl = form.controlByReg(reg);
    syncSpriteParentClip(ctrl);
    setHidden(ctrl, false);
  }
  for (const reg of FORM15_HIDDEN_REGS) setHidden(form.controlByReg(reg), true);
  startAppearLeg(form, 22, 21, true);
  wireAppearToIdleMap(form, FORM15_APPEAR_TO_IDLE, [...FORM15_REST_REGS, 21]);
}

/** Paint Form 15 optional centered detail image. */
function paintForm15Image(arg, info, clip, offsetX) {
  if (!Number.isInteger(info.imageSetNo) || info.imageSetNo < 0) return;
  const imgNo = Number.isInteger(info.imageNo) && info.imageNo >= 0 ? info.imageNo : 0;
  const entry = resolveImageEntry(arg?.assets, info.imageSetNo, imgNo);
  const w = Number.isInteger(info.imageW) && info.imageW > 0 ? info.imageW : (entry?.w || 0);
  const h = Number.isInteger(info.imageH) && info.imageH > 0 ? info.imageH : (entry?.h || 0);
  if (!(w > 0) || !(h > 0)) return;
  const x = Number.isFinite(info.imageX) ? Math.trunc(info.imageX) : 62 + Math.round((896 - w) / 2);
  const y = Number.isFinite(info.imageY) ? Math.trunc(info.imageY) : 75;
  emitImageOp(arg, {
    role: 'detailImage', panel: 'DetailBody',
    setNo: info.imageSetNo, imgNo, x: x + offsetX, y, w, h, align: 0, clip,
  });
}

/** Paint Form 15 body image (optional), wrapped text block, and 6 ruled line rows. */
function paintForm15Body(arg, info, font, offsetX = 0) {
  const clip = [...FORM15_PANEL_CLIP];
  paintForm15Image(arg, info, clip, offsetX);
  if (info.bodyText !== '') {
    const { x, y, w, pitch, rows } = COLLECTION_BODY;
    const body = collectionBodyLayout(arg.ctx, info.bodyText, font, info.bodyLine);
    paintTextSpec(arg, {
      role: 'detailBody', panel: 'DetailBody', text: info.bodyText, layout: body,
      box: [x + offsetX, y, w, pitch], align: 'left', valign: 'top', font,
      lineHeight: pitch, fill: '#ffffff', outline: '#000000', clip,
    });
    if (body.start > 0) {
      const track = pitch * rows - 8;
      const thumb = Math.round(track * rows / (body.max + rows));
      const top = y + Math.round((track - thumb) * body.start / body.max);
      emitSolidRectOp(arg, '#714826', 4, track, 'detailTrack', 'DetailBody', 907 + offsetX, y);
      emitSolidRectOp(arg, '#ffe097', 4, thumb, 'detailThumb', 'DetailBody', 907 + offsetX, top);
    }
  }
  const midX = 72 - Math.floor((816 - 40) / 2);
  for (let row = 0; row < 6; row += 1) {
    const y = 298 + row * 63;
    emitImageOp(arg, { role: 'ruleLeft', panel: 'DetailBody', setNo: 17, imgNo: 25, x: 32 + offsetX, y, w: 40, h: 1, srcRect: [0, 0, 40, 1], align: 9, clip });
    emitImageOp(arg, { role: 'ruleMid', panel: 'DetailBody', setNo: 17, imgNo: 26, x: midX + offsetX, y, w: 816, h: 1, srcRect: [0, 0, 40, 1], align: 9, clip });
    emitImageOp(arg, { role: 'ruleRight', panel: 'DetailBody', setNo: 17, imgNo: 27, x: 888 + offsetX, y, w: 40, h: 1, srcRect: [0, 0, 40, 1], align: 9, clip });
  }
}

/** Paint Form 15 3-digit ordinal index via per-glyph `17:(2+digit)` images. */
function paintForm15IndexDigits(arg, value) {
  const digits = String(Math.max(0, Math.trunc(value))).padStart(3, '0').slice(-3);
  for (let i = 0; i < digits.length; i += 1) {
    const digit = digits.charCodeAt(i) - 48;
    if (digit < 0 || digit > 9) continue;
    const imgNo = 2 + digit;
    const entry = resolveImageEntry(arg?.assets, 17, imgNo);
    const w = entry?.w > 0 ? entry.w : 33;
    const h = entry?.h > 0 ? entry.h : 52;
    emitImageOp(arg, {
      role: 'indexDigit', panel: 'DetailIndex',
      setNo: 17, imgNo, x: 35 + i * 31, y: 4, w, h, align: 9, clip: FORM15_INDEX_CLIP,
    });
  }
}

/** Paint Form 15 3-digit total via slices of the `17:18` strip. */
function paintForm15TotalDigits(arg, value) {
  const entry = resolveImageEntry(arg?.assets, 17, 18);
  const cellW = entry && entry.w > 0 ? Math.max(1, Math.round(entry.w / 10)) : 15;
  const cellH = entry && entry.h > 0 ? entry.h : 24;
  const digits = String(Math.max(0, Math.trunc(value))).padStart(3, '0').slice(-3);
  for (let i = 0; i < digits.length; i += 1) {
    const digit = digits.charCodeAt(i) - 48;
    if (digit < 0 || digit > 9) continue;
    emitImageOp(arg, {
      role: 'totalDigit', panel: 'DetailTotal',
      setNo: 17, imgNo: 18, x: 146 + i * 15, y: 15, w: cellW, h: cellH,
      srcRect: [digit * cellW, 0, cellW, cellH], align: 0, clip: FORM15_TOTAL_CLIP,
    });
  }
}

/** Wire Form 15 (`1_14.bin`) stage-0/stage-1 draw hooks. */
function wireForm15Draws(form, getInfo, slot0, viewSize, paintBody) {
  form.setEventHandler(0, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 0) {
      const view = viewSize();
      emitSolidRectOp(arg, '#000000', view.width, view.height, 'backdrop', 'pnlBG');
    }
    return false;
  });
  form.setEventHandler(1, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) paintBody(arg, slot0());
    return false;
  });
  form.setEventHandler(3, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) {
      emitImageOp(arg, { role: 'bottomBar', panel: 'DetailBottom', setNo: 17, imgNo: 22, x: 0, y: 562, w: 128, h: 78, align: 0, clip: FORM15_BOTTOM_CLIP });
    }
    return false;
  });
  form.setEventHandler(8, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) paintForm15IndexDigits(arg, getInfo().itemIndex);
    return false;
  });
  form.setEventHandler(10, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) paintForm15TotalDigits(arg, getInfo().itemTotal);
    return false;
  });
  form.setEventHandler(11, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    const title = getInfo().title;
    if (arg?.stage === 1 && title !== '') {
      paintTextSpec(arg, {
        role: 'detailTitle', panel: 'DetailTitle', text: title,
        box: [460, 27, 500, 50], align: 'center', valign: 'middle', font: slot0(),
        fill: '#ffd200', outline: '#380801', clip: FORM15_TITLE_CLIP,
      });
    }
    return false;
  });
  form.setEventHandler(12, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    const category = getInfo().categoryLabel;
    if (arg?.stage === 1 && category !== '') {
      paintTextSpec(arg, {
        role: 'detailCategory', panel: 'DetailCategory', text: category,
        box: [860, 27, 150, 24], align: 'right', valign: 'middle', font: ROP5_FONT_SLOTS.slot1,
        fill: '#f0a647', outline: '#3c0e03', clip: FORM15_CAT_CLIP,
      });
    }
    return false;
  });
  for (const reg of [1, 3, 7, 9, 11, 12]) showDrawPanel(form.controlByReg(reg));
  setHidden(form.controlByReg(3)?.children?.[0] ?? null, true);
}

/** @param {any} ch @param {boolean} selected @returns {number} portrait set id. */
function charPortraitSet(ch, selected) {
  if (Number.isInteger(ch.imgSet)) return ch.imgSet;
  return selected ? 275 : 276;
}

/** Paint Form 56 left character cards (3 visible slots). */
function paintForm56Characters(arg, view) {
  const { characters, charStart, selectedCharIndex } = view;
  const font = ROP5_FONT_SLOTS.slot1;
  const clip = [...FORM56_CHAR_CLIP];
  for (let i = 0; i < 3; i += 1) {
    const ch = characters[charStart + i];
    if (!ch) continue;
    const absIdx = charStart + i;
    const slotY = 161 + i * 120;
    const selected = absIdx === selectedCharIndex;
    // A locked character is a silhouette (276) with its name masked; the
    // real name must never reach the canvas just because the sheet row
    // carries one.
    const locked = ch.unlocked === false || ch.locked === true;
    const imgSet = locked ? 276 : charPortraitSet(ch, selected);
    const imgNo = Number.isInteger(ch.imgNo) ? ch.imgNo : absIdx;
    emitImageOp(arg, {
      role: 'characterPortrait', panel: `CharSlot_${i}`,
      setNo: imgSet, imgNo, x: 212, y: slotY, w: 110, h: 130, align: 18, clip,
    });
    if (!locked && ch.unread === true) {
      emitImageOp(arg, {
        role: 'characterUnread', panel: `CharSlot_${i}`,
        setNo: 18, imgNo: 7, x: 252, y: slotY + 10, w: 70, h: 60, align: 18, clip,
      });
    }
    const name = locked ? '???' : textFromKeys(ch, ['name', 'title', 'label']);
    if (name !== '') {
      paintTextSpec(arg, {
        role: 'characterName', panel: `CharSlot_${i}`, text: name,
        box: [267, slotY + 103, 162, 24], align: 'center', valign: 'middle', font,
        fill: selected ? '#ffffff' : '#f1f403',
        outline: selected ? '#34a0ea' : '#5c5f0c', clip,
      });
    }
  }
}

/** Paint Form 56 2-card note view (`1128:0` backing, text, unread badge, ordinal number). */
function paintForm56Cards(arg, view, font) {
  const clip = [...FORM56_CARD_CLIP];
  for (let slot = 0; slot < 2; slot += 1) {
    const entry = view.cards[slot] ?? null;
    if (!entry) continue;
    const cardY = 134 + slot * 223;
    paintCflUiSprite(arg?.ctx, arg?.assets, 1128, 0, 0, [376, cardY], {
      form: arg?.form ?? null, clip, role: 'noteCard', panel: `NoteCard_${slot}`, traceSink: arg?.traceSink,
    });
    const text = entry.unlocked === false ? '??????' : (noteSecondary(entry) || notePrimary(entry));
    if (text !== '') {
      paintTextSpec(arg, {
        role: 'noteCardText', panel: `NoteCard_${slot}`, text,
        box: [402, cardY + 26, 497, 50], align: 'left', valign: 'top', font,
        fill: '#adab92', outline: '#3f401a', clip,
      });
    }
    if (entry.unlocked !== false && (entry.unread === true || entry.read === false)) {
      emitImageOp(arg, {
        role: 'noteCardUnread', panel: `NoteCard_${slot}`,
        setNo: 18, imgNo: 6, x: 384, y: cardY - 16, w: 88, h: 57, align: 18, clip,
      });
    }
    const indexVal = Number.isInteger(entry.indexValue) ? entry.indexValue : (slot + 1);
    const indexCount = Math.max(2, String(Math.max(0, Math.trunc(indexVal))).length);
    const indexX = centeredDigitX(842, 64, indexCount, SET18_DIGIT_ADVANCE);
    const indexY = cardY + 191 + Math.floor((40 - SET18_DIGIT_H) / 2);
    emitNumberOp(arg, {
      role: 'noteCardIndex', panel: `NoteCard_${slot}`,
      box: [842, cardY + 191, 64, 40], value: indexVal,
      setNo: 18, baseImg: 19, digits: 2, align: 2, leadingZero: true,
      x: indexX, y: indexY, cellW: SET18_DIGIT_W, cellH: SET18_DIGIT_H,
      advance: SET18_DIGIT_ADVANCE, clip,
    });
  }
}

/** Sync Form 56 mode (`1card` vs `2card`), character rail, and genuine appear legs. */
function hydrateForm56(form, view, playAppear = false) {
  for (const reg of FORM56_HIDDEN_REGS) setHidden(form.controlByReg(reg), true);
  setHidden(form.controlByReg(45), true);
  startAppearLeg(form, 2, 1, true);
  const isTwoCard = view.viewMode === '2card';
  setHidden(form.controlByReg(21), isTwoCard);
  setHidden(form.controlByReg(27), !isTwoCard);
  const showCharUp = view.charStart > 0;
  const showCharDown = view.charStart + 3 < view.characters.length;
  startAppearLeg(form, 11, 10, showCharUp);
  startAppearLeg(form, 16, 15, showCharDown);
  if (isTwoCard) {
    startAppearLeg(form, 36, 35, !playAppear && view.cardPage > 0);
    startAppearLeg(form, 41, 40, !playAppear && view.showCardDown);
  }
  showDrawPanel(form.controlByReg(68));
}

/** Wire Form 56 (`1_55.bin`) 1-card & 2-card draw hooks and appear->idle transitions. */
function wireForm56(form, getView, slot0, profileSpecs, playAppear) {
  wireAppearToIdleMap(form, FORM56_APPEAR_TO_IDLE, [1, 10, 15, 35, 40, 63, 66]);
  form.setEventHandler(2, CFL_UI_EVENT.SPRITE_END, () => {
    setHidden(form.controlByReg(2), true);
    // Opening from the tab rail starts the right-hand arrows when
    // the background reaches its end. A restored page has both tracks.
    if (playAppear && getView().viewMode === '2card') {
      startAppearLeg(form, 36, 35, getView().cardPage > 0);
      startAppearLeg(form, 41, 40, getView().showCardDown);
    }
    const bgIdle = form.controlByReg(1);
    syncSpriteParentClip(bgIdle);
    setHidden(bgIdle, false);
    if (typeof bgIdle?.startWithRepeatMode === 'function') {
      bgIdle.startWithRepeatMode(bgIdle.repeatMode ?? 0);
    }
    for (const reg of [63, 65, 66, 67]) setHidden(form.controlByReg(reg), true);
    const toggleAppear = form.controlByReg(64);
    syncSpriteParentClip(toggleAppear);
    setHidden(toggleAppear, false);
    if (typeof toggleAppear?.startWithRepeatMode === 'function') {
      toggleAppear.startWithRepeatMode(2);
    }
    return true;
  });
  form.setEventHandler(64, CFL_UI_EVENT.SPRITE_END, () => {
    setHidden(form.controlByReg(64), true);
    const targetReg = getView().viewMode === '2card' ? 63 : 66;
    const idleCtrl = form.controlByReg(targetReg);
    syncSpriteParentClip(idleCtrl);
    setHidden(idleCtrl, false);
    if (typeof idleCtrl?.startWithRepeatMode === 'function') {
      idleCtrl.startWithRepeatMode(idleCtrl.repeatMode ?? 0);
    }
    return true;
  });
  form.setEventHandler(4, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) paintForm56Characters(arg, getView());
    return false;
  });
  form.setEventHandler(20, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    const view = getView();
    if (arg?.stage === 1 && view.characters.length > 0) {
      emitCollectionPips(arg, {
        role: 'characterPip', panel: 'CharPips',
        x: 188, clip: FORM56_CHAR_PIPS_CLIP,
        count: Math.max(1, view.characters.length - 2), active: Math.floor(view.charStart / 3),
      });
    }
    return false;
  });
  form.setEventHandler(22, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    const view = getView();
    if (arg?.stage === 1 && view.hasBust) {
      paintCflUiSprite(arg?.ctx, arg?.assets, 264 + view.charIdx, 0, 0, [560, 0], {
        form: arg?.form ?? null, clip: [560, 0, 400, 640], role: 'bustBg', panel: 'BustBG', traceSink: arg?.traceSink,
      });
    }
    return false;
  });
  form.setEventHandler(23, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    const view = getView();
    if (arg?.stage === 1 && view.hasBust) {
      paintCflUiSprite(arg?.ctx, arg?.assets, 264 + view.charIdx, 3, 0, [835, 171], {
        form: arg?.form ?? null, clip: [835, 171, 125, 298], role: 'bustName', panel: 'BustName', traceSink: arg?.traceSink,
      });
    }
    return false;
  });
  form.setEventHandler(25, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) profileSpecs('label').forEach((spec) => paintTextSpec(arg, spec));
    return false;
  });
  form.setEventHandler(26, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) profileSpecs('value').forEach((spec) => paintTextSpec(arg, spec));
    return false;
  });
  form.setEventHandler(28, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    const view = getView();
    if (arg?.stage === 1 && view.cardPipCount > 0) {
      emitCollectionPips(arg, {
        role: 'cardPip', panel: 'CardPips',
        x: 340, clip: FORM56_CARD_PIPS_CLIP,
        count: view.cardPipCount, active: view.cardPage,
      });
    }
    return false;
  });
  form.setEventHandler(34, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) paintForm56Cards(arg, getView(), slot0());
    return false;
  });
  form.setEventHandler(69, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) {
      paintCollectionCounter(arg, {
        role: 'notesUnlocked', panel: 'NotesCounter', box: [800, 616, 34, 22],
        value: getView().notesUnlocked, clip: FORM56_COUNTER_LEFT_CLIP,
      });
    }
    return false;
  });
  form.setEventHandler(70, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) {
      paintCollectionCounter(arg, {
        role: 'notesTotal', panel: 'NotesCounter', box: [894, 616, 34, 22],
        value: getView().notesTotal, clip: FORM56_COUNTER_RIGHT_CLIP,
      });
    }
    return false;
  });
}

/** Resolve Form 57 folder icon image index for one slot. */
function form57FolderIconImg(activeCat, index, selected) {
  const offset = selected ? 1 : 0;
  if (activeCat === 1 && index === 0) return 40 + offset;
  if (activeCat === 1) return (index - 1) * 2 + offset;
  return index * 2 + offset;
}

/** Paint Form 57 left folder strip (up to 3 visible folders). */
function paintForm57Folders(arg, view) {
  const clip = [...FORM57_FOLDER_CLIP];
  const font = ROP5_FONT_SLOTS.slot1;
  const visible = view.folders.slice(view.folderStart, view.folderStart + 3);
  visible.forEach((folder, i) => {
    const slotY = 178 + i * 119;
    const selected = i === view.folderIndex;
    const iconImg = Number.isInteger(folder.iconImg)
      ? folder.iconImg
      : form57FolderIconImg(view.activeCat, i, selected);
    emitImageOp(arg, {
      role: 'folderIcon', panel: `Folder_${i}`, setNo: 21, imgNo: iconImg,
      x: 216, y: slotY, w: 102, h: 98, align: 18, clip,
    });
    if (folder.unread === true) {
      emitImageOp(arg, {
        role: 'folderUnread', panel: `Folder_${i}`, setNo: 18, imgNo: 14,
        x: 238, y: slotY + 3, w: 58, h: 41, align: 18, clip,
      });
    }
    const label = folder.locked === true ? '??????' : (textFromKeys(folder, ['title', 'name', 'label']) || '??????');
    paintTextSpec(arg, {
      role: 'folderTitle', panel: `Folder_${i}`, text: label,
      box: [267, slotY + 92, 162, 24], align: 'center', valign: 'middle', font,
      fill: selected ? '#ffe700' : '#b2b810',
      outline: selected ? '#b97000' : '#321e00', clip,
    });
    const countY = slotY + 104;
    const unlockedVal = normalizeCount(folder.unlocked ?? 0);
    const totalVal = normalizeCount(folder.total ?? 0);
    const unlockedCount = Math.max(2, String(unlockedVal).length);
    const unlockedX = 240 + 22 - SET18_FOLDER_DIGIT_W - (unlockedCount - 1) * SET18_FOLDER_DIGIT_ADVANCE;
    emitNumberOp(arg, {
      role: 'folderUnlocked', panel: `Folder_${i}`, box: [240, countY, 22, 15],
      value: unlockedVal, setNo: 18, baseImg: 15, digits: 2, align: 4, leadingZero: true,
      x: unlockedX, y: countY, cellW: SET18_FOLDER_DIGIT_W, cellH: SET18_FOLDER_DIGIT_H,
      advance: SET18_FOLDER_DIGIT_ADVANCE, clip,
    });
    emitNumberOp(arg, {
      role: 'folderTotal', panel: `Folder_${i}`, box: [273, countY, 22, 15],
      value: totalVal, setNo: 18, baseImg: 15, digits: 2, align: 1, leadingZero: true,
      x: 273, y: countY, cellW: SET18_FOLDER_DIGIT_W, cellH: SET18_FOLDER_DIGIT_H,
      advance: SET18_FOLDER_DIGIT_ADVANCE, clip,
    });
    emitImageOp(arg, {
      role: 'folderSlash', panel: `Folder_${i}`, setNo: 18, imgNo: 16,
      x: 262, y: countY, w: 11, h: 15, align: 18, clip,
    });
  });
}

/** Paint Form 57 right 5-row list (`18:19/21` row number, `18:13/1` icon, slot-0 title). */
function paintForm57Rows(arg, view, font) {
  const clip = [...FORM57_ROW_CLIP];
  for (let i = 0; i < 5; i += 1) {
    const absIdx = view.listStart + i;
    const item = view.rows[absIdx] ?? null;
    if (!item) continue;
    const rowY = 180 + i * 72;
    const unlocked = item.unlocked !== false && item.locked !== true;
    const rowCount = Math.max(2, String(absIdx + 1).length);
    const rowX = centeredDigitX(415, 40, rowCount, SET18_DIGIT_ADVANCE);
    const rowNumY = rowY + Math.floor((70 - SET18_DIGIT_H) / 2);
    emitNumberOp(arg, {
      role: 'rowNumber', panel: 'ListItemNum', box: [415, rowY, 40, 70],
      value: absIdx + 1, setNo: 18, baseImg: unlocked ? 19 : 21, digits: 2, align: 2, leadingZero: true,
      x: rowX, y: rowNumY, cellW: SET18_DIGIT_W, cellH: SET18_DIGIT_H,
      advance: SET18_DIGIT_ADVANCE, clip,
    });
    emitImageOp(arg, {
      role: 'rowIcon', panel: 'ListItemIcon', setNo: 18, imgNo: unlocked ? 13 : 1,
      x: 455, y: rowY + 6, w: 55, h: 59, align: 18, clip,
    });
    paintTextSpec(arg, {
      role: 'itemTitle', panel: 'ListItemText', text: unlocked ? notePrimary(item) : '??????',
      box: [510, rowY + 35, 420, 50], align: 'left', valign: 'middle', font,
      fill: unlocked ? '#c78716' : '#828282',
      outline: unlocked ? '#361c0b' : '#000000', clip,
    });
  }
}

/** Hydrate Form 57 (`1_56.bin`) rest sprites and arrow appear legs. */
function hydrateForm57(form, view) {
  for (const reg of [0, 25]) {
    syncSpriteParentClip(form.controlByReg(reg));
    setHidden(form.controlByReg(reg), false);
  }
  for (const reg of FORM57_HIDDEN_REGS) setHidden(form.controlByReg(reg), true);
  startAppearLeg(form, 16, 15, view.folderStart > 0);
  startAppearLeg(form, 21, 20, view.showFolderDown);
  startAppearLeg(form, 40, 39, view.listPage > 0);
  startAppearLeg(form, 45, 44, view.showListDown);
  showDrawPanel(form.controlByReg(11));
  showDrawPanel(form.controlByReg(49));
  showDrawPanel(form.controlByReg(59));
}

/** Wire Form 57 (`1_56.bin`) draw hooks and appear->idle transitions. */
function wireForm57(form, getView, slot0) {
  wireAppearToIdleMap(form, FORM57_APPEAR_TO_IDLE, [0, 15, 20, 25, 39, 44]);
  form.setEventHandler(7, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    const view = getView();
    if (arg?.stage === 1 && view.totalFolders > 0) {
      emitCollectionPips(arg, {
        role: 'folderPip', panel: 'FolderPips',
        x: 165, clip: FORM57_FOLDER_PIPS_CLIP,
        count: Math.max(1, view.totalFolders - 2), active: Math.floor(view.folderStart / 3),
      });
    }
    return false;
  });
  form.setEventHandler(11, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) paintForm57Folders(arg, getView());
    return false;
  });
  form.setEventHandler(49, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) paintForm57Rows(arg, getView(), slot0());
    return false;
  });
  form.setEventHandler(58, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    const view = getView();
    if (arg?.stage === 1 && view.listPipTotal > 0) {
      emitCollectionPips(arg, {
        role: 'listPip', panel: 'ListPips',
        x: 390, clip: FORM57_LIST_PIPS_CLIP,
        count: Math.max(1, view.listPipTotal - 4), active: view.listStart,
      });
    }
    return false;
  });
  form.setEventHandler(60, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) {
      paintCollectionCounter(arg, {
        role: 'listUnlocked', panel: 'ListCounter', box: [860, 616, 44, 22],
        value: getView().listUnlocked, clip: FORM57_COUNTER_LEFT_CLIP,
      });
    }
    return false;
  });
  form.setEventHandler(61, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) {
      paintCollectionCounter(arg, {
        role: 'listTotal', panel: 'ListCounter', box: [974, 616, 44, 22],
        value: getView().listTotal, clip: FORM57_COUNTER_RIGHT_CLIP,
      });
    }
    return false;
  });
}

/** @param {any} o @param {string} key @param {number | null} fallback @returns {number | null} */
function optIntOrNull(o, key, fallback) {
  if (!(key in o)) return fallback;
  return Number.isInteger(o[key]) ? o[key] : null;
}

/** @param {any} o @param {string} key @param {number | null} fallback @returns {number | null} */
function optPosIntOrNull(o, key, fallback) {
  if (!(key in o)) return fallback;
  return Number.isInteger(o[key]) && o[key] > 0 ? o[key] : null;
}

/** @param {any} o @param {string} key @param {number | null} fallback @returns {number | null} */
function optCoordOrNull(o, key, fallback) {
  if (!(key in o)) return fallback;
  return Number.isFinite(o[key]) ? Math.trunc(o[key]) : null;
}

/** @param {any} o @param {string} key @param {string} fallback @returns {string} */
function optStr(o, key, fallback) {
  return key in o ? String(o[key] ?? '') : fallback;
}

/** Normalize Form 15 detail-popup options. */
function normalizeForm15State(o, prev = null) {
  const base = prev ?? {
    title: '', categoryLabel: '', bodyText: '', bodyLine: 0, itemIndex: 0, itemTotal: 0,
    imageSetNo: null, imageNo: 0, imageX: null, imageY: null, imageW: null, imageH: null,
  };
  const bodyFallback = 'body' in o ? String(o.body ?? '') : base.bodyText;
  return {
    title: optStr(o, 'title', base.title),
    categoryLabel: optStr(o, 'categoryLabel', base.categoryLabel),
    bodyText: optStr(o, 'bodyText', bodyFallback),
    bodyLine: 'bodyLine' in o ? normalizeCount(o.bodyLine) : base.bodyLine,
    itemIndex: 'itemIndex' in o ? normalizeCount(o.itemIndex) : base.itemIndex,
    itemTotal: 'itemTotal' in o ? normalizeCount(o.itemTotal) : base.itemTotal,
    imageSetNo: optIntOrNull(o, 'imageSetNo', base.imageSetNo),
    imageNo: 'imageNo' in o ? normalizeCount(o.imageNo) : base.imageNo,
    imageX: optCoordOrNull(o, 'imageX', base.imageX),
    imageY: optCoordOrNull(o, 'imageY', base.imageY),
    imageW: optPosIntOrNull(o, 'imageW', base.imageW),
    imageH: optPosIntOrNull(o, 'imageH', base.imageH),
  };
}

/** Resolve live Form 56 view state for both 1-card profile and 2-card notes modes. */
function buildForm56View(s) {
  const viewMode = s.viewMode === '2card' ? '2card' : '1card';
  const charStart = normalizeCount(s.charStart);
  const selectedCharIndex = normalizeCount(s.selectedCharIndex);
  const ch = s.characters[selectedCharIndex] ?? null;
  const charIdx = Number.isInteger(ch?.charImgIdx) ? ch.charImgIdx : selectedCharIndex;
  const cardPage = normalizeCount(s.cardPage);
  const startCard = cardPage * 2;
  const cards = s.cards.length > 0
    ? s.cards.slice(startCard, startCard + 2)
    : [];
  const notesUnlocked = s.hasExplicitNotesUnlocked
    ? s.notesUnlocked
    : s.notes.filter((n) => n && typeof n === 'object' && n.unlocked !== false).length;
  const notesTotal = s.hasExplicitNotesTotal ? s.notesTotal : s.notes.length;
  const cardPipCount = s.hasExplicitNotesUnlocked
    ? Math.max(1, notesUnlocked - 1)
    : Math.max(1, Math.ceil(s.cards.length / 2));
  const showCardDown = s.showCardDown !== null
    ? s.showCardDown
    : (startCard + 2 < Math.max(s.cards.length, notesUnlocked));
  return {
    viewMode,
    characters: s.characters,
    charStart,
    selectedCharIndex,
    charIdx,
    // The bust sprite also contains the character's name.
    hasBust: ch ? ch.unlocked !== false && ch.locked !== true : !s.characters.length && s.hasExplicitCharIdx,
    cardPage,
    cards,
    cardPipCount: viewMode === '2card' && (s.cards.length > 0 || s.hasExplicitNotesUnlocked) ? cardPipCount : 0,
    showCardDown,
    notesUnlocked,
    notesTotal,
  };
}

/** Resolve live Form 57 view state (folders, rows, pips, counters). */
function buildForm57View(s) {
  const folderStart = normalizeCount(s.folderStart);
  const folderIndex = normalizeCount(s.folderIndex);
  const totalFolders = s.hasExplicitTotalFolders ? s.totalFolders : s.folders.length;
  const activeFolder = s.folders[folderStart + folderIndex] ?? s.folders[0] ?? null;
  const rows = s.rows.length > 0 ? s.rows : s.notes;
  const listPage = normalizeCount(s.listPage);
  const listStart = listPage * 5;
  const listUnlocked = s.hasExplicitListUnlocked
    ? s.listUnlocked
    : rows.filter((r) => r && typeof r === 'object' && r.unlocked !== false).length;
  const listTotal = s.hasExplicitListTotal ? s.listTotal : rows.length;
  const listPipTotal = activeFolder && Number.isInteger(activeFolder.total) && activeFolder.total > 0
    ? activeFolder.total
    : listTotal;
  const showFolderDown = s.showFolderDown !== null
    ? s.showFolderDown
    : (folderStart + 3 < totalFolders || totalFolders > 0);
  const showListDown = s.showListDown !== null
    ? s.showListDown
    : (listStart + 5 < Math.max(rows.length, listPipTotal));
  return {
    activeCat: s.activeTab ?? 1,
    folders: s.folders,
    folderStart,
    folderIndex,
    totalFolders,
    rows,
    listPage,
    listStart,
    listUnlocked,
    listTotal,
    listPipTotal,
    showFolderDown,
    showListDown,
  };
}

/** Apply a `setState` patch to Form 56 sub-state and re-hydrate visibility. */
function applyForm56Patch(p, sub, form, syncSubMirror) {
  if ('viewMode' in p) sub.viewMode = p.viewMode === '2card' ? '2card' : '1card';
  if ('characters' in p) sub.characters = cloneNotes(p.characters);
  if ('charStart' in p) sub.charStart = normalizeCount(p.charStart);
  if ('selectedCharIndex' in p) sub.selectedCharIndex = normalizeCount(p.selectedCharIndex);
  if ('charIndex' in p) {
    sub.selectedCharIndex = normalizeCount(p.charIndex);
    sub.hasExplicitCharIdx = Number.isInteger(p.charIndex);
  }
  if ('cards' in p) sub.cards = cloneNotes(p.cards);
  if ('cardPage' in p) sub.cardPage = normalizeCount(p.cardPage);
  if ('notesUnlocked' in p) {
    sub.hasExplicitNotesUnlocked = true;
    sub.notesUnlocked = normalizeCount(p.notesUnlocked);
  }
  if ('notesTotal' in p) {
    sub.hasExplicitNotesTotal = true;
    sub.notesTotal = normalizeCount(p.notesTotal);
  }
  if ('showCardDown' in p) sub.showCardDown = typeof p.showCardDown === 'boolean' ? p.showCardDown : null;
  syncSubMirror();
  hydrateForm56(form, buildForm56View(sub));
}

/** Apply a `setState` patch to Form 57 sub-state and re-hydrate visibility. */
function applyForm57Patch(p, sub, form, syncSubMirror) {
  if ('folders' in p) sub.folders = cloneNotes(p.folders);
  if ('totalFolders' in p) {
    sub.hasExplicitTotalFolders = true;
    sub.totalFolders = normalizeCount(p.totalFolders);
  }
  if ('folderStart' in p) sub.folderStart = normalizeCount(p.folderStart);
  if ('folderIndex' in p) sub.folderIndex = normalizeCount(p.folderIndex);
  if ('rows' in p) sub.rows = cloneNotes(p.rows);
  if ('listPage' in p) sub.listPage = normalizeCount(p.listPage);
  if ('listUnlocked' in p) {
    sub.hasExplicitListUnlocked = true;
    sub.listUnlocked = normalizeCount(p.listUnlocked);
  }
  if ('listTotal' in p) {
    sub.hasExplicitListTotal = true;
    sub.listTotal = normalizeCount(p.listTotal);
  }
  if ('showFolderDown' in p) sub.showFolderDown = typeof p.showFolderDown === 'boolean' ? p.showFolderDown : null;
  if ('showListDown' in p) sub.showListDown = typeof p.showListDown === 'boolean' ? p.showListDown : null;
  syncSubMirror();
  hydrateForm57(form, buildForm57View(sub));
}

/** Initialize mutable Form 56 sub-state fields. */
function initForm56SubState(o) {
  return {
    viewMode: o.viewMode === '2card' ? '2card' : '1card',
    characters: cloneNotes(o.characters ?? []),
    charStart: normalizeCount(o.charStart ?? 0),
    selectedCharIndex: normalizeCount(o.selectedCharIndex ?? o.charIndex ?? 0),
    hasExplicitCharIdx: Number.isInteger(o.charIndex),
    cards: cloneNotes(o.cards ?? []),
    cardPage: normalizeCount(o.cardPage ?? 0),
    hasExplicitNotesUnlocked: 'notesUnlocked' in o,
    notesUnlocked: normalizeCount(o.notesUnlocked ?? 0),
    hasExplicitNotesTotal: 'notesTotal' in o,
    notesTotal: normalizeCount(o.notesTotal ?? 0),
    showCardDown: typeof o.showCardDown === 'boolean' ? o.showCardDown : null,
  };
}

/** Initialize mutable Form 57 sub-state fields. */
function initForm57SubState(o) {
  return {
    folders: cloneNotes(o.folders ?? []),
    hasExplicitTotalFolders: 'totalFolders' in o,
    totalFolders: normalizeCount(o.totalFolders ?? 0),
    folderStart: normalizeCount(o.folderStart ?? 0),
    folderIndex: normalizeCount(o.folderIndex ?? 0),
    rows: cloneNotes(o.rows ?? []),
    listPage: normalizeCount(o.listPage ?? 0),
    hasExplicitListUnlocked: 'listUnlocked' in o,
    listUnlocked: normalizeCount(o.listUnlocked ?? 0),
    hasExplicitListTotal: 'listTotal' in o,
    listTotal: normalizeCount(o.listTotal ?? 0),
    showFolderDown: typeof o.showFolderDown === 'boolean' ? o.showFolderDown : null,
    showListDown: typeof o.showListDown === 'boolean' ? o.showListDown : null,
  };
}

/** Initialize mutable Collection sub-form state (Forms 56/57). */
function initCollectionSubState(o, notes, activeTab) {
  return {
    ...initForm56SubState(o),
    ...initForm57SubState(o),
    notes,
    activeTab,
  };
}

/** Wire Collection tab, cancel, scroll, and fallback `SPRITE_END` handlers. */
function wireCollectionInputs(form, formId, o, actions) {
  const wireKeypress = (/** @type {number} */ reg, /** @type {() => void} */ action) => {
    form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
      if (!isReleaseIn(arg)) return false;
      action();
      return true;
    });
  };
  if (formId === 15) {
    for (const [reg, dir] of [[25, -1], [26, 1]]) {
      setHidden(form.controlByReg(reg), false);
      wireKeypress(reg, () => o.onPage?.({ dir, regIndex: reg }));
    }
    setHidden(form.controlByReg(27), false);
    wireKeypress(27, () => o.onClose?.({ reason: 'cancel', regIndex: 27 }));
    return;
  }
  if (formId === 58) {
    setHidden(form.controlByReg(49), false);
    for (const reg of [CANCEL_REG, ...Object.keys(TAB_BY_REG).map(Number)]) {
      setHidden(form.controlByReg(reg), false);
    }
  }
  for (const [regText, info] of Object.entries(TAB_BY_REG)) {
    const reg = Number(regText);
    wireKeypress(reg, () => {
      if (typeof o.onSelectTab === 'function') {
        o.onSelectTab({ ...info, regIndex: reg, button: info.panel, formId });
      }
    });
  }
  wireKeypress(CANCEL_REG, () => {
    if (formId === 56) actions.leave();
    else if (typeof o.onClose === 'function') o.onClose({ reason: 'cancel' });
  });
  if (formId === 56) wireKeypress(PROFILE_TOGGLE_REG, () => actions.leave());
  for (const [regText, info] of Object.entries(SCROLL_BY_REG)) {
    const reg = Number(regText);
    if (reg === PROFILE_TOGGLE_REG && formId === 56) continue;
    wireKeypress(reg, () => actions.scroll(info.dir));
  }
  const regs = Array.isArray(form.regOrder) ? form.regOrder : [];
  regs.forEach((/** @type {any} */ _ctrl, index) => {
    form.setEventHandler(index, CFL_UI_EVENT.SPRITE_END, () => {
      if (typeof o.onClose === 'function') o.onClose({ reason: 'sprite-end' });
      return false;
    });
  });
}

/** Wire Form 55 (`1_54.bin`) rest sprites and completion text hooks. */
function wireForm55(form, getSpecs, playAppear, onReady) {
  hydrateForm55Rest(form);
  if (playAppear) {
    startAppearLeg(form, 1, 0);
    form.setEventHandler(1, CFL_UI_EVENT.SPRITE_END, () => {
      setHidden(form.controlByReg(1), true);
      setHidden(form.controlByReg(0), false);
      onReady?.();
      return true;
    });
  }
  form.setEventHandler(TITLE_PANEL_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) paintTextSpec(arg, getSpecs().title);
    return false;
  });
  form.setEventHandler(PCT_PANEL_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) paintTextSpec(arg, getSpecs().pct);
    return false;
  });
  form.setEventHandler(EMPTY_GOAL_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    const specs = getSpecs();
    if (arg?.stage === 1 && !specs.hasTargetGoal) paintTextSpec(arg, specs.emptyGoal);
    return false;
  });
  showDrawPanel(form.controlByReg(TITLE_PANEL_REG));
  showDrawPanel(form.controlByReg(PCT_PANEL_REG));
  showDrawPanel(form.controlByReg(EMPTY_GOAL_REG));
}

/**
 * Create a Collection hub adapter (Forms 12, 15, 55-58) over a fresh cfl-ui form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_11.bin`, `1_14.bin`, `1_54.bin`-`1_57.bin`
 * @param {{ surface?: any, formId?: number, unlocked?: number, total?: number, notes?: any[], scrollIndex?: number, hasTargetGoal?: boolean, targetGoals?: any[], tabCounts?: number[] | Record<string | number, number>, activeTab?: number | string | null, viewMode?: '1card' | '2card', characters?: any[], charStart?: number, selectedCharIndex?: number, charIndex?: number, cards?: any[], cardPage?: number, notesUnlocked?: number, notesTotal?: number, showCardDown?: boolean, folders?: any[], totalFolders?: number, folderStart?: number, folderIndex?: number, rows?: any[], listPage?: number, listUnlocked?: number, listTotal?: number, showFolderDown?: boolean, showListDown?: boolean, title?: string, categoryLabel?: string, bodyText?: string, body?: string, itemIndex?: number, itemTotal?: number, imageSetNo?: number | null, imageNo?: number, imageX?: number | null, imageY?: number | null, imageW?: number | null, imageH?: number | null, overlay?: boolean, playAppear?: boolean, onReady?: (() => void) | null, onPage?: ((arg: any) => void) | null, onSelectTab?: ((arg: any) => void) | null, onMarkRead?: ((ids: any[]) => void) | null, onClose?: ((arg: any) => void) | null }} [opts]
 * @returns {{ form: any, formId: number, getState: () => any, setState: (patch: any) => void, slidePage: (dir: number, page: any) => void, leave: () => any[] }}
 */
export function createCflUiCollectionForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const formId = effectiveFormId(parsedForm, o.formId, 55);
  const form = createCflUiForm(parsedForm, { surface: o.surface, formId });
  let unlocked = normalizeCount(o.unlocked ?? 0);
  let total = normalizeCount(o.total ?? 544);
  let notes = cloneNotes(o.notes ?? []);
  let scrollIndex = normalizeCount(o.scrollIndex ?? 0);
  let hasTargetGoal = normalizeHasTargetGoal(o, false);
  let tabCounts = normalizeTabCounts(o.tabCounts);
  let activeTab = normalizeActiveTab(o.activeTab);
  let form15 = normalizeForm15State(o);
  // CommonInfo advances a fifth of the body width on each presentation,
  // leaving the title on the outgoing page until it is completely offscreen.
  let nextPage = null;
  let direction = 0;
  let offsetX = 0;
  const slidePage = (dir, page) => {
    if (formId !== 15 || !page || !dir) return;
    nextPage = normalizeForm15State(page);
    direction = Math.sign(dir);
  };
  const sub = initCollectionSubState(o, notes, activeTab);
  const syncSubMirror = () => { sub.notes = notes; sub.activeTab = activeTab; };

  const viewSize = () => {
    const surf = form.surface ?? { width: 960, height: 640 };
    return {
      width: Number.isFinite(surf.width) && surf.width > 0 ? surf.width : 960,
      height: Number.isFinite(surf.height) && surf.height > 0 ? surf.height : 640,
    };
  };
  const slot0 = () => {
    const view = viewSize();
    return rop5FontSlot(0, isRoP5SmallUi(view.width, view.height));
  };
  const leave = () => {
    const markedIds = [];
    const cards = sub.viewMode === '2card' && sub.cards?.length ? sub.cards : notes;
    const first = cards === notes ? scrollIndex : sub.cardPage * 2;
    cards.slice(first, first + 2).forEach((note, offset) => {
      if (!note || typeof note !== 'object') return;
      if (note.unlocked !== true || note.read === true) return;
      note.read = true;
      if ('unread' in note) note.unread = false;
      markedIds.push(noteId(note, first + offset));
    });
    if (markedIds.length > 0 && typeof o.onMarkRead === 'function') o.onMarkRead([...markedIds]);
    if (typeof o.onClose === 'function') o.onClose({ reason: 'leave', markedRead: [...markedIds] });
    return [...markedIds];
  };
  const profileSpecs = (/** @type {'label' | 'value'} */ side) => {
    const font = slot0();
    const specs = [];
    notes.slice(scrollIndex, scrollIndex + 7).forEach((note, row) => {
      const y = 203 + row * 45;
      // A locked note's label/value must not paint (mirrors the locked
      // card masking in 2-card mode); unflagged notes stay visible.
      const lockedNote = Boolean(note && typeof note === 'object' && note.unlocked === false);
      if (side === 'label') {
        const primary = lockedNote ? '??????' : notePrimary(note);
        if (primary !== '') {
          specs.push({
            role: 'profileLabel', panel: 'ProfileLeftText', text: primary,
            box: [556, y, 172, 50], align: 'right', valign: 'top', font,
            fill: PROFILE_FILL, outline: PROFILE_OUTLINE,
          });
        }
        return;
      }
      const secondary = lockedNote ? '??????' : noteSecondary(note);
      if (secondary !== '') {
        specs.push({
          role: 'profileValue', panel: 'ProfileRightText', text: secondary,
          box: [587, y, 283, 50], align: 'left', valign: 'top', font,
          fill: PROFILE_FILL, outline: PROFILE_OUTLINE,
        });
      }
    });
    return specs;
  };
  const getForm55Specs = () => ({
    hasTargetGoal,
    title: {
      role: 'totalTitle', panel: 'TotalCollectionText', text: '총 컬렉션 달성도',
      box: [769, 162, 336, 50], align: 'right', valign: 'top', font: slot0(),
      fill: TITLE_FILL, outline: TITLE_OUTLINE,
    },
    pct: {
      role: 'totalPercent', panel: 'TotalCollectionPercent',
      text: `${percentOf(unlocked, total)}% (${unlocked}/${total})`,
      box: [952, 192, 176, 24], align: 'right', valign: 'middle', font: ROP5_FONT_SLOTS.slot1,
      fill: PCT_FILL, outline: PCT_OUTLINE,
    },
    emptyGoal: {
      role: 'emptyGoalStatus', panel: 'TargetGoalEmptyText', text: EMPTY_GOAL_TEXT,
      box: [646, 468, 607, 24], align: 'center', valign: 'middle', font: ROP5_FONT_SLOTS.slot1,
      fill: EMPTY_GOAL_FILL, outline: EMPTY_GOAL_OUTLINE,
    },
  });

  wireCollectionInputs(form, formId, o, {
    leave,
    scroll: (/** @type {number} */ dir) => {
      const maxIndex = Math.max(0, notes.length - 1);
      scrollIndex = Math.max(0, Math.min(maxIndex, scrollIndex - dir));
    },
  });
  if (formId === 12) wireForm12(form, o.overlay);
  if (formId === 15) {
    hydrateForm15(form);
    const width = FORM15_PANEL_CLIP[2];
    const baseTick = form.processTick;
    form.presentationTick = () => {
      if (!nextPage) return false;
      offsetX -= direction * Math.trunc(width / 5);
      if (Math.abs(offsetX) >= width) {
        form15 = nextPage;
        nextPage = null;
        offsetX = 0;
      }
      return true;
    };
    form.processTick = (lookup, present = true) => {
      const changed = baseTick(lookup);
      return (present && form.presentationTick()) || changed;
    };
    const header = () => nextPage ? { ...form15, itemIndex: nextPage.itemIndex } : form15;
    wireForm15Draws(form, header, slot0, viewSize, (arg, font) => {
      if (!nextPage) return paintForm15Body(arg, form15, font);
      const ctx = arg.ctx;
      ctx.save();
      try {
        ctx.beginPath();
        ctx.rect(...FORM15_PANEL_CLIP);
        ctx.clip();
        paintForm15Body(arg, form15, font, offsetX);
        paintForm15Body(arg, nextPage, font, offsetX + direction * width);
      } finally {
        ctx.restore();
      }
    });
  }
  if (formId === 55) wireForm55(form, getForm55Specs, o.playAppear, o.onReady);
  if (formId === 56) {
    const getView56 = () => { syncSubMirror(); return buildForm56View(sub); };
    hydrateForm56(form, getView56(), o.playAppear);
    wireForm56(form, getView56, slot0, profileSpecs, o.playAppear);
  }
  if (formId === 57) {
    const getView57 = () => { syncSubMirror(); return buildForm57View(sub); };
    hydrateForm57(form, getView57());
    wireForm57(form, getView57, slot0);
  }
  if (formId === 58) {
    hydrateForm58Rest(form, tabCounts, activeTab);
    wireForm58Handlers(form, () => tabCounts, () => activeTab);
    if (o.overlay) {
      setHidden(form.controlByReg(75), false);
      form.setEventHandler(75, CFL_UI_EVENT.DRAW, (arg) => {
        const { width, height } = viewSize();
        if (arg?.stage === 1) emitSolidRectOp(arg, '#000000', width, height, 'overlay', 'Modal');
        return false;
      });
    }
  }
  return {
    form,
    formId,
    slidePage,
    getState: () => ({ formId, unlocked, total, notes: cloneNotes(notes), scrollIndex }),
    setState(patch) {
      const p = patch && typeof patch === 'object' ? patch : {};
      if ('unlocked' in p) unlocked = normalizeCount(p.unlocked);
      if ('total' in p) total = normalizeCount(p.total);
      if ('notes' in p) notes = cloneNotes(p.notes);
      if ('scrollIndex' in p) scrollIndex = normalizeCount(p.scrollIndex);
      if ('hasTargetGoal' in p || 'targetGoals' in p) {
        hasTargetGoal = normalizeHasTargetGoal(p, hasTargetGoal);
      }
      if ('tabCounts' in p) tabCounts = normalizeTabCounts(p.tabCounts);
      if ('activeTab' in p) activeTab = normalizeActiveTab(p.activeTab);
      if (formId === 15) form15 = normalizeForm15State(p, form15);
      if (formId === 56) applyForm56Patch(p, sub, form, syncSubMirror);
      if (formId === 57) applyForm57Patch(p, sub, form, syncSubMirror);
      if (formId === 58 && ('tabCounts' in p || 'activeTab' in p)) {
        hydrateForm58Rest(form, tabCounts, activeTab);
      }
    },
    leave,
  };
}
