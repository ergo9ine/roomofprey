// @ts-check
import { applyRoP2Patch } from '../../domain/patches/policy.js';
import { readRop2WallMs } from '../state.js';
import { rop2OnAppHide } from './hide.js';
import { rop2Pump } from './pump.js';

/**
 * ORIGINAL-BUG P2-S22-R3-05: nativeResumeApp 0x7cfa4 recreates the LCD
 * texture with NULL data and draws it before the first post-show timerCB.
 * @param {any} c
 * @returns {void}
 */
export function maybeInvalidateShowLcd(c) {
  const preserve = c.patchPolicy
    ? applyRoP2Patch(c.patchPolicy, 'ROP2-B22', 'nativeResumeApp:preserve-lcd-texture')
    : false;
  if (preserve) return;
  try { c.renderer.presentation?.invalidate?.(); } catch { /* expected: Canvas2D fallback stays */ }
}

/**
 * S23-04: resumeGuestForActivity leaves guestPaused set; the first resumed GL
 * frame is the first point keys can be delivered.
 * @param {any} c
 * @returns {void}
 */
export function markRop2ResumeInputHeld(c) {
  c.state.frame.resumeInputHeld = true;
  c.state.frame.resumeFrameActive = false;
  c.rop2.appHidden = false;
  c.canvas.dataset.rop2Hidden = '0';
}

/**
 * A hide during the minigame art mount parks the common show body for the
 * next host frame (resumeGuestForActivity @ 0x3d224 does not run ShowNotify).
 * @param {any} c
 * @returns {boolean}
 */
export function queueRop2DeferredMiniShow(c) {
  const rop2 = c.rop2;
  if (!(c.state.session.gameStarted && !c.state.mini.active && rop2.miniMounting
    && Number.isFinite(rop2.miniMountHideAt))) return false;
  rop2.miniMountHideAt = null;
  const requestedAt = readRop2WallMs(c);
  (rop2.miniLoadInputs ??= []).push({
    kind: 'show',
    requestedAt,
    exec: () => {
      c.state.frame.visibilityGen += 1;
      if (rop2) rop2.visibilityGen = (rop2.visibilityGen ?? 0) + 1;
      c.state.frame.resumeShowPending = true;
      if (rop2) rop2.resumeShowPending = true;
    },
  });
  c.state.mini.hiddenAt = null;
  c.state.frame.eventHiddenAt = null;
  restartRop2Pump(c);
  return true;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function restartRop2Pump(c) {
  if (typeof requestAnimationFrame !== 'function' || c.state.frame.pumpRaf) return;
  c.state.frame.pumpRaf = requestAnimationFrame(() => rop2Pump(c)) || 0;
}

/**
 * The pack-2 lifecycle show owner (MainFrame_ShowNotify @ 0x5c048).
 * @param {any} c
 * @returns {void}
 */
export function rop2OnAppShow(c) {
  if (!c.gate.isCurrent(c.token) || !c.state.frame.appHidden) return;
  c.state.frame.appHidden = false;
  maybeInvalidateShowLcd(c);
  markRop2ResumeInputHeld(c);
  if (queueRop2DeferredMiniShow(c)) return;
  c.state.frame.visibilityGen += 1;
  if (c.rop2) c.rop2.visibilityGen = (c.rop2.visibilityGen ?? 0) + 1;
  c.state.frame.resumeShowPending = true;
  if (c.rop2) c.rop2.resumeShowPending = true;
  restartRop2Pump(c);
}

/**
 * @param {any} c
 * @returns {void}
 */
export function rop2VisibilityRoute(c) {
  if (typeof document === 'undefined' || document.hidden) rop2OnAppHide(c);
  else rop2OnAppShow(c);
}
