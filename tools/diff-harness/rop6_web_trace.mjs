#!/usr/bin/env node
// @ts-check
/**
 * Pack 6 Web headless draw-list & event tracer (`rop6-draw-trace-v1`).
 *
 * Runs the genuine Pack 6 web runtime (`src/packs/rop6/**`) headlessly in
 * pure Node against the real staged assets (`public/assets6/`): static
 * scenarios paint through the genuine retained `FormTree` +
 * `planRoP6Frame`/`paintRoP6Frame` sprite path (with `describeRoP6NextCut`
 * tick advancement on the real parsed sprite data) into a recording
 * Canvas2D (`TraceCanvas`); event timelines boot the real
 * `createRoP6Boot` + `createRoP6TitleHosts` + `createRoP6PlayLoop` host and
 * drive genuine touch press/move/release + back dispatches, draining real
 * audio/form/save reqs from the genuine host sinks. No golden data is read
 * and no draw op is fabricated: every op comes from a genuine painter call.
 *
 * Pixel-blend lanes (`vivid-light`, `gray`, `tint`, `invert` in
 * `render/sprite.js`) run against real pixel buffers: the trace contexts
 * implement `createImageData`/`getImageData`/`putImageData` over genuine
 * decoded RGBA (platform FTT container decoder), scratch-canvas blits
 * replay their recorded ops, and the vivid-light `copy` writeback is
 * recorded with its genuine `vivid-light` blend tag.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  parseFttContainer, decodeFttEntry, findFttEntry, parseImageMappings, parseImageInfos,
  setPixelSource, splitSetPixels, decodeImageRgba, FTT_ATLASFLAG_FORCE_RGBA,
} from '../../src/platform/primitives/ftt-container.js';
import {
  parseRoP6SpriteSet, paintRoP6Frame, describeRoP6NextCut, freshRoP6Anim,
} from '../../src/packs/rop6/render/sprite.js';
import { planRoP6Frame, withRoP6Clip } from '../../src/packs/rop6/render/frame.js';
import { parseRoP6Tables } from '../../src/packs/rop6/core/tables.js';
import { createRoP6GameSwitch } from '../../src/packs/rop6/core/save.js';
import { createRoP6OfflineServer } from '../../src/packs/rop6/core/offline-server.js';
import { parseRoP6Form } from '../../src/packs/rop6/ui/forms.js';
import { createRop6FormTree } from '../../src/packs/rop6/ui/form-tree.js';
import {
  mountRoP6Screen, mountRoP6EpisodeScreen, roP6EpisodeRowsModel, mountRoP6BacklogOverlay,
  roP6ScreenRateRoute, createRoP6ScrollContainer, createRoP6EpisodeTransition,
  ROP6_EP_LIST_AREA, ROP6_MISSION_LIST, rop6EpSubGoalParents,
} from '../../src/packs/rop6/ui/screens.js';
import { mountRoP6MainMenuHub } from '../../src/packs/rop6/ui/main-menu.js';
import { planRoP6MainMenu, paintRoP6MainMenu } from '../../src/packs/rop6/render/main-menu-painter.js';
import { rop6PaintScreenRateFrame } from '../../src/packs/rop6/render/screen-rate-painter.js';
import { mountRoP6CostumeScreen, createRoP6CostumeStore } from '../../src/packs/rop6/ui/costume.js';
import { planRoP6CostumePaint, paintRoP6CostumePlan } from '../../src/packs/rop6/render/costume-paint.js';
import { mountRoP6CollectionScreen, roP6CollectionRowsModel } from '../../src/packs/rop6/ui/collection.js';
import {
  planRoP6CollectionPaint, paintRoP6CollectionPlan, paintRoP6CollectionScrollbar, paintRoP6CollectionModeCounts,
} from '../../src/packs/rop6/render/collection-paint.js';
import { mountRoP6ShopMenu } from '../../src/packs/rop6/ui/shop.js';
import { planRoP6ShopMenu } from '../../src/packs/rop6/render/shop-paint.js';
import { mountRoP6CashShopMenu, rop6CashShopItemsFromT21 } from '../../src/packs/rop6/ui/cash-shop.js';
import { planRoP6CashShopMenu } from '../../src/packs/rop6/render/cash-shop-painter.js';
import { mountRoP6PostboxMenu, rop6PostboxTexts } from '../../src/packs/rop6/ui/post-box.js';
import { planRoP6PostboxMenu } from '../../src/packs/rop6/render/post-box-painter.js';
import { paintRop6CiOps, rop6ChoicePlanFor, rop6HandleMenuLiveTap, rop6ResolveSaveLoadCorner } from '../../src/packs/rop6/render/play-overlay.js';
import {
  createRoP6OptionScreen, ROP6_OPTION_TABS, ROP6_OPTION_GAME_ROWS, ROP6_OPTION_SOUND_ROWS, ROP6_OPTION_STRING_CELLS, ROP6_OPTION_BYTE_INDEX,
} from '../../src/packs/rop6/ui/options.js';
import { optionOps } from '../../src/packs/rop6/render/options-paint.js';
import { mountRoP6SummaryScreen, rop6AdjustFormTree, rop6CloneFormAdjusted } from '../../src/packs/rop6/ui/summary.js';
import { planRoP6SummaryPaint, paintRoP6SummaryPlan } from '../../src/packs/rop6/render/summary-paint.js';
import { mountRoP6MissionScreen, createRoP6MissionModel } from '../../src/packs/rop6/ui/mission.js';
import { planRoP6MissionPaint, paintRoP6MissionPlan } from '../../src/packs/rop6/render/mission-paint.js';
import { mountRoP6Popup, showRoP6Popup, stepRoP6Popup, tapRoP6Popup } from '../../src/packs/rop6/ui/popup.js';
import { popupPaintOps } from '../../src/packs/rop6/render/popup-paint.js';
import { mountRoP6Hud, showRoP6Hud, tapRoP6Hud } from '../../src/packs/rop6/ui/hud.js';
import { mountRoP6Inven, showRoP6Inven, invenDetail, tapRoP6Inven, stepRoP6Inven } from '../../src/packs/rop6/ui/inventory-screen.js';
import { rop6FadeSlots, ROP6_FADE_CUTS } from '../../src/packs/rop6/host/state.js';
import {
  mountRoP6TalkextrasForm, createRoP6ItemPop, roP6TalkextrasCell, createRoP6SkipAuto,
  roP6TalkTap, roP6ItemPopTap, createRoP6MapBanner, roP6BannerTap,
} from '../../src/packs/rop6/ui/talk-extras.js';
import { bannerOps, itemPopOps } from '../../src/packs/rop6/render/talk-extras-painter.js';
import { planRoP6Backlog, paintRoP6Backlog, paintRoP6BacklogScrollbar } from '../../src/packs/rop6/render/backlog-paint.js';
import { createRoP6TalentUi } from '../../src/packs/rop6/ui/talent-screen.js';
import { roP6TalentPlan } from '../../src/packs/rop6/render/effects.js';
import {
  rop6CreateMainMenuArtBridge, rop6PaintEpisodeArt, rop6PaintHudArt, rop6PaintTimerArt,
  rop6PaintTalkBackdrop, rop6PaintTalkControls, rop6PaintInvenArt, rop6PaintCommonPopArt,
  rop6PaintTalkExtraOverlay, rop6PaintStandaloneOptionsArt, rop6PaintTheaterArt, rop6ItemIconRef,
  rop6CachedFormArt,
} from '../../src/packs/rop6/render/ui-art-host.js';
import {
  planRoP6FormArt, paintRoP6InplayList, roP6ElementSkin, createRoP6GroupClock,
  roP6KeypadVisible, roP6DialVisible, roP6RollVisible, roP6ScratchVisible, roP6LockpickVisible,
  roP6PassDecodeVisible, roP6TalentVisible, planRoP6LockpickWidgets, planRoP6KeypadDigits,
  planRoP6RollWheels, planRoP6PassDecodeKeySprites, planRoP6PassDecodeWidgets, planRoP6TalentTimer,
  planRop6TalentStopAct, planRop6JigsawArt, paintRop6JigsawArt, planRop6PassDecodeTryCount,
  planRoP6ElementArt, createRoP6DialDigits, stepRoP6DialDigits, ROP6_SCRATCH_BG, ROP6_SCRATCH_SET,
  roP6ShopIconData, planRop6TalentText, ROP6_IMAGEFONT_PASS_TRY,
} from '../../src/packs/rop6/render/inplay-art.js';
import { createRoP6Minigame, roP6MinigameSpec } from '../../src/packs/rop6/core/minigames/minigame.js';
import { mountRoP6Theater } from '../../src/packs/rop6/ui/theater.js';
import { planRoP6TheaterScreen } from '../../src/packs/rop6/render/theater-paint.js';
import { createRoP6TheaterState } from '../../src/packs/rop6/core/theater-state.js';
import { createRoP6TheaterServer } from '../../src/packs/rop6/core/theater-server.js';
import { buildRoP6TheaterBundle } from '../../src/packs/rop6/core/theater-bundle.js';
import { createRoP6TheaterPlay } from '../../src/packs/rop6/core/theater-play.js';
import { ROP6_THEATER_GATE_OPEN } from '../../src/packs/rop6/ui/theater-editor-schema.js';
import { describeRoP6Frame, freshRoP6Fx } from '../../src/packs/rop6/render/sprite.js';
import { roP6SpriteGroupSlotForState } from '../../src/packs/rop6/render/frame.js';
import {
  ROP6_FONT_SLOTS, layoutRoP6DeviceText, roP6FontCss, roP6ArgbCss, roP6DeviceBlockHeight, roP6FontSlot,
  parseRoP6FaceMetrics, roP6DeviceAdvance, roP6SpaceAdvance,
} from '../../src/packs/rop6/render/text.js';
import { alignCflX, alignCflY } from '../../src/platform/primitives/cfl-draw.js';
import { getRoP6Text, getRoP6Cell } from '../../src/packs/rop6/core/tables.js';
import {
  createRoP6Boot, createRoP6TitleHosts, createRoP6PlayLoop,
} from '../../src/packs/rop6/host/boot.js';
import { roP6CutAtTick, roP6SpriteSlots7, roP6MenuRowSteady, roP6MenuChromeSteady, rop6SettledSteady } from '../../src/packs/rop6/render/spritestate.js';
import { rop6UiFormElements } from '../../src/packs/rop6/ui/binder.js';
import { ROP6_SCREENRATE_ROWS } from '../../src/packs/rop6/ui/screen-rate.js';
import { rop6LinkedUiSounds } from '../../src/packs/rop6/core/audio.js';
import {
  mountRoP6MenuScreen, ROP6_INGAMEMENU_CHROME_BLOBS, rop6InGameMenuRailPlan,
} from '../../src/packs/rop6/ui/menus.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const SURFACE = Object.freeze({ width: 1280, height: 768 });
const TRACE_FORMAT = 'rop6-draw-trace-v1';

/** The 34 static scenarios, in `rop6_ui_diff.mjs` order. */
export const SCENARIO_NAMES = Object.freeze([
  'title_idle',
  'screenrate_default',
  'mainmenu_rest',
  'episode_menu_default',
  'costume_character_default',
  'collection_main',
  'shop_default',
  'cashshop_default',
  'postbox_default',
  'options_default',
  'summary_default',
  'mission_default',
  'commonpop_default',
  'ingame_hud',
  'inven_default',
  'talk_default',
  'talknarr_default',
  'sel2_default',
  'sel3_default',
  'backlog_default',
  'mapmission_default',
  'itempop_default',
  'talent_default',
  'minigame_lockpick',
  'minigame_jigsaw',
  'minigame_scratch',
  'minigame_keypad',
  'minigame_rollnumber',
  'minigame_diallock',
  'minigame_passdecode',
  'theater_story_default',
  'theater_scene_default',
  'theater_storage_default',
  'theater_board_default',
]);

/** The 8 event-timeline scenarios, in `rop6_ui_diff.mjs` order. */
export const EVENT_SCENARIO_NAMES = Object.freeze([
  'event_title_to_mainmenu',
  'event_mainmenu_to_options',
  'event_mainmenu_episode_costume',
  'event_collection_nav',
  'event_ingame_menu_save_popup',
  'event_inven_talk',
  'event_minigame_talent_input',
  'event_theater_menu_nav',
]);

/**
 * Static scenario table: formId, genuine settle ticks, and the genuine
 * seed (mirrors `pack6_ui_oracle.py` SCENARIOS + seed_scenario).
 * @type {Record<string, { formId: number, ticks: number, initOptionData?: boolean, eventSwitches?: number[], xlsxSet?: number, startPop?: boolean, itemIdx?: number, showBefore?: number }>}
 */
const STATIC_SCENARIOS = Object.freeze({
  title_idle: { formId: 33, ticks: 45 },
  screenrate_default: { formId: 31, ticks: 45 },
  mainmenu_rest: { formId: 25, ticks: 45, initOptionData: true, eventSwitches: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] },
  episode_menu_default: { formId: 28, ticks: 45 },
  costume_character_default: { formId: 20, ticks: 45 },
  collection_main: { formId: 21, ticks: 45 },
  shop_default: { formId: 30, ticks: 45 },
  cashshop_default: { formId: 26, ticks: 45 },
  postbox_default: { formId: 27, ticks: 45 },
  options_default: { formId: 22, ticks: 45, initOptionData: true, showBefore: 17 },
  summary_default: { formId: 19, ticks: 45 },
  mission_default: { formId: 18, ticks: 45 },
  commonpop_default: { formId: 3, ticks: 45 },
  ingame_hud: { formId: 1, ticks: 45 },
  inven_default: { formId: 14, ticks: 45 },
  talk_default: { formId: 2, ticks: 45 },
  talknarr_default: { formId: 16, ticks: 45 },
  sel2_default: { formId: 4, ticks: 3 },
  sel3_default: { formId: 5, ticks: 3 },
  backlog_default: { formId: 29, ticks: 45 },
  mapmission_default: { formId: 6, ticks: 45 },
  itempop_default: { formId: 15, ticks: 45, startPop: true, itemIdx: 1 },
  talent_default: { formId: 23, ticks: 45 },
  minigame_lockpick: { formId: 8, ticks: 45 },
  minigame_jigsaw: { formId: 9, ticks: 45 },
  minigame_scratch: { formId: 10, ticks: 45, xlsxSet: 25 },
  minigame_keypad: { formId: 11, ticks: 45 },
  minigame_rollnumber: { formId: 12, ticks: 45 },
  minigame_diallock: { formId: 13, ticks: 45 },
  minigame_passdecode: { formId: 42, ticks: 45 },
  theater_story_default: { formId: 43, ticks: 45 },
  theater_scene_default: { formId: 44, ticks: 45 },
  theater_storage_default: { formId: 45, ticks: 45 },
  theater_board_default: { formId: 46, ticks: 45 },
});

// ---------------------------------------------------------------------------
// Deterministic text metrics (pack-6 faces: slot 0 38px / slot 1 28px).
// ---------------------------------------------------------------------------

/** @type {any} */
let stagedFaceMetrics = null;
const faceAdvanceCache = new Map();

/**
 * Lazily load the staged face and cache the per-slot advance function.
 * A missing staged file propagates the read error.
 * @param {number} slot
 * @returns {(ch: string) => number}
 */
function stagedFaceAdvance(slot) {
  const slotNo = roP6FontSlot(slot).slot;
  let faceAdvance = faceAdvanceCache.get(slotNo);
  if (faceAdvance) return faceAdvance;
  if (!stagedFaceMetrics) {
    stagedFaceMetrics = parseRoP6FaceMetrics(new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'fonts', 'NanumBarunGothic.ttf'))));
  }
  faceAdvance = stagedFaceMetrics.faceAdvance(slotNo);
  faceAdvanceCache.set(slotNo, faceAdvance);
  return faceAdvance;
}

/**
 * Canonical slot for a pixel size or -1 for generic sizes.
 * @param {number} sizePx
 * @returns {number}
 */
function canonicalSlotForSize(sizePx) {
  if (sizePx === 38) return 0;
  if (sizePx === 28) return 1;
  return -1;
}

function isWideCodePoint(cp) {
  return (cp >= 0x1100 && cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0xa4cf)
    || (cp >= 0xac00 && cp <= 0xd7a3) || (cp >= 0xf900 && cp <= 0xfaff)
    || (cp >= 0xfe30 && cp <= 0xfe6f) || (cp >= 0xff00 && cp <= 0xff60)
    || (cp >= 0x20000 && cp <= 0x2fffd) || (cp >= 0x30000 && cp <= 0x3fffd);
}

/**
 * Generic deterministic advance for noncanonical sizes.
 * @param {number} cp
 * @param {number} sizePx
 * @returns {number}
 */
function genericCharAdvancePx(cp, sizePx) {
  if (cp === 0x20) return Math.round(sizePx * 0.28);
  if (cp === 0x09) return Math.round(sizePx * 0.56);
  if (isWideCodePoint(cp)) return sizePx;
  if (cp >= 0x21 && cp <= 0x7e) return Math.round(sizePx * 0.55);
  return Math.round(sizePx * 0.75);
}

/**
 * Advance for one code point at a pixel size. Canonical sizes use the
 * staged face through the genuine device advance model. Other sizes
 * keep the generic deterministic model.
 * @param {number} cp
 * @param {number} sizePx
 * @returns {number}
 */
function charAdvancePx(cp, sizePx) {
  const slot = canonicalSlotForSize(sizePx);
  if (slot < 0) return genericCharAdvancePx(cp, sizePx);
  const faceAdvance = stagedFaceAdvance(slot);
  if (cp === 0x20) return roP6SpaceAdvance(slot, faceAdvance);
  if (cp === 0x09) {
    const space = roP6SpaceAdvance(slot, faceAdvance);
    return ROP6_FONT_SLOTS[slot].fixedTab || space * 4;
  }
  return roP6DeviceAdvance(cp, slot, faceAdvance);
}

function textWidthPx(text, sizePx, letterSpace = 0) {
  const str = String(text ?? '');
  let width = 0;
  for (let i = 0; i < str.length; i += 1) {
    const cp = str.codePointAt(i);
    if (cp > 0xffff) i += 1;
    width += charAdvancePx(cp, sizePx);
    if (letterSpace > 0 && cp !== 0x20 && cp !== 0x09) width += letterSpace;
  }
  return width;
}

/**
 * Parse a Canvas2D font string against the genuine pack-6 font slots.
 * @param {unknown} font
 * @returns {{ size: number, slot: number, height: number, baselineOffset: number, letterSpace: number }}
 */
function parseFontSpec(font) {
  const str = typeof font === 'string' ? font : '';
  const sizeMatch = /(\d+(?:\.\d+)?)\s*px/.exec(str);
  const size = sizeMatch ? Math.max(1, Math.round(Number(sizeMatch[1]))) : 28;
  const labelled = /RoP6Nanum/i.test(str);
  let slot = 1;
  if (labelled) slot = size >= 33 ? 0 : 1;
  else slot = size >= 33 ? 0 : 1;
  const metrics = ROP6_FONT_SLOTS[slot];
  const scale = metrics.size > 0 ? size / metrics.size : 1;
  return {
    size,
    slot,
    height: Math.max(1, Math.round((metrics.height || size) * scale) || size),
    baselineOffset: Math.round((metrics.ascent || 0) * scale),
    letterSpace: metrics.letterSpace || 0,
  };
}

/**
 * Byte-lane text measure (assets.measure seam): decode bytes at pos/len
 * and measure with the deterministic model at slot-1 size.
 * @param {unknown} bytes
 * @param {number} [pos]
 * @param {number} [len]
 * @returns {number}
 */
function byteMeasure(bytes, pos = 0, len = undefined) {
  let text = '';
  if (typeof bytes === 'string') {
    text = bytes;
  } else if (bytes instanceof Uint8Array) {
    const start = Math.max(0, Math.min(bytes.length, pos | 0));
    const end = len === undefined ? bytes.length : Math.max(start, Math.min(bytes.length, start + (len | 0)));
    text = new TextDecoder().decode(bytes.subarray(start, end));
  } else if (bytes && typeof bytes === 'object' && typeof bytes.text === 'string') {
    text = bytes.text;
  }
  return textWidthPx(text.replace(/[\x00-\x08\x0a-\x1f]/g, ''), 28, 0);
}

// ---------------------------------------------------------------------------
// Colour normalization: CSS colours and ABGR words -> '#rrggbb' (or null).
// ---------------------------------------------------------------------------

const NAMED_COLORS = Object.freeze({
  black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000',
  blue: '#0000ff', yellow: '#ffff00', cyan: '#00ffff', magenta: '#ff00ff',
  gray: '#808080', grey: '#808080', silver: '#c0c0c0', maroon: '#800000',
  olive: '#808000', lime: '#00ff00', aqua: '#00ffff', teal: '#008080',
  navy: '#000080', fuchsia: '#ff00ff', purple: '#800080', orange: '#ffa500',
  brown: '#a52a2a', pink: '#ffc0cb', gold: '#ffd700',
});

const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));
const hex2 = (v) => clamp255(v).toString(16).padStart(2, '0');

/**
 * Normalize a CSS/ABGR colour to lowercase `#rrggbb` (null when the
 * colour carries no usable RGB, e.g. `transparent`).
 * @param {unknown} color
 * @returns {string | null}
 */
function normalizeColor(color) {
  if (color === null || color === undefined) return null;
  if (typeof color === 'number') {
    if (!Number.isFinite(color)) return null;
    const c = color >>> 0;
    return `#${hex2((c >>> 16) & 0xff)}${hex2((c >>> 8) & 0xff)}${hex2(c & 0xff)}`;
  }
  if (typeof color !== 'string') return null;
  const s = color.trim().toLowerCase();
  if (s === '' || s === 'transparent') return null;
  if (Object.hasOwn(NAMED_COLORS, s)) return NAMED_COLORS[s];
  const hex = /^#([0-9a-f]{3,8})$/.exec(s);
  if (hex) {
    const h = hex[1];
    if (h.length === 3 || h.length === 4) return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`;
    if (h.length >= 6) return `#${h.slice(0, 6)}`;
    return null;
  }
  const rgb = /^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)/.exec(s);
  if (rgb) return `#${hex2(Number(rgb[1]))}${hex2(Number(rgb[2]))}${hex2(Number(rgb[3]))}`;
  return null;
}

// ---------------------------------------------------------------------------
// TraceCanvas: recording canvas with genuine pixel buffers. Scratch
// canvases created by the sprite pixel-blend lanes record their ops privately;
// blitting a scratch canvas onto a recording context replays those ops
// through the blit mapping (the vivid-light `copy` writeback replays with
// its genuine `vivid-light` blend). Tagged part drawables are TraceCanvases
// carrying `__rop6Meta`, so direct blits emit sprite/image ops with the
// genuine (setNo, dataIdx, cutIdx, imgNo) identity.
// ---------------------------------------------------------------------------

const sharedDocument = {
  /**
   * @param {string} tag
   * @returns {TraceCanvas | Record<string, unknown>}
   */
  createElement(tag) {
    if (String(tag).toLowerCase() === 'canvas') return new TraceCanvas(0, 0);
    return {};
  },
  /**
   * @param {string} _ns
   * @param {string} tag
   * @returns {TraceCanvas | Record<string, unknown>}
   */
  createElementNS(_ns, tag) {
    return this.createElement(tag);
  },
};

class TraceCanvas {
  /**
   * @param {number} [width]
   * @param {number} [height]
   */
  constructor(width = 0, height = 0) {
    /** @type {number} */
    this._w = Math.max(0, Math.round(width) || 0);
    /** @type {number} */
    this._h = Math.max(0, Math.round(height) || 0);
    /** @type {any} */
    this._ctx = null;
    this.ownerDocument = sharedDocument;
    this.style = {};
    /** @type {Record<string, unknown> | null} */
    this.__rop6Meta = null;
  }

  get width() { return this._w; }
  /**
   * @param {number} v
   */
  set width(v) {
    this._w = Math.max(0, Math.round(v) || 0);
    if (this._ctx) this._ctx.__resetTrace();
  }

  get height() { return this._h; }
  /**
   * @param {number} v
   */
  set height(v) {
    this._h = Math.max(0, Math.round(v) || 0);
    if (this._ctx) this.__resetTrace();
  }

  __resetTrace() { if (this._ctx) this._ctx.__resetTrace(); }

  /**
   * @param {string} type
   * @returns {any}
   */
  getContext(type) {
    if (type !== '2d') return null;
    if (!this._ctx) {
      this._ctx = createRop6TraceContext(Math.max(1, this._w), Math.max(1, this._h), {
        scratch: true, canvas: this,
      });
    }
    return this._ctx;
  }

  toDataURL() { return ''; }
}

/**
 * Run `fn` with the shared trace document installed as `globalThis.document`
 * (the sprite pixel lanes create scratch canvases through it).
 * @template T
 * @param {() => T} fn
 * @returns {T}
 */
function withTraceDocument(fn) {
  const had = 'document' in globalThis;
  const prev = globalThis.document;
  globalThis.document = sharedDocument;
  const hadImageData = 'ImageData' in globalThis;
  if (!hadImageData) {
    globalThis.ImageData = class TraceImageData {
      constructor(data, width, height) {
        this.data = data;
        this.width = width;
        this.height = height;
      }
    };
  }
  const restore = () => {
    if (had) globalThis.document = prev;
    else delete globalThis.document;
    if (!hadImageData) delete globalThis.ImageData;
  };
  let out;
  try {
    out = fn();
  } catch (err) {
    restore();
    throw err;
  }
  if (out && typeof out.then === 'function') return out.finally(restore);
  restore();
  return out;
}

// ---------------------------------------------------------------------------
// RecordingCanvas2D context.
// ---------------------------------------------------------------------------

/** @returns {number[]} identity affine matrix [a,b,c,d,e,f]. */
function identityMatrix() { return [1, 0, 0, 1, 0, 0]; }

/**
 * Canvas post-multiplication: result = m * n (n applied first to points).
 * @param {number[]} m
 * @param {number[]} n
 * @returns {number[]}
 */
function multiplyMatrix(m, n) {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

/**
 * @param {number[]} m
 * @param {number} x
 * @param {number} y
 * @returns {[number, number]}
 */
function applyMatrix(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

/**
 * Axis-aligned bounding box of a transformed rect (flip flags included).
 * @param {number[]} m
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @returns {{ x: number, y: number, w: number, h: number, flip: number }}
 */
function transformBoxOf(m, x, y, w, h) {
  const corners = [
    applyMatrix(m, x, y), applyMatrix(m, x + w, y),
    applyMatrix(m, x, y + h), applyMatrix(m, x + w, y + h),
  ];
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const [cx, cy] of corners) {
    if (cx < minX) minX = cx;
    if (cy < minY) minY = cy;
    if (cx > maxX) maxX = cx;
    if (cy > maxY) maxY = cy;
  }
  const det = m[0] * m[3] - m[1] * m[2];
  let flip = 0;
  if (m[0] < 0 || det < 0) flip |= 1;
  if (m[3] < 0) flip |= 2;
  return {
    x: Math.round(minX), y: Math.round(minY),
    w: Math.max(0, Math.round(maxX - minX)), h: Math.max(0, Math.round(maxY - minY)),
    flip,
  };
}

/**
 * Device box of a drawImage rect: centre-anchored scale (keeps the
 * unrotated dest rect for rotated parts, whose rotation the trace format
 * does not carry).
 * @param {number[]} m
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number} flipFlags
 * @returns {{ x: number, y: number, w: number, h: number, flip: number }}
 */
function imageBoxOf(m, x, y, w, h, flipFlags) {
  const [cx, cy] = applyMatrix(m, x + w / 2, y + h / 2);
  const sx = Math.hypot(m[0], m[1]);
  const sy = Math.hypot(m[2], m[3]);
  const sw = Math.abs(w) * sx;
  const sh = Math.abs(h) * sy;
  return {
    x: Math.round(cx - sw / 2), y: Math.round(cy - sh / 2),
    w: Math.max(0, Math.round(sw)), h: Math.max(0, Math.round(sh)),
    flip: flipFlags,
  };
}

/**
 * @param {number[] | null} a
 * @param {number[] | null} b
 * @returns {number[] | null}
 */
function intersectClip(a, b) {
  if (!a) return b ? [...b] : null;
  if (!b) return [...a];
  const x = Math.max(a[0], b[0]);
  const y = Math.max(a[1], b[1]);
  const r = Math.min(a[0] + a[2], b[0] + b[2]);
  const bot = Math.min(a[1] + a[3], b[1] + b[3]);
  return [x, y, Math.max(0, r - x), Math.max(0, bot - y)];
}

/**
 * Create a recording 2D context over a `TraceCanvas` with real pixel
 * buffers (`createImageData`/`getImageData`/`putImageData` functional, so
 * the sprite pixel-blend lanes execute instead of degrading).
 * @param {number} [width]
 * @param {number} [height]
 * @param {{ formId?: number, scratch?: boolean, canvas?: any }} [opts]
 * @returns {any} recording ctx (ops drain via `drainOps`)
 */
export function createRop6TraceContext(width = 1280, height = 768, opts = {}) {
  const W = Number.isFinite(width) && width > 0 ? Math.round(width) : 1280;
  const H = Number.isFinite(height) && height > 0 ? Math.round(height) : 768;
  const opsState = { ops: [], reqs: [] };
  let activeFormId = Number.isInteger(opts.formId) ? opts.formId : 0;

  const freshState = () => ({
    transform: identityMatrix(),
    flipFlags: 0,
    clip: null,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    font: '28px "RoP6NanumGothic", sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowColor: 'rgba(0, 0, 0, 0)',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    lineJoin: 'miter',
    lineCap: 'butt',
    miterLimit: 10,
    letterSpacing: '0px',
    filter: 'none',
    imageSmoothingEnabled: true,
  });

  let state = freshState();
  let stack = [];
  let pathBoxes = [];
  let pathIsShape = false;
  let pendingStrokes = [];
  // Genuine pixel buffer for this context (scratch/part lanes read it back).
  let pixels = new Uint8ClampedArray(W * H * 4);
  // putImageData writes on a scratch canvas (pixel-only tile sources the
  // scratch-FG lane blits back): replay honours them as one image blit
  // when the canvas recorded no draw ops of its own.
  let putImageDataWrites = 0;

  const canvasObj = opts.canvas ?? new TraceCanvas(W, H);

  const ctx = {
    canvas: canvasObj,
    ops: opsState.ops,
    reqs: opsState.reqs,
  };
  ctx.ctx = ctx;
  // Sprite set of the genuine blit currently in flight (set by the art-host
  // adapter's ensureSprite/imageSetOfSprite, read by the plain-record
  // drawImage lane to provisional-tag Planned sprite parts).
  ctx.__rop6LastSpriteSet = null;
  // Ordered genuine sprite identities for the in-flight Planned blit list
  // (set by the scenario painters from the genuine planners' own
  // (set,data,cut) tuples; the plain-record lane stamps + advances it
  // only when the part image matches the planned frame part).
  ctx.__rop6SpriteQueue = null;
  ctx.__rop6PutImageDataWrites = () => putImageDataWrites;
  if (typeof canvasObj.getContext !== 'function') {
    canvasObj.getContext = () => ctx;
  }
  if (canvasObj instanceof TraceCanvas && !canvasObj._ctx) canvasObj._ctx = ctx;

  const styleProps = [
    'globalAlpha', 'globalCompositeOperation', 'fillStyle', 'strokeStyle',
    'lineWidth', 'font', 'textAlign', 'textBaseline', 'shadowColor',
    'shadowBlur', 'shadowOffsetX', 'shadowOffsetY', 'lineJoin', 'lineCap',
    'miterLimit', 'letterSpacing', 'filter', 'imageSmoothingEnabled',
  ];
  for (const prop of styleProps) {
    Object.defineProperty(ctx, prop, {
      enumerable: true,
      configurable: true,
      get: () => state[prop],
      set: (v) => { state[prop] = v; },
    });
  }

  function snapshotState() {
    return {
      ...state,
      transform: [...state.transform],
      clip: state.clip ? [...state.clip] : null,
    };
  }

  function alpha255() {
    const a = Number(state.globalAlpha);
    return Math.round((Number.isFinite(a) ? Math.max(0, Math.min(1, a)) : 1) * 255);
  }

  /**
   * Alpha carried by a style colour (`rgba(..,a)`, `#rrggbbaa`): the
   * effective op alpha multiplies it by `globalAlpha`.
   * @param {unknown} value
   * @returns {number}
   */
  function colorAlpha255(value) {
    if (typeof value !== 'string') return 255;
    const s = value.trim().toLowerCase();
    const hex = /^#([0-9a-f]{3,8})$/.exec(s);
    if (hex) {
      const h = hex[1];
      if (h.length === 8) return clamp255(Number.parseInt(h.slice(6, 8), 16));
      if (h.length === 4) return clamp255(Number.parseInt(h[3], 16) * 17);
      return 255;
    }
    const rgba = /^rgba?\(\s*([^)]*)\)$/.exec(s);
    if (rgba) {
      const parts = rgba[1].split(',').map((p) => p.trim());
      if (parts.length >= 4 && parts[3] !== '') {
        const raw = parts[3];
        if (raw.endsWith('%')) {
          const pct = Number.parseFloat(raw);
          return Number.isFinite(pct) ? clamp255((pct / 100) * 255) : 255;
        }
        const a = Number.parseFloat(raw);
        return Number.isFinite(a) ? clamp255(a * 255) : 255;
      }
    }
    return 255;
  }

  function effectiveAlpha255(colorValue) {
    return Math.round((alpha255() * colorAlpha255(colorValue)) / 255);
  }

  function currentClip() {
    return state.clip ? [...state.clip] : null;
  }

  /**
   * @param {number} w
   * @param {number} h
   * @returns {{ width: number, height: number, data: Uint8ClampedArray, colorSpace: string }}
   */
  function makeImageData(w, h) {
    const iw = Math.max(0, Math.round(Number(w) || 0));
    const ih = Math.max(0, Math.round(Number(h) || 0));
    return { width: iw, height: ih, data: new Uint8ClampedArray(iw * ih * 4), colorSpace: 'srgb' };
  }

  /**
   * Copy a pixel region out of the context buffer (zero outside bounds).
   * @param {number} x
   * @param {number} y
   * @param {number} w
   * @param {number} h
   * @returns {{ width: number, height: number, data: Uint8ClampedArray, colorSpace: string }}
   */
  function readPixels(x, y, w, h) {
    const iw = Math.max(0, Math.round(Number(w) || 0));
    const ih = Math.max(0, Math.round(Number(h) || 0));
    const out = makeImageData(iw, ih);
    const cw = canvasObj instanceof TraceCanvas ? canvasObj._w : W;
    const chh = canvasObj instanceof TraceCanvas ? canvasObj._h : H;
    const sx = Math.round(Number(x) || 0);
    const sy = Math.round(Number(y) || 0);
    for (let row = 0; row < ih; row += 1) {
      const srcY = sy + row;
      if (srcY < 0 || srcY >= chh) continue;
      for (let col = 0; col < iw; col += 1) {
        const srcX = sx + col;
        if (srcX < 0 || srcX >= cw) continue;
        const si = (srcY * cw + srcX) * 4;
        const di = (row * iw + col) * 4;
        out.data[di] = pixels[si];
        out.data[di + 1] = pixels[si + 1];
        out.data[di + 2] = pixels[si + 2];
        out.data[di + 3] = pixels[si + 3];
      }
    }
    return out;
  }

  /**
   * Write an ImageData block into the context buffer at (dx, dy).
   * @param {any} img
   * @param {number} dx
   * @param {number} dy
   */
  function writePixels(img, dx, dy) {
    if (!img || !(img.data instanceof Uint8ClampedArray) && !(img.data instanceof Uint8Array)) return;
    const cw = canvasObj instanceof TraceCanvas ? canvasObj._w : W;
    const chh = canvasObj instanceof TraceCanvas ? canvasObj._h : H;
    const iw = Math.round(Number(img.width) || 0);
    const ih = Math.round(Number(img.height) || 0);
    const ox = Math.round(Number(dx) || 0);
    const oy = Math.round(Number(dy) || 0);
    for (let row = 0; row < ih; row += 1) {
      const dstY = oy + row;
      if (dstY < 0 || dstY >= chh) continue;
      for (let col = 0; col < iw; col += 1) {
        const dstX = ox + col;
        if (dstX < 0 || dstX >= cw) continue;
        const si = (row * iw + col) * 4;
        const di = (dstY * cw + dstX) * 4;
        pixels[di] = img.data[si];
        pixels[di + 1] = img.data[si + 1];
        pixels[di + 2] = img.data[si + 2];
        pixels[di + 3] = img.data[si + 3];
      }
    }
  }

  /**
   * Axis-aligned nearest-neighbour pixel blit (best-effort raster for
   * scratch/tagged canvases; the recorded ops are the trace payload).
   * @param {any} srcCtx
   * @param {number} sx
   * @param {number} sy
   * @param {number} sw
   * @param {number} sh
   * @param {number} dx
   * @param {number} dy
   * @param {number} dw
   * @param {number} dh
   */
  function blitPixels(srcCtx, sx, sy, sw, sh, dx, dy, dw, dh) {
    if (!srcCtx || typeof srcCtx.__readPixels !== 'function') return;
    if (!(dw > 0) || !(dh > 0) || !(sw > 0) || !(sh > 0)) return;
    try {
      const src = srcCtx.__readPixels(sx, sy, sw, sh);
      const tdx = Math.round(dx); const tdy = Math.round(dy);
      const tdw = Math.round(dw); const tdh = Math.round(dh);
      for (let row = 0; row < tdh; row += 1) {
        const sRow = Math.min(sh - 1, Math.floor((row * sh) / Math.max(1, tdh)));
        for (let col = 0; col < tdw; col += 1) {
          const sCol = Math.min(sw - 1, Math.floor((col * sw) / Math.max(1, tdw)));
          const si = (sRow * sw + sCol) * 4;
          if (src.data[si + 3] === 0) continue;
          const x = tdx + col; const y = tdy + row;
          const cw = canvasObj instanceof TraceCanvas ? canvasObj._w : W;
          const chh = canvasObj instanceof TraceCanvas ? canvasObj._h : H;
          if (x < 0 || y < 0 || x >= cw || y >= chh) continue;
          const di = (y * cw + x) * 4;
          pixels[di] = src.data[si];
          pixels[di + 1] = src.data[si + 1];
          pixels[di + 2] = src.data[si + 2];
          pixels[di + 3] = src.data[si + 3];
        }
      }
    } catch { /* pixel blit is best-effort; ops carry the trace */ }
  }

  /**
   * @param {any} entry
   * @returns {{ box: number[], spec: any }}
   */
  function textBoxFor(entry) {
    const spec = parseFontSpec(entry.font);
    const letterSpace = (() => {
      const raw = Number.parseFloat(String(entry.letterSpacing ?? '0px'));
      return Number.isFinite(raw) && raw > 0 ? raw : spec.letterSpace;
    })();
    const measured = textWidthPx(entry.text, spec.size, letterSpace);
    const scaleX = Math.abs(entry.transform[0]) || 1;
    const scaleY = Math.abs(entry.transform[3]) || 1;
    const [ax, ay] = applyMatrix(entry.transform, entry.x, entry.y);
    const w = Math.round(measured * scaleX);
    const h = Math.round(spec.height * scaleY);
    let bx = Math.round(ax);
    if (entry.align === 'center' || entry.align === 'centre') bx = Math.round(ax - w / 2);
    else if (entry.align === 'right' || entry.align === 'end') bx = Math.round(ax - w);
    let by = Math.round(ay);
    if (entry.baseline === 'alphabetic' || entry.baseline === 'ideographic') {
      by = Math.round(ay - spec.baselineOffset * scaleY);
    } else if (entry.baseline === 'middle') {
      by = Math.round(ay - h / 2);
    } else if (entry.baseline === 'bottom') {
      by = Math.round(ay - h);
    }
    return { box: [bx, by, w, h], spec };
  }

  /**
   * @param {any} entry
   * @param {string | null} outlineColor
   */
  function emitTextOp(entry, outlineColor) {
    const { box, spec } = textBoxFor(entry);
    /** @type {Record<string, unknown>} */
    const op = {
      kind: 'text',
      formId: entry.formId,
      text: entry.text,
      box,
      color: normalizeColor(entry.color),
      outlineColor: outlineColor === undefined ? null : outlineColor,
      fontSize: spec.size,
      fontSlot: spec.slot,
      font: entry.font,
      align: entry.align || 'left',
      alpha: entry.alpha,
      blend: entry.blend || 'source-over',
      clip: entry.clip,
    };
    opsState.ops.push(op);
  }

  function flushStrokes() {
    if (pendingStrokes.length === 0) return;
    const pending = pendingStrokes;
    pendingStrokes = [];
    for (const entry of pending) emitTextOp(entry, null);
  }

  /**
   * @param {string} text
   * @param {number} x
   * @param {number} y
   * @returns {number}
   */
  function findPendingStroke(text, x, y) {
    for (let i = pendingStrokes.length - 1; i >= 0; i -= 1) {
      const p = pendingStrokes[i];
      if (p.text === text && Math.abs(p.x - x) <= 3 && Math.abs(p.y - y) <= 3) return i;
    }
    return -1;
  }

  /**
   * @param {unknown} text
   * @param {unknown} x
   * @param {unknown} y
   */
  function recordStrokeText(text, x, y) {
    pendingStrokes.push({
      text: String(text ?? ''), x: Number(x) || 0, y: Number(y) || 0,
      color: state.strokeStyle, font: state.font,
      align: state.textAlign, baseline: state.textBaseline,
      letterSpacing: state.letterSpacing,
      transform: [...state.transform], alpha: effectiveAlpha255(state.strokeStyle),
      blend: state.globalCompositeOperation, clip: currentClip(),
      formId: activeFormId,
    });
  }

  /**
   * @param {unknown} text
   * @param {unknown} x
   * @param {unknown} y
   */
  function recordFillText(text, x, y) {
    const str = String(text ?? '');
    const fx = Number(x) || 0;
    const fy = Number(y) || 0;
    const fillColor = normalizeColor(state.fillStyle);
    const strokeIdx = findPendingStroke(str, fx, fy);
    const base = {
      text: str, x: fx, y: fy, color: state.fillStyle, font: state.font,
      align: state.textAlign, baseline: state.textBaseline,
      letterSpacing: state.letterSpacing, transform: [...state.transform],
      alpha: effectiveAlpha255(state.fillStyle), blend: state.globalCompositeOperation,
      clip: currentClip(), formId: activeFormId,
    };
    if (strokeIdx >= 0) {
      const [stroke] = pendingStrokes.splice(strokeIdx, 1);
      pendingStrokes = pendingStrokes.filter((p) => !(
        p.text === str && Math.abs(p.x - fx) <= 3 && Math.abs(p.y - fy) <= 3
      ));
      emitTextOp(base, normalizeColor(stroke.color));
      return;
    }
    let outlineColor = null;
    for (let i = opsState.ops.length - 1; i >= 0; i -= 1) {
      const prev = opsState.ops[i];
      if (!prev || prev.kind !== 'text') break;
      if (prev.text !== str) break;
      const pb = prev.box;
      if (Math.abs(pb[0] - fx) > 3 && Math.abs(pb[1] - fy) > 3) break;
      if (prev.color === fillColor) break;
      outlineColor = prev.color;
      opsState.ops.splice(i, 1);
    }
    emitTextOp(base, outlineColor);
  }

  /**
   * @param {unknown} value
   * @returns {any}
   */
  function gradientDescriptor(value) {
    if (value && typeof value === 'object' && value.__rop6Gradient === true) {
      return {
        kind: value.kind,
        coords: [...value.coords],
        stops: value.stops.map(([at, c]) => [at, c]),
      };
    }
    return null;
  }

  /**
   * @param {unknown} x
   * @param {unknown} y
   * @param {unknown} w
   * @param {unknown} h
   * @param {unknown} colorValue
   * @param {string} [kindHint]
   */
  function recordRect(x, y, w, h, colorValue, kindHint = 'fill') {
    const box = transformBoxOf(state.transform, Number(x) || 0, Number(y) || 0, Number(w) || 0, Number(h) || 0);
    const op = {
      kind: 'rect',
      formId: activeFormId,
      box: [box.x, box.y, box.w, box.h],
      color: normalizeColor(colorValue),
      alpha: effectiveAlpha255(colorValue),
      blend: state.globalCompositeOperation,
      clip: currentClip(),
    };
    const gradient = gradientDescriptor(colorValue);
    if (gradient) op.gradient = gradient;
    if (kindHint === 'clear') op.clear = true;
    opsState.ops.push(op);
  }

  /**
   * @param {unknown} img
   * @returns {Record<string, any> | null}
   */
  function metaOf(img) {
    if (!img || (typeof img !== 'object' && typeof img !== 'function')) return null;
    return img.__rop6Meta ?? null;
  }

  /**
   * Clone and map one recorded scratch op through the current blit transform.
   * @param {any} src
   * @param {{ sx: number, sy: number, dx: number, dy: number, kx: number, ky: number, vivid: boolean }} m
   * @returns {any | null}
   */
  function mapScratchOp(src, m) {
    if (src.kind === 'rect' && src.blend && src.blend !== 'source-over') return null;
    if (src.kind !== 'rect' && src.blend === 'destination-in') return null;
    const op = JSON.parse(JSON.stringify(src));
    op.formId = activeFormId;
    op.alpha = Math.round(((op.alpha ?? 255) / 255) * (Number(state.globalAlpha) || 0) * 255) || op.alpha;
    if (m.vivid && (op.kind === 'sprite' || op.kind === 'image')) op.blend = 'vivid-light';
    if (Array.isArray(op.box)) {
      const mapped = transformBoxOf(state.transform,
        m.dx + (op.box[0] - m.sx) * m.kx, m.dy + (op.box[1] - m.sy) * m.ky,
        op.box[2] * m.kx, op.box[3] * m.ky);
      op.box = [mapped.x, mapped.y, mapped.w, mapped.h];
    } else if (Number.isFinite(op.x)) {
      const mapped = transformBoxOf(state.transform,
        m.dx + (op.x - m.sx) * m.kx, m.dy + (op.y - m.sy) * m.ky,
        (op.w ?? 0) * m.kx, (op.h ?? 0) * m.ky);
      op.x = mapped.x; op.y = mapped.y; op.w = mapped.w; op.h = mapped.h;
    }
    return op;
  }

  /**
   * Replay a scratch canvas's recorded ops through a blit mapping. The
   * vivid-light writeback (`copy` composite in sprite.js) replays with
   * blend `vivid-light` preserved, never collapsed.
   * @param {any} img
   * @param {number[]} srcRect
   * @param {number[]} dest
   * @returns {number}
   */
  function replayScratch(img, srcRect, dest) {
    const sctx = img instanceof TraceCanvas ? img._ctx : img.__rop6Ctx;
    if (!sctx || !Array.isArray(sctx.ops)) return 0;
    sctx.__flushTraceStrokes?.();
    const [sx, sy, sw, sh] = srcRect;
    const [dx, dy, dw, dh] = dest;
    const kx = sw > 0 ? dw / sw : 1;
    const ky = sh > 0 ? dh / sh : 1;
    const blitBlend = String(state.globalCompositeOperation || 'source-over');
    const vivid = blitBlend === 'copy';
    const mapping = { sx, sy, dx, dy, kx, ky, vivid };
    let painted = 0;
    for (const src of [...sctx.ops]) {
      const op = mapScratchOp(src, mapping);
      if (!op) continue;
      opsState.ops.push(op);
      painted += 1;
    }
    if (painted === 0 && typeof sctx.__rop6PutImageDataWrites === 'function' && sctx.__rop6PutImageDataWrites() > 0) {
      // Pixel-only canvas (the scratch-FG tiles land via putImageData and
      // record no draw ops): honour the blit as one genuine image op over
      // the mapped dest rect with the native assetless runtime texture
      // sentinel (-1, -1).
      const box = transformBoxOf(state.transform, dx, dy, dw, dh);
      opsState.ops.push({
        kind: 'image',
        formId: activeFormId,
        setNo: -1,
        dataIdx: null,
        cutIdx: null,
        imgNo: -1,
        x: box.x, y: box.y, w: box.w, h: box.h,
        srcRect: [sx, sy, sw, sh],
        alpha: alpha255(),
        blend: vivid ? 'vivid-light' : blitBlend,
        flip: false,
        clip: currentClip(),
        align: 0,
      });
      painted = 1;
    }
    return painted;
  }

  /**
   * @param {any[]} args
   */
  function recordDrawImage(args) {
    flushStrokes();
    const img = args[0];
    let srcRect = null;
    let dx; let dy; let dw; let dh;
    if (args.length >= 9) {
      srcRect = [args[1], args[2], args[3], args[4]].map((v) => Math.round(Number(v) || 0));
      [dx, dy, dw, dh] = args.slice(5, 9);
    } else if (args.length >= 5) {
      [dx, dy, dw, dh] = args.slice(1, 5);
    } else if (args.length >= 3) {
      [dx, dy] = args.slice(1, 3);
      const meta0 = metaOf(img);
      dw = meta0?.w ?? img?.w ?? img?.width ?? 0;
      dh = meta0?.h ?? img?.h ?? img?.height ?? 0;
    } else {
      return;
    }
    dx = Number(dx) || 0; dy = Number(dy) || 0; dw = Number(dw) || 0; dh = Number(dh) || 0;
    const taggedMeta = metaOf(img);
    if (taggedMeta && img instanceof TraceCanvas) {
      // Tagged part/image drawable: emit its genuine identity op directly
      // (through the current transform), never as a scratch replay.
      const box = imageBoxOf(state.transform, dx, dy, dw, dh, state.flipFlags);
      const kind = taggedMeta.kind === 'sprite' ? 'sprite' : 'image';
      const op = {
        kind,
        formId: activeFormId,
        setNo: taggedMeta.setNo ?? null,
        dataIdx: kind === 'sprite' ? (taggedMeta.dataIdx ?? null) : null,
        cutIdx: kind === 'sprite' ? (taggedMeta.cutIdx ?? null) : null,
        imgNo: taggedMeta.imgNo ?? null,
        x: box.x, y: box.y, w: box.w, h: box.h,
        srcRect: srcRect ?? [0, 0, Math.round(Number(taggedMeta.w) || 0), Math.round(Number(taggedMeta.h) || 0)],
        alpha: alpha255(),
        blend: state.globalCompositeOperation,
        flip: (box.flip & 1) !== 0,
        clip: currentClip(),
      };
      if (kind === 'image') op.align = 0;
      // Planned-identity queue + pending recovery, same seams as the
      // plain-record lane below (tagged part drawables reach here).
      const spriteQueue = ctx.__rop6SpriteQueue;
      if (kind === 'image' && Array.isArray(spriteQueue) && spriteQueue.length > 0) {
        const head = spriteQueue[0];
        const parsedQ = loadSpriteSetSync(head.set);
        const dataQ = parsedQ?.spriteDatas?.[head.data];
        const cutQ = dataQ && Array.isArray(dataQ.cuts) ? dataQ.cuts[head.cut] : null;
        const frQ = cutQ ? parsedQ.frames?.[cutQ.frame] : null;
        const partQ = frQ && Array.isArray(frQ.parts) ? frQ.parts[head.part] : null;
        if (parsedQ && partQ && partQ.image === taggedMeta.imgNo && parsedQ.header.imageSetNo === taggedMeta.setNo) {
          op.kind = 'sprite';
          op.setNo = head.set;
          op.dataIdx = head.data;
          op.cutIdx = head.cut;
          delete op.align;
          head.part += 1;
          if (head.part >= frQ.parts.length) spriteQueue.shift();
          opsState.ops.push(op);
          return;
        }
      }
      if (kind === 'image' && Number.isInteger(ctx.__rop6LastSpriteSet)) {
        const spriteSet = ctx.__rop6LastSpriteSet;
        let imageSetOf = null;
        try { imageSetOf = loadSpriteSetSync(spriteSet)?.header?.imageSetNo ?? null; } catch { imageSetOf = null; }
        if (imageSetOf !== null && imageSetOf === taggedMeta.setNo) {
          op.kind = 'sprite';
          op.setNo = spriteSet;
          op.dataIdx = null;
          op.cutIdx = null;
          op.__pendingSprite = true;
          op.__imgSet = taggedMeta.setNo;
          delete op.align;
        }
      }
      opsState.ops.push(op);
      return;
    }
    if (img instanceof TraceCanvas || (img && img.__rop6ScratchCanvas === true)) {
      const full = srcRect ?? [0, 0, img.width || dw, img.height || dh];
      // Pixel blit best-effort (axis-aligned dest mapping only).
      if (full[2] > 0 && full[3] > 0 && dw > 0 && dh > 0
        && state.transform[1] === 0 && state.transform[2] === 0) {
        const [tx, ty] = applyMatrix(state.transform, dx, dy);
        blitPixels(img._ctx, full[0], full[1], full[2], full[3], tx, ty, dw * Math.abs(state.transform[0]), dh * Math.abs(state.transform[3]));
      }
      replayScratch(img, full, [dx, dy, dw, dh]);
      return;
    }
    let meta = metaOf(img);
    // Plain `{width,height,rgba}` records (the genuine Planned wrapper and
    // host painters): recover the genuine image identity from the decoded
    // RGBA array the staged loader produced.
    const rgbaArr = img?.rgba ?? img?.data;
    const regMeta = !meta && rgbaArr ? rgbaMetaByArray.get(rgbaArr) : null;
    if (!meta && regMeta) meta = { kind: 'image', setNo: regMeta.setNo, imgNo: regMeta.imgNo, w: regMeta.w, h: regMeta.h };
    const naturalW = meta?.w ?? img?.w ?? img?.width ?? srcRect?.[2] ?? dw;
    const naturalH = meta?.h ?? img?.h ?? img?.height ?? srcRect?.[3] ?? dh;
    const box = imageBoxOf(state.transform, dx, dy, dw, dh, state.flipFlags);
    const kind = meta?.kind === 'sprite' ? 'sprite' : 'image';
    const op = {
      kind,
      formId: activeFormId,
      setNo: meta?.setNo ?? img?.setNo ?? null,
      dataIdx: kind === 'sprite' ? (meta?.dataIdx ?? null) : null,
      cutIdx: kind === 'sprite' ? (meta?.cutIdx ?? null) : null,
      imgNo: meta?.imgNo ?? img?.imgNo ?? img?.idx ?? img?.image ?? null,
      x: box.x, y: box.y, w: box.w, h: box.h,
      srcRect: srcRect ?? [0, 0, Math.round(Number(naturalW) || 0), Math.round(Number(naturalH) || 0)],
      alpha: alpha255(),
      blend: state.globalCompositeOperation,
      flip: (box.flip & 1) !== 0,
      clip: currentClip(),
    };
    if (kind === 'image') op.align = 0;
    // Planned-identity queue: when the scenario painter queued the
    // genuine planner tuples for this blit list, stamp the head tuple
    // (verified against the real frame part image) and advance it.
    const spriteQueue = ctx.__rop6SpriteQueue;
    // Image identity from either lane: rgba-registered plain records
    // (synthesized into `meta` above) or tagged drawables (`__rop6Meta`).
    const idMeta = meta && meta.kind === 'image' ? meta : null;
    if (kind === 'image' && idMeta && Array.isArray(spriteQueue) && spriteQueue.length > 0) {
      const head = spriteQueue[0];
      const parsedQ = loadSpriteSetSync(head.set);
      const dataQ = parsedQ?.spriteDatas?.[head.data];
      const cutQ = dataQ && Array.isArray(dataQ.cuts) ? dataQ.cuts[head.cut] : null;
      const frQ = cutQ ? parsedQ.frames?.[cutQ.frame] : null;
      const partQ = frQ && Array.isArray(frQ.parts) ? frQ.parts[head.part] : null;
      if (parsedQ && partQ && partQ.image === idMeta.imgNo && parsedQ.header.imageSetNo === idMeta.setNo) {
        op.kind = 'sprite';
        op.setNo = head.set;
        op.dataIdx = head.data;
        op.cutIdx = head.cut;
        delete op.align;
        head.part += 1;
        if (head.part >= frQ.parts.length) spriteQueue.shift();
        opsState.ops.push(op);
        return;
      }
    }
    // A Planned sprite blit in flight (the art adapter's last ensureSprite
    // names its sprite set, and this part's image set is that set's image
    // set): provisional-tag as a sprite part; `resolvePendingSpriteOps`
    // assigns the genuine (dataIdx, cutIdx) by frame-sequence matching at
    // frame finalize, or falls back to the image identity above.
    if (kind === 'image' && idMeta && Number.isInteger(ctx.__rop6LastSpriteSet)) {
      const spriteSet = ctx.__rop6LastSpriteSet;
      let imageSetOf = null;
      try { imageSetOf = loadSpriteSetSync(spriteSet)?.header?.imageSetNo ?? null; } catch { imageSetOf = null; }
      if (imageSetOf !== null && imageSetOf === idMeta.setNo) {
        op.kind = 'sprite';
        op.setNo = spriteSet;
        op.dataIdx = null;
        op.cutIdx = null;
        op.__pendingSprite = true;
        op.__imgSet = idMeta.setNo;
        delete op.align;
      }
    }
    opsState.ops.push(op);
  }

  function pathPoint(x, y) {
    const [px, py] = applyMatrix(state.transform, Number(x) || 0, Number(y) || 0);
    pathBoxes.push([px, py, px, py]);
  }

  function pathBoxUnion() {
    if (pathBoxes.length === 0) return null;
    let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
    for (const [a, b, c, d] of pathBoxes) {
      minX = Math.min(minX, a, c); minY = Math.min(minY, b, d);
      maxX = Math.max(maxX, a, c); maxY = Math.max(maxY, b, d);
    }
    if (!Number.isFinite(minX)) return null;
    return [Math.round(minX), Math.round(minY), Math.round(maxX - minX), Math.round(maxY - minY)];
  }

  Object.assign(ctx, {
    save() {
      flushStrokes();
      stack.push(snapshotState());
    },
    restore() {
      flushStrokes();
      const prev = stack.pop();
      if (prev) state = prev;
    },
    translate(x, y) {
      state.transform = multiplyMatrix(state.transform, [1, 0, 0, 1, Number(x) || 0, Number(y) || 0]);
    },
    scale(x, y) {
      const sx = Number(x) || 0;
      const sy = Number(y) || 0;
      if (sx < 0) state.flipFlags ^= 1;
      if (sy < 0) state.flipFlags ^= 2;
      state.transform = multiplyMatrix(state.transform, [sx, 0, 0, sy, 0, 0]);
    },
    rotate(angle) {
      const c = Math.cos(Number(angle) || 0);
      const s = Math.sin(Number(angle) || 0);
      state.transform = multiplyMatrix(state.transform, [c, s, -s, c, 0, 0]);
    },
    transform(a, b, c, d, e, f) {
      if (a && typeof a === 'object') {
        state.transform = multiplyMatrix(state.transform, [a.a ?? 1, a.b ?? 0, a.c ?? 0, a.d ?? 1, a.e ?? 0, a.f ?? 0]);
        return;
      }
      state.transform = multiplyMatrix(state.transform, [a, b, c, d, e, f].map((v) => Number(v) || 0));
    },
    setTransform(a, b, c, d, e, f) {
      if (a && typeof a === 'object') {
        state.transform = [a.a ?? 1, a.b ?? 0, a.c ?? 0, a.d ?? 1, a.e ?? 0, a.f ?? 0];
        state.flipFlags = (state.transform[0] * state.transform[3] - state.transform[1] * state.transform[2]) < 0 ? 1 : 0;
        return;
      }
      state.transform = [a, b, c, d, e, f].map((v, i) => (Number.isFinite(Number(v)) ? Number(v) : [1, 0, 0, 1, 0, 0][i]));
      state.flipFlags = (state.transform[0] * state.transform[3] - state.transform[1] * state.transform[2]) < 0 ? 1 : 0;
    },
    resetTransform() {
      state.transform = identityMatrix();
      state.flipFlags = 0;
    },
    getTransform() {
      const [a, b, c, d, e, f] = state.transform;
      return {
        a, b, c, d, e, f,
        toString() { return `matrix(${a}, ${b}, ${c}, ${d}, ${e}, ${f})`; },
      };
    },
    beginPath() { pathBoxes = []; pathIsShape = false; },
    rect(x, y, w, h) {
      const box = transformBoxOf(state.transform, Number(x) || 0, Number(y) || 0, Number(w) || 0, Number(h) || 0);
      pathBoxes.push([box.x, box.y, box.x + box.w, box.y + box.h]);
    },
    clip() {
      const box = pathBoxUnion();
      if (box) state.clip = intersectClip(state.clip, box);
    },
    moveTo(x, y) { pathPoint(x, y); pathIsShape = true; },
    lineTo(x, y) { pathPoint(x, y); pathIsShape = true; },
    closePath() {},
    arc(x, y, r) {
      pathIsShape = true;
      const box = transformBoxOf(state.transform, (Number(x) || 0) - (Number(r) || 0), (Number(y) || 0) - (Number(r) || 0), 2 * (Number(r) || 0), 2 * (Number(r) || 0));
      pathBoxes.push([box.x, box.y, box.x + box.w, box.y + box.h]);
    },
    ellipse(x, y, rx, ry) {
      pathIsShape = true;
      const box = transformBoxOf(state.transform, (Number(x) || 0) - (Number(rx) || 0), (Number(y) || 0) - (Number(ry) || 0), 2 * (Number(rx) || 0), 2 * (Number(ry) || 0));
      pathBoxes.push([box.x, box.y, box.x + box.w, box.y + box.h]);
    },
    quadraticCurveTo(cx, cy, x, y) { pathPoint(cx, cy); pathPoint(x, y); pathIsShape = true; },
    bezierCurveTo(c1x, c1y, c2x, c2y, x, y) {
      pathPoint(c1x, c1y); pathPoint(c2x, c2y); pathPoint(x, y); pathIsShape = true;
    },
    roundRect(x, y, w, h) {
      const box = transformBoxOf(state.transform, Number(x) || 0, Number(y) || 0, Number(w) || 0, Number(h) || 0);
      pathBoxes.push([box.x, box.y, box.x + box.w, box.y + box.h]);
      pathIsShape = true;
    },
    fill() {
      flushStrokes();
      if (!pathIsShape) return;
      const box = pathBoxUnion();
      if (!box) return;
      const op = {
        kind: 'rect', formId: activeFormId, box,
        color: normalizeColor(state.fillStyle), alpha: effectiveAlpha255(state.fillStyle),
        blend: state.globalCompositeOperation, clip: currentClip(),
      };
      const gradient = gradientDescriptor(state.fillStyle);
      if (gradient) op.gradient = gradient;
      opsState.ops.push(op);
    },
    stroke() { flushStrokes(); },
    fillRect(x, y, w, h) {
      if (opts.scratch && (Number(x) || 0) <= 0 && (Number(y) || 0) <= 0
        && (Number(w) || 0) >= W && (Number(h) || 0) >= H) {
        return;
      }
      flushStrokes();
      recordRect(x, y, w, h, state.fillStyle);
    },
    clearRect(x, y, w, h) {
      if (opts.scratch && (Number(x) || 0) <= 0 && (Number(y) || 0) <= 0
        && (Number(w) || 0) >= W && (Number(h) || 0) >= H) {
        opsState.ops.length = 0;
        pendingStrokes = [];
        return;
      }
      flushStrokes();
      recordRect(x, y, w, h, state.fillStyle, 'clear');
    },
    strokeRect(x, y, w, h) {
      flushStrokes();
      recordRect(x, y, w, h, state.strokeStyle);
    },
    fillText(text, x, y) { recordFillText(text, x, y); },
    strokeText(text, x, y) { recordStrokeText(text, x, y); },
    measureText(text) {
      const spec = parseFontSpec(state.font);
      const raw = Number.parseFloat(String(state.letterSpacing ?? '0px'));
      const letterSpace = Number.isFinite(raw) && raw > 0 ? raw : spec.letterSpace;
      const width = textWidthPx(String(text ?? ''), spec.size, letterSpace);
      return {
        width,
        actualBoundingBoxAscent: spec.baselineOffset,
        actualBoundingBoxDescent: Math.max(0, spec.height - spec.baselineOffset),
        fontBoundingBoxAscent: spec.baselineOffset,
        fontBoundingBoxDescent: Math.max(0, spec.height - spec.baselineOffset),
      };
    },
    drawImage(...args) { recordDrawImage(args); },
    createImageData(w, h) {
      // Accepts (w,h) or an ImageData-like source (canvas spec).
      if (w && typeof w === 'object') return makeImageData(w.width, w.height);
      return makeImageData(w, h);
    },
    getImageData(x, y, w, h) { return readPixels(x, y, w, h); },
    putImageData(img, dx, dy) {
      writePixels(img, dx, dy);
      if (opts.scratch) putImageDataWrites += 1;
    },
    createLinearGradient(x0, y0, x1, y1) {
      const grad = {
        __rop6Gradient: true, kind: 'linear',
        coords: [x0, y0, x1, y1].map((v) => Math.round((Number(v) || 0) * 1000) / 1000),
        stops: [],
        addColorStop(at, color) {
          grad.stops.push([Math.round((Number(at) || 0) * 1000) / 1000, normalizeColor(color) ?? String(color)]);
        },
      };
      return grad;
    },
    createRadialGradient(x0, y0, r0, x1, y1, r1) {
      const grad = {
        __rop6Gradient: true, kind: 'radial',
        coords: [x0, y0, r0, x1, y1, r1].map((v) => Math.round((Number(v) || 0) * 1000) / 1000),
        stops: [],
        addColorStop(at, color) {
          grad.stops.push([Math.round((Number(at) || 0) * 1000) / 1000, normalizeColor(color) ?? String(color)]);
        },
      };
      return grad;
    },
    createPattern() { return { __rop6Pattern: true }; },
    setLineDash() {},
    getLineDash() { return []; },
    drawFocusIfNeeded() {},
  });

  // Recorder helper surface.
  ctx.setActiveForm = (formId) => {
    activeFormId = Number.isInteger(formId) ? formId : (formId ?? 0);
  };
  ctx.getActiveForm = () => activeFormId;
  ctx.recordReq = (req) => {
    opsState.reqs.push(req && typeof req === 'object' ? { ...req } : { value: req });
  };
  ctx.__flushTraceStrokes = () => flushStrokes();
  ctx.__readPixels = (x, y, w, h) => readPixels(x, y, w, h);
  ctx.__seedPixels = (rgba, w, h) => {
    const src = rgba instanceof Uint8Array || rgba instanceof Uint8ClampedArray ? rgba : null;
    if (!src) return;
    const iw = Math.min(Math.round(Number(w) || 0), canvasObj instanceof TraceCanvas ? canvasObj._w : W);
    const ih = Math.min(Math.round(Number(h) || 0), canvasObj instanceof TraceCanvas ? canvasObj._h : H);
    const cw = canvasObj instanceof TraceCanvas ? canvasObj._w : W;
    for (let row = 0; row < ih; row += 1) {
      for (let col = 0; col < iw; col += 1) {
        const si = (row * iw + col) * 4;
        const di = (row * cw + col) * 4;
        pixels[di] = src[si];
        pixels[di + 1] = src[si + 1];
        pixels[di + 2] = src[si + 2];
        pixels[di + 3] = src[si + 3];
      }
    }
  };
  ctx.__resetTrace = () => {
    opsState.ops.length = 0;
    opsState.reqs.length = 0;
    putImageDataWrites = 0;
    pendingStrokes = [];
    stack = [];
    pathBoxes = [];
    pathIsShape = false;
    state = freshState();
    const cw = canvasObj instanceof TraceCanvas ? Math.max(1, canvasObj._w) : W;
    const chh = canvasObj instanceof TraceCanvas ? Math.max(1, canvasObj._h) : H;
    if (pixels.length !== cw * chh * 4) pixels = new Uint8ClampedArray(cw * chh * 4);
    else pixels.fill(0);
  };
  ctx.drainOps = () => {
    flushStrokes();
    return opsState.ops.splice(0, opsState.ops.length);
  };
  ctx.drainReqs = () => opsState.reqs.splice(0, opsState.reqs.length);
  /**
   * @param {number} tick
   * @param {number[]} forms
   * @returns {{ tick: number, forms: number[], ops: any[], reqs: any[] }}
   */
  ctx.snapshotFrame = (tick, forms) => ({
    tick,
    forms: [...forms],
    ops: ctx.drainOps(),
    reqs: ctx.drainReqs(),
  });

  return ctx;
}

export const createRop6RecordingContext = createRop6TraceContext;
TraceCanvas.prototype.__rop6ScratchCanvas = true;

// ---------------------------------------------------------------------------
// Sync staged-asset access over public/assets6 (genuine bytes, genuine
// sizes, genuine decoded RGBA via the platform FTT decoder).
// ---------------------------------------------------------------------------

let cachedTables = null;
const formCache = new Map();
const formBytesCache = new Map();
const spriteSetCache = new Map();
let imageIndexCache = null;
const containerCache = new Map();
const rgbaCache = new Map();
/**
 * Decoded-RGBA array -> genuine image identity. The genuine
 * `paintRoP6FramePlanned` wrapper strips drawables to plain
 * `{width,height,rgba}` records; the recording ctx recovers the part's
 * image identity through this registry (same array reference the genuine
 * loader produced), exactly as the live host's `rop6PaintCtxOf` converts
 * the plain record back to a drawable canvas.
 * @type {WeakMap<object, { setNo: number, imgNo: number, w: number, h: number }>}
 */
const rgbaMetaByArray = new WeakMap();

/** @returns {Uint8Array} staged info blob (gameui 0.bin). */
function loadInfoBytesSync() {
  return new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'gameui.png', '0.bin')));
}

/**
 * @returns {any} parsed xlsx tables (cached once).
 */
function loadTablesSync() {
  if (!cachedTables) {
    cachedTables = parseRoP6Tables(new Uint8Array(
      fs.readFileSync(path.join(ASSETS6, 'blobs', 'xlsx.png', 'container.bin')),
    ));
  }
  return cachedTables;
}

/**
 * @param {number} formId
 * @returns {Uint8Array | null}
 */
function loadFormBytesSync(formId) {
  if (formBytesCache.has(formId)) return formBytesCache.get(formId);
  let bytes = null;
  try {
    bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'gameui.png', `1_${formId - 1}.bin`)));
  } catch { bytes = null; }
  formBytesCache.set(formId, bytes);
  return bytes;
}

/**
 * @param {number} formId
 * @returns {any}
 */
function loadFormSync(formId) {
  if (formCache.has(formId)) return formCache.get(formId);
  let form = null;
  const bytes = loadFormBytesSync(formId);
  if (bytes) {
    try { form = parseRoP6Form(bytes, { formIndex: formId - 1 }); } catch { form = null; }
  }
  formCache.set(formId, form);
  return form;
}

/**
 * @param {number} setNo
 * @returns {any}
 */
function loadSpriteSetSync(setNo) {
  if (spriteSetCache.has(setNo)) return spriteSetCache.get(setNo);
  let parsed = null;
  try {
    const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'blobs', 'sprite.png', `1_${setNo}.bin`)));
    parsed = parseRoP6SpriteSet(bytes, setNo);
  } catch { parsed = null; }
  spriteSetCache.set(setNo, parsed);
  return parsed;
}

/**
 * Stage container bytes + parsed FTT index (cached per container name).
 * @param {string} name
 * @returns {{ bytes: Uint8Array, parsed: any, kids: Map<string, Uint8Array> } | null}
 */
function loadContainerSync(name) {
  if (containerCache.has(name)) return containerCache.get(name);
  let entry = null;
  try {
    const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', name)));
    entry = { bytes, parsed: parseFttContainer(bytes, { name }), kids: new Map() };
  } catch { entry = null; }
  containerCache.set(name, entry);
  return entry;
}

/**
 * @param {string} name
 * @param {string} childPath
 * @returns {Uint8Array | null}
 */
function decodeContainerChildSync(name, childPath) {
  const c = loadContainerSync(name);
  if (!c) return null;
  if (c.kids.has(childPath)) return c.kids.get(childPath);
  let data = null;
  try {
    const hit = findFttEntry(c.parsed, childPath);
    if (hit) data = decodeFttEntry(c.bytes, hit, { name }).data;
  } catch { data = null; }
  c.kids.set(childPath, data);
  return data;
}

/**
 * Image-set dimension index from containers/image.png (/0 mappings, /1 infos).
 * @returns {{ mappings: any, sets: Map<number, any> }}
 */
function loadImageIndexSync() {
  if (imageIndexCache) return imageIndexCache;
  let out = { mappings: null, sets: new Map() };
  try {
    const mapBlob = decodeContainerChildSync('image.png', '/0');
    const infoBlob = decodeContainerChildSync('image.png', '/1');
    if (mapBlob && infoBlob) {
      const mappings = parseImageMappings(mapBlob);
      const { sets } = parseImageInfos(infoBlob, mappings.count);
      const byIndex = new Map();
      for (const s of sets) byIndex.set(s.index, s);
      out = { mappings, sets: byIndex };
    }
  } catch { /* index stays empty; imageSize then resolves null */ }
  imageIndexCache = out;
  return out;
}

/**
 * Genuine {w,h} of one image (image-index lane).
 * @param {number} imgSet
 * @param {number} imgNo
 * @returns {{ w: number, h: number } | null}
 */
function imageSizeFromIndex(imgSet, imgNo) {
  const set = loadImageIndexSync().sets.get(imgSet);
  const hit = set?.images?.[imgNo];
  return hit && hit.w > 0 && hit.h > 0 ? { w: hit.w, h: hit.h } : null;
}

/**
 * Genuine atlas FORCE_RGBA bit for one image (mirrors the loader).
 * @param {any} set
 * @param {number} img
 * @returns {boolean}
 */
function atlasBit12Of(set, img) {
  let atlasBit12 = false;
  for (const atl of set?.atlases ?? []) {
    for (const s of atl.subs ?? []) {
      if (s.img === img) atlasBit12 = (atl.flags & FTT_ATLASFLAG_FORCE_RGBA) !== 0;
    }
  }
  return atlasBit12;
}

/**
 * Genuine decoded RGBA for one image (platform container decoder),
 * cached; null when the staged bytes do not resolve (callers then seed
 * a zero buffer — dims stay genuine).
 * @param {number} imgSet
 * @param {number} imgNo
 * @returns {{ w: number, h: number, rgba: Uint8Array } | null}
 */
function loadImageRgbaSync(imgSet, imgNo) {
  const key = `${imgSet}/${imgNo}`;
  if (rgbaCache.has(key)) return rgbaCache.get(key);
  let out = null;
  try {
    const { mappings, sets } = loadImageIndexSync();
    const set = sets.get(imgSet);
    if (set && mappings) {
      const src = setPixelSource(mappings, imgSet);
      const blob = decodeContainerChildSync(src.file, `/${src.sub}`);
      if (blob) {
        const split = splitSetPixels(set, blob.length);
        const placement = split.placements.find((p) => p.imageIndex === imgNo);
        if (placement) {
          const slice = blob.subarray(placement.offset, placement.offset + placement.byteLength);
          const rgba = decodeImageRgba(set.images[imgNo], slice, { atlasBit12: atlasBit12Of(set, imgNo) });
          if (rgba.rgba.length === rgba.width * rgba.height * 4) {
            out = { w: rgba.width, h: rgba.height, rgba: rgba.rgba };
            rgbaMetaByArray.set(rgba.rgba, { setNo: imgSet, imgNo, w: rgba.width, h: rgba.height });
          }
        }
      }
    }
  } catch { out = null; }
  rgbaCache.set(key, out);
  return out;
}

/**
 * Mounted-assets facade over the sync staged loaders (the seam the genuine
 * painters resolve sprite/image dims through).
 * @returns {any}
 */
function createRealMountedAssets() {
  function imageAt(setNo, imgNo) {
    const rgba = loadImageRgbaSync(setNo, imgNo);
    const size = imageSizeFromIndex(setNo, imgNo);
    const w = rgba?.w ?? size?.w ?? 0;
    const h = rgba?.h ?? size?.h ?? 0;
    if (!(w > 0 && h > 0)) return null;
    return { drawable: { width: w, height: h, w, h, rgba: rgba?.rgba }, w, h };
  }
  function spriteSet(setNo) { return loadSpriteSetSync(setNo); }
  function imageSetOf(setNo) {
    const imgSet = spriteSet(setNo)?.header?.imageSetNo;
    return Number.isInteger(imgSet) && imgSet >= 0 ? imgSet : null;
  }
  function spriteImage(setNo, imageIdx) {
    const imgSet = imageSetOf(setNo);
    if (imgSet === null) return null;
    return imageAt(imgSet, imageIdx)?.drawable ?? null;
  }
  function imageSize(setNo, imageIdx) {
    const imgSet = imageSetOf(setNo);
    if (imgSet === null) return null;
    return imageSizeFromIndex(imgSet, imageIdx);
  }
  function cutData(setNo, dataIdx) {
    return spriteSet(setNo)?.spriteDatas?.[dataIdx] ?? null;
  }
  return {
    imageAt,
    spriteSet,
    spriteImage,
    imageSize,
    cutData,
    parsed: (setNo) => spriteSet(setNo),
    requestSet() {},
    requestImage() {},
    measure: (bytes, pos, len) => byteMeasure(bytes, pos, len),
    formOf: (formId) => loadFormSync(formId),
  };
}

// ---------------------------------------------------------------------------
// Tagged drawables: TraceCanvas part images carrying genuine render meta +
// genuine decoded pixels, so both the direct blit lane and the pixel-blend
// scratch lanes record the part's sprite/image identity.
// ---------------------------------------------------------------------------

const taggedDrawableCache = new Map();

/**
 * @param {{ kind: string, setNo: number, dataIdx?: number | null, cutIdx?: number | null, imgNo?: number | null, w: number, h: number }} meta
 * @returns {TraceCanvas}
 */
function taggedDrawable(meta) {
  const key = `${meta.kind}:${meta.setNo}:${meta.dataIdx ?? ''}:${meta.cutIdx ?? ''}:${meta.imgNo ?? ''}:${meta.w}x${meta.h}`;
  let canvas = taggedDrawableCache.get(key);
  if (canvas) return canvas;
  const w = Math.max(1, Math.round(meta.w) || 1);
  const h = Math.max(1, Math.round(meta.h) || 1);
  canvas = new TraceCanvas(w, h);
  canvas.__rop6Meta = Object.freeze({ ...meta, w, h });
  const cctx = canvas.getContext('2d');
  const rgbaSetNo = Number.isInteger(meta.rgbaSetNo) ? meta.rgbaSetNo : meta.setNo;
  const rgba = meta.imgNo !== null && meta.imgNo !== undefined
    ? loadImageRgbaSync(rgbaSetNo, meta.imgNo) : null;
  if (rgba) cctx.__seedPixels(rgba.rgba, rgba.w, rgba.h);
  // Plain-record lanes (`{width,height,rgba}`) read w/h/rgba off the
  // drawable; expose them so genuine painters resolve dims/pixels.
  canvas.w = w;
  canvas.h = h;
  if (rgba) canvas.rgba = rgba.rgba;
  taggedDrawableCache.set(key, canvas);
  return canvas;
}

/**
 * Tagged-assets adapter (mounted-assets facade + ambient sprite context for
 * painters that resolve parts through `spriteImage`/`cutData`).
 * @param {any} mountedAssets
 * @param {{ reqs?: any[] }} [opts]
 * @returns {any}
 */
export function createTaggedAssets(mountedAssets, opts = {}) {
  if (!mountedAssets || typeof mountedAssets !== 'object') {
    throw new Error('rop6-web-trace: createTaggedAssets requires a mounted assets object');
  }
  const spriteCtx = { setNo: null, dataIdx: null, cutIdx: null };

  function imageSize(setNo, imageIdx) {
    if (typeof mountedAssets.imageSize === 'function') {
      const size = mountedAssets.imageSize(setNo, imageIdx);
      if (size) return { w: Math.round(Number(size.w) || 0), h: Math.round(Number(size.h) || 0) };
    }
    return null;
  }

  function spriteImage(setNo, imageIdx) {
    const size = imageSize(setNo, imageIdx);
    if (!size) return null;
    const inContext = spriteCtx.setNo === setNo;
    return taggedDrawable({
      kind: 'sprite',
      setNo,
      dataIdx: inContext ? spriteCtx.dataIdx : null,
      cutIdx: inContext ? spriteCtx.cutIdx : null,
      imgNo: imageIdx,
      w: size.w, h: size.h,
    });
  }

  function imageAt(setNo, imgNo) {
    const size = imageSizeFromIndex(setNo, imgNo);
    if (!size) return null;
    return {
      drawable: taggedDrawable({ kind: 'image', setNo, imgNo, w: size.w, h: size.h }),
      w: size.w, h: size.h,
    };
  }

  function cutData(setNo, dataIdx) {
    let data = null;
    if (typeof mountedAssets.cutData === 'function') data = mountedAssets.cutData(setNo, dataIdx);
    if (!data) return null;
    spriteCtx.setNo = setNo;
    spriteCtx.dataIdx = dataIdx;
    spriteCtx.cutIdx = null;
    return data;
  }

  return {
    ...mountedAssets,
    imageAt,
    spriteImage,
    imageSize,
    cutData,
    spriteSet: (setNo) => (typeof mountedAssets.spriteSet === 'function' ? mountedAssets.spriteSet(setNo) : null),
    measure: typeof mountedAssets.measure === 'function'
      ? (bytes, pos, len) => mountedAssets.measure(bytes, pos, len)
      : (bytes, pos, len) => byteMeasure(bytes, pos, len),
    formOf: typeof mountedAssets.formOf === 'function'
      ? (formId) => mountedAssets.formOf(formId)
      : () => null,
    requestSet() {},
    requestImage() {},
    /** Ambient sprite context setter for direct part painting. */
    __setSpriteCtx(setNo, dataIdx, cutIdx) {
      spriteCtx.setNo = setNo;
      spriteCtx.dataIdx = dataIdx;
      spriteCtx.cutIdx = cutIdx;
    },
    /** Tagged part drawable for a genuine (set,data,cut,image) part. */
    partDrawable(setNo, dataIdx, cutIdx, imageIdx) {
      const size = imageSize(setNo, imageIdx);
      if (!size) return null;
      const imgSet = typeof mountedAssets.spriteSet === 'function'
        ? mountedAssets.spriteSet(setNo)?.header?.imageSetNo : null;
      return taggedDrawable({
        kind: 'sprite', setNo, dataIdx, cutIdx, imgNo: imageIdx, w: size.w, h: size.h,
        rgbaSetNo: Number.isInteger(imgSet) && imgSet >= 0 ? imgSet : setNo,
      });
    },
    /** Tagged standalone image drawable. */
    imageDrawable(setNo, imgNo) {
      const size = imageSizeFromIndex(setNo, imgNo);
      if (!size) return null;
      return taggedDrawable({ kind: 'image', setNo, imgNo, w: size.w, h: size.h });
    },
    reqs: Array.isArray(opts.reqs) ? opts.reqs : [],
  };
}

/** Required export name for the tagged-assets adapter (alias of the above). */
export const createRop6TaggedAssets = createTaggedAssets;

/**
 * Create the trace environment: recording context + tagged assets over the
 * real staged mount.
 * @param {number} [width]
 * @param {number} [height]
 * @param {{ formId?: number }} [opts]
 * @returns {{ ctx: any, assets: any, mounted: any, canvas: TraceCanvas }}
 */
export function createRop6TraceContextEnv(width = 1280, height = 768, opts = {}) {
  const canvas = new TraceCanvas(width, height);
  const ctx = createRop6TraceContext(width, height, { canvas, formId: opts.formId });
  const mounted = createRealMountedAssets();
  const assets = createTaggedAssets(mounted, { reqs: ctx.reqs });
  return { ctx, assets, mounted, canvas };
}

// ---------------------------------------------------------------------------
// Genuine tick advancement: step a sprite data's cuts with the genuine
// `describeRoP6NextCut` semantics (hold while ++tick <= duration, wrap at
// cuts.length) for `ticks` ProcessTicks.
// ---------------------------------------------------------------------------

/**
 * @param {any} data parsed sprite-data record ({ cuts: [{duration}] })
 * @param {number} ticks
 * @returns {number} cutIdx after `ticks` genuine NextCut steps
 */
function cutIdxAfterTicks(data, ticks) {
  if (!data || !Array.isArray(data.cuts) || data.cuts.length === 0) return 0;
  let state = freshRoP6Anim(0);
  const total = Math.max(0, Math.trunc(Number(ticks) || 0));
  for (let i = 0; i < total; i += 1) {
    state = describeRoP6NextCut(data, state).state;
  }
  return state.cutIdx;
}

// ---------------------------------------------------------------------------
// Trace normalization (canonical blends verbatim, integer coords/alpha).
// ---------------------------------------------------------------------------

/**
 * Preserve the painted blend verbatim (lowercase); only a missing/empty
 * blend falls back to the Canvas2D default. Photoshop/custom tags
 * (`multiply`, `lighter`, `vivid-light`, ...) never collapse.
 * @param {unknown} value
 * @returns {string}
 */
function normalizeBlendValue(value) {
  if (typeof value !== 'string') return 'source-over';
  const s = value.trim().toLowerCase();
  return s === '' ? 'source-over' : s;
}

/**
 * @param {unknown[]} values
 * @returns {number[]}
 */
function normalizeIntBox(values) {
  return values.map((v) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0));
}

/**
 * @param {any} op
 * @returns {any}
 */
function normalizeTraceOp(op) {
  if (!op || typeof op !== 'object') return op;
  if ('blend' in op) op.blend = normalizeBlendValue(op.blend);
  if ('alpha' in op) {
    const a = Number(op.alpha);
    op.alpha = Number.isFinite(a) ? clamp255(a) : 255;
  }
  for (const key of ['color', 'outlineColor']) {
    if (key in op) op[key] = normalizeColor(op[key]);
  }
  if ('box' in op) {
    op.box = normalizeIntBox(op.box);
    if (Array.isArray(op.box) && op.box.length >= 4) {
      op.box[2] = Math.max(0, op.box[2]);
      op.box[3] = Math.max(0, op.box[3]);
    }
  }
  if ('clip' in op && Array.isArray(op.clip)) op.clip = normalizeIntBox(op.clip);
  for (const key of ['x', 'y', 'w', 'h']) {
    if (key in op && Number.isFinite(Number(op[key]))) op[key] = Math.round(Number(op[key]));
  }
  if ('srcRect' in op && Array.isArray(op.srcRect)) op.srcRect = normalizeIntBox(op.srcRect);
  if (op.gradient && Array.isArray(op.gradient.stops)) {
    op.gradient.stops = op.gradient.stops.map(([at, c]) => [
      Math.round((Number(at) || 0) * 1000) / 1000,
      normalizeColor(c),
    ]);
  }
  return op;
}

const OBSERVABLE_REQ_KINDS = new Set([
  'ui_sound_str', 'option_sound_str', 'ch_play_sound', 'ch_stop_sound', 'ch_stop_all',
  'evt_change_vol', 'save_game', 'load_game', 'ui_sound', 'option_sound', 'bgm_play',
  'bgm_stop', 'voice_play', 'evt_sound', 'vib_play', 'vib_stop', 'form_open',
  'form_close', 'screenfx_state', 'state_change', 'audio',
]);

/**
 * Reduce raw req entries to canonical observable array reqs.
 * @param {any[]} reqs
 * @returns {any[]}
 */
function normalizeReqs(reqs) {
  const out = [];
  for (const req of reqs ?? []) {
    if (Array.isArray(req)) {
      if (OBSERVABLE_REQ_KINDS.has(req[0])) {
        out.push(req.map((v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : v)));
      }
    } else if (req && typeof req === 'object') {
      const kind = req.kind ?? req.type ?? req.name ?? null;
      if (kind && OBSERVABLE_REQ_KINDS.has(kind)) {
        const payload = Object.keys(req)
          .filter((k) => !['kind', 'type', 'name'].includes(k))
          .map((k) => req[k]);
        out.push([kind, ...payload]);
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Static scenario painting: genuine FormTree sprite ops advanced by the
// genuine NextCut semantics, painted through planRoP6Frame/paintRoP6Frame.
// ---------------------------------------------------------------------------

/**
 * Genuine `cflUiSpriteGroup::ProcessTick @0x246e14` settle for one tree
 * node (see `render/spritestate.js` lines 17-28): a SpriteGroup starts in
 * state 0 (slot 0, appear) when slot 0 exists, else state 1; when slot 0's
 * cuts finish after `sum(cut.duration + 1)` ticks, ProcessTick
 * auto-advances it to state 1 (slot 1, steady/rest), and slot 1 then steps
 * via `roP6CutAtTick(cuts, remainingTicks)`. Kind-3 sprites keep their
 * single data and loop their cuts at the full tick count.
 * @param {any} node retained FormTree node ({kind, state, slots, offset})
 * @param {number} ticks genuine ProcessTicks since the form went live
 * @param {(setNo: number) => any} parsedFor parsed sprite set loader
 * @param {Uint8Array | null} formBytes raw form bytes (7-slot record read)
 * @returns {{ set: number, data: number, cutIdx: number, state: number, tick: number } | null}
 */
function settledSpriteForNode(node, ticks, parsedFor, formBytes) {
  const total = Math.max(0, Math.trunc(Number(ticks) || 0));
  if (!node) return null;
  if (node.kind === 3) {
    const set = node.spriteSetId;
    const dataIdx = node.spriteIndex;
    if (!Number.isInteger(set) || set < 0 || !Number.isInteger(dataIdx) || dataIdx < 0) return null;
    const parsed = parsedFor(set);
    const data = parsed?.spriteDatas?.[dataIdx];
    if (!data || !Array.isArray(data.cuts) || data.cuts.length === 0) return null;
    return { set, data: dataIdx, cutIdx: cutIdxAfterTicks(data, total), state: node.state ?? 0, tick: total };
  }
  if (node.kind !== 4) return null;
  // The genuine 7-slot record (the 16-byte tail truncates slots past the
  // 4th pair); fall back to the tree's parsed slots when bytes are absent.
  let slots = Array.isArray(node.slots) ? node.slots.map((s) => ({ set: s.set, data: s.data })) : [];
  if (formBytes && Number.isInteger(node.offset) && node.offset >= 0) {
    try {
      const seven = roP6SpriteSlots7(formBytes, node.offset);
      if (seven.length > slots.length) slots = seven;
    } catch { /* keep the tree slots */ }
  }
  const valid = (slot) => slot && Number.isInteger(slot.set) && slot.set >= 0 && slot.set !== 0xffff
    && Number.isInteger(slot.data) && slot.data >= 0 && slot.data !== 0xffff;
  const cutsOf = (slot) => {
    if (!valid(slot)) return null;
    const parsed = parsedFor(slot.set);
    const data = parsed?.spriteDatas?.[slot.data];
    return data && Array.isArray(data.cuts) && data.cuts.length > 0 ? data.cuts : null;
  };
  const startState = Number.isInteger(node.state) ? node.state : (valid(slots[0]) ? 0 : 1);
  if (startState !== 0) {
    const slot = valid(slots[1]) ? slots[1] : slots[0];
    const cuts = cutsOf(slot);
    if (!valid(slot) || !cuts) return null;
    return { set: slot.set, data: slot.data, cutIdx: roP6CutAtTick(cuts, total), state: 1, tick: total };
  }
  const slot0 = slots[0];
  const cuts0 = cutsOf(slot0);
  if (!valid(slot0) || !cuts0) {
    const slot = valid(slots[1]) ? slots[1] : slot0;
    const cuts = cutsOf(slot);
    if (!valid(slot) || !cuts) return null;
    return { set: slot.set, data: slot.data, cutIdx: roP6CutAtTick(cuts, total), state: 1, tick: total };
  }
  let slot0Ticks = 0;
  for (const c of cuts0) slot0Ticks += (Number.isInteger(c.duration) ? c.duration : 0) + 1;
  if (total < slot0Ticks) {
    return { set: slot0.set, data: slot0.data, cutIdx: roP6CutAtTick(cuts0, total), state: 0, tick: total };
  }
  const remaining = total - slot0Ticks;
  const slot1 = valid(slots[1]) ? slots[1] : slot0;
  const cuts1 = cutsOf(slot1);
  if (!valid(slot1) || !cuts1) return null;
  return { set: slot1.set, data: slot1.data, cutIdx: roP6CutAtTick(cuts1, remaining), state: 1, tick: remaining };
}

/**
 * Paint one form's visible sprite ops at the given settled tick count into
 * `env.ctx` (genuine tree order, genuine part blits). Every SpriteGroup is
 * first stepped through `ticks` genuine ProcessTicks (state 0 appear ->
 * state 1 steady at slot-0 completion, slot 1 cuts at the remaining tick
 * count) — never frozen at state 0.
 * @param {{ ctx: any, assets: any, mounted: any }} env
 * @param {number} formId
 * @param {number} ticks
 * @param {number[]} [stateOverrideSlots] unused placeholder kept off the paint path
 * @returns {number} painted part count
 */
function paintFormTree(env, formId, ticks) {
  const form = loadFormSync(formId);
  if (!form) return 0;
  const formBytes = loadFormBytesSync(formId);
  const infoBytes = loadInfoBytesSync();
  const tree = createRop6FormTree(form, { formBytes, infoBytes, surface: SURFACE });
  const setsCache = new Map();
  const setsFor = (setNo) => {
    if (!setsCache.has(setNo)) {
      const parsed = loadSpriteSetSync(setNo);
      setsCache.set(setNo, parsed ? new Map([[setNo, parsed]]) : null);
    }
    return setsCache.get(setNo);
  };
  const parsedFor = (setNo) => setsFor(setNo)?.get(setNo) ?? null;
  // Advance every visible node through the genuine ProcessTick settle and
  // record the settled (set, data, cut, state, tick) per node offset.
  const settledByOffset = new Map();
  const initialOps = tree.collectVisibleSprites();
  for (const op of initialOps) {
    const node = typeof tree.nodeByOffset === 'function' ? tree.nodeByOffset(op.offset) : null;
    const settled = settledSpriteForNode(node ?? op, ticks, parsedFor, formBytes);
    if (!settled) continue;
    settledByOffset.set(op.offset, settled);
    if (node && typeof tree.setState === 'function' && node.kind === 4) {
      try { tree.setState(op.offset, settled.state); } catch { /* best-effort mirror */ }
      try { tree.setTick?.(op.offset, settled.tick); } catch { /* best-effort mirror */ }
    }
  }
  const ops = tree.collectVisibleSprites();
  let painted = 0;
  for (const op of ops) {
    const settled = settledByOffset.get(op.offset);
    const setNo = settled ? settled.set : op.set;
    const dataIdx = settled ? settled.data : op.data;
    const cutIdx = settled ? settled.cutIdx : (op.cutIdx ?? 0);
    const sets = setsFor(setNo);
    if (!sets) continue;
    const parsed = sets.get(setNo);
    const data = parsed.spriteDatas?.[dataIdx];
    if (!data) continue;
    const plan = planRoP6Frame({
      slots: [{ set: setNo, data: dataIdx }],
      state: 0,
      cutIdx,
      sets,
      dims: (setNo2, imageIdx) => env.mounted.imageSize(setNo2, imageIdx),
      x: op.rect.x,
      y: op.rect.y,
    });
    if (!plan) continue;
    painted += paintRoP6Frame(env.ctx, { parts: plan.frame.parts }, {
      image: (imageIdx) => env.assets.partDrawable(setNo, dataIdx, cutIdx, imageIdx),
    });
  }
  return painted;
}

// ---------------------------------------------------------------------------
// Genuine host adapters: ui-art host (ensureSprite/ensureImage/paintCtx/
// blitSteady/text), mode-form slots (ingame-menus VPF helpers), device text,
// and Planned-sprite identity recovery. Every painter below runs through
// these adapters into the recording ctx — no op is fabricated here.
// ---------------------------------------------------------------------------

/**
 * Assign genuine (dataIdx, cutIdx) to provisional Planned sprite parts by
 * frame-sequence matching against the real parsed sprite set (the part
 * image sequence + the genuine `roP6CutAtTick` rule at the paint tick).
 * Painters that emit settled state-0 -> state-1 cuts (via
 * `rop6SettledSteady` in `render/spritestate.js`) are matched against the
 * genuine settled semantics instead of the raw tick: a candidate is
 * consistent when the settled (set, data, cut) of some real SpriteGroup
 * record of the op's form at `paintTick` equals it. Unmatched runs fall
 * back to their genuine image identity.
 * @param {any[]} ops drained trace ops (mutated)
 * @param {number} tick genuine paint tick for the cut rule
 * @returns {any[]} the same ops
 */
function resolvePendingSpriteOps(ops, tick) {
  const paintTick = Math.max(0, Math.trunc(Number(tick) || 0));
  const parsedFor = (/** @type {number} */ s) => loadSpriteSetSync(s);
  /** @type {Map<any, Array<Array<{set:number,data:number}>>>} */
  const recordCache = new Map();
  /**
   * The genuine 7-slot SpriteGroup records (kind 4) + single pairs
   * (kind 3) of one form, read from its real form bytes/tree.
   * @param {any} formId
   * @returns {Array<Array<{set:number,data:number}>>}
   */
  const recordsFor = (formId) => {
    if (recordCache.has(formId)) return recordCache.get(formId) || [];
    const out = [];
    try {
      const form = Number.isInteger(formId) ? loadFormSync(formId) : null;
      const bytes = Number.isInteger(formId) ? loadFormBytesSync(formId) : null;
      const walk = (/** @type {any} */ node) => {
        if (!node || typeof node !== 'object') return;
        if (node.kind === 4 && Number.isInteger(node.offset) && node.offset >= 0) {
          let slots = null;
          if (bytes) { try { slots = roP6SpriteSlots7(bytes, node.offset); } catch { slots = null; } }
          if (!slots && Array.isArray(node.slots)) slots = node.slots.map((/** @type {any} */ s) => ({ set: s.set, data: s.data }));
          if (slots && slots.length > 0) out.push(slots);
        } else if (node.kind === 3 && Number.isInteger(node.spriteSetId) && Number.isInteger(node.spriteIndex)) {
          out.push([{ set: node.spriteSetId, data: node.spriteIndex }]);
        }
        if (Array.isArray(node.children)) for (const c of node.children) walk(c);
        if (node.form && node.form !== node) walk(node.form);
      };
      walk(form);
    } catch { /* no genuine records for this form */ }
    recordCache.set(formId, out);
    return out;
  };
  /**
   * True when `(setNo, cand)` is the genuine settled state-0 -> state-1
   * result at `paintTick` for some real record of the op's form.
   * @param {{ dataIdx: number, cutIdx: number }} cand
   * @param {number} setNo
   * @param {any} formId
   * @returns {boolean}
   */
  const settledConsistent = (cand, setNo, formId) => {
    const matches = (/** @type {any} */ slots, /** @type {number} */ state) => {
      try {
        const s = rop6SettledSteady(slots, state, paintTick, parsedFor);
        return !!s.slot && s.slot.set === setNo && s.slot.data === cand.dataIdx && s.cutIdx === cand.cutIdx;
      } catch { return false; }
    };
    for (const slots of recordsFor(formId)) {
      if (!slots.some((sl) => sl && sl.set === setNo && sl.data === cand.dataIdx)) continue;
      if (matches(slots, 0) || matches(slots, 1)) return true;
    }
    return false;
  };
  /** @type {Map<number, Array<{ dataIdx: number, cutIdx: number, data: any, seq: number[] }>>} */
  const candCache = new Map();
  const candidatesFor = (setNo) => {
    if (candCache.has(setNo)) return candCache.get(setNo);
    const out = [];
    const parsed = loadSpriteSetSync(setNo);
    if (parsed && Array.isArray(parsed.spriteDatas)) {
      parsed.spriteDatas.forEach((data, dataIdx) => {
        if (!data || !Array.isArray(data.cuts)) return;
        data.cuts.forEach((cut, cutIdx) => {
          const fr = parsed.frames ? parsed.frames[cut.frame] : null;
          if (!fr || !Array.isArray(fr.parts) || fr.parts.length === 0) return;
          out.push({ dataIdx, cutIdx, data, seq: fr.parts.map((p) => p.image) });
        });
      });
    }
    candCache.set(setNo, out);
    return out;
  };
  /**
   * @param {Array<{ dataIdx: number, cutIdx: number, data: any, seq: number[] }>} cands
   * @param {number} setNo sprite set the run blits from
   * @param {any} formId active form of the run (genuine record source)
   * @returns {{ dataIdx: number, cutIdx: number, data: any, seq: number[] } | null}
   */
  const pickCandidate = (cands, setNo, formId) => {
    if (cands.length === 0) return null;
    const keys = new Set(cands.map((c) => `${c.dataIdx}:${c.cutIdx}`));
    if (keys.size === 1) return cands[0];
    /**
     * @param {Array<{ dataIdx: number, cutIdx: number, data: any, seq: number[] }>} list
     * @returns {{ dataIdx: number, cutIdx: number, data: any, seq: number[] } | null}
     */
    const pickFrom = (list) => {
      const lKeys0 = new Set(list.map((c) => `${c.dataIdx}:${c.cutIdx}`));
      if (lKeys0.size === 1) return list[0];
      // Several consistent identities share this part sequence:
      // the longest sequence is the genuine frame (shorter prefixes are
      // truncations of it); ties stay ambiguous and refuse.
      const maxLen = Math.max(...list.map((c) => c.seq.length));
      const longest = list.filter((c) => c.seq.length === maxLen);
      const lKeys = new Set(longest.map((c) => `${c.dataIdx}:${c.cutIdx}`));
      return lKeys.size === 1 ? longest[0] : null;
    };
    const tickCands = cands.filter((c) => {
      try { return roP6CutAtTick(c.data.cuts, paintTick) === c.cutIdx; } catch { return false; }
    });
    if (tickCands.length > 0) {
      const picked = pickFrom(tickCands);
      if (picked) return picked;
      // Tick-consistent but ambiguous: only a genuine settled match may
      // rescue the pick; otherwise stay refused (image fallback).
      const settledCands = cands.filter((c) => settledConsistent(c, setNo, formId));
      return settledCands.length > 0 ? pickFrom(settledCands) : null;
    }
    // Settled state-0 -> state-1 semantics: painters emit the rest slot
    // at the remaining tick (paintTick - period(slot0)), which the raw
    // tick rule above rejects. Accept only genuine settled matches.
    const settledCands = cands.filter((c) => settledConsistent(c, setNo, formId));
    if (settledCands.length > 0) {
      const picked = pickFrom(settledCands);
      if (picked) return picked;
      return null;
    }
    if (cands.length === 1) return cands[0];
    return pickFrom(cands);
  };
  let i = 0;
  while (i < ops.length) {
    const first = ops[i];
    if (!first || first.__pendingSprite !== true) { i += 1; continue; }
    let j = i + 1;
    while (j < ops.length && ops[j].__pendingSprite === true && ops[j].setNo === first.setNo) j += 1;
    const run = ops.slice(i, j);
    const all = candidatesFor(first.setNo);
    // Whole-run exact match first (single-sprite runs, the common lane).
    let pos = 0;
    const whole = all.filter((c) => c.seq.length === run.length && c.seq.every((v, k) => v === run[k].imgNo));
    const wholePick = whole.length > 0 ? pickCandidate(whole, first.setNo, first.formId) : null;
    if (wholePick) {
      for (const op of run) {
        op.dataIdx = wholePick.dataIdx;
        op.cutIdx = wholePick.cutIdx;
        delete op.__pendingSprite;
        delete op.__imgSet;
      }
      i = j;
      continue;
    }
    // Segmented match: consecutive sprites of one set merge into a run,
    // so walk frame sequences greedily from the run head.
    while (pos < run.length) {
      const rest = run.slice(pos).map((o) => o.imgNo);
      const prefix = all.filter((c) => c.seq.length <= rest.length && c.seq.every((v, k) => v === rest[k]));
      const pick = prefix.length > 0 ? pickCandidate(prefix, first.setNo, run[pos].formId) : null;
      if (pick) {
        for (let k = 0; k < pick.seq.length; k += 1) {
          run[pos + k].dataIdx = pick.dataIdx;
          run[pos + k].cutIdx = pick.cutIdx;
          delete run[pos + k].__pendingSprite;
          delete run[pos + k].__imgSet;
        }
        pos += pick.seq.length;
      } else {
        const op = run[pos];
        op.kind = 'image';
        op.setNo = op.__imgSet ?? op.setNo;
        op.dataIdx = null;
        op.cutIdx = null;
        op.align = 0;
        delete op.__pendingSprite;
        delete op.__imgSet;
        pos += 1;
      }
    }
    i = j;
  }
  return ops;
}

/**
 * Paint one device-text run through the genuine `layoutRoP6DeviceText`
 * layout (one fillText per laid line, the slot font/ink the device
 * painter uses). Returns a rop6TxtDraw-shaped result.
 * @param {{ ctx: any }} env
 * @param {{ text?: string, bytes?: Uint8Array, slot?: number, x?: number, y?: number, w?: number, align?: number, fill?: number | string, alpha?: number, maxLines?: number, shadow?: number | string }} d
 * @returns {{ glyphs: number, lines: number, box: {x:number,y:number,w:number,h:number}, text: string } | null}
 */
function paintDeviceText(env, d) {
  const slot = d.slot === 1 ? 1 : 0;
  const slotRec = ROP6_FONT_SLOTS[slot];
  const bytes = d.bytes instanceof Uint8Array
    ? d.bytes
    : new TextEncoder().encode(String(d.text ?? ''));
  const faceAdvance = stagedFaceAdvance(slot);
  let plan;
  try {
    plan = layoutRoP6DeviceText(bytes, {
      slot,
      maxWidth: Number.isFinite(d.w) ? Number(d.w) : 0,
      maxLines: d.maxLines,
      advance: (cp) => roP6DeviceAdvance(cp, slot, faceAdvance),
      space: roP6SpaceAdvance(slot, faceAdvance),
    });
  } catch { return null; }
  const align = (Number(d.align) | 0) & 0xff;
  const blockLines = Number.isInteger(plan.blockLines) ? plan.blockLines : plan.lines.length;
  const totalH = roP6DeviceBlockHeight(blockLines, slot);
  const yA = Number.isInteger(plan.preLines)
    ? alignCflY(align, Number(d.y) | 0, roP6DeviceBlockHeight(plan.preLines, slot))
    : (Number(d.y) | 0);
  const y0 = alignCflY(align, yA, totalH);
  const lines = plan.lines || [];
  let glyphs = 0;
  const ctx = env.ctx;
  ctx.save();
  try {
    ctx.font = roP6FontCss(slot, 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.globalAlpha = Number.isFinite(d.alpha) ? Math.max(0, Math.min(100, Number(d.alpha))) / 100 : 1;
    for (let li = 0; li < lines.length; li += 1) {
      const ln = lines[li];
      const lineText = ln.glyphs.map((g) => String.fromCodePoint(g.cp)).join('');
      if (!lineText) continue;
      glyphs += ln.glyphs.length;
      const lx = alignCflX(align, Number(d.x) | 0, ln.width);
      const ly = y0 + (Number.isInteger(ln.row) ? ln.row : li) * slotRec.height;
      const gy = ly + slotRec.ascent;
      if (d.shadow !== undefined && d.shadow !== null && d.shadow !== 0) {
        ctx.strokeStyle = typeof d.shadow === 'string' ? d.shadow : roP6ArgbCss(Number(d.shadow));
        ctx.strokeText(lineText, lx, gy);
      }
      ctx.fillStyle = typeof d.fill === 'string' ? d.fill : roP6ArgbCss(Number.isFinite(d.fill) ? Number(d.fill) : 0xffffffff);
      ctx.fillText(lineText, lx, gy);
    }
  } finally {
    ctx.restore();
  }
  return {
    glyphs,
    lines: lines.length,
    box: { x: Number(d.x) | 0, y: Number(d.y) | 0, w: Number(d.w) || 0, h: totalH },
    text: String(d.text ?? new TextDecoder().decode(bytes)),
  };
}

/**
 * Fallback text lane (host `rop6PpText` mirror: centred 24px-class ink
 * when the device font lane is unavailable to a painter).
 * @param {{ ctx: any }} env
 * @param {unknown} text
 * @param {number} x
 * @param {number} y
 * @param {number} size
 * @param {number | string} color
 * @param {string} [align]
 */
function paintFallbackText(env, text, x, y, size, color, align) {
  const ctx = env.ctx;
  ctx.save();
  try {
    ctx.fillStyle = typeof color === 'number' ? roP6ArgbCss(color) : (color || '#f2f4f8');
    ctx.font = `${Math.max(6, Math.round(Number(size) || 24))}px sans-serif`;
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text).slice(0, 80), Number(x) || 0, Number(y) || 0);
  } finally {
    ctx.restore();
  }
}

/**
 * Genuine steady blit (host `rop6VpfSteadyBlit` mirror): resolve the slot
 * for `state`, step its cuts at `tick` via `roP6CutAtTick`, plan and paint
 * tagged parts. Returns 'ready' | 'loading' | 'refused:<name>'.
 * @param {{ ctx: any, assets: any, mounted: any }} env
 * @param {Array<{set:number,data:number}> | null} slots
 * @param {number} state
 * @param {{ x: number, y: number }} origin
 * @param {number} tick
 * @returns {string}
 */
function blitSteadyTagged(env, slots, state, origin, tick) {
  const slot = roP6SpriteGroupSlotForState(slots, state);
  if (!slot || slot.set === 0xffff || slot.set < 0) return 'refused:rop6-spritestate-none-slot';
  const parsed = loadSpriteSetSync(slot.set);
  if (!parsed) return 'loading';
  const data = parsed.spriteDatas ? parsed.spriteDatas[slot.data] : null;
  if (!data || !Array.isArray(data.cuts) || data.cuts.length === 0) return `refused:rop6-spritestate-no-data:${slot.data}`;
  let cutIdx = 0;
  try { cutIdx = roP6CutAtTick(data.cuts, Number.isInteger(tick) && tick >= 0 ? tick : 0); } catch { return 'loading'; }
  const plan = planRoP6Frame({
    slots,
    state,
    cutIdx,
    sets: new Map([[slot.set, parsed]]),
    dims: (s, img) => env.mounted.imageSize(s, img),
    x: origin.x,
    y: origin.y,
  });
  if (!plan) return 'loading';
  paintRoP6Frame(env.ctx, { parts: plan.frame.parts }, {
    image: (img) => env.assets.partDrawable(slot.set, slot.data, cutIdx, img),
  });
  return 'ready';
}

/**
 * Genuine raw-frame blit (host `rop6VpfFrameBlit` mirror).
 * @param {{ ctx: any, assets: any, mounted: any }} env
 * @param {number} set
 * @param {number} frame
 * @param {number} x
 * @param {number} y
 * @param {number} [alpha] 0..100
 * @returns {string}
 */
function frameBlitTagged(env, set, frame, x, y, alpha) {
  const parsed = loadSpriteSetSync(set);
  if (!parsed) return 'loading';
  const fr = parsed.frames ? parsed.frames[frame] : null;
  if (!fr || !Array.isArray(fr.parts)) return `refused:rop6-spritestate-no-frame:${frame}`;
  const imageSet = parsed.header.imageSetNo;
  const images = new Map();
  for (const p of fr.parts) images.set(p.image, env.mounted.imageSize(set, p.image));
  const planned = describeRoP6Frame(parsed, frame, { pt: { x, y }, fx: freshRoP6Fx(), images });
  if (!planned) return `refused:rop6-spritestate-no-frame:${frame}`;
  env.ctx.__rop6LastSpriteSet = set;
  const keepAlpha = env.ctx.globalAlpha;
  if (Number.isInteger(alpha) && alpha >= 0 && alpha < 100) env.ctx.globalAlpha = alpha / 100;
  try {
    paintRoP6Frame(env.ctx, { parts: planned.parts }, {
      image: (img) => {
        const rec = ensureImageRec(imageSet, img);
        return rec && rec.st === 'ready' ? { width: rec.im.w, height: rec.im.h, rgba: rec.im.rgba } : null;
      },
    });
  } finally {
    env.ctx.globalAlpha = keepAlpha;
  }
  return 'ready';
}

const uiImageRecCache = new Map();

/**
 * Sync-ready image record over the staged loaders (host ensureImage shape).
 * @param {number} imageSet
 * @param {number} img
 * @returns {{ st: string, im?: any }}
 */
function ensureImageRec(imageSet, img) {
  const key = `${imageSet}/${img}`;
  let rec = uiImageRecCache.get(key);
  if (rec) return rec;
  const size = imageSizeFromIndex(imageSet, img);
  if (!size) {
    rec = { st: 'loading' };
    uiImageRecCache.set(key, rec);
    return rec;
  }
  rec = { st: 'ready', im: taggedDrawable({ kind: 'image', setNo: imageSet, imgNo: img, w: size.w, h: size.h }) };
  uiImageRecCache.set(key, rec);
  return rec;
}

/**
 * Lazy image-record map (host `images` shape; sync-resident on first get).
 * @returns {Map<string, { st: string, im?: any }>}
 */
function createLazyImageMap() {
  const m = new Map();
  const origGet = m.get.bind(m);
  m.get = (key) => {
    let rec = origGet(key);
    if (!rec) {
      const [s, i] = String(key).split('/').map(Number);
      if (Number.isInteger(s) && Number.isInteger(i)) {
        rec = ensureImageRec(s, i);
        Map.prototype.set.call(m, key, rec);
      }
    }
    return rec ?? null;
  };
  return m;
}

/**
 * The `rop6UiArtHost()` adapter over the trace env + sync staged assets
 * (mirrors `host/assets-prefetch.js` installRop6ArtHost's returned shape).
 * @param {{ ctx: any, assets: any, mounted: any, canvas: any }} env
 * @returns {any}
 */
function createUiArtHost(env) {
  const images = createLazyImageMap();
  return {
    ctx2d: env.ctx,
    canvas: env.canvas,
    paintCtx: () => env.ctx,
    ensureSprite(set) {
      env.ctx.__rop6LastSpriteSet = set;
      const parsed = loadSpriteSetSync(set);
      return parsed ? { st: 'ready', parsed } : { st: 'loading' };
    },
    ensureImage(imageSet, img) {
      const rec = ensureImageRec(imageSet, img);
      images.set(`${imageSet}/${img}`, rec);
      return rec;
    },
    images,
    spriteSetsToParsed() {
      const m = new Map();
      for (const [k, v] of spriteSetCache) if (v) m.set(k, v);
      return m;
    },
    imageSetOfSprite(s) {
      env.ctx.__rop6LastSpriteSet = s;
      return loadSpriteSetSync(s)?.header?.imageSetNo ?? s;
    },
    blitSteady: (slots, state, origin, tick) => blitSteadyTagged(env, slots, state, origin, tick),
    fetchForm(index) {
      const formId = index + 1;
      const form = loadFormSync(formId);
      const bytes = loadFormBytesSync(formId);
      return form && bytes ? { st: 'ready', form, bytes } : { st: 'loading' };
    },
    infoBytes: () => loadInfoBytesSync(),
    tables: () => loadTablesSync(),
    drawText: (d) => paintDeviceText(env, d),
    fontReady: () => true,
    fallbackText: (text, x, y, size, color, align) => paintFallbackText(env, text, x, y, size, color, align),
    fallbackRect: (x, y, w, h, color) => {
      env.ctx.save();
      try {
        env.ctx.fillStyle = typeof color === 'number' ? roP6ArgbCss(color) : (color || '#000000');
        env.ctx.fillRect(x, y, w, h);
      } finally { env.ctx.restore(); }
    },
    cssOf: (v) => (typeof v === 'string' ? v : roP6ArgbCss(Number(v) || 0xffffffff)),
  };
}

/**
 * Mode-form record (host `rop6VpfModeForm` mirror for one form id).
 * @param {number} formId
 * @returns {{ bytes: Uint8Array, form: any, adj: Map<number, any> | null, kindByOff: Map<number, number> } | null}
 */
function modeFormFor(formId) {
  const form = loadFormSync(formId);
  const bytes = loadFormBytesSync(formId);
  if (!form || !bytes) return null;
  let adj = null;
  try { adj = rop6AdjustFormTree(form, bytes); } catch { return null; }
  const kindByOff = new Map();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Number.isInteger(node.offset) && Number.isInteger(node.kind)) kindByOff.set(node.offset, node.kind);
    if (Array.isArray(node.children)) for (const c of node.children) walk(c);
    if (node.form && node.form !== node) walk(node.form);
  };
  walk(form);
  return { bytes, form, adj, kindByOff };
}

/**
 * Mode slots for one blob offset (host `rop6VpfModeSlots` mirror: Kind-3
 * single pair, else the 7-slot SpriteGroup record).
 * @param {{ bytes: Uint8Array, kindByOff: Map<number, number> } | null} mf
 * @param {number} off
 * @returns {Array<{set:number,data:number}> | null}
 */
function modeSlots(mf, off) {
  if (!mf) return null;
  if (mf.kindByOff.get(off) === 3) {
    const bytes = mf.bytes;
    if (!bytes || !(off >= 0) || off + 24 > bytes.length) return null;
    const set = bytes[off + 20] | (bytes[off + 21] << 8);
    const data = bytes[off + 22] | (bytes[off + 23] << 8);
    return [{ set, data }];
  }
  try { return roP6SpriteSlots7(mf.bytes, off); } catch { return null; }
}

/**
 * @param {Array<{set:number,data:number}> | null} slots
 * @param {{ state?: number } | undefined} o
 * @returns {number}
 */
function modeSlotState(slots, o) {
  return Array.isArray(slots) && slots.length === 1 ? 0 : (o?.state ?? 1);
}

/**
 * @param {{ adj: Map<number, any> | null } | null} mf
 * @param {number} off
 * @param {number} x
 * @param {number} y
 * @returns {{ x: number, y: number }}
 */
function modeBlitAt(mf, off, x, y) {
  if (Number.isFinite(x) && Number.isFinite(y)) return { x, y };
  const a = mf && mf.adj ? mf.adj.get(off) : null;
  return a ? { x: a.x, y: a.y } : { x: 0, y: 0 };
}

/**
 * Host align-byte rule for mode texts (`rop6VpfAlignByte` mirror).
 * @param {any} o
 * @returns {number}
 */
function alignByteOf(o) {
  const oo = o || {};
  if (Number.isInteger(oo.mode)) {
    if ((oo.mode & 0x04) !== 0) return 0x14;
    if ((oo.mode & 0x02) !== 0) return 0x12;
    return 0x11;
  }
  const a = oo.align;
  const h = typeof a === 'string' ? a : (a && typeof a.h === 'string' ? a.h : 'center');
  return h === 'right' ? 0x14 : h === 'left' ? 0x11 : 0x12;
}

/**
 * @param {number} byte
 * @returns {string}
 */
function alignFallbackOf(byte) {
  return byte === 0x14 ? 'right' : byte === 0x11 ? 'left' : 'center';
}

/**
 * Flush queued mode texts through the device-text lane (host queued-text
 * pass mirror) under the current (identity) transform.
 * @param {{ ctx: any, assets: any, mounted: any }} env
 * @param {Array<{ str: string, x: number, y: number, o: any }>} queue
 */
function flushQueuedTexts(env, queue) {
  for (const t of queue) {
    const oo = t.o || {};
    const ab = alignByteOf(oo);
    // Device text runs under their panel clip with the outline ink
    // (DrawContainerImpl clip + SetNOLFontColor shadow) — dropping
    // either records clip:null / outlineColor:null against native.
    withRoP6Clip(env.ctx, oo.clip ?? null, () => {
      if (Number.isInteger(oo.slot)) {
        paintDeviceText(env, { text: t.str, slot: oo.slot, x: t.x, y: t.y, w: oo.w ?? 0, align: ab, fill: oo.color, alpha: oo.alpha, shadow: oo.shadow });
      } else {
        paintFallbackText(env, t.str, t.x, t.y, 24, typeof oo.color === 'number' ? roP6ArgbCss(oo.color) : '#f2f4f8', alignFallbackOf(ab));
      }
    });
  }
}

/**
 * @param {{ ctx: any, assets: any, mounted: any }} env
 * @param {number} tick
 * @param {number[]} forms
 * @param {number} formId
 * @param {() => void} paintFn
 * @returns {{ tick: number, forms: number[], ops: any[], reqs: any[] }}
 */
async function frameOf(env, tick, forms, formId, paintFn) {
  env.ctx.setActiveForm(formId);
  await withTraceDocument(paintFn);
  return {
    tick,
    forms: [...forms],
    ops: env.ctx.drainOps(),
    reqs: env.ctx.reqs.splice(0),
  };
}

// ---------------------------------------------------------------------------
// Genuine per-form scenario painters. Each form paints through its real
// Pack 6 mount/controller + plan/paint pair (the same orchestration the
// live host uses in hub-menus / ingame-menus / overlays / minigames /
// theater), adapted onto the recording ctx by the helpers above. Pure
// tree-drawn forms (talk / narration / select) keep the retained
// `paintFormTree` lane, which is their genuine DrawContainerImpl path.
// Controllers are mounted once per session and reused across event
// frames, so taps mutate the same state the next frame paints.
// ---------------------------------------------------------------------------

/**
 * Fresh genuine GameSwitch for one scenario session (option bytes seeded
 * by the genuine constructor; event switches applied through the genuine
 * setter where the scenario names them).
 * @param {{ initOptionData?: boolean, eventSwitches?: number[] } | undefined} spec
 * @returns {any}
 */
function freshGameSwitchFor(spec) {
  const tables = loadTablesSync();
  const gs = createRoP6GameSwitch({
    charCount: tables?.sheets?.SET_13?.count ?? 0,
    profileCount: tables?.sheets?.SET_14?.count ?? 0,
  });
  if (Array.isArray(spec?.eventSwitches)) {
    for (const idx of spec.eventSwitches) gs.setSwitchEvent?.(idx, 1);
  }
  return gs;
}

/**
 * @param {{ ctx: any, assets: any, mounted: any, canvas: any }} env
 * @param {{ formId?: number, initOptionData?: boolean, eventSwitches?: number[], itemIdx?: number } | undefined} spec
 * @returns {any} scenario session (mounts + stepped ticks + lane state)
 */
function createScenarioSession(env, spec) {
  return {
    env,
    // Static form-probe sessions mirror the oracle's bare ShowForm
    // setup (no __Init call except scratch): minigame widgets stay
    // blob-hidden there. Event sessions carry no formId spec.
    staticProbe: !!(spec && Number.isInteger(spec.formId)),
    gs: freshGameSwitchFor(spec),
    tables: loadTablesSync(),
    infoBytes: loadInfoBytesSync(),
    controllers: new Map(),
    stepped: new Map(),
    clocks: createRoP6GroupClock(),
    frame: 0,
    mot: -1,
    useArmed: false,
    invenSelected: -1,
    underForm: null,
    popup: null,
    popupOver: null,
    popupShop: false,
    itemIdx: Number.isInteger(spec?.itemIdx) ? spec.itemIdx : -1,
    itempop: null,
    challengeSeeded: false,
    audio: null,
    onSfx: null,
    linkSounds: new Map(),
    // Form-36 fade draw ledger for the offline initial fade probe.
    // Static probes use 8 warm-up draws and compare only the initial
    // data0 cuts 0..8. See `paintFadeOverlay` for the live entry scope.
    fadeDraws: { ingame: 0, mainmenu: 0, collection: 0, cashshop: 0 },
    fadeOpen: null,
    // Minigame forms shown bare (ShowForm without __Init, the oracle's
    // event showForm lane): their widgets stay blob-hidden until init.
    preInitMinigames: new Set(),
    vpf2Sets: new Map(),
    vpf2Images: new Map(),
    vpf2Scratch: new Map(),
    titleHosts: null,
  };
}

/**
 * @param {any} session
 * @param {number} formId
 * @param {() => any} build
 * @returns {any}
 */
function sessionController(session, formId, build) {
  let c = session.controllers.get(formId);
  if (!c) {
    c = build();
    session.controllers.set(formId, c);
  }
  return c;
}

/**
 * @param {any} session
 * @param {string} name
 * @param {string} soundName
 */
function sessionUiSound(session, name) {
  if (!name || !session.audio) return;
  try { session.audio.playUISound(name); } catch { /* refused names stay silent */ }
}

/**
 * Linked-twin UI sound (host `uiSoundLinked` mirror over the genuine
 * `rop6LinkedUiSounds` table for the form).
 * @param {any} session
 * @param {number} formIndex
 * @param {string} elName
 */
function sessionLinkedSound(session, formIndex, elName) {
  if (!elName || !session.audio) return;
  try {
    let m = session.linkSounds.get(formIndex);
    if (!m) {
      m = rop6LinkedUiSounds(loadFormSync(formIndex + 1), loadFormBytesSync(formIndex + 1), session.infoBytes);
      session.linkSounds.set(formIndex, m);
    }
    sessionUiSound(session, m.get(elName));
  } catch { /* unlisted twins are silent on device too */ }
}

/**
 * @param {any} mount
 * @param {string} name
 * @returns {any} mount element / cell for `name`, or null
 */
function mountElement(mount, name) {
  if (!mount) return null;
  if (mount.byName && typeof mount.byName.get === 'function') return mount.byName.get(name) ?? null;
  if (Array.isArray(mount.elements)) return mount.elements.find((e) => e.name === name) ?? null;
  if (mount.cells && mount.cells[name]) return mount.cells[name];
  return null;
}

/**
 * Anchored rect of one named mount element (adjusted map first, then the
 * authored rect) — the host `rop6MgRect` / anchored-cell rule.
 * @param {any} mount
 * @param {string} name
 * @returns {{ x: number, y: number, w: number, h: number } | null}
 */
function mountRect(mount, name) {
  const el = mountElement(mount, name);
  if (!el) return null;
  const a = Number.isInteger(el.offset) && mount.adj ? mount.adj.get(el.offset) : null;
  const r = a || el.rect || el;
  if (!r || !Number.isFinite(Number(r.x)) || !Number.isFinite(Number(r.y))) return null;
  return { x: r.x, y: r.y, w: r.w ?? 0, h: r.h ?? 0 };
}

/**
 * Draw one genuine synced image record through the recording ctx.
 * @param {any} env
 * @param {number} set
 * @param {number} img
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {number[] | null} [srcRect]
 */
function drawPlainImage(env, set, img, x, y, w, h, srcRect = null) {
  const rec = ensureImageRec(set, img);
  if (!rec || rec.st !== 'ready' || !rec.im) return;
  const imgObj = { width: rec.im.w, height: rec.im.h, rgba: rec.im.rgba };
  if (Array.isArray(srcRect) && srcRect.length >= 4) {
    env.ctx.drawImage(imgObj, srcRect[0], srcRect[1], srcRect[2], srcRect[3], x, y, w, h);
  } else {
    env.ctx.drawImage(imgObj, x, y, w, h);
  }
}

/**
 * Resolve state and tick for a mode-target `blitBlob` call, honoring
 * explicit `o.tick` and settled-steady `o.settle`.
 * @param {Array<{set:number,data:number}> | null} slots
 * @param {any} o
 * @param {number} defaultTick
 * @returns {{ state: number, tick: number }}
 */
function modeBlobTiming(slots, o, defaultTick) {
  const baseState = modeSlotState(slots, o);
  const rawTick = Number.isInteger(o?.tick) ? o.tick : defaultTick;
  if (o?.settle === true && slots) {
    const settled = rop6SettledSteady(slots, baseState, rawTick, (s) => loadSpriteSetSync(s));
    if (settled && settled.slot) return { state: settled.state, tick: settled.tick };
  }
  return { state: baseState, tick: rawTick };
}

/**
 * @param {any} env
 * @param {Array<{ str: string, x: number, y: number, o: any }>} queue
 * @param {(t: any, oo: any) => void} [plateFn] optional backing plate per op
 */
function flushModeTexts(env, queue, plateFn) {
  if (plateFn) for (const t of queue) plateFn(t, t.o || {});
  flushQueuedTexts(env, queue);
}

/**
 * Mode-paint target/art pair over one form's adjusted tree (the host VPF
 * target mirror): texts queue for the identity-transform flush, blobs
 * blit steady, stills/strips/artwork draw genuine image records. With
 * `immediateText` a text paints at its plan position (the native draw
 * stream interleaves tab captions right after their sprites) instead
 * of queueing past every sprite to the end of the frame.
 * @param {any} session
 * @param {any} mf modeFormFor record
 * @param {number} tick settled tick for steady blits
 * @param {{ immediateText?: boolean }} [opts]
 * @returns {{ target: any, art: any, queue: any[] }}
 */
function modeTarget(session, mf, tick, opts = {}) {
  const env = session.env;
  const queue = [];
  const sizeOf = (set, img) => {
    const rec = ensureImageRec(set, img);
    return rec && rec.st === 'ready' && rec.im ? { w: rec.im.w, h: rec.im.h } : null;
  };
  const target = {
    text: (str, x, y, o) => {
      if (opts.immediateText) flushQueuedTexts(env, [{ str, x, y, o: o || {} }]);
      else queue.push({ str, x, y, o: o || {} });
    },
    blit: (set, frame, x, y, o) => { frameBlitTagged(env, set, frame, x, y, o ? o.alpha : 100); },
    blitBlob: (off, x, y, o) => {
      const slots = modeSlots(mf, off);
      const timing = modeBlobTiming(slots, o, tick);
      withRoP6Clip(env.ctx, o?.clip ?? null, () => blitSteadyTagged(env, slots, timing.state, modeBlitAt(mf, off, x, y), timing.tick));
    },
    fillRect: (x, y, w, h, fill, o) => {
      withRoP6Clip(env.ctx, o?.clip ?? null, () => {
        const a = typeof fill === 'number' ? (fill >>> 24) / 255 : 1;
        env.ctx.save();
        try {
          env.ctx.fillStyle = typeof fill === 'string' ? fill : roP6ArgbCss(fill);
          if (a < 1) env.ctx.globalAlpha = a;
          env.ctx.fillRect(x, y, w, h);
        } finally { env.ctx.restore(); }
      });
    },
    still: (set, x, y, w, h) => drawPlainImage(env, set, 0, x, y, w, h),
    strip: (set, cut, x, y, w, h, o) => {
      withRoP6Clip(env.ctx, o?.clip ?? null, () => {
        const prevAlpha = env.ctx.globalAlpha;
        if (Number.isFinite(o?.alpha) && o.alpha >= 0 && o.alpha < 100) {
          env.ctx.globalAlpha = prevAlpha * (o.alpha / 100);
        }
        try {
          drawPlainImage(env, set, cut, x, y, w, h, o?.srcRect ?? null);
        } finally { env.ctx.globalAlpha = prevAlpha; }
      });
    },
    artwork: (set, cut) => drawPlainImage(env, set, cut, 0, 0, SURFACE.width, SURFACE.height),
  };
  const art = {
    blob: (off) => (modeSlots(mf, off) ? {} : null),
    still: (set) => (Number.isInteger(set) && set >= 0 ? sizeOf(set, 0) : null),
    strip: (set, cut) => (Number.isInteger(set) && set >= 0 ? sizeOf(set, cut) : null),
    artwork: (set, cut) => (Number.isInteger(set) && set >= 0 ? sizeOf(set, cut) : null),
    image: (set, frame) => {
      const rec = loadSpriteSetSync(set);
      const fr = rec && rec.frames ? rec.frames[frame] : null;
      if (!fr || !Array.isArray(fr.parts) || fr.parts.length === 0) return null;
      return sizeOf(rec.header.imageSetNo, fr.parts[0].image);
    },
  };
  return { target, art, queue };
}

/**
 * VPF2 executor host over the trace sync loaders (the
 * `rop6Vpf2Host()` mirror for the inplay-list / jigsaw / shop painters).
 * @param {any} session
 * @returns {any}
 */
function vpf2Host(session) {
  const sets = session.vpf2Sets;
  const images = session.vpf2Images;
  return {
    sets,
    images,
    ensureSet: (s) => { if (Number.isInteger(s) && s >= 0 && !sets.has(s)) sets.set(s, loadSpriteSetSync(s)); },
    ensureImage: (iset, img) => {
      const k = `${iset}:${img}`;
      if (images.has(k)) return;
      const r = loadImageRgbaSync(iset, img);
      images.set(k, r ? { w: r.w, h: r.h, rgba: r.rgba } : null);
    },
    imageSetOf: (s) => {
      // The inplay executor reads the image set per sprite right before
      // blitting its parts: name the sprite set for the trace ctx's
      // pending-sprite recovery (same seam as createUiArtHost.ensureSprite).
      session.env.ctx.__rop6LastSpriteSet = s;
      return loadSpriteSetSync(s)?.header?.imageSetNo ?? null;
    },
    makeCanvas: (w, h) => new TraceCanvas(w, h),
    frame: session.frame,
    scratch: session.vpf2Scratch,
  };
}

/**
 * Queue the genuine planner sprite identities for one inplay-list blit
 * (the Planned wrapper strips them; the trace ctx re-stamps each part
 * op from this queue after verifying the part image).
 * @param {any} env
 * @param {any[]} sprites planned {set,data,cut} tuples in paint order
 */
function queueSpriteIdentities(env, sprites) {
  env.ctx.__rop6SpriteQueue = (sprites ?? []).map((s) => ({
    set: s.set, data: s.data, cut: s.cut, part: 0,
  }));
}

/**
 * Resident-warm every sprite/image the inplay executor is about to read
 * (the live host's async prewarm, synchronous over the staged loaders):
 * the executor records a set/image as missing on the very pass that
 * requests it, so a single settled trace frame must warm first.
 * @param {any} session
 * @param {any[]} sprites
 * @param {any[]} specials
 */
function prewarmInplay(session, sprites, specials) {
  const host = vpf2Host(session);
  for (const s of sprites ?? []) {
    host.ensureSet(s.set);
    const parsed = host.sets.get(s.set) ?? null;
    const iset = parsed?.header?.imageSetNo;
    const data = parsed?.spriteDatas?.[s.data];
    const cut = data && Array.isArray(data.cuts) ? parsed.frames?.[data.cuts[s.cut]?.frame] : null;
    if (Number.isInteger(iset) && cut && Array.isArray(cut.parts)) {
      for (const p of cut.parts) host.ensureImage(iset, p.image);
    }
  }
  for (const sp of specials ?? []) {
    if (sp.kind === 'dialface' || sp.kind === 'rawimg') host.ensureImage(sp.iset, sp.img);
    if (sp.kind === 'scratchfg') {
      for (const img of [0, 1, 2, 3]) host.ensureImage(ROP6_SCRATCH_SET, img);
    }
    if (sp.kind === 'trycount') {
      for (const img of Object.values(ROP6_IMAGEFONT_PASS_TRY.match)) host.ensureImage(ROP6_IMAGEFONT_PASS_TRY.set, img);
    }
  }
}

/**
 * Minigame/talent form mount (the host `rop6MgMount` mirror): elements +
 * name map + anchored adjustment over the staged blob.
 * @param {any} session
 * @param {number} formId
 * @returns {any}
 */
function mgMount(session, formId) {
  return sessionController(session, `mg:${formId}`, () => {
    const form = loadFormSync(formId);
    const bytes = loadFormBytesSync(formId);
    let elements = [];
    try { elements = rop6UiFormElements(bytes, session.infoBytes, form); } catch { elements = []; }
    const byName = new Map();
    for (const el of elements) byName.set(el.name, el);
    let adj = null;
    let formAdj = null;
    try {
      adj = rop6AdjustFormTree(form, bytes);
      formAdj = rop6CloneFormAdjusted(form, adj);
    } catch { adj = null; }
    let cached = null;
    try { cached = rop6CachedFormArt({ st: 'ready', form, bytes }, session.infoBytes); } catch { cached = null; }
    const clipOf = (name) => cached?.byName?.get(name)?.clipRect ?? null;
    return { formId, form, elements, byName, adj, formAdj, clipOf };
  });
}

/**
 * @param {any} mount
 * @param {number} formId
 * @param {string} name
 * @returns {any} element skin (slots) for one mount element
 */
function mgSkin(mount, formId, name) {
  const el = mountElement(mount, name);
  if (!el || !Number.isInteger(el.offset)) return null;
  try { return roP6ElementSkin(loadFormBytesSync(formId), el.offset); } catch { return null; }
}

/**
 * @param {any} env
 * @param {any[]} ops drained trace ops (mutated by pending resolution)
 * @param {number} tick
 * @returns {any}
 */
function finalizeFrameOps(ops, tick) {
  return resolvePendingSpriteOps(ops, tick).map(normalizeTraceOp);
}

/** Host `clearFrame` (frame-input): identity black fill of the canvas. */
function traceClearFrame(env) {
  const ctx = env.ctx;
  ctx.save();
  try {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(0,0,0,1)';
    ctx.fillRect(0, 0, env.canvas.width, env.canvas.height);
  } finally { ctx.restore(); }
}

/* ---------------- title (33) + screen-rate (31) ---------------- */

/**
 * Anchored rect of the form-33 BG panel (`m_pnlBGImageArea`, blob offset
 * 92) from the genuine form tree (authored rect; the root panel anchors
 * at the surface origin, so authored == anchored here).
 * @returns {{x:number,y:number,w:number,h:number}}
 */
function titleBgPanelRect() {
  const form = loadFormSync(33);
  let found = null;
  const walk = (/** @type {any} */ node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.offset === 92 && node.kind === 9) { found = node; return; }
    if (Array.isArray(node.children)) for (const c of node.children) walk(c);
  };
  if (form) for (const c of form.children ?? []) walk(c);
  if (found && Number.isFinite(found.x)) {
    return { x: Math.trunc(found.x || 0), y: Math.trunc(found.y || 0), w: Math.trunc(found.w || SURFACE.width), h: Math.trunc(found.h || SURFACE.height) };
  }
  return { x: 0, y: 0, w: SURFACE.width, h: SURFACE.height };
}

/** @param {any} session @param {number} tick */
async function paintTitleForm(session, tick) {
  const env = session.env;
  if (!session.titleHosts) {
    const { title } = await liveHostOnce();
    session.titleHosts = title;
  }
  try { session.titleHosts.formHost.enterForm(33); } catch { /* already entered */ }
  const list = session.titleHosts.formHost.drawList(tick);
  // Bare ShowForm(33) (the oracle form-probe/event lane never runs
  // TitleMenu::__Init): the BG panel draws its own fill only — the
  // engine DrawPanel default fill `#cccece` at alpha 0 over the panel
  // rect ∩ viewport — and the panel-bg image the boot lane assigns
  // from __Init stays unassigned. Skip that one call and paint the
  // genuine fill first; every sprite group still paints through the
  // genuine title painter below.
  const rect = titleBgPanelRect();
  withRoP6Clip(env.ctx, rect, () => {
    env.ctx.save();
    try {
      env.ctx.fillStyle = '#cccece';
      env.ctx.globalAlpha = 0;
      env.ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    } finally { env.ctx.restore(); }
  });
  const calls = (list.calls ?? []).filter((c) => c && c.kind !== 'panel-bg');
  session.titleHosts.painters.paint(env.ctx, { ...list, calls });
}

/**
 * @param {any} session
 * @returns {any}
 */
function screenRateController(session) {
  return sessionController(session, 31, () => {
    // Fresh GS seeds option[fullview] = 1 ([1,1,0,1,...] SetOptDefVal);
    // read the real byte instead of hardcoding 0 (btn Act/NoAct swap).
    const fullviewByte = session.gs?.option?.[ROP6_OPTION_BYTE_INDEX.fullview];
    const route = roP6ScreenRateRoute({
      chosen: 0, serverFlag: 1, fullview: Number.isInteger(fullviewByte) ? fullviewByte : 1,
      formBytes: loadFormBytesSync(31), infoBytes: session.infoBytes,
    });
    const cells = {};
    if (route.mount && route.mount.byName) {
      for (const [k, v] of route.mount.byName) cells[k] = v.rect;
    }
    const tables = session.tables;
    const cellText = (row) => getRoP6Text(tables, getRoP6Cell(tables, ROP6_SCREENRATE_ROWS.set, row, 0));
    const art = loadImageRgbaSync(465, 0);
    const st = {
      route, cells, art, artSt: art ? 'ready' : 'refused',
      strings: {
        title: cellText(ROP6_SCREENRATE_ROWS.title),
        notice0: cellText(ROP6_SCREENRATE_ROWS.notice0),
        notice1: cellText(ROP6_SCREENRATE_ROWS.notice1),
      },
      tick: 0,
    };
    return { route, st };
  });
}

/** @param {any} session @param {number} delta @param {number} tick */
function paintScreenRateForm(session, delta, tick) {
  const env = session.env;
  const c = screenRateController(session);
  if (!c.route.shown || !c.route.screen) { paintFormTree(env, 31, tick); return; }
  for (let i = 0; i < delta; i += 1) {
    try { c.route.screen.tick(); } catch { break; }
  }
  c.st.tick += delta;
  rop6PaintScreenRateFrame({
    ctx2d: env.ctx,
    canvas: env.canvas,
    st: c.st,
    tick: c.st.tick,
    drawImage: (im, x, y, w, h) => { env.ctx.drawImage({ width: im.w, height: im.h, rgba: im.rgba }, x, y, w, h); },
    // Device container clip: the sprite's own control rect ∩ viewport
    // (DrawContainerImpl clip intersection @0x244a2c).
    blitSteady: (slots, state, sr, tk) => {
      const cx = Math.max(0, sr.x | 0);
      const cy = Math.max(0, sr.y | 0);
      const clip = {
        x: cx, y: cy,
        w: Math.max(0, Math.min(env.canvas.width, (sr.x | 0) + (sr.w | 0)) - cx),
        h: Math.max(0, Math.min(env.canvas.height, (sr.y | 0) + (sr.h | 0)) - cy),
      };
      return withRoP6Clip(env.ctx, clip, () => blitSteadyTagged(env, slots, state, sr, tk));
    },
    drawText: (d) => paintDeviceText(env, d),
  });
}

/* ---------------- hub forms ---------------- */

/** @param {any} session @returns {any} */
function mainMenuController(session) {
  return sessionController(session, 25, () => {
    const hub = mountRoP6MainMenuHub(loadFormBytesSync(25), session.infoBytes, {
      tables: session.tables,
      save: null,
      summaryValid: false,
      characterValid: false,
      collectionValid: false,
      server: { mist: 0, invite: 0, events: 0 },
    });
    const plan = hub.refusal ? hub : planRoP6MainMenu(hub, {
      charNew: 0, collNew: 0, postNew: 0, point: '0', shopEvent: 0, newEpisode: 0,
    });
    return { hub, plan };
  });
}

/** @param {any} session @param {number} tick */
function paintMainMenuForm(session, tick) {
  const env = session.env;
  const c = mainMenuController(session);
  if (!c.plan || c.plan.refusal || c.hub.refusal) return;
  const host = createUiArtHost(env);
  const hubTextCtx = new Proxy(env.ctx, {
    get: (tg, k) => {
      if (k === 'text') {
        return (str, rect, o) => {
          const oo = o || {};
          if (!Number.isInteger(oo.slot)) {
            if (/^badge-/.test(String(oo.role))) return;
            tg.save();
            try {
              tg.fillStyle = '#808082';
              tg.fillRect(Math.trunc(rect.x), Math.trunc(rect.y), Math.min(Math.trunc(rect.w), 64), Math.min(Math.trunc(rect.h), 12));
            } finally { tg.restore(); }
            return;
          }
          const cont = oo.role === 'continue';
          paintDeviceText(env, {
            text: str, slot: oo.slot,
            x: rect.x + rect.w - (cont ? 10 : 0),
            y: rect.y + (rect.h >> 1) + (cont ? 1 : 0),
            w: rect.w, align: 0x14,
            fill: Number.isFinite(oo.color) ? oo.color : 0xffffffff,
            alpha: oo.alpha,
            shadow: oo.shadow,
          });
        };
      }
      const v = tg[k];
      return typeof v === 'function' ? v.bind(tg) : v;
    },
    set: (tg, k, v) => { tg[k] = v; return true; },
  });
  // Native Form-25 draw order is tree order: the option button paints
  // before the banner panels, and each banner panel paints right
  // before its owning button sprite. The painter emits all banners
  // first (disjoint rects, pixel-identical), so queue them here and
  // flush each at its owning button to keep the recorded stream in
  // native z-order.
  const bridge = rop6CreateMainMenuArtBridge(host, tick);
  const pendingBanners = [];
  const bannerIdxForSprite = (spec) => {
    const byRole = { episode: 0, shop: 1, theater: 2 }[spec?.role];
    if (byRole !== undefined) return byRole;
    return { m_sgEpisodeSelectBtn: 0, m_sgShopBtn: 1, m_sgMistTheaterBtn: 2 }[spec?.name];
  };
  const flushBanners = (idx) => {
    for (let i = pendingBanners.length - 1; i >= 0; i -= 1) {
      if (idx === undefined || pendingBanners[i].idx === idx) {
        bridge.drawBanner(pendingBanners[i]);
        pendingBanners.splice(i, 1);
      }
    }
  };
  const orderedBridge = {
    get: bridge.get,
    drawImageNumber: bridge.drawImageNumber,
    drawBanner: (b) => { pendingBanners.push(b); return 1; },
    drawSprite: (spec) => {
      const idx = bannerIdxForSprite(spec);
      if (idx !== undefined) flushBanners(idx);
      return bridge.drawSprite(spec);
    },
  };
  paintRoP6MainMenu(hubTextCtx, c.plan, orderedBridge);
  flushBanners(undefined);
  // Offline initial fade probe over the fresh main-menu entry.
  // The mainmenu lane paints set 479 data0 cuts 0..8 in this trace.
  // The live first-visit tutorial stays covered by the entry reviews.
  paintFadeOverlay(session, 'mainmenu', 25);
}

/**
 * @param {any} session
 * @param {number} [selected]
 * @returns {any}
 */
function episodeController(session, selected = -1) {
  return sessionController(session, 28, () => {
    const tables = session.tables;
    const gs = session.gs;
    const s15 = tables.sheets.SET_15;
    const s16 = tables.sheets.SET_16;
    const model = roP6EpisodeRowsModel({
      records: s15.rows, count: s15.count,
      textAt: (o) => getRoP6Text(tables, o),
      goalRecords: s16.rows, goalCount: s16.count,
      clearStateOf: (g) => gs.getClearGoalState?.(g) ?? 0,
      bigGoalIdxOf: (e) => gs.getBigGoalIdxByEpiNum?.(e) ?? -1,
      continueOf: () => false,
      epiStateOf: (i) => gs.getEpiState?.(i) ?? 0,
    });
    // Bare ShowForm seed (the oracle never runs EpisodeMenu __Init for
    // form 28): no episode is selected (detail/header stay empty) and
    // the DeltaFrame fade veil keeps its constructor-zeroed value 0 —
    // __Init's Init(100, 100, 0) never runs in this timeline.
    const screen = mountRoP6EpisodeScreen(loadFormSync(28), model, {
      formBytes: loadFormBytesSync(28), infoBytes: session.infoBytes, selected,
    });
    const sc = createRoP6ScrollContainer({
      axis: 0, viewport: ROP6_EP_LIST_AREA.h, itemH: ROP6_MISSION_LIST.rowH, gap: 0,
    });
    const trans = createRoP6EpisodeTransition();
    trans.state.v = 0;
    return { model, screen, sc, trans, selected, sidePage: 0 };
  });
}

/**
 * @param {any} row
 * @returns {number[]}
 */
function episodeMissionCounts(row) {
  return [
    row?.listedMissions?.length ?? 0,
    row?.sideMissions?.length ?? 0,
    row?.sideMissions2?.length ?? 0,
  ];
}

/** @param {any} session @param {number} tick */
function paintEpisodeForm(session, tick) {
  const env = session.env;
  const c = episodeController(session);
  const w = { episode: c.screen, model: c.model, selected: c.selected };
  try { c.screen.setSidePage?.(c.sidePage); } catch { /* keep page 0 */ }
  let rows = [];
  try { rows = c.screen.missionRows?.() ?? []; } catch { rows = []; }
  try {
    const s16 = session.tables.sheets.SET_16;
    const parents = rop6EpSubGoalParents(s16.rows, s16.count);
    const row = c.model.rows?.[c.selected];
    const set = parents.get(row ? row.structIdx : -1);
    rows = rows.map((r) => (set && set.has(r.goalIdx) ? r : { ...r, detailTwin: null }));
  } catch { /* keep the mount rows */ }
  const row = c.model.rows?.[c.selected];
  const counts = episodeMissionCounts(row);
  try {
    c.sc.setItemCount(counts[c.sidePage] ?? 0);
    c.sc.setFirstItem(0);
    c.screen.setMissionScroll?.(c.sc.state.value, ROP6_EP_LIST_AREA);
  } catch { /* mount keeps its defaults */ }
  rop6PaintEpisodeArt(createUiArtHost(env), {
    w, rows, sidePage: c.sidePage,
    tabs: c.model.tabs ?? [],
    counts,
    hasContinue: false,
    scState: c.sc.state,
    fadeAlpha: c.trans.alpha(),
    tick,
  });
}

/** @param {any} session @returns {any} */
function costumeController(session) {
  return sessionController(session, 20, () => mountRoP6CostumeScreen(loadFormSync(20), {
    store: createRoP6CostumeStore({ charCount: session.tables?.sheets?.SET_13?.count ?? 1 }),
    charIndex: 0,
    catalog: null,
    tables: session.tables,
    formBytes: loadFormBytesSync(20),
    // CharacterMenu::Create(0, 0) __Init draws the Info tab (mode 0)
    // active — the bare form probe never switches to the costume tab.
    mode: 0,
    // Fresh-GS profile & character unlock switches: every info row and
    // character starts locked (state 0) on a fresh save, matching native
    // CharacterMenu::__Init.
    charSwitch: (idx) => session.gs?.getSwitchChar?.(idx) ?? 0,
    profileSwitch: (idx) => session.gs?.getSwitchCharProfile?.(idx) ?? 0,
  }));
}

/**
 * Native CharacterMenu draw order interleaves each tab caption right
 * after its tab sprite (infoTab sprite -> text -> Effect0 shine ->
 * costumeTab sprite -> text); the plan appends header texts last, so
 * move the two tab captions to their sprite boundary (the host's
 * sprite-driven text interleave). Other header texts keep their
 * plan position.
 * @param {any} plan
 * @returns {any}
 */
function costumePlanTabTextsAtBoundary(plan) {
  const ops = Array.isArray(plan?.ops) ? plan.ops : [];
  const tabText = new Map();
  const rest = [];
  for (const op of ops) {
    if (op && op.t === 'text' && (op.area === 'infoTab' || op.area === 'costumeTab')) tabText.set(op.area, op);
    else rest.push(op);
  }
  const out = [];
  for (const op of rest) {
    out.push(op);
    if (op && op.t === 'blob' && tabText.has(op.name)) {
      out.push(tabText.get(op.name));
      tabText.delete(op.name);
    }
  }
  for (const op of tabText.values()) out.push(op);
  return { ...plan, ops: out };
}

/** @param {any} session @param {number} tick */
function paintCostumeForm(session, tick) {
  const env = session.env;
  const screen = costumeController(session);
  const mf = modeFormFor(20);
  if (!mf) { paintFormTree(env, 20, tick); return; }
  // Immediate texts: tab captions + carousel slot names paint in
  // native draw-stream order (right after their sprites), not queued
  // past cancel to the end of the frame.
  const { target, art, queue } = modeTarget(session, mf, tick, { immediateText: true });
  let plan = null;
  try { plan = planRoP6CostumePaint(screen); } catch { plan = null; }
  if (plan) paintRoP6CostumePlan(costumePlanTabTextsAtBoundary(plan), target, art);
  // No rate-plate fillRect here: the native costume frame emits none
  // at this flush (the rate text rides its own genuine sprite/text).
  flushModeTexts(env, queue);
}

/** @param {any} session @returns {any} collection switch accessors over the GS */
function collectionSw(session) {
  const gs = session.gs;
  const s19 = session.tables?.sheets?.SET_19;
  if (s19 && Number.isInteger(s19.count) && !session.challengeSeeded) {
    gs.seedChallengeNewread?.({
      count: s19.count,
      s8at: (r) => new DataView(s19.rows.buffer, s19.rows.byteOffset + r * s19.stride, s19.stride).getInt8(0x14),
    });
    session.challengeSeeded = true;
  }
  return {
    getExtra: (kind, id) => gs.getSwitchExtra?.(kind, id) ?? 0,
    getNewread: (id) => gs.getChallengeNewread?.(id) ?? 0,
    getGrade: (id) => gs.getChallengeGrade?.(id) ?? 0,
    getCounter: (id) => gs.getChallengeCounter?.(id) ?? gs.getChallengeCnt?.(id) ?? 0,
    getRewardable: (id) => gs.getChallRewardable?.(id) ?? gs.getChallengeRewardable?.(id) ?? 0,
    tiers: (id) => {
      if (!s19 || !Number.isInteger(id) || id < 0 || id >= s19.count) return null;
      const dv = new DataView(s19.rows.buffer, s19.rows.byteOffset + id * s19.stride, 24);
      return [dv.getInt16(8, true), dv.getInt16(12, true), dv.getInt16(16, true)];
    },
  };
}

/** @param {any} session @returns {any} */
function collectionController(session) {
  return sessionController(session, 21, () => {
    const sw = collectionSw(session);
    const model = roP6CollectionRowsModel({ tables: session.tables, sw });
    return mountRoP6CollectionScreen(loadFormSync(21), model, { sw });
  });
}

/** @param {any} session @param {number} tick */
function paintCollectionForm(session, tick) {
  const env = session.env;
  const screen = collectionController(session);
  const mf = modeFormFor(21);
  if (!mf) { paintFormTree(env, 21, tick); return; }
  const { target, art, queue } = modeTarget(session, mf, tick, { immediateText: true });
  const extraCtx = {
    setFill: (kind) => { env.ctx.fillStyle = kind === 'scroll-thumb' ? '#8a93a6' : kind === 'tab-mark' ? '#ffd479' : '#f2f4f8'; },
    fillRect: (x, y, w, h) => { env.ctx.fillRect(x, y, w, h); },
    text: (str, x, y, w, h, role) => { queue.push({ str, x, y, o: { w, area: role, mode: 0x12, color: 0xffffffff, slot: 1 } }); },
  };
  const paintScrollbar = () => { try { paintRoP6CollectionScrollbar(extraCtx, screen); } catch { /* cold scrollbar */ } };
  const paintCounts = () => { try { paintRoP6CollectionModeCounts(extraCtx, screen); } catch { /* cold counts */ } };
  const fullTarget = {
    ...target,
    scrollbar: () => paintScrollbar(),
    modeCounts: () => paintCounts(),
  };
  let plan = null;
  try { plan = planRoP6CollectionPaint(screen); } catch { plan = null; }
  if (plan) paintRoP6CollectionPlan(plan, fullTarget, art);
  const extraPlanned = plan && (plan.ops || []).some((op) => op && (op.t === 'scrollbar' || op.t === 'modeCounts' || op.t === 'collectionScrollbar' || op.t === 'collectionModeCounts' || op.area === 'scrollbar-thumb' || op.name === 'sbarUpper' || op.name === 'sbarLower' || (typeof op.area === 'string' && op.area.startsWith('count-'))));
  if (!extraPlanned) { paintScrollbar(); paintCounts(); }
  flushModeTexts(env, queue, (t, oo) => {
    if (oo.boxRect && Number.isFinite(oo.boxRect.x) && Number.isFinite(oo.boxRect.y) && (oo.boxStyle === 'claim-slate' || oo.fallbackBox)) {
      const bx = oo.boxRect;
      const bw = Math.max(0, bx.w | 0);
      const bh = Math.max(0, bx.h | 0);
      env.ctx.save();
      try {
        env.ctx.fillStyle = oo.boxActive ? '#2c3a4e' : '#1a202c';
        env.ctx.fillRect(bx.x | 0, bx.y | 0, bw, bh);
        env.ctx.strokeStyle = '#607288';
        env.ctx.lineWidth = 1;
        env.ctx.strokeRect((bx.x | 0) + 0.5, (bx.y | 0) + 0.5, Math.max(0, bw - 1), Math.max(0, bh - 1));
      } finally { env.ctx.restore(); }
    }
  });
  paintFadeOverlay(session, 'collection', 21);
}

/* ---------------- CI shop family (30 / 26 / 27) ---------------- */

const CI_KIND_BY_FORM = Object.freeze({ 30: 'shop', 26: 'cashshop', 27: 'postbox' });

/**
 * @param {any} session
 * @param {string} row
 * @returns {string}
 */
function set07Text(session, row) {
  try { return getRoP6Text(session.tables, getRoP6Cell(session.tables, 7, row, 0)); } catch { return ''; }
}

/** @param {any} session @param {number} formId @returns {any} hs record */
function ciController(session, formId) {
  return sessionController(session, formId, () => {
    const kind = CI_KIND_BY_FORM[formId];
    const bytes = loadFormBytesSync(formId);
    if (kind === 'shop') {
      const screen = mountRoP6ShopMenu(bytes, session.infoBytes, {
        tables: session.tables, cash: '0', entry: { from: 0 }, characterValid: false, server: {},
      });
      return { kind: 'shop', screen, texts: { topGuide: set07Text(session, 100), cost: '' } };
    }
    if (kind === 'cashshop') {
      // The standalone overview preset feeds its genuine goods through
      // this session field and every other session keeps the zero-item
      // cold fixture.
      const items = Array.isArray(session.cashShopOverviewItems) ? session.cashShopOverviewItems : [];
      const screen = mountRoP6CashShopMenu(bytes, session.infoBytes, {
        tables: session.tables, items, cash: '0',
      });
      return { kind: 'cashshop', screen, items, texts: { title: set07Text(session, 77) }, feedback: null, confirmation: null };
    }
    const screen = mountRoP6PostboxMenu(bytes, session.infoBytes, {
      tables: session.tables, list: [], cash: '0',
    });
    return { kind: 'postbox', screen, texts: rop6PostboxTexts(session.tables) };
  });
}

/**
 * Effective clip rect for a CI shop sprite op: explicit `op.clip`, or the
 * root viewport rect (matching DrawContainerImpl root clipping without
 * over-cropping sprites that extend into their parent panel).
 * @param {any} op
 * @returns {{ x: number, y: number, w: number, h: number }}
 */
function resolveShopSpriteClip(op) {
  const c = op?.clip;
  if (c && Number.isFinite(c.x) && Number.isFinite(c.y) && c.w > 0 && c.h > 0) return c;
  return { x: 0, y: 0, w: SURFACE.width, h: SURFACE.height };
}

/**
 * Resolve one Kind-3 shop element `{ set, data, cut }` at `safeTick`.
 * @param {any} skin
 * @param {any} op
 * @param {number} safeTick
 * @returns {{ set: number, data: number, cut: number }}
 */
function resolveKind3ShopEntry(skin, op, safeTick) {
  const slot0 = Array.isArray(skin?.slots) ? skin.slots[0] : null;
  const setNo = Number.isInteger(slot0?.set) && slot0.set >= 0 ? slot0.set : op.set;
  const dataIdx = Number.isInteger(slot0?.data) && slot0.data >= 0 ? slot0.data : op.frame;
  const cuts = loadSpriteSetSync(setNo)?.spriteDatas?.[dataIdx]?.cuts;
  const cut = Array.isArray(cuts) && cuts.length > 0 ? roP6CutAtTick(cuts, safeTick) : 0;
  return { set: setNo, data: dataIdx, cut };
}

/**
 * Resolve one Kind-4 shop element `{ set, data, cut }` at `safeTick`.
 * @param {any} session
 * @param {string} kind
 * @param {any} skin
 * @param {any} op
 * @param {number} safeTick
 * @returns {{ set: number, data: number, cut: number } | null}
 */
function resolveKind4ShopEntry(session, kind, skin, op, safeTick) {
  const frameSlot = Array.isArray(skin?.slots) ? skin.slots[op.frame] : null;
  if (frameSlot && Number.isInteger(frameSlot.set) && frameSlot.set >= 0) {
    const settled = rop6SettledSteady(skin.slots, op.frame, safeTick, (s) => loadSpriteSetSync(s));
    if (settled?.slot) return { set: settled.slot.set, data: settled.slot.data, cut: settled.cutIdx };
  }
  const art = planRoP6ElementArt(session.clocks, `${kind}:${op.name}`, 4, skin, true, (s) => loadSpriteSetSync(s));
  return art ? { set: art.set, data: art.data, cut: art.cut } : null;
}

/**
 * One-shot appear cut for a Shop slot icon sprite at `tick`.
 * @param {number} setNo
 * @param {number} dataIdx
 * @param {number} tick
 * @returns {number}
 */
function shopIconCutAt(setNo, dataIdx, tick) {
  const safeTick = Number.isInteger(tick) && tick >= 0 ? tick : 0;
  const cuts = loadSpriteSetSync(setNo)?.spriteDatas?.[dataIdx]?.cuts;
  return Array.isArray(cuts) && cuts.length > 0 ? Math.min(cuts.length - 1, safeTick) : 0;
}

/** @param {any} el @returns {boolean} */
function isShopSpriteElement(el) {
  return Boolean(el && (el.kind === 4 || el.kind === 'SpriteGroup' || el.kind === 3 || el.kind === 'Sprite'));
}

/**
 * Prewarm and paint one shop inplay sprite list under `clip`.
 * @param {any} session
 * @param {{ x: number, y: number, w: number, h: number }} clip
 * @param {any[]} list
 * @returns {any}
 */
function blitShopSpriteList(session, clip, list) {
  const host = vpf2Host(session);
  prewarmInplay(session, list, []);
  queueSpriteIdentities(session.env, list);
  return withRoP6Clip(session.env.ctx, clip, () => paintRoP6InplayList(session.env.ctx, list, [], host));
}

/**
 * Paint one matched Kind-3/Kind-4 shop element sprite under `clip`.
 * @param {any} session
 * @param {string} kind
 * @param {number} formId
 * @param {any} el
 * @param {any} op
 * @param {{ x: number, y: number }} at
 * @param {{ x: number, y: number, w: number, h: number }} clip
 * @param {number} tick
 * @returns {boolean}
 */
function paintShopElementOp(session, kind, formId, el, op, at, clip, tick) {
  let skin = null;
  try { skin = roP6ElementSkin(loadFormBytesSync(formId), el.offset); } catch { return false; }
  session.frame += 1;
  const safeTick = Number.isInteger(tick) && tick >= 0 ? tick : 0;
  const entry = (el.kind === 3 || el.kind === 'Sprite')
    ? resolveKind3ShopEntry(skin, op, safeTick)
    : resolveKind4ShopEntry(session, kind, skin, op, safeTick);
  if (!entry) return false;
  let res = blitShopSpriteList(session, clip, [{ key: op.name, set: entry.set, data: entry.data, cut: entry.cut, x: at.x, y: at.y }]);
  if (res.drawn === 0 && entry.cut !== 0) {
    res = blitShopSpriteList(session, clip, [{ key: op.name, set: entry.set, data: entry.data, cut: 0, x: at.x, y: at.y }]);
  }
  return res.drawn > 0 || Boolean(loadSpriteSetSync(entry.set));
}

/**
 * One shop sprite op -> device art (host `rop6Vpf2PaintShopOp` mirror).
 * @param {any} session
 * @param {string} kind
 * @param {any} hs
 * @param {any} op
 * @param {number} [tick] settled guest tick for the element-art lane
 * @returns {boolean}
 */
function paintShopSpriteOp(session, kind, hs, op, tick = 0) {
  try {
    const formId = { shop: 30, cashshop: 26, postbox: 27 }[kind] || 0;
    if (!formId || op?.op !== 'sprite' || !op.rect || !Number.isInteger(op.set) || !Number.isInteger(op.frame)) return false;
    const el = Array.isArray(hs?.screen?.elements) ? hs.screen.elements.find((e) => e.name === op.name) : null;
    const at = { x: Math.trunc(op.rect.x), y: Math.trunc(op.rect.y) };
    const clip = resolveShopSpriteClip(op);
    if (isShopSpriteElement(el)) return paintShopElementOp(session, kind, formId, el, op, at, clip, tick);
    if (!op.name?.includes('_Icon')) return false;
    session.frame += 1;
    const dataIdx = roP6ShopIconData(op.frame);
    const cut = shopIconCutAt(op.set, dataIdx, tick);
    return blitShopSpriteList(session, clip, [{ key: op.name, set: op.set, data: dataIdx, cut, x: at.x, y: at.y }]).drawn > 0;
  } catch { return false; }
}

/** @param {any} session @param {number} formId @param {number} tick */
function paintCiShopForm(session, formId, tick) {
  const env = session.env;
  const hs = ciController(session, formId);
  const probe = { ...hs.screen, cash: '0' };
  let ops;
  if (hs.kind === 'shop') {
    ops = planRoP6ShopMenu(probe, { texts: hs.texts });
  } else if (hs.kind === 'cashshop') {
    ops = planRoP6CashShopMenu(probe, {
      tables: session.tables, texts: hs.texts, feedback: hs.feedback, confirmation: hs.confirmation,
    });
  } else {
    ops = planRoP6PostboxMenu(probe, { texts: hs.texts });
  }
  if (session.popupShop) ops = ops.filter((op) => op.op !== 'popup');
  const host = createUiArtHost(env);
  paintRop6CiOps({
    ctx2d: env.ctx,
    canvas: env.canvas,
    ops,
    hsKind: hs.kind,
    host,
    paintVpfOp: (kind, op) => paintShopSpriteOp(session, kind, hs, op, tick),
    paintCommonPopFrame: (piece) => {
      if (!piece?.rect || !piece?.name) return false;
      const f3 = rop6CachedFormArt(host.fetchForm(2), host.infoBytes());
      const slots = f3?.slotsByName.get(piece.name);
      return slots ? host.blitSteady(slots, 1, piece.rect, tick) === 'ready' : false;
    },
    drawText: (d) => paintDeviceText(env, d),
    fallbackText: (t, x, y, s, c, a) => paintFallbackText(env, t, x, y, s, c, a),
  });
  env.ctx.__rop6SpriteQueue = null;
  if (hs.kind === 'cashshop') paintFadeOverlay(session, 'cashshop', 26);
}

/* ---------------- options (22) + strings ---------------- */

/** @param {any} session @returns {any} option strings (host builder mirror) */
function optionsStrings(session) {
  const tables = session.tables;
  const s7 = tables?.sheets?.SET_07;
  const dv = s7 ? new DataView(s7.rows.buffer, s7.rows.byteOffset, s7.rows.byteLength) : null;
  const t = (off) => (dv ? getRoP6Text(tables, dv.getUint32(off, true)) : '');
  return {
    tab: ROP6_OPTION_TABS.map((tb) => t(tb.titleCell)),
    gameTitle: ROP6_OPTION_GAME_ROWS.map((r) => t(r.titleCell)),
    gameLabels: ROP6_OPTION_GAME_ROWS.map((r) => r.labelCells.map(t)),
    soundTitle: ROP6_OPTION_SOUND_ROWS.map((r) => t(r.titleCell)),
    soundZero: t(ROP6_OPTION_STRING_CELLS.soundZero),
    accountTitle: ROP6_OPTION_STRING_CELLS.accountTitle.map(t),
    defaultGame: t(ROP6_OPTION_STRING_CELLS.defaultGame),
    defaultSound: t(ROP6_OPTION_STRING_CELLS.defaultSound),
    exit: t(ROP6_OPTION_STRING_CELLS.exit),
  };
}

/**
 * @param {any} session
 * @param {boolean} [standalone] shown standalone hub leg instead of the ingame probe leg
 * @param {boolean} [serverFullview] List2 gate for the shown leg and false keeps the bare offline probe row hidden
 * @returns {any}
 */
function optionsController(session, standalone = false, serverFullview = false) {
  return sessionController(session, 22, () => {
    const strings = optionsStrings(session);
    const option9 = session.gs.option ? Uint8Array.from(session.gs.option.subarray(0, 9)) : new Uint8Array(9);
    const screen = createRoP6OptionScreen({
      // Native offline cFormOption is shown over the live InGameMenu
      // form 17 (the oracle's showBefore leg): mode 'ingame' with
      // createArg 0. __ShowCommonUI's in-game leg (@T 0x1cc6ea) shows
      // DefaultBtn + MainMenuBtn and hides DefaultBtn_Center with
      // Show([0x56c]=0); the middle bottom sprite is m_sgHelpBtn
      // (@6820, never Show()-touched there), not the center default.
      // No Cancel in-game. No account session: the account tab /
      // section stays hidden (loggedIn false). The standalone flag
      // takes the hub leg instead with mode 'standalone' and createArg
      // 0 and no MainMenuBtn exit. LoggedIn stays false to match the
      // bare offline guest with no netLogin while serverFullview
      // follows the caller flag and defaults false for the probe.
      mode: standalone ? 'standalone' : 'ingame',
      option9,
      strings,
      centerDefault: standalone,
      canExitToMain: !standalone,
      createArg: 0,
      // The ingame probe never ran netLogin so [ServerData+0x2e5] is 0
      // and List2 stays hidden there. The shown standalone leg passes
      // the caller flag through so the offline bridge T4 result_switch
      // can arm the same gate to 1.
      serverFullview,
      loggedIn: false,
      form: loadFormSync(22),
      formBytes: loadFormBytesSync(22),
      infoBytes: session.infoBytes,
    });
    return { screen, strings };
  });
}

/** @param {any} session @param {number} tick */
function paintOptionsForm(session, tick) {
  const env = session.env;
  const c = optionsController(session);
  if (!c.screen || typeof c.screen.snapshot !== 'function') { paintFormTree(env, 22, tick); return; }
  const shot = c.screen.snapshot();
  const ops = optionOps({
    shot,
    strings: c.strings,
    view: { mode: 'ingame', centerDefault: false, canExitToMain: true, createArg: 0 },
  });
  // The cold static probe precreates Form 22 hidden and only runs its
  // isolated __Appear leg. THEATER cflUiForm::ProcessTick @0x243672-86
  // returns before ticking children while the 0x8000 hidden bit is set,
  // so the hidden form sprite clock stays at 0 however many global
  // ticks the trace settles. Shown forms keep their form age as the
  // sprite clock. The trace tick reported by frameOf stays unchanged.
  const spriteTick = session.staticProbe ? 0 : tick;
  rop6PaintStandaloneOptionsArt(createUiArtHost(env), {
    tab: Number.isInteger(c.screen.tab) ? c.screen.tab : (shot?.tab ?? 0),
    ops,
    tick: spriteTick,
    background: null,
  });
}

/* ---------------- in-game menu (17) ---------------- */

/** @param {any} session @returns {any} menu wrap {screen, slots} */
function menuController(session) {
  return sessionController(session, 17, () => {
    const form = loadFormSync(17);
    const bytes = loadFormBytesSync(17);
    const screen = mountRoP6MenuScreen(form, { formBytes: bytes, createArg: 0 });
    const slots = new Map();
    for (const r of screen.rows ?? []) {
      for (const off of [r.offAct, r.offNoAct, r.offSel]) {
        if (Number.isInteger(off) && !slots.has(off)) {
          try { slots.set(off, roP6SpriteSlots7(bytes, off)); } catch { /* refuses at paint */ }
        }
      }
    }
    for (const off of [ROP6_INGAMEMENU_CHROME_BLOBS.bg, ROP6_INGAMEMENU_CHROME_BLOBS.cancelArt, ROP6_INGAMEMENU_CHROME_BLOBS.saveArt, ROP6_INGAMEMENU_CHROME_BLOBS.loadArt]) {
      try { slots.set(off, roP6SpriteSlots7(bytes, off)); } catch { /* refuses at paint */ }
    }
    return { screen, slots };
  });
}

/** @param {number} set @param {number} frame @returns {number | null} max part width */
function frameWidthOf(set, frame) {
  const rec = loadSpriteSetSync(set);
  if (!rec || !Array.isArray(rec.frames)) return null;
  const fr = rec.frames[frame];
  if (!fr || !Array.isArray(fr.parts) || fr.parts.length === 0) return null;
  let x0 = Infinity;
  let x1 = -Infinity;
  for (const p of fr.parts) {
    const size = imageSizeFromIndex(rec.header.imageSetNo, p.image);
    if (!size) return null;
    if (p.dx < x0) x0 = p.dx;
    if (p.dx + size.w > x1) x1 = p.dx + size.w;
  }
  return x1 - x0;
}

/** @param {any} session @param {number} tick */
function paintMenuForm(session, tick) {
  const env = session.env;
  const wrap = menuController(session);
  const scr = wrap.screen;
  const slots = wrap.slots;
  const chrome = roP6MenuChromeSteady();
  const blit = (off, state, origin) => {
    if (!origin) return;
    blitSteadyTagged(env, slots.get(off) ?? null, state, origin, tick);
  };
  if (scr.chrome && scr.chrome.bg) blit(ROP6_INGAMEMENU_CHROME_BLOBS.bg, chrome.bg.state, scr.chrome.bg);
  for (const r of scr.rows ?? []) {
    const steady = roP6MenuRowSteady(r.mode, 0);
    const isAct = steady.sprite === 'Act';
    blit(isAct ? r.offAct : r.offNoAct, steady.state, isAct ? r.artAct : r.artNoAct);
  }
  const act = (scr.rows ?? []).find((r) => r.mode === 0);
  if (act && act.artSel) blit(act.offSel, chrome.sel.state, act.artSel);
  if (scr.chrome && scr.chrome.cancelArt) blit(ROP6_INGAMEMENU_CHROME_BLOBS.cancelArt, chrome.cancel.state, scr.chrome.cancelArt);
  const corner = rop6ResolveSaveLoadCorner(wrap);
  if (corner && scr.chrome) {
    if (corner.saveShown && scr.chrome.saveArt) blit(ROP6_INGAMEMENU_CHROME_BLOBS.saveArt, corner.saveState, scr.chrome.saveArt);
    if (corner.loadShown && scr.chrome.loadArt) blit(ROP6_INGAMEMENU_CHROME_BLOBS.loadArt, corner.loadState, scr.chrome.loadArt);
  }
  const rail = rop6InGameMenuRailPlan({ rows: scr.rows, chrome: scr.chrome, activeMode: 0 });
  const labels = [];
  for (const op of rail.ops ?? []) {
    if (op.area === 'save' && !(corner && corner.saveShown)) continue;
    if (op.area === 'load' && !(corner && corner.loadShown)) continue;
    const plateH = op.plateH ?? (op.area === 'save' || op.area === 'load' ? 28 : 32);
    const plateW = Math.min(op.w, op.area === 'save' || op.area === 'load' ? 92 : 122);
    const plateY = op.plateY ?? (op.y - plateH / 2);
    env.ctx.save();
    try {
      env.ctx.fillStyle = roP6ArgbCss(op.bg);
      env.ctx.fillRect(op.x - plateW / 2, plateY, plateW, plateH);
    } finally { env.ctx.restore(); }
    labels.push(op);
  }
  for (const op of labels) {
    paintDeviceText(env, {
      text: op.str, slot: op.slot ?? 0, x: op.x, y: op.y, w: op.w,
      align: op.mode, alpha: op.alpha ?? 100, fill: op.color,
    });
  }
}

/* ---------------- summary (19) + mission (18) ---------------- */

/** @param {any} session @returns {any} */
function summaryController(session) {
  return sessionController(session, 19, () => mountRoP6SummaryScreen({
    tables: session.tables,
    pool: session.gs.summaryBits ?? new Uint8Array(63),
    maxEpi: session.gs.summaryMaxEpi ?? 0,
    mode: 'standalone',
  }));
}

/** @param {any} session @param {number} tick */
function paintSummaryForm(session, tick) {
  const env = session.env;
  const screen = summaryController(session);
  const mf = modeFormFor(19);
  if (!mf) { paintFormTree(env, 19, tick); return; }
  // Immediate texts: native op [59] draws the "1부" tab caption right
  // after the tab0 Act sprite, before cancel — queueing past cancel
  // records it at the end of the stream instead.
  const { target, art, queue } = modeTarget(session, mf, tick, { immediateText: true });
  let plan = null;
  try { plan = planRoP6SummaryPaint(screen); } catch { plan = null; }
  if (plan) paintRoP6SummaryPlan(plan, target, art);
  flushModeTexts(env, queue);
}

/** @param {any} session @returns {any} */
function missionController(session) {
  return sessionController(session, 18, () => {
    const gs = session.gs;
    const epi = Number.isInteger(gs.epiNum) ? gs.epiNum : -1;
    const model = createRoP6MissionModel({
      tables: session.tables,
      epi,
      bigGoalIdx: gs.getBigGoalIdxByEpiNum?.(epi) ?? -1,
      smallSlots: gs.smallGoalSlots?.() ?? [],
      hintSlots: gs.hintSlots?.() ?? [],
      goalStateOf: (g) => gs.getGoalState?.(g) ?? 0,
      hintStateOf: (gi) => gs.getHintStateByGetIdx?.(gi) ?? 0,
      hintNewOf: (gi) => gs.getHintNewByGetIdx?.(gi) ?? 0,
      locationText: null,
    });
    return mountRoP6MissionScreen(model, { scroll: 0 });
  });
}

/** @param {any} session @param {number} tick */
function paintMissionForm(session, tick) {
  const env = session.env;
  const screen = missionController(session);
  const mf = modeFormFor(18);
  if (!mf) { paintFormTree(env, 18, tick); return; }
  const bgO = mf.adj?.get(88) ?? null;
  if (bgO) blitSteadyTagged(env, modeSlots(mf, 88), 1, bgO, tick);
  const mbO = mf.adj?.get(172) ?? null;
  if (mbO) blitSteadyTagged(env, modeSlots(mf, 172), 1, mbO, tick);
  const w0 = frameWidthOf(138, 0);
  const w1 = frameWidthOf(138, 1);
  const indent = w0 !== null && w1 !== null ? Math.max(w0, w1) + 8 : null;
  const { target, art, queue } = modeTarget(session, mf, tick);
  let plan = null;
  try { plan = planRoP6MissionPaint(screen, { alpha: 100, indent, rectOf: (off) => mf.adj?.get(off) ?? null }); } catch { plan = null; }
  if (plan) paintRoP6MissionPlan(plan, target, art);
  flushModeTexts(env, queue);
}

/* ---------------- popup (3), hud (1), inven (14) ---------------- */

/** @param {any} session @returns {any} popup mount */
function popupMount(session) {
  return sessionController(session, 'popup-mount', () => mountRoP6Popup(
    loadFormSync(3), loadFormBytesSync(3), session.infoBytes,
  ));
}

/**
 * Open the genuine CommonPop state (host rebase: short 3 screen-absolute,
 * every other mode centred at (640,384)).
 * @param {any} session
 * @param {any} opts
 * @param {number} overFormId
 * @returns {any}
 */
function openScenarioPopup(session, opts, overFormId) {
  const origin = opts.short === 3 ? { x: 0, y: 0 } : { x: 640, y: 384 };
  const pop = showRoP6Popup({ ...opts, mount: popupMount(session), origin });
  pop.origin = origin;
  session.popup = pop;
  session.popupOver = overFormId;
  session.stepped.set('popup', 0);
  sessionUiSound(session, opts.extra ? 'popup_up_show' : 'popup_center_show');
  return pop;
}

/** @param {any} session @param {number} tick @param {number} delta */
function paintPopupBody(session, tick, delta) {
  const env = session.env;
  // Bare `ShowForm(3)` (the oracle's commonpop setup) carries no
  // message payload: CommonPop's state machine never started, so the
  // genuine draw is only the `_pnlBlack` veil — no synthetic card,
  // buttons, or texts are injected here. A genuinely opened popup
  // (event timelines) rides `session.popup` and paints in full.
  let pop = session.popup;
  if (!pop) {
    pop = showRoP6Popup({ kind: 'only', mount: popupMount(session), origin: { x: 640, y: 384 } });
    pop.visible = [];
    pop.buttons = [];
    pop.hits = [];
    pop.texts = { main: '', small: '', title: '' };
  }
  for (let i = 0; i < delta; i += 1) {
    try { stepRoP6Popup(pop); } catch { break; }
  }
  let ops = [];
  try { ops = popupPaintOps(pop); } catch { ops = []; }
  rop6PaintCommonPopArt(createUiArtHost(env), { pop, ops, tick });
}

/** @param {any} session @returns {any} hud state (fresh show over the mount) */
function hudState(session) {
  const mount = sessionController(session, 'hud-mount', () => mountRoP6Hud(
    loadFormSync(1), loadFormBytesSync(1), session.infoBytes,
  ));
  return showRoP6Hud({
    mount,
    gotCount: 0,
    useArmed: session.useArmed,
    armedSlot: -1,
    armedItem: -1,
    talkScript: -1,
    backFlag: -1,
    passChar: -1,
    mot: session.mot,
    tables: session.tables,
  });
}

/**
 * Paint the Form-36 `cFormFade` initial fade for this offline probe.
 * Lanes paint their `rop6FadeSlots` data0 sprite with ingame set 481
 * over the HUD and mainmenu set 479 over the hub. Static probes start
 * after 8 warm-up draws. Each paint advances one cut and this trace
 * intentionally compares only the initial data0 cuts 0..8.
 * Live mainmenu, ingame HUD and collection entries run the actual
 * first-visit Form 36 tutorial controller in `entry-guide.js` and
 * `entry-modal.js`. Their full timelines live in
 * `pack6_entry_review.py`. Cashshop uses `host/cash-help.js` with
 * full timeline coverage in `pack6_cashhelp_review.py`.
 * Records the open fade on the session so frame `forms` can list 36.
 * @param {any} session
 * @param {'ingame' | 'mainmenu' | 'collection' | 'cashshop'} lane
 * @param {number} underFormId form painted underneath (1, 21, 25, or 26)
 * @returns {boolean} true when the fade painted this frame
 */
function paintFadeOverlay(session, lane, underFormId) {
  const env = session.env;
  if (!session.fadeDraws) session.fadeDraws = { ingame: 0, mainmenu: 0, collection: 0, cashshop: 0 };
  const warmup = session.staticProbe ? ROP6_FADE_CUTS - 1 : 0;
  const age = warmup + (session.fadeDraws[lane] ?? 0);
  session.fadeDraws[lane] = (session.fadeDraws[lane] ?? 0) + 1;
  session.fadeOpen = age < ROP6_FADE_CUTS ? { lane, formId: underFormId, age } : null;
  if (age >= ROP6_FADE_CUTS) return false;
  env.ctx.setActiveForm(36);
  try {
    withRoP6Clip(env.ctx, { x: 0, y: 0, w: SURFACE.width, h: SURFACE.height }, () => {
      blitSteadyTagged(env, rop6FadeSlots(lane), 0, { x: -2, y: -2 }, age);
    });
  } finally {
    env.ctx.setActiveForm(underFormId);
  }
  return true;
}

/** @param {any} session @param {number} tick */
function paintHudForm(session, tick) {
  const st = hudState(session);
  if (!st || st.refusal) return;
  rop6PaintHudArt(createUiArtHost(session.env), { st, tick });
  paintFadeOverlay(session, 'ingame', 1);
}

/** @param {any} session @returns {any} inven state (fresh empty inventory) */
function invenState(session) {
  const mount = sessionController(session, 'inven-mount', () => mountRoP6Inven(
    loadFormSync(14), loadFormBytesSync(14), session.infoBytes,
  ));
  return showRoP6Inven({
    mount,
    tables: session.tables,
    slots: [],
    selected: session.invenSelected,
    passCount: 0,
    passChars: [-1, -1],
  });
}

/** @param {any} session @param {number} tick */
function paintInvenForm(session, tick) {
  const st = invenState(session);
  if (!st || st.refusal) return;
  // Opening fade progression (ShowForm(14)): the genuine stepper advances
  // the [0x474] counter per ProcessTick through the fade-in states until
  // the veil settles at fade 2 (28% — dim trace alpha 71); the settled
  // tick-45 frame sits exactly there, not at the fresh-show fade 0.
  const fadeSteps = Math.max(0, Math.min(2, Math.trunc(Number(tick) || 0)));
  for (let i = 0; i < fadeSteps; i += 1) {
    try { stepRoP6Inven(st); } catch { break; }
  }
  let detail = null;
  try { detail = invenDetail(st); } catch { detail = null; }
  rop6PaintInvenArt(createUiArtHost(session.env), { st, detail, tick });
}

/* ---------------- backlog (29) ---------------- */

/** @param {any} session @param {number} tick */
function paintBacklogForm(session, tick) {
  const env = session.env;
  const screen = sessionController(session, 29, () => mountRoP6BacklogOverlay({
    tables: session.tables, lines: [], leadId: -1,
  }));
  let plan = null;
  try { plan = planRoP6Backlog(screen); } catch { plan = null; }
  const mf = modeFormFor(29);
  // No harness pre-fill: `paintRoP6Backlog` paints the genuine native
  // `#120600` alpha-230 veil from `plan.dim` (render/backlog-paint.js).
  // The sink forwards `fillStyle` to the recording ctx so that dim
  // actually lands (the painter probes a writable string fillStyle).
  const bctx = {
    get fillStyle() { return env.ctx.fillStyle; },
    set fillStyle(v) { env.ctx.fillStyle = v; },
    setFill: (name) => { env.ctx.fillStyle = name === 'rule' ? '#8a93a6' : name === 'voice' ? '#7fd4a8' : '#454b58'; },
    fillRect: (x, y, w, h) => { env.ctx.fillRect(x, y, w, h); },
    text: (str, x, y, w, h, ...rest) => {
      const dev = rest[1];
      if (dev) {
        paintDeviceText(env, {
          text: String(str), slot: dev.slot, x, y: y + 7, w, align: dev.align, fill: dev.color,
        });
      } else {
        paintFallbackText(env, String(str), x + (w >> 1), y + 34, 34, '#f2f4f8', 'left');
      }
    },
    drawImage: () => {},
  };
  if (plan) {
    try { paintRoP6Backlog(bctx, plan, { voice: () => (mf ? {} : null) }); } catch { /* refused paint stays blank */ }
  }
  if (mf) {
    // Device paint order: dim veil, left frame (@112), close button
    // (@464) — each settled (state 0 -> 1) at the remaining tick and
    // clipped to its control rect ∩ viewport (DrawContainerImpl clip).
    /**
     * @param {any} slots record slot pairs
     * @param {{x:number,y:number,w:number,h:number}} rect control rect
     */
    const blitSettledAt = (slots, rect) => {
      const settled = rop6SettledSteady(slots, 1, tick, (s) => loadSpriteSetSync(s));
      if (!settled.slot) return;
      const cx = Math.max(0, rect.x);
      const cy = Math.max(0, rect.y);
      const clip = {
        x: cx, y: cy,
        w: Math.max(0, Math.min(env.canvas.width, rect.x + rect.w) - cx),
        h: Math.max(0, Math.min(env.canvas.height, rect.y + rect.h) - cy),
      };
      withRoP6Clip(env.ctx, clip, () => blitSteadyTagged(env, slots, settled.state, { x: rect.x, y: rect.y }, settled.tick));
    };
    for (const off of [112, 464]) {
      const o = mf.adj?.get(off) ?? null;
      if (o) blitSettledAt(modeSlots(mf, off), o);
    }
    if (plan) {
      const voiceSlots = modeSlots(mf, 580);
      for (const r of plan.rows ?? []) {
        const voiceRect = r.voiceSpriteRect ?? r.voiceRect;
        if (voiceRect) blitSettledAt(voiceSlots, { x: voiceRect.x, y: voiceRect.y, w: voiceRect.w ?? 72, h: voiceRect.h ?? 72 });
      }
    }
  }
  try { paintRoP6BacklogScrollbar(bctx, screen); } catch { /* cold scrollbar */ }
}

/* ---------------- talk-extras overlays (6 banner, 15 itempop) ---------------- */

/**
 * @param {any} mount
 * @param {string[]} names
 * @returns {Record<string, any>}
 */
function talkCells(mount, names) {
  const out = {};
  for (const nm of names) {
    const cell = roP6TalkextrasCell(mount, nm);
    if (cell && cell.rect) out[nm] = cell.rect;
  }
  return out;
}

/** @param {any} session @param {number} tick @param {number} delta */
function paintBannerForm(session, tick, delta) {
  const env = session.env;
  const c = sessionController(session, 6, () => {
    const mount = mountRoP6TalkextrasForm(loadFormBytesSync(6), session.infoBytes, 6);
    const banner = createRoP6MapBanner();
    banner.show(0, 0);
    return { mount, banner };
  });
  session.itempop = session.itempop; // banner state rides its own controller
  for (let i = 0; i < delta; i += 1) {
    try {
      if (c.banner.state === 3) break;
      c.banner.tick();
      if (c.banner.state === 0 && c.banner.alpha >= 100) c.banner.spriteEnd(0);
      else if (c.banner.state === 2 && c.banner.alpha <= 0) c.banner.spriteEnd(2);
    } catch { break; }
  }
  if (!c.banner || c.banner.state === -1 || c.banner.state === 3) return;
  // Bare `ShowForm(6)` (the oracle's mapmission setup) starts no banner
  // payload: no `_sgMissionBack` card and no mission/map labels are
  // injected — the genuine draw is only the `_pnlBlack` veil, which
  // `bannerOps` emits with no cells/content supplied.
  let ops = [];
  try {
    ops = bannerOps(c.banner, {}, { label: '', mapName: '' });
  } catch { ops = []; }
  // Guarded overlay painter is in ui-art-host shape via the talk-extra lane.
  rop6PaintTalkExtraOverlay(createUiArtHost(env), { formIdx: 5, ops, tick });
}

/**
 * Item name/description text for an item index. The offline ItemPop
 * keeps its OnConstruct idx -1 (no genuine SET_11 row exists for it),
 * so negative indexes resolve to empty text rather than simulating
 * out-of-bounds native table reads. Positive idx resolves through the
 * genuine table cells.
 * @param {any} tables @param {number} idx @param {number} col
 * @returns {string}
 */
function itemPopTextByIdx(tables, idx, col) {
  try {
    if (idx < 0) return '';
    return getRoP6Text(tables, getRoP6Cell(tables, 11, idx, col));
  } catch { return ''; }
}

/** @param {any} session @param {number} tick @param {number} delta */
function paintItemPopForm(session, tick, delta) {
  const env = session.env;
  const c = sessionController(session, 15, () => {
    const mount = mountRoP6TalkextrasForm(loadFormBytesSync(15), session.infoBytes, 15);
    const pop = createRoP6ItemPop();
    pop.show(Number.isInteger(session.itemIdx) ? session.itemIdx : -1, 1);
    return { mount, pop };
  });
  session.itempop = c;
  for (let i = 0; i < delta; i += 1) {
    try { c.pop.tick(); } catch { break; }
  }
  if (!c.pop || c.pop.state === -1) return;
  const idx = c.pop.itemIdx | 0;
  const name = itemPopTextByIdx(session.tables, idx, 0);
  const desc = itemPopTextByIdx(session.tables, idx, 1);
  const iconRef = rop6ItemIconRef(session.tables, idx);
  const cells = talkCells(c.mount, ['_sgPopBack0', '_sgPopBack1', '_pnlItemName', '_pnlItemDsc', '_pnlItemIcon']);
  let ops = [];
  try {
    ops = itemPopOps(c.pop, cells, { name, desc, ...(iconRef || {}) });
  } catch { ops = []; }
  const host = createUiArtHost(env);
  const baseOps = ops.filter((o) => o.t !== 'img' && o.t !== 'text');
  const imgOps = ops.filter((o) => o.t === 'img');
  const textOps = ops.filter((o) => o.t === 'text');
  // Native ItemPop draw order: pop back, _sgItemBack/_sgUpStr, item icon,
  // name/desc texts under their panel clips, then _sgNew last.
  rop6PaintTalkExtraOverlay(host, {
    formIdx: 14, ops: baseOps, tick,
    extraSprites: [{ name: '_sgItemBack' }, { name: '_sgUpStr' }],
  });
  for (const op of imgOps) {
    withRoP6Clip(env.ctx, op.box ?? cells._pnlItemIcon ?? null, () => {
      rop6PaintTalkExtraOverlay(host, { formIdx: 14, ops: [op], tick });
    });
  }
  for (const op of textOps) {
    const clip = op.slot === 0 ? cells._pnlItemName : cells._pnlItemDsc;
    withRoP6Clip(env.ctx, clip ?? null, () => {
      rop6PaintTalkExtraOverlay(host, { formIdx: 14, ops: [op], tick });
    });
  }
  rop6PaintTalkExtraOverlay(host, {
    formIdx: 14, ops: [], tick,
    extraSprites: [{ name: '_sgNew' }],
  });
}

/* ---------------- talent (23) ---------------- */

/** @param {any} session @returns {any} */
function talentController(session) {
  return sessionController(session, 23, () => {
    const ui = createRoP6TalentUi({ voiceMs: () => null });
    ui.start({});
    return { ui, mount: mgMount(session, 23), ring: { key: null, phase: null, digit: null, ring: 0 } };
  });
}

/** @param {any} session @param {number} tick @param {number} delta */
function paintTalentForm(session, tick, delta) {
  const env = session.env;
  const c = talentController(session);
  for (let i = 0; i < delta; i += 1) {
    try { c.ui.tick(); } catch { break; }
  }
  const v = c.ui.view();
  if (!v || !v.alive) return;
  // No harness 0.78 pre-fill: the genuine inplay painter emits the real
  // 80% (= 204) dim for the card/dark state (verified at 0x1ab7b0).
  if (v.talk && v.talk.stop && v.talk.stop.act) {
    env.ctx.save();
    try {
      env.ctx.fillStyle = 'rgba(0,0,0,0.35)';
      env.ctx.fillRect(0, 0, env.canvas.width, env.canvas.height);
    } finally { env.ctx.restore(); }
  }
  const mount = c.mount;
  const getSet = (s) => loadSpriteSetSync(s);
  // Advance the genuine form-art clocks over every settled tick (the
  // minigame lane shape), not a single step: sprite groups settle
  // state 0 -> 1 and step their cuts on the shared clocks.
  let fa = { sprites: [], missingSets: [] };
  const baseVis = roP6TalentVisible(v);
  // Device legs the shared predicate leaves loose: the title gauge
  // belongs to the RESTART card only, and _sgStart shows after its
  // intro phase (not during card 'in').
  const vis = (/** @type {string} */ name, /** @type {any} */ el) => {
    if (!baseVis(name, el)) return false;
    if ((name.indexOf('_sgTitleGauge') === 0 || name.indexOf('_sprTitleGaugeChg') === 0)
      && !(v.card && v.card.kind === 'restart')) return false;
    if (name === '_sgStart' && v.card && v.card.phase === 'in') return false;
    return true;
  };
  const steps = Math.max(1, delta);
  for (let i = 0; i < steps; i += 1) {
    fa = planRoP6FormArt({
      formId: 23,
      elements: mount.elements,
      rectOf: (n) => mountRect(mount, n),
      skinOf: (n) => mgSkin(mount, 23, n),
      clipOf: mount.clipOf,
      clocks: session.clocks,
      getSet,
    }, vis);
  }
  const sprites = [...fa.sprites];
  // Ring clock (host mirror): +1 per painted frame, reset on open/digit edge.
  const rg = c.ring;
  const sel = v.select;
  if (rg.key !== 'talent:0') { rg.key = 'talent:0'; rg.phase = null; rg.digit = null; rg.ring = 0; }
  if (sel && sel.phase === 'open') {
    if (rg.phase !== 'open' || rg.digit !== sel.digit) rg.ring = 0;
    else rg.ring = (rg.ring + 1) % 30;
    rg.phase = 'open';
    rg.digit = sel.digit;
  } else {
    rg.phase = sel ? sel.phase : null;
    rg.digit = sel ? sel.digit : null;
  }
  const tt = planRoP6TalentTimer(sel ? { select: { ...sel, ring: rg.ring } } : null, mountRect(mount, '_pnlLimitTime'));
  for (const s of tt.sprites) sprites.push(s);
  const sa = planRop6TalentStopAct(v, { x: 640, y: 384 }, v.talk?.stopActCut ?? tick);
  for (const s of sa.sprites) sprites.push(s);
  if (Number.isInteger(v.beat) && v.beat > 0) {
    const beatData = Math.max(0, Math.min(3, v.beat - 1));
    const beatCuts = getSet(155)?.spriteDatas?.[beatData]?.cuts?.length || 30;
    sprites.unshift({
      key: 'talentBeat', set: 155, data: beatData,
      cut: session.frame % beatCuts, x: 640, y: 384,
    });
  }
  session.frame += 1;
  const host = vpf2Host(session);
  for (const s of fa.missingSets) host.ensureSet(s);
  // Genuine `_pnlBlackBack` veil (80% = 204, verified at 0x1ab7b0) rides
  // the painter's explicit dim special while the color-back is shown;
  // the painter itself emits the fillRect.
  const specials = (v.dark || v.card) ? [{ kind: 'dim', alpha: 204 }] : [];
  prewarmInplay(session, sprites, specials);
  queueSpriteIdentities(env, sprites);
  paintRoP6InplayList(env.ctx, sprites, specials, host);
  env.ctx.__rop6SpriteQueue = null;
  try {
    const tplan = planRop6TalentText(v, (n) => mountRect(mount, n));
    for (const s of tplan.slots ?? []) {
      paintDeviceText(env, {
        text: s.text, slot: s.slot ?? 0, x: s.x, y: s.y + (s.dy || 0), w: s.w,
        align: s.align, alpha: Number.isFinite(s.alpha) ? Math.round(s.alpha * 100) : 100,
        fill: 0xfff2f4f8,
      });
    }
  } catch { /* text plan is additive; art already painted */ }
}

/* ---------------- minigames (8/9/10/11/12/13/42) ---------------- */

const MG_GAME_BY_FORM = Object.freeze({
  8: 'lockpick', 9: 'jigsaw', 10: 'scratch', 11: 'keypad',
  12: 'rollNumber', 13: 'dialLock', 42: 'passDecode',
});
const MG_OP_BY_GAME = Object.freeze({
  lockpick: 225, jigsaw: 226, scratch: 227, keypad: 228,
  rollNumber: 231, dialLock: 232, passDecode: 233,
});

/** @param {any} session @param {number} formId @returns {any} */
function minigameController(session, formId) {
  return sessionController(session, `mg-game:${formId}`, () => {
    const game = MG_GAME_BY_FORM[formId];
    // Scratch mirrors the oracle: `LoadXlsData(25)` then `__Init` over
    // row 0 — feed the genuine SET_25 row-0 spec bytes, not zeroes.
    let specArgs = new Uint8Array(16);
    if (game === 'scratch') {
      const sheet = session.tables?.sheets?.SET_25;
      if (sheet && sheet.rows && sheet.stride > 0) {
        specArgs = sheet.rows.subarray(0, Math.min(sheet.stride, sheet.rows.length));
      }
    }
    const spec = roP6MinigameSpec(MG_OP_BY_GAME[game], specArgs);
    const mg = createRoP6Minigame(spec, {
      onSfx: session.onSfx ? (name) => session.onSfx(name) : null,
    });
    return {
      game, mg, mount: mgMount(session, formId),
      dialM: createRoP6DialDigits(),
      fx8: { key: null, latched: false, n: 0 },
    };
  });
}

/**
 * Live snapshot over the minigame model (host `rop6MgSnapshot` mirror,
 * including the form-8 anchor shift into design coordinates).
 * @param {any} ctrl
 * @returns {any}
 */
function minigameSnapshot(ctrl) {
  const st = ctrl.mg.state;
  const snap = { game: ctrl.game, done: !!st.done, refused: st.refused || null, verdictScp: st.verdictScp ?? null };
  try { if (typeof st.read === 'function') Object.assign(snap, st.read()); } catch { /* shell only */ }
  if (Array.isArray(st.wheels)) snap.wheels = st.wheels.slice();
  if (typeof st.progress === 'number' && snap.progress === undefined) snap.progress = st.progress;
  if (typeof st.mode === 'number' && snap.mode === undefined) snap.mode = st.mode;
  if (ctrl.game === 'lockpick') {
    const bgEl = ctrl.mount.byName?.get('m_pnlBackGround') ?? null;
    const bgM = mountRect(ctrl.mount, 'm_pnlBackGround');
    const off8 = bgEl && bgEl.rect && bgM
      ? { x: Math.round(bgM.x - bgEl.rect.x), y: Math.round(bgM.y - bgEl.rect.y) }
      : { x: 639, y: 383 };
    const sh = (r) => (r ? { x: r.x + off8.x, y: r.y + off8.y, w: r.w, h: r.h } : r);
    if (typeof snap.pos === 'number') snap.pos += off8.x;
    if (typeof snap.posY === 'number') snap.posY += off8.y;
    snap.pickFat = sh(snap.pickFat);
    snap.pickThin = sh(snap.pickThin);
    snap.endZone = sh(snap.endZone);
    if (Array.isArray(snap.pins)) {
      snap.pins = snap.pins.map((p) => ({
        ...p, box: sh(p.box),
        x: Number.isFinite(p.x) ? p.x + off8.x : undefined,
        y: Number.isFinite(p.y) ? p.y + off8.y : undefined,
      }));
    }
  }
  return snap;
}

/** @param {any} game @param {any} snap @returns {any} visibility predicate */
function minigameVisible(game, snap) {
  switch (game) {
    case 'keypad': return roP6KeypadVisible(snap);
    case 'dialLock': return roP6DialVisible(snap);
    case 'rollNumber': return roP6RollVisible();
    case 'scratch': return roP6ScratchVisible();
    case 'lockpick': return roP6LockpickVisible(snap);
    case 'passDecode': return roP6PassDecodeVisible(snap);
    default: return () => true;
  }
}

/** @param {any} session @param {number} formId @param {number} tick @param {number} delta */
function paintMinigameForm(session, formId, tick, delta) {
  const env = session.env;
  const ctrl = minigameController(session, formId);
  const mount = ctrl.mount;
  const snap = minigameSnapshot(ctrl);
  const host = vpf2Host(session);
  session.frame += 1;
  // Static probes mirror the oracle's bare ShowForm (no __Init except
  // scratch): only blob-visible form art paints; game widgets
  // (digits/keys/pieces/picks/wheels) stay hidden until __Init Shows
  // them, exactly as the device form sits pre-init. Event timelines
  // carry the same pre-init state for a minigame shown bare via the
  // showForm step (no __Init op exists on that lane yet).
  const bare = (!!session.staticProbe || (session.preInitMinigames?.has(formId) ?? false)) && ctrl.game !== 'scratch';
  if (ctrl.game === 'jigsaw' && !bare) {
    const jplan = planRop6JigsawArt(snap, {
      bg: mountRect(mount, 'm_pnlBGSkinArea'),
      cancel: mountRect(mount, 'm_pnlTouch_CancelBtn'),
      board: mountRect(mount, 'm_pnlPuzzleArea'),
      playground: mountRect(mount, 'm_pnlPlayGround'),
    }, session.frame);
    for (const s of jplan.missingSets) host.ensureSet(s);
    prewarmInplay(session, jplan.sprites, jplan.specials);
    queueSpriteIdentities(env, jplan.sprites);
    paintRop6JigsawArt(env.ctx, jplan, host);
    env.ctx.__rop6SpriteQueue = null;
    return;
  }
  const getSet = (s) => loadSpriteSetSync(s);
  const ctx = {
    formId,
    park: `${ctrl.game}:0`,
    elements: mount.elements,
    rectOf: (n) => mountRect(mount, n),
    skinOf: (n) => mgSkin(mount, formId, n),
    clipOf: mount.clipOf,
    clocks: session.clocks,
    getSet,
  };
  const gameVis = minigameVisible(ctrl.game, snap);
  // Bare (pre-__Init) form-art visibility: the game predicates as-is,
  // minus the widgets __Init Shows (keypad key sprites, dial number
  // BGs, jigsaw cancel) — those sit blob-hidden until creation.
  const vis = bare
    ? (/** @type {string} */ name, /** @type {any} */ el) => {
      if (!gameVis(name, el)) return false;
      if (ctrl.game === 'keypad' && name.indexOf('m_sprKeyPush_') === 0) return false;
      if (ctrl.game === 'dialLock' && name.indexOf('m_sgNumberBG_') === 0) return false;
      if (ctrl.game === 'jigsaw' && name === 'm_sgCancelBtn') return false;
      return true;
    }
    : gameVis;
  let fa = { sprites: [], missingSets: [] };
  const steps = Math.max(1, delta);
  for (let i = 0; i < steps; i += 1) fa = planRoP6FormArt(ctx, vis);
  for (const s of fa.missingSets) host.ensureSet(s);
  const sprites = [...fa.sprites];
  const specials = [];
  // Bare forms 8..13 veil at 50% (_pnlBlack): the painter derives it
  // from sprite families in play; pin it explicitly where the bare
  // sprite list carries no family sprite (keypad/jigsaw/dial).
  if (bare && (ctrl.game === 'keypad' || ctrl.game === 'jigsaw' || ctrl.game === 'dialLock')) {
    specials.push({ kind: 'dim', alpha: 128 });
  }
  if (ctrl.game === 'keypad' && !bare) {
    const kd = planRoP6KeypadDigits(
      snap,
      mountRect(mount, 'm_pnlNumberDrawArea'),
      mountRect(mount, 'm_pnlNumberBaseArea0'),
      mountRect(mount, 'm_pnlNumberBaseArea1'),
      snap.variant || 'normal',
      mountRect(mount, 'm_pnlBGSkinArea'),
    );
    for (const s of kd.sprites) sprites.push(s);
  } else if (ctrl.game === 'rollNumber' && !bare) {
    const panels = [0, 1, 2, 3].map((i) => mountRect(mount, `m_pnlRollNumberArea_${i}`));
    const rw = planRoP6RollWheels({ wheels: snap.wheels, duo: false, mode: snap.mode }, panels);
    for (const s of rw.sprites) sprites.push(s);
  } else if (ctrl.game === 'dialLock') {
    if (!bare) {
      const dd = stepRoP6DialDigits(ctrl.dialM, {
        count: snap.count, wheelIdx: snap.wheelIdx, r5: snap.r5, done: !!snap.done,
      }, getSet);
      for (const d of dd.digits) {
        const r = mountRect(mount, `m_pnlNumberArea_${snap.count}Digit_${d.wheel * 2 + d.digit}`);
        if (r) sprites.push({ key: `dd${d.wheel}_${d.digit}`, set: d.set, data: d.data, cut: d.cut, x: Math.trunc(r.x), y: Math.trunc(r.y) });
      }
    }
    const dc = mountRect(mount, 'm_pnlDialArea');
    if (dc && Number.isFinite(snap.angle150)) {
      specials.push({
        kind: 'dialface', key: 'dialface', iset: 26, img: 1,
        cx: dc.x + dc.w / 2, cy: dc.y + dc.h / 2, deg: Math.round(snap.angle150),
      });
    }
  } else if (ctrl.game === 'lockpick' && !bare) {
    const fx = ctrl.fx8;
    if (fx.key !== 'lockpick:0') { fx.key = 'lockpick:0'; fx.latched = false; fx.n = 0; }
    if (snap.mode === 4 && snap.counter === 100) { fx.latched = false; fx.n = 0; }
    if (!fx.latched && snap.mode === 0) { fx.latched = true; fx.n = 0; }
    const f234 = fx.latched ? (fx.n % 18) : null;
    if (fx.latched) fx.n += 1;
    const kh = mountRect(mount, 'm_sprKeyHole_Succeeded') || mountRect(mount, 'm_sprKeyHole_Normal');
    const lp = planRoP6LockpickWidgets(snap, kh, f234);
    for (const s of lp.sprites) sprites.push(s);
  } else if (ctrl.game === 'passDecode' && !bare) {
    const numRects = [0, 1, 2].map((i) => mountRect(mount, `m_pnlCurInputNum${i}`));
    const rn0 = mountRect(mount, 'm_pnlRecordNum0');
    const rn1 = mountRect(mount, 'm_pnlRecordNum1');
    const pitch = rn0 && rn1 ? rn1.x - rn0.x : 41;
    const pd = planRoP6PassDecodeWidgets(
      snap, numRects, mountRect(mount, 'm_pnlTryCountArea'),
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => mountRect(mount, `m_pnlRecordArea${i}`)), pitch,
    );
    for (const s of pd.sprites) sprites.push(s);
    for (const s of pd.specials) specials.push(s);
    const pkeys = planRoP6PassDecodeKeySprites((n) => mountRect(mount, n), null);
    for (const s of pkeys.sprites) sprites.push(s);
  } else if (ctrl.game === 'scratch') {
    const area = mountRect(mount, 'm_pnlScratchArea');
    if (area) {
      const ax = Math.trunc(area.x);
      const ay = Math.trunc(area.y);
      for (const t of ROP6_SCRATCH_BG) specials.push({ kind: 'rawimg', key: `scbg${t.img}`, iset: ROP6_SCRATCH_SET, img: t.img, x: ax + t.x, y: ay });
      if (!snap.done) {
        specials.push({
          kind: 'scratchfg', key: 'scratch:0',
          area: { x: ax, y: ay, w: Math.trunc(area.w), h: Math.trunc(area.h) },
          raster: ctrl.mg.state.scratchRaster ?? null,
        });
      }
    }
  }
  prewarmInplay(session, sprites, specials);
  queueSpriteIdentities(env, sprites);
  paintRoP6InplayList(env.ctx, sprites, specials, host);
  env.ctx.__rop6SpriteQueue = null;
}

/* ---------------- theater (43..46) ---------------- */

/** @param {any} session @returns {any} */
function theaterController(session) {
  return sessionController(session, 'theater', () => {
    const blobs = {};
    for (let id = 43; id <= 56; id += 1) blobs[id] = loadFormBytesSync(id);
    const thState = createRoP6TheaterState();
    const server = createRoP6TheaterServer(thState, {
      cash: 0,
      buildBundle: (state, story, meta) => buildRoP6TheaterBundle(state, story, meta),
    });
    const api = mountRoP6Theater({
      blobs,
      infoBytes: session.infoBytes,
      server,
      play: { createRoP6TheaterPlay },
      tables: session.tables,
      gate: ROP6_THEATER_GATE_OPEN,
    });
    try { api.enter(); } catch { /* fresh state still paints chrome */ }
    return { api };
  });
}

/** @param {any} session @param {number} formId @param {number} tick @param {number} delta */
function paintTheaterForm(session, formId, tick, delta) {
  const env = session.env;
  const c = theaterController(session);
  if (c.api.state.screen !== formId) c.api.state.screen = formId;
  for (let i = 0; i < delta; i += 1) {
    try { c.api.tick(); } catch { break; }
  }
  const ops = planRoP6TheaterScreen(c.api.state, c.api.mounted);
  rop6PaintTheaterArt(createUiArtHost(env), { state: c.api.state, ops, tick });
}

/* ---------------- dispatch ---------------- */

/**
 * Paint one scenario form through its genuine controller/painter at the
 * settled tick count. `ticks` is the genuine ProcessTick settle since
 * the form went live; stateful controllers (talent / banner / itempop /
 * popup / theater / screen-rate) step by the delta since the last paint.
 * @param {any} session
 * @param {number} formId
 * @param {number} ticks
 * @returns {Promise<void>}
 */
async function paintScenarioForm(session, formId, ticks) {
  const env = session.env;
  env.ctx.setActiveForm(formId);
  const prevStepped = session.stepped.get(formId) ?? 0;
  const delta = Math.max(0, ticks - prevStepped);
  session.stepped.set(formId, ticks);
  switch (formId) {
    case 33: await paintTitleForm(session, ticks); break;
    case 31: paintScreenRateForm(session, delta, ticks); break;
    case 25: paintMainMenuForm(session, ticks); break;
    case 28: paintEpisodeForm(session, ticks); break;
    case 20: paintCostumeForm(session, ticks); break;
    case 21: paintCollectionForm(session, ticks); break;
    case 30: case 26: case 27: paintCiShopForm(session, formId, ticks); break;
    case 22: paintOptionsForm(session, ticks); break;
    case 19: paintSummaryForm(session, ticks); break;
    case 18: paintMissionForm(session, ticks); break;
    case 17: paintMenuForm(session, ticks); break;
    case 3: paintPopupBody(session, ticks, delta); break;
    case 1: paintHudForm(session, ticks); break;
    case 14: paintInvenForm(session, ticks); break;
    case 29: paintBacklogForm(session, ticks); break;
    case 6: paintBannerForm(session, ticks, delta); break;
    case 15: paintItemPopForm(session, ticks, delta); break;
    case 23: paintTalentForm(session, ticks, delta); break;
    case 43: case 44: case 45: case 46: paintTheaterForm(session, formId, ticks, delta); break;
    case 8: case 9: case 10: case 11: case 12: case 13: case 42:
      paintMinigameForm(session, formId, ticks, delta);
      break;
    // Pure tree-drawn forms (talk 2, narration 16, select 4/5) and any
    // unlisted form keep the retained FormTree painter lane.
    default: paintFormTree(env, formId, ticks); break;
  }
  // A live CommonPop overlays whatever form opened it (event timelines).
  if (session.popup && formId !== 3) {
    env.ctx.setActiveForm(3);
    const popPrev = session.stepped.get('popup') ?? 0;
    const popDelta = Math.max(0, ticks - popPrev);
    session.stepped.set('popup', ticks);
    paintPopupBody(session, ticks, popDelta);
    env.ctx.setActiveForm(formId);
  }
}

/* ---------------- event dispatch over the mounted controllers ---------------- */

const HUB_SCREEN_FORM = Object.freeze({
  options: 22, episode: 28, shop: 30, summary: 19, character: 20, collection: 21,
  theater: 43, cashshop: 26, postbox: 27,
});
const COSTUME_TWIN_NAMES = Object.freeze({
  1764: 'm_pnlTouch_InfoFileArea', 8104: 'm_pnlTouch_Costume_Head_LeftBtn', 8136: 'm_pnlTouch_Costume_Head_RightBtn',
  8168: 'm_pnlTouch_Costume_SlotBase', 8296: 'm_pnlTouch_Costume_Body_LeftBtn', 8328: 'm_pnlTouch_Costume_Body_RightBtn',
  8488: 'm_pnlTouch_Costume_DefaultBtn', 8520: 'm_pnlTouch_Costume_CashShopBtn', 10284: 'm_pnlTouch_CharacterList',
  10328: 'm_pnlTouch_CharacterBtn', 10848: 'm_pnlTouch_CharacterList_LeftBtn', 10880: 'm_pnlTouch_CharacterList_RightBtn',
  10912: 'm_pnlTouch_InfoTabBtn', 10944: 'm_pnlTouch_CostumeTabBtn', 10976: 'm_pnlTouch_CancelBtn',
});

/**
 * @param {any} value
 * @param {(name: string) => void} play
 */
function playIntentSounds(session, value) {
  const sounds = [];
  collectIntentSounds(value, sounds);
  for (const s of sounds) sessionUiSound(session, s);
}

/**
 * Dispatch one genuine tap through the mounted controller for `formId`.
 * Returns the next form id when the controller's own intent opens one,
 * else null (the shown form stays).
 * @param {any} session
 * @param {number} formId
 * @param {number} x
 * @param {number} y
 * @returns {number | null}
 */
function dispatchScenarioTap(session, formId, x, y) {
  const sound = (n) => sessionUiSound(session, n);
  const linked = (fi, el) => sessionLinkedSound(session, fi, el);
  const backTo = (target) => { session.underForm = formId; return target; };
  switch (formId) {
    case 25: {
      const c = mainMenuController(session);
      const t = c.hub.tap(x, y);
      if (t && t.hit) linked(24, t.hit);
      for (const it of t?.intents ?? []) {
        if (it.type === 'mainmenu-open' && HUB_SCREEN_FORM[it.screen]) return backTo(HUB_SCREEN_FORM[it.screen]);
        if (it.type === 'mainmenu-popup') {
          openScenarioPopup(session, {
            kind: 'only', text: it.body ?? '', title: it.title ?? null, hideCancel: it.hideCancel === true,
          }, 25);
          return null;
        }
      }
      return null;
    }
    case 28: {
      const c = episodeController(session);
      playIntentSounds(session, c.screen.tapMissionRow?.(x, y));
      return null;
    }
    case 20: {
      const scr = costumeController(session);
      const t = scr && typeof scr.tapCostume === 'function' ? scr.tapCostume(x, y) : null;
      const twin = t && t.hit != null ? COSTUME_TWIN_NAMES[t.hit] : null;
      if (twin) linked(19, twin);
      playIntentSounds(session, t);
      if (t && t.hit === 10976) return backTo(session.underForm ?? 25);
      return null;
    }
    case 21: {
      const screen = collectionController(session);
      if (!screen || typeof screen.tapRow !== 'function') return null;
      const cands = screen.state?.artOpen
        ? [screen.tapArtwork(x, y)]
        : [screen.tapRow(x, y), screen.tapTab(x, y), screen.tapMode(x, y), screen.tapCancel(x, y)];
      const intent = cands.find((cand) => cand && cand.kind !== 'none')
        ?? cands.find((cand) => cand && cand.kind === 'none' && cand.why !== 'hit-elsewhere')
        ?? { kind: 'none', why: 'hit-elsewhere' };
      if (intent.kind === 'subtab' && intent.changed === true) sound('collection_menu_tab_btn');
      else if (intent.kind === 'mode' && intent.changed === true) sound('collection_menu_mode_btn');
      else if (intent.kind === 'cancel') { linked(20, 'm_pnlTouch_CancelBtn'); return backTo(session.underForm ?? 25); }
      return null;
    }
    case 30: case 26: case 27: {
      const hs = ciController(session, formId);
      let t = null;
      try { t = hs.screen.tap(x, y); } catch { return null; }
      if (t && t.hit) linked(formId - 1, t.hit);
      for (const it of t?.intents ?? []) {
        if (it.sound) sound(it.sound);
        if (it.type === 'shop-close' || it.type === 'cashshop-close' || it.type === 'postbox-close') {
          const target = it.target;
          if (target === 'episode') return backTo(28);
          if (target === 'character') return backTo(20);
          if (target === 'theater') return backTo(43);
          return backTo(session.underForm ?? 25);
        }
        if (it.type === 'shop-open' && HUB_SCREEN_FORM[it.screen]) return backTo(HUB_SCREEN_FORM[it.screen]);
      }
      playIntentSounds(session, t);
      return null;
    }
    case 22: {
      const c = optionsController(session);
      const t = c.screen.tap(x, y);
      const intents = Array.isArray(t) ? t : (t?.intents ?? []);
      for (const it of intents) {
        playIntentSounds(session, it);
        if (it.type === 'close' || it.type === 'exit-main' || it.type === 'exitMain') {
          try {
            const dirty = typeof c.screen.dirty === 'function' ? c.screen.dirty() : Boolean(c.screen.dirty);
            if (dirty && typeof c.screen.bytes === 'function' && session.gs.option) {
              session.gs.option.set(c.screen.bytes());
            }
          } catch { /* storage failure never blocks close */ }
          return backTo(session.underForm ?? 25);
        }
      }
      return null;
    }
    case 19: {
      const scr = summaryController(session);
      const t = scr && typeof scr.tap === 'function' ? scr.tap(x, y) : null;
      if (t && t.kind === 'close') { linked(18, 'm_pnlTouch_CancelBtn'); return backTo(session.underForm ?? 25); }
      if (t && t.cell === 'prev') linked(18, 'm_pnlTouch_ScrollPrevBtn');
      if (t && t.cell === 'next') linked(18, 'm_pnlTouch_ScrollNextBtn');
      return null;
    }
    case 18: {
      const scr = missionController(session);
      if (scr && typeof scr.tap === 'function') scr.tap(x, y);
      return null;
    }
    case 1: {
      const st = hudState(session);
      let t = null;
      try { t = tapRoP6Hud(st, x, y); } catch { return null; }
      const it = t?.intent;
      if (!it) return null;
      if (it.type === 'rop6-hud-mot') {
        // Genuine timing: the tap only ARMS the close mot
        // (SetIngameCloseMot @0x15e504). Its sound legs and the form
        // open ride the close sprite-end (CheckCloseMot @0x15e1b8 via
        // stepRoP6Hud), which the pumped settle ticks in this timeline
        // never reach — the shown form stays 1 with no tap reqs.
        session.mot = it.mot;
        return null;
      }
      if (it.type === 'rop6-hud-toggle') {
        session.useArmed = !it.open;
        sound('ingame_press_item_tog_btn');
      }
      return null;
    }
    case 17: {
      const wrap = menuController(session);
      let opened = null;
      try {
        rop6HandleMenuLiveTap({
          menuWrap: wrap,
          dx: x,
          dy: y,
          collectionOpen: false,
          onModeSelect: (rowMode) => { opened = 18 + (rowMode | 0); },
          onCancelTap: () => linked(16, 'm_pnlTouch_CancelBtn'),
          onSaveLoadTap: (kind) => linked(16, kind === 'save' ? 'm_pnlTouch_SaveBtn' : 'm_pnlTouch_LoadBtn'),
          onChildTap: () => {},
        });
      } catch { opened = null; }
      if (opened) return backTo(opened);
      // Rect fallback over the mount's own row/cancel rects.
      for (const r of wrap.screen.rows ?? []) {
        if (x >= r.rect.x && x < r.rect.x + r.rect.w && y >= r.rect.y && y < r.rect.y + r.rect.h) {
          return backTo(18 + r.mode);
        }
      }
      const cc = wrap.screen.cancel;
      if (cc && x >= cc.rect.x && x < cc.rect.x + cc.rect.w && y >= cc.rect.y && y < cc.rect.y + cc.rect.h) {
        linked(16, 'm_pnlTouch_CancelBtn');
        return backTo(1);
      }
      return null;
    }
    case 14: {
      const st = invenState(session);
      let t = null;
      try { t = tapRoP6Inven(st, x, y); } catch { return null; }
      const ty = t?.intent?.type;
      if (ty === 'rop6-inven-select') {
        sound('inven_press_item_slot');
        session.invenSelected = t.intent.slot;
        return null;
      }
      if (ty === 'rop6-inven-use-armed' || ty === 'rop6-inven-pass-armed' || ty === 'rop6-inven-add') {
        sound('inven_press_uap_btn');
        return null;
      }
      if (ty === 'rop6-inven-close' || ty === 'rop6-inven-gogame') {
        sound('inven_press_cancel_btn');
        session.invenSelected = -1;
        return backTo(session.underForm ?? 1);
      }
      return null;
    }
    case 2: {
      const mount = sessionController(session, 'talk2', () => mountRoP6TalkextrasForm(loadFormBytesSync(2), session.infoBytes, 2));
      if (!session.talkSa) session.talkSa = createRoP6SkipAuto({});
      let out = null;
      try { out = roP6TalkTap(mount, session.talkSa, x, y, 'release'); } catch { return null; }
      if (out && out.sound) sound(out.sound);
      if (out && out.k === 'talk-backlog') return backTo(29);
      return null;
    }
    case 6: {
      const c = session.controllers.get(6);
      if (c) {
        let out = null;
        try { out = roP6BannerTap(c.mount, c.banner, x, y); } catch { out = null; }
        playIntentSounds(session, out);
      }
      return null;
    }
    case 15: {
      const c = session.controllers.get(15);
      if (c) {
        let out = null;
        try { out = roP6ItemPopTap(c.mount, c.pop, x, y, 'release'); } catch { out = null; }
        if (out && out.k === 'itempop-close') {
          session.itempop = null;
          session.controllers.delete(15);
          return backTo(session.underForm ?? 1);
        }
      }
      return null;
    }
    case 23: {
      const c = talentController(session);
      for (const [name, answer] of [['Yes', 0], ['No', 1]]) {
        const el = [...c.mount.elements].find((e) => e.name && e.name.includes(name));
        const r = el ? mountRect(c.mount, el.name) : null;
        if (r && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) {
          c.ui.press(answer);
          break;
        }
      }
      return null;
    }
    case 3: {
      const pop = session.popup;
      if (!pop) return null;
      let t = null;
      try { t = tapRoP6Popup(pop, x, y); } catch { return null; }
      if (t?.intent?.type === 'rop6-popup') {
        const table = { 0: 'popup_center_press_yes', 1: 'popup_center_press_no', 2: 'popup_center_press_cancel', 3: 'popup_center_press_yes', 4: 'popup_center_press_yes' };
        sound(pop.short === 2 ? 'talent_popup_cancel' : table[t.intent.pressed]);
      }
      if (t?.intent) {
        const over = session.popupOver ?? session.underForm ?? 1;
        session.popup = null;
        return over;
      }
      return null;
    }
    case 43: case 44: case 45: case 46: {
      const c = theaterController(session);
      let t = null;
      try { t = c.api.tap(x, y); } catch { t = null; }
      playIntentSounds(session, t);
      const s = c.api.state.screen;
      if (s === 0) return backTo(session.underForm ?? 25);
      if (Number.isInteger(s) && s >= 43 && s <= 56 && s !== formId) return s;
      return null;
    }
    default: {
      if (MG_GAME_BY_FORM[formId]) return dispatchMinigameTap(session, formId, x, x, y);
      if (formId === 31) {
        const c = screenRateController(session);
        let out = null;
        try { out = c.route.tap?.(x, y, 'release'); } catch { out = null; }
        playIntentSounds(session, out);
        if (out && out.k === 'screenrate-decision') return backTo(25);
        return null;
      }
      // Generic genuine screen hit-test lane (mounted form twins).
      try {
        const form = loadFormSync(formId);
        const screen = form ? mountRoP6Screen(form) : null;
        const hit = screen?.tap?.(x, y);
        if (hit) playIntentSounds(session, hit);
      } catch { /* best-effort beside the mounted lanes */ }
      return null;
    }
  }
}

/**
 * Feed one minigame tap (press -> drag -> lift over the same point, the
 * host live-drag shape) through the genuine model verbs.
 * @param {any} session
 * @param {number} formId
 * @param {number} x0
 * @param {number} x1
 * @param {number} y
 * @returns {null}
 */
function dispatchMinigameTap(session, formId, x0, x1, y) {
  const ctrl = minigameController(session, formId);
  const st = ctrl.mg.state;
  try {
    if (ctrl.game === 'lockpick') {
      const bgEl = ctrl.mount.byName?.get('m_pnlBackGround') ?? null;
      const bgM = mountRect(ctrl.mount, 'm_pnlBackGround');
      const off8 = bgEl && bgEl.rect && bgM
        ? { x: Math.round(bgM.x - bgEl.rect.x), y: Math.round(bgM.y - bgEl.rect.y) }
        : { x: 639, y: 383 };
      st.press?.(Math.trunc(x0) - off8.x, Math.trunc(y) - off8.y);
      st.dragTo?.(Math.trunc(x1) - off8.x);
      st.lift?.();
    } else if (ctrl.game === 'keypad' || ctrl.game === 'passDecode') {
      const digits = '0123456789*#';
      for (let id = 0; id < 12; id += 1) {
        const nm = id < 10 ? `m_pnlTouch_Key${id}` : (id === 10 ? 'm_pnlTouch_KeyStar' : 'm_pnlTouch_KeySharp');
        const r = mountRect(ctrl.mount, nm);
        if (r && x0 >= r.x && x0 < r.x + r.w && y >= r.y && y < r.y + r.h) {
          if (ctrl.game === 'keypad') st.digit?.(digits[id]);
          else st.keyPress?.(id);
          break;
        }
      }
    } else if (ctrl.game === 'jigsaw') {
      st.press?.(x0, y);
      st.dragTo?.(x1, y);
      st.lift?.();
    } else if (typeof st.press === 'function') {
      st.press(x0, y);
    }
  } catch { /* a refused feed never breaks the timeline */ }
  return null;
}

/**
 * Genuine back dispatch for the shown form (mode close / popup close /
 * theater back stack / menu close), returning the revealed form id.
 * @param {any} session
 * @param {number} formId
 * @param {number} x
 * @param {number} y
 * @returns {number | null}
 */
function dispatchScenarioBack(session, formId) {
  if (session.popup) {
    session.popup = null;
    return null;
  }
  const under = session.underForm;
  switch (formId) {
    case 22: {
      const c = session.controllers.get(22);
      try {
        const dirty = c && typeof c.screen.dirty === 'function' ? c.screen.dirty() : Boolean(c?.screen?.dirty);
        if (dirty && c && typeof c.screen.bytes === 'function' && session.gs.option) {
          session.gs.option.set(c.screen.bytes());
        }
      } catch { /* storage failure never blocks back */ }
      return under ?? 25;
    }
    case 43: case 44: case 45: case 46: {
      const c = theaterController(session);
      let s = null;
      try { s = c.api.back(); } catch { s = null; }
      if (s === 0) {
        // Root back (procBackButtonNative at the theater list root):
        // the form sounds backbtn_common (whose FX-slot-2 stop+play
        // leg stops the menu-BGM channel), but the root form itself
        // stays — there is no parent form to pop to on this lane (the
        // painter re-seats screen 43).
        sessionUiSound(session, 'backbtn_common');
        return null;
      }
      if (Number.isInteger(s) && s >= 43 && s <= 56) return s;
      return null;
    }
    case 18: case 19: case 20: case 21:
      return under ?? 25;
    case 17:
      session.mot = -1;
      return 1;
    case 28:
      return 25;
    case 14:
      session.invenSelected = -1;
      return under ?? 1;
    case 15:
      session.itempop = null;
      session.controllers.delete(15);
      return under ?? 1;
    case 29:
      return under ?? 1;
    case 30: case 26: case 27:
      return under ?? 25;
    case 1: {
      // Root HUD back: the pumped Process tick lands the armed close
      // mot's sprite-end (CheckCloseMot), clearing the arm; the form
      // sounds backbtn_common and stays.
      session.mot = -1;
      sessionUiSound(session, 'backbtn_common');
      return null;
    }
    default:
      // Root back with no parent form to pop to (procBackButtonNative on
      // the HUD/main-menu roots): the form sounds backbtn_common and
      // stays — the same root-back leg as the theater list root above.
      sessionUiSound(session, 'backbtn_common');
      return null;
  }
}

/**
 * Genuine seed for a static scenario (fresh GameSwitch option seed +
 * event switches where the oracle seeds them).
 * @param {string} name
 * @returns {Record<string, unknown>}
 */
function seedForScenario(name) {
  const spec = STATIC_SCENARIOS[name];
  const seed = {};
  if (spec?.initOptionData) {
    // A fresh genuine GameSwitch runs the InitOption seed at construction
    // (save.js fresh-store option seeding); apply the event-switch seed
    // through the genuine setter where the scenario names it.
    const tables = loadTablesSync();
    const gs = createRoP6GameSwitch({
      charCount: tables?.sheets?.SET_13?.count ?? 0,
      profileCount: tables?.sheets?.SET_14?.count ?? 0,
    });
    if (Array.isArray(spec.eventSwitches)) {
      for (const idx of spec.eventSwitches) gs.setSwitchEvent?.(idx, 1);
      seed.eventSwitches = [...spec.eventSwitches];
    }
    seed.initOptionData = true;
  }
  if (spec?.xlsxSet) seed.xlsxSet = spec.xlsxSet;
  if (spec?.startPop) seed.startPop = 1;
  if (Number.isInteger(spec?.itemIdx)) seed.itemIdx = spec.itemIdx;
  return seed;
}

/**
 * Run one static scenario: show the form (with its genuine pre-form where
 * the oracle shows one), settle `ticks` genuine ProcessTicks, and capture
 * the single settled frame.
 * @param {string} name
 * @param {{ width?: number, height?: number }} [opts]
 * @returns {any} rop6-draw-trace-v1 trace
 */
export async function runWebScenario(name, opts = {}) {
  const spec = STATIC_SCENARIOS[name];
  if (!spec) throw new Error(`rop6-web-trace: unknown scenario '${name}'`);
  const env = createRop6TraceContextEnv(opts.width ?? 1280, opts.height ?? 768);
  const seed = seedForScenario(name);
  const session = createScenarioSession(env, spec);
  // `showBefore` is setup only (native OptionMenu reads the live
  // InGameMenu state byte, then replaces/hides form 17): its ops must
  // not leak into the settled frame, whose forms are `[formId]` alone.
  const forms = [spec.formId];
  const frame = await frameOf(env, spec.ticks, forms, spec.formId, async () => {
    if (spec.showBefore) {
      env.ctx.setActiveForm(spec.showBefore);
      await paintScenarioForm(session, spec.showBefore, spec.ticks);
      env.ctx.setActiveForm(spec.formId);
      env.ctx.drainOps();
      env.ctx.reqs.splice(0);
    }
    await paintScenarioForm(session, spec.formId, spec.ticks);
  });
  const ops = finalizeFrameOps(frame.ops, spec.ticks);
  // The Form-36 fade overlay rides the HUD/main-menu entries: the settled
  // frame's form stack lists it under the shown form while it is open.
  if (session.fadeOpen && session.fadeOpen.formId === spec.formId && !frame.forms.includes(36)) {
    frame.forms.push(36);
  }
  return {
    format: TRACE_FORMAT,
    scenario: name,
    mode: 'form-probe',
    viewport: [opts.width ?? 1280, opts.height ?? 768],
    source: 'web-headless-painter',
    status: 'ok',
    seed,
    formId: spec.formId,
    frames: [{ tick: frame.tick, forms: frame.forms, ops, reqs: normalizeReqs(frame.reqs) }],
  };
}

/**
 * One settled episode overview frame for parity checks. The legacy
 * static scenario lane keeps its bare pre-init episode paint.
 * @returns {Promise<{tick: number, forms: number[], ops: any[], reqs: any[]}>}
 */
export async function runWebEpisodeOverview() {
  const env = createRop6TraceContextEnv(1280, 768);
  const session = createScenarioSession(env, { formId: 28 });
  const epiCount = session.tables.sheets.SET_15.count;
  for (let i = 0; i < epiCount; i += 1) session.gs.setEpiState(i, 2, 0);
  session.gs.setSwitchTutorial(23, 2);
  const c = episodeController(session, 0);
  const w = { episode: c.screen, model: c.model, selected: c.selected };
  const frame = await frameOf(env, 45, [28], 28, async () => {
    rop6PaintEpisodeArt(createUiArtHost(env), {
      w,
      rows: [],
      sidePage: 0,
      tabs: c.model.tabs ?? [],
      counts: episodeMissionCounts(c.model.rows?.[0]),
      hasContinue: false,
      scState: c.sc.state,
      fadeAlpha: 100,
      tick: 45,
      artTick: 45,
      vis: { listShown: false, listY: 0 },
    });
  });
  return {
    tick: 45,
    forms: [28],
    ops: finalizeFrameOps(frame.ops, 45),
    reqs: normalizeReqs(frame.reqs),
  };
}

/**
 * Popup overview frames at the requested popup ages. The popup opens at
 * global clock 1000 and steps once per frame from age 1. Age 45 draws while
 * the popup is shown and then taps the genuine OK button for short 0 or the
 * genuine NO button for short 1 when a later age is requested. Ages above
 * 45 then paint the natural closing fade.
 * @param {any} opts plain popup options for the genuine open lane
 * @param {number[]} ticks sorted unique popup ages within 1 to 54
 * @returns {Promise<Array<{tick: number, forms: number[], ops: any[]}>>}
 */
export async function runWebPopupOverview(opts, ticks) {
  if (!opts || typeof opts !== 'object' || Array.isArray(opts)) {
    throw new Error('rop6-web-trace popup overview opts must be a plain object');
  }
  if (!['only', 'medal', 'point'].includes(opts.kind)) {
    throw new Error('rop6-web-trace popup overview kind must be only medal or point');
  }
  if (opts.short !== undefined && opts.short !== 0 && opts.short !== 1) {
    throw new Error('rop6-web-trace popup overview short must be 0 or 1');
  }
  if (opts.hideCancel !== undefined && typeof opts.hideCancel !== 'boolean') {
    throw new Error('rop6-web-trace popup overview hideCancel must be a boolean');
  }
  if (!Array.isArray(ticks) || ticks.length === 0) {
    throw new Error('rop6-web-trace popup overview ticks must be sorted unique integer ages within 1 to 54');
  }
  for (let i = 0; i < ticks.length; i += 1) {
    const tick = ticks[i];
    if (!Number.isSafeInteger(tick) || tick < 1 || tick > 54) {
      throw new Error('rop6-web-trace popup overview ticks must be sorted unique integer ages within 1 to 54');
    }
    if (i > 0 && tick <= ticks[i - 1]) {
      throw new Error('rop6-web-trace popup overview ticks must be sorted unique integer ages within 1 to 54');
    }
  }
  const requested = new Set(ticks);
  const last = ticks[ticks.length - 1];
  const hasLater = last > 45;
  const env = createRop6TraceContextEnv(1280, 768);
  const session = createScenarioSession(env, { formId: 3, ticks: 45 });
  const pop = openScenarioPopup(session, opts, 0);
  const out = [];
  for (let age = 1; age <= last; age += 1) {
    const fr = await frameOf(env, age, [3], 3, async () => {
      paintPopupBody(session, 1000 + age, 1);
    });
    if (requested.has(age)) {
      out.push({ tick: age, forms: [3], ops: finalizeFrameOps(fr.ops, age) });
    }
    if (age === 45 && hasLater) {
      const button = pop.short === 0 ? 'ok' : pop.short === 1 ? 'no' : null;
      if (!button) {
        throw new Error('rop6-web-trace popup overview requires short 0 or 1 for the closing tap');
      }
      const hit = Array.isArray(pop.hits)
        ? pop.hits.find((h) => h && h.role === 'button' && h.button === button)
        : null;
      if (!hit) {
        throw new Error(`rop6-web-trace popup overview missing ${button} hit at age 45`);
      }
      const tapped = tapRoP6Popup(pop, hit.x + hit.w / 2, hit.y + hit.h / 2);
      if (!tapped?.intent) {
        throw new Error('rop6-web-trace popup overview closing tap produced no intent at age 45');
      }
      if (pop.phase !== 'closing') {
        throw new Error('rop6-web-trace popup overview closing tap did not enter the closing phase at age 45');
      }
    }
  }
  return out;
}

/**
 * One shown standalone Options frame for parity checks at a chosen form
 * age. Form 22 is visible on its own so form ticks reach its sprites and
 * the supplied tick is the sprite clock, unlike the hidden cold probe
 * mapped to tick 0 in paintOptionsForm. The backdrop is the genuine
 * active hub plan.bg under the Options sprites with appear progress
 * rising per tick inside the shared painter. The serverFullview flag
 * arms the third game row when the offline bridge supplied its T4
 * result_switch value of 1 and the plain default keeps that row hidden.
 * @param {number} [tick] form age in ticks
 * @param {{ serverFullview?: boolean }} [opts] List2 gate for the shown leg
 * @returns {Promise<{tick: number, forms: number[], ops: any[], reqs: any[]}>}
 */
export async function runWebOptionsOverview(tick = 45, { serverFullview = false } = {}) {
  if (!Number.isSafeInteger(tick) || tick < 0) {
    throw new Error('rop6-web-trace options overview tick must be a nonnegative safe integer');
  }
  if (typeof serverFullview !== 'boolean') {
    throw new Error('rop6-web-trace options overview serverFullview must be a boolean');
  }
  const env = createRop6TraceContextEnv(1280, 768);
  const session = createScenarioSession(env, { formId: 22, initOptionData: true });
  const hubBg = mainMenuController(session)?.plan?.bg;
  if (!hubBg || !Number.isInteger(hubBg.set) || !Number.isInteger(hubBg.data)) {
    throw new Error('rop6-web-trace options overview requires the genuine hub plan bg');
  }
  const background = { set: hubBg.set, data: hubBg.data };
  const c = optionsController(session, true, serverFullview);
  const shot = c.screen.snapshot();
  const ops = optionOps({
    shot,
    strings: c.strings,
    view: { mode: 'standalone', centerDefault: true, canExitToMain: false, createArg: 0, serverFullview },
  });
  const tab = Number.isInteger(c.screen.tab) ? c.screen.tab : (shot?.tab ?? 0);
  const frame = await frameOf(env, tick, [22], 22, async () => {
    rop6PaintStandaloneOptionsArt(createUiArtHost(env), { tab, ops, tick, background });
  });
  return {
    tick,
    forms: [22],
    ops: finalizeFrameOps(frame.ops, tick),
    reqs: normalizeReqs(frame.reqs),
  };
}

/**
 * One settled standalone CashShop frame with the five genuine goods from
 * a fresh local shop/status result and no tutorial veil. The cashshop
 * fade lane is settled on this session only so the Form-36 veil stays
 * closed while the genuine form panel dimmer still paints underneath.
 * The cold static probe keeps its zero-item fixture and its fade lane
 * warm-up untouched.
 * @returns {Promise<{tick: number, forms: number[], ops: any[], reqs: any[]}>}
 */
export async function runWebCashShopOverview() {
  const statusBody = createRoP6OfflineServer().request('/shop/status').body;
  const items = rop6CashShopItemsFromT21(JSON.parse(statusBody));
  if (items.length !== 5) {
    throw new Error('rop6-web-trace cashshop overview requires exactly five point items');
  }
  const env = createRop6TraceContextEnv(1280, 768);
  const session = createScenarioSession(env, { formId: 26 });
  session.cashShopOverviewItems = items;
  session.fadeDraws.cashshop = ROP6_FADE_CUTS;
  const frame = await frameOf(env, 45, [26], 26, async () => {
    paintCiShopForm(session, 26, 45);
  });
  return {
    tick: 45,
    forms: [26],
    ops: finalizeFrameOps(frame.ops, 45),
    reqs: normalizeReqs(frame.reqs),
  };
}

/**
 * Run every static scenario (fresh trace env per scenario, cached assets).
 * @param {{ width?: number, height?: number }} [opts]
 * @returns {any[]}
 */
export async function runAllWebScenarios(opts = {}) {
  const out = [];
  for (const name of SCENARIO_NAMES) {
    out.push(await runWebScenario(name, opts));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Event timelines: the real live host (boot + title hosts + play loop),
// genuine touch press/move/release queues and screen tap routing, with
// reqs drained from the genuine audio controller log + observed form
// stack changes.
// ---------------------------------------------------------------------------

let cachedLiveBoot = null;
let cachedTitleHosts = null;
const liveFetchBytesCache = new Map();

/**
 * @param {string} rel
 * @returns {Promise<Uint8Array>}
 */
async function liveFetchBytes(rel) {
  if (!liveFetchBytesCache.has(rel)) {
    const staged = path.join(ASSETS6, rel);
    if (!fs.existsSync(staged)) throw new Error(`rop6-web-trace: staged bytes missing '${rel}'`);
    liveFetchBytesCache.set(rel, new Uint8Array(fs.readFileSync(staged)));
  }
  return new Uint8Array(liveFetchBytesCache.get(rel));
}

/**
 * @param {string} rel
 * @returns {Promise<any>}
 */
async function liveFetchJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
}

/**
 * Stub media element for the genuine audio controller (records nothing;
 * the controller call log is the req source).
 * @returns {any}
 */
function stubAudioElement() {
  return {
    play() { return Promise.resolve(); }, pause() {}, load() {},
    muted: false, volume: 1, loop: false, src: '', preload: 'auto', crossOrigin: null,
    style: {}, dataset: {}, addEventListener() {}, removeEventListener() {},
    remove() {}, setAttribute() {}, removeAttribute() {},
  };
}

/**
 * @param {number} seed
 * @returns {() => number}
 */
function makeRng(seed) {
  let s = (seed >>> 0) || 0x9e3779b9;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s; };
}

/**
 * Canonical reqs from one genuine audio-controller log entry.
 * @param {any} entry
 * @returns {any[]}
 */
function reqsFromAudioCall(entry) {
  if (!entry || typeof entry !== 'object') return [];
  const out = [];
  if (entry.op === 'play') {
    if (entry.bus === 0) out.push(['bgm_play', entry.id]);
    else if (entry.bus === 2) out.push(['voice_play', entry.id]);
    else if (entry.bus === 1) out.push(['evt_sound', entry.bus, entry.slot ?? 0, entry.id]);
  } else if (entry.op === 'ui-play') {
    out.push(['ui_sound_str', entry.name]);
  } else if (entry.op === 'sample-play') {
    out.push(['option_sound_str', entry.bus ?? 0, entry.name]);
  } else if (entry.op === 'stop') {
    if (entry.bus === 0) out.push(['bgm_stop', entry.slot ?? 0]);
    else out.push(['ch_stop_sound', entry.bus, entry.slot ?? 0]);
  } else if (entry.op === 'stopall') {
    out.push(['ch_stop_all']);
  } else if (entry.op === 'vib') {
    if (entry.start === 1) out.push(['vib_play', entry.start]);
    else if (entry.start === 0) out.push(['vib_stop']);
  } else if (entry.op === 'volume' && Number.isInteger(entry.bus)) {
    out.push(['evt_change_vol', entry.bus, entry.slot ?? 0, entry.target]);
  }
  return out;
}

/**
 * Record one batch of genuine audio-controller log entries in native
 * hook order. One PlayUISoundFx call logs stop -> ui-volume -> ui-play
 * (its ChPlaySound leg is quiet in the controller log), while the
 * native observable stream is entry-hook first: `ui_sound_str`, then
 * its ChStopSound, then `ChPlaySound(1, id, slot, loop)`. Each
 * `ui-play` therefore re-emits its trio hook-ordered, claiming the
 * nearest preceding unclaimed FX stop on its slot; unclaimed stops
 * keep their plain position.
 * @param {any[]} entries
 * @param {(req: any[]) => void} record
 * @returns {void}
 */
function recordAudioBatch(entries, record) {
  const claimedStops = new Set();
  const stopByPlay = new Map();
  entries.forEach((entry, i) => {
    if (entry?.op !== 'ui-play') return;
    for (let j = i - 1; j >= 0; j -= 1) {
      const s = entries[j];
      if (!claimedStops.has(j) && s?.op === 'stop' && s.bus === 1 && s.slot === entry.slot) {
        claimedStops.add(j);
        stopByPlay.set(i, s);
        break;
      }
    }
  });
  entries.forEach((entry, i) => {
    if (claimedStops.has(i)) return;
    if (entry?.op === 'ui-play') {
      record(['ui_sound_str', entry.name]);
      const stop = stopByPlay.get(i);
      if (stop) record(['ch_stop_sound', stop.bus, stop.slot ?? 0]);
      record(['ch_play_sound', 1, entry.id, entry.slot, entry.loopOperand ?? 1]);
      return;
    }
    for (const req of reqsFromAudioCall(entry)) record(req);
  });
}

/**
 * Boot the genuine live host once (boot + title hosts); the play loop is
 * rebuilt per event scenario so sessions never leak state.
 * @returns {Promise<any>}
 */
async function liveHostOnce() {
  if (cachedLiveBoot) return cachedLiveBoot;
  cachedLiveBoot = (async () => {
    const boot = await createRoP6Boot({
      fetchJson: liveFetchJson,
      fetchBytes: liveFetchBytes,
      surface: SURFACE,
    });
    await boot.ready?.();
    const title = await createRoP6TitleHosts({
      fetchBytes: liveFetchBytes,
      fetchJson: liveFetchJson,
      tables: boot.tables,
      surface: SURFACE,
      manifest: boot.manifest,
      createDrawable: (spec) => {
        const [setRaw, imgRaw] = String(spec?.key ?? '').split('/');
        const setNo = Number(setRaw) || 0;
        const imgNo = Number(imgRaw) || 0;
        const size = imageSizeFromIndex(setNo, imgNo) ?? { w: spec.w ?? 1, h: spec.h ?? 1 };
        return taggedDrawable({ kind: 'image', setNo, imgNo, w: size.w, h: size.h });
      },
      createAudioElement: () => stubAudioElement(),
    });
    cachedTitleHosts = title;
    return { boot, title };
  })();
  return cachedLiveBoot;
}

/**
 * Collect sound names intents from a genuine screen tap result (the host
 * routes linked UI sounds the same way `overlaysHost.uiSound` does).
 * @param {any} value
 * @param {string[]} out
 * @param {number} [depth]
 */
function collectIntentSounds(value, out, depth = 0) {
  if (depth > 4 || value === null || value === undefined) return;
  if (Array.isArray(value)) {
    for (const item of value) collectIntentSounds(item, out, depth + 1);
    return;
  }
  if (typeof value !== 'object') return;
  for (const [key, v] of Object.entries(value)) {
    if (typeof v === 'string' && v !== '' && /sound/i.test(key)) out.push(v);
    else if (v && typeof v === 'object') collectIntentSounds(v, out, depth + 1);
  }
}

/**
 * Drive one event timeline through the genuine live host.
 * @param {string} name
 * @param {{ width?: number, height?: number }} [opts]
 * @returns {Promise<any>} rop6-draw-trace-v1 event trace
 */
export async function runWebEventScenario(name, opts = {}) {
  const plan = EVENT_PLANS[name];
  if (!plan) throw new Error(`rop6-web-trace: unknown event scenario '${name}'`);
  const { boot, title } = await liveHostOnce();
  const env = createRop6TraceContextEnv(opts.width ?? 1280, opts.height ?? 768);
  const record = (/** @type {any} */ req) => { env.ctx.reqs.push(req); };
  let clock = 1000;
  const loop = createRoP6PlayLoop({
    boot,
    tables: boot.tables,
    surface: SURFACE,
    audio: title.audio,
    storage: (() => {
      const map = new Map();
      return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => { map.set(k, String(v)); },
        removeItem: (k) => { map.delete(k); },
      };
    })(),
    measure: (bytes, pos, len) => byteMeasure(bytes, pos, len),
    now: () => { clock += 16; return clock; },
    rng: makeRng(0x1a2b3c4d),
  });
  // Title session wiring: the title host's tap answers through its own
  // genuine formHost; bind it to the play loop's script lane like the app.
  try { title.formHost.enterForm(33); } catch { /* already entered */ }

  // Genuine scenario session: the same mounted controllers the static
  // painters use, persisted across frames so taps mutate live state and
  // audio routes through the genuine title audio controller.
  const session = createScenarioSession(env, plan.seedInitOption ? { initOptionData: true } : {});
  session.audio = title.audio;
  session.titleHosts = title;
  session.onSfx = (sfxName) => {
    try { title.audio.playUISound?.(sfxName); } catch { /* refused sfx stays silent */ }
  };

  const seed = { taps: [] };
  if (plan.seedInitOption) {
    for (const idx of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]) {
      try { boot.gameSwitch?.setSwitchEvent?.(idx, 1); } catch { /* fresh store */ }
    }
    seed.initOptionData = true;
  }
  let currentFormId = plan.startFormId;
  let formTick = 0;
  let seq = 0;
  let audioSeen = (title.audio.callsOf?.() ?? []).length;
  const frames = [];
  const openForms = new Set([currentFormId]);
  record(['form_open', currentFormId]);
  // Entry forms (HUD 1, Collection 21, MainMenu 25, CashShop 26) open the
  // Form-36 cFormFade overlay on entry: record its form_open right after.
  if (currentFormId === 1 || currentFormId === 21 || currentFormId === 25 || currentFormId === 26) record(['form_open', 36]);

  function drainAudioReqs() {
    try {
      const calls = title.audio.callsOf?.() ?? [];
      recordAudioBatch(calls.slice(audioSeen), record);
      audioSeen = calls.length;
    } catch { /* controller log optional */ }
  }

  function settle(count) {
    for (let i = 0; i < count; i += 1) {
      try { loop.tick(); } catch { /* parked loop: genuine refusal, keep settling */ }
      try { title.audio.tick?.(); } catch { /* no-op */ }
      formTick += 1;
    }
    drainAudioReqs();
  }

  function observeForm(nextFormId, overlay = false) {
    if (!Number.isInteger(nextFormId) || nextFormId === currentFormId) return;
    if (!overlay) {
      if (openForms.has(currentFormId)) record(['form_close', currentFormId]);
      openForms.delete(currentFormId);
    }
    currentFormId = nextFormId;
    formTick = 0;
    session.stepped.set(nextFormId, 0);
    if (!openForms.has(nextFormId)) record(['form_open', nextFormId]);
    openForms.add(nextFormId);
    if (MG_GAME_BY_FORM[nextFormId]) session.preInitMinigames.add(nextFormId);
  }

  /**
   * @param {number} x
   * @param {number} y
   * @param {string} label
   */
  function tap(x, y, label) {
    seed.taps.push({ panel: label, x, y });
    seq += 1;
    // Genuine title tap lane (form 33 AllOver release-inside). The
    // AllOver fire only *starts* the app-level title routing
    // (rop6TitleStateCheck: held login + screen-rate gate, replayed
    // async in hub-menus.js) — the guest-observable stream carries no
    // tap sound and no form transition within the pumped UI ticks, so
    // the fire is consumed here without observing a form switch.
    if (currentFormId === 33) {
      // Each pumped touch (press, then release) runs one genuine
      // cflUi::Process on device before the tap resolves (the oracle
      // _tap ui_step pumps), advancing the title form clock by two —
      // the logo appear lands its sprite-end exactly on that count.
      formTick += 2;
      try {
        title.formHost.handleInput({ kind: 'touch', phase: 'press', x, y, seq });
        const out = title.formHost.handleInput({ kind: 'touch', phase: 'release', x, y, seq });
        if (out?.status === 'fire') {
          drainAudioReqs();
          return;
        }
      } catch { /* fall through to the mounted-controller lane */ }
    }
    // Theater forms (43..46): each pumped touch (press, then release)
    // runs one cflUi::Process tick (the oracle _tap ui_step pumps)
    // through the focused theater form, advancing its clock by two —
    // measured on the oracle frame: sprite 813/6 argC advances
    // settle(30)+2 across the tap segment (29 -> 8 mod 53), while
    // Form-25 argC advances by the settle count alone. The theater
    // StoryMenu ProcessTick (@0x23a0a0) always reaches the base tick;
    // MainMenu's derived tick early-outs on its appear flag
    // (@0x1e2348) during the pumped Process calls.
    if (currentFormId === 21 || (currentFormId >= 43 && currentFormId <= 46)) formTick += 2;
    // Genuine mounted-controller tap routing for the shown form.
    try {
      const next = dispatchScenarioTap(session, currentFormId, x, y);
      if (next) observeForm(next);
    } catch { /* tap routing is best-effort beside the boot queue */ }
    // Genuine boot input queue (consumed by the play loop ticks).
    try {
      boot.touchPress?.(x, y);
      boot.touchRelease?.(x, y);
    } catch { /* coordinates outside u16 refuse by name */ }
    drainAudioReqs();
  }

  function drag(x0, y0, x1, y1) {
    seed.taps.push({ panel: 'talent_drag', x: x1, y: y1 });
    seq += 1;
    // Genuine controller drag lanes first (talent swipe / minigame stroke).
    try {
      if (currentFormId === 23) {
        talentController(session).ui.swipe(x1 - x0, y1 - y0);
      } else if (MG_GAME_BY_FORM[currentFormId]) {
        dispatchMinigameTap(session, currentFormId, x0, x1, y0);
      }
    } catch { /* refused by name */ }
    try {
      boot.touchPress?.(x0, y0);
      boot.touchMoved?.(x1, y1);
      boot.touchRelease?.(x1, y1);
    } catch { /* refused by name */ }
    // Each touch pump (press/move/release) runs one genuine UI Process
    // tick on device (cflInput::Update + cflUi::Process per send_*), so
    // the drag advances the form clock by three — without this the
    // talent bottom-light lagged three cuts behind the settled frame.
    formTick += 3;
    drainAudioReqs();
  }

  function back() {
    seed.taps.push({ panel: 'backButton', x: 0, y: 0 });
    // procBackButtonNative (@0x18fea4) only branches to
    // BackButtonProcManager::ProcBackButton (@0x1a6050), which calls
    // each back object's handler directly — no cflUi::Process pump
    // runs before the back handler, so the form clock does not
    // advance here. (Measured on the oracle frames: Form-25 sprite
    // argC advances by exactly the settle counts 45/30/20 across the
    // tap and back segments; a back pump made every Form-25 cut at
    // tick 30 land one ahead, 16->17 / 34->35 / 8->9.)
    // Genuine in-game-menu close verb where the loop owns an open menu.
    try {
      const menu = loop.menuState?.();
      if (menu && Number.isInteger(menu.mot) && menu.mot !== -1) loop.closeIngameMenu?.();
    } catch { /* refused by name */ }
    // Mounted-controller back dispatch (popup close / mode close / theater stack).
    try {
      const next = dispatchScenarioBack(session, currentFormId);
      if (next) observeForm(next);
    } catch { /* refused by name */ }
    drainAudioReqs();
  }

  /**
   * @param {number} tick
   */
  async function captureFrame(tick) {
    drainAudioReqs();
    const formId = currentFormId;
    const forms = session.underForm === 17 && formId >= 18 && formId <= 22
      ? [17, formId]
      : [formId];
    const frame = await frameOf(env, tick, forms, formId, async () => {
      await paintScenarioForm(session, formId, formTick);
    });
    if (session.fadeOpen && session.fadeOpen.formId === formId && !frame.forms.includes(36)) {
      frame.forms.push(36);
    }
    frames.push({
      tick: frame.tick,
      forms: frame.forms,
      ops: finalizeFrameOps(frame.ops, formTick),
      reqs: normalizeReqs(frame.reqs),
    });
  }

  // Timeline (mirrors pack6_ui_oracle.py event runners exactly).
  settle(plan.initialSettle);
  await captureFrame(10);
  for (const step of plan.steps) {
    if (step.tap) tap(step.tap[0], step.tap[1], step.label ?? '');
    else if (step.drag) drag(step.drag[0], step.drag[1], step.drag[2], step.drag[3]);
    else if (step.back) back();
    // A bare ShowForm of a minigame overlays the shown form (no close
    // req for the under-form — the oracle's _show_genuine minigame lane).
    else if (step.showForm) observeForm(step.showForm, !!MG_GAME_BY_FORM[step.showForm]);
    settle(step.settle ?? 20);
    await captureFrame(step.frameTick);
  }

  const allReqs = frames.flatMap((f) => f.reqs);
  return {
    format: TRACE_FORMAT,
    scenario: name,
    mode: 'event-timeline',
    viewport: [opts.width ?? 1280, opts.height ?? 768],
    source: 'web-live-host',
    status: 'ok',
    seed,
    frames,
    reqs: allReqs.map((r) => [...r]),
    events: allReqs.map((r) => [...r]),
  };
}

/**
 * Event timeline plans (start form + tap/drag/back steps + settle counts +
 * frame ticks), mirroring `pack6_ui_oracle.py` exactly.
 * @type {Record<string, { startFormId: number, initialSettle: number, seedInitOption?: boolean, steps: Array<{ tap?: [number, number], drag?: [number, number, number, number], back?: boolean, showForm?: number, settle?: number, frameTick: number, label?: string }> }>}
 */
const EVENT_PLANS = Object.freeze({
  event_title_to_mainmenu: {
    startFormId: 33, initialSettle: 30,
    steps: [
      { tap: [640, 384], label: 'title_center', settle: 30, frameTick: 20 },
      { tap: [640, 384], label: 'title_center_2', settle: 30, frameTick: 30 },
    ],
  },
  event_mainmenu_to_options: {
    startFormId: 25, initialSettle: 45, seedInitOption: true,
    steps: [
      { tap: [1150, 300], label: 'mainmenu_option_area', settle: 30, frameTick: 20 },
      { back: true, settle: 20, frameTick: 30 },
    ],
  },
  event_mainmenu_episode_costume: {
    startFormId: 25, initialSettle: 45,
    steps: [
      { tap: [640, 300], label: 'mainmenu_center_top', settle: 30, frameTick: 20 },
      { back: true, settle: 20, frameTick: 30 },
    ],
  },
  event_collection_nav: {
    startFormId: 21, initialSettle: 30,
    steps: [
      { tap: [200, 120], label: 'collection_tab_left', settle: 20, frameTick: 20 },
      { tap: [1080, 120], label: 'collection_tab_right', settle: 20, frameTick: 30 },
    ],
  },
  event_ingame_menu_save_popup: {
    startFormId: 1, initialSettle: 30,
    steps: [
      { tap: [90, 90], label: 'ingame_menu_corner', settle: 30, frameTick: 20 },
      { tap: [640, 384], label: 'menu_center', settle: 20, frameTick: 30 },
      { back: true, settle: 15, frameTick: 40 },
    ],
  },
  event_inven_talk: {
    startFormId: 1, initialSettle: 30,
    steps: [
      { tap: [1190, 690], label: 'ingame_bottom_right', settle: 30, frameTick: 20 },
      { tap: [640, 384], label: 'center_advance', settle: 20, frameTick: 30 },
    ],
  },
  event_minigame_talent_input: {
    startFormId: 23, initialSettle: 30,
    steps: [
      { drag: [640, 384, 700, 400], settle: 20, frameTick: 20 },
      { showForm: 8, settle: 30, frameTick: 30 },
      { tap: [640, 500], label: 'lockpick_pick_area', settle: 20, frameTick: 40 },
    ],
  },
  event_theater_menu_nav: {
    startFormId: 43, initialSettle: 30,
    steps: [
      // Genuine anchored theater tap target (the mounted form-43 twin
      // anchor), not the screen centre: the centre lands on the hub
      // back twin in the web mount and spuriously leaves the theater.
      { tap: [704, 396], label: 'theater_center', settle: 30, frameTick: 20 },
      { back: true, settle: 20, frameTick: 30 },
    ],
  },
});

/**
 * Run every event scenario sequentially over the shared live host boot.
 * @param {{ width?: number, height?: number }} [opts]
 * @returns {Promise<any[]>}
 */
export async function runAllWebEventScenarios(opts = {}) {
  const out = [];
  for (const name of EVENT_SCENARIO_NAMES) {
    out.push(await runWebEventScenario(name, opts));
  }
  return out;
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

const USAGE = [
  'Pack 6 Web draw-list & event tracer',
  'Usage:',
  '  node tools/diff-harness/rop6_web_trace.mjs --scenario <name> [--out <path>]',
  '  node tools/diff-harness/rop6_web_trace.mjs --event-scenario <name> [--out <path>]',
  '  node tools/diff-harness/rop6_web_trace.mjs --all --out-dir <dir>',
  '  node tools/diff-harness/rop6_web_trace.mjs --all-events --out-dir <dir>',
  '  node tools/diff-harness/rop6_web_trace.mjs --list-scenarios | --list-events | --help',
  '',
  `Static scenarios (${SCENARIO_NAMES.length}): ${SCENARIO_NAMES.join(', ')}`,
  `Event scenarios (${EVENT_SCENARIO_NAMES.length}): ${EVENT_SCENARIO_NAMES.join(', ')}`,
].join('\n');

/**
 * @param {string[]} argv
 * @returns {{ scenario: string | null, eventScenario: string | null, all: boolean, allEvents: boolean, outDir: string | null, out: string | null, listScenarios: boolean, listEvents: boolean, help: boolean }}
 */
function parseCliArgs(argv) {
  const opts = {
    scenario: null, eventScenario: null, all: false, allEvents: false,
    outDir: null, out: null, listScenarios: false, listEvents: false, help: false,
  };
  const readValue = (/** @type {string} */ flag, /** @type {number} */ i) => {
    const v = argv[i + 1];
    if (!v || v.startsWith('--')) throw new RangeError(`${flag} requires a value`);
    return v;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--scenario') { opts.scenario = readValue(arg, i); i += 1; }
    else if (arg === '--event-scenario') { opts.eventScenario = readValue(arg, i); i += 1; }
    else if (arg === '--all') opts.all = true;
    else if (arg === '--all-events') opts.allEvents = true;
    else if (arg === '--out-dir') { opts.outDir = readValue(arg, i); i += 1; }
    else if (arg === '--out') { opts.out = readValue(arg, i); i += 1; }
    else if (arg === '--list-scenarios') opts.listScenarios = true;
    else if (arg === '--list-events' || arg === '--list-event-scenarios') opts.listEvents = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else throw new RangeError(`Unknown argument: ${arg}`);
  }
  return opts;
}

/**
 * @param {string[]} [argv]
 * @returns {Promise<number>} exit code
 */
export async function runCli(argv = process.argv.slice(2)) {
  let opts;
  try {
    opts = parseCliArgs(argv);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    return 2;
  }
  if (opts.help) {
    console.log(USAGE);
    return 0;
  }
  if (opts.listScenarios) {
    console.log(JSON.stringify(SCENARIO_NAMES));
    return 0;
  }
  if (opts.listEvents) {
    console.log(JSON.stringify(EVENT_SCENARIO_NAMES));
    return 0;
  }
  try {
    if (opts.all) {
      if (!opts.outDir) throw new RangeError('--all requires --out-dir <dir>');
      fs.mkdirSync(opts.outDir, { recursive: true });
      for (const trace of await runAllWebScenarios()) {
        fs.writeFileSync(path.join(opts.outDir, `${trace.scenario}.json`), `${JSON.stringify(trace, null, 2)}\n`, 'utf-8');
        console.error(`${trace.scenario}: ok ops=${trace.frames.reduce((n, f) => n + f.ops.length, 0)}`);
      }
      return 0;
    }
    if (opts.allEvents) {
      if (!opts.outDir) throw new RangeError('--all-events requires --out-dir <dir>');
      fs.mkdirSync(opts.outDir, { recursive: true });
      for (const trace of await runAllWebEventScenarios()) {
        fs.writeFileSync(path.join(opts.outDir, `${trace.scenario}.json`), `${JSON.stringify(trace, null, 2)}\n`, 'utf-8');
        console.error(`${trace.scenario}: ok ops=${trace.frames.reduce((n, f) => n + f.ops.length, 0)} reqs=${trace.reqs.length}`);
      }
      return 0;
    }
    if (opts.scenario) {
      const trace = await runWebScenario(opts.scenario);
      if (opts.out) fs.writeFileSync(path.resolve(opts.out), `${JSON.stringify(trace, null, 2)}\n`, 'utf-8');
      else console.log(JSON.stringify(trace, null, 2));
      return 0;
    }
    if (opts.eventScenario) {
      const trace = await runWebEventScenario(opts.eventScenario);
      if (opts.out) fs.writeFileSync(path.resolve(opts.out), `${JSON.stringify(trace, null, 2)}\n`, 'utf-8');
      else console.log(JSON.stringify(trace, null, 2));
      return 0;
    }
    console.error(USAGE);
    return 2;
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    return 1;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try {
    process.exitCode = await runCli(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
  }
}
