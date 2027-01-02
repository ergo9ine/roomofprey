// @ts-check
/** Pack 2 VM core factory composition. */
import { createEventVmCore } from '../../../../platform/event-vm/vm-core.js';
import {
  VIEWPORT,
  MAX_AUTO_STEPS,
} from '../../../../platform/classic/opening.js';
import {
  createProfile,
  exportProfile as exportBaseProfile,
  canStartNewCycle,
  getSwitchEnd,
} from '../../../../platform/classic/profile.js';
import {
  setSwitchQuest,
  edgeEventFor,
  initUseData,
  setUseItemSlot,
  setUseChar,
  setSwitchMiniMap,
  createGameState,
  snapshotState,
  STATE_VERSION,
  INVENTORY_MAX_SLOTS,
} from '../../../../platform/classic/state.js';
import { minimapAddress } from '../../../../platform/classic/minimap.js';

/* Non-enumerable op70 open-time `_lPlayTime` capture on `session.game` for
 *  `GameData_SaveEndSwitch @0x414d4` (QuikSave_OnMsgOpen(1) @0x45b48 folds
 *  into `_lPlayTime`, and neither EventMgr_Render's PlaytimePause(0) @0x3fcd0
 *  nor MainFrame_GameHide/ShowNotifySM @0x45b70..0x45b90 folds again before
 *  SysMenu_ProcessSave step 2 reads `_lPlayTime` @0x415e0). */
/** @param {any} game @param {any} value @returns {any} */
export function setOp70Clock(game, value) {
  if (!game || typeof game !== 'object') return;
  if (value === null || value === undefined) {
    if ('_op70Clock' in game) delete game._op70Clock;
    return;
  }
  Object.defineProperty(game, '_op70Clock', {
    value,
    writable: true,
    configurable: true,
    enumerable: false,
  });
}

/** @param {any} session @param {any} options @returns {any} */
export function createRoP2Core(session, options) {
  return createEventVmCore(session, {
    label: 'GameSession',
    viewportRect: VIEWPORT,
    defaultImageDims: { w: 275, h: 206 },
    maxAutoSteps: MAX_AUTO_STEPS,
    newGameMapId: 0,
    options,
    state: {
      createGameState,
      snapshotState,
      stateVersion: STATE_VERSION,
      inventoryMaxSlots: INVENTORY_MAX_SLOTS,
      setSwitchQuest,
      setUseItemSlot,
      setUseChar,
      initUseData,
      edgeEventFor,
      setSwitchMiniMap,
      minimapAddress,
    },
    profile: {
      createProfile,
      exportProfile: exportBaseProfile,
      canStartNewCycle,
      getSwitchEnd,
    },
    hooks: {
      onTickBeforeWait() {
        if (session.nativeWaitAck && (!session.nativeWaitAckIsCurrent()
          || (session.skipping && session.nativeWaitAck.kind !== 'popup'))) {
          session.cancelNativeWaitAck();
        }
        return null;
      },
      /** @param {any} wait @returns {any} */
      onTickNormalWait(wait) {
        return wait === 'loader';
      },
      /** @param {any} guard @returns {any} */
      shouldYieldOnSkipLoop(guard) {
        // P2-S24-R4-V02: EventMgr_onFunctions case 48 @0x3ec18 returns 0
        // (EventMgr_doInterpreteScript @0x3f174 ends the frame), so a title or
        // yield wait created by this drain's pump belongs to the NEXT EventMgr frame.
        return guard > 1 && (session.wait === 'yield' || session.wait === 'title');
      },
      onSkipDialogue() {
        // Pack 2: a skip-discarded dialogue runs EventMgr_initTextBox
        // (movieSkip @0x3b638), which zeroes MainFrame[0] (@0x3a410).
        session.gameFrameCount = 0;
      },
      shouldKeepDialogueOnSelectResume() {
        return session.dialogue?.closed !== true;
      },
      shouldDeferPumpOnSelectResume() {
        return true;
      },
      /** @param {any} snap @returns {any} */
      onRespondSelectPostFinish(snap) {
        if (session.wait === null) {
          session.dialogue = null;
          session.pump();
          return session.snapshot();
        }
        return snap;
      },
      onSnapshotExtra() {
        return { pendingLoader: session.pendingLoader == null ? null : { ...session.pendingLoader } };
      },
      onSerializeExtra() {
        return { pendingLoader: session.pendingLoader == null ? null : { ...session.pendingLoader } };
      },
    },
  });
}
