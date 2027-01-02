// @ts-check
/** Pack-4 boot initialisation: staged JSON load, audio host, option row,
 *  session construction and canvas mount for `boot.js`. */

import { loadRoP4Scenario } from '../domain/scenario.js';
import { RoP4GameSession } from '../application/vm.js';
import { ROP4_PACK } from '../../../game/packs/rop4-pack.js';
import { resolveAssetSrc } from '../../../resources/assets.js';
import { safeBrowserStorage } from '../../../storage/safe-storage.js';
import { createRoP4AudioHost } from '../presentation/ui/audio-host.js';
import {
  ROP4_OPTION_DEFAULTS, rop4AudioBytesFromOptions, sanitizeRoP4Options, loadRoP4Profile,
} from '../application/save.js';
import { setNativeMxFont, getNativeMxFont } from '../presentation/render/native-font.js';
import { createMxFont } from '../presentation/render/mx-text.js';
import { Rop4Renderer, getRop4RendererForCanvas } from '../presentation/render/index.js';

/** @param {any} ctx @returns {Promise<any>} */
export async function loadBootJsonSet(ctx) {
  const fetchJson = ctx.fetchJson;
  const [scenarioJson, mapsJson, contentJson, audioJson, textbanksJson, manifestJson, fontMxJson] = await Promise.all([
    fetchJson('scenario.json'),
    fetchJson('maps.json'),
    fetchJson('content.json').catch(() => null),
    fetchJson('audio.json').catch(() => null),
    fetchJson('textbanks.json').catch(() => null),
    fetchJson('manifest.json').catch(() => null),
    fetchJson('font-mx.json').catch(() => null),
  ]);
  // The real MX bitmap font (EFont::LoadFont @0x7dbc4 -> df1683_0/df1684_0/df1685_0, baked from the guest's
  // own MX engine by tools/rop-audit/rop4-font-cpu.py): installed once; every pack-4 text painter reads it.
  if (fontMxJson) setNativeMxFont(createMxFont(fontMxJson));
  ctx.scenarioJson = scenarioJson;
  ctx.mapsJson = mapsJson;
  ctx.contentJson = contentJson;
  ctx.audioJson = audioJson;
  ctx.textbanksJson = textbanksJson;
  ctx.manifestJson = manifestJson;
  ctx.fontMxJson = fontMxJson;
  ctx.scenario = loadRoP4Scenario(scenarioJson);
}

/** @param {any} ctx @returns {any} */
export function initAudioHost(ctx) {
  const audioSrcByRecord = new Map();
  for (const entry of ctx.manifestJson?.audio ?? []) {
    if (entry?.name && entry?.src) audioSrcByRecord.set(entry.name, resolveAssetSrc(entry.src, ctx.siteBase));
  }
  ctx.audioSrcByRecord = audioSrcByRecord;
  ctx.audioSrcForTrack = /** @param {any} track @returns {any} */ (track) => {
    const byManifest = track?.record ? audioSrcByRecord.get(track.record) : null;
    if (byManifest) return byManifest;
    const hash = track?.vfs?.hash;
    if (typeof hash === 'string' && /^[0-9a-f]+$/.test(hash)) {
      return resolveAssetSrc(`/assets4/audio/${hash}.ogg`, ctx.siteBase);
    }
    return null;
  };
  const stagedAudioTracks = Array.isArray(ctx.audioJson?.tracks) ? ctx.audioJson.tracks : [];
  ctx.stagedAudioTracks = stagedAudioTracks;
  ctx.audioFirstSrc = stagedAudioTracks.length > 0 ? ctx.audioSrcForTrack(stagedAudioTracks[0]) : null;
  ctx.audioHost = createRoP4AudioHost(/** @type {any} */ ({ tracks: stagedAudioTracks, srcFor: ctx.audioSrcForTrack }));
}

/** @param {any} ctx @returns {any} */
export function feedOptionBytesToAudio(ctx) {
  const { bgm, sfx } = rop4AudioBytesFromOptions(ctx.optionBytes);
  ctx.audioHost.setOptionBytes({ bgm, sfx });
}

/** @param {any} ctx @param {any} row @param {any} via @returns {any} */
export function applyOptionRow(ctx, row, via) {
  ctx.optionBytes = sanitizeRoP4Options(row);
  ctx.optionsVia = via;
  feedOptionBytesToAudio(ctx);
  return [...ctx.optionBytes];
}

/** @param {any} ctx @param {any} store @returns {any} */
export function applyStoredOptionsToAudio(ctx, store) {
  let prof = null;
  try {
    prof = loadRoP4Profile(store);
  } catch { return { via: ctx.optionsVia, applied: false }; }
  if (!prof || prof.via !== 'profile'
    || !Array.isArray(prof.options) || prof.options.length !== ROP4_OPTION_DEFAULTS.length) {
    return { via: ctx.optionsVia, applied: false };
  }
  try {
    applyOptionRow(ctx, prof.options, 'profile');
  } catch { return { via: ctx.optionsVia, applied: false }; }
  return { via: 'profile', applied: true };
}

/** @param {any} ctx @returns {any} */
export function initOptionRow(ctx) {
  ctx.optionBytes = [...ROP4_OPTION_DEFAULTS];
  ctx.optionsVia = 'default';
  feedOptionBytesToAudio(ctx);
  try {
    const bootStore = safeBrowserStorage(ctx.storage);
    if (bootStore) applyStoredOptionsToAudio(ctx, bootStore);
  } catch { /* expected: defaults stand — a fresh device plays everything */ }
}

/** @param {any} vibrate @param {any} getOptions @returns {any} */
function makeBootVibrateHook(vibrate, getOptions) {
  if (typeof vibrate !== 'function') return undefined;
  return /** @param {any} ms @returns {any} */ (ms) => {
    if ((getOptions()[3] | 0) !== 0) vibrate(ms);
  };
}

/** @param {any} vmMaps @param {any} vibrate @param {any} getOptions @param {any} patchPolicy @returns {any} */
export function makeBootSession(vmMaps, vibrate, getOptions, patchPolicy = null) {
  return new RoP4GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions: new Map(),
    gamePack: ROP4_PACK,
    clearCount: 0,
    vibrate: makeBootVibrateHook(vibrate, getOptions),
    patchPolicy,
  });
}

/** @param {any} ctx @param {any} renderer @returns {any} */
export function bindRenderer(ctx, renderer = null) {
  if (renderer) {
    ctx.renderer = renderer;
  } else if (ctx.canvas) {
    ctx.renderer = getRop4RendererForCanvas(ctx.canvas) ?? new Rop4Renderer(ctx.canvas);
  } else {
    ctx.renderer = new Rop4Renderer(null);
  }
  const font = getNativeMxFont();
  if (font) ctx.renderer.setFont(font);
  return ctx.renderer;
}

/** @param {any} ctx @returns {any} */
export function bindCanvas2d(ctx) {
  try {
    ctx.ctx2d = typeof ctx.canvas.getContext === 'function' ? ctx.canvas.getContext('2d') : null;
  } catch { ctx.ctx2d = null; }
}
