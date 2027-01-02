// @ts-check
/**
 * Pack-2 host state and top-level helpers.
 *
 * This module owns the explicit host state containers shared by the extracted
 * Wave-3 host modules (`createRop2HostState`) plus the pure host helpers that
 * used to sit at the top of `src/packs/rop2/index.js` (lines 109-226). It
 * imports only pack-2 core/ui modules plus the shared platform adapters, so the
 * host layer stays above them in the architecture graph.
 */

import { BoundedAssetCache, PACK_MEMORY_BUDGETS } from '../../../platform/adapters/resource-scope.js';
import { createGestureGate } from '../../../ui/gesture-gate.js';
import { insertCollectionItem, setCollSwitch } from '../application/collection.js';
import {
  fireRoP2Patch,
  getActiveRoP2PatchPolicy,
  isRoP2PatchEnabled,
  resolveRoP2Policy,
  setActiveRoP2PatchPolicy,
} from '../domain/patches/index.js';
import { createRoP2KeyLatch } from '../presentation/ui/key-latch.js';

// v6 lambda188 @0x3cea8: readiness/pause is checked at guest delivery.
// Kept as a named declaration for Pack 2 host AST harnesses & audit tools.
/**
 * @param {boolean} [hidden]
 * @param {boolean} [ready]
 * @returns {boolean}
 */
export function hostKeyDeliveryAllowed(hidden = false, ready = true) {
  return ready && !hidden && (typeof document === 'undefined' || document.hidden !== true);
}

// v6 key rule on focus loss (packs 2-4): no dex word synthesizes a key event
// when the window loses focus (mid 244 @0x3dacc returns silently), and
// lambda188 drops key UPs while a pause is requested.
/**
 * @returns {boolean}
 */
export function shouldSkipKeyReleaseOnBlur() {
  try {
    return typeof document !== 'undefined';
  } catch {
    /* expected: reading document can throw in a detached realm */
    return false;
  }
}

/**
 * Read the host's wall clock (preferring an injected `c.nowMs` test clock).
 * @param {any} c
 * @returns {number}
 */
export function readRop2WallMs(c) {
  return typeof c?.nowMs === 'function' ? c.nowMs() : Date.now();
}

export const ROP2_SCENE_RETRY_NOTICE = '불러오기 실패 재시도 중';

/** True only for renderer image-load failures (never logic/VM errors). @param {any} error @returns {boolean} */
export function isRop2RendererImageError(error) {
  const msg = typeof error === 'string' ? error : error?.message;
  return typeof msg === 'string' && (msg.startsWith('renderer: cannot load ')
    || msg.startsWith('renderer: cannot fetch ')
    || msg.startsWith('renderer: image load timed out ')
    || msg.startsWith('renderer: image load aborted:'));
}

/** @param {any} c @param {any} [snap] */
export function readRop2SceneRetryScope(c, snap = null) {
  const session = c?.rop2?.session ?? null;
  const sceneId = Number.isInteger(snap?.mapId) ? snap.mapId
    : (Number.isInteger(session?.mapId) ? session.mapId : null);
  const loaderGen = Number.isInteger(session?.loaderGeneration) ? session.loaderGeneration : null;
  const gameStarted = Boolean(c?.state?.session?.gameStarted);
  return { session, sceneId, loaderGen, gameStarted };
}

/** Clear retry bookkeeping and this lane's own matching host error. @param {any} c @returns {boolean} */
export function clearRop2ScenePaintRetry(c) {
  const frame = c?.state?.frame;
  const retry = frame?.scenePaintRetry ?? null;
  if (!retry) return false;
  const dataset = c?.canvas?.dataset;
  if (retry.ownHostError && dataset?.rop2HostError === retry.ownHostError) delete dataset.rop2HostError;
  if (dataset) delete dataset.rop2ScenePaintRetry;
  frame.scenePaintRetry = null;
  return true;
}

/** Drop stale retry on scene/reload/session change or menu return. @param {any} c @param {any} [snap] @returns {any} */
export function syncRop2ScenePaintRetry(c, snap = null) {
  const retry = c?.state?.frame?.scenePaintRetry ?? null;
  if (!retry) return null;
  const scope = readRop2SceneRetryScope(c, snap);
  const mismatch = (retry.sessionRef && scope.session && retry.sessionRef !== scope.session)
    || (retry.gameStarted && !scope.gameStarted)
    || (scope.sceneId !== null && retry.sceneId !== null && scope.sceneId !== retry.sceneId)
    || (scope.loaderGen !== null && retry.loaderGen !== null && scope.loaderGen !== retry.loaderGen);
  if (mismatch) {
    clearRop2ScenePaintRetry(c);
    return null;
  }
  return retry;
}

/** Record one image-load failure; next retry in 1s, then 2s cap. @param {any} c @param {any} snap @param {any} error @returns {any} */
export function recordRop2ScenePaintFailure(c, snap, error) {
  const frame = c?.state?.frame;
  if (!frame) return null;
  const rawNow = readRop2WallMs(c);
  const now = Number.isFinite(rawNow) ? rawNow : 0;
  const prev = syncRop2ScenePaintRetry(c, snap);
  const scope = readRop2SceneRetryScope(c, snap);
  const failures = (prev?.failures ?? 0) + 1;
  const delayMs = failures <= 1 ? 1000 : 2000;
  const msg = String(error?.message ?? error);
  const dataset = c?.canvas?.dataset ?? null;
  const existingErr = dataset?.rop2HostError;
  const ownHostError = (!existingErr || existingErr === prev?.ownHostError) ? msg : (prev?.ownHostError ?? null);
  if (dataset) {
    if (ownHostError === msg) dataset.rop2HostError = msg;
    dataset.rop2ScenePaintRetry = String(failures);
  }
  frame.scenePaintRetry = {
    sessionRef: scope.session, sceneId: scope.sceneId, loaderGen: scope.loaderGen,
    gameStarted: scope.gameStarted, failures, delayMs,
    lastSampleAt: now, nextRetryAt: now + delayMs, ownHostError,
  };
  return frame.scenePaintRetry;
}

/** Backoff gate (clock-rollback safe). @param {any} c @param {any} [snap] @returns {{wait: boolean, retry: any}} */
export function readRop2ScenePaintRetryGate(c, snap = null) {
  const retry = syncRop2ScenePaintRetry(c, snap);
  if (!retry) return { wait: false, retry: null };
  const rawNow = readRop2WallMs(c);
  const now = Number.isFinite(rawNow) ? rawNow : 0;
  if (now < retry.lastSampleAt) {
    // Clock rollback: preserve the remaining wait, capped at one delay.
    retry.nextRetryAt = now + Math.max(0, Math.min(retry.delayMs, retry.nextRetryAt - retry.lastSampleAt));
  }
  retry.lastSampleAt = now;
  return { wait: now < retry.nextRetryAt, retry };
}

/**
 * @param {any} host
 * @returns {void}
 */
export function disposePreviousRop2Session(host) {
  if (typeof host._rop2Dispose !== 'function') return;
  try { host._rop2Dispose(); } catch { /* expected: previous session teardown */ }
}

/**
 * Seed the load-time mutable fields the RoP2 boot facade carries beside the VM
 * session (`rop2.menuLoading`, clock anchors, minigame mount bookkeeping).
 * @param {any} rop2
 * @returns {void}
 */
export function initRop2RuntimeFields(rop2) {
  Object.assign(rop2, {
    menuLoading: null,
    menuLoadSeq: 0,
    playtimePaused: false,
    gameplayResumeAt: 0,
    resumeShowArmed: false,
    lastClockSampleAt: 0,
    lastSliceMs: 0,
    eventRetiredToIdleThisSlice: false,
    idleFirstRenderPending: false,
    miniMounting: false,
    miniMountInFlight: null,
    miniLoadInputs: null,
    collSaveBusy: false,
    frameSampleAt: 0,
    selectClockSampleAt: 0,
    chapterClockSampleAt: 0,
    collSavePopup: null,
    miniMountHideAt: null,
    appHidden: false,
  });
}

/**
 * Bind the session's patch policy as the process-wide active policy and return
 * an idempotent restore closure (null when no binding was needed).
 * @param {any} policy
 * @returns {(() => void) | null}
 */
export function bindRop2SessionActivePolicy(policy) {
  const prev = getActiveRoP2PatchPolicy();
  const resolved = resolveRoP2Policy(policy);
  if (prev === resolved) return null;
  setActiveRoP2PatchPolicy(resolved);
  let restored = false;
  return () => {
    if (restored) return;
    restored = true;
    if (getActiveRoP2PatchPolicy() === resolved) setActiveRoP2PatchPolicy(prev);
  };
}

/**
 * TimerPause / drawTimer sample the signed wall clock and can bank a negative
 * delta after a backward correction. ROP2-B24 clamps it to zero at the site.
 * @param {number} rawMs
 * @param {any} policy
 * @param {string} site
 * @param {any} [detail]
 * @returns {number}
 */
export function clampRop2NegativeWallDelta(rawMs, policy, site, detail = null) {
  const floored = Math.floor(rawMs);
  if (floored < 0 && fireRoP2Patch(policy, 'ROP2-B24', site, { rawDeltaMs: floored, ...(detail ?? {}) })) {
    return 0;
  }
  return floored;
}

/**
 * Title confirm arm: `confirm:newGame:delete` removes the run record; every
 * other approved confirm reloads the stored run. Natively the restart save
 * (0x75374 -> GameData_LoadGame(0), whose own 0x42698 save) is the ONE
 * autosave here, stamped at the zeroed map. Under ROP2-B19 that save is
 * deferred to this helper (loader with `deferLoaderAutosave`, then one
 * stamped `saveRun`) so a denied write refuses instead of false success.
 * Strict-original keeps the native loader-owned single save.
 * @param {any} target
 * @param {any} saves
 * @param {any} policy
 * @returns {boolean}
 */
export function activateRop2TitleConfirm(target, saves, policy) {
  // P2-10: a refused LoadForMainMenu read (patched tagged refusal) refuses
  // the confirm before any removal/load/save — proceeding on a second read
  // would act on RAM lanes the stored record never installed. Boolean
  // results (absent/corrupt/installed, and synthetic seams returning
  // undefined) keep the existing paths below.
  const menuLoad = saves.loadForMainMenu();
  if (menuLoad && typeof menuLoad === 'object' && menuLoad.ok === false) return false;
  if (target === 'confirm:newGame:delete') {
    return saves.removeRunRecord({ policy }) === true;
  }
  const ownAutosave = !!policy && isRoP2PatchEnabled(policy, 'ROP2-B19') && typeof saves.saveRun === 'function';
  const loaded = saves.loadRun({ full: false, handoff: false, policy, deferLoaderAutosave: ownAutosave });
  if (!loaded) return false;
  if (ownAutosave) {
    // The loader stamps (`LOADER_AUTOSAVE_STAMPS` in ui/host/saves.js):
    // initForRestart already zeroed `_curMapNum`/`_iMapTitleIdx`/
    // `_iMiniMapIdx` in native RAM; the port's projection still reads the
    // archived session map, so the stamps are applied explicitly here.
    return saves.saveRun({ mapId: 0, mapTitleIdx: 0, miniMapIdx: 0 }, { policy }) !== false;
  }
  return true;
}

/** @param {any} value @param {number} type @returns {boolean} */
function isRop2TitleItemSlot(value, type) {
  return Number.isInteger(value) && (value & 0xff) === type;
}

/** @param {any} g @param {number} type @returns {boolean} */
function hasRop2TitleItem(g, type) {
  const itemSlots = g.itemSlots;
  return Array.isArray(itemSlots) && itemSlots.some((v) => isRop2TitleItemSlot(v, type));
}

/** Prefer the tentative slot; otherwise take the last matching slot. @param {any[]} itemSlots @param {number} type @param {number} preferredIndex @returns {number} */
function findRop2TitleItemSlot(itemSlots, type, preferredIndex) {
  if (isRop2TitleItemSlot(itemSlots[preferredIndex], type)) return preferredIndex;
  for (let i = itemSlots.length - 1; i >= 0; i -= 1) {
    if (isRop2TitleItemSlot(itemSlots[i], type)) return i;
  }
  return -1;
}

/** Remove only this purchase's tentative item/bit, preserving the rest in place. @param {any} g @param {number} type @param {number} item @param {number} insertedIndex @param {number} prevBit @returns {void} */
function rollbackRop2TitlePurchase(g, type, item, insertedIndex, prevBit) {
  if (insertedIndex >= 0 && Array.isArray(g.itemSlots)) {
    const itemSlots = g.itemSlots;
    const at = findRop2TitleItemSlot(itemSlots, type, insertedIndex);
    if (at >= 0) itemSlots.splice(at, 1);
  }
  if (prevBit === 0) g.collSwitch = setCollSwitch(g.collSwitch ?? 0, item, 0);
}

/** @param {any} saves @param {any} policy @returns {any} */
function trySaveRop2TitleItemRecord(saves, policy) {
  try {
    return saves.saveItemRecord({ policy });
  } catch {
    /* expected: a throwing save adapter refuses the write */
    return false;
  }
}

/** @param {any} savedResult @returns {string} */
function readRop2TitleSaveFailureReason(savedResult) {
  return savedResult && typeof savedResult === 'object' && typeof savedResult.reason === 'string' && savedResult.reason
    ? savedResult.reason
    : 'save-failed';
}

// MTX_Result_CB @0x696f8 result 0 -> NetMenu_buySuc @0x6ab28: insert the bought
// key (130/131), set its _switchColl bit (0/1) and run GameData_SaveItemData
// @0x40cfc (the "ia" record only, never "at"). Under ROP2-B19 a failed or
// throwing save rolls back ONLY this purchase's tentative item/bit (in
// place, so the bag array identity and every other item/bit survive) and
// reports reason 'save-failed' (or the adapter's own 'storage-read-failed'
// for a P2-10 refused read) — the refused key must not linger in memory
// for the next successful save to persist. Strict-original keeps the
// native mutation and the plain boolean result byte-for-byte.
/**
 * @param {any} g
 * @param {any} saves
 * @param {number} item
 * @param {any} policy
 * @returns {any}
 */
export function purchaseRop2TitleItem(g, saves, item, policy) {
  if (!g || (item !== 0 && item !== 1)) return false;
  const type = item === 0 ? 130 : 131;
  const have = hasRop2TitleItem(g, type);
  const prevBit = ((Number.isInteger(g.collSwitch) ? g.collSwitch : 0) >>> item) & 1;
  const inserted = !have ? insertCollectionItem(g, type) : true;
  const insertedIndex = !have && inserted && Array.isArray(g.itemSlots) ? g.itemSlots.length - 1 : -1;
  if (!have && !inserted && fireRoP2Patch(policy, 'ROP2-B19', 'GameData_SaveItemData:cash-bag-full', { item, type })) {
    return { ok: false, reason: 'bag-full' };
  }
  g.collSwitch = setCollSwitch(g.collSwitch ?? 0, item, 1);
  const savedResult = trySaveRop2TitleItemRecord(saves, policy);
  if (savedResult === true) return true;
  // P2-10: a storage-read refusal carries its own reason ('storage-read-failed'
  // from saves.js) so the shop can tell it apart from the write-refusal
  // 'save-failed' and from capacity 'bag-full'; boolean/false/throwing seams
  // keep the existing 'save-failed' reason.
  const reason = readRop2TitleSaveFailureReason(savedResult);
  if (fireRoP2Patch(policy, 'ROP2-B19', 'GameData_SaveItemData:cash-save-failure', { item, type, reason })) {
    rollbackRop2TitlePurchase(g, type, item, insertedIndex, prevBit);
    return { ok: false, reason };
  }
  return false;
}

/**
 * Release the menu BGM/SFX cue once per session (the adapter's three hooks are
 * optional, so each is guarded independently).
 * @param {any} rop2Host
 * @param {any} canvas
 * @param {{ released: boolean } | null} [state]
 * @returns {void}
 */
export function releaseRop2MenuSndCue(rop2Host, canvas, state = null) {
  if (state?.released) return;
  if (state) state.released = true;
  try { rop2Host?.audio?.releaseMenuSnd?.(); } catch { /* expected: optional adapter method */ }
  try { rop2Host?.audio?.stopSfx?.(); } catch { /* expected: optional adapter method */ }
  try { rop2Host?.audio?.handle?.({ type: 'cue', cue: 'releaseMenuSnd' }); } catch { /* expected: strict reducer rejects unknown cues */ }
  if (canvas?.dataset) canvas.dataset.rop2MenuSndReleased = '1';
}

const ROP2_HUB_KW_IMAGE_BUDGET = Math.floor(PACK_MEMORY_BUDGETS[2] / 4);
const ROP2_SPRITE_DEF_BUDGET = 4 * 1024 * 1024;

// The guest's shared input latch (_iKeyCode + press time + pending touch,
// src/packs/rop2/presentation/ui/key-latch.js): GameFrame and MiniGame press/release/KeyProc
// all own the SAME globals, so one host object serves both frames.
// GameFrame_extern_init @0x42938 runs once per process and stores 0 into
// _iKeyCode (@0x429cc) — not the -9999 empty sentinel; the first
// GameFrame_KeyProc spends it. S05-08.
//
// ORIGINAL-BUG P2-S07-R3-V01 support: the ONE global HF pen word
// (HF_SetColor @0x52c50 stores it; HF_Initialize @0x53074..0x53078 seeds
// 0xffffff). S7-owners that render text update it with the pen their last
// painted text used, so the next owner inherits the real native pen.

/**
 * Create the explicit Pack-2 host state containers shared by the extracted
 * host modules. All mutable game/menu/minigame/frame/input/dialogue/save
 * fields have one named owner here instead of loose closure lets.
 *
 * Accepts either an options bag `{ patchPolicy, BoundedAssetCache }` or a bare
 * patch-policy object (the original `createRop2HostState(patchPolicy)` shape).
 * @param {any} [options]
 * @returns {any}
 */
export function createRop2HostState(options = {}) {
  const opts = options && Object.prototype.hasOwnProperty.call(options, 'patchPolicy')
    ? options
    : { patchPolicy: options };
  const patchPolicy = opts.patchPolicy ?? null;
  const AssetCache = typeof opts.BoundedAssetCache === 'function' ? opts.BoundedAssetCache : BoundedAssetCache;
  return {
    art: {
      hostArt: null,
      hostArtPromise: null,
      hubKwImages: new AssetCache({ byteBudget: ROP2_HUB_KW_IMAGE_BUDGET, maxEntries: 64, autoReleaseDrawable: false }),
      timerArt: null,
      timerArtPromise: null,
      menuArt: null,
      menuArtPromise: null,
      spriteDefCache: new AssetCache({ byteBudget: ROP2_SPRITE_DEF_BUDGET, maxEntries: 256, autoReleaseDrawable: false }),
    },
    session: {
      gameStarted: false,
      startInFlight: false,
      host: null,
      collectionHub: null,
      sessionObj: null,
      hostCtx: null,
      fx: { seen: 0, lastMap: undefined },
      hfPen: { color: '#ffffff' },
      runFxSeen: 0,
      display: null,
    },
    world: {
      nav: null,
      cameraPainted: null,
      okLatch: null,
      ani: null,
      pendingDispatch: null,
      okPending: null,
      okSeq: 0,
      okDue: false,
      renderOwnedEventPending: false,
      navPublished: null,
      firstDrawPending: true,
      eventReturnFrame: false,
    },
    mini: {
      active: null,
      mounting: false,
      hiddenAt: null,
    },
    qm: {
      active: null,
      draws: [],
    },
    menu: {
      active: null,
      optOverlay: null,
      optLeaf: null,
      keyConsumed: false,
      tapQueue: [],
      tapDraining: false,
      openLast: false,
      closedRepaintPending: false,
      touchBusy: false,
      saveRunner: null,
      lastResolvedCell: null,
      menuSndState: { released: false },
    },
    frame: {
      lastSample: 0,
      due: 0,
      busy: false,
      menuAnimPending: false,
      appHidden: false,
      pumpRaf: 0,
      resumeInputHeld: false,
      resumeFrameActive: false,
      resumeShowPending: false,
      resumeAudioPending: false,
      visibilityGen: 0,
      eventHiddenAt: null,
      prevWait: null,
      routeBusy: false,
      repaintChain: Promise.resolve(),
      menuTailPending: Promise.resolve(),
      scenePaintInFlight: false,
      scenePaintRetry: null,
      sessionTickedThisSlice: false,
      eventMgrRenderPending: false,
      deferredRetireIdleSnap: null,
    },
    input: {
      keyLatch: createRoP2KeyLatch({ processStart: true, policy: patchPolicy }),
      gesture: createGestureGate(),
      hostBoundary: null,
      softkeyStarted: false,
      softkeyTapBusy: false,
      deferredInputs: [],
      inDeferredReplay: false,
      deferredRedeferred: false,
    },
    dialogue: {
      key: null,
      pageIndex: 0,
      pageCount: 0,
      hasMore: false,
    },
    save: {
      worldSaveStep: 0,
      worldSavePopupFrame: false,
      collSaveStep: 0,
      collSaveJustSaved: false,
    },
    inspect: {
      routeSeq: 0,
    },
  };
}
