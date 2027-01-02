// @ts-check
/**
 * Pack-1 (`검은방`) host boot lane (Wave 4 Option A, Stage 4B-2a).
 *
 * Extracted from `src/app.js`:
 * - the boot-captured DOM handle bank (former `src/app.js:580-609`),
 * - the shared `Renderer` + request gate + browser storage seam
 *   (former `src/app.js:620-621`),
 * - `fetchJson` (former `src/app.js:8563-8568`),
 * - `boot()` (former `src/app.js:19325-19462`): the six boot payloads,
 *   manifest/image-dimension preflight, first-boot profile write, stored
 *   option application, exact icon advances, startup splash hand-off and
 *   the three startup preflights,
 * - the `?inspect=1` lazy inspector trigger.
 *
 * Importing this module has ZERO side effects: DOM capture, renderer
 * construction, storage resolution, listener binding and the rAF frame-pump
 * start all happen inside `installRop1BootLane(c)` / `bootRop1Host(c)`.
 * `c.addCleanup(...)` removes every bound listener and cancels the active
 * `requestAnimationFrame` handle; a stopped pump wrapper refuses any further
 * pump invocation that this lane schedules after teardown.
 *
 * Cross-lane work is reached only through `c.api.<fnName>(...)` (or the
 * documented `c.ports` seams) so a partially installed host stays inert:
 * `preloadNativeEffectSounds` / `preloadNativeTitleBgm` (audio),
 * `currentProfile` / `applyOptionsLive` / `reportError` (options-saves),
 * `enterStartupSplash` / `splashLive` / `preflightStartup*` /
 * `commitSplashPaint` / `handoffSplashToTitle` (title-front) and
 * `buildInspector` / `notify` (chrome-frame). The frame pump itself belongs to
 * its own lane and is resolved from `c.ports.frameLoop` / `c.api.frameLoop`.
 *
 * The boot flow carries no behavioral patch site, so `strict-original` and
 * `patched` run the identical native asset/profile pipeline and emit zero
 * `patchFired` events.
 */

import { loadManifest, groupChildren, siteBaseFromUrl } from '../../../resources/assets.js';
import { loadSprites } from '../../../resources/sprites.js';
import { loadMaps, INITIAL_BG_RESOLUTION } from '../../../resources/maps.js';
import { loadCatalogs, getCharacterProfile, getProfileName } from '../../../resources/catalogs.js';
import { loadLinkedText } from '../../../resources/linked-text.js';
import { createBitmapFont, isFontData } from '../../../platform/classic/font.js';
import { exactIconAdvances, createGate } from '../../../platform/classic/scene.js';
import { Rop1Renderer } from '../presentation/render/index.js';
import { fingerprintOf } from '../application/saves.js';
import { PROFILE_KEY, storeProfile } from '../../../storage/profile.js';
import { safeBrowserStorage } from '../../../storage/safe-storage.js';
import { ROP1_PACK } from '../../../game/packs/rop1-pack.js';
import { SPLASH_COUNTER_LIMIT } from '../presentation/ui/native-startup-splash.js';
import {
  createRop1HostState,
  frameSizeForViewport,
  isInspectMode,
  registerRop1LaneApi,
} from './state.js';

/** Boot-captured element handles; keys match the Stage-4A DOM bucket. */
const BOOT_DOM_IDS = Object.freeze([
  ['canvas', 'game'],
  ['status', 'status'],
  ['live', 'dialogue-live'],
  ['startBtn', 'btn-start'],
  ['newcycleBtn', 'btn-newcycle'],
  ['titleBtn', 'btn-title'],
  ['nextBtn', 'btn-next'],
  ['soundBtn', 'btn-sound'],
  ['fullBtn', 'btn-full'],
  ['pauseBtn', 'btn-pause'],
  ['bagBtn', 'btn-bag'],
  ['charsBtn', 'btn-chars'],
  ['keywordsBtn', 'btn-keywords'],
  ['quicksaveBtn', 'btn-quicksave'],
  ['minimapBtn', 'btn-minimap'],
  ['inspector', 'inspector'],
  ['panelChoice', 'panel-choice'],
  ['panelPopup', 'panel-popup'],
  ['panelNotice', 'panel-notice'],
  ['panelMinigame', 'panel-minigame'],
  ['panels', 'panels'],
  ['panelProfile', 'panel-profile'],
  ['panelInventory', 'panel-inventory'],
  ['panelMinimap', 'panel-minimap'],
  ['panelChars', 'panel-chars'],
  ['panelTransfer', 'panel-transfer'],
  ['panelKeywords', 'panel-keywords'],
  ['panelSaves', 'panel-saves'],
  ['frameError', 'frame-error'],
]);

/**
 * Per-context boot bookkeeping. WeakMap keyed by the host context so nothing
 * is retained after the host is discarded and no module-level singleton is
 * shared between mounts.
 * @typedef {object} Rop1BootRuntime
 * @property {Array<() => void>} listeners
 * @property {any} frameHandle
 * @property {boolean} pumpStarted
 * @property {boolean} pumpStopped
 */

/** @type {WeakMap<object, Rop1BootRuntime>} */
const BOOT_RUNTIME = new WeakMap();
/** @type {WeakSet<object>} */
const BOOT_INSTALLED = new WeakSet();

/**
 * Lane function lookup (`c.api.<name>`).
 * @param {any} c
 * @param {string} name
 * @returns {((...args: any[]) => any) | null}
 */
function laneFn(c, name) {
  const fn = c?.api?.[name];
  return typeof fn === 'function' ? fn : null;
}

/**
 * Call an optional lane seam; a missing seam is inert.
 * @param {any} c
 * @param {string} name
 * @param {...any} args
 * @returns {any}
 */
function callLane(c, name, ...args) {
  const fn = laneFn(c, name);
  if (!fn) return undefined;
  return fn(...args);
}

/**
 * @param {any} value
 * @returns {value is Promise<any>}
 */
function isThenable(value) {
  return !!value && typeof value.then === 'function';
}

/**
 * @param {any} c
 * @returns {Rop1BootRuntime}
 */
function bootRuntimeOf(c) {
  let runtime = BOOT_RUNTIME.get(c);
  if (!runtime) {
    runtime = { listeners: [], frameHandle: null, pumpStarted: false, pumpStopped: false };
    BOOT_RUNTIME.set(c, runtime);
  }
  return runtime;
}

/**
 * Active pack for this host context. Contract order: the integrator's port,
 * then the Stage-4A session bucket, then the Pack-1 default.
 * @param {any} c
 * @returns {any}
 */
function packOf(c) {
  return c?.ports?.gamePack ?? c?.state?.session?.gamePack ?? ROP1_PACK;
}

/**
 * Fill missing Stage-4A state buckets on a partial context, then make
 * `c.state.dom` and `c.dom` the same object. Never touches the document.
 * @param {any} c
 * @returns {any}
 */
function ensureBootState(c) {
  if (!c.state || typeof c.state !== 'object') {
    c.state = createRop1HostState({ dom: c.dom ?? null });
  }
  installMissingBuckets(c.state, c.dom ?? null);
  if (!c.state.dom || typeof c.state.dom !== 'object') c.state.dom = {};
  if (!c.dom || typeof c.dom !== 'object') c.dom = c.state.dom;
  if (c.dom !== c.state.dom) mergeDomHandles(c);
  if (!c.ports || typeof c.ports !== 'object') c.ports = {};
  if (!c.runtime || typeof c.runtime !== 'object') c.runtime = {};
  return c.state;
}

/**
 * @param {any} state
 * @param {any} dom
 * @returns {void}
 */
function installMissingBuckets(state, dom) {
  if (!state || typeof state !== 'object') return;
  const template = createRop1HostState({ dom: dom ?? state.dom ?? null });
  for (const key of Object.keys(template)) {
    if (state[key] === undefined || state[key] === null) state[key] = template[key];
  }
}

/**
 * Fold hand-injected `c.dom` handles into the shared state DOM bucket.
 * @param {any} c
 * @returns {void}
 */
function mergeDomHandles(c) {
  const target = c.state.dom;
  for (const key of Object.keys(c.dom)) {
    if (target[key] === undefined || target[key] === null) target[key] = c.dom[key];
  }
  c.dom = target;
}

/**
 * Owner document from the boot DOM handles, an injected runtime document, or
 * the page global. Headless hosts resolve to null.
 * @param {any} c
 * @returns {any}
 */
function documentOf(c) {
  const dom = c?.dom ?? null;
  const node = dom?.canvas ?? dom?.frameWrap ?? dom?.status ?? null;
  const owner = node && typeof node === 'object' ? node.ownerDocument : null;
  if (owner) return owner;
  const injected = c?.runtime?.document ?? c?.ports?.document ?? null;
  if (injected) return injected;
  try {
    return typeof document !== 'undefined' ? document : null;
  } catch {
    /* expected: restricted harness denies the document global */
    return null;
  }
}

/**
 * @param {any} doc
 * @param {string} id
 * @returns {any}
 */
function domById(doc, id) {
  try {
    return doc && typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
  } catch {
    /* expected: detached stub document rejects element lookup */
    return null;
  }
}

/**
 * @param {any} doc
 * @param {string} selector
 * @returns {any}
 */
function domBySelector(doc, selector) {
  try {
    return doc && typeof doc.querySelector === 'function' ? doc.querySelector(selector) : null;
  } catch {
    /* expected: detached stub document rejects selector lookup */
    return null;
  }
}

/**
 * Capture the former app.js top-level `getElementById` bank into `c.dom`,
 * preserving any handle the host injected first. Missing DOM stays null.
 * @param {any} c
 * @returns {any}
 */
function captureBootDom(c) {
  const dom = c.dom;
  const doc = documentOf(c);
  if (!doc) return dom;
  for (const entry of BOOT_DOM_IDS) {
    const key = entry[0];
    if (!dom[key]) dom[key] = domById(doc, entry[1]);
  }
  if (!dom.frameWrap) dom.frameWrap = domBySelector(doc, '.frame-wrap');
  return dom;
}

/**
 * Page latitude for the boot fetches: the App's `location.href`, then the
 * injected runtime/location.
 * @param {any} c
 * @returns {string}
 */
function locationHrefOf(c) {
  const runtime = c?.runtime ?? null;
  if (typeof runtime?.href === 'string') return runtime.href;
  const loc = runtime?.location ?? null;
  if (loc && typeof loc.href === 'string') return loc.href;
  try {
    return typeof location !== 'undefined' ? String(location.href ?? '') : '';
  } catch {
    /* expected: restricted harness denies the location global */
    return '';
  }
}

/**
 * Page query string for the `?inspect=1` diagnostic mode.
 * @param {any} c
 * @returns {string}
 */
function searchOf(c) {
  const runtime = c?.runtime ?? null;
  if (typeof runtime?.search === 'string') return runtime.search;
  const loc = runtime?.location ?? null;
  if (loc && typeof loc.search === 'string') return loc.search;
  try {
    return typeof location !== 'undefined' ? String(location.search ?? '') : '';
  } catch {
    /* expected: restricted harness denies the location global */
    return '';
  }
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function bootInspectMode(c) {
  if (c?.inspect === true || c?.runtime?.inspect === true) return true;
  return isInspectMode(searchOf(c));
}

/**
 * Stamp the frame boundary flags the App wrote synchronously before first
 * paint: `data-inspect` (normal play hides the external control/panel stack)
 * and the Pack-1/2 `data-pack` CSS scope. Best-effort, headless-safe.
 * @param {any} c
 * @returns {boolean}
 */
function stampBootDocument(c) {
  const doc = documentOf(c);
  const root = doc && doc.documentElement ? doc.documentElement : null;
  if (!root || typeof root.setAttribute !== 'function') return false;
  try {
    root.setAttribute('data-inspect', bootInspectMode(c) ? '1' : '0');
    const packId = packOf(c)?.id;
    if (packId === 1 || packId === 2 || packId === 4) root.setAttribute('data-pack', String(packId));
  } catch {
    /* expected: read-only documentElement in a stub harness */
    return false;
  }
  return true;
}

/**
 * @param {any} c
 * @returns {any}
 */
function windowOf(c) {
  const injected = c?.runtime?.window ?? c?.ports?.window ?? null;
  if (injected) return injected;
  const doc = documentOf(c);
  if (doc && doc.defaultView) return doc.defaultView;
  try {
    return typeof window !== 'undefined' ? window : null;
  } catch {
    /* expected: restricted harness denies the window global */
    return null;
  }
}

/**
 * Fetch implementation: explicit runtime port, then the page global.
 * @param {any} c
 * @returns {((input: any) => Promise<any>) | null}
 */
function fetchOf(c) {
  const injected = c?.runtime?.fetch ?? c?.ports?.fetch ?? null;
  if (typeof injected === 'function') return injected;
  try {
    return typeof fetch === 'function' ? fetch : null;
  } catch {
    /* expected: restricted harness denies the fetch global */
    return null;
  }
}

/**
 * Resolve one boot payload against the pack data base and the page href.
 * @param {any} c
 * @param {string} relative
 * @returns {any}
 */
function bootUrl(c, relative) {
  const href = locationHrefOf(c);
  try {
    return new URL(relative, href || 'http://localhost/');
  } catch {
    /* expected: detached harness carries no parseable href */
    return relative;
  }
}

/**
 * `fetchJson` equivalent bound to the host pack data base.
 * @param {any} c
 * @param {string} path
 * @returns {Promise<any>}
 */
async function fetchBootJson(c, path) {
  const fetchFn = fetchOf(c);
  if (typeof fetchFn !== 'function') throw new Error('자료를 불러오지 못했습니다: fetch unavailable');
  const pack = packOf(c);
  const response = await fetchFn(bootUrl(c, `${pack?.dataBase ?? 'assets/'}${path}`));
  if (!response || !response.ok) throw new Error(`자료를 불러오지 못했습니다: ${path}`);
  return response.json();
}

/**
 * The six boot payloads fetched concurrently (app.js order preserved).
 * @param {any} c
 * @returns {Promise<{ manifest: any, sprites: any, maps: any, font: any, catalogs: any, linked: any }>}
 */
async function fetchBootPayloads(c) {
  const [manifest, sprites, maps, font, catalogs, linked] = await Promise.all([
    fetchBootJson(c, 'manifest.json'),
    fetchBootJson(c, 'sprites.json'),
    fetchBootJson(c, 'maps.json'),
    fetchBootJson(c, 'font.json'),
    fetchBootJson(c, 'catalogs.json'),
    fetchBootJson(c, 'linked-text.json'),
  ]);
  return { manifest, sprites, maps, font, catalogs, linked };
}

/**
 * @param {any} c
 * @returns {any}
 */
function ensureGate(c) {
  const gate = c?.gate;
  if (gate && typeof gate.issue === 'function' && typeof gate.isCurrent === 'function') return gate;
  c.gate = createGate();
  return c.gate;
}

/**
 * Install the renderer effects host the App wired at module scope. The App's
 * `playBg` / `playEffect` are no-ops (the host loop owns audio); `notify`
 * resolves lazily so the chrome lane may install after this one.
 * @param {any} c
 * @param {any} renderer
 * @returns {boolean}
 */
function installRendererEffectsHost(c, renderer) {
  if (!renderer || typeof renderer.setEffectsHost !== 'function') return false;
  renderer.setEffectsHost({
    playBg() {},
    playEffect() {},
    notify: /** @param {any} message */ (message) => {
      callLane(c, 'notify', message);
    },
  });
  return true;
}

/**
 * Reuse an injected renderer or build the App's renderer over `#game`; a
 * headless context without a 2d-capable canvas keeps `renderer === null`.
 * @param {any} c
 * @returns {any}
 */
function ensureRenderer(c) {
  const existing = c?.renderer ?? c?.ports?.renderer ?? null;
  if (existing) {
    c.renderer = existing;
    if (c.ports && typeof c.ports === 'object') c.ports.renderer = existing;
    installRendererEffectsHost(c, existing);
    return existing;
  }
  const canvas = c?.dom?.canvas ?? null;
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  const pack = packOf(c);
  try {
    c.renderer = new Rop1Renderer(canvas, {
      nativeRgb565Presentation: pack?.id === 1,
      assetLoadTimeoutMs: pack?.id === 1 ? 30000 : 0,
    });
  } catch {
    /* expected: headless canvas stub has no usable 2d context */
    c.renderer = null;
  }
  if (c.renderer && c.ports && typeof c.ports === 'object') c.ports.renderer = c.renderer;
  if (c.renderer) installRendererEffectsHost(c, c.renderer);
  return c.renderer;
}

/**
 * Browser storage seam: explicit `c.storage` / `c.ports.storage`, then the
 * canonical blocked-storage-safe browser probe.
 * @param {any} c
 * @returns {any}
 */
function resolveStorage(c) {
  const explicit = c?.storage ?? c?.ports?.storage ?? null;
  if (explicit) return explicit;
  return safeBrowserStorage(c?.runtime?.storage ?? null);
}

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
function applyBootPayloads(c, payloads) {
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
function bootstrapBootPreferences(c) {
  const profile = bootstrapBootProfile(c);
  applyBootOptions(c);
  installBootIcons(c);
  return profile;
}

/**
 * @param {any} c
 * @returns {((now: number) => void) | null}
 */
function framePumpOf(c) {
  const candidates = [c?.ports?.frameLoop, c?.api?.frameLoop, c?.runtime?.frameLoop, c?.frameLoop];
  for (const candidate of candidates) {
    if (typeof candidate === 'function') return candidate;
  }
  return null;
}

/**
 * @param {any} c
 * @returns {((callback: any) => any) | null}
 */
function requestFrameOf(c) {
  const injected = c?.runtime?.requestAnimationFrame ?? c?.ports?.requestAnimationFrame ?? null;
  if (typeof injected === 'function') return injected;
  try {
    if (typeof requestAnimationFrame !== 'function') return null;
    return (callback) => requestAnimationFrame(callback);
  } catch {
    /* expected: restricted harness denies the rAF global */
    return null;
  }
}

/**
 * @param {any} c
 * @returns {((handle: any) => void) | null}
 */
function cancelFrameOf(c) {
  const injected = c?.runtime?.cancelAnimationFrame ?? c?.ports?.cancelAnimationFrame ?? null;
  if (typeof injected === 'function') return injected;
  try {
    if (typeof cancelAnimationFrame !== 'function') return null;
    return (handle) => cancelAnimationFrame(handle);
  } catch {
    /* expected: restricted harness denies the cAF global */
    return null;
  }
}

/**
 * Cancel this lane's pending frame handle (never throws).
 * @param {any} c
 * @param {Rop1BootRuntime} runtime
 * @returns {boolean}
 */
function cancelBootFrame(c, runtime) {
  const handle = runtime.frameHandle;
  runtime.frameHandle = null;
  if (handle === null || handle === undefined) return false;
  const cancel = cancelFrameOf(c);
  if (typeof cancel !== 'function') return false;
  try {
    cancel(handle);
  } catch {
    /* expected: inert/stub scheduler rejects cancellation */
    return false;
  }
  return true;
}

/**
 * Start the App's `requestAnimationFrame(frameLoop)` hand-off. The pump lane
 * re-arms itself; the wrapper stops re-entry after teardown so a cleaned-up
 * host cannot keep a guest frame loop alive.
 * @param {any} c
 * @returns {any}
 */
function startFramePump(c) {
  const runtime = bootRuntimeOf(c);
  cancelBootFrame(c, runtime);
  runtime.pumpStopped = false;
  const pump = framePumpOf(c);
  if (!pump) return null;
  const request = requestFrameOf(c);
  if (typeof request !== 'function') return null;
  const handle = request(/** @param {any} now */ (now) => {
    if (runtime.pumpStopped) return;
    pump(now);
  });
  runtime.frameHandle = handle ?? null;
  runtime.pumpStarted = true;
  return handle;
}

/**
 * Enter the startup splash, then start the frame pump (app.js order:
 * `enterStartupSplash(token); requestAnimationFrame(frameLoop);`).
 * @param {any} c
 * @param {number} token
 * @returns {any}
 */
function startBootSplash(c, token) {
  callLane(c, 'enterStartupSplash', token);
  return startFramePump(c);
}

/**
 * @param {any} c
 * @param {any} error
 * @param {number} token
 * @returns {boolean}
 */
function reportBootError(c, error, token) {
  const report = laneFn(c, 'reportError');
  if (report) {
    report(error, token);
    return true;
  }
  if (c?.runtime && typeof c.runtime === 'object') c.runtime.lastBootError = error;
  const status = c?.dom?.status ?? null;
  if (status && typeof status === 'object') {
    try {
      status.textContent = String(error?.message ?? error ?? '');
    } catch {
      /* expected: detached stub status node rejects text writes */
    }
  }
  return false;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function disableBootStart(c) {
  const startBtn = c?.dom?.startBtn ?? null;
  if (!startBtn || typeof startBtn !== 'object') return false;
  try {
    startBtn.disabled = true;
  } catch {
    /* expected: read-only stub start button rejects mutation */
    return false;
  }
  return true;
}

/**
 * Splash art preflight: paint the first complete splash frame or report the
 * explicit failure (never a silent skip-as-success).
 * @param {any} c
 * @param {number} token
 * @returns {any}
 */
function startSplashArtPreflight(c, token) {
  const promise = callLane(c, 'preflightStartupSplashArt', token);
  if (!isThenable(promise)) return null;
  return promise.then((art) => {
    if (!callLane(c, 'splashLive', token)) return;
    c.state.screen.splashArt = art;
    if (!c.state.screen.splash?.loadWhat && callLane(c, 'commitSplashPaint', token) !== 'painted') {
      reportBootError(c, new Error('스타트업 화면을 그릴 수 없습니다.'), token);
    }
  }).catch((error) => {
    if (!ensureGate(c).isCurrent(token)) return;
    reportBootError(c, error, token);
  });
}

/**
 * Title preflight: mark the title art ready and hand off only when the splash
 * already painted through counter 51 (app.js presentation prerequisite).
 * @param {any} c
 * @param {number} token
 * @returns {any}
 */
function startSplashTitlePreflight(c, token) {
  const promise = callLane(c, 'preflightStartupTitleArt', token);
  if (!isThenable(promise)) return null;
  return promise.then(() => {
    if (!callLane(c, 'splashLive', token)) return;
    c.state.screen.splashTitleReady = true;
    // S07-01: loadCommon p/RMI runs as fire-and-forget only after the title
    // art resolved (never inside preflightStartupCommon): the icons start
    // after the boot screen fetch and every failure is swallowed.
    try {
      callLane(c, 'preflightStartupRmiIcons');
    } catch {
      /* expected: icon prefetch is best-effort */
    }
    // S07-V01: the 31 s/RMM main-menu sprites run as fire-and-forget only
    // after the title art resolved, so the first Title -> Main paint usually
    // hits the cache instead of fetching them on the transition.
    try {
      callLane(c, 'preflightStartupMainSprites');
    } catch {
      /* expected: main-sprite prefetch is best-effort */
    }
    const splash = c.state.screen.splash;
    if (splash && splash.presented && splash.counter > SPLASH_COUNTER_LIMIT) {
      callLane(c, 'handoffSplashToTitle', token);
    }
  }).catch((error) => {
    if (!ensureGate(c).isCurrent(token)) return;
    reportBootError(c, error, token);
  });
}

/**
 * S07-V01: loadCommon c/RPT_Touch preflight beside splash/title (separate
 * from title's three loadImage calls).
 * @param {any} c
 * @param {number} token
 * @returns {any}
 */
function startSplashCommonPreflight(c, token) {
  const promise = callLane(c, 'preflightStartupCommon', token);
  if (!isThenable(promise)) return null;
  return promise.catch((error) => {
    if (!ensureGate(c).isCurrent(token)) return;
    reportBootError(c, error, token);
  });
}

/**
 * Concurrent startup preflights in app.js attach order.
 * @param {any} c
 * @param {number} token
 * @returns {any[]}
 */
function startBootPreflights(c, token) {
  return [
    startSplashArtPreflight(c, token),
    startSplashTitlePreflight(c, token),
    startSplashCommonPreflight(c, token),
  ];
}

/**
 * @param {Rop1BootRuntime} runtime
 * @param {any} target
 * @param {string} type
 * @param {(event?: any) => void} handler
 * @param {any} [options]
 * @returns {boolean}
 */
function addBootListener(runtime, target, type, handler, options) {
  if (!target || typeof target.addEventListener !== 'function') return false;
  try {
    target.addEventListener(type, handler, options);
  } catch {
    /* expected: non-DOM harness rejects listener registration */
    return false;
  }
  runtime.listeners.push(() => {
    try {
      target.removeEventListener?.(type, handler, options);
    } catch {
      /* expected: detached target ignores listener removal */
    }
  });
  return true;
}

/**
 * Viewport seam (inert unless the integrator supplies
 * `c.ports.onViewportChange`); recomputes the native 240:400 frame rect.
 * @param {any} c
 * @returns {boolean}
 */
function notifyViewportChange(c) {
  const fn = c?.ports?.onViewportChange;
  if (typeof fn !== 'function') return false;
  const win = windowOf(c);
  const width = Number(win?.innerWidth);
  const height = Number(win?.innerHeight);
  const visual = win?.visualViewport ? Number(win.visualViewport.height) : undefined;
  const frame = Number.isFinite(width) && Number.isFinite(height)
    ? frameSizeForViewport(width, height, visual)
    : null;
  try {
    fn({ width, height, visualHeight: visual ?? null, frame });
  } catch {
    /* expected: injected viewport seam may reject a detached window */
    return false;
  }
  return true;
}

/**
 * Boot pointer seam (inert unless the integrator supplies
 * `c.ports.onBootPointer`). Input routing itself belongs to the input lanes.
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function notifyBootPointer(c, event) {
  const fn = c?.ports?.onBootPointer;
  if (typeof fn !== 'function') return false;
  try {
    fn(event);
  } catch {
    /* expected: injected pointer seam may reject a synthetic event */
    return false;
  }
  return true;
}

/**
 * Bind the boot lane's resize viewport observer and the document-level
 * pointer observation seam. Listeners are installed once per host and every
 * removal is registered with `c.addCleanup`.
 * @param {any} c
 * @returns {number}
 */
function bindBootListeners(c) {
  const runtime = bootRuntimeOf(c);
  const win = windowOf(c);
  const doc = documentOf(c);
  const onViewport = () => {
    notifyViewportChange(c);
  };
  addBootListener(runtime, win, 'resize', onViewport);
  addBootListener(runtime, win, 'orientationchange', onViewport);
  addBootListener(runtime, win?.visualViewport ?? null, 'resize', onViewport);
  addBootListener(runtime, doc, 'pointerdown', (event) => notifyBootPointer(c, event), { capture: true, passive: true });
  return runtime.listeners.length;
}

/**
 * Remove listeners, cancel the pending frame handle and stop pump re-entry.
 * @param {any} c
 * @returns {boolean}
 */
function teardownBootLane(c) {
  const runtime = bootRuntimeOf(c);
  runtime.pumpStopped = true;
  cancelBootFrame(c, runtime);
  for (const remove of runtime.listeners.splice(0)) {
    try {
      remove();
    } catch {
      /* expected: one detached listener never blocks the remaining cleanup */
    }
  }
  runtime.pumpStarted = false;
  BOOT_INSTALLED.delete(c);
  BOOT_RUNTIME.delete(c);
  return true;
}

/**
 * Expose the required boot-lane API keys on `c.api` plus the port mirrors
 * other lanes read (`c.ports.gamePack`, `c.ports.renderer`, `c.ports.storage`,
 * `c.ports.catalogs`, `c.ports.boot`, `c.ports.start`).
 * @param {any} c
 * @returns {any}
 */
function exposeBootApi(c) {
  const renderer = () => c.renderer ?? c.ports.renderer ?? null;
  const storage = () => resolveStorage(c);
  const catalogs = () => c.state?.assets?.catalogs ?? null;
  c.ports.boot = () => bootRop1Host(c);
  c.ports.start = () => bootRop1Host(c);
  c.ports.renderer = c.renderer ?? c.ports.renderer ?? null;
  c.ports.storage = resolveStorage(c);
  c.ports.catalogs = catalogs;
  if (!c.ports.gamePack) c.ports.gamePack = c.state.session.gamePack ?? ROP1_PACK;
  registerRop1LaneApi(c, {
    boot: () => bootRop1Host(c),
    start: () => bootRop1Host(c),
    gamePack: () => packOf(c),
    renderer,
    storage,
    catalogs,
    bootRop1Host: () => bootRop1Host(c),
    fetchRop1Json: /** @param {any} path */ (path) => fetchBootJson(c, path),
  });
  return c.api ?? null;
}

/**
 * Install the Pack-1 boot lane on `c`. Captures the boot DOM bank, constructs
 * the renderer/gate/storage seams when the host did not inject them, binds the
 * cleanup-tracked listeners and registers the lane API. A headless context
 * (no document/canvas) installs without touching the DOM.
 * @param {any} c
 * @returns {any}
 */
export function installRop1BootLane(c) {
  if (!c || typeof c !== 'object') return c;
  ensureBootState(c);
  captureBootDom(c);
  stampBootDocument(c);
  ensureGate(c);
  const renderer = ensureRenderer(c);
  const storage = resolveStorage(c);
  c.storage = storage;
  c.ports.storage = storage;
  c.ports.renderer = renderer;
  exposeBootApi(c);
  if (!BOOT_INSTALLED.has(c)) {
    BOOT_INSTALLED.add(c);
    bindBootListeners(c);
    if (typeof c.addCleanup === 'function') c.addCleanup(() => teardownBootLane(c));
  }
  return c;
}

/**
 * Boot the Pack-1 host through the native asset pipeline. Mirrors
 * `src/app.js` `boot()`: issue a fresh gate token, load the six payloads,
 * validate the font and map dimensions, install the assets/profile/options,
 * enter the startup splash, start the frame pump, attach the three startup
 * preflights and trigger the inspector in `?inspect=1`.
 *
 * Every post-await commit is generation-guarded; failures disable the legacy
 * start button and route the real error through the chrome lane. The boot
 * flow contains no patch site, so both policy modes are identical and emit
 * zero `patchFired` events.
 * @param {any} c
 * @returns {Promise<boolean>}
 */
export async function bootRop1Host(c) {
  if (!c || typeof c !== 'object') return false;
  ensureBootState(c);
  captureBootDom(c);
  stampBootDocument(c);
  ensureRenderer(c);
  const storage = resolveStorage(c);
  if (storage) {
    c.storage = storage;
    c.ports.storage = storage;
  }
  const gate = ensureGate(c);
  const token = gate.issue();
  c.state.session.request = token;
  try {
    const payloads = await fetchBootPayloads(c);
    if (!gate.isCurrent(token)) return false;
    if (!isFontData(payloads.font)) throw new Error('font.json: recovered font data invalid');
    applyBootPayloads(c, payloads);
    bootstrapBootPreferences(c);
    // Unconditional startup splash (HandsOnFrame): every true appboot owns
    // the screen once in memory before the title. Splash art and title art
    // preflight concurrently; Pack1's two startup loader Process stages
    // precede the first counter-0 splash frame, while the handoff additionally
    // waits for the accepted counter-51 paint AND resolved title art, so a
    // slow network keeps at least one complete splash frame and never
    // exposes partial splash/title. Failures stay honest on the boot error
    // path (start stays disabled, no silent skip-as-success).
    startBootSplash(c, token);
    startBootPreflights(c, token);
    if (bootInspectMode(c)) callLane(c, 'buildInspector');
    return true;
  } catch (error) {
    disableBootStart(c);
    reportBootError(c, error, token);
    return false;
  }
}
