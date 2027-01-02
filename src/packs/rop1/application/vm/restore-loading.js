// @ts-check
/** GameSession restore loading methods extracted as session helpers (called with the session as this). */
import { GameHaltError } from '../../../../platform/event-vm/vm-core.js';
import {
  getPack1ScriptOverlayConstants,
  syntheticFunctionHex,
  applyPack1ConditionCorrections,
  getCorrectedInstructionSites,
} from '../../../../platform/contracts/patch-overlays.js';
import { decodeFunctionChunk, parseConditionChunk } from '../../../../platform/classic/script.js';
import { hexToBytes } from '../../../../platform/classic/opening.js';
import { NEW_GAME_MAP_ID, GAMEOVER_RETRY_MAP } from './constants.js';
import { findById, bytesToHex, copyPendingAcquisitions, LOADER_ROUTE_KINDS, LOADER_MENU_KINDS, LOADER_TARGET_KINDS } from './shared.js';

/** @this {any} */
export function _restoreFuncQueue(/** @type {any} */ data, /** @type {any} */ map) {
  this.funcQueue = [];
  if (!Array.isArray(data.funcQueue)) {
    throw new TypeError('GameSession.deserialize: funcQueue must be an array');
  }
  for (const entry of data.funcQueue) {
    if (entry === null || typeof entry !== 'object') {
      throw new TypeError('GameSession.deserialize: funcQueue entries must be objects');
    }
    const instructions = this.decodeFunctionOrThrow(map, entry.id);
    if (!Number.isInteger(entry.pc) || entry.pc < 0 || entry.pc > instructions.length) {
      throw new RangeError(
        `GameSession.deserialize: pc ${entry?.pc} out of range 0..${instructions.length} for map ${map.id} chunk ${entry?.id}`,
      );
    }
    this.funcQueue.push({ id: entry.id, pc: entry.pc, instructions });
  }
}

/** @this {any} */
export function _restoreSerializedFields(/** @type {any} */ data) {
  const cloneOrNull = (/** @type {any} */ val) => (val == null ? null : { ...val });
  this.wait = data.wait;
  this.yieldTo = cloneOrNull(data.yieldTo);
  this.delayTicks = data.delayTicks;
  this.effectImage = cloneOrNull(data.effectImage);
  this.effectSprite = cloneOrNull(data.effectSprite);
  this.dialogue = cloneOrNull(data.dialogue);
  this.black = data.black;
  this.alpha = data.alpha;
  this.screenColor = data.screenColor != null ? { ...data.screenColor } : { r: 0, g: 0, b: 0 };
  this.skipping = data.skipping === true;
  this.mapFx = cloneOrNull(data.mapFx);
  this.cursorGlide = cloneOrNull(data.cursorGlide);
  this.camera = { ...data.camera };
  this.cameraTarget = cloneOrNull(data.cameraTarget);
  this.cameraKind = data.cameraKind;
  this.cameraEffOn = data.cameraEffOn;
  this.cameraPhase = data.cameraPhase;
  this.viewport = cloneOrNull(data.viewport);
  this.fade = cloneOrNull(data.fade);
  this.popup = cloneOrNull(data.popup);
  this.pendingRequest = cloneOrNull(data.pendingRequest);
  this.pendingMapId = data.pendingMapId;
  this._restoreSerializedSelect(data);
  this._restoreSerializedPack1State(data);
}

/** @this {any} */
export function _restoreSerializedSelect(/** @type {any} */ data) {
  this.select = data.select == null ? null : { ...data.select };
  const fallbackGen = this.select !== null && Number.isInteger(this.select.gen) ? this.select.gen : 0;
  this.selectGen = Number.isInteger(data.selectGen) && data.selectGen >= 0 ? data.selectGen : fallbackGen;
  if (this.select === null || (typeof this.select.id === 'string' && this.select.id.length > 0)) return;
  this.selectGen += 1;
  this.select.id = `select:restored:${this.selectGen}`;
  if (!Number.isInteger(this.select.gen)) this.select.gen = this.selectGen;
  if (this.select.confirmed !== true) {
    this.select.confirmed = false;
    if (this.select.confirmedIndex === undefined) this.select.confirmedIndex = null;
    if (this.select.questId === undefined) this.select.questId = null;
  }
}

/** @this {any} */
export function _restoreSerializedPack1State(/** @type {any} */ data) {
  if (data.cursorCameraTarget != null) {
    const valid = this.gamePack.id === 1 && ['x', 'y'].every((k) => Number.isInteger(data.cursorCameraTarget[k])
      && data.cursorCameraTarget[k] >= 0 && data.cursorCameraTarget[k] <= data.viewport?.maxscroll?.[k]);
    if (!valid) throw new RangeError('GameSession.deserialize: invalid cursor camera target');
    this.cursorCameraTarget = { ...data.cursorCameraTarget };
  }
  if (this.gamePack.id === 1) this.pendingLoader = data.pendingLoader == null ? null : { ...data.pendingLoader };
  if (data.pendingAcquisitions != null) {
    this.pendingAcquisitions = copyPendingAcquisitions(data.pendingAcquisitions, 'GameSession.deserialize');
  }
  if (data.pendingTimerExpiry === undefined) return;
  if (this.gamePack.id !== 1 || typeof data.pendingTimerExpiry !== 'boolean') {
    throw new TypeError('GameSession.deserialize: invalid pendingTimerExpiry');
  }
  this.pendingTimerExpiry = data.pendingTimerExpiry;
  if (data.pendingTimerExpiry !== true) return;
  if (data.pendingTimerExpiryMapId === undefined) {
    this.pendingTimerExpiryMapId = this.mapId;
    return;
  }
  if (!Number.isInteger(data.pendingTimerExpiryMapId) || !this.mapsById.has(data.pendingTimerExpiryMapId)) {
    throw new TypeError('GameSession.deserialize: invalid pendingTimerExpiryMapId');
  }
  this.pendingTimerExpiryMapId = data.pendingTimerExpiryMapId;
}

/** Throwing function decode for save validation (never halts). */

/** @this {any} */
export function decodeFunctionOrThrow(/** @type {any} */ map, /** @type {any} */ funcId) {
  const chunk = findById(map?.functions?.chunks, funcId);
  if (chunk === undefined) {
    // Approved ROP1-B272 (S02-06) / ROP1-B270 (S02-04) / ROP1-B277 (S02-02): synthetic function via script-overlay.
    const syntheticHex = syntheticFunctionHex(map.id, funcId, this.effectivePatchPolicy());
    if (syntheticHex !== null) {
      return this.loadFunctionChunk({ hex: syntheticHex }, map.id, funcId);
    }
    throw new RangeError(`GameSession.deserialize: missing function chunk ${funcId} for map ${map.id}`);
  }
  try {
    return this.loadFunctionChunk(chunk, map.id, funcId);
  } catch (error) {
    throw new RangeError(`GameSession.deserialize: function decode failed for map ${map.id} chunk ${funcId}: ${(/** @type {any} */ (error)).message}`, { cause: error });
  }
}

/** @this {any} */
export function loadFunctionChunk(/** @type {any} */ chunk, /** @type {any} */ mapId, /** @type {any} */ funcId) {
  const policy = this.effectivePatchPolicy();
  const syntheticHex = syntheticFunctionHex(mapId, funcId, policy);
  const bytes = hexToBytes(syntheticHex ?? chunk.hex);
  const instructions = decodeFunctionChunk(bytes, { mapId, chunkId: funcId }, this.scriptGeometry);
  if (!policy.isStrictOriginal) {
    this._applyInlineFunctionPatches(instructions, mapId, funcId, bytes, policy);
  }
  return instructions;
}

/** @this {any} */
export function _applyInlineFunctionPatches(/** @type {any} */ instructions, /** @type {any} */ mapId, /** @type {any} */ funcId, /** @type {any} */ bytes, /** @type {any} */ policy) {
  this._applyB126InlinePatch(instructions, mapId, funcId, policy);
  this._applyB144InlinePatch(instructions, mapId, funcId, policy);
  this._applyDeclarativeInstructionSites(instructions, mapId, funcId, bytes, policy);
}

/** @this {any} */
export function _applyB126InlinePatch(/** @type {any} */ instructions, /** @type {any} */ mapId, /** @type {any} */ funcId, /** @type {any} */ policy) {
  // Approved ROP1-B126 (S12-V01, round 14): the APK omitted keyword 64 from map 12; the port grants keyword 64 right after keyword 33 in chunks 20 and 21.
  if (mapId === 12 && (funcId === 20 || funcId === 21) && policy.isEnabled('ROP1-B126')) {
    const idx = instructions.findIndex((/** @type {any} */ ins) => ins.offset === 54 && ins.opcode === 56 && ins.operands[0] === 33);
    if (idx !== -1) {
      instructions.splice(idx + 1, 0, {
        opcode: 56, offset: 54, byteOffset: 54, operands: new Uint8Array([64, 2]),
      });
      this.firePatch('ROP1-B126', 'vm.loadFunctionChunk', { mapId, funcId });
    }
  }
}

/** @this {any} */
export function _applyB144InlinePatch(/** @type {any} */ instructions, /** @type {any} */ mapId, /** @type {any} */ funcId, /** @type {any} */ policy) {
  // Approved ROP1-B144 (S01-V01): Map 12 chunk 19 op 0 encodes invalid focus target (85, 66) so Map_setFocusObject (0x4f3cc) falls back to (0, 0); the port patches it to event-12 zone (6, 8) at (63, 47).
  if (mapId === 12 && funcId === 19 && policy.isEnabled('ROP1-B144')) {
    const op0 = instructions[0];
    if (op0?.offset === 0 && op0.opcode === 0 && op0.operands[0] === 85 && op0.operands[1] === 66) {
      op0.operands = new Uint8Array([6, 8]);
      this.firePatch('ROP1-B144', 'vm.loadFunctionChunk', { mapId, funcId });
    }
  }
}

/** @this {any} */
export function _applyDeclarativeInstructionSites(/** @type {any} */ instructions, /** @type {any} */ mapId, /** @type {any} */ funcId, /** @type {any} */ bytes, /** @type {any} */ policy) {
  // Approved ROP1-B172 (S02-V02), B199, B208, B276, B275: declarative instruction sites from script-overlay.js.
  const sites = /** @type {any} */ (getCorrectedInstructionSites(mapId, funcId, policy));
  if (sites.length === 0 || getPack1ScriptOverlayConstants().PACK1_FUNCTION_CORRECTION_HEX[`${mapId}:${funcId}`] !== bytesToHex(bytes)) return;
  for (const site of sites) {
    if (site.suppressWrite === true) {
      // Approved ROP1-B275 (S12-V01): maps 27/28/30/31 ship five unguarded first-entry op56(id,1) registrations; suppress the write while clearCount is 0.
      if (this.game.clearCount >= 1) continue;
      const at = instructions.findIndex((/** @type {any} */ ins) => ins.offset === site.offset && ins.opcode === site.opcode
        && ins.operands.length === site.originalOperands.length
        && site.originalOperands.every((/** @type {any} */ value, /** @type {any} */ index) => ins.operands[index] === value));
      if (at !== -1) {
        instructions[at].b275SuppressWrite = true;
        this.firePatch(site.approved, 'script.instruction', { mapId, chunkId: funcId, offset: site.offset });
      }
      continue;
    }
    if (site.insert === true) {
      const at = instructions.findIndex((/** @type {any} */ ins) => ins.offset === site.offset && ins.opcode === site.beforeOpcode
        && ins.operands.length === site.beforeOperands.length
        && site.beforeOperands.every((/** @type {any} */ value, /** @type {any} */ index) => ins.operands[index] === value));
      if (at !== -1) {
        instructions.splice(at, 0, {
          opcode: site.opcode, offset: site.offset, byteOffset: site.offset,
          operands: Uint8Array.from(site.correctedOperands),
        });
        this.firePatch(site.approved, 'script.instruction', { mapId, chunkId: funcId, offset: site.offset });
      }
      continue;
    }
    const target = instructions.find((/** @type {any} */ ins) => ins.offset === site.offset && ins.opcode === site.opcode
      && ins.operands.length === site.originalOperands.length
      && site.originalOperands.every((/** @type {any} */ value, /** @type {any} */ index) => ins.operands[index] === value));
    if (target !== undefined) {
      target.operands = Uint8Array.from(site.correctedOperands);
      this.firePatch(site.approved, 'script.instruction', { mapId, chunkId: funcId, offset: site.offset });
    }
  }
}


/** Parse one condition chunk and apply Approved Pack 1 overlays under PatchPolicy. */

/** @this {any} */
export function loadConditionChunk(/** @type {any} */ map, /** @type {any} */ bytes, /** @type {any} */ chunkId) {
  const nodes = parseConditionChunk(bytes, map.functions.chunks.length, { mapId: map.id, chunkId }, this.scriptGeometry);
  applyPack1ConditionCorrections(nodes, map.id, chunkId, bytes, this.effectivePatchPolicy());
  return nodes;
}

/** Exact Pack1 loader union shared by live admission and debug restore. */

/** @this {any} */
export function validatePendingLoader(/** @type {any} */ data) {
  const loader = data.pendingLoader;
  this._loaderNeed(this.gamePack.id === 1 && data.wait === 'loader'
    && loader !== null && typeof loader === 'object' && !Array.isArray(loader), 'invalid loader owner');
  const flags = /** @type {any} */ ({ ...this._loaderFlagsPartA(loader), ...this._loaderFlagsPartB(loader) });
  const kindName = Object.keys(flags).find((key) => flags[key]);
  const keys = this._loaderExpectedKeys(kindName);
  this._loaderNeed(Object.values(flags).some(Boolean)
    && Object.keys(loader).length === keys.length
    && keys.every(/** @param {any} key */ (key) => Object.hasOwn(loader, key)), 'invalid loader request');
  this._validateLoaderKind(data, loader, flags);
  this._validateLoaderTarget(data, loader, flags);
  this._loaderNeed(this._loaderOwnsDrainedEvent(data), 'loader must exclusively own the drained event');
}

/** @this {any} */
export function _loaderNeed(/** @type {any} */ cond, /** @type {any} */ message) {
  if (!cond) throw new RangeError(`GameSession loader: ${message}`);
}

/** @this {any} */
export function _loaderFlagsPartA(/** @type {any} */ loader) {
  return {
    fresh: loader.kind === 6 && loader.reason === 'new-game',
    nextcycle: loader.kind === 6 && loader.reason === 'gameover-nextcycle',
    checkpoint: loader.kind === 6 && loader.reason === 'checkpoint-load',
    map: loader.kind === 7 && loader.reason === 'event-map',
    miniExit: loader.kind === 7 && loader.reason === 'minigame-exit',
  };
}

/** @this {any} */
export function _loaderFlagsPartB(/** @type {any} */ loader) {
  return {
    gameoverRetry: loader.kind === 7 && loader.reason === 'gameover-retry',
    mini: loader.kind === 8 && loader.reason === 'event-minigame',
    credits: loader.kind === 10 && loader.reason === 'gameover-credits',
    gameoverMenu: loader.kind === 5 && loader.reason === 'gameover-menu',
    creditsMenu: loader.kind === 5 && loader.reason === 'credits-menu',
  };
}

/** @this {any} */
export function _loaderExpectedKeys(/** @type {any} */ kindName) {
  if (LOADER_ROUTE_KINDS.has(kindName)) return ['kind', 'reason', 'originMapId', 'targetMapId', 'route'];
  if (LOADER_MENU_KINDS.has(kindName)) return ['kind', 'reason', 'originMapId', 'gameOverId'];
  if (LOADER_TARGET_KINDS.has(kindName)) return ['kind', 'reason', 'originMapId', 'targetMapId'];
  return ['kind', 'reason', 'originMapId', 'miniId'];
}

/** @this {any} */
export function _validateLoaderKind(/** @type {any} */ data, /** @type {any} */ loader, /** @type {any} */ flags) {
  if (flags.fresh) { this._validateFreshLoader(data, loader); return; }
  if (flags.nextcycle) { this._validateNextcycleLoader(data, loader); return; }
  if (flags.checkpoint) { this._validateCheckpointLoader(data, loader); return; }
  if (flags.credits || flags.gameoverMenu || flags.creditsMenu) {
    this._validateLoaderMenuKind(data, loader, flags);
    return;
  }
  this._validateOriginLoader(data, loader);
}

/** @this {any} */
export function _validateFreshLoader(/** @type {any} */ data, /** @type {any} */ loader) {
  this._loaderNeed(loader.originMapId === null && data.mapId === null && data.pendingMapId === null
    && loader.targetMapId === NEW_GAME_MAP_ID && (loader.route === 0 || loader.route === 1), 'invalid fresh loader');
}

/** @this {any} */
export function _validateNextcycleLoader(/** @type {any} */ data, /** @type {any} */ loader) {
  this._loaderNeed(loader.originMapId === data.mapId && (loader.originMapId === null
    || (Number.isInteger(loader.originMapId) && this.mapsById.has(loader.originMapId)))
    && data.pendingMapId === null && loader.targetMapId === NEW_GAME_MAP_ID && loader.route === 1,
  'invalid gameover nextcycle loader');
}

/** @this {any} */
export function _validateCheckpointLoader(/** @type {any} */ data, /** @type {any} */ loader) {
  this._loaderNeed(loader.originMapId === null && data.mapId === null && data.pendingMapId === null
    && Number.isInteger(loader.targetMapId) && this.mapsById.has(loader.targetMapId), 'invalid checkpoint loader');
}

/** @this {any} */
export function _validateLoaderMenuKind(/** @type {any} */ data, /** @type {any} */ loader, /** @type {any} */ flags) {
  const expectedId = flags.gameoverMenu ? 3 : 2;
  const message = flags.credits || flags.creditsMenu ? 'invalid credits loader' : 'invalid gameover menu loader';
  this._loaderNeed(loader.originMapId === data.mapId && (loader.originMapId === null
    || (Number.isInteger(loader.originMapId) && this.mapsById.has(loader.originMapId)))
    && loader.gameOverId === expectedId && data.pendingMapId === null,
  message);
}

/** @this {any} */
export function _validateOriginLoader(/** @type {any} */ data, /** @type {any} */ loader) {
  this._loaderNeed(Number.isInteger(loader.originMapId) && loader.originMapId === data.mapId
    && this.mapsById.has(loader.originMapId), 'invalid loader origin');
}

/** @this {any} */
export function _validateLoaderTarget(/** @type {any} */ data, /** @type {any} */ loader, /** @type {any} */ flags) {
  if (flags.map || flags.miniExit || flags.gameoverRetry) {
    this._validateLoaderMapTarget(data, loader, flags);
    return;
  }
  if (flags.mini) this._validateLoaderMiniTarget(data, loader);
}

/** @this {any} */
export function _validateLoaderMapTarget(/** @type {any} */ data, /** @type {any} */ loader, /** @type {any} */ flags) {
  this._loaderNeed(Number.isInteger(loader.targetMapId) && this.mapsById.has(loader.targetMapId)
    && data.pendingMapId === null, 'invalid loader map');
  if (flags.miniExit) this._loaderNeed(loader.targetMapId === loader.originMapId, 'mini exit must reload its origin');
  if (flags.gameoverRetry) this._loaderNeed(loader.targetMapId === GAMEOVER_RETRY_MAP, 'gameover retry must load map16');
}

/** @this {any} */
export function _validateLoaderMiniTarget(/** @type {any} */ data, /** @type {any} */ loader) {
  this._loaderNeed(Number.isInteger(loader.miniId) && loader.miniId >= 0 && loader.miniId <= 6, 'invalid loader mini');
  this._loaderNeed(data.pendingMapId === null || (Number.isInteger(data.pendingMapId)
    && this.mapsById.has(data.pendingMapId)), 'invalid retained loader map');
}

/** @this {any} */
export function _loaderOwnsDrainedEvent(/** @type {any} */ data) {
  return Array.isArray(data.funcQueue) && data.funcQueue.length === 0 && data.pendingRequest === null
    && data.skipping === false && data.yieldTo === null && data.delayTicks === 0
    && data.dialogue === null && data.popup === null && data.select === null;
}


/** Resume a room checkpoint into a fresh Pack 1 session. */

/** @this {any} */
export function throwIfBlocked() {
  if (this.error !== null) {
    throw new GameHaltError({ ...this.error });
  }
}

/**
 * Room idle: ordinary event end (initTemp 0x38014 only). Kept self-contained
 * on GameSession so pause-swap-reset-host sandbox extraction executes directly.
 */

/** @this {any} */
export function endEventToIdle(idleDrain = false) {
  this.nativeWaitAck = null;
  if (this.gamePack.id === 1) this.pendingLoader = null;
  if (this.gamePack.id === 1 && !this.nativeCursorRoomActive) this.nativeCursorNeedsCheck = true;
  this.nativeCursorRoomActive = true;
  this.game.cursorVisible = true;
  this.funcQueue = [];
  this.wait = null;
  this.yieldTo = null;
  this.delayTicks = 0;
  this.dialogue = null;
  this.cameraTarget = null;
  this.cameraKind = null;
  this.cameraPhase = null;
  this.popup = null;
  this.select = null;
  this.skipping = false;
  this.nativeSkipKeepReplace = false;
  this.mapFx = null;
  this.cursorGlide = null;
  // Approved ROP1-B232 (S05-V04): drop a scripted glide pan when returning inside the dead zone.
  if (!idleDrain && typeof this.dropScriptedGestureCameraTarget === 'function') {
    this.dropScriptedGestureCameraTarget();
  }
}

// ---- decoding, conditions & side effects ----
