// @ts-check
/** EventMgr core construction and Pack 1 game-state factory for GameSession. */
import { createEventVmCore, copyNativeUseData } from '../../../../platform/event-vm/vm-core.js';
import { ROP1_PACK } from '../../../../game/registry.js';
import { MAX_AUTO_STEPS, VIEWPORT } from '../../../../platform/classic/opening.js';
import {
  createGameState,
  setSwitchQuest,
  edgeEventFor,
  initUseData,
  setUseItemSlot,
  setUseChar,
  snapshotState,
  STATE_VERSION,
  INVENTORY_MAX_SLOTS,
} from '../../../../platform/classic/state.js';
import { createProfile, getSwitchEnd, canStartNewCycle, exportProfile } from '../../../../platform/classic/profile.js';
import { NEW_GAME_MAP_ID, ENTRY_CONDITION_CHUNK, TRIGGER_ENTRY, TRIGGER_INSPECT, VM_VERSION, CHECKPOINT_VERSION, PACK1_SKIP_YIELD_WAITS } from './constants.js';

export function createRoP1Core(/** @type {any} */ session, /** @type {any} */ options, initialize = true) {
  return createEventVmCore(session, {
    label: 'GameSession',
    defaultGamePack: ROP1_PACK,
    viewportRect: VIEWPORT,
    defaultImageDims: { w: 275, h: 206 },
    maxAutoSteps: MAX_AUTO_STEPS,
    entryChunk: ENTRY_CONDITION_CHUNK,
    entryTrigger: TRIGGER_ENTRY,
    inspectTrigger: TRIGGER_INSPECT,
    newGameMapId: NEW_GAME_MAP_ID,
    vmVersion: VM_VERSION,
    checkpointVersion: CHECKPOINT_VERSION,
    initialize,
    options: options ?? {},
    state: {
      createGameState: (/** @type {any} */ { clearCount } = {}) => createPack1GameState(session, { clearCount }),
      snapshotState,
      edgeEventFor,
      setUseItemSlot,
      setUseChar,
      initUseData,
      setSwitchQuest,
      stateVersion: STATE_VERSION,
      inventoryMaxSlots: INVENTORY_MAX_SLOTS,
    },
    profile: {
      createProfile,
      exportProfile,
      canStartNewCycle,
      getSwitchEnd,
    },
    hooks: {
      onResetTransient: () => session._resetPack1Transient(),
      isLoadMapBusy: () => session.gamePack.id === 1 && session.pendingLoader != null,
      onNewGameState: () => {
        // Approved ROP1-B129 (S11-02, round 14): port starts new game from the reset tuple.
        if (session.patchEnabled('ROP1-B129')) {
          initUseData(session.game);
          session.firePatch('ROP1-B129', 'vm.startNewGame');
        }
      },
      shouldRestoreNpcSwitches: (/** @type {any} */ mapId) => session._shouldRestoreNpcSwitches(mapId),
      onEnterMapBeforeCamera: (/** @type {any} */ map, /** @type {any} */ mapId, /** @type {any} */ hadMap) => session._onEnterMapBeforeCamera(map, mapId, hadMap),
      onEnterMapAfterCamera: () => session._onEnterMapAfterCamera(),
      onInitCamera: () => { session.cursorCameraTarget = null; },
      onTickBeforeWait: () => session._onTickBeforeWait(),
      onTickSkippingEnter: () => session._onTickSkippingEnter(),
      shouldYieldOnSkipLoop: (/** @type {any} */ guard) => guard > 1 && session.gamePack.id === 1 && PACK1_SKIP_YIELD_WAITS.has(session.wait),
      shouldStopSkipWhenCleared: (/** @type {any} */ guard) => session._shouldStopSkipWhenCleared(guard),
      onSkipEnded: () => { session.nativeSkipKeepReplace = false; },
      shouldReturnOnSkipSpriteRelease: () => session.gamePack.id === 1,
      onSkipMapEffect: () => session._onSkipMapEffect(),
      onSkipShake: (/** @type {any} */ shake) => session._onSkipShake(shake),
      onSkipFade: () => session._onSkipFade(),
      onSkipLoader: () => session._onSkipLoader(),
      onSetSkipEvent: (/** @type {any} */ flag) => session._onSetSkipEvent(flag),
      onDidRender: () => session._onDidRender(),
      onSetUseCursorIndex: (/** @type {any} */ index) => {
        if (session.gamePack.id === 1) session.nativeCursorInput?.setUseCursorIndex(index);
      },
      onBeforeClearUseData: () => {
        if (session.gamePack.id === 1 && session.game.useData[0] >= 0) session.setUseCursorIndex(-1);
      },
      onPumpStart: () => { if (session.gamePack.id === 1) session.nativeCursorRoomActive = false; },
      onAfterExecute: (/** @type {any} */ current, /** @type {any} */ ins) => session.applyApprovedSideEffect(current, ins),
      onPostDrainBeforeMapLoad: (/** @type {any} */ idleDrain) => session._onPostDrainBeforeMapLoad(idleDrain),
      onPostDrainMapLoad: (/** @type {any} */ target) => session._onPostDrainMapLoad(target),
      onPostDrainAfterIdle: () => {
        if (!session.presentPendingTimerExpiry()) session.presentHeldAcquisition();
      },
      onMoveCenterCoords: (/** @type {any} */ rx, /** @type {any} */ ry, /** @type {any} */ w, /** @type {any} */ h) => session._onMoveCenterCoords(rx, ry, w, h),
      onAfterMoveCenter: () => session._onAfterMoveCenter(),
      onResolveMapString: (/** @type {any} */ textId) => session._resolveSyntheticMapString(textId),
      onSnapshotExtra: () => session._snapshotPack1Extra(),
      onSerializeExtra: () => session._serializePack1Extra(),
      onValidateWaitPayload: (/** @type {any} */ data) => {
        if (data.pendingLoader != null || data.wait === 'loader') session.validatePendingLoader(data);
      },
      isExportCheckpointBlocked: () => session.gamePack.id === 1
        && (session.pendingLoader != null || session.pendingTimerExpiry),
      onExportCheckpointExtra: () => (session.gamePack.id === 1 && session.pendingAcquisitions?.length > 0
        ? { pendingAcquisitions: [...session.pendingAcquisitions] }
        : null),
    },
  });
}

/**
 * Pack 1 game-state factory supplied to the shared core as
 * `state.createGameState`. The core calls it before replacing
 * `session.game`, so the prior runtime tuple is still reachable through
 * the session closure. Approved ROP1-B129: with the correction on the
 * fresh reset tuple stands (the onNewGameState hook receipts it); with
 * it off the native tuple survives — the prior tuple when one exists,
 * else the cold {0,0,0}. Non-Pack-1 sessions keep the fresh state.
 * @param {any} session
 * @param {{ clearCount?: number }} [options]
 * @returns {any} fresh game state
 */
export function createPack1GameState(session, { clearCount } = {}) {
  const priorUseData = session.game?.useData;
  const fresh = createGameState({ clearCount });
  if (session.gamePack?.id === 1 && !session.patchEnabled('ROP1-B129')) {
    fresh.useData = Array.isArray(priorUseData) ? copyNativeUseData(priorUseData) : [0, 0, 0];
  }
  return fresh;
}
