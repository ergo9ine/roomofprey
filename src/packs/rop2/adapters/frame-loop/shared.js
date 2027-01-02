// @ts-check
import { POPUP as ROP2_MG_POPUP } from '../../application/minigames/index.js';
import {
  installRoP2MenuFrameRate, installRoP2NetFrameRate, setRoP2NetworkCadence,
} from '../../domain/cadence.js';
import { applyRoP2Patch } from '../../domain/patches/policy.js';
import { hostKeyDeliveryAllowed } from '../state.js';

export const ROP2_MG_POPUP_PLAY = ROP2_MG_POPUP.PLAY;

export const ROP2_FRAME_FALLBACK_POLICY = Object.freeze({ isEnabled: () => false, patchFired: () => {} });

/**
 * @param {any} c
 * @param {string} id
 * @param {string} site
 * @param {any} [detail]
 * @returns {boolean}
 */
export function framePatchFlag(c, id, site, detail = null) {
  const pol = c.patchPolicy ?? null;
  if (!pol) return false;
  return applyRoP2Patch(pol, id, site, detail);
}

/**
 * Signed wall delta through the ROP2-B24 clamp.
 * @param {any} c
 * @param {number} rawMs
 * @param {string} site
 * @returns {number}
 */
export function clampFrameWallDelta(c, rawMs, site) {
  const num = Number.isFinite(rawMs) ? Math.trunc(rawMs) : 0;
  return num < 0 && framePatchFlag(c, 'ROP2-B24', site, { rawDeltaMs: num }) ? 0 : num;
}

/**
 * v6 lambda188 @ 0x3cea8: readiness/pause is checked at guest delivery.
 * @param {any} c
 * @returns {boolean}
 */
export function rop2InputLive(c) {
  return hostKeyDeliveryAllowed(c.state.frame.appHidden, c.gate.isCurrent(c.token))
    && !c.state.frame.resumeInputHeld;
}

/**
 * S23-R4-02: delivering the bridge tail completes the resumed frame task, so
 * queued keys awaiting the post-frame owner drain here.
 * @param {any} c
 * @returns {void}
 */
export function rop2ResumeInputFrameDone(c) {
  c.state.frame.resumeInputHeld = false;
  c.state.frame.resumeFrameActive = false;
  c.rop2FlushDeferredInputs?.();
}

/** @param {any} c @returns {boolean} */
export function rop2MenuOwnsRepaint(c) {
  return Boolean(c?.rop2?.menuLoading)
    || (c?.state?.menu?.active?.isOpen?.() === true && c?.rop2?.paintingEnteredEventBeforeMenu !== true);
}

/** @param {any} c @returns {any} */
export function rop2SnapshotOrNull(c) {
  try { return c?.rop2?.session?.snapshot?.() ?? null; } catch { return null; }
}

/**
 * Network_Connect @ 0x6a000 / Network_SMS_Con_Agree @ 0x6a1b8 ->
 * MyTimer_setFrameRateNet @ 0x68b58 (200 ms); Network_Close/Error @ 0x693dc /
 * Network_SMS_procRecvPacketSmsServer @ 0x69d38 -> MyTimer_setFrameRateMenu
 * at 0x68b4c (50 ms).
 * @param {boolean} on
 * @returns {void}
 */
export function rop2ApplyNetworkCadence(on) {
  setRoP2NetworkCadence(on);
  if (on === true) installRoP2NetFrameRate();
  else installRoP2MenuFrameRate();
}
