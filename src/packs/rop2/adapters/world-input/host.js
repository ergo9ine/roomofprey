// @ts-check
/**
 * Pack-2 host world input — World-input host installation on the shared context.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */

import { rop2DrainWorldDispatch, rop2FinishWorldDispatchJournal } from './dispatch-journal.js';
import {
  rop2GameFrameOwnsKeys,
  rop2GameFrameKeyProcFrame,
  rop2GameFrameKeyArm,
  rop2KeyReleaseRoute,
} from './game-frame-keys.js';
import {
  rop2IdleCursorReset,
  rop2SituOn,
  rop2IdleSituEvent,
  rop2IdlePressOk,
  rop2RunWorldOkDone,
  rop2ReplayLatchedWorldOk,
} from './idle-ok.js';
import { rop2PollRoomTimerAfterInput } from './room-timer.js';
import {
  rop2WorldCameraState,
  rop2WorldNavStale,
  rop2BindNavToVmBlocks,
  rop2PublishRoomCursor,
  rop2PublishRoomCamera,
  rop2PublishNavCursor,
  rop2ResetWorldNav,
  rop2WorldInputOpenAtIdle,
  rop2IdleCursorStep,
} from './world-nav.js';
import { rop2WorldObjects, rop2WorldData } from './world-objects.js';
import { rop2PublishWorldGate, handleRoP2WorldTap } from './world-tap.js';

/**
 * Install the world-input lane on the shared host context `c`.
 * @param {any} c
 * @returns {any}
 */
export function createRop2WorldInputHost(c) {
  const api = {
    rop2WorldCameraState: () => rop2WorldCameraState(c),
    rop2ResetWorldNav: () => rop2ResetWorldNav(c),
    rop2BindNavToVmBlocks: /** @param {any} nav @param {any} session */ (nav, session) => rop2BindNavToVmBlocks(c, nav, session),
    rop2WorldNavStale: () => rop2WorldNavStale(c),
    rop2PublishRoomCursor: /** @param {any} nav @param {any} verb @param {any} extra */ (nav, verb, extra) => rop2PublishRoomCursor(c, nav, verb, extra),
    rop2PublishRoomCamera: /** @param {any} nav */ (nav) => rop2PublishRoomCamera(c, nav),
    rop2WorldObjects: () => rop2WorldObjects(c),
    rop2WorldData: () => rop2WorldData(c),
    rop2PublishWorldGate: /** @param {any} reason @param {any} options */ (reason, options) => rop2PublishWorldGate(c, reason, options),
    handleRop2WorldTap: /** @param {any} lx @param {any} ly */ (lx, ly) => handleRoP2WorldTap(c, lx, ly),
    rop2WorldInputOpenAtIdle: () => rop2WorldInputOpenAtIdle(c),
    rop2PublishNavCursor: /** @param {any} nav */ (nav) => rop2PublishNavCursor(c, nav),
    rop2IdleCursorStep: /** @param {any} dirCode @param {any} nowMs */ (dirCode, nowMs) => rop2IdleCursorStep(c, dirCode, nowMs),
    rop2GameFrameOwnsKeys: /** @param {any} snap */ (snap) => rop2GameFrameOwnsKeys(c, snap),
    rop2PollRoomTimerAfterInput: /** @param {any} snap */ (snap) => rop2PollRoomTimerAfterInput(c, snap),
    rop2GameFrameKeyProcFrame: /** @param {any} snap */ (snap) => rop2GameFrameKeyProcFrame(c, snap),
    rop2GameFrameKeyArm: /** @param {any} code */ (code) => rop2GameFrameKeyArm(c, code),
    rop2KeyReleaseRoute: () => rop2KeyReleaseRoute(c),
    rop2IdleCursorReset: () => rop2IdleCursorReset(c),
    rop2SituOn: () => rop2SituOn(c),
    rop2IdleSituEvent: () => rop2IdleSituEvent(c),
    rop2IdlePressOk: () => rop2IdlePressOk(c),
    rop2RunWorldOkDone: () => rop2RunWorldOkDone(c),
    rop2ReplayLatchedWorldOk: /** @param {any} snap */ (snap) => rop2ReplayLatchedWorldOk(c, snap),
    rop2DrainWorldDispatch: /** @param {any} args */ (args) => rop2DrainWorldDispatch(c, args),
    rop2FinishWorldDispatchJournal: () => rop2FinishWorldDispatchJournal(c),
  };
  Object.assign(c, api);
  return api;
}
