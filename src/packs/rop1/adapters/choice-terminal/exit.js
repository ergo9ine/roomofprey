// @ts-check
/**
 * Pack-1 exit overlay: audio preparation, browser-exit attempt, return intent, mounting, and opening.
 */

import {
  describeExitPanel,
  mountNativeExitAdapter,
} from '../../presentation/ui/native-network-menu.js';
import { TITLE_CADENCE_MS } from '../../presentation/render/title.js';
import { writeLastGame } from '../../../../ui/game-select.js';
import {
  docOf,
  lanePackId,
  laneGateCurrent,
  laneNotify,
  laneSyncChrome,
  laneClearPanelSig,
  laneAudioOwner,
  laneFrameLoop,
  laneNow,
  laneInspect,
} from './shared-host.js';
import {
  ensureExitLayer,
  closeRankingOverlay,
} from './terminal-state.js';

/* ===== Exit overlay ===== */

/**
 * @param {any} h
 * @param {boolean} pack1
 */
function prepareExitAudio(h, pack1) {
  if (!pack1) return;
  // MC_knlExit0x51f80..0x51f88 finishes the Android task and releases
  // music and SoundPool (DEX AudioBridge.destroy0x3c240 units0xd..0x26).
  // The adapter also cancels effects still waiting for their sample load.
  try {
    const audioOwner = laneAudioOwner(h);
    audioOwner?.resetSession?.();
    audioOwner?.stopBgm?.();
    h.c.state.audio.playingBgmKey = 'stop';
    h.c.state.audio.bgmPlayOk = true;
  } catch { /* expected: audio teardown is best-effort during exit */ }
  try { h.c.state.title.titleMenu?.invalidate?.(); } catch { /* expected: title invalidation is best-effort */ }
}

/**
 * @param {any} h
 * @param {boolean} pack1
 * @returns {boolean}
 */
function tryBrowserExit(h, pack1) {
  // P1-G05: persist the last-game choice before the location.assign check
  // so fallback/headless environments still record it cleanly.
  try {
    if (pack1 && !laneInspect(h) && typeof localStorage !== 'undefined' && localStorage) {
      writeLastGame(localStorage, lanePackId(h));
    }
  } catch { /* expected: storage access must not block the exit */ }
  if (typeof location === 'undefined' || !location || typeof location.assign !== 'function') return false;
  try {
    const target = typeof location.pathname === 'string' && location.pathname.length > 0
      ? location.pathname
      : '?select=1';
    location.assign(target);
    return true;
  } catch { /* expected: restricted location falls through to the local exit adapter */ }
  return false;
}

/**
 * @param {any} h
 * @param {any} layer
 * @param {number} token
 */
function createExitReturn(h, layer, token) {
  const returnFromExit = () => {
    const state = h.c.state;
    const overlay = state.terminal.exitOverlay;
    if (overlay === null) return false;
    if (!laneGateCurrent(h, overlay.token)) return false;
    const done = overlay;
    state.terminal.exitOverlay = null;
    try { done.mount.unmount(); } catch { /* expected: overlay teardown is best-effort */ }
    try { layer.hidden = true; } catch { /* expected: overlay teardown is best-effort */ }
    if (lanePackId(h) === 1) {
      // MainFrame_ShowNotify0x4e234: Null Show, then a fresh30ms timer.
      const now = laneNow(h);
      const period = typeof TITLE_CADENCE_MS === 'number' ? TITLE_CADENCE_MS : 50;
      const frameLoop = laneFrameLoop(h);
      if (frameLoop) {
        const timer = frameLoop.nativeTimer ??= { epoch: 0, busy: false };
        timer.epoch += 1;
        timer.period = period;
        timer.deadline = now + 30;
        timer.showAdmission = true;
      }
      state.timers.lastTick = now + 30 - period;
      laneAudioOwner(h)?.deferBgmToRender?.();
    }
    laneClearPanelSig(h);
    laneSyncChrome(h);
    h.c.api?.requestTitlePaint?.(token);
    h.c.api?.focusTitleSelection?.();
    return true;
  };
  return returnFromExit;
}

/**
 * @param {any} h
 * @param {any} layer
 * @param {() => boolean} returnFromExit
 */
function mountExitOverlayControl(h, layer, returnFromExit) {
  return mountNativeExitAdapter(docOf(h.c), layer, {
    onIntent: /** @type {(intent: any) => void} */ ((intent) => {
      if (!intent || intent.type !== 'return-main') return;
      if (intent.selection !== 4 || intent.closesTab !== false) return;
      returnFromExit();
    }),
  });
}

/**
 * Open the explicit local exit adapter (title row4) or navigate back to the pack selector.
 * @param {any} h
 * @returns {boolean}
 */
export function openExitOverlay(h) {
  const state = h.c.state;
  if (state.screen.screen !== 'title') return false;
  if (state.terminal.exitOverlay) return true;
  closeRankingOverlay(h, 'exit-takes-over');
  const pack1 = lanePackId(h) === 1;
  prepareExitAudio(h, pack1);
  // Keep self-contained without host-shell imports: VM sandbox tests extract openExitOverlay directly.
  if (tryBrowserExit(h, pack1)) return true;
  const token = state.session.request;
  const layer = ensureExitLayer(h.c, h.c.dom?.frameWrap ?? null);
  if (!layer) return false;
  void describeExitPanel();
  // MC_knlExit 0x651b8 ends the task; the browser adapter cannot close the
  // tab, so its 돌아가기 control returns to the title exactly as the native
  // Show notify does. The same path serves a delivered CLR (-16).
  const returnFromExit = createExitReturn(h, layer, token);
  let mount;
  try {
    mount = mountExitOverlayControl(h, layer, returnFromExit);
  } catch (error) {
    laneNotify(h, `종료 안내를 열 수 없습니다: ${/** @type {any} */ (error).message}`);
    return false;
  }
  layer.hidden = false;
  state.terminal.exitOverlay = { mount, layer, token, returnFromExit };
  laneClearPanelSig(h);
  laneSyncChrome(h);
  try {
    const button = layer.querySelector('button[data-control="exit-return"]');
    if (button && typeof button.focus === 'function') button.focus();
  } catch { /* expected: focus repair is best-effort */ }
  return true;
}
