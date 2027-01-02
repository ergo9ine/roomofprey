// @ts-check
/** Canonical Pack 1 GameSession class; heavy methods delegate to extracted helpers in this directory. */
import { copyNativeUseData } from '../../../../platform/event-vm/vm-core.js';
import { createGameState, initUseData, restoreState } from '../../../../platform/classic/state.js';
import { pack1NativeRandom } from '../../domain/native-random.js';
import { createRoP1Core } from './core-factory.js';
import { SESSION_CORES, SESSION_POLICIES, copyPendingAcquisitions, isDeserializeMaplessLoaderOk,
  normalizeCursorSpriteDefs, resolveSessionPatchPolicy } from './shared.js';
import { VM_VERSION } from './constants.js';
import { validateCheckpointFields } from './checkpoint.js';
import { _shouldStopSkipWhenCleared as _shouldStopSkipWhenClearedImpl,
  effectivePatchPolicy as effectivePatchPolicyImpl, patchEnabled as patchEnabledImpl,
  firePatch as firePatchImpl, _resetPack1Transient as _resetPack1TransientImpl,
  _shouldRestoreNpcSwitches as _shouldRestoreNpcSwitchesImpl,
  _onEnterMapBeforeCamera as _onEnterMapBeforeCameraImpl,
  _onEnterMapAfterCamera as _onEnterMapAfterCameraImpl, _onMoveCenterCoords as _onMoveCenterCoordsImpl,
  _onAfterMoveCenter as _onAfterMoveCenterImpl,
  _resolveSyntheticMapString as _resolveSyntheticMapStringImpl,
  _snapshotPack1Extra as _snapshotPack1ExtraImpl, _serializePack1Extra as _serializePack1ExtraImpl,
  startNewGame as startNewGameImpl, _consumePack1Loader as _consumePack1LoaderImpl,
  _consumeLoaderNewGameBranch as _consumeLoaderNewGameBranchImpl,
  _consumeLoaderMapBranch as _consumeLoaderMapBranchImpl, _finishConsumeLoader as _finishConsumeLoaderImpl,
  _onTickBeforeWait as _onTickBeforeWaitImpl, _serviceNativeCursorCheck as _serviceNativeCursorCheckImpl,
  tickNormal as tickNormalImpl, _onTickSkippingEnter as _onTickSkippingEnterImpl,
  _onSkipMapEffect as _onSkipMapEffectImpl, _onSkipShake as _onSkipShakeImpl,
  _onSkipFade as _onSkipFadeImpl, _onSkipLoader as _onSkipLoaderImpl,
  _onSetSkipEvent as _onSetSkipEventImpl, _onDidRender as _onDidRenderImpl,
  nativeKeptSkipAdmitted as nativeKeptSkipAdmittedImpl,
  nativeYieldFollowsChoice as nativeYieldFollowsChoiceImpl, commitMapEffectDraw as commitMapEffectDrawImpl,
} from './lifecycle.js';
import { requestDialogueAdvance as requestDialogueAdvanceImpl,
  requestDialogueProceed as requestDialogueProceedImpl, requestPopupDismiss as requestPopupDismissImpl,
  hasPendingNativeWaitAck as hasPendingNativeWaitAckImpl, requestNativeWaitAck as requestNativeWaitAckImpl,
  cancelNativeWaitAck as cancelNativeWaitAckImpl, consumeNativeWaitAck as consumeNativeWaitAckImpl,
  nativeWaitAckIsCurrent as nativeWaitAckIsCurrentImpl, _reservePack1Loader as _reservePack1LoaderImpl,
  resolveMinigame as resolveMinigameImpl, _validateResolveMinigamePack as _validateResolveMinigamePackImpl,
  _resolveMinigameTimeout as _resolveMinigameTimeoutImpl, resolveGameOver as resolveGameOverImpl,
  resolveCredits as resolveCreditsImpl, returnToMenu as returnToMenuImpl,
  applyGameOverRetryReset as applyGameOverRetryResetImpl, _resetRetryCycle2 as _resetRetryCycle2Impl,
  fireTimerExpiry as fireTimerExpiryImpl } from './resolution.js';
import { setCursorPos as setCursorPosImpl, touchMoveTo as touchMoveToImpl, movePlayer as movePlayerImpl,
  _movePlayerGuard as _movePlayerGuardImpl,
  _validateMovePlayerDirections as _validateMovePlayerDirectionsImpl,
  _resolveMovePlayerStep as _resolveMovePlayerStepImpl, _movePlayerNext as _movePlayerNextImpl,
  setCursorType as setCursorTypeImpl, _applyCursorTypeToNativeInput as _applyCursorTypeToNativeInputImpl,
  _isPassableDoorContact as _isPassableDoorContactImpl } from './movement.js';
import { _restoreFuncQueue as _restoreFuncQueueImpl,
  _restoreSerializedFields as _restoreSerializedFieldsImpl,
  _restoreSerializedSelect as _restoreSerializedSelectImpl,
  _restoreSerializedPack1State as _restoreSerializedPack1StateImpl,
  decodeFunctionOrThrow as decodeFunctionOrThrowImpl, loadFunctionChunk as loadFunctionChunkImpl,
  _applyInlineFunctionPatches as _applyInlineFunctionPatchesImpl,
  _applyB126InlinePatch as _applyB126InlinePatchImpl, _applyB144InlinePatch as _applyB144InlinePatchImpl,
  _applyDeclarativeInstructionSites as _applyDeclarativeInstructionSitesImpl,
  loadConditionChunk as loadConditionChunkImpl, validatePendingLoader as validatePendingLoaderImpl,
  _loaderNeed as _loaderNeedImpl, _loaderFlagsPartA as _loaderFlagsPartAImpl,
  _loaderFlagsPartB as _loaderFlagsPartBImpl, _loaderExpectedKeys as _loaderExpectedKeysImpl,
  _validateLoaderKind as _validateLoaderKindImpl, _validateFreshLoader as _validateFreshLoaderImpl,
  _validateNextcycleLoader as _validateNextcycleLoaderImpl,
  _validateCheckpointLoader as _validateCheckpointLoaderImpl,
  _validateLoaderMenuKind as _validateLoaderMenuKindImpl,
  _validateOriginLoader as _validateOriginLoaderImpl, _validateLoaderTarget as _validateLoaderTargetImpl,
  _validateLoaderMapTarget as _validateLoaderMapTargetImpl,
  _validateLoaderMiniTarget as _validateLoaderMiniTargetImpl,
  _loaderOwnsDrainedEvent as _loaderOwnsDrainedEventImpl, throwIfBlocked as throwIfBlockedImpl,
  endEventToIdle as endEventToIdleImpl } from './restore-loading.js';
import { decodeFunction as decodeFunctionImpl, evaluateCondition as evaluateConditionImpl,
  applyApprovedSideEffect as applyApprovedSideEffectImpl,
  _approvedSideEffectSuppressed as _approvedSideEffectSuppressedImpl,
  _applyApprovedDoorSideEffect as _applyApprovedDoorSideEffectImpl,
  _applyApprovedZoneSideEffect as _applyApprovedZoneSideEffectImpl,
  _onPostDrainBeforeMapLoad as _onPostDrainBeforeMapLoadImpl,
  _onPostDrainMapLoad as _onPostDrainMapLoadImpl,
  presentPendingTimerExpiry as presentPendingTimerExpiryImpl,
  takeHeldAcquisition as takeHeldAcquisitionImpl, presentHeldAcquisition as presentHeldAcquisitionImpl,
  openAcquisitionPopup as openAcquisitionPopupImpl, fireYieldAction as fireYieldActionImpl,
  _fireYieldOp19 as _fireYieldOp19Impl, _fireYieldOp20 as _fireYieldOp20Impl,
  progressCamera as progressCameraImpl, finishCameraInstant as finishCameraInstantImpl,
  tickNativeAlpha as tickNativeAlphaImpl, progressFade as progressFadeImpl,
  progressScreenAlpha as progressScreenAlphaImpl, progressShake as progressShakeImpl,
  completeNativeMapCover as completeNativeMapCoverImpl, progressMapFx as progressMapFxImpl,
  progressFocus as progressFocusImpl, _progressFocusMove as _progressFocusMoveImpl,
  _progressFocusDirect as _progressFocusDirectImpl, _progressFocusHold as _progressFocusHoldImpl,
  _progressFocusCancel as _progressFocusCancelImpl, finishFocusInstant as finishFocusInstantImpl,
  progressCursor as progressCursorImpl, finishCursorInstant as finishCursorInstantImpl,
  progressTitle as progressTitleImpl } from './evaluation-progress.js';
import { execute as executeImpl, _execOp33ObjectShow as _execOp33ObjectShowImpl,
  _execSkipCoverArm as _execSkipCoverArmImpl, _op33SpriteKind as _op33SpriteKindImpl,
  _execOp44ScreenAlpha as _execOp44ScreenAlphaImpl, _op44InitialAlpha as _op44InitialAlphaImpl,
  clearSameProfileRows as clearSameProfileRowsImpl, characterPopupTitle as characterPopupTitleImpl,
  resolveSharedObject as resolveSharedObjectImpl, startFocusMove as startFocusMoveImpl,
  clampCursorTarget as clampCursorTargetImpl, applyScriptedCursorDelta as applyScriptedCursorDeltaImpl,
  _applyScriptedCursorAxis as _applyScriptedCursorAxisImpl,
  refreshNativeCursorContact as refreshNativeCursorContactImpl,
  progressCursorCamera as progressCursorCameraImpl,
  dropScriptedGestureCameraTarget as dropScriptedGestureCameraTargetImpl,
  moveCursorImmediate as moveCursorImmediateImpl, startCursorGlide as startCursorGlideImpl,
  startCamera as startCameraImpl, startText as startTextImpl, blockOnSpriteMode as blockOnSpriteModeImpl,
  spriteFrameCount as spriteFrameCountImpl, servedChoiceLabel as servedChoiceLabelImpl } from './execution.js';

export class GameSession {
  /** @type {any} */ alpha;
  /** @type {any} */ black;
  /** @type {any} */ camera;
  /** @type {any} */ cameraEffOn;
  /** @type {any} */ cameraKind;
  /** @type {any} */ cameraPhase;
  /** @type {any} */ cameraTarget;
  /** @type {any} */ characterData;
  /** @type {any} */ cursorCameraTarget;
  /** @type {any} */ cursorGlide;
  /** @type {any} */ delayTicks;
  /** @type {any} */ dialogue;
  /** @type {any} */ effectImage;
  /** @type {any} */ effectSprite;
  /** @type {any} */ effects;
  /** @type {any} */ error;
  /** @type {any} */ fade;
  /** @type {any} */ funcQueue;
  /** @type {any} */ game;
  /** @type {any} */ gamePack;
  /** @type {any} */ initialClearCount;
  /** @type {any} */ mapFx;
  /** @type {any} */ mapId;
  /** @type {any} */ mapsById;
  /** @type {any} */ nativeCheckColorPrv;
  /** @type {any} */ nativeCursorInput;
  /** @type {any} */ nativeCursorNeedsCheck;
  /** @type {any} */ nativeCursorRoomActive;
  /** @type {any} */ nativeCursorSpriteDefs;
  /** @type {any} */ nativeDialoguePaintReceipt;
  /** @type {any} */ nativeDialogueServiceCount;
  /** @type {any} */ nativeDirectionKeys;
  /** @type {any} */ nativeRandom;
  /** @type {any} */ nativeSkipKeepReplace;
  /** @type {any} */ nativeWaitAck;
  /** @type {any} */ pendingAcquisitions;
  /** @type {any} */ pendingLoader;
  /** @type {any} */ pendingMapId;
  /** @type {any} */ pendingRequest;
  /** @type {any} */ pendingTimerExpiry;
  /** @type {any} */ pendingTimerExpiryMapId;
  /** @type {any} */ popup;
  /** @type {any} */ profile;
  /** @type {any} */ screenColor;
  /** @type {any} */ scriptGeometry;
  /** @type {any} */ select;
  /** @type {any} */ selectGen;
  /** @type {any} */ skipping;
  /** @type {any} */ spriteFrames;
  /** @type {any} */ viewport;
  /** @type {any} */ wait;
  /** @type {any} */ yieldTo;

  constructor(/** @type {any} */ options = {}) {
    const {
      spritesJson,
      sprites,
      nativeRandom = pack1NativeRandom,
      nativeUseData,
      patchMode,
      policy,
      onPatchFired,
    } = options;
    if (!nativeRandom || typeof nativeRandom.range !== 'function') {
      throw new TypeError('GameSession: nativeRandom.range must be a function');
    }
    SESSION_POLICIES.set(this, resolveSessionPatchPolicy({ patchMode, policy, onPatchFired }));
    this.nativeRandom = nativeRandom;
    SESSION_CORES.set(this, createRoP1Core(this, options, true));
    const spritesInput = spritesJson ?? sprites;
    this.nativeCursorSpriteDefs = this.gamePack.id === 1 ? normalizeCursorSpriteDefs(spritesInput) : null;
    // Approved ROP1-B129 (S11-02, round 14): the approved correction boots
    // _useData at the reset tuple {-1,-1,-1}; strict-original mirrors the
    // native cold .bss {0,0,0} (first key 3 then arms slot 1). A
    // replacement host session passes the current process tuple here.
    if (this.gamePack.id === 1) {
      const coldUseData = this.patchEnabled('ROP1-B129') ? [-1, -1, -1] : [0, 0, 0];
      this.game.useData = copyNativeUseData(nativeUseData === undefined ? coldUseData : nativeUseData);
    }
    this.resetTransient();
  }

  /** Lazily rebindable EventMgr core (WeakMap-backed so audit session forks clone cleanly). */
  get core() {
    let core = SESSION_CORES.get(this);
    if (core === undefined) {
      core = createRoP1Core(this, null, false);
      SESSION_CORES.set(this, core);
    }
    return core;
  }

  get patchPolicy() {
    return SESSION_POLICIES.get(this) ?? null;
  }

  set patchPolicy(value) {
    SESSION_POLICIES.set(this, value ?? null);
  }

  _shouldStopSkipWhenCleared(/** @type {any} */ guard) {
    return _shouldStopSkipWhenClearedImpl.call(this, guard);
  }
  effectivePatchPolicy() {
    return effectivePatchPolicyImpl.call(this);
  }
  patchEnabled(/** @type {any} */ id) {
    return patchEnabledImpl.call(this, id);
  }
  firePatch(/** @type {any} */ id, /** @type {any} */ site, /** @type {any} */ detail = null, visual = false) {
    return firePatchImpl.call(this, id, site, detail, visual);
  }
  _resetPack1Transient() {
    return _resetPack1TransientImpl.call(this);
  }
  _shouldRestoreNpcSwitches(/** @type {any} */ mapId) {
    return _shouldRestoreNpcSwitchesImpl.call(this, mapId);
  }
  _onEnterMapBeforeCamera(/** @type {any} */ map, /** @type {any} */ mapId, /** @type {any} */ hadMap) {
    return _onEnterMapBeforeCameraImpl.call(this, map, mapId, hadMap);
  }
  _onEnterMapAfterCamera() {
    return _onEnterMapAfterCameraImpl.call(this);
  }
  _onMoveCenterCoords(/** @type {any} */ rx, /** @type {any} */ ry, /** @type {any} */ w, /** @type {any} */ h) {
    return _onMoveCenterCoordsImpl.call(this, rx, ry, w, h);
  }
  _onAfterMoveCenter() {
    return _onAfterMoveCenterImpl.call(this);
  }
  _resolveSyntheticMapString(/** @type {any} */ textId) {
    return _resolveSyntheticMapStringImpl.call(this, textId);
  }
  _snapshotPack1Extra() {
    return _snapshotPack1ExtraImpl.call(this);
  }
  _serializePack1Extra() {
    return _serializePack1ExtraImpl.call(this);
  }
  startNewGame(/** @type {any} */ { route, clearCount, deferLoader = false } = {}) {
    return startNewGameImpl.call(this, { route, clearCount, deferLoader });
  }
  _consumePack1Loader() {
    return _consumePack1LoaderImpl.call(this);
  }
  _consumeLoaderNewGameBranch(/** @type {any} */ loader, /** @type {any} */ initialized) {
    return _consumeLoaderNewGameBranchImpl.call(this, loader, initialized);
  }
  _consumeLoaderMapBranch(/** @type {any} */ loader) {
    return _consumeLoaderMapBranchImpl.call(this, loader);
  }
  _finishConsumeLoader(/** @type {any} */ initialized) {
    return _finishConsumeLoaderImpl.call(this, initialized);
  }
  _onTickBeforeWait() {
    return _onTickBeforeWaitImpl.call(this);
  }
  _serviceNativeCursorCheck() {
    return _serviceNativeCursorCheckImpl.call(this);
  }
  tickNormal() {
    return tickNormalImpl.call(this);
  }
  _onTickSkippingEnter() {
    return /** @type {any} */ (_onTickSkippingEnterImpl).call(this);
  }
  _onSkipMapEffect() {
    return _onSkipMapEffectImpl.call(this);
  }
  _onSkipShake(/** @type {any} */ shake) {
    return _onSkipShakeImpl.call(this, shake);
  }
  _onSkipFade() {
    return _onSkipFadeImpl.call(this);
  }
  _onSkipLoader() {
    return _onSkipLoaderImpl.call(this);
  }
  _onSetSkipEvent(/** @type {any} */ flag) {
    return /** @type {any} */ (_onSetSkipEventImpl).call(this, flag);
  }
  _onDidRender() {
    return _onDidRenderImpl.call(this);
  }
  nativeKeptSkipAdmitted() {
    return nativeKeptSkipAdmittedImpl.call(this);
  }
  nativeYieldFollowsChoice() {
    return nativeYieldFollowsChoiceImpl.call(this);
  }
  commitMapEffectDraw(paintedFx = this.mapFx) {
    return commitMapEffectDrawImpl.call(this, paintedFx);
  }
  requestDialogueAdvance(/** @type {any} */ isCurrentOwner) {
    return requestDialogueAdvanceImpl.call(this, isCurrentOwner);
  }
  requestDialogueProceed(/** @type {any} */ isCurrentOwner, /** @type {any} */ service) {
    return requestDialogueProceedImpl.call(this, isCurrentOwner, service);
  }
  requestPopupDismiss(/** @type {any} */ isCurrentOwner) {
    return requestPopupDismissImpl.call(this, isCurrentOwner);
  }
  hasPendingNativeWaitAck() {
    return hasPendingNativeWaitAckImpl.call(this);
  }
  requestNativeWaitAck(/** @type {any} */ kind, /** @type {any} */ isCurrentOwner, /** @type {any} */ service = null) {
    return /** @type {any} */ (requestNativeWaitAckImpl).call(this, kind, isCurrentOwner, service);
  }
  cancelNativeWaitAck() {
    return cancelNativeWaitAckImpl.call(this);
  }
  consumeNativeWaitAck() {
    return /** @type {any} */ (consumeNativeWaitAckImpl).call(this);
  }
  nativeWaitAckIsCurrent() {
    return nativeWaitAckIsCurrentImpl.call(this);
  }
  _reservePack1Loader(/** @type {any} */ loader) {
    return _reservePack1LoaderImpl.call(this, loader);
  }
  resolveMinigame(/** @type {any} */ pack) {
    return resolveMinigameImpl.call(this, pack);
  }
  _validateResolveMinigamePack(/** @type {any} */ pack) {
    return _validateResolveMinigamePackImpl.call(this, pack);
  }
  _resolveMinigameTimeout(/** @type {any} */ pack, /** @type {any} */ originMap) {
    return _resolveMinigameTimeoutImpl.call(this, pack, originMap);
  }
  resolveGameOver() {
    return resolveGameOverImpl.call(this);
  }
  resolveCredits() {
    return resolveCreditsImpl.call(this);
  }
  returnToMenu(/** @type {any} */ kind = null) {
    return returnToMenuImpl.call(this, kind);
  }
  applyGameOverRetryReset() {
    return applyGameOverRetryResetImpl.call(this);
  }
  _resetRetryCycle2() {
    return _resetRetryCycle2Impl.call(this);
  }
  fireTimerExpiry(/** @type {any} */ { nativeFrameTail = false } = {}) {
    return fireTimerExpiryImpl.call(this, { nativeFrameTail });
  }
  setCursorPos(/** @type {any} */ x, /** @type {any} */ y) {
    return setCursorPosImpl.call(this, x, y);
  }
  touchMoveTo(/** @type {any} */ worldX, /** @type {any} */ worldY, /** @type {any} */ { axis = null } = {}) {
    return /** @type {any} */ (touchMoveToImpl).call(this, worldX, worldY, { axis });
  }
  movePlayer(/** @type {any} */ dirX, /** @type {any} */ dirY, /** @type {any} */ { fast = false, nativeKeyStep = null } = {}) {
    return movePlayerImpl.call(this, dirX, dirY, { fast, nativeKeyStep });
  }
  _movePlayerGuard(/** @type {any} */ dirX, /** @type {any} */ dirY) {
    return _movePlayerGuardImpl.call(this, dirX, dirY);
  }
  _validateMovePlayerDirections(/** @type {any} */ dirX, /** @type {any} */ dirY) {
    return _validateMovePlayerDirectionsImpl.call(this, dirX, dirY);
  }
  _resolveMovePlayerStep(/** @type {any} */ fast, /** @type {any} */ nativeKeyStep) {
    return _resolveMovePlayerStepImpl.call(this, fast, nativeKeyStep);
  }
  _movePlayerNext(/** @type {any} */ view, /** @type {any} */ dirX, /** @type {any} */ dirY, /** @type {any} */ step) {
    return _movePlayerNextImpl.call(this, view, dirX, dirY, step);
  }
  setCursorType(/** @type {any} */ type) {
    return setCursorTypeImpl.call(this, type);
  }
  _applyCursorTypeToNativeInput(/** @type {any} */ type) {
    return _applyCursorTypeToNativeInputImpl.call(this, type);
  }
  _isPassableDoorContact(/** @type {any} */ input) {
    return _isPassableDoorContactImpl.call(this, input);
  }
  _restoreFuncQueue(/** @type {any} */ data, /** @type {any} */ map) {
    return _restoreFuncQueueImpl.call(this, data, map);
  }
  _restoreSerializedFields(/** @type {any} */ data) {
    return _restoreSerializedFieldsImpl.call(this, data);
  }
  _restoreSerializedSelect(/** @type {any} */ data) {
    return _restoreSerializedSelectImpl.call(this, data);
  }
  _restoreSerializedPack1State(/** @type {any} */ data) {
    return _restoreSerializedPack1StateImpl.call(this, data);
  }
  decodeFunctionOrThrow(/** @type {any} */ map, /** @type {any} */ funcId) {
    return decodeFunctionOrThrowImpl.call(this, map, funcId);
  }
  loadFunctionChunk(/** @type {any} */ chunk, /** @type {any} */ mapId, /** @type {any} */ funcId) {
    return loadFunctionChunkImpl.call(this, chunk, mapId, funcId);
  }
  _applyInlineFunctionPatches(/** @type {any} */ instructions, /** @type {any} */ mapId, /** @type {any} */ funcId, /** @type {any} */ bytes, /** @type {any} */ policy) {
    return _applyInlineFunctionPatchesImpl.call(this, instructions, mapId, funcId, bytes, policy);
  }
  _applyB126InlinePatch(/** @type {any} */ instructions, /** @type {any} */ mapId, /** @type {any} */ funcId, /** @type {any} */ policy) {
    return _applyB126InlinePatchImpl.call(this, instructions, mapId, funcId, policy);
  }
  _applyB144InlinePatch(/** @type {any} */ instructions, /** @type {any} */ mapId, /** @type {any} */ funcId, /** @type {any} */ policy) {
    return _applyB144InlinePatchImpl.call(this, instructions, mapId, funcId, policy);
  }
  _applyDeclarativeInstructionSites(/** @type {any} */ instructions, /** @type {any} */ mapId, /** @type {any} */ funcId, /** @type {any} */ bytes, /** @type {any} */ policy) {
    return _applyDeclarativeInstructionSitesImpl.call(this, instructions, mapId, funcId, bytes, policy);
  }
  loadConditionChunk(/** @type {any} */ map, /** @type {any} */ bytes, /** @type {any} */ chunkId) {
    return loadConditionChunkImpl.call(this, map, bytes, chunkId);
  }
  validatePendingLoader(/** @type {any} */ data) {
    return validatePendingLoaderImpl.call(this, data);
  }
  _loaderNeed(/** @type {any} */ cond, /** @type {any} */ message) {
    return _loaderNeedImpl.call(this, cond, message);
  }
  _loaderFlagsPartA(/** @type {any} */ loader) {
    return _loaderFlagsPartAImpl.call(this, loader);
  }
  _loaderFlagsPartB(/** @type {any} */ loader) {
    return _loaderFlagsPartBImpl.call(this, loader);
  }
  _loaderExpectedKeys(/** @type {any} */ kindName) {
    return _loaderExpectedKeysImpl.call(this, kindName);
  }
  _validateLoaderKind(/** @type {any} */ data, /** @type {any} */ loader, /** @type {any} */ flags) {
    return _validateLoaderKindImpl.call(this, data, loader, flags);
  }
  _validateFreshLoader(/** @type {any} */ data, /** @type {any} */ loader) {
    return _validateFreshLoaderImpl.call(this, data, loader);
  }
  _validateNextcycleLoader(/** @type {any} */ data, /** @type {any} */ loader) {
    return _validateNextcycleLoaderImpl.call(this, data, loader);
  }
  _validateCheckpointLoader(/** @type {any} */ data, /** @type {any} */ loader) {
    return _validateCheckpointLoaderImpl.call(this, data, loader);
  }
  _validateLoaderMenuKind(/** @type {any} */ data, /** @type {any} */ loader, /** @type {any} */ flags) {
    return _validateLoaderMenuKindImpl.call(this, data, loader, flags);
  }
  _validateOriginLoader(/** @type {any} */ data, /** @type {any} */ loader) {
    return _validateOriginLoaderImpl.call(this, data, loader);
  }
  _validateLoaderTarget(/** @type {any} */ data, /** @type {any} */ loader, /** @type {any} */ flags) {
    return _validateLoaderTargetImpl.call(this, data, loader, flags);
  }
  _validateLoaderMapTarget(/** @type {any} */ data, /** @type {any} */ loader, /** @type {any} */ flags) {
    return _validateLoaderMapTargetImpl.call(this, data, loader, flags);
  }
  _validateLoaderMiniTarget(/** @type {any} */ data, /** @type {any} */ loader) {
    return _validateLoaderMiniTargetImpl.call(this, data, loader);
  }
  _loaderOwnsDrainedEvent(/** @type {any} */ data) {
    return _loaderOwnsDrainedEventImpl.call(this, data);
  }
  throwIfBlocked() {
    return throwIfBlockedImpl.call(this);
  }
  endEventToIdle(idleDrain = false) {
    return endEventToIdleImpl.call(this, idleDrain);
  }
  decodeFunction(/** @type {any} */ map, /** @type {any} */ funcId) {
    return decodeFunctionImpl.call(this, map, funcId);
  }
  evaluateCondition(/** @type {any} */ node, /** @type {any} */ chunkId) {
    return evaluateConditionImpl.call(this, node, chunkId);
  }
  applyApprovedSideEffect(/** @type {any} */ entry, /** @type {any} */ ins) {
    return applyApprovedSideEffectImpl.call(this, entry, ins);
  }
  _approvedSideEffectSuppressed(/** @type {any} */ side) {
    return _approvedSideEffectSuppressedImpl.call(this, side);
  }
  _applyApprovedDoorSideEffect(/** @type {any} */ side, /** @type {any} */ map, /** @type {any} */ entry, /** @type {any} */ ins) {
    return _applyApprovedDoorSideEffectImpl.call(this, side, map, entry, ins);
  }
  _applyApprovedZoneSideEffect(/** @type {any} */ side, /** @type {any} */ entry, /** @type {any} */ ins) {
    return _applyApprovedZoneSideEffectImpl.call(this, side, entry, ins);
  }
  _onPostDrainBeforeMapLoad(/** @type {any} */ idleDrain) {
    return /** @type {any} */ (_onPostDrainBeforeMapLoadImpl).call(this, idleDrain);
  }
  _onPostDrainMapLoad(/** @type {any} */ target) {
    return /** @type {any} */ (_onPostDrainMapLoadImpl).call(this, target);
  }
  presentPendingTimerExpiry() {
    return presentPendingTimerExpiryImpl.call(this);
  }
  takeHeldAcquisition() {
    return takeHeldAcquisitionImpl.call(this);
  }
  presentHeldAcquisition() {
    return /** @type {any} */ (presentHeldAcquisitionImpl).call(this);
  }
  openAcquisitionPopup(/** @type {any} */ itemId) {
    return openAcquisitionPopupImpl.call(this, itemId);
  }
  fireYieldAction(/** @type {any} */ action) {
    return fireYieldActionImpl.call(this, action);
  }
  _fireYieldOp19(/** @type {any} */ miniId) {
    return _fireYieldOp19Impl.call(this, miniId);
  }
  _fireYieldOp20(/** @type {any} */ eventId) {
    return _fireYieldOp20Impl.call(this, eventId);
  }
  progressCamera() {
    return progressCameraImpl.call(this);
  }
  finishCameraInstant() {
    return finishCameraInstantImpl.call(this);
  }
  tickNativeAlpha(/** @type {any} */ alpha, /** @type {any} */ dx, floor = 0) {
    return /** @type {any} */ (tickNativeAlphaImpl).call(this, alpha, dx, floor);
  }
  progressFade() {
    return progressFadeImpl.call(this);
  }
  progressScreenAlpha() {
    return progressScreenAlphaImpl.call(this);
  }
  progressShake() {
    return progressShakeImpl.call(this);
  }
  completeNativeMapCover(/** @type {any} */ fx) {
    return completeNativeMapCoverImpl.call(this, fx);
  }
  progressMapFx() {
    return progressMapFxImpl.call(this);
  }
  progressFocus() {
    return progressFocusImpl.call(this);
  }
  _progressFocusMove(/** @type {any} */ focus) {
    return _progressFocusMoveImpl.call(this, focus);
  }
  _progressFocusDirect(/** @type {any} */ focus) {
    return _progressFocusDirectImpl.call(this, focus);
  }
  _progressFocusHold(/** @type {any} */ focus) {
    return _progressFocusHoldImpl.call(this, focus);
  }
  _progressFocusCancel(/** @type {any} */ focus) {
    return _progressFocusCancelImpl.call(this, focus);
  }
  finishFocusInstant() {
    return finishFocusInstantImpl.call(this);
  }
  progressCursor() {
    return progressCursorImpl.call(this);
  }
  finishCursorInstant() {
    return finishCursorInstantImpl.call(this);
  }
  progressTitle() {
    return progressTitleImpl.call(this);
  }
  execute(/** @type {any} */ entry, /** @type {any} */ ins) {
    return executeImpl.call(this, entry, ins);
  }
  _execOp33ObjectShow(/** @type {any} */ entry, /** @type {any} */ ins, /** @type {any} */ operands) {
    return _execOp33ObjectShowImpl.call(this, entry, ins, operands);
  }
  _execSkipCoverArm(/** @type {any} */ entry, /** @type {any} */ opcode, /** @type {any} */ packed) {
    return _execSkipCoverArmImpl.call(this, entry, opcode, packed);
  }
  _op33SpriteKind(/** @type {any} */ entry, /** @type {any} */ ins, /** @type {any} */ rawKind, /** @type {any} */ index, /** @type {any} */ visible) {
    return _op33SpriteKindImpl.call(this, entry, ins, rawKind, index, visible);
  }
  _execOp44ScreenAlpha(/** @type {any} */ entry, /** @type {any} */ operands) {
    return /** @type {any} */ (_execOp44ScreenAlphaImpl).call(this, entry, operands);
  }
  _op44InitialAlpha(/** @type {any} */ toScene, /** @type {any} */ floor) {
    return _op44InitialAlphaImpl.call(this, toScene, floor);
  }
  clearSameProfileRows(/** @type {any} */ row) {
    return clearSameProfileRowsImpl.call(this, row);
  }
  characterPopupTitle(/** @type {any} */ row) {
    return characterPopupTitleImpl.call(this, row);
  }
  resolveSharedObject(/** @type {any} */ kind, /** @type {any} */ index) {
    return resolveSharedObjectImpl.call(this, kind, index);
  }
  startFocusMove(/** @type {any} */ target) {
    return startFocusMoveImpl.call(this, target);
  }
  clampCursorTarget(/** @type {any} */ x, /** @type {any} */ y) {
    return clampCursorTargetImpl.call(this, x, y);
  }
  applyScriptedCursorDelta(/** @type {any} */ view, /** @type {any} */ dx, /** @type {any} */ dy, /** @type {any} */ axes = ['x', 'y']) {
    return applyScriptedCursorDeltaImpl.call(this, view, dx, dy, axes);
  }
  _applyScriptedCursorAxis(/** @type {any} */ ctx) {
    return _applyScriptedCursorAxisImpl.call(this, ctx);
  }
  refreshNativeCursorContact(cursor = this.game.cursor, checkEdge = true) {
    return refreshNativeCursorContactImpl.call(this, cursor, checkEdge);
  }
  progressCursorCamera() {
    return progressCursorCameraImpl.call(this);
  }
  dropScriptedGestureCameraTarget() {
    return dropScriptedGestureCameraTargetImpl.call(this);
  }
  moveCursorImmediate(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ kind) {
    return moveCursorImmediateImpl.call(this, x, y, kind);
  }
  startCursorGlide(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ kind) {
    return startCursorGlideImpl.call(this, x, y, kind);
  }
  startCamera(/** @type {any} */ kind, /** @type {any} */ target, /** @type {any} */ operands) {
    return startCameraImpl.call(this, kind, target, operands);
  }
  startText(/** @type {any} */ opcode, /** @type {any} */ operands, /** @type {any} */ diag) {
    return startTextImpl.call(this, opcode, operands, diag);
  }
  blockOnSpriteMode(/** @type {any} */ mode, /** @type {any} */ _diag = undefined) {
    return /** @type {any} */ (blockOnSpriteModeImpl).call(this, mode, _diag);
  }
  spriteFrameCount(/** @type {any} */ spriteId, /** @type {any} */ seq, /** @type {any} */ diag) {
    return spriteFrameCountImpl.call(this, spriteId, seq, diag);
  }
  servedChoiceLabel(/** @type {any} */ textId, /** @type {any} */ diag) {
    return servedChoiceLabelImpl.call(this, textId, diag);
  }

  static deserialize(/** @type {any} */ data, /** @type {any} */ {
    mapsJson, maps, spritesJson, sprites, imageDimensions,
    nativeRandom = pack1NativeRandom, patchMode, policy, onPatchFired,
  } = {}) {
    if (data === null || typeof data !== 'object' || data.version !== VM_VERSION) {
      throw new TypeError(`GameSession.deserialize: unsupported version ${data?.version ?? 'missing'}`);
    }
    const session = new GameSession({
      mapsJson: mapsJson ?? maps,
      spritesJson: spritesJson ?? sprites,
      imageDimensions,
      nativeRandom,
      patchMode,
      policy,
      onPatchFired,
    });
    session.game = restoreState(data.game);
    session.validateRunBanks();
    session.effects = [];
    session.mapId = data.mapId;
    const map = session.mapsById.get(session.mapId);
    const maplessLoaderOk = isDeserializeMaplessLoaderOk(session.gamePack.id, data);
    if (map === undefined && !maplessLoaderOk) {
      throw new RangeError(`GameSession.deserialize: unknown map ${session.mapId} in save data`);
    }
    session._restoreFuncQueue(data, map);
    session.validateWaitPayload(data);
    session._restoreSerializedFields(data);
    session.error = null;
    return session;
  }

  static importCheckpoint(/** @type {any} */ data, /** @type {any} */ {
    mapsJson, maps, spritesJson, sprites, imageDimensions, profile, characterData,
    nativeRandom = pack1NativeRandom, nativeUseData, deferLoader = false,
    patchMode, policy, onPatchFired,
  } = {}) {
    const validated = validateCheckpointFields(data);
    const session = new GameSession({
      mapsJson: mapsJson ?? maps,
      spritesJson: spritesJson ?? sprites,
      imageDimensions,
      nativeRandom,
      nativeUseData,
      patchMode,
      policy,
      onPatchFired,
      ...(profile !== undefined && profile !== null ? { profile } : {}),
      ...(characterData !== undefined && characterData !== null ? { characterData } : {}),
    });
    const carriedUseData = [...session.game.useData];
    session.game = createGameState({ clearCount: data.route });
    // Approved ROP1-B129 (S11-02, round 14): the port starts Continue from the reset tuple.
    // Strict-original (B129 off): Continue never reads a tuple from the
    // save record — native saves re-enabled at {0,0,0} regardless of the
    // tuple held at save time — so the process tuple carried into
    // construction (cold {0,0,0} or the warm runtime tuple) survives the
    // fresh game state instead.
    if (session.patchEnabled('ROP1-B129')) {
      initUseData(session.game);
      session.firePatch('ROP1-B129', 'vm.importCheckpoint');
    } else {
      session.game.useData = copyNativeUseData(carriedUseData);
    }
    session.game.eventBytes = validated.eventBytes;
    session.game.underBytes = validated.underBytes;
    session.game.charBytes = validated.charBytes;
    session.game.questBytes = validated.questBytes;
    session.game.keywordBytes = validated.keywordBytes;
    session.game.minimapBytes = validated.minimapBytes;
    session.game.npcSwitches = validated.npc;
    session.game.itemSlots = [...data.inventory];
    session.game.timer = { ...data.timer };
    session.game.statusChanged = data.statusChanged === true;
    session.effects = [];
    session.resetTransient();
    if (data.pendingAcquisitions != null) {
      session.pendingAcquisitions = copyPendingAcquisitions(data.pendingAcquisitions, 'GameSession.importCheckpoint');
    }
    session.effects.push({ type: 'checkpointLoad', mapId: data.mapId, route: data.route, timerRemainingMs: data.timerRemainingMs ?? null });
    if (session.gamePack.id === 1 && deferLoader) {
      if (!Number.isInteger(data.mapId) || !session.mapsById.has(data.mapId)) {
        session.halt({ message: `Game: unknown map ${data.mapId}`, mapId: data.mapId, chunkId: null });
      }
      session.pendingLoader = { kind: 6, reason: 'checkpoint-load', originMapId: null, targetMapId: data.mapId };
      session.wait = 'loader';
    } else {
      session.enterMap(data.mapId);
    }
    return session;
  }

  // ---- self-contained guard/idle methods (verified by tests/pause-swap-reset-host.test.js) ----

  get busy() { return this.core.isBusy(); }
  getProfile() { return this.core.getProfile(); }
  exportProfile() { return this.core.exportProfile(); }
  canStartNewCycle() { return this.core.canStartNewCycle(); }
  hasEnding(/** @type {any} */ id) { return this.core.hasEnding(id); }
  resetTransient() { return this.core.resetTransient(); }
  loadMap(/** @type {any} */ mapId) { return this.core.loadMap(mapId); }
  enterMap(/** @type {any} */ mapId) { return this.core.enterMap(mapId); }
  initCamera(/** @type {any} */ map, /** @type {any} */ mapId) { return this.core.initCamera(map, mapId); }
  tick() { return this.core.tick(); }
  tickSkipping() { return this.core.tickSkipping(); }
  setSkipEvent(/** @type {any} */ flag) { return this.core.setSkipEvent(flag); }
  isSkipping() { return this.core.isSkipping(); }
  cutDelay() { return this.core.cutDelay(); }
  didRender() { return this.core.didRender(); }
  advanceFrame() { return this.didRender(); }
  advanceDialogue() { return this.core.advanceDialogue(); }
  dismissPopup() { return this.core.dismissPopup(); }
  beginSelectConfirm(/** @type {any} */ index, /** @type {any} */ expectedId) { return this.core.beginSelectConfirm(index, expectedId); }
  finishSelectResume(/** @type {any} */ expectedId) { return this.core.finishSelectResume(expectedId); }
  respondSelect(/** @type {any} */ index) { return this.core.respondSelect(index); }
  dispatchEvent(/** @type {any} */ triggerType, /** @type {any} */ eventId) { return this.core.dispatchEvent(triggerType, eventId); }
  inspect(/** @type {any} */ eventId) { return this.core.inspect(eventId); }
  moveEdge(/** @type {any} */ edge) { return this.core.moveEdge(edge); }
  notifyStatusChanged() { return this.core.notifyStatusChanged(); }
  selectUseSlot(/** @type {any} */ slot) { return this.core.selectUseSlot(slot); }
  setUseCursorIndex(/** @type {any} */ index) { return this.core.setUseCursorIndex(index); }
  clearUseData() { return this.core.clearUseData(); }
  selectUseChar(/** @type {any} */ charId) { return this.core.selectUseChar(charId); }
  drainEffects() { return this.core.drainEffects(); }
  snapshot() { return this.core.snapshot(); }
  serialize() { return this.core.serialize(); }
  validateRunBanks() { return this.core.validateRunBanks(); }
  validateWaitPayload(/** @type {any} */ data) { return this.core.validateWaitPayload(data); }
  exportCheckpoint(/** @type {any} */ opts) { return this.core.exportCheckpoint(opts); }
  evaluateAndQueue(/** @type {any} */ map, /** @type {any} */ chunk, /** @type {any} */ chunkId) { return this.core.evaluateAndQueue(map, chunk, chunkId); }
  eventWouldFire(/** @type {any} */ eventId) { return this.core.eventWouldFire(eventId); }
  evalList(/** @type {any} */ nodes, /** @type {any} */ queue, /** @type {any} */ chunkId) { return this.core.evalList(nodes, queue, chunkId); }
  doorSlot(/** @type {any} */ index, /** @type {any} */ diag) { return this.core.doorSlot(index, diag); }
  pump(/** @type {any} */ startEvent = undefined, /** @type {any} */ idleDrain = undefined) { return this.core.pump(startEvent, idleDrain); }
  postDrain(/** @type {any} */ idleDrain = undefined) { return this.core.postDrain(idleDrain); }
  releaseFinishedSprite() { return this.core.releaseFinishedSprite(); }
  moveCenter(/** @type {any} */ force = undefined) { return this.core.moveCenter(force); }
  mapString(/** @type {any} */ textId, /** @type {any} */ diag) { return this.core.mapString(textId, diag); }
  halt(/** @type {any} */ info) { return this.core.halt(info); }
}
