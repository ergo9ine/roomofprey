// @ts-check
/**
 * Pack-1 title menu lifecycle: mount hooks, layer sync, cached checkpoint preview, build and silent close.
 */

import {
  createNativeTitleMenu,
  mountNativeTitleMenu,
} from '../../presentation/ui/native-title-menu.js';
import {
  stateOf,
  titleBucket,
  screenBucket,
  chromeBucket,
  terminalBucket,
  packIdOf,
  patchOn,
  firePatch,
  requestOf,
  screenOf,
  docOf,
  notifyTitle,
  syncChromeTitle,
  safeCurrentProfileForTitle,
  eventLogicalPointTitle,
  unlockAudioTitle,
  titleConsoleError,
  ensureTitleLayer,
  titleSignature,
  isNogameNotebookOpen,
  titleWiring,
} from './shared.js';
import { chooseTitleCheckpoint } from './checkpoint.js';
import { titleCatalogReader } from './art-plans.js';
import {
  nativeTitleDismissOwnsInput,
  nativeTitleContinueOwnsInput,
} from './loader.js';
import { handleTitleIntent } from './dispatch-transactions.js';
import { requestTitlePaint } from './paint.js';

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
export function syncTitleLayer(c) {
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
export function buildTitleMenu(c) {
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
export function closeTitleMenuSilent(c) {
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

titleWiring.buildTitleMenu = buildTitleMenu;
titleWiring.closeTitleMenuSilent = closeTitleMenuSilent;
