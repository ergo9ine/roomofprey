// @ts-check
/**
 * Minigame timer pause/effects and timer-paint ownership gates.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { rop1FirePatch, rop1PatchEnabled } from '../state.js';
import { ROP1_MINI_TIMER_STRIP_W, ROP1_MINI_TIMER_STRIP_H, rop1GamePackId } from './shared.js';
import { minigameTimerStrip } from './assets-audio.js';

/**
 * MiniGame_SetElementFunc 0x53b9c changes callbacks, never MyTimer.
 * @param {any} c
 * @param {any} owner
 * @param {boolean} paused
 * @returns {void}
 */
export function rop1MinigameTimerPause(c, owner, paused) {
  const mini = c.state.minigame.mg;
  if (!mini || mini.timerPaintOwner !== owner || owner.consumed || owner.failed) return;
  // Approved ROP1-B121 (S21-V02, round 10): APK MiniGame_HideNotify (0x53b50) leaves an active-phase gas timer running; the port defers Pack-1 app-hide minigame gas pausing to pauseTimerForAppHide() so audio/playtime ordering and Show resumption match GameFrame_HideNotify/ShowNotify.
  if (paused === true && rop1GamePackId(c) === 1 && mini.controller?._nativeAppInactive === true) {
    // Both modes skip this callback pause: the APK keeps the hidden gas clock
    // running, and the patched app-hide owner banks the elapsed span instead.
    if (rop1PatchEnabled(c, 'ROP1-B121')) {
      rop1FirePatch(c, 'ROP1-B121', 'minigames.onTimerPause.deferAppHide', { id: mini.id });
    }
    return;
  }
  mini.miniPaused = paused === true;
  if (paused) c.api?.pauseTimer?.();
  else c.api?.resumeTimer?.();
  c.state.chrome.lastPanelSig = null;
  c.api?.syncChrome?.();
}

/**
 * @param {any} c
 * @param {any[]} effects
 * @param {number} token
 * @returns {void}
 */
export function rop1MinigameEffects(c, effects, token) {
  for (const effect of effects ?? []) {
    if (effect?.type === 'sound' && Number.isInteger(effect.id)) {
      c.api?.playEffectSound?.(effect.id, token);
    }
  }
}

/**
 * Occurrence/owner gate for one completed drawTimer(1) paint.
 * @param {any} c
 * @param {any} owner
 * @param {any} receipt
 * @returns {boolean}
 */
function rop1MiniPaintOwnerCurrent(c, owner, receipt) {
  const store = c.state.session;
  return !!owner && !owner.consumed && !owner.failed && !!receipt
    && !store.halt && c.state.screen.screen === 'game'
    && owner.sessionRef === store.session && owner.token === store.request
    && c.gate?.isCurrent?.(owner.token) === true
    && store.session?.gamePack?.id === 1 && owner.timer === c.state.timers.timerRun
    && c.state.timers.timerRun.minutes > 0
    && receipt.session === owner.miniSession && receipt.snapshot?.id === owner.id;
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {any} receipt
 * @returns {boolean}
 */
function rop1MiniPaintReceiptCurrent(c, owner, receipt) {
  const expiryRemainingMs = receipt?.expiryRemainingMs ?? receipt?.remainingMs;
  return receipt?.stripReady === true
    && Number.isFinite(expiryRemainingMs) && expiryRemainingMs <= 0
    && receipt.strip?.width === ROP1_MINI_TIMER_STRIP_W
    && receipt.strip?.height === ROP1_MINI_TIMER_STRIP_H
    && receipt.strip === minigameTimerStrip(c);
}

/**
 * Decide whether a zero countdown receipt still owns a timeout.
 * @param {any} c
 * @param {any} owner
 * @param {any} receipt
 * @returns {boolean}
 */
function rop1MiniPaintPopupAllowsExpiry(c, owner, receipt) {
  const popup = receipt?.snapshot?.popup;
  if (popup !== 2 || (owner.id !== 0 && owner.id !== 1 && owner.id !== 2)) return true;
  // Approved ROP1-B330 (S13-04, IDs 0/1/2 gas clock): MiniGame_SetPop 0x53890..0x53894 pauses the gas clock in the same Render that opens success popup 2; its drawTimer(1) tail then still expires in the APK. The port leaves the success result standing: a zero readout while popup 2 is open is not a timeout.
  if (!rop1PatchEnabled(c, 'ROP1-B330')) return true; // native drawTimer(1) tail expires
  rop1FirePatch(c, 'ROP1-B330', 'minigames.miniTimerPaintIsCurrent.keepSuccess', { id: owner.id, popup });
  return false;
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {any} receipt
 * @returns {boolean}
 */
function rop1MiniPaintSurfaceCurrent(c, owner, receipt) {
  const mini = c.state.minigame.mg;
  if (owner.mounted) {
    if (!mini || mini.timerPaintOwner !== owner || mini.session !== owner.miniSession || mini.id !== owner.id) return false;
    const controller = mini.controller;
    if (controller?.destroyed || controller?.finished || controller?.active === false) return false;
  } else if (mini !== null) return false;
  const currentCanvas = typeof mini?.view?.currentCanvas === 'function' ? mini.view.currentCanvas() : null;
  if (currentCanvas && receipt.canvas && receipt.canvas !== currentCanvas) return false;
  return true;
}

/**
 * @param {any} c
 * @param {any} owner
 * @returns {boolean}
 */
function rop1MiniPendingRequestCurrent(c, owner) {
  const snap = c.state.session.session?.snapshot?.();
  return snap?.wait === 'minigame' && snap.pendingRequest?.type === 'minigame'
    && snap.pendingRequest.id === owner.id;
}

/**
 * Validate one occurrence-bound completed drawTimer(1), never a clock poll.
 * @param {any} c
 * @param {any} owner
 * @param {any} receipt
 * @returns {boolean}
 */
export function miniTimerPaintIsCurrent(c, owner, receipt) {
  return rop1MiniPaintOwnerCurrent(c, owner, receipt)
    && rop1MiniPaintReceiptCurrent(c, owner, receipt)
    && rop1MiniPaintSurfaceCurrent(c, owner, receipt)
    && rop1MiniPaintPopupAllowsExpiry(c, owner, receipt)
    && rop1MiniPendingRequestCurrent(c, owner);
}
