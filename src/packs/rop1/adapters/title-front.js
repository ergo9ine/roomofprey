// @ts-check
/**
 * Pack-1 (`검은방`) Wave 4 Option-A lane: title front (title menu host and
 * startup splash/title art).
 *
 * Extracted program slices (former `src/app.js`):
 * - L6718-L7849  native title menu host (titleMenu, plans, mounting, paint
 *   overlay, deletion notice, fresh/continue/new-cycle transactions)
 * - L8047-L8349  ROP1-B132 minimap playtime seam (the title/timers lane owns
 *   the playtime clock the minimap lane pauses)
 * - L8449-L8562  loader5 return-to-title owner and notebook ownership repair
 * - L8995-L9362  title frame ops/paint and the HandsOn startup splash host
 *
 * Contract:
 * - `installRop1TitleFrontLane(c)` binds every stateful seam onto `c.api`;
 *   cross-lane calls go through `c.api.<fn>` with optional chaining so a
 *   partially installed lane set stays inert, never throws.
 * - `c.state.title` owns the live title menu/checkpoint/preview/paint
 *   bookkeeping; `c.state.screen` owns the screen machine, splash owner and
 *   title/game frame counters; `c.state.timers` owns the title cadence,
 *   playtime clock and splash anchors. Every temporary keeps its original
 *   app.js name.
 * - PatchPolicy is resolved with `rop1PatchEnabled(c, id)`; telemetry is
 *   emitted with `rop1FirePatch(c, id, site, detail, visual)` only while the
 *   exact canonical id is enabled. Under `strict-original` no `patchFired`
 *   event is emitted and the native ARM32 branch runs.
 */

import {
  MENU_IMAGE_LOAD_CONCURRENCY,
  createRop1HostState,
  isInspectMode,
  registerRop1LaneApi,
  rop1FirePatch,
  rop1PatchEnabled,
  rop1PerfNow,
  rop1WallNow,
} from './state.js';

import { GameSession } from '../application/vm.js';
import { trackNativeNotebookColor } from '../domain/native-notebook-color.js';
import { groupChildren, singleImage } from '../../../resources/assets.js';
import {
  getEndingDsc,
  getEndingOutline,
  getEndingTitle,
} from '../../../resources/catalogs.js';
import { getLinkedText } from '../../../resources/linked-text.js';
import { getRtcm } from '../../../resources/native-menu-text.js';
import { directionParts } from '../../../resources/sprites.js';
import {
  TITLE_CADENCE_MS,
  TITLE_FRAME_COUNT,
  titleDrawList,
  titleLayout,
} from '../presentation/render/title.js';
import {
  createNativeTitleMenu,
  describeEndingDetail,
  describeEndingGrid,
  isEditingTarget,
  isNativeActivatableTarget,
  isNativeDeleteNoticeKey,
  mountNativeTitleMenu,
  normalizeEndingSource,
} from '../presentation/ui/native-title-menu.js';
import {
  confirmationPlan,
  deleteNoticePlan,
  endingDetailPlan,
  endingGridPlan,
  mainMenuPlan,
  newGamePlan,
  nogameNotebookOps,
  paintMenuPlan,
  prepareAndPaintMenu,
} from '../presentation/render/native-title-menu.js';
import {
  decideCheckpointContinue,
  decideNoCheckpointContinue,
  planFreshReplacement,
} from '../presentation/ui/native-title-transaction.js';
import { isPhoneKeyEvent } from '../presentation/ui/native-phone-keys.js';
import {
  SPLASH_COUNTER_LIMIT,
  createStartupSplash,
  splashReceiptCurrent,
} from '../presentation/ui/native-startup-splash.js';
import {
  composeStartupSplashFrame,
  validateStartupSplashDecoded,
  validateStartupSplashItems,
} from '../presentation/render/native-startup-splash.js';
import { startupSplashToDrawList, executeDrawList, menuPlanToDrawList } from '../presentation/render/index.js';
import {
  RUN_SLOT,
  migrateLegacyRunSlots,
  peekSave,
  slotKey,
} from '../application/saves.js';
import { canStartNewCycle } from '../../../storage/profile.js';

/** Default live pack id for this lane (overridable through `c.state.session.gamePackId`). */
const TITLE_PACK_ID = 1;
/** Native title/menu cadence (`MyTimer_setFrameRateMenu` 20 FPS). */
const TITLE_MENU_CADENCE_MS = 50;
/** `?inspect=1` boot mirror (same expression as `src/app.js` `INSPECT`). */
const TITLE_INSPECT = isInspectMode(typeof location === 'undefined' ? '' : location.search);

/**
 * Resolve the owner document from the host context, then the page global.
 * @param {any} c
 * @returns {any}
 */
function docOf(c) {
  return c?.doc ?? c?.document ?? c?.runtime?.document
    ?? (typeof document !== 'undefined' ? document : null);
}

// ---------------------------------------------------------------------------
// Policy seams
// ---------------------------------------------------------------------------

/**
 * Normalize a policy seam argument: a bare PatchPolicy, a `{ policy }` bag,
 * a host context `c`, or null all resolve through the canonical Pack-1
 * helpers (which fall back to `getActivePatchPolicy()`).
 * @param {any} source
 * @returns {any}
 */
function titlePolicyContext(source) {
  if (source && typeof source.isEnabled === 'function' && typeof source.patchFired === 'function') {
    return { state: { policy: { value: source } } };
  }
  const policy = source && typeof source === 'object' ? source.policy : null;
  if (policy && typeof policy.isEnabled === 'function') {
    return { state: { policy: { value: policy } } };
  }
  return source && typeof source === 'object' ? source : null;
}

/**
 * True when canonical patch `id` is enabled for this lane.
 * @param {any} c
 * @param {string} id
 * @returns {boolean}
 */
function patchOn(c, id) {
  return rop1PatchEnabled(c, id);
}

/**
 * Emit lane telemetry only for an enabled canonical patch.
 * @param {any} c
 * @param {string} id
 * @param {string} site
 * @param {any} [detail]
 * @param {boolean} [visual]
 * @returns {boolean}
 */
function firePatch(c, id, site, detail = null, visual = false) {
  if (!patchOn(c, id)) return false;
  return rop1FirePatch(c, id, site, detail, visual);
}

// ---------------------------------------------------------------------------
// State and shared-owner accessors
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @returns {any}
 */
function stateOf(c) {
  return c?.state ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function titleBucket(c) {
  return stateOf(c)?.title ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function screenBucket(c) {
  return stateOf(c)?.screen ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function timersBucket(c) {
  return stateOf(c)?.timers ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function sessionBucket(c) {
  return stateOf(c)?.session ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function menuBucket(c) {
  return stateOf(c)?.menu ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function chromeBucket(c) {
  return stateOf(c)?.chrome ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function terminalBucket(c) {
  return stateOf(c)?.terminal ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function sessionOf(c) {
  return stateOf(c)?.session?.session ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function secondaryOf(c) {
  return stateOf(c)?.secondary?.secondary ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function gateOf(c) {
  return c?.gate ?? null;
}

/**
 * @param {any} c
 * @returns {number}
 */
function requestOf(c) {
  return stateOf(c)?.session?.request ?? 0;
}

/**
 * @param {any} c
 * @returns {string}
 */
function screenOf(c) {
  return stateOf(c)?.screen?.screen ?? 'loading';
}

/**
 * Live pack id. The shared host installs this lane for Pack 1; ports keep a
 * safe Pack-1 default so detached harnesses do not crash.
 * @param {any} c
 * @returns {number}
 */
function packIdOf(c) {
  const direct = stateOf(c)?.session?.gamePackId;
  if (Number.isInteger(direct)) return direct;
  const pack = c?.ports?.gamePack ?? c?.runtime?.gamePack ?? c?.api?.gamePack?.();
  const id = pack?.id;
  return Number.isInteger(id) ? id : TITLE_PACK_ID;
}

/**
 * Resolve a shared owner handle from the lane API, ports, or runtime.
 * @param {any} c
 * @param {string} key
 * @returns {any}
 */
function ownerOf(c, key) {
  const fromApi = c?.api?.[key];
  if (typeof fromApi === 'function') return fromApi();
  if (fromApi) return fromApi;
  const fromPorts = c?.ports?.[key] ?? c?.runtime?.[key];
  if (typeof fromPorts === 'function') return fromPorts();
  return fromPorts ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function audioOwnerOf(c) {
  return ownerOf(c, 'audioOwner');
}

/**
 * @param {any} c
 * @returns {any}
 */
function paintOwnerOf(c) {
  return ownerOf(c, 'paintOwner');
}

/**
 * @param {any} c
 * @returns {any}
 */
function frameLoopOf(c) {
  return c?.api?.frameLoop ?? c?.frameLoop ?? c?.runtime?.frameLoop ?? c?.ports?.frameLoop ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function placedSpritesOf(c) {
  return ownerOf(c, 'placedSprites');
}

/**
 * @param {any} c
 * @returns {any}
 */
function portraitsOf(c) {
  return ownerOf(c, 'portraits');
}

// ---------------------------------------------------------------------------
// Host seams (cross-lane calls through c.api)
// ---------------------------------------------------------------------------

/**
 * Resolve one lane API function without optional-chaining noise at every
 * call site (ESLint counts each optional access as a branch).
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
function titleApi(c, name) {
  const api = c?.api ?? null;
  const fn = api ? api[name] : null;
  return typeof fn === 'function' ? fn : null;
}

/**
 * Bounded-arg lane API call (`fn(a, b, d)`), inert when unregistered.
 * @param {any} c
 * @param {string} name
 * @param {any} [a]
 * @param {any} [b]
 * @param {any} [d]
 * @returns {any}
 */
function callTitleApi(c, name, a, b, d) {
  const fn = titleApi(c, name);
  return fn ? fn(a, b, d) : undefined;
}

/**
 * @param {any} c
 * @param {string} text
 * @returns {void}
 */
function notifyTitle(c, text) {
  const notify = c?.api?.notify;
  if (typeof notify === 'function') {
    notify(text);
    return;
  }
  const port = c?.ports?.notify;
  if (typeof port === 'function') port(text);
}

/**
 * @param {any} c
 * @returns {void}
 */
function syncChromeTitle(c) {
  c?.api?.syncChrome?.();
}

/**
 * @param {any} c
 * @param {any} error
 * @param {number} [token]
 * @returns {void}
 */
function reportTitleError(c, error, token) {
  const report = c?.api?.reportError;
  if (typeof report === 'function') {
    report(error, token);
    return;
  }
  titleConsoleError(error);
}

/**
 * Raw storage reason stays console-only (S24-04 class); routed through
 * globalThis so the host console is never a lint-visible global.
 * @param {any} reason
 * @returns {void}
 */
function titleConsoleError(reason) {
  try {
    globalThis.console?.error?.(reason);
  } catch {
    /* expected: a sandboxed console can reject diagnostics */
  }
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {any}
 */
function eventLogicalPointTitle(c, event) {
  const fn = c?.api?.eventLogicalPoint;
  return typeof fn === 'function' ? fn(event) : null;
}

/**
 * @param {any} c
 * @returns {void}
 */
function unlockAudioTitle(c) {
  c?.api?.unlockAudio?.();
}

/**
 * Monotonic touch clock (identical fallback order to `src/app.js`, with the
 * host clock seams injected through `c`).
 * @param {any} c
 * @returns {number}
 */
function titleTouchClock(c) {
  try {
    return rop1PerfNow(c);
  } catch {
    /* expected: a detached clock seam may reject a probe */
    return rop1WallNow(c);
  }
}

/**
 * Legacy phase anchor (pack-1 title/loader cadence uses it for the deferred
 * continue/return callbacks; `src/app.js` exports the same helper).
 * @param {number} lastTick
 * @param {number} now
 * @param {number} period
 * @returns {number}
 */
function titleNextTickAnchor(lastTick, now, period) {
  if (!Number.isFinite(period) || period <= 0) throw new RangeError('title-front: tick period must be positive');
  if (!Number.isFinite(lastTick) || !Number.isFinite(now)) return now;
  return Math.max(lastTick + period, now + 30 - period);
}

/**
 * @param {any} c
 * @returns {any}
 */
function currentProfileForTitle(c) {
  const fn = c?.api?.currentProfile;
  if (typeof fn === 'function') return fn();
  return stateOf(c)?.session?.profile ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function safeCurrentProfileForTitle(c) {
  const fn = c?.api?.currentProfileSafe;
  if (typeof fn === 'function') return fn();
  try {
    return currentProfileForTitle(c);
  } catch {
    /* expected: a denied profile store is no profile */
    return null;
  }
}

/**
 * Approved ROP1-B129 (S11-02, round 14): APK starts _useData at cold
 * {0,0,0}; the port starts from the retained process tuple.
 * @param {any} c
 * @returns {number[] | undefined}
 */
function nativeUseDataForTitle(c) {
  if (packIdOf(c) !== 1) return undefined;
  const retained = stateOf(c)?.session?.retainedNativeUseData ?? [-1, -1, -1];
  const live = sessionOf(c);
  return [...(live?.snapshot?.().useData ?? retained)];
}

// ---------------------------------------------------------------------------
// Checkpoint preview (pure helpers + standalone exports)
// ---------------------------------------------------------------------------

/** Pack 1 checkpoint playtime, short enough to clear the route star.
 *
 * Approved ROP1-B50 (S15-06) / ROP1-B78 (S19-V01): NewGameSub_Render
 * 0x59b38..0x59b88 draws an empty white _chTime buffer, right-anchored at
 * x=174 (HF_DrawTextAnchorH2 anchor 2, 0x59b70). The route star at 0x59d00
 * inks columns 116..119. HF_GetWidth2's 1+7*glyphs width leaves at most 7
 * ASCII glyphs (left edge 124). Under 10 hours the hour is unpadded (H:MM:SS).
 * From 10 hours the seconds are dropped (H…:MM). At 10000 hours the hour count
 * alone still fits; longer counts keep their first 7 digits.
 * @param {number} ms
 * @returns {string}
 */
export function formatPlaytime(ms) {
  const total = Number.isFinite(ms) && ms > 0 ? Math.floor(ms / 1000) : 0;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  if (h < 10) return `${h}:${mm}:${ss}`;
  if (h < 10000) return `${h}:${mm}`;
  const hours = String(h);
  return hours.length <= 7 ? hours : hours.slice(0, 7);
}

/**
 * Map_drawMapTitle(1, x, y, 0) selects name (+0x10), not save-title
 * floor+name; the floor is the separately loaded p/RMFL image. Mirrors the
 * `src/app.js` `mapTitleText` room-banner-false form until the maps lane
 * exposes it through `c.api`.
 * @param {any} mapsById
 * @param {any} mapId
 * @returns {string | null}
 */
function titleMapTitleText(mapsById, mapId) {
  const map = mapId === null || mapId === undefined ? null : mapsById?.get?.(mapId);
  if (!map) return null;
  return `${map.floor} ${map.name}`;
}

/**
 * @param {any} options
 * @param {any} envelope
 * @returns {string}
 */
function resolveTitleMapTitle(options, envelope) {
  let mapTitle = null;
  if (typeof envelope.mapTitle === 'string' && envelope.mapTitle.length > 0) mapTitle = envelope.mapTitle;
  else {
    try {
      mapTitle = titleMapTitleText(options?.maps, envelope?.checkpoint?.mapId);
    } catch {
      /* expected: an unmapped checkpoint id keeps the fallback label */
      mapTitle = null;
    }
  }
  if (!mapTitle) mapTitle = `맵 ${String(envelope?.checkpoint?.mapId ?? '?')}`;
  return mapTitle;
}

/**
 * @param {any} policyHost
 * @returns {boolean}
 */
function titlePlaytimePreviewEnabled(policyHost) {
  return rop1PatchEnabled(policyHost, 'ROP1-B50') && rop1PatchEnabled(policyHost, 'ROP1-B78');
}

/**
 * @param {any} policyHost
 * @param {number} savedRoute
 * @param {any} requestedLiveRoute
 * @returns {number}
 */
function titlePreviewRoute(policyHost, savedRoute, requestedLiveRoute) {
  // Approved ROP1-B54 (S15-R4-01): The APK reads the live route byte; the port freezes the checkpoint's saved route.
  if (rop1PatchEnabled(policyHost, 'ROP1-B54')) {
    rop1FirePatch(policyHost, 'ROP1-B54', 'title-front:checkpoint-route', { route: savedRoute });
    return savedRoute;
  }
  return requestedLiveRoute === 1 ? 1 : 0;
}

/**
 * Native single-checkpoint choice: exactly one `xk` record exists
 * (GameData_SaveGame 0x3be64 sole caller QuitMenu_ProcessSave 0x5b8d4),
 * so this reads the canonical slot only (no newest-by-savedAt). Legacy
 * multi-slot records adopt once into the canonical slot (newest valid
 * wins) before the read. The exact preview, slot AND serialized bytes
 * freeze until confirm; storage changes revalidate at confirm
 * byte-for-byte, so a same-timestamp payload rewrite still mismatches.
 *
 * Options: `fingerprint`, `maps` (live maps table), `packId`, `liveRoute`
 * and `policy`/`policyHost` (standalone PatchPolicy seam).
 * @param {any} storage
 * @param {any} [options]
 * @returns {any}
 */
export function chooseTitleCheckpoint(storage, options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const fp = opts.fingerprint;
  const packId = Number.isInteger(opts.packId) ? opts.packId : TITLE_PACK_ID;
  const policyHost = opts.policyHost ?? titlePolicyContext(opts.policy ?? null);
  try {
    migrateLegacyRunSlots(storage, { fingerprint: fp });
  } catch {
    /* expected: adoption is best-effort; the canonical read below still decides */
  }
  const slot = RUN_SLOT;
  let raw = null;
  let peeked = null;
  try {
    raw = storage.getItem(slotKey(slot));
    if (raw === null || raw === undefined) return null;
    peeked = peekSave(storage, slot, { fingerprint: fp });
  } catch {
    return null;
  }
  if (!peeked || !peeked.envelope) return null;
  const envelope = peeked.envelope;
  const route = envelope?.checkpoint?.route;
  if (route !== 0 && route !== 1) return null;
  // GameData_LoadGame 0x3be08..0x3be14 restores signed playtime unchanged.
  if (!Number.isFinite(envelope.playtimeMs)
    || (envelope.playtimeMs < 0 && packId !== 1)) return null;
  const mapTitle = resolveTitleMapTitle(opts, envelope);
  // Approved ROP1-B50 (S15-06) / ROP1-B78 (S19-V01): The APK draws the zeroed _chTime buffer; the port formats saved time, shortened so the run starts at x>=123 (Packs 2-6 keep their blank preview).
  const playtimeEnabled = packId === 1 && titlePlaytimePreviewEnabled(policyHost);
  if (playtimeEnabled) {
    rop1FirePatch(policyHost, 'ROP1-B50', 'title-front:preview-playtime', { savedMs: envelope.playtimeMs }, true);
    rop1FirePatch(policyHost, 'ROP1-B78', 'title-front:preview-playtime', { playtime: formatPlaytime(envelope.playtimeMs) }, true);
  }
  const playtime = playtimeEnabled ? formatPlaytime(envelope.playtimeMs) : '';
  // Approved ROP1-B54 (S15-R4-01): The APK reads the live route byte; the port freezes the checkpoint's saved route.
  const preview = { mapTitle, playtime, route: titlePreviewRoute(policyHost, route, opts.liveRoute) };
  const savedAt = String(envelope.savedAt ?? '');
  return Object.freeze({ slot, savedAt, raw, preview: Object.freeze({ ...preview }) });
}

// ---------------------------------------------------------------------------
// Deletion-notice host decisions (pure standalone exports)
// ---------------------------------------------------------------------------

/**
 * Deletion-notice host key decision (BODY/canvas-focus gate). Pack 1 opts
 * into every key the Android host forwards to the guest; other packs
 * retain their existing key set. MainActivity.dispatchKeyEvent
 * (code_off 0x3d574) queues only keys whose toWipiKey (0x3d634) is
 * nonzero, so a browser key with no phone equivalent never reaches
 * NewGameSub_KeyPressed 0x59fac (its first call,
 * NewGameSub_keyPressDelete 0x596fc, consumes without looking at the
 * key). Callers enforce editing/modifier/composition/repeat and native
 * activation guards.
 * @param {string} view
 * @param {any} event
 * @param {boolean} [pack1DeleteNoticeAnyKey]
 * @returns {'ack' | null}
 */
export function deleteNoticeHostKeyAction(view, event, pack1DeleteNoticeAnyKey = false) {
  if (view !== 'delete-notice') return null;
  if (pack1DeleteNoticeAnyKey === true) {
    if (!isPhoneKeyEvent(event)) return null;
  } else if (!isNativeDeleteNoticeKey(event)) return null;
  return 'ack';
}

/**
 * Guarded BODY/canvas-focus route for the active title deletion notice
 * (Stage2 residual gate). Eligible mapped and unmapped keys route here
 * before normal title/game key dispatch. Preserves the mapped path's guards:
 * editable/composition/modifier/
 * defaultPrevented/browser-shortcut events stay untouched, focused
 * Enter/Space keeps single native activation, and repeats never
 * re-fire (the ack intent itself is consume-before-publish, so one
 * acknowledgement installs exactly one staged run). Pure decision;
 * the adapter performs the single `dispatchTitleKey('ok')`.
 * @param {any} event
 * @param {string} view
 * @param {boolean} [pack1DeleteNoticeAnyKey]
 * @returns {'ack' | null}
 */
export function deleteNoticeBodyKeyRoute(event, view, pack1DeleteNoticeAnyKey = false) {
  if (view !== 'delete-notice') return null;
  if (deleteNoticeHostKeyAction(view, event, pack1DeleteNoticeAnyKey) !== 'ack') return null;
  if (!event || typeof event !== 'object') return null;
  if (event.defaultPrevented) return null;
  if (event.ctrlKey === true || event.altKey === true || event.metaKey === true) return null;
  if (event.isComposing) return null;
  if ((event.key === 'Enter' || event.key === ' ') && isNativeActivatableTarget(event.target)) return null;
  if (isEditingTarget(event.target)) return null;
  if (event.repeat) return null;
  return 'ack';
}

// ---------------------------------------------------------------------------
// Title art, plans, and menu lifecycle
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @param {string} recordName
 * @returns {Array<{ url: string, format: any }>}
 */
function titleImageItems(c, recordName) {
  return groupChildren(stateOf(c)?.assets?.manifest ?? null, recordName)
    .map(/** @type {(image: any) => any} */ ((image) => ({ url: image.src, format: image.format })));
}

/**
 * Bounded parallel image-group loader for cold-network title paths. Starts
 * up to `limit` (default 8) loads at once, retains exact input order
 * (duplicates keep their slots), maps per-child failures to null, and
 * passes missing groups (null/undefined) through as null — the same
 * contract as `src/app.js` `loadMenuImagesBounded`.
 * @param {any} items
 * @param {(item: any, index: number) => any} loadOne
 * @param {number} [limit]
 * @returns {Promise<any>}
 */
async function loadTitleImagesBounded(items, loadOne, limit = MENU_IMAGE_LOAD_CONCURRENCY) {
  if (!items) return null;
  const list = Array.isArray(items) ? items : [...items];
  const out = new Array(list.length);
  if (list.length === 0) return out;
  const cap = Number.isInteger(limit) && limit > 0 ? limit : MENU_IMAGE_LOAD_CONCURRENCY;
  const workers = Math.max(1, Math.min(cap, list.length));
  let next = 0;
  async function run() {
    while (true) {
      const index = next;
      next += 1;
      if (index >= list.length) return;
      try {
        out[index] = await loadOne(list[index], index);
      } catch {
        /* expected: per-child load failure maps to null like the sequential loader */
        out[index] = null;
      }
    }
  }
  const pending = [];
  for (let w = 0; w < workers; w += 1) pending.push(run());
  await Promise.all(pending);
  return out;
}

/**
 * Immutable ending source from the same current profile as the grid.
 * @param {any} c
 * @returns {any}
 */
function titleEndingsSource(c) {
  try {
    return normalizeEndingSource(safeCurrentProfileForTitle(c) ?? []);
  } catch {
    /* expected: profile normalization never breaks the title grid */
    return normalizeEndingSource([]);
  }
}

/**
 * Catalog reader for unlocked endings only (locked ids never reach it).
 * @param {any} c
 * @returns {{ title: (id: any) => any, outline: (id: any) => any, dsc: (id: any) => any }}
 */
function titleCatalogReader(c) {
  const catalogs = stateOf(c)?.assets?.catalogs ?? null;
  return {
    title: (id) => getEndingTitle(catalogs, id),
    outline: (id) => getEndingOutline(catalogs, id),
    dsc: (id) => getEndingDsc(catalogs, id),
  };
}

/**
 * Pure plan assembly for one title state (null on the splash view).
 * @param {any} c
 * @param {any} state
 * @returns {any}
 */
function buildTitleMenuPlan(c, state) {
  if (!state || state.view === 'title') return null;
  const defs = titlePlanDefs(c);
  if (state.view === 'main') return mainMenuPlan(state, defs);
  if (state.view === 'new') return newGamePlan(state, defs);
  if (state.view === 'confirm') return titleConfirmPlan(c, state, defs);
  if (state.view === 'delete-notice') return titleDeleteNoticePlan(c, state, defs);
  if (state.view === 'endings' || state.view === 'ending-detail') return titleEndingsPlan(c, state, defs);
  throw new RangeError(`native title: unknown view ${String(state.view)}`);
}

/**
 * @param {any} c
 * @returns {{ rcm: any, rcno: any }}
 */
function titlePlanDefs(c) {
  const sprites = stateOf(c)?.assets?.sprites ?? null;
  return { rcm: sprites?.get?.('s/RCM') ?? null, rcno: sprites?.get?.('s/RCNO') ?? null };
}

/**
 * @param {any} c
 * @param {any} state
 * @param {any} defs
 * @returns {any}
 */
function titleConfirmPlan(c, state, defs) {
  const assets = stateOf(c)?.assets ?? {};
  const title = titleBucket(c);
  return confirmationPlan(state, defs, {
    loadText: /** @type {(id: any) => any} */ ((id) => getLinkedText(assets.linkedText, 'load', id)),
    preview: title?.titleCheckpoint?.preview ?? (state.afterDeleteNotice ? title?.deletedCheckpointPreview : null),
  });
}

/**
 * @param {any} c
 * @param {any} state
 * @param {any} defs
 * @returns {any}
 */
function titleDeleteNoticePlan(c, state, defs) {
  const assets = stateOf(c)?.assets ?? {};
  return deleteNoticePlan(state, defs, {
    loadText: /** @type {(id: any) => any} */ ((id) => getLinkedText(assets.linkedText, 'load', id)),
    preview: titleBucket(c)?.deletedCheckpointPreview,
  });
}

/**
 * @param {any} c
 * @param {any} state
 * @param {any} defs
 * @returns {any}
 */
function titleEndingsPlan(c, state, defs) {
  const endings = titleEndingsSource(c);
  const reader = titleCatalogReader(c);
  const grid = describeEndingGrid(state, endings, /** @type {any} */ (reader));
  if (state.view === 'endings') return endingGridPlan(state, defs, grid);
  const selected = state.endingDetail;
  if (!selected) throw new Error('native title: ending detail without selection');
  return endingDetailPlan(state, defs, grid, describeEndingDetail(selected.id, endings, reader));
}

/**
 * Resolve original title art (decoded canvases, cached by the renderer).
 * @param {any} c
 * @param {any} [options]
 * @returns {Promise<any>}
 */
async function resolveTitleArt(c, options = {}) {
  // Sprite image groups (NOT the definition records s/RCM/s/RCNO,
  // which hold no imageIds): s/RMM carries the 31 row images, s/RMNO
  // the 19 notebook images the parts index into. Any missing child
  // throws BEFORE the synchronous commit so the last good frame is
  // retained instead of a partial paint.
  const assets = stateOf(c)?.assets ?? {};
  const renderer = c?.renderer ?? null;
  const packId = packIdOf(c);
  /** @type {(name: string) => Promise<any>} */
  const single = async (name) => {
    let rec = null;
    try {
      rec = singleImage(assets.manifest ?? null, name);
    } catch {
      throw new Error(`native title art unavailable: ${name}`);
    }
    // S20-01: pack-1 title frame and menu share renderTitle's native-PNG gamma key for i/RTBP
    const img = await renderer.loadImage(rec.src, rec.format, { discardGamma: packId === 1 });
    if (!img) throw new Error(`native title art unavailable: ${name}`);
    return img;
  };
  /** @type {(name: string) => Promise<any>} */
  const group = async (name) => {
    let items = null;
    try {
      items = titleImageItems(c, name);
    } catch {
      throw new Error(`native title art unavailable: ${name}`);
    }
    // Pack1 RMM uses the native PNG decoder's uncorrected RGB samples.
    const decode = packId === 1 && name === 's/RMM' ? { discardGamma: true } : undefined;
    const out = await loadTitleImagesBounded(items ?? [], (item) => renderer.loadImage(item.url, item.format, decode));
    for (const img of out ?? []) {
      if (!img) throw new Error(`native title art unavailable: ${name}`);
    }
    return out ?? [];
  };
  const includeMainSprite = options?.includeMainSprite !== false;
  const [background, rmm, rmno, rmmt, rmgm, rmkw, rpt1] = await Promise.all([
    single('i/RTBP'), includeMainSprite ? group('s/RMM') : Promise.resolve([]), group('s/RMNO'), group('p/RMMT'),
    group('p/RMGM'), group('p/RMKW'), group('c/RPT1'),
  ]);
  return { background, rmm, rmno, rmmt, rmgm, rmkw, rpt1 };
}

/**
 * Ensure the positioned title layer exists (one per frame mount).
 * @param {any} c
 * @returns {any}
 */
function ensureTitleLayer(c) {
  const title = titleBucket(c);
  if (!title) return null;
  if (title.titleLayer) return title.titleLayer;
  const frameWrap = c?.dom?.frameWrap ?? null;
  const doc = docOf(c);
  if (!doc || !frameWrap) return null;
  const layer = doc.createElement('div');
  layer.id = 'title-layer';
  layer.hidden = true;
  frameWrap.append(layer);
  title.titleLayer = layer;
  return layer;
}

/**
 * Title selection/view signature for mount caching.
 * @param {any} c
 * @returns {string | null}
 */
function titleSignature(c) {
  const menu = titleBucket(c)?.titleMenu;
  if (!menu) return null;
  const state = menu.state;
  return JSON.stringify({
    view: state.view, main: state.mainSelected, new: state.newSelected,
    confirm: state.confirm, ending: state.endingSelected,
    detail: state.endingDetail ? state.endingDetail.id : null,
  });
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function isNogameNotebookOpen(c) {
  const secondary = secondaryOf(c);
  return !!secondary && (secondary.kind === 'help' || secondary.kind === 'options')
    && secondary.phase === 'nogame';
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function titleSuspendedNow(c) {
  return nativeTitleDismissOwnsInput(c) || nativeTitleContinueOwnsInput(c) || isNogameNotebookOpen(c);
}

/**
 * @param {any} c
 * @param {any} mountedMenu
 * @returns {any}
 */
function titleMountHooks(c, mountedMenu) {
  const packId = packIdOf(c);
  const mountCurrent = () => titleBucket(c)?.titleMenu === mountedMenu && screenOf(c) === 'title';
  // Approved ROP1-B85 (S07-R3-02): the APK keeps a float title-touch margin above an integer-drawn row; the port draws and hits that row from the same float margin.
  const floatPoint = packId === 1 && patchOn(c, 'ROP1-B85');
  if (floatPoint) firePatch(c, 'ROP1-B85', 'title-front:mount-point', null, true);
  return /** @type {any} */ ({
    nativeMainEnter: packId === 1,
    nativeOkKey: packId === 1,
    nativePointerCoordinates: packId === 1,
    nativePointerPress: packId === 1,
    // S15-02: the pack-1 ending cells are named from the footer text
    // (titleCatalogReader); packs 2-6 keep the raw id names.
    endingCatalogReader: packId === 1 ? titleCatalogReader(c) : undefined,
    pointForEvent: floatPoint ? /** @type {(event: any) => any} */ ((event) => eventLogicalPointTitle(c, event)) : undefined,
    onNativePointerPress: () => { if (mountCurrent()) unlockAudioTitle(c); },
    pack1DeleteNoticeAnyKey: packId === 1,
    pack1CodeKeys: packId === 1,
    onNativeMainEnter: /** @type {(event: any) => void} */ ((event) => {
      if (mountCurrent()) c?.api?.activateFirstGesture?.(event);
    }),
    onIntent: /** @type {(intent: any) => void} */ ((intent) => { if (mountCurrent()) handleTitleIntent(c, intent); }),
    onChange: /** @type {(_next: any, previousView: any, fromKey: any) => void} */ ((_next, previousView, fromKey) => {
      if (!mountCurrent()) return;
      const title = titleBucket(c);
      title.titleMountSig = titleSignature(c);
      chromeBucket(c).lastPanelSig = null;
      syncChromeTitle(c);
      if (packId === 1) {
        c?.api?.syncTitleDestinationMusic?.(previousView, mountedMenu.state.view, {
          nativeKeyCallback: fromKey === true && previousView === 'new',
        });
      }
      requestTitlePaint(c, requestOf(c));
    }),
    // A nogame secondary leaf suspends the underlying title
    // keyboard owner: the stage handles/stops nothing while the
    // leaf is open, so the host routes each key to the topmost
    // secondary exactly once and the background main selection
    // stays retained underneath.
    isSuspended: () => !mountCurrent() || titleSuspendedNow(c),
  });
}

/**
 * Ensure the positioned title controls; refresh keeps one mount alive.
 * @param {any} c
 * @returns {void}
 */
function syncTitleLayer(c) {
  const title = titleBucket(c);
  const layer = ensureTitleLayer(c);
  if (!title || !layer) return;
  if (!title.titleMenu || screenOf(c) !== 'title') {
    if (title.titleMount) {
      try {
        title.titleMount.unmount();
      } catch {
        /* expected: mount teardown is best-effort */
      }
      title.titleMount = null;
    }
    title.titleMountSig = null;
    try {
      if (typeof layer.replaceChildren === 'function') layer.replaceChildren();
      else while (layer.firstChild) layer.removeChild(layer.firstChild);
    } catch {
      /* expected: layer teardown is best-effort */
    }
    layer.hidden = true;
    return;
  }
  if (terminalBucket(c)?.rankingOverlay || terminalBucket(c)?.exitOverlay) {
    // Underlying title controls relinquish ownership while the overlay
    // owns input/paint/focus; selection stays retained underneath.
    layer.hidden = true;
    return;
  }
  layer.hidden = false;
  if (!title.titleMount) {
    try {
      const mountedMenu = title.titleMenu;
      title.titleMount = mountNativeTitleMenu(docOf(c), layer, mountedMenu, titleMountHooks(c, mountedMenu));
      title.titleMountSig = titleSignature(c);
      title.lastTitleSuspended = titleSuspendedNow(c);
    } catch (error) {
      titleConsoleError(error);
    }
  } else {
    // Re-sync the stage inert hint only when leaf ownership changed
    // without a title state change (open/close of a nogame secondary);
    // unconditional rebuilds here would churn the stage on every sync.
    const suspendedNow = titleSuspendedNow(c);
    if (suspendedNow !== title.lastTitleSuspended) {
      title.lastTitleSuspended = suspendedNow;
      try {
        title.titleMount.refresh();
      } catch {
        /* expected: mount refresh is best-effort */
      }
    }
  }
}

/**
 * Refresh the live title mount after out-of-mount dispatches.
 * @param {any} c
 * @returns {void}
 */
function refreshTitleMount(c) {
  const title = titleBucket(c);
  if (!title?.titleMount || !title.titleMenu) return;
  try {
    title.titleMount.refresh();
  } catch {
    /* expected: mount refresh is best-effort */
  }
  title.titleMountSig = titleSignature(c);
}

// Approved ROP1-B54 (S15-R4-01): The APK reuses the live route for cached preview stars; the port retains the saved route.
// NewGameSub_LoadInit 0x59e3c-0x59e48 / NewGameSub_LoadFile 0x59d94
// preview cache lifetime: _isMustRead is cleared on load and set on boot, save (GameData_SaveGame
// 0x3bfc4 sets _isMustRead=1 even on UM_FileWrite 0x3bfb4 error), and delete.
/**
 * Approved ROP1-B54 (S15-R4-01): The APK combines a cached save with a live
 * route star; the port keeps the saved preview intact. Native reads the live
 * route byte instead.
 * @param {any} c
 * @param {any} cached
 * @returns {any}
 */
function titleCachedCheckpoint(c, cached) {
  if (packIdOf(c) === 1 && patchOn(c, 'ROP1-B54')) {
    firePatch(c, 'ROP1-B54', 'title-front:cached-preview', { route: cached?.preview?.route ?? 0 });
    return cached;
  }
  const liveRoute = titleBucket(c)?.retainedLiveRoute === 1 ? 1 : 0;
  return Object.freeze({
    ...cached,
    preview: Object.freeze({ ...(cached?.preview ?? {}), route: liveRoute }),
  });
}

/**
 * Build (or rebuild) the title menu for the title screen.
 * @param {any} c
 * @returns {boolean}
 */
function buildTitleMenu(c) {
  closeTitleMenuSilent(c);
  const assets = stateOf(c)?.assets ?? {};
  const title = titleBucket(c);
  if (!assets.catalogs || !assets.linkedText || !title) return false;
  const packId = packIdOf(c);
  const isDirty = typeof title.titlePreviewCacheDirty === 'boolean' ? title.titlePreviewCacheDirty : true;
  const cached = typeof title.titlePreviewCache === 'object' && title.titlePreviewCache !== null
    ? title.titlePreviewCache : null;
  if (packId === 1 && !isDirty && cached) {
    // Approved ROP1-B54 (S15-R4-01): The APK combines a cached save with a live route star; the port keeps the saved preview intact.
    title.titleCheckpoint = titleCachedCheckpoint(c, cached);
  } else {
    try {
      title.titleCheckpoint = chooseTitleCheckpoint(localStorage, {
        fingerprint: assets.fingerprint,
        maps: assets.maps,
        packId,
        liveRoute: title.retainedLiveRoute,
        policyHost: c,
      });
    } catch (error) {
      if (packId !== 1) throw error;
      // NewGameSub_LoadFile 0x59da0: failed storage access leaves no preview.
      title.titleCheckpoint = null;
    }
    if (packId === 1) {
      title.titlePreviewCache = title.titleCheckpoint;
      title.titlePreviewCacheDirty = false;
      title.retainedLiveRoute = title.titleCheckpoint?.preview?.route ?? 0;
    }
  }
  const prof = safeCurrentProfileForTitle(c);
  try {
    title.titleMenu = createNativeTitleMenu({
      hasCheckpoint: title.titleCheckpoint !== null,
      // Approved Pack-1 title touch corrections; packs 2-6 keep native zones.
      packId,
      checkpointPreview: title.titleCheckpoint?.preview ?? null,
      endings: prof ?? [],
      deferTitleDismiss: packId === 1,
      deferConfirmTouch: packId === 1,
      deferNewMenuTouch: packId === 1,
      deferMainMenuTouch: packId === 1,
      deferEndingMenuTouch: packId === 1,
      getProcessFrame: packId === 1 ? () => screenBucket(c)?.gameFrame : undefined,
    });
  } catch (error) {
    notifyTitle(c, `타이틀 메뉴를 열 수 없습니다: ${/** @type {any} */ (error).message}`);
    title.titleMenu = null;
    return false;
  }
  title.titleMountSig = null;
  chromeBucket(c).lastPanelSig = null;
  syncChromeTitle(c);
  syncTitleLayer(c);
  requestTitlePaint(c, requestOf(c));
  return true;
}

/**
 * Tear down the title menu (leaving the title screen).
 * @param {any} c
 * @returns {void}
 */
function closeTitleMenuSilent(c) {
  const title = titleBucket(c);
  if (!title) return;
  title.pendingNativeTitleDismiss = null;
  title.pendingNativeTitleContinue = null;
  // A held fresh-replacement commit never survives its title ownership:
  // dropping it publishes nothing (the staged session is discarded).
  title.pendingFreshCommit = null;
  title.deletedCheckpointPreview = null;
  if (title.titleMount) {
    try {
      title.titleMount.unmount();
    } catch {
      /* expected: mount teardown is best-effort */
    }
    title.titleMount = null;
  }
  title.titleMountSig = null;
  title.titleMenu = null;
  title.titlePaintWanted = false;
  if (isNogameNotebookOpen(c)) c?.api?.closeSecondary?.();
  const layer = ensureTitleLayer(c);
  if (layer) {
    try {
      if (typeof layer.replaceChildren === 'function') layer.replaceChildren();
      else while (layer.firstChild) layer.removeChild(layer.firstChild);
    } catch {
      /* expected: layer teardown is best-effort */
    }
    layer.hidden = true;
  }
}

/**
 * Request a title repaint at the input/selection boundary.
 * @param {any} c
 * @param {number | null} [token]
 * @returns {void}
 */
function requestTitlePaint(c, token) {
  const title = titleBucket(c);
  if (!title?.titleMenu || screenOf(c) !== 'title') return;
  // Native keys change selection/ownership now; MenuFrame_Render draws and
  // advances _mainSprite+0xC on the next scheduled frame, not in the callback.
  // frameLoop already paints the current title owner on every due cadence.
  if (packIdOf(c) === 1) return;
  const liveToken = token ?? requestOf(c);
  paintTitleMenuOverlay(c, liveToken).catch((error) => reportTitleError(c, error, liveToken));
}

// ---------------------------------------------------------------------------
// Title native loader owners (dismiss / continue)
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @returns {boolean}
 */
function nativeTitleDismissOwnsInput(c) {
  const owner = titleBucket(c)?.pendingNativeTitleDismiss;
  return packIdOf(c) === 1 && !!owner && screenOf(c) === 'title'
    && owner.menu === titleBucket(c)?.titleMenu && owner.request === requestOf(c)
    && gateOf(c)?.isCurrent(owner.request) === true;
}

/**
 * TitleFrame_KeyPressed reserves loader4; its callback never installs main.
 * @param {any} c
 * @returns {void}
 */
function reserveNativeTitleDismiss(c) {
  const title = titleBucket(c);
  if (packIdOf(c) !== 1 || !title?.titleMenu || screenOf(c) !== 'title' || nativeTitleDismissOwnsInput(c)) return;
  title.pendingNativeTitleDismiss = { menu: title.titleMenu, request: requestOf(c) };
  // Retire an asynchronous old title draw without changing the visible frame.
  c?.renderer?.invalidate?.();
  if (patchOn(c, 'ROP1-B109')) {
    // Approved ROP1-B109 (S16-03, round 9): TitleFrame_KeyPressed 0x5e208 and TitleFrame_Finalize 0x5e1dc stop and free BG08 before MenuFrame reloads it at 0x51f24; pack 1 keeps a live BG08 playing across title dismissal.
    firePatch(c, 'ROP1-B109', 'title-front:reserve-dismiss', null, true);
  } else {
    // Native: TitleFrame_KeyPressed 0x5e208 stops and frees BG08 before loader4.
    stopTitleBgm(c);
  }
  refreshTitleMount(c);
}

/**
 * @param {any} c
 * @returns {void}
 */
function stopTitleBgm(c) {
  try {
    audioOwnerOf(c)?.stopBgm?.();
    const audio = stateOf(c)?.audio;
    if (audio) {
      audio.playingBgmKey = 'stop';
      audio.bgmPlayOk = true;
    }
  } catch {
    /* expected: detached audio owner teardown */
  }
}

/**
 * Patched B109 branch: keep a live BG08 playing across title dismissal.
 * @param {any} c
 * @param {any} snap
 * @returns {boolean}
 */
function ensureTitleDismissBgm(c, snap) {
  const ensure = titleApi(c, 'ensureTrack');
  if (!ensure) return true;
  if (snap?.bgmKey === 'bgm:8' && (snap.ok === true || snap.pending === true)) return true;
  if (snap?.bgmKey === 'bgm:8' && snap.held === true) {
    ensure('bgm:8', requestOf(c), { retry: true, nativeShow: true });
    return true;
  }
  if (snap?.bgmKey === 'bgm:8' && snap.blocked === true) {
    ensure('bgm:8', requestOf(c), { retry: true });
    return true;
  }
  ensure('bgm:8', requestOf(c));
  return true;
}

/**
 * LoadFrame_Process case4 installs MenuFrame before this tick's Render.
 * @param {any} c
 * @returns {boolean}
 */
function processNativeTitleDismiss(c) {
  const title = titleBucket(c);
  if (!title?.pendingNativeTitleDismiss) return false;
  const current = nativeTitleDismissOwnsInput(c);
  if (!current) {
    title.pendingNativeTitleDismiss = null;
    return false;
  }
  // S07-V01: keep the loader4 NullKey/NullPoint ownership until the first
  // main-menu frame has been presented (the native LoadFrame_Process case4
  // 0x4d768 + MenuFrame_Render 0x5208c flush inside one timerCB); the frame
  // Loop clears this only after that paint settles.
  if (title.pendingNativeTitleDismiss.loading) return false;
  title.pendingNativeTitleDismiss.loading = true;
  // Loader4 installs MenuFrame and plays BG08 at0x51f24..0x51f30,
  // before its Render; the retired TitleFrame's Show hold no longer owns it.
  const audio = audioOwnerOf(c);
  const snap = audio && typeof audio.snapshot === 'function' ? audio.snapshot() : null;
  const resumeBgm = snap ? snap.nativeRenderIntent : null;
  if (resumeBgm && typeof audio.finishBgmRender === 'function') audio.finishBgmRender(resumeBgm);
  title.titleMenu.completeTitleDismiss();
  refreshTitleMount(c);
  syncChromeTitle(c);
  if (packIdOf(c) === 1 && patchOn(c, 'ROP1-B109')) {
    // Approved ROP1-B109 (S16-03, round 9): TitleFrame_KeyPressed 0x5e208 and TitleFrame_Finalize 0x5e1dc stop and free BG08 before MenuFrame reloads it at 0x51f24; pack 1 keeps a live BG08 playing across title dismissal.
    firePatch(c, 'ROP1-B109', 'title-front:process-dismiss', null, true);
    return ensureTitleDismissBgm(c, snap);
  }
  // Native: TitleFrame_Finalize frees BG08; MenuFrame_SetElementFunc reloads it.
  stopTitleBgm(c);
  callTitleApi(c, 'ensureTrack', 'bgm:8', requestOf(c));
  return true;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function nativeTitleContinueOwnsInput(c) {
  const owner = titleBucket(c)?.pendingNativeTitleContinue;
  return packIdOf(c) === 1 && !!owner && screenOf(c) === 'title'
    && owner.menu === titleBucket(c)?.titleMenu && owner.request === requestOf(c)
    && gateOf(c)?.isCurrent(owner.request) === true;
}

/**
 * NewGameSub_KeyPressed installs loader6/null input, not the saved room.
 * @param {any} c
 * @param {any} slot
 * @returns {void}
 */
function reserveNativeTitleContinue(c, slot) {
  const title = titleBucket(c);
  if (packIdOf(c) !== 1 || !title?.titleMenu || screenOf(c) !== 'title' || nativeTitleContinueOwnsInput(c)) return;
  title.pendingNativeTitleContinue = {
    menu: title.titleMenu,
    request: requestOf(c),
    slot,
    checkpoint: title.titleCheckpoint,
  };
  c?.renderer?.invalidate?.();
  refreshTitleMount(c);
  // The native callback changes neither the menu cadence nor its clock anchor,
  // and releases title audio only when the following loader Process runs.
}

/**
 * Consume loader6 on the existing title cadence, with one frame-zero paint.
 * @param {any} c
 * @param {number} now
 * @param {any} [admit]
 * @param {any} [paint]
 * @returns {boolean}
 */
function processNativeTitleContinue(c, now, admit = null, paint = null) {
  const title = titleBucket(c);
  if (!title?.pendingNativeTitleContinue) return false;
  if (!nativeTitleContinueOwnsInput(c)) {
    title.pendingNativeTitleContinue = null;
    return false;
  }
  if (title.pendingNativeTitleContinue.loading) return true;
  if (title.titlePaintBusy || paintOwnerOf(c)?.busy?.()) return true;
  const timers = timersBucket(c);
  if (!timers.lastTick) timers.lastTick = now;
  if (admit ? !admit(timers.lastTick, TITLE_CADENCE_MS) : now - timers.lastTick < TITLE_CADENCE_MS) return true;
  const owner = title.pendingNativeTitleContinue;
  timers.lastTick = titleNextTickAnchor(timers.lastTick, now, TITLE_CADENCE_MS);
  // Keep the existing frozen-checkpoint protection across the newly deferred
  // callback/Process gap: a changed record needs confirmation again.
  const decision = decideCheckpointContinue(owner.checkpoint, () => localStorage, /** @type {any} */ ({
    fingerprint: stateOf(c)?.assets?.fingerprint, nativeReadFailure: packIdOf(c) === 1,
  }));
  if (decision.type === 'refresh') {
    title.pendingNativeTitleContinue = null;
    titleContinueRefresh(c, decision, true);
    return true;
  }
  // LoadFrame_SetElementFunc 0x4d4ec keeps NullKey installed throughout
  // loader6, including GameFrame_loadTimer's image load (0x3d184).
  owner.loading = true;
  const release = () => {
    if (title.pendingNativeTitleContinue !== owner) return;
    title.pendingNativeTitleContinue = null;
    if (screenOf(c) === 'title') refreshTitleMount(c);
  };
  let loading;
  try {
    loading = c?.api?.loadFromSlot?.(owner.slot, {
      deferLoader: true,
      isCurrent: () => title.pendingNativeTitleContinue === owner && nativeTitleContinueOwnsInput(c),
    });
  } catch (error) {
    release();
    throw error;
  }
  if (loading?.then) loading = loading.finally(release);
  else release();
  paint?.(loading);
  if (screenOf(c) === 'title') refreshTitleMount(c);
  return true;
}

// ---------------------------------------------------------------------------
// Title paint overlay (decomposed app.js `paintTitleMenuOverlay`)
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @returns {boolean}
 */
function terminalOverlayOpen(c) {
  const terminal = terminalBucket(c);
  return Boolean(terminal?.rankingOverlay || terminal?.exitOverlay);
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} plan
 * @returns {boolean}
 */
function titlePaintStillCurrent(c, token, plan) {
  const menu = titleBucket(c)?.titleMenu;
  return !!menu && screenOf(c) === 'title' && gateOf(c)?.isCurrent(token) === true
    && typeof menu.isCurrentPlan === 'function' && menu.isCurrentPlan(plan) === true;
}

/**
 * @param {any} c
 * @param {any} state
 * @returns {{ status: string, plan?: any }}
 */
function preflightTitlePlan(c, state) {
  let plan = null;
  try {
    plan = buildTitleMenuPlan(c, state);
  } catch (error) {
    notifyTitle(c, `타이틀 화면 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return { status: 'failed' };
  }
  if (!plan) return { status: 'skipped' };
  // Text preflight: width runs need the recovered bitmap font.
  // Checked before the synchronous commit (which clears first).
  if (plan.ops.some(/** @type {(op: any) => any} */ ((op) => op.op === 'text')) && !titleFontReady(c)) {
    notifyTitle(c, '타이틀 화면 자료가 부족합니다: recovered bitmap font required');
    return { status: 'failed' };
  }
  return { status: 'ready', plan };
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function titleFontReady(c) {
  const font = c?.renderer?.font;
  return !!font && typeof font.drawGlyph === 'function';
}

/**
 * @param {any} confirmRender
 * @returns {boolean}
 */
function isFreshConfirmRender(confirmRender) {
  return confirmRender?.intent?.type === 'start-fresh' && confirmRender.intent.replacesCheckpoint === true;
}

/**
 * Paint the live title menu over the title frame. Only a 'painted'
 * result advances the label counter (exactly once per actual paint);
 * no-game secondary leaves overlay the title base inside the same
 * ownership. Missing art notifies honestly with the last frame kept.
 * @param {any} c
 * @param {number} token
 * @returns {Promise<string>}
 */
async function paintTitleMenuOverlay(c, token) {
  if (terminalOverlayOpen(c)) return 'suspended';
  const title = titleBucket(c);
  if (!title) return 'skipped';
  if (title.titlePaintBusy) {
    // Pack1 advances the main/new label sprite only in a due native render.
    // A busy cadence leaves the next scheduled tick to paint the latest state.
    if (packIdOf(c) !== 1) title.titlePaintWanted = true;
    return 'busy';
  }
  title.titlePaintBusy = true;
  const pending = { menu: null };
  try {
    return await paintTitleFrame(c, token, pending);
  } finally {
    await finishTitlePaint(c, token, pending.menu);
  }
}

/**
 * Open the confirm-render transaction and resolve the logical state.
 * @param {any} c
 * @param {number} token
 * @param {{ menu: any }} pending
 * @returns {Promise<any>}
 */
async function beginTitlePaintFrame(c, token, pending) {
  const title = titleBucket(c);
  const logicalState = title.titleMenu.state;
  const confirmRender = packIdOf(c) === 1 ? title.titleMenu.beginConfirmRender?.() : null;
  if (confirmRender) pending.menu = title.titleMenu;
  if (!isFreshConfirmRender(confirmRender)) return { logicalState, confirmRender };
  // NewGameSub_KeyPressed 0x5a1a8..0x5a1d4 deletes and creates RTCM14
  // inside this Render, before its option/popup draw. Input waits for flush.
  await titleFreshFlow(c, confirmRender.intent, { deferNoticeArm: true });
  if (title.titleMenu !== pending.menu || screenOf(c) !== 'title' || gateOf(c)?.isCurrent(token) !== true) {
    return { status: 'stale' };
  }
  confirmRender.state = title.titleMenu.state;
  confirmRender.intent = null;
  return { logicalState, confirmRender };
}

/**
 * @param {any} c
 * @param {number} token
 * @param {{ menu: any }} pending
 * @returns {Promise<string>}
 */
async function paintTitleFrame(c, token, pending) {
  const title = titleBucket(c);
  if (!title?.titleMenu || screenOf(c) !== 'title') return 'skipped';
  if (gateOf(c)?.isCurrent(token) !== true) return 'stale';
  const begun = await beginTitlePaintFrame(c, token, pending);
  if (begun.status) return begun.status;
  const logicalState = begun.logicalState;
  const confirmRender = begun.confirmRender;
  const paintState = confirmRender?.state ?? title.titleMenu.paintState ?? logicalState;
  if (!paintState || paintState.view === 'title') return 'title-art';
  const prepared = preflightTitlePlan(c, paintState);
  if (prepared.status !== 'ready') return prepared.status;
  const plan = prepared.plan;
  // Options/Help own the no-game canvas without another MenuFrame_Render. Keep
  // the actual previous main frame outside the notebook until cancel.
  // OptionMenu_Render0x5af2c..0x5af40 paints only the notebook and its leaf.
  const preserveNotebookBase = packIdOf(c) === 1 && isNogameNotebookOpen(c);
  const status = preserveNotebookBase ? 'painted' : await prepareAndPaintMenu(
    c?.renderer ?? null, () => resolveTitleArt(c), plan,
    () => (title.titleMenu ? title.titleMenu.paintIdentity() : null),
    { nativeAlpha: packIdOf(c) === 1 },
  );
  if (status !== 'painted') return status;
  const secondary = secondaryOf(c);
  if (secondary) return paintTitleNotebookOverlay(c, token, plan, secondary);
  return commitTitleMenuPaint(c, token, plan, logicalState, confirmRender);
}

/**
 * @param {any} secondary
 * @returns {number | null}
 */
function notebookHeadingChild(secondary) {
  if (secondary.kind === 'options') return 3;
  if (secondary.kind === 'help') return 4;
  return null;
}

/**
 * Paint a title menu plan through the fb565 Draw-List IR when the renderer
 * supports it, else the legacy canvas painter.
 * @param {any} renderer
 * @param {any} assets
 * @param {any} plan
 * @param {any} [opts]
 */
function paintTitleMenuSurface(renderer, assets, plan, opts = {}) {
  if (renderer?.fb?.kind === 'rop1-fb565' && typeof renderer.executeUiDrawList === 'function') {
    renderer.executeUiDrawList(menuPlanToDrawList(plan, assets, renderer.font, opts));
  } else {
    paintMenuPlan(renderer, assets, plan, opts);
  }
}

/**
 * Paint the retained main frame at full alpha before the ranking notebook.
 * @param {any} c
 * @param {any} noteGroups
 * @param {any} plan
 * @returns {boolean}
 */
function paintRetainedTitleBackdrop(c, noteGroups, plan) {
  const retained = titleBucket(c)?.titleMenu?.lastPaintedPlan;
  if (packIdOf(c) !== 1 || !plan || plan.view !== 'main') return false;
  if (!retained?.ops?.[1] || retained.ops[1].alpha === 1) return false;
  if (!patchOn(c, 'ROP1-B289') || !patchOn(c, 'ROP1-B134')) return false;
  // Approved ROP1-B289 (S08-03): MenuFrame_drawBack 0x5205c dims the main
  // backdrop to 150/255 only for the frame drawn at stored counter 11 or
  // 13, and MenuFrame_Render 0x52170 then stores drawn+1 — with the leaf
  // open the stored counter already reads 12 or 1, so the correction keys
  // off the retained plan's own backdrop alpha (titleMenu.lastPaintedPlan),
  // never state.anim; the retained rows and label frame are repainted as
  // drawn, at full alpha (1) like ROP1-B134, before the notebook.
  const correctedOps = retained.ops.map(/** @type {(op: any, idx: number) => any} */ ((op, idx) => (idx === 1 ? { ...op, alpha: 1 } : op)));
  paintTitleMenuSurface(c?.renderer ?? null, noteGroups, { ...retained, ops: correctedOps }, { nativeAlpha: true });
  firePatch(c, 'ROP1-B289', 'title-front:retained-backdrop', { view: plan.view }, true);
  firePatch(c, 'ROP1-B134', 'title-front:retained-backdrop-alpha', { alpha: 1 }, true);
  return true;
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} plan
 * @param {number} headingChild
 * @returns {Promise<string>}
 */
async function paintNogameNotebookBase(c, token, plan, headingChild) {
  if (!titlePaintStillCurrent(c, token, plan)) return 'stale';
  let noteGroups = null;
  try {
    noteGroups = await resolveTitleArt(c);
  } catch (error) {
    notifyTitle(c, `타이틀 화면 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return 'failed';
  }
  if (!titlePaintStillCurrent(c, token, plan)) return 'stale';
  if (!isNogameNotebookOpen(c)) return 'stale';
  let noteOps = null;
  try {
    noteOps = nogameNotebookOps(stateOf(c)?.assets?.sprites?.get?.('s/RCNO') ?? null, headingChild);
  } catch (error) {
    notifyTitle(c, `타이틀 화면 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return 'failed';
  }
  try {
    paintRetainedTitleBackdrop(c, noteGroups, plan);
  } catch (error) {
    notifyTitle(c, `타이틀 화면 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return 'failed';
  }
  try {
    paintTitleMenuSurface(c?.renderer ?? null, noteGroups, { ops: noteOps });
  } catch (error) {
    notifyTitle(c, `타이틀 화면 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return 'failed';
  }
  return 'painted';
}

/**
 * @param {any} c
 * @param {any} secondary
 * @param {any} point
 * @returns {boolean}
 */
function titleMusicServicedByPoint(c, secondary, point) {
  const titleMusicServiced = packIdOf(c) === 1 && point?.target === secondary && secondary?.owner?.isLive()
    && secondary.renderPoint === point.point && secondary.leaf === point.leaf
    && ((secondary.kind === 'help' && point.result?.effect?.type === 'close' && point.result.effect.reason === 'title-main')
      // S24-V01: the cancel-icon touch runs OptionMenu_KeyPressed key -16
      // (0x4dc94 -> 0x5b31c), which installs MenuFrame before the retiring
      // frame is flushed, exactly like the CLR key.
      || (secondary.kind === 'options' && secondary.phase === 'nogame' && point.result?.effect?.type === 'options-commit'));
  return titleMusicServiced === true;
}

/**
 * @param {any} c
 * @param {any} secondaryPaint
 * @param {any} secondary
 * @returns {string}
 */
function finishSecondaryTitlePaint(c, secondaryPaint, secondary) {
  const point = secondaryPaint.point;
  const titleMusicServiced = titleMusicServicedByPoint(c, secondary, point);
  const stage = c?.api?.stageAcceptedOptionsTouch;
  if (typeof stage === 'function') stage(point);
  if (titleMusicServiced) {
    // HelpMenu_KeyPressed 0x4a1b0 and OptionMenu_KeyPressed 0x5b348 install
    // MenuFrame (load8/play1 at 0x51f24..30) before the retiring frame is flushed.
    c?.api?.syncTitleDestinationMusic?.('secondary', titleBucket(c)?.titleMenu?.state?.view);
  }
  c?.renderer?.present?.();
  c?.api?.commitSecondaryRenderPoint?.(point, titleMusicServiced);
  return 'painted';
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} plan
 * @param {any} secondary
 * @returns {Promise<string>}
 */
async function paintTitleNotebookOverlay(c, token, plan, secondary) {
  if (secondary.phase !== 'nogame') return 'stale';
  const headingChild = notebookHeadingChild(secondary);
  if (headingChild !== null) {
    const baseStatus = await paintNogameNotebookBase(c, token, plan, headingChild);
    if (baseStatus !== 'painted') return baseStatus;
  }
  const secondaryPaint = typeof c?.api?.paintSecondaryOverlay === 'function'
    ? await c.api.paintSecondaryOverlay() : null;
  if (!secondaryPaint) return 'skipped';
  if (secondaryPaint.status === 'failed' || secondaryPaint.status === 'stale') return secondaryPaint.status;
  if (!titlePaintStillCurrent(c, token, plan)) return 'stale';
  // Frozen counter: the nogame leaf owns the element, so the main
  // frame underneath must not advance (no commitPaint).
  return finishSecondaryTitlePaint(c, secondaryPaint, secondary);
}

/**
 * @param {any} before
 * @param {any} after
 * @returns {boolean}
 */
function titleSelectionChanged(before, after) {
  return after.view !== before.view || after.newSelected !== before.newSelected
    || after.mainSelected !== before.mainSelected || after.endingSelected !== before.endingSelected;
}

/**
 * Destination music boundaries on a committed title paint.
 * @param {any} c
 * @param {any} logicalState
 * @param {any} committedState
 * @param {boolean} newCancelInstallsMain
 * @returns {void}
 */
function syncTitleCommitMusic(c, logicalState, committedState, newCancelInstallsMain) {
  const sync = titleApi(c, 'syncTitleDestinationMusic');
  if (!sync) return;
  if (newCancelInstallsMain) {
    // NewGame_checkTouchPoint0x59e9c -> MenuFrame_SetElementFunc0x51f24
    // restarts clip8 before NewGame_Render finishes its old rows/flush.
    // Keep the entered picture and its post-present counter commit.
    sync(logicalState.view, 'main');
    return;
  }
  // Other title returns keep their existing destination music boundary.
  if (logicalState.view !== 'main' && committedState?.view === 'main') sync(logicalState.view, 'main');
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} plan
 * @param {any} logicalState
 * @param {any} confirmRender
 * @returns {string}
 */
function commitTitleMenuPaint(c, token, plan, logicalState, confirmRender) {
  const title = titleBucket(c);
  if (!title?.titleMenu || screenOf(c) !== 'title' || gateOf(c)?.isCurrent(token) !== true) return 'stale';
  if (title.titleMenu.isCurrentPlan(plan) !== true) return 'stale';
  const newCancelInstallsMain = packIdOf(c) === 1 && title.titleMenu.newCancelPending === true;
  c?.renderer?.present?.();
  const committedState = title.titleMenu.commitPaint(plan);
  const paintIntent = title.titleMenu.consumePaintIntent();
  syncTitleCommitMusic(c, logicalState, committedState, newCancelInstallsMain);
  if (committedState && titleSelectionChanged(logicalState, committedState)) {
    chromeBucket(c).lastPanelSig = null;
    refreshTitleMount(c);
    syncChromeTitle(c);
  }
  if (paintIntent) handleTitleIntent(c, paintIntent);
  if (confirmRender?.intent) handleTitleIntent(c, confirmRender.intent);
  return 'painted';
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} confirmRenderMenu
 * @returns {Promise<void>}
 */
async function finishTitlePaint(c, token, confirmRenderMenu) {
  const title = titleBucket(c);
  title.titlePaintBusy = false;
  // D-08: the guest's timerCB is atomic with respect to input. In particular,
  // asynchronous checkpoint preparation must not admit a key before flush.
  const inputs = typeof confirmRenderMenu?.endConfirmRender === 'function'
    ? confirmRenderMenu.endConfirmRender() : [];
  if (title.titleMenu === confirmRenderMenu && screenOf(c) === 'title') {
    for (const input of inputs) {
      if (Object.hasOwn(input, 'key')) await dispatchTitleKey(c, input.key);
      else await dispatchTitleTouch(c, input.x, input.y);
    }
  }
  if (!title.titlePaintWanted) return;
  title.titlePaintWanted = false;
  if (packIdOf(c) !== 1 && title.titleMenu && screenOf(c) === 'title' && gateOf(c)?.isCurrent(token) === true) {
    paintTitleMenuOverlay(c, token).catch((error) => reportTitleError(c, error, token));
  }
}

// ---------------------------------------------------------------------------
// Title input dispatch and intents
// ---------------------------------------------------------------------------

/**
 * Dispatch one canonical title key (exactly one native activation).
 * @param {any} c
 * @param {string} key
 * @returns {any}
 */
function dispatchTitleKey(c, key) {
  const packId = packIdOf(c);
  const inputLive = c?.api?.pack1InputLive;
  if (packId === 1 && typeof inputLive === 'function' && !inputLive()) return;
  // S15-V01/S15-V02: a dismiss report on the title owns the frame; title keys beneath it stay inert.
  const frameErrorOwns = c?.api?.frameErrorOwnsGameplay;
  if (packId === 1 && typeof frameErrorOwns === 'function' && frameErrorOwns()) return;
  const title = titleBucket(c);
  if (!title?.titleMenu || screenOf(c) !== 'title') return;
  if (nativeTitleDismissOwnsInput(c) || nativeTitleContinueOwnsInput(c)) return;
  const prevView = title.titleMenu.state.view;
  let result = null;
  try {
    result = title.titleMenu.pressKey(key);
  } catch {
    return;
  }
  const intentWork = result.intent ? handleTitleIntent(c, result.intent) : null;
  if (result.changed) refreshTitleMount(c);
  chromeBucket(c).lastPanelSig = null;
  syncChromeTitle(c);
  // Actual destination music (splash clip1 vs main clip8) on real view
  // transitions only; A transactions/selection/preview/layout untouched.
  if (title.titleMenu && screenOf(c) === 'title') {
    c?.api?.syncTitleDestinationMusic?.(prevView, title.titleMenu.state.view, {
      nativeKeyCallback: packId === 1 && prevView === 'new',
    });
  }
  requestTitlePaint(c, requestOf(c));
  return intentWork;
}

/**
 * Dispatch one logical touch to the title menu.
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @returns {any}
 */
function dispatchTitleTouch(c, x, y) {
  // S15-V01/S15-V02: a dismiss report on the title owns the frame; title touches beneath it stay inert.
  const frameErrorOwns = c?.api?.frameErrorOwnsGameplay;
  if (packIdOf(c) === 1 && typeof frameErrorOwns === 'function' && frameErrorOwns()) return;
  const title = titleBucket(c);
  if (!title?.titleMenu || screenOf(c) !== 'title') return;
  if (nativeTitleDismissOwnsInput(c) || nativeTitleContinueOwnsInput(c)) return;
  const prevView = title.titleMenu.state.view;
  let result = null;
  try {
    result = title.titleMenu.touch(x, y);
  } catch {
    return;
  }
  const intentWork = result.intent ? handleTitleIntent(c, result.intent) : null;
  if (result.changed) refreshTitleMount(c);
  chromeBucket(c).lastPanelSig = null;
  syncChromeTitle(c);
  if (title.titleMenu && screenOf(c) === 'title') {
    c?.api?.syncTitleDestinationMusic?.(prevView, title.titleMenu.state.view);
  }
  requestTitlePaint(c, requestOf(c));
  return intentWork;
}

/**
 * Execute one title intent (host-owned side of loaders/validators).
 * @param {any} c
 * @param {any} intent
 * @returns {any}
 */
function handleTitleIntent(c, intent) {
  if (!intent || nativeTitleContinueOwnsInput(c)) return null;
  let intentWork = null;
  switch (intent.type) {
    case 'title-dismissed':
      reserveNativeTitleDismiss(c);
      break;
    case 'open-ending-detail':
      break; // view already moved; repaint below
    case 'open-options':
      c?.api?.openSecondary?.('options', { phase: 'nogame', returnTo: { type: 'title-main' } });
      break;
    case 'open-help':
      c?.api?.openSecondary?.('help', { phase: 'nogame', returnTo: { type: 'title-main' } });
      break;
    case 'open-ranking':
      c?.api?.openRankingOverlay?.();
      break;
    case 'exit-request':
      c?.api?.openExitOverlay?.();
      break;
    case 'start-fresh':
      intentWork = titleFreshFlow(c, intent);
      break;
    case 'start-continue':
      intentWork = titleContinueFlow(c);
      break;
    case 'start-newcycle':
      intentWork = titleNewCycleFlow(c);
      break;
    case 'ack-fresh-delete':
      commitPendingFreshCommit(c);
      break;
    default:
      break;
  }
  chromeBucket(c).lastPanelSig = null;
  syncChromeTitle(c);
  requestTitlePaint(c, requestOf(c));
  return intentWork;
}

// ---------------------------------------------------------------------------
// Title transactions (fresh / continue / new cycle)
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @param {any} intent
 * @param {any} plan
 * @returns {string}
 */
function titleDeleteNoticeText(c, intent, plan) {
  if (plan.deleteFailed === true && packIdOf(c) === 1 && patchOn(c, 'ROP1-B11')) {
    // Approved ROP1-B11: failed deletion changes only the notice text, preserving the native acknowledgement flow.
    firePatch(c, 'ROP1-B11', 'title-front:delete-failure', { message: plan.message ?? null });
    return '이전 저장을 지우지 못했습니다';
  }
  return typeof intent.deleteNotice === 'string' && intent.deleteNotice.length > 0
    ? intent.deleteNotice : getRtcm(14);
}

/**
 * Fresh start: fully staged atomic replacement. Readiness (profile +
 * new run) is validated BEFORE any destructive or live owner/screen/
 * session change; the represented checkpoint identity (exact serialized
 * bytes) is revalidated immediately before the destructive commit,
 * including after staging. Native keeps ONE `xk` checkpoint
 * (NewGameSub_keyPressDelete 0x596fc), so the commit deletes EVERY run
 * slot, never just the represented one: after 삭제완료 no checkpoint
 * remains. Pack1 deletion failure uses the same acknowledgement flow
 * with its approved failure text; storage/preparation failure leaves confirmation/selection/
 * owner/session/clocks and save bytes intact with an honest error.
 * The profile is never touched. Success holds the
 * staged run UNPUBLISHED behind the native deletion-acknowledgement
 * boundary (RTCM14 title-owned notice, `NewGameSub_keyPressDelete`
 * popup-state>1 before loader6): the run starts only on the notice's
 * explicit acknowledgement, never on the confirming input and never
 * via a late notice after gameplay is running.
 * @param {any} c
 * @param {any} intent
 * @param {any} [options]
 * @returns {Promise<void>}
 */
async function titleFreshFlow(c, intent, { deferNoticeArm = false } = {}) {
  const title = titleBucket(c);
  if (!intent.replacesCheckpoint || !title.titleCheckpoint) {
    await c?.api?.enterGame?.(0);
    return;
  }
  if (title.pendingFreshCommit) return; // one acknowledgement transaction at a time
  if (!title.titleMenu || typeof title.titleMenu.showDeleteNotice !== 'function') {
    notifyTitle(c, '타이틀 메뉴를 열 수 없습니다: 삭제 확인 화면 없음');
    return;
  }
  const frozen = title.titleCheckpoint;
  const assets = stateOf(c)?.assets ?? {};
  let plan = null;
  try {
    plan = await planFreshReplacement({
      frozen,
      packId: packIdOf(c),
      storage: localStorage,
      fingerprint: assets.fingerprint,
      stageFreshSession: () => {
        const stagedSession = trackNativeNotebookColor(new GameSession({
          mapsJson: assets.mapsJsonRaw,
          spritesJson: assets.spritesJsonRaw,
          imageDimensions: assets.imageDimensions,
          profile: currentProfileForTitle(c),
          characterData: stateOf(c)?.session?.characterData,
          gamePack: ownerOf(c, 'gamePack'),
          nativeUseData: nativeUseDataForTitle(c),
        }));
        stagedSession.startNewGame({ route: 0 });
        const probe = stagedSession.snapshot();
        if (probe.error || probe.wait === 'blocked') {
          throw probe.error ?? new Error('세션이 차단되었습니다.');
        }
        return stagedSession;
      },
    });
  } catch (error) {
    notifyTitle(c, `새 게임 준비 실패: ${/** @type {any} */ (error).message}`);
    return;
  }
  if (!plan || plan.type === 'refresh') {
    titleRebuildMenu(c);
    return;
  }
  if (plan.type === 'prepare-failed') {
    notifyTitle(c, `새 게임 준비 실패: ${plan.message}`);
    return;
  }
  if (plan.type === 'delete-failed') {
    notifyTitle(c, `이전 기록 삭제 실패: ${plan.message}`);
    return;
  }
  // The replacement stays unpublished behind the same title-owned popup.
  const noticeText = titleDeleteNoticeText(c, intent, plan);
  title.titleCheckpoint = null;
  // Retain the frozen preview so the notice paints the existing fresh
  // confirmation underneath the popup (native drawPopupMsg-last order).
  title.deletedCheckpointPreview = frozen.preview ?? null;
  title.titlePreviewCacheDirty = true;
  title.titlePreviewCache = null;
  title.retainedLiveRoute = 0;
  const shownMenu = title.titleMenu;
  title.pendingFreshCommit = { stagedSession: plan.stagedSession };
  try {
    shownMenu.showDeleteNotice(noticeText, { deferArmUntilPaint: deferNoticeArm });
  } catch (error) {
    title.pendingFreshCommit = null;
    notifyTitle(c, `타이틀 알림을 표시하지 못했습니다: ${/** @type {any} */ (error).message}`);
    buildTitleMenu(c);
    return;
  }
  refreshTitleMount(c);
  chromeBucket(c).lastPanelSig = null;
  syncChromeTitle(c);
  notifyTitle(c, noticeText);
  requestTitlePaint(c, requestOf(c));
  // Arm after the initiating task so the confirming click/key can never
  // also acknowledge the notice it just opened.
  if (!deferNoticeArm) Promise.resolve().then(() => {
    if (titleBucket(c).pendingFreshCommit && titleBucket(c).titleMenu === shownMenu) {
      try {
        shownMenu.armDeleteNotice();
      } catch {
        /* expected: arming is best-effort; the notice simply stays unacked */
      }
    }
  });
}

/**
 * Publish a held fresh-replacement run after its explicit deletion
 * acknowledgement. Consumes the pending commit BEFORE publishing, so a
 * second ack (or any re-entrant path) publishes nothing: exactly one
 * session install per acknowledgement. No-op without a pending commit.
 * @param {any} c
 * @returns {void}
 */
function commitPendingFreshCommit(c) {
  const title = titleBucket(c);
  const pending = title?.pendingFreshCommit;
  if (!pending || !pending.stagedSession) return;
  title.pendingFreshCommit = null;
  const stagedSession = pending.stagedSession;
  const gate = gateOf(c);
  if (!gate || typeof gate.issue !== 'function') return;
  const token = gate.issue();
  stateOf(c).session.request = token;
  resetFreshCommitFrame(c);
  publishStagedSession(c, stagedSession, token);
}

/**
 * Reset the published-frame state (session/title/screen/input/menu).
 * @param {any} c
 * @returns {void}
 */
function resetFreshCommitState(c) {
  const session = sessionBucket(c);
  const title = titleBucket(c);
  const screenState = screenBucket(c);
  const menu = menuBucket(c);
  session.halt = null;
  session.lastSnap = null;
  session.lastMapId = null;
  title.lastTitleMapId = null;
  title.lastTitleCounter = null;
  screenState.pageIndex = 0;
  screenState.pagesCache = { key: null, pages: [] };
  screenState.lastGeometry = null;
  stateOf(c).input.pendingActions = [];
  menu.menuRepaintWanted = null;
  if (packIdOf(c) !== 1) screenState.gameFrame = 0;
  screenState.lastDialogueKey = null;
  resetFreshCommitTrackers(c);
  screenState.lastPlacedMapId = null;
  screenState.revealShown = 0;
  session.paused = false;
}

/**
 * @param {any} c
 * @returns {void}
 */
function resetFreshCommitTrackers(c) {
  const portraits = portraitsOf(c);
  if (portraits && typeof portraits.reset === 'function') portraits.reset();
  const placed = placedSpritesOf(c);
  if (placed && typeof placed.reset === 'function') placed.reset();
}

/**
 * Tear down the live presentation owners for the staged run.
 * @param {any} c
 * @returns {void}
 */
function resetFreshCommitOwners(c) {
  callTitleApi(c, 'stopTimer');
  callTitleApi(c, 'destroyMinigame');
  callTitleApi(c, 'closeNativeMenuSilent');
  closeTitleMenuSilent(c);
  callTitleApi(c, 'destroyTerminalPresentations', 'enter-game');
  callTitleApi(c, 'closeRankingOverlay', 'enter-game');
  callTitleApi(c, 'closeExitOverlay', 'enter-game');
  terminalBucket(c).terminalOccurrence += 1;
}

/**
 * Reset the run clock and inventory arming memory.
 * @param {any} c
 * @returns {void}
 */
function resetFreshCommitClocks(c) {
  const timers = timersBucket(c);
  const menu = menuBucket(c);
  timers.playtimeMs = 0;
  timers.lastPlaytimeTick = 0;
  menu.armedUseSlot = null;
  menu.armedCombineSlot = null;
  menu.transferDraft = null;
  menu.useCursorArmed = false;
  callTitleApi(c, 'minimapForceClose');
}

/**
 * Switch the chrome surface to the live game frame.
 * @param {any} c
 * @returns {void}
 */
function resetFreshCommitChrome(c) {
  const dom = c?.dom ?? {};
  const screenState = screenBucket(c);
  chromeBucket(c).lastPanelSig = null;
  screenState.screen = 'game';
  if (dom.titleBtn) dom.titleBtn.hidden = false;
  if (dom.startBtn) dom.startBtn.hidden = true;
  if (dom.newcycleBtn) dom.newcycleBtn.hidden = true;
  if (dom.pauseBtn && packIdOf(c) !== 1) dom.pauseBtn.hidden = false;
  callTitleApi(c, 'syncChrome');
  // S06-R30-02/S15-01/S17-V01: LoadFrame_Process 0x4d774 loader 6 shows no text for a fresh start; pack 1 writes no #status sentence, packs 2-6 keep it.
  if (packIdOf(c) !== 1) notifyTitle(c, '이야기를 시작합니다…');
}

/**
 * Reset live owners/clocks before the staged run is published (native
 * LoadFrame_Process ordering: owners first, then clocks/arming, then chrome).
 * @param {any} c
 * @returns {void}
 */
function resetFreshCommitFrame(c) {
  resetFreshCommitState(c);
  resetFreshCommitOwners(c);
  resetFreshCommitClocks(c);
  resetFreshCommitChrome(c);
}

/**
 * Point the session bucket at the staged run and mirror its first snapshot.
 * @param {any} c
 * @param {any} stagedSession
 * @returns {void}
 */
function installStagedSessionState(c, stagedSession) {
  const session = sessionBucket(c);
  const title = titleBucket(c);
  const screenState = screenBucket(c);
  session.session = stagedSession;
  if (packIdOf(c) === 1) {
    stagedSession.startNewGame({ route: 0, deferLoader: true });
    title.retainedLiveRoute = 0;
  }
  session.lastSnap = stagedSession.snapshot();
  const dialogueKeyOf = titleApi(c, 'dialogueKeyOf');
  screenState.lastDialogueKey = dialogueKeyOf ? dialogueKeyOf(session.lastSnap) : null;
  session.lastMapId = session.lastSnap.mapId;
  screenState.lastPlacedMapId = session.lastSnap.mapId;
  const placed = placedSpritesOf(c);
  if (placed && typeof placed.reset === 'function') placed.reset();
}

/**
 * Finish the publish: track selection, menu ownership and inspector state.
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
function finalizeStagedSession(c, token) {
  const session = sessionBucket(c);
  const timers = timersBucket(c);
  const chrome = chromeBucket(c);
  if (gateOf(c)?.isCurrent(token) !== true) return;
  // S06-R30-02/S15-01/S17-V01: LoadFrame_Process 0x4d774 loader 6 shows no text for a fresh start; pack 1 writes no #status sentence, packs 2-6 keep it.
  if (packIdOf(c) !== 1) notifyTitle(c, '이야기를 재생 중입니다. 터치/Enter/Space로 대사를 진행하세요.');
  if (session.lastSnap.wait !== 'loader') {
    const trackKeyFor = titleApi(c, 'trackKeyFor');
    const trackKey = trackKeyFor ? trackKeyFor(session.lastSnap) : undefined;
    if (trackKey !== undefined) callTitleApi(c, 'ensureTrack', trackKey, token);
  }
  // Loader6 inherits the already pending menu callback (NewGameSub_KeyPressed 0x5a268).
  if (packIdOf(c) !== 1) timers.lastTick = 0;
  chrome.lastPanelSig = null;
  callTitleApi(c, 'syncChrome');
  if (TITLE_INSPECT) callTitleApi(c, 'buildInspector');
}

/**
 * @param {any} c
 * @param {any} stagedSession
 * @param {number} token
 * @returns {void}
 */
function publishStagedSession(c, stagedSession, token) {
  try {
    installStagedSessionState(c, stagedSession);
    finalizeStagedSession(c, token);
  } catch (error) {
    callTitleApi(c, 'pauseWithBoundary', error, token);
  }
}

/**
 * Continue: revalidate the frozen identity, then load that slot. Empty
 * origin (no checkpoint at preview) falls back to the native fresh
 * route (loader6/-2 -> map105 route0) only after explicit confirmation
 * Newly appeared valid data refreshes for reconfirmation. Pack1 treats
 * an unreadable browser record like a failed native xk read; other packs
 * retain their existing rejection policy.
 * @param {any} c
 * @returns {Promise<void>}
 */
async function titleContinueFlow(c) {
  if (nativeTitleContinueOwnsInput(c)) return;
  const title = titleBucket(c);
  if (!title.titleCheckpoint) {
    await titleContinueWithoutCheckpoint(c);
    return;
  }
  const decision = decideCheckpointContinue(title.titleCheckpoint, () => localStorage, /** @type {any} */ ({
    fingerprint: stateOf(c)?.assets?.fingerprint, nativeReadFailure: packIdOf(c) === 1,
  }));
  if (decision.type === 'refresh') {
    titleContinueRefresh(c, decision);
    return;
  }
  if (packIdOf(c) === 1) reserveNativeTitleContinue(c, decision.slot);
  else c?.api?.loadFromSlot?.(decision.slot);
}

/**
 * @param {any} c
 * @returns {Promise<void>}
 */
async function titleContinueWithoutCheckpoint(c) {
  const packId = packIdOf(c);
  let decision;
  try {
    decision = decideNoCheckpointContinue(localStorage, /** @type {any} */ ({
      fingerprint: stateOf(c)?.assets?.fingerprint, nativeReadFailure: packId === 1,
    }));
  } catch (error) {
    if (packId !== 1) throw error;
    // GameData_LoadGame 0x3be20: even a denied storage getter loads map 105.
    decision = { type: 'fallback-fresh', reason: /** @type {any} */ (error).message };
  }
  if (decision.type === 'reject') {
    if (packId === 1) {
      // S15-V02: fixed Korean for pack 1, reason to console only.
      titleConsoleError(decision.reason);
      notifyTitle(c, '불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.');
    } else {
      notifyTitle(c, `불러오기 실패: ${decision.reason}`);
    }
    return;
  }
  if (decision.type === 'refresh') {
    titleContinueRefresh(c, decision);
    return;
  }
  // Native no-checkpoint fallback: explicit continue enters loader6/-2
  // and starts map105 with ordinary route0.
  // S15-V02: fixed Korean for pack 1, raw reason to console only.
  if (decision.reason) {
    // S06-sweep: the native no-checkpoint fallback (GameData_LoadGame
    // 0x3be20 -> _mapToLoad = 105) shows no text while the flow goes on
    // into map 105; pack 1 writes no #status sentence, packs 2-6 keep it.
    if (packId === 1) titleConsoleError(decision.reason);
    else notifyTitle(c, `불러오기 실패: ${decision.reason}`);
  }
  await c?.api?.enterGame?.(0);
}

/**
 * @param {any} c
 * @param {any} decision
 * @param {boolean} [refreshMount]
 * @returns {boolean}
 */
function titleContinueRetryKeepsPreview(c, decision, refreshMount = false) {
  if (packIdOf(c) !== 1 || !patchOn(c, 'ROP1-B56')) return false;
  const reason = decision?.reason;
  if (typeof reason !== 'string' || !reason.startsWith('unreadable:')) return false;
  firePatch(c, 'ROP1-B56', 'title-front:continue-unreadable', { reason });
  // Approved ROP1-B56 (S15-V02): The APK accepts an unreadable saved Continue; the port leaves the previous title and progress intact.
  // Approved ROP1-B56 (S15-V02): The APK proceeds after read failure; the port keeps the frozen title preview for retry.
  // S15-V02: the B56 reason is shown in the game frame (dismiss-only) so the Continue confirmation stays visible for retry.
  // S15-V02: fixed Korean sentence, raw reason to console only (S24-04 class).
  titleConsoleError(reason);
  notifyTitle(c, '불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.');
  const showFrameError = c?.api?.showFrameError;
  if (typeof showFrameError === 'function') {
    showFrameError('불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.', {
      retryAction: 'dismiss', showContinue: true,
    });
  }
  if (refreshMount) refreshTitleMount(c);
  return true;
}

/**
 * Rebuild the title menu after a stale/consumed storage decision.
 * @param {any} c
 * @returns {boolean}
 */
function titleRebuildMenu(c) {
  // S06-sweep: the native title rebuild shows no announcement; pack 1 writes no #status sentence, packs 2-6 keep it.
  if (packIdOf(c) !== 1) notifyTitle(c, '저장 데이터가 변경되어 목록을 새로고침합니다.');
  const title = titleBucket(c);
  title.titlePreviewCacheDirty = true;
  title.titlePreviewCache = null;
  buildTitleMenu(c);
  return true;
}

/**
 * @param {any} c
 * @param {any} decision
 * @param {boolean} [refreshMount]
 * @returns {boolean}
 */
function titleContinueRefresh(c, decision, refreshMount = false) {
  if (titleContinueRetryKeepsPreview(c, decision, refreshMount)) return true;
  return titleRebuildMenu(c);
}

/**
 * New cycle: exact bit-1 gate rechecked on the live profile.
 * @param {any} c
 * @returns {Promise<void>}
 */
async function titleNewCycleFlow(c) {
  const prof = safeCurrentProfileForTitle(c);
  if (!prof || !canStartNewCycle(prof)) {
    // S06-sweep: NewGameSub_KeyPressed 0x59fac/new-cycle bit gate (0x5a254..0x5a264 -> 0x5a15c silent return) shows no text; pack 1 writes no #status sentence, packs 2-6 keep it.
    if (packIdOf(c) !== 1) notifyTitle(c, '2주차 시작은 엔딩 1 해금이 필요합니다.');
    return;
  }
  await c?.api?.enterGame?.(1);
}

// ---------------------------------------------------------------------------
// Title frame art and startup splash host
// ---------------------------------------------------------------------------

/**
 * Resolve one title frame into renderer ops (parts via sprite defs).
 * @param {any} c
 * @param {number} frame
 * @param {number | null} [blinkTick]
 * @returns {any[]}
 */
function titleOps(c, frame, blinkTick = null) {
  const sprites = stateOf(c)?.assets?.sprites ?? null;
  const rct = sprites?.get?.('s/RCT') ?? null;
  const rmt = titleImageItems(c, 's/RMT');
  return titleDrawList(frame, /** @type {any} */ (blinkTick)).map((op) => {
    if (op.op === 'sprite') {
      return {
        op: 'sprite',
        images: rmt,
        parts: directionParts(rct, op.seq, frame, 1),
        x: titleLayout.spriteOrigin.x,
        y: titleLayout.spriteOrigin.y,
        alpha: op.alpha,
      };
    }
    return op;
  });
}

/**
 * Pack-1 prompt tick source: the non-wrapping separate tick under B242,
 * null (native sprite-frame rule) otherwise.
 * @param {any} c
 * @returns {number | null}
 */
function titleBlinkTickForPaint(c) {
  const screenState = screenBucket(c);
  if (!screenState || packIdOf(c) !== 1 || !patchOn(c, 'ROP1-B242')) return null;
  return typeof screenState.titleBlinkTick === 'number' ? screenState.titleBlinkTick : null;
}

/**
 * @param {any} c
 * @returns {void}
 */
function advanceTitleBlinkTick(c) {
  const screenState = screenBucket(c);
  if (!screenState) return;
  if (packIdOf(c) !== 1 || !patchOn(c, 'ROP1-B242')) {
    screenState.titleBlinkTick = null;
    return;
  }
  if (typeof screenState.titleBlinkTick === 'number') screenState.titleBlinkTick += 1;
}

/**
 * @param {any} c
 * @returns {void}
 */
function resetTitleBlinkTick(c) {
  const screenState = screenBucket(c);
  if (!screenState) return;
  if (packIdOf(c) !== 1) {
    screenState.titleBlinkTick = 0;
    return;
  }
  if (!patchOn(c, 'ROP1-B242')) {
    screenState.titleBlinkTick = null;
    return;
  }
  firePatch(c, 'ROP1-B242', 'title-front:blink-reset', { gameFrame: screenState.gameFrame }, true);
  screenState.titleBlinkTick = 0;
}

/**
 * @param {any} c
 * @returns {void}
 */
function advanceGameFrameCounter(c) {
  const screenState = screenBucket(c);
  if (!screenState) return;
  screenState.gameFrame = screenState.gameFrame > 1000 ? 0 : screenState.gameFrame + 1;
}

/**
 * @param {any} c
 * @returns {void}
 */
function advanceFlashlightPhase(c) {
  const screenState = screenBucket(c);
  if (!screenState || packIdOf(c) !== 1) return;
  if (!patchOn(c, 'ROP1-B234')) {
    // Native has no separate phase; the radius ping-pongs on the global
    // frame counter and loses phase at the 1001 -> 0 wrap.
    screenState.flashlightPhase = null;
    return;
  }
  screenState.flashlightPhase = ((typeof screenState.flashlightPhase === 'number'
    ? screenState.flashlightPhase : 0) + 1) & 3;
}

/**
 * @param {any} c
 * @returns {void}
 */
function resetFlashlightPhase(c) {
  const screenState = screenBucket(c);
  if (!screenState || packIdOf(c) !== 1) return;
  if (!patchOn(c, 'ROP1-B234')) {
    screenState.flashlightPhase = null;
    return;
  }
  firePatch(c, 'ROP1-B234', 'title-front:flashlight-reset', { gameFrame: screenState.gameFrame }, true);
  screenState.flashlightPhase = 0;
}

/**
 * Resume the native render-intent BGM before the title frame draw.
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
function resumeTitleRenderBgm(c, token) {
  const screenState = screenBucket(c);
  const audio = audioOwnerOf(c);
  const snap = audio && typeof audio.snapshot === 'function' ? audio.snapshot() : null;
  const resumeBgm = snap ? snap.nativeRenderIntent : null;
  if (!resumeBgm || gateOf(c)?.isCurrent(token) !== true || screenState.screen !== 'title') return;
  if (typeof audio.finishBgmRender !== 'function' || !audio.finishBgmRender(resumeBgm)) return;
  const desiredTrackKey = titleApi(c, 'desiredTrackKey');
  callTitleApi(c, 'ensureTrack', desiredTrackKey ? desiredTrackKey() : null, token, { retry: true });
}

/**
 * Build one renderer title state.
 * @param {any} c
 * @param {any} screenState
 * @param {number | null} blinkTick
 * @returns {any}
 */
function titleRenderState(c, screenState, blinkTick) {
  const manifest = stateOf(c)?.assets?.manifest ?? null;
  const background = singleImage(manifest, 'i/RTBP');
  const corner = singleImage(manifest, 's/RPA');
  return {
    screen: 'title',
    bgm: null,
    background: { url: background.src, format: background.format },
    backgroundAnchor: titleLayout.background,
    group: titleImageItems(c, 's/RMT'),
    corner: { url: corner.src, format: corner.format },
    ops: titleOps(c, screenState.titleFrame, blinkTick),
  };
}

/**
 * Post-paint commit for the title frame (present, BGM request, counters).
 * @param {any} c
 * @param {number} token
 * @param {any} result
 * @returns {void}
 */
function commitTitleRenderPaint(c, token, result) {
  const screenState = screenBucket(c);
  if (gateOf(c)?.isCurrent(token) !== true) return; // stale title frame: commit nothing
  const renderer = c?.renderer ?? null;
  if (screenState.screen === 'title' && result === 'painted' && renderer) renderer.present();
  if (packIdOf(c) !== 1 || screenState.screen !== 'title' || result !== 'painted') return;
  const menu = titleBucket(c)?.titleMenu ?? null;
  if (menu && typeof menu.consumeTitleBgmRequest === 'function' && menu.consumeTitleBgmRequest()) {
    callTitleApi(c, 'ensureTrack', 'bgm:8', token);
  }
  // The title sprite advances after its own Render, not MainFrame_Process.
  screenState.titleFrame = screenState.titleFrame + 1 >= TITLE_FRAME_COUNT ? 0 : screenState.titleFrame + 1;
  // Approved ROP1-B242 (S07-01): the prompt tick advances with each painted title frame but never wraps at 41.
  advanceTitleBlinkTick(c);
}

/**
 * @param {any} c
 * @param {number} token
 * @returns {Promise<void>}
 */
async function drawTitle(c, token) {
  const screenState = screenBucket(c);
  const renderer = c?.renderer ?? null;
  // TitleFrame_Render 0x5e128 requests playback before drawing at 0x5e138.
  resumeTitleRenderBgm(c, token);
  // Approved ROP1-B242 (S07-01): pack 1 blinks the prompt from its own non-wrapping paint tick; packs 2-6 keep the frame-bound rule.
  const blinkTick = titleBlinkTickForPaint(c);
  const result = await renderer.render(titleRenderState(c, screenState, blinkTick));
  commitTitleRenderPaint(c, token, result);
}

/**
 * Arm the one-shot boot reservation for a visible pack-1 startup frame.
 * @param {any} c
 * @returns {void}
 */
function armStartupSplashReservation(c) {
  if (packIdOf(c) !== 1 || typeof frameLoopOf(c) !== 'function' || chromeBucket(c)?.appHidden) return;
  const frameLoop = frameLoopOf(c);
  const timer = frameLoop.nativeTimer ??= { epoch: 0, busy: false };
  timer.deadline = Math.trunc(titleTouchClock(c)) + 30;
  timer.showAdmission = true;
  if (typeof timer.period !== 'number') timer.period = 50;
}

/**
 * Original HandsOn startup splash host seam (HandsOnFrame 0x49038..0x491b4).
 *
 * Pack1 starts with the two LoadFrame Process stages and a black loader
 * frame. Finalize installs HandsOn counter0 after both asset stages are
 * ready. Its counter counts only after that accepted presentation, one
 * step per scheduled 50ms-nominal owner tick (re-anchored, no catch-up).
 * At the accepted counter-51 splash paint the existing title owner is
 * installed with its own counter reset and the splash is retired.
 *
 * Every async boundary revalidates the boot token, the splash identity,
 * and the screen: stale/failed preflights never switch owners, clear
 * newer content, leak timers, or forward stale input. Composition happens
 * on a private surface; exactly one drawImage presents the frame.
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
function enterStartupSplash(c, token) {
  const screenState = screenBucket(c);
  // S24-08: the splash takes over; drop the visible boot text with it.
  try {
    docOf(c)?.getElementById?.('boot-loading')?.remove();
  } catch {
    /* expected: boot node may already be gone */
  }
  // S07-02: native startup begins (LoadFrame type2 0x4d574 draws no text); the boot-fetch sentence ends for pack-1 instead of lingering in #status through the title/menus/opening.
  if (packIdOf(c) === 1 && !sessionBucket(c)?.halt) {
    try {
      if (c?.dom?.status) c.dom.status.textContent = '';
    } catch {
      /* expected: detached status node */
    }
  }
  /** @type {any} */
  const splash = createStartupSplash(/** @type {any} */ ({ token }));
  screenState.splash = splash;
  // onStartApp installs LoadFrame type2. Its next two Process calls load
  // HandsOn (2 -> 3), then the title (3 -> Finalize -> HandsOn counter0).
  splash.loadWhat = packIdOf(c) === 1 ? 2 : 0;
  screenState.splashArt = null;
  screenState.splashTitleReady = false;
  screenState.splashShownThisBoot = true;
  // onStartApp -> MyTimer_setTimer 0x56848: the first callback is in 30ms.
  timersBucket(c).lastSplashTick = packIdOf(c) === 1 ? titleTouchClock(c) - 20 : 0;
  // S18-R32-01: onStartApp tail-calls MyTimer_setTimer 0x56818 (MC_knlSetTimer(node, 30) at 0x56848/0x56858), the same one-shot alarm MainFrame_ShowNotify 0x4e264 re-arms, so MIDASKernelManager::timerLoop 0x6913c admits the boot reservation at now+10>due; give it that strict +10 window instead of the recurring 50 ms lattice rule.
  // S18-R32-01 hidden-boot: MainFrame_ShowNotify 0x4e248..0x4e264 re-arms (+30) on every Show after a Hide; a Hide during the fetches before enterStartupSplash leaves no nativeTimer for onAppHidden to strip, so arming here while appHidden would poison hasReservation at onAppVisible and admit the loader-2 tick 0 ms after Show. Leave the boot reservation to the Show re-arm instead.
  armStartupSplashReservation(c);
  screenState.screen = 'splash';
  screenState.titleFrame = 0;
  resetTitleBlinkTick(c);
  if (c?.dom?.startBtn) c.dom.startBtn.disabled = true;
  chromeBucket(c).lastPanelSig = null;
  c?.renderer?.invalidate?.();
  syncChromeTitle(c);
  if (splash.loadWhat) paintStartupLoader(c, token);
}

/**
 * @param {any} c
 * @param {number} token
 * @returns {boolean}
 */
function splashLive(c, token) {
  const screenState = screenBucket(c);
  return screenState.splash !== null && !screenState.splash.retired && screenState.screen === 'splash'
    && gateOf(c)?.isCurrent(token) === true
    && splashReceiptCurrent(screenState.splash.token, token);
}

/**
 * LoadFrame_Render paints a black frame for both startup load types.
 * @param {any} c
 * @param {number} token
 * @returns {string}
 */
function paintStartupLoader(c, token) {
  if (!splashLive(c, token) || !screenBucket(c).splash.loadWhat) return 'stale';
  const canvas = c?.dom?.canvas ?? null;
  const renderer = c?.renderer ?? null;
  const ctx = renderer.ctx;
  ctx.save();
  try {
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  } finally {
    ctx.restore();
  }
  renderer.present();
  return 'painted';
}

/**
 * Resolve the two original p/RMH children through the native pipeline.
 * @param {any} c
 * @param {number} token
 * @returns {Promise<any>}
 */
async function preflightStartupSplashArt(c, token) {
  const manifest = stateOf(c)?.assets?.manifest ?? null;
  const renderer = c?.renderer ?? null;
  let items = null;
  try {
    items = groupChildren(manifest, 'p/RMH').slice(4, 6)
      .map(/** @type {(image: any) => any} */ ((image) => ({ id: image.id, width: image.width, height: image.height, format: image.format })));
  } catch {
    throw new Error('startup-splash art unavailable: p/RMH[4..5]');
  }
  validateStartupSplashItems(items);
  const full = groupChildren(manifest, 'p/RMH');
  const refs = [full[4], full[5]].map((image) => ({ url: image.src, format: image.format }));
  const [ea, mobile] = await Promise.all(refs.map((item) => renderer.loadImage(item.url, item.format,
    { discardGamma: packIdOf(c) === 1 })));
  if (!splashLive(c, token)) throw new Error('startup-splash superseded');
  validateStartupSplashDecoded(ea, mobile);
  return { ea, mobile, items };
}

/**
 * Resolve title art early so the handoff never exposes partial title.
 * @param {any} c
 * @param {number} token
 * @returns {Promise<boolean>}
 */
async function preflightStartupTitleArt(c, token) {
  const manifest = stateOf(c)?.assets?.manifest ?? null;
  const renderer = c?.renderer ?? null;
  const background = singleImage(manifest, 'i/RTBP');
  const corner = singleImage(manifest, 's/RPA');
  // Pack 1 LoadFrame_Process 0x4d6d4 loads common + title art in cases 2/3
  // (loadCommon 0x5bf24, LoadFrame_loadtitleBack 0x4d4a0, TitleFrame_Initialize
  // 0x5e23c); MenuFrame_Initialize 0x521fc loads s/RMM at 0x52234 in case 4.
  const nativeStartupOnly = packIdOf(c) === 1;
  await Promise.all([
    resolveTitleArt(c, nativeStartupOnly ? { includeMainSprite: false } : undefined),
    // S20-01: LoadFrame case 3 decodes title art with native-PNG gamma ignore before splash
    renderer.loadImage(background.src, background.format, { discardGamma: nativeStartupOnly }),
    renderer.loadImage(corner.src, corner.format, { discardGamma: nativeStartupOnly }),
    ...titleImageItems(c, 's/RMT').map((item) => renderer.loadImage(item.url, item.format, { discardGamma: nativeStartupOnly })),
  ]);
  if (!splashLive(c, token)) throw new Error('startup-splash superseded');
  return true;
}

/**
 * S07-V01: loadCommon 0x5bf24 (LoadFrame_Process state 2 0x4d808) loads c/RPT_Touch on the boot tick via GM_LoadImage 0x40ecc; the first room HUD needs it before the first frame.
 * @param {any} c
 * @param {number} token
 * @returns {Promise<boolean | null>}
 */
async function preflightStartupCommon(c, token) {
  if (packIdOf(c) !== 1) return null;
  const manifest = stateOf(c)?.assets?.manifest ?? null;
  const renderer = c?.renderer ?? null;
  // S07-V01: exactly the HUD strip key/options (renderer.js:1126 loadImage(url,format)); separate from title preflight's three loadImage calls.
  const record = singleImage(manifest, 'c/RPT_Touch');
  // S19-01: loadCommon 0x5bf24 also decodes p/RMGC at boot (literal 0x5bfc8); EventMgr_drawDnArrow 0x36114 draws child 4, so preload it with the plain loadImage keys its consumers use (renderer.js:1144, resolveAcquisitionArt).
  const rmgcItems = groupChildren(manifest, 'p/RMGC').map(/** @type {(image: any) => any} */ ((image) => ({ url: image.src, format: image.format })));
  // S07-01 (round 2): p/RMI is deliberately NOT part of this Promise.all.
  // loadCommon 0x5bf24 decodes it at boot, but the port runs those loads as
  // a fire-and-forget batch (preflightStartupRmiIcons) that starts only after
  // the title art preflight resolves, so one failed icon never rejects this
  // boot preflight (its caller would raise the frame error over the title)
  // and the 66 fetches never compete with the title art for connections.
  await Promise.all([
    renderer.loadImage(record.src, record.format),
    ...rmgcItems.map(/** @type {(item: any) => any} */ ((item) => renderer.loadImage(item.url, item.format))),
  ]);
  if (gateOf(c)?.isCurrent(token) !== true) return null;
  return true;
}

/**
 * S07-01: loadCommon 0x5bf24 also decodes p/RMI at boot (MI_LoadImageAll 0x52400 with 'p/RMI' at 0x6e8b8, bl at 0x5bfe8); notebook/item-list (resolveNativeMenuAssets) and acquisition (resolveAcquisitionArt) draw those icons with plain loadImage keys, so every p/RMI child is preloaded with the same keys. Round 2: fire-and-forget, started only after the title art preflight resolves; every rejection is swallowed and the renderer evicts failures, so a failed icon is simply fetched again by its consumer and no boot error is raised.
 * @param {any} c
 * @returns {boolean | null}
 */
function preflightStartupRmiIcons(c) {
  if (packIdOf(c) !== 1) return null;
  const manifest = stateOf(c)?.assets?.manifest ?? null;
  const renderer = c?.renderer ?? null;
  if (typeof renderer === 'undefined' || !renderer || typeof renderer.loadImage !== 'function'
    || !manifest?.recordByName) return null;
  let items = null;
  try {
    items = groupChildren(manifest, 'p/RMI').map(/** @type {(image: any) => any} */ ((image) => ({ url: image.src, format: image.format })));
  } catch {
    return null;
  }
  for (const item of items) {
    try {
      renderer.loadImage(item.url, item.format).catch(() => null);
    } catch {
      /* expected: one failed icon never breaks the batch */
    }
  }
  return true;
}

/**
 * S07-V01: MenuFrame_Initialize 0x521fc decodes s/RMM (SS_LoadSprite 0x5dacc
 *  at 0x52234) synchronously from the local VFS in loader4's Process, so
 *  the first main-menu frame never waits on a fetch; preflightStartupTitleArt
 *  excludes the 31 children (includeMainSprite: false), so they are fetched
 *  as a fire-and-forget batch only after the title art resolves, with the
 *  same cache keys resolveTitleArt uses ({ discardGamma: true } for pack 1),
 *  and every rejection swallowed.
 * @param {any} c
 * @returns {boolean | null}
 */
function preflightStartupMainSprites(c) {
  if (packIdOf(c) !== 1) return null;
  const manifest = stateOf(c)?.assets?.manifest ?? null;
  const renderer = c?.renderer ?? null;
  if (typeof renderer === 'undefined' || !renderer || typeof renderer.loadImage !== 'function'
    || !manifest?.recordByName) return null;
  let items = null;
  try {
    items = groupChildren(manifest, 's/RMM').map(/** @type {(image: any) => any} */ ((image) => ({ url: image.src, format: image.format })));
  } catch {
    return null;
  }
  for (const item of items) {
    try {
      renderer.loadImage(item.url, item.format, { discardGamma: true }).catch(() => null);
    } catch {
      /* expected: one failed sprite never breaks the batch */
    }
  }
  return true;
}

/**
 * Paint one splash frame onto the live renderer. The RGB565 framebuffer
 * path stages privately, then commits atomically; the legacy Canvas2D
 * path composes a frame and presents it with a single drawImage. Both
 * re-check liveness after staging. Returns false when stale.
 * @param {any} c
 * @param {number} token
 * @param {any} renderer
 * @param {any} screenState
 * @returns {boolean}
 */
function paintSplashFrame(c, token, renderer, screenState) {
  if (renderer?.fb?.kind === 'rop1-fb565' && typeof renderer.fb.clone === 'function'
    && typeof renderer.fb.copyFrom === 'function') {
    let stageFb = null;
    try {
      stageFb = renderer.fb.clone();
      executeDrawList(stageFb, startupSplashToDrawList(screenState.splashArt.ea, screenState.splashArt.mobile));
    } catch {
      return false;
    }
    if (!splashLive(c, token) || !screenState.splashArt) return false;
    try {
      renderer.fb.copyFrom(stageFb);
    } catch {
      return false;
    }
    renderer.present?.();
    return true;
  }
  let frame = null;
  try {
    frame = composeStartupSplashFrame(docOf(c), screenState.splashArt.ea, screenState.splashArt.mobile);
  } catch {
    return false;
  }
  if (!splashLive(c, token) || !screenState.splashArt) return false;
  try {
    const ctx = renderer.ctx;
    ctx.save();
    try {
      ctx.globalAlpha = 1;
      ctx.drawImage(frame, 0, 0);
    } finally {
      try {
        ctx.restore();
      } catch {
        /* expected: present is best-effort after successful composition */
      }
    }
  } catch {
    return false;
  }
  c?.renderer?.present?.();
  return true;
}

/**
 * Commit one splash frame for the current counter: paint privately via
 * `paintSplashFrame`, then record the accepted presentation. Returns
 * 'painted' | 'stale' | 'not-ready' (art still resolving: the previous
 * complete frame stands, nothing counts).
 * @param {any} c
 * @param {number} token
 * @returns {string}
 */
function commitSplashPaint(c, token) {
  const screenState = screenBucket(c);
  const splash = screenState.splash;
  if (!splashLive(c, token) || !screenState.splashArt || splash.loadWhat) return 'not-ready';
  const counter = splash.counter;
  const renderer = c?.renderer ?? null;
  if (!paintSplashFrame(c, token, renderer, screenState)) return 'stale';
  const firstPaint = !splash.presented;
  if (splash.notePaintSuccess(counter) && firstPaint && packIdOf(c) === 1) {
    // The first accepted frame starts the cadence, not the following RAF.
    const timers = timersBucket(c);
    timers.lastSplashTick = titleTouchClock(c);
    const frameLoop = frameLoopOf(c);
    if (typeof frameLoop === 'function' && frameLoop.nativeTimer && !frameLoop.nativeTimer.busy
      && !chromeBucket(c)?.appHidden) {
      frameLoop.nativeTimer.deadline = Math.trunc(timers.lastSplashTick) + Math.max(30, frameLoop.nativeTimer.period);
      frameLoop.nativeTimer.showAdmission = false;
    }
  }
  return 'painted';
}

/**
 * One scheduled splash owner tick: advance once, paint, maybe hand off.
 * @param {any} c
 * @param {number} token
 * @returns {string}
 */
function splashOwnerTick(c, token) {
  const screenState = screenBucket(c);
  const splash = screenState.splash;
  if (!splashLive(c, token)) return 'stale';
  if (!screenState.splashArt) return 'not-ready'; // art slow: keep frame, count nothing
  if (splash.loadWhat === 2) {
    advanceGameFrameCounter(c);
    // Approved ROP1-B234 (S18-V03): advance with the counter.
    advanceFlashlightPhase(c);
    splash.loadWhat = 3;
    return paintStartupLoader(c, token);
  }
  if (splash.loadWhat === 3) {
    if (!screenState.splashTitleReady) return 'not-ready';
    splash.loadWhat = 0;
    screenState.gameFrame = 0;
    // Approved ROP1-B234 (S18-V03): reset with the counter.
    resetFlashlightPhase(c);
    return commitSplashPaint(c, token); // Finalize's first HandsOn Render is counter0.
  }
  splash.advance();
  const status = commitSplashPaint(c, token);
  if (status !== 'painted') return status;
  if (splash.shouldFinishAfterPaint(splash.counter) && screenState.splashTitleReady) {
    handoffSplashToTitle(c, token);
  }
  return status;
}

/**
 * Accepted counter-51 splash paint + resolved title preflight: install the
 * existing title owner, reset its counter, retire the splash terminally.
 * Early input is never replayed: the fresh title menu starts in its
 * initial view and waits for a NEW actual input.
 * @param {any} c
 * @param {number} token
 * @returns {boolean}
 */
function handoffSplashToTitle(c, token) {
  const screenState = screenBucket(c);
  let splash = screenState.splash;
  if (!splashLive(c, token)) return false;
  if (!splash.presented) return false;
  if (splash.counter <= SPLASH_COUNTER_LIMIT || !screenState.splashTitleReady) return false;
  if (!splash.markFinished()) return false;
  splash.retire();
  screenState.splash = null; // retired terminally; same-page title returns never replay
  screenState.splashArt = null;
  screenState.screen = 'title';
  screenState.titleFrame = 0;
  resetTitleBlinkTick(c);
  // Approved ROP1-B234 (S18-V03): reset with the counter.
  if (packIdOf(c) === 1) { screenState.gameFrame = 0; resetFlashlightPhase(c); } // HandsOnFrame_Finalize stores zero in MainFrame
  timersBucket(c).lastTick = packIdOf(c) === 1 ? titleTouchClock(c) : 0;
  c?.renderer?.invalidate?.();
  // S06-V02/S15-01/S17-01: HandsOnFrame_Finalize 0x49098 (TitleFrame_SetElementFunc 0x5dd44) shows no text; pack 1 writes no #status sentence, packs 2-6 keep it.
  if (packIdOf(c) !== 1) notifyTitle(c, '타이틀 화면입니다. 시작하면 이야기가 재생됩니다.');
  // [audit-J4] Native Title_Render 0x39a10 / TitleFrame_KeyPressed 0x5e1e8:
  // the title controller exists at state entrance (input opens at counter 10).
  // Anchor it here rather than after the banner animation, so the inert
  // window is the native 10-tick gate, not drawTitle's asset latency.
  buildTitleMenu(c);
  // HandsOnFrame_Finalize0x4909c installs/loads clip8. timerCB0x568c8
  // services CheckPlayBGM0x5cabc after that final splash Render, so the
  // first request precedes TitleFrame's own first-Render play call.
  if (packIdOf(c) === 1 && typeof c?.api?.ensureTrack === 'function') c.api.ensureTrack('bgm:8', token);
  const titleReady = () => {
    if (gateOf(c)?.isCurrent(token) !== true || screenOf(c) !== 'title') return;
    if (c?.dom?.startBtn) c.dom.startBtn.disabled = false;
    chromeBucket(c).lastPanelSig = null;
    syncChromeTitle(c);
    if (TITLE_INSPECT) c?.api?.buildInspector?.();
  };
  if (packIdOf(c) === 1) {
    // HandsOn's final Render retains its picture; Title paints next tick.
    titleReady();
  } else {
    drawTitle(c, token).then(titleReady).catch((error) => reportTitleError(c, error, token));
  }
  screenState.splash = null; // retired terminally; same-page title returns never replay
  chromeBucket(c).lastPanelSig = null;
  syncChromeTitle(c);
  splash = null;
  return true;
}

// ---------------------------------------------------------------------------
// Return-to-title owner and notebook ownership repair
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @returns {boolean}
 */
function nativeTitleReturnOwnsInput(c) {
  const title = titleBucket(c);
  const owner = title?.pendingNativeTitleReturn;
  const session = sessionOf(c);
  const nativeMenu = ownerOf(c, 'nativeMenu');
  const menuOpen = nativeMenu && typeof nativeMenu.isOpen === 'function' && nativeMenu.isOpen() === true;
  const menuEpoch = menuOpen && typeof nativeMenu.snapshot === 'function' ? nativeMenu.snapshot().epoch : null;
  return !!owner && owner.session === session && owner.request === requestOf(c)
    && gateOf(c)?.isCurrent(owner.request) === true && screenOf(c) === 'game'
    && session?.gamePack?.id === 1
    && owner.mapId === session.snapshot().mapId && owner.secondary === secondaryOf(c)
    && menuOpen && owner.menuEpoch === menuEpoch;
}

/**
 * Loader5 keeps Quit's 20fps cadence and completes in its next Process.
 * @param {any} c
 * @param {number} now
 * @param {any} [admit]
 * @param {any} [paint]
 * @returns {boolean}
 */
function processNativeTitleReturn(c, now, admit = null, paint = null) {
  const title = titleBucket(c);
  if (!title?.pendingNativeTitleReturn) return false;
  if (!nativeTitleReturnOwnsInput(c)) {
    title.pendingNativeTitleReturn = null;
    return false;
  }
  const owner = title.pendingNativeTitleReturn;
  const timers = timersBucket(c);
  const session = sessionBucket(c);
  const screenState = screenBucket(c);
  timers.lastPlaytimeTick = packIdOf(c) === 1 ? Math.trunc(titleTouchClock(c)) : now;
  if (session.halt || session.paused || paintOwnerOf(c)?.busy?.()
    || (admit ? !admit(owner.anchor, TITLE_MENU_CADENCE_MS) : now - owner.anchor < TITLE_MENU_CADENCE_MS)) return true;
  timers.lastTick = titleNextTickAnchor(owner.anchor, now, TITLE_MENU_CADENCE_MS);
  screenState.gameFrame = screenState.gameFrame > 1000 ? 0 : screenState.gameFrame + 1;
  // Approved ROP1-B234 (S18-V03): advance with the counter.
  advanceFlashlightPhase(c);
  title.pendingNativeTitleReturn = null;
  c?.api?.backToTitle?.({ mainMenu: true, scheduledLoader: true });
  const awaitFrameLoad = titleApi(c, 'awaitNativeFrameLoad');
  const frameLoadOwnerOf = titleApi(c, 'nativeTitleFrameLoadOwner');
  const titleLoad = awaitFrameLoad ? awaitFrameLoad(frameLoadOwnerOf ? frameLoadOwnerOf() : null, requestOf(c)) : null;
  const paintTitle = () => paintTitleMenuOverlay(c, requestOf(c));
  const rendering = (titleLoad ? titleLoad.then(paintTitle) : paintTitle())
    .catch(/** @type {(error: any) => any} */ ((error) => reportTitleError(c, error, requestOf(c))));
  paint?.(rendering);
  return true;
}

/**
 * Revalidate modal keyboard ownership after real menu frames run: if the
 * acquisition queue owns input but focus escaped to an underlying control,
 * return it to the current OK. Never acknowledges, never touches VM state.
 * @param {any} c
 * @returns {void}
 */
function revalidateMenuOwnership(c) {
  try {
    const nativeMenu = ownerOf(c, 'nativeMenu');
    if (!nativeMenu || typeof nativeMenu.isOpen !== 'function' || !nativeMenu.isOpen()) return;
    if ((menuBucket(c)?.menuAcquireQueue?.length ?? 0) === 0) return;
    const ensureAcquireLayer = titleApi(c, 'ensureAcquireLayer');
    const layer = ensureAcquireLayer ? ensureAcquireLayer() : (c?.ports?.acquireLayer ?? c?.runtime?.acquireLayer ?? null);
    if (!layer || layer.hidden || layer.inert) return;
    const doc = docOf(c);
    if (!doc) return;
    const active = doc.activeElement;
    if (active && layer.contains(active)) return;
    const ok = layer.querySelector('button[data-menu-action="acquire-ok"]');
    if (ok && typeof ok.focus === 'function') ok.focus();
  } catch {
    /* expected: ownership repair is best-effort */
  }
}

// ---------------------------------------------------------------------------
// ROP1-B132 minimap playtime seam (title/timers lane owns the clock)
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @returns {boolean}
 */
function noteMinimapPlaytimePause(c) {
  if (!patchOn(c, 'ROP1-B132')) return false;
  if (sessionOf(c)?.gamePack?.id !== 1) return false;
  const timers = timersBucket(c);
  if (!timers) return false;
  // Approved ROP1-B132 (S18-01, round 14): the APK omitted GameFrame_PlaytimePause on '*'; the port pauses playtime while the minimap is open so minimap dwell is excluded.
  const wall = Math.trunc(titleTouchClock(c));
  if (!timers.retainedNativePlaytimePaused && typeof timers.lastPlaytimeTick === 'number' && timers.lastPlaytimeTick) {
    timers.playtimeMs += Math.max(0, wall - timers.lastPlaytimeTick);
  }
  timers.lastPlaytimeTick = wall;
  timers.retainedNativePlaytimePaused = true;
  firePatch(c, 'ROP1-B132', 'title-front:minimap-playtime-pause', { wall }, true);
  return true;
}

/**
 * @param {any} c
 * @param {any} [detail]
 * @returns {boolean}
 */
function noteMinimapPlaytimeResume(c, detail = {}) {
  if (!patchOn(c, 'ROP1-B132')) return false;
  const { cursorDispatched = false, cursorPaintDispatched = false, roomIdleNow = false } = detail ?? {};
  if (!cursorDispatched || (cursorPaintDispatched !== true && roomIdleNow)) return false;
  if (sessionOf(c)?.gamePack?.id !== 1) return false;
  const timers = timersBucket(c);
  if (!timers || timers.retainedNativePlaytimePaused !== true) return false;
  // S21-01: the dispatched OK replaced the minimap with EventMgr; end the
  // B132 pause here instead of leaving it until the room is idle later.
  const wall = Math.trunc(titleTouchClock(c));
  timers.retainedNativePlaytimeAnchor = wall;
  timers.retainedNativePlaytimePaused = false;
  timers.lastPlaytimeTick = wall;
  firePatch(c, 'ROP1-B132', 'title-front:minimap-playtime-resume', { wall }, true);
  return true;
}

// ---------------------------------------------------------------------------
// Installer
// ---------------------------------------------------------------------------

/**
 * Install the Pack-1 title-front lane on `c`. Registers the stateful host
 * seams plus the pure helpers other lanes call through `c.api` (policy-bound
 * so an explicit `c.state.policy.value` is honored).
 * @param {any} c
 * @param {any} [options]
 * @returns {any}
 */
export function installRop1TitleFrontLane(c, options = {}) {
  if (!c || typeof c !== 'object') return c;
  const opts = options && typeof options === 'object' ? options : {};
  if (!c.state) c.state = createRop1HostState({ patchPolicy: opts.policy ?? null });
  if (!c.state.policy) c.state.policy = { value: opts.policy ?? null };
  if (opts.policy && !c.state.policy.value) c.state.policy.value = opts.policy;
  if (Number.isInteger(opts.packId) && c.state.session && !Number.isInteger(c.state.session.gamePackId)) {
    c.state.session.gamePackId = opts.packId;
  }
  registerRop1LaneApi(c, /** @type {any} */ ({
    formatPlaytime,
    chooseTitleCheckpoint: /** @type {(storage: any, checkpointOptions: any) => any} */ ((storage, checkpointOptions = {}) => (
      chooseTitleCheckpoint(storage, {
        ...checkpointOptions,
        packId: checkpointOptions.packId ?? packIdOf(c),
        policyHost: c,
      })
    )),
    deleteNoticeHostKeyAction,
    deleteNoticeBodyKeyRoute,
    titleEndingsSource: () => titleEndingsSource(c),
    titleCatalogReader: () => titleCatalogReader(c),
    buildTitleMenuPlan: /** @type {(state: any) => any} */ ((state) => buildTitleMenuPlan(c, state)),
    resolveTitleArt: /** @type {(optionsBag: any) => any} */ ((optionsBag) => resolveTitleArt(c, optionsBag)),
    paintTitleMenuOverlay: /** @type {(token: any) => any} */ ((token) => paintTitleMenuOverlay(c, token)),
    requestTitlePaint: /** @type {(token: any) => any} */ ((token) => requestTitlePaint(c, token)),
    nativeTitleDismissOwnsInput: () => nativeTitleDismissOwnsInput(c),
    reserveNativeTitleDismiss: () => reserveNativeTitleDismiss(c),
    processNativeTitleDismiss: () => processNativeTitleDismiss(c),
    nativeTitleContinueOwnsInput: () => nativeTitleContinueOwnsInput(c),
    reserveNativeTitleContinue: /** @type {(slot: any) => any} */ ((slot) => reserveNativeTitleContinue(c, slot)),
    processNativeTitleContinue: /** @type {(now: any, admit: any, paint: any) => any} */ ((now, admit = null, paint = null) => (
      processNativeTitleContinue(c, now, admit, paint)
    )),
    ensureTitleLayer: () => ensureTitleLayer(c),
    titleSignature: () => titleSignature(c),
    syncTitleLayer: () => syncTitleLayer(c),
    refreshTitleMount: () => refreshTitleMount(c),
    buildTitleMenu: () => buildTitleMenu(c),
    closeTitleMenuSilent: () => closeTitleMenuSilent(c),
    dispatchTitleKey: /** @type {(key: any) => any} */ ((key) => dispatchTitleKey(c, key)),
    dispatchTitleTouch: /** @type {(x: any, y: any) => any} */ ((x, y) => dispatchTitleTouch(c, x, y)),
    handleTitleIntent: /** @type {(intent: any) => any} */ ((intent) => handleTitleIntent(c, intent)),
    titleFreshFlow: /** @type {(intent: any, flowOptions: any) => any} */ ((intent, flowOptions) => titleFreshFlow(c, intent, flowOptions)),
    commitPendingFreshCommit: () => commitPendingFreshCommit(c),
    titleContinueFlow: () => titleContinueFlow(c),
    titleNewCycleFlow: () => titleNewCycleFlow(c),
    titleOps: /** @type {(frame: any, blinkTick: any) => any} */ ((frame, blinkTick = null) => titleOps(c, frame, blinkTick)),
    drawTitle: /** @type {(token: any) => any} */ ((token) => drawTitle(c, token)),
    enterStartupSplash: /** @type {(token: any) => any} */ ((token) => enterStartupSplash(c, token)),
    splashLive: /** @type {(token: any) => any} */ ((token) => splashLive(c, token)),
    paintStartupLoader: /** @type {(token: any) => any} */ ((token) => paintStartupLoader(c, token)),
    preflightStartupSplashArt: /** @type {(token: any) => any} */ ((token) => preflightStartupSplashArt(c, token)),
    preflightStartupTitleArt: /** @type {(token: any) => any} */ ((token) => preflightStartupTitleArt(c, token)),
    preflightStartupCommon: /** @type {(token: any) => any} */ ((token) => preflightStartupCommon(c, token)),
    preflightStartupRmiIcons: () => preflightStartupRmiIcons(c),
    preflightStartupMainSprites: () => preflightStartupMainSprites(c),
    commitSplashPaint: /** @type {(token: any) => any} */ ((token) => commitSplashPaint(c, token)),
    splashOwnerTick: /** @type {(token: any) => any} */ ((token) => splashOwnerTick(c, token)),
    handoffSplashToTitle: /** @type {(token: any) => any} */ ((token) => handoffSplashToTitle(c, token)),
    nativeTitleReturnOwnsInput: () => nativeTitleReturnOwnsInput(c),
    processNativeTitleReturn: /** @type {(now: any, admit: any, paint: any) => any} */ ((now, admit = null, paint = null) => (
      processNativeTitleReturn(c, now, admit, paint)
    )),
    revalidateMenuOwnership: () => revalidateMenuOwnership(c),
    noteMinimapPlaytimePause: () => noteMinimapPlaytimePause(c),
    noteMinimapPlaytimeResume: /** @type {(detail: any) => any} */ ((detail) => noteMinimapPlaytimeResume(c, detail)),
  }));
  return c;
}
