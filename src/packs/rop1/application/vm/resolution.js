// @ts-check
/** GameSession resolution methods extracted as session helpers (called with the session as this). */
import { createGameState, setSwitchEvent, setSwitchChar, setSwitchQuest, setSwitchKeyword, removeItemAll } from '../../../../platform/classic/state.js';
import { PackError } from '../../../../platform/primitives/errors.js';
import {
  NEW_GAME_MAP_ID,
  TRIGGER_ENTRY,
  TIMER_EVENT_CHUNK,
  TIMER_EVENT_BIT,
  MINIGAME_SUCCESS_FLAGS,
  MINIGAME_OUTCOMES,
  GAMEOVER_RETRY_MAP,
} from './constants.js';

/** @this {any} */
export function requestDialogueAdvance(/** @type {any} */ isCurrentOwner) {
  return this.requestNativeWaitAck('dialogue', isCurrentOwner);
}

/** @this {any} */
export function requestDialogueProceed(/** @type {any} */ isCurrentOwner, /** @type {any} */ service) {
  if (typeof service !== 'function') throw new TypeError('Native dialogue proceed requires a textbox service');
  return this.requestNativeWaitAck('dialogue', isCurrentOwner, service);
}

/** @this {any} */
export function requestPopupDismiss(/** @type {any} */ isCurrentOwner) {
  return this.requestNativeWaitAck('popup', isCurrentOwner);
}

/** @this {any} */
export function hasPendingNativeWaitAck() {
  return this.nativeWaitAck != null;
}

/** @this {any} */
export function requestNativeWaitAck(/** @type {any} */ kind, /** @type {any} */ isCurrentOwner, /** @type {any} */ service = null) {
  this.throwIfBlocked();
  if (this.gamePack.id !== 1) throw new PackError('ROP1_VM', 'Native wait acknowledgement requires Pack1');
  if (typeof isCurrentOwner !== 'function') throw new TypeError('Native wait acknowledgement requires an owner guard');
  if (this.skipping || !isCurrentOwner() || this.nativeWaitAck != null) return false;
  if (!['dialogue', 'popup'].includes(kind) || this.wait !== kind || this.select !== null || (/** @type {any} */ (this))[kind] == null) {
    throw new PackError('ROP1_VM', `Native wait acknowledgement: invalid ${kind} owner (wait=${this.wait})`);
  }
  // EventMgr_isNtPopup accepts types 0..2 in Pack 1.
  if (kind === 'popup' && ![0, 1, 2].includes(this.popup.type)) {
    throw new PackError('ROP1_VM', `Native wait acknowledgement: unsupported popup type ${this.popup.type}`);
  }
  this.nativeWaitAck = { kind, mapId: this.mapId, owner: (/** @type {any} */ (this))[kind], queueHead: this.funcQueue[0], isCurrentOwner, service };
  if (kind === 'popup') (/** @type {any} */ (this))[kind] = null;
  return true;
}

/** @this {any} */
export function cancelNativeWaitAck() {
  const ack = this.nativeWaitAck;
  this.nativeWaitAck = null;
  if (ack?.kind === 'popup' && this.mapId === ack.mapId && this.wait === 'popup'
    && this.popup === null && this.funcQueue[0] === ack.queueHead) this.popup = ack.owner;
  if (ack?.kind === 'dialogue' && this.mapId === ack.mapId && this.wait === 'dialogue'
    && this.dialogue === null && this.funcQueue[0] === ack.queueHead) this.dialogue = ack.owner;
}

/** @this {any} */
export function consumeNativeWaitAck() {
  const ack = this.nativeWaitAck;
  if (ack == null) return false;
  if (!this.nativeWaitAckIsCurrent()) { this.cancelNativeWaitAck(); return false; }
  if (ack.kind === 'dialogue' && ack.service !== null) {
    const result = ack.service();
    this.nativeDialogueServiceCount += 1;
    this.nativeDialoguePaintReceipt = {
      ack, textbox: ack.owner, sequence: this.nativeDialogueServiceCount, consumed: false,
    };
    if (!this.nativeWaitAckIsCurrent()) { this.cancelNativeWaitAck(); return false; }
    if (result === 'pending') return false;
    if (result === 'serviced') { this.nativeWaitAck = null; return true; }
    if (result !== 'retire') throw new PackError('ROP1_VM', `Native dialogue proceed: invalid service result ${String(result)}`);
  }
  this.nativeWaitAck = null;
  if (ack.kind === 'dialogue') this.dialogue = null;
  this.wait = null;
  this.pump();
  return true;
}

/** @this {any} */
export function nativeWaitAckIsCurrent() {
  const ack = this.nativeWaitAck;
  return ack != null && this.mapId === ack.mapId && this.wait === ack.kind
    && this.funcQueue[0] === ack.queueHead && this.select === null
    && (ack.kind === 'dialogue' ? (this.dialogue === ack.owner || this.dialogue === null) : this.popup === null)
    && ack.isCurrentOwner();
}

// ---- Pack 1 minigame / gameover / credits / menu lifecycle ----

/** @this {any} */
export function _reservePack1Loader(/** @type {any} */ loader) {
  this.nativeWaitAck = null;
  this.funcQueue = [];
  this.yieldTo = null;
  this.delayTicks = 0;
  this.dialogue = null;
  this.popup = null;
  this.select = null;
  this.skipping = false;
  this.pendingMapId = null;
  this.pendingLoader = loader;
  this.wait = 'loader';
  this.effects.push({ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...loader });
  return this.snapshot();
}

/** Atomic validated minigame handoff (MiniGame_ExitMiniGame 0x54234). */

/** @this {any} */
export function resolveMinigame(/** @type {any} */ pack) {
  this.throwIfBlocked();
  this._validateResolveMinigamePack(pack);
  const originMap = this.mapId;
  if (pack.outcome === 'timeout') return this._resolveMinigameTimeout(pack, originMap);
  const flag = pack.outcome === 'success' ? MINIGAME_SUCCESS_FLAGS[pack.id] : null;
  if (flag !== null) setSwitchEvent(this.game, flag, 1);
  this.pendingRequest = null;
  this.effects.push({ type: 'minigameResult', mapId: originMap, minigameId: pack.id, outcome: pack.outcome, flagSet: flag, originMap });
  if (this.gamePack.id === 1) {
    return this._reservePack1Loader({ kind: 7, reason: 'minigame-exit', originMapId: originMap, targetMapId: originMap });
  }
  this.enterMap(originMap);
  return this.snapshot();
}

/** @this {any} */
export function _validateResolveMinigamePack(/** @type {any} */ pack) {
  if (this.wait !== 'minigame' || this.pendingRequest === null || this.pendingRequest.type !== 'minigame') {
    throw new PackError('ROP1_VM', `resolveMinigame: not waiting for minigame (wait=${this.wait})`);
  }
  if (pack === null || typeof pack !== 'object') {
    throw new TypeError('resolveMinigame: pack { id, outcome } is required');
  }
  const pendingId = this.pendingRequest.id;
  if (!Number.isInteger(pack.id) || pack.id !== pendingId) {
    throw new RangeError(`resolveMinigame: pack id ${pack?.id} does not match pending minigame ${pendingId}`);
  }
  if (!MINIGAME_OUTCOMES.includes(pack.outcome)) {
    throw new RangeError(`resolveMinigame: unsupported outcome ${pack?.outcome}`);
  }
  const minigameMaxId = this.gamePack?.minigames?.maxId ?? 6;
  if (pack.id < 0 || pack.id > minigameMaxId) {
    throw new RangeError(`resolveMinigame: unsupported minigame id ${pack.id}`);
  }
  return pendingId;
}

/** @this {any} */
export function _resolveMinigameTimeout(/** @type {any} */ pack, /** @type {any} */ originMap) {
  if (this.gamePack.id === 1) { this.pendingTimerExpiry = false; this.pendingTimerExpiryMapId = null; }
  this.effects.push({ type: 'minigameResult', mapId: originMap, minigameId: pack.id, outcome: 'timeout', flagSet: null, originMap });
  // Approved ROP1-B64 (S17-07): APK skips the room's ending/save event on mini expiry; dispatch the armed room timer's event11.
  if (this.patchEnabled('ROP1-B64') && this.game.timer?.running && this.game.timer.minutes > 0) {
    this.pendingRequest = null;
    this.endEventToIdle();
    this.firePatch('ROP1-B64', 'vm.resolveMinigame.timeout', { mapId: originMap, minigameId: pack.id });
    if (this.fireTimerExpiry()) return this.snapshot();
  }
  setSwitchEvent(this.game, TIMER_EVENT_BIT, 1);
  this.game.timer = { minutes: 0, running: false };
  this.pendingRequest = { type: 'gameover', id: 0 };
  this.effects.push({ type: 'gameover', mapId: originMap, gameOverId: 0, via: 'minigameTimeout' });
  this.wait = 'gameover';
  return this.snapshot();
}

/** Explicit GameOver resolution for typed pending kinds 0..3 (GameOver_end 0x3e41c). */

/** @this {any} */
export function resolveGameOver() {
  this.throwIfBlocked();
  if (this.wait !== 'gameover' || this.pendingRequest === null || this.pendingRequest.type !== 'gameover') {
    throw new PackError('ROP1_VM', `resolveGameOver: not waiting for game over (wait=${this.wait})`);
  }
  const kind = this.pendingRequest.id;
  if (!Number.isInteger(kind) || kind < 0 || kind > 3) {
    this.halt({ message: `Game: unsupported game-over kind ${kind} at map ${this.mapId}` });
  }
  this.pendingRequest = null;
  if (this.gamePack.id === 1) { this.pendingTimerExpiry = false; this.pendingTimerExpiryMapId = null; }
  if (kind === 0) {
    this.applyGameOverRetryReset();
    this.effects.push({ type: 'gameoverResolve', mapId: this.mapId, kind });
    if (this.gamePack.id === 1) {
      return this._reservePack1Loader({ kind: 7, reason: 'gameover-retry', originMapId: this.mapId, targetMapId: GAMEOVER_RETRY_MAP });
    }
    this.enterMap(GAMEOVER_RETRY_MAP);
    return this.snapshot();
  }
  if (kind === 1) {
    if (this.gamePack.id === 1) {
      return this._reservePack1Loader({ kind: 6, reason: 'gameover-nextcycle', originMapId: this.mapId, targetMapId: NEW_GAME_MAP_ID, route: 1 });
    }
    this.game = createGameState({ clearCount: 1 });
    this.resetTransient();
    this.effects.push({ type: 'gameoverResolve', mapId: null, kind, route: 1 });
    this.enterMap(NEW_GAME_MAP_ID);
    return this.snapshot();
  }
  if (kind === 2) {
    if (this.gamePack.id === 1) {
      return this._reservePack1Loader({ kind: 10, reason: 'gameover-credits', originMapId: this.mapId, gameOverId: 2 });
    }
    this.pendingRequest = { type: 'credits', gameOverId: 2 };
    this.effects.push({ type: 'credits', mapId: this.mapId, gameOverId: 2 });
    this.wait = 'credits';
    return this.snapshot();
  }
  if (this.gamePack.id === 1) {
    return this._reservePack1Loader({ kind: 5, reason: 'gameover-menu', originMapId: this.mapId, gameOverId: 3 });
  }
  return this.returnToMenu(3);
}

/** StepRelease (0x3def8): credits reserve MenuFrame for the next Process. */

/** @this {any} */
export function resolveCredits() {
  this.throwIfBlocked();
  if (this.wait !== 'credits' || this.pendingRequest?.type !== 'credits'
    || this.pendingRequest.gameOverId !== 2) {
    throw new PackError('ROP1_VM', `resolveCredits: not waiting for credits (wait=${this.wait})`);
  }
  if (this.gamePack.id !== 1) return this.returnToMenu(2);
  this.pendingRequest = null;
  this.pendingTimerExpiry = false;
  this.pendingTimerExpiryMapId = null;
  return this._reservePack1Loader({ kind: 5, reason: 'credits-menu', originMapId: this.mapId, gameOverId: 2 });
}

/**
 * Return to menu (loader 5): no run save, no ending unlock. Allowed
 * from credits/gameover waits or clean idle; never aborts an in-flight event.
 * Kept self-contained on GameSession (verified by tests/pause-swap-reset-host.test.js).
 */

/** @this {any} */
export function returnToMenu(/** @type {any} */ kind = null) {
  this.throwIfBlocked();
  if (this.gamePack.id === 1 && this.pendingLoader != null) {
    throw new PackError('ROP1_VM', 'returnToMenu: pending loader in flight');
  }
  const eventWaits = ['delay', 'animation', 'image', 'yield', 'yieldTo', 'camera', 'cursor',
    'effect', 'mapEffect', 'focus', 'fade', 'fade44', 'shake', 'title', 'dialogue', 'popup', 'select'];
  this.funcQueue = this.funcQueue.filter((/** @type {any} */ entry) => entry.pc < entry.instructions.length);
  if (this.funcQueue.length > 0 || eventWaits.includes(this.wait)) {
    throw new PackError('ROP1_VM', `returnToMenu: event busy (wait=${this.wait}, queued=${this.funcQueue.length})`);
  }
  if (this.wait !== null && this.wait !== 'gameover' && this.wait !== 'credits') {
    throw new PackError('ROP1_VM', `returnToMenu: cannot leave wait ${this.wait}`);
  }
  this.endEventToIdle();
  this.pendingRequest = null;
  if (this.gamePack.id === 1) {
    this.pendingLoader = null;
    this.pendingTimerExpiry = false;
    this.pendingTimerExpiryMapId = null;
  }
  this.mapId = null;
  this.effects.push({ type: 'menu', mapId: null, gameOverId: kind });
  return this.snapshot();
}

/** Exact kind-0 retry reset (GameOver_initGame 0x3e274). */

/** @this {any} */
export function applyGameOverRetryReset() {
  setSwitchQuest(this.game, 0, 0);
  for (let id = 70; id <= 97; id++) setSwitchEvent(this.game, id, 0);
  for (let type = 29; type <= 43; type++) removeItemAll(this.game, type);
  if (this.patchEnabled('ROP1-B30') && Array.isArray(this.pendingAcquisitions)
    && this.pendingAcquisitions.length > 0) {
    this.pendingAcquisitions = this.pendingAcquisitions.filter(
      /** @param {any} packed */ (packed) => packed % 100 < 29 || packed % 100 > 43,
    );
  }
  // Approved ROP1-B278 (S02-03): the APK's reset covers maps 17..20 only; the port resets maps 17..21 so map 21's fish tank returns to motion 0.
  const b278 = this.patchEnabled('ROP1-B278');
  if (b278) this.firePatch('ROP1-B278', 'vm.applyGameOverRetryReset');
  const spriteResetLastMap = b278 ? 21 : 20;
  for (let mapId = 17; mapId <= spriteResetLastMap; mapId++) {
    const bank = this.game.npcSwitches[String(mapId)];
    if (bank === undefined) continue;
    for (let index = 0; index <= 7; index++) {
      if (bank[index] !== undefined) bank[index] = 0;
    }
  }
  for (let id = 37; id <= 44; id++) setSwitchKeyword(this.game, id, 0);
  setSwitchEvent(this.game, 112, 0);
  setSwitchEvent(this.game, 128, 0);
  if (this.game.clearCount > 0) {
    this._resetRetryCycle2();
  } else if (this.patchEnabled('ROP1-B280')) {
    // Approved ROP1-B280 (S02-05): restore rows 10 and 21 that were active before the timed segment in cycle 1.
    this.clearSameProfileRows(10);
    setSwitchChar(this.game, 10, 1);
    this.clearSameProfileRows(21);
    setSwitchChar(this.game, 21, 1);
    this.firePatch('ROP1-B280', 'vm.applyGameOverRetryReset');
  }
}

/** @this {any} */
export function _resetRetryCycle2() {
  for (let id = 22; id <= 25; id++) setSwitchQuest(this.game, id, 0);
  for (let id = 124; id <= 127; id++) setSwitchEvent(this.game, id, 0);
  // Approved ROP1-B373 (S02-01): clear switch 163 on cycle-2 retry so map 18 F3 re-registers keywords 68/69.
  if (this.patchEnabled('ROP1-B373')) {
    setSwitchEvent(this.game, 163, 0);
    this.firePatch('ROP1-B373', 'vm.applyGameOverRetryReset');
  }
  setSwitchKeyword(this.game, 69, 0);
  // Approved ROP1-B281 (S02-06): reset keywords 68, 70, 71 alongside 69.
  if (this.patchEnabled('ROP1-B281')) {
    for (const id of [68, 70, 71]) setSwitchKeyword(this.game, id, 0);
    this.firePatch('ROP1-B281', 'vm.applyGameOverRetryReset');
  }
  // Approved ROP1-B279 (S02-04): restore 정은영 to row 11 (alive) instead of row 12 (dead).
  const b279 = this.patchEnabled('ROP1-B279');
  const eunRow = b279 ? 11 : 12;
  if (b279) this.firePatch('ROP1-B279', 'vm.applyGameOverRetryReset');
  this.clearSameProfileRows(eunRow);
  setSwitchChar(this.game, eunRow, 1);
  this.clearSameProfileRows(21);
  setSwitchChar(this.game, 21, 1);
}

// ---- timer expiry & host cursor APIs ----

/** Host timer clock reports expiry in the ordinary room path (GameFrame_drawTimer). */

/** @this {any} */
export function fireTimerExpiry(/** @type {any} */ { nativeFrameTail = false } = {}) {
  this.throwIfBlocked();
  if ((!nativeFrameTail || this.gamePack.id !== 1) && (this.wait !== null || this.funcQueue.length > 0)) {
    throw new PackError('ROP1_VM', `fireTimerExpiry: event busy (wait=${this.wait})`);
  }
  const t = this.game.timer;
  if (!t?.running || !(t.minutes > 0)) {
    throw new PackError('ROP1_VM', 
      `fireTimerExpiry: the pack-1 room clock was never started (minutes=${t?.minutes}, running=${t?.running}); start it honestly first`,
    );
  }
  setSwitchEvent(this.game, TIMER_EVENT_BIT, 1);
  this.game.timer = { minutes: 0, running: false };
  this.effects.push({ type: 'timerExpiry', mapId: this.mapId });
  // Approved ROP1-B116 (S02-V01, round 10): the APK drops event 11 when drawTimer expires after a same-frame confirmation starts an event; the port holds event 11 pending and dispatches it when the blocking event ends.
  if (this.patchEnabled('ROP1-B116')) {
    this.pendingTimerExpiry = nativeFrameTail
      && (this.wait !== null || this.funcQueue.length > 0)
      && this.wait !== 'gameover'
      && this.wait !== 'credits';
    this.pendingTimerExpiryMapId = this.pendingTimerExpiry ? this.mapId : null;
    if (this.pendingTimerExpiry) this.firePatch('ROP1-B116', 'vm.fireTimerExpiry', { mapId: this.mapId });
  }
  return this.dispatchEvent(TRIGGER_ENTRY, TIMER_EVENT_CHUNK);
}

/** Host pointer support: keep the VM cursor in the map-space clamp window 4..mapSize-10. */
