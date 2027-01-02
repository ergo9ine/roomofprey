// @ts-check
/**
 * Boot payload installation, first-boot profile, stored options, and icon advances.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { loadManifest, groupChildren, siteBaseFromUrl } from '../../../../resources/assets.js';
import { loadSprites } from '../../../../resources/sprites.js';
import { loadMaps, INITIAL_BG_RESOLUTION } from '../../../../resources/maps.js';
import { loadCatalogs, getCharacterProfile, getProfileName } from '../../../../resources/catalogs.js';
import { loadLinkedText } from '../../../../resources/linked-text.js';
import { createBitmapFont } from '../../../../platform/classic/font.js';
import { exactIconAdvances } from '../../../../platform/classic/scene.js';
import { fingerprintOf } from '../../application/saves.js';
import { PROFILE_KEY, storeProfile } from '../../../../storage/profile.js';
import { callLane, packOf } from './shared.js';
import { locationHrefOf } from './dom.js';
import { resolveStorage } from './fetch.js';

/**
 * @param {any} c
 * @param {any} fontJson
 * @returns {any}
 */
function installBootFont(c, fontJson) {
  const font = createBitmapFont(fontJson);
  c.state.assets.bitmapFont = font;
  if (c.renderer && typeof c.renderer.setFont === 'function') c.renderer.setFont(font);
  return font;
}

/**
 * Exact map-image dimensions for the session camera geometry (mirrors the
 * app.js loop): every `mt/_IMG_M_*` manifest record plus the native
 * initial-load resolution aliases.
 * @param {any} manifestJson
 * @param {any} manifest
 * @returns {Record<number, { w: number, h: number }>}
 */
function buildImageDimensions(manifestJson, manifest) {
  /** @type {Record<string, { w: number, h: number }>} */
  const dims = {};
  for (const record of manifestJson.records) {
    const name = record.name;
    if (!name || !name.startsWith('mt/_IMG_M_')) continue;
    const id = Number(name.slice('mt/_IMG_M_'.length));
    if (!Number.isInteger(id)) continue;
    const first = manifest.imageById.get(record.imageIds[0]);
    if (first) dims[id] = { w: first.width, h: first.height };
  }
  for (const [initialId, rule] of Object.entries(INITIAL_BG_RESOLUTION)) {
    if (dims[initialId] === undefined && dims[rule.raw] !== undefined) {
      dims[initialId] = { ...dims[rule.raw] };
    }
  }
  return dims;
}

/**
 * Every maps.json room image must have a measured dimension before a session
 * can mount (app.js fails boot otherwise).
 * @param {any} mapsJson
 * @param {Record<number, { w: number, h: number }>} dims
 * @returns {boolean}
 */
function assertBootMapDimensions(mapsJson, dims) {
  for (const map of mapsJson.maps) {
    if (dims[map.imageId] === undefined) {
      throw new Error(`map ${map.id} image ${map.imageId} dimensions missing`);
    }
  }
  return true;
}

/**
 * Load and install every boot payload, preserving app.js mutation order:
 * manifest -> SFX preload -> sprites/maps/raw -> catalogs/linked text ->
 * catalog names/character identity -> font -> image dimensions -> fingerprint.
 * @param {any} c
 * @param {{ manifest: any, sprites: any, maps: any, font: any, catalogs: any, linked: any }} payloads
 * @returns {any}
 */
export function applyBootPayloads(c, payloads) {
  const assets = c.state.assets;
  const manifestJson = payloads.manifest;
  // Rebase runtime media URLs against the page base so the same build
  // works from the domain root and from a project subpath.
  const manifest = loadManifest(manifestJson, { base: siteBaseFromUrl(locationHrefOf(c)) });
  assets.manifest = manifest;
  callLane(c, 'preloadNativeEffectSounds');
  assets.sprites = loadSprites(payloads.sprites);
  assets.maps = loadMaps(payloads.maps);
  assets.mapsJsonRaw = payloads.maps;
  assets.spritesJsonRaw = payloads.sprites;
  const catalogs = loadCatalogs(payloads.catalogs);
  assets.catalogs = catalogs;
  assets.linkedText = loadLinkedText(payloads.linked);
  assets.catalogNames = new Set(manifestJson.records.map(/** @param {any} record */ (record) => record.name).filter(Boolean));
  // Catalog-backed character identity for same-profile clearing and
  // profile popup titles (RDI5 profile links, RDI4 names).
  c.state.session.characterData = {
    profileOfRow: /** @param {any} rowId */ (rowId) => getCharacterProfile(catalogs, rowId),
    profileName: /** @param {any} id */ (id) => getProfileName(catalogs, id),
  };
  installBootFont(c, payloads.font);
  assets.imageDimensions = buildImageDimensions(manifestJson, manifest);
  assertBootMapDimensions(payloads.maps, assets.imageDimensions);
  assets.fingerprint = fingerprintOf(manifestJson);
  return assets;
}

/**
 * First-boot profile creation (`FirstSetting` writes ot10 on a true first
 * boot), preserving an existing profile and swallowing failed writes.
 * @param {any} c
 * @returns {any}
 */
function bootstrapBootProfile(c) {
  const sessionState = c.state.session;
  const storage = resolveStorage(c);
  let needsInitialProfile = false;
  if (packOf(c)?.id === 1 && storage && typeof storage.getItem === 'function') {
    try {
      needsInitialProfile = storage.getItem(PROFILE_KEY) === null;
    } catch {
      /* expected: loadProfile/currentProfile supplies the native RAM defaults */
    }
  }
  const loaded = callLane(c, 'currentProfile');
  const profile = loaded ?? sessionState.profile ?? null;
  if (needsInitialProfile) {
    try {
      sessionState.profile = storeProfile(storage, profile);
    } catch {
      /* expected: native ignores a failed initial write */
    }
  }
  return sessionState.profile ?? profile;
}

/**
 * Stored option values take effect through the single live owners
 * (volume/BGM/SFX/tick/text); persistence failures never break boot. The
 * 801 KB title music then starts buffering during the splash (S07-02), only
 * after a stored BGM OFF has already been applied.
 * @param {any} c
 * @returns {boolean}
 */
function applyBootOptions(c) {
  const profile = c.state.session.profile ?? null;
  try {
    callLane(c, 'applyOptionsLive', profile?.options);
  } catch {
    /* expected: stored options stay for the next options commit */
  }
  if (packOf(c)?.id !== 1) return false;
  if (c.state.options.bgmEnabled !== true) return false;
  try {
    callLane(c, 'preloadNativeTitleBgm');
  } catch {
    /* expected: title BGM prefetch is best-effort */
  }
  return true;
}

/**
 * Exact icon advances from c/RPT1 child image widths (frames 0..8).
 * @param {any} c
 * @returns {any}
 */
function installBootIcons(c) {
  const assets = c.state.assets;
  const manifest = assets.manifest;
  if (!manifest) return null;
  const rpt1 = groupChildren(manifest, 'c/RPT1');
  assets.iconAdvances = exactIconAdvances(rpt1.slice(0, 9).map(/** @param {any} image */ (image) => image.width));
  assets.iconItems = rpt1.slice(0, 9).map(/** @param {any} image */ (image) => ({ url: image.src, format: image.format }));
  return assets.iconItems;
}

/**
 * Profile + options + icons, in the App's boot order.
 * @param {any} c
 * @returns {any}
 */
export function bootstrapBootPreferences(c) {
  const profile = bootstrapBootProfile(c);
  applyBootOptions(c);
  installBootIcons(c);
  return profile;
}
