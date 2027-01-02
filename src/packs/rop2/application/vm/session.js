// @ts-check
/** Canonical Pack 2 VM session class; methods delegate to extracted helpers in this directory. */
import { extendRoP2State } from '../../domain/state.js';
import { createRoP2Core } from './core-factory.js';
import { PackError } from '../../../../platform/primitives/errors.js';
import {
  _initRop2CoreFieldsImpl,
  _initRop2SessionFieldsImpl,
  _initRop2EffectFieldsImpl,
  _initHostClockFieldsImpl,
  resetTransientImpl,
  _camCtxImpl,
  getRoomCameraImpl,
  setRoomCameraImpl,
  getRoomCursorImpl,
  clearRoomCursorRecenteredImpl,
  setRoomCursorImpl,
  enterMapImpl,
  _enterMapResetRunStateImpl,
  _enterMapResetEffectsImpl,
  _enterMapResetCameraImpl,
  _applyLoaderReplaysImpl,
} from './lifecycle.js';
import {
  decodeFunctionImpl,
  evaluateAndQueueImpl,
  evaluateConditionImpl,
  executeImpl,
  _objSetMotion2Impl,
  _setSwitchReturnImpl,
  _setSwitchEndOnRoP2Impl,
  _writeDrawEffectByteImpl,
  _parkCameraArmImpl,
  _parkCursorArmImpl,
  _openRoP2PopupImpl,
  _execOp31AcquireImpl,
  _execOp32AcquireImpl,
  deliverPendingPickupImpl,
} from './execution.js';
import {
  _accrueOp70PlaytimeTailImpl,
  _timerOffRoP2Impl,
  accruePlayTimeImpl,
  accrueChapterTimeImpl,
  _computeTimerPauseExtraImpl,
  pauseGameTimerImpl,
  setWallClockNowImpl,
  _sampleWallClockNowImpl,
  lastClockAnchorsImpl,
  clearRoomTimerRenderPrechargeImpl,
  clearHostClockPrechargesImpl,
  notePlaytimeMidFrameOffsetImpl,
  noteSelectMidFrameOffsetImpl,
  noteChapterMidFrameOffsetImpl,
  pausePlayTimeImpl,
  _consumeRoomTimerPrechargeImpl,
  _advanceClockResumeImpl,
  _advanceClockPrePollImpl,
  advanceGameClockImpl,
  pollRoomTimerImpl,
  _pollRoomTimerRenderExtraImpl,
  _applyRoomTimerElapsedImpl,
  _roomTimerWrappedClockImpl,
  pollTimerImpl,
  takeTimerExpiryPaintImpl,
  roomTimerPaintRemainMsImpl,
  _fireRoP2TimerExpiryImpl,
  fireTimerExpiryImpl,
  worldInputEnabledImpl,
} from './clocks.js';
import {
  tickImpl,
  _tickInnerImpl,
  _tickFrameTailImpl,
  _tickResumeClocksImpl,
  _tickAccruePlaytimeImpl,
  _tickChapterClockImpl,
  _tickRoomCameraFrameImpl,
  _tickScreenFxWaitImpl,
  _tickScreenFxSkyImpl,
  _tickScreenFxCursorImpl,
  _tickScreenFxMapFadeImpl,
  _tickScreenFxGenericImpl,
  _tickResumeAfterPumpImpl,
  _tickTitleWaitImpl,
  _tickLoaderWaitImpl,
  _tickTailImpl,
  _applyTickPlaytimeImpl,
  _tickUdadaWaitImpl,
  _serviceDestinationEventRenderImpl,
  _serviceDestUdadaImpl,
  _serviceDestTitleImpl,
  _serviceDestScreenFxImpl,
} from './tick.js';
import {
  _resetEvtSprOnMapLoadImpl,
  _findReusableEvtSprSlotImpl,
  loadEvtSprImpl,
  changeMotEvtSprImpl,
  freeEvtSprIdxImpl,
  stepUdadaImpl,
  freeAllEvtSprImpl,
  loadFocusLineImpl,
  freeFocusLineImpl,
  stepFocusLineImpl,
  setMapDeleteImpl,
  setMosaicImpl,
  setPToneImpl,
  setMapFadeInOutImpl,
  setBlindImpl,
  setCircleOnOffImpl,
  setMapReverseImpl,
  setCoverImpl,
  setEffFlashImpl,
  setPinLightImpl,
  setEffShakeImpl,
  setEffShakeMoveImpl,
  setToneAlphaImpl,
} from './sprites-effects.js';
import {
  _cameraCountDownImpl,
  _stepToneAlphaImpl,
  _cameraTerminImpl,
  stepMapFadeImpl,
  finishMapFadeImpl,
  finishMapFadeInstantImpl,
  stepCameraFxImpl,
  finishCameraFxInstantImpl,
  _drawMapPostPassImpl,
  _camFxViewImpl,
  stepScreenFxImpl,
  finishScreenFxInstantImpl,
  finishPtoneImpl,
  stepPtoneLevelImpl,
  finishMosaicImpl,
  stepMosaicLevelImpl,
  stepEvtSprSlotsImpl,
} from './screen-fx.js';
import {
  cutDelayImpl,
  isTalkStateImpl,
  advanceEvtSprFrameImpl,
  advanceDialogueImpl,
  dismissPopupImpl,
  respondSelectImpl,
  tickNormalImpl,
  _isMovieSkipStopPopupImpl,
  _servicePendingMinigameImpl,
  tickSkippingImpl,
  dispatchEventImpl,
  endEventToIdleImpl,
  moveEdgeImpl,
  releaseFaceSlotsImpl,
  setPrintPDirImpl,
  setTextBoxWithFaceImpl,
  faceFrameImpl,
  postDrainImpl,
  inspectImpl,
} from './waits.js';
import {
  advanceGameTimeImpl,
  _clampSelectWallDeltaImpl,
  _selectRenderHeadImpl,
  _selectTimerPausedStepImpl,
  _selectTimerCreationStepImpl,
  _selectTimerRunningStepImpl,
  _drawRoP2SelectTimerImpl,
  _advanceSelectClockNegativeImpl,
  advanceSelectClockImpl,
  stepMainFrameImpl,
  preStepMainFrameForEventSliceImpl,
  clearPreSteppedMainFrameImpl,
  _commitRoP2SelectTimeoutImpl,
  moveSelectCursorImpl,
  pickSelectRowImpl,
  foldSelectTimerWallImpl,
  setSelectTimerPausedImpl,
} from './select-clock.js';
import {
  ensureRop2AnswersImpl,
  minigameCreateCtxImpl,
  mapStringSafeImpl,
  setItemCursorImpl,
  selectUseSlotImpl,
  charMenuRosterImpl,
  gameMenuCharRosterImpl,
  charMenuSelectImpl,
  beginSelectConfirmImpl,
  resolveMinigameImpl,
  resolveGameOverImpl,
  _applyRoP2TimeGameOverResetImpl,
  resolveCreditsImpl,
  combineSlotsImpl,
  _combineSlotsValidateImpl,
  _combineSlotsCheckRecipeImpl,
  _combineSlotsResultsImpl,
  _armMergedItemCursorImpl,
  disassembleSlotImpl,
  _disassembleSlotValidateImpl,
} from './inventory-minigame.js';
import {
  exportProfileImpl,
  getRoP2SmsAgreeCountImpl,
  setRoP2SmsAgreeCountImpl,
  getRoP2OptionsImpl,
  setRoP2OptionsImpl,
  importRoP2ProfileImpl,
  hasEndingImpl,
  canStartNewCycleImpl,
  validateRunBanksImpl,
  exportCheckpointImpl,
  _npcBankFromLegacyContainerImpl,
  _exportRunStateImpl,
  _importRunStateImpl,
  snapshotImpl,
  _clampLoadedRunTimersImpl,
  importCheckpointImpl,
  _importCheckpointValidateImpl,
  _armLoadedCheckpointTimerImpl,
  _settleImportedEntryImpl,
  _finishImportedCheckpointImpl,
} from './checkpoint.js';

export class Rop2GameSession {
  /** @type {any} */ _activeWallNowFn;
  /** @type {any} */ _chapterMidFrameOffsetMs;
  /** @type {any} */ _evtSprOrder;
  /** @type {any} */ _evtSprSeq;
  /** @type {any} */ _frameHeadAt;
  /** @type {any} */ _hostWallNowFn;
  /** @type {any} */ _lastCallClockAnchors;
  /** @type {any} */ _lastTimerPollDispatched;
  /** @type {any} */ _lastTimerPollRemainMs;
  /** @type {any} */ _loaderReplay;
  /** @type {any} */ _mainFramePreStepped;
  /** @type {any} */ _minigameResumedTimerThisCall;
  /** @type {any} */ _objMotionGen;
  /** @type {any} */ _playtimeMidFrameOffsetMs;
  /** @type {any} */ _playtimePausedByModal;
  /** @type {any} */ _preSteppedFrameTail;
  /** @type {any} */ _roomTimerPaintRemainMs;
  /** @type {any} */ _roomTimerRenderPrechargedMs;
  /** @type {any} */ _rop2Text;
  /** @type {any} */ _selectMidFrameOffsetMs;
  /** @type {any} */ _selectRenderPrechargedMs;
  /** @type {any} */ _skipDrain;
  /** @type {any} */ _timerArmGen;
  /** @type {any} */ _timerExpiryPaint;
  /** @type {any} */ camFx;
  /** @type {any} */ core;
  /** @type {any} */ cursorBlock;
  /** @type {any} */ cursorItem;
  /** @type {any} */ cursorMoveWait;
  /** @type {any} */ delayTicks;
  /** @type {any} */ dialogue;
  /** @type {any} */ effects;
  /** @type {any} */ endingLayout;
  /** @type {any} */ entrySettle;
  /** @type {any} */ error;
  /** @type {any} */ ev45a;
  /** @type {any} */ evtSpr;
  /** @type {any} */ evtSprCount;
  /** @type {any} */ evtSprFlag;
  /** @type {any} */ evtSprResolver;
  /** @type {any} */ faceEnterGen;
  /** @type {any} */ faceSlots;
  /** @type {any} */ fgiRgb;
  /** @type {any} */ focusLine;
  /** @type {any} */ focusLineResolver;
  /** @type {any} */ funcQueue;
  /** @type {any} */ game;
  /** @type {any} */ gameFrameCount;
  /** @type {any} */ gamePack;
  /** @type {any} */ gameTimeMs;
  /** @type {any} */ imageDims;
  /** @type {any} */ loaderGeneration;
  /** @type {any} */ mapDelete;
  /** @type {any} */ mapFade;
  /** @type {any} */ mapFadeWait;
  /** @type {any} */ mapId;
  /** @type {any} */ mapsById;
  /** @type {any} */ minigameBackImgIdx;
  /** @type {any} */ minigameSlot;
  /** @type {any} */ mosaic;
  /** @type {any} */ nativeWaitAck;
  /** @type {any} */ objShow;
  /** @type {any} */ onSelectCommitKey;
  /** @type {any} */ onSetItemCursor;
  /** @type {any} */ onTimerAlarm;
  /** @type {any} */ op21HandoffFrame;
  /** @type {any} */ patchPolicy;
  /** @type {any} */ pendingEventDispatch;
  /** @type {any} */ pendingLoader;
  /** @type {any} */ pendingMapId;
  /** @type {any} */ pendingMinigame;
  /** @type {any} */ pendingRequest;
  /** @type {any} */ playTimePaused;
  /** @type {any} */ popup;
  /** @type {any} */ printPDir;
  /** @type {any} */ profile;
  /** @type {any} */ ptone;
  /** @type {any} */ rng;
  /** @type {any} */ rop2Options;
  /** @type {any} */ rop2RoomId;
  /** @type {any} */ screenFx;
  /** @type {any} */ scriptGeometry;
  /** @type {any} */ select;
  /** @type {any} */ selectRetiredThisFrame;
  /** @type {any} */ skipping;
  /** @type {any} */ sky;
  /** @type {any} */ skyHoldByte;
  /** @type {any} */ skyWait;
  /** @type {any} */ textDsc;
  /** @type {any} */ textFaceByte;
  /** @type {any} */ wait;

  /** @param {any} [options] */
  constructor(options = {}) {
    this.core = createRoP2Core(this, options); this.resetTransient();
    if (!this.gamePack || this.gamePack.id !== 2) {
      throw new TypeError('Rop2GameSession: requires the RoP2 pack (gamePack.id === 2)');
    }
    this._initRop2CoreFields(options);
    extendRoP2State(this.game);
    this._initRop2SessionFields();
    this._initRop2EffectFields(options);
    this._initHostClockFields();
  }

  _initRop2CoreFields(/** @type {any} */ options) { return _initRop2CoreFieldsImpl.call(this, options); }
  _initRop2SessionFields() { return _initRop2SessionFieldsImpl.call(this); }
  _initRop2EffectFields(/** @type {any} */ options) { return _initRop2EffectFieldsImpl.call(this, options); }
  _initHostClockFields() { return _initHostClockFieldsImpl.call(this); }
  resetTransient() { return resetTransientImpl.call(this); }
  _camCtx() { return _camCtxImpl.call(this); }
  getRoomCamera() { return getRoomCameraImpl.call(this); }
  setRoomCamera(/** @type {any} */ x, /** @type {any} */ y) { return setRoomCameraImpl.call(this, x, y); }
  getRoomCursor() { return getRoomCursorImpl.call(this); }
  clearRoomCursorRecentered() { return clearRoomCursorRecenteredImpl.call(this); }
  setRoomCursor(/** @type {any} */ x, /** @type {any} */ y) { return setRoomCursorImpl.call(this, x, y); }
  enterMap(/** @type {any} */ mapId) { return enterMapImpl.call(this, mapId); }
  _enterMapResetRunState(/** @type {any} */ mapId) { return _enterMapResetRunStateImpl.call(this, mapId); }
  _enterMapResetEffects() { return _enterMapResetEffectsImpl.call(this); }
  _enterMapResetCamera(/** @type {any} */ scene) { return _enterMapResetCameraImpl.call(this, scene); }
  _applyLoaderReplays() { return _applyLoaderReplaysImpl.call(this); }

  decodeFunction(/** @type {any} */ map, /** @type {any} */ funcId) { return decodeFunctionImpl.call(this, map, funcId); }
  evaluateAndQueue(/** @type {any} */ map, /** @type {any} */ chunk, /** @type {any} */ chunkId) { return evaluateAndQueueImpl.call(this, map, chunk, chunkId); }
  evaluateCondition(/** @type {any} */ node, /** @type {any} */ chunkId) { return evaluateConditionImpl.call(this, node, chunkId); }
  execute(/** @type {any} */ entry, /** @type {any} */ ins) { return executeImpl.call(this, entry, ins); }
  _objSetMotion2(/** @type {any} */ kind, /** @type {any} */ index, /** @type {any} */ action, /** @type {any} */ hold) { return _objSetMotion2Impl.call(this, kind, index, action, hold); }
  _setSwitchReturn(/** @type {any} */ op) { return _setSwitchReturnImpl.call(this, op); }
  _setSwitchEndOnRoP2(/** @type {any} */ id) { return _setSwitchEndOnRoP2Impl.call(this, id); }
  _writeDrawEffectByte(/** @type {any} */ offset, /** @type {any} */ byte) { return _writeDrawEffectByteImpl.call(this, offset, byte); }
  _parkCameraArm() { return /** @type {any} */ (_parkCameraArmImpl).call(this); }
  _parkCursorArm() { return /** @type {any} */ (_parkCursorArmImpl).call(this); }
  _openRoP2Popup(/** @type {any} */ type, /** @type {any} */ fields, /** @type {any} */ { arg = -1 } = {}) { return _openRoP2PopupImpl.call(this, type, fields, { arg }); }
  _execOp31Acquire(/** @type {any} */ g, /** @type {any} */ packed) { return _execOp31AcquireImpl.call(this, g, packed); }
  _execOp32Acquire(/** @type {any} */ g, /** @type {any} */ operand, /** @type {any} */ entry = null) { return _execOp32AcquireImpl.call(this, g, operand, entry); }
  deliverPendingPickup() { return deliverPendingPickupImpl.call(this); }

  _accrueOp70PlaytimeTail(/** @type {any} */ g) { return _accrueOp70PlaytimeTailImpl.call(this, g); }
  _timerOffRoP2() { return /** @type {any} */ (_timerOffRoP2Impl).call(this); }
  accruePlayTime(/** @type {any} */ deltaMs) { return accruePlayTimeImpl.call(this, deltaMs); }
  accrueChapterTime(/** @type {any} */ deltaMs) { return accrueChapterTimeImpl.call(this, deltaMs); }
  _computeTimerPauseExtra(/** @type {any} */ clock, /** @type {any} */ t) { return _computeTimerPauseExtraImpl.call(this, clock, t); }
  pauseGameTimer(/** @type {any} */ flag, /** @type {any} */ clock = null) { return pauseGameTimerImpl.call(this, flag, clock); }
  setWallClockNow(/** @type {any} */ fn) { return setWallClockNowImpl.call(this, fn); }
  _sampleWallClockNow() { return _sampleWallClockNowImpl.call(this); }
  lastClockAnchors() { return lastClockAnchorsImpl.call(this); }
  clearRoomTimerRenderPrecharge() { return clearRoomTimerRenderPrechargeImpl.call(this); }
  clearHostClockPrecharges() { return clearHostClockPrechargesImpl.call(this); }
  notePlaytimeMidFrameOffset(/** @type {any} */ offsetMs) { return notePlaytimeMidFrameOffsetImpl.call(this, offsetMs); }
  noteSelectMidFrameOffset(/** @type {any} */ offsetMs) { return noteSelectMidFrameOffsetImpl.call(this, offsetMs); }
  noteChapterMidFrameOffset(/** @type {any} */ offsetMs) { return noteChapterMidFrameOffsetImpl.call(this, offsetMs); }
  pausePlayTime(/** @type {any} */ flag, /** @type {any} */ clock = null) { return pausePlayTimeImpl.call(this, flag, clock); }
  _consumeRoomTimerPrecharge(/** @type {any} */ deltaMs) { return _consumeRoomTimerPrechargeImpl.call(this, deltaMs); }
  _advanceClockResume(/** @type {any} */ deltaMs, /** @type {any} */ mode, /** @type {any} */ clock, /** @type {any} */ deferPoll) { return _advanceClockResumeImpl.call(this, deltaMs, mode, clock, deferPoll); }
  _advanceClockPrePoll(/** @type {any} */ mode, /** @type {any} */ prePollMs) { return _advanceClockPrePollImpl.call(this, mode, prePollMs); }
  advanceGameClock(/** @type {any} */ deltaMs, /** @type {any} */ mode = 0, /** @type {any} */ clock = null, /** @type {any} */ { now = null, prePollMs = 0, deferPoll = false } = {}) { return advanceGameClockImpl.call(this, deltaMs, mode, clock, { now, prePollMs, deferPoll }); }
  pollRoomTimer(/** @type {any} */ clock = null, /** @type {any} */ renderDeltaMs = 0, /** @type {any} */ { renderTail = false, allowPaused = false } = {}) { return pollRoomTimerImpl.call(this, clock, renderDeltaMs, { renderTail, allowPaused }); }
  _pollRoomTimerRenderExtra(/** @type {any} */ pausedAtEntry, /** @type {any} */ renderDeltaMs) { return _pollRoomTimerRenderExtraImpl.call(this, pausedAtEntry, renderDeltaMs); }
  _applyRoomTimerElapsed(/** @type {any} */ extraMs) { return _applyRoomTimerElapsedImpl.call(this, extraMs); }
  _roomTimerWrappedClock(/** @type {any} */ clock, /** @type {any} */ pausedAtEntry, /** @type {any} */ capture) { return _roomTimerWrappedClockImpl.call(this, clock, pausedAtEntry, capture); }
  pollTimer(/** @type {any} */ mode = 0, /** @type {any} */ clock = null, /** @type {any} */ { allowSignedExtra = false } = {}) { return pollTimerImpl.call(this, mode, clock, { allowSignedExtra }); }
  takeTimerExpiryPaint() { return takeTimerExpiryPaintImpl.call(this); }
  roomTimerPaintRemainMs() { return roomTimerPaintRemainMsImpl.call(this); }
  _fireRoP2TimerExpiry() { return _fireRoP2TimerExpiryImpl.call(this); }
  fireTimerExpiry() { return fireTimerExpiryImpl.call(this); }
  worldInputEnabled() { return worldInputEnabledImpl.call(this); }

  tick(/** @type {any} */ deltaMs = this.gamePack?.timer?.tickMs ?? 50, /** @type {any} */ clock = null, /** @type {any} */ { deferPoll = false, now = null, selectRenderMs = 0, frameHeadAt = this._frameHeadAt ?? 0 } = {}) { return tickImpl.call(this, deltaMs, clock, { deferPoll, now, selectRenderMs, frameHeadAt }); }
  _tickInner(/** @type {any} */ deltaMs = this.gamePack?.timer?.tickMs ?? 50, /** @type {any} */ clock = null, /** @type {any} */ { deferPoll = false, selectRenderMs = 0, frameHeadAt = this._frameHeadAt ?? 0 } = {}) { return _tickInnerImpl.call(this, deltaMs, clock, { deferPoll, selectRenderMs, frameHeadAt }); }
  _tickFrameTail() { return _tickFrameTailImpl.call(this); }
  _tickResumeClocks() { return /** @type {any} */ (_tickResumeClocksImpl).call(this); }
  _tickAccruePlaytime(/** @type {any} */ g, /** @type {any} */ d, /** @type {any} */ loaderReturnFrame, /** @type {any} */ resumePausedModalClock) { return _tickAccruePlaytimeImpl.call(this, g, d, loaderReturnFrame, resumePausedModalClock); }
  _tickChapterClock(/** @type {any} */ d, /** @type {any} */ resumePausedChapterTimer) { return _tickChapterClockImpl.call(this, d, resumePausedChapterTimer); }
  _tickRoomCameraFrame() { return _tickRoomCameraFrameImpl.call(this); }
  _tickScreenFxWait(/** @type {any} */ g) { return _tickScreenFxWaitImpl.call(this, g); }
  _tickScreenFxSky(/** @type {any} */ g) { return _tickScreenFxSkyImpl.call(this, g); }
  _tickScreenFxCursor(/** @type {any} */ g) { return _tickScreenFxCursorImpl.call(this, g); }
  _tickScreenFxMapFade(/** @type {any} */ g) { return _tickScreenFxMapFadeImpl.call(this, g); }
  _tickScreenFxGeneric(/** @type {any} */ g) { return _tickScreenFxGenericImpl.call(this, g); }
  _tickResumeAfterPump(/** @type {any} */ g, /** @type {any} */ forceTick = false) { return _tickResumeAfterPumpImpl.call(this, g, forceTick); }
  _tickTitleWait(/** @type {any} */ g) { return _tickTitleWaitImpl.call(this, g); }
  _tickLoaderWait() { return _tickLoaderWaitImpl.call(this); }
  _tickTail(/** @type {any} */ d, /** @type {any} */ frameTail, /** @type {any} */ clock, /** @type {any} */ { deferPoll, selectRenderMs, frameHeadAt }) { return _tickTailImpl.call(this, d, frameTail, clock, { deferPoll, selectRenderMs, frameHeadAt }); }
  _applyTickPlaytime(/** @type {any} */ g, /** @type {any} */ netPlayMs) { return _applyTickPlaytimeImpl.call(this, g, netPlayMs); }
  _tickUdadaWait() { return _tickUdadaWaitImpl.call(this); }
  _serviceDestinationEventRender() { return _serviceDestinationEventRenderImpl.call(this); }
  _serviceDestUdada() { return _serviceDestUdadaImpl.call(this); }
  _serviceDestTitle(/** @type {any} */ g) { return _serviceDestTitleImpl.call(this, g); }
  _serviceDestScreenFx(/** @type {any} */ _g) { return _serviceDestScreenFxImpl.call(this, _g); }

  _resetEvtSprOnMapLoad() { return _resetEvtSprOnMapLoadImpl.call(this); }
  _findReusableEvtSprSlot(/** @type {any} */ id) { return _findReusableEvtSprSlotImpl.call(this, id); }
  loadEvtSpr(/** @type {any} */ a, /** @type {any} */ b, /** @type {any} */ c, /** @type {any} */ d) { return loadEvtSprImpl.call(this, a, b, c, d); }
  changeMotEvtSpr(/** @type {any} */ a, /** @type {any} */ b, /** @type {any} */ c) { return changeMotEvtSprImpl.call(this, a, b, c); }
  freeEvtSprIdx(/** @type {any} */ id) { return freeEvtSprIdxImpl.call(this, id); }
  stepUdada() { return stepUdadaImpl.call(this); }
  freeAllEvtSpr() { return freeAllEvtSprImpl.call(this); }
  loadFocusLine() { return loadFocusLineImpl.call(this); }
  freeFocusLine() { return freeFocusLineImpl.call(this); }
  stepFocusLine() { return stepFocusLineImpl.call(this); }
  setMapDelete(/** @type {any} */ onByte, /** @type {any} */ param) { return setMapDeleteImpl.call(this, onByte, param); }
  setMosaic(/** @type {any} */ aByte, /** @type {any} */ bByte) { return setMosaicImpl.call(this, aByte, bByte); }
  setPTone(/** @type {any} */ operands) { return setPToneImpl.call(this, operands); }
  setMapFadeInOut(/** @type {any} */ onByte, /** @type {any} */ cByte, /** @type {any} */ nByte) { return setMapFadeInOutImpl.call(this, onByte, cByte, nByte); }
  setBlind(/** @type {any} */ onByte, /** @type {any} */ typeByte) { return setBlindImpl.call(this, onByte, typeByte); }
  setCircleOnOff(/** @type {any} */ onByte) { return setCircleOnOffImpl.call(this, onByte); }
  setMapReverse(/** @type {any} */ onByte) { return setMapReverseImpl.call(this, onByte); }
  setCover(/** @type {any} */ dirByte, /** @type {any} */ speedByte, /** @type {any} */ countByte) { return setCoverImpl.call(this, dirByte, speedByte, countByte); }
  setEffFlash(/** @type {any} */ countByte, /** @type {any} */ modeByte) { return setEffFlashImpl.call(this, countByte, modeByte); }
  setPinLight() { return setPinLightImpl.call(this); }
  setEffShake(/** @type {any} */ countByte) { return setEffShakeImpl.call(this, countByte); }
  setEffShakeMove(/** @type {any} */ axisByte, /** @type {any} */ durByte) { return setEffShakeMoveImpl.call(this, axisByte, durByte); }
  setToneAlpha(/** @type {any} */ operands) { return setToneAlphaImpl.call(this, operands); }

  _cameraCountDown() { return _cameraCountDownImpl.call(this); }
  _stepToneAlpha() { return _stepToneAlphaImpl.call(this); }
  _cameraTermin(/** @type {any} */ coveredSet) { return _cameraTerminImpl.call(this, coveredSet); }
  stepMapFade() { return stepMapFadeImpl.call(this); }
  finishMapFade(/** @type {any} */ level) { return finishMapFadeImpl.call(this, level); }
  finishMapFadeInstant() { return finishMapFadeInstantImpl.call(this); }
  stepCameraFx() { return stepCameraFxImpl.call(this); }
  finishCameraFxInstant() { return finishCameraFxInstantImpl.call(this); }
  _drawMapPostPass() { return _drawMapPostPassImpl.call(this); }
  _camFxView() { return _camFxViewImpl.call(this); }
  stepScreenFx() { return stepScreenFxImpl.call(this); }
  finishScreenFxInstant() { return finishScreenFxInstantImpl.call(this); }
  finishPtone(/** @type {any} */ p) { return finishPtoneImpl.call(this, p); }
  stepPtoneLevel(/** @type {any} */ p) { return stepPtoneLevelImpl.call(this, p); }
  finishMosaic(/** @type {any} */ m) { return finishMosaicImpl.call(this, m); }
  stepMosaicLevel(/** @type {any} */ m) { return stepMosaicLevelImpl.call(this, m); }
  stepEvtSprSlots(/** @type {any} */ pass = 0) { return stepEvtSprSlotsImpl.call(this, pass); }

  cutDelay() { return cutDelayImpl.call(this); }
  isTalkState() { return isTalkStateImpl.call(this); }
  advanceEvtSprFrame() { return advanceEvtSprFrameImpl.call(this); }
  advanceDialogue() { return advanceDialogueImpl.call(this); }
  dismissPopup() { return dismissPopupImpl.call(this); }
  respondSelect(/** @type {any} */ index) { return respondSelectImpl.call(this, index); }
  tickNormal() { return tickNormalImpl.call(this); }
  _isMovieSkipStopPopup() { return _isMovieSkipStopPopupImpl.call(this); }
  _servicePendingMinigame() { return /** @type {any} */ (_servicePendingMinigameImpl).call(this); }
  tickSkipping() { return tickSkippingImpl.call(this); }
  dispatchEvent(/** @type {any} */ triggerType, /** @type {any} */ eventId) { return dispatchEventImpl.call(this, triggerType, eventId); }
  endEventToIdle(/** @type {any} */ idleDrain = false) { return endEventToIdleImpl.call(this, idleDrain); }
  moveEdge(/** @type {any} */ edge) { return moveEdgeImpl.call(this, edge); }
  releaseFaceSlots() { return releaseFaceSlotsImpl.call(this); }
  setPrintPDir(/** @type {any} */ dir) { return setPrintPDirImpl.call(this, dir); }
  setTextBoxWithFace(/** @type {any} */ faceId, /** @type {any} */ name, /** @type {any} */ motion) { return setTextBoxWithFaceImpl.call(this, faceId, name, motion); }
  faceFrame(/** @type {any} */ { speaking = false, frameOdd = false } = {}) { return faceFrameImpl.call(this, { speaking, frameOdd }); }
  postDrain(/** @type {any} */ idleDrain = false) { return postDrainImpl.call(this, idleDrain); }
  inspect(/** @type {any} */ eventId) { return inspectImpl.call(this, eventId); }

  advanceGameTime(/** @type {any} */ deltaMs, /** @type {any} */ frameTail = undefined, /** @type {any} */ selectRenderMs = 0, /** @type {any} */ frameHeadAt = this._frameHeadAt ?? 0) { return advanceGameTimeImpl.call(this, deltaMs, frameTail, selectRenderMs, frameHeadAt); }
  _clampSelectWallDelta(/** @type {any} */ delta, /** @type {any} */ site, /** @type {any} */ detail) { return _clampSelectWallDeltaImpl.call(this, delta, site, detail); }
  _selectRenderHead(/** @type {any} */ frameHeadAt) { return _selectRenderHeadImpl.call(this, frameHeadAt); }
  _selectTimerPausedStep(/** @type {any} */ sel, /** @type {any} */ renderMs) { return _selectTimerPausedStepImpl.call(this, sel, renderMs); }
  _selectTimerCreationStep(/** @type {any} */ sel, /** @type {any} */ deltaMs, /** @type {any} */ renderMs, /** @type {any} */ frameHeadAt) { return _selectTimerCreationStepImpl.call(this, sel, deltaMs, renderMs, frameHeadAt); }
  _selectTimerRunningStep(/** @type {any} */ sel, /** @type {any} */ deltaMs, /** @type {any} */ renderMs, /** @type {any} */ frameHeadAt) { return _selectTimerRunningStepImpl.call(this, sel, deltaMs, renderMs, frameHeadAt); }
  _drawRoP2SelectTimer(/** @type {any} */ deltaMs, /** @type {any} */ { answered, renderMs = 0, frameHeadAt = this._frameHeadAt ?? 0, creation = false } = {}) { return _drawRoP2SelectTimerImpl.call(this, deltaMs, { answered, renderMs, frameHeadAt, creation }); }
  _advanceSelectClockNegative(/** @type {any} */ sel, /** @type {any} */ deltaMs, /** @type {any} */ consumePrecharge) { return _advanceSelectClockNegativeImpl.call(this, sel, deltaMs, consumePrecharge); }
  advanceSelectClock(/** @type {any} */ deltaMs, /** @type {any} */ { commit = true, consumePrecharge = false, ...opts } = {}) { return advanceSelectClockImpl.call(this, deltaMs, { commit, consumePrecharge, ...opts }); }
  stepMainFrame() { return stepMainFrameImpl.call(this); }
  preStepMainFrameForEventSlice() { return preStepMainFrameForEventSliceImpl.call(this); }
  clearPreSteppedMainFrame() { return clearPreSteppedMainFrameImpl.call(this); }
  _commitRoP2SelectTimeout() { return _commitRoP2SelectTimeoutImpl.call(this); }
  moveSelectCursor(/** @type {any} */ delta) { return moveSelectCursorImpl.call(this, delta); }
  pickSelectRow(/** @type {any} */ index) { return pickSelectRowImpl.call(this, index); }
  foldSelectTimerWall(/** @type {any} */ sinceFrameMs) { return foldSelectTimerWallImpl.call(this, sinceFrameMs); }
  setSelectTimerPaused(/** @type {any} */ flag) { return setSelectTimerPausedImpl.call(this, flag); }

  ensureRop2Answers() { return ensureRop2AnswersImpl.call(this); }
  minigameCreateCtx(/** @type {any} */ slot) { return minigameCreateCtxImpl.call(this, slot); }
  mapStringSafe(/** @type {any} */ textId) { return mapStringSafeImpl.call(this, textId); }
  setItemCursor(/** @type {any} */ item, /** @type {any} */ char = 0) { return setItemCursorImpl.call(this, item, char); }
  selectUseSlot(/** @type {any} */ slot) { return selectUseSlotImpl.call(this, slot); }
  charMenuRoster() { return charMenuRosterImpl.call(this); }
  gameMenuCharRoster(/** @type {any} */ { inGame = true } = {}) { return gameMenuCharRosterImpl.call(this, { inGame }); }
  charMenuSelect(/** @type {any} */ charId) { return charMenuSelectImpl.call(this, charId); }
  beginSelectConfirm(/** @type {any} */ index, /** @type {any} */ expectedId = undefined, /** @type {any} */ via = {}) { return beginSelectConfirmImpl.call(this, index, expectedId, via); }
  resolveMinigame(/** @type {any} */ pack) { return resolveMinigameImpl.call(this, pack); }
  resolveGameOver() { return resolveGameOverImpl.call(this); }
  _applyRoP2TimeGameOverReset() { return _applyRoP2TimeGameOverResetImpl.call(this); }
  resolveCredits() { return resolveCreditsImpl.call(this); }
  combineSlots(/** @type {any} */ slotHeld, /** @type {any} */ slotPartner, /** @type {any} */ recipe) { return combineSlotsImpl.call(this, slotHeld, slotPartner, recipe); }
  _combineSlotsValidate(/** @type {any} */ slotHeld, /** @type {any} */ slotPartner, /** @type {any} */ recipe) { return _combineSlotsValidateImpl.call(this, slotHeld, slotPartner, recipe); }
  _combineSlotsCheckRecipe(/** @type {any} */ recipe, /** @type {any} */ typeHeld, /** @type {any} */ typePartner) { return _combineSlotsCheckRecipeImpl.call(this, recipe, typeHeld, typePartner); }
  _combineSlotsResults(/** @type {any} */ recipe) { return _combineSlotsResultsImpl.call(this, recipe); }
  _armMergedItemCursor(/** @type {any} */ armed, /** @type {any} */ via) { return _armMergedItemCursorImpl.call(this, armed, via); }
  disassembleSlot(/** @type {any} */ slot, /** @type {any} */ row) { return disassembleSlotImpl.call(this, slot, row); }
  _disassembleSlotValidate(/** @type {any} */ slot, /** @type {any} */ row) { return _disassembleSlotValidateImpl.call(this, slot, row); }

  exportProfile() { return exportProfileImpl.call(this); }
  getRoP2SmsAgreeCount() { return getRoP2SmsAgreeCountImpl.call(this); }
  setRoP2SmsAgreeCount(/** @type {any} */ value) { return setRoP2SmsAgreeCountImpl.call(this, value); }
  getRoP2Options() { return getRoP2OptionsImpl.call(this); }
  setRoP2Options(/** @type {any} */ values, /** @type {any} */ opts = {}) { return setRoP2OptionsImpl.call(this, values, opts); }
  importRoP2Profile(/** @type {any} */ data) { return importRoP2ProfileImpl.call(this, data); }
  hasEnding(/** @type {any} */ id) { return hasEndingImpl.call(this, id); }
  canStartNewCycle() { return canStartNewCycleImpl.call(this); }
  validateRunBanks() { return validateRunBanksImpl.call(this); }
  exportCheckpoint(/** @type {any} */ opts = {}) { return exportCheckpointImpl.call(this, opts); }
  _npcBankFromLegacyContainer(/** @type {any} */ container) { return _npcBankFromLegacyContainerImpl.call(this, container); }
  _exportRunState() { return _exportRunStateImpl.call(this); }
  _importRunState(/** @type {any} */ saved) { return _importRunStateImpl.call(this, saved); }
  snapshot() { return snapshotImpl.call(this); }
  _clampLoadedRunTimers(/** @type {any} */ state, /** @type {any} */ timerLoadMs) { return _clampLoadedRunTimersImpl.call(this, state, timerLoadMs); }
  importCheckpoint(/** @type {any} */ data, /** @type {any} */ { timerLoadMs = 0 } = {}) { return importCheckpointImpl.call(this, data, { timerLoadMs }); }
  _importCheckpointValidate(/** @type {any} */ data) { return _importCheckpointValidateImpl.call(this, data); }
  _armLoadedCheckpointTimer(/** @type {any} */ state, /** @type {any} */ data, /** @type {any} */ timerLoadMs) { return _armLoadedCheckpointTimerImpl.call(this, state, data, timerLoadMs); }
  _settleImportedEntry(/** @type {any} */ mapId) { return _settleImportedEntryImpl.call(this, mapId); }
  _finishImportedCheckpoint(/** @type {any} */ data, /** @type {any} */ mapId) { return _finishImportedCheckpointImpl.call(this, data, mapId); }

  /** @param {any} isCurrentOwner @returns {any} */
  requestDialogueAdvance(isCurrentOwner) { return this.requestNativeWaitAck('dialogue', isCurrentOwner); }
  /** @param {any} isCurrentOwner @returns {any} */
  requestPopupDismiss(isCurrentOwner) { return this.requestNativeWaitAck('popup', isCurrentOwner); }
  hasPendingNativeWaitAck() { return this.nativeWaitAck != null; }

  /** @param {any} kind @param {any} isCurrentOwner @param {any} [service] @returns {any} */
  requestNativeWaitAck(kind, isCurrentOwner, service = null) {
    this.throwIfBlocked();
    if (typeof isCurrentOwner !== 'function') throw new TypeError('Native wait acknowledgement requires an owner guard');
    if (this.skipping || !isCurrentOwner() || this.nativeWaitAck != null) return false;
    if (!['dialogue', 'popup'].includes(kind) || this.wait !== kind || this.select !== null || (/** @type {any} */ (this))[kind] == null) {
      throw new PackError('ROP2_VM', `Native wait acknowledgement: invalid ${kind} owner (wait=${this.wait})`);
    }
    // EventMgr_isNtPopup accepts unsigned 0..3 in Pack 2 (@0x397bc cmp #3).
    if (kind === 'popup' && ![0, 1, 2, 3].includes(this.popup.type)) {
      throw new PackError('ROP2_VM', `Native wait acknowledgement: unsupported popup type ${this.popup.type}`);
    }
    this.nativeWaitAck = { kind, mapId: this.mapId, owner: (/** @type {any} */ (this))[kind], queueHead: this.funcQueue[0], isCurrentOwner, service };
    (/** @type {any} */ (this))[kind] = null;
    return true;
  }

  cancelNativeWaitAck() {
    const ack = this.nativeWaitAck;
    this.nativeWaitAck = null;
    if (ack?.kind === 'popup' && this.mapId === ack.mapId && this.wait === 'popup'
      && this.popup === null && this.funcQueue[0] === ack.queueHead) this.popup = ack.owner;
    if (ack?.kind === 'dialogue' && this.mapId === ack.mapId && this.wait === 'dialogue'
      && this.dialogue === null && this.funcQueue[0] === ack.queueHead) this.dialogue = ack.owner;
  }

  consumeNativeWaitAck() {
    const ack = this.nativeWaitAck;
    if (ack == null) return false;
    if (!this.nativeWaitAckIsCurrent()) { this.cancelNativeWaitAck(); return false; }
    this.nativeWaitAck = null;
    if (ack.kind === 'dialogue') this.dialogue = null;
    this.wait = null;
    this.pump();
    return true;
  }

  nativeWaitAckIsCurrent() {
    const ack = this.nativeWaitAck;
    return ack != null && this.mapId === ack.mapId && this.wait === ack.kind
      && this.funcQueue[0] === ack.queueHead && this.select === null
      && (ack.kind === 'dialogue' ? (this.dialogue === ack.owner || this.dialogue === null) : this.popup === null)
      && ack.isCurrentOwner();
  }

  // ---- core composition delegates (src/platform/event-vm/vm-core.js) ----

  get busy() { return this.core.isBusy(); }
  getProfile() { return this.core.getProfile(); }
  /** @param {any} mapId @returns {any} */
  loadMap(mapId) { return this.core.loadMap(mapId); }
  /** @param {any} opts @returns {any} */
  startNewGame(opts) { return this.core.startNewGame(opts); }
  /** @param {any} flag @returns {any} */
  setSkipEvent(flag) { return this.core.setSkipEvent(flag); }
  isSkipping() { return this.core.isSkipping(); }
  didRender() { return this.core.didRender(); }
  advanceFrame() { return this.didRender(); }
  /** @param {any} expectedId @returns {any} */
  finishSelectResume(expectedId) { return this.core.finishSelectResume(expectedId); }
  /** @param {any} kind @returns {any} */
  returnToMenu(kind) { return this.core.returnToMenu(kind); }
  notifyStatusChanged() { return this.core.notifyStatusChanged(); }
  /** @param {any} index @returns {any} */
  setUseCursorIndex(index) { return this.core.setUseCursorIndex(index); }
  clearUseData() { return this.core.clearUseData(); }
  /** @param {any} charId @returns {any} */
  selectUseChar(charId) { return this.core.selectUseChar(charId); }
  drainEffects() { return this.core.drainEffects(); }
  serialize() { return this.core.serialize(); }
  /** @param {any} data @returns {any} */
  validateWaitPayload(data) { return this.core.validateWaitPayload(data); }
  /** @param {any} map @param {any} mapId @returns {any} */
  initCamera(map, mapId) { return this.core.initCamera(map, mapId); }
  /** @param {any} nodes @param {any} queue @param {any} chunkId @returns {any} */
  evalList(nodes, queue, chunkId) { return this.core.evalList(nodes, queue, chunkId); }
  /** @param {any} eventId @returns {any} */
  eventWouldFire(eventId) { return this.core.eventWouldFire(eventId); }
  /** @param {any} index @param {any} diag @returns {any} */
  doorSlot(index, diag) { return this.core.doorSlot(index, diag); }
  /** @param {any} [startEvent] @param {any} [idleDrain] @returns {any} */
  pump(startEvent, idleDrain) { return this.core.pump(startEvent, idleDrain); }
  releaseFinishedSprite() { return this.core.releaseFinishedSprite(); }
  /** @param {any} force @returns {any} */
  moveCenter(force) { return this.core.moveCenter(force); }
  /** @param {any} textId @param {any} diag @returns {any} */
  mapString(textId, diag) { return this.core.mapString(textId, diag); }
  /** @param {any} info @returns {any} */
  halt(info) { return this.core.halt(info); }
  throwIfBlocked() { return this.core.throwIfBlocked(); }

}

/** Width cross-check between the route table and the opcode geometry. */
