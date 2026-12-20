// @ts-check
/** RoP5 `cfl-ui` hub adapter: RouteMap Form 43 (`1_42.bin`).
 *
 * A fresh `createCflUiForm` per call (non-singleton). Wiring regs are the
 * decoded `ROUTE_WIRING` rows in `ui/screens.js`: ExtraBtn 104, OptionBtn 107,
 * CollectionBtn 108 (keypress), and episode nodes on RouteMapArea (reg 5).
 *
 * Renders the full live dynamic Form 43 page in native Z-order with pure draw
 * (zero draw-time state mutation):
 * - Scaled `SET_72:0` (or active chapter BG) backdrop + `bgFadeAlpha` overlay
 *   on host reg 0 stage 0;
 * - Active chapter `SET_545:0` watermark (reg 1);
 * - Scaled `SET_460:37/38` shelf (regs 2/3) + `SET_470:0` vignette;
 * - Dynamic branching timeline on reg 5 (`SET_463` main/sub connectors 29..33
 *   with `spineStepFrom` ratios & surface culling, unclipped Part dividers
 *   `463:0+p`/`8+p` with `-98px` `ROUTE_PART_SHIFT_X` offset, `routeViewport`
 *   clip for chapter nodes, `463` emblems/focus `35->34`/frames `36/37/39`/
 *   `CLEAR` 50/`NEW` 51/`EXTRA` 58/`CONTINUE` 40/42/tap burst 57, `SET_471`
 *   portraits, `chainLockedMainNodes`, idle scroll reset, and per-node
 *   completion % via `505:19` + `505:20`);
 * - Social dock, left rail (`460:1->0` appear via `processTick`), top bar
 *   currencies (`1155:0`/`1155:2`/`1157:2`/`1157:3`), film recharge timer
 *   (`891:0` reg 33 + `1156:1/2` `HH:MM:SS` reg 34 when `film < maxFilm`),
 *   pressed sprite swaps (`ROUTE_PRESS_SWAPS`), corner unread badges (`SET_30`
 *   + `SET_32:1`), `SET_512` numeral (`1->0` via `processTick`), `460:30` crest,
 *   fading `1407:0` `HScrollBar` thumb (reg 88), top-bar Key HUD (`1183:9` +
 *   `1183:10` when `keyCount > 9`), and `fadeOutAlpha` overlay (reg 111).
 * @module ui/rop5/cfl-ui/forms/routemap-form
 */

import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from '../control.js';
import { createCflUiForm } from '../form.js';
import {
  cflUiAlphaByte,
  cflUiBlendMode,
  cflUiClipRect,
  paintCflUiSprite,
} from '../index.js';
import { ROP5_ID_HIDDEN, ROP5_ID_PLAYING } from '../../forms.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../../../core/sprite-anim.js';
import { describeRoP5Cut, describeRoP5Frame } from '../../../render/sprite.js';
import { ROP5_FONT_SLOTS, measureRop5Text, paintRop5TextBlock } from '../../../render/typography.js';

/**
 * @param {number} set
 * @param {number} data
 * @param {string} role
 * @param {string} [panel]
 */
function spriteEntry(set, data, role, panel) {
  return Object.freeze(panel ? { set, data, role, panel } : { set, data, role });
}

/** Native Form 43 (`1_42.bin`) rest art: chrome, resource bar, social dock, rails. */
export const ROP5_FORM43_HYDRATION = Object.freeze({
  panels: Object.freeze([
    'BGArea', 'ChapterTitle', 'RouteMapArea', 'HScrollBar', 'ShopTagArea',
    'InvitationBtn', 'FriendBtn', 'GiftBoxBtn',
    'FilmBuyBtn', 'TokenBuyBtn', 'CashBuyBtn', 'CPI_Icon',
    'ExtraBtn', 'ShopBtn', 'ReflashBtn', 'OptionBtn', 'CollectionBtn',
  ]),
  sprites: Object.freeze([
    spriteEntry(470, 0, 'form-background'),
    spriteEntry(460, 37, 'form-shelf'),
    spriteEntry(460, 0, 'form-rail'),
    spriteEntry(460, 30, 'form-banner'),
    spriteEntry(896, 0, 'form-card', 'InvitationBtn'),
    spriteEntry(896, 4, 'form-card', 'FriendBtn'),
    spriteEntry(896, 8, 'form-card', 'GiftBoxBtn'),
    spriteEntry(892, 0, 'form-card', 'FilmBuyBtn'),
    spriteEntry(893, 0, 'form-card', 'TokenBuyBtn'),
    spriteEntry(894, 0, 'form-card', 'CashBuyBtn'),
    spriteEntry(895, 0, 'form-resource-plus'),
    spriteEntry(1167, 0, 'form-card', 'CPI_Icon'),
    spriteEntry(460, 7, 'form-card', 'ExtraBtn'),
    spriteEntry(460, 26, 'form-card', 'ShopBtn'),
    spriteEntry(460, 3, 'form-card', 'ReflashBtn'),
    spriteEntry(460, 40, 'form-card', 'OptionBtn'),
    spriteEntry(460, 45, 'form-card', 'CollectionBtn'),
  ]),
  hideSets: Object.freeze([30]),
});

/** Sprite sets static preloading must warm for the RouteMap page. */
export const ROP5_ROUTE_REQUIRED_SETS = Object.freeze([
  72, 512, 470, 460, 461, 462, 463, 892, 893, 894, 895, 896, 1047, 1167,
  471, 545, 891,
]);

/** Standalone bitmap image sets warmed alongside `ROP5_ROUTE_REQUIRED_SETS`. */
export const ROP5_ROUTE_BITMAP_SETS = Object.freeze([
  1407, 1155, 1156, 1157, 505, 1183, 32,
]);

/** Exact standalone `(setNo, imgNo)` bitmap pairs warmed for Form 43. */
export const ROP5_ROUTE_BITMAP_IMAGES = Object.freeze([
  Object.freeze([1407, 0]), Object.freeze([1155, 0]), Object.freeze([1155, 2]),
  Object.freeze([1156, 1]), Object.freeze([1156, 2]), Object.freeze([1157, 2]),
  Object.freeze([1157, 3]), Object.freeze([505, 19]), Object.freeze([505, 20]),
  Object.freeze([1183, 9]), Object.freeze([1183, 10]), Object.freeze([32, 1]),
]);

const HOST_REG = 0;
const TITLE_REG = 1;
const SHELF_REST_REG = 2;
const SHELF_APPEAR_REG = 3;
const ROUTE_AREA_REG = 5;
const RAIL_APPEAR_REG = 25;
const FILM_NUM_REG = 30;
const MAX_FILM_NUM_REG = 31;
const FILM_SLASH_REG = 32;
const RECHARGE_BG_REG = 33;
const RECHARGE_TIME_REG = 34;
const TOKEN_NUM_REG = 43;
const CASH_NUM_REG = 52;
const NUMERAL_REG = 83;
const HSCROLL_REG = 88;
const EXTRA_REG = 104;
const OPTION_REG = 107;
const COLLECTION_REG = 108;
const OVERLAY_REG = 111;

const DEFAULT_BG_SET = 72;
const DEFAULT_NUM_SET = 512;
const DEFAULT_TITLE_SET = 545;
const EMBLEM_SET_NO = 463;
const PORTRAIT_SET_NO = 471;

const PART_KIND = 0;
const SUB_KIND = 2;
const EXTRA_KIND = 3;
const ROUTE_PART_SHIFT_X = -98;
const CONNECTOR_PART_DX = -117;
const CONNECTOR_W = 235;

const COMPLETION_SET_NO = 505;
const COMPLETION_DIGIT_IMG = 19;
const COMPLETION_PCT_IMG = 20;
const COMPLETION_DIGIT_W = 11;
const COMPLETION_DIGIT_H = 18;
const COMPLETION_STEP_X = 9;
const COMPLETION_PCT_W = 18;

const KEY_HUD_SET_NO = 1183;
const KEY_HUD_DIGIT_IMG = 9;
const KEY_HUD_PLUS_IMG = 10;
const KEY_HUD_X = 800;
const KEY_HUD_Y = 17;
const KEY_HUD_DIGIT_W = 20;
const KEY_HUD_DIGIT_H = 27;
const KEY_HUD_MAX_VAL = 99;

const RECHARGE_SET_NO = 1156;
const RECHARGE_COLON_IMG = 1;
const RECHARGE_DIGIT_IMG = 2;
const RECHARGE_DIGIT_W = 10;
const RECHARGE_DIGIT_H = 16;
const RECHARGE_COLON_W = 5;
const RECHARGE_Y = 29;

const BADGE_NUM_SET_NO = 32;
const BADGE_NUM_BASE_IMG = 1;
const BADGE_NUM_DIGIT_W = 11;
const BADGE_NUM_DIGIT_H = 16;
const BADGE_NUM_BOX_DX = 11;
const BADGE_NUM_BOX_DY = 9;

const SCROLLBAR_SET_NO = 1407;
const SCROLLBAR_IMG_NO = 0;

/** Pressed-variant swaps mapped directly to `1_42.bin` rest/appear/pressed regs. */
const ROUTE_PRESS_SWAPS = Object.freeze([
  Object.freeze({ panel: 'InvitationBtn', set: 896, rest: 0, pressed: 2, restReg: 6, appearReg: 7, pressedReg: 8, offlineFlag: null }),
  Object.freeze({ panel: 'FriendBtn', set: 896, rest: 4, pressed: 6, restReg: 10, appearReg: 11, pressedReg: 12, offlineFlag: null }),
  Object.freeze({ panel: 'GiftBoxBtn', set: 896, rest: 8, pressed: 10, restReg: 17, appearReg: 18, pressedReg: 19, offlineFlag: null }),
  Object.freeze({ panel: 'FilmBuyBtn', set: 892, rest: 0, pressed: 2, restReg: 27, appearReg: 28, pressedReg: 29, offlineFlag: null }),
  Object.freeze({ panel: 'TokenBuyBtn', set: 893, rest: 0, pressed: 2, restReg: 40, appearReg: 41, pressedReg: 42, offlineFlag: null }),
  Object.freeze({ panel: 'CashBuyBtn', set: 894, rest: 0, pressed: 2, restReg: 49, appearReg: 50, pressedReg: 51, offlineFlag: null }),
  Object.freeze({ panel: 'ExtraBtn', set: 460, rest: 7, pressed: 9, restReg: 57, appearReg: 58, pressedReg: 59, offlineFlag: null }),
  Object.freeze({ panel: 'ShopBtn', set: 460, rest: 26, pressed: 28, restReg: 64, appearReg: 65, pressedReg: 66, offlineFlag: null }),
  Object.freeze({ panel: 'ReflashBtn', set: 460, rest: 3, pressed: 5, restReg: 68, appearReg: 69, pressedReg: 70, offlineFlag: 'showReflashBtn' }),
  Object.freeze({ panel: 'OptionBtn', set: 460, rest: 40, pressed: 42, restReg: 72, appearReg: 73, pressedReg: 74, offlineFlag: null }),
  Object.freeze({ panel: 'CollectionBtn', set: 460, rest: 45, pressed: 47, restReg: 76, appearReg: 77, pressedReg: 78, offlineFlag: null }),
  Object.freeze({ panel: 'CPI_Icon', set: 1167, rest: 0, pressed: 2, restReg: 89, appearReg: 90, pressedReg: 91, offlineFlag: 'showCpiIcon' }),
]);

/** Form 43 corner unread badge panels in `[2-digit (30:0), 1-digit (30:1), 3-digit (30:2)]` order. */
const CORNER_BADGE_SPECS = Object.freeze({
  extra: Object.freeze({
    role: 'extra-unread-badge',
    panel: 'ExtraUnreadNum',
    childRegs: Object.freeze([61, 62, 63]),
  }),
  collection: Object.freeze({
    role: 'collection-unread-badge',
    panel: 'CollectionUnreadNum',
    childRegs: Object.freeze([80, 81, 82]),
  }),
});

/** Form 43 rest-visible regs (`routemap_hub_rest` tree order + reg 88/111 hosts). */
const REST_VISIBLE_REGS = Object.freeze([
  0, 1, 2, 5, 6, 10, 17, 24, 27, 30, 31, 32, 35, 39, 40,
  43, 44, 48, 49, 52, 53, 57, 64, 72, 76, 83, 84, 88, 111,
]);

/** Form 43 inactive hover/pressed/appear/disappear/offline regs. */
const REST_HIDDEN_REGS = Object.freeze([
  3, 4, 7, 8, 9, 11, 12, 13, 18, 19, 20, 25, 26, 28, 29,
  33, 34, 36, 37, 38, 41, 42, 45, 46, 47, 50, 51, 54, 55, 56,
  58, 59, 60, 65, 66, 67, 68, 69, 70, 71, 73, 74, 75, 77, 78, 79,
  85, 86, 87, 89, 90, 91, 92, 93, 94, 95, 96, 110,
]);

/** Child regs whose parent containers hold duplicate `SET_30` badge sprites. */
const DUP_BADGE_CHILD_REGS = Object.freeze([14, 15, 16, 21, 22, 23, 61, 62, 63, 80, 81, 82]);

/** Active Form 43 appear -> idle sprite reg pairs (offline buttons excluded). */
const APPEAR_PAIRS = Object.freeze([
  Object.freeze([3, 2]),
  Object.freeze([7, 6]),
  Object.freeze([11, 10]),
  Object.freeze([18, 17]),
  Object.freeze([25, 24]),
  Object.freeze([28, 27]),
  Object.freeze([36, 35]),
  Object.freeze([41, 40]),
  Object.freeze([45, 44]),
  Object.freeze([50, 49]),
  Object.freeze([54, 53]),
  Object.freeze([58, 57]),
  Object.freeze([65, 64]),
  Object.freeze([73, 72]),
  Object.freeze([77, 76]),
  Object.freeze([85, 84]),
]);

/** Sprite regs whose parent container rect defines their native clip (`1_42.bin`). */
const PARENT_CLIPPED_REGS = Object.freeze([
  6, 7, 8, 9, 10, 11, 12, 13, 17, 18, 19, 20,
  57, 58, 59, 60, 72, 73, 74, 75, 76, 77, 78, 79,
]);

/** Native `SET_32` resource counter layouts (`routemap_hub_rest` ops 40/41/47/52). */
const RESOURCE_NUM_SPECS = Object.freeze({
  film: Object.freeze({
    reg: FILM_NUM_REG, role: 'film-count', panel: 'FilmNum',
    setNo: 1155, baseImg: 0, plusImgIdx: 2, maxVal: 999,
    digitW: 12, digitH: 20, stepX: 12, align: 4, leadingZero: false,
    box: Object.freeze([509, 31, 48, 20]),
  }),
  maxFilm: Object.freeze({
    reg: MAX_FILM_NUM_REG, role: 'max-film-count', panel: 'MaxFilmNum',
    setNo: 1157, baseImg: 2, plusImgIdx: null, maxVal: null,
    digitW: 12, digitH: 20, stepX: 12, align: 1, leadingZero: false,
    box: Object.freeze([619, 31, 12, 20]),
  }),
  token: Object.freeze({
    reg: TOKEN_NUM_REG, role: 'token-count', panel: 'TokenNum',
    setNo: 1155, baseImg: 0, plusImgIdx: 2, maxVal: 99999,
    digitW: 12, digitH: 20, stepX: 12, align: 4, leadingZero: false,
    box: Object.freeze([711, 31, 72, 20]),
  }),
  cash: Object.freeze({
    reg: CASH_NUM_REG, role: 'cash-count', panel: 'CashNum',
    setNo: 1155, baseImg: 0, plusImgIdx: 2, maxVal: 999,
    digitW: 12, digitH: 20, stepX: 12, align: 4, leadingZero: false,
    box: Object.freeze([922, 31, 48, 20]),
  }),
});

/** @param {number} count @param {Record<number, number>} [overrides] */
function makeCuts(count, overrides) {
  const cuts = Array(count).fill(0);
  if (overrides) {
    for (const key of Object.keys(overrides)) cuts[Number(key)] = overrides[Number(key)];
  }
  return Object.freeze(cuts);
}

const ROUTE_ANIMATED_DATA = Object.freeze(new Set([34, 37, 40, 50, 51, 58]));
const ROUTE_ANIM_FALLBACK = Object.freeze({
  34: makeCuts(20),
  37: makeCuts(16),
  40: makeCuts(30, { 0: 20 }),
  50: makeCuts(20, { 0: 70 }),
  51: makeCuts(20, { 10: 10 }),
  58: makeCuts(20, { 0: 10 }),
});

/** @param {any} arg @returns {boolean} true only for a release-inside touch. */
function isReleaseIn(arg) {
  return arg?.touchType === CFL_UI_TOUCH_TYPE.RELEASE_IN;
}

/** @param {any} value @returns {number} non-negative integer count. */
function normalizeCount(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
}

/** @param {any} value @returns {number | null} positive integer set id, or null. */
function positiveSetId(value) {
  return Number.isInteger(value) && value > 0 ? value : null;
}

/** @param {any[]} values @returns {number | null} first finite number or null. */
function firstFinite(values) {
  for (const value of values) {
    if (Number.isFinite(value)) return Number(value);
  }
  return null;
}

/** @param {any} value @returns {{ x: number, y: number, w: number, h: number } | null} */
function rectLike(value) {
  if (!value || typeof value !== 'object') return null;
  const w = value.w ?? value.width;
  const h = value.h ?? value.height;
  if (![value.x, value.y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return null;
  return { x: value.x, y: value.y, w, h };
}

/** @param {any} value @returns {number} 0..1 alpha fraction (`0..1` or `0..100` pct). */
function alphaFraction(value) {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const frac = value <= 1 ? value : value / 100;
  return Math.max(0, Math.min(1, frac));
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

/** @param {any} form @returns {{ width: number, height: number }} live surface size. */
function viewSize(form) {
  const surf = form?.surface ?? { width: 960, height: 640 };
  return {
    width: Number.isFinite(surf.width) && surf.width > 0 ? Math.trunc(surf.width) : 960,
    height: Number.isFinite(surf.height) && surf.height > 0 ? Math.trunc(surf.height) : 640,
  };
}

/** @param {number} count @returns {number} badge variant data index (SET_30). */
function badgeDataIdx(count) {
  if (count >= 100) return 2;
  if (count >= 10) return 0;
  return 1;
}

/** @param {any} ctrl apply the parent container rect as `ctrl.clip` when valid. */
function applyParentClip(ctrl) {
  const rect = ctrl?.parent?.rect;
  if (!rect || !(rect.w > 0) || !(rect.h > 0)) return;
  ctrl.clip = { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
}

/** Native node kind (`0` part / `1` main / `2` sub / `3` extra) from any node shape. */
function rawNodeKind(node) {
  if (Number.isInteger(node?.nodeKind)) return node.nodeKind;
  if (Number.isInteger(node?.chapterKind)) return node.chapterKind;
  if (Number.isInteger(node?.kind)) return node.kind;
  if (node?.kind === 'part') return PART_KIND;
  if (node?.kind === 'sub') return SUB_KIND;
  if (node?.kind === 'extra') return EXTRA_KIND;
  if (node?.sub === true || node?.isSubChapter === true) return SUB_KIND;
  if (node?.kind === 'route-node' && Number.isInteger(node?.parentNodeIndex)) return SUB_KIND;
  return 1;
}

/** @param {any} node @returns {any} */
function routeStateName(node) {
  const state = node?.state;
  return typeof state === 'string' ? state.toUpperCase() : state;
}

/** @param {any} node @returns {boolean} */
function nodeLocked(node) {
  const state = routeStateName(node);
  return node?.locked === true || state === 1 || state === 'LOCKED';
}

/** @param {any} node @returns {boolean} */
function nodeCleared(node) {
  const state = routeStateName(node);
  return state === 3 || state === 'CLEARED';
}

/** @param {any} node @returns {boolean} */
function nodeNewOpen(node) {
  const state = routeStateName(node);
  return state === 2 || state === 'NEWOPEN';
}

/** @param {any} node @returns {boolean} */
function nodeVisible(node) {
  return node?.visible !== false;
}

/** @param {any} node @returns {boolean} */
function nodePlayable(node) {
  if (node?.playable === false || node?.playable === 0) return false;
  return rawNodeKind(node) !== PART_KIND && !nodeLocked(node);
}

/** @param {any} node @returns {{ x: number, y: number, w: number, h: number } | null} */
function paintRectOf(node) {
  return rectLike(node?.paintRect) ?? rectLike(node?.rect) ?? rectLike(node?.abs);
}

/** @param {{ x: number, y: number, w: number, h: number }} rect @returns {{ x: number, y: number }} */
function emblemCenter(rect) {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

/** @param {any} node @returns {{ x: number, y: number } | null} */
function nodeCenter(node) {
  const rect = paintRectOf(node);
  return rect ? emblemCenter(rect) : null;
}

/**
 * Default fresh EP.1 hub timeline model when no explicit `nodes` are supplied
 * (mirrors `routeNodeRows` for Part 0 + EP.1 open + EP.2/EP.3 locked).
 * @param {{ width: number, height: number }} view
 * @param {number} defaultCompletion
 * @returns {any[]}
 */
function buildDefaultRouteNodes(view, defaultCompletion) {
  const scaleX = view.width / 960;
  const clampedScale = Math.max(0.25, Math.min(1, scaleX));
  const leftRail = Math.max(16, Math.min(148, Math.round(148 * scaleX)));
  const tileW = Math.max(16, Math.round(154 * clampedScale));
  const yMain = Math.round(view.height * 0.5);
  const yTop = yMain - Math.floor(tileW / 2);
  const stepPart = Math.round(353 * scaleX);
  const stepMain = Math.round(314 * scaleX);
  const makeRect = (/** @type {number} */ x) => ({ x, y: yTop, w: tileW, h: tileW });
  return [
    {
      kind: 'route-node', nodeKind: PART_KIND, panel: 'RoutePart#0',
      nodeIndex: -1, partIdx: 0, state: 3, playable: false,
      visible: true, scrollX: 0, paintRect: makeRect(leftRail),
    },
    {
      kind: 'route-node', nodeKind: 1, panel: 'RouteNode#0',
      nodeIndex: 0, vectorIndex: 0, chapter: 0, faceSet: PORTRAIT_SET_NO, faceIdx: 0,
      state: 0, playable: true, isFocus: true, completion: defaultCompletion,
      visible: true, scrollX: 0, paintRect: makeRect(leftRail + stepPart),
    },
    {
      kind: 'route-node', nodeKind: 1, panel: 'RouteNode#1',
      nodeIndex: 1, vectorIndex: 1, chapter: 1, faceSet: PORTRAIT_SET_NO, faceIdx: 1,
      state: 1, playable: false, completion: 0,
      visible: true, scrollX: 0, paintRect: makeRect(leftRail + stepPart + stepMain),
    },
    {
      kind: 'route-node', nodeKind: 1, panel: 'RouteNode#2',
      nodeIndex: 2, vectorIndex: 2, chapter: 2, faceSet: PORTRAIT_SET_NO, faceIdx: 2,
      state: 1, playable: false, completion: 0,
      visible: false, scrollX: 0, paintRect: makeRect(leftRail + stepPart + stepMain * 2),
    },
  ];
}

/** @param {{ node: any, index: number }} a @param {{ node: any, index: number }} b @returns {number} */
function compareTimelineNodes(a, b) {
  const ax = paintRectOf(a.node)?.x ?? Number.MAX_SAFE_INTEGER;
  const bx = paintRectOf(b.node)?.x ?? Number.MAX_SAFE_INTEGER;
  if (ax !== bx) return ax - bx;
  const aPart = rawNodeKind(a.node) === PART_KIND ? 0 : 1;
  const bPart = rawNodeKind(b.node) === PART_KIND ? 0 : 1;
  return aPart !== bPart ? aPart - bPart : a.index - b.index;
}

/** Native timeline order: by paint x, Part medallion before its chapter node. */
function orderedTimelineNodes(nodes) {
  return nodes
    .map((/** @type {any} */ node, /** @type {number} */ index) => ({ node, index }))
    .sort(compareTimelineNodes)
    .map((/** @type {{ node: any }} */ entry) => entry.node);
}

/**
 * Sequential-chain lock: the first uncleared main chapter is playable; later
 * uncleared mains with zero recorded progress lock behind it.
 * @param {any[]} nodes @returns {Set<any>}
 */
function chainLockedMainNodes(nodes) {
  const mains = orderedTimelineNodes(
    nodes.filter((node) => paintRectOf(node) && rawNodeKind(node) !== PART_KIND && rawNodeKind(node) !== SUB_KIND),
  );
  const firstUncleared = mains.findIndex((node) => !nodeCleared(node));
  const locked = new Set();
  if (firstUncleared < 0) return locked;
  for (let i = firstUncleared + 1; i < mains.length; i += 1) {
    const node = mains[i];
    const completion = Number.isFinite(node?.completion) ? Math.trunc(node.completion) : 0;
    if (!nodeCleared(node) && completion === 0) locked.add(node);
  }
  return locked;
}

/** @param {any[]} nodes @returns {(node: any) => boolean} */
function makePlayableOf(nodes) {
  const locked = chainLockedMainNodes(nodes);
  return (node) => nodePlayable(node) && !locked.has(node);
}

/** Resolve active scroll alpha (`0..100`) from explicit lane or drag state. */
function routeScrollAlphaOf(state) {
  if (Number.isFinite(state.scrollAlpha)) {
    return Math.max(0, Math.min(100, state.scrollAlpha));
  }
  return state.dragging ? 100 : 0;
}

/**
 * Resolve effective timeline nodes for the current scroll offset, applying
 * idle scroll reset when the current uncleared main already sits inside the
 * unscrolled viewport and no drag/scroll fade is live.
 * @param {any} state @param {any[]} nodes @param {{ width: number, height: number }} view
 * @returns {any[]}
 */
function resolveScrolledNodes(state, nodes, view) {
  const scrollAlpha = routeScrollAlphaOf(state);
  const idle = !(scrollAlpha > 0) && !state.dragging;
  const mains = orderedTimelineNodes(
    nodes.filter((node) => paintRectOf(node) && rawNodeKind(node) !== PART_KIND && rawNodeKind(node) !== SUB_KIND),
  );
  const current = mains.find((node) => !nodeCleared(node));
  let targetScroll = Number.isFinite(state.scrollX) ? state.scrollX : 0;
  if (idle && current) {
    const rect = paintRectOf(current);
    const rowScroll = Number.isFinite(current.scrollX) ? current.scrollX : 0;
    const effectiveScroll = rowScroll > 0 ? rowScroll : targetScroll;
    if (rect && effectiveScroll > 0) {
      const vp = rectLike(state.routeViewport) ?? rectLike(current.viewport) ?? { x: 148, w: Math.max(40, view.width - 148) };
      const unscrolledCenter = rect.x + rowScroll + rect.w / 2;
      if (unscrolledCenter >= vp.x && unscrolledCenter <= vp.x + vp.w) targetScroll = 0;
    }
  }
  return nodes.map((node) => {
    const rect = paintRectOf(node);
    if (!rect) return node;
    const rowScroll = Number.isFinite(node.scrollX) ? node.scrollX : 0;
    const dx = rowScroll - targetScroll;
    if (dx === 0) return node;
    const nextX = rect.x + dx;
    const vp = rectLike(state.routeViewport) ?? rectLike(node.viewport) ?? { x: 0, w: view.width };
    const vis = nextX + rect.w > vp.x && nextX < Math.max(vp.x + vp.w, view.width);
    return { ...node, paintRect: { ...rect, x: nextX }, scrollX: targetScroll, visible: vis };
  });
}

/** Native `-98px` visual timeline offset when the timeline begins with Part 0. */
function timelineShiftX(nodes, view) {
  const painted = nodes.filter((node) => paintRectOf(node));
  const first = orderedTimelineNodes(painted)[0];
  if (!first || rawNodeKind(first) !== PART_KIND) return 0;
  return Math.round(ROUTE_PART_SHIFT_X * (view.width / 960));
}

/** @param {any} node @param {number} shiftX @returns {{ x: number, y: number } | null} */
function visualNodeCenter(node, shiftX) {
  const center = nodeCenter(node);
  return center ? { x: center.x + shiftX, y: center.y } : null;
}

/** @param {any} state @param {any} node @returns {boolean} */
function nodeIsPressed(state, node) {
  if (node?.pressed === true) return true;
  const pressed = state?.pressedPanel;
  if (pressed == null) return false;
  if (pressed === node?.panel) return true;
  return Number.isInteger(node?.nodeIndex) && String(pressed) === String(node.nodeIndex);
}

/** @param {any} state @param {any} node @returns {boolean} */
function nodeIsHovered(state, node) {
  if (node?.hovered === true || node?.isHovered === true) return true;
  const hover = state?.hoveredPanel;
  return hover != null && node?.panel != null && String(hover) === String(node.panel);
}

/** @param {any} node @param {any} state @returns {boolean} */
function isMarkedActiveNode(node, state) {
  if (!node || typeof node !== 'object') return false;
  if (node.selected === true || node.current === true || node.isSelected === true || node.isCurrent === true || node.active === true) {
    return true;
  }
  return nodeIsPressed(state, node);
}

/** @param {any[]} nodes @param {any} state @param {(node: any) => boolean} playableOf @returns {any} */
function findFocusedPlayableNode(nodes, state, playableOf) {
  if (Number.isInteger(state?.focusIdx)) {
    const byFocus = nodes.find((node) => nodeVisible(node) && playableOf(node)
      && (node?.nodeIndex === state.focusIdx || node?.chapter === state.focusIdx));
    if (byFocus) return byFocus;
  }
  return nodes.find((node) => node?.isFocus === true && nodeVisible(node) && playableOf(node)) ?? null;
}

/** @param {any[]} nodes @param {any} state @returns {any} */
function findActiveRouteNode(nodes, state) {
  if (!Array.isArray(nodes) || nodes.length === 0) return null;
  const playableOf = makePlayableOf(nodes);
  const marked = nodes.find((node) => isMarkedActiveNode(node, state));
  if (marked) return marked;
  const focused = findFocusedPlayableNode(nodes, state, playableOf);
  if (focused) return focused;
  const currentMain = nodes.find((node) => rawNodeKind(node) !== SUB_KIND && !nodeCleared(node) && playableOf(node));
  if (currentMain) return currentMain;
  const current = nodes.find((node) => node?.state === 0 && playableOf(node));
  if (current) return current;
  return nodes.find((node) => playableOf(node)) ?? nodes[0];
}

/**
 * Resolve active BG / chapter numeral / chapter title sprite sets from explicit
 * overrides, hovered/selected/active nodes, and EP.1 defaults (72/512/545).
 * @param {any} state @param {any[]} nodes
 * @returns {{ bgSetNo: number, numSetNo: number, titleSetNo: number }}
 */
function resolveDynamicSpriteSets(state, nodes) {
  const active = findActiveRouteNode(nodes, state);
  const hovered = nodes.find((node) => nodeIsHovered(state, node)) ?? null;
  const bgSetNo = state.explicitBgSetNo
    ?? positiveSetId(active?.bgSpriteSet)
    ?? DEFAULT_BG_SET;
  const numSetNo = state.explicitNumSetNo
    ?? positiveSetId(active?.numSpriteSet)
    ?? DEFAULT_NUM_SET;
  const titleSetNo = state.explicitTitleSetNo
    ?? positiveSetId(hovered?.titleSpriteSet)
    ?? positiveSetId(active?.titleSpriteSet)
    ?? DEFAULT_TITLE_SET;
  return { bgSetNo, numSetNo, titleSetNo };
}

/**
 * Compute all sprite sets to warm for a Form 43 live snapshot (Wave 1b helper).
 * @param {any} [snapshot]
 * @returns {number[]}
 */
export function rop5RouteRequiredSets(snapshot = null) {
  const out = new Set(ROP5_ROUTE_REQUIRED_SETS);
  const src = snapshot && typeof snapshot === 'object' ? snapshot : {};
  const nodes = Array.isArray(src.nodes) ? src.nodes : (Array.isArray(src.nodeRows) ? src.nodeRows : []);
  const extras = [
    src.bgSetNo, src.bgSpriteSet, src.numSetNo, src.numSpriteSet,
    src.titleSetNo, src.titleSpriteSet,
  ];
  for (const id of extras) {
    const pos = positiveSetId(id);
    if (pos !== null) out.add(pos);
  }
  for (const node of nodes) {
    for (const field of ['bgSpriteSet', 'numSpriteSet', 'titleSpriteSet', 'faceSet', 'portraitSet']) {
      const pos = positiveSetId(node?.[field]);
      if (pos !== null) out.add(pos);
    }
  }
  return [...out];
}

/** Resolve `{ w, h }` dimensions for one sprite frame part image, or null. */
function spriteImageDims(assets, setNo, imageNo) {
  const raw = assets.spriteImage?.(setNo, imageNo) ?? assets.imageAt?.(setNo, imageNo) ?? null;
  if (!raw) return null;
  const drawable = typeof raw === 'object' && 'drawable' in raw ? raw.drawable : raw;
  const w = drawable?.width ?? drawable?.w;
  const h = drawable?.height ?? drawable?.h;
  return drawable && w > 0 && h > 0 ? { w, h } : null;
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
    images.set(part.image, spriteImageDims(assets, setNo, part.image));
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
  return paintCflUiSprite(arg?.ctx ?? null, arg?.assets ?? null, setNo, dataIdx, cutIdx, pt, {
    ...opts, form: arg?.form ?? null, traceSink: sink,
  });
}

/** Resolve an image entry (`{ drawable, w, h }`) from the optional asset adapter. */
function resolveImageEntry(assets, setNo, imgNo) {
  if (!assets || typeof assets.imageAt !== 'function') return null;
  try {
    const raw = assets.imageAt(setNo, imgNo);
    if (!raw) return null;
    const drawable = typeof raw === 'object' && 'drawable' in raw ? raw.drawable : raw;
    const w = Number.isFinite(raw.w) ? raw.w : (drawable?.width ?? drawable?.w ?? 0);
    const h = Number.isFinite(raw.h) ? raw.h : (drawable?.height ?? drawable?.h ?? 0);
    return { drawable, w: Math.trunc(w), h: Math.trunc(h) };
  } catch {
    return null;
  }
}

/** Paint + emit a full-surface black fade overlay rect when `alphaValue > 0`. */
function paintOverlayRect(arg, view, alphaValue, role, panel) {
  const alpha = alphaFraction(alphaValue);
  if (!(alpha > 0)) return;
  const ctx2d = arg?.ctx ?? null;
  if (ctx2d && typeof ctx2d.fillRect === 'function') {
    const prevAlpha = ctx2d.globalAlpha;
    ctx2d.fillStyle = '#000000';
    ctx2d.globalAlpha = alpha;
    try {
      ctx2d.fillRect(0, 0, view.width, view.height);
    } finally {
      ctx2d.globalAlpha = prevAlpha;
    }
  }
  if (typeof arg?.traceSink !== 'function') return;
  const clip = cflUiClipRect([0, 0, view.width, view.height], arg?.form ?? null);
  arg.traceSink({
    kind: 'rect',
    formId: arg?.form?.formId ?? null,
    role,
    panel,
    box: [0, 0, view.width, view.height],
    rect: { x: 0, y: 0, w: view.width, h: view.height },
    x: 0, y: 0, w: view.width, h: view.height,
    color: '#000000',
    alpha: cflUiAlphaByte(alpha),
    blend: cflUiBlendMode(null),
    flip: false,
    clip,
  });
}

/** Compute native integer-zoom backdrop geometry for `SET_72:0`. */
function bgZoomLayout(view) {
  const zoomPct = Math.max(1, Math.floor((view.height * 100) / 768));
  const scale = zoomPct / 100;
  const tileW = Math.max(1, Math.round(512 * scale));
  const originX = Math.trunc((view.width - tileW * 3) / 2);
  return { scale, tileW, originX };
}

/** Paint `SET_72:0` scaled through Canvas2D transform when available. */
function paintScaledBgSprite(ctx2d, arg, bgSetNo, layout, clip) {
  const canScale = Boolean(ctx2d && typeof ctx2d.save === 'function'
    && typeof ctx2d.scale === 'function' && typeof ctx2d.restore === 'function');
  const scaledPt = canScale ? { x: Math.ceil(layout.originX / layout.scale), y: 1 } : { x: layout.originX, y: 1 };
  const sink = typeof arg?.traceSink === 'function' ? (/** @type {any} */ op) => {
    const col = Math.trunc((op.x - scaledPt.x) / 512);
    const row = Math.trunc((op.y - scaledPt.y) / 512);
    arg.traceSink({
      ...op,
      x: layout.originX + col * layout.tileW,
      y: 1 + row * layout.tileW,
      w: Math.round(op.w * layout.scale),
      h: Math.round(op.h * layout.scale),
      clip,
    });
  } : null;
  if (!canScale) {
    return paintCflUiSprite(ctx2d, arg?.assets ?? null, bgSetNo, 0, 0, scaledPt, {
      traceSink: sink, form: arg?.form ?? null, clip, role: 'backdrop', panel: 'BGArea',
    });
  }
  ctx2d.save();
  try {
    ctx2d.scale(layout.scale, layout.scale);
    return paintCflUiSprite(ctx2d, arg?.assets ?? null, bgSetNo, 0, 0, scaledPt, {
      traceSink: sink, form: arg?.form ?? null, role: 'backdrop', panel: 'BGArea',
    });
  } finally {
    ctx2d.restore();
  }
}

/** Paint the panoramic `SET_72:0` backdrop at native integer zoom + bg fade cover. */
function paintBgLayer(arg, state, view) {
  const layout = bgZoomLayout(view);
  const clip = cflUiClipRect([0, 0, view.width, view.height], arg?.form ?? null);
  const ctx2d = arg?.ctx ?? null;
  const painted = paintScaledBgSprite(ctx2d, arg, state.bgSetNo, layout, clip);
  if (painted === 0 && arg?.assets && ctx2d && typeof ctx2d.fillRect === 'function') {
    ctx2d.fillStyle = '#000000';
    ctx2d.fillRect(0, 0, view.width, view.height);
  }
  const coverAlpha = state.railAppearing ? 100 : state.bgFadeAlpha;
  if (coverAlpha > 0) paintOverlayRect(arg, view, coverAlpha, 'route-bg-fade', 'BGArea');
}

/** Resolve formatted digit text and aligned start X for a bitmap decimal strip. */
function bitmapDigitLayout(spec, value, drawRect) {
  const raw = Math.max(0, Math.trunc(value));
  const overflow = Number.isFinite(spec.maxVal) && raw > spec.maxVal;
  const rawText = String(overflow ? Math.trunc(spec.maxVal) : raw);
  const text = Number.isInteger(spec.minDigits) && spec.minDigits > rawText.length
    ? rawText.padStart(spec.minDigits, '0')
    : rawText;
  const digitWide = text.length > 0 ? (text.length - 1) * spec.stepX + spec.digitW : 0;
  const plusWide = overflow && Number.isFinite(spec.plusImgIdx) ? spec.digitW : 0;
  const totalW = digitWide + plusWide;
  let startX = drawRect[0];
  if ((spec.align & 4) !== 0) startX = drawRect[0] + drawRect[2] - totalW;
  else if ((spec.align & 2) !== 0) startX = Math.trunc(drawRect[0] + (drawRect[2] - totalW) / 2);
  return { text, overflow, digitWide, startX };
}

/** Paint a bitmap decimal strip (with optional minDigits zero-pad and overflow `+`). */
function paintBitmapDigits(ctx2d, assets, spec, value, drawRect) {
  if (!ctx2d || typeof ctx2d.drawImage !== 'function') return;
  const strip = resolveImageEntry(assets, spec.setNo, spec.baseImg)?.drawable ?? null;
  if (!strip) return;
  const layout = bitmapDigitLayout(spec, value, drawRect);
  for (let i = 0; i < layout.text.length; i += 1) {
    const digit = layout.text.charCodeAt(i) - 0x30;
    if (digit < 0 || digit > 9) continue;
    ctx2d.drawImage(
      strip, digit * spec.digitW, 0, spec.digitW, spec.digitH,
      layout.startX + i * spec.stepX, drawRect[1], spec.digitW, spec.digitH,
    );
  }
  if (layout.overflow && Number.isFinite(spec.plusImgIdx)) {
    const plus = resolveImageEntry(assets, spec.setNo, spec.plusImgIdx)?.drawable ?? null;
    if (plus) ctx2d.drawImage(plus, layout.startX + layout.digitWide, drawRect[1]);
  }
}

/** Paint + emit one canonical standalone image glyph. */
function emitGlyphImage(arg, spec) {
  const entry = resolveImageEntry(arg?.assets, spec.setNo, spec.imgNo);
  const w = entry && entry.w > 0 ? entry.w : spec.w;
  const h = entry && entry.h > 0 ? entry.h : spec.h;
  if (entry?.drawable && arg?.ctx && typeof arg.ctx.drawImage === 'function') {
    arg.ctx.drawImage(entry.drawable, spec.x, spec.y, w, h);
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'image',
    formId: arg?.form?.formId ?? null,
    role: spec.role,
    panel: spec.panel,
    setNo: spec.setNo,
    imgNo: spec.imgNo,
    x: spec.x, y: spec.y, w, h,
    srcRect: [0, 0, w, h],
    alpha: cflUiAlphaByte(spec.alpha ?? 1),
    blend: cflUiBlendMode(null),
    flip: false,
    align: spec.align,
    clip: cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null),
  });
}

/** Paint + emit one native `SET_32` resource counter (`1155:0` / `1157:2`). */
function emitResourceNumber(arg, spec, value) {
  const normalized = normalizeCount(value);
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  paintBitmapDigits(arg?.ctx ?? null, arg?.assets ?? null, spec, normalized, clip);
  if (typeof arg?.traceSink !== 'function') return;
  const [x, y, w, h] = spec.box;
  arg.traceSink({
    kind: 'number',
    formId: arg?.form?.formId ?? null,
    role: spec.role,
    panel: spec.panel,
    box: [x, y, w, h],
    rect: { x, y, w, h },
    x, y, w, h,
    value: normalized,
    setNo: spec.setNo,
    baseImg: spec.baseImg,
    digits: 1,
    align: spec.align,
    leadingZero: spec.leadingZero,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip,
  });
}

/** Paint + emit one native Form 43 `SET_32:1` corner unread badge number op. */
function emitCornerBadgeNumber(arg, spec, value) {
  const count = normalizeCount(value);
  if (count <= 0) return;
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  paintBitmapDigits(arg?.ctx ?? null, arg?.assets ?? null, {
    setNo: BADGE_NUM_SET_NO, baseImg: BADGE_NUM_BASE_IMG,
    digitW: BADGE_NUM_DIGIT_W, digitH: BADGE_NUM_DIGIT_H, stepX: BADGE_NUM_DIGIT_W, align: 0,
  }, count, clip);
  if (typeof arg?.traceSink !== 'function') return;
  const box = [clip[0] + BADGE_NUM_BOX_DX, clip[1] + BADGE_NUM_BOX_DY, clip[2], clip[3]];
  arg.traceSink({
    kind: 'number',
    formId: arg?.form?.formId ?? null,
    role: spec.role,
    panel: spec.panel,
    box,
    rect: { x: box[0], y: box[1], w: box[2], h: box[3] },
    x: box[0], y: box[1], w: box[2], h: box[3],
    value: count,
    setNo: BADGE_NUM_SET_NO,
    baseImg: BADGE_NUM_BASE_IMG,
    digits: 1,
    align: 2,
    leadingZero: false,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip,
  });
}

/** Paint + emit one `HH:MM:SS` two-digit pair for the film recharge timer. */
function emitRechargePair(arg, x, value, role) {
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  paintBitmapDigits(arg?.ctx ?? null, arg?.assets ?? null, {
    setNo: RECHARGE_SET_NO, baseImg: RECHARGE_DIGIT_IMG,
    digitW: RECHARGE_DIGIT_W, digitH: RECHARGE_DIGIT_H, stepX: RECHARGE_DIGIT_W,
    align: 1, minDigits: 2,
  }, value, [x, RECHARGE_Y, RECHARGE_DIGIT_W * 2, RECHARGE_DIGIT_H]);
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'number',
    formId: arg?.form?.formId ?? null,
    role,
    panel: 'FilmRechargeTimer',
    box: [x, RECHARGE_Y, RECHARGE_DIGIT_W * 2, RECHARGE_DIGIT_H],
    rect: { x, y: RECHARGE_Y, w: RECHARGE_DIGIT_W * 2, h: RECHARGE_DIGIT_H },
    x, y: RECHARGE_Y, w: RECHARGE_DIGIT_W * 2, h: RECHARGE_DIGIT_H,
    value,
    setNo: RECHARGE_SET_NO,
    baseImg: RECHARGE_DIGIT_IMG,
    digits: 2,
    align: 1,
    leadingZero: true,
    alpha: cflUiAlphaByte(1),
    blend: cflUiBlendMode(null),
    flip: false,
    clip,
  });
}

/** Paint + emit the `HH:MM:SS` film recharge countdown on reg 34 (`1156:1/2`). */
function emitRechargeTimer(arg, seconds) {
  const total = Math.max(0, Math.min(359999, Math.trunc(Number.isFinite(seconds) ? seconds : 0)));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  emitRechargePair(arg, 323, hours, 'film-recharge-hours');
  emitGlyphImage(arg, {
    role: 'film-recharge-colon', panel: 'FilmRechargeTimer',
    setNo: RECHARGE_SET_NO, imgNo: RECHARGE_COLON_IMG,
    x: 343, y: RECHARGE_Y, w: RECHARGE_COLON_W, h: RECHARGE_DIGIT_H, align: 9,
  });
  emitRechargePair(arg, 348, minutes, 'film-recharge-minutes');
  emitGlyphImage(arg, {
    role: 'film-recharge-colon', panel: 'FilmRechargeTimer',
    setNo: RECHARGE_SET_NO, imgNo: RECHARGE_COLON_IMG,
    x: 368, y: RECHARGE_Y, w: RECHARGE_COLON_W, h: RECHARGE_DIGIT_H, align: 9,
  });
  emitRechargePair(arg, 373, secs, 'film-recharge-seconds');
}

/** Compute `1407:0` HScrollBar thumb rect from current scroll metrics. */
function scrollbarThumbLayout(state, view, entry) {
  const maxScroll = Math.max(0, Number.isFinite(state.scrollMax) ? state.scrollMax : 0);
  const rawX = Number.isFinite(state.scrollX) ? state.scrollX : 0;
  const clampedX = maxScroll > 0 ? Math.max(0, Math.min(maxScroll, rawX)) : Math.max(0, rawX);
  const w = entry.w > 0 ? entry.w : 100;
  const h = entry.h > 0 ? entry.h : 10;
  const x = maxScroll > 0 ? Math.trunc((clampedX * (view.width - w)) / maxScroll) : 0;
  return { x, y: view.height - 13, w, h };
}

/** Paint + emit the fading `1407:0` bottom HScrollBar pill thumb on reg 88. */
function emitScrollbarThumb(arg, state, view) {
  const alphaPct = routeScrollAlphaOf(state);
  if (!(alphaPct > 0)) return;
  const entry = resolveImageEntry(arg?.assets, SCROLLBAR_SET_NO, SCROLLBAR_IMG_NO);
  if (!entry?.drawable) return;
  const rect = scrollbarThumbLayout(state, view, entry);
  const alpha01 = alphaPct / 100;
  const ctx2d = arg?.ctx ?? null;
  if (ctx2d && typeof ctx2d.drawImage === 'function') {
    const prev = ctx2d.globalAlpha;
    ctx2d.globalAlpha = alpha01;
    try {
      ctx2d.drawImage(entry.drawable, rect.x, rect.y);
    } finally {
      ctx2d.globalAlpha = prev;
    }
  }
  if (typeof arg?.traceSink !== 'function') return;
  arg.traceSink({
    kind: 'image',
    formId: arg?.form?.formId ?? null,
    role: 'route-scrollbar-thumb',
    panel: 'HScrollBar',
    setNo: SCROLLBAR_SET_NO,
    imgNo: SCROLLBAR_IMG_NO,
    x: rect.x, y: rect.y, w: rect.w, h: rect.h,
    srcRect: [0, 0, rect.w, rect.h],
    alpha: cflUiAlphaByte(alpha01),
    blend: cflUiBlendMode(null),
    flip: false,
    align: 0,
    clip: cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null),
  });
}

/**
 * Top-bar Key HUD (`1183:9` digits + `1183:10` `+` glyph at `(800, 17)`):
 * emits only when `keyCount > 9`, showing `min(99, keyCount - 10)` plus `+`
 * when `keyCount - 10 >= 99`.
 */
function emitKeyHud(arg, keyCount) {
  if (!Number.isFinite(keyCount) || keyCount <= 9) return;
  const extra = Math.max(0, Math.trunc(keyCount) - 10);
  const value = Math.min(KEY_HUD_MAX_VAL, extra);
  const overflow = extra >= KEY_HUD_MAX_VAL;
  const text = String(value);
  const displayText = overflow ? '99+' : text;
  const digitsW = text.length * KEY_HUD_DIGIT_W;
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  paintBitmapDigits(arg?.ctx ?? null, arg?.assets ?? null, {
    setNo: KEY_HUD_SET_NO, baseImg: KEY_HUD_DIGIT_IMG,
    digitW: KEY_HUD_DIGIT_W, digitH: KEY_HUD_DIGIT_H, stepX: KEY_HUD_DIGIT_W, align: 1,
  }, value, [KEY_HUD_X, KEY_HUD_Y, digitsW, KEY_HUD_DIGIT_H]);
  if (typeof arg?.traceSink === 'function') {
    arg.traceSink({
      kind: 'number',
      formId: arg?.form?.formId ?? null,
      role: 'key-hud',
      panel: 'KeyHud',
      value,
      rawKeyCount: Math.trunc(keyCount),
      maxVal: KEY_HUD_MAX_VAL,
      displayText,
      text: displayText,
      setNo: KEY_HUD_SET_NO,
      baseImg: KEY_HUD_DIGIT_IMG,
      digits: text.length,
      box: [KEY_HUD_X, KEY_HUD_Y, digitsW, KEY_HUD_DIGIT_H],
      rect: { x: KEY_HUD_X, y: KEY_HUD_Y, w: digitsW, h: KEY_HUD_DIGIT_H },
      x: KEY_HUD_X, y: KEY_HUD_Y, w: digitsW, h: KEY_HUD_DIGIT_H,
      align: 1,
      leadingZero: false,
      alpha: cflUiAlphaByte(1),
      blend: cflUiBlendMode(null),
      flip: false,
      clip,
    });
  }
  if (overflow) {
    emitGlyphImage(arg, {
      role: 'key-hud-plus', panel: 'KeyHud',
      setNo: KEY_HUD_SET_NO, imgNo: KEY_HUD_PLUS_IMG,
      x: KEY_HUD_X + digitsW, y: KEY_HUD_Y, w: KEY_HUD_DIGIT_W, h: KEY_HUD_DIGIT_H, align: 9,
    });
  }
}

/** Paint + emit per-node completion % (`505:19` + `505:20` at `(cx, cy + 40)`). */
function emitNodeCompletion(arg, node, center, value) {
  const shown = Math.max(0, Math.trunc(value));
  const digits = String(shown);
  const digitsW = digits.length * COMPLETION_STEP_X;
  const totalW = digitsW + COMPLETION_PCT_W;
  const startX = Math.round(center.x) - Math.floor(totalW / 2);
  const y = Math.round(center.y) + 40;
  const clip = cflUiClipRect(arg?.clip ?? arg?.sender ?? null, arg?.form ?? null);
  paintBitmapDigits(arg?.ctx ?? null, arg?.assets ?? null, {
    setNo: COMPLETION_SET_NO, baseImg: COMPLETION_DIGIT_IMG,
    digitW: COMPLETION_DIGIT_W, digitH: COMPLETION_DIGIT_H, stepX: COMPLETION_STEP_X, align: 1,
  }, shown, [startX, y, digitsW, COMPLETION_DIGIT_H]);
  if (typeof arg?.traceSink === 'function') {
    arg.traceSink({
      kind: 'number',
      formId: arg?.form?.formId ?? null,
      role: 'node-completion',
      panel: node?.panel ?? 'RouteMapArea',
      value: shown,
      setNo: COMPLETION_SET_NO,
      baseImg: COMPLETION_DIGIT_IMG,
      digits: 1,
      box: [startX, y, digitsW, COMPLETION_DIGIT_H],
      rect: { x: startX, y, w: digitsW, h: COMPLETION_DIGIT_H },
      x: startX, y, w: digitsW, h: COMPLETION_DIGIT_H,
      align: 2,
      leadingZero: true,
      alpha: cflUiAlphaByte(1),
      blend: cflUiBlendMode(null),
      flip: false,
      clip,
    });
  }
  emitGlyphImage(arg, {
    role: 'node-completion-pct', panel: node?.panel ?? 'RouteMapArea',
    setNo: COMPLETION_SET_NO, imgNo: COMPLETION_PCT_IMG,
    x: startX + digitsW, y, w: COMPLETION_PCT_W, h: COMPLETION_DIGIT_H, align: 9,
  });
}

/** Headless-only fallback copy when `assets === null`. */
function paintHeadlessNodeCopy(ctx2d, node, center) {
  if (typeof ctx2d?.fillText !== 'function') return;
  const rect = paintRectOf(node);
  if (!rect) return;
  const font = ROP5_FONT_SLOTS.slot1;
  const maxW = Math.max(32, Math.round(rect.w * 1.4));
  const lines = rawNodeKind(node) === PART_KIND
    ? [{ text: node.numeral || node.label || node.title || '', dy: Math.round(rect.h * 0.52) }]
    : [
      { text: node.numeral || node.label || '', dy: Math.round(rect.h * 0.52) },
      { text: typeof node.title === 'string' ? node.title : '', dy: Math.round(rect.h * 0.68) },
      { text: `${Number.isFinite(node.completion) ? Math.trunc(node.completion) : 0}%`, dy: Math.round(rect.h * 0.84) },
    ];
  for (const line of lines) {
    if (!line.text) continue;
    const measuredW = measureRop5Text(ctx2d, line.text, font);
    const boxW = Math.max(16, maxW, Math.ceil(measuredW) + 8);
    paintRop5TextBlock(ctx2d, {
      text: line.text, font, x: Math.round(center.x - boxW / 2), y: Math.round(center.y + line.dy - font.height / 2),
      w: boxW, h: font.height, align: 'center', valign: 'middle', wrap: false,
      fill: '#ffffff', outline: '#080c14', strokeWidth: 2,
    });
  }
}

/** Resolve cut duration list for an animated `SET_463` sprite data. */
function cutDurationsOf(assets, setNo, dataIdx, fallback) {
  let data = null;
  try {
    const set = assets?.spriteSet?.(setNo);
    data = set?.spriteDatas?.[dataIdx] ?? set?.datas?.[dataIdx] ?? null;
  } catch {
    data = null;
  }
  const cuts = data?.cuts;
  if (Array.isArray(cuts) && cuts.length > 0) {
    return cuts.map((cut) => (typeof cut === 'number' ? cut : (Number.isFinite(cut?.duration) ? cut.duration : 0)));
  }
  if (Number.isInteger(data?.cutCount) && data.cutCount > 0) return Array(data.cutCount).fill(0);
  return fallback ?? null;
}

/** Looping cut index for animated `SET_463` badge/frame sprites (`tick === 0` -> `0`). */
function cutIndexFor(assets, dataIdx, tick) {
  if (!ROUTE_ANIMATED_DATA.has(dataIdx) || !(tick > 0)) return 0;
  const durations = cutDurationsOf(assets, EMBLEM_SET_NO, dataIdx, ROUTE_ANIM_FALLBACK[/** @type {any} */ (dataIdx)]);
  if (!durations || durations.length === 0) return 0;
  let total = 0;
  for (const dur of durations) total += Math.max(0, Math.trunc(dur)) + 1;
  if (total <= 0) return 0;
  let pos = tick % total;
  for (let i = 0; i < durations.length; i += 1) {
    const span = Math.max(0, Math.trunc(durations[i])) + 1;
    if (pos < span) return i;
    pos -= span;
  }
  return 0;
}

/** Resolve parent main node for a sub-chapter branch connector. */
function parentNodeFor(node, nodes) {
  for (const candidate of [node?.parentNodeIndex, node?.parent]) {
    if (!Number.isInteger(candidate)) continue;
    const byIndex = nodes.find((n) => n?.nodeIndex === candidate);
    if (byIndex) return byIndex;
    const byVector = nodes.find((n) => n?.vectorIndex === candidate);
    if (byVector) return byVector;
  }
  if (Number.isInteger(node?.parent) && node.parent >= 0 && node.parent < nodes.length) {
    return nodes[node.parent];
  }
  return null;
}

/** Native `SET_463` connector sprite data index (`29..33`). */
function connectorDataIdx(source, target, isBranch, playableOf) {
  if (isBranch || rawNodeKind(target) === SUB_KIND) {
    if (!nodeCleared(source)) return 33;
    return nodeCleared(target) ? 31 : 32;
  }
  return playableOf(target) ? 29 : 30;
}

/** Native spine step ratio between two node kinds. */
function spineStepFrom(sourceKind, targetKind) {
  let nativeDist = 314;
  if (sourceKind === PART_KIND && targetKind === PART_KIND) nativeDist = 390;
  else if (sourceKind === PART_KIND) nativeDist = 353;
  else if (targetKind === PART_KIND) nativeDist = 351;
  return { prevStep: sourceKind === PART_KIND ? 195 : 156, nativeDist };
}

/** Compute `{ x, y }` anchor for one spine or branch connector. */
function connectorAnchor(from, to, isBranch, sourceNode, targetNode) {
  let x = Math.round((from.x + to.x) / 2);
  if (!isBranch) {
    const { prevStep, nativeDist } = spineStepFrom(rawNodeKind(sourceNode), rawNodeKind(targetNode));
    const dist = to.x - from.x;
    const ratio = nativeDist > 0 && Number.isFinite(dist) ? dist / nativeDist : 1;
    x = Math.round(from.x + prevStep * ratio);
  }
  return { x, y: Math.round((from.y + to.y) / 2) };
}

/** Surface culling for 235px wide `463:29..33` connectors (part dx `-117`). */
function connectorOnSurface(x, viewW) {
  if (!(viewW > 0)) return true;
  const tileX = x + CONNECTOR_PART_DX;
  return tileX + CONNECTOR_W > 0 && tileX < viewW;
}

/** Paint unclipped `SET_463` main-spine connectors (`29`/`30`). */
function paintSpineConnectors(arg, nodes, shiftX, viewW, playableOf) {
  const painted = nodes.filter((node) => paintRectOf(node) && rawNodeKind(node) !== SUB_KIND);
  const ordered = orderedTimelineNodes(painted);
  const mains = ordered.filter((node) => rawNodeKind(node) !== PART_KIND);
  const sequence = [];
  if (ordered.length > 0 && rawNodeKind(ordered[0]) === PART_KIND) sequence.push(ordered[0]);
  sequence.push(...mains);
  for (let i = 1; i < sequence.length; i += 1) {
    const source = sequence[i - 1];
    const target = sequence[i];
    if (!nodeVisible(source)) continue;
    const from = visualNodeCenter(source, shiftX);
    const to = visualNodeCenter(target, shiftX);
    if (!from || !to) continue;
    const pt = connectorAnchor(from, to, false, source, target);
    if (!connectorOnSurface(pt.x, viewW)) continue;
    paintScaledSprite(arg, EMBLEM_SET_NO, connectorDataIdx(source, target, false, playableOf), 0, pt, {
      clip: arg?.clip, role: 'route-spine', panel: 'RouteMapArea',
    });
  }
}

/** Paint unclipped `SET_463` sub-chapter branch connectors (`31`/`32`/`33`). */
function paintBranchConnectors(arg, nodes, shiftX, viewW, playableOf) {
  for (const node of nodes) {
    if (!nodeVisible(node) || rawNodeKind(node) !== SUB_KIND) continue;
    const parent = parentNodeFor(node, nodes);
    const from = parent ? visualNodeCenter(parent, shiftX) : null;
    const to = parent ? visualNodeCenter(node, shiftX) : null;
    if (!from || !to) continue;
    const pt = connectorAnchor(from, to, true, parent, node);
    if (!connectorOnSurface(pt.x, viewW)) continue;
    paintScaledSprite(arg, EMBLEM_SET_NO, connectorDataIdx(parent, node, true, playableOf), 0, pt, {
      clip: arg?.clip, role: 'route-branch', panel: 'RouteMapArea',
    });
  }
}

/** Paint all unclipped `SET_463` spine & branch connectors on surface. */
function paintTimelineConnectors(arg, nodes, shiftX, viewW, playableOf) {
  paintSpineConnectors(arg, nodes, shiftX, viewW, playableOf);
  paintBranchConnectors(arg, nodes, shiftX, viewW, playableOf);
}

/** Rank one node for default focus tie-breaking. */
function nodeOrderRank(node, index) {
  if (Number.isInteger(node?.nodeIndex)) return node.nodeIndex;
  if (Number.isInteger(node?.chapter)) return node.chapter;
  return index;
}

/** Select the single visible focus chapter node. */
function selectFocusNode(nodes, state, playableOf) {
  const focused = findFocusedPlayableNode(nodes, state, playableOf);
  if (focused) return focused;
  let best = null;
  let bestRank = Infinity;
  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    const kind = rawNodeKind(node);
    if (!nodeVisible(node) || kind === PART_KIND || kind === SUB_KIND) continue;
    if (!playableOf(node) || nodeCleared(node)) continue;
    const rank = nodeOrderRank(node, i);
    if (rank < bestRank) { best = node; bestRank = rank; }
  }
  return best;
}

/** Emblem dataIdx for a chapter node (`22/23` main, `20/26` sub). */
function nodeCardDataIdx(node) {
  if (rawNodeKind(node) === SUB_KIND) return nodeCleared(node) ? 20 : 26;
  return nodeCleared(node) ? 22 : 23;
}

/** Portrait sprite set & data index for a playable chapter node. */
function nodeFaceSpec(node) {
  const setNo = positiveSetId(node?.faceSet) ?? positiveSetId(node?.portraitSet) ?? PORTRAIT_SET_NO;
  const candidates = [node?.faceIdx, node?.faceIndex, node?.portraitIdx, node?.portraitIndex, node?.chapter, node?.nodeIndex];
  let dataIdx = 0;
  for (const val of candidates) {
    if (Number.isInteger(val) && val >= 0) { dataIdx = val; break; }
  }
  return { setNo, dataIdx };
}

/** Focus halo (`35->34` / pressed `36`) or rest/pressed frame (`37` / `39`). */
function nodeFrameSpec(node, state, assets, isFocus) {
  const pressed = nodeIsPressed(state, node);
  if (isFocus && !pressed) {
    return { dataIdx: state.focusAnim.dataIdx, cutIdx: state.focusAnim.cutIdx, role: 'route-focus' };
  }
  if (isFocus) return { dataIdx: 36, cutIdx: 0, role: 'route-focus' };
  const dataIdx = pressed ? 39 : 37;
  return { dataIdx, cutIdx: cutIndexFor(assets, dataIdx, state.timelineTick), role: 'route-frame' };
}

/** Paint one unclipped Part divider medallion (`463:0+p` / `463:8+p`). */
function paintPartNode(arg, node, shiftX) {
  const center = visualNodeCenter(node, shiftX);
  if (!center) return;
  const partIdx = Number.isInteger(node?.partIdx)
    ? node.partIdx
    : (Number.isInteger(node?.faceIdx) ? node.faceIdx : 0);
  const dataIdx = nodeLocked(node) ? 8 + partIdx : partIdx;
  paintScaledSprite(arg, EMBLEM_SET_NO, dataIdx, 0, center, {
    clip: arg?.clip, role: 'route-part-medallion', panel: node?.panel ?? 'RouteMapArea',
  });
  if (!arg?.assets) paintHeadlessNodeCopy(arg?.ctx ?? null, node, center);
}

/** Paint optional node status (`CLEAR` 50 / `NEW` 51), `CONTINUE` (40/42), and tap burst (57). */
function paintChapterOverlays(arg, node, center, state, isFocus) {
  const panel = node?.panel ?? 'RouteMapArea';
  const assets = arg?.assets ?? null;
  const tick = state.timelineTick;
  if (nodeCleared(node)) {
    paintScaledSprite(arg, EMBLEM_SET_NO, 50, cutIndexFor(assets, 50, tick), center, {
      clip: arg?.clip, role: 'route-clear', panel,
    });
  } else if (nodeNewOpen(node)) {
    paintScaledSprite(arg, EMBLEM_SET_NO, 51, cutIndexFor(assets, 51, tick), center, {
      clip: arg?.clip, role: 'route-new', panel,
    });
  }
  if (isFocus && node?.existDg === true) {
    const dataIdx = nodeIsPressed(state, node) || tick >= 50 ? 42 : 40;
    paintScaledSprite(arg, EMBLEM_SET_NO, dataIdx, cutIndexFor(assets, dataIdx, tick), center, {
      clip: arg?.clip, role: 'route-continue', panel,
    });
  }
  const burst = state.tapBurst;
  if (burst && node?.nodeIndex != null && String(burst.nodeIndex) === String(node.nodeIndex)) {
    const cutIdx = Math.max(0, Math.min(14, Math.trunc(Number.isFinite(burst.cutIdx) ? burst.cutIdx : 0)));
    paintScaledSprite(arg, EMBLEM_SET_NO, 57, cutIdx, center, {
      clip: arg?.clip, role: 'route-tap-burst', panel,
    });
  }
}

/** Paint one chapter node (emblem, portrait, extra tag, frame, status, completion %). */
function paintChapterNode(arg, node, state, ctxInfo) {
  const center = visualNodeCenter(node, ctxInfo.shiftX);
  if (!center) return;
  const panel = node?.panel ?? 'RouteMapArea';
  const playable = ctxInfo.playableOf(node);
  const isFocus = ctxInfo.focusNode === node;
  paintScaledSprite(arg, EMBLEM_SET_NO, nodeCardDataIdx(node), 0, center, {
    clip: arg?.clip, role: 'route-emblem', panel,
  });
  if (playable) {
    const face = nodeFaceSpec(node);
    paintScaledSprite(arg, face.setNo, face.dataIdx, 0, center, {
      clip: arg?.clip, role: 'route-face', panel,
    });
  }
  if (rawNodeKind(node) === EXTRA_KIND) {
    const cutIdx = cutIndexFor(arg?.assets ?? null, 58, state.timelineTick);
    paintScaledSprite(arg, EMBLEM_SET_NO, 58, cutIdx, center, {
      clip: arg?.clip, role: 'route-extra-label', panel,
    });
  }
  if (playable) {
    const frame = nodeFrameSpec(node, state, arg?.assets ?? null, isFocus);
    paintScaledSprite(arg, EMBLEM_SET_NO, frame.dataIdx, frame.cutIdx, center, {
      clip: arg?.clip, role: frame.role, panel,
    });
    paintChapterOverlays(arg, node, center, state, isFocus);
  }
  if (arg?.assets) {
    if (playable) {
      const pct = Number.isFinite(node?.completion) ? Math.trunc(node.completion) : 0;
      emitNodeCompletion(arg, node, center, pct);
    }
  } else {
    paintHeadlessNodeCopy(arg?.ctx ?? null, node, center);
  }
}

/** Resolve optional `routeViewport` clip rect from live state or node entries. */
function resolveRouteViewport(state, nodes) {
  return rectLike(state.routeViewport) ?? rectLike(nodes[0]?.viewport) ?? null;
}

/** Paint chapter nodes inside the optional `routeViewport` Canvas2D clip. */
function paintClippedChapters(arg, chapters, state, ctxInfo, viewport, view) {
  const ctx2d = arg?.ctx ?? null;
  const canClip = Boolean(viewport && ctx2d && typeof ctx2d.save === 'function'
    && typeof ctx2d.restore === 'function' && typeof ctx2d.beginPath === 'function'
    && typeof ctx2d.rect === 'function' && typeof ctx2d.clip === 'function');
  if (!canClip || !viewport) {
    for (const node of chapters) paintChapterNode(arg, node, state, ctxInfo);
    return;
  }
  const clipW = Math.max(viewport.w, view.width - viewport.x);
  ctx2d.save();
  try {
    ctx2d.beginPath();
    ctx2d.rect(viewport.x, viewport.y, clipW, viewport.h);
    ctx2d.clip();
    for (const node of chapters) paintChapterNode(arg, node, state, ctxInfo);
  } finally {
    ctx2d.restore();
  }
}

/** Paint the complete dynamic RouteMap timeline on reg 5 (pure draw). */
function paintRouteTimeline(arg, state, view) {
  if (state.railAppearing) return;
  const baseNodes = state.hasExplicitNodes
    ? state.nodes
    : buildDefaultRouteNodes(view, state.defaultCompletion);
  const scrolled = resolveScrolledNodes(state, baseNodes, view);
  const shiftX = timelineShiftX(scrolled, view);
  const playableOf = makePlayableOf(scrolled);
  const focusNode = selectFocusNode(scrolled, state, playableOf);
  const ordered = orderedTimelineNodes(scrolled.filter((node) => paintRectOf(node) && nodeVisible(node)));
  const parts = ordered.filter((node) => rawNodeKind(node) === PART_KIND);
  const chapters = ordered.filter((node) => rawNodeKind(node) !== PART_KIND);
  paintTimelineConnectors(arg, scrolled, shiftX, view.width, playableOf);
  for (const part of parts) paintPartNode(arg, part, shiftX);
  const viewport = resolveRouteViewport(state, scrolled);
  paintClippedChapters(arg, chapters, state, { shiftX, playableOf, focusNode }, viewport, view);
}

/** Hydrate base Form 43 visibility and parent container clips once on mount. */
function hydrateForm43Base(form) {
  for (const reg of REST_VISIBLE_REGS) setHidden(form.controlByReg(reg), false);
  for (const reg of REST_HIDDEN_REGS) setHidden(form.controlByReg(reg), true);
  for (const reg of DUP_BADGE_CHILD_REGS) setHidden(form.controlByReg(reg)?.parent ?? null, true);
  for (const reg of PARENT_CLIPPED_REGS) applyParentClip(form.controlByReg(reg));
}

/** Show only the active digit-width `SET_30` badge parent per corner button. */
function syncCornerBadges(form, cornerBadges) {
  for (const [key, spec] of Object.entries(CORNER_BADGE_SPECS)) {
    const count = normalizeCount(cornerBadges[key]);
    const activeSlot = count > 0 ? badgeDataIdx(count) : -1;
    spec.childRegs.forEach((reg, slot) => {
      setHidden(form.controlByReg(reg)?.parent ?? null, slot !== activeSlot);
    });
  }
}

/** Show film recharge timer (`891:0` reg 33 + `1156` reg 34) only when `film < maxFilm`. */
function syncRechargeVisibility(form, currencies) {
  const show = currencies.film < currencies.maxFilm;
  setHidden(form.controlByReg(RECHARGE_BG_REG), !show);
  setHidden(form.controlByReg(RECHARGE_TIME_REG), !show);
}

/** Hold a pressed sprite control visible at cut 0 without playing its close leg. */
function holdPressedControl(ctrl, visible) {
  setHidden(ctrl, !visible);
  stopPlaying(ctrl);
  if (ctrl?.anim) {
    ctrl.anim.cutIdx = 0;
    ctrl.anim.tick = 0;
    ctrl.anim.endFlag = 0;
  }
}

/** Sync one button's rest/appear/pressed reg visibility against live state. */
function syncSwapEntry(form, swap, state) {
  const isPressed = state.pressedPanel === swap.panel;
  const pressedCtrl = form.controlByReg(swap.pressedReg);
  if (swap.offlineFlag) {
    const enabled = state[swap.offlineFlag] === true || isPressed;
    setHidden(form.controlByReg(swap.restReg), !enabled || isPressed);
    setHidden(form.controlByReg(swap.appearReg), true);
    holdPressedControl(pressedCtrl, enabled && isPressed);
    return;
  }
  const appearing = state.playAppear && !state.appearDone.has(swap.appearReg);
  holdPressedControl(pressedCtrl, isPressed);
  setHidden(form.controlByReg(swap.appearReg), isPressed || !appearing);
  setHidden(form.controlByReg(swap.restReg), isPressed || appearing);
}

/** Sync all chrome, appear-pair, pressed-swap, recharge, and badge visibility. */
function syncChromeVisibility(form, state) {
  for (const [appearReg, idleReg] of APPEAR_PAIRS) {
    const appearing = state.playAppear && !state.appearDone.has(appearReg);
    setHidden(form.controlByReg(appearReg), !appearing);
    setHidden(form.controlByReg(idleReg), appearing);
  }
  for (const swap of ROUTE_PRESS_SWAPS) syncSwapEntry(form, swap, state);
  syncRechargeVisibility(form, state.currencies);
  syncCornerBadges(form, state.cornerBadges);
}

/** Arm every non-offline appear reg for live `playAppear: true` entry playback. */
function armAppearRegs(form) {
  for (const [appearReg, idleReg] of APPEAR_PAIRS) {
    const appearCtrl = form.controlByReg(appearReg);
    const idleCtrl = form.controlByReg(idleReg);
    setHidden(idleCtrl, true);
    stopPlaying(idleCtrl);
    setHidden(appearCtrl, false);
    ensurePlaying(appearCtrl);
  }
}

/** Look up sprite data from a `spriteLookup` callback/object/Map. */
function lookupSpriteData(spriteLookup, setNo, dataIdx) {
  if (!spriteLookup) return null;
  let set = null;
  try {
    if (typeof spriteLookup === 'function') set = spriteLookup(setNo);
    else if (typeof spriteLookup.spriteSet === 'function') set = spriteLookup.spriteSet(setNo);
    else if (typeof spriteLookup.get === 'function') set = spriteLookup.get(setNo);
    else if (typeof spriteLookup === 'object') set = spriteLookup[setNo];
  } catch {
    return null;
  }
  const data = set?.spriteDatas?.[dataIdx] ?? set?.datas?.[dataIdx] ?? null;
  if (!data || !Array.isArray(data.cuts) || data.cuts.length === 0) return null;
  return Number.isInteger(data.cutCount) ? data : { cuts: data.cuts, cutCount: data.cuts.length };
}

/** Advance `SET_512` numeral appear leg (`dataIdx 1 -> 0`) inside `processTick`. */
function stepNumeralAnim(state, spriteLookup) {
  if (state.numeralAnim.dataIdx !== 1) return false;
  const data = lookupSpriteData(spriteLookup, state.numSetNo, 1);
  if (!data) return false;
  const res = describeRoP5NextCut(data, state.numeralAnim);
  state.numeralAnim = res.ended ? freshRoP5Anim(0) : res.state;
  return res.advanced || res.ended;
}

/** Advance `SET_463` focus halo (`35 -> 34` loop) inside `processTick`. */
function stepFocusAnim(state, spriteLookup) {
  const data = lookupSpriteData(spriteLookup, EMBLEM_SET_NO, state.focusAnim.dataIdx);
  if (!data) return false;
  const res = describeRoP5NextCut(data, state.focusAnim);
  if (state.focusAnim.dataIdx === 35 && res.ended) {
    state.focusAnim = freshRoP5Anim(34);
    return true;
  }
  state.focusAnim = res.state;
  return res.advanced || res.ended;
}

/** Wrap `form.processTick` to drive custom `512:1->0` and `463:35->34` timelines. */
function installRouteProcessTick(form, state) {
  const baseProcessTick = form.processTick;
  form.processTick = (/** @type {any} */ spriteLookup) => {
    let advanced = baseProcessTick(spriteLookup);
    if (!state.playAppear || !spriteLookup) return advanced;
    if (stepNumeralAnim(state, spriteLookup)) advanced = true;
    if (!state.railAppearing) {
      if (stepFocusAnim(state, spriteLookup)) advanced = true;
      state.timelineTick += 1;
    }
    return advanced;
  };
}

/** @param {any} form @param {number} reg @param {(arg: any) => void} action */
function wireKeypress(form, reg, action) {
  form.setEventHandler(reg, CFL_UI_EVENT.KEYPRESS, (/** @type {any} */ arg) => {
    if (!isReleaseIn(arg)) return false;
    action(arg);
    return true;
  });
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
  for (const [appearReg, idleReg] of APPEAR_PAIRS) {
    form.setEventHandler(appearReg, CFL_UI_EVENT.SPRITE_END, () => {
      if (state.appearDone.has(appearReg)) return false;
      state.appearDone.add(appearReg);
      const appearCtrl = form.controlByReg(appearReg);
      const idleCtrl = form.controlByReg(idleReg);
      setHidden(appearCtrl, true);
      stopPlaying(appearCtrl);
      setHidden(idleCtrl, false);
      ensurePlaying(idleCtrl);
      if (appearReg === RAIL_APPEAR_REG) state.railAppearing = false;
      return true;
    });
    form.setEventHandler(idleReg, CFL_UI_EVENT.SPRITE_END, () => false);
  }
}

/** @param {string} action @param {any} arg @param {any} opts host callbacks */
function notifyRouteAction(action, arg, opts) {
  if (action === 'extra' && typeof opts.onOpenExtra === 'function') opts.onOpenExtra(arg);
  else if (action === 'options' && typeof opts.onOpenOptions === 'function') opts.onOpenOptions(arg);
  else if (action === 'collection' && typeof opts.onOpenCollection === 'function') opts.onOpenCollection(arg);
}

/** @param {any} arg @param {any[]} nodes @returns {number} node index or -1. */
function resolveNodeIndex(arg, nodes) {
  if (!Array.isArray(nodes) || nodes.length === 0) return -1;
  if (Number.isInteger(arg?.nodeIndex) && nodes[arg.nodeIndex]) return arg.nodeIndex;
  if (Number.isInteger(arg?.index) && nodes[arg.index]) return arg.index;
  const byNode = nodes.findIndex((node) => node === arg?.node);
  if (byNode >= 0) return byNode;
  if (Number.isInteger(arg?.index)) return nodes.findIndex((node) => node?.index === arg.index);
  return 0;
}

/** @param {any} arg @param {any[]} nodes @param {any} callback */
function notifyNodeSelect(arg, nodes, callback) {
  if (typeof callback !== 'function') return;
  const nodeIndex = resolveNodeIndex(arg, nodes);
  if (nodeIndex < 0) return;
  callback({ nodeIndex, node: nodes[nodeIndex] });
}

/** Normalize top-bar currencies + recharge seconds from flat or nested sources. */
function normalizeCurrencies(src, base) {
  const rs = src?.routeState && typeof src.routeState === 'object' ? src.routeState : {};
  const c = src?.currencies && typeof src.currencies === 'object'
    ? src.currencies
    : (rs.currencies && typeof rs.currencies === 'object' ? rs.currencies : {});
  const film = firstFinite([src?.film, c.film, c.curFilm]);
  const maxFilm = firstFinite([src?.maxFilm, c.maxFilm, c.filmMax]);
  const token = firstFinite([src?.token, c.token, c.curToken, c.coin, c.curCoin]);
  const cash = firstFinite([src?.cash, c.cash, c.curCash]);
  const rechargeSec = firstFinite([
    src?.rechargeSec, src?.rechargeSeconds, c.rechargeSec, c.rechargeSeconds,
    c.rechargeTime, c.recharge, rs.rechargeSec, rs.rechargeSeconds, rs.rechargeTime,
  ]);
  return {
    film: film !== null ? normalizeCount(film) : base.film,
    maxFilm: maxFilm !== null ? normalizeCount(maxFilm) : base.maxFilm,
    token: token !== null ? normalizeCount(token) : base.token,
    cash: cash !== null ? normalizeCount(cash) : base.cash,
    rechargeSec: rechargeSec !== null ? normalizeCount(rechargeSec) : base.rechargeSec,
  };
}

/** Normalize corner unread badges (`extra`, `collection`) from flat or nested sources. */
function normalizeCornerBadges(src, base) {
  const rs = src?.routeState && typeof src.routeState === 'object' ? src.routeState : {};
  const b = src?.badges && typeof src.badges === 'object'
    ? src.badges
    : (rs.badges && typeof rs.badges === 'object' ? rs.badges : {});
  const u = src?.unreadCounts && typeof src.unreadCounts === 'object'
    ? src.unreadCounts
    : (rs.unreadCounts && typeof rs.unreadCounts === 'object' ? rs.unreadCounts : {});
  const extra = firstFinite([
    src?.extraCount, src?.extraUnreadCount, b.extra, u.extra, rs.extraCount, rs.extraUnreadCount,
  ]);
  const collection = firstFinite([
    src?.collectionCount, src?.collectionUnreadCount, b.collection, u.collection,
    rs.collectionCount, rs.collectionUnreadCount, src?.unreadCount,
  ]);
  return {
    extra: extra !== null ? normalizeCount(extra) : base.extra,
    collection: collection !== null ? normalizeCount(collection) : base.collection,
  };
}

/** Apply timeline layout, scroll, viewport, and focus fields from a patch. */
function applyTimelinePatch(state, patch, rs) {
  if (Array.isArray(patch.nodes) || Array.isArray(patch.nodeRows)) {
    state.nodes = [...(Array.isArray(patch.nodes) ? patch.nodes : patch.nodeRows)];
    state.hasExplicitNodes = true;
  }
  if (Number.isFinite(patch.completion)) state.defaultCompletion = normalizeCount(patch.completion);
  const nextScrollX = firstFinite([patch.scrollX, patch.routeScrollX, rs.scrollX]);
  if (nextScrollX !== null) state.scrollX = Math.trunc(nextScrollX);
  const nextScrollMax = firstFinite([patch.scrollMax, patch.maxScroll, rs.maxScroll]);
  if (nextScrollMax !== null) state.scrollMax = Math.max(0, Math.trunc(nextScrollMax));
  const nextScrollAlpha = firstFinite([patch.scrollAlpha, rs.scrollAlpha]);
  if (nextScrollAlpha !== null) state.scrollAlpha = nextScrollAlpha;
  if (typeof patch.dragging === 'boolean') state.dragging = patch.dragging;
  else if (typeof rs.dragging === 'boolean') state.dragging = rs.dragging;
  const vp = rectLike(patch.routeViewport) ?? rectLike(patch.viewport) ?? rectLike(rs.viewport);
  if (vp) state.routeViewport = vp;
  else if (patch.routeViewport === null) state.routeViewport = null;
  const nextFocus = firstFinite([patch.focusIdx, patch.selectedIdx, patch.focusNodeIndex, rs.focusNodeIndex]);
  if (nextFocus !== null) state.focusIdx = Math.trunc(nextFocus);
  else if (patch.focusIdx === null || patch.selectedIdx === null) state.focusIdx = null;
}

/** Apply pointer, HUD, offline flag, and fade overlay fields from a patch. */
function applyInteractionPatch(state, patch, rs) {
  if ('hoveredPanel' in patch) state.hoveredPanel = patch.hoveredPanel ?? null;
  if ('pressedPanel' in patch) state.pressedPanel = patch.pressedPanel ?? null;
  if ('tapBurst' in patch) state.tapBurst = patch.tapBurst ?? null;
  else if ('tapBurst' in rs) state.tapBurst = rs.tapBurst ?? null;
  if (typeof patch.showCpiIcon === 'boolean') state.showCpiIcon = patch.showCpiIcon;
  if (typeof patch.showReflashBtn === 'boolean') state.showReflashBtn = patch.showReflashBtn;
  if (Number.isFinite(patch.keyCount)) state.keyCount = normalizeCount(patch.keyCount);
  const bgFade = firstFinite([patch.bgFadeAlpha, rs.bgFadeAlpha, patch.entryBgFadeAlpha, rs.entryBgFadeAlpha]);
  if (bgFade !== null) state.bgFadeAlpha = bgFade;
  const fadeOut = firstFinite([patch.fadeOutAlpha, rs.fadeOutAlpha]);
  if (fadeOut !== null) state.fadeOutAlpha = fadeOut;
}

/** Apply currencies, corner badges, and active BG/numeral/title sprite sets. */
function applyAssetSetPatch(state, patch) {
  state.currencies = normalizeCurrencies(patch, state.currencies);
  state.cornerBadges = normalizeCornerBadges(patch, state.cornerBadges);
  const bgOver = positiveSetId(patch.bgSetNo ?? patch.bgSpriteSet);
  if (bgOver !== null) state.explicitBgSetNo = bgOver;
  const numOver = positiveSetId(patch.numSetNo ?? patch.numSpriteSet);
  if (numOver !== null) state.explicitNumSetNo = numOver;
  const titleOver = positiveSetId(patch.titleSetNo ?? patch.titleSpriteSet);
  if (titleOver !== null) state.explicitTitleSetNo = titleOver;
  const prevNum = state.numSetNo;
  const sets = resolveDynamicSpriteSets(state, state.nodes);
  state.bgSetNo = sets.bgSetNo;
  state.numSetNo = sets.numSetNo;
  state.titleSetNo = sets.titleSetNo;
  if (state.playAppear && prevNum !== state.numSetNo) {
    state.numeralAnim = freshRoP5Anim(1);
  }
}

/** Apply a partial live snapshot patch onto adapter state (never resets running anims). */
function applySnapshotPatch(state, patch) {
  if (!patch || typeof patch !== 'object') return;
  const rs = patch.routeState && typeof patch.routeState === 'object' ? patch.routeState : {};
  applyTimelinePatch(state, patch, rs);
  applyInteractionPatch(state, patch, rs);
  applyAssetSetPatch(state, patch);
}

/** Wire all RouteMap stage hooks in native Form 43 Z-order (pure draw). */
function wireRouteDraw(form, state) {
  form.setEventHandler(HOST_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 0) paintBgLayer(arg, state, viewSize(form));
    return false;
  });
  form.setEventHandler(TITLE_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    const rect = arg?.sender?.rect ?? { x: Math.max(0, viewSize(form).width - 608), y: 60 };
    paintCflUiSprite(arg?.ctx ?? null, arg?.assets ?? null, state.titleSetNo, 0, 0, { x: rect.x, y: rect.y }, {
      form, clip: arg?.clip, role: 'route-title', panel: 'ChapterTitle', traceSink: arg?.traceSink,
    });
    return false;
  });
  for (const shelfReg of [SHELF_REST_REG, SHELF_APPEAR_REG]) {
    form.setEventHandler(shelfReg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage !== 0) return false;
      const ctrl = arg?.sender;
      const cutIdx = Number.isInteger(ctrl?.anim?.cutIdx) ? ctrl.anim.cutIdx : 0;
      const pt = { x: ctrl.rect.x + (ctrl.originOffsetX ?? 0), y: ctrl.rect.y + (ctrl.originOffsetY ?? 0) };
      paintScaledSprite(arg, ctrl.spriteSetId, ctrl.spriteIndex, cutIdx, pt, {
        clip: arg?.clip, role: 'form-shelf', panel: 'Shelf',
      });
      return true;
    });
  }
  form.setEventHandler(ROUTE_AREA_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) paintRouteTimeline(arg, state, viewSize(form));
    return false;
  });
  for (const [key, spec] of Object.entries(RESOURCE_NUM_SPECS)) {
    form.setEventHandler(spec.reg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
      if (arg?.stage === 1) emitResourceNumber(arg, spec, state.currencies[key]);
      return false;
    });
  }
  form.setEventHandler(FILM_SLASH_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    emitGlyphImage(arg, {
      role: 'film-slash', panel: 'FilmSlash', setNo: 1157, imgNo: 3,
      x: 499, y: 17, w: 9, h: 20, align: 9,
    });
    return false;
  });
  form.setEventHandler(RECHARGE_TIME_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1 && state.currencies.film < state.currencies.maxFilm) {
      emitRechargeTimer(arg, state.currencies.rechargeSec);
    }
    return false;
  });
  form.setEventHandler(NUMERAL_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    paintScaledSprite(arg, state.numSetNo, state.numeralAnim.dataIdx, state.numeralAnim.cutIdx, { x: 0, y: 0 }, {
      clip: arg?.clip, role: 'route-numeral', panel: 'ChapterNumer',
    });
    return false;
  });
  for (const [key, spec] of Object.entries(CORNER_BADGE_SPECS)) {
    for (const reg of spec.childRegs) {
      form.setEventHandler(reg, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
        if (arg?.stage === 1) emitCornerBadgeNumber(arg, spec, state.cornerBadges[key]);
        return false;
      });
    }
  }
  form.setEventHandler(HSCROLL_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage === 1) emitScrollbarThumb(arg, state, viewSize(form));
    return false;
  });
  form.setEventHandler(OVERLAY_REG, CFL_UI_EVENT.DRAW, (/** @type {any} */ arg) => {
    if (arg?.stage !== 1) return false;
    emitKeyHud(arg, state.keyCount);
    if (state.fadeOutAlpha > 0) {
      paintOverlayRect(arg, viewSize(form), state.fadeOutAlpha, 'route-fade-out', 'FadeOut');
    }
    return false;
  });
}

/**
 * Create a RouteMap hub adapter (Form 43) over a fresh cfl-ui form.
 * @param {any} parsedForm output of `parseRoP5Form` for `1_42.bin`
 * @param {{ surface?: any, nodes?: any[], nodeRows?: any[], completion?: number, scrollX?: number, scrollMax?: number, maxScroll?: number, scrollAlpha?: number, dragging?: boolean, routeViewport?: any, viewport?: any, focusIdx?: number | null, selectedIdx?: number | null, focusNodeIndex?: number | null, hoveredPanel?: string | null, pressedPanel?: string | null, tapBurst?: any, showCpiIcon?: boolean, showReflashBtn?: boolean, keyCount?: number, unreadCount?: number, extraCount?: number, extraUnreadCount?: number, collectionCount?: number, collectionUnreadCount?: number, badges?: any, unreadCounts?: any, currencies?: any, film?: number, maxFilm?: number, token?: number, cash?: number, rechargeSec?: number, rechargeSeconds?: number, bgSetNo?: number, numSetNo?: number, titleSetNo?: number, bgSpriteSet?: number, numSpriteSet?: number, titleSpriteSet?: number, bgFadeAlpha?: number, fadeOutAlpha?: number, playAppear?: boolean, routeState?: any, onSelectNode?: ((arg: any) => void) | null, onOpenOptions?: ((arg: any) => void) | null, onOpenExtra?: ((arg: any) => void) | null, onOpenCollection?: ((arg: any) => void) | null, onClose?: ((arg: any) => void) | null }} [opts]
 * @returns {{ form: any, syncState: (patch: any) => void, getState: () => any, getScrollX: () => number, setScrollX: (x: number) => void, getKeyCount: () => number, setKeyCount: (n: number) => void, getUnreadCount: () => number, setUnreadCount: (n: number) => void, getPressedPanel: () => string | null, setPressedPanel: (panel: string | null) => void, getRequiredSets: () => number[] }}
 */
export function createCflUiRouteMapForm(parsedForm, opts = {}) {
  const o = opts && typeof opts === 'object' ? opts : {};
  const form = createCflUiForm(parsedForm, { surface: o.surface });
  const playAppear = o.playAppear === true;

  /** @type {any} */
  const state = {
    nodes: [],
    hasExplicitNodes: false,
    defaultCompletion: 0,
    scrollX: 0,
    scrollMax: 0,
    scrollAlpha: null,
    dragging: false,
    routeViewport: null,
    focusIdx: null,
    hoveredPanel: null,
    pressedPanel: null,
    tapBurst: null,
    showCpiIcon: false,
    showReflashBtn: false,
    keyCount: 0,
    bgFadeAlpha: 0,
    fadeOutAlpha: 0,
    currencies: { film: 0, maxFilm: 0, token: 0, cash: 0, rechargeSec: 0 },
    cornerBadges: { extra: 0, collection: 0 },
    explicitBgSetNo: null,
    explicitNumSetNo: null,
    explicitTitleSetNo: null,
    bgSetNo: DEFAULT_BG_SET,
    numSetNo: DEFAULT_NUM_SET,
    titleSetNo: DEFAULT_TITLE_SET,
    playAppear,
    appearDone: new Set(),
    railAppearing: playAppear,
    numeralAnim: freshRoP5Anim(1),
    focusAnim: freshRoP5Anim(35),
    timelineTick: 0,
  };

  applySnapshotPatch(state, o);
  wireKeypress(form, EXTRA_REG, (arg) => notifyRouteAction('extra', arg, o));
  wireKeypress(form, OPTION_REG, (arg) => notifyRouteAction('options', arg, o));
  wireKeypress(form, COLLECTION_REG, (arg) => notifyRouteAction('collection', arg, o));
  wireKeypress(form, ROUTE_AREA_REG, (arg) => notifyNodeSelect(arg, state.nodes, o.onSelectNode ?? null));
  wireSpriteEndAndAppear(form, state, o.onClose ?? null);
  hydrateForm43Base(form);
  if (playAppear) armAppearRegs(form);
  syncChromeVisibility(form, state);
  installRouteProcessTick(form, state);
  wireRouteDraw(form, state);

  return {
    form,
    syncState(patch) {
      applySnapshotPatch(state, patch);
      syncChromeVisibility(form, state);
    },
    getState() {
      return {
        scrollX: state.scrollX,
        scrollMax: state.scrollMax,
        scrollAlpha: routeScrollAlphaOf(state),
        dragging: state.dragging,
        focusIdx: state.focusIdx,
        pressedPanel: state.pressedPanel,
        keyCount: state.keyCount,
        currencies: { ...state.currencies },
        badges: { ...state.cornerBadges },
        bgSetNo: state.bgSetNo,
        numSetNo: state.numSetNo,
        titleSetNo: state.titleSetNo,
        bgFadeAlpha: state.bgFadeAlpha,
        fadeOutAlpha: state.fadeOutAlpha,
        railAppearing: state.railAppearing,
      };
    },
    getScrollX() {
      return state.scrollX;
    },
    setScrollX(x) {
      state.scrollX = Number.isFinite(x) ? Math.trunc(Number(x)) : 0;
    },
    getKeyCount() {
      return state.keyCount;
    },
    setKeyCount(n) {
      state.keyCount = normalizeCount(n);
    },
    getUnreadCount() {
      return state.cornerBadges.collection;
    },
    setUnreadCount(n) {
      state.cornerBadges.collection = normalizeCount(n);
      syncCornerBadges(form, state.cornerBadges);
    },
    getPressedPanel() {
      return state.pressedPanel;
    },
    setPressedPanel(panel) {
      state.pressedPanel = typeof panel === 'string' && panel.length > 0 ? panel : null;
      syncChromeVisibility(form, state);
    },
    getRequiredSets() {
      return rop5RouteRequiredSets({
        nodes: state.nodes,
        bgSetNo: state.bgSetNo,
        numSetNo: state.numSetNo,
        titleSetNo: state.titleSetNo,
      });
    },
  };
}
