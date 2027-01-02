// @ts-check
/** GameSession lifecycle methods extracted as session helpers (called with the session as this). */
import { STRICT_ORIGINAL_POLICY, getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';
import { getPack1ScriptOverlayConstants } from '../../../../platform/contracts/patch-overlays.js';
import { NativeDirectionKeyState } from '../../domain/native-direction-key.js';
import { VIEWPORT } from '../../../../platform/classic/opening.js';
import { setSwitchMiniMap, initUseData } from '../../../../platform/classic/state.js';
import { minimapAddress } from '../../../../platform/classic/minimap.js';
import { PackError } from '../../../../platform/primitives/errors.js';
import { NEW_GAME_MAP_ID, PATCH_STATE_CHANNELS, PATCH_STATE_PATHS, PATCH_VISUAL_CHANNELS, PATCH_VISUAL_PATHS } from './constants.js';
import { toSigned8 } from './shared.js';
import { TICK_NORMAL_HANDLERS } from './tick-handlers.js';

/** @this {any} */
export function _shouldStopSkipWhenCleared(/** @type {any} */ guard) {
  return this.gamePack.id === 1 && guard > 1;
}

// ---- Pack 1 PatchPolicy helpers ----

/** Active PatchPolicy for this session (`strict-original` for non-Pack-1 controls). */

/** @this {any} */
export function effectivePatchPolicy() {
  if (this.gamePack?.id !== 1) return STRICT_ORIGINAL_POLICY;
  return this.patchPolicy ?? getActivePatchPolicy();
}

/** True when approved patch `id` is active under the session's PatchPolicy. */

/** @this {any} */
export function patchEnabled(/** @type {any} */ id) {
  return this.effectivePatchPolicy().isEnabled(id);
}

/** Emit structured `patchFired` telemetry for an inline Pack 1 behavioral patch. */

/** @this {any} */
export function firePatch(/** @type {any} */ id, /** @type {any} */ site, /** @type {any} */ detail = null, visual = false) {
  // WEB-09: opcode 15 requests its receipt as B74. When B74 is off but
  // the aliased B12 correction is the one enabled, record B12 instead;
  // B74 keeps precedence when enabled, and the policy still filters
  // disabled ids (both-off records nothing).
  const receiptId = id === 'ROP1-B74' && site === 'vm.execute.op15'
    && this.gamePack?.id === 1
    && !this.patchEnabled('ROP1-B74') && this.patchEnabled('ROP1-B12')
    ? 'ROP1-B12' : id;
  this.effectivePatchPolicy().patchFired({
    id: receiptId,
    site,
    detail,
    channels: visual ? PATCH_VISUAL_CHANNELS : PATCH_STATE_CHANNELS,
    paths: visual ? PATCH_VISUAL_PATHS : PATCH_STATE_PATHS,
  });
}

// ---- Pack 1 transient & lifecycle hooks ----

/** @this {any} */
export function _resetPack1Transient() {
  this.nativeDialogueServiceCount = 0;
  this.nativeDialoguePaintReceipt = null;
  // Approved ROP1-B252 (S09-02): '#' armed in the choice phase-0 frame or
  // in the one-frame opcode-20 yield survives that event replacement.
  this.nativeSkipKeepReplace = false;
  // Host-owned transient GameFrame touch/key/OK presentation, never saved.
  this.nativeCursorInput = null;
  this.nativeDirectionKeys = this.gamePack.id === 1
    ? new NativeDirectionKeyState(this.effectivePatchPolicy()) : null;
  this.nativeCursorNeedsCheck = false;
  this.nativeCursorRoomActive = false;
  // Pack1 Cursor_moveX/Y option 1 reserves camera state 1 without effOn.
  this.cursorCameraTarget = null;
  if (this.gamePack.id === 1) this.pendingLoader = null;
  // Approved ROP1-B30 (S11-02): held acquisitions do not survive a new run.
  this.pendingAcquisitions = [];
  this.pendingTimerExpiry = false;
  // S02-01: the held expiry is bound to its origin map; it never crosses an opcode-25 load.
  this.pendingTimerExpiryMapId = null;
}

/** @this {any} */
export function _shouldRestoreNpcSwitches(/** @type {any} */ mapId) {
  // Approved ROP1-B151 (S02-01): GameData_setNpcObjectIdx 0x3c08c..0x3c098
  // restores the bank only for (int8)map <= 52 although setSwitchNpc 0x3baf8
  // stores every map; maps 100..118 own bank slots 416..567 of the 143-byte
  // _switchNPC bank (getMapSwitchNpc 0x3bae8), so the port restores those
  // too. Maps 53..99 keep the APK's skipped restore: their slots alias 5..51.
  const signedMapId = toSigned8(mapId);
  if (this.gamePack.id !== 1 || signedMapId <= 52) return true;
  if (signedMapId >= 100 && signedMapId <= 118 && this.patchEnabled('ROP1-B151')) {
    this.firePatch('ROP1-B151', 'vm.enterMap.npcRestore', { mapId });
    return true;
  }
  return false;
}

/** @this {any} */
export function _onEnterMapBeforeCamera(/** @type {any} */ map, /** @type {any} */ mapId, /** @type {any} */ hadMap) {
  // Native loadMiniMap auto-visitation (setSwitchMiniMapAutoOn 0x3ba94):
  // mark the current room visited on EVERY room load before floor handling.
  const visit = minimapAddress(mapId);
  if (visit !== null) setSwitchMiniMap(this.game, visit.bit, true);
  if (this.gamePack.id === 1) {
    this.pendingLoader = null;
    this.game.flashlight = false;
    this.game.useCursorIdx = -1;
    // Approved ROP1-B129 (S11-02, round 14): APK leaves _useData on room change; port resets _useData where cursor falls back to examine cursor on map load (Cursor_InitCursorValue).
    if (hadMap && this.patchEnabled('ROP1-B129')) {
      initUseData(this.game);
      this.firePatch('ROP1-B129', 'vm.enterMap.useData', { mapId });
    }
  }
  this.nativeSkipKeepReplace = false;
}

/** @this {any} */
export function _onEnterMapAfterCamera() {
  this.nativeCursorInput = null;
  this.nativeDirectionKeys?.resetForMap();
  this.nativeCursorNeedsCheck = false;
  this.nativeCursorRoomActive = false;
}

/** @this {any} */
export function _onMoveCenterCoords(/** @type {any} */ rx, /** @type {any} */ ry, /** @type {any} */ w, /** @type {any} */ h) {
  // Approved ROP1-B15 (S05-02): the APK adds viewport margin to world coordinates; the port centers within the camera viewport without double-adding margins.
  if (this.patchEnabled('ROP1-B15')) {
    return { x: rx + (w >> 1), y: ry + (h >> 1) };
  }
  return { x: rx + VIEWPORT.x + (w >> 1), y: ry + VIEWPORT.y + (h >> 1) };
}

/** @this {any} */
export function _onAfterMoveCenter() {
  // Approved ROP1-B154 (S05-01): the APK's Cursor_moveCenter 0x30cfc ends in Cursor_CheckObject 0x30510 only, so a cursor that stood on an edge band keeps canMoveEdge (+0x44) and the foot cursor after the recentre; the port re-checks the edge here and clears that stale state.
  if (this.patchEnabled('ROP1-B154')) {
    this.refreshNativeCursorContact();
  } else if (this.gamePack.id === 1) {
    this.refreshNativeCursorContact(this.game.cursor, false);
  }
}

/** @this {any} */
export function _resolveSyntheticMapString(/** @type {any} */ textId) {
  // Approved ROP1-B272 (S02-06): synthetic wrong-item text (APK string table has no such entry, port supplies the standard line).
  const constants = getPack1ScriptOverlayConstants();
  if (textId === constants.SYNTHETIC_WRONG_ITEM_TEXT_ID
    && constants.SYNTHETIC_WRONG_ITEM_MAPS.has(this.mapId)
    && this.patchEnabled('ROP1-B272')) {
    this.firePatch('ROP1-B272', 'vm.mapString', { mapId: this.mapId, textId }, true);
    return constants.SYNTHETIC_WRONG_ITEM_TEXT;
  }
  return undefined;
}

/** @this {any} */
export function _snapshotPack1Extra() {
  if (this.gamePack.id !== 1) return null;
  return {
    cursorCameraTarget: this.cursorCameraTarget === null ? null : { ...this.cursorCameraTarget },
    pendingLoader: this.pendingLoader == null ? null : { ...this.pendingLoader },
    nativeCursorInput: this.nativeCursorInput?.snapshot() ?? null,
  };
}

/** @this {any} */
export function _serializePack1Extra() {
  if (this.nativeWaitAck != null) {
    throw new PackError('ROP1_VM', 'GameSession.serialize: pending native acknowledgement must be serviced or cancelled first');
  }
  if (this.gamePack.id !== 1) return null;
  if (this.pendingLoader != null || this.wait === 'loader') this.validatePendingLoader(this);
  return {
    cursorCameraTarget: this.cursorCameraTarget === null ? null : { ...this.cursorCameraTarget },
    pendingLoader: this.pendingLoader == null ? null : { ...this.pendingLoader },
    ...(this.pendingAcquisitions?.length > 0 ? { pendingAcquisitions: [...this.pendingAcquisitions] } : {}),
    ...(this.pendingTimerExpiry === true
      // S02-01: the origin map travels with the hold so a restored drain still resolves on the origin.
      ? { pendingTimerExpiry: true, pendingTimerExpiryMapId: this.pendingTimerExpiryMapId ?? this.mapId }
      : {}),
  };
}

// ---- construction / lifecycle ----

/**
 * Start (or restart) NEW GAME: Loader case 6 with `_mapToLoad = -1`
 * (ordinary, route 0) or `-4` (explicit unlocked new-cycle, route 1).
 */

/** @this {any} */
export function startNewGame(/** @type {any} */ { route, clearCount, deferLoader = false } = {}) {
  let next = clearCount ?? this.initialClearCount;
  if (route !== undefined) {
    if (route !== 0 && route !== 1) {
      throw new RangeError(`startNewGame: route must be 0 or 1, got ${route}`);
    }
    next = route;
  }
  if (this.gamePack.id === 1 && deferLoader) {
    // Title confirmation installs LoadFrame/NullKey only. Loader6 resets
    // the run and enters map105 on the next outer Process, not this key.
    if (next !== 0 && next !== 1) throw new RangeError('deferred new game route must be 0 or 1');
    this.effects = [];
    this.resetTransient();
    this.pendingLoader = { kind: 6, reason: 'new-game', originMapId: null, targetMapId: NEW_GAME_MAP_ID, route: next };
    this.wait = 'loader';
    return this.snapshot();
  }
  return this.core.startNewGame({ route, clearCount });
}

/** @this {any} */
export function _consumePack1Loader() {
  this.validatePendingLoader(this);
  const loader = this.pendingLoader;
  this.pendingLoader = null;
  const initialized = { type: 'frameBoundary', owner: 'loader', phase: 'initialized', ...loader };
  this.effects.push(initialized);
  if (loader.kind === 5) {
    this.wait = null;
    this.returnToMenu(loader.gameOverId);
    initialized.destinationRenderOwner = 'main';
    initialized.dialogueReadyAtRenderStart = false;
    return this.snapshot();
  }
  if (loader.kind === 10) {
    this.pendingRequest = { type: 'credits', gameOverId: 2 };
    this.wait = 'credits';
    initialized.destinationRenderOwner = 'credits';
    initialized.dialogueReadyAtRenderStart = false;
    this.effects.push({ type: 'credits', mapId: this.mapId, gameOverId: 2 });
    return this.snapshot();
  }
  if (loader.kind === 8) {
    this.pendingRequest = { type: 'minigame', id: loader.miniId };
    this.wait = 'minigame';
    initialized.destinationRenderOwner = 'minigame';
    initialized.dialogueReadyAtRenderStart = false;
    this.effects.push({ type: 'minigame', mapId: this.mapId, minigameId: loader.miniId });
    return this.snapshot();
  }
  if (loader.kind === 6 && (loader.reason === 'new-game' || loader.reason === 'gameover-nextcycle')) {
    this._consumeLoaderNewGameBranch(loader, initialized);
  } else {
    this._consumeLoaderMapBranch(loader);
  }
  return this._finishConsumeLoader(initialized);
}

/** @this {any} */
export function _consumeLoaderNewGameBranch(/** @type {any} */ loader, /** @type {any} */ initialized) {
  this.startNewGame({ route: loader.route });
  if (loader.reason === 'gameover-nextcycle') {
    this.effects = this.effects.map((/** @type {any} */ effect) => (effect.type === 'newGame'
      ? { type: 'gameoverResolve', mapId: null, kind: 1, route: 1 } : effect));
  }
  this.effects.unshift(initialized);
}

/** @this {any} */
export function _consumeLoaderMapBranch(/** @type {any} */ loader) {
  let heldExpiryResolved = false;
  if (this.pendingTimerExpiry && loader.kind === 7 && loader.reason === 'event-map'
    && (this.pendingTimerExpiryMapId === null || this.pendingTimerExpiryMapId === loader.originMapId)) {
    this.wait = null;
    this.endEventToIdle();
    if (this.presentPendingTimerExpiry()) heldExpiryResolved = true;
  }
  if (!heldExpiryResolved) this.enterMap(loader.targetMapId);
}

/** @this {any} */
export function _finishConsumeLoader(/** @type {any} */ initialized) {
  initialized.destinationRenderOwner = this.wait === 'loader' ? 'loader'
    : this.wait !== null || this.funcQueue.length > 0 ? 'event' : 'room';
  initialized.dialogueReadyAtRenderStart = false;
  if (initialized.destinationRenderOwner !== 'event') return this.snapshot();
  const dialogueAtRenderStart = this.dialogue;
  const snap = this.releaseFinishedSprite() ? this.snapshot()
    : this.skipping ? this.tickSkipping() : this.tickNormal();
  initialized.dialogueReadyAtRenderStart = dialogueAtRenderStart !== null
    && this.dialogue === dialogueAtRenderStart;
  return snap;
}

/** @this {any} */
export function _onTickBeforeWait() {
  // A closed acquisition still owns its ACK when # arrives: the ROP1-B227
  // skip arm consumes it and continues the skip drain.
  if (this.nativeWaitAck && (!this.nativeWaitAckIsCurrent()
    || (this.skipping && !(this.gamePack.id === 1 && this.nativeWaitAck.kind === 'popup')))) {
    this.cancelNativeWaitAck();
  }
  if (this.gamePack.id === 1 && this.wait === 'loader') {
    return { handled: true, snapshot: this._consumePack1Loader() };
  }
  if (this.gamePack.id === 1 && this.wait === null && this.funcQueue.length === 0) {
    this.progressCursorCamera();
    this._serviceNativeCursorCheck();
  }
  return null;
}

/** @this {any} */
export function _serviceNativeCursorCheck() {
  // Approved ROP1-B230 (S05-V01): finish the one-shot Cursor_CheckObject refresh cleanly.
  if (!this.nativeCursorNeedsCheck) return;
  const hadConfirmation = this.nativeCursorInput?.confirmation != null;
  this.refreshNativeCursorContact(this.game.cursor, false);
  this.nativeCursorNeedsCheck = false;
  // Patched divergence: the native ChangeFootCursor path resets motion 0
  // and strands this OK; the port keeps the confirmation and completes it.
  // Strict-original lets NativeCursorInput.syncMovementMode strand it.
  if (hadConfirmation && this.nativeCursorInput?.visualMode === 'foot'
    && this.nativeCursorInput?.confirmation != null && this.patchEnabled('ROP1-B230')) {
    this.firePatch('ROP1-B230', 'vm.tickBeforeWait.nativeCursorCheck', { mapId: this.mapId });
  }
}

/** Non-skip wait servicing (EventMgr_tickMovie ordinary switch). */

/** @this {any} */
export function tickNormal() {
  if (this.wait === null) {
    this.pump(false, this.funcQueue.length === 0 && !this.skipping);
    return this.snapshot();
  }
  const handler = TICK_NORMAL_HANDLERS.get(this.wait);
  if (handler) handler(this);
  else if (this.wait === 'loader') {
    if (this.gamePack.id !== 1) this.halt({ message: `Game: unsupported loader owner for pack ${this.gamePack.id}` });
  } else this.halt({ message: `Game: unknown wait kind ${this.wait} at map ${this.mapId}` });
  return this.snapshot();
}

/** @this {any} */
export function _onTickSkippingEnter() {
  if (!this.skipping || !['yield', 'popup'].includes(this.wait) || !this.patchEnabled('ROP1-B227')) return null;
  const current = this.funcQueue[0];
  const opcode = current?.instructions[current.pc - 1]?.opcode;
  // Approved ROP1-B227 (S01-V01): keep skip across post-acquisition yields and closed popup ACKs.
  if ([23, 24, 53, 56].includes(opcode)
    || (this.wait === 'popup' && this.popup === null && this.nativeWaitAck?.kind === 'popup')) {
    if (this.wait === 'popup') {
      if (!this.nativeWaitAckIsCurrent()) {
        this.skipping = false;
        return { handled: true, snapshot: this.tickNormal() };
      }
      this.nativeWaitAck = null;
    }
    this.wait = null;
    this.firePatch('ROP1-B227', 'vm.tickSkipping', { mapId: this.mapId, opcode: opcode ?? null });
  }
  return null;
}

/** @this {any} */
export function _onSkipMapEffect() {
  const alreadyDone = this.gamePack.id === 1 && this.mapFx?.settle === true;
  if (!alreadyDone) this.completeNativeMapCover(this.mapFx);
  this.mapFx = null;
  if (!alreadyDone) this.effects.push({ type: 'mapFxDone', mapId: this.mapId, via: 'skip' });
}

/** @this {any} */
export function _onSkipShake(/** @type {any} */ shake) {
  if (this.gamePack.id !== 1 || shake === null || shake.settle) return;
  // Approved ROP1-B99 (S03-V01, round 9): the APK draws shakeX from UM_Rand(-5, 0) (procCamera 0x50f04..0x50f14); the port uses [-5, 5] for symmetric horizontal jitter.
  const xHi = this.patchEnabled('ROP1-B99') ? 5 : 0;
  if (xHi === 5) this.firePatch('ROP1-B99', 'vm.tickSkipping.shake', { mapId: this.mapId }, true);
  this.nativeRandom.range(-5, xHi);
  this.nativeRandom.range(-5, 5);
}

/** @this {any} */
export function _onSkipFade() {
  if (!this.patchEnabled('ROP1-B162')) {
    if (this.wait === 'fade') this.progressFade();
    else this.progressScreenAlpha();
    return this.snapshot();
  }
  // Approved ROP1-B162 (S04-02): the APK's EventMgr_movieSkip 0x37a5c returns 0 for a running opcode 44/47 (0x37b30/0x37b3c -> 0x37b8c), so SKIP freezes the screen until the fade ends; the port finishes that fade in this tick at the same end alpha, colour and flags, then resumes the script the way the un-skipped completion tick does.
  const kind = this.wait;
  let steps = 0;
  while (this.wait === kind) {
    if (++steps > 64) this.halt({ message: `Game: fade skip did not settle at map ${this.mapId}` });
    const record = kind === 'fade' ? this.fade : this.game.screenAlpha;
    const phaseBefore = record?.phase;
    if (kind === 'fade') this.progressFade();
    else this.progressScreenAlpha();
    if (phaseBefore === 'settle') break;
  }
  this.firePatch('ROP1-B162', 'vm.tickSkipping.fade', { mapId: this.mapId, kind }, true);
  return this.snapshot();
}

/** @this {any} */
export function _onSkipLoader() {
  if (this.gamePack.id !== 1) this.halt({ message: `Game: unsupported loader owner for pack ${this.gamePack.id}` });
  this.skipping = false;
  this.nativeSkipKeepReplace = false;
  return this.snapshot();
}

/** @this {any} */
export function _onSetSkipEvent(/** @type {any} */ flag) {
  if (this.gamePack.id === 1 && this.wait === 'loader') {
    return { handled: true, snapshot: this.snapshot() };
  }
  if (flag === true && this.patchEnabled('ROP1-B252')) {
    // Approved ROP1-B252 (S09-02): keep '#' armed in choice phase-0 or post-choice op20 yield across replacement.
    this.nativeSkipKeepReplace = (this.wait === 'select'
        && this.select !== null && this.select.confirmed === true)
      || (this.wait === 'yieldTo' && this.yieldTo?.op === 20 && this.nativeYieldFollowsChoice());
  } else if (flag !== true) {
    this.nativeSkipKeepReplace = false;
  }
  return null;
}

/** @this {any} */
export function _onDidRender() {
  if (this.gamePack.id === 1 && this.wait === 'loader') {
    return { handled: true, snapshot: this.snapshot() };
  }
  if (this.gamePack.id === 1 && this.alpha !== 0 && this.dialogue?.mode !== 2) {
    this.commitMapEffectDraw();
  }
  return null;
}

/** '#' admission at a wait (EventMgr_KeyPressed 0x379ac..0x379c4). */

/** @this {any} */
export function nativeKeptSkipAdmitted() {
  if (this.wait === null || this.wait === undefined) return false;
  switch (this.wait) {
    case 'select':
    case 'loader':
    case 'minigame':
    case 'gameover':
    case 'credits':
    case 'blocked':
      return false;
    case 'popup':
      return this.gamePack.id === 1 && this.popup === null && this.select === null;
    default:
      return true;
  }
}

/** S01-01: true when live op20 yield follows a 50/51 choice in the same function. */

/** @this {any} */
export function nativeYieldFollowsChoice() {
  const head = this.funcQueue[0];
  if (!head || !Array.isArray(head.instructions)) return false;
  const pc = Number.isInteger(head.pc) ? head.pc : 0;
  for (let i = 0; i < pc && i < head.instructions.length; i++) {
    const opcode = head.instructions[i]?.opcode;
    if (opcode === 50 || opcode === 51) return true;
  }
  return false;
}

/** Advance the Pack-1 OUT map-effect draw counter (cam[0x49] u8). */

/** @this {any} @param {any} [paintedFx] */
export function commitMapEffectDraw(paintedFx = undefined) {
  const targetFx = paintedFx === undefined ? this.mapFx : paintedFx;
  if (this.gamePack.id !== 1 || this.game.covered === true) return;
  const fx = this.mapFx;
  if (fx === null || fx.settle === true) return;
  if (targetFx !== undefined && targetFx !== null
    && (targetFx.kind !== fx.kind || targetFx.mode !== fx.mode
      || (Number.isInteger(targetFx.drawCount) && targetFx.drawCount !== fx.drawCount))) {
    return;
  }
  if ((fx.kind === 'blind' && fx.mode !== 0) || fx.kind === 'coverOut') {
    fx.drawCount = ((fx.drawCount ?? 0) + 1) & 0xff;
  }
}

// ---- Pack 1 native wait acknowledgement ----
