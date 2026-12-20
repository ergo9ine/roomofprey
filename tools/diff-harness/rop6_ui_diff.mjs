#!/usr/bin/env node
// @ts-check
/**
 * Pack 6 differential draw-list comparator + auto-clusterer.
 *
 * Consumes `rop6-draw-trace-v1` traces from the native oracle
 * (`pack6_ui_oracle.py`) and the web headless tracer (`rop6_web_trace.mjs`),
 * aligns frames by tick (a single settled frame on both sides is paired
 * positionally, ignoring tick numbers), compares draw ops in strict
 * Z-order with semantic matching (blend-mode normalization, native
 * `number` ops expanded to web digit `image` ops, observable-req-only
 * req comparison), and clusters every diagnostic by owning Pack 6 web
 * module so failures can be handed straight to parallel remediation
 * waves.
 *
 * Usage:
 *   node tools/diff-harness/rop6_ui_diff.mjs --canary
 *   node tools/diff-harness/rop6_ui_diff.mjs --all [--out <report.json>] [--strict]
 *       [--native-dir <dir>] [--web-dir <dir>] [--coord-tol 0] [--alpha-tol 0]
 *       [--require-events] [--reject-missed-inputs]
 *   node tools/diff-harness/rop6_ui_diff.mjs --all-events [--out <report.json>] [--strict]
 *       [--native-dir <dir>] [--web-dir <dir>] [--coord-tol 0] [--alpha-tol 0]
 *   node tools/diff-harness/rop6_ui_diff.mjs --scenario <name> [--out <report.json>] [--strict]
 *       [--require-events] [--reject-missed-inputs]
 *
 * When `--native-dir` / `--web-dir` are omitted the sibling generators are
 * invoked (`pack6_ui_oracle.py` via `scripts/run-python.mjs`,
 * `rop6_web_trace.mjs` directly).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TRACE_FORMAT = 'rop6-draw-trace-v1';
export const REPORT_FORMAT = 'rop6-ui-diff-report-v1';

export const CANONICAL_SCENARIOS = Object.freeze([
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

/**
 * Multi-tick event-timeline scenarios (`--all-events` / `--scenario <name>`),
 * exactly the 8 timelines shared by `pack6_ui_oracle.py` and
 * `rop6_web_trace.mjs`. Compared with `requireEvents: true` under
 * `--all-events` (>= 2 frames and > 0 observable reqs on both sides);
 * tolerances, op comparison and req comparison are unchanged.
 */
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

const EVENT_SCENARIO_SET = new Set(EVENT_SCENARIO_NAMES);

/** Whether a scenario name is one of the 8 event-timeline scenarios. */
export function isEventScenario(scenario) {
  return typeof scenario === 'string' && EVENT_SCENARIO_SET.has(scenario);
}

const R_TITLE = 'src/packs/rop6/render/cover.js';
const R_MAIN = 'src/packs/rop6/render/main-menu-painter.js';
const R_SCREENS = 'src/packs/rop6/ui/screens.js';
const R_OPTIONS = 'src/packs/rop6/render/options-paint.js';
const R_POPUP = 'src/packs/rop6/render/popup-paint.js';
const R_COLLECTION = 'src/packs/rop6/render/collection-paint.js';
const R_COSTUME = 'src/packs/rop6/render/costume-paint.js';
const R_THEATER = 'src/packs/rop6/render/theater-paint.js';
const R_SCENE = 'src/packs/rop6/render/scene.js';
const R_DIALOGUE = 'src/packs/rop6/ui/dialogue.js';
const R_MINIGAME = 'src/packs/rop6/core/minigames/';

/** Scenario -> owning Pack 6 web module(s) (remediation-wave ownership). */
export const SCENARIO_MODULES = Object.freeze({
  title_idle: Object.freeze([R_TITLE]),
  screenrate_default: Object.freeze(['src/packs/rop6/render/screen-rate-painter.js']),
  mainmenu_rest: Object.freeze([R_MAIN, 'src/packs/rop6/ui/main-menu.js']),
  episode_menu_default: Object.freeze([R_MAIN, R_SCREENS]),
  costume_character_default: Object.freeze([R_COSTUME, 'src/packs/rop6/ui/costume.js']),
  collection_main: Object.freeze([R_COLLECTION]),
  shop_default: Object.freeze(['src/packs/rop6/render/shop-paint.js']),
  cashshop_default: Object.freeze(['src/packs/rop6/render/cash-shop-painter.js']),
  postbox_default: Object.freeze(['src/packs/rop6/render/post-box-painter.js']),
  options_default: Object.freeze([R_OPTIONS]),
  summary_default: Object.freeze(['src/packs/rop6/render/summary-paint.js']),
  mission_default: Object.freeze(['src/packs/rop6/render/mission-paint.js']),
  commonpop_default: Object.freeze([R_POPUP]),
  ingame_hud: Object.freeze([R_SCENE, 'src/packs/rop6/ui/hud.js', R_DIALOGUE]),
  inven_default: Object.freeze(['src/packs/rop6/render/inventory-painter.js']),
  talk_default: Object.freeze([R_DIALOGUE, 'src/packs/rop6/render/talk-extras-painter.js']),
  talknarr_default: Object.freeze([R_DIALOGUE, 'src/packs/rop6/render/talk-extras-painter.js']),
  sel2_default: Object.freeze([R_DIALOGUE]),
  sel3_default: Object.freeze([R_DIALOGUE]),
  backlog_default: Object.freeze(['src/packs/rop6/render/backlog-paint.js']),
  mapmission_default: Object.freeze(['src/packs/rop6/render/field.js']),
  itempop_default: Object.freeze([R_POPUP]),
  talent_default: Object.freeze(['src/packs/rop6/ui/talent-screen.js']),
  minigame_lockpick: Object.freeze([R_MINIGAME]),
  minigame_jigsaw: Object.freeze([R_MINIGAME]),
  minigame_scratch: Object.freeze([R_MINIGAME]),
  minigame_keypad: Object.freeze([R_MINIGAME]),
  minigame_rollnumber: Object.freeze([R_MINIGAME]),
  minigame_diallock: Object.freeze([R_MINIGAME]),
  minigame_passdecode: Object.freeze([R_MINIGAME]),
  theater_story_default: Object.freeze([R_THEATER, 'src/packs/rop6/ui/theater-screens.js']),
  theater_scene_default: Object.freeze([R_THEATER, 'src/packs/rop6/ui/theater-screens.js']),
  theater_storage_default: Object.freeze([R_THEATER, 'src/packs/rop6/ui/theater-screens.js']),
  theater_board_default: Object.freeze([R_THEATER, 'src/packs/rop6/ui/theater-screens.js']),
  event_title_to_mainmenu: Object.freeze([R_TITLE, R_MAIN]),
  event_mainmenu_to_options: Object.freeze([R_MAIN, R_OPTIONS]),
  event_mainmenu_episode_costume: Object.freeze([R_MAIN, R_SCREENS, R_COSTUME]),
  event_collection_nav: Object.freeze([R_COLLECTION]),
  event_ingame_menu_save_popup: Object.freeze([R_SCENE, R_POPUP, 'src/packs/rop6/ui/save-load.js']),
  event_inven_talk: Object.freeze(['src/packs/rop6/render/inventory-painter.js', R_DIALOGUE]),
  event_minigame_talent_input: Object.freeze(['src/packs/rop6/ui/talent-screen.js', R_MINIGAME]),
  event_theater_menu_nav: Object.freeze([R_THEATER, 'src/packs/rop6/ui/theater-screens.js']),
});

/** FormId -> owning module(s), for the form ids named by canonical scenarios. */
export const FORM_ID_MODULES = Object.freeze({
  20: Object.freeze([R_COSTUME]),
  21: Object.freeze([R_COLLECTION]),
  22: Object.freeze([R_OPTIONS]),
  25: Object.freeze([R_MAIN]),
  43: Object.freeze([R_THEATER]),
  44: Object.freeze([R_THEATER]),
  45: Object.freeze([R_THEATER]),
  46: Object.freeze([R_THEATER]),
});

/**
 * Owning web module(s) for a scenario name (exact table first, then the
 * documented family prefixes).
 * @param {string} scenario
 * @returns {string[]}
 */
export function modulesForScenario(scenario) {
  if (typeof scenario !== 'string') return [];
  const exact = SCENARIO_MODULES[scenario];
  if (exact) return [...exact];
  if (scenario.startsWith('collection_')) return [R_COLLECTION];
  if (scenario.startsWith('theater_')) return [R_THEATER];
  if (scenario.startsWith('minigame_')) return [R_MINIGAME];
  if (scenario.startsWith('ingame_')) return [R_SCENE];
  return [];
}

/**
 * Owning web module(s) for a form id (empty when the form is not named by a
 * canonical scenario — callers then fall back to the scenario modules).
 * @param {number | null | undefined} formId
 * @returns {string[]}
 */
export function modulesForFormId(formId) {
  if (formId === null || formId === undefined) return [];
  const hit = FORM_ID_MODULES[formId];
  return hit ? [...hit] : [];
}

// ---------------------------------------------------------------------------
// op field model
// ---------------------------------------------------------------------------

const COORD_FIELDS = new Set(['x', 'y', 'w', 'h']);

/**
 * Per-kind compared fields, per the `rop6-draw-trace-v1` contract.
 * `blend` is compared after normalization (see normalizeBlend) wherever a
 * tracer emits it; a missing blend is the default `source-over`. `number`
 * is the native DrawImageNumber summary op (expanded against web digit
 * images in compareOps, and compared field-by-field against a web
 * `number` op when both sides emit one).
 */
export const OP_FIELDS = Object.freeze({
  sprite: Object.freeze(['setNo', 'dataIdx', 'cutIdx', 'x', 'y', 'w', 'h', 'alpha', 'blend', 'flip', 'clip']),
  // Native DrawImg already resolved `align` into the top-left (x, y), so
  // image ops carry no comparable align. Text `align` is likewise NOT
  // compared raw: `paintRop5TextBlock` pre-computes the horizontal `x`
  // and calls `ctx.fillText` with `ctx.textAlign = 'left'`, so the web
  // Canvas2D align is always 'left' even for centred/right-aligned
  // native text. The native align bits are instead applied strictly
  // inside `textBoxMismatch` (anchor-point comparison).
  image: Object.freeze(['setNo', 'imgNo', 'x', 'y', 'w', 'h', 'srcRect', 'alpha', 'blend', 'flip', 'clip']),
  text: Object.freeze(['text', 'box', 'color', 'outlineColor', 'fontSlot', 'alpha', 'blend', 'clip']),
  rect: Object.freeze(['box', 'color', 'alpha', 'blend', 'clip']),
  number: Object.freeze(['setNo', 'baseImg', 'value', 'digits', 'align', 'leadingZero', 'box', 'clip']),
});

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function stableJson(value) {
  if (value === undefined) return 'null';
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stableJson(value[k])}`).join(',')}}`;
}

/**
 * Strip CFL inline colour tags from a text payload: `\x07` + one
 * selector char (colour change) and `\x0b` (reset). EFont interprets
 * them while drawing, so they never appear in the visible glyphs and
 * must not affect text identity/comparison.
 * @param {unknown} value
 * @returns {string}
 */
export function stripInlineColorTags(value) {
  if (typeof value !== 'string') return value == null ? '' : String(value);
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    if (ch === '\x07') { i += 1; continue; }
    if (ch === '\x0b') continue;
    out += ch;
  }
  return out;
}

/** Alias for stripInlineColorTags. */
export function normalizeInlineColorTags(value) {
  return stripInlineColorTags(value);
}

/**
 * One missed-input record derived from a plain-object entry.
 * @param {any} entry @param {string} scope @param {any} frameTick
 * @returns {{tick: any, x: any, y: any, hitTested: boolean, scope: string}}
 */
function missedEntryFromObject(entry, scope, frameTick) {
  return {
    tick: entry.tick ?? frameTick ?? null,
    x: entry.x ?? null,
    y: entry.y ?? null,
    hitTested: false,
    scope,
  };
}

/**
 * Emit `Math.trunc(count)` generic missed entries for a numeric
 * `missedInputs` / `missedTaps` count source.
 * @param {Array<{tick: any, x: any, y: any, hitTested: boolean, scope: string}>} out
 * @param {number} count @param {string} scope @param {any} frameTick
 */
function pushMissedCount(out, count, scope, frameTick) {
  const n = Math.trunc(count);
  for (let i = 0; i < n; i += 1) {
    out.push({ tick: frameTick ?? null, x: null, y: null, hitTested: false, scope });
  }
}

/**
 * Visit an `inputs` / `taps` array: any plain object with
 * `hitTested === false` or `missed === true` is missed.
 * @param {Array<{tick: any, x: any, y: any, hitTested: boolean, scope: string}>} out
 * @param {unknown} arr @param {string} scope @param {any} frameTick
 */
function visitInputEntries(out, arr, scope, frameTick) {
  if (!Array.isArray(arr)) return;
  for (const entry of arr) {
    if (!isPlainObject(entry)) continue;
    if (entry.hitTested === false || entry.missed === true) {
      out.push(missedEntryFromObject(entry, scope, frameTick));
    }
  }
}

/**
 * Visit a `missedInputs` / `missedTaps` source at any scope: an array
 * (every plain object with `hitTested !== true`, plus any non-null
 * non-object element as a generic entry) or a positive finite count.
 * @param {Array<{tick: any, x: any, y: any, hitTested: boolean, scope: string}>} out
 * @param {unknown} value @param {string} scope @param {any} frameTick
 */
function visitMissedEntries(out, value, scope, frameTick) {
  if (typeof value === 'number') {
    if (Number.isFinite(value) && value > 0) pushMissedCount(out, value, scope, frameTick);
    return;
  }
  if (!Array.isArray(value)) return;
  for (const entry of value) {
    if (isPlainObject(entry)) {
      if (entry.hitTested !== true) out.push(missedEntryFromObject(entry, scope, frameTick));
      continue;
    }
    if (entry !== null && typeof entry !== 'object') {
      out.push({ tick: frameTick ?? null, x: null, y: null, hitTested: false, scope });
    }
  }
}

/**
 * Collect every input entry that was never hit-tested from a trace:
 * missed entries in the top-level / `seed` / per-frame `inputs` and
 * `taps` arrays, plus every entry (or count) of any `missedInputs` /
 * `missedTaps` source (trace, `seed`, or per-frame).
 * @param {any} trace
 * @returns {Array<{tick: any, x: any, y: any, hitTested: boolean, scope: string}>}
 */
export function collectMissedInputs(trace) {
  /** @type {Array<{tick: any, x: any, y: any, hitTested: boolean, scope: string}>} */
  const out = [];
  visitInputEntries(out, trace?.inputs, 'trace', null);
  visitInputEntries(out, trace?.taps, 'trace', null);
  visitMissedEntries(out, trace?.missedInputs, 'trace', null);
  visitMissedEntries(out, trace?.missedTaps, 'trace', null);
  visitInputEntries(out, trace?.seed?.inputs, 'seed', null);
  visitInputEntries(out, trace?.seed?.taps, 'seed', null);
  visitMissedEntries(out, trace?.seed?.missedInputs, 'seed', null);
  visitMissedEntries(out, trace?.seed?.missedTaps, 'seed', null);
  const frames = Array.isArray(trace?.frames) ? trace.frames : [];
  for (const frame of frames) {
    const frameTick = frame?.tick ?? null;
    visitInputEntries(out, frame?.inputs, 'frame', frameTick);
    visitInputEntries(out, frame?.taps, 'frame', frameTick);
    visitMissedEntries(out, frame?.missedInputs, 'frame', frameTick);
    visitMissedEntries(out, frame?.missedTaps, 'frame', frameTick);
  }
  return out;
}

/** Strong identity key: two ops with the same key are the same draw. */
function strongIdentity(op) {
  if (!isPlainObject(op)) return `?${stableJson(op)}`;
  const parts = [op.kind ?? '?', op.formId ?? ''];
  if (op.kind === 'sprite') parts.push(op.setNo ?? '', op.dataIdx ?? '', op.cutIdx ?? '');
  else if (op.kind === 'number') parts.push(op.setNo ?? '', op.baseImg ?? '', op.value ?? '', op.digits ?? '');
  else if (op.kind === 'image') parts.push(op.setNo ?? '', op.imgNo ?? '');
  else if (op.kind === 'text') parts.push(stripInlineColorTags(op.text ?? ''), op.fontSlot ?? '');
  else if (op.kind === 'rect') parts.push(stableJson(op.box ?? null), op.color ?? '');
  return parts.join('|');
}

/**
 * Loose pairing predicate used by the insertion/deletion alignment pass.
 * A `number` op is loosely compatible with a digit `image` op (and vice
 * versa) so missing/extra lookahead can resync onto a number expansion
 * instead of cascading; the expansion matcher itself runs first whenever
 * the two sides are aligned.
 */
function looselyCompatible(a, b) {
  if (!isPlainObject(a) || !isPlainObject(b)) return false;
  if ((a.kind ?? null) !== (b.kind ?? null)) {
    return (a.kind === 'number' && b.kind === 'image')
      || (a.kind === 'image' && b.kind === 'number');
  }
  if ((a.formId ?? null) !== (b.formId ?? null)) return false;
  if (a.kind === 'sprite') return (a.setNo ?? null) === (b.setNo ?? null);
  if (a.kind === 'image') return (a.setNo ?? null) === (b.setNo ?? null) && (a.imgNo ?? null) === (b.imgNo ?? null);
  return true;
}

/** Known FX flag bits that select a blend mode (link-blend amplitudes). */
const BLEND_FLAG_BITS = Object.freeze([
  [0x400000, 'hard-light'],
  [0x20000, 'color-dodge'],
  [0x1000, 'screen'],
  [0x400, 'lighter'],
  [0x10, 'multiply'],
]);

const BLEND_ALIASES = Object.freeze({
  'source-over': 'source-over',
  'sourceover': 'source-over',
  'src-over': 'source-over',
  normal: 'source-over',
  none: 'source-over',
  multiply: 'multiply',
  lighter: 'lighter',
  add: 'lighter',
  addition: 'lighter',
  additive: 'lighter',
  screen: 'screen',
  overlay: 'overlay',
  'color-dodge': 'color-dodge',
  'color-burn': 'color-burn',
  'hard-light': 'hard-light',
  'vivid-light': 'vivid-light',
  'soft-light': 'soft-light',
  darken: 'darken',
  lighten: 'lighten',
  difference: 'difference',
  saturation: 'saturation',
  exclusion: 'exclusion',
  'linear-light': 'linear-light',
  'pin-light': 'pin-light',
  hue: 'hue',
  color: 'color',
  luminosity: 'luminosity',
});

/**
 * Normalize a blend value to a canonical composite name so the numeric FX
 * flag words emitted by the native oracle and the Canvas2D
 * `globalCompositeOperation` strings emitted by the web tracer compare
 * semantically: 0/256/512 -> `source-over`, 16/144 -> `multiply`,
 * `lighter` -> `lighter`. Missing blend is the default `source-over`.
 * Every Photoshop/Canvas2D composite name (`overlay`, `color-dodge`,
 * `color-burn`, `hard-light`, `difference`, `saturation`, ...) is preserved
 * verbatim and never collapses to `source-over`; the native `0x8000` bit is
 * only a Photoshop blend-container flag and carries no mode by itself.
 * Unknown numeric codes keep a stable `numeric:<n>` token (equal only to
 * themselves), so genuinely different modes are still flagged.
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeBlend(value) {
  if (value === null || value === undefined) return 'source-over';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return String(value);
    const int = Math.trunc(value);
    if (int === 0 || int === 512 || int === 256) return 'source-over';
    if (int === 16 || int === 144) return 'multiply';
    // 0x8000 is the Photoshop blend container bit, not a mode: strip it so
    // container+mode words still resolve to their mode below.
    const u = (int & ~0x8000) >>> 0;
    for (const [bit, mode] of BLEND_FLAG_BITS) {
      if ((u & bit) !== 0) return mode;
    }
    if (u === 0) return 'source-over';
    return `numeric:${int}`;
  }
  if (typeof value === 'string') {
    const s = value.trim().toLowerCase();
    if (s === '') return 'source-over';
    if (/^-?\d+(?:\.\d+)?$/.test(s)) return normalizeBlend(Number(s));
    const key = s.replace(/_/g, '-').replace(/\s+/g, '-');
    return BLEND_ALIASES[key] ?? BLEND_ALIASES[key.replace(/-/g, '')] ?? key;
  }
  if (isPlainObject(value)) {
    const candidate = value.mode ?? value.name ?? value.blend ?? value.value
      ?? value.globalCompositeOperation;
    if (candidate !== undefined) return normalizeBlend(candidate);
    return stableJson(value).toLowerCase();
  }
  return String(value).toLowerCase();
}

/** Alias for normalizeBlend (blend-mode wording). */
export function normalizeBlendMode(value) {
  return normalizeBlend(value);
}

function normalizeColor(v) {
  return typeof v === 'string' ? v.toLowerCase() : v;
}

/**
 * Font size in px carried by a text op: an explicit numeric `fontSize`
 * field wins, otherwise the `<n>px` token of the Canvas2D `font` string.
 * @param {any} op
 * @returns {number | null}
 */
function fontSizePxOf(op) {
  const explicit = op?.fontSize;
  if (typeof explicit === 'number' && Number.isFinite(explicit)) return explicit;
  if (typeof explicit === 'string' && explicit.trim() !== '' && Number.isFinite(Number(explicit))) {
    return Number(explicit);
  }
  const match = /(\d+(?:\.\d+)?)\s*px/.exec(String(op?.font ?? ''));
  return match ? Number(match[1]) : null;
}

/**
 * Normalize a text alignment to canonical horizontal alignment
 * ('left' | 'center' | 'right').
 *
 * Native EFont emits numeric CFL align bitmasks in `align`:
 *   18 (0x12) = HCENTRE|VCENTRE -> 'center'
 *   20 (0x14) = RIGHT|VCENTRE   -> 'right'
 *   16 (0x10) = LEFT|VCENTRE    -> 'left'
 *    6 (0x06) = RIGHT|TOP       -> 'right'
 *    9 (0x09) = LEFT|BASELINE   -> 'left'
 *   17 (0x11) = LEFT|VCENTRE    -> 'left'
 * Horizontal bits: 0x02 = HCENTRE, 0x04 = RIGHT (neither set = LEFT).
 * Canvas2D (web tracer) emits 'left'/'center'/'right' strings directly,
 * so both sides normalize to the same horizontal token and vertical
 * bits never cause false positives.
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeTextAlign(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const u = Math.trunc(value) >>> 0;
    if ((u & 0x04) !== 0) return 'right';
    if ((u & 0x02) !== 0) return 'center';
    return 'left';
  }
  if (typeof value === 'string') {
    const s = value.trim().toLowerCase();
    if (/^-?\d+(?:\.\d+)?$/.test(s)) return normalizeTextAlign(Number(s));
    if (s === 'center' || s === 'centre' || s === 'middle') return 'center';
    if (s === 'right' || s === 'end') return 'right';
    return 'left';
  }
  return 'left';
}

/**
 * Semantic text-box comparison.
 *
 * Native EFont boxes are anchor-relative: box[0] is the anchor X
 * passed by the caller (left edge for LEFT, centre X for HCENTRE
 * (0x02), right edge for RIGHT (0x04)) and box[2] is the text *area*
 * width. Web Canvas2D boxes are left-edge relative: box[0] is the
 * left edge of the measured text and box[2] is the measured text
 * width. Comparing box[0]/box[2] directly therefore false-flags
 * every centred/right-aligned label (e.g. title version al=18:
 * native box[0]=480 is the centre, web box[0]=480-textW/2 is the
 * left edge).
 *
 * Conversion (exact): native anchorX = box[0]. Web anchorX =
 * box[0] (left), box[0]+box[2]/2 (centre), box[0]+box[2] (right).
 * Vertically, native box[1] is the vertical CENTRE when the native
 * CFL align bitmask has VCENTRE (0x10) set, otherwise it is the TOP;
 * the web anchor is therefore top+h/2 (VCENTRE) or top. Compare the
 * two anchors (coordTol applied): any real anchor shift >= 2px still
 * mismatches. Width/height are not comparable across the two
 * conventions (area vs measured text) and are skipped.
 * @returns {string | null} mismatch path or null when equal
 */
function textAlignBits(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value) >>> 0;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Math.trunc(Number(value)) >>> 0;
  }
  return null;
}

/**
 * Canonical horizontal alignment of a native text op (CFL bitmask aware:
 * RIGHT 0x04 beats HCENTRE 0x02), shared by the single-line and
 * multiline box checks.
 * @param {any} nOp
 * @returns {'left' | 'center' | 'right'}
 */
function textHorizOf(nOp) {
  const bits = textAlignBits(nOp?.align);
  if (bits !== null) {
    if ((bits & 0x04) !== 0) return 'right';
    if ((bits & 0x02) !== 0) return 'center';
    return 'left';
  }
  return normalizeTextAlign(nOp?.align);
}

/**
 * Tolerance for a computed (centre/right/vcentre) anchor: strict mode
 * uses the exact CFL integer inverse (`>> 1`, matching `alignCflX` /
 * `alignCflY` and ARM32 `EFont::GetXByAlign` / `GetYByAlign`), so
 * strict mode stays exact at `tol` (`0px` by default — zero slack);
 * non-strict keeps `Math.max(tol, nonStrictSlack)`. LEFT/TOP anchors
 * always stay exact at `tol`.
 * @param {number} tol @param {boolean} strict @param {number} nonStrictSlack
 * @returns {number}
 */
function computedAnchorTol(tol, strict, nonStrictSlack) {
  return strict ? tol : Math.max(tol, nonStrictSlack);
}

/**
 * Web-side anchor X of a text box for a horizontal alignment using the
 * exact CFL integer inverse of `alignCflX` (`base - (size >> 1)` for
 * centre, `base - size` for right).
 * @param {any[]} box @param {string} horiz
 * @returns {number}
 */
function textAnchorX(box, horiz) {
  const x = Number(box[0]);
  if (horiz === 'center') return x + (Math.trunc(Number(box[2]) || 0) >> 1);
  if (horiz === 'right') return x + (Number(box[2]) || 0);
  return x;
}

function textBoxMismatch(nOp, wOp, coordTol, strict = false) {
  const nb = nOp?.box;
  const wb = wOp?.box;
  if (!Array.isArray(nb) || !Array.isArray(wb) || nb.length < 2 || wb.length < 2) {
    return deepFieldMismatch('box', nb ?? null, wb ?? null, coordTol, 0, 'box');
  }
  const bits = textAlignBits(nOp?.align);
  // CFL align bits: RIGHT (0x04) takes precedence over HCENTRE (0x02)
  // when both are set (e.g. align 6 = RIGHT|TOP anchors on the right
  // edge, not the centre).
  const horiz = textHorizOf(nOp);
  const tol = Number.isFinite(coordTol) ? coordTol : 0;
  const xTol = horiz === 'left' ? tol : computedAnchorTol(tol, strict, 2);
  if (Math.abs(Number(nb[0]) - textAnchorX(wb, horiz)) > xTol) return 'box[0]';
  const vcentre = bits !== null && (bits & 0x10) !== 0;
  const yTol = vcentre ? computedAnchorTol(tol, strict, 2) : tol;
  const webH = Number(wb[3]) || 0;
  const webAnchorY = vcentre ? Number(wb[1]) + (Math.trunc(webH) >> 1) : Number(wb[1]);
  if (Math.abs(Number(nb[1]) - webAnchorY) > yTol) return 'box[1]';
  return null;
}

/**
 * Box comparison for a 1-to-N multiline match: one native VCENTRE text
 * op (`align & 0x10`) against k >= 2 wrapped web lines. The native
 * `box[1]` is the vertical centre of the ENTIRE k-line block, not of
 * line 0, so compare it against
 * `(wOps[0].box[1] + wOps[k-1].box[1] + wOps[k-1].box[3]) / 2` with the
 * same `Math.max(coordTol, 2)` computed-centre slack. Horizontal
 * anchoring is per-line (each wrapped line carries its own left edge
 * for the same native anchor), so it delegates to the single-line
 * check on the first line when not VCENTRE-delegated.
 * @returns {string | null} mismatch path or null when equal
 */
/**
 * Per-line validation for EVERY wrapped web line of a multiline match:
 * each line box must be a well-formed positive box inside the native
 * panel span (anchor-derived: left edge / centre / right edge per the
 * native align, so centred lines are judged against
 * `[anchorX - panelW/2, anchorX + panelW/2]`, never `[anchorX, ...]`),
 * each line's horizontal anchor must match the native anchor, and line
 * tops must strictly descend (>= prev + 4) within the paragraph bounds.
 * @returns {string | null} mismatch path or null when every line is clean
 */
/**
 * Native panel span `[lo, hi]` derived from the anchor X, the panel
 * width `box[2]`, and the horizontal alignment (centred panels extend
 * half a width either side of the anchor, right panels a full width
 * left of it). `lo`/`hi` are null when the native box is unusable or
 * the panel width is not positive; `ok` still reports a usable anchor.
 * @param {any} nOp @param {string} horiz
 * @returns {{ok: boolean, lo: number | null, hi: number | null, panelW: number, anchorX: number}}
 */
function panelHorizontalSpan(nOp, horiz) {
  const nb = nOp?.box;
  const ok = Array.isArray(nb) && nb.length >= 2 && Number.isFinite(Number(nb[0]));
  if (!ok) return { ok: false, lo: null, hi: null, panelW: 0, anchorX: 0 };
  const panelW = Number(nb[2]) || 0;
  const anchorX = Number(nb[0]);
  if (!(panelW > 0)) return { ok: true, lo: null, hi: null, panelW, anchorX };
  let lo = anchorX;
  if (horiz === 'center') lo = anchorX - (Math.trunc(panelW) >> 1);
  else if (horiz === 'right') lo = anchorX - panelW;
  return { ok: true, lo, hi: lo + panelW, panelW, anchorX };
}

/**
 * Validate one wrapped web line against the native panel span, the
 * native horizontal anchor, and the previous line's top.
 * @param {{wb: any, prevBox: any, span: any, horiz: string, anchorTol: number, margin: number}} args
 * @returns {string | null} mismatch path or null when the line is clean
 */
function checkMultilineLineBox(args) {
  const { wb, prevBox, span, horiz, anchorTol, margin } = args;
  const boxOk = Array.isArray(wb) && wb.length >= 4
    && wb.slice(0, 4).every((v) => Number.isFinite(Number(v)))
    && Number(wb[2]) > 0 && Number(wb[3]) > 0;
  if (!boxOk) return 'box';
  if (span.lo !== null && (Number(wb[0]) < span.lo - margin || Number(wb[0]) + Number(wb[2]) > span.hi + margin)) {
    return 'box[0]';
  }
  if (span.ok && Math.abs(span.anchorX - textAnchorX(wb, horiz)) > anchorTol) return 'box[0]';
  if (prevBox && Number(wb[1]) < Number(prevBox[1]) + 4) return 'box[1]';
  return null;
}

function multilineLineMismatch(nOp, wOps, coordTol, strict = false) {
  const tol = Number.isFinite(coordTol) ? coordTol : 0;
  const horiz = textHorizOf(nOp);
  // Strict mode uses exact 0px (`tol`) for both the panel-span margin
  // and computed centre/right anchors (CFL integer `>> 1` inverse).
  const margin = computedAnchorTol(tol, strict, 4);
  const anchorTol = horiz === 'left' ? tol : computedAnchorTol(tol, strict, 2);
  const span = panelHorizontalSpan(nOp, horiz);
  for (let k = 0; k < wOps.length; k += 1) {
    const prevBox = k > 0 ? wOps[k - 1]?.box : null;
    const hit = checkMultilineLineBox({ wb: wOps[k]?.box, prevBox, span, horiz, anchorTol, margin });
    if (hit !== null) return hit;
  }
  return null;
}

function textBoxMismatchMultiline(nOp, wOps, coordTol, strict = false) {
  const first = wOps?.[0];
  const hit = textBoxMismatch(nOp, first, coordTol, strict);
  if (!Array.isArray(wOps) || wOps.length < 2) return hit;
  const lineHit = multilineLineMismatch(nOp, wOps, coordTol, strict);
  if (lineHit !== null) return lineHit;
  const bits = textAlignBits(nOp?.align);
  const vcentre = bits !== null && (bits & 0x10) !== 0;
  if (!vcentre) return hit;
  if (hit !== null && hit !== 'box[1]') return hit;
  const nb = nOp?.box;
  const firstBox = wOps[0]?.box;
  const lastBox = wOps[wOps.length - 1]?.box;
  if (!Array.isArray(nb) || nb.length < 2 || !Array.isArray(firstBox) || !Array.isArray(lastBox)) {
    return hit;
  }
  const tol = Number.isFinite(coordTol) ? coordTol : 0;
  const blockH = Number(lastBox[1]) + (Number(lastBox[3]) || 0) - Number(firstBox[1]);
  const blockCentreY = Number(firstBox[1]) + (Math.trunc(blockH) >> 1);
  if (Math.abs(Number(nb[1]) - blockCentreY) > computedAnchorTol(tol, strict, 2)) return 'box[1]';
  return hit === 'box[1]' ? null : hit;
}

/** Canonical 1280x768 viewport every settled frame is drawn on. */
const VIEWPORT_RECT = Object.freeze([0, 0, 1280, 768]);

/** Numeric element equality for clip rects (never array identity). */
function clipsEqual(a, b, coordTol) {
  const tol = Number.isFinite(coordTol) ? coordTol : 0;
  if (a === null || a === undefined) return b === null || b === undefined;
  if (b === null || b === undefined) return false;
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== 4 || b.length !== 4) return a.length === b.length && a.every((v, i) => v === b[i]);
  return a.every((v, i) => Math.abs(Number(v) - Number(b[i])) <= tol);
}

/** @returns {number[] | null} intersection, or null when empty. */
function intersectRect(a, b) {
  if (!Array.isArray(a) || a.length < 4 || !Array.isArray(b) || b.length < 4) return null;
  const x = Math.max(Number(a[0]), Number(b[0]));
  const y = Math.max(Number(a[1]), Number(b[1]));
  const r = Math.min(Number(a[0]) + Number(a[2]), Number(b[0]) + Number(b[2]));
  const bot = Math.min(Number(a[1]) + Number(a[3]), Number(b[1]) + Number(b[3]));
  if (!(r > x) || !(bot > y)) return null;
  return [x, y, r - x, bot - y];
}

function rectContains(outer, inner) {
  if (!Array.isArray(outer) || !Array.isArray(inner)) return false;
  return Number(outer[0]) <= Number(inner[0]) && Number(outer[1]) <= Number(inner[1])
    && Number(outer[0]) + Number(outer[2]) >= Number(inner[0]) + Number(inner[2])
    && Number(outer[1]) + Number(outer[3]) >= Number(inner[1]) + Number(inner[3]);
}

/**
 * Effective clip for a drawn rect: intersect both the clip and the
 * rect's visible bounds with the 1280x768 viewport. When the visible
 * rect is empty (drawn wholly off-viewport) or the viewport-clipped
 * clip completely contains the visible rect, the clip crops ZERO
 * visible pixels and normalizes to `null` (e.g. a 1280-wide sprite at
 * x=-159 with clip [0,152,1280,276], or a 213-wide rail sprite at
 * x=790 with clip [790,0,170,640] whose visible part is fully inside).
 * A clip that actually crops pixels inside the viewport is returned
 * viewport-intersected and compared strictly.
 * @param {any} clip raw clip value from an op
 * @param {number[] | null} rect drawn bounds [x,y,w,h]
 * @returns {number[] | null}
 */
function effectiveClipForRect(clip, rect) {
  if (!Array.isArray(clip) || clip.length < 4) return null;
  const c = clip.slice(0, 4).map((v) => Number(v));
  if (!c.every((v) => Number.isFinite(v))) return null;
  const effClip = intersectRect(c, VIEWPORT_RECT);
  if (!Array.isArray(rect) || rect.length < 4) return effClip;
  const visBounds = intersectRect(rect, VIEWPORT_RECT);
  if (!visBounds) return null;
  if (effClip && rectContains(effClip, visBounds)) return null;
  return effClip ?? [0, 0, 0, 0];
}

/**
 * Effective clip of an op: a clip that crops zero visible pixels on
 * the 1280x768 viewport normalizes to `null`; a clip that actually
 * crops the op is compared strictly (viewport-intersected).
 * @param {any} op
 * @returns {number[] | null}
 */
export function effectiveClip(op) {
  return effectiveClipForRect(op?.clip, boxArrayOf(op));
}

/**
 * Pair-aware effective clips for one aligned op pair. For `text` ops
 * the native `box` is `[anchorX, anchorY, panelW, lineH]`, NOT the
 * glyph rect, so both clips are judged against the web op's measured
 * glyph box (the rendered text both sides draw): when the native
 * panel clip and the web 2px-padded clip each strictly contain the
 * rendered glyphs, both crop 0 pixels and normalize to `null`.
 * @returns {[number[] | null, number[] | null]}
 */
/**
 * Text variant of `effectiveClipForRect`: the recorder glyph box is
 * the full line-height box, while `paintRop5TextBlock` pads its clip
 * by 2px around the panel box (whose height can be a few px shorter
 * than the line height, and whose centred text spills the line box
 * equally above/below). The non-ink descent/leading below the glyph
 * body (line height minus font size) plus the 2px outline pad are
 * therefore allowed on the containing edges; a clip that cuts into
 * the glyph body (e.g. a scrolling list clipping a line) still
 * returns its viewport-intersected clip and compares strictly.
 */
function effectiveTextClipForRect(clip, rect, bottomSlackPx, strict = false) {
  if (!Array.isArray(clip) || clip.length < 4) return null;
  const c = clip.slice(0, 4).map((v) => Number(v));
  if (!c.every((v) => Number.isFinite(v))) return null;
  const effClip = intersectRect(c, VIEWPORT_RECT);
  if (!Array.isArray(rect) || rect.length < 4) return effClip;
  const vis = intersectRect(rect, VIEWPORT_RECT);
  if (!vis) return null;
  if (!effClip) return [0, 0, 0, 0];
  const pad = strict ? 0 : 2;
  const bottomSlack = strict ? 0 : (Number.isFinite(bottomSlackPx) && bottomSlackPx > 2 ? bottomSlackPx : 2);
  const contains = effClip[0] <= vis[0] + pad && effClip[1] <= vis[1] + pad
    && effClip[0] + effClip[2] >= vis[0] + vis[2] - pad
    && effClip[1] + effClip[3] >= vis[1] + vis[3] - bottomSlack;
  return contains ? null : effClip;
}

function pairEffectiveClips(nOp, wOp, strict = false) {
  if (nOp?.kind === 'text' || wOp?.kind === 'text') {
    const glyphRect = boxArrayOf(wOp) ?? boxArrayOf(nOp);
    const lineH = glyphRect ? Number(glyphRect[3]) || 0 : 0;
    // Missing/unparseable font must NEVER imply fontSize 0 (that inflated
    // the slack to a full line height and let a 1px-tall clip pass):
    // fall back to the line height itself, i.e. a safe 2px slack, and cap
    // the descent slack at 10px when the font size IS known.
    const fontSizePx = fontSizePxOf(wOp) ?? lineH;
    const bottomSlack = strict ? 0 : Math.min(10, Math.max(2, lineH - fontSizePx));
    return [
      effectiveTextClipForRect(nOp?.clip, glyphRect, bottomSlack, strict),
      effectiveTextClipForRect(wOp?.clip, glyphRect, bottomSlack, strict),
    ];
  }
  return [effectiveClip(nOp), effectiveClip(wOp)];
}

/**
 * Deep-compare one field value; numeric leaves under coordinate-shaped keys
 * (or array positions of a `box`) use `coordTol`, `alpha` uses `alphaTol`.
 * @returns {string | null} dotted sub-path of the first mismatch, or null.
 */
function deepFieldMismatch(field, a, b, coordTol, alphaTol, path) {
  const where = path || field;
  if (a === undefined) a = null;
  if (b === undefined) b = null;
  if (field === 'blend') {
    return normalizeBlend(a) === normalizeBlend(b) ? null : where;
  }
  if (field === 'flip') {
    // Boolean flip: missing/false/0 all read as "not flipped", so legacy
    // traces omitting `flip` still match an explicit `false`, while a real
    // true-vs-false difference ALWAYS mismatches.
    return Boolean(a) === Boolean(b) ? null : where;
  }
  if (typeof a === 'number' && typeof b === 'number') {
    let tol = 0;
    if (field === 'alpha') tol = alphaTol;
    else if (COORD_FIELDS.has(field) || where.endsWith(']') || /\[(x|y|w|h)\]$/.test(where)) tol = coordTol;
    return Math.abs(a - b) <= tol ? null : where;
  }
  if (typeof a === 'string' && typeof b === 'string' && (field === 'color' || field === 'outlineColor')) {
    return normalizeColor(a) === normalizeColor(b) ? null : where;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return where;
    for (let i = 0; i < a.length; i += 1) {
      const hit = deepFieldMismatch(field, a[i], b[i], coordTol, alphaTol, `${where}[${i}]`);
      if (hit) return hit;
    }
    return null;
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
    for (const k of keys) {
      const hit = deepFieldMismatch(field, a[k], b[k], coordTol, alphaTol, `${where}.${k}`);
      if (hit) return hit;
    }
    return null;
  }
  return Object.is(a, b) ? null : where;
}

// ---------------------------------------------------------------------------
// number-op expansion (native DrawImageNumber vs web digit images)
// ---------------------------------------------------------------------------

/** @param {unknown} v @returns {number | null} */
function finiteIntValue(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.trunc(v);
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) {
    return Math.trunc(Number(v));
  }
  return null;
}

/** Numeric-string tolerant equality (1200 vs "1200"), strict otherwise. */
function intOrStrictEqual(a, b) {
  const ai = finiteIntValue(a);
  const bi = finiteIntValue(b);
  if (ai !== null && bi !== null) return ai === bi;
  return a === b;
}

/** @param {any} obj @param {string[]} names @returns {number | null} */
function firstIntField(obj, names) {
  for (const name of names) {
    const n = finiteIntValue(obj?.[name]);
    if (n !== null) return n;
  }
  return null;
}

/** @param {any[]} a @param {any[]} b */
function intArraysEqual(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length === b.length
    && a.every((v, i) => v === b[i]);
}

/**
 * Derive the expected web digit-image `imgNo` sequence for a native
 * `number` op: `baseImg + d` for each digit of `value` (left-padded with
 * zeros to `digits` when `leadingZero` is set). Overflow beyond the
 * 2-digit keys HUD (set 1183, value > 99) clamps to `99` plus the
 * `baseImg + 10` glyph (e.g. IMG 1183:10); an explicit maxVal/plus field
 * on the op takes the same clamp path authoritatively. The clamped
 * sequence is the ONLY accepted sequence in the clamp cases — there is
 * no dual-acceptance fallback to the literal digits.
 * @param {any} nOp
 */
function deriveNumberSequences(nOp) {
  const baseImg = firstIntField(nOp, ['baseImg', 'baseImage', 'baseImgNo', 'baseImageNo', 'imgBase']);
  const value = firstIntField(nOp, ['value', 'count', 'numberValue']);
  const digitsField = firstIntField(nOp, ['digits', 'digitCount', 'numDigits']);
  const leadingZero = Boolean(nOp?.leadingZero ?? nOp?.leadingZeros ?? nOp?.padLeadingZero ?? nOp?.zeroPad);
  const setNoInt = finiteIntValue(nOp?.setNo);
  if (baseImg === null || value === null) {
    return {
      baseImg, value, digitsField, leadingZero, setNoInt,
      primary: null, alternatives: [], primaryPlusImg: null, primaryDigitsText: '',
    };
  }
  const absValue = Math.abs(value);
  const text = String(absValue);
  const explicitMax = firstIntField(nOp, ['maxVal', 'maxValue', 'clampMax', 'maximum']);
  const explicitPlusImg = firstIntField(nOp, ['plusImgIdx', 'plusImgNo', 'plusImageIdx', 'plusIdx', 'plusImg']);
  const explicitPlus = nOp?.plus === true || nOp?.showPlus === true
    || nOp?.plusGlyph === true || nOp?.overflowPlus === true;
  const pad = (s) => (leadingZero && digitsField !== null && digitsField > s.length
    ? s.padStart(digitsField, '0') : s);
  const toImgNos = (s, plusImg) => {
    const arr = [...s].map((ch) => baseImg + (ch.charCodeAt(0) - 48));
    if (plusImg !== null && plusImg !== undefined) arr.push(plusImg);
    return arr;
  };
  const literalText = pad(text);
  const literal = toImgNos(literalText, null);
  let primary = literal;
  let primaryDigitsText = literalText;
  let primaryPlusImg = null;
  let authoritative = false;
  if (explicitMax !== null && absValue > Math.abs(explicitMax)) {
    primaryDigitsText = pad(String(Math.abs(explicitMax)));
    primaryPlusImg = explicitPlusImg ?? baseImg + 10;
    primary = toImgNos(primaryDigitsText, primaryPlusImg);
    authoritative = true;
  } else if (explicitPlus) {
    primaryPlusImg = explicitPlusImg ?? baseImg + 10;
    primary = toImgNos(literalText, primaryPlusImg);
    authoritative = explicitPlusImg !== null;
  } else if (setNoInt === 1183 && absValue > 99 && (digitsField === 2 || digitsField === null)) {
    primaryDigitsText = '99';
    primaryPlusImg = baseImg + 10;
    primary = toImgNos(primaryDigitsText, primaryPlusImg);
  } else if (explicitPlusImg !== null && digitsField !== null && digitsField > 0 && text.length > digitsField) {
    primaryDigitsText = '9'.repeat(digitsField);
    primaryPlusImg = explicitPlusImg;
    primary = toImgNos(primaryDigitsText, primaryPlusImg);
  }
  // No dual-acceptance alternatives: a clamped 99+ (or explicit-plus)
  // primary sequence must be matched exactly, never the literal digits.
  const alternatives = [];
  void authoritative;
  return {
    baseImg, value, digitsField, leadingZero, setNoInt,
    primary, alternatives, primaryPlusImg, primaryDigitsText,
  };
}

/**
 * Expected primary digit `imgNo` sequence for a native `number` op
 * (`baseImg + d` per digit of `value`, plus the `baseImg + 10` glyph for
 * the 99+ clamp). Empty when the op lacks value/baseImg.
 * @param {any} nOp
 * @returns {number[]}
 */
export function expectedNumberImgNos(nOp) {
  const seq = deriveNumberSequences(nOp);
  return seq.primary ? [...seq.primary] : [];
}

/** Alias for expectedNumberImgNos. */
export function expectedNumberDigitImgNos(nOp) {
  return expectedNumberImgNos(nOp);
}

/**
 * Whether an `image` op draws expected digit `expectedImgNo`
 * (`baseImg + digit`) of a native `number` op, in EITHER Pack 6
 * representation, strictly:
 * - per-digit image form: `imgNo === baseImg + digit`;
 * - 10-digit horizontal strip form (sheets 32:1, 507:13, 23:15,
 *   23:17, 23:18, 18:15, 18:19, 1155:0, 1157:2, 505:19, ...):
 *   `imgNo === baseImg` AND `srcRect[2] > 0` AND
 *   `Math.round(srcRect[0] / srcRect[2]) === digit`.
 * The plus glyph (`baseImg + 10`) follows the same two forms.
 * @param {any} imgOp
 * @param {unknown} expectedImgNo
 * @param {unknown} baseImg
 */
function digitImageMatches(imgOp, expectedImgNo, baseImg) {
  if (!isPlainObject(imgOp)) return false;
  if (intOrStrictEqual(imgOp.imgNo ?? null, expectedImgNo)) return true;
  const expected = finiteIntValue(expectedImgNo);
  const base = finiteIntValue(baseImg);
  if (expected === null || base === null) return false;
  if (!intOrStrictEqual(imgOp.imgNo ?? null, base)) return false;
  const src = imgOp.srcRect;
  if (!Array.isArray(src) || src.length < 3) return false;
  const cellW = Number(src[2]);
  if (!(cellW > 0) || !Number.isFinite(Number(src[0]))) return false;
  return Math.round(Number(src[0]) / cellW) === expected - base;
}

/** @param {any} op @returns {number[] | null} [x,y,w,h] for box/x-y ops. */
function boxArrayOf(op) {
  if (Array.isArray(op?.box) && op.box.length >= 4
    && op.box.slice(0, 4).every((v) => Number.isFinite(Number(v)))) {
    return op.box.slice(0, 4).map((v) => Number(v));
  }
  if (op?.x !== null && op?.x !== undefined && op?.y !== null && op?.y !== undefined
    && Number.isFinite(Number(op.x)) && Number.isFinite(Number(op.y))) {
    return [Number(op.x), Number(op.y), Number(op.w ?? 0) || 0, Number(op.h ?? 0) || 0];
  }
  return null;
}

/** @param {any} numberOp @returns {number} numeric align bits/enum (0 default). */
function numberAlignOf(numberOp) {
  return finiteIntValue(numberOp?.align) ?? 0;
}

/**
 * Align-adjusted digit band of a `number` op's box: `align & 4` anchors
 * the box's RIGHT edge at `box[0]`, `align & 2` centres the band on
 * `box[0]`, otherwise the left edge is `box[0]`.
 * @param {any} numberOp
 * @returns {number[] | null}
 */
function numberAlignBand(numberOp) {
  const box = boxArrayOf(numberOp);
  if (!box) return null;
  const align = numberAlignOf(numberOp);
  if ((align & 4) !== 0) return [box[0] - box[2], box[1], box[2], box[3]];
  if ((align & 2) !== 0) return [box[0] - box[2] / 2, box[1], box[2], box[3]];
  return box;
}

/** @param {any} rect @returns {boolean} true for the full 1280x768 viewport. */
function isFullViewportRect(rect) {
  return Array.isArray(rect) && rect.length >= 4
    && Number(rect[0]) === 0 && Number(rect[1]) === 0
    && Number(rect[2]) >= 1280 && Number(rect[3]) >= 768;
}

/**
 * Tight reference rects a digit must sit in/near: the align-adjusted
 * box band plus the number clip when it is strictly narrower than the
 * full viewport (a full-viewport clip carries no digit-band geometry).
 * @param {any} numberOp
 * @returns {number[][]}
 */
function numberRefRects(numberOp) {
  const refs = [];
  const band = numberAlignBand(numberOp);
  if (band) refs.push(band);
  // The raw box rect itself is a third reading of the digit band: some
  // native emitters store the left edge in `box[0]` even for centred
  // (`align & 2`) numbers, where the align-adjusted band above shifts
  // the band half a width left (extra_* counters: box=[285,...] with
  // digits at x=285). Anchoring candidates are computed per rect.
  const rawBox = boxArrayOf(numberOp);
  if (rawBox && !refs.some((r) => r.every((v, i) => v === rawBox[i]))) refs.push(rawBox);
  const clip = numberOp?.clip;
  if (Array.isArray(clip) && clip.length >= 4
    && clip.slice(0, 4).every((v) => Number.isFinite(Number(v)))) {
    const rect = clip.slice(0, 4).map((v) => Number(v));
    if (!isFullViewportRect(rect)) refs.push(rect);
  }
  return refs;
}

/** @param {number[]} rect @param {number[]} ref @param {number} expand */
function rectNearRef(rect, ref, expand) {
  return rect[0] <= ref[0] + ref[2] + expand && rect[0] + rect[2] >= ref[0] - expand
    && rect[1] <= ref[1] + ref[3] + expand && rect[1] + rect[3] >= ref[1] - expand;
}

/**
 * Whether an `image` op is a digit candidate of a `number` op: its rect
 * must sit within `coordTol` (+ at most 6px glyph pad) of the tight
 * align-adjusted box band OR of a sub-viewport number clip (some native
 * number boxes anchor far from the drawn digits, e.g. Form 43 `1157:2`
 * box=[619,31,12,20] while clip=[507,17,12,20] is exactly the digit
 * rect). A same-`setNo` image attached at the digit position is also a
 * candidate so `checkDigit` can judge its geometry explicitly instead
 * of the run silently desyncing; unrelated neighbour ops never qualify.
 * @param {any} imgOp @param {any} numberOp @param {number} coordTol
 */
function isNumberDigitCandidate(imgOp, numberOp, coordTol, strict = false) {
  if (!isPlainObject(imgOp) || imgOp.kind !== 'image') return false;
  const nf = numberOp?.formId ?? null;
  const wf = imgOp?.formId ?? null;
  if (nf !== null && wf !== null && !intOrStrictEqual(nf, wf)
    && !intOrStrictEqual(imgOp.setNo ?? null, numberOp?.setNo ?? null)) {
    return false;
  }
  const rect = boxArrayOf(imgOp);
  const refs = numberRefRects(numberOp);
  if (rect && refs.length > 0) {
    const expand = (Number.isFinite(coordTol) ? Math.max(0, coordTol) : 0) + (strict ? 0 : 6);
    if (refs.some((ref) => rectNearRef(rect, ref, expand))) return true;
    return (numberOp?.setNo ?? null) !== null
      && intOrStrictEqual(imgOp.setNo ?? null, numberOp.setNo ?? null);
  }
  return true;
}

/** Indices of the consecutive digit-candidate image ops starting at `start`. */
function collectNumberRun(ops, start, numberOp, coordTol, strict = false) {
  const run = [];
  for (let k = start; k < ops.length; k += 1) {
    if (!isNumberDigitCandidate(ops[k], numberOp, coordTol, strict)) break;
    run.push(k);
  }
  return run;
}

/**
 * Expected digit layout for a `number` expansion: per reference rect
 * (align-adjusted box band / sub-viewport clip) the candidate start X
 * values implied by the number align over the summed digit widths,
 * plus each digit's prefix width. Right-aligned (`align & 4`) anchors
 * on the rect's right edge, left-aligned on its left edge, and centred
 * (`align & 2`) offers BOTH the centre anchor and the left edge: the
 * checked-in native fixtures use `box[0]` as the centre X for some
 * centred numbers (collection HUD) and as the left edge for others
 * (extra_* counters), so both readings must be accepted. Each
 * candidate is still exact-anchored — a 40px shift lands on none.
 * @returns {{refs: number[][], startsList: number[][], prefixes: number[]}}
 */
function digitLayoutStarts(numberOp, runOps, layoutCount) {
  const refs = numberRefRects(numberOp);
  const widths = [];
  for (let k = 0; k < layoutCount; k += 1) widths.push(Number(runOps[k]?.w) || 0);
  const prefixes = [];
  let acc = 0;
  for (const w of widths) { prefixes.push(acc); acc += w; }
  const align = numberAlignOf(numberOp);
  const startsList = refs.map((ref) => {
    if ((align & 4) !== 0) return [ref[0] + ref[2] - acc];
    if ((align & 2) !== 0) return [ref[0] + ref[2] / 2 - acc / 2, ref[0]];
    return [ref[0]];
  });
  return { refs, startsList, prefixes };
}

/** Degenerate-size + monotonic digit-layout checks for one digit op. */
function pushDigitSizeChecks(args) {
  const { sink, baseDiag, sideValues, imgOp, runOps, k, coordTol } = args;
  const w = Number(imgOp?.w);
  const h = Number(imgOp?.h);
  if (!Number.isFinite(w) || w <= 2) {
    sink.push({
      ...baseDiag, category: 'field_mismatch', field: 'w', path: `number.digits[${k}].w`,
      ...sideValues(runOps[k]?.w ?? null, imgOp?.w ?? null),
      message: `number digit[${k}] degenerate width: w=${String(imgOp?.w ?? null)} (must be > 2)`,
    });
  }
  if (!Number.isFinite(h) || h <= 2) {
    sink.push({
      ...baseDiag, category: 'field_mismatch', field: 'h', path: `number.digits[${k}].h`,
      ...sideValues(runOps[k]?.h ?? null, imgOp?.h ?? null),
      message: `number digit[${k}] degenerate height: h=${String(imgOp?.h ?? null)} (must be > 2)`,
    });
  }
  if (k <= 0) return;
  const prev = runOps[k - 1];
  const tol = Math.max(0, Number.isFinite(coordTol) ? coordTol : 0);
  const minX = Number(prev?.x) + Math.max(1, Math.floor((Number(prev?.w) || 0) * 0.5)) - tol;
  if (Number.isFinite(Number(imgOp?.x)) && Number(imgOp.x) < minX) {
    sink.push({
      ...baseDiag, category: 'field_mismatch', field: 'x', path: `number.digits[${k}].x`,
      ...sideValues(prev?.x ?? null, imgOp?.x ?? null),
      message: `number digit[${k}] x=${String(imgOp?.x ?? null)} breaks left-to-right digit order (previous x=${String(prev?.x ?? null)} w=${String(prev?.w ?? null)})`,
    });
  }
  if (Math.abs(Number(imgOp?.y) - Number(prev?.y)) > (args.strict ? tol : Math.max(4, tol))) {
    sink.push({
      ...baseDiag, category: 'field_mismatch', field: 'y', path: `number.digits[${k}].y`,
      ...sideValues(prev?.y ?? null, imgOp?.y ?? null),
      message: `number digit[${k}] y=${String(imgOp?.y ?? null)} misaligned with previous digit y=${String(prev?.y ?? null)}`,
    });
  }
}

/**
 * Digit position vs the align-anchored expected layout. X must match an
 * anchored candidate start (per ref rect) and Y must match a ref top
 * or a vertically-centred position inside a taller ref cell (some
 * native counters centre digits inside a 70px cell box), each within
 * `coordTol + 6`; the axes are judged independently because fixtures
 * mix box/clip conventions per axis. A +40px/+40px shift matches no
 * candidate on either axis and always flags.
 */
function pushDigitGeometryCheck(args) {
  const { sink, baseDiag, sideValues, numberOp, imgOp, k, coordTol, layout } = args;
  const { refs, startsList, prefixes } = layout;
  if (refs.length === 0 || !Number.isFinite(Number(imgOp?.x)) || !Number.isFinite(Number(imgOp?.y))) return;
  const tolBand = (Number.isFinite(coordTol) ? Math.max(0, coordTol) : 0) + (args.strict ? 0 : 6);
  const digitH = Number(imgOp?.h) || 0;
  let minDx = Infinity;
  let minDy = Infinity;
  let bestExpX = startsList[0][0] + prefixes[k];
  let bestExpY = refs[0][1];
  refs.forEach((ref, ri) => {
    for (const start of startsList[ri]) {
      const expX = start + prefixes[k];
      const dx = Math.abs(Number(imgOp.x) - expX);
      if (dx < minDx) { minDx = dx; bestExpX = expX; }
    }
    for (const expY of [ref[1], ref[1] + ref[3] / 2 - digitH / 2]) {
      const dy = Math.abs(Number(imgOp.y) - expY);
      if (dy < minDy) { minDy = dy; bestExpY = expY; }
    }
  });
  const expected = refs.map((ref, ri) => `[${startsList[ri].map((s) => s + prefixes[k]).join('/')},${ref[1]}]`).join(' or ');
  if (minDx > tolBand) {
    sink.push({
      ...baseDiag, category: 'field_mismatch', field: 'x', path: `number.digits[${k}].x`,
      ...sideValues(bestExpX, Number(imgOp.x)),
      message: `number digit[${k}] x=${String(imgOp.x)} shifted from expected digit band position ${expected} (box=${JSON.stringify(numberOp?.box ?? null)} clip=${JSON.stringify(numberOp?.clip ?? null)} align=${String(numberOp?.align ?? null)})`,
    });
  }
  if (minDy > tolBand) {
    sink.push({
      ...baseDiag, category: 'field_mismatch', field: 'y', path: `number.digits[${k}].y`,
      ...sideValues(bestExpY, Number(imgOp.y)),
      message: `number digit[${k}] y=${String(imgOp.y)} shifted from expected digit band top ${expected} (box=${JSON.stringify(numberOp?.box ?? null)} clip=${JSON.stringify(numberOp?.clip ?? null)} align=${String(numberOp?.align ?? null)})`,
    });
  }
}

/** Digit alpha/blend/flip/clip style checks against the `number` op. */
function pushDigitStyleChecks(args) {
  const { sink, baseDiag, sideValues, numberOp, imgOp, k, coordTol, alphaTol } = args;
  const nAlpha = numberOp?.alpha ?? 255;
  const wAlpha = imgOp?.alpha ?? 255;
  if (Math.abs(Number(nAlpha) - Number(wAlpha)) > alphaTol) {
    sink.push({
      ...baseDiag, category: 'field_mismatch', field: 'alpha', path: `number.digits[${k}].alpha`,
      ...sideValues(nAlpha, wAlpha),
      message: `number digit[${k}] alpha mismatch: number alpha=${String(nAlpha)} digit alpha=${String(wAlpha)}`,
    });
  }
  const nBlend = normalizeBlend(numberOp?.blend ?? 'source-over');
  const wBlend = normalizeBlend(imgOp?.blend ?? 'source-over');
  if (nBlend !== wBlend) {
    sink.push({
      ...baseDiag, category: 'field_mismatch', field: 'blend', path: `number.digits[${k}].blend`,
      normalizedNativeValue: nBlend, normalizedWebValue: wBlend,
      ...sideValues(numberOp?.blend ?? null, imgOp?.blend ?? null),
      message: `number digit[${k}] blend mismatch: number blend normalized='${nBlend}' digit blend normalized='${wBlend}'`,
    });
  }
  if (Boolean(imgOp?.flip) !== Boolean(numberOp?.flip ?? false)) {
    sink.push({
      ...baseDiag, category: 'field_mismatch', field: 'flip', path: `number.digits[${k}].flip`,
      ...sideValues(numberOp?.flip ?? null, imgOp?.flip ?? null),
      message: `number digit[${k}] flip mismatch: number flip=${String(numberOp?.flip ?? null)} digit flip=${String(imgOp?.flip ?? null)}`,
    });
  }
  // A digit clip that actually crops the digit (e.g. a 1px [0,0,1,1]
  // clip) must match the number clip judged against the digit rect; an
  // uncropped digit (null effective clip) never flags on clip alone.
  const digitRect = boxArrayOf(imgOp);
  const effImg = effectiveClip(imgOp);
  if (digitRect && effImg) {
    const effNum = effectiveClipForRect(numberOp?.clip, digitRect);
    if (!clipsEqual(effNum, effImg, coordTol)) {
      sink.push({
        ...baseDiag, category: 'field_mismatch', field: 'clip', path: `number.digits[${k}].clip`,
        ...sideValues(numberOp?.clip ?? null, imgOp?.clip ?? null),
        message: `number digit[${k}] clip crops digit differently: number clip=${JSON.stringify(numberOp?.clip ?? null)} digit clip=${JSON.stringify(imgOp?.clip ?? null)}`,
      });
    }
  }
}

/**
 * Match one `number` op against the consecutive digit `image` ops at
 * `imageStart`, emitting field_mismatch diagnostics for any wrong digit
 * imgNo (incl. a missing 99+ plus glyph), wrong setNo, wrong formId, or
 * wrong digit count. Returns the number of image ops consumed (0 when no
 * digit candidate is present / the number op cannot be derived).
 */
function matchNumberExpansion(args) {
  const { numberOp, numberSide, numberIndex, imageOps, imageStart, tick, coordTol, sink, summary, strict } = args;
  const alphaTol = Number.isFinite(args.alphaTol) ? Math.max(0, args.alphaTol) : 2;
  const seq = deriveNumberSequences(numberOp);
  if (!seq.primary) return 0;
  const runIdx = collectNumberRun(imageOps, imageStart, numberOp, coordTol, strict);
  if (runIdx.length === 0) return 0;
  const runOps = runIdx.map((idx) => imageOps[idx]);
  const actualImgNos = runOps.map((op) => op?.imgNo ?? null);
  const isNativeNumber = numberSide === 'native';
  const matchesSeq = (s) => runOps.length >= s.length && s.every((exp, k) => (
    digitImageMatches(runOps[k], exp, seq.baseImg)
    && (seq.setNoInt === null && (numberOp?.setNo ?? null) === null
      ? true
      : intOrStrictEqual(runOps[k]?.setNo ?? null, numberOp?.setNo ?? null))
  ));
  let chosen = null;
  for (const cand of [seq.primary, ...seq.alternatives]) {
    if (matchesSeq(cand)) { chosen = cand; break; }
  }
  const before = sink.total;
  const sideValues = (expected, actual) => (isNativeNumber
    ? { nativeValue: expected, webValue: actual }
    : { nativeValue: actual, webValue: expected });
  const layoutCount = chosen ? chosen.length : Math.min(runOps.length, seq.primary.length);
  const layout = digitLayoutStarts(numberOp, runOps, layoutCount);
  const checkDigit = (k, expectedImgNo, isPlus) => {
    const imgOp = runOps[k];
    const imgIdx = runIdx[k];
    const baseDiag = {
      tick,
      kind: 'number',
      formId: numberOp?.formId ?? imgOp?.formId ?? null,
      nativeIndex: isNativeNumber ? numberIndex : imgIdx,
      webIndex: isNativeNumber ? imgIdx : numberIndex,
      digitIndex: k,
    };
    if ((numberOp?.formId ?? null) !== null && (imgOp?.formId ?? null) !== null
      && !intOrStrictEqual(numberOp.formId, imgOp.formId)) {
      sink.push({
        ...baseDiag, category: 'field_mismatch', field: 'formId', path: `number.digits[${k}].formId`,
        ...sideValues(numberOp.formId, imgOp.formId),
        message: `number digit[${k}] formId mismatch: number form=${String(numberOp.formId)} digit form=${String(imgOp.formId)}`,
      });
    }
    if ((numberOp?.setNo ?? null) !== null && !intOrStrictEqual(imgOp?.setNo ?? null, numberOp?.setNo ?? null)) {
      sink.push({
        ...baseDiag, category: 'field_mismatch', field: 'setNo', path: `number.digits[${k}].setNo`,
        ...sideValues(numberOp.setNo, imgOp.setNo ?? null),
        message: `number digit[${k}] setNo mismatch: expected setNo=${String(numberOp.setNo)} (value=${String(seq.value)} baseImg=${String(seq.baseImg)}) but got setNo=${String(imgOp.setNo ?? null)} imgNo=${String(imgOp.imgNo ?? null)}`,
      });
    }
    if (!digitImageMatches(imgOp, expectedImgNo, seq.baseImg)) {
      const digitText = isPlus ? '+' : String(expectedImgNo - seq.baseImg);
      const srcText = Array.isArray(imgOp?.srcRect) ? ` srcRect=[${imgOp.srcRect.join(',')}]` : '';
      sink.push({
        ...baseDiag, category: 'field_mismatch', field: 'imgNo',
        path: isPlus ? 'number.plusImgNo' : `number.digits[${k}].imgNo`,
        expectedImgNo, actualImgNo: imgOp?.imgNo ?? null,
        baseImg: seq.baseImg, expectedDigit: digitText,
        ...(isPlus ? { plusImgNo: expectedImgNo } : {}),
        ...sideValues(expectedImgNo, imgOp?.imgNo ?? null),
        message: isPlus
          ? `number plus glyph mismatch: expected IMG ${String(numberOp?.setNo ?? seq.setNoInt)}:${expectedImgNo} ('+' glyph) but got imgNo=${String(imgOp?.imgNo ?? null)}${srcText}`
          : `number digit[${k}] imgNo mismatch: expected IMG ${String(numberOp?.setNo ?? seq.setNoInt)}:${expectedImgNo} (baseImg ${seq.baseImg} + digit ${digitText}, value=${String(seq.value)}) but got imgNo=${String(imgOp?.imgNo ?? null)} setNo=${String(imgOp?.setNo ?? null)}${srcText}`,
      });
    }
    pushDigitSizeChecks({ sink, baseDiag, sideValues, imgOp, runOps, k, coordTol, strict });
    pushDigitGeometryCheck({ sink, baseDiag, sideValues, numberOp, imgOp, k, coordTol, layout, strict });
    pushDigitStyleChecks({ sink, baseDiag, sideValues, numberOp, imgOp, k, coordTol, alphaTol });
  };

  let consume;
  if (chosen) {
    consume = chosen.length;
    const plusAtEnd = seq.primaryPlusImg !== null && chosen === seq.primary;
    for (let k = 0; k < consume; k += 1) {
      checkDigit(k, chosen[k], plusAtEnd && k === consume - 1);
    }
  } else if (runOps.length >= seq.primary.length) {
    consume = seq.primary.length;
    for (let k = 0; k < consume; k += 1) {
      checkDigit(k, seq.primary[k], seq.primaryPlusImg !== null && k === consume - 1);
    }
  } else {
    consume = runOps.length;
    for (let k = 0; k < consume; k += 1) {
      checkDigit(k, seq.primary[k], seq.primaryPlusImg !== null && k === seq.primary.length - 1);
    }
    const prefixMatches = seq.primary.slice(0, consume).every((exp, k) => (
      digitImageMatches(runOps[k], exp, seq.baseImg)
      && ((numberOp?.setNo ?? null) === null || intOrStrictEqual(runOps[k]?.setNo ?? null, numberOp?.setNo ?? null))
    ));
    const missingPlusOnly = seq.primaryPlusImg !== null
      && consume === seq.primary.length - 1 && prefixMatches;
    const baseDiag = {
      tick,
      kind: 'number',
      formId: numberOp?.formId ?? null,
      nativeIndex: isNativeNumber ? numberIndex : imageStart,
      webIndex: isNativeNumber ? imageStart : numberIndex,
      digitIndex: consume,
    };
    if (missingPlusOnly) {
      sink.push({
        ...baseDiag, category: 'field_mismatch', field: 'imgNo', path: 'number.plusImgNo',
        plusImgNo: seq.primaryPlusImg, expectedImgNo: seq.primaryPlusImg,
        expectedImgNos: [...seq.primary], actualImgNos,
        ...sideValues(seq.primaryPlusImg, null),
        message: `number op missing '+' plus glyph: expected IMG ${String(numberOp?.setNo ?? seq.setNoInt)}:${seq.primaryPlusImg} after digits [${seq.primary.slice(0, -1).join(',')}] (value=${String(seq.value)}, 99+ clamp) but web provided ${consume} image(s) [${actualImgNos.join(',')}]`,
      });
    } else {
      sink.push({
        ...baseDiag, category: 'field_mismatch', field: 'digits', path: 'number.digits',
        expectedImgNos: [...seq.primary], actualImgNos,
        ...sideValues([...seq.primary], [...actualImgNos]),
        message: `number op digit count mismatch: native value=${String(seq.value)} setNo=${String(numberOp?.setNo ?? seq.setNoInt)} baseImg=${String(seq.baseImg)} digits=${String(seq.digitsField)} leadingZero=${String(seq.leadingZero)} expected ${seq.primary.length} digit image(s) [${seq.primary.join(',')}] but web provided ${consume} [${actualImgNos.join(',')}]`,
      });
    }
  }

  summary.opsCompared = (summary.opsCompared || 0) + 1;
  summary.digitOpsMatched = (summary.digitOpsMatched || 0) + consume;
  summary.numberOpsCompared = (summary.numberOpsCompared || 0) + 1;
  if (sink.total === before) {
    summary.matchedOps = (summary.matchedOps || 0) + 1;
    summary.matchedWebOps = (summary.matchedWebOps || 0) + (isNativeNumber ? consume : 1);
    summary.numberOpsMatched = (summary.numberOpsMatched || 0) + 1;
  }
  return consume;
}

/** Collapse a text payload for multiline join comparison: strip inline
 *  colour tags, then fold newlines/wrap-boundary whitespace to single
 *  spaces (a wrapped line break is not a semantic character). */
function collapseJoinText(value) {
  return stripInlineColorTags(value ?? '').replace(/\s+/g, ' ').trim();
}

function textTupleColor(v) {
  return typeof v === 'string' ? v.toLowerCase() : (v ?? null);
}

function sameTextTuple(nOp, wOp) {
  const nf = nOp?.formId ?? null;
  const wf = wOp?.formId ?? null;
  if (nf !== null || wf !== null) {
    if (!intOrStrictEqual(nf, wf)) return false;
  }
  const ns = nOp?.fontSlot ?? null;
  const ws = wOp?.fontSlot ?? null;
  if (ns !== null || ws !== null) {
    if (!intOrStrictEqual(ns, ws)) return false;
  }
  if (textTupleColor(nOp?.color) !== textTupleColor(wOp?.color)) return false;
  if (textTupleColor(nOp?.outlineColor) !== textTupleColor(wOp?.outlineColor)) return false;
  return true;
}

/** Alpha/blend/font-size of EVERY wrapped web line vs the native op. */
function pushMultilineStyleChecks(nOp, lines, alphaTol, pushField) {
  const tol = Number.isFinite(alphaTol) ? Math.max(0, alphaTol) : 2;
  const nSize = fontSizePxOf(nOp);
  for (let k = 0; k < lines.length; k += 1) {
    const w = lines[k];
    const nAlpha = nOp?.alpha ?? 255;
    const wAlpha = w?.alpha ?? 255;
    if (Math.abs(Number(nAlpha) - Number(wAlpha)) > tol) {
      pushField('alpha', 'alpha', nAlpha, wAlpha, ` (line ${k})`);
    }
    if (normalizeBlend(nOp?.blend ?? 'source-over') !== normalizeBlend(w?.blend ?? 'source-over')) {
      pushField('blend', 'blend', nOp?.blend ?? null, w?.blend ?? null, ` (line ${k})`);
    }
    const wSize = fontSizePxOf(w);
    if (nSize !== null && wSize !== null && nSize !== wSize) {
      pushField('fontSize', 'fontSize', nSize, wSize, ` (line ${k})`);
    }
  }
}

/**
 * Whether the web line boundaries respect the native explicit `\n`
 * paragraphs: every explicit paragraph must end exactly at a web line
 * boundary (wrapped lines may subdivide a paragraph, but a web line
 * must never merge across — or split inside — an explicit break).
 * @param {any} nOp @param {any[]} lines web line ops
 */
function explicitBreaksAligned(nOp, lines) {
  const paras = stripInlineColorTags(nOp?.text ?? '')
    .split('\n').map((p) => collapseJoinText(p)).filter((p) => p !== '');
  if (paras.length <= 1) return true;
  let p = 0;
  let acc = '';
  for (const w of lines) {
    const line = collapseJoinText(w?.text ?? '');
    acc = acc ? `${acc} ${line}` : line;
    if (acc === paras[p]) { p += 1; acc = ''; continue; }
    if (!paras[p] || !paras[p].startsWith(acc)) return false;
  }
  return p === paras.length || (p === paras.length - 1 && acc === paras[p]);
}

/**
 * Match one native multiline `text` op against a run of k >= 2
 * consecutive web `text` ops whose joined text (newlines and
 * wrap-boundary whitespace normalized) equals the native text and
 * whose (formId, fontSlot, color, outlineColor) tuple matches.
 * Verifies formId/fontSlot/color/outlineColor and the first-line
 * anchor for the matched group. Returns web ops consumed, or 0.
 */
function matchMultilineText(args) {
  const { nOp, nIndex, wOps, wStart, tick, coordTol, sink, summary, strict } = args;
  const alphaTol = Number.isFinite(args.alphaTol) ? Math.max(0, args.alphaTol) : 2;
  if (!isPlainObject(nOp) || nOp.kind !== 'text') return 0;
  const nativeNorm = collapseJoinText(nOp.text ?? '');
  if (!nativeNorm) return 0;
  const first = wOps[wStart];
  if (!first || first.kind !== 'text') return 0;
  if (collapseJoinText(first.text ?? '') === nativeNorm) return 0;
  let joined = '';
  let count = 0;
  const maxRun = Math.min(wOps.length - wStart, 32);
  while (count < maxRun) {
    const w = wOps[wStart + count];
    if (!w || w.kind !== 'text') break;
    if (!sameTextTuple(nOp, w)) break;
    const line = stripInlineColorTags(w.text ?? '');
    joined = count === 0 ? line : `${joined}\n${line}`;
    count += 1;
    const joinedNorm = collapseJoinText(joined);
    if (joinedNorm === nativeNorm) break;
    if (!nativeNorm.startsWith(joinedNorm)) return 0;
  }
  if (count < 2) return 0;
  if (collapseJoinText(joined) !== nativeNorm) return 0;
  const before = sink.total;
  const base = {
    tick,
    kind: 'text',
    formId: nOp?.formId ?? first?.formId ?? null,
    nativeIndex: nIndex,
    webIndex: wStart,
  };
  const pushField = (field, hit, a, b, extraMsg = '') => {
    if (!hit) return;
    sink.push({
      ...base, category: 'field_mismatch', field, path: hit,
      nativeValue: a === undefined ? null : a,
      webValue: b === undefined ? null : b,
      message: `text op field ${hit} mismatch (multiline match of ${count} web lines): native=${JSON.stringify(a ?? null)} web=${JSON.stringify(b ?? null)}${extraMsg}`,
    });
  };
  pushField('formId', deepFieldMismatch('formId', nOp?.formId ?? null, first?.formId ?? null, coordTol, 0, 'formId'), nOp?.formId ?? null, first?.formId ?? null);
  pushField('fontSlot', deepFieldMismatch('fontSlot', nOp?.fontSlot ?? null, first?.fontSlot ?? null, coordTol, 0, 'fontSlot'), nOp?.fontSlot ?? null, first?.fontSlot ?? null);
  pushField('color', deepFieldMismatch('color', nOp?.color ?? null, first?.color ?? null, coordTol, 0, 'color'), nOp?.color ?? null, first?.color ?? null);
  pushField('outlineColor', deepFieldMismatch('outlineColor', nOp?.outlineColor ?? null, first?.outlineColor ?? null, coordTol, 0, 'outlineColor'), nOp?.outlineColor ?? null, first?.outlineColor ?? null);
  const matchedLines = wOps.slice(wStart, wStart + count);
  pushMultilineStyleChecks(nOp, matchedLines, alphaTol, pushField);
  if (!explicitBreaksAligned(nOp, matchedLines)) {
    pushField('text', 'text', nOp?.text ?? null, first?.text ?? null, ' (explicit line-break paragraphs misaligned)');
  }
  const multiBoxHit = textBoxMismatchMultiline(nOp, matchedLines, coordTol, strict);
  pushField('box', multiBoxHit, nOp?.box ?? null, first?.box ?? null, ' (multiline anchor)');
  // Clip: both predicates are judged against the union of the web
  // lines' glyph rects (the rendered paragraph). The native panel
  // clip and each web line's 2px-padded clip each strictly contain
  // their glyphs -> both crop 0 pixels -> no diagnostic. A clip that
  // actually crops the paragraph on one side only still flags.
  {
    let union = null;
    for (let k = 0; k < count; k += 1) {
      const b = boxArrayOf(wOps[wStart + k]);
      if (!b) continue;
      union = union
        ? [Math.min(union[0], b[0]), Math.min(union[1], b[1]),
          Math.max(union[0] + union[2], b[0] + b[2]) - Math.min(union[0], b[0]),
          Math.max(union[1] + union[3], b[1] + b[3]) - Math.min(union[1], b[1])]
        : [...b];
    }
    const mlLineH = Number(first?.box?.[3]) || 0;
    // Same anti-inflation rule as pairEffectiveClips: no parseable font
    // falls back to the line height (2px slack), never to fontSize 0.
    const mlFontSizePx = fontSizePxOf(first) ?? mlLineH;
    const mlBottomSlack = Math.min(10, Math.max(2, mlLineH - mlFontSizePx));
    const effN = effectiveTextClipForRect(nOp?.clip, union, mlBottomSlack, strict);
    let effW = null;
    for (let k = 0; k < count; k += 1) {
      const lw = wOps[wStart + k];
      const effLine = effectiveTextClipForRect(lw?.clip, boxArrayOf(lw), mlBottomSlack, strict);
      if (effLine) { effW = effLine; break; }
    }
    if (union && !clipsEqual(effN, effW, coordTol)) {
      pushField('clip', 'clip', nOp?.clip ?? null, first?.clip ?? null, ' (multiline glyph-union clip)');
    }
  }
  summary.opsCompared = (summary.opsCompared || 0) + 1;
  summary.multilineTextOpsCompared = (summary.multilineTextOpsCompared || 0) + 1;
  if (sink.total === before) {
    summary.matchedOps = (summary.matchedOps || 0) + 1;
    summary.matchedWebOps = (summary.matchedWebOps || 0) + count;
    summary.multilineTextOpsMatched = (summary.multilineTextOpsMatched || 0) + 1;
  }
  return count;
}

// ---------------------------------------------------------------------------
// comparator
// ---------------------------------------------------------------------------

class DiagSink {
  /** @param {number} cap */
  constructor(cap) {
    this.cap = cap;
    this.list = [];
    this.counts = Object.create(null);
    this.total = 0;
  }

  /** @param {Record<string, unknown>} diag */
  push(diag) {
    this.total += 1;
    const cat = String(diag.category);
    this.counts[cat] = (this.counts[cat] || 0) + 1;
    if (this.list.length < this.cap) this.list.push(diag);
  }
}

/**
 * Compare one aligned op pair field by field.
 * @param {any} nOp native op
 * @param {any} wOp web op
 * @param {{tick: any, nativeIndex: number, webIndex: number, coordTol: number, alphaTol: number, sink: DiagSink}} ctx
 */
function compareOpPair(nOp, wOp, ctx) {
  const before = ctx.sink.total;
  const base = {
    tick: ctx.tick,
    kind: nOp?.kind ?? wOp?.kind ?? null,
    formId: nOp?.formId ?? wOp?.formId ?? null,
    nativeIndex: ctx.nativeIndex,
    webIndex: ctx.webIndex,
  };
  if ((nOp?.kind ?? null) !== (wOp?.kind ?? null)) {
    ctx.sink.push({
      ...base, category: 'field_mismatch', field: 'kind', path: 'kind',
      nativeValue: nOp?.kind ?? null, webValue: wOp?.kind ?? null,
      message: `op kind mismatch: native=${String(nOp?.kind)} web=${String(wOp?.kind)}`,
    });
    return false;
  }
  if ((nOp?.formId ?? null) !== (wOp?.formId ?? null)) {
    ctx.sink.push({
      ...base, category: 'field_mismatch', field: 'formId', path: 'formId',
      nativeValue: nOp?.formId ?? null, webValue: wOp?.formId ?? null,
      message: `op formId mismatch: native=${String(nOp?.formId)} web=${String(wOp?.formId)}`,
    });
  }
  const kind = nOp?.kind;
  const fields = OP_FIELDS[kind] || [];
  for (const field of fields) {
    const a = nOp?.[field];
    const b = wOp?.[field];
    if (a === undefined && b === undefined) continue;
    // Text ops: compare boxes by anchor point (see textBoxMismatch,
    // which applies the native CFL align bits strictly) so centred/
    // right-aligned labels do not false-flag on representation alone.
    // Raw `align` is not a compared field (Web always paints 'left').
    let hit;
    if (kind === 'text' && field === 'box') {
      hit = textBoxMismatch(nOp, wOp, ctx.coordTol, ctx.strict);
    } else if (kind === 'text' && field === 'text') {
      hit = stripInlineColorTags(a ?? '') === stripInlineColorTags(b ?? '') ? null : field;
    } else if (field === 'clip') {
      const [effN, effW] = pairEffectiveClips(nOp, wOp, ctx.strict);
      hit = clipsEqual(effN, effW, ctx.coordTol) ? null : field;
    } else {
      hit = deepFieldMismatch(field, a, b, ctx.coordTol, ctx.alphaTol, field);
    }
    if (hit) {
      const diag = {
        ...base,
        category: 'field_mismatch',
        field,
        path: hit,
        nativeValue: a === undefined ? null : a,
        webValue: b === undefined ? null : b,
        message: `${kind} op field ${hit} mismatch: native=${JSON.stringify(a ?? null)} web=${JSON.stringify(b ?? null)}`,
      };
      if (field === 'blend') {
        diag.normalizedNativeValue = normalizeBlend(a ?? null);
        diag.normalizedWebValue = normalizeBlend(b ?? null);
        diag.message += ` (normalized native='${diag.normalizedNativeValue}' web='${diag.normalizedWebValue}')`;
      }
      ctx.sink.push(diag);
    }
  }
  // Font size: compared only when BOTH sides supply a size (explicit
  // `fontSize` or a `<n>px` token in `font`); native traces that omit
  // the font string entirely never false-flag against a web px size.
  if (kind === 'text') {
    const nSize = fontSizePxOf(nOp);
    const wSize = fontSizePxOf(wOp);
    if (nSize !== null && wSize !== null && nSize !== wSize) {
      ctx.sink.push({
        ...base, category: 'field_mismatch', field: 'fontSize', path: 'fontSize',
        nativeValue: nSize, webValue: wSize,
        message: `text op field fontSize mismatch: native=${JSON.stringify(nOp?.font ?? nOp?.fontSize ?? null)} (${nSize}px) web=${JSON.stringify(wOp?.font ?? wOp?.fontSize ?? null)} (${wSize}px)`,
      });
    }
  }
  return ctx.sink.total === before;
}

/**
 * Align and compare one frame's op lists in strict draw (Z) order.
 * @param {any[]} nOps @param {any[]} wOps
 * @param {{tick: any, coordTol: number, alphaTol: number, sink: DiagSink, summary: Record<string, number>, strict?: boolean}} ctx
 */
function compareOps(nOps, wOps, ctx) {
  const n = nOps.length;
  const m = wOps.length;
  const kindsEqual = n === m && nOps.every((op, i) => (op?.kind ?? null) === (wOps[i]?.kind ?? null));
  let i = 0;
  let j = 0;
  const pair = (ni, wi) => {
    ctx.summary.opsCompared = (ctx.summary.opsCompared || 0) + 1;
    const clean = compareOpPair(nOps[ni], wOps[wi], { ...ctx, nativeIndex: ni, webIndex: wi }) !== false;
    if (clean) {
      ctx.summary.matchedOps = (ctx.summary.matchedOps || 0) + 1;
      ctx.summary.matchedWebOps = (ctx.summary.matchedWebOps || 0) + 1;
    }
  };
  const swapped = (ni, wi) => ({
    adjacentSwap: ni + 1 < n && wi + 1 < m
      && strongIdentity(nOps[ni]) === strongIdentity(wOps[wi + 1])
      && strongIdentity(nOps[ni + 1]) === strongIdentity(wOps[wi])
      && strongIdentity(nOps[ni]) !== strongIdentity(wOps[wi]),
  });

  while (i < n || j < m) {
    // `number` expansion: a native DrawImageNumber op matches a run of
    // consecutive web digit `image` ops (and vice versa), incl. an
    // adjacent Z-order swap of the number op with its neighbour.
    if (i < n && j < m) {
      // A: native [number, X] drawn in web as [X, ...digits].
      if (nOps[i]?.kind === 'number' && i + 1 < n && j + 1 < m
        && strongIdentity(nOps[i + 1]) === strongIdentity(wOps[j])
        && isNumberDigitCandidate(wOps[j + 1], nOps[i], ctx.coordTol, ctx.strict)) {
        const consumed = matchNumberExpansion({
          numberOp: nOps[i], numberSide: 'native', numberIndex: i,
          imageOps: wOps, imageStart: j + 1, tick: ctx.tick,
          coordTol: ctx.coordTol, alphaTol: ctx.alphaTol, sink: ctx.sink, summary: ctx.summary, strict: ctx.strict,
        });
        if (consumed > 0) {
          ctx.sink.push({
            category: 'z_order_swap', tick: ctx.tick, kind: 'number', formId: nOps[i]?.formId ?? null,
            nativeIndex: i, webIndex: j,
            nativeValue: { index: i, secondIndex: i + 1, identity: strongIdentity(nOps[i]) },
            webValue: { index: j, secondIndex: j + 1, identity: strongIdentity(wOps[j]) },
            message: `z-order swap at native[${i}]/web[${j}]: '${strongIdentity(nOps[i])}' and '${strongIdentity(nOps[i + 1])}' appear in swapped order`,
          });
          pair(i + 1, j);
          i += 2;
          j += 1 + consumed;
          continue;
        }
      }
      // B: native [X, number] drawn in web as [...digits, X].
      if (nOps[i + 1]?.kind === 'number' && j < m) {
        const runIdx = collectNumberRun(wOps, j, nOps[i + 1], ctx.coordTol, ctx.strict);
        if (runIdx.length > 0 && j + runIdx.length < m
          && strongIdentity(nOps[i]) === strongIdentity(wOps[j + runIdx.length])) {
          const consumed = matchNumberExpansion({
            numberOp: nOps[i + 1], numberSide: 'native', numberIndex: i + 1,
            imageOps: wOps, imageStart: j, tick: ctx.tick,
            coordTol: ctx.coordTol, alphaTol: ctx.alphaTol, sink: ctx.sink, summary: ctx.summary, strict: ctx.strict,
          });
          if (consumed > 0) {
            ctx.sink.push({
              category: 'z_order_swap', tick: ctx.tick, kind: 'number', formId: nOps[i + 1]?.formId ?? null,
              nativeIndex: i, webIndex: j,
              nativeValue: { index: i, secondIndex: i + 1, identity: strongIdentity(nOps[i]) },
              webValue: { index: j, secondIndex: j + 1, identity: strongIdentity(wOps[j]) },
              message: `z-order swap at native[${i}]/web[${j}]: '${strongIdentity(nOps[i])}' and '${strongIdentity(nOps[i + 1])}' appear in swapped order`,
            });
            pair(i, j + consumed);
            i += 2;
            j += consumed + 1;
            continue;
          }
        }
      }
      // C: web [number, X] drawn in native as [X, ...digits] (reverse swap).
      if (wOps[j]?.kind === 'number' && j + 1 < m && nOps[i + 1]?.kind === 'image'
        && strongIdentity(nOps[i]) === strongIdentity(wOps[j + 1])
        && isNumberDigitCandidate(nOps[i + 1], wOps[j], ctx.coordTol, ctx.strict)) {
        const consumed = matchNumberExpansion({
          numberOp: wOps[j], numberSide: 'web', numberIndex: j,
          imageOps: nOps, imageStart: i + 1, tick: ctx.tick,
          coordTol: ctx.coordTol, alphaTol: ctx.alphaTol, sink: ctx.sink, summary: ctx.summary, strict: ctx.strict,
        });
        if (consumed > 0) {
          ctx.sink.push({
            category: 'z_order_swap', tick: ctx.tick, kind: 'number', formId: wOps[j]?.formId ?? null,
            nativeIndex: i, webIndex: j,
            nativeValue: { index: i, secondIndex: i + 1, identity: strongIdentity(nOps[i]) },
            webValue: { index: j, secondIndex: j + 1, identity: strongIdentity(wOps[j]) },
            message: `z-order swap at native[${i}]/web[${j}]: '${strongIdentity(nOps[i])}' and '${strongIdentity(nOps[i + 1])}' appear in swapped order`,
          });
          pair(i, j + 1);
          i += 1 + consumed;
          j += 2;
          continue;
        }
      }
      // Direct forward: native number -> web digit images at j.
      if (nOps[i]?.kind === 'number' && wOps[j]?.kind === 'image') {
        const seq = deriveNumberSequences(nOps[i]);
        const nextMatchesWeb = Boolean(seq.primary) && i + 1 < n
          && strongIdentity(nOps[i + 1]) === strongIdentity(wOps[j])
          && !digitImageMatches(wOps[j], seq.primary[0], seq.baseImg)
          && !seq.alternatives.some((alt) => digitImageMatches(wOps[j], alt[0], seq.baseImg));
        if (!nextMatchesWeb) {
          const consumed = matchNumberExpansion({
            numberOp: nOps[i], numberSide: 'native', numberIndex: i,
            imageOps: wOps, imageStart: j, tick: ctx.tick,
            coordTol: ctx.coordTol, alphaTol: ctx.alphaTol, sink: ctx.sink, summary: ctx.summary, strict: ctx.strict,
          });
          if (consumed > 0) {
            i += 1;
            j += consumed;
            continue;
          }
        }
      }
      // Direct reverse: web number -> native digit images at i.
      if (wOps[j]?.kind === 'number' && nOps[i]?.kind === 'image') {
        const seq = deriveNumberSequences(wOps[j]);
        const nextMatchesNative = Boolean(seq.primary) && j + 1 < m
          && strongIdentity(nOps[i]) === strongIdentity(wOps[j + 1])
          && !digitImageMatches(nOps[i], seq.primary[0], seq.baseImg)
          && !seq.alternatives.some((alt) => digitImageMatches(nOps[i], alt[0], seq.baseImg));
        if (!nextMatchesNative) {
          const consumed = matchNumberExpansion({
            numberOp: wOps[j], numberSide: 'web', numberIndex: j,
            imageOps: nOps, imageStart: i, tick: ctx.tick,
            coordTol: ctx.coordTol, alphaTol: ctx.alphaTol, sink: ctx.sink, summary: ctx.summary, strict: ctx.strict,
          });
          if (consumed > 0) {
            i += consumed;
            j += 1;
            continue;
          }
        }
      }
    }
    // 1-to-N multiline text: one native paragraph op matches k >= 2
    // consecutive web per-line text ops (unless the next native op is
    // the one matching web[j], i.e. a swap/resync case).
    if (i < n && j < m && nOps[i]?.kind === 'text' && wOps[j]?.kind === 'text'
      && !(i + 1 < n && strongIdentity(nOps[i + 1]) === strongIdentity(wOps[j]))) {
      const consumedText = matchMultilineText({
        nOp: nOps[i], nIndex: i, wOps, wStart: j, tick: ctx.tick,
        coordTol: ctx.coordTol, alphaTol: ctx.alphaTol, sink: ctx.sink, summary: ctx.summary, strict: ctx.strict,
      });
      if (consumedText > 0) {
        i += 1;
        j += consumedText;
        continue;
      }
    }
    // Adjacent Z-order inversion: native[i], native[i+1] appear swapped in web.
    if (i < n && j < m) {
      const sw = swapped(i, j);
      if (sw.adjacentSwap) {
        ctx.sink.push({
          category: 'z_order_swap',
          tick: ctx.tick,
          kind: nOps[i]?.kind ?? null,
          formId: nOps[i]?.formId ?? null,
          nativeIndex: i,
          webIndex: j,
          nativeValue: { index: i, secondIndex: i + 1, identity: strongIdentity(nOps[i]) },
          webValue: { index: j, secondIndex: j + 1, identity: strongIdentity(wOps[j]) },
          message: `z-order swap at native[${i}]/web[${j}]: '${strongIdentity(nOps[i])}' and '${strongIdentity(nOps[i + 1])}' appear in swapped order`,
        });
        pair(i, j + 1);
        pair(i + 1, j);
        i += 2;
        j += 2;
        continue;
      }
    }
    if (i < n && j < m) {
      const compatible = kindsEqual ? (nOps[i]?.kind ?? null) === (wOps[j]?.kind ?? null) : looselyCompatible(nOps[i], wOps[j]);
      if (compatible) {
        pair(i, j);
        i += 1;
        j += 1;
        continue;
      }
    }
    // Web-only op before the next match -> extra_op.
    if (j < m && (i >= n || looselyCompatible(nOps[i], wOps[j + 1]))) {
      ctx.sink.push({
        category: 'extra_op', tick: ctx.tick, kind: wOps[j]?.kind ?? null, formId: wOps[j]?.formId ?? null,
        nativeIndex: null, webIndex: j, nativeValue: null, webValue: wOps[j],
        message: `extra web op at [${j}] (${wOps[j]?.kind}, form ${String(wOps[j]?.formId)}): no matching native op`,
      });
      j += 1;
      continue;
    }
    // Native-only op before the next match -> missing_op.
    if (i < n && (j >= m || looselyCompatible(nOps[i + 1], wOps[j]))) {
      ctx.sink.push({
        category: 'missing_op', tick: ctx.tick, kind: nOps[i]?.kind ?? null, formId: nOps[i]?.formId ?? null,
        nativeIndex: i, webIndex: null, nativeValue: nOps[i], webValue: null,
        message: `missing native op at [${i}] (${nOps[i]?.kind}, form ${String(nOps[i]?.formId)}): not drawn by web`,
      });
      i += 1;
      continue;
    }
    // No lookahead match on either side: report both and resync positionally.
    if (i < n && j < m) {
      ctx.sink.push({
        category: 'missing_op', tick: ctx.tick, kind: nOps[i]?.kind ?? null, formId: nOps[i]?.formId ?? null,
        nativeIndex: i, webIndex: null, nativeValue: nOps[i], webValue: null,
        message: `missing native op at [${i}] (${nOps[i]?.kind}, form ${String(nOps[i]?.formId)}): not drawn by web`,
      });
      ctx.sink.push({
        category: 'extra_op', tick: ctx.tick, kind: wOps[j]?.kind ?? null, formId: wOps[j]?.formId ?? null,
        nativeIndex: null, webIndex: j, nativeValue: null, webValue: wOps[j],
        message: `extra web op at [${j}] (${wOps[j]?.kind}, form ${String(wOps[j]?.formId)}): no matching native op`,
      });
      i += 1;
      j += 1;
      continue;
    }
    if (i < n) {
      ctx.sink.push({
        category: 'missing_op', tick: ctx.tick, kind: nOps[i]?.kind ?? null, formId: nOps[i]?.formId ?? null,
        nativeIndex: i, webIndex: null, nativeValue: nOps[i], webValue: null,
        message: `missing native op at [${i}] (${nOps[i]?.kind}, form ${String(nOps[i]?.formId)}): not drawn by web`,
      });
      i += 1;
      continue;
    }
    ctx.sink.push({
      category: 'extra_op', tick: ctx.tick, kind: wOps[j]?.kind ?? null, formId: wOps[j]?.formId ?? null,
      nativeIndex: null, webIndex: j, nativeValue: null, webValue: wOps[j],
      message: `extra web op at [${j}] (${wOps[j]?.kind}, form ${String(wOps[j]?.formId)}): no matching native op`,
    });
    j += 1;
  }
}

/**
 * Observable game-request kinds compared in `reqs` (everything else is
 * host/JNI noise). Covers the visual-adjacent `audio` / `form_open` /
 * `form_close` kinds plus every canonical non-visual event kind, so
 * multi-frame event timelines (sounds, BGM, voice, vibration, screen
 * effects, state changes) are first-class compared citizens.
 */
export const OBSERVABLE_REQ_KINDS = Object.freeze([
  'audio',
  'ui_sound_str',
  'option_sound_str',
  'ch_play_sound',
  'ch_stop_sound',
  'ch_stop_all',
  'evt_change_vol',
  'save_game',
  'load_game',
  'ui_sound',
  'option_sound',
  'bgm_play',
  'bgm_stop',
  'voice_play',
  'evt_sound',
  'vib_play',
  'vib_stop',
  'form_open',
  'form_close',
  'screenfx_state',
  'state_change',
]);

export const OBSERVABLE_REQ_SET = new Set(OBSERVABLE_REQ_KINDS);
export const OBSERVABLE_REQ_ALIASES = Object.freeze({
  uisound: 'ui_sound',
  uisoundstr: 'ui_sound_str',
  optionsoundstr: 'option_sound_str',
  chplaysound: 'ch_play_sound',
  chstopsound: 'ch_stop_sound',
  chstopall: 'ch_stop_all',
  evtchangevol: 'evt_change_vol',
  savegame: 'save_game',
  loadgame: 'load_game',
  optionsound: 'option_sound',
  optionssound: 'option_sound',
  bgmplay: 'bgm_play',
  playbgm: 'bgm_play',
  bgmstop: 'bgm_stop',
  stopbgm: 'bgm_stop',
  voiceplay: 'voice_play',
  playvoice: 'voice_play',
  evtsound: 'evt_sound',
  eventsound: 'evt_sound',
  vibplay: 'vib_play',
  playvib: 'vib_play',
  vibrationplay: 'vib_play',
  vibstop: 'vib_stop',
  stopvib: 'vib_stop',
  vibrationstop: 'vib_stop',
  formopen: 'form_open',
  openform: 'form_open',
  formclose: 'form_close',
  closeform: 'form_close',
  screenfxstate: 'screenfx_state',
  screenfx: 'screenfx_state',
  statechange: 'state_change',
  changestate: 'state_change',
});

/** @param {unknown} req @returns {string | null} normalized req kind. */
export function observableReqKind(req) {
  let raw = null;
  if (typeof req === 'string') raw = req;
  else if (Array.isArray(req)) raw = req[0];
  else if (isPlainObject(req)) raw = req.kind ?? req.type ?? req.name ?? req.reqKind ?? req.request ?? req.op;
  if (raw === null || raw === undefined) return null;
  // String reqs may carry a `:payload` suffix (`"ui_sound:98"`); only the
  // kind prefix participates in observable-kind classification.
  const rawKind = String(raw).trim().split(':')[0];
  const normalized = rawKind.toLowerCase().replace(/[\s-]+/g, '_');
  return OBSERVABLE_REQ_ALIASES[normalized.replace(/_/g, '')] ?? normalized;
}

/** Whether a req entry is an observable game request (see OBSERVABLE_REQ_KINDS). */
export function isObservableReq(req) {
  const kind = observableReqKind(req);
  return kind !== null && OBSERVABLE_REQ_SET.has(kind);
}

/** Alias for isObservableReq. */
export function isObservableRequest(req) {
  return isObservableReq(req);
}

/** Filter a frame's reqs down to observable game requests, preserving order. */
export function filterObservableReqs(reqs) {
  return (Array.isArray(reqs) ? reqs : []).filter((r) => isObservableReq(r));
}

/** Total observable reqs across every frame of a trace. */
export function countObservableReqs(frames) {
  let total = 0;
  for (const frame of Array.isArray(frames) ? frames : []) {
    total += filterObservableReqs(frame?.reqs).length;
  }
  return total;
}

/** Payload values of a req with its kind discriminator removed. */
function reqPayload(req) {
  if (Array.isArray(req)) return req.slice(1);
  if (typeof req === 'string') {
    const idx = req.indexOf(':');
    return idx >= 0 ? [req.slice(idx + 1)] : [];
  }
  if (isPlainObject(req)) {
    const out = {};
    for (const k of Object.keys(req)) {
      if (!['kind', 'type', 'name', 'reqKind', 'request', 'op'].includes(k)) out[k] = req[k];
    }
    return out;
  }
  return req ?? null;
}

function observableReqsEqual(a, b) {
  if (stableJson(a ?? null) === stableJson(b ?? null)) return true;
  if (observableReqKind(a) !== observableReqKind(b)) return false;
  const pa = reqPayload(a);
  const pb = reqPayload(b);
  if (isPlainObject(pa) && isPlainObject(pb)) return stableJson(pa) === stableJson(pb);
  const valuesOf = (p) => (isPlainObject(p)
    ? Object.keys(p).sort().map((k) => p[k])
    : (Array.isArray(p) ? p : [p]));
  return stableJson(valuesOf(pa)) === stableJson(valuesOf(pb));
}

/**
 * Compare per-frame `reqs` when both sides carry them, scoped ONLY to
 * observable game requests (see OBSERVABLE_REQ_KINDS): internal
 * host/JNI queries (font metrics, asset requests, ...) are filtered out
 * of both sides first so they can neither flag nor shift indices.
 */
export function compareReqs(nReqs, wReqs, tick, sink, pathPrefix = 'reqs') {
  const a = filterObservableReqs(nReqs);
  const b = filterObservableReqs(wReqs);
  const lim = Math.max(a.length, b.length);
  for (let r = 0; r < lim; r += 1) {
    if (!observableReqsEqual(a[r] ?? null, b[r] ?? null)) {
      sink.push({
        category: 'req_mismatch', tick, kind: observableReqKind(a[r] ?? b[r]) ?? null, formId: null,
        nativeIndex: r, webIndex: r, field: 'reqs', path: `${pathPrefix}[${r}]`,
        nativeValue: a[r] ?? null, webValue: b[r] ?? null,
        message: `req mismatch at tick ${String(tick)} ${pathPrefix}[${r}]: native=${JSON.stringify(a[r] ?? null)} web=${JSON.stringify(b[r] ?? null)}`,
      });
    }
  }
}

/** Compare `frame.forms` whenever either side provides the array. */
function compareFrameForms(nf, wf, tick, sink) {
  if (!Array.isArray(nf?.forms) && !Array.isArray(wf?.forms)) return;
  if (stableJson(nf?.forms ?? null) === stableJson(wf?.forms ?? null)) return;
  sink.push({
    category: 'field_mismatch', tick, kind: null, formId: null, nativeIndex: null, webIndex: null,
    field: 'forms', path: 'forms',
    nativeValue: nf?.forms ?? null, webValue: wf?.forms ?? null,
    message: `frame forms mismatch at tick ${String(tick)}: native=${JSON.stringify(nf?.forms ?? null)} web=${JSON.stringify(wf?.forms ?? null)}`,
  });
}

/**
 * Compare per-frame `reqs` without ever silently skipping a missing
 * array: absent `reqs` reads as `[]` whenever either side carries the
 * array, and in `requireEvents` mode an omitted array is itself a
 * `req_mismatch`.
 */
function compareFrameReqs(nf, wf, tick, sink, requireEvents) {
  const nHas = Array.isArray(nf?.reqs);
  const wHas = Array.isArray(wf?.reqs);
  if (requireEvents && (!nHas || !wHas)) {
    sink.push({
      category: 'req_mismatch', tick, kind: null, formId: null, nativeIndex: null, webIndex: null,
      field: 'reqs', path: 'reqs',
      nativeValue: nHas ? nf.reqs : null, webValue: wHas ? wf.reqs : null,
      message: `frame reqs array missing at tick ${String(tick)} (requireEvents): native ${nHas ? 'present' : 'absent'} web ${wHas ? 'present' : 'absent'}`,
    });
    return;
  }
  if (nHas || wHas) compareReqs(nf?.reqs ?? [], wf?.reqs ?? [], tick, sink);
}

/** In requireEvents mode a paired frame with zero ops on both sides is vacuous. */
function checkEmptyPairedFrame(nOps, wOps, tick, sink, requireEvents) {
  if (!requireEvents || nOps.length !== 0 || wOps.length !== 0) return;
  sink.push({
    category: 'missing_events', tick, kind: null, formId: null, nativeIndex: null, webIndex: null,
    field: 'ops', path: 'ops', nativeValue: 0, webValue: 0,
    message: `requireEvents: paired frame at tick ${String(tick)} has 0 ops on both sides (empty frame cannot pass vacuously)`,
  });
}

/** Compare one positionally paired frame: ops, forms, reqs, emptiness. */
function comparePairedFrame(nf, wf, tick, ctx) {
  ctx.summary.framesCompared += 1;
  const nOps = Array.isArray(nf?.ops) ? nf.ops : [];
  const wOps = Array.isArray(wf?.ops) ? wf.ops : [];
  compareOps(nOps, wOps, { tick, coordTol: ctx.coordTol, alphaTol: ctx.alphaTol, sink: ctx.sink, summary: ctx.summary, strict: ctx.strict });
  compareFrameForms(nf, wf, tick, ctx.sink);
  compareFrameReqs(nf, wf, tick, ctx.sink, ctx.requireEvents);
  checkEmptyPairedFrame(nOps, wOps, tick, ctx.sink, ctx.requireEvents);
}

/**
 * Top-level `trace.reqs` sealing (active in requireEvents mode or
 * whenever either trace carries the array): the concatenation of each
 * side's frame reqs must be the suffix of its observable top-level
 * reqs (pre-first-frame reqs are legitimate; a frame req silently
 * drained from the top level breaks the suffix), and the two
 * top-level arrays must match each other.
 */
function checkTraceLevelReqs(nativeTrace, webTrace, nFrames, wFrames, requireEvents, sink) {
  const nTop = Array.isArray(nativeTrace?.reqs) ? nativeTrace.reqs : null;
  const wTop = Array.isArray(webTrace?.reqs) ? webTrace.reqs : null;
  if (!requireEvents && !nTop && !wTop) return;
  const checkSide = (top, frames, side) => {
    if (!top) return;
    const concat = [];
    for (const f of frames) if (Array.isArray(f?.reqs)) concat.push(...f.reqs);
    // Frame reqs must be the SUFFIX of the top-level observable reqs:
    // native traces legitimately carry pre-first-frame reqs (the
    // initial form_open) ahead of the concatenated frame reqs, but a
    // frame req drained from the top level breaks the suffix match.
    const topObs = filterObservableReqs(top);
    const concatObs = filterObservableReqs(concat);
    const suffixOk = topObs.length >= concatObs.length
      && stableJson(topObs.slice(topObs.length - concatObs.length)) === stableJson(concatObs);
    if (!suffixOk) {
      sink.push({
        category: 'req_mismatch', tick: null, kind: null, formId: null, nativeIndex: null, webIndex: null,
        field: 'reqs', path: 'trace.reqs',
        nativeValue: side === 'native' ? top : null, webValue: side === 'web' ? top : null,
        message: `${side} trace.reqs does not match concatenated frame reqs (reqs drained/dropped): trace.reqs=${JSON.stringify(top)} frame reqs=${JSON.stringify(concat)}`,
      });
    }
  };
  checkSide(nTop, nFrames, 'native');
  checkSide(wTop, wFrames, 'web');
  if (nTop || wTop) compareReqs(nTop ?? [], wTop ?? [], null, sink, 'trace.reqs');
}

/**
 * Trace-level metadata checks: blocked status, trace format on both
 * sides, and scenario identity. Returns the blocked flag.
 * @param {any} nativeTrace @param {any} webTrace @param {DiagSink} sink
 * @returns {boolean}
 */
function checkTraceMetadata(nativeTrace, webTrace, sink) {
  const blocked = nativeTrace?.status === 'blocked' || webTrace?.status === 'blocked';
  if (blocked) {
    sink.push({
      category: 'blocked_scenario', tick: null, kind: null, formId: null, nativeIndex: null, webIndex: null,
      nativeValue: nativeTrace?.status ?? null, webValue: webTrace?.status ?? null,
      message: `trace blocked: native status=${String(nativeTrace?.status)} web status=${String(webTrace?.status)}`,
    });
  }
  for (const [side, trace] of [['native', nativeTrace], ['web', webTrace]]) {
    if (trace && trace.format !== undefined && trace.format !== TRACE_FORMAT) {
      sink.push({
        category: 'trace_mismatch', tick: null, kind: null, formId: null, nativeIndex: null, webIndex: null,
        field: 'format', path: 'format',
        nativeValue: side === 'native' ? trace.format : (nativeTrace?.format ?? null),
        webValue: side === 'web' ? trace.format : (webTrace?.format ?? null),
        message: `${side} trace format '${String(trace.format)}' is not '${TRACE_FORMAT}'`,
      });
    }
  }
  if (nativeTrace?.scenario && webTrace?.scenario && nativeTrace.scenario !== webTrace.scenario) {
    sink.push({
      category: 'trace_mismatch', tick: null, kind: null, formId: null, nativeIndex: null, webIndex: null,
      field: 'scenario', path: 'scenario',
      nativeValue: nativeTrace.scenario, webValue: webTrace.scenario,
      message: `scenario mismatch: native='${nativeTrace.scenario}' web='${webTrace.scenario}'`,
    });
  }
  return blocked;
}

/**
 * Count missed inputs on both traces into the summary and, when
 * `rejectMissedInputs` is set, emit one `missed_input` diagnostic per
 * missed entry.
 * @param {any} nativeTrace @param {any} webTrace @param {DiagSink} sink
 * @param {Record<string, any>} summary @param {boolean} rejectMissedInputs
 */
function recordMissedInputs(nativeTrace, webTrace, sink, summary, rejectMissedInputs) {
  const missedNative = collectMissedInputs(nativeTrace);
  const missedWeb = collectMissedInputs(webTrace);
  summary.missedInputsNative = missedNative.length;
  summary.missedInputsWeb = missedWeb.length;
  if (!rejectMissedInputs) return;
  /** @type {Array<[string, Array<{tick: any, x: any, y: any, hitTested: boolean, scope: string}>]>} */
  const sides = [['native', missedNative], ['web', missedWeb]];
  for (const [side, missed] of sides) {
    for (const entry of missed) {
      sink.push({
        category: 'missed_input', tick: entry.tick ?? null, kind: null, formId: null,
        nativeIndex: null, webIndex: null,
        field: 'hitTested', path: 'inputs', scope: entry.scope,
        nativeValue: side === 'native' ? entry : null,
        webValue: side === 'web' ? entry : null,
        message: `missed input (${side} trace, scope=${entry.scope}): input at tick ${String(entry.tick ?? null)} x=${String(entry.x ?? null)} y=${String(entry.y ?? null)} was not hit-tested (hitTested=false)`,
      });
    }
  }
}

/**
 * Event-timeline requirements: >= 2 frames and > 0 observable reqs on
 * both sides, so a single settled (or empty) frame never passes.
 * @param {any[]} nFrames @param {any[]} wFrames
 * @param {Record<string, any>} summary @param {DiagSink} sink @param {boolean} requireEvents
 */
function checkRequiredEvents(nFrames, wFrames, summary, sink, requireEvents) {
  if (!requireEvents) return;
  if (!(nFrames.length >= 2 && wFrames.length >= 2)) {
    sink.push({
      category: 'missing_events', tick: null, kind: null, formId: null, nativeIndex: null, webIndex: null,
      field: 'frameCount', path: 'frames.length',
      nativeValue: nFrames.length, webValue: wFrames.length,
      message: `requireEvents: expected >= 2 frames on both sides, got native=${nFrames.length} web=${wFrames.length}`,
    });
  }
  if (!(summary.observableReqsNative > 0 && summary.observableReqsWeb > 0)) {
    sink.push({
      category: 'missing_events', tick: null, kind: null, formId: null, nativeIndex: null, webIndex: null,
      field: 'reqs', path: 'reqs',
      nativeValue: summary.observableReqsNative, webValue: summary.observableReqsWeb,
      message: `requireEvents: expected > 0 observable reqs on both sides, got native=${summary.observableReqsNative} web=${summary.observableReqsWeb}`,
    });
  }
}

/**
 * Pair and compare frames: a single settled frame on both sides pairs
 * positionally ignoring tick numbers; multi-frame traces pair
 * positionally with strict tick equality, and unpaired trailing
 * frames are timing mismatches.
 * @param {any[]} nFrames @param {any[]} wFrames @param {DiagSink} sink @param {any} frameCtx
 */
function compareTraceFrames(nFrames, wFrames, sink, frameCtx) {
  if (nFrames.length === 1 && wFrames.length === 1) {
    const nf = nFrames[0];
    const wf = wFrames[0];
    comparePairedFrame(nf, wf, nf?.tick ?? wf?.tick ?? null, frameCtx);
    return;
  }
  const paired = Math.min(nFrames.length, wFrames.length);
  for (let i = 0; i < paired; i += 1) {
    const nf = nFrames[i];
    const wf = wFrames[i];
    const nTick = nf?.tick ?? null;
    const wTick = wf?.tick ?? null;
    if (nTick !== wTick) {
      sink.push({
        category: 'frame_timing_mismatch', tick: nTick, kind: null, formId: null, nativeIndex: i, webIndex: i,
        field: 'tick', path: `frames[${i}].tick`,
        nativeValue: nTick, webValue: wTick,
        message: `frame order/tick mismatch at frames[${i}]: native tick=${String(nTick)} web tick=${String(wTick)} (multi-frame traces pair positionally)`,
      });
      continue;
    }
    comparePairedFrame(nf, wf, nTick, frameCtx);
  }
  for (let i = paired; i < nFrames.length; i += 1) {
    sink.push({
      category: 'frame_timing_mismatch', tick: nFrames[i]?.tick ?? null, kind: null, formId: null, nativeIndex: i, webIndex: null,
      field: 'tick', path: `frames[${i}].tick`,
      nativeValue: nFrames[i]?.tick ?? null, webValue: null,
      message: `frame at frames[${i}] tick ${String(nFrames[i]?.tick ?? null)} present in native trace but missing in web trace`,
    });
  }
  for (let i = paired; i < wFrames.length; i += 1) {
    sink.push({
      category: 'frame_timing_mismatch', tick: wFrames[i]?.tick ?? null, kind: null, formId: null, nativeIndex: null, webIndex: i,
      field: 'tick', path: `frames[${i}].tick`,
      nativeValue: null, webValue: wFrames[i]?.tick ?? null,
      message: `frame at frames[${i}] tick ${String(wFrames[i]?.tick ?? null)} present in web trace but missing in native trace`,
    });
  }
}

/**
 * Fold the diagnostic sink counts into the trace summary aliases.
 * @param {Record<string, any>} summary @param {DiagSink} sink
 */
function finalizeTraceSummary(summary, sink) {
  summary.byCategory = { ...sink.counts };
  summary.totalDiagnostics = sink.total;
  summary.matchedOps = summary.matchedOps || 0;
  summary.matchedNativeOps = summary.matchedOps;
  summary.pairedOps = summary.opsCompared;
  summary.missingOps = sink.counts.missing_op || 0;
  summary.missingNativeOps = summary.missingOps;
  summary.extraOps = sink.counts.extra_op || 0;
  summary.extraWebOps = summary.extraOps;
  summary.zOrderSwaps = sink.counts.z_order_swap || 0;
  summary.fieldMismatches = sink.counts.field_mismatch || 0;
  summary.frameTimingMismatches = sink.counts.frame_timing_mismatch || 0;
  summary.reqMismatches = sink.counts.req_mismatch || 0;
  summary.missingEvents = sink.counts.missing_events || 0;
  summary.missedInputs = sink.counts.missed_input || 0;
  summary.topDiffSamples = sink.list.slice(0, 3);
  summary.diffSamples = summary.topDiffSamples;
}

/**
 * Compare a native `rop6-draw-trace-v1` trace against its web counterpart.
 *
 * @param {any} nativeTrace
 * @param {any} webTrace
 * @param {{coordTol?: number, alphaTol?: number, maxDiagnostics?: number, requireEvents?: boolean, strict?: boolean, rejectMissedInputs?: boolean, reportOnly?: boolean}} [opts]
 * @returns {{ok: boolean, scenario: string | null, blocked: boolean,
 *   summary: Record<string, unknown>, diagnostics: any[], diagnosticsTruncated: boolean}}
 */
export function compareTraces(nativeTrace, webTrace, opts = {}) {
  const coordTol = Number.isFinite(opts.coordTol) ? Math.max(0, opts.coordTol) : 0;
  // Strict is ON by default; only an explicit `{ strict: false }` disables it.
  const strict = opts.strict !== false;
  // Strict mode with no explicitly supplied alpha tolerance means exact
  // alpha (0); explicitly non-strict callers keep the historical default of 2.
  const alphaTol = Number.isFinite(opts.alphaTol) ? Math.max(0, opts.alphaTol) : (strict ? 0 : 2);
  const maxDiagnostics = Number.isInteger(opts.maxDiagnostics) && opts.maxDiagnostics > 0 ? opts.maxDiagnostics : 500;
  const requireEvents = Boolean(opts.requireEvents);
  // Rejecting missed inputs is ON by default; only explicit `false` opts out.
  const rejectMissedInputs = opts.rejectMissedInputs !== false;
  // Report-only only records the flag (and controls the CLI exit code);
  // it never alters the comparison outcome `ok`.
  const reportOnly = Boolean(opts.reportOnly);
  const sink = new DiagSink(maxDiagnostics);
  const scenario = nativeTrace?.scenario ?? webTrace?.scenario ?? null;
  /** @type {Record<string, any>} */
  const summary = {
    scenario,
    coordTol,
    alphaTol,
    framesNative: Array.isArray(nativeTrace?.frames) ? nativeTrace.frames.length : 0,
    framesWeb: Array.isArray(webTrace?.frames) ? webTrace.frames.length : 0,
    framesCompared: 0,
    opsNative: 0,
    opsWeb: 0,
    opsCompared: 0,
    matchedOps: 0,
    matchedWebOps: 0,
    digitOpsMatched: 0,
    numberOpsCompared: 0,
    numberOpsMatched: 0,
    requireEvents,
    strict,
    rejectMissedInputs,
    reportOnly,
    missedInputsNative: 0,
    missedInputsWeb: 0,
    missedInputs: 0,
    observableReqsNative: 0,
    observableReqsWeb: 0,
    missingEvents: 0,
    byCategory: {},
  };

  const blocked = checkTraceMetadata(nativeTrace, webTrace, sink);

  const nFrames = Array.isArray(nativeTrace?.frames) ? nativeTrace.frames : [];
  const wFrames = Array.isArray(webTrace?.frames) ? webTrace.frames : [];
  for (const f of nFrames) summary.opsNative += Array.isArray(f?.ops) ? f.ops.length : 0;
  for (const f of wFrames) summary.opsWeb += Array.isArray(f?.ops) ? f.ops.length : 0;
  summary.observableReqsNative = countObservableReqs(nFrames);
  summary.observableReqsWeb = countObservableReqs(wFrames);
  // Missed inputs are always counted (0 when absent) so Wave 0 can measure
  // native goldens; they only become diagnostics under rejectMissedInputs.
  recordMissedInputs(nativeTrace, webTrace, sink, summary, rejectMissedInputs);

  if (nFrames.length !== wFrames.length) {
    sink.push({
      category: 'frame_timing_mismatch', tick: null, kind: null, formId: null, nativeIndex: null, webIndex: null,
      field: 'frameCount', path: 'frames.length',
      nativeValue: nFrames.length, webValue: wFrames.length,
      message: `frame count mismatch: native=${nFrames.length} web=${wFrames.length}`,
    });
  }

  // Event-timeline mode: a single settled frame (or no observable reqs
  // at all, e.g. two empty `reqs: []` arrays) must never falsely pass.
  checkRequiredEvents(nFrames, wFrames, summary, sink, requireEvents);

  const frameCtx = { coordTol, alphaTol, sink, summary, requireEvents, strict };
  compareTraceFrames(nFrames, wFrames, sink, frameCtx);
  checkTraceLevelReqs(nativeTrace, webTrace, nFrames, wFrames, requireEvents, sink);

  finalizeTraceSummary(summary, sink);

  return {
    ok: sink.total === 0 && !blocked,
    scenario,
    blocked,
    summary,
    diagnostics: sink.list,
    diagnosticsTruncated: sink.list.length < sink.total,
  };
}

// ---------------------------------------------------------------------------
// mandatory self-canary
// ---------------------------------------------------------------------------

function buildCanaryBaseline() {
  return {
    format: TRACE_FORMAT,
    scenario: 'collection_main',
    mode: 'session',
    viewport: [1280, 768],
    source: 'native-unicorn',
    status: 'ok',
    inputs: [{ tick: 0, x: 480, y: 320, hitTested: true }],
    frames: [
      {
        tick: 0,
        forms: [56],
        ops: [
          { kind: 'rect', formId: null, box: [0, 0, 1280, 768], color: '#000000', alpha: 180, clip: null },
          { kind: 'sprite', formId: 56, setNo: 1128, dataIdx: 1, cutIdx: 0, x: 204, y: 396, w: 439, h: 179, alpha: 255, blend: 0, flip: 0, clip: null },
          { kind: 'image', formId: 43, setNo: 1183, imgNo: 10, x: 120, y: 24, w: 16, h: 22, srcRect: null, alpha: 255, blend: 'source-over', flip: false, align: 0, clip: null },
          { kind: 'text', formId: 31, text: '회색도시', box: [376, 5, 65, 140], align: 0, fontSlot: 2, color: '#f2fa18', outlineColor: '#000000', alpha: 255, clip: null },
          { kind: 'number', formId: 43, setNo: 999, baseImg: 10, value: 42, digits: 2, align: 1, leadingZero: false, box: [400, 100, 24, 20], clip: [400, 100, 24, 20], alpha: 255, blend: 'source-over', flip: false },
          { kind: 'image', formId: 43, setNo: 999, imgNo: 14, x: 400, y: 100, w: 12, h: 20, srcRect: [48, 0, 12, 20], alpha: 255, blend: 'source-over', flip: false, align: 0, clip: null },
          { kind: 'image', formId: 43, setNo: 999, imgNo: 12, x: 412, y: 100, w: 12, h: 20, srcRect: [24, 0, 12, 20], alpha: 255, blend: 'source-over', flip: false, align: 0, clip: null },
          { kind: 'sprite', formId: 20, setNo: 900, dataIdx: 1, cutIdx: 0, x: 300, y: 380, w: 200, h: 300, alpha: 255, blend: 0, flip: 0, clip: null },
          { kind: 'sprite', formId: 20, setNo: 900, dataIdx: 2, cutIdx: 0, x: 300, y: 380, w: 200, h: 300, alpha: 255, blend: 0, flip: 0, clip: null },
          { kind: 'sprite', formId: 1, setNo: 950, dataIdx: 0, cutIdx: 0, x: 100, y: 100, w: 640, h: 360, alpha: 255, blend: 0, flip: 0, clip: null },
          { kind: 'sprite', formId: 25, setNo: 940, dataIdx: 0, cutIdx: 0, x: 641, y: 200, w: 100, h: 50, alpha: 255, blend: 0, flip: 0, clip: null },
          { kind: 'text', formId: 20, text: '코스튬 이름', box: [200, 600, 200, 28], align: 0, fontSlot: 2, color: '#ff3355', outlineColor: '#000000', alpha: 255, clip: null },
          { kind: 'text', formId: 31, text: 'First line\nSecond line', box: [100, 200, 300, 28], align: 0, fontSlot: 1, color: '#ffffff', outlineColor: '#000000', alpha: 255, blend: 'source-over', clip: null },
        ],
        reqs: [['bgm_play', 1], ['ui_sound', 98], ['ui_sound_str', 'click_ok'], ['ch_play_sound', 2, 7, 0, 100]],
      },
      {
        tick: 137,
        forms: [56],
        ops: [
          { kind: 'sprite', formId: 56, setNo: 1128, dataIdx: 1, cutIdx: 1, x: 204, y: 396, w: 439, h: 179, alpha: 255, blend: 0, flip: 0, clip: null },
        ],
        reqs: [['form_close', 44]],
      },
      {
        tick: 138,
        forms: [56],
        ops: [
          { kind: 'sprite', formId: 56, setNo: 1128, dataIdx: 1, cutIdx: 2, x: 200, y: 380, w: 439, h: 179, alpha: 250, blend: 0, flip: 0, clip: null },
          { kind: 'text', formId: 31, text: 'staging', box: [10, 10, 200, 30], align: 0, fontSlot: 1, color: '#ffffff', outlineColor: '#000000', alpha: 255, clip: null },
        ],
        reqs: [{ kind: 'audio', id: 'staging-sting' }, ['vib_play', 100]],
      },
    ],
  };
}

function findCanaryOp(trace, pred) {
  for (const frame of trace.frames) {
    const idx = (frame.ops || []).findIndex(pred);
    if (idx >= 0) return { frame, idx, op: frame.ops[idx] };
  }
  return null;
}

function findCanaryReq(trace, pred) {
  for (const frame of trace.frames) {
    const reqs = Array.isArray(frame.reqs) ? frame.reqs : [];
    const idx = reqs.findIndex(pred);
    if (idx >= 0) return { frame, idx, req: reqs[idx] };
  }
  return null;
}

/**
 * Rewrite the web side of the canary multiline text op into its two
 * wrapped per-line ops (the shape the real web tracer emits) and return
 * both line ops for further corruption.
 */
function splitCanaryMultiline(web) {
  const hit = findCanaryOp(web, (op) => op.kind === 'text'
    && typeof op.text === 'string' && op.text.includes('First line'));
  if (!hit) throw new Error('canary setup: multiline text op not found');
  const base = hit.op;
  const line1 = {
    kind: 'text', formId: base.formId, text: 'First line', box: [100, 200, 150, 28],
    align: 'left', fontSlot: base.fontSlot, color: base.color, outlineColor: base.outlineColor,
    alpha: 255, blend: 'source-over', clip: null,
  };
  const line2 = {
    kind: 'text', formId: base.formId, text: 'Second line', box: [100, 228, 160, 28],
    align: 'left', fontSlot: base.fontSlot, color: base.color, outlineColor: base.outlineColor,
    alpha: 255, blend: 'source-over', clip: null,
  };
  hit.frame.ops.splice(hit.idx, 1, line1, line2);
  return { line1, line2 };
}

/**
 * Core synthetic fault injections for the mandatory self-canary; every
 * one MUST be caught. Cases run with the default (strict) comparison
 * options unless a case carries explicit `compareOpts`.
 */
const CANARY_CASES_CORE = [
    {
      name: 'sprite_data_idx_off_by_one',
      expectedCategory: 'field_mismatch',
      expectedField: 'dataIdx',
      inject(web) {
        const hit = findCanaryOp(web, (op) => op.kind === 'sprite' && op.setNo === 1128 && op.dataIdx === 1);
        if (!hit) throw new Error('canary setup: sprite 1128:1 not found');
        hit.op.dataIdx = 0;
      },
    },
    {
      name: 'coord_shift_4px',
      expectedCategory: 'field_mismatch',
      expectedField: 'x',
      inject(web) {
        const hit = findCanaryOp(web, (op) => op.kind === 'sprite' && op.x === 204);
        if (!hit) throw new Error('canary setup: sprite x=204 not found');
        hit.op.x = 208;
      },
    },
    {
      name: 'abgr_channel_swap',
      expectedCategory: 'field_mismatch',
      expectedField: 'color',
      inject(web) {
        const hit = findCanaryOp(web, (op) => op.kind === 'text' && op.color === '#f2fa18');
        if (!hit) throw new Error('canary setup: text #f2fa18 not found');
        hit.op.color = '#18faf2';
      },
    },
    {
      name: 'z_order_swap',
      expectedCategory: 'z_order_swap',
      expectedField: null,
      inject(web) {
        const frame = web.frames.find((f) => f.tick === 0);
        if (!frame || frame.ops.length < 3) throw new Error('canary setup: tick 0 frame not found');
        const tmp = frame.ops[1];
        frame.ops[1] = frame.ops[2];
        frame.ops[2] = tmp;
      },
    },
    {
      name: 'staging_tick_off_by_one',
      expectedCategory: 'frame_timing_mismatch',
      expectedField: null,
      inject(web) {
        const frame = web.frames.find((f) => f.tick === 138);
        if (!frame) throw new Error('canary setup: tick 138 frame not found');
        frame.tick = 137;
      },
    },
    {
      name: 'missing_ui_sound',
      expectedCategory: 'req_mismatch',
      expectedField: 'reqs',
      inject(web) {
        const hit = findCanaryReq(web, (req) => Array.isArray(req) && req[0] === 'ui_sound' && req[1] === 98);
        if (!hit) throw new Error('canary setup: ["ui_sound",98] req not found');
        hit.frame.reqs.splice(hit.idx, 1);
      },
    },
    {
      name: 'wrong_bgm_id',
      expectedCategory: 'req_mismatch',
      expectedField: 'reqs',
      inject(web) {
        const hit = findCanaryReq(web, (req) => Array.isArray(req) && req[0] === 'bgm_play' && req[1] === 1);
        if (!hit) throw new Error('canary setup: ["bgm_play",1] req not found');
        hit.req[1] = 2;
      },
    },
    {
      name: 'missing_form_close',
      expectedCategory: 'req_mismatch',
      expectedField: 'reqs',
      inject(web) {
        const hit = findCanaryReq(web, (req) => Array.isArray(req) && req[0] === 'form_close' && req[1] === 44);
        if (!hit) throw new Error('canary setup: ["form_close",44] req not found');
        hit.frame.reqs.splice(hit.idx, 1);
      },
    },
    {
      name: 'missing_vib_event',
      expectedCategory: 'req_mismatch',
      expectedField: 'reqs',
      inject(web) {
        const hit = findCanaryReq(web, (req) => Array.isArray(req) && req[0] === 'vib_play' && req[1] === 100);
        if (!hit) throw new Error('canary setup: ["vib_play",100] req not found');
        hit.frame.reqs.splice(hit.idx, 1);
      },
    },
    {
      name: 'image_flip_mismatch',
      expectedCategory: 'field_mismatch',
      expectedField: 'flip',
      inject(web) {
        const hit = findCanaryOp(web, (op) => op.kind === 'image' && op.setNo === 1183 && op.imgNo === 10);
        if (!hit) throw new Error('canary setup: image 1183:10 not found');
        hit.op.flip = true;
      },
    },
    {
      name: 'number_digit_coord_and_alpha_corrupt',
      expectedCategory: 'field_mismatch',
      expectedField: 'x',
      inject(web) {
        const frame = web.frames.find((f) => f.tick === 0);
        if (!frame) throw new Error('canary setup: tick 0 frame not found');
        // Real web shape: digit images without the native number op.
        const numIdx = frame.ops.findIndex((op) => op.kind === 'number' && op.setNo === 999);
        if (numIdx < 0) throw new Error('canary setup: number 999 op not found');
        frame.ops.splice(numIdx, 1);
        const digit = frame.ops.find((op) => op.kind === 'image' && op.setNo === 999 && op.imgNo === 14);
        if (!digit) throw new Error('canary setup: digit image 999:14 not found');
        digit.x += 40;
        digit.y += 40;
        digit.alpha = 100;
      },
    },
    {
      name: 'multiline_alpha_blend_corrupt',
      expectedCategory: 'field_mismatch',
      expectedField: 'alpha',
      inject(web) {
        const { line1, line2 } = splitCanaryMultiline(web);
        line1.alpha = 100;
        line2.blend = 'multiply';
      },
    },
    {
      name: 'multiline_line2_coord_corrupt',
      expectedCategory: 'field_mismatch',
      expectedField: 'box',
      inject(web) {
        const { line2 } = splitCanaryMultiline(web);
        line2.box = [100, -5000, 160, 28];
      },
    },
    {
      name: 'text_missing_font_1px_clip',
      expectedCategory: 'field_mismatch',
      expectedField: 'clip',
      inject(web) {
        const hit = findCanaryOp(web, (op) => op.kind === 'text' && op.text === '회색도시');
        if (!hit) throw new Error('canary setup: text op not found');
        hit.op.clip = [hit.op.box[0], hit.op.box[1], hit.op.box[2], 1];
      },
    },
    {
      name: 'strict_alpha_off_by_two',
      expectedCategory: 'field_mismatch',
      expectedField: 'alpha',
      inject(web) {
        const hit = findCanaryOp(web, (op) => op.kind === 'sprite' && op.setNo === 1128 && op.alpha === 255);
        if (!hit) throw new Error('canary setup: sprite 1128 alpha=255 not found');
        hit.op.alpha = 253;
      },
    },
    {
      name: 'reversed_frame_order',
      expectedCategory: 'frame_timing_mismatch',
      expectedField: null,
      inject(web) {
        web.frames.reverse();
      },
    },
    {
      name: 'frame_forms_mismatch',
      expectedCategory: 'field_mismatch',
      expectedField: 'forms',
      inject(web) {
        const frame = web.frames.find((f) => f.tick === 0);
        if (!frame) throw new Error('canary setup: tick 0 frame not found');
        frame.forms = [999];
      },
    },
    {
      name: 'missing_frame_reqs_array',
      expectedCategory: 'req_mismatch',
      expectedField: 'reqs',
      compareOpts: { requireEvents: true },
      inject(web) {
        const frame = web.frames.find((f) => f.tick === 0);
        if (!frame) throw new Error('canary setup: tick 0 frame not found');
        delete frame.reqs;
      },
    },
    {
      name: 'zoom_vmla_bias_off_by_one',
      expectedCategory: 'field_mismatch',
      expectedField: 'x',
      inject(web) {
        const hit = findCanaryOp(web, (op) => op.kind === 'sprite' && op.setNo === 940);
        if (!hit) throw new Error('canary setup: zoom sprite 940 not found');
        hit.op.x += 1;
      },
    },
    {
      name: 'costume_layer_order_swap',
      expectedCategory: 'z_order_swap',
      expectedField: null,
      inject(web) {
        const frame = web.frames.find((f) => f.tick === 0);
        if (!frame) throw new Error('canary setup: tick 0 frame not found');
        const i1 = frame.ops.findIndex((op) => op.kind === 'sprite' && op.setNo === 900 && op.dataIdx === 1);
        const i2 = frame.ops.findIndex((op) => op.kind === 'sprite' && op.setNo === 900 && op.dataIdx === 2);
        if (i1 < 0 || i2 < 0) throw new Error('canary setup: costume layer ops 900:1/900:2 not found');
        const tmp = frame.ops[i1];
        frame.ops[i1] = frame.ops[i2];
        frame.ops[i2] = tmp;
      },
    },
    {
      name: 'slm_camera_offset_shift',
      expectedCategory: 'field_mismatch',
      expectedField: 'x',
      inject(web) {
        const hit = findCanaryOp(web, (op) => op.kind === 'sprite' && op.setNo === 950);
        if (!hit) throw new Error('canary setup: slm sprite 950 not found');
        hit.op.x += 16;
      },
    },
    {
      name: 'tag_color_palette_mismatch',
      expectedCategory: 'field_mismatch',
      expectedField: 'color',
      inject(web) {
        const hit = findCanaryOp(web, (op) => op.kind === 'text' && op.formId === 20 && op.color === '#ff3355');
        if (!hit) throw new Error('canary setup: costume tag text not found');
        hit.op.color = '#55ff33';
      },
    },
    {
      name: 'ui_sound_string_key_mismatch',
      expectedCategory: 'req_mismatch',
      expectedField: 'reqs',
      inject(web) {
        const hit = findCanaryReq(web, (req) => Array.isArray(req) && req[0] === 'ui_sound_str' && req[1] === 'click_ok');
        if (!hit) throw new Error('canary setup: ["ui_sound_str","click_ok"] req not found');
        hit.req[1] = 'click_ng';
      },
    },
    {
      name: 'ch_play_sound_bus_slot_mismatch',
      expectedCategory: 'req_mismatch',
      expectedField: 'reqs',
      inject(web) {
        const hit = findCanaryReq(web, (req) => Array.isArray(req) && req[0] === 'ch_play_sound' && req[1] === 2);
        if (!hit) throw new Error('canary setup: ["ch_play_sound",2,...] req not found');
        hit.req[1] = 3;
      },
    },
];

/**
 * Strict-default synthetic fault injections: these cases carry NO
 * `compareOpts`, so they prove the locked defaults themselves (strict
 * mode, zero tolerances, missed-input rejection) detect every fault.
 */
const CANARY_CASES_STRICT = [
    {
      name: 'coord_shift_1px',
      expectedCategory: 'field_mismatch',
      expectedField: 'x',
      inject(web) {
        const hit = findCanaryOp(web, (op) => op.kind === 'sprite' && op.setNo === 1128 && op.x === 204);
        if (!hit) throw new Error('canary setup: sprite 1128 x=204 not found');
        hit.op.x += 1;
      },
    },
    {
      name: 'alpha_off_by_one',
      expectedCategory: 'field_mismatch',
      expectedField: 'alpha',
      inject(web) {
        const hit = findCanaryOp(web, (op) => op.kind === 'sprite' && op.setNo === 1128 && op.alpha === 255);
        if (!hit) throw new Error('canary setup: sprite 1128 alpha=255 not found');
        hit.op.alpha = 254;
      },
    },
    {
      name: 'missed_input_rejected',
      expectedCategory: 'missed_input',
      expectedField: 'hitTested',
      inject(web) {
        if (!Array.isArray(web.inputs) || web.inputs.length === 0) throw new Error('canary setup: trace inputs not found');
        web.inputs[0].hitTested = false;
      },
    },
    {
      name: 'blend_mode_mismatch',
      expectedCategory: 'field_mismatch',
      expectedField: 'blend',
      inject(web) {
        const hit = findCanaryOp(web, (op) => op.kind === 'sprite' && op.setNo === 1128);
        if (!hit) throw new Error('canary setup: sprite 1128 not found');
        hit.op.blend = 'multiply';
      },
    },
    {
      name: 'strict_clip_1px',
      expectedCategory: 'field_mismatch',
      expectedField: 'clip',
      inject(web) {
        const hit = findCanaryOp(web, (op) => op.kind === 'sprite' && op.setNo === 1128);
        if (!hit) throw new Error('canary setup: sprite 1128 not found');
        hit.op.clip = [hit.op.x + 1, hit.op.y, hit.op.w, hit.op.h];
      },
    },
    {
      name: 'text_align_mismatch',
      expectedCategory: 'field_mismatch',
      expectedField: 'box',
      inject(web) {
        const hit = findCanaryOp(web, (op) => op.kind === 'text' && op.text === '회색도시');
        if (!hit) throw new Error('canary setup: text op not found');
        // Align-bit corruption (left -> centre): a centred paint of the
        // same native anchor shifts the glyph box left by half its width,
        // so the strict anchor check catches the moved box[0] anchor.
        hit.op.align = 18;
        hit.op.box = [hit.op.box[0] - hit.op.box[2] / 2, hit.op.box[1], hit.op.box[2], hit.op.box[3]];
      },
    },
];

/** Run the 30 mandatory synthetic fault injections; every one MUST be caught. */
export function runCanary() {
  const native = buildCanaryBaseline();
  // No options: the baseline must pass under the strict-by-default locks.
  const baseline = compareTraces(native, structuredClone(native));
  const cases = [...CANARY_CASES_CORE, ...CANARY_CASES_STRICT];

  const results = cases.map((c) => {
    const web = structuredClone(native);
    let setupError = null;
    try {
      c.inject(web);
    } catch (err) {
      setupError = err instanceof Error ? err.message : String(err);
    }
    const cmp = setupError ? null : compareTraces(native, web, c.compareOpts ?? {});
    const diags = cmp ? cmp.diagnostics : [];
    const hit = diags.find((d) => d.category === c.expectedCategory
      && (c.expectedField === null || d.field === c.expectedField));
    return {
      name: c.name,
      expectedCategory: c.expectedCategory,
      expectedField: c.expectedField,
      detected: Boolean(hit) && !setupError,
      ok: Boolean(hit) && !setupError,
      setupError,
      diagnostic: hit || null,
      diagnostics: diags.slice(0, 8),
      totalDiagnostics: cmp ? cmp.summary.totalDiagnostics : 0,
    };
  });

  const passed = results.filter((r) => r.ok).length;
  return {
    ok: baseline.ok && passed === results.length,
    baselineOk: baseline.ok,
    baselineDiagnostics: baseline.diagnostics,
    passed,
    total: results.length,
    results,
  };
}

// ---------------------------------------------------------------------------
// clustering
// ---------------------------------------------------------------------------

/**
 * One per-scenario summary-table row (matchedOps / fieldMismatches /
 * missingNativeOps / extraWebOps / zOrderSwaps + top-3 diff samples),
 * derived from a scenario result's summary or raw diagnostics.
 * @param {any} result scenario entry from buildReport / compareTraces
 */
export function scenarioSummaryRow(result) {
  const s = isPlainObject(result?.summary) ? result.summary : {};
  const diags = Array.isArray(result?.diagnostics) ? result.diagnostics : [];
  const byCategory = { ...(s.byCategory || {}) };
  if (Object.keys(byCategory).length === 0) {
    for (const d of diags) byCategory[d.category] = (byCategory[d.category] || 0) + 1;
  }
  const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);
  const topDiffSamples = Array.isArray(s.topDiffSamples)
    ? s.topDiffSamples.slice(0, 3)
    : diags.slice(0, 3);
  return {
    scenario: result?.scenario ?? s.scenario ?? null,
    ok: Boolean(result?.ok),
    blocked: Boolean(result?.blocked),
    matchedOps: num(s.matchedOps, num(result?.matchedOps, 0)),
    fieldMismatches: num(s.fieldMismatches, byCategory.field_mismatch || 0),
    missingNativeOps: num(s.missingNativeOps, num(s.missingOps, byCategory.missing_op || 0)),
    extraWebOps: num(s.extraWebOps, num(s.extraOps, byCategory.extra_op || 0)),
    zOrderSwaps: num(s.zOrderSwaps, byCategory.z_order_swap || 0),
    totalDiagnostics: num(s.totalDiagnostics, diags.length),
    byCategory,
    topDiffSamples,
  };
}

/**
 * Plain-text per-scenario summary table for stdout.
 * @param {{scenario?: string, summary?: any, scenarios?: any[], summaryTable?: any[]}} report
 * @returns {string}
 */
export function formatSummaryTable(report) {
  const rows = Array.isArray(report?.summaryTable)
    ? report.summaryTable
    : (Array.isArray(report?.scenarios) ? report.scenarios.map(scenarioSummaryRow) : []);
  const lines = [
    'per-scenario summary:',
    'scenario | matchedOps | fieldMismatches | missingNativeOps | extraWebOps | zOrderSwaps | totalDiagnostics | status',
  ];
  for (const row of rows) {
    const status = row.ok ? 'ok' : (row.blocked ? 'blocked' : 'failed');
    lines.push(`${row.scenario}: matchedOps=${row.matchedOps} fieldMismatches=${row.fieldMismatches} `
      + `missingNativeOps=${row.missingNativeOps} extraWebOps=${row.extraWebOps} `
      + `zOrderSwaps=${row.zOrderSwaps} totalDiagnostics=${row.totalDiagnostics} status=${status}`);
    if (!row.ok) {
      (row.topDiffSamples || []).slice(0, 3).forEach((d, idx) => {
        const msg = String(d?.message ?? '').replace(/\s+/g, ' ').slice(0, 240);
        lines.push(`  top diff ${idx + 1}: [${String(d?.category ?? '?')}] ${msg}`);
      });
    }
  }
  return lines.join('\n');
}

/**
 * Group scenario diagnostics by owning web module.
 * @param {Array<{scenario: string, diagnostics: any[]}>} scenarioResults
 * @param {{samplePerCluster?: number}} [opts]
 */
export function clusterDiagnostics(scenarioResults, opts = {}) {
  const samplePerCluster = Number.isInteger(opts.samplePerCluster) && opts.samplePerCluster > 0 ? opts.samplePerCluster : 50;
  const clusters = Object.create(null);
  for (const sr of scenarioResults) {
    const scenarioModules = modulesForScenario(sr.scenario);
    for (const diag of sr.diagnostics || []) {
      const formModules = modulesForFormId(diag.formId);
      // Prefer the form-owner modules when known; fall back to scenario owners.
      const owners = formModules.length > 0 ? formModules : scenarioModules;
      const targets = owners.length > 0 ? owners : ['(unassigned)'];
      for (const mod of targets) {
        let cluster = clusters[mod];
        if (!cluster) {
          cluster = {
            module: mod,
            totalDiagnostics: 0,
            matchedOps: 0,
            byCategory: {},
            scenarios: {},
            diagnosticsSample: [],
            topDiffSamples: [],
            diagnosticsTruncated: false,
          };
          clusters[mod] = cluster;
        }
        cluster.totalDiagnostics += 1;
        cluster.byCategory[diag.category] = (cluster.byCategory[diag.category] || 0) + 1;
        const sc = cluster.scenarios[sr.scenario] || (cluster.scenarios[sr.scenario] = { diagnostics: 0, byCategory: {}, topDiffSamples: [] });
        sc.diagnostics += 1;
        sc.byCategory[diag.category] = (sc.byCategory[diag.category] || 0) + 1;
        if (sc.topDiffSamples.length < 3) {
          sc.topDiffSamples.push({ scenario: sr.scenario, ...diag });
        }
        if (cluster.diagnosticsSample.length < samplePerCluster) {
          cluster.diagnosticsSample.push({ scenario: sr.scenario, ...diag });
        } else {
          cluster.diagnosticsTruncated = true;
        }
      }
    }
  }
  const rowByScenario = new Map();
  for (const sr of scenarioResults) rowByScenario.set(sr.scenario, scenarioSummaryRow(sr));
  for (const cluster of Object.values(clusters)) {
    cluster.topDiffSamples = cluster.diagnosticsSample.slice(0, 3);
    cluster.fieldMismatches = cluster.byCategory.field_mismatch || 0;
    cluster.missingNativeOps = cluster.byCategory.missing_op || 0;
    cluster.extraWebOps = cluster.byCategory.extra_op || 0;
    cluster.zOrderSwaps = cluster.byCategory.z_order_swap || 0;
    cluster.matchedOps = 0;
    for (const [scenarioName, sc] of Object.entries(cluster.scenarios)) {
      const row = rowByScenario.get(scenarioName);
      if (row) {
        sc.matchedOps = row.matchedOps;
        sc.fieldMismatches = row.fieldMismatches;
        sc.missingNativeOps = row.missingNativeOps;
        sc.extraWebOps = row.extraWebOps;
        sc.zOrderSwaps = row.zOrderSwaps;
        cluster.matchedOps += row.matchedOps;
      }
      if (!Array.isArray(sc.topDiffSamples)) sc.topDiffSamples = [];
    }
    cluster.scenarioNames = Object.keys(cluster.scenarios).sort();
  }
  return clusters;
}

// ---------------------------------------------------------------------------
// trace loading (dirs + sibling generators)
// ---------------------------------------------------------------------------

const REPO_ROOT = resolve(join(fileURLToPath(import.meta.url), '..', '..', '..'));

function parseTraceJson(text) {
  if (typeof text !== 'string' || text.trim() === '') return null;
  try {
    const parsed = JSON.parse(text);
    return isPlainObject(parsed) && Array.isArray(parsed.frames) ? parsed : null;
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    try {
      const parsed = JSON.parse(text.slice(start, end + 1));
      return isPlainObject(parsed) && Array.isArray(parsed.frames) ? parsed : null;
    } catch {
      return null;
    }
  }
}

function runGenerator(command, args, opts) {
  const result = spawnSync(command, args, {
    cwd: REPO_ROOT,
    encoding: 'utf-8',
    maxBuffer: 128 * 1024 * 1024,
    timeout: opts.timeoutMs,
    windowsHide: true,
  });
  return result;
}

function generatorFailure(command, args, result) {
  const detail = (result.stderr || '').trim().split('\n').slice(-3).join(' ').slice(0, 400);
  const why = result.error ? result.error.message : `exit ${String(result.status)}`;
  return `${command} ${args.join(' ')} failed (${why})${detail ? `: ${detail}` : ''}`;
}

/** Load one trace from a directory of `<scenario>.json` files. */
function loadTraceFromDir(dir, scenario) {
  const candidates = [join(dir, `${scenario}.json`), join(dir, `${scenario}.trace.json`)];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      try {
        const parsed = JSON.parse(readFileSync(candidate, 'utf-8'));
        if (isPlainObject(parsed) && Array.isArray(parsed.frames)) return { trace: parsed, sourcePath: candidate };
        return { trace: null, error: `${candidate} does not look like a ${TRACE_FORMAT} trace` };
      } catch (err) {
        return { trace: null, error: `${candidate}: ${err instanceof Error ? err.message : String(err)}` };
      }
    }
  }
  // Fallback: scan *.json files whose embedded scenario matches.
  if (existsSync(dir)) {
    let names = [];
    try { names = readdirSync(dir); } catch { names = []; }
    for (const name of names.filter((n) => n.endsWith('.json')).sort()) {
      try {
        const parsed = JSON.parse(readFileSync(join(dir, name), 'utf-8'));
        if (parsed?.scenario === scenario && Array.isArray(parsed.frames)) {
          return { trace: parsed, sourcePath: join(dir, name) };
        }
      } catch { /* keep scanning */ }
    }
  }
  return { trace: null, error: `no trace file for scenario '${scenario}' under ${dir}` };
}

const GENERATORS = {
  native: {
    command: 'node',
    script: 'scripts/run-python.mjs',
    scriptArgs: ['tools/diff-harness/pack6_ui_oracle.py'],
    label: 'pack6_ui_oracle.py',
  },
  web: {
    command: 'node',
    script: 'tools/diff-harness/rop6_web_trace.mjs',
    scriptArgs: [],
    label: 'rop6_web_trace.mjs',
  },
};

/**
 * Obtain one side's trace for one scenario, via dir or sibling generator.
 * `genAllCache` memoizes `--all --out-dir` bulk runs per side.
 */
function loadSideTrace(side, scenario, opts, genAllCache, tmpDirs) {
  const dir = side === 'native' ? opts.nativeDir : opts.webDir;
  if (dir) {
    const loaded = loadTraceFromDir(dir, scenario);
    return loaded.trace
      ? { trace: loaded.trace, source: `dir:${loaded.sourcePath}` }
      : { trace: null, source: 'dir', error: loaded.error };
  }
  const gen = GENERATORS[side];
  const scriptPath = side === 'native' ? join(REPO_ROOT, gen.scriptArgs[0]) : join(REPO_ROOT, 'tools/diff-harness/rop6_web_trace.mjs');
  if (!existsSync(scriptPath)) {
    return { trace: null, source: 'generator', error: `sibling generator missing: ${gen.label} (${scriptPath})` };
  }
  // Per-scenario invocation first: the contract says `--scenario` emits JSON
  // (event timelines use the sibling generators' `--event-scenario`).
  const eventScenario = isEventScenario(scenario);
  const singleFlag = eventScenario ? '--event-scenario' : '--scenario';
  const bulkFlag = eventScenario ? '--all-events' : '--all';
  const single = runGenerator(gen.command, [gen.script, ...gen.scriptArgs, singleFlag, scenario], opts);
  const parsed = single.stdout ? parseTraceJson(single.stdout) : null;
  if (parsed) return { trace: parsed, source: `generator:${gen.label} ${singleFlag} ${scenario}` };
  // Fallback: one bulk run (`--all` / `--all-events --out-dir`), memoized.
  if (!genAllCache[side + (eventScenario ? ':events' : ':static')]) {
    const cacheKey = side + (eventScenario ? ':events' : ':static');
    const outDir = mkdtempSync(join(tmpdir(), `rop6-ui-diff-${side}-`));
    tmpDirs.push(outDir);
    const bulk = runGenerator(gen.command, [gen.script, ...gen.scriptArgs, bulkFlag, '--out-dir', outDir], opts);
    genAllCache[cacheKey] = { outDir, error: bulk.status === 0 ? null : generatorFailure(gen.command, [gen.script, ...gen.scriptArgs, bulkFlag], bulk) };
  }
  const cached = genAllCache[side + (eventScenario ? ':events' : ':static')];
  const loaded = loadTraceFromDir(cached.outDir, scenario);
  if (loaded.trace) return { trace: loaded.trace, source: `generator:${gen.label} ${bulkFlag}` };
  return {
    trace: null,
    source: 'generator',
    error: cached.error || loaded.error || `${gen.label} ${singleFlag} emitted no parseable trace`,
  };
}

// ---------------------------------------------------------------------------
// report assembly + CLI
// ---------------------------------------------------------------------------

const USAGE = [
  'Pack 6 differential draw-list comparator + auto-clusterer',
  'Usage:',
  '  node tools/diff-harness/rop6_ui_diff.mjs --canary [--out <file>]',
  '  node tools/diff-harness/rop6_ui_diff.mjs --all [--out <report.json>] [--strict]',
  '      [--native-dir <dir>] [--web-dir <dir>] [--coord-tol 0] [--alpha-tol 0]',
  '      [--require-events] [--reject-missed-inputs]',
  '  node tools/diff-harness/rop6_ui_diff.mjs --all-events [--out <report.json>] [--strict]',
  '      [--native-dir <dir>] [--web-dir <dir>] [--coord-tol 0] [--alpha-tol 0]',
  '  node tools/diff-harness/rop6_ui_diff.mjs --scenario <name> [--out <report.json>] [--strict]',
  '      [--require-events] [--native-dir <dir>] [--web-dir <dir>]',
  '      [--coord-tol 0] [--alpha-tol 0] [--reject-missed-inputs]',
  '',
  `Scenarios (${CANONICAL_SCENARIOS.length}): ${CANONICAL_SCENARIOS.join(', ')}`,
  `Event scenarios (${EVENT_SCENARIO_NAMES.length}, via --all-events or --scenario): ${EVENT_SCENARIO_NAMES.join(', ')}`,
  'Without --native-dir/--web-dir the sibling generators',
  '`pack6_ui_oracle.py` / `rop6_web_trace.mjs` are invoked.',
  'Strict comparison is on by default (--strict is accepted idempotently; --no-strict is an explicit legacy opt-out; alpha tolerance defaults to 0).',
  'Comparing traces exits 0 iff 0 mismatches and 0 blocked scenarios (fail-closed), unless --report-only is explicitly passed.',
  '--require-events requires >= 2 frames and > 0 observable reqs on both sides.',
  'Missed inputs are rejected by default (--reject-missed-inputs is accepted idempotently; --allow-missed-inputs is the explicit opt-out); they are always counted in the summary.',
  '--all-events implies --require-events for the 8 event scenarios.',
].join('\n');

/** @type {Readonly<Record<string, readonly [string, boolean]>>} */
const BOOL_CLI_FLAGS = Object.freeze({
  '--canary': /** @type {const} */ (['canary', true]),
  '--all': /** @type {const} */ (['all', true]),
  '--all-events': /** @type {const} */ (['allEvents', true]),
  '--strict': /** @type {const} */ (['strict', true]),
  '--no-strict': /** @type {const} */ (['strict', false]),
  '--report-only': /** @type {const} */ (['reportOnly', true]),
  '--require-events': /** @type {const} */ (['requireEvents', true]),
  '--reject-missed-inputs': /** @type {const} */ (['rejectMissedInputs', true]),
  '--allow-missed-inputs': /** @type {const} */ (['rejectMissedInputs', false]),
  '--help': /** @type {const} */ (['help', true]),
  '-h': /** @type {const} */ (['help', true]),
});

/**
 * Apply a boolean CLI flag, when `arg` is one.
 * @param {any} opts @param {string} arg
 * @returns {boolean}
 */
function applyBoolFlag(opts, arg) {
  const hit = BOOL_CLI_FLAGS[arg];
  if (!hit) return false;
  opts[hit[0]] = hit[1];
  return true;
}

/**
 * Read the next argv value for `flag`, advancing the cursor.
 * @param {string[]} argv @param {{i: number}} cursor @param {string} flag
 * @returns {string}
 */
function readCliValue(argv, cursor, flag) {
  cursor.i += 1;
  const v = argv[cursor.i];
  if (!v || v.startsWith('--')) throw new RangeError(`${flag} requires a value`);
  return v;
}

/**
 * Read and validate a non-negative numeric tolerance flag value.
 * @param {string[]} argv @param {{i: number}} cursor @param {string} flag
 * @returns {number}
 */
function readToleranceFlag(argv, cursor, flag) {
  const n = Number(readCliValue(argv, cursor, flag));
  if (!Number.isFinite(n) || n < 0) throw new RangeError(`${flag} must be a non-negative number`);
  return n;
}

/**
 * Read and validate the positive-integer `--timeout-ms` value.
 * @param {string[]} argv @param {{i: number}} cursor
 * @returns {number}
 */
function readTimeoutFlag(argv, cursor) {
  const n = Number(readCliValue(argv, cursor, '--timeout-ms'));
  if (!Number.isInteger(n) || n <= 0) throw new RangeError('--timeout-ms must be a positive integer');
  return n;
}

/**
 * Apply a value-taking CLI flag, when `arg` is one.
 * @param {any} opts @param {string} arg @param {string[]} argv @param {{i: number}} cursor
 * @returns {boolean}
 */
function applyValueFlag(opts, arg, argv, cursor) {
  if (arg === '--scenario') { opts.scenario = readCliValue(argv, cursor, '--scenario'); return true; }
  if (arg === '--out') { opts.out = readCliValue(argv, cursor, '--out'); return true; }
  if (arg === '--native-dir') { opts.nativeDir = resolve(process.cwd(), readCliValue(argv, cursor, '--native-dir')); return true; }
  if (arg === '--web-dir') { opts.webDir = resolve(process.cwd(), readCliValue(argv, cursor, '--web-dir')); return true; }
  if (arg === '--coord-tol') { opts.coordTol = readToleranceFlag(argv, cursor, '--coord-tol'); return true; }
  if (arg === '--alpha-tol') {
    opts.alphaTol = readToleranceFlag(argv, cursor, '--alpha-tol');
    opts.alphaTolExplicit = true;
    return true;
  }
  if (arg === '--timeout-ms') { opts.timeoutMs = readTimeoutFlag(argv, cursor); return true; }
  return false;
}

/**
 * Validate mutually exclusive modes and the scenario name, and resolve
 * the `--out` path against the working directory.
 * @param {any} opts
 */
function validateCliOptions(opts) {
  if (opts.help) return;
  if (opts.canary && (opts.all || opts.allEvents || opts.scenario)) throw new RangeError('--canary cannot be combined with --all/--all-events/--scenario');
  if (opts.all && opts.allEvents) throw new RangeError('Choose --all or --all-events, not both');
  if (opts.all && opts.scenario) throw new RangeError('Choose --all or --scenario, not both');
  if (opts.allEvents && opts.scenario) throw new RangeError('Choose --all-events or --scenario, not both');
  if (!opts.canary && !opts.all && !opts.allEvents && !opts.scenario) throw new RangeError(`expected --canary, --all, --all-events, or --scenario <name>\n${USAGE}`);
  if (opts.scenario && !CANONICAL_SCENARIOS.includes(opts.scenario) && !EVENT_SCENARIO_SET.has(opts.scenario)) {
    throw new RangeError(`unknown scenario '${opts.scenario}'; canonical scenarios:\n${CANONICAL_SCENARIOS.join(', ')}\nevent scenarios:\n${EVENT_SCENARIO_NAMES.join(', ')}`);
  }
  if (opts.out) opts.out = resolve(process.cwd(), opts.out);
}

/** @param {string[]} argv */
export function parseCliArgs(argv) {
  const opts = {
    canary: false,
    all: false,
    allEvents: false,
    scenario: null,
    out: null,
    strict: true,
    requireEvents: false,
    rejectMissedInputs: true,
    reportOnly: false,
    nativeDir: null,
    webDir: null,
    coordTol: 0,
    alphaTol: 0,
    alphaTolExplicit: false,
    timeoutMs: 300000,
    help: false,
  };
  const cursor = { i: -1 };
  for (cursor.i = 0; cursor.i < argv.length; cursor.i += 1) {
    const arg = argv[cursor.i];
    const handled = applyBoolFlag(opts, arg) || applyValueFlag(opts, arg, argv, cursor);
    if (!handled) throw new RangeError(`Unknown argument: ${arg}`);
  }
  validateCliOptions(opts);
  return opts;
}

/**
 * Effective `requireEvents` for one selected scenario: the explicit flag
 * always applies; `--all-events` additionally forces it for the 8 event
 * timelines (and only those — the 21 static `--all` scenarios keep their
 * `reqs: []` settled-frame semantics unless `--require-events` is passed).
 * @param {any} opts parsed CLI opts (or a raw buildReport opts object)
 * @param {string} scenario
 */
export function scenarioRequireEvents(opts, scenario) {
  return Boolean(opts?.requireEvents)
    || (Boolean(opts?.allEvents) && isEventScenario(scenario));
}

/**
 * Blocked scenario result for a scenario whose native and/or web trace
 * could not be loaded.
 * @param {string} scenario @param {any} native @param {any} web @param {any[]} loadErrors
 * @returns {any}
 */
function makeBlockedScenarioResult(scenario, native, web, loadErrors) {
  const blockedDiags = [{
    category: 'blocked_scenario', tick: null, kind: null, formId: null,
    nativeIndex: null, webIndex: null,
    nativeValue: native.trace?.status ?? null, webValue: web.trace?.status ?? null,
    message: `scenario '${scenario}' could not be compared: ${loadErrors.map((e) => `${e.side}: ${e.error}`).join('; ')}`,
  }];
  return {
    scenario,
    ok: false,
    blocked: true,
    modules: modulesForScenario(scenario),
    nativeSource: native.source,
    webSource: web.source,
    loadErrors,
    statusNative: native.trace?.status ?? 'blocked',
    statusWeb: web.trace?.status ?? 'blocked',
    matchedOps: 0,
    fieldMismatches: 0,
    missingNativeOps: 0,
    extraWebOps: 0,
    zOrderSwaps: 0,
    topDiffSamples: blockedDiags.slice(0, 3),
    summary: {
      totalDiagnostics: 1, byCategory: { blocked_scenario: 1 },
      matchedOps: 0, fieldMismatches: 0, missingNativeOps: 0, extraWebOps: 0, zOrderSwaps: 0,
      missedInputsNative: 0, missedInputsWeb: 0, missedInputs: 0,
      topDiffSamples: blockedDiags.slice(0, 3),
    },
    diagnostics: blockedDiags,
  };
}

/**
 * Compare one loaded native/web trace pair under the effective
 * (strict-by-default) tolerances and shape the scenario result.
 * @param {string} scenario @param {any} native @param {any} web
 * @param {any} opts @param {any} effective
 * @returns {any}
 */
function compareScenarioPair(scenario, native, web, opts, effective) {
  const cmp = compareTraces(native.trace, web.trace, {
    coordTol: effective.coordTol,
    alphaTol: effective.alphaTol,
    strict: effective.strict,
    requireEvents: scenarioRequireEvents(opts, scenario),
    rejectMissedInputs: effective.rejectMissedInputs,
    reportOnly: effective.reportOnly,
  });
  return {
    scenario,
    ok: cmp.ok,
    blocked: cmp.blocked,
    modules: modulesForScenario(scenario),
    nativeSource: native.source,
    webSource: web.source,
    statusNative: native.trace.status ?? null,
    statusWeb: web.trace.status ?? null,
    matchedOps: cmp.summary.matchedOps ?? 0,
    fieldMismatches: cmp.summary.fieldMismatches ?? 0,
    missingNativeOps: cmp.summary.missingNativeOps ?? 0,
    extraWebOps: cmp.summary.extraWebOps ?? 0,
    zOrderSwaps: cmp.summary.zOrderSwaps ?? 0,
    topDiffSamples: (Array.isArray(cmp.summary.topDiffSamples) ? cmp.summary.topDiffSamples : cmp.diagnostics).slice(0, 3),
    summary: cmp.summary,
    diagnostics: cmp.diagnostics,
    diagnosticsTruncated: cmp.diagnosticsTruncated,
  };
}

/**
 * Fold per-scenario results into report totals (diagnostics by
 * category, matched/missing/extra ops, missed-input counts).
 * @param {any[]} results
 * @returns {any}
 */
function aggregateScenarioResults(results) {
  const agg = {
    byCategory: {},
    totalDiagnostics: 0,
    blockedCount: 0,
    okCount: 0,
    matchedOps: 0,
    fieldMismatches: 0,
    missingNativeOps: 0,
    extraWebOps: 0,
    zOrderSwaps: 0,
    missedInputsNative: 0,
    missedInputsWeb: 0,
    missedInputs: 0,
  };
  for (const r of results) {
    if (r.ok) agg.okCount += 1;
    if (r.blocked) agg.blockedCount += 1;
    agg.totalDiagnostics += r.summary?.totalDiagnostics ?? r.diagnostics.length;
    agg.matchedOps += r.summary?.matchedOps ?? r.matchedOps ?? 0;
    agg.fieldMismatches += r.summary?.fieldMismatches ?? 0;
    agg.missingNativeOps += r.summary?.missingNativeOps ?? 0;
    agg.extraWebOps += r.summary?.extraWebOps ?? 0;
    agg.zOrderSwaps += r.summary?.zOrderSwaps ?? 0;
    agg.missedInputsNative += r.summary?.missedInputsNative ?? 0;
    agg.missedInputsWeb += r.summary?.missedInputsWeb ?? 0;
    for (const [cat, n] of Object.entries(r.summary?.byCategory || {})) {
      agg.byCategory[cat] = (agg.byCategory[cat] || 0) + n;
    }
  }
  agg.missedInputs = agg.byCategory.missed_input || 0;
  return agg;
}

/** Compare the requested scenario(s) and build the JSON report. */
export function buildReport(opts) {
  const scenarios = opts.scenario
    ? [opts.scenario]
    : (opts.allEvents ? [...EVENT_SCENARIO_NAMES] : [...CANONICAL_SCENARIOS]);
  // Report-level flag: true when every selected scenario is event-forced.
  const reportRequireEvents = Boolean(opts.requireEvents) || Boolean(opts.allEvents);
  // Strict is the default (only an explicit `strict: false` disables it),
  // and strict without an explicit alpha tolerance means exact alpha (0);
  // the report must state that effective tolerance.
  const effectiveStrict = opts.strict !== false;
  const effectiveAlphaTol = Number.isFinite(opts.alphaTol)
    ? Math.max(0, opts.alphaTol)
    : (effectiveStrict ? 0 : 2);
  const effectiveCoordTol = Number.isFinite(opts.coordTol) ? Math.max(0, opts.coordTol) : 0;
  const effectiveRejectMissed = opts.rejectMissedInputs !== false;
  const effectiveReportOnly = Boolean(opts.reportOnly);
  const effective = {
    coordTol: effectiveCoordTol,
    alphaTol: effectiveAlphaTol,
    strict: effectiveStrict,
    rejectMissedInputs: effectiveRejectMissed,
    reportOnly: effectiveReportOnly,
  };
  const genAllCache = Object.create(null);
  const tmpDirs = [];
  const results = [];
  try {
    for (const scenario of scenarios) {
      const native = loadSideTrace('native', scenario, opts, genAllCache, tmpDirs);
      const web = loadSideTrace('web', scenario, opts, genAllCache, tmpDirs);
      const loadErrors = [];
      if (!native.trace) loadErrors.push({ side: 'native', error: native.error });
      if (!web.trace) loadErrors.push({ side: 'web', error: web.error });
      if (loadErrors.length > 0) {
        results.push(makeBlockedScenarioResult(scenario, native, web, loadErrors));
        continue;
      }
      results.push(compareScenarioPair(scenario, native, web, opts, effective));
    }
  } finally {
    for (const dir of tmpDirs) {
      try { rmSync(dir, { recursive: true, force: true }); } catch { /* best-effort temp cleanup */ }
    }
  }

  const agg = aggregateScenarioResults(results);
  const summaryTable = results.map(scenarioSummaryRow);

  return {
    format: REPORT_FORMAT,
    traceFormat: TRACE_FORMAT,
    generatedAt: new Date().toISOString(),
    strict: effectiveStrict,
    rejectMissedInputs: effectiveRejectMissed,
    reportOnly: effectiveReportOnly,
    allEvents: Boolean(opts.allEvents),
    requireEvents: reportRequireEvents,
    coordTol: effectiveCoordTol,
    alphaTol: effectiveAlphaTol,
    effectiveAlphaTol,
    summary: {
      scenariosTotal: results.length,
      scenariosOk: agg.okCount,
      scenariosFailed: results.length - agg.okCount,
      scenariosBlocked: agg.blockedCount,
      totalDiagnostics: agg.totalDiagnostics,
      matchedOps: agg.matchedOps,
      fieldMismatches: agg.fieldMismatches,
      missingNativeOps: agg.missingNativeOps,
      extraWebOps: agg.extraWebOps,
      zOrderSwaps: agg.zOrderSwaps,
      missedInputsNative: agg.missedInputsNative,
      missedInputsWeb: agg.missedInputsWeb,
      missedInputs: agg.byCategory.missed_input || 0,
      byCategory: agg.byCategory,
    },
    summaryTable,
    scenarios: results,
    clustersByModule: clusterDiagnostics(results),
  };
}

/**
 * `--canary` CLI path: run the synthetic fault canary, optionally write
 * its report, and print one PASS/FAIL line per case.
 * @param {any} opts
 * @returns {{code: number, report: any}}
 */
function runCanaryCli(opts) {
  const canary = runCanary();
  const report = { format: 'rop6-ui-diff-canary-v1', generatedAt: new Date().toISOString(), ...canary };
  if (opts.out) writeFileSync(opts.out, `${JSON.stringify(report, null, 2)}\n`, 'utf-8');
  for (const r of canary.results) {
    console.log(`canary ${r.name}: ${r.ok ? 'PASS' : 'FAIL'} `
      + `(expected ${r.expectedCategory}${r.expectedField ? `.${r.expectedField}` : ''}, `
      + `${r.totalDiagnostics} diagnostic(s)${r.setupError ? `, setup error: ${r.setupError}` : ''})`);
  }
  console.log(`canary baseline: ${canary.baselineOk ? 'PASS' : 'FAIL'}`);
  console.log(`${canary.passed}/${canary.total} canaries detected`);
  return { code: canary.ok ? 0 : 1, report };
}

/** @param {string[]} [argv] @returns {Promise<{code: number, report: any}>} */
export async function runCli(argv = process.argv.slice(2)) {
  let opts;
  try {
    opts = parseCliArgs(argv);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    return { code: 2, report: null };
  }
  if (opts.help) {
    console.log(USAGE);
    return { code: 0, report: null };
  }

  if (opts.canary) return runCanaryCli(opts);

  const report = buildReport(opts);
  const { summary } = report;
  const strictOk = summary.totalDiagnostics === 0 && summary.scenariosBlocked === 0;
  if (opts.out) {
    writeFileSync(opts.out, `${JSON.stringify(report, null, 2)}\n`, 'utf-8');
    console.log(formatSummaryTable(report));
    console.log(`rop6_ui_diff: ${summary.scenariosOk}/${summary.scenariosTotal} scenarios ok, `
      + `${summary.totalDiagnostics} diagnostic(s), ${summary.scenariosBlocked} blocked (report: ${opts.out})`);
  } else {
    console.log(JSON.stringify(report, null, 2));
  }
  // Fail-closed: any diagnostic or blocked scenario is a nonzero exit,
  // never a silent 0 (strict comparison is the default). Only an explicit
  // --report-only opt-out downgrades the exit code to 0.
  return { code: opts.reportOnly ? 0 : (strictOk ? 0 : 1), report };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    const { code } = await runCli(process.argv.slice(2));
    process.exitCode = code;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
  }
}
