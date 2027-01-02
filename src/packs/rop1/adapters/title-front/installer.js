// @ts-check
/**
 * Pack-1 title-front lane installer: binds every title-front seam onto the host context API.
 */

import {
  createRop1HostState,
  registerRop1LaneApi,
} from '../state.js';
import {
  packIdOf,
  ensureTitleLayer,
  titleSignature,
  refreshTitleMount,
} from './shared.js';
import {
  formatPlaytime,
  chooseTitleCheckpoint,
  deleteNoticeHostKeyAction,
  deleteNoticeBodyKeyRoute,
} from './checkpoint.js';
import {
  titleEndingsSource,
  titleCatalogReader,
  buildTitleMenuPlan,
  resolveTitleArt,
} from './art-plans.js';
import {
  syncTitleLayer,
  buildTitleMenu,
  closeTitleMenuSilent,
} from './lifecycle.js';
import {
  paintTitleMenuOverlay,
  requestTitlePaint,
} from './paint.js';
import {
  nativeTitleDismissOwnsInput,
  reserveNativeTitleDismiss,
  processNativeTitleDismiss,
  nativeTitleContinueOwnsInput,
  reserveNativeTitleContinue,
  processNativeTitleContinue,
} from './loader.js';
import {
  dispatchTitleKey,
  dispatchTitleTouch,
  handleTitleIntent,
  titleFreshFlow,
  commitPendingFreshCommit,
  titleContinueFlow,
  titleNewCycleFlow,
} from './dispatch-transactions.js';
import {
  titleOps,
  drawTitle,
} from './frame-ops.js';
import {
  enterStartupSplash,
  splashLive,
  paintStartupLoader,
  preflightStartupSplashArt,
  preflightStartupTitleArt,
  preflightStartupCommon,
  preflightStartupRmiIcons,
  preflightStartupMainSprites,
  commitSplashPaint,
  splashOwnerTick,
  handoffSplashToTitle,
  nativeTitleReturnOwnsInput,
  processNativeTitleReturn,
  revalidateMenuOwnership,
  noteMinimapPlaytimePause,
  noteMinimapPlaytimeResume,
} from './splash-return.js';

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
