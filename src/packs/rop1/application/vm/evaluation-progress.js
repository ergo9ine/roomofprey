// @ts-check
/** GameSession evaluation progress methods extracted as session helpers (called with the session as this). */
import { getPack1ScriptOverlayConstants, syntheticFunctionHex, getApprovedSideEffects } from '../../../../platform/contracts/patch-overlays.js';
import { hexToBytes, CAMERA_SMOOTH_STEP } from '../../../../platform/classic/opening.js';
import { getSwitchEvent, getSwitchUnder, insertItem } from '../../../../platform/classic/state.js';
import { TRIGGER_ENTRY, TIMER_EVENT_CHUNK } from './constants.js';
import { findById, bytesToHex } from './shared.js';
import { CONDITION_HANDLERS } from './conditions.js';

/** @this {any} */
export function decodeFunction(/** @type {any} */ map, /** @type {any} */ funcId) {
  const chunk = findById(map?.functions?.chunks, funcId);
  if (chunk === undefined) {
    const syntheticHex = syntheticFunctionHex(map.id, funcId, this.effectivePatchPolicy());
    if (syntheticHex !== null) {
      return this.loadFunctionChunk({ hex: syntheticHex }, map.id, funcId);
    }
    this.halt({ message: `Game: missing function chunk ${funcId} for map ${map.id}`, mapId: map.id, chunkId: funcId });
  }
  try {
    return this.loadFunctionChunk(chunk, map.id, funcId);
  } catch (error) {
    this.halt({
      message: `Game: function decode failed for map ${map.id} chunk ${funcId}: ${(/** @type {any} */ (error)).message}`,
      mapId: map.id, chunkId: funcId,
      offset: (/** @type {any} */ (error))?.byteOffset ?? null, opcode: (/** @type {any} */ (error))?.opcode ?? null, cause: error,
    });
  }
  return [];
}

/** All 16 native Pack 1 condition codes; commands always return true. */

/** @this {any} */
export function evaluateCondition(/** @type {any} */ node, /** @type {any} */ chunkId) {
  const operands = Array.from(node.operands);
  const diag = { chunkId, offset: node.offset, opcode: node.code };
  const handler = Number.isInteger(node.code) ? CONDITION_HANDLERS[node.code] : undefined;
  return handler ? handler(this, { operands, diag, node }) : false;
}


/**
 * Approved pack-1 side effect after one just-executed shipped instruction
 * (APPROVED_SIDE_EFFECTS via script-overlay.js O(1) lookup + PatchPolicy).
 */

/** @this {any} */
export function applyApprovedSideEffect(/** @type {any} */ entry, /** @type {any} */ ins) {
  const policy = this.effectivePatchPolicy();
  const candidates = /** @type {any} */ (getApprovedSideEffects(this.mapId, entry.id, policy));
  if (candidates.length === 0) return;
  const side = candidates.find((/** @type {any} */ candidate) => candidate.anchorOffset === ins.offset
    && candidate.anchorOpcode === ins.opcode
    && candidate.anchorOperands.length === ins.operands.length
    && candidate.anchorOperands.every((/** @type {any} */ value, /** @type {any} */ index) => ins.operands[index] === value));
  if (side === undefined) return;
  const hex = getPack1ScriptOverlayConstants().PACK1_FUNCTION_CORRECTION_HEX[`${this.mapId}:${entry.id}`];
  if (hex === undefined) return;
  const map = this.mapsById.get(this.mapId);
  const chunk = findById(map?.functions?.chunks, entry.id);
  if (chunk === undefined || bytesToHex(hexToBytes(chunk.hex)) !== hex) return;
  if (this._approvedSideEffectSuppressed(side)) return;
  if (side.kind === 'door') {
    this._applyApprovedDoorSideEffect(side, map, entry, ins);
    return;
  }
  if (side.kind === 'zone') this._applyApprovedZoneSideEffect(side, entry, ins);
}

/** @this {any} */
export function _approvedSideEffectSuppressed(/** @type {any} */ side) {
  if (side.approved === 'ROP1-B383' && (getSwitchEvent(this.game, 52) !== 1 || getSwitchEvent(this.game, 50) === 1)) return true;
  if (side.approved === 'ROP1-B385' && getSwitchUnder(this.game, 1) === 1) return true;
  return false;
}

/** @this {any} */
export function _applyApprovedDoorSideEffect(/** @type {any} */ side, /** @type {any} */ map, /** @type {any} */ entry, /** @type {any} */ ins) {
  const doorCount = map?.doors?.length ?? 0;
  if (side.doorIndex < doorCount) {
    const door = this.doorSlot(side.doorIndex, { chunkId: entry.id, offset: side.anchorOffset, opcode: side.anchorOpcode });
    door.state = side.doorState;
  }
  this.refreshNativeCursorContact(this.game.cursor, false);
  this.effects.push({ type: 'door', mapId: this.mapId, index: side.doorIndex, state: side.doorState });
  this.firePatch(side.approved, 'script.sideEffect', { mapId: this.mapId, chunkId: entry.id, offset: ins.offset });
}

/** @this {any} */
export function _applyApprovedZoneSideEffect(/** @type {any} */ side, /** @type {any} */ entry, /** @type {any} */ ins) {
  const visible = side.zoneVisible === 1;
  if (side.zoneKind !== 6 || side.zoneIndex < this.game.zones.length) {
    this.game.objShow[`${side.zoneKind}:${side.zoneIndex}`] = visible;
  }
  this.effects.push({ type: 'objectShow', mapId: this.mapId, kind: side.zoneKind, index: side.zoneIndex, visible });
  this.firePatch(side.approved, 'script.sideEffect', { mapId: this.mapId, chunkId: entry.id, offset: ins.offset });
}

/** @this {any} */
export function _onPostDrainBeforeMapLoad(/** @type {any} */ idleDrain) {
  if (this.gamePack.id !== 1 || !this.pendingTimerExpiry || this.pendingMapId === null) return false;
  const droppedMapId = this.pendingMapId;
  this.pendingMapId = null;
  this.endEventToIdle(idleDrain);
  if (this.presentPendingTimerExpiry()) return true;
  this.pendingMapId = droppedMapId;
  return false;
}

/** @this {any} */
export function _onPostDrainMapLoad(/** @type {any} */ target) {
  if (this.gamePack.id !== 1) return false;
  this.pendingLoader = { kind: 7, reason: 'event-map', originMapId: this.mapId, targetMapId: target };
  this.wait = 'loader';
  this.effects.push({ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...this.pendingLoader });
  return true;
}

/** Deliver a held Pack-1 gas-timer expiry (event 11) on returning to room idle. */

/** @this {any} */
export function presentPendingTimerExpiry() {
  if (this.gamePack?.id !== 1 || !this.pendingTimerExpiry) return false;
  if (this.wait !== null || this.funcQueue.length > 0) return false;
  if (this.pendingMapId !== null || this.pendingLoader != null) return false;
  if (this.pendingTimerExpiryMapId !== null && this.pendingTimerExpiryMapId !== this.mapId) {
    this.pendingTimerExpiry = false;
    this.pendingTimerExpiryMapId = null;
    return false;
  }
  this.pendingTimerExpiry = false;
  this.pendingTimerExpiryMapId = null;
  return this.dispatchEvent(TRIGGER_ENTRY, TIMER_EVENT_CHUNK);
}

/** Approved ROP1-B30 (S11-02): insert oldest held pack-1 acquisition and open popup. */

/** @this {any} */
export function takeHeldAcquisition() {
  if (!this.patchEnabled('ROP1-B30')) return false;
  const pending = this.pendingAcquisitions;
  if (!Array.isArray(pending) || pending.length === 0) return false;
  const packed = pending[0];
  if (!insertItem(this.game, packed)) return false;
  pending.shift();
  const itemId = packed % 100;
  this.effects.push({ type: 'acquire', mapId: this.mapId, packed, itemId, inserted: true });
  this.openAcquisitionPopup(itemId);
  this.firePatch('ROP1-B30', 'vm.takeHeldAcquisition', { mapId: this.mapId, packed });
  return true;
}

/** Room-idle delivery of a held acquisition popup. */

/** @this {any} */
export function presentHeldAcquisition() {
  if (this.gamePack?.id !== 1) return false;
  if (this.wait !== null || this.funcQueue.length > 0) return false;
  if (this.pendingMapId !== null || this.pendingLoader != null) return false;
  if (!this.takeHeldAcquisition()) return false;
  this.nativeCursorRoomActive = false;
  this.game.cursorVisible = false;
  return true;
}

/** EventMgr_increaseItem 0x36528 popup and 0x36538 sound, one item. */

/** @this {any} */
export function openAcquisitionPopup(/** @type {any} */ itemId) {
  this.popup = { type: 0, itemId, arg: 0, title: null, text: null };
  this.effects.push({ type: 'sound', mapId: this.mapId, a: 0, b: 0 });
  this.effects.push({ type: 'popup', mapId: this.mapId, popupType: 0, itemId });
  this.wait = 'popup';
}

/** Next-tick handoffs for opcodes 18/19/20 (yieldTo). */

/** @this {any} */
export function fireYieldAction(/** @type {any} */ action) {
  if (action === null || action === undefined) {
    this.pump();
    return;
  }
  if (action.op === 18) {
    if (this.gamePack.id === 1) { this.pendingTimerExpiry = false; this.pendingTimerExpiryMapId = null; }
    this.pendingRequest = { type: 'gameover', id: action.id };
    this.effects.push({ type: 'gameover', mapId: this.mapId, gameOverId: action.id });
    this.wait = 'gameover';
    return;
  }
  if (action.op === 19) { this._fireYieldOp19(action.id); return; }
  if (action.op === 20) { this._fireYieldOp20(action.eventId); return; }
  this.halt({ message: `Game: unknown yield action ${action && action.op} at map ${this.mapId}` });
}

/** @this {any} */
export function _fireYieldOp19(/** @type {any} */ miniId) {
  if (this.gamePack.id === 1 && (!Number.isInteger(miniId) || miniId < 0 || miniId > 6)) {
    this.halt({ message: `Game: minigame ${String(miniId)} outside 0..6`, opcode: 19 });
  }
  this.nativeWaitAck = null;
  this.funcQueue = [];
  this.dialogue = null;
  this.popup = null;
  this.select = null;
  if (this.gamePack.id === 1) {
    this.nativeCheckColorPrv = false;
    this.yieldTo = null;
    this.delayTicks = 0;
    this.skipping = false;
    this.pendingRequest = null;
    if (this.pendingTimerExpiry) {
      this.endEventToIdle();
      if (this.presentPendingTimerExpiry()) return;
    }
    this.pendingLoader = { kind: 8, reason: 'event-minigame', originMapId: this.mapId, miniId };
    this.wait = 'loader';
    this.effects.push({ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...this.pendingLoader });
    return;
  }
  this.pendingRequest = { type: 'minigame', id: miniId };
  this.effects.push({ type: 'minigame', mapId: this.mapId, minigameId: miniId });
  this.wait = 'minigame';
}

/** @this {any} */
export function _fireYieldOp20(/** @type {any} */ eventId) {
  let keptReplaceSkip = false;
  if (this.gamePack.id === 1) {
    keptReplaceSkip = this.patchEnabled('ROP1-B252')
      && this.nativeSkipKeepReplace === true && this.skipping === true;
    this.nativeSkipKeepReplace = false;
    this.skipping = false;
    this.nativeCheckColorPrv = false;
  }
  this.funcQueue = [];
  this.dialogue = null;
  this.popup = null;
  this.select = null;
  this.game.triggerType = TRIGGER_ENTRY;
  this.effects.push({ type: 'eventReplace', mapId: this.mapId, eventId });
  const map = this.mapsById.get(this.mapId);
  const chunk = findById(map?.conditions?.chunks, eventId);
  const queued = chunk === undefined ? [] : this.evaluateAndQueue(map, chunk, eventId);
  if (queued.length === 0) {
    this.endEventToIdle();
    if (!this.presentPendingTimerExpiry()) this.presentHeldAcquisition();
    return;
  }
  this.pump(true);
  if (keptReplaceSkip && this.nativeKeptSkipAdmitted()) {
    this.skipping = true;
    this.nativeSkipKeepReplace = this.wait === 'yieldTo' && this.yieldTo?.op === 20 && this.nativeYieldFollowsChoice();
    this.firePatch('ROP1-B252', 'vm.fireYieldAction.op20', { mapId: this.mapId, eventId });
  }
}

// ---- Pack 1 camera / fade / shake / focus / cursor-glide / title wait progressors ----

/** @this {any} */
export function progressCamera() {
  if (this.cameraTarget === null || this.cameraKind === null) {
    this.halt({ message: `Game: camera wait with no camera target (map ${this.mapId})` });
  }
  if (this.cameraKind === 'direct') {
    if (this.cameraPhase === 'applied') {
      this.cameraPhase = null;
      if (this.gamePack.id !== 1) this.moveCenter();
      this.wait = null;
      this.effects.push({ type: 'cameraDone', mapId: this.mapId, kind: 'direct', x: this.camera.x, y: this.camera.y });
      this.pump();
      return;
    }
    this.camera = { ...this.cameraTarget };
    const recenter = this.gamePack.id === 1 && this.cameraEffOn;
    this.cameraEffOn = false;
    if (recenter) this.moveCenter();
    this.cameraPhase = 'applied';
    this.effects.push({ type: 'cameraApplied', mapId: this.mapId, kind: 'direct', x: this.camera.x, y: this.camera.y });
    return;
  }
  if (this.cameraKind === 'smooth') {
    if (this.cameraPhase === 'cleared') {
      this.cameraPhase = null;
      if (this.gamePack.id !== 1) this.moveCenter();
      this.wait = null;
      this.effects.push({ type: 'cameraDone', mapId: this.mapId, kind: 'smooth', x: this.camera.x, y: this.camera.y });
      this.pump();
      return;
    }
    const dx = this.cameraTarget.x - this.camera.x;
    const dy = this.cameraTarget.y - this.camera.y;
    if (dx === 0 && dy === 0) {
      this.cameraEffOn = false;
      this.cameraPhase = 'cleared';
      if (this.gamePack.id === 1) this.moveCenter();
      this.effects.push({ type: 'cameraApplied', mapId: this.mapId, kind: 'smooth', x: this.camera.x, y: this.camera.y });
      return;
    }
    const step = (/** @type {any} */ d) => Math.sign(d) * Math.min(Math.abs(d), CAMERA_SMOOTH_STEP);
    this.camera = { x: this.camera.x + step(dx), y: this.camera.y + step(dy) };
    return;
  }
  this.halt({ message: `Game: unknown camera kind ${this.cameraKind} (map ${this.mapId})` });
}

/** @this {any} */
export function finishCameraInstant() {
  if (this.cameraTarget !== null) this.camera = { ...this.cameraTarget };
  this.cameraEffOn = false;
  this.cameraPhase = null;
  this.moveCenter();
  this.effects.push({ type: 'cameraDone', mapId: this.mapId, kind: this.cameraKind ?? 'direct', x: this.camera.x, y: this.camera.y, via: 'skip' });
}

/** @this {any} */
export function tickNativeAlpha(/** @type {any} */ alpha, /** @type {any} */ dx, floor = 0) {
  let next = alpha + dx;
  if (dx >= -49 && dx <= 49) dx = dx + (dx >> 1);
  if (next > 254) {
    next = 255;
    dx = 0;
  } else if (next < floor) {
    next = floor;
    dx = 0;
  }
  this.alpha = next;
  return { alpha: next, dx, settled: dx === 0 };
}

/** @this {any} */
export function progressFade() {
  const fade = this.fade;
  if (fade === null) {
    this.halt({ message: `Game: fade wait with no fade state (map ${this.mapId})` });
  }
  if (fade.phase === 'settle') {
    fade.phase = 'done';
    fade.step = 0;
    fade.dx = 0;
    this.alpha = fade.alpha;
    this.effects.push({ type: 'fadeDone', mapId: this.mapId, kind: fade.kind, alpha: fade.alpha });
    this.wait = null;
    this.pump();
    return;
  }
  const out = this.tickNativeAlpha(fade.alpha, fade.step, 0);
  fade.alpha = out.alpha;
  fade.step = out.dx;
  fade.dx = out.dx;
  if (out.settled) fade.phase = 'settle';
}

/** @this {any} */
export function progressScreenAlpha() {
  const sa = this.game.screenAlpha;
  if (sa === null) {
    this.halt({ message: `Game: screen-alpha wait with no state (map ${this.mapId})` });
  }
  if (sa.phase === 'settle') {
    sa.phase = 'done';
    sa.dx = 0;
    this.alpha = sa.alpha;
    this.effects.push({ type: 'screenAlphaDone', mapId: this.mapId, alpha: sa.alpha });
    this.wait = null;
    this.pump();
    return;
  }
  // Approved ROP1-B324 (S04-V03): stepping toward op4 from below uses the native accelerating step with the target as the clamp.
  if (sa.stepToward === true) {
    const target = sa.floor ?? 0;
    let next = sa.alpha + sa.dx;
    let dx = sa.dx;
    if (dx >= -49 && dx <= 49) dx = dx + (dx >> 1);
    if (next >= target) {
      next = target;
      dx = 0;
    }
    sa.alpha = next;
    sa.dx = dx;
    this.alpha = next;
    if (dx === 0) sa.phase = 'settle';
    return;
  }
  const out = this.tickNativeAlpha(sa.alpha, sa.dx, sa.floor ?? 0);
  sa.alpha = out.alpha;
  sa.dx = out.dx;
  if (out.settled) sa.phase = 'settle';
}

/** @this {any} */
export function progressShake() {
  const shake = this.game.shake;
  if (shake === null) {
    this.halt({ message: `Game: shake wait with no shake state (map ${this.mapId})` });
  }
  if (shake.settle) {
    this.game.shake = null;
    this.effects.push({ type: 'shakeDone', mapId: this.mapId, count: shake.count });
    this.wait = null;
    this.pump();
    return;
  }
  shake.callsLeft -= 1;
  if (this.gamePack.id === 1) {
    // Approved ROP1-B99 (S03-V01, round 9): symmetric [-5, 5] horizontal jitter vs APK [-5, 0].
    const xHi = this.patchEnabled('ROP1-B99') ? 5 : 0;
    if (xHi === 5) this.firePatch('ROP1-B99', 'vm.progressShake', { mapId: this.mapId }, true);
    shake.dx = this.nativeRandom.range(-5, xHi);
    shake.dy = this.nativeRandom.range(-5, 5);
  } else {
    shake.seed = ((shake.seed * 1664525 + 1013904223) >>> 0);
    shake.dx = -5 + (shake.seed % 6);
    shake.dy = -5 + (((shake.seed >>> 3) % 11));
  }
  this.effects.push({ type: 'shakeFrame', mapId: this.mapId, dx: shake.dx, dy: shake.dy });
  if (shake.callsLeft <= 0) {
    shake.settle = true;
    if (this.gamePack.id === 1) { shake.dx = 0; shake.dy = 0; }
  }
}

/** @this {any} */
export function completeNativeMapCover(/** @type {any} */ fx) {
  if (this.gamePack.id !== 1 || fx == null) return;
  if (fx.kind === 'coverOut') this.game.covered = true;
  else if (fx.kind === 'coverIn') this.game.covered = false;
  else if (fx.kind === 'blind') this.game.covered = fx.mode !== 0;
}

/** @this {any} */
export function progressMapFx() {
  const fx = this.mapFx;
  if (fx === null) {
    this.halt({ message: `Game: map-effect wait with no map effect state (map ${this.mapId})` });
  }
  if (fx.settle === true) {
    this.mapFx = null;
    this.wait = null;
    this.pump();
    return;
  }
  if (fx.counter === 0) {
    if (this.gamePack.id === 1) {
      this.completeNativeMapCover(fx);
      fx.settle = true;
      this.effects.push({ type: 'mapFxDone', mapId: this.mapId, kind: fx.kind });
      return;
    }
    this.mapFx = null;
    this.effects.push({ type: 'mapFxDone', mapId: this.mapId, kind: fx.kind });
    this.wait = null;
    this.pump();
    return;
  }
  fx.counter -= 1;
}

/** @this {any} */
export function progressFocus() {
  const focus = this.game.focus;
  if (focus === null || focus.phase === undefined) {
    this.halt({ message: `Game: focus wait with no focus state (map ${this.mapId})` });
  }
  if (focus.phase === 'move') { this._progressFocusMove(focus); return; }
  if (focus.phase === 'direct') { this._progressFocusDirect(focus); return; }
  if (focus.phase === 'hold') { this._progressFocusHold(focus); return; }
  if (focus.phase === 'cancel') { this._progressFocusCancel(focus); return; }
  this.halt({ message: `Game: focus wait in phase ${focus.phase} (map ${this.mapId})` });
}

/** @this {any} */
export function _progressFocusMove(/** @type {any} */ focus) {
  if (this.cameraTarget === null) {
    this.halt({ message: `Game: focus move with no camera target (map ${this.mapId})` });
  }
  const dx = this.cameraTarget.x - this.camera.x;
  const dy = this.cameraTarget.y - this.camera.y;
  if (dx === 0 && dy === 0) {
    focus.phase = 'hold';
    focus.counter = focus.direct !== 0 ? 2 : 10;
    this.effects.push({ type: 'focusHold', mapId: this.mapId, x: focus.x, y: focus.y });
    return;
  }
  const step = (/** @type {any} */ d) => Math.sign(d) * Math.min(Math.abs(d), CAMERA_SMOOTH_STEP);
  this.camera = { x: this.camera.x + step(dx), y: this.camera.y + step(dy) };
}

/** @this {any} */
export function _progressFocusDirect(/** @type {any} */ focus) {
  focus.counter -= 1;
  if (focus.counter > 0) return;
  focus.phase = 'hold';
  focus.counter = 10;
  this.effects.push({ type: 'focusHold', mapId: this.mapId, x: focus.x, y: focus.y });
}

/** @this {any} */
export function _progressFocusHold(/** @type {any} */ focus) {
  focus.counter -= 1;
  if (focus.counter > 0) return;
  focus.phase = 'spot';
  focus.counter = 0;
  this.cameraEffOn = false;
  this.moveCenter();
  this.effects.push({ type: 'focusSpot', mapId: this.mapId, x: focus.x, y: focus.y });
  if (this.gamePack.id === 1) { this.wait = 'yield'; return; }
  this.wait = null;
  this.pump();
}

/** @this {any} */
export function _progressFocusCancel(/** @type {any} */ focus) {
  focus.counter -= 1;
  if (focus.counter > 0) return;
  this.game.focus = null;
  this.cameraEffOn = false;
  this.effects.push({ type: 'focusCancel', mapId: this.mapId });
  if (this.gamePack.id === 1) { this.wait = 'yield'; return; }
  this.wait = null;
  this.pump();
}

/** @this {any} */
export function finishFocusInstant() {
  const focus = this.game.focus;
  const isCancel = focus !== null && focus.phase === 'cancel';
  if (focus !== null && focus.phase === 'move' && this.cameraTarget !== null) {
    this.camera = { ...this.cameraTarget };
  }
  if (isCancel) {
    this.game.focus = null;
  } else if (focus !== null) {
    focus.phase = 'spot';
    focus.counter = 0;
  }
  this.cameraEffOn = false;
  if (!(isCancel && this.gamePack.id === 1)) this.moveCenter();
  this.effects.push({ type: 'focusSpot', mapId: this.mapId, via: 'skip' });
}

/** @this {any} */
export function progressCursor() {
  const glide = this.cursorGlide;
  if (glide === null) {
    this.wait = null;
    this.pump();
    return;
  }
  if (this.viewport === null) {
    this.halt({ message: `Game: cursor glide with no viewport (map ${this.mapId})` });
  }
  if (this.gamePack.id === 1 && this.game.cursor.x === glide.tx && this.game.cursor.y === glide.ty) {
    this.dropScriptedGestureCameraTarget();
    this.cursorGlide = null;
    this.wait = 'yield';
    return;
  }
  const step = this.game.cursorDefSpd;
  const dx = Math.max(-step, Math.min(step, glide.tx - this.game.cursor.x));
  const dy = Math.max(-step, Math.min(step, glide.ty - this.game.cursor.y));
  const view = {
    dims: { ...this.viewport.dims },
    displayed: { ...this.viewport.displayed },
    maxscroll: { ...this.viewport.maxscroll },
  };
  const next = this.applyScriptedCursorDelta(view, dx, dy,
    this.gamePack.id === 1 ? [dx !== 0 ? 'x' : null, dy !== 0 ? 'y' : null].filter(Boolean) : ['x', 'y']);
  this.game.cursor = next.cursor;
  this.camera = next.camera;
  this.effects.push({ type: 'cursorMove', mapId: this.mapId, kind: 'glide', x: next.cursor.x, y: next.cursor.y });
  if (this.gamePack.id !== 1 && next.cursor.x === glide.tx && next.cursor.y === glide.ty) {
    this.cursorGlide = null;
    this.wait = null;
    this.pump();
  }
}

/** @this {any} */
export function finishCursorInstant() {
  const glide = this.cursorGlide;
  if (glide !== null && this.viewport !== null) {
    const view = {
      dims: { ...this.viewport.dims },
      displayed: { ...this.viewport.displayed },
      maxscroll: { ...this.viewport.maxscroll },
    };
    const next = this.applyScriptedCursorDelta(
      view, glide.tx - this.game.cursor.x, glide.ty - this.game.cursor.y,
    );
    this.game.cursor = next.cursor;
    this.camera = next.camera;
  }
  this.dropScriptedGestureCameraTarget();
  this.cursorGlide = null;
  this.effects.push({ type: 'cursorMove', mapId: this.mapId, kind: 'glideSkip', x: this.game.cursor.x, y: this.game.cursor.y });
}

/** @this {any} */
export function progressTitle() {
  if (this.game.titleCounter === null || this.game.titleCounter < 0) {
    this.game.titleCounter = null;
    this.effects.push({ type: 'titleDone', mapId: this.mapId });
    this.wait = null;
    this.pump();
  }
}

// ---- Pack 1 bytecode interpreter (opcodes 0..59) ----
