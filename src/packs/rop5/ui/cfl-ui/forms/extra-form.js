// @ts-check
/** RoP5 `cfl-ui` hub adapter: Extra forms 48-52 (`1_47.bin`-`1_51.bin`).
 *
 * A fresh `createCflUiForm` per call (non-singleton). Wiring regs are the
 * decoded Extra rows in `ui/screens.js` (`EXTRA_ENDING_WIRING`,
 * `EXTRA_ACHIEVEMENT_WIRING`, `EXTRA_ARTWORK_WIRING`,
 * `EXTRA_SOUND_WIRING`) plus the Form 48 hub touch panels
 * (`ROP5_EXTRA_HUB_BUTTONS`, regs 74-77, close reg 73). Draw is pure:
 * the stage-0 `#00436f` scrim (alpha byte 128), Form 48 `SET_32` unread
 * badge numerals (regs 22-24/29-31/36-38/43-45), Form 48 `SET_507`
 * medallion counters (regs 58-61), and the stage-1 footer
 * (Form 48, `extra_main_48` fixture, on its native panel reg 71) or
 * list/detail item texts (Forms 49-52, slot 0 via `rop5FontSlot`, 38px
 * on 960x640) are painted once and emitted as canonical
 * `rop5-draw-trace-v1` ops without touching animation state.
 * @module ui/rop5/cfl-ui/forms/extra-form
 */

import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from '../control.js';
import { createCflUiForm } from '../form.js';
import { withCflUiCanvasClip } from '../draw-container.js';
import { centeredDigitX } from '../bitmap-numbers.js';
import { scrollPipY } from '../scroll-pips.js';
import {
  cflUiAlphaByte,
  cflUiAnchoredBox,
  cflUiBlendMode,
  cflUiClipRect,
  cflUiIntersectClip,
} from '../index.js';
import { ROP5_ID_HIDDEN, ROP5_ID_SELF_HIT } from '../../forms.js';
import { isRoP5SmallUi } from '../../dialogue.js';
import {
  ROP5_FONT_SLOTS,
  paintRop5TextBlock,
  rop5FontSlot,
  wrapRop5TextLines,
} from '../../../render/typography.js';

const BACKDROP_REG = 1;
const FOOTER_PANEL_REG = 71;
const HUB_CLOSE_REG = 73;
const REPLAY_REG = 26;
const PLAY_REG = 88;
const KAKAO_REG = 89;
const BACKDROP_COLOR = '#00436f';
const BACKDROP_ALPHA_BYTE = 128;
const FOOTER_CLIP = Object.freeze([354, 587, 341, 32]);
const ROW_CLIP_EARLY = Object.freeze([485, 123, 475, 360]);
const ROW_CLIP_LATE = Object.freeze([415, 123, 545, 360]);
/** Form 48 (`1_47.bin`) rest sprites vs hover/pressed/disabled overlays and badge/counter regs. */
const FORM48_REST_SPRITE_REGS = Object.freeze([
  2, 6, 9, 12, 15, 18, 25, 32, 39, 46, 49, 52, 55, 62, 65, 68,
]);
const FORM48_OVERLAY_SPRITE_REGS = Object.freeze([
  3, 4, 5, 7, 8, 10, 11, 13, 14, 16, 17, 19, 20, 21, 26, 27, 28,
  33, 34, 35, 40, 41, 42, 47, 48, 50, 51, 53, 54, 56, 57,
  63, 64, 66, 67, 69, 70,
]);
/** Per-category badge child regs: `[twoDigit (30:0), oneDigit (30:1), threeDigit (30:2)]`. */
const FORM48_BADGE_CHILD_REGS = Object.freeze([
  Object.freeze([22, 23, 24]),
  Object.freeze([29, 30, 31]),
  Object.freeze([36, 37, 38]),
  Object.freeze([43, 44, 45]),
]);
const FORM48_COUNTER_PANEL_REGS = Object.freeze([58, 59, 60, 61]);
/** Native Extra catalogue sizes (`SET_12`, `SET_10`, `SET_13`, `SET_11`; sum = 254). */
const FORM48_CATEGORY_TOTALS = Object.freeze([55, 47, 113, 39]);
const DEFAULT_TOTAL = 254;
const BADGE_NUMBER_SET_NO = 32;
const BADGE_NUMBER_BASE_IMG = 1;
const BADGE_GLYPH_W = 11;
const BADGE_GLYPH_H = 16;
const BADGE_DIGIT_ADVANCE = 9;
const SET23_DIGIT_W = 17;
const SET23_DIGIT_H = 22;
const SET23_DIGIT_ADVANCE = 13;
const FOLDER_DIGIT_ADVANCE = 10;
const BADGE_BOX_Y_OFFSET = 9;
const COUNTER_SET_NO = 507;
const COUNTER_BASE_IMG = 13;
const COUNTER_SLASH_IMG = 14;
const COUNTER_GLYPH_W = 11;
const COUNTER_GLYPH_H = 21;
const ITEM_FILL = '#01c2ee';
const ITEM_PLAYING_FILL = '#ffffff';
const ITEM_LOCKED_FILL = '#7d7d7d';
const ITEM_OUTLINE = '#0b2236';
const FOLDER_ACTIVE_FILL = '#ffe700';
const FOLDER_ACTIVE_OUTLINE = '#b97000';
const FOLDER_IDLE_FILL = '#b2b810';
const FOLDER_IDLE_OUTLINE = '#321e00';
const SUBFORM_COUNTER_LEFT_CLIP = Object.freeze([875, 608, 34, 22]);
const SUBFORM_COUNTER_RIGHT_CLIP = Object.freeze([922, 608, 34, 22]);
const SUBFORM_FOLDER_CLIP = Object.freeze([166, 112, 162, 394]);
const SUBFORM_FOLDER_DEFS = Object.freeze({
  51: Object.freeze({
    titles: Object.freeze(['스토리', '보너스', '프로필']),
    sizes: Object.freeze([27, 4, 82]),
    unreadYOffset: 15,
    titleYOffset: 92,
    countYOffset: 104,
  }),
  52: Object.freeze({
    titles: Object.freeze(['BGM', '보너스']),
    sizes: Object.freeze([24, 15]),
    unreadYOffset: -5,
    titleYOffset: 74,
    countYOffset: 100,
  }),
});
const FOLDER_TITLE_ALIASES = Object.freeze({
  story: '스토리', bonus: '보너스', profile: '프로필', bgm: 'BGM',
});
/** Declarative tree hydration and draw config for Extra subforms 49-52. */
const EXTRA_SUBFORM_CONFIG = Object.freeze({
  49: Object.freeze({
    restRegs: Object.freeze([28, 54, 58, 61, 64]),
    hiddenRegs: Object.freeze([
      29, 30, 32, 33, 34, 37, 38, 39, 55, 56, 57, 59, 60, 62, 63, 65, 66,
    ]),
    appearToIdle: Object.freeze({ 29: 28, 32: 31, 37: 36, 55: 54, 59: 58, 62: 61, 65: 64 }),
    upArrow: Object.freeze({ reg: 31, appearReg: 32, parentReg: null }),
    downArrow: Object.freeze({ reg: 36, appearReg: 37, parentReg: null }),
    rowsPanelReg: 41,
    pipsPanelReg: 50,
    counterPanelReg: 51,
    counterLeftReg: 52,
    counterRightReg: 53,
    folderPanelReg: null,
    detailTitleReg: 19,
    detailDescReg: 20,
    rowClip: ROW_CLIP_EARLY,
    numX: 485,
    iconX: 525,
    iconYOff: 10,
    iconW: 55,
    iconH: 50,
    iconSet: 508,
    unlockedIcon: 34,
    lockedIcon: 31,
    textX: 580,
    textW: 350,
    pipX: 459,
    pipClip: Object.freeze([459, 147, 24, 310]),
  }),
  50: Object.freeze({
    restRegs: Object.freeze([25, 51, 55, 58, 61]),
    hiddenRegs: Object.freeze([
      26, 27, 29, 30, 31, 34, 35, 36, 52, 53, 54, 56, 57, 59, 60, 62, 63,
    ]),
    appearToIdle: Object.freeze({ 26: 25, 29: 28, 34: 33, 52: 51, 56: 55, 59: 58, 62: 61 }),
    upArrow: Object.freeze({ reg: 28, appearReg: 29, parentReg: null }),
    downArrow: Object.freeze({ reg: 33, appearReg: 34, parentReg: null }),
    rowsPanelReg: 38,
    pipsPanelReg: 47,
    counterPanelReg: 48,
    counterLeftReg: 49,
    counterRightReg: 50,
    folderPanelReg: null,
    detailTitleReg: 19,
    detailDescReg: 20,
    rowClip: ROW_CLIP_EARLY,
    numX: 485,
    iconX: 525,
    iconYOff: 10,
    iconW: 55,
    iconH: 50,
    iconSet: 509,
    unlockedIcon: 33,
    lockedIcon: 30,
    textX: 580,
    textW: 350,
    pipX: 459,
    pipClip: Object.freeze([459, 147, 24, 310]),
  }),
  51: Object.freeze({
    restRegs: Object.freeze([3, 30, 67, 72, 76, 80]),
    hiddenRegs: Object.freeze([
      4, 5, 31, 32, 34, 35, 36, 38, 39, 40, 44, 45, 46, 50, 51, 52,
      68, 69, 70, 73, 74, 77, 78, 81, 82, 85, 86, 87, 88,
    ]),
    appearToIdle: Object.freeze({ 4: 3, 31: 30, 44: 43, 50: 49, 68: 67, 73: 72, 77: 76, 81: 80 }),
    upArrow: Object.freeze({ reg: 43, appearReg: 44, parentReg: 42 }),
    downArrow: Object.freeze({ reg: 49, appearReg: 50, parentReg: 48 }),
    rowsPanelReg: 54,
    pipsPanelReg: 41,
    counterPanelReg: 63,
    counterLeftReg: 64,
    counterRightReg: 65,
    folderPanelReg: 6,
    detailTitleReg: null,
    detailDescReg: null,
    rowClip: ROW_CLIP_LATE,
    numX: 415,
    iconX: 455,
    iconYOff: 6,
    iconW: 55,
    iconH: 59,
    iconSet: 23,
    unlockedIcon: 29,
    lockedIcon: 28,
    textX: 510,
    textW: 420,
    pipX: 390,
    pipClip: Object.freeze([390, 147, 24, 310]),
  }),
  52: Object.freeze({
    restRegs: Object.freeze([3, 30, 67, 72, 76, 80, 83]),
    hiddenRegs: Object.freeze([
      4, 5, 31, 32, 34, 35, 36, 38, 39, 40, 43, 44, 45, 49, 50, 51,
      68, 69, 70, 73, 74, 77, 78, 81, 82, 84, 85, 86,
    ]),
    appearToIdle: Object.freeze({
      4: 3, 31: 30, 43: 42, 49: 48, 68: 67, 73: 72, 77: 76, 81: 80, 85: 83,
    }),
    upArrow: Object.freeze({ reg: 42, appearReg: 43, parentReg: 41 }),
    downArrow: Object.freeze({ reg: 48, appearReg: 49, parentReg: 47 }),
    rowsPanelReg: 53,
    pipsPanelReg: 62,
    counterPanelReg: 63,
    counterLeftReg: 64,
    counterRightReg: 65,
    folderPanelReg: 6,
    detailTitleReg: null,
    detailDescReg: null,
    rowClip: ROW_CLIP_LATE,
    numX: 415,
    iconX: 455,
    iconYOff: 6,
    iconW: 55,
    iconH: 59,
    iconSet: 23,
    unlockedIcon: 29,
    lockedIcon: 28,
    textX: 510,
    textW: 420,
    pipX: 390,
    pipClip: Object.freeze([390, 147, 24, 310]),
  }),
});

/** Form 48 hub category touch panels (`ROP5_EXTRA_HUB_BUTTONS` rects). */
const HUB_CATEGORY_BY_REG = Object.freeze({
  74: Object.freeze({ category: 0, key: 'ending', panel: 'EndingBtn', formId: 49 }),
  75: Object.freeze({ category: 1, key: 'achievement', panel: 'AchievementBtn', formId: 50 }),
  76: Object.freeze({ category: 2, key: 'artwork', panel: 'ArtworkBtn', formId: 51 }),
  77: Object.freeze({ category: 3, key: 'soundtrack', panel: 'SoundBtn', formId: 52 }),
});
/** Close/cancel touch reg per Extra form (screens wiring tables). */
const CLOSE_BY_FORM = Object.freeze({ 48: 73, 49: 67, 50: 64, 51: 83, 52: 87 });
/** Scroll regs per form: reg -> {dir, kind}; dir 1 = up, -1 = down. */
const SCROLL_BY_FORM = Object.freeze({
  49: Object.freeze({
    35: Object.freeze({ dir: 1, kind: 'list-scroll' }),
    40: Object.freeze({ dir: -1, kind: 'list-scroll' }),
  }),
  50: Object.freeze({
    32: Object.freeze({ dir: 1, kind: 'list-scroll' }),
    37: Object.freeze({ dir: -1, kind: 'list-scroll' }),
  }),
  51: Object.freeze({
    12: Object.freeze({ dir: 1, kind: 'folder-scroll' }),
    18: Object.freeze({ dir: -1, kind: 'folder-scroll' }),
    47: Object.freeze({ dir: 1, kind: 'file-scroll' }),
    53: Object.freeze({ dir: -1, kind: 'file-scroll' }),
  }),
  52: Object.freeze({
    12: Object.freeze({ dir: 1, kind: 'folder-scroll' }),
    18: Object.freeze({ dir: -1, kind: 'folder-scroll' }),
    46: Object.freeze({ dir: 1, kind: 'file-scroll' }),
    52: Object.freeze({ dir: -1, kind: 'file-scroll' }),
  }),
});
/** Visible list-row container regs per form (row 0 first). */
const ROW_REGS_BY_FORM = Object.freeze({
  49: Object.freeze([42, 46, 47, 48, 49]),
  50: Object.freeze([39, 43, 44, 45, 46]),
  51: Object.freeze([55, 59, 60, 61, 62]),
  52: Object.freeze([54, 58, 59, 60, 61]),
});
/** First-row sub-panels (number/icon/text) that also select row 0. */
const FIRST_ROW_SUB_REGS = Object.freeze({
  49: Object.freeze([43, 44, 45]),
  50: Object.freeze([40, 41, 42]),
  51: Object.freeze([56, 57, 58]),
  52: Object.freeze([55, 56, 57]),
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

/** @param {any} value @returns {number} non-negative integer index. */
function normalizeIndex(value) {
  return normalizeCount(value);
}

/** @param {any} item @returns {any} shallow copy of object items. */
function cloneItem(item) {
  return item && typeof item === 'object' ? { ...item } : item;
}

/** @param {any} items @returns {any[]} fresh item copies. */
function cloneItems(items) {
  return Array.isArray(items) ? items.map(cloneItem) : [];
}

/**
 * First non-empty string field of `value` among `keys`.
 * @param {any} value @param {string[]} keys @returns {string}
 */
function textFromKeys(value, keys) {
  if (!value || typeof value !== 'object') return '';
  for (const key of keys) {
    if (typeof value[key] === 'string' && value[key] !== '') return value[key];
  }
  return '';
}

/** @param {any} item @returns {string} item title text. */
function itemTitle(item) {
  if (typeof item === 'string') return item;
  return textFromKeys(item, ['title', 'name', 'label', 'text']);
}

/** @param {any} item @returns {string} item description text. */
function itemDescription(item) {
  const desc = textFromKeys(item, ['description', 'desc', 'condition', 'detail', 'explanation']);
  if (desc !== '') return desc;
  return typeof item === 'object' && item !== null && typeof item.text === 'string'
    && itemTitle(item) !== item.text ? item.text : '';
}

/** @param {number} unlocked @param {number} total @returns {number} floor pct. */
function percentOf(unlocked, total) {
  return total > 0 ? Math.floor((unlocked * 100) / total) : 0;
}

/** @param {number} value @param {number} count @returns {number[]} even integer split. */
function distributeTotal(value, count) {
  const base = Math.floor(value / count);
  const rem = value % count;
  return Array.from({ length: count }, (_, i) => base + (i < rem ? 1 : 0));
}

/**
 * Distribute scalar `unlocked` evenly across the four category totals
 * (native `[55, 47, 113, 39]` when `total === 254`).
 * @param {number} unlockedVal @param {number} totalVal @returns {Array<[number, number]>}
 */
function distributeUnlocked(unlockedVal, totalVal) {
  const totals = totalVal === DEFAULT_TOTAL ? [...FORM48_CATEGORY_TOTALS] : distributeTotal(totalVal, 4);
  const out = [0, 0, 0, 0];
  let rem = unlockedVal;
  while (rem > 0) {
    const open = [0, 1, 2, 3].filter((i) => out[i] < totals[i]);
    if (open.length === 0) break;
    const share = Math.max(1, Math.floor(rem / open.length));
    for (const i of open) {
      if (rem <= 0) break;
      const add = Math.min(totals[i] - out[i], share);
      out[i] += add;
      rem -= add;
    }
  }
  return out.map((u, i) => [u, totals[i]]);
}

/**
 * Normalize one `[unlocked, total]` tuple or `{ unlocked, total }` entry.
 * @param {any} entry @param {number} fallbackTotal @returns {[number, number]}
 */
function normalizeCategoryEntry(entry, fallbackTotal) {
  if (Array.isArray(entry)) {
    return [normalizeCount(entry[0] ?? 0), normalizeCount(entry[1] ?? fallbackTotal)];
  }
  if (entry && typeof entry === 'object') {
    return [normalizeCount(entry.unlocked ?? 0), normalizeCount(entry.total ?? fallbackTotal)];
  }
  return [0, fallbackTotal];
}

/** @param {any} value @returns {Array<[number, number]> | null} four normalized category pairs. */
function normalizeCategoryCounts(value) {
  if (!Array.isArray(value)) return null;
  return FORM48_CATEGORY_TOTALS.map((fallbackTotal, i) => normalizeCategoryEntry(value[i], fallbackTotal));
}

/** @param {any} value @returns {number[] | null} four normalized unread counts. */
function normalizeUnreadCounts(value) {
  if (!Array.isArray(value)) return null;
  return [0, 1, 2, 3].map((i) => normalizeCount(value[i] ?? 0));
}

/** @param {Array<[number, number]>} counts @param {number} index @returns {number} sum column. */
function sumCategoryColumn(counts, index) {
  let total = 0;
  for (const pair of counts) total += pair[index];
  return total;
}

/** Hydrate Form 48 rest art: show base sprites and hide hover/pressed/disabled overlays. */
function hydrateForm48Rest(form) {
  for (const reg of FORM48_REST_SPRITE_REGS) setHidden(form.controlByReg(reg), false);
  for (const reg of FORM48_OVERLAY_SPRITE_REGS) setHidden(form.controlByReg(reg), true);
}

/** @param {number} unread @returns {number} active badge slot (`0`: 2-digit, `1`: 1-digit, `2`: 3-digit, `-1`: hidden). */
function badgeSlotOf(unread) {
  if (unread <= 0) return -1;
  if (unread >= 100) return 2;
  if (unread >= 10) return 0;
  return 1;
}

/**
 * Show only the matching digit-width unread badge parent (`30:1` 1-digit,
 * `30:0` 2-digit, `30:2` 3-digit) per category; hide all three at 0 unread.
 * Construction / `setState` only, never called inside draw.
 * @param {any} form @param {number[]} unreadCounts
 */
function syncForm48Badges(form, unreadCounts) {
  FORM48_BADGE_CHILD_REGS.forEach((regs, category) => {
    const activeSlot = badgeSlotOf(normalizeCount(unreadCounts[category] ?? 0));
    regs.forEach((reg, slot) => {
      setHidden(form.controlByReg(reg)?.parent ?? null, slot !== activeSlot);
    });
  });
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
  const wrappedLines = wrapRop5TextLines(arg?.ctx, spec.text, width, font);
  if (arg?.ctx && typeof arg.ctx.fillText === 'function') {
    paintRop5TextBlock(arg.ctx, {
      text: spec.text, font, x: left, y: top, w: width, h: spec.paintHeight ?? height,
      fill: spec.fill, outline: spec.outline, align: spec.align, valign: 'top', wrap: true,
    });
  }
  if (typeof arg?.traceSink !== 'function') return;
  const inheritedClip = arg?.clip ?? cflUiClipRect(arg?.sender ?? null, arg?.form ?? null);
  const clip = Array.isArray(spec.clip)
    ? cflUiIntersectClip(inheritedClip, spec.clip)
    : cflUiClipRect(inheritedClip, arg?.form ?? null);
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
    lineHeight: font.height,
    baselineOffset: font.baselineOffset,
    color: spec.fill,
    fill: spec.fill,
    outlineColor: spec.outline,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(spec.blend ?? null),
    flip: false,
    clip,
    wrappedLines: [...wrappedLines],
  });
}

/**
 * Paint + emit the full-screen backdrop rect (stage-0 hook body, pure).
 * @param {any} arg DRAW payload @param {{ width: number, height: number }} view
 */
function emitBackdrop(arg, view) {
  const alpha = BACKDROP_ALPHA_BYTE / 255;
  if (arg?.ctx && typeof arg.ctx.fillRect === 'function') {
    const canSave = typeof arg.ctx.save === 'function' && typeof arg.ctx.restore === 'function';
    if (canSave) arg.ctx.save();
    try {
      arg.ctx.globalAlpha = alpha;
      arg.ctx.fillStyle = BACKDROP_COLOR;
      arg.ctx.fillRect(0, 0, view.width, view.height);
    } finally {
      if (canSave) arg.ctx.restore();
    }
  }
  if (typeof arg?.traceSink !== 'function') return;
  const viewBox = [0, 0, Math.trunc(view.width), Math.trunc(view.height)];
  arg.traceSink({
    kind: 'rect',
    formId: arg?.form?.formId ?? null,
    role: 'backdrop',
    panel: 'BGColorLayer',
    box: [...viewBox],
    rect: { x: 0, y: 0, w: view.width, h: view.height },
    x: 0, y: 0, w: view.width, h: view.height,
    color: BACKDROP_COLOR,
    fill: BACKDROP_COLOR,
    alpha: cflUiAlphaByte(alpha),
    alphaByte: BACKDROP_ALPHA_BYTE,
    blend: cflUiBlendMode(null),
    flip: false,
    clip: cflUiClipRect(viewBox, arg?.form ?? null),
  });
}

/** @param {any} item @returns {string} row fill (dimmed while locked). */
function itemFill(item) {
  return item && typeof item === 'object' && item.unlocked === false
    ? ITEM_LOCKED_FILL : ITEM_FILL;
}

/** @param {any} assets @param {number} setNo @param {number} imgNo @returns {{ drawable: any, w: number, h: number } | null} */
function resolveImageEntry(assets, setNo, imgNo) {
  if (!assets) return null;
  let raw = null;
  if (typeof assets.imageAt === 'function') {
    try { raw = assets.imageAt(setNo, imgNo); } catch { raw = null; }
  }
  if (!raw && typeof assets.spriteImage === 'function') {
    try { raw = assets.spriteImage(setNo, imgNo); } catch { raw = null; }
  }
  if (!raw) return null;
  const drawable = raw.drawable ?? raw;
  if (!drawable) return null;
  const w = Number(raw.w ?? drawable.w ?? drawable.width ?? 0);
  const h = Number(raw.h ?? drawable.h ?? drawable.height ?? 0);
  return { drawable, w: Number.isFinite(w) ? w : 0, h: Number.isFinite(h) ? h : 0 };
}

/** @param {any} arg DRAW payload @param {{ setNo: number, baseImg: number, value: number, digits: number, leadingZero: boolean, x: number, y: number, cellW: number, cellH: number, advance?: number }} spec */
function paintDigitStrip(arg, spec) {
  const ctx2d = arg?.ctx;
  if (!ctx2d || typeof ctx2d.drawImage !== 'function') return;
  const entry = resolveImageEntry(arg?.assets, spec.setNo, spec.baseImg);
  if (!entry?.drawable) return;
  const srcCellW = entry.w > 0 ? Math.max(1, Math.round(entry.w / 10)) : spec.cellW;
  const srcH = entry.h > 0 ? entry.h : spec.cellH;
  const advance = Number.isFinite(spec.advance) && (spec.advance ?? 0) > 0
    ? Math.trunc(spec.advance ?? spec.cellW) : spec.cellW;
  const raw = String(Math.max(0, Math.trunc(spec.value)));
  const text = spec.leadingZero ? raw.padStart(spec.digits, '0') : raw;
  for (let i = 0; i < text.length; i += 1) {
    const digit = text.charCodeAt(i) - 48;
    if (digit < 0 || digit > 9) continue;
    ctx2d.drawImage(
      entry.drawable,
      digit * srcCellW, 0, srcCellW, srcH,
      spec.x + i * advance, spec.y, spec.cellW, spec.cellH,
    );
  }
}

/**
 * Paint a digit strip inside a scoped canvas clip when clipping is supported.
 * @param {any} arg DRAW payload @param {number[]} clip `[x, y, w, h]` clip rect
 * @param {{ setNo: number, baseImg: number, value: number, digits: number, leadingZero: boolean, x: number, y: number, cellW: number, cellH: number, advance?: number }} spec digit strip spec
 */
function paintClippedDigitStrip(arg, clip, spec) {
  withCflUiCanvasClip(arg?.ctx, clip, () => paintDigitStrip(arg, spec));
}

/** @param {any} arg DRAW payload @param {{ setNo: number, imgNo: number, x: number, y: number, w: number, h: number }} spec */
function paintImageRect(arg, spec) {
  const ctx2d = arg?.ctx;
  if (!ctx2d || typeof ctx2d.drawImage !== 'function') return;
  const entry = resolveImageEntry(arg?.assets, spec.setNo, spec.imgNo);
  if (!entry?.drawable) return;
  ctx2d.drawImage(entry.drawable, spec.x, spec.y, spec.w, spec.h);
}

/** @param {any} arg DRAW payload @returns {number[]} native panel rect `[x, y, w, h]`. */
function senderPanelRect(arg) {
  const r = arg?.sender?.rect;
  if (r && Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.w) && Number.isFinite(r.h)) {
    return [Math.trunc(r.x), Math.trunc(r.y), Math.trunc(r.w), Math.trunc(r.h)];
  }
  return cflUiClipRect(arg?.clip ?? null, arg?.form ?? null);
}

/** @param {any} arg DRAW payload @param {number[]} panelRect @returns {number[]} */
function panelClipOf(arg, panelRect) {
  const inherited = arg?.clip ? cflUiClipRect(arg.clip, arg?.form ?? null) : null;
  return inherited ? cflUiIntersectClip(inherited, panelRect) : [...panelRect];
}

/** @param {any} arg DRAW payload @param {{ role: string, panel: string, box: number[], value: number, setNo: number, baseImg: number, digits: number, leadingZero: boolean, clip: number[] }} spec */
function emitNumberTrace(arg, spec) {
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'number',
    formId: arg?.form?.formId ?? null,
    role: spec.role,
    panel: spec.panel,
    box: spec.box,
    value: spec.value,
    setNo: spec.setNo,
    baseImg: spec.baseImg,
    digits: spec.digits,
    align: 2,
    leadingZero: spec.leadingZero,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip: [...spec.clip],
  });
}

/** Paint + emit one Form 48 `SET_32` unread badge numeral on its active panel. */
function emitUnreadBadge(arg, category, unreadCount) {
  const value = normalizeCount(unreadCount);
  if (value <= 0) return;
  const panelRect = senderPanelRect(arg);
  const clip = panelClipOf(arg, panelRect);
  const digits = String(value).length;
  const w = digits * BADGE_GLYPH_W;
  paintDigitStrip(arg, {
    setNo: BADGE_NUMBER_SET_NO, baseImg: BADGE_NUMBER_BASE_IMG,
    value, digits, leadingZero: false,
    x: centeredDigitX(panelRect[0], panelRect[2], digits, BADGE_DIGIT_ADVANCE),
    y: panelRect[1], cellW: BADGE_GLYPH_W, cellH: BADGE_GLYPH_H, advance: BADGE_DIGIT_ADVANCE,
  });
  emitNumberTrace(arg, {
    role: 'unreadBadge', panel: `UnreadBadge_${category}`,
    box: [panelRect[0] + panelRect[2], panelRect[1] + BADGE_BOX_Y_OFFSET, w, BADGE_GLYPH_H],
    value, setNo: BADGE_NUMBER_SET_NO, baseImg: BADGE_NUMBER_BASE_IMG,
    digits, leadingZero: false, clip,
  });
}

/** Paint + emit one Form 48 `SET_507` medallion counter (`unlocked / total`). */
function emitCategoryCounter(arg, category, pair) {
  const [unlockedVal, totalVal] = pair;
  const panelRect = senderPanelRect(arg);
  const clip = panelClipOf(arg, panelRect);
  const uDigits = Math.max(2, String(unlockedVal).length);
  const tDigits = Math.max(2, String(totalVal).length);
  const uW = uDigits * COUNTER_GLYPH_W;
  const tW = tDigits * COUNTER_GLYPH_W;
  const slashX = panelRect[0] + Math.floor((panelRect[2] - COUNTER_GLYPH_W) / 2);
  const uX = slashX - uW;
  const tX = slashX + COUNTER_GLYPH_W;
  const y = panelRect[1];
  paintDigitStrip(arg, {
    setNo: COUNTER_SET_NO, baseImg: COUNTER_BASE_IMG,
    value: unlockedVal, digits: uDigits, leadingZero: true,
    x: uX, y, cellW: COUNTER_GLYPH_W, cellH: COUNTER_GLYPH_H,
  });
  emitNumberTrace(arg, {
    role: 'categoryUnlocked', panel: `CategoryCounter_${category}`,
    box: [uX, y, uW, COUNTER_GLYPH_H],
    value: unlockedVal, setNo: COUNTER_SET_NO, baseImg: COUNTER_BASE_IMG,
    digits: uDigits, leadingZero: true, clip,
  });
  paintImageRect(arg, {
    setNo: COUNTER_SET_NO, imgNo: COUNTER_SLASH_IMG,
    x: slashX, y, w: COUNTER_GLYPH_W, h: COUNTER_GLYPH_H,
  });
  if (typeof arg?.traceSink === 'function') {
    arg.traceSink({
      kind: 'image',
      formId: arg?.form?.formId ?? null,
      role: 'categorySlash',
      panel: `CategoryCounter_${category}`,
      setNo: COUNTER_SET_NO,
      imgNo: COUNTER_SLASH_IMG,
      x: slashX,
      y,
      w: COUNTER_GLYPH_W,
      h: COUNTER_GLYPH_H,
      srcRect: [0, 0, COUNTER_GLYPH_W, COUNTER_GLYPH_H],
      alpha: cflUiAlphaByte(1),
      blend: cflUiBlendMode(null),
      flip: false,
      align: 9,
      clip: [...clip],
    });
  }
  paintDigitStrip(arg, {
    setNo: COUNTER_SET_NO, baseImg: COUNTER_BASE_IMG,
    value: totalVal, digits: tDigits, leadingZero: true,
    x: tX, y, cellW: COUNTER_GLYPH_W, cellH: COUNTER_GLYPH_H,
  });
  emitNumberTrace(arg, {
    role: 'categoryTotal', panel: `CategoryCounter_${category}`,
    box: [tX, y, tW, COUNTER_GLYPH_H],
    value: totalVal, setNo: COUNTER_SET_NO, baseImg: COUNTER_BASE_IMG,
    digits: tDigits, leadingZero: true, clip,
  });
}

/** Attach pure stage-1 DRAW hooks for Form 48 unread badges and `SET_507` counters. */
function wireForm48Counters(form, getCategoryCounts, getUnreadCounts) {
  FORM48_BADGE_CHILD_REGS.forEach((regs, category) => {
    for (const reg of regs) {
      form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
        if (arg?.stage === 1) emitUnreadBadge(arg, category, getUnreadCounts()[category] ?? 0);
        return false;
      });
    }
  });
  FORM48_COUNTER_PANEL_REGS.forEach((reg, category) => {
    form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage === 1) emitCategoryCounter(arg, category, getCategoryCounts()[category] ?? [0, 0]);
      return false;
    });
    showDrawPanel(form.controlByReg(reg));
  });
}

/** @param {any} ctrl Inherit a sprite leaf's clip from its parent panel rect. */
function syncSpriteParentClip(ctrl) {
  const r = ctrl?.parent?.rect;
  if (!r || !(r.w > 0) || !(r.h > 0)) return;
  ctrl.clip = [Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h)];
}

/** @param {any} item @returns {boolean} */
function isItemUnlocked(item) {
  return Boolean(item) && item.unlocked !== false && item.locked !== true;
}

/** @param {any} item @returns {boolean} */
function isItemUnread(item) {
  if (!item || typeof item !== 'object') return false;
  if (item.unread === true || item.isNew === true || item.new === true) return true;
  if (item.read === false) return true;
  return false;
}

/** @param {any} value @param {number} formId @returns {number} `-1` allowed on subforms 49-52. */
function normalizeSelection(value, formId) {
  if (formId >= 49 && (value === -1 || value === null)) return -1;
  return normalizeIndex(value);
}

/** @param {any} value @returns {number} signed integer index defaulting to `-1`. */
function normalizeOptionalIndex(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? n : -1;
}

/** Paint + emit one canonical `image` trace op (pure draw helper). */
function emitImageTrace(arg, spec) {
  paintImageRect(arg, {
    setNo: spec.setNo, imgNo: spec.imgNo,
    x: spec.x, y: spec.y, w: spec.w, h: spec.h,
  });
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
    srcRect: [0, 0, spec.w, spec.h],
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    align: spec.align ?? 18,
    clip: [...spec.clip],
  });
}

/** Resolve one item's folder index for Forms 51/52 from explicit labels or indices. */
function itemFolderIndex(item, titles) {
  const candidates = [
    item?.categoryName, item?.folder, item?.folderTitle, item?.folderName,
    item?.description, item?.category, item?.artwork?.categoryName, item?.artwork?.folder,
  ];
  for (const raw of candidates) {
    if (typeof raw !== 'string' || raw.trim() === '') continue;
    const trimmed = raw.trim();
    const direct = titles.indexOf(trimmed);
    if (direct >= 0) return direct;
    const alias = FOLDER_TITLE_ALIASES[trimmed.toLowerCase()];
    const mapped = alias ? titles.indexOf(alias) : -1;
    if (mapped >= 0) return mapped;
  }
  for (const num of [item?.folder, item?.folderIndex, item?.folderIdx, item?.folderId]) {
    if (Number.isInteger(num) && num >= 0 && num < titles.length) return num;
  }
  return -1;
}

/** Group items into native contiguous slices when items are untagged or partially tagged. */
function sliceItemsBySizes(items, sizes) {
  const sum = sizes.reduce((acc, size) => acc + size, 0);
  if (sum !== items.length) return null;
  let cursor = 0;
  return sizes.map((size) => {
    const slice = items.slice(cursor, cursor + size);
    cursor += size;
    return slice;
  });
}

/** Normalize one explicit folder entry against fallback title/group. */
function normalizeExtraFolder(raw, index, fallbackTitle, group) {
  const f = raw && typeof raw === 'object' ? raw : {};
  const title = textFromKeys(f, ['title', 'name', 'label']) || fallbackTitle;
  const fItems = Array.isArray(f.items) ? f.items : group;
  const unlockedCount = Number.isFinite(Number(f.unlocked ?? f.unlockedCount))
    ? normalizeCount(f.unlocked ?? f.unlockedCount)
    : fItems.filter(isItemUnlocked).length;
  const totalCount = Number.isFinite(Number(f.total ?? f.totalCount ?? f.count))
    ? normalizeCount(f.total ?? f.totalCount ?? f.count)
    : fItems.length;
  const unread = f.unread === true || f.isNew === true
    || (Number.isFinite(f.unreadCount) && f.unreadCount > 0)
    || fItems.some((entry) => isItemUnlocked(entry) && isItemUnread(entry));
  return { index, title, unlocked: unlockedCount, total: totalCount, unread, items: fItems };
}

/** Pick derived items for one Extra subform folder without nested ternaries. */
function derivedFolderItems(items, groups, sliced, tagged, index) {
  if (sliced) return sliced[index];
  if (tagged > 0) return groups[index];
  return index === 0 ? items : [];
}

/** Resolve Form 51/52 folders from explicit `opts.folders`, item tags, or native slices. */
function resolveExtraFolders(formId, explicitFolders, items) {
  const def = SUBFORM_FOLDER_DEFS[formId];
  if (!def) return [];
  const groups = def.titles.map(() => []);
  let tagged = 0;
  for (const item of items) {
    const idx = itemFolderIndex(item, def.titles);
    if (idx >= 0) {
      groups[idx].push(item);
      tagged += 1;
    }
  }
  const sliced = tagged < items.length ? sliceItemsBySizes(items, def.sizes) : null;
  return def.titles.map((fallbackTitle, index) => {
    const exp = Array.isArray(explicitFolders) ? explicitFolders[index] : null;
    const derivedGroup = derivedFolderItems(items, groups, sliced, tagged, index);
    return normalizeExtraFolder(exp, index, fallbackTitle, derivedGroup);
  });
}

/** Emit the Form 51/52 left folder rail icons, unread stamps, titles, and counters. */
function paintExtraFolderRail(arg, formId, folders, activeFolder) {
  const def = SUBFORM_FOLDER_DEFS[formId];
  if (!def) return;
  const clip = [...SUBFORM_FOLDER_CLIP];
  const font = ROP5_FONT_SLOTS.slot1;
  folders.forEach((folder, i) => {
    const selected = i === activeFolder;
    const iconY = 124 + 119 * i;
    const iconImg = i * 2 + (selected ? 1 : 0);
    emitImageTrace(arg, {
      role: 'folderIcon', panel: `Folder_${i}`, setNo: 21, imgNo: iconImg,
      x: 196, y: iconY, w: 102, h: 98, align: 18, clip,
    });
    if (folder.unread) {
      emitImageTrace(arg, {
        role: 'folderUnread', panel: `Folder_${i}`, setNo: 23, imgNo: 23,
        x: 203, y: iconY + def.unreadYOffset, w: 88, h: 57, align: 18, clip,
      });
    }
    paintTextSpec(arg, {
      role: 'folderTitle', panel: `Folder_${i}`, text: folder.title,
      box: [247, iconY + def.titleYOffset, 162, 24], align: 'center', valign: 'middle', font,
      fill: selected ? FOLDER_ACTIVE_FILL : FOLDER_IDLE_FILL,
      outline: selected ? FOLDER_ACTIVE_OUTLINE : FOLDER_IDLE_OUTLINE, clip,
    });
    const countY = iconY + def.countYOffset;
    const folderUnlockedDigits = Math.max(2, String(normalizeCount(folder.unlocked)).length);
    const folderTotalDigits = Math.max(2, String(normalizeCount(folder.total)).length);
    paintDigitStrip(arg, {
      setNo: 23, baseImg: 15, value: folder.unlocked, digits: 2, leadingZero: true,
      x: centeredDigitX(220, 22, folderUnlockedDigits, FOLDER_DIGIT_ADVANCE),
      y: countY, cellW: 11, cellH: 15, advance: FOLDER_DIGIT_ADVANCE,
    });
    emitNumberTrace(arg, {
      role: 'folderUnlocked', panel: `Folder_${i}`, box: [220, countY, 22, 15],
      value: folder.unlocked, setNo: 23, baseImg: 15, digits: 2, leadingZero: true, clip,
    });
    paintDigitStrip(arg, {
      setNo: 23, baseImg: 15, value: folder.total, digits: 2, leadingZero: true,
      x: centeredDigitX(253, 22, folderTotalDigits, FOLDER_DIGIT_ADVANCE),
      y: countY, cellW: 11, cellH: 15, advance: FOLDER_DIGIT_ADVANCE,
    });
    emitNumberTrace(arg, {
      role: 'folderTotal', panel: `Folder_${i}`, box: [253, countY, 22, 15],
      value: folder.total, setNo: 23, baseImg: 15, digits: 2, leadingZero: true, clip,
    });
    emitImageTrace(arg, {
      role: 'folderSlash', panel: `Folder_${i}`, setNo: 23, imgNo: 16,
      x: 242, y: countY, w: 11, h: 15, align: 18, clip,
    });
  });
}

/** @param {any} cfg @param {boolean} unlocked @param {boolean} isPlaying @returns {{ iconImg: number, fill: string }} */
function extraRowStyle(cfg, unlocked, isPlaying, item) {
  if (unlocked && Number.isInteger(item?.endingIcon) && item.endingIcon >= 0) {
    return { iconImg: item.endingIcon + (item.unread ? 5 : 0), fill: ITEM_FILL };
  }
  if (unlocked && Number.isInteger(item?.achievementIcon) && item.achievementIcon >= 0) {
    return { iconImg: item.achievementIcon + (item.unread ? 4 : 0), fill: ITEM_FILL };
  }
  if (isPlaying) return { iconImg: 27, fill: ITEM_PLAYING_FILL };
  if (unlocked) {
    if (item && (item.unread === false || item.read === true)) {
      if (cfg.iconSet === 509) return { iconImg: 29, fill: ITEM_FILL };
      if (cfg.iconSet === 23) return { iconImg: 27, fill: ITEM_FILL };
    }
    return { iconImg: cfg.unlockedIcon, fill: ITEM_FILL };
  }
  return { iconImg: cfg.lockedIcon, fill: ITEM_LOCKED_FILL };
}

/**
 * Paint + emit one Extra subform list row (number, icon, title text).
 * @param {any} arg DRAW payload @param {any} cfg subform row config @param {any} item row item
 * @param {{ absIndex: number, rowIndex: number, playingIndex: number, selectedIndex: number }} indices row indices
 * @param {any} font row text font
 */
function paintExtraRow(arg, cfg, item, { absIndex, rowIndex, playingIndex, selectedIndex }, font) {
  const unlocked = isItemUnlocked(item);
  const y = 132 + rowIndex * 72;
  const clip = [...cfg.rowClip];
  const isPlaying = arg?.form?.formId === 52 && unlocked && absIndex === playingIndex;
  const { iconImg, fill } = extraRowStyle(cfg, unlocked, isPlaying, item);
  const selected = arg?.form?.formId === 49 && absIndex === selectedIndex && item?.artwork?.sheet === 'SET_12';
  const rowDigits = Math.max(2, String(absIndex + 1).length);
  paintDigitStrip(arg, {
    setNo: 23, baseImg: unlocked ? 17 : 18, value: absIndex + 1, digits: 2, leadingZero: true,
    x: centeredDigitX(cfg.numX, 40, rowDigits, SET23_DIGIT_ADVANCE),
    y: y + 24, cellW: SET23_DIGIT_W, cellH: SET23_DIGIT_H, advance: SET23_DIGIT_ADVANCE,
  });
  emitNumberTrace(arg, {
    role: 'rowNumber', panel: 'ListItemNum', box: [cfg.numX, y, 40, 70],
    value: absIndex + 1, setNo: 23, baseImg: unlocked ? 17 : 18, digits: 2, leadingZero: true, clip,
  });
  emitImageTrace(arg, {
    role: 'rowIcon', panel: 'ListItemIcon', setNo: cfg.iconSet, imgNo: iconImg,
    x: cfg.iconX, y: y + cfg.iconYOff, w: cfg.iconW, h: cfg.iconH, align: 18, clip,
  });
  paintTextSpec(arg, {
    role: 'itemTitle', panel: 'ListItemText', text: unlocked ? itemTitle(item) : '??????',
    box: [cfg.textX, y + 35, cfg.textW, 50], align: 'left', valign: 'middle', font,
    fill: selected ? (unlocked ? '#ffffff' : '#cccccc') : fill,
    outline: selected && !unlocked ? '#3f3f3f' : ITEM_OUTLINE, clip,
  });
}

/** Paint + emit the Extra subform scroll pip strip (`total - 4` pips). */
function paintExtraPips(arg, cfg, total, start) {
  const count = Math.max(1, total - 4);
  const active = Math.max(0, Math.min(count - 1, start));
  const clip = [...cfg.pipClip];
  for (let i = 0; i < count; i += 1) {
    emitImageTrace(arg, {
      role: 'scrollPip', panel: 'ListScrollPips', setNo: 23, imgNo: i === active ? 20 : 21,
      x: cfg.pipX, y: scrollPipY(clip[1], clip[3], count, i), w: 24, h: 22, align: 9, clip,
    });
  }
}

/** Paint + emit one side of the Extra subform bottom counter (`unlocked` or `total`). */
function paintExtraCounterHalf(arg, role, box, clip, value) {
  const paintValue = normalizeCount(value);
  const paintDigits = Math.max(2, String(paintValue).length);
  paintClippedDigitStrip(arg, clip, {
    setNo: 23, baseImg: 17, value: paintValue, digits: paintDigits, leadingZero: true,
    x: centeredDigitX(clip[0], clip[2], paintDigits, SET23_DIGIT_ADVANCE),
    y: clip[1], cellW: SET23_DIGIT_W, cellH: SET23_DIGIT_H, advance: SET23_DIGIT_ADVANCE,
  });
  emitNumberTrace(arg, {
    role, panel: 'ListCounter', box,
    value, setNo: 23, baseImg: 17, digits: 2, leadingZero: false, clip: [...clip],
  });
}

/** Sync Extra subform up/down scroll arrow visibility (starting the appear leg once). */
function syncSubformArrows(form, cfg, start, arrowTotal) {
  const showUp = start > 0;
  const showDown = start + 5 < arrowTotal;
  for (const [spec, visible] of [[cfg.upArrow, showUp], [cfg.downArrow, showDown]]) {
    if (!spec) continue;
    const idleCtrl = form.controlByReg(spec.reg);
    const appearCtrl = form.controlByReg(spec.appearReg);
    if (spec.parentReg !== null) setHidden(form.controlByReg(spec.parentReg), !visible);
    if (!visible) {
      setHidden(idleCtrl, true);
      setHidden(appearCtrl, true);
      continue;
    }
    syncSpriteParentClip(idleCtrl);
    syncSpriteParentClip(appearCtrl);
    const idleShown = idleCtrl && !idleCtrl.isHidden();
    const appearShown = appearCtrl && !appearCtrl.isHidden();
    if (!idleShown && !appearShown && appearCtrl) {
      setHidden(idleCtrl, true);
      setHidden(appearCtrl, false);
      if (typeof appearCtrl.startWithRepeatMode === 'function') {
        appearCtrl.startWithRepeatMode(2);
      }
    }
  }
}

/** Hydrate Extra subform 49-52 rest sprites and hide appear/disappear/overlay sprites. */
function hydrateSubformRest(form, cfg, start, arrowTotal) {
  for (const reg of cfg.restRegs) {
    const ctrl = form.controlByReg(reg);
    syncSpriteParentClip(ctrl);
    setHidden(ctrl, false);
  }
  for (const reg of cfg.hiddenRegs) setHidden(form.controlByReg(reg), true);
  syncSubformArrows(form, cfg, start, arrowTotal);
}

/** Wire appear->idle `SPRITE_END` transitions and looping sprite suppression on Forms 49-52. */
function wireSubformAppearHandlers(form, cfg) {
  for (const [appearText, idleReg] of Object.entries(cfg.appearToIdle)) {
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
  const looping = [...cfg.restRegs, cfg.upArrow.reg, cfg.downArrow.reg];
  for (const reg of looping) {
    form.setEventHandler(reg, CFL_UI_EVENT.SPRITE_END, () => false);
  }
}

/** Attach pure stage-1 DRAW hooks for Extra subforms 49-52. */
function wireSubformDraws(form, formId, cfg, hooks) {
  if (cfg.folderPanelReg !== null) {
    form.setEventHandler(cfg.folderPanelReg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage === 1) {
        const view = hooks.getView();
        paintExtraFolderRail(arg, formId, view.folders, view.folderIndex);
      }
      return false;
    });
    showDrawPanel(form.controlByReg(cfg.folderPanelReg));
  }
  if (cfg.detailTitleReg !== null) {
    form.setEventHandler(cfg.detailTitleReg, CFL_UI_EVENT.DRAW, (arg) => {
      if (arg?.stage === 1 && hooks.hasCard()) hooks.paintDetailTitle(arg);
      return false;
    });
  }
  if (cfg.detailDescReg !== null) {
    form.setEventHandler(cfg.detailDescReg, CFL_UI_EVENT.DRAW, (arg) => {
      if (arg?.stage === 1 && hooks.hasCard()) hooks.paintDetailDesc(arg);
      return false;
    });
  }
  form.setEventHandler(cfg.rowsPanelReg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) {
      const view = hooks.getView();
      const font = hooks.slot0();
      for (let i = 0; i < 5; i += 1) {
        const item = view.filtered[view.start + i] ?? null;
        if (!item) continue;
        paintExtraRow(arg, cfg, item, {
          absIndex: view.start + i, rowIndex: i,
          playingIndex: view.playingIndex, selectedIndex: view.selectedIndex,
        }, font);
      }
      if (!hooks.hasCard() && (cfg.detailTitleReg !== null || cfg.detailDescReg !== null)) {
        const surf = arg?.form?.surface ?? { width: 960, height: 640 };
        const fullArg = { ...arg, clip: [0, 0, Math.trunc(surf.width || 960), Math.trunc(surf.height || 640)] };
        hooks.paintDetailTitle(fullArg);
        hooks.paintDetailDesc(fullArg);
      }
    }
    return false;
  });
  showDrawPanel(form.controlByReg(cfg.rowsPanelReg));
  form.setEventHandler(cfg.pipsPanelReg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) {
      const view = hooks.getView();
      paintExtraPips(arg, cfg, view.pipTotal, view.start);
    }
    return false;
  });
  showDrawPanel(form.controlByReg(cfg.pipsPanelReg));
  form.setEventHandler(cfg.counterLeftReg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) {
      paintExtraCounterHalf(arg, 'listUnlocked', [880, 616, 34, 22], SUBFORM_COUNTER_LEFT_CLIP, hooks.getView().unlocked);
    }
    return false;
  });
  form.setEventHandler(cfg.counterRightReg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) {
      paintExtraCounterHalf(arg, 'listTotal', [927, 616, 34, 22], SUBFORM_COUNTER_RIGHT_CLIP, hooks.getView().total);
    }
    return false;
  });
  showDrawPanel(form.controlByReg(cfg.counterPanelReg));
}

/** @param {any} o @param {number} formId Initialize mutable Extra adapter state. */
function initExtraState(o, formId) {
  const categoryCounts = normalizeCategoryCounts(o.categoryCounts);
  const unreadCounts = normalizeUnreadCounts(o.unreadCounts);
  const hasExplicitUnlocked = 'unlocked' in o;
  const hasExplicitTotal = 'total' in o;
  const explicitUnlocked = hasExplicitUnlocked ? normalizeCount(o.unlocked) : 0;
  const explicitTotal = hasExplicitTotal ? normalizeCount(o.total) : DEFAULT_TOTAL;
  const unlocked = hasExplicitUnlocked
    ? explicitUnlocked
    : (categoryCounts ? sumCategoryColumn(categoryCounts, 0) : 0);
  const total = hasExplicitTotal
    ? explicitTotal
    : (categoryCounts ? sumCategoryColumn(categoryCounts, 1) : DEFAULT_TOTAL);
  const defaultSel = formId >= 49 ? -1 : 0;
  return {
    explicitCategoryCounts: categoryCounts,
    explicitUnreadCounts: unreadCounts,
    hasExplicitUnlocked,
    hasExplicitTotal,
    explicitUnlocked,
    explicitTotal,
    unlocked,
    total,
    items: cloneItems(o.items ?? []),
    explicitFolders: Array.isArray(o.folders) ? cloneItems(o.folders) : null,
    folderIndex: normalizeIndex(o.folderIndex ?? 0),
    page: normalizeIndex(o.page ?? 0),
    bgmPlaying: o.bgmPlaying === true,
    playingIndex: 'playingIndex' in o ? normalizeOptionalIndex(o.playingIndex) : -1,
    selectedIndex: 'selectedIndex' in o ? normalizeSelection(o.selectedIndex, formId) : defaultSel,
  };
}

/** Build the derived view descriptor for Extra subforms 49-52. */
function buildSubformView(formId, state) {
  const folders = resolveExtraFolders(formId, state.explicitFolders, state.items);
  const activeFolder = folders.length > 0 ? Math.min(state.folderIndex, folders.length - 1) : 0;
  const folder = folders[activeFolder] ?? null;
  const filtered = folder ? folder.items : state.items;
  const start = state.page * 5;
  const listUnlocked = state.hasExplicitUnlocked
    ? state.explicitUnlocked
    : state.items.filter(isItemUnlocked).length;
  const listTotal = state.hasExplicitTotal && state.explicitTotal > 0
    ? state.explicitTotal
    : state.items.length;
  let pipTotal = listTotal;
  if (folder) pipTotal = folder.total > 0 ? folder.total : filtered.length;
  const arrowTotal = folder ? Math.max(folder.total, filtered.length) : listTotal;
  return {
    folders, folderIndex: activeFolder, filtered, start,
    unlocked: listUnlocked, total: listTotal, pipTotal, arrowTotal,
    selectedIndex: state.selectedIndex, playingIndex: state.playingIndex,
  };
}

/** Wire all Extra release-inside keypress and fallback `SPRITE_END` handlers. */
function wireExtraInputs(form, formId, o, actions) {
  const wireKeypress = (/** @type {number} */ reg, /** @type {() => void} */ action) => {
    form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
      if (!isReleaseIn(arg)) return false;
      action();
      return true;
    });
  };
  if (formId === 48) {
    setHidden(form.controlByReg(72), false);
    for (const [regText, info] of Object.entries(HUB_CATEGORY_BY_REG)) {
      const reg = Number(regText);
      setHidden(form.controlByReg(reg), false);
      wireKeypress(reg, () => {
        if (typeof o.onSelectCategory === 'function') {
          o.onSelectCategory({
            ...info, regIndex: reg, button: info.panel, targetFormId: info.formId, sourceFormId: 48,
          });
        }
      });
    }
  }
  const closeReg = CLOSE_BY_FORM[formId] ?? HUB_CLOSE_REG;
  setHidden(form.controlByReg(closeReg), false);
  wireKeypress(closeReg, () => {
    if (typeof o.onClose === 'function') o.onClose({ reason: 'cancel' });
  });
  if (formId === 49) {
    wireKeypress(REPLAY_REG, () => actions.replay('replay', 'ReplayBtn', REPLAY_REG));
  }
  if (formId === 52) {
    wireKeypress(PLAY_REG, () => actions.replay('play', 'SoundPlayBtn', PLAY_REG));
  }
  if (formId === 51) {
    wireKeypress(KAKAO_REG, () => actions.kakao());
  }
  for (const [regText, info] of Object.entries(SCROLL_BY_FORM[formId] ?? {})) {
    const reg = Number(regText);
    wireKeypress(reg, () => actions.scroll(info, reg));
  }
  (ROW_REGS_BY_FORM[formId] ?? []).forEach((reg, rowIndex) => {
    // Native lists poll the row panels during Draw. Register the authored
    // row rectangles as touch targets for the shared press/release path.
    const rowPanel = form.controlByReg(reg);
    if (rowPanel) rowPanel.idWord |= ROP5_ID_SELF_HIT;
    wireKeypress(reg, () => actions.selectItemAt(rowIndex, reg, 'row'));
  });
  for (const reg of FIRST_ROW_SUB_REGS[formId] ?? []) {
    wireKeypress(reg, () => actions.selectItemAt(0, reg, 'row'));
  }
  const regs = Array.isArray(form.regOrder) ? form.regOrder : [];
  regs.forEach((/** @type {any} */ _ctrl, index) => {
    form.setEventHandler(index, CFL_UI_EVENT.SPRITE_END, () => {
      if (typeof o.onClose === 'function') o.onClose({ reason: 'sprite-end' });
      return false;
    });
  });
}

/** Apply a `setState` patch to Extra adapter state. */
function applyExtraPatch(p, state, formId) {
  if ('categoryCounts' in p) {
    state.explicitCategoryCounts = normalizeCategoryCounts(p.categoryCounts);
    if (state.explicitCategoryCounts && !('unlocked' in p)) {
      state.unlocked = sumCategoryColumn(state.explicitCategoryCounts, 0);
    }
    if (state.explicitCategoryCounts && !('total' in p)) {
      state.total = sumCategoryColumn(state.explicitCategoryCounts, 1);
    }
  }
  if ('unlocked' in p) {
    state.hasExplicitUnlocked = true;
    state.explicitUnlocked = normalizeCount(p.unlocked);
    state.unlocked = state.explicitUnlocked;
  }
  if ('total' in p) {
    state.hasExplicitTotal = true;
    state.explicitTotal = normalizeCount(p.total);
    state.total = state.explicitTotal;
  }
  if ('unreadCounts' in p) state.explicitUnreadCounts = normalizeUnreadCounts(p.unreadCounts);
  if ('items' in p) state.items = cloneItems(p.items);
  if ('folders' in p) state.explicitFolders = Array.isArray(p.folders) ? cloneItems(p.folders) : null;
  if ('folderIndex' in p) state.folderIndex = normalizeIndex(p.folderIndex);
  if ('page' in p) state.page = normalizeIndex(p.page);
  if ('bgmPlaying' in p) state.bgmPlaying = p.bgmPlaying === true;
  if ('playingIndex' in p) state.playingIndex = normalizeOptionalIndex(p.playingIndex);
  if ('selectedIndex' in p) state.selectedIndex = normalizeSelection(p.selectedIndex, formId);
}

/** Snapshot Extra adapter state with copy semantics. */
function snapshotExtraState(formId, state) {
  const out = {
    formId,
    unlocked: state.unlocked,
    total: state.total,
    items: cloneItems(state.items),
    selectedIndex: state.selectedIndex,
  };
  if (state.explicitCategoryCounts !== null) {
    out.categoryCounts = state.explicitCategoryCounts.map((pair) => [pair[0], pair[1]]);
  }
  if (state.explicitUnreadCounts !== null) {
    out.unreadCounts = [...state.explicitUnreadCounts];
  }
  return out;
}

/**
 * Create an Extra hub adapter (Forms 48-52) over a fresh cfl-ui form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_47.bin`-`1_51.bin`
 * @param {{ surface?: any, formId?: number, unlocked?: number, total?: number, categoryCounts?: Array<[number, number] | { unlocked: number, total: number }> | null, unreadCounts?: number[] | null, items?: any[], folders?: any[] | null, folderIndex?: number, page?: number, bgmPlaying?: boolean, playingIndex?: number, selectedIndex?: number, onSelectCategory?: ((arg: any) => void) | null, onSelectItem?: ((arg: any) => void) | null, onReplay?: ((arg: any) => void) | null, onClose?: ((arg: any) => void) | null }} [opts]
 * @returns {{ form: any, formId: number, getState: () => any, setState: (patch: any) => void }}
 */
export function createCflUiExtraForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const formId = effectiveFormId(parsedForm, o.formId, 48);
  const subformCfg = EXTRA_SUBFORM_CONFIG[formId] ?? null;
  const form = createCflUiForm(parsedForm, { surface: o.surface, formId });
  const state = initExtraState(o, formId);

  const resolveCategoryCounts = () => (
    state.explicitCategoryCounts
      ? state.explicitCategoryCounts.map((pair) => [pair[0], pair[1]])
      : distributeUnlocked(state.unlocked, state.total)
  );
  const resolveUnreadCounts = () => (
    state.explicitUnreadCounts
      ? [...state.explicitUnreadCounts]
      : resolveCategoryCounts().map(([catUnlocked]) => catUnlocked)
  );
  const resolveSubformView = () => buildSubformView(formId, state);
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
  const selectedItem = () => cloneItem(state.items[state.selectedIndex] ?? null);
  const hasCard = () => formId === 49 && state.items[state.selectedIndex]?.artwork?.sheet === 'SET_12';
  const syncDetail = () => {
    if (formId === 52) {
      const playing = state.bgmPlaying && state.playingIndex >= 0;
      setHidden(form.controlByReg(83), playing);
      const anim = form.controlByReg(84);
      if (playing && anim?.isHidden()) anim.startWithRepeatMode(0);
      setHidden(anim, !playing);
      syncSpriteParentClip(anim);
      return;
    }
    if (formId !== 49) return;
    const card = hasCard();
    const item = state.items[state.selectedIndex];
    const skin = card && isItemUnlocked(item) ? ({ 29: 3, 28: 6, 27: 9 })[item.endingIcon] ?? 12 : 15;
    for (let reg = 3; reg <= 17; reg += 1) {
      const ctrl = form.controlByReg(reg);
      syncSpriteParentClip(ctrl);
      setHidden(ctrl, !card || reg !== skin);
      if (reg === skin) setHidden(ctrl?.parent, !card);
    }
    for (const reg of [18, 19, 20]) setHidden(form.controlByReg(reg), !card);
    const rule = form.controlByReg(18);
    for (const ctrl of rule?.children ?? []) syncSpriteParentClip(ctrl);
  };
  const footerSpecs = () => {
    const font = ROP5_FONT_SLOTS.slot1;
    const pct = percentOf(state.unlocked, state.total);
    return [
      {
        role: 'footerLabel', panel: 'ComplateRateText', text: '엑스트라 달성도',
        box: [390, 603, 341, 24], align: 'left', valign: 'middle', font,
        fill: '#0c84c8', outline: '#000000', clip: FOOTER_CLIP,
      },
      {
        role: 'footerRate', panel: 'ComplateRateText', text: `${pct}% (${state.unlocked}/${state.total})`,
        box: [547, 603, 341, 24], align: 'left', valign: 'middle', font,
        fill: '#84e4f5', outline: '#000000', clip: FOOTER_CLIP,
      },
    ];
  };
  const rowGeometry = () => (formId >= 51
    ? { x: 510, w: 420, clip: [...ROW_CLIP_LATE] }
    : { x: 580, w: 350, clip: [...ROW_CLIP_EARLY] });
  const detailSpecs = (/** @type {any} */ font) => {
    const item = state.items[state.selectedIndex] ?? null;
    if (!item) return [];
    if (hasCard()) {
      const open = isItemUnlocked(item);
      return [{
        role: 'detailTitle', panel: 'DetailTitle', text: open ? itemTitle(item) : '??????',
        box: [276, 148, 308, 50], align: 'center', valign: 'middle', font,
        fill: open ? '#9de2ff' : '#b6b6b6', outline: open ? '#246c69' : '#4a4a4a',
        clip: [122, 113, 308, 70],
      }, {
        role: 'detailDescription', panel: 'DetailMain', text: open ? itemDescription(item) : item.lockedHint,
        box: [276, 194, 308, 50], align: 'center', font, paintHeight: 235,
        fill: open ? '#01c2ee' : '#797979', outline: open ? '#083a43' : '#1a1a1a',
        clip: [122, 194, 308, 235],
      }];
    }
    const fill = itemFill(item);
    const title = itemTitle(item);
    const desc = itemDescription(item);
    const specs = [];
    if (formId === 49 || formId === 50) {
      if (title !== '') {
        specs.push({
          role: 'detailTitle', panel: 'DetailTitle', text: title,
          box: [122, 113, 308, 50], align: 'left', font,
          fill, outline: ITEM_OUTLINE, clip: [122, 113, 308, 70],
        });
      }
      if (desc !== '') {
        specs.push({
          role: 'detailDescription', panel: 'DetailMain', text: desc,
          box: [122, 194, 308, 235], align: 'left', font,
          fill, outline: ITEM_OUTLINE, clip: [122, 194, 308, 235],
        });
      }
      return specs;
    }
    if (desc !== '') {
      const geo = rowGeometry();
      specs.push({
        role: 'detailDescription', panel: 'DetailMain', text: desc,
        box: [geo.x, 217 + state.selectedIndex * 72, geo.w, 50], align: 'left', font,
        fill, outline: ITEM_OUTLINE, clip: geo.clip,
      });
    }
    return specs;
  };
  const notifySelectItem = (/** @type {any} */ regIndex, /** @type {string} */ kind) => {
    if (typeof o.onSelectItem !== 'function') return;
    o.onSelectItem({
      index: state.selectedIndex, item: selectedItem(),
      category: formId >= 49 ? formId - 49 : null, formId, regIndex, kind,
    });
  };
  const selectItemAt = (/** @type {number} */ index, /** @type {number} */ regIndex, /** @type {string} */ kind) => {
    state.selectedIndex = normalizeIndex(index);
    syncDetail();
    notifySelectItem(regIndex, kind);
  };
  wireExtraInputs(form, formId, o, {
    selectItemAt,
    kakao: () => {
      state.selectedIndex = normalizeIndex(state.selectedIndex);
      notifySelectItem(KAKAO_REG, 'kakao-story');
    },
    replay: (/** @type {string} */ kind, /** @type {string} */ panel, /** @type {number} */ regIndex) => {
      if (typeof o.onReplay === 'function') {
        o.onReplay({ kind, panel, index: state.selectedIndex, item: selectedItem(), regIndex, formId });
      }
    },
    scroll: (/** @type {any} */ info, /** @type {number} */ regIndex) => {
      const next = state.selectedIndex - info.dir;
      const maxIndex = state.items.length > 0 ? state.items.length - 1 : next;
      state.selectedIndex = Math.max(0, Math.min(maxIndex, next));
      notifySelectItem(regIndex, info.kind);
    },
  });
  form.setEventHandler(BACKDROP_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 0) emitBackdrop(arg, viewSize());
    return false;
  });
  if (formId === 48) {
    hydrateForm48Rest(form);
    syncForm48Badges(form, resolveUnreadCounts());
    wireForm48Counters(form, resolveCategoryCounts, resolveUnreadCounts);
    form.setEventHandler(FOOTER_PANEL_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage === 1) footerSpecs().forEach((spec) => paintTextSpec(arg, spec));
      return false;
    });
    showDrawPanel(form.controlByReg(FOOTER_PANEL_REG));
  }
  if (subformCfg) {
    const initialView = resolveSubformView();
    hydrateSubformRest(form, subformCfg, initialView.start, initialView.arrowTotal);
    wireSubformAppearHandlers(form, subformCfg);
    if (formId === 49) {
      const slide = form.controlByReg(59);
      setHidden(form.controlByReg(58), true);
      syncSpriteParentClip(slide);
      setHidden(slide, false);
      slide?.startWithRepeatMode(2);
    }
    syncDetail();
    wireSubformDraws(form, formId, subformCfg, {
      hasCard,
      getView: resolveSubformView,
      slot0,
      paintDetailTitle: (/** @type {any} */ arg) => {
        if (state.selectedIndex < 0) return;
        const spec = detailSpecs(slot0()).find((entry) => entry.role === 'detailTitle');
        if (spec) paintTextSpec(arg, spec);
      },
      paintDetailDesc: (/** @type {any} */ arg) => {
        if (state.selectedIndex < 0) return;
        const spec = detailSpecs(slot0()).find((entry) => entry.role === 'detailDescription');
        if (spec) paintTextSpec(arg, spec);
      },
    });
  }
  return {
    form,
    formId,
    getState: () => snapshotExtraState(formId, state),
    setState(patch) {
      const p = patch && typeof patch === 'object' ? patch : {};
      applyExtraPatch(p, state, formId);
      if (formId === 48) syncForm48Badges(form, resolveUnreadCounts());
      if (subformCfg) {
        syncDetail();
      const nextView = resolveSubformView();
        syncSubformArrows(form, subformCfg, nextView.start, nextView.arrowTotal);
      }
    },
  };
}
