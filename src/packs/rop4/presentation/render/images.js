// @ts-check
/* RoP4 per-scene image loader/resolver (images job: lazy pixel fetch).
 *
 *  Guest authority: `libroomofprey4.arm32` via the committed decoders —
 *  every staged byte under `public/assets4/images/` is a
 *  `decodeContainer`/`decodeChild` product
 *  (`src/render/rop4/image-codec.js`: `LoadSDKImage 0x6f34c`,
 *  `gbm2native 0x719a8`). Grouping follows the draw references the
 *  scene renderer (`src/render/rop4/scene.js`, draw contract UNCHANGED
 *  here) emits: scene header bg (`0x1E4+s8` via `Map::LoadMapImage
 *  0xaac30`) plus the room file's keyedA/B/C image tables (colAni img
 *  `614+id`, ncolAni img `1262+id`, par img `1460+id` per
 *  `Objects::LoadObject 0xbcf78`). Scene groups are keyed per scene
 *  (`scene_<id>.json`, 0..171); C-band system-bank targets of op80
 *  (operand v > 171 loads asset 172+v via `add r0,r8,#0xac 0xab508`
 *  in `Scene::LoadScene 0xab4bc`) are keyed per asset
 *  (`bank_<asset>.json` via `loadBankImageGroup` below — same LoadScene
 *  chain: bg asset `0x1E4+s8` + the bank's map file + its image-table
 *  refs). UI surfaces (controls blob `df1882_0` wire art, the six minigame
 *  panel containers, minigame/QTE sprite-image containers, the gameover +
 *  showtitle event sprites, the ui/* popup shells) are keyed as ONE shared
 *  group (`ui.json` via `loadUiImageGroup` below — same reference-manifest
 *  + shared pixel-asset-file mechanism: `assets` lists staged `df<id>_0`
 *  files, `nonPixel` lists sprite-def DATA + popup-card ids with no pixel
 *  file, `loadScenePixels` fetches the files unchanged).
 *
 *  Serving format (see `public/assets4/images/manifest.json`): indexed
 *  JSON per image record — RGB565 palette + base64 pixel indices +
 *  decoder-measured `transparentIndex`. Transparency is the 0xF81F KEY
 *  (`gbm2native 0x71ab8` rewrites the first 0xF81F palette slot with
 *  the `SDKImage+0x2c` caller key, default 0xF81F): `expandStagedChild`
 *  below emits alpha 0 IFF the pixel's palette WORD equals the key (the
 *  native drawRegion compare: EVERY 0xF81F entry, see `paletteKeyFlags`;
 *  `transparentIndex` is only the first such index, -1 = none = fully
 *  opaque); black 0x0000 is opaque. This mirrors `decodeChildToRgba` exactly (pinned byte-equal
 *  in `tests/rop4-images.test.js`); no blending is performed (alpha
 *  BLEND domains are UNKNOWN for RoP4 — no FillAlpha/DrawEffect path in
 *  the C++ guest).
 *
 *  The def/spr/raw names on sprite draw calls (colAni def `938+id`,
 *  ncolAni def `1361+id`, par spr `1470+id` / raw `1481+id`) are
 *  sprite-def DATA records with no committed decoder: they have NO
 *  pixel files, and the resolver reports them as `nonPixel` instead of
 *  guessing pixels. The scene manifests list them for the same reason.
 *
  *  UNKNOWNs carried, not resolved:
  *  - scene 287 as a SCENE key (scene 48 F1 op80 target, outside 0..171):
  *    no `scene_287.json` exists; `loadSceneImageGroup(287)` fail-closes.
  *    The same target resolves as BANK asset 459 (`bankAssetForOp80(287)`,
  *    bg 43 -> asset 527, map 167) via `loadBankImageGroup(459)` — the
  *    scene-keyed namespace stays closed, the bank-keyed path serves it.
  *  - save-only banks (138/139 staged): assets 368/369/376/378/382/437/
  *    471-474/476-480 have zero inbound op80 sites but are
  *    Continue-restorable, so they ship `bank_<asset>.json` groups like
  *    any op80 target. Asset 436 (header-only padding, 0/0/0
  *    funcs/conds/strings) ships nothing: a Continue there halts at the
  *    VM entry and `loadBankImageGroup(436)` rejects (no file) — an
  *    honest failure before anything is drawn, never a blank room.
 *  - `DrawGameOver 0x81864` column choice (see
 *    `src/render/rop4/endingscreen.js`): the gameover pixels (`df1499_0`,
 *    image for def `df1535_0` per `LoadGameOver 0x80f6c`) are served via
 *    the UI group, but WHICH action column is live (`EventMgr+0x143`) is
 *    unaudited and staged nowhere.
 *  - UI wire art ids (u8 blob mem `+0x1a`, e.g. keyword 49/51/2, title
 *    169): members of the UI-auto namespace, REVERSED (see
 *    `ROP4_UI_WIRE_IMAGE`): def = wire + 1945 (loader
 *    `SP_LoadAutoSprite_GbmDataIdx 0xcb14c`), image container = 1886 +
 *    def table[slot] (`LoadGbmMerger 0x9ea64 0xcb260`), draw
 *    `SP_DrawSpriteAuto 0xc9a44`. NOT df asset ids (`df49_0` is an
 *    A-band map) and NOT room sprite families (`938/1361/1470` def,
 *    `614/1262/1460` img, `1481` raw — every def fingerprinted `ui-auto`
 *    first).
 *
 *  No DOM, no fs, no fetch, no VM import: decoded JSON in (via the
 *  caller-injected `fetchJson`), frozen pixel maps out. Fail-closed:
 *  bad shapes throw, never a partial group.
 */

import {
  TRANSPARENT_KEY_565,
  paletteKeyFlags,
  rgb565ToRgb,
} from './image-codec.js';
import {
  ROP4_SCENE_BG_BASE,
  ROP4_PAR_IMG_BASE,
} from './scene.js';

/* Staged bundle tags (written by `scripts/rop4-stage.mjs`). */
export const ROP4_IMAGE_ASSET_FORMAT = 'roomofprey4-image-asset-v1';
export const ROP4_SCENE_IMAGES_FORMAT = 'roomofprey4-scene-images-v1';
export const ROP4_BANK_IMAGES_FORMAT = 'roomofprey4-bank-images-v1';
export const ROP4_UI_IMAGES_FORMAT = 'roomofprey4-ui-images-v1';
export const ROP4_IMAGES_MANIFEST_FORMAT = 'roomofprey4-images-manifest-v1';

/* Scene id range with staged groups (Band-B scenes 0..171). */
export const ROP4_IMAGE_SCENE_LO = 0;
export const ROP4_IMAGE_SCENE_HI = 171;

/* op80 operand base for C-band system banks: operand v loads asset
 *  172+v (`add r0,r8,#0xac 0xab508` in `Scene::LoadScene 0xab4bc`;
 *  `.analysis/rop4/spec-scene/addressing.md`). v287 -> bank 459
 *  (bg 43 -> asset 527, map 167). */
export const ROP4_BANK_IMAGE_BASE = 172;
/* op80 operand range that addresses C-band banks (VM 311-bank space). */
export const ROP4_BANK_OP80_LO = 172;
export const ROP4_BANK_OP80_HI = 310;
/* C-band asset range served as bank groups (`bank_<asset>.json`). */
export const ROP4_BANK_ASSET_LO = 344;
export const ROP4_BANK_ASSET_HI = 482;

/* Served asset base of the par pixel family (for parity checks). */
export const ROP4_PAR_IMG_BASE_ALIAS = ROP4_PAR_IMG_BASE;

/* Scene 48's F1 op80 target: outside 0..171, has no staged group. */
export const ROP4_UNKNOWN_SCENE_287 = 'UNKNOWN-scene-287 (scene 48 F1 op80 target outside 0..171; no scene_287 group staged, addressing open)';
/* `DrawGameOver 0x81864` paints unaudited columns: pixels served, choice open. */
export const ROP4_UNKNOWN_DRAWGAMEOVER = 'UNKNOWN-drawgameover-columns (which action column DrawGameOver @0x81864 paints is unaudited — live EventMgr+0x143; the gameover pixels df1499_0 are served via the UI group, the column choice is not staged)';

/**
 * @param {any} value
 * @param {any} what
 */
function needInt(value, what) {
  if (!Number.isInteger(value)) throw new TypeError(`rop4 images: ${what} needs an integer, got ${value}`);
  return value;
}

/**
 * @param {any} value
 * @param {any} what
 */
function needRecord(value, what) {
  if (!value || typeof value !== 'object') throw new TypeError(`rop4 images: ${what} must be an object`);
  return value;
}

/* Pack-local URL of a scene's reference manifest. */
/**
 * @param {any} sceneId
 */
export function sceneImageGroupUrl(sceneId) {
  needInt(sceneId, 'sceneId');
  if (sceneId < ROP4_IMAGE_SCENE_LO || sceneId > ROP4_IMAGE_SCENE_HI) {
    throw new RangeError(`rop4 images: scene ${sceneId} outside ${ROP4_IMAGE_SCENE_LO}..${ROP4_IMAGE_SCENE_HI} (${ROP4_UNKNOWN_SCENE_287})`);
  }
  return `/assets4/images/scene_${sceneId}.json`;
}

/* Pack-local URL of one staged pixel-asset file. */
/**
 * @param {any} assetName
 */
export function scenePixelAssetUrl(assetName) {
  if (typeof assetName !== 'string' || !/^df\d+_0$/.test(assetName)) {
    throw new TypeError(`rop4 images: asset name must look like df<id>_0, got ${assetName}`);
  }
  return `/assets4/images/${assetName}.json`;
}

/* Pack-local URL of one pixel asset staged by `scripts/rop4-stage-rest.mjs` (the 370
 *  image records no scene/bank/UI/CG group references: character/costume sheets
 *  1704..1875, CharMenu portraits, keyword/profile strips, cursor/contact/help art).
 *  Same `roomofprey4-image-asset-v1` file shape as `scenePixelAssetUrl`. */
/**
 * @param {any} assetName
 */
export function restPixelAssetUrl(assetName) {
  if (typeof assetName !== 'string' || !/^df\d+_0$/.test(assetName)) {
    throw new TypeError(`rop4 images: asset name must look like df<id>_0, got ${assetName}`);
  }
  return `/assets4/rest/images/${assetName}.json`;
}

// LoadEvtSpr uses the full 36-entry sprite table, including seven image
// containers staged only in rest/manifest.json. Avoid a failed HTTP request
// for each of those during scene playback.
const EVENT_SPRITE_REST = new Set([
  'df1496_0', 'df1504_0', 'df1513_0', 'df1514_0', 'df1516_0', 'df1517_0', 'df1518_0',
]);

/**
 * @param {any} assetName
 */
export function eventSpritePixelAssetUrl(assetName) {
  return EVENT_SPRITE_REST.has(assetName) ? restPixelAssetUrl(assetName) : scenePixelAssetUrl(assetName);
}

/* Background pixel asset for a scene bg id (`0x1E4 + s8`). */
/**
 * @param {any} bg
 */
export function sceneBgPixelAsset(bg) {
  needInt(bg, 'bg');
  return `df${ROP4_SCENE_BG_BASE + bg}_0`;
}

/* C-band bank asset for an op80 operand above 171 (asset = 172 + v;
 *  `add r0,r8,#0xac 0xab508`). v287 -> 459. */
/**
 * @param {any} v
 */
export function bankAssetForOp80(v) {
  needInt(v, 'op80 operand');
  if (v < ROP4_BANK_OP80_LO || v > ROP4_BANK_OP80_HI) {
    throw new RangeError(`rop4 images: op80 ${v} is not a C-band bank operand (want ${ROP4_BANK_OP80_LO}..${ROP4_BANK_OP80_HI})`);
  }
  return ROP4_BANK_IMAGE_BASE + v;
}

/* Pack-local URL of a bank's reference manifest. */
/**
 * @param {any} asset
 */
export function bankImageGroupUrl(asset) {
  needInt(asset, 'bank asset');
  if (asset < ROP4_BANK_ASSET_LO || asset > ROP4_BANK_ASSET_HI) {
    throw new RangeError(`rop4 images: bank asset ${asset} outside C band ${ROP4_BANK_ASSET_LO}..${ROP4_BANK_ASSET_HI}`);
  }
  return `/assets4/images/bank_${asset}.json`;
}

/**
 * @param {any} doc
 * @param {any} sceneId
 */
function checkGroup(doc, sceneId) {
  needRecord(doc, 'scene group');
  if (doc.format !== ROP4_SCENE_IMAGES_FORMAT) {
    throw new Error(`rop4 images: scene ${sceneId} group format ${doc.format} != ${ROP4_SCENE_IMAGES_FORMAT}`);
  }
  if (doc.scene !== sceneId) throw new Error(`rop4 images: scene ${sceneId} group answers for scene ${doc.scene}`);
  if (!Array.isArray(doc.assets) || doc.assets.some(/** @param {any} a */ (a) => typeof a !== 'string')) {
    throw new TypeError(`rop4 images: scene ${sceneId} group needs a string assets list`);
  }
  if (typeof doc.bgAsset !== 'string' || !doc.assets.includes(doc.bgAsset)) {
    throw new Error(`rop4 images: scene ${sceneId} group must list its bg asset ${doc.bgAsset}`);
  }
  return Object.freeze({
    ...doc,
    assets: Object.freeze([...doc.assets]),
    nonPixel: Object.freeze([...(doc.nonPixel ?? [])]),
  });
}

/*
 * Fetch a scene's reference manifest (`fetchJson(url)` is caller-supplied
 * so this module never touches the network or fs).
 */
/**
 * @param {any} fetchJson
 * @param {any} sceneId
 */
export async function loadSceneImageGroup(fetchJson, sceneId) {
  if (typeof fetchJson !== 'function') throw new TypeError('rop4 images: fetchJson must be a function');
  needInt(sceneId, 'sceneId');
  const doc = await fetchJson(sceneImageGroupUrl(sceneId));
  return checkGroup(doc, sceneId);
}

/**
 * @param {any} doc
 * @param {any} asset
 */
function checkBankGroup(doc, asset) {
  needRecord(doc, 'bank group');
  if (doc.format !== ROP4_BANK_IMAGES_FORMAT) {
    throw new Error(`rop4 images: bank ${asset} group format ${doc.format} != ${ROP4_BANK_IMAGES_FORMAT}`);
  }
  if (doc.asset !== asset) throw new Error(`rop4 images: bank ${asset} group answers for bank ${doc.asset}`);
  if (doc.op80 !== asset - ROP4_BANK_IMAGE_BASE) {
    throw new Error(`rop4 images: bank ${asset} group op80 ${doc.op80} != ${asset - ROP4_BANK_IMAGE_BASE}`);
  }
  if (!Array.isArray(doc.assets) || doc.assets.some(/** @param {any} a */ (a) => typeof a !== 'string')) {
    throw new TypeError(`rop4 images: bank ${asset} group needs a string assets list`);
  }
  if (typeof doc.bgAsset !== 'string' || !doc.assets.includes(doc.bgAsset)) {
    throw new Error(`rop4 images: bank ${asset} group must list its bg asset ${doc.bgAsset}`);
  }
  return Object.freeze({
    ...doc,
    assets: Object.freeze([...doc.assets]),
    nonPixel: Object.freeze([...(doc.nonPixel ?? [])]),
  });
}

/*
 * Fetch a C-band bank's reference manifest (`bank_<asset>.json`): the
 * bank's LoadScene chain (bg asset `0x1E4+s8` + the bank's map file +
 * its image-table refs), keyed by ASSET id (172 + op80 operand).
 * First case: `loadBankImageGroup(fetchJson, 459)` (scene 48 F1 op80
 * v287; bg 43 -> asset 527, map 167).
 */
/**
 * @param {any} fetchJson
 * @param {any} asset
 */
export async function loadBankImageGroup(fetchJson, asset) {
  if (typeof fetchJson !== 'function') throw new TypeError('rop4 images: fetchJson must be a function');
  needInt(asset, 'bank asset');
  const doc = await fetchJson(bankImageGroupUrl(asset));
  return checkBankGroup(doc, asset);
}

/* Pack-local URL of the shared UI reference manifest. */
export function uiImageGroupUrl() {
  return '/assets4/images/ui.json';
}

/**
 * @param {any} doc
 */
function checkUiGroup(doc) {
  needRecord(doc, 'ui group');
  if (doc.format !== ROP4_UI_IMAGES_FORMAT) {
    throw new Error(`rop4 images: ui group format ${doc.format} != ${ROP4_UI_IMAGES_FORMAT}`);
  }
  if (!Array.isArray(doc.assets) || doc.assets.length === 0 || doc.assets.some(/** @param {any} a */ (a) => typeof a !== 'string')) {
    throw new TypeError('rop4 images: ui group needs a non-empty string assets list');
  }
  if (new Set(doc.assets).size !== doc.assets.length) {
    throw new Error('rop4 images: ui group assets must be unique');
  }
  if (!Array.isArray(doc.nonPixel) || doc.nonPixel.some(/** @param {any} a */ (a) => typeof a !== 'string')) {
    throw new TypeError('rop4 images: ui group needs a string nonPixel list');
  }
  if (!Array.isArray(doc.surfaces) || doc.surfaces.length === 0) {
    throw new TypeError('rop4 images: ui group needs a non-empty surfaces table');
  }
  return Object.freeze({
    ...doc,
    assets: Object.freeze([...doc.assets]),
    nonPixel: Object.freeze([...(doc.nonPixel ?? [])]),
    surfaces: Object.freeze(doc.surfaces.map(/** @param {any} s */ (s) => Object.freeze({ ...s }))),
  });
}

/*
 *  Fetch the shared UI reference manifest (`ui.json`): the pixel files the
 *  UI surfaces draw (minigame panels, sprite-image containers, event-sprite
 *  images, popup shells) plus the per-surface art-id table. Served exactly
 *  like scene/bank groups — same pixel-asset files, same `loadScenePixels`
 *  fetch — keyed once, not per scene. Room draw calls stay room-only
 *  (format `roomofprey4-room-drawlist-v1`, never extended here); UI sprite
 *  needs resolve through the overlay resolvers below
 *  (`minigameUiAssets` / `qteUiAssets` / `resolveUiSurfacePixels`), which
 *  consume the same staged files without touching the room contract.
 */
/**
 * @param {any} fetchJson
 */
export async function loadUiImageGroup(fetchJson) {
  if (typeof fetchJson !== 'function') throw new TypeError('rop4 images: fetchJson must be a function');
  const doc = await fetchJson(uiImageGroupUrl());
  return checkUiGroup(doc);
}

/**
 * @param {any} doc
 * @param {any} what
 */
function checkStagedChild(doc, what) {
  needRecord(doc, what);
  for (const key of ['w', 'h', 'bpp', 'paletteCount', 'transparentIndex', 'stride']) {
    needInt(doc[key], `${what}.${key}`);
  }
  if (doc.w <= 0 || doc.h <= 0) throw new RangeError(`rop4 images: ${what} bad dims ${doc.w}x${doc.h}`);
  if (!Array.isArray(doc.palette) || doc.palette.length !== doc.paletteCount) {
    throw new Error(`rop4 images: ${what} palette holds ${doc.palette?.length ?? 0}/${doc.paletteCount}`);
  }
  if (typeof doc.pixelsB64 !== 'string' || doc.pixelsB64.length === 0) {
    throw new TypeError(`rop4 images: ${what} needs a base64 pixel payload`);
  }
  return doc;
}

/**
 * @param {any} doc
 * @param {any} assetName
 */
function checkAssetDoc(doc, assetName) {
  needRecord(doc, 'pixel asset');
  if (doc.format !== ROP4_IMAGE_ASSET_FORMAT) {
    throw new Error(`rop4 images: asset ${assetName} format ${doc.format} != ${ROP4_IMAGE_ASSET_FORMAT}`);
  }
  if (doc.asset !== assetName) throw new Error(`rop4 images: asset file answers ${doc.asset} for ${assetName}`);
  if (!Array.isArray(doc.children) || doc.children.length !== doc.childCount) {
    throw new Error(`rop4 images: asset ${assetName} children ${doc.children?.length ?? 0}/${doc.childCount}`);
  }
  for (const c of doc.children) checkStagedChild(c, `${assetName}#${c?.index}`);
  return doc;
}

/*
 * Fetch every pixel-asset file of a group (scene or bank); returns a
 * frozen `Map(assetName -> frozen asset doc)`. Missing/foreign files
 * throw.
 */
/**
 * @param {any} fetchJson
 * @param {any} group
 */
export async function loadScenePixels(fetchJson, group) {
  if (typeof fetchJson !== 'function') throw new TypeError('rop4 images: fetchJson must be a function');
  needRecord(group, 'group');
  if (!Array.isArray(group.assets)) throw new TypeError('rop4 images: group needs a string assets list');
  const out = new Map();
  await Promise.all(group.assets.map(/** @param {any} name */ async (name) => {
    const doc = await fetchJson(scenePixelAssetUrl(name));
    out.set(name, Object.freeze(checkAssetDoc(doc, name)));
  }));
  return Object.freeze(out);
}

/*
 * Fetch pixel-asset files from the REST staging (`scripts/rop4-stage-rest.mjs`, see
 * `restPixelAssetUrl`): the 370 records no scene/bank/UI/CG group carries. Returns a frozen
 * `Map(assetName -> frozen asset doc)` exactly like `loadScenePixels`.
 */
/**
 * @param {any} fetchJson
 * @param {any} names
 */
export async function loadRestPixels(fetchJson, names) {
  if (typeof fetchJson !== 'function') throw new TypeError('rop4 images: fetchJson must be a function');
  if (!Array.isArray(names)) throw new TypeError('rop4 images: names must be a string array');
  const out = new Map();
  await Promise.all(names.map(/** @param {any} name */ async (name) => {
    const doc = await fetchJson(restPixelAssetUrl(name));
    out.set(name, Object.freeze(checkAssetDoc(doc, name)));
  }));
  return Object.freeze(out);
}

/*
 * Pixel-asset names one draw call needs. Background calls need their
 * `asset`; sprite calls need their `imgAsset` (the def/spr/raw names on
 * the same call are sprite-def DATA with no pixel file — reported via
 * `nonPixelForCall`, never guessed). Hotspot calls need no pixels.
 */
/**
 * @param {any} call
 */
export function pixelAssetsForCall(call) {
  needRecord(call, 'draw call');
  if (call.kind === 'background') {
    if (typeof call.asset !== 'string') throw new TypeError('rop4 images: background call needs a string asset');
    return Object.freeze([call.asset]);
  }
  if (call.kind === 'sprite') {
    if (typeof call.imgAsset !== 'string') throw new TypeError('rop4 images: sprite call needs a string imgAsset');
    return Object.freeze([call.imgAsset]);
  }
  if (call.kind === 'hotspot') return Object.freeze([]);
  throw new Error(`rop4 images: unknown draw-call kind ${call.kind}`);
}

/* Sprite-def DATA names on a draw call (no pixel files exist for these). */
/**
 * @param {any} call
 */
export function nonPixelForCall(call) {
  needRecord(call, 'draw call');
  if (call.kind !== 'sprite') return Object.freeze([]);
  const out = [];
  for (const key of ['defAsset', 'sprAsset', 'rawAsset']) {
    if (typeof call[key] === 'string') out.push(call[key]);
  }
  return Object.freeze(out);
}

/*
 * Resolve one draw call against a loaded pixel map: returns the frozen
 * staged children (frames) for its pixel asset. Hotspots resolve to an
 * empty list (rect + evtIdx, no pixels); missing pixel files throw.
 */
/**
 * @param {any} call
 * @param {any} pixelMap
 */
export function resolveCallPixels(call, pixelMap) {
  needRecord(call, 'draw call');
  if (!pixelMap || typeof pixelMap.get !== 'function') {
    throw new TypeError('rop4 images: pixelMap must be a Map from loadScenePixels');
  }
  const names = pixelAssetsForCall(call);
  if (names.length === 0) return Object.freeze([]);
  const doc = pixelMap.get(names[0]);
  if (!doc) throw new Error(`rop4 images: pixel asset ${names[0]} not loaded (scene group under-fetched?)`);
  return Object.freeze([...doc.children]);
}

const B64_LUT = new Uint8Array(128);
{
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  for (let i = 0; i < alphabet.length; i += 1) B64_LUT[alphabet.charCodeAt(i)] = i;
}
const UP5 = new Uint8Array(32);
for (let i = 0; i < 32; i += 1) UP5[i] = (i << 3) | (i >> 2);
const UP6 = new Uint8Array(64);
for (let i = 0; i < 64; i += 1) UP6[i] = (i << 2) | (i >> 4);
const IS_LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;

/* Decode a base64 pixel payload without DOM helpers (ASCII-only input). */
/**
 * @param {any} b64
 */
function b64ToBytes(b64) {
  const len = b64.length;
  let padding = 0;
  if (len >= 2 && b64.charCodeAt(len - 1) === 61) {
    padding = b64.charCodeAt(len - 2) === 61 ? 2 : 1;
  }
  const outLen = ((len * 3) >> 2) - padding;
  const out = new Uint8Array(outLen);
  let o = 0;
  const full = len - (padding ? 4 : 0);
  for (let i = 0; i < full; i += 4) {
    const c0 = b64.charCodeAt(i);
    const c1 = b64.charCodeAt(i + 1);
    const c2 = b64.charCodeAt(i + 2);
    const c3 = b64.charCodeAt(i + 3);
    const triple = ((c0 < 128 ? B64_LUT[c0] : 0) << 18)
      | ((c1 < 128 ? B64_LUT[c1] : 0) << 12)
      | ((c2 < 128 ? B64_LUT[c2] : 0) << 6)
      | (c3 < 128 ? B64_LUT[c3] : 0);
    out[o++] = (triple >> 16) & 0xff;
    out[o++] = (triple >> 8) & 0xff;
    out[o++] = triple & 0xff;
  }
  if (padding) {
    const i = full;
    const c0 = b64.charCodeAt(i);
    const c1 = b64.charCodeAt(i + 1);
    const c2 = b64.charCodeAt(i + 2);
    const c3 = b64.charCodeAt(i + 3);
    const triple = ((c0 < 128 ? B64_LUT[c0] : 0) << 18)
      | ((c1 < 128 ? B64_LUT[c1] : 0) << 12)
      | ((c2 < 128 ? B64_LUT[c2] : 0) << 6)
      | (c3 < 128 ? B64_LUT[c3] : 0);
    if (o < outLen) out[o++] = (triple >> 16) & 0xff;
    if (o < outLen) out[o++] = (triple >> 8) & 0xff;
    if (o < outLen) out[o++] = triple & 0xff;
  }
  return out;
}

/* Palette index of pixel (x, y) in a staged child (4bpp high-nibble-first). */
/**
 * @param {any} child
 * @param {any} x
 * @param {any} y
 */
export function stagedPixelIndex(child, x, y) {
  checkStagedChild(child, 'staged child');
  if (x < 0 || x >= child.w || y < 0 || y >= child.h) {
    throw new RangeError(`rop4 images: pixel (${x},${y}) outside ${child.w}x${child.h}`);
  }
  const bytes = b64ToBytes(child.pixelsB64);
  if (child.bpp === 8) return bytes[y * child.stride + x];
  if (child.bpp === 4) {
    const byte = bytes[y * child.stride + (x >> 1)];
    return (x & 1) === 0 ? (byte >> 4) & 0x0f : byte & 0x0f;
  }
  throw new RangeError(`rop4 images: staged 16bpp direct pixels are unobserved in the corpus (child ${child.w}x${child.h})`);
}

/*
 * Expand a staged child to RGBA bytes (w*h*4), key-only alpha mirroring
 * `decodeChildToRgba` (byte-equal, pinned by test): alpha 0 IFF the
 * pixel's palette index IS `transparentIndex`; everything else 255,
 * INCLUDING black. `keyOverride` selects the
 * `loadImageObjectWithPalette 0x74024` path (default: the staged index).
 */
/**
 * @param {any} v
 */
function staged565Word(v) {
  return (UP5[(v >> 11) & 0x1f] | (UP6[(v >> 5) & 0x3f] << 8) | (UP5[v & 0x1f] << 16) | 0xff000000) >>> 0;
}

/**
 * @param {any} st
 */
function buildStagedPal32(st) {
  const pal32 = new Uint32Array(st.lutLen);
  pal32.fill(0xff000000);
  const palCount = Math.min(st.palette.length, st.lutLen);
  for (let i = 0; i < palCount; i += 1) {
    pal32[i] = st.isKey[i] === 1 ? 0 : staged565Word(st.palette[i]);
  }
  return pal32;
}

/**
 * @param {any} st
 * @param {any} pal32
 * @param {any} out32
 */
function expandStaged8Le(st, pal32, out32) {
  for (let y = 0; y < st.h; y += 1) {
    const rowOff = y * st.stride;
    const dstOff = y * st.w;
    for (let x = 0; x < st.w; x += 1) out32[dstOff + x] = pal32[st.bytes[rowOff + x]];
  }
}

/**
 * @param {any} st
 * @param {any} pal32
 * @param {any} out32
 */
function expandStaged4Le(st, pal32, out32) {
  const pairs = st.w >> 1;
  const odd = st.w & 1;
  for (let y = 0; y < st.h; y += 1) {
    const rowOff = y * st.stride;
    let dst = y * st.w;
    for (let bx = 0; bx < pairs; bx += 1) {
      const byte = st.bytes[rowOff + bx];
      out32[dst++] = pal32[(byte >> 4) & 0x0f];
      out32[dst++] = pal32[byte & 0x0f];
    }
    if (odd) out32[dst] = pal32[(st.bytes[rowOff + pairs] >> 4) & 0x0f];
  }
}

/**
 * @param {any} st
 * @param {any} rowOff
 * @param {any} x
 */
function stagedBePixelIndex(st, rowOff, x) {
  if (st.bpp === 8) return st.bytes[rowOff + x];
  const byte = st.bytes[rowOff + (x >> 1)];
  return (x & 1) === 0 ? (byte >> 4) & 0x0f : byte & 0x0f;
}

/**
 * @param {any} st
 * @param {any} idx
 * @param {any} o
 */
function paintStagedBePixel(st, idx, o) {
  if (st.isKey[idx] === 1) {
    st.out[o + 3] = 0;
    return;
  }
  const [r, g, b] = rgb565ToRgb(st.palette[idx]);
  st.out[o] = r;
  st.out[o + 1] = g;
  st.out[o + 2] = b;
  st.out[o + 3] = 255;
}

/**
 * @param {any} st
 */
function expandStagedBe(st) {
  for (let y = 0; y < st.h; y += 1) {
    const rowOff = y * st.stride;
    for (let x = 0; x < st.w; x += 1) {
      paintStagedBePixel(st, stagedBePixelIndex(st, rowOff, x), (y * st.w + x) * 4);
    }
  }
}

/**
 * @param {any} child
 * @param {any} keyOverride
 */
export function expandStagedChild(child, { keyOverride = null } = {}) {
  checkStagedChild(child, 'staged child');
  const { w, h, bpp, stride, palette } = child;
  if (bpp !== 8 && bpp !== 4) {
    throw new RangeError(`rop4 images: staged 16bpp direct pixels are unobserved in the corpus (child ${w}x${h})`);
  }
  // Native draw compare: EVERY palette entry equal to the key colour is
  // skipped (SDKGraphics::drawRegion 0x682a4, `cmp r7,r8` 0x69150), so the
  // staged first-key `transparentIndex` alone under-keys the 16 children that
  // hold several 0xF81F entries (see image-codec.js `paletteKeyFlags`).
  const st = {
    w, h, bpp, stride, palette,
    isKey: paletteKeyFlags(palette, keyOverride === null ? TRANSPARENT_KEY_565 : keyOverride),
    bytes: b64ToBytes(child.pixelsB64),
    out: new Uint8ClampedArray(w * h * 4),
    lutLen: bpp === 4 ? 16 : 256,
  };
  if (IS_LITTLE_ENDIAN) {
    const pal32 = buildStagedPal32(st);
    const out32 = new Uint32Array(st.out.buffer);
    if (bpp === 8) expandStaged8Le(st, pal32, out32);
    else expandStaged4Le(st, pal32, out32);
    return st.out;
  }
  expandStagedBe(st);
  return st.out;
}

/* The native transparency key this split serves (never a colour). */
export function transparentKey() {
  return TRANSPARENT_KEY_565;
}

/* ---------------- UI overlay stream (widened contract, room pins intact) ----
 *
 *  LAYERING (byte-verified in the guest; this is why UI is a SEPARATE
 *  stream the host composites after the room list, never entries in it):
 *  - Room: `DrawObjects 0xbc4bc` <- `Map::DrawMap 0xa9dfc` <-
 *    `EventMgr::PreRender 0x8a924` (BL `0x8a9ec`) and
 *    `GameFrame::PreRender 0x965d0` (BLs `0x96650`/`0x96700`).
 *  - UI after room, same frame: `GameFrame::PreRender 0x965d0` calls the
 *    UI routine `0x96740 -> 0x94a64` AFTER its DrawMap calls (read
 *    straight-line off the frame tail: DrawMap `0x96700`, then UI
 *    `0x96740` inside the per-frame loop).
 *  - QTE/battle/UI overlay: `EventMgr::PostRender 0x8a770` ->
 *    `QTE::draw 0xc4a7c` (sole BL caller `0x8a778`) plus
 *    `UI_DrawSingleComponent 0x49964` (BLs `0x8a8b8`/`0x8a8c8`);
 *    `UI_DrawSubMenu 0x94b88`'s sole BL caller `0x96390` lives in the UI
 *    fn `0x96294`. None of these is on the DrawObjects path.
 *  Mixing UI sprites into `buildRoP4RoomDrawList` would break the pinned
 *  room format AND misrepresent engine order, so the room list stays
 *  byte-identical and UI resolves here: same staged files, same
 *  `loadScenePixels` fetch, overlay entries with their own format tag.
 *  No geometry is invented: staged children prove asset/child/dims; child
 *  selection and screen position stay named UNKNOWNs except where a render
 *  fn pins them (panel bg children in `ROP4_MINIGAME_PANEL_BG_CHILD`).
 *
 *  LOCK CONTAINER, SETTLED (was `UNKNOWN-lock-strips-2160-vs-2172`):
 *  `Lock init 0xae2a8` builds container `0x870 + 0xc = 0x87c = 2172`
 *  (`mov r5,#0x870 0xae2c4`, `add r5,r5,#0xc 0xae2cc`) and passes it as
 *  r3 to all four `SP_LoadSpriteRes 0xcb094` sites
 *  (`0xae318/0xae32c/0xae340/0xae354`; animIds from `r6 = 0x880
 *  0xae2d0` +1/+6/+2/+7 = 2177/2182/2178/2183). Corroborated by the same
 *  idiom in the MicroScope load (`mov r2,#0x880 0xae124` +3 = 2179,
 *  `mov r3,#0x870 0xae128` +0xd = 0x87d = 2173, load `0xae13c`).
 *  Runtime choice is `df2172_0`; `df2160_0` is the sprite-pairing
 *  merger container for defs 2177/2178 (n=1 path: id = imgBase, table
 *  ignored) — explained, both staged.
 *  2184/2185 are direct image loads, not SPR defs: 2184 via
 *  `GameStart::Init 0x9ab14` (`LoadGbmMerger 0x9ea64 0x9ab24`), 2185
 *  via the `*::LoadGageImg` family (`LoadGbm 0x9ead8`); SPR 2181 stays
 *  open (see `ROP4_UNKNOWN_SYNCHRO_FX`).
 */

/* Overlay-list format tag (distinct from the room draw-list tag). */
export const ROP4_UI_OVERLAY_FORMAT = 'roomofprey4-ui-overlay-v1';

/* Frame layering addresses (all byte-verified BL sites / entries). */
export const ROP4_GAMEFRAME_PRERENDER_ADDR = 0x965d0;
export const ROP4_UI_AFTER_ROOM_CALLSITE = 0x96740;
export const ROP4_UI_DRAW_FN_ADDR = 0x94a64;
export const ROP4_POSTRENDER_ADDR = 0x8a770;
export const ROP4_QTE_DRAW_ADDR = 0xc4a7c;
export const ROP4_QTE_DRAW_CALLSITE = 0x8a778;
export const ROP4_UI_DRAW_SINGLE_ADDR = 0x49964;
export const ROP4_UI_DRAW_SUBMENU_ADDR = 0x94b88;
export const ROP4_UI_DRAW_SUBMENU_CALLER = 0x96390;
export const ROP4_SP_DRAW_SPRITE_AUTO_ADDR = 0xc9a44;
export const ROP4_SP_LOAD_SPRITE_RES_ADDR = 0xcb094;
/* Lock strip loader (settles the 2160-vs-2172 chooser at df2172_0). */
export const ROP4_LOCK_INIT_ADDR = 0xae2a8;
export const ROP4_LOCK_CONTAINER_IMMS = Object.freeze({ mov: 0xae2c4, add: 0xae2cc });
export const ROP4_LOCK_STRIP_LOAD_SITES = Object.freeze([0xae318, 0xae32c, 0xae340, 0xae354]);
/* MicroScope strip loader (same idiom, corroborates the convention). */
export const ROP4_MICROSCOPE_LOAD_SITE = 0xae13c;

/* Overlay entries composite after the room list (never inside it). */
export const ROP4_UI_AFTER_ROOM_Z = 'UI-after-room (GameFrame::PreRender @0x965d0: room DrawMap @0x96650/@0x96700, then UI @0x96740->@0x94a64; QTE/battle overlay via EventMgr::PostRender @0x8a770->QTE::draw @0xc4a7c @0x8a778; room list byte-identical)';
/* UI-auto namespace, REVERSED (was the second blocked contract; see
 *  `.analysis/rop4/spec-content/uiauto.md`). A control wire art id `w`
 *  (u8 blob mem `+0x1a`, e.g. keyword 49/51/2, title 169) resolves in two
 *  levels, both with Loader + Draw cited:
 *  - wire -> sprite def `d = w + 1945 (0x799)`: `add r3,#0x790` at
 *    `0x4a08c` (TopState), `0x4a224` (ReturnFrame), `0x49630`
 *    (UI_SetComponentSingle), `0x49494` (UI_SetComponentActivated), each
 *    followed by `add r3,#9` (`0x4a090/0x4a228/0x49634/0x4949c`). The
 *    input word is the per-comp index array `[frame+0x5c]` (u16/comp),
 *    filled verbatim from the blob art bytes by `UICore::loadResIndex
 *    0xce5c8` (`ldrh [comp+0x1a] 0xce608` -> `strh [index] 0xce614`).
 *    Loader: `SP_LoadAutoSprite_GbmDataIdx 0xcb094+0xb8 = 0xcb14c`
 *    (via `TopState 0x4a0ac`, `ReturnFrame 0x4a244`,
 *    `UI_SetComponentSingle 0x49658`, `UI_SetComponentActivated
 *    0x494b8`), which tail-calls `SP_LoadSprite 0xcaad0` (def via
 *    `UM_LoadRes 0xd2a80 0xcaae0`).
 *  - def table -> image container `c = 1886 (0x75e) + table[slot]`:
 *    `mov (r3|ip),#0x750` at `0x4a03c/0x4a1d4/0x49628/0x49484` plus `add
 *    #0xe` at `0x4a044/0x4a1dc/0x49644/0x49490`; the addition `base +
 *    table` feeds `LoadGbmMerger 0x9ea64` at `0xcb260` inside `0xcb14c`
 *    (`ldr r3,[sp,#4]` base + `ldrh table` + `add` + `bl`).
 *  - draw: `SP_DrawSpriteAuto 0xc9a44` via `BaseFrame::UI_DrawSprite
 *    0x49734` (`bl 0xc9a44 0x49810`) via `UI_DrawSingleComponent
 *    0x49964` (`bl 0x49734 0x49a2c`, positions from
 *    `UI_GetComponentPositionX/Y 0x49274/0x49238 0x499dc/0x499ec`).
 *  Every def below is fingerprinted `ui-auto` in the parsed corpus
 *  (NOT room families `938/1361/1470` def, `614/1262/1460` img, `1481`
 *  raw — `df49_0` is an A-band map, numerals prove nothing). */
export const ROP4_UI_WIRE_DEF_BASE = 1945;
export const ROP4_UI_WIRE_IMG_BASE = 1886;
export const ROP4_UI_WIRE_DEF_SITES = Object.freeze({
  add790: Object.freeze([0x4a08c, 0x4a224, 0x49630, 0x49494]),
  add9: Object.freeze([0x4a090, 0x4a228, 0x49634, 0x4949c]),
});
export const ROP4_UI_WIRE_IMG_SITES = Object.freeze({
  mov750: Object.freeze([0x4a03c, 0x4a1d4, 0x49628, 0x49484]),
  addE: Object.freeze([0x4a044, 0x4a1dc, 0x49644, 0x49490]),
});
export const ROP4_UI_WIRE_INDEX_COPY_ADDR = 0xce5c8;
export const ROP4_UI_WIRE_LOADER_ADDR = 0xcb14c;
export const ROP4_UI_WIRE_MERGER_CALLSITE = 0xcb260;
export const ROP4_UI_WIRE_DRAW_CALLSITE = 0x49810;
/* Wire id -> resolved sprite def + image container(s). `tables` are the
 *  parsed def's `table[slot]` values (ui-auto family, `n` slots);
 *  `images` are `1886 + table` staged containers. Two-slot defs (wire 24
 *  `n=2`, wire 87 `n=2`) load both containers, one per slot. */
export const ROP4_UI_WIRE_IMAGE = Object.freeze({
  1: Object.freeze({ def: 1946, tables: Object.freeze([4]), images: Object.freeze(['df1890_0']) }),
  2: Object.freeze({ def: 1947, tables: Object.freeze([0]), images: Object.freeze(['df1886_0']) }),
  3: Object.freeze({ def: 1948, tables: Object.freeze([6]), images: Object.freeze(['df1892_0']) }),
  4: Object.freeze({ def: 1949, tables: Object.freeze([13]), images: Object.freeze(['df1899_0']) }),
  5: Object.freeze({ def: 1950, tables: Object.freeze([13]), images: Object.freeze(['df1899_0']) }),
  6: Object.freeze({ def: 1951, tables: Object.freeze([13]), images: Object.freeze(['df1899_0']) }),
  7: Object.freeze({ def: 1952, tables: Object.freeze([13]), images: Object.freeze(['df1899_0']) }),
  8: Object.freeze({ def: 1953, tables: Object.freeze([7]), images: Object.freeze(['df1893_0']) }),
  9: Object.freeze({ def: 1954, tables: Object.freeze([9]), images: Object.freeze(['df1895_0']) }),
  10: Object.freeze({ def: 1955, tables: Object.freeze([9]), images: Object.freeze(['df1895_0']) }),
  11: Object.freeze({ def: 1956, tables: Object.freeze([9]), images: Object.freeze(['df1895_0']) }),
  12: Object.freeze({ def: 1957, tables: Object.freeze([9]), images: Object.freeze(['df1895_0']) }),
  13: Object.freeze({ def: 1958, tables: Object.freeze([9]), images: Object.freeze(['df1895_0']) }),
  14: Object.freeze({ def: 1959, tables: Object.freeze([9]), images: Object.freeze(['df1895_0']) }),
  15: Object.freeze({ def: 1960, tables: Object.freeze([9]), images: Object.freeze(['df1895_0']) }),
  19: Object.freeze({ def: 1964, tables: Object.freeze([10]), images: Object.freeze(['df1896_0']) }),
  20: Object.freeze({ def: 1965, tables: Object.freeze([10]), images: Object.freeze(['df1896_0']) }),
  21: Object.freeze({ def: 1966, tables: Object.freeze([11]), images: Object.freeze(['df1897_0']) }),
  23: Object.freeze({ def: 1968, tables: Object.freeze([11]), images: Object.freeze(['df1897_0']) }),
  24: Object.freeze({ def: 1969, tables: Object.freeze([15, 10]), images: Object.freeze(['df1901_0', 'df1896_0']) }),
  49: Object.freeze({ def: 1994, tables: Object.freeze([16]), images: Object.freeze(['df1902_0']) }),
  50: Object.freeze({ def: 1995, tables: Object.freeze([24]), images: Object.freeze(['df1910_0']) }),
  51: Object.freeze({ def: 1996, tables: Object.freeze([32]), images: Object.freeze(['df1918_0']) }),
  87: Object.freeze({ def: 2032, tables: Object.freeze([35, 3]), images: Object.freeze(['df1921_0', 'df1889_0']) }),
  104: Object.freeze({ def: 2049, tables: Object.freeze([15]), images: Object.freeze(['df1901_0']) }),
  105: Object.freeze({ def: 2050, tables: Object.freeze([15]), images: Object.freeze(['df1901_0']) }),
  106: Object.freeze({ def: 2051, tables: Object.freeze([15]), images: Object.freeze(['df1901_0']) }),
  108: Object.freeze({ def: 2053, tables: Object.freeze([42]), images: Object.freeze(['df1928_0']) }),
  110: Object.freeze({ def: 2055, tables: Object.freeze([42]), images: Object.freeze(['df1928_0']) }),
  112: Object.freeze({ def: 2057, tables: Object.freeze([42]), images: Object.freeze(['df1928_0']) }),
  114: Object.freeze({ def: 2059, tables: Object.freeze([4]), images: Object.freeze(['df1890_0']) }),
  148: Object.freeze({ def: 2093, tables: Object.freeze([55]), images: Object.freeze(['df1941_0']) }),
  149: Object.freeze({ def: 2094, tables: Object.freeze([55]), images: Object.freeze(['df1941_0']) }),
  151: Object.freeze({ def: 2096, tables: Object.freeze([10]), images: Object.freeze(['df1896_0']) }),
  152: Object.freeze({ def: 2097, tables: Object.freeze([10]), images: Object.freeze(['df1896_0']) }),
  153: Object.freeze({ def: 2098, tables: Object.freeze([13]), images: Object.freeze(['df1899_0']) }),
  154: Object.freeze({ def: 2099, tables: Object.freeze([13]), images: Object.freeze(['df1899_0']) }),
  169: Object.freeze({ def: 2114, tables: Object.freeze([58]), images: Object.freeze(['df1944_0']) }),
});
/* Overlay draw position is DERIVED (blob + code), never stored: the blob
 *  carries base `x/y (+0x14/+0x16)` + scales `wp/hp (+0x18/+0x19)`, and
 *  `UIInterpreter::Event_GetComponentPositionX 0xd0460` /
 *  `Y 0xd04f4` (veneers `BaseFrame::UI_GetComponentPositionX/Y
 *  0x49274/0x49238`, called from `UI_DrawSingleComponent 0x49964` at
 *  `0x499dc/0x499f0` with flag 1) compute `base + wp|hp*scale/100`
 *  (scaleW/H `[[ui+0x110]+8/+0xa]`, fixed-point `K` at `0xd04cc/0xd055c`).
 *  This is NOT the collision rect (which adds the state-cell `dx/dy` and
 *  carries `w/h` via `Event_GetComponentCollision* 0xd06c8-0xd07d0`).
 *  `uiOverlayEntries` therefore takes the caller-measured `{x, y}` (from
 *  the blob fields through this formula) and never invents them. */
export const ROP4_UI_POS_ADDR = Object.freeze({ x: 0xd0460, y: 0xd04f4 });
export const ROP4_UI_POS_VENEER = Object.freeze({ x: 0x49274, y: 0x49238 });
export const ROP4_UI_POS_CALLSITES = Object.freeze([0x499dc, 0x499f0]);
/* Which staged child a sprite cell shows is state-driven (action/frame). */
export const ROP4_UNKNOWN_UI_CHILD_SELECT = 'UNKNOWN-ui-child-select (live sprite action/cell; staged children prove dims only, never the choice)';
/* 2184/2185 are direct IMAGE loads, not SPR defs: 2184 = GameStart image
 *  (`GameStart::Init 0x9a9c0`: `mov r1,#0x880` + 8 `0x9ab14/0x9ab1c` =
 *  0x888, `LoadGbmMerger 0x9ea64 0x9ab24`; staged `df2184_0`, 2
 *  children); 2185 = shared gauge strip (`CM_LoadGageImg 0x52d24`,
 *  `KW_LoadGageImg 0xa6990`, `CE_LoadGageImg 0xd41f8`: `mov #0x880` + 9
 *  = 0x889, `LoadGbm 0x9ead8`; staged `df2185_0`, 1x12 raw-single). No
 *  sprite-def record exists for either — expected, not a gap. SPR 2181
 *  stays open (unattributed family, no pairing, no merger load site
 *  passes 0x885, synchro render draws via getGbm directly). */
export const ROP4_UNKNOWN_SYNCHRO_FX = 'UNKNOWN-synchro-fx-2181 (SPR 2181 unattributed with no pairing and no runtime load; 2184/2185 resolved as direct image loads — see above)';

/* Minigame panel container per gameIdx (slot table + render fns in the
 *  spec-minigames README: block df2166 / micro df2170 / doorblock df2168 /
 *  synchro df2165 / keypad df2167 / lock df2169). */
export const ROP4_MINIGAME_PANEL_ASSET = Object.freeze({
  0: 'df2166_0', 1: 'df2166_0', 2: 'df2170_0', 3: 'df2170_0', 4: 'df2168_0',
  5: 'df2165_0', 6: 'df2165_0', 7: 'df2167_0', 8: 'df2167_0', 9: 'df2167_0',
  10: 'df2169_0',
});
/* Per-family render entry (address pins the panel claim). */
export const ROP4_MINIGAME_RENDER_ADDR = Object.freeze({
  block: 0xadaa4, microscope: 0xadea8, doorblock: 0xaecd0,
  synchro: 0xb09c8, keypad: 0xaf688, lock: 0xae45c,
});
/* Pinned panel-bg child per gameIdx (`getGbm(bg)` in each render fn):
 *  block 8 (240x240, slot-00), micro 0 (500x240 strip, slot-02),
 *  doorblock 12 (204x240 + art ladder 0xaef50, slot-04), synchro 27
 *  (240x240, slot-05), keypad 0 (240x240 + keys 1..12 41x26 + display 13
 *  178x46, slot-08), lock 10 (240x240 + digits 0..9 131x61, slot-10). */
export const ROP4_MINIGAME_PANEL_BG_CHILD = Object.freeze({
  0: 8, 1: 8, 2: 0, 3: 0, 4: 12, 5: 27, 6: 27, 7: 0, 8: 0, 9: 0, 10: 10,
});
/* Sprite-def -> staged image container (parsed pairings + load sites).
 *  Absent def = open (2181 unattributed with no pairing; 2184/2185 with no
 *  def record at all). `status` says whether the draw/load path pins it:
 *  - settled: runtime load passes this container (Lock 0xae2a8 chain,
 *    MicroScope 0xae13c, QTE binding corroborated by staged counts);
 *  - settled-dangling: settled container, but the pairing check flags
 *    maxChild against the 1-child container (binding quirk #2);
 *  - weak-cite: staged per README slot evidence only (door anim 2176 is
 *    unattributed in the parsed families). */
export const ROP4_MINIGAME_SPR_IMAGE = Object.freeze({
  2176: Object.freeze({ image: 'df2171_0', status: 'settled', reason: 'MiniGame_DoorBlockInitialize @0xae944: mov r3,#0x870 @0xae984 + 0xb @0xae994 = 0x87b = 2171, anim 0x880 @0xae99c = 2176, SP_LoadSpriteRes @0xcb094 @0xae9a0' }),
  2177: Object.freeze({ image: 'df2172_0', status: 'settled', reason: 'Lock init @0xae2a8 chain (mov @0xae2c4 + add @0xae2cc = 0x87c), loads @0xae318/@0xae32c/@0xae340/@0xae354' }),
  2178: Object.freeze({ image: 'df2172_0', status: 'settled', reason: 'Lock init @0xae2a8 chain (mov @0xae2c4 + add @0xae2cc = 0x87c), loads @0xae318/@0xae32c/@0xae340/@0xae354' }),
  2182: Object.freeze({ image: 'df2172_0', status: 'settled-dangling', reason: 'Lock init @0xae2a8 chain passes 0x87c, but pairing ok:false (maxChild 1 vs 1-child container; binding quirk #2)' }),
  2183: Object.freeze({ image: 'df2172_0', status: 'settled-dangling', reason: 'Lock init @0xae2a8 chain passes 0x87c, but pairing ok:false (maxChild 1 vs 1-child container; binding quirk #2)' }),
  2179: Object.freeze({ image: 'df2173_0', status: 'settled', reason: 'mini/microscope family; MicroScope load @0xae13c (r2 0x880+3, r3 0x870+0xd = 0x87d); 21 children staged' }),
  2180: Object.freeze({ image: 'df2174_0', status: 'settled', reason: 'mini/qte family + QTE::init @0xc56d0 (anim 0x880+4 @0xc56dc = 2180, base 0x870+0xe @0xc56e4 = 2174, SP_LoadSpriteRes @0xcb094 @0xc56ec); 33 children staged' }),
});
/* The Lock dial's runtime strip container (settles 2160-vs-2172). */
export const ROP4_LOCK_STRIP_CONTAINER = 'df2172_0';
/* QTE fx (SPR 2180) + win/lose cards (BigPopup record selectors in the
 *  df2126_0 shell; card->child selection stays open). */
export const ROP4_QTE_FX_IMAGE = Object.freeze({
  2180: Object.freeze({ image: 'df2174_0', status: 'settled', reason: 'mini/qte family + QTE::init @0xc56d0 (anim 0x880+4 @0xc56dc = 2180, base 0x870+0xe @0xc56e4 = 2174, SP_LoadSpriteRes @0xcb094 @0xc56ec); 33 children staged' }),
});
export const ROP4_QTE_CARD_SHELL = 'df2126_0';
export const ROP4_QTE_CARD_IDS = Object.freeze(['card-0x55', 'card-0x56']);

/* Minigame family name per gameIdx (mirrors the surface contract). */
/**
 * @param {any} gameIdx
 */
function minigameFamilyOf(gameIdx) {
  if (gameIdx === 0 || gameIdx === 1) return 'block';
  if (gameIdx === 2 || gameIdx === 3) return 'microscope';
  if (gameIdx === 4) return 'doorblock';
  if (gameIdx === 5 || gameIdx === 6) return 'synchro';
  if (gameIdx >= 7 && gameIdx <= 9) return 'keypad';
  if (gameIdx === 10) return 'lock';
  throw new RangeError(`rop4 images: gameIdx out of range 0..10: ${gameIdx}`);
}

/* SPR defs each minigame family draws (absent = open, never guessed). */
/**
 * @param {any} gameIdx
 */
function minigameSprDefs(gameIdx) {
  const family = minigameFamilyOf(gameIdx);
  switch (family) {
    case 'block': return Object.freeze([]);
    case 'microscope': return Object.freeze([2179]);
    case 'doorblock': return Object.freeze([2176]);
    case 'synchro': return Object.freeze([2181]);
    case 'keypad': return Object.freeze([]);
    case 'lock': return Object.freeze([2177, 2178, 2182, 2183]);
    default: throw new RangeError(`rop4 images: gameIdx out of range 0..10: ${gameIdx}`);
  }
}

/*
 * Resolver path for the minigame surface (`minigame-ui.js` mounts by
 * gameIdx and declares no art ids of its own — this maps its gameIdx to
 * the staged panel + sprite-image containers WITHOUT changing its
 * interface). Pure descriptor (no pixels, no fetch): `{gameIdx, family,
 * panel, panelBgChild, renderAddr, sprites: [{def, defAsset, image,
 * status, reason}]}`. SPR ids with no settled container (2181, and the
 * 2184/2185 namespace which has no def record at all) resolve to
 * `image: null` with the reason — the chooser stays open, never guessed.
 */
/**
 * @param {any} gameIdx
 */
export function minigameUiAssets(gameIdx) {
  needInt(gameIdx, 'gameIdx');
  const family = minigameFamilyOf(gameIdx);
  const sprites = minigameSprDefs(gameIdx).map(/** @param {any} def */ (def) => {
    const hit = (/** @type {any} */ (ROP4_MINIGAME_SPR_IMAGE))[def];
    if (!hit) {
      return Object.freeze({
        def,
        defAsset: `df${def}_0`,
        image: null,
        status: def === 2181 ? 'open-unattributed' : 'open-no-def-record',
        reason: def === 2181
          ? 'SPR 2181 unattributed family with no pairing; not claimed'
          : ROP4_UNKNOWN_SYNCHRO_FX,
      });
    }
    return Object.freeze({ def, defAsset: `df${def}_0`, image: hit.image, status: hit.status, reason: hit.reason });
  });
  return Object.freeze({
    gameIdx,
    family,
    panel: (/** @type {any} */ (ROP4_MINIGAME_PANEL_ASSET))[gameIdx],
    panelBgChild: (/** @type {any} */ (ROP4_MINIGAME_PANEL_BG_CHILD))[gameIdx],
    renderAddr: (/** @type {any} */ (ROP4_MINIGAME_RENDER_ADDR))[family],
    sprites: Object.freeze(sprites),
    z: ROP4_UI_AFTER_ROOM_Z,
  });
}

/*
 * Resolver path for the QTE driver (`qte.js` mounts by kind/aux and draws
 * through `QTE::draw 0xc4a7c` in the PostRender overlay — this maps its
 * fx SPR + win/lose cards to staged files WITHOUT changing its
 * interface). Card->child selection inside the shell stays open.
 */
export function qteUiAssets() {
  return Object.freeze({
    fx: Object.freeze([Object.freeze({
      def: 2180,
      defAsset: 'df2180_0',
      image: ROP4_QTE_FX_IMAGE[2180].image,
      status: ROP4_QTE_FX_IMAGE[2180].status,
      reason: ROP4_QTE_FX_IMAGE[2180].reason,
    })]),
    cards: Object.freeze({
      ids: ROP4_QTE_CARD_IDS,
      shell: ROP4_QTE_CARD_SHELL,
      select: 'UNKNOWN-qte-card-select (card->child selection inside df2126_0 unreversed)',
    }),
    drawAddr: ROP4_QTE_DRAW_ADDR,
    postRender: ROP4_POSTRENDER_ADDR,
    drawCallsite: ROP4_QTE_DRAW_CALLSITE,
    z: ROP4_UI_AFTER_ROOM_Z,
  });
}

/*
 * Resolver path for the control layer (`controls.js` declares wire art ids
 * — u8 blob mem +0x1a — with pinned rects). The UI-auto namespace is
 * reversed (see `ROP4_UI_WIRE_IMAGE`): returns a frozen array with one
 * frozen entry per loaded slot — `{wire, def, defAsset, table, image}`
 * — so a two-slot def (wire 24, wire 87) yields two entries. Unknown
 * (unstaged, unmapped) wire ids still fail closed, never guessed.
 */
/**
 * @param {any} wireId
 */
export function resolveControlWireArt(wireId) {
  needInt(wireId, 'wireId');
  const hit = (/** @type {any} */ (ROP4_UI_WIRE_IMAGE))[wireId];
  if (!hit) {
    throw new Error(`rop4 images: control wire art ${wireId} has no staged container (not in ROP4_UI_WIRE_IMAGE — unstaged frame art, never guessed)`);
  }
  return Object.freeze(hit.tables.map(/** @param {any} table @param {any} slot */ (table, slot) => Object.freeze({
    wire: wireId,
    def: hit.def,
    defAsset: `df${hit.def}_0`,
    table,
    image: hit.images[slot],
  })));
}

/* One surface row of the loaded UI group (fail-closed on unknown names). */
/**
 * @param {any} uiGroup
 * @param {any} surfaceName
 */
export function uiSurfaceRow(uiGroup, surfaceName) {
  needRecord(uiGroup, 'ui group');
  if (typeof surfaceName !== 'string' || surfaceName.length === 0) {
    throw new TypeError(`rop4 images: surface name must be a non-empty string, got ${surfaceName}`);
  }
  const row = (uiGroup.surfaces ?? []).find(/** @param {any} s */ (s) => s.surface === surfaceName);
  if (!row) throw new Error(`rop4 images: ui surface ${surfaceName} not listed (21-row table)`);
  return row;
}

/* Staged pixel-asset names a surface needs: `df<N>_0` ids plus the
 *  containers behind numeric UI-auto wire ids (via `ROP4_UI_WIRE_IMAGE`;
 *  `(def-only)` sprite DATA and `card-*` selectors are reported via
 *  `uiUnresolvedForSurface`, never as files). */
/**
 * @param {any} uiGroup
 * @param {any} surfaceName
 */
export function uiPixelAssetsForSurface(uiGroup, surfaceName) {
  const row = uiSurfaceRow(uiGroup, surfaceName);
  const /** @type {any[]} */ out = [];
  for (const id of row.ids ?? []) {
    if (typeof id === 'number') {
      const hit = (/** @type {any} */ (ROP4_UI_WIRE_IMAGE))[id];
      if (!hit) throw new Error(`rop4 images: ui surface ${surfaceName} wire ${id} has no staged container`);
      for (const image of hit.images) {
        if (!out.includes(image)) out.push(image);
      }
      continue;
    }
    if (typeof id !== 'string') continue;
    if (id.endsWith('(def-only)') || id.startsWith('card-')) continue;
    if (!/^df\d+_0$/.test(id)) throw new Error(`rop4 images: ui surface ${surfaceName} id ${id} is not a staged pixel file`);
    if (!out.includes(id)) out.push(id);
  }
  return Object.freeze(out);
}

/* Surface entries with NO staged pixel file: `(def-only)` DATA, `card-*`
 *  selectors, and numeric UI-auto wire ids with no staged container (the
 *  honest remainder — currently none: every numeric wire id on a listed
 *  surface resolves through `ROP4_UI_WIRE_IMAGE`). */
/**
 * @param {any} uiGroup
 * @param {any} surfaceName
 */
export function uiUnresolvedForSurface(uiGroup, surfaceName) {
  const row = uiSurfaceRow(uiGroup, surfaceName);
  return Object.freeze((row.ids ?? []).filter(/** @param {any} id */ (id) => {
    if (typeof id === 'number') return !(/** @type {any} */ (ROP4_UI_WIRE_IMAGE))[id];
    if (typeof id !== 'string') return true;
    return id.endsWith('(def-only)') || id.startsWith('card-');
  }));
}

/*
 * Resolve a UI surface against a loaded UI pixel map (from
 * `loadScenePixels(fetchJson, uiGroup)`): frozen `[{asset, childCount,
 * children: [{index, w, h, bpp}]}]` — ids and dimensions, never pixels.
 * `unresolvable`/`no-art` surfaces fail closed with their fenced reason;
 * missing pixel files throw.
 */
/**
 * @param {any} uiGroup
 * @param {any} surfaceName
 * @param {any} pixelMap
 */
export function resolveUiSurfacePixels(uiGroup, surfaceName, pixelMap) {
  const row = uiSurfaceRow(uiGroup, surfaceName);
  if (!pixelMap || typeof pixelMap.get !== 'function') {
    throw new TypeError('rop4 images: pixelMap must be a Map from loadScenePixels');
  }
  if (row.status === 'unresolvable' || row.status === 'no-art') {
    throw new Error(`rop4 images: ui surface ${surfaceName} carries no staged pixels (${row.status}: ${row.note})`);
  }
  const names = uiPixelAssetsForSurface(uiGroup, surfaceName);
  if (names.length === 0) {
    throw new Error(`rop4 images: ui surface ${surfaceName} lists no staged pixel files`);
  }
  return Object.freeze(names.map(/** @param {any} name */ (name) => {
    const doc = pixelMap.get(name);
    if (!doc) throw new Error(`rop4 images: pixel asset ${name} not loaded (ui group under-fetched?)`);
    return Object.freeze({
      asset: name,
      childCount: doc.childCount,
      children: Object.freeze(doc.children.map(/** @param {any} c */ (c) => Object.freeze({
        index: c.index, w: c.w, h: c.h, bpp: c.bpp,
      }))),
    });
  }));
}

/*
 * Overlay entries for one surface: one frozen entry per staged child
 * (`{surface, asset, child, w, h, key, select, x, y, z}`) for the host to
 * composite after the room list. `select` is the pinned bg-child choice
 * where a render fn pins it, else the open child-select UNKNOWN.
 * `x`/`y` carry the caller-measured draw position (blob base + code
 * scale via `ROP4_UI_POS_ADDR`, e.g. keyword boxmore (321,204)); `null`
 * means unpositioned — positions are code/state-driven and never
 * invented here.
 */
/**
 * @param {any} uiGroup
 * @param {any} surfaceName
 * @param {any} pixelMap
 * @param {any} bgChild
 */
export function uiOverlayEntries(uiGroup, surfaceName, pixelMap, { bgChild = null, x = null, y = null } = {}) {
  if ((x !== null && !Number.isInteger(x)) || (y !== null && !Number.isInteger(y))) {
    throw new TypeError(`rop4 images: overlay position must be integers or null, got (${x},${y})`);
  }
  const resolved = resolveUiSurfacePixels(uiGroup, surfaceName, pixelMap);
  const out = [];
  for (const file of resolved) {
    for (const c of file.children) {
      out.push(Object.freeze({
        format: ROP4_UI_OVERLAY_FORMAT,
        surface: surfaceName,
        asset: file.asset,
        child: c.index,
        w: c.w,
        h: c.h,
        key: TRANSPARENT_KEY_565,
        select: bgChild !== null && c.index === bgChild
          ? `pinned-bg-child ${bgChild} (render fn getGbm(${bgChild}))`
          : ROP4_UNKNOWN_UI_CHILD_SELECT,
        x,
        y,
        z: ROP4_UI_AFTER_ROOM_Z,
      }));
    }
  }
  return Object.freeze(out);
}

/* ---------------- Effect-CG stream (RoP4-CG job + draw-arms job + argrole-23) --------------------
 *
 *  WHY A THIRD STREAM: these 35 containers are room-play opcode effects —
 *  the VM banks them as `effectImage` / `focusLine` / `battleCheck` records
 *  with no pixel consumer (`src/game/rop4/vm-rop4.js` cases 20/21/25/93/
 *  101), while the room list (`buildRoP4RoomDrawList`) draws only scene
 *  header bg + keyedA/B/C tables and the UI stream draws only ui.json
 *  surfaces. All three namespaces stay byte-identical; effects resolve
 *  here through `cg.json`, the same staged files, the same
 *  `loadScenePixels` fetch. Staging binds pixels — the effect renderer
 *  that draws them is still open (staging alone renders nothing).
 *
 *  LOADERS (byte-verified BL sites) + NATIVE PAINT (draw sites):
 *  - ops 20/21: case `0x8b15c` -> `bl SetEffectImage 0x87a0c 0x8b168`,
 *    slot 2 `0x87a38` (op20) / slot 3 `0x87a84` (op21) ->
 *    `LoadEvtSpr 0x81100` (`0x87a68` / `0x87aa4/0x87ac0`) ->
 *    `SP_LoadSpriteRes 0xcb094 0x81178` (def 1527+t0 n=1, img 1491+t0,
 *    caller-passed register via `lsl/add/asr 0x81144-0x81174`, never an
 *    immediate; t0 is the `ldrsb [ev+#0xd6] 0x87a58/0x87a90` /
 *    `[ev+#0xda] 0x87aac` script-operand byte filled by `GetFuncByteToken
 *    0x874a4`). Staged t0 slots: 0/1/2/3/4 (1491-1495) + 6/7 (1497/1498) +
 *    10/11/12 (1501-1503) + 14-21 (1505-1512) + 24 (1515) + 28-35
 *    (1519-1526). Fail-closed t0: 5 (1496, zero loader corpus-wide) +
 *    13/22/23/25/26/27 (1504/1513/1514/1516/1517/1518, unreachable-only
 *    sites). Every staged one paints >=1,000 disciplined pixels (weakest
 *    1511 at 1,146).
 *    Paint: draw fn `0x811ac` sites `0x81328/0x813bc` via
 *    `SP_DrawSprite_Res 0xca404`, driven from the engine arm `0x8a6b8`.
 *    Reach: op20 149/188, op21 14/18 sites.
 *  - op93 (focus-line 1493): case `0x8b440` -> `LoadFocusLine 0x810b4
 *    0x8b9d0` (def 0x5F9=1529: `mov #0x5f0 0x810d4` + `add #9 0x810e0`;
 *    img 0x5D5=1493: `mov #0x5d0 0x810d8` + `add #5 0x810e4`) ->
 *    `SP_LoadSpriteRes 0xcb094 0x810ec`. Paint: the +0x2ce cell is read
 *    render-side at `PostRender 0x8a544`. Reach: 718/805 sites.
 *  - op101 slot (eff-scroll 1495): `SetScreenEffect` slot `0x8811c`
 *    (via dispatcher `0x88064`) -> `b SetEffScroll 0xa7ec4 0x881c4`
 *    (def 1531 n=1). Paint: the camera-effect path (`TickMovie` case 92
 *    `0x87194` parks on `Camera::IsEffOn 0xa79c4`). Reach: 1482/1734.
 *  - op25 (eye-play): case `0x8b214` -> `bl LoadEyePlay 0x80fbc
 *    0x8b22c` (operand guard `cmp #8 0x80fc0`; def 1573+r1 via
 *    `0x620+5 0x80fe8/0x80ff0`; imgBase 1563 via `0x610+0xb
 *    0x80ffc/0x81004`) -> `SP_LoadSpriteRes 0xcb094 0x81010`.
 *    Corpus operands {0,1,8} -> defs 1573/1574/1581 tables [9,0]/[9,1]/
 *    [9,8] -> drawn union {1572 slot0 always, 1563/1564/1571 slot1}.
 *    Paint: draw fn `0x819e8` site `0x81aa8` via `SP_DrawSpriteEff
 *    0xc9f2c`, driven from `0x8a730`. Reach: 36/63 sites, banks [26,86].
 *  The 7 unstaged op20/21 slots (1496 + 1504/1513/1514/1516/1517/1518) have
 *  no reachable loader and stay unreferenced with the 6 banners (op25
 *  operands exactly {0,1,8}; defs 1575-1580 never occur) and the 2 gauge
 *  strips 2186/2187 (separate live gap, queued separately) —
 *  `effectCgAssetForImage` fail-closes on all of them, never guessed.
 *  - draw arms (live gaps, staged with the CG group through the same
 *    `loadScenePixels`/`loadCgImageGroup` mechanism, no new fetch path):
 *    op75 event-icon thumbs df2196_0 (`EventMgr::SetIconImg 0x8024c`:
 *    `mov r1,#0x890 0x8025c` + `add r1,#4 0x80260` -> img 0x894 = 2196,
 *    `bl LoadGbmMerger 0x9ea64 0x80270` into evmgr+0x798; writer op75 slot
 *    `0x8a0a4` tails `b 0x8024c 0x8a0ec`; 35/35 sites reachable) painted
 *    by the icon loop `0x8000c` (via `0x7ffcc` fallthrough over the same
 *    +0x7a0 table / +0x7b2 count, per entry `bl 0x9ad80 0x80060` child
 *    fetch + `bl 0x9e6d4 0x800b8` blit, hosted `0x88f1c 0x88f40`).
 *    op117 collect-popup icon df2124_0 (`GameFrame::SetCollectPopup
 *    0x95d6c` first-popup arm `mov r1,#0x840 0x95e48` + `add r1,#0xc
 *    0x95e4c` -> img 0x84c = 2124, `bl LoadGbmMerger 0x9ea64 0x95e54`
 *    into obj+0x130, taken in BOTH +0xfc branches rejoining `0x95d90`;
 *    writer op117 worker `0x87d10`, t0 always 1; 69/80 sites reachable,
 *    11 dead-scene) painted by popup draw `0x9544c` kind-1 arm `0x95968`
 *    (child 1 via `bl 0x9ad80 0x95630` + `bl 0x9e63c 0x95694` from
 *    +0x130, host `0x96294 0x962f4` unconditional).
 *    Frame-init map sliver df2123_0 (`GameFrame::LoadMapSetBack 0x94b30`:
 *    `mov r2,#0x850 0x94b44` + `add r2,#7 0x94b50` -> def 0x857 = 2135,
 *    `mov r3,#0x840 0x94b48` + `add r3,#0xb 0x94b54` -> img 0x84b = 2123,
 *    tail-B `SP_LoadSpriteRes 0xcb094 0x94b58` into gameframe+0x138, sole
 *    caller `LoadGameRes 0x96b54 0x96c18`; no carrying opcode) painted two
 *    ways off the same +0x138 slot: thunk `0x94b0c` -> `0xca93c` ->
 *    `0xca8d4` -> `bl 0x9e838 0xca90c` (called unconditionally `0x9698c
 *    0x96a6c`) and mode-3 `0x94a64` -> `bl 0xca404 0x94aec` (host
 *    `0x96740`).
 *    Title-boot plates df2128_0 (`TitleFrame::SetState 0xcce84` state-20
 *    arm `0xcd224`: `add r0,r4,#0xc4` + `mov r1,#0x850 0xcd228` = 2128 +
 *    `bl LoadGbmMerger 0x9ea64 0xcd22c` into obj+0xc4, on the
 *    unconditional boot chain SetState(1) `0xce32c` -> 20 `0xcd868` -> 6;
 *    table base PC+8 = `0xccec4`, DEFAULT `0xccf84`; no carrying opcode)
 *    painted by the state-6 arm `0xcdcd4` and the state-20 arm `0xce01c`
 *    (both re-read +0xc4 via `bl 0x9ad80` + `bl 0x9e7a8`).
 */

/* Effect-CG group format tag (distinct from scene/bank/ui tags). */
export const ROP4_CG_IMAGES_FORMAT = 'roomofprey4-cg-images-v1';

/* The 38 staged effect-CG pixel assets (`cg.json`, 169 children). */
export const ROP4_CG_EFFECT_ASSETS = Object.freeze([
  'df1491_0', 'df1492_0', 'df1493_0', 'df1494_0', 'df1495_0',
  'df1497_0', 'df1498_0', 'df1501_0', 'df1502_0', 'df1503_0',
  'df1505_0', 'df1506_0', 'df1507_0', 'df1508_0', 'df1509_0',
  'df1510_0', 'df1511_0', 'df1512_0', 'df1515_0', 'df1519_0',
  'df1520_0', 'df1521_0', 'df1522_0', 'df1523_0', 'df1524_0',
  'df1525_0', 'df1526_0',
  'df1563_0', 'df1564_0', 'df1571_0', 'df1572_0',
  'df2120_0',
  'df2123_0', 'df2124_0', 'df2128_0',
  'df2186_0', 'df2187_0',
  'df2196_0',
]);

/* Sprite-def DATA on the same load calls (no pixel files, listed as
 *  `nonPixel` in cg.json — never served as images). */
export const ROP4_CG_DEF_NONPIXEL = Object.freeze([
  'df1527_0', 'df1528_0', 'df1529_0', 'df1530_0', 'df1531_0',
  'df1533_0', 'df1534_0', 'df1537_0', 'df1538_0', 'df1539_0',
  'df1541_0', 'df1542_0', 'df1543_0', 'df1544_0', 'df1545_0',
  'df1546_0', 'df1547_0', 'df1548_0', 'df1551_0', 'df1555_0',
  'df1556_0', 'df1557_0', 'df1558_0', 'df1559_0', 'df1560_0',
  'df1561_0', 'df1562_0',
  'df1573_0', 'df1574_0', 'df1581_0', 'df2135_0',
]);

/* op20/21 effect-image id -> staged asset (`LoadEvtSpr` img 1491+t0).
 *  Resolution is list membership in `ROP4_CG_EFFECT_ASSETS`: the 27 staged
 *  t0 slots resolve, and so do the other staged effect assets by the same
 *  arithmetic. The 7 unstaged slots (t0 5/13/22/23/25/26/27 ->
 *  1496/1504/1513/1514/1516/1517/1518, no reachable loader) and anything
 *  unlisted fail closed, never guessed. */
/**
 * @param {any} image
 */
export function effectCgAssetForImage(image) {
  needInt(image, 'effect image id');
  const asset = image + 1491;
  const name = `df${asset}_0`;
  if (!ROP4_CG_EFFECT_ASSETS.includes(name)) {
    throw new Error(`rop4 images: effect image ${image} (container ${name}) has no staged pixels (no pinned loader — df1494_0 and out-of-range ids stay unreferenced, never guessed)`);
  }
  return name;
}

/* op25 eye-play operand -> staged banner pair `[slot0, slot1]`
 *  (`LoadEyePlay` def 1573+r1 tables [9,0]/[9,1]/[9,8]; slot0 1572
 *  always). Corpus operands are {0,1,8}; the operand guard (`cmp #8
 *  0x80fc0`) no-ops 9+, and 2..7 are unobserved — all fail closed. */
const EYE_PLAY_SLOT1 = new Map([[0, 'df1563_0'], [1, 'df1564_0'], [8, 'df1571_0']]);

/**
 * @param {any} operand
 */
export function eyePlayCgAssets(operand) {
  needInt(operand, 'eye-play operand');
  const slot1 = EYE_PLAY_SLOT1.get(operand) ?? null;
  if (slot1 === null) {
    throw new Error(`rop4 images: eye-play operand ${operand} has no staged banner (corpus {0,1,8}; guard no-ops 9+, 2..7 unobserved — never guessed)`);
  }
  return Object.freeze(['df1572_0', slot1]);
}

/* op75 event-icon thumbs (`EventMgr::SetIconImg 0x8024c`, img 0x894).
 *  The icon table (evmgr+0x7a0/+0x7b2) is banked per op75 site; the draw
 *  loop `0x8000c` blits every entry from this one staged group. */
export function iconThumbsCgAsset() {
  return 'df2196_0';
}

/* op117 collect-popup icon (`SetCollectPopup 0x95d6c` first-popup arm,
 *  img 0x84c into obj+0x130; kind-1 arm paints child 1). */
export function collectPopupCgAsset() {
  return 'df2124_0';
}

/* Frame-init map sliver (`LoadMapSetBack 0x94b30`, def 2135 / img 2123
 *  into gameframe+0x138; no carrying opcode — GameFrame map paint reads
 *  the slot via `0x94b0c` / `0x94a64`). */
export function mapSliverCgAsset() {
  return 'df2123_0';
}

/* Title-boot plates (`SetState` state-20 arm `0xcd224`, img 0x850 into
 *  obj+0xc4; no carrying opcode — title paint re-reads the slot in state
 *  20 `0xce01c` and state 6 `0xcdcd4`). */
export function titlePlatesCgAsset() {
  return 'df2128_0';
}

/* Pack-local URL of the shared effect-CG reference manifest. */
export function cgImageGroupUrl() {
  return '/assets4/images/cg.json';
}

/**
 * @param {any} doc
 */
function checkCgGroup(doc) {
  needRecord(doc, 'cg group');
  if (doc.format !== ROP4_CG_IMAGES_FORMAT) {
    throw new Error(`rop4 images: cg group format ${doc.format} != ${ROP4_CG_IMAGES_FORMAT}`);
  }
  if (doc.group !== 'cg') throw new Error(`rop4 images: cg group answers for group ${doc.group}`);
  if (!Array.isArray(doc.assets) || doc.assets.length !== ROP4_CG_EFFECT_ASSETS.length) {
    throw new TypeError(`rop4 images: cg group needs exactly ${ROP4_CG_EFFECT_ASSETS.length} staged effect assets`);
  }
  for (const name of ROP4_CG_EFFECT_ASSETS) {
    if (!doc.assets.includes(name)) throw new Error(`rop4 images: cg group missing effect asset ${name}`);
  }
  if (!Array.isArray(doc.nonPixel) || doc.nonPixel.some(/** @param {any} a */ (a) => typeof a !== 'string')) {
    throw new TypeError('rop4 images: cg group needs a string nonPixel list');
  }
  for (const name of ROP4_CG_DEF_NONPIXEL) {
    if (!doc.nonPixel.includes(name)) throw new Error(`rop4 images: cg group missing def ${name}`);
  }
  if (!Array.isArray(doc.bindings) || doc.bindings.length === 0) {
    throw new TypeError('rop4 images: cg group needs a non-empty op bindings table');
  }
  return Object.freeze({
    ...doc,
    assets: Object.freeze([...doc.assets]),
    nonPixel: Object.freeze([...doc.nonPixel]),
    bindings: Object.freeze(doc.bindings.map(/** @param {any} b */ (b) => Object.freeze({ ...b }))),
  });
}

/*
 * Fetch the shared effect-CG reference manifest (`cg.json`): the 35 pixel
 * files the reachable opcode effects draw plus the op -> asset bindings
 * table. Served exactly like scene/bank/ui groups — same pixel-asset
 * files, same `loadScenePixels` fetch — keyed once, not per scene.
 */
/**
 * @param {any} fetchJson
 */
export async function loadCgImageGroup(fetchJson) {
  if (typeof fetchJson !== 'function') throw new TypeError('rop4 images: fetchJson must be a function');
  const doc = await fetchJson(cgImageGroupUrl());
  return checkCgGroup(doc);
}
