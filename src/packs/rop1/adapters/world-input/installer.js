// @ts-check
/**
 * Pack-1 (`검은방`) world-input lane — lane registration on the shared host context.
 *
 * Extracted from `../world-input.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { createRop1HostState, registerRop1LaneApi } from '../state.js';
import {
  eventLogicalPoint,
  eventZoneTapDecision,
  skipEntryAllows,
  shouldPauseTimerOnConfirm,
  eventWorldPoint,
} from './pointer-projection.js';
import {
  currentNativeCursorOwner,
  queueNativeWorldPoint,
  consumeNativeWorldPoint,
  processNativeCursorInput,
  syncNativeCursorMovementMode,
} from './native-cursor.js';
import { releaseNativeRoomKey } from './room-key-release.js';
import { nativeCursorPaintReceipt } from './cursor-paint.js';
import {
  finishNativeCursorPaint,
  advanceInput,
  confirmAt,
} from './advance-input.js';

/**
 * Install the Pack-1 world-input lane on the shared host context. Registers
 * the original app.js seam names on `c.api`; every listed method is a thin
 * adapter over the module-level implementation.
 * @param {any} c
 * @returns {any}
 */
export function installRop1WorldInputLane(c) {
  if (!c || typeof c !== 'object') return null;
  if (!c.state) c.state = createRop1HostState({ patchPolicy: c.patchPolicy ?? null });
  if (!c.dom) c.dom = c.state.dom;
  registerRop1LaneApi(c, {
    advanceInput: /** @param {any} nativeKey @param {any} keyEvent */ (nativeKey, keyEvent) => advanceInput(c, nativeKey, keyEvent),
    currentNativeCursorOwner: (create = false) => currentNativeCursorOwner(c, create),
    queueNativeWorldPoint: /** @param {any} point */ (point) => queueNativeWorldPoint(c, point),
    consumeNativeWorldPoint: () => consumeNativeWorldPoint(c),
    processNativeCursorInput: () => processNativeCursorInput(c),
    syncNativeCursorMovementMode: () => syncNativeCursorMovementMode(c),
    releaseNativeRoomKey: /** @param {any} action @param {any} event */ (action, event) => releaseNativeRoomKey(c, action, event),
    nativeCursorPaintReceipt: /** @param {any} sceneState @param {any} scheduled */ (sceneState, scheduled) => nativeCursorPaintReceipt(c, sceneState, scheduled),
    finishNativeCursorPaint: /** @param {any} receipt @param {any} token @param {any} options */ (receipt, token, options) => finishNativeCursorPaint(c, receipt, token, options),
    confirmAt: /** @param {any} world @param {any} nativeKey @param {any} keyEvent */ (world, nativeKey, keyEvent) => confirmAt(c, world, nativeKey, keyEvent),
    eventLogicalPoint: /** @param {any} event */ (event) => eventLogicalPoint(event, c),
    eventZoneTapDecision: /** @param {any} logical @param {any} snap @param {any} packId @param {any} opts */ (logical, snap, packId, opts) => eventZoneTapDecision(logical, snap, packId, opts, c),
    skipEntryAllows: /** @param {any} snap @param {any} choiceState */ (snap, choiceState) => skipEntryAllows(snap, choiceState, c),
    shouldPauseTimerOnConfirm,
    eventWorldPoint: /** @param {any} event */ (event) => eventWorldPoint(event, c),
  });
  return c.api ?? null;
}
