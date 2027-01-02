// @ts-check
/**
 * Pack-1 ranking overlay: rank reader/controller, intent routing, backdrop repaint, painting, and key routing.
 */

import {
  createNativeNetworkMenu,
  keyForEvent as rankingKeyForEvent,
  mountNativeNetworkMenu,
} from '../../presentation/ui/native-network-menu.js';
import { networkMenuPlan } from '../../presentation/render/native-network-menu.js';
import { getNetworkText } from '../../../../resources/native-network-text.js';
import { getRtcm } from '../../../../resources/native-menu-text.js';
import { createTerminalReceipt } from '../../presentation/ui/native-terminal-controller.js';
import { loadRank } from '../../../../storage/profile.js';
import {
  rop1FirePatch,
  rop1PatchEnabled,
  rop1PolicyOf,
} from '../state.js';
import {
  docOf,
  lanePackId,
  laneGateCurrent,
  laneNotify,
  laneNow,
  laneSyncChrome,
  laneClearPanelSig,
  laneAudioOwner,
} from './shared-host.js';
import {
  ensureRankingLayer,
  closeExitOverlay,
  pushTerminalReceipt,
} from './terminal-state.js';
import {
  paintTitleMenuSurface,
  prepareAndPaintNetworkSurface,
} from './terminal-paint.js';

/* ===== Ranking overlay ===== */

/**
 * Read local ranks once and expose the patched fastest/recent pair.
 * @param {any} h
 */
function createRankingRankReader(h) {
  /** @type {any} */
  let recentClearTime = null;
  const pack1 = lanePackId(h) === 1;
  const readLocalRank = () => {
    let rank = null;
    try {
      rank = loadRank(pack1 ? () => localStorage : localStorage, {
        retainNativeRank: pack1,
        reload: pack1 && h.c.state.terminal.nativeRankReadPending,
        nativeRankOwner: globalThis,
      });
    } catch (error) {
      if (!pack1) throw error;
      laneNotify(h, `순위 기록을 읽을 수 없습니다: ${/** @type {any} */ (error).message}`);
    }
    // Approved ROP1-B53 (S15-14): The APK labels the latest clear as best; the port shows the fastest valid clear and a separate recent record.
    if (pack1) {
      if (!rop1PatchEnabled(h.c, 'ROP1-B53')) {
        return rank?.isRankFileExist && rank?.records?.[0] !== -1 ? rank.records[0] : null;
      }
      const records = rank?.isRankFileExist ? rank.records ?? [] : [];
      const valid = records.filter(/** @type {(value: any) => boolean} */ ((value) => Number.isSafeInteger(value) && value >= 0));
      recentClearTime = Number.isSafeInteger(records[0]) && records[0] >= 0 ? records[0] : null;
      const best = valid.length ? Math.min(...valid) : null;
      if (recentClearTime !== best) {
        rop1FirePatch(h.c, 'ROP1-B53', 'terminal.openRankingOverlay.bestClear', {
          latest: recentClearTime,
          best,
        });
      }
      return best;
    }
    return rank?.isRankFileExist && rank?.records?.[1] !== -1 ? rank.records[1] : null;
  };
  return {
    readLocalRank,
    readRecentClearTime: () => recentClearTime,
    firstRead: pack1 && h.c.state.terminal.nativeRankReadPending === true,
  };
}

/** @param {any} h */
function createRankingController(h) {
  const reader = createRankingRankReader(h);
  const pack1 = lanePackId(h) === 1;
  const firstLocalRead = reader.firstRead;
  const connectClock = pack1 && rop1PatchEnabled(h.c, 'ROP1-B118');
  if (connectClock) {
    rop1FirePatch(h.c, 'ROP1-B118', 'terminal.createRankingController.connectClock', { packId: lanePackId(h) });
  }
  return createNativeNetworkMenu({
    packId: lanePackId(h),
    deferTouch: pack1,
    clearTime: firstLocalRead ? null : reader.readLocalRank(),
    ...(pack1 && rop1PatchEnabled(h.c, 'ROP1-B53') ? { readRecentClearTime: reader.readRecentClearTime } : {}),
    // Approved ROP1-B118 (S23-01, round 10): the APK drops MC_netConnect's -1 in _midas_funcLibConnectTimerCB and leaves _iNetConTime=-1 so page 3 waits forever; the port routes that failed connect through Network_Error to retry page 2.
    ...(connectClock ? { now: () => laneNow(h) } : {}),
    readLocalRank: firstLocalRead ? () => {
      const clearTime = reader.readLocalRank();
      h.c.state.terminal.nativeRankReadPending = false;
      return clearTime;
    } : null,
    policy: rop1PolicyOf(h.c),
  });
}

/**
 * @param {any} h
 * @param {any} overlay
 * @param {any} intent
 */
function rankingReturnMain(h, overlay, intent) {
  if (intent.selection !== 3 || intent.restoreBgm !== 8) return;
  const state = h.c.state;
  state.terminal.rankingOverlay = null;
  try { overlay.mount.unmount(); } catch { /* expected: overlay teardown is best-effort */ }
  try { overlay.layer.hidden = true; } catch { /* expected: overlay teardown is best-effort */ }
  h.c.api?.ensureTrack?.('bgm:8', overlay.token, { nativeClipLoad: true, nativeGuestInput: true });
  laneClearPanelSig(h);
  laneSyncChrome(h);
  h.c.api?.requestTitlePaint?.(overlay.token);
  try {
    const target = overlay.layer.querySelector('button[data-control]');
    void target;
  } catch { /* expected: focus repair is best-effort */ }
  h.c.api?.focusTitleSelection?.();
}

/**
 * @param {any} h
 * @param {any} overlay
 * @param {any} intent
 */
function handleRankingIntent(h, overlay, intent) {
  if (!intent) return;
  if (intent.type === 'offline-result') {
    // Truthful local result only: no request, no charge, no writes.
    // No canvas text and no toast (the original t/_T_N bank has no
    // such string; NetMenu_Render 0x587e8): the offline explanation
    // lives in the mount's accessible label.
    laneClearPanelSig(h);
    laneSyncChrome(h);
    if (lanePackId(h) !== 1) paintRankingOverlay(h, overlay.token);
    return;
  }
  if (intent.type === 'return-main') rankingReturnMain(h, overlay, intent);
}

/** @param {any} h @param {any} layer @param {any} controller */
function mountRankingOverlay(h, layer, controller) {
  const pack1 = lanePackId(h) === 1;
  return mountNativeNetworkMenu(docOf(h.c), layer, controller, {
    policy: rop1PolicyOf(h.c),
    pointForEvent: pack1 ? /** @type {(event: any) => any} */ ((event) => h.c.api?.eventLogicalPoint?.(event)) : undefined,
    onNativePointerPress: pack1 ? () => h.c.api?.unlockAudio?.() : null,
    onIntent: /** @type {(intent: any) => void} */ ((intent) => {
      const overlay = h.c.state.terminal.rankingOverlay;
      if (!overlay || overlay.controller !== controller) return;
      if (!laneGateCurrent(h, overlay.token)) return;
      handleRankingIntent(h, overlay, intent);
    }),
    onChange: () => {
      const overlay = h.c.state.terminal.rankingOverlay;
      if (!overlay || overlay.controller !== controller) return;
      laneClearPanelSig(h);
      laneSyncChrome(h);
      if (lanePackId(h) !== 1) paintRankingOverlay(h, overlay.token);
    },
    isSuspended: () => {
      const overlay = h.c.state.terminal.rankingOverlay;
      return !overlay || overlay.controller !== controller;
    },
  });
}

/**
 * Open the disconnected ranking overlay (title row3, local only).
 * @param {any} h
 * @returns {boolean}
 */
export function openRankingOverlay(h) {
  const state = h.c.state;
  if (state.screen.screen !== 'title' || !state.title.titleMenu) return false;
  if (state.terminal.rankingOverlay) return true;
  closeExitOverlay(h, 'ranking-takes-over');
  const token = state.session.request;
  let controller;
  try {
    controller = createRankingController(h);
  } catch (error) {
    laneNotify(h, `순위 화면을 열 수 없습니다: ${/** @type {any} */ (error).message}`);
    return false;
  }
  const layer = ensureRankingLayer(h.c, h.c.dom?.frameWrap ?? null);
  if (!layer) return false;
  // Entry intent: stop BGM once through the existing owner.
  try {
    const audioOwner = laneAudioOwner(h);
    audioOwner?.stopBgm?.();
    state.audio.playingBgmKey = 'stop';
    state.audio.bgmPlayOk = true;
  } catch { /* expected: audio teardown is best-effort during entry */ }
  let mount;
  try {
    mount = mountRankingOverlay(h, layer, controller);
  } catch (error) {
    laneNotify(h, `순위 화면을 열 수 없습니다: ${/** @type {any} */ (error).message}`);
    return false;
  }
  layer.hidden = false;
  state.terminal.rankingOverlay = { controller, mount, layer, token, painted: false };
  laneClearPanelSig(h);
  laneSyncChrome(h);
  // NetMenu_OnMsgOpen 0x586f8 installs the owner without a Render.
  if (lanePackId(h) !== 1) paintRankingOverlay(h, token);
  // Keyboard focus must enter the actual ranking controls.
  try {
    const first = layer.querySelector('button[data-control]');
    if (first && typeof first.focus === 'function') first.focus();
  } catch { /* expected: focus repair is best-effort */ }
  return true;
}

/**
 * Repaint the retained main frame at full alpha before the ranking notebook
 * (ROP1-B289, the same correction as ROP1-B134).
 * @param {any} h
 * @param {any} overlay
 * @param {() => boolean} ownerCurrent
 * @returns {Promise<'ok' | 'stale' | 'failed'>}
 */
async function repaintRankingBackdrop(h, overlay, ownerCurrent) {
  if (lanePackId(h) !== 1) return 'ok';
  if (!rop1PatchEnabled(h.c, 'ROP1-B289')) return 'ok';
  const titleMenu = h.c.state.title.titleMenu;
  if (!titleMenu || !titleMenu.state || (titleMenu.state.view !== 'main' && titleMenu.state.view !== 'new')) return 'ok';
  const retained = titleMenu.lastPaintedPlan;
  if (!(retained && retained.ops && retained.ops[1] && retained.ops[1].alpha !== 1)) return 'ok';
  // Approved ROP1-B289 (S08-03): NetMenu_Render 0x587e8 freezes the
  // MenuFrame_drawBack dim on pages <=8; the port repaints the retained main
  // frame at full alpha (1) like ROP1-B134 before the ranking notebook,
  // decided from the retained plan's own backdrop alpha — never the stored
  // counter, which MenuFrame_Render 0x52170 already advanced past the dim
  // draw at 11/13.
  // paintPending stays ahead of the await so a second paint cannot enter
  // while this repaint is in flight.
  overlay.paintPending = true;
  try {
    const titleAssets = await h.c.api?.resolveTitleArt?.();
    if (!ownerCurrent()) return 'stale';
    const correctedOps = retained.ops.map(/** @type {(op: any, idx: number) => any} */ ((op, idx) => (idx === 1 ? { ...op, alpha: 1 } : op)));
    paintTitleMenuSurface(h.c.renderer, titleAssets, { ...retained, ops: correctedOps }, { nativeAlpha: true });
    rop1FirePatch(h.c, 'ROP1-B289', 'terminal.paintRankingOverlay.backdropAlpha', {
      fromAlpha: retained.ops[1].alpha,
      toAlpha: 1,
    }, true);
    if (rop1PatchEnabled(h.c, 'ROP1-B134')) {
      rop1FirePatch(h.c, 'ROP1-B134', 'terminal.paintRankingOverlay.confirmationBackdrop', {
        fromAlpha: retained.ops[1].alpha,
        toAlpha: 1,
      }, true);
    }
    return 'ok';
  } catch (error) {
    laneNotify(h, `순위 화면 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return 'failed';
  } finally {
    overlay.paintPending = false;
  }
}

/**
 * Retire the ranking owner after its own committed return-main intent.
 * @param {any} h
 * @param {any} overlay
 * @param {number} token
 * @param {boolean} musicServiced
 */
function rankingPaintReturnMain(h, overlay, token, musicServiced) {
  h.c.state.terminal.rankingOverlay = null;
  try { overlay.mount.unmount(); } catch { /* expected: overlay teardown is best-effort */ }
  try { overlay.layer.hidden = true; } catch { /* expected: overlay teardown is best-effort */ }
  if (!musicServiced) h.c.api?.ensureTrack?.('bgm:8', token);
  laneClearPanelSig(h);
  laneSyncChrome(h);
  h.c.api?.requestTitlePaint?.(token);
  h.c.api?.focusTitleSelection?.();
}

/**
 * Validate the overlay and build the network plan for one paint pass.
 * @param {any} h
 * @param {number} token
 * @returns {{ status?: string, overlay?: any, controller?: any, plan?: any, ownerCurrent?: () => boolean }}
 */
function beginRankingPaint(h, token) {
  const state = h.c.state;
  const overlay = state.terminal.rankingOverlay;
  if (!overlay || !laneGateCurrent(h, token) || state.screen.screen !== 'title') return { status: 'stale' };
  const pack1 = lanePackId(h) === 1;
  if (pack1 && overlay.paintPending) return { status: 'pending' };
  const controller = overlay.controller;
  let plan;
  try {
    plan = networkMenuPlan(controller.paintState ?? controller.state, { rcno: state.assets.sprites?.get('s/RCNO') ?? null }, {
      networkText: getNetworkText,
      rtcm: getRtcm,
      offlineExplanation: controller.offlineExplanation,
      gamePackId: lanePackId(h),
    });
  } catch (error) {
    laneNotify(h, `순위 화면 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return { status: 'failed' };
  }
  if (!h.c.renderer?.font || typeof h.c.renderer.font.drawGlyph !== 'function') {
    laneNotify(h, '순위 화면 자료가 부족합니다: recovered bitmap font required');
    return { status: 'failed' };
  }
  const ownerCurrent = () => state.terminal.rankingOverlay === overlay && laneGateCurrent(h, token) && state.screen.screen === 'title';
  return { overlay, controller, plan, ownerCurrent };
}

/**
 * Commit one successfully painted network frame and its receipt.
 * @param {any} h
 * @param {any} overlay
 * @param {any} controller
 * @param {any} plan
 * @param {number} token
 * @param {boolean} musicServiced
 * @returns {'stale' | 'painted'}
 */
function finishRankingPaint(h, overlay, controller, plan, token, musicServiced) {
  const state = h.c.state;
  const pack1 = lanePackId(h) === 1;
  if (state.terminal.rankingOverlay === null || state.terminal.rankingOverlay.controller !== controller) return 'stale';
  if (!laneGateCurrent(h, token) || state.screen.screen !== 'title') return 'stale';
  if (!controller.isCurrentPlan(plan)) return 'stale';
  if (musicServiced) {
    // NetMenu_KeyPressed 0x594c8 -> MenuFrame_SetElementFunc 0x51f24..30
    // loads/plays clip8 before the old ranking picture is flushed, including
    // after Hide/Show: this new clip replaces the deferred resume intent.
    h.c.api?.ensureTrack?.('bgm:8', token, { nativeTitleReturn: true, nativeClipLoad: true });
  }
  // timerCB 0x56898..0x568c4 flushes the completed NetMenu_Render frame.
  if (pack1) h.c.renderer?.present?.();
  const beforePoint = controller.state;
  controller.commitPaint(plan);
  const paintIntent = controller.consumePaintIntent?.();
  if (pack1 && controller.state !== beforePoint && plan.netState !== 5) overlay.mount.refresh();
  if (plan.netState === 5 && controller.state.netState === 0) {
    overlay.needsSummaryPaint = true;
    overlay.mount.refresh();
  } else if (plan.netState === 0) {
    overlay.needsSummaryPaint = false;
  }
  overlay.painted = !(pack1 && plan.netState === 3 && controller.state.netState === 2);
  overlay.paintSerial = (overlay.paintSerial ?? 0) + 1;
  try {
    pushTerminalReceipt(h, createTerminalReceipt({
      family: 'network', kind: null, nativeState: null,
      revision: plan.revision, generation: plan.generation,
      sessionToken: token, request: token, occurrence: 0,
      paintSerial: overlay.paintSerial,
      mapId: null, wait: null,
      pending: { type: 'network', netState: plan.netState, sel: plan.sel },
    }));
  } catch { /* expected: terminal receipt is best-effort evidence */ }
  if (paintIntent?.type === 'return-main') rankingPaintReturnMain(h, overlay, token, musicServiced);
  return 'painted';
}

/**
 * @param {any} h
 * @param {number} token
 * @returns {Promise<'stale' | 'pending' | 'failed' | 'painted'>}
 */
export async function paintRankingOverlay(h, token) {
  const setup = beginRankingPaint(h, token);
  if (setup.status !== undefined) return /** @type {any} */ (setup.status);
  const { overlay, controller, plan, ownerCurrent } = setup;
  const pack1 = lanePackId(h) === 1;
  const backdrop = await repaintRankingBackdrop(h, overlay, /** @type {any} */ (ownerCurrent));
  if (backdrop !== 'ok') return backdrop;
  /** @type {any} */
  let status = 'stale';
  try {
    if (pack1) overlay.paintPending = true;
    status = await prepareAndPaintNetworkSurface(h, overlay, plan, /** @type {any} */ (ownerCurrent));
  } catch (error) {
    if (pack1 && !/** @type {any} */ (ownerCurrent)()) return 'stale';
    laneNotify(h, `순위 화면 자료가 부족합니다: ${/** @type {any} */ (error).message}`);
    return 'failed';
  } finally {
    if (pack1) overlay.paintPending = false;
  }
  if (status !== 'painted') return status;
  const musicServiced = pack1 && controller.returnMainPending === true;
  return finishRankingPaint(h, overlay, controller, plan, token, musicServiced);
}

/**
 * Route one title-overlay key to the live ranking controller (once).
 * @param {any} h
 * @param {any} event
 * @returns {void}
 */
export function routeRankingKey(h, event) {
  const state = h.c.state;
  const overlay = state.terminal.rankingOverlay;
  if (!overlay) return;
  if (!laneGateCurrent(h, overlay.token) || state.screen.screen !== 'title') return;
  let action = null;
  try {
    action = rankingKeyForEvent(event, lanePackId(h) === 1);
  } catch {
    /* expected: unrecognized key events are ignored */
    action = null;
  }
  if (action === null && lanePackId(h) === 1
    && (event?.code === 'Enter' || event?.code === 'NumpadEnter' || event?.code === 'Space')) {
    action = 'ok';
  }
  if (action === null) return;
  // Single Enter/Space activation: native button activation already
  // returned above, so this path is the body/canvas owner only.
  let result = null;
  try {
    if (action === 'left' || action === 'right' || action === 'ok' || action === 'back') {
      result = overlay.controller.pressKey(action);
    } else {
      return;
    }
  } catch {
    /* expected: the ranking controller rejects detached key events */
    return;
  }
  if (!result) return;
  if (state.terminal.rankingOverlay !== overlay) return; // stale detached event: no reopen/return
  if (result.intent) handleRankingIntent(h, overlay, result.intent);
  if (result.changed) {
    try { overlay.mount.refresh(); } catch { /* expected: mount refresh is best-effort */ }
    laneClearPanelSig(h);
    laneSyncChrome(h);
    if (lanePackId(h) !== 1) paintRankingOverlay(h, overlay.token);
  }
}
