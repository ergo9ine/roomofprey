// @ts-check
/**
 * Pack 1 canonical game VM: GameSession runs actual map bytecode over
 * recovered map data for all 71 maps by directly composing the pure,
 * pack-neutral EventMgr core (`src/platform/event-vm/vm-core.js`) with
 * Pack 1's declarative script/bytecode overlay layer
 * (`src/platform/contracts/patch-overlays.js` + `patch-policy.js`).
 *
 * Contracts implemented (see .analysis/opencode/full-vm-conditions.md and
 * full-vm-dispatch.md; map-0 specifics in room0-native-contract.md):
 * - Map entry evaluates condition chunk 0 with trigger type 255; OK/inspect
 *   dispatches trigger 1 with the object's event id; map edges dispatch
 *   trigger 255 with the edge-mapped event id; opcode 20 redispatches
 *   trigger 255 with its signed operand.
 * - Condition streams queue EVERY function reference and keep evaluating
 *   subsequent conditions until false/EOF; side effects and queued
 *   functions survive a false. Branch tables stop at the first alternative
 *   that enqueued >= 1 function (enqueue-based win).
 * - Caller rule: handler return 1 continues in the same pump, 0 yields.
 * - Opcode 25 is deferred: it stores a pending map id and yields; the map
 *   loads only after the queue drains (plus the status-recheck lifecycle).
 * - Opcode 20 replaces the event; opcodes 18/19 raise typed gameover/minigame
 *   handoffs on the next tick and never auto-succeed. Choices (50/51) block
 *   on an explicit validated selection that sets the corresponding quest bit.
 * - Title (28) needs 24 render acknowledgements (counter 23 -> -1); ticks
 *   wait while the counter is >= 0. Condition 15 suppresses the title.
 * - PatchPolicy (`patchMode: 'patched' | 'strict-original'`, `policy`,
 *   `onPatchFired`) governs every Pack 1 approved script/behavioral overlay.
 *
 * Browser-safe: no DOM/Audio/Buffer/process/fs.
 */
import '../domain/patches/index.js';
import {
  createEventVmCore,
  GameHaltError,
  normalizeCharacterData,
  copyNativeUseData,
} from '../../../platform/event-vm/vm-core.js';
import {
  createPatchPolicy,
  STRICT_ORIGINAL_POLICY,
  getActivePatchPolicy,
} from '../../../platform/contracts/patch-policy.js';
import {
  getPack1ScriptOverlayConstants,
  syntheticFunctionHex,
  applyPack1ConditionCorrections,
  getCorrectedInstructionSites,
  getApprovedSideEffects,
  lookupChoiceLabelOverlay,
} from '../../../platform/contracts/patch-overlays.js';
import { decodeFunctionChunk, parseConditionChunk } from '../../../platform/classic/script.js';
import { ROP1_PACK } from '../../../game/registry.js';
import { pack1NativeRandom } from '../domain/native-random.js';
import { NativeDirectionKeyState } from '../domain/native-direction-key.js';
import { NativeCursorInput, checkNativeCursorContact } from './player-actions.js';
import {
  hexToBytes,
  targetScroll,
  CAMERA_SMOOTH_STEP,
  MAX_AUTO_STEPS,
  VIEWPORT,
} from '../../../platform/classic/opening.js';
import {
  createGameState,
  getSwitchEvent,
  setSwitchEvent,
  getSwitchUnder,
  setSwitchUnder,
  getSwitchChar,
  setSwitchChar,
  getSwitchQuest,
  setSwitchQuest,
  getSwitchKeyword,
  setSwitchKeyword,
  condDefaultSw,
  condUnderSw,
  setSwitchMiniMap,
  setEdgeMap,
  edgeEventFor,
  initUseData,
  setUseItemSlot,
  setUseChar,
  insertItem,
  removeItemAll,
  haveItem,
  writeNpcSwitch,
  snapshotState,
  restoreState,
  STATE_VERSION,
  INVENTORY_MAX_SLOTS,
} from '../../../platform/classic/state.js';
import {
  createProfile,
  getSwitchEnd,
  setSwitchEndOn,
  canStartNewCycle,
  exportProfile,
  ENDING_MAX_ID,
} from '../../../platform/classic/profile.js';
import { minimapAddress } from '../../../platform/classic/minimap.js';

export {
  GameHaltError,
  normalizeCharacterData,
};

/** Pack 1 script-overlay constants via the platform provider contract
 * (real arrays once Pack 1 registers its provider; frozen empty
 * fallbacks before registration). Internal reads below look these up
 * dynamically per call via `getPack1ScriptOverlayConstants()`. */
export const APPROVED_CORRECTED_INSTRUCTION_SITES = getPack1ScriptOverlayConstants().APPROVED_CORRECTED_INSTRUCTION_SITES;
export const APPROVED_SIDE_EFFECTS = getPack1ScriptOverlayConstants().APPROVED_SIDE_EFFECTS;
export const APPROVED_CHOICE_LABEL_CORRECTIONS = getPack1ScriptOverlayConstants().APPROVED_CHOICE_LABEL_CORRECTIONS;

const BY_ID_CACHE = new WeakMap();
function findById(/** @type {any} */ list, /** @type {any} */ id) {
  if (!Array.isArray(list)) return undefined;
  let cached = BY_ID_CACHE.get(list);
  if (!cached || cached.len !== list.length) {
    const map = new Map();
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      if (item !== undefined && item !== null && !map.has(item.id)) {
        map.set(item.id, item);
      }
    }
    cached = { len: list.length, map };
    BY_ID_CACHE.set(list, cached);
  }
  return cached.map.get(id);
}

/** NEW GAME starts on map 105 (LoadFrame_Process 0x4d868). */
export const NEW_GAME_MAP_ID = 105;

/** Map-entry condition chunk and trigger (onMsgMapEvent 0x397c4). */
export const ENTRY_CONDITION_CHUNK = 0;
export const TRIGGER_ENTRY = 255;
export const TRIGGER_INSPECT = 1;

/** Timer-expiry event chunk/bit (GameFrame_drawTimer 0x3d620). */
export const TIMER_EVENT_CHUNK = 11;

/**
 * Native player-cursor deadzones (Cursor_InitCursorValue 0x30da8..dd0):
 * viewport-relative bounds around the displayed map area. While the cursor
 * stays inside, only it moves; past a deadzone edge the camera follows by
 * the same applied delta (ordinary move option 0), clamped to maxscroll.
 */
export const PLAYER_DEADZONE_X = 40;
export const PLAYER_DEADZONE_Y = 20;

/** Native cursor world bounds per axis: 4 .. mapSize - 10. */
export const PLAYER_CURSOR_MIN = 4;
export const PLAYER_CURSOR_MAX_MARGIN = 10;

/**
 * Pure ordinary-follow step (Cursor_moveX 0x31178..264 / Cursor_moveY
 * 0x30e9c..f88, move option 0): clamp the candidate to world bounds, then
 * apply the same movement delta to the camera only past the deadzone edge
 * in the pushed direction and only while scroll has room.
 */
export function applyCursorDelta(/** @type {any} */ cursor, /** @type {any} */ camera, /** @type {any} */ view, /** @type {any} */ dxPx, /** @type {any} */ dyPx) {
  const lo = PLAYER_CURSOR_MIN;
  const hiX = Math.max(lo, view.dims.w - PLAYER_CURSOR_MAX_MARGIN);
  const hiY = Math.max(lo, view.dims.h - PLAYER_CURSOR_MAX_MARGIN);
  let x = cursor.x;
  let y = cursor.y;
  let camX = camera.x;
  let camY = camera.y;
  if (dxPx !== 0) {
    const cand = Math.max(lo, Math.min(hiX, x + dxPx));
    const applied = cand - x;
    if (applied > 0) {
      if (cand - camX > view.displayed.w - PLAYER_DEADZONE_X && camX < view.maxscroll.x) {
        camX = Math.min(view.maxscroll.x, camX + applied);
      }
    } else if (applied < 0) {
      if (cand - camX < PLAYER_DEADZONE_X && camX > 0) {
        camX = Math.max(0, camX + applied);
      }
    }
    x = cand;
  }
  if (dyPx !== 0) {
    const cand = Math.max(lo, Math.min(hiY, y + dyPx));
    const applied = cand - y;
    if (applied > 0) {
      if (cand - camY > view.displayed.h - PLAYER_DEADZONE_Y && camY < view.maxscroll.y) {
        camY = Math.min(view.maxscroll.y, camY + applied);
      }
    } else if (applied < 0) {
      if (cand - camY < PLAYER_DEADZONE_Y && camY > 0) {
        camY = Math.max(0, camY + applied);
      }
    }
    y = cand;
  }
  return { cursor: { x, y }, camera: { x: camX, y: camY } };
}

export function playerMoveStep(/** @type {any} */ cursor, /** @type {any} */ camera, /** @type {any} */ view, /** @type {any} */ dirX, /** @type {any} */ dirY, /** @type {any} */ step) {
  return applyCursorDelta(cursor, camera, view, dirX * step, dirY * step);
}

/**
 * Native tap-rejection predicate for PKG-C (Cursor_forTouchMoveX 0x31b3c /
 * Cursor_forTouchMoveY 0x3109c range check): a world point is on-map iff it
 * lies inside the native cursor clamp window 4..mapSize-10 per axis.
 */
export function isWorldPointOnMap(/** @type {any} */ snapshot, /** @type {any} */ x, /** @type {any} */ y) {
  const dims = snapshot?.viewport?.dims;
  if (!dims || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  if (!Number.isFinite(dims.w) || !Number.isFinite(dims.h)) return false;
  const hiX = Math.max(PLAYER_CURSOR_MIN, dims.w - PLAYER_CURSOR_MAX_MARGIN);
  const hiY = Math.max(PLAYER_CURSOR_MIN, dims.h - PLAYER_CURSOR_MAX_MARGIN);
  return x >= PLAYER_CURSOR_MIN && x <= hiX && y >= PLAYER_CURSOR_MIN && y <= hiY;
}

/**
 * Native tap-accept window for PKG-C (Cursor_forTouchMoveX range check
 * 0x31b6c..0x31b8c / forTouchMoveY 0x3109c): in world coords the window is
 * the displayed map strip camera..camera+displayed per axis.
 */
export function isWorldPointInDisplayedMap(/** @type {any} */ snapshot, /** @type {any} */ x, /** @type {any} */ y) {
  const viewport = snapshot?.viewport;
  const camera = snapshot?.camera;
  if (!viewport || !camera || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  const { dims, displayed } = viewport;
  if (!dims || !displayed) return false;
  const finiteParts = [dims.w, dims.h, displayed.w, displayed.h, camera.x, camera.y];
  if (!finiteParts.every((/** @type {any} */ v) => Number.isFinite(v))) return false;
  return x >= camera.x && x <= camera.x + displayed.w
    && y >= camera.y && y <= camera.y + displayed.h;
}

export const TIMER_EVENT_BIT = 110;

/** Title counter initial value (op28, _mapTitleFrame = 23). */
export const TITLE_INITIAL = 23;

/** Effect sprite anchor: direction 1, base position. */
export const EFFECT_BASE_X = 120;
export const EFFECT_BASE_Y = 200;
export const EFFECT_DIRECTION = 1;

/** State snapshot version for serialize()/deserialize(). */
export const VM_VERSION = 1;

/** Room-checkpoint version for exportCheckpoint()/importCheckpoint(). */
export const CHECKPOINT_VERSION = 1;

/**
 * Minigame success event bits by ID (MINIGAME_SUC_SWITCH table at 0x6e6a4,
 * native bytes [104, 105, 106, 107, 108, 109, 109]).
 */
export const MINIGAME_SUCCESS_FLAGS = Object.freeze([104, 105, 106, 107, 108, 109, 109]);

/** Minigame origin maps by ID (reloaded after the handoff). */
export const MINIGAME_ORIGIN_MAPS = Object.freeze([17, 19, 20, 22, 22, 25, 25]);

/** Valid minigame completion outcomes. */
export const MINIGAME_OUTCOMES = Object.freeze(['success', 'failure', 'return', 'timeout']);

/** GameOver kinds with distinct progression outcomes (0x3ded0/0x3e41c). */
export const GAMEOVER_RETRY_MAP = 16;

const PACK1_SKIP_YIELD_WAITS = new Set(['animation', 'image', 'yield', 'yieldTo', 'title']);
const PATCH_STATE_CHANNELS = Object.freeze(['state']);
const PATCH_STATE_PATHS = Object.freeze(['state']);
const PATCH_VISUAL_CHANNELS = Object.freeze(['visual']);
const PATCH_VISUAL_PATHS = Object.freeze(['visual.framebuffer', 'visual.draws']);

const toSigned8 = (/** @type {any} */ v) => (v > 127 ? v - 256 : v);
const toSigned16 = (/** @type {any} */ lo, /** @type {any} */ hi) => {
  const u = (lo & 0xff) | ((hi & 0xff) << 8);
  return u > 32767 ? u - 65536 : u;
};

function bytesToHex(/** @type {any} */ bytes) {
  let hex = '';
  for (const byte of bytes) hex += byte.toString(16).padStart(2, '0');
  return hex;
}

/** Packed ids held by Approved ROP1-B30 until a pack-1 slot is free. */
function copyPendingAcquisitions(/** @type {any} */ value, /** @type {any} */ label) {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new TypeError(`${label}: pendingAcquisitions must be an array`);
  const out = [];
  for (const packed of value) {
    if (!Number.isInteger(packed) || packed < 0 || packed > 199) {
      throw new RangeError(`${label}: pending acquisition ${packed} outside 0..199`);
    }
    out.push(packed);
  }
  return out;
}

function resolveSessionPatchPolicy(/** @type {any} */ { patchMode, policy, onPatchFired } = {}) {
  if (policy !== undefined && policy !== null) return policy;
  if (patchMode !== undefined || onPatchFired !== undefined) {
    return createPatchPolicy({
      mode: patchMode ?? 'patched',
      onPatchFired: onPatchFired ?? null,
    });
  }
  return null;
}

function normalizeCursorSpriteDefs(/** @type {any} */ spritesInput) {
  if (spritesInput instanceof Map) return spritesInput;
  const list = Array.isArray(spritesInput) ? spritesInput : spritesInput.sprites;
  return new Map(list.map((/** @type {any} */ record) => [record.name, record]));
}

const SESSION_CORES = new WeakMap();
const SESSION_POLICIES = new WeakMap();

function createRoP1Core(/** @type {any} */ session, /** @type {any} */ options, initialize = true) {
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
 * @param {GameSession} session
 * @param {{ clearCount?: number }} [options]
 * @returns {any} fresh game state
 */
function createPack1GameState(session, { clearCount } = {}) {
  const priorUseData = session.game?.useData;
  const fresh = createGameState({ clearCount });
  if (session.gamePack?.id === 1 && !session.patchEnabled('ROP1-B129')) {
    fresh.useData = Array.isArray(priorUseData) ? copyNativeUseData(priorUseData) : [0, 0, 0];
  }
  return fresh;
}

function copyCheckpointBytes(/** @type {any} */ value, /** @type {any} */ label) {
  if (!Array.isArray(value)) throw new TypeError(`GameSession.importCheckpoint: ${label} must be an array`);
  for (const byte of value) {
    if (!Number.isInteger(byte) || byte < 0 || byte > 255) {
      throw new RangeError(`GameSession.importCheckpoint: ${label} must hold u8 bytes`);
    }
  }
  return [...value];
}

function validateCheckpointFields(/** @type {any} */ data) {
  if (data === null || typeof data !== 'object' || data.version !== CHECKPOINT_VERSION || data.kind !== 'room-checkpoint') {
    throw new TypeError(`GameSession.importCheckpoint: unsupported checkpoint ${data?.version ?? 'missing'}`);
  }
  if (data.route !== 0 && data.route !== 1) {
    throw new RangeError(`GameSession.importCheckpoint: route must be 0 or 1, got ${data?.route}`);
  }
  validateCheckpointInventoryAndTimer(data);
  const npc = validateCheckpointNpcSwitches(data.npcSwitches);
  return {
    eventBytes: copyCheckpointBytes(data.eventBytes, 'eventBytes'),
    underBytes: copyCheckpointBytes(data.underBytes, 'underBytes'),
    charBytes: copyCheckpointBytes(data.charBytes, 'charBytes'),
    questBytes: copyCheckpointBytes(data.questBytes, 'questBytes'),
    keywordBytes: copyCheckpointBytes(data.keywordBytes, 'keywordBytes'),
    minimapBytes: copyCheckpointBytes(data.minimapBytes ?? [], 'minimapBytes'),
    npc,
  };
}

function validateCheckpointInventoryAndTimer(/** @type {any} */ data) {
  if (!Array.isArray(data.inventory) || data.inventory.length > INVENTORY_MAX_SLOTS) {
    throw new RangeError('GameSession.importCheckpoint: inventory must hold at most 15 slots');
  }
  for (const type of data.inventory) {
    if (!Number.isInteger(type) || type < 0 || type > 99) {
      throw new RangeError(`GameSession.importCheckpoint: inventory item ${type} outside 0..99`);
    }
  }
  validateCheckpointTimer(data);
  if (data.timerRemainingMs !== null && (!Number.isFinite(data.timerRemainingMs) || data.timerRemainingMs < 0)) {
    throw new RangeError('GameSession.importCheckpoint: timerRemainingMs must be null or finite >= 0');
  }
}

function validateCheckpointTimer(/** @type {any} */ data) {
  if (data.timer === null || typeof data.timer !== 'object'
    || !Number.isInteger(data.timer.minutes) || data.timer.minutes < 0 || data.timer.minutes > 255
    || typeof data.timer.running !== 'boolean') {
    throw new TypeError('GameSession.importCheckpoint: timer must be { minutes u8, running bool }');
  }
}

function validateCheckpointNpcSwitches(/** @type {any} */ npcSwitches) {
  if (npcSwitches === null || typeof npcSwitches !== 'object') {
    throw new TypeError('GameSession.importCheckpoint: npcSwitches must be an object');
  }
  /** @type {any} */ const npc = {};
  for (const [mapKey, motions] of Object.entries(npcSwitches)) {
    if (!Number.isInteger(Number(mapKey)) || motions === null || typeof motions !== 'object') {
      throw new TypeError('GameSession.importCheckpoint: npcSwitches must map map ids to motion objects');
    }
    npc[mapKey] = {};
    for (const [index, motion] of Object.entries(motions)) {
      if (!Number.isInteger(Number(index)) || Number(index) < 0 || motion !== (motion & 3)) {
        throw new RangeError('GameSession.importCheckpoint: npc motions must be non-negative indices to 2-bit values');
      }
      npc[mapKey][index] = motion;
    }
  }
  return npc;
}

// Pack 1 bytecode opcode handlers (opcodes 0..59 + default), extracted
// verbatim from GameSession.execute's switch: each handler runs with the
// session as `s` and a ctx bag, preserving the original entry.pc += 1
// placement inside every arm.
/** @param {any} s @param {any} ctx @returns {any} */
function execOp0(s, ctx) {
  const { entry, operands } = ctx;
  const [kind, index] = operands;
  const { x, y } = s.resolveSharedObject(kind, index);
  const target = targetScroll(x, y, s.viewport);
  s.effects.push({ type: 'focus', mapId: s.mapId, kind, index, x, y });
  entry.pc += 1;
  if (s.skipping) {
    s.camera = { ...target };
    s.cameraEffOn = false;
    s.cameraPhase = null;
    s.moveCenter();
    s.effects.push({ type: 'cameraDone', mapId: s.mapId, kind: 'smooth', x: s.camera.x, y: s.camera.y, via: 'skip' });
    return 1;
  }
  s.startCamera('smooth', target, [0, 0, 0, 0]);
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp1(s, ctx) {
  const { entry, operands } = ctx;
  const target = targetScroll(
    toSigned16(operands[0], operands[1]), toSigned16(operands[2], operands[3]), s.viewport,
  );
  entry.pc += 1;
  if (s.skipping) {
    s.camera = { ...target };
    s.cameraEffOn = false;
    s.cameraPhase = null;
    s.moveCenter();
    s.effects.push({ type: 'cameraDone', mapId: s.mapId, kind: 'direct', x: s.camera.x, y: s.camera.y, via: 'skip' });
    return 1;
  }
  s.startCamera('direct', target, operands);
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp2(s, ctx) {
  const { entry, operands } = ctx;
  const target = targetScroll(
    toSigned16(operands[0], operands[1]), toSigned16(operands[2], operands[3]), s.viewport,
  );
  entry.pc += 1;
  if (s.skipping) {
    s.camera = { ...target };
    s.cameraEffOn = false;
    s.cameraPhase = null;
    s.moveCenter();
    s.effects.push({ type: 'cameraDone', mapId: s.mapId, kind: 'smooth', x: s.camera.x, y: s.camera.y, via: 'skip' });
    return 1;
  }
  s.startCamera('smooth', target, operands);
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp3(s, ctx) {
  const { entry, operands } = ctx;
  if (s.gamePack.id === 1) s.cursorCameraTarget = null;
  const [direct, x0, x1, y0, y1] = operands;
  const x = toSigned16(x0, x1);
  const y = toSigned16(y0, y1);
  s.game.focusMove = { direct, x, y };
  s.effects.push({ type: 'focusMove', mapId: s.mapId, direct, x, y });
  entry.pc += 1;
  const target = targetScroll(x, y, s.viewport);
  if (direct !== 0) {
    s.camera = { ...target };
    s.cameraEffOn = true;
    s.cameraTarget = target;
    s.cameraKind = 'direct';
    s.cameraPhase = null;
    s.game.focus = { kind: null, index: null, x, y, phase: 'direct', counter: 2, direct };
    s.effects.push({ type: 'cameraApplied', mapId: s.mapId, kind: 'direct', x, y });
    if (s.skipping) {
      s.finishFocusInstant();
      return 1;
    }
    s.wait = 'focus';
    return 0;
  }
  s.game.focus = { kind: null, index: null, x, y, phase: 'move', counter: 0, direct };
  s.startFocusMove(target);
  if (s.skipping) {
    s.finishFocusInstant();
    return 1;
  }
  s.wait = 'focus';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp4(s, ctx) {
  const { entry } = ctx;
  if (s.gamePack.id === 1) s.cursorCameraTarget = null;
  const prev = s.game.focus;
  s.game.focus = {
    kind: prev?.kind ?? null,
    index: prev?.index ?? null,
    x: prev?.x ?? 0,
    y: prev?.y ?? 0,
    phase: 'cancel',
    counter: 5,
    direct: 0,
  };
  s.cameraEffOn = true;
  s.effects.push({ type: 'focusCancel', mapId: s.mapId });
  entry.pc += 1;
  if (s.skipping) {
    s.finishFocusInstant();
    return 1;
  }
  s.wait = 'focus';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp5(s, ctx) {
  const { entry, operands } = ctx;
  s.game.flashlight = operands[0] === 1;
  s.effects.push({ type: 'flashlight', mapId: s.mapId, enabled: s.game.flashlight });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp6(s, ctx) {
  const { entry, operands } = ctx;
  const x = toSigned16(operands[0], operands[1]);
  const y = toSigned16(operands[2], operands[3]);
  s.moveCursorImmediate(x, y, 'direct');
  entry.pc += 1;
  if (s.gamePack.id === 1 && s.skipping) return 1;
  s.wait = 'cursor';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp7(s, ctx) {
  const { entry, operands } = ctx;
  const x = toSigned16(operands[0], operands[1]);
  const y = toSigned16(operands[2], operands[3]);
  entry.pc += 1;
  if (s.skipping) {
    s.moveCursorImmediate(x, y, 'type1');
    return 1;
  }
  s.startCursorGlide(x, y, 'type1');
  s.wait = 'cursor';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp8(s, ctx) {
  const { entry } = ctx;
  s.moveCenter(true);
  s.effects.push({ type: 'cursorMove', mapId: s.mapId, kind: 'center', ...s.game.cursor });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp9(s, ctx) {
  const { entry } = ctx;
  s.clearUseData();
  s.game.cursorType = 0;
  if (s.gamePack.id === 1) s.nativeCursorInput?.changeType('examine');
  s.effects.push({ type: 'useClear', mapId: s.mapId });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp10(s, ctx) {
  const { entry, operands } = ctx;
  s.game.cursorVisible = operands[0] === 1;
  s.effects.push({ type: 'cursorShow', mapId: s.mapId, visible: s.game.cursorVisible });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp11(s, ctx) {
  const { entry, operands } = ctx;
  s.game.cursorDefSpd = operands[0];
  s.game.cursorFastSpd = operands[1];
  s.effects.push({ type: 'cursorSpeed', mapId: s.mapId, def: operands[0], fast: operands[1] });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp12(s, ctx) {
  const { entry, operands } = ctx;
  const removed = removeItemAll(s.game, operands[0]);
  s.clearUseData();
  if (s.game.cursorType === 1) s.game.cursorType = 0;
  s.game.useCursorIdx = -1;
  s.effects.push({ type: 'removeItem', mapId: s.mapId, packed: operands[0], removed });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp13(s, ctx) {
  const { entry, operands } = ctx;
  const removed = operands.map((/** @type {any} */ packed) => removeItemAll(s.game, packed));
  s.clearUseData();
  if (s.game.cursorType === 1) s.game.cursorType = 0;
  s.game.useCursorIdx = -1;
  s.effects.push({ type: 'removeItem', mapId: s.mapId, packed: operands, removed });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp14(s, ctx) {
  const { entry, operands } = ctx;
  entry.pc += 1;
  if (s.skipping) {
    s.delayTicks = 0;
    s.effects.push({ type: 'delay', mapId: s.mapId, ticks: operands[0], via: 'skip' });
    return 1;
  }
  s.delayTicks = operands[0];
  s.wait = 'delay';
  s.effects.push({ type: 'delay', mapId: s.mapId, ticks: operands[0] });
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp15(s, ctx) {
  const { entry, operands, diag } = ctx;
  const [spriteId, mode] = operands;
  const frameCount = s.spriteFrameCount(spriteId, 0, diag);
  // Approved ROP1-B12 (S03-05) / Approved ROP1-B74 (S19-01): select each effect's own image bank.
  const useOwnBank = s.patchEnabled('ROP1-B12') || s.patchEnabled('ROP1-B74');
  // SS_LoadSprite installs the shared bank only for RMES0. A later
  // effect keeps that bank until the sprite is released or the map unloads.
  const sharedBankLoaded = spriteId === 0 || s.effectSprite?.imageBankId === 0;
  const imageBankId = useOwnBank ? spriteId : (sharedBankLoaded ? 0 : null);
  s.effectSprite = {
    id: spriteId, seq: 0, frame: 0, counter: 0, mode, frameCount,
    x: EFFECT_BASE_X, y: EFFECT_BASE_Y, direction: EFFECT_DIRECTION,
    ...(s.gamePack.id === 1 ? { imageBankId } : {}),
  };
  if (useOwnBank && spriteId !== 0) s.firePatch('ROP1-B74', 'vm.execute.op15', { mapId: s.mapId, spriteId }, true);
  s.effects.push({ type: 'loadSprite', mapId: s.mapId, spriteId, seq: 0, mode, resource: `s/RCES${spriteId}` });
  entry.pc += 1;
  if (s.skipping && s.gamePack.id !== 1) {
    if (mode === 0) {
      s.effectSprite.counter = frameCount;
      s.releaseFinishedSprite();
    }
    return 1;
  }
  return s.blockOnSpriteMode(mode, diag);
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp16(s, ctx) {
  const { entry } = ctx;
  s.effectImage = null;
  s.effects.push({ type: 'releaseImage', mapId: s.mapId });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp17(s, ctx) {
  const { entry, operands } = ctx;
  const [imageId, mode] = operands;
  s.effectImage = { id: imageId, mode, resource: `u/RPE${imageId}` };
  s.effects.push({ type: 'loadImage', mapId: s.mapId, imageId, mode, resource: `u/RPE${imageId}` });
  s.wait = 'image';
  entry.pc += 1;
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp18(s, ctx) {
  const { entry, ins, operands } = ctx;
  const id = toSigned8(operands[0]);
  const kind = ins.opcode === 18 ? 'gameover' : ins.opcode === 19 ? 'minigame' : 'eventReplace';
  s.effects.push({ type: kind, mapId: s.mapId, id, pending: true });
  s.yieldTo = ins.opcode === 20 ? { op: 20, eventId: id } : { op: ins.opcode, id };
  s.wait = 'yieldTo';
  entry.pc += 1;
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp21(s, ctx) {
  const { entry, operands, diag } = ctx;
  const [seq, mode] = operands;
  const frameCount = s.effectSprite !== null
    ? s.spriteFrameCount(s.effectSprite.id, seq, diag)
    : 0;
  if (s.effectSprite !== null) {
    s.effectSprite = { ...s.effectSprite, seq, frame: 0, counter: 0, mode, frameCount };
  }
  s.effects.push({ type: 'spriteSeq', mapId: s.mapId, spriteId: s.effectSprite?.id ?? null, seq, mode });
  entry.pc += 1;
  if (s.skipping && s.gamePack.id !== 1) {
    if (mode === 0 && s.effectSprite !== null) {
      s.effectSprite.counter = frameCount;
      s.releaseFinishedSprite();
    }
    return 1;
  }
  return s.blockOnSpriteMode(mode, diag);
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp22(s, ctx) {
  const { entry, operands } = ctx;
  const minutes = operands[0];
  if (s.gamePack.id === 1) { s.pendingTimerExpiry = false; s.pendingTimerExpiryMapId = null; }
  s.game.timer = { minutes, running: minutes !== 0 };
  s.effects.push({ type: 'timer', mapId: s.mapId, minutes, running: s.game.timer.running });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp23(s, ctx) {
  const { entry, ins, operands } = ctx;
  const packed = ins.opcode === 23
    ? operands[0]
    : operands[Math.min(Math.max(0, s.game.clearCount), 2)];
  if (packed > 199) {
    s.effects.push({ type: 'acquire', mapId: s.mapId, packed, inserted: false });
    entry.pc += 1;
    if (s.skipping) return 1;
    s.wait = 'yield';
    return 0;
  }
  s.skipping = false;
  const itemId = packed % 100;
  // Approved ROP1-B30 (S11-02): hold full-bag acquisitions until a slot is free.
  const b30 = s.patchEnabled('ROP1-B30');
  if (b30 && s.takeHeldAcquisition()) return 0;
  const inserted = insertItem(s.game, packed);
  if (b30 && !inserted) {
    if (!Array.isArray(s.pendingAcquisitions)) s.pendingAcquisitions = [];
    s.pendingAcquisitions.push(packed);
    s.firePatch('ROP1-B30', 'vm.execute.acquire', { mapId: s.mapId, packed });
  }
  s.effects.push({
    type: 'acquire', mapId: s.mapId, packed, itemId,
    inserted: b30 ? inserted : true,
  });
  if (!b30 || inserted) {
    s.openAcquisitionPopup(itemId);
    entry.pc += 1;
    return 0;
  }
  entry.pc += 1;
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp25(s, ctx) {
  const { entry, operands } = ctx;
  s.pendingMapId = operands[0];
  s.effects.push({ type: 'transition', mapId: s.mapId, targetMapId: operands[0] });
  entry.pc += 1;
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp26(s, ctx) {
  const { entry, operands } = ctx;
  const imageId = operands[0];
  s.game.bgImageId = imageId;
  s.game.mapInverted = false;
  s.game.bgInvertCount = 0;
  s.effects.push({ type: 'mapImage', mapId: s.mapId, imageId, resource: `mt/_IMG_M_${imageId <= 9 ? '0' : ''}${imageId}` });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp27(s, ctx) {
  const { entry } = ctx;
  s.game.bgInvertCount = (s.game.bgInvertCount ?? 0) + 1;
  s.game.mapInverted = true;
  s.effects.push({ type: 'invert', mapId: s.mapId, inverted: true, count: s.game.bgInvertCount });
  entry.pc += 1;
  if (s.gamePack.id === 1 && s.skipping) return 1;
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp28(s, ctx) {
  const { entry } = ctx;
  s.game.titleCounter = TITLE_INITIAL;
  s.effects.push({ type: 'title', mapId: s.mapId, counter: TITLE_INITIAL });
  entry.pc += 1;
  s.wait = 'title';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp29(s, ctx) {
  const { entry } = ctx;
  s.effects.push({ type: 'inert', mapId: s.mapId, opcode: 29 });
  entry.pc += 1;
  if (s.gamePack.id === 1 && s.skipping) return 1;
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp30(s, ctx) {
  const { entry, ins, operands, diag } = ctx;
  const [spriteIndex, motion] = operands;
  if (!Number.isInteger(motion)) {
    s.halt({ message: `Game: opcode 30 non-integer motion at map ${s.mapId} chunk ${entry.id} offset ${ins.offset}`, ...diag });
  }
  // Approved ROP1-B150 (S01-V01): skip out-of-range sprite motion and NPC bank write.
  const placedSprites = s.mapsById.get(s.mapId)?.sprites?.length ?? 0;
  // Approved ROP1-B361 (S03-01): restart placed sprite frame counter on motion change.
  let spritePhaseReset = false;
  let spriteResourceId;
  const b150 = s.patchEnabled('ROP1-B150');
  if (!b150 || spriteIndex < placedSprites) {
    if (s.patchEnabled('ROP1-B361') && spriteIndex < placedSprites && spriteIndex >= 0) {
      const currentMotion = s.game.spriteMotions[spriteIndex] ?? 0;
      spritePhaseReset = currentMotion !== motion;
      spriteResourceId = s.mapsById.get(s.mapId)?.sprites?.[spriteIndex]?.resourceId;
      if (spritePhaseReset) s.firePatch('ROP1-B361', 'vm.execute.op30', { mapId: s.mapId, spriteIndex, motion }, true);
    }
    s.game.spriteMotions[spriteIndex] = motion;
    writeNpcSwitch(s.game, s.mapId, spriteIndex, motion);
  } else {
    s.firePatch('ROP1-B150', 'vm.execute.op30', { mapId: s.mapId, spriteIndex });
  }
  s.effects.push(s.gamePack.id === 1
    ? { type: 'spriteMotion', mapId: s.mapId, spriteIndex, motion, phaseReset: spritePhaseReset, ...(spriteResourceId !== undefined ? { resourceId: spriteResourceId } : {}) }
    : { type: 'spriteMotion', mapId: s.mapId, spriteIndex, motion });
  entry.pc += 1;
  return 1;
}

const OP31_MAP4_SITES = new Set(['23:21:117:142', '24:17:117:142', '31:0:117:149', '31:40:117:142', '31:74:117:149']);

/** @param {any} s @param {any} ctx @returns {any} */
function isOp31Map4Sprite6Move(s, ctx) {
  const { entry, ins, x, y, rawKind, index } = ctx;
  return s.patchEnabled('ROP1-B115') && s.mapId === 4 && rawKind === 4 && index === 6
    && OP31_MAP4_SITES.has(`${entry.id}:${ins.offset}:${x}:${y}`);
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp31(s, ctx) {
  const { entry, ins, operands } = ctx;
  // Approved ROP1-B115 (S03-01, round 10): remap five map-4 op31 door-6 moves to animated sprite 6.
  const [rawKind, index, x0, x1, y0, y1] = operands;
  const x = toSigned16(x0, x1);
  const y = toSigned16(y0, y1);
  const isMap4Sprite6Move = isOp31Map4Sprite6Move(s, { entry, ins, x, y, rawKind, index });
  if (isMap4Sprite6Move) s.firePatch('ROP1-B115', 'vm.execute.op31', { mapId: s.mapId, chunkId: entry.id, offset: ins.offset });
  const kind = isMap4Sprite6Move ? 5 : rawKind;
  if (kind >= 1 && kind <= 6) {
    s.game.objPos[`${kind}:${index}`] = { x, y };
    s.effects.push({ type: 'objectMove', mapId: s.mapId, kind, index, x, y });
  } else {
    s.effects.push({ type: 'objectMove', mapId: s.mapId, kind, index, ignored: true });
  }
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp32(s, ctx) {
  const { entry, operands, diag } = ctx;
  const packed = operands[0];
  const index = packed % 100;
  const state = packed <= 99 ? 1 : 0;
  // Approved ROP1-B150 (S01-V01): skip out-of-range opcode-32 door state store.
  const doorCount = s.mapsById.get(s.mapId)?.doors?.length ?? 0;
  if (!s.patchEnabled('ROP1-B150') || index < doorCount) {
    const door = s.doorSlot(index, diag);
    door.state = state;
  } else {
    s.firePatch('ROP1-B150', 'vm.execute.op32', { mapId: s.mapId, index });
  }
  s.refreshNativeCursorContact(s.game.cursor, false);
  s.effects.push({ type: 'door', mapId: s.mapId, index, state });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp33(s, ctx) {
  const { entry, ins, operands } = ctx;
  // Approved ROP1-B141 (S01-01): remap eight map-4/14 op33 kind-4 hides to animated sprites (kind 5).
  // Approved ROP1-B247 (S03-01): remap map-7 F22@39 op33 kind-4 show to animated sprite 0 (kind 5).
  return s._execOp33ObjectShow(entry, ins, operands);
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp34(s, ctx) {
  const { entry, operands, diag } = ctx;
  const [textId] = operands;
  const rawText = s.mapString(textId, diag);
  entry.pc += 1;
  if (s.skipping) {
    s.dialogue = null;
    s.effects.push({ type: 'textbox', mapId: s.mapId, profileId: null, textId, mode: 2, via: 'skip' });
    return 1;
  }
  s.dialogue = { rawText, profileId: null, mode: 2, side: 'none', textId, face: null };
  s.effects.push({ type: 'textbox', mapId: s.mapId, profileId: null, textId, mode: 2 });
  s.wait = 'dialogue';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp35(s, ctx) {
  const { entry, ins, operands, diag } = ctx;
  entry.pc += 1;
  if (s.skipping) {
    s.dialogue = null;
    s.effects.push({ type: 'textbox', mapId: s.mapId, opcode: ins.opcode, via: 'skip' });
    return 1;
  }
  s.startText(ins.opcode, operands, diag);
  s.wait = 'dialogue';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp40(s, ctx) {
  const { entry } = ctx;
  s.effects.push({ type: 'inert', mapId: s.mapId, opcode: 40 });
  entry.pc += 1;
  if (s.skipping) return 1;
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp41(s, ctx) {
  const { entry, operands } = ctx;
  // Approved ROP1-B138 (S04-02): apply Map_setBlind's mode-0 skip arm to clear covered on skipped in-effects.
  // Approved ROP1-B346 (S04-V01): apply Map_setBlind's OUT skip arm (covered = true) on skipped out-effects.
  if (s.gamePack.id === 1 && s.skipping) return s._execSkipCoverArm(entry, 41, operands[0]);
  const packed = operands[0];
  const mode = packed > 99 ? 1 : 0;
  const type = packed % 100;
  s.game.blind = { mode, type };
  s.effects.push({ type: 'blind', mapId: s.mapId, mode, blindType: type });
  entry.pc += 1;
  if (mode === 0) s.game.covered = false;
  else if (s.skipping) s.game.covered = true;
  if (s.skipping) return 1;
  const total = Math.max(1, type);
  const step = type > 20 ? 1 : Math.floor(20 / total);
  const showX = s.viewport?.origin?.x ?? VIEWPORT.x;
  const showY = s.viewport?.origin?.y ?? VIEWPORT.y;
  const showW = s.viewport?.displayed?.w ?? VIEWPORT.w;
  const showH = s.viewport?.displayed?.h ?? VIEWPORT.h;
  s.mapFx = {
    kind: 'blind', type, mode, speed: 0, step, counter: total, total, showX, showY, showW, showH,
    ...(s.gamePack.id === 1 && mode !== 0 ? { drawCount: 0 } : {}),
  };
  if (s.gamePack.id === 1) s.cursorCameraTarget = null;
  s.wait = 'mapEffect';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp42(s, ctx) {
  const { entry, ins } = ctx;
  s.effects.push({ type: 'inert', mapId: s.mapId, opcode: ins.opcode });
  entry.pc += 1;
  if (s.skipping) return 1;
  s.wait = 'effect';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp44(s, ctx) {
  const { entry, operands } = ctx;
  return s._execOp44ScreenAlpha(entry, operands);
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp45(s, ctx) {
  const { entry, operands } = ctx;
  // Approved ROP1-B138 (S04-02): apply Map_SetEffCoverIn's skip arm to clear covered on skipped in-effects.
  // Approved ROP1-B346 (S04-V01): apply Map_SetEffCoverOut's skip arm (covered = true) on skipped out-effects.
  if (s.gamePack.id === 1 && s.skipping) return s._execSkipCoverArm(entry, 45, operands[0]);
  const [packed, speedByte] = operands;
  const inward = packed <= 99;
  const type = packed % 100;
  const speed = (speedByte + 1) & 255;
  s.game.cover = { inward, type, speed };
  s.effects.push({ type: 'cover', mapId: s.mapId, inward, coverType: type, speed });
  entry.pc += 1;
  if (inward) s.game.covered = false;
  else if (s.skipping) s.game.covered = true;
  if (s.skipping) return 1;
  return execOp45CoverFx(s, { inward, type, speed });
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp45CoverFx(s, ctx) {
  const { inward, type, speed } = ctx;
  const showX = s.viewport?.origin?.x ?? VIEWPORT.x;
  const showY = s.viewport?.origin?.y ?? VIEWPORT.y;
  const showW = s.viewport?.displayed?.w ?? VIEWPORT.w;
  const showH = s.viewport?.displayed?.h ?? VIEWPORT.h;
  const span = (speed === 1 || speed === 2) ? showH : showW;
  const total = Math.max(1, type);
  // Approved ROP1-B156 (S04-V02): keep native step = floor(span/type) in state.
  const step = type > 0 ? Math.floor(span / type) : span;
  s.mapFx = {
    kind: inward ? 'coverIn' : 'coverOut', type, mode: inward ? 0 : 1, speed, step, counter: total, total, showX, showY, showW, showH,
    ...(s.gamePack.id === 1 && !inward ? { drawCount: 0 } : {}),
  };
  if (s.gamePack.id === 1) s.cursorCameraTarget = null;
  s.wait = 'mapEffect';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp46(s, ctx) {
  const { entry, operands } = ctx;
  const value = operands[0];
  if (value === 1) {
    s.screenColor = { r: 0, g: 0, b: 0 };
    s.black = true;
    s.alpha = 0;
  } else {
    s.black = false;
    s.alpha = -1;
  }
  s.effects.push({ type: 'fade', mapId: s.mapId, value, black: s.black, alpha: s.alpha });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp47(s, ctx) {
  const { entry, ins, operands, diag } = ctx;
  const [kind, durationRaw] = operands;
  const duration = toSigned8(durationRaw);
  if (duration === 0) {
    s.halt({ message: `Game: unsupported 47 duration 0 at map ${s.mapId} chunk ${entry.id} offset ${ins.offset}`, ...diag });
  }
  s.skipping = false;
  const isWhite = kind > 1;
  const odd = (kind & 1) === 1;
  s.screenColor = isWhite ? { r: 255, g: 255, b: 255 } : { r: 0, g: 0, b: 0 };
  let step = Math.trunc(255 / (duration * 4));
  if (odd) step = -step;
  // Approved ROP1-B323 (S04-V02): start fade-Out at current overlay darkness instead of resetting to 254.
  const overlayVisible = s.patchEnabled('ROP1-B323')
    && Number.isInteger(s.alpha) && s.alpha >= 0 && s.alpha <= 254;
  if (overlayVisible) s.firePatch('ROP1-B323', 'vm.execute.op47', { mapId: s.mapId, alpha: s.alpha, kind }, true);
  s.fade = {
    kind,
    color: isWhite ? 'white' : 'black',
    duration,
    alpha: overlayVisible ? (odd ? s.alpha : Math.max(1, s.alpha)) : (odd ? 254 : 1),
    step,
    odd,
    phase: step === 0 ? 'settle' : 'fading',
  };
  s.alpha = s.fade.alpha;
  s.effects.push({ type: 'fadeStart', mapId: s.mapId, kind, duration, alpha: s.fade.alpha, step });
  s.wait = 'fade';
  entry.pc += 1;
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp48(s, ctx) {
  const { entry, operands } = ctx;
  if (s.gamePack.id === 1 && s.skipping) { entry.pc += 1; return 1; }
  const packed = operands[0];
  const mode = Math.floor(packed / 100);
  const count = packed % 100;
  s.game.flash = { param: count };
  s.effects.push({ type: 'flash', mapId: s.mapId, param: count, mode, count });
  entry.pc += 1;
  if (s.skipping) return 1;
  const total = Math.max(1, count);
  const showX = s.viewport?.origin?.x ?? VIEWPORT.x;
  const showY = s.viewport?.origin?.y ?? VIEWPORT.y;
  const showW = s.viewport?.displayed?.w ?? VIEWPORT.w;
  const showH = s.viewport?.displayed?.h ?? VIEWPORT.h;
  s.mapFx = { kind: 'flash', type: count, mode, speed: 0, counter: total, total, showX, showY, showW, showH };
  if (s.gamePack.id === 1) s.cursorCameraTarget = null;
  s.wait = 'mapEffect';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp49(s, ctx) {
  const { entry, operands } = ctx;
  const count = operands[0];
  entry.pc += 1;
  if (s.skipping) return 1;
  s.game.shake = { count, callsLeft: count + 1, settle: false, seed: ((count * 2654435761 + 1) >>> 0), dx: 0, dy: 0 };
  if (s.gamePack.id === 1) s.cursorCameraTarget = null;
  s.effects.push({ type: 'shakeStart', mapId: s.mapId, count });
  s.wait = 'shake';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp50(s, ctx) {
  const { entry, ins, operands, diag } = ctx;
  const [bodyTextId, ...rest] = operands;
  const optionCount = ins.opcode === 50 ? 3 : 2;
  const labels = rest.slice(0, optionCount);
  const quests = rest.slice(optionCount, optionCount * 2);
  const rawBody = s.mapString(bodyTextId, diag);
  const options = labels.map((/** @type {any} */ labelTextId, /** @type {any} */ i) => ({
    labelTextId,
    labelText: s.servedChoiceLabel(labelTextId, diag),
    questId: quests[i],
  }));
  s.dialogue = { rawText: rawBody, profileId: null, mode: 0, side: 'none', textId: bodyTextId, face: null };
  s.selectGen += 1;
  const selectId = `select:${s.mapId}:${entry.id}:${ins.offset}:${s.selectGen}`;
  s.select = { bodyTextId, options, selected: 0, id: selectId, gen: s.selectGen, opcode: ins.opcode, confirmed: false, confirmedIndex: null, questId: null };
  s.skipping = false;
  s.effects.push({ type: 'select', mapId: s.mapId, bodyTextId, options: options.map((/** @type {any} */ o) => ({ ...o })), selectId, gen: s.selectGen, opcode: ins.opcode });
  entry.pc += 1;
  s.wait = 'select';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp52(s, ctx) {
  const { entry, operands } = ctx;
  // Approved ROP1-B244 (S16-01): drop effect sound while skipping.
  if (s.skipping && s.patchEnabled('ROP1-B244')) {
    s.firePatch('ROP1-B244', 'vm.execute.op52', { mapId: s.mapId, soundId: operands[0] });
    entry.pc += 1;
    return 1;
  }
  s.effects.push({ type: 'sound', mapId: s.mapId, soundId: operands[0] });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp53(s, ctx) {
  const { entry, ins, operands, diag } = ctx;
  const [rowRaw, valueRaw] = operands;
  const row = toSigned8(rowRaw);
  const value = toSigned8(valueRaw);
  if (row < 0) {
    s.halt({ message: `Game: 53 negative character row ${row} at map ${s.mapId} chunk ${entry.id} offset ${ins.offset}`, ...diag });
  }
  const oldValue = getSwitchChar(s.game, row);
  if (oldValue === value) {
    s.effects.push({ type: 'charReg', mapId: s.mapId, row, value, updated: false, oldValue });
    entry.pc += 1;
    if (s.skipping) return 1;
    s.wait = 'yield';
    return 0;
  }
  s.clearSameProfileRows(row);
  setSwitchChar(s.game, row, value & 3);
  s.effects.push({ type: 'charReg', mapId: s.mapId, row, value, updated: true, oldValue });
  entry.pc += 1;
  if (value === 1) {
    s.skipping = false;
    const title = s.characterPopupTitle(row);
    s.popup = { type: 1, characterRow: row, arg: -1, title, text: null };
    s.effects.push({ type: 'sound', mapId: s.mapId, a: 0, b: 0 });
    s.effects.push({ type: 'popup', mapId: s.mapId, popupType: 1, characterRow: row });
    s.wait = 'popup';
    return 0;
  }
  if (s.skipping) return 1;
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp54(s, ctx) {
  const { entry, ins, operands, diag } = ctx;
  const endingId = operands[0];
  if (!Number.isInteger(endingId) || endingId < 0 || endingId > ENDING_MAX_ID) {
    s.halt({ message: `Game: 54 ending id ${endingId} outside bank 0..${ENDING_MAX_ID} at map ${s.mapId} chunk ${entry.id} offset ${ins.offset}`, ...diag });
  }
  const isNew = setSwitchEndOn(s.profile, endingId);
  s.effects.push({ type: 'ending', mapId: s.mapId, endingId, unlocked: true, isNew });
  if (isNew) {
    s.effects.push({ type: 'profileSave', mapId: s.mapId, endings: [...s.profile.endings] });
  }
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp55(s, ctx) {
  const { entry, operands } = ctx;
  const [eventId, valueRaw] = operands;
  const value = toSigned8(valueRaw);
  setSwitchEvent(s.game, eventId, value);
  s.effects.push({ type: 'eventBit', mapId: s.mapId, eventId, value, set: value === 1 });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp56(s, ctx) {
  const { entry, ins, operands, diag } = ctx;
  const [idRaw, valueRaw] = operands;
  const id = toSigned8(idRaw);
  const value = toSigned8(valueRaw);
  if (id < 0) {
    s.halt({ message: `Game: 56 negative keyword id ${id} at map ${s.mapId} chunk ${entry.id} offset ${ins.offset}`, ...diag });
  }
  const oldValue = getSwitchKeyword(s.game, id);
  const b275Suppressed = s.game.clearCount < 1 && ins.b275SuppressWrite === true && s.patchEnabled('ROP1-B275');
  if (oldValue > 1 || b275Suppressed) {
    s.effects.push({ type: 'keyword', mapId: s.mapId, id, value, updated: false, oldValue });
    entry.pc += 1;
    if (s.skipping) return 1;
    s.wait = 'yield';
    return 0;
  }
  setSwitchKeyword(s.game, id, value);
  s.effects.push({ type: 'keyword', mapId: s.mapId, id, value, updated: true, oldValue });
  entry.pc += 1;
  if (value === 2) {
    s.skipping = false;
    s.popup = { type: 2, keywordId: id, arg: -1, title: null, text: null };
    s.effects.push({ type: 'sound', mapId: s.mapId, a: 0, b: 0 });
    s.effects.push({ type: 'popup', mapId: s.mapId, popupType: 2, keywordId: id });
    s.wait = 'popup';
    return 0;
  }
  if (s.skipping) return 1;
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp57(s, ctx) {
  const { entry, operands } = ctx;
  // Approved ROP1-B40 (S12-R7-03): map27 chunk10 unmapped bit27 -> bit 25 so the shower room connector draws.
  const [floor, packedRoom] = operands;
  let room = packedRoom % 100;
  if (s.mapId === 27 && floor === 2 && room === 7 && s.patchEnabled('ROP1-B40')) {
    room = 5;
    s.firePatch('ROP1-B40', 'vm.execute.op57', { mapId: s.mapId, floor, room });
  }
  const bit = floor * 10 + room;
  const on = packedRoom <= 99;
  setSwitchMiniMap(s.game, bit, on);
  s.effects.push({ type: 'minimap', mapId: s.mapId, floor, room, bit, on });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp58(s, ctx) {
  const { entry, operands } = ctx;
  const [questId, valueRaw] = operands;
  const value = toSigned8(valueRaw);
  setSwitchQuest(s.game, questId, value & 3);
  s.effects.push({ type: 'quest', mapId: s.mapId, questId, value });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOp59(s, ctx) {
  const { entry, operands } = ctx;
  const [underId, valueRaw] = operands;
  const value = toSigned8(valueRaw);
  setSwitchUnder(s.game, underId, value);
  s.effects.push({ type: 'under', mapId: s.mapId, underId, value, set: value === 1 });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
function execOpDefault(s, ctx) {
  const { entry } = ctx;
  entry.pc += 1;
  if (s.skipping) return 1;
  s.wait = 'yield';
  return 0;
}
/** @type {any} */ const OP_HANDLERS = [];
OP_HANDLERS[0] = execOp0;
OP_HANDLERS[1] = execOp1;
OP_HANDLERS[2] = execOp2;
OP_HANDLERS[3] = execOp3;
OP_HANDLERS[4] = execOp4;
OP_HANDLERS[5] = execOp5;
OP_HANDLERS[6] = execOp6;
OP_HANDLERS[7] = execOp7;
OP_HANDLERS[8] = execOp8;
OP_HANDLERS[9] = execOp9;
OP_HANDLERS[10] = execOp10;
OP_HANDLERS[11] = execOp11;
OP_HANDLERS[12] = execOp12;
OP_HANDLERS[13] = execOp13;
OP_HANDLERS[14] = execOp14;
OP_HANDLERS[15] = execOp15;
OP_HANDLERS[16] = execOp16;
OP_HANDLERS[17] = execOp17;
OP_HANDLERS[18] = execOp18;
OP_HANDLERS[19] = execOp18;
OP_HANDLERS[20] = execOp18;
OP_HANDLERS[21] = execOp21;
OP_HANDLERS[22] = execOp22;
OP_HANDLERS[23] = execOp23;
OP_HANDLERS[24] = execOp23;
OP_HANDLERS[25] = execOp25;
OP_HANDLERS[26] = execOp26;
OP_HANDLERS[27] = execOp27;
OP_HANDLERS[28] = execOp28;
OP_HANDLERS[29] = execOp29;
OP_HANDLERS[30] = execOp30;
OP_HANDLERS[31] = execOp31;
OP_HANDLERS[32] = execOp32;
OP_HANDLERS[33] = execOp33;
OP_HANDLERS[34] = execOp34;
OP_HANDLERS[35] = execOp35;
OP_HANDLERS[36] = execOp35;
OP_HANDLERS[37] = execOp35;
OP_HANDLERS[38] = execOp35;
OP_HANDLERS[39] = execOp35;
OP_HANDLERS[40] = execOp40;
OP_HANDLERS[41] = execOp41;
OP_HANDLERS[42] = execOp42;
OP_HANDLERS[43] = execOp42;
OP_HANDLERS[44] = execOp44;
OP_HANDLERS[45] = execOp45;
OP_HANDLERS[46] = execOp46;
OP_HANDLERS[47] = execOp47;
OP_HANDLERS[48] = execOp48;
OP_HANDLERS[49] = execOp49;
OP_HANDLERS[50] = execOp50;
OP_HANDLERS[51] = execOp50;
OP_HANDLERS[52] = execOp52;
OP_HANDLERS[53] = execOp53;
OP_HANDLERS[54] = execOp54;
OP_HANDLERS[55] = execOp55;
OP_HANDLERS[56] = execOp56;
OP_HANDLERS[57] = execOp57;
OP_HANDLERS[58] = execOp58;
OP_HANDLERS[59] = execOp59;

// Pack 1 condition-code handlers (codes 0..15), extracted verbatim from
// GameSession.evaluateCondition's switch; codes outside the table take
// the original default (false) in the method.
/** @param {any} s @param {any} ctx @returns {any} */
function conditionCase0(s, ctx) {
  const { operands } = ctx;
  const [slot, eventId] = operands;
  if (slot <= 3) setEdgeMap(s.game, slot, eventId);
  s.effects.push({ type: 'edgeMap', mapId: s.mapId, slot, eventId });
  return true;
}

/** @param {any} s @param {any} ctx @returns {any} */
function conditionCase1(s, ctx) {
  const { operands } = ctx;
  const [bgmId, enabled] = operands;
  s.game.bgmId = bgmId;
  s.game.bgmEnabled = enabled;
  s.game.selectedBgm = enabled !== 0 ? bgmId : 255;
  s.effects.push({ type: 'bgm', mapId: s.mapId, bgmId, enabled, selected: s.game.selectedBgm });
  return true;
}

/** @param {any} s @param {any} ctx @returns {any} */
function conditionCase2(s, ctx) {
  const { operands, diag } = ctx;
  const [packedDoor, w, h] = operands;
  const index = packedDoor % 100;
  const state = packedDoor <= 99 ? 1 : 0;
  const door = s.doorSlot(index, diag);
  door.state = state;
  door.w = w;
  door.h = h;
  s.effects.push({ type: 'door', mapId: s.mapId, index, state, w, h });
  return true;
}

/** @param {any} s @param {any} ctx @returns {any} */
function conditionCase3(s, ctx) {
  const { operands, node } = ctx;
  const [x0, x1, y0, y1, w, h, eventId] = operands;
  const x = toSigned16(x0, x1);
  const y = toSigned16(y0, y1);
  // Approved ROP1-B204 (S02-X06): skip appending a duplicate zone when ifAbsent is marked.
  if (node.ifAbsent === true && s.game.zones.some((/** @type {any} */ zone) => zone.x === x
    && zone.y === y && zone.w === w && zone.h === h && zone.eventId === eventId)) {
    return true;
  }
  s.game.zones.push({ x, y, w, h, eventId, enabled: true });
  s.effects.push({ type: 'zone', mapId: s.mapId, eventId });
  return true;
}

/** @param {any} s @param {any} ctx @returns {any} */
function conditionCase4(s, ctx) {
  const { operands } = ctx;
  const [eventBit, imageId] = operands;
  if (getSwitchEvent(s.game, eventBit) === 1) {
    s.game.bgImageId = imageId;
    s.game.mapInverted = false;
    s.game.bgInvertCount = 0;
    s.effects.push({ type: 'bgImage', mapId: s.mapId, imageId, resource: `mt/_IMG_M_${imageId <= 9 ? '0' : ''}${imageId}` });
  }
  return true;
}

/** @param {any} s @param {any} ctx @returns {any} */
function conditionCase5(s, ctx) {
  const { operands } = ctx;
  return getSwitchChar(s.game, toSigned8(operands[0])) === operands[1];
}

/** @param {any} s @param {any} ctx @returns {any} */
function conditionCase6(s, ctx) {
  const { operands } = ctx;
  const cursorType = s.gamePack.id === 1 && s.nativeCursorInput?.contact?.mode === 'foot'
    ? 2 : s.game.cursorType;
  return cursorType === operands[0];
}

/** @param {any} s @param {any} ctx @returns {any} */
function conditionCase7(s, ctx) {
  const { operands } = ctx;
  return s.game.clearCount >= operands[0];
}

/** @param {any} s @param {any} ctx @returns {any} */
function conditionCase8(s, ctx) {
  const { operands } = ctx;
  return haveItem(s.game, toSigned8(operands[0]));
}

/** @param {any} s @param {any} ctx @returns {any} */
function conditionCase9(s, ctx) {
  const { operands } = ctx;
  return s.game.useData[2] === operands[0];
}

/** @param {any} s @param {any} ctx @returns {any} */
function conditionCase10(s, ctx) {
  const { operands } = ctx;
  return getSwitchQuest(s.game, operands[0]) === operands[1];
}

/** @param {any} s @param {any} ctx @returns {any} */
function conditionCase11(s, ctx) {
  const { operands } = ctx;
  return condDefaultSw(s.game, operands);
}

/** @param {any} s @param {any} ctx @returns {any} */
function conditionCase12(s, ctx) {
  const { operands } = ctx;
  return condUnderSw(s.game, operands);
}

/** @param {any} s @param {any} ctx @returns {any} */
function conditionCase13(s, ctx) {
  const { operands } = ctx;
  return s.game.triggerType === operands[0];
}

/** @param {any} s @param {any} ctx @returns {any} */
function conditionCase14(s, ctx) {
  const { operands } = ctx;
  if (s.gamePack.id === 1 && s.nativeCursorInput?.contact?.mode === 'foot') return false;
  if (s.game.cursorType !== 1) return false;
  return s.game.useData[0] === operands[0];
}

/** @param {any} s @param {any} _ctx @returns {any} */
function conditionCase15(s, _ctx) {
  s.game.titleCounter = -1;
  s.effects.push({ type: 'titleSuppress', mapId: s.mapId });
  return true;
}
/** @type {any} */ const CONDITION_HANDLERS = [];
CONDITION_HANDLERS[0] = conditionCase0;
CONDITION_HANDLERS[1] = conditionCase1;
CONDITION_HANDLERS[2] = conditionCase2;
CONDITION_HANDLERS[3] = conditionCase3;
CONDITION_HANDLERS[4] = conditionCase4;
CONDITION_HANDLERS[5] = conditionCase5;
CONDITION_HANDLERS[6] = conditionCase6;
CONDITION_HANDLERS[7] = conditionCase7;
CONDITION_HANDLERS[8] = conditionCase8;
CONDITION_HANDLERS[9] = conditionCase9;
CONDITION_HANDLERS[10] = conditionCase10;
CONDITION_HANDLERS[11] = conditionCase11;
CONDITION_HANDLERS[12] = conditionCase12;
CONDITION_HANDLERS[13] = conditionCase13;
CONDITION_HANDLERS[14] = conditionCase14;
CONDITION_HANDLERS[15] = conditionCase15;

const LOADER_ROUTE_KINDS = new Set(['fresh', 'nextcycle']);
const LOADER_MENU_KINDS = new Set(['credits', 'gameoverMenu', 'creditsMenu']);
const LOADER_TARGET_KINDS = new Set(['checkpoint', 'map', 'miniExit', 'gameoverRetry']);

/** @param {any} s */
function tickNormalDelay(s) {
  s.delayTicks -= 1;
  if (s.delayTicks <= 0) {
    s.delayTicks = 0;
    s.wait = null;
    s.pump();
  }
}

/** @param {any} s */
function tickNormalClearWait(s) {
  s.wait = null;
  s.pump();
}

/** @param {any} s */
function tickNormalYieldTo(s) {
  const action = s.yieldTo;
  s.yieldTo = null;
  s.wait = null;
  s.fireYieldAction(action);
}

const TICK_NORMAL_HANDLERS = new Map([
  ['delay', tickNormalDelay],
  ['image', tickNormalClearWait],
  ['yield', tickNormalClearWait],
  ['effect', tickNormalClearWait],
  ['cursor', (/** @type {any} */ s) => s.progressCursor()],
  ['camera', (/** @type {any} */ s) => s.progressCamera()],
  ['mapEffect', (/** @type {any} */ s) => s.progressMapFx()],
  ['focus', (/** @type {any} */ s) => s.progressFocus()],
  ['fade', (/** @type {any} */ s) => s.progressFade()],
  ['fade44', (/** @type {any} */ s) => s.progressScreenAlpha()],
  ['shake', (/** @type {any} */ s) => s.progressShake()],
  ['title', (/** @type {any} */ s) => s.progressTitle()],
  ['yieldTo', tickNormalYieldTo],
  ['dialogue', (/** @type {any} */ s) => s.consumeNativeWaitAck()],
  ['popup', (/** @type {any} */ s) => s.consumeNativeWaitAck()],
  ['select', () => undefined],
  ['animation', () => undefined],
  ['minigame', () => undefined],
  ['gameover', () => undefined],
  ['credits', () => undefined],
]);

/** @param {any} next @param {any} view @param {any} dirX @param {any} dirY @returns {any} */
function isMovePlayerAtEdge(next, view, dirX, dirY) {
  const hiX = Math.max(PLAYER_CURSOR_MIN, view.dims.w - PLAYER_CURSOR_MAX_MARGIN);
  const hiY = Math.max(PLAYER_CURSOR_MIN, view.dims.h - PLAYER_CURSOR_MAX_MARGIN);
  return (dirX > 0 && next.cursor.x >= hiX) || (dirX < 0 && next.cursor.x <= PLAYER_CURSOR_MIN)
    || (dirY > 0 && next.cursor.y >= hiY) || (dirY < 0 && next.cursor.y <= PLAYER_CURSOR_MIN);
}

/** @param {any} packId @param {any} data @returns {any} */
function isDeserializeMaplessLoaderOk(packId, data) {
  if (packId !== 1 || data.mapId !== null || data.wait !== 'loader') return false;
  const loader = data.pendingLoader;
  if (loader == null) return false;
  return loader.kind === 6
    || (loader.kind === 10 && loader.reason === 'gameover-credits' && loader.gameOverId === 2)
    || (loader.kind === 5 && loader.reason === 'credits-menu' && loader.gameOverId === 2);
}

const OP33_SPRITE_HIDE_SITES = new Set([
  '4:0:0:5', '4:3:0:4', '4:3:4:1', '4:4:0:4', '4:4:4:1', '4:17:18:4', '14:0:0:0', '14:11:22:0',
]);

/** @type {any} */ const SHARED_OBJECT_RESOLVERS = [
  undefined,
  (/** @type {any} */ s, /** @type {any} */ map, /** @type {any} */ index) => map?.objects?.top?.[index],
  (/** @type {any} */ s, /** @type {any} */ map, /** @type {any} */ index) => map?.objects?.bottom?.[index],
  (/** @type {any} */ s, /** @type {any} */ map, /** @type {any} */ index) => map?.objects?.default?.[index],
  (/** @type {any} */ s, /** @type {any} */ map, /** @type {any} */ index) => s.game.doors?.[index] ?? map?.doors?.[index],
  (/** @type {any} */ s, /** @type {any} */ map, /** @type {any} */ index) => map?.sprites?.[index],
  (/** @type {any} */ s, /** @type {any} */ map, /** @type {any} */ index) => s.game.zones?.[index] ?? map?.zones?.[index],
];

/** @param {any} ctx @returns {any} */
function scriptedCursorDirection(ctx) {
  const { delta, candidate, camera, maximum, displayedSize, deadzone } = ctx;
  if (delta >= 0 && candidate - camera > displayedSize - deadzone && camera < maximum) return 1;
  if (delta < 0 && candidate - camera < deadzone && camera > 0) return -1;
  return 0;
}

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
    return this.gamePack.id === 1 && guard > 1;
  }

  // ---- Pack 1 PatchPolicy helpers ----

  /** Active PatchPolicy for this session (`strict-original` for non-Pack-1 controls). */
  effectivePatchPolicy() {
    if (this.gamePack?.id !== 1) return STRICT_ORIGINAL_POLICY;
    return this.patchPolicy ?? getActivePatchPolicy();
  }

  /** True when approved patch `id` is active under the session's PatchPolicy. */
  patchEnabled(/** @type {any} */ id) {
    return this.effectivePatchPolicy().isEnabled(id);
  }

  /** Emit structured `patchFired` telemetry for an inline Pack 1 behavioral patch. */
  firePatch(/** @type {any} */ id, /** @type {any} */ site, /** @type {any} */ detail = null, visual = false) {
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

  _resetPack1Transient() {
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

  _shouldRestoreNpcSwitches(/** @type {any} */ mapId) {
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

  _onEnterMapBeforeCamera(/** @type {any} */ map, /** @type {any} */ mapId, /** @type {any} */ hadMap) {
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

  _onEnterMapAfterCamera() {
    this.nativeCursorInput = null;
    this.nativeDirectionKeys?.resetForMap();
    this.nativeCursorNeedsCheck = false;
    this.nativeCursorRoomActive = false;
  }

  _onMoveCenterCoords(/** @type {any} */ rx, /** @type {any} */ ry, /** @type {any} */ w, /** @type {any} */ h) {
    // Approved ROP1-B15 (S05-02): the APK adds viewport margin to world coordinates; the port centers within the camera viewport without double-adding margins.
    if (this.patchEnabled('ROP1-B15')) {
      return { x: rx + (w >> 1), y: ry + (h >> 1) };
    }
    return { x: rx + VIEWPORT.x + (w >> 1), y: ry + VIEWPORT.y + (h >> 1) };
  }

  _onAfterMoveCenter() {
    // Approved ROP1-B154 (S05-01): the APK's Cursor_moveCenter 0x30cfc ends in Cursor_CheckObject 0x30510 only, so a cursor that stood on an edge band keeps canMoveEdge (+0x44) and the foot cursor after the recentre; the port re-checks the edge here and clears that stale state.
    if (this.patchEnabled('ROP1-B154')) {
      this.refreshNativeCursorContact();
    } else if (this.gamePack.id === 1) {
      this.refreshNativeCursorContact(this.game.cursor, false);
    }
  }

  _resolveSyntheticMapString(/** @type {any} */ textId) {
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

  _snapshotPack1Extra() {
    if (this.gamePack.id !== 1) return null;
    return {
      cursorCameraTarget: this.cursorCameraTarget === null ? null : { ...this.cursorCameraTarget },
      pendingLoader: this.pendingLoader == null ? null : { ...this.pendingLoader },
      nativeCursorInput: this.nativeCursorInput?.snapshot() ?? null,
    };
  }

  _serializePack1Extra() {
    if (this.nativeWaitAck != null) {
      throw new Error('GameSession.serialize: pending native acknowledgement must be serviced or cancelled first');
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
  startNewGame(/** @type {any} */ { route, clearCount, deferLoader = false } = {}) {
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

  _consumePack1Loader() {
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

  _consumeLoaderNewGameBranch(/** @type {any} */ loader, /** @type {any} */ initialized) {
    this.startNewGame({ route: loader.route });
    if (loader.reason === 'gameover-nextcycle') {
      this.effects = this.effects.map((/** @type {any} */ effect) => (effect.type === 'newGame'
        ? { type: 'gameoverResolve', mapId: null, kind: 1, route: 1 } : effect));
    }
    this.effects.unshift(initialized);
  }

  _consumeLoaderMapBranch(/** @type {any} */ loader) {
    let heldExpiryResolved = false;
    if (this.pendingTimerExpiry && loader.kind === 7 && loader.reason === 'event-map'
      && (this.pendingTimerExpiryMapId === null || this.pendingTimerExpiryMapId === loader.originMapId)) {
      this.wait = null;
      this.endEventToIdle();
      if (this.presentPendingTimerExpiry()) heldExpiryResolved = true;
    }
    if (!heldExpiryResolved) this.enterMap(loader.targetMapId);
  }

  _finishConsumeLoader(/** @type {any} */ initialized) {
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

  _onTickBeforeWait() {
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

  _serviceNativeCursorCheck() {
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
  tickNormal() {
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


  _onTickSkippingEnter() {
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

  _onSkipMapEffect() {
    const alreadyDone = this.gamePack.id === 1 && this.mapFx?.settle === true;
    if (!alreadyDone) this.completeNativeMapCover(this.mapFx);
    this.mapFx = null;
    if (!alreadyDone) this.effects.push({ type: 'mapFxDone', mapId: this.mapId, via: 'skip' });
  }

  _onSkipShake(/** @type {any} */ shake) {
    if (this.gamePack.id !== 1 || shake === null || shake.settle) return;
    // Approved ROP1-B99 (S03-V01, round 9): the APK draws shakeX from UM_Rand(-5, 0) (procCamera 0x50f04..0x50f14); the port uses [-5, 5] for symmetric horizontal jitter.
    const xHi = this.patchEnabled('ROP1-B99') ? 5 : 0;
    if (xHi === 5) this.firePatch('ROP1-B99', 'vm.tickSkipping.shake', { mapId: this.mapId }, true);
    this.nativeRandom.range(-5, xHi);
    this.nativeRandom.range(-5, 5);
  }

  _onSkipFade() {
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

  _onSkipLoader() {
    if (this.gamePack.id !== 1) this.halt({ message: `Game: unsupported loader owner for pack ${this.gamePack.id}` });
    this.skipping = false;
    this.nativeSkipKeepReplace = false;
    return this.snapshot();
  }

  _onSetSkipEvent(/** @type {any} */ flag) {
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

  _onDidRender() {
    if (this.gamePack.id === 1 && this.wait === 'loader') {
      return { handled: true, snapshot: this.snapshot() };
    }
    if (this.gamePack.id === 1 && this.alpha !== 0 && this.dialogue?.mode !== 2) {
      this.commitMapEffectDraw();
    }
    return null;
  }

  /** '#' admission at a wait (EventMgr_KeyPressed 0x379ac..0x379c4). */
  nativeKeptSkipAdmitted() {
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
  nativeYieldFollowsChoice() {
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
  commitMapEffectDraw(paintedFx = this.mapFx) {
    if (this.gamePack.id !== 1 || this.game.covered === true) return;
    const fx = this.mapFx;
    if (fx === null || fx.settle === true) return;
    if (paintedFx !== undefined && paintedFx !== null
      && (paintedFx.kind !== fx.kind || paintedFx.mode !== fx.mode
        || (Number.isInteger(paintedFx.drawCount) && paintedFx.drawCount !== fx.drawCount))) {
      return;
    }
    if ((fx.kind === 'blind' && fx.mode !== 0) || fx.kind === 'coverOut') {
      fx.drawCount = ((fx.drawCount ?? 0) + 1) & 0xff;
    }
  }

  // ---- Pack 1 native wait acknowledgement ----

  requestDialogueAdvance(/** @type {any} */ isCurrentOwner) {
    return this.requestNativeWaitAck('dialogue', isCurrentOwner);
  }

  requestDialogueProceed(/** @type {any} */ isCurrentOwner, /** @type {any} */ service) {
    if (typeof service !== 'function') throw new TypeError('Native dialogue proceed requires a textbox service');
    return this.requestNativeWaitAck('dialogue', isCurrentOwner, service);
  }

  requestPopupDismiss(/** @type {any} */ isCurrentOwner) {
    return this.requestNativeWaitAck('popup', isCurrentOwner);
  }

  hasPendingNativeWaitAck() {
    return this.nativeWaitAck != null;
  }

  requestNativeWaitAck(/** @type {any} */ kind, /** @type {any} */ isCurrentOwner, /** @type {any} */ service = null) {
    this.throwIfBlocked();
    if (this.gamePack.id !== 1) throw new Error('Native wait acknowledgement requires Pack1');
    if (typeof isCurrentOwner !== 'function') throw new TypeError('Native wait acknowledgement requires an owner guard');
    if (this.skipping || !isCurrentOwner() || this.nativeWaitAck != null) return false;
    if (!['dialogue', 'popup'].includes(kind) || this.wait !== kind || this.select !== null || (/** @type {any} */ (this))[kind] == null) {
      throw new Error(`Native wait acknowledgement: invalid ${kind} owner (wait=${this.wait})`);
    }
    // EventMgr_isNtPopup accepts types 0..2 in Pack 1.
    if (kind === 'popup' && ![0, 1, 2].includes(this.popup.type)) {
      throw new Error(`Native wait acknowledgement: unsupported popup type ${this.popup.type}`);
    }
    this.nativeWaitAck = { kind, mapId: this.mapId, owner: (/** @type {any} */ (this))[kind], queueHead: this.funcQueue[0], isCurrentOwner, service };
    if (kind === 'popup') (/** @type {any} */ (this))[kind] = null;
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
    if (ack.kind === 'dialogue' && ack.service !== null) {
      const result = ack.service();
      this.nativeDialogueServiceCount += 1;
      this.nativeDialoguePaintReceipt = {
        ack, textbox: ack.owner, sequence: this.nativeDialogueServiceCount, consumed: false,
      };
      if (!this.nativeWaitAckIsCurrent()) { this.cancelNativeWaitAck(); return false; }
      if (result === 'pending') return false;
      if (result === 'serviced') { this.nativeWaitAck = null; return true; }
      if (result !== 'retire') throw new Error(`Native dialogue proceed: invalid service result ${String(result)}`);
    }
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

  // ---- Pack 1 minigame / gameover / credits / menu lifecycle ----

  _reservePack1Loader(/** @type {any} */ loader) {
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
  resolveMinigame(/** @type {any} */ pack) {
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

  _validateResolveMinigamePack(/** @type {any} */ pack) {
    if (this.wait !== 'minigame' || this.pendingRequest === null || this.pendingRequest.type !== 'minigame') {
      throw new Error(`resolveMinigame: not waiting for minigame (wait=${this.wait})`);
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

  _resolveMinigameTimeout(/** @type {any} */ pack, /** @type {any} */ originMap) {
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
  resolveGameOver() {
    this.throwIfBlocked();
    if (this.wait !== 'gameover' || this.pendingRequest === null || this.pendingRequest.type !== 'gameover') {
      throw new Error(`resolveGameOver: not waiting for game over (wait=${this.wait})`);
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
  resolveCredits() {
    this.throwIfBlocked();
    if (this.wait !== 'credits' || this.pendingRequest?.type !== 'credits'
      || this.pendingRequest.gameOverId !== 2) {
      throw new Error(`resolveCredits: not waiting for credits (wait=${this.wait})`);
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
  returnToMenu(/** @type {any} */ kind = null) {
    this.throwIfBlocked();
    if (this.gamePack.id === 1 && this.pendingLoader != null) {
      throw new Error('returnToMenu: pending loader in flight');
    }
    const eventWaits = ['delay', 'animation', 'image', 'yield', 'yieldTo', 'camera', 'cursor',
      'effect', 'mapEffect', 'focus', 'fade', 'fade44', 'shake', 'title', 'dialogue', 'popup', 'select'];
    this.funcQueue = this.funcQueue.filter((/** @type {any} */ entry) => entry.pc < entry.instructions.length);
    if (this.funcQueue.length > 0 || eventWaits.includes(this.wait)) {
      throw new Error(`returnToMenu: event busy (wait=${this.wait}, queued=${this.funcQueue.length})`);
    }
    if (this.wait !== null && this.wait !== 'gameover' && this.wait !== 'credits') {
      throw new Error(`returnToMenu: cannot leave wait ${this.wait}`);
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
  applyGameOverRetryReset() {
    setSwitchQuest(this.game, 0, 0);
    for (let id = 70; id <= 97; id++) setSwitchEvent(this.game, id, 0);
    for (let type = 29; type <= 43; type++) removeItemAll(this.game, type);
    if (this.patchEnabled('ROP1-B30') && Array.isArray(this.pendingAcquisitions)
      && this.pendingAcquisitions.length > 0) {
      this.pendingAcquisitions = this.pendingAcquisitions.filter(
        (packed) => packed % 100 < 29 || packed % 100 > 43,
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

  _resetRetryCycle2() {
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
  fireTimerExpiry(/** @type {any} */ { nativeFrameTail = false } = {}) {
    this.throwIfBlocked();
    if ((!nativeFrameTail || this.gamePack.id !== 1) && (this.wait !== null || this.funcQueue.length > 0)) {
      throw new Error(`fireTimerExpiry: event busy (wait=${this.wait})`);
    }
    const t = this.game.timer;
    if (!t?.running || !(t.minutes > 0)) {
      throw new Error(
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
  setCursorPos(/** @type {any} */ x, /** @type {any} */ y) {
    this.throwIfBlocked();
    if (!Number.isInteger(x) || !Number.isInteger(y)) {
      throw new TypeError(`setCursorPos: expected integer coordinates, got ${x},${y}`);
    }
    let cx = x;
    let cy = y;
    if (this.viewport !== null) {
      const hiX = Math.max(PLAYER_CURSOR_MIN, this.viewport.dims.w - PLAYER_CURSOR_MAX_MARGIN);
      const hiY = Math.max(PLAYER_CURSOR_MIN, this.viewport.dims.h - PLAYER_CURSOR_MAX_MARGIN);
      cx = Math.max(PLAYER_CURSOR_MIN, Math.min(hiX, cx));
      cy = Math.max(PLAYER_CURSOR_MIN, Math.min(hiY, cy));
    }
    this.game.cursor = { x: cx, y: cy };
    this.refreshNativeCursorContact();
    this.effects.push({ type: 'cursorMove', mapId: this.mapId, kind: 'host', x: cx, y: cy });
    return this.snapshot();
  }

  /** Native tap-to-move (GameFrame_checkTouchPoint -> Cursor_forTouchMoveX/Y). */
  touchMoveTo(/** @type {any} */ worldX, /** @type {any} */ worldY, /** @type {any} */ { axis = null } = {}) {
    this.throwIfBlocked();
    if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) {
      throw new TypeError(`touchMoveTo: expected finite coordinates, got ${worldX},${worldY}`);
    }
    if (axis !== null && axis !== 'x' && axis !== 'y') throw new TypeError('touchMoveTo: invalid axis');
    if (this.game.cursorVisible === false) return { moved: false };
    if (this.viewport === null) throw new Error('touchMoveTo: no viewport loaded');
    if (this.wait !== null || this.funcQueue.length > 0) {
      throw new Error(`touchMoveTo: event busy (wait=${this.wait})`);
    }
    const view = {
      dims: { ...this.viewport.dims },
      displayed: { ...this.viewport.displayed },
      maxscroll: { ...this.viewport.maxscroll },
    };
    const dx = Math.round(worldX) - this.game.cursor.x;
    const dy = Math.round(worldY) - this.game.cursor.y;
    const next = this.gamePack.id === 1
      ? this.applyScriptedCursorDelta(view, dx, dy, axis === null ? ['y', 'x'] : [axis])
      : applyCursorDelta(this.game.cursor, this.camera, view, dx, dy);
    const moved = next.cursor.x !== this.game.cursor.x || next.cursor.y !== this.game.cursor.y
      || next.camera.x !== this.camera.x || next.camera.y !== this.camera.y;
    this.game.cursor = next.cursor;
    this.camera = next.camera;
    this.effects.push({ type: 'cursorMove', mapId: this.mapId, kind: 'touch', x: next.cursor.x, y: next.cursor.y });
    return { moved };
  }

  /** Native player direction step (Pack1 Cursor_MoveAndCheck option 1). */
  movePlayer(/** @type {any} */ dirX, /** @type {any} */ dirY, /** @type {any} */ { fast = false, nativeKeyStep = null } = {}) {
    this.throwIfBlocked();
    const early = this._movePlayerGuard(dirX, dirY);
    if (early) return early;
    const step = this._resolveMovePlayerStep(fast, nativeKeyStep);
    const view = {
      dims: { ...this.viewport.dims },
      displayed: { ...this.viewport.displayed },
      maxscroll: { ...this.viewport.maxscroll },
    };
    const next = this._movePlayerNext(view, dirX, dirY, step);
    this.game.cursor = next.cursor;
    this.camera = next.camera;
    this.effects.push({ type: 'cursorMove', mapId: this.mapId, kind: 'player', x: next.cursor.x, y: next.cursor.y });
    return { snapshot: this.snapshot(), atEdge: isMovePlayerAtEdge(next, view, dirX, dirY) };
  }

  _movePlayerGuard(/** @type {any} */ dirX, /** @type {any} */ dirY) {
    if (this.game.cursorVisible === false) {
      return { snapshot: this.snapshot(), atEdge: false };
    }
    if (this.wait !== null || this.funcQueue.length > 0) {
      throw new Error(`movePlayer: event busy (wait=${this.wait})`);
    }
    if (this.gamePack.id === 1 && this.cursorCameraTarget !== null) {
      return { snapshot: this.snapshot(), atEdge: false };
    }
    if (this.wait === 'camera' || this.cameraEffOn || this.cameraPhase !== null) {
      throw new Error('movePlayer: scripted camera owns movement');
    }
    this._validateMovePlayerDirections(dirX, dirY);
    if (this.viewport === null) throw new Error('movePlayer: no viewport loaded');
    return null;
  }

  _validateMovePlayerDirections(/** @type {any} */ dirX, /** @type {any} */ dirY) {
    for (const d of [dirX, dirY]) {
      if (!Number.isInteger(d) || d < -1 || d > 1) {
        throw new RangeError(`movePlayer: direction must be -1..1, got ${String(d)}`);
      }
    }
  }

  _resolveMovePlayerStep(/** @type {any} */ fast, /** @type {any} */ nativeKeyStep) {
    if (this.gamePack.id === 1 && nativeKeyStep !== null && ![5, 6, 9, 40].includes(nativeKeyStep)) {
      throw new RangeError('movePlayer: invalid native direction step');
    }
    return this.gamePack.id === 1 && nativeKeyStep !== null
      ? nativeKeyStep : fast ? this.game.cursorFastSpd : this.game.cursorDefSpd;
  }

  _movePlayerNext(/** @type {any} */ view, /** @type {any} */ dirX, /** @type {any} */ dirY, /** @type {any} */ step) {
    return this.gamePack.id === 1
      ? this.applyScriptedCursorDelta(view, dirX * step, dirY * step,
        [dirX !== 0 ? 'x' : null, dirY !== 0 ? 'y' : null].filter(Boolean))
      : playerMoveStep(this.game.cursor, this.camera, view, dirX, dirY, step);
  }


  /** Cursor inspect (0) vs item-use (1) mode. */
  setCursorType(/** @type {any} */ type) {
    this.throwIfBlocked();
    if (type !== 0 && type !== 1) {
      throw new RangeError(`setCursorType: expected 0 or 1, got ${type}`);
    }
    this.game.cursorType = type;
    this._applyCursorTypeToNativeInput(type);
    this.effects.push({ type: 'cursorType', mapId: this.mapId, cursorType: type });
    return this.snapshot();
  }

  _applyCursorTypeToNativeInput(/** @type {any} */ type) {
    if (this.gamePack.id !== 1 || !this.nativeCursorInput) return;
    const input = this.nativeCursorInput;
    if (this._isPassableDoorContact(input)) {
      if (type === 0) {
        if (input.visualMode !== 'foot') {
          input.syncMovementMode('examine');
          input.syncMovementMode('foot');
        }
      } else {
        input.changeType('item');
      }
      this.firePatch('ROP1-B282', 'vm.setCursorType', { mapId: this.mapId, type }, true);
    } else if (input.visualMode !== 'foot') {
      input.syncMovementMode(type === 1 ? 'item' : 'examine');
    }
  }

  _isPassableDoorContact(/** @type {any} */ input) {
    // Approved ROP1-B282 (S02-07): on a passable (open) door the cursor shows the walk cursor whenever no item cursor is active.
    const doorIndex = input.contact?.doorIndex ?? input.contact?.hit?.index ?? null;
    const door = doorIndex != null ? this.game.doors?.[doorIndex] : null;
    return this.patchEnabled('ROP1-B282')
      && input.contact?.hit?.kind === 'door' && (door?.imageIndex ?? -1) === -1
      && (door?.state ?? 0) !== 0 && (input.contact?.edge ?? 0) === 0;
  }

  // ---- versioned serialization & checkpoints ----

  /** Restore a serialize() payload. */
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

  _restoreFuncQueue(/** @type {any} */ data, /** @type {any} */ map) {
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

  _restoreSerializedFields(/** @type {any} */ data) {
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

  _restoreSerializedSelect(/** @type {any} */ data) {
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

  _restoreSerializedPack1State(/** @type {any} */ data) {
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
  decodeFunctionOrThrow(/** @type {any} */ map, /** @type {any} */ funcId) {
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

  loadFunctionChunk(/** @type {any} */ chunk, /** @type {any} */ mapId, /** @type {any} */ funcId) {
    const policy = this.effectivePatchPolicy();
    const syntheticHex = syntheticFunctionHex(mapId, funcId, policy);
    const bytes = hexToBytes(syntheticHex ?? chunk.hex);
    const instructions = decodeFunctionChunk(bytes, { mapId, chunkId: funcId }, this.scriptGeometry);
    if (!policy.isStrictOriginal) {
      this._applyInlineFunctionPatches(instructions, mapId, funcId, bytes, policy);
    }
    return instructions;
  }

  _applyInlineFunctionPatches(/** @type {any} */ instructions, /** @type {any} */ mapId, /** @type {any} */ funcId, /** @type {any} */ bytes, /** @type {any} */ policy) {
    this._applyB126InlinePatch(instructions, mapId, funcId, policy);
    this._applyB144InlinePatch(instructions, mapId, funcId, policy);
    this._applyDeclarativeInstructionSites(instructions, mapId, funcId, bytes, policy);
  }

  _applyB126InlinePatch(/** @type {any} */ instructions, /** @type {any} */ mapId, /** @type {any} */ funcId, /** @type {any} */ policy) {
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

  _applyB144InlinePatch(/** @type {any} */ instructions, /** @type {any} */ mapId, /** @type {any} */ funcId, /** @type {any} */ policy) {
    // Approved ROP1-B144 (S01-V01): Map 12 chunk 19 op 0 encodes invalid focus target (85, 66) so Map_setFocusObject (0x4f3cc) falls back to (0, 0); the port patches it to event-12 zone (6, 8) at (63, 47).
    if (mapId === 12 && funcId === 19 && policy.isEnabled('ROP1-B144')) {
      const op0 = instructions[0];
      if (op0?.offset === 0 && op0.opcode === 0 && op0.operands[0] === 85 && op0.operands[1] === 66) {
        op0.operands = new Uint8Array([6, 8]);
        this.firePatch('ROP1-B144', 'vm.loadFunctionChunk', { mapId, funcId });
      }
    }
  }

  _applyDeclarativeInstructionSites(/** @type {any} */ instructions, /** @type {any} */ mapId, /** @type {any} */ funcId, /** @type {any} */ bytes, /** @type {any} */ policy) {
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
  loadConditionChunk(/** @type {any} */ map, /** @type {any} */ bytes, /** @type {any} */ chunkId) {
    const nodes = parseConditionChunk(bytes, map.functions.chunks.length, { mapId: map.id, chunkId }, this.scriptGeometry);
    applyPack1ConditionCorrections(nodes, map.id, chunkId, bytes, this.effectivePatchPolicy());
    return nodes;
  }

  /** Exact Pack1 loader union shared by live admission and debug restore. */
  validatePendingLoader(/** @type {any} */ data) {
    const loader = data.pendingLoader;
    this._loaderNeed(this.gamePack.id === 1 && data.wait === 'loader'
      && loader !== null && typeof loader === 'object' && !Array.isArray(loader), 'invalid loader owner');
    const flags = /** @type {any} */ ({ ...this._loaderFlagsPartA(loader), ...this._loaderFlagsPartB(loader) });
    const kindName = Object.keys(flags).find((key) => flags[key]);
    const keys = this._loaderExpectedKeys(kindName);
    this._loaderNeed(Object.values(flags).some(Boolean)
      && Object.keys(loader).length === keys.length
      && keys.every((key) => Object.hasOwn(loader, key)), 'invalid loader request');
    this._validateLoaderKind(data, loader, flags);
    this._validateLoaderTarget(data, loader, flags);
    this._loaderNeed(this._loaderOwnsDrainedEvent(data), 'loader must exclusively own the drained event');
  }

  _loaderNeed(/** @type {any} */ cond, /** @type {any} */ message) {
    if (!cond) throw new RangeError(`GameSession loader: ${message}`);
  }

  _loaderFlagsPartA(/** @type {any} */ loader) {
    return {
      fresh: loader.kind === 6 && loader.reason === 'new-game',
      nextcycle: loader.kind === 6 && loader.reason === 'gameover-nextcycle',
      checkpoint: loader.kind === 6 && loader.reason === 'checkpoint-load',
      map: loader.kind === 7 && loader.reason === 'event-map',
      miniExit: loader.kind === 7 && loader.reason === 'minigame-exit',
    };
  }

  _loaderFlagsPartB(/** @type {any} */ loader) {
    return {
      gameoverRetry: loader.kind === 7 && loader.reason === 'gameover-retry',
      mini: loader.kind === 8 && loader.reason === 'event-minigame',
      credits: loader.kind === 10 && loader.reason === 'gameover-credits',
      gameoverMenu: loader.kind === 5 && loader.reason === 'gameover-menu',
      creditsMenu: loader.kind === 5 && loader.reason === 'credits-menu',
    };
  }

  _loaderExpectedKeys(/** @type {any} */ kindName) {
    if (LOADER_ROUTE_KINDS.has(kindName)) return ['kind', 'reason', 'originMapId', 'targetMapId', 'route'];
    if (LOADER_MENU_KINDS.has(kindName)) return ['kind', 'reason', 'originMapId', 'gameOverId'];
    if (LOADER_TARGET_KINDS.has(kindName)) return ['kind', 'reason', 'originMapId', 'targetMapId'];
    return ['kind', 'reason', 'originMapId', 'miniId'];
  }

  _validateLoaderKind(/** @type {any} */ data, /** @type {any} */ loader, /** @type {any} */ flags) {
    if (flags.fresh) { this._validateFreshLoader(data, loader); return; }
    if (flags.nextcycle) { this._validateNextcycleLoader(data, loader); return; }
    if (flags.checkpoint) { this._validateCheckpointLoader(data, loader); return; }
    if (flags.credits || flags.gameoverMenu || flags.creditsMenu) {
      this._validateLoaderMenuKind(data, loader, flags);
      return;
    }
    this._validateOriginLoader(data, loader);
  }

  _validateFreshLoader(/** @type {any} */ data, /** @type {any} */ loader) {
    this._loaderNeed(loader.originMapId === null && data.mapId === null && data.pendingMapId === null
      && loader.targetMapId === NEW_GAME_MAP_ID && (loader.route === 0 || loader.route === 1), 'invalid fresh loader');
  }

  _validateNextcycleLoader(/** @type {any} */ data, /** @type {any} */ loader) {
    this._loaderNeed(loader.originMapId === data.mapId && (loader.originMapId === null
      || (Number.isInteger(loader.originMapId) && this.mapsById.has(loader.originMapId)))
      && data.pendingMapId === null && loader.targetMapId === NEW_GAME_MAP_ID && loader.route === 1,
    'invalid gameover nextcycle loader');
  }

  _validateCheckpointLoader(/** @type {any} */ data, /** @type {any} */ loader) {
    this._loaderNeed(loader.originMapId === null && data.mapId === null && data.pendingMapId === null
      && Number.isInteger(loader.targetMapId) && this.mapsById.has(loader.targetMapId), 'invalid checkpoint loader');
  }

  _validateLoaderMenuKind(/** @type {any} */ data, /** @type {any} */ loader, /** @type {any} */ flags) {
    const expectedId = flags.gameoverMenu ? 3 : 2;
    const message = flags.credits || flags.creditsMenu ? 'invalid credits loader' : 'invalid gameover menu loader';
    this._loaderNeed(loader.originMapId === data.mapId && (loader.originMapId === null
      || (Number.isInteger(loader.originMapId) && this.mapsById.has(loader.originMapId)))
      && loader.gameOverId === expectedId && data.pendingMapId === null,
    message);
  }

  _validateOriginLoader(/** @type {any} */ data, /** @type {any} */ loader) {
    this._loaderNeed(Number.isInteger(loader.originMapId) && loader.originMapId === data.mapId
      && this.mapsById.has(loader.originMapId), 'invalid loader origin');
  }

  _validateLoaderTarget(/** @type {any} */ data, /** @type {any} */ loader, /** @type {any} */ flags) {
    if (flags.map || flags.miniExit || flags.gameoverRetry) {
      this._validateLoaderMapTarget(data, loader, flags);
      return;
    }
    if (flags.mini) this._validateLoaderMiniTarget(data, loader);
  }

  _validateLoaderMapTarget(/** @type {any} */ data, /** @type {any} */ loader, /** @type {any} */ flags) {
    this._loaderNeed(Number.isInteger(loader.targetMapId) && this.mapsById.has(loader.targetMapId)
      && data.pendingMapId === null, 'invalid loader map');
    if (flags.miniExit) this._loaderNeed(loader.targetMapId === loader.originMapId, 'mini exit must reload its origin');
    if (flags.gameoverRetry) this._loaderNeed(loader.targetMapId === GAMEOVER_RETRY_MAP, 'gameover retry must load map16');
  }

  _validateLoaderMiniTarget(/** @type {any} */ data, /** @type {any} */ loader) {
    this._loaderNeed(Number.isInteger(loader.miniId) && loader.miniId >= 0 && loader.miniId <= 6, 'invalid loader mini');
    this._loaderNeed(data.pendingMapId === null || (Number.isInteger(data.pendingMapId)
      && this.mapsById.has(data.pendingMapId)), 'invalid retained loader map');
  }

  _loaderOwnsDrainedEvent(/** @type {any} */ data) {
    return Array.isArray(data.funcQueue) && data.funcQueue.length === 0 && data.pendingRequest === null
      && data.skipping === false && data.yieldTo === null && data.delayTicks === 0
      && data.dialogue === null && data.popup === null && data.select === null;
  }


  /** Resume a room checkpoint into a fresh Pack 1 session. */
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

  throwIfBlocked() {
    if (this.error !== null) {
      throw new GameHaltError({ ...this.error });
    }
  }

  /**
   * Room idle: ordinary event end (initTemp 0x38014 only). Kept self-contained
   * on GameSession so pause-swap-reset-host sandbox extraction executes directly.
   */
  endEventToIdle(idleDrain = false) {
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

  decodeFunction(/** @type {any} */ map, /** @type {any} */ funcId) {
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
  evaluateCondition(/** @type {any} */ node, /** @type {any} */ chunkId) {
    const operands = Array.from(node.operands);
    const diag = { chunkId, offset: node.offset, opcode: node.code };
    const handler = Number.isInteger(node.code) ? CONDITION_HANDLERS[node.code] : undefined;
    return handler ? handler(this, { operands, diag, node }) : false;
  }


  /**
   * Approved pack-1 side effect after one just-executed shipped instruction
   * (APPROVED_SIDE_EFFECTS via script-overlay.js O(1) lookup + PatchPolicy).
   */
  applyApprovedSideEffect(/** @type {any} */ entry, /** @type {any} */ ins) {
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

  _approvedSideEffectSuppressed(/** @type {any} */ side) {
    if (side.approved === 'ROP1-B383' && (getSwitchEvent(this.game, 52) !== 1 || getSwitchEvent(this.game, 50) === 1)) return true;
    if (side.approved === 'ROP1-B385' && getSwitchUnder(this.game, 1) === 1) return true;
    return false;
  }

  _applyApprovedDoorSideEffect(/** @type {any} */ side, /** @type {any} */ map, /** @type {any} */ entry, /** @type {any} */ ins) {
    const doorCount = map?.doors?.length ?? 0;
    if (side.doorIndex < doorCount) {
      const door = this.doorSlot(side.doorIndex, { chunkId: entry.id, offset: side.anchorOffset, opcode: side.anchorOpcode });
      door.state = side.doorState;
    }
    this.refreshNativeCursorContact(this.game.cursor, false);
    this.effects.push({ type: 'door', mapId: this.mapId, index: side.doorIndex, state: side.doorState });
    this.firePatch(side.approved, 'script.sideEffect', { mapId: this.mapId, chunkId: entry.id, offset: ins.offset });
  }

  _applyApprovedZoneSideEffect(/** @type {any} */ side, /** @type {any} */ entry, /** @type {any} */ ins) {
    const visible = side.zoneVisible === 1;
    if (side.zoneKind !== 6 || side.zoneIndex < this.game.zones.length) {
      this.game.objShow[`${side.zoneKind}:${side.zoneIndex}`] = visible;
    }
    this.effects.push({ type: 'objectShow', mapId: this.mapId, kind: side.zoneKind, index: side.zoneIndex, visible });
    this.firePatch(side.approved, 'script.sideEffect', { mapId: this.mapId, chunkId: entry.id, offset: ins.offset });
  }

  _onPostDrainBeforeMapLoad(/** @type {any} */ idleDrain) {
    if (this.gamePack.id !== 1 || !this.pendingTimerExpiry || this.pendingMapId === null) return false;
    const droppedMapId = this.pendingMapId;
    this.pendingMapId = null;
    this.endEventToIdle(idleDrain);
    if (this.presentPendingTimerExpiry()) return true;
    this.pendingMapId = droppedMapId;
    return false;
  }

  _onPostDrainMapLoad(/** @type {any} */ target) {
    if (this.gamePack.id !== 1) return false;
    this.pendingLoader = { kind: 7, reason: 'event-map', originMapId: this.mapId, targetMapId: target };
    this.wait = 'loader';
    this.effects.push({ type: 'frameBoundary', owner: 'loader', phase: 'retired', ...this.pendingLoader });
    return true;
  }

  /** Deliver a held Pack-1 gas-timer expiry (event 11) on returning to room idle. */
  presentPendingTimerExpiry() {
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
  takeHeldAcquisition() {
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
  presentHeldAcquisition() {
    if (this.gamePack?.id !== 1) return false;
    if (this.wait !== null || this.funcQueue.length > 0) return false;
    if (this.pendingMapId !== null || this.pendingLoader != null) return false;
    if (!this.takeHeldAcquisition()) return false;
    this.nativeCursorRoomActive = false;
    this.game.cursorVisible = false;
    return true;
  }

  /** EventMgr_increaseItem 0x36528 popup and 0x36538 sound, one item. */
  openAcquisitionPopup(/** @type {any} */ itemId) {
    this.popup = { type: 0, itemId, arg: 0, title: null, text: null };
    this.effects.push({ type: 'sound', mapId: this.mapId, a: 0, b: 0 });
    this.effects.push({ type: 'popup', mapId: this.mapId, popupType: 0, itemId });
    this.wait = 'popup';
  }

  /** Next-tick handoffs for opcodes 18/19/20 (yieldTo). */
  fireYieldAction(/** @type {any} */ action) {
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

  _fireYieldOp19(/** @type {any} */ miniId) {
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

  _fireYieldOp20(/** @type {any} */ eventId) {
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

  progressCamera() {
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

  finishCameraInstant() {
    if (this.cameraTarget !== null) this.camera = { ...this.cameraTarget };
    this.cameraEffOn = false;
    this.cameraPhase = null;
    this.moveCenter();
    this.effects.push({ type: 'cameraDone', mapId: this.mapId, kind: this.cameraKind ?? 'direct', x: this.camera.x, y: this.camera.y, via: 'skip' });
  }

  tickNativeAlpha(/** @type {any} */ alpha, /** @type {any} */ dx, floor = 0) {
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

  progressFade() {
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

  progressScreenAlpha() {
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

  progressShake() {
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

  completeNativeMapCover(/** @type {any} */ fx) {
    if (this.gamePack.id !== 1 || fx == null) return;
    if (fx.kind === 'coverOut') this.game.covered = true;
    else if (fx.kind === 'coverIn') this.game.covered = false;
    else if (fx.kind === 'blind') this.game.covered = fx.mode !== 0;
  }

  progressMapFx() {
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

  progressFocus() {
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

  _progressFocusMove(/** @type {any} */ focus) {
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

  _progressFocusDirect(/** @type {any} */ focus) {
    focus.counter -= 1;
    if (focus.counter > 0) return;
    focus.phase = 'hold';
    focus.counter = 10;
    this.effects.push({ type: 'focusHold', mapId: this.mapId, x: focus.x, y: focus.y });
  }

  _progressFocusHold(/** @type {any} */ focus) {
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

  _progressFocusCancel(/** @type {any} */ focus) {
    focus.counter -= 1;
    if (focus.counter > 0) return;
    this.game.focus = null;
    this.cameraEffOn = false;
    this.effects.push({ type: 'focusCancel', mapId: this.mapId });
    if (this.gamePack.id === 1) { this.wait = 'yield'; return; }
    this.wait = null;
    this.pump();
  }

  finishFocusInstant() {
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

  progressCursor() {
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

  finishCursorInstant() {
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

  progressTitle() {
    if (this.game.titleCounter === null || this.game.titleCounter < 0) {
      this.game.titleCounter = null;
      this.effects.push({ type: 'titleDone', mapId: this.mapId });
      this.wait = null;
      this.pump();
    }
  }

  // ---- Pack 1 bytecode interpreter (opcodes 0..59) ----

  execute(/** @type {any} */ entry, /** @type {any} */ ins) {
    const operands = Array.from(ins.operands);
    const diag = { chunkId: entry.id, offset: ins.offset, opcode: ins.opcode };
    const handler = Number.isInteger(ins.opcode) ? OP_HANDLERS[ins.opcode] : undefined;
    if (handler) return handler(this, { entry, ins, operands, diag });
    return execOpDefault(this, { entry, ins, operands, diag });
  }


  // ---- Pack 1 extracted opcode helpers ----

  _execOp33ObjectShow(/** @type {any} */ entry, /** @type {any} */ ins, /** @type {any} */ operands) {
    const [rawKind, index, visible] = operands;
    const kind = this._op33SpriteKind(entry, ins, rawKind, index, visible);
    if (kind >= 1 && kind <= 6) {
      // Approved ROP1-B150 (S01-V01): skip out-of-range kind-6 zone show flag.
      if (!this.patchEnabled('ROP1-B150') || kind !== 6 || index < this.game.zones.length) {
        this.game.objShow[`${kind}:${index}`] = visible === 1;
      } else {
        this.firePatch('ROP1-B150', 'vm.execute.op33', { mapId: this.mapId, kind, index });
      }
      this.effects.push({ type: 'objectShow', mapId: this.mapId, kind, index, visible: visible === 1 });
    } else {
      this.effects.push({ type: 'objectShow', mapId: this.mapId, kind, index, ignored: true });
    }
    entry.pc += 1;
    return 1;
  }

  _execSkipCoverArm(/** @type {any} */ entry, /** @type {any} */ opcode, /** @type {any} */ packed) {
    const isOut = packed > 99;
    const patchId = isOut ? 'ROP1-B346' : 'ROP1-B138';
    if (this.patchEnabled(patchId)) {
      this.game.covered = isOut;
      this.firePatch(patchId, `vm.execute.op${opcode}`, { mapId: this.mapId, packed }, true);
    }
    entry.pc += 1;
    return 1;
  }

  _op33SpriteKind(/** @type {any} */ entry, /** @type {any} */ ins, /** @type {any} */ rawKind, /** @type {any} */ index, /** @type {any} */ visible) {
    const siteKey = `${this.mapId}:${entry.id}:${ins.offset}:${index}`;
    const isPack1SpriteHide = rawKind === 4 && visible === 0
      && this.patchEnabled('ROP1-B141')
      && OP33_SPRITE_HIDE_SITES.has(siteKey);
    const isPack1SpriteShow247 = rawKind === 4 && visible === 1
      && siteKey === '7:22:39:0' && this.patchEnabled('ROP1-B247');
    if (isPack1SpriteHide) this.firePatch('ROP1-B141', 'vm.execute.op33', { mapId: this.mapId, chunkId: entry.id, offset: ins.offset });
    if (isPack1SpriteShow247) this.firePatch('ROP1-B247', 'vm.execute.op33', { mapId: this.mapId, chunkId: entry.id, offset: ins.offset });
    return (isPack1SpriteHide || isPack1SpriteShow247) ? 5 : rawKind;
  }

  _execOp44ScreenAlpha(/** @type {any} */ entry, /** @type {any} */ operands) {
    const [direction, r, g, b, tail = 0] = operands;
    this.skipping = false;
    this.screenColor = { r, g, b };
    const toScene = direction !== 0;
    const floor = toScene ? 0 : (Number.isInteger(tail) ? tail : 0);
    const currentAlpha = this._op44InitialAlpha(toScene, floor);
    // Approved ROP1-B324 (S04-V03): step toward op4 floor from below instead of snapping in 1 tick.
    const stepToward = this.patchEnabled('ROP1-B324') && !toScene && currentAlpha >= 0 && currentAlpha < floor;
    if (stepToward) this.firePatch('ROP1-B324', 'vm.execute.op44', { mapId: this.mapId, from: currentAlpha, floor }, true);
    this.game.screenAlpha = {
      direction, r, g, b, tail,
      alpha: currentAlpha,
      dx: stepToward ? 5 : (toScene ? 5 : -5),
      floor,
      ...(stepToward ? { stepToward: true } : {}),
      phase: 'fading',
    };
    this.alpha = currentAlpha;
    this.effects.push({ type: 'screenAlpha', mapId: this.mapId, direction, r, g, b, tail, alpha: currentAlpha, floor });
    entry.pc += 1;
    this.wait = 'fade44';
    return 0;
  }

  _op44InitialAlpha(/** @type {any} */ toScene, /** @type {any} */ floor) {
    let currentAlpha = typeof this.alpha === 'number'
      && (this.alpha >= 0 || (this.gamePack.id === 1 && this.alpha === -1)) ? this.alpha : 255;
    if (toScene) {
      if (currentAlpha === 0) currentAlpha = 1;
      return currentAlpha;
    }
    // Approved ROP1-B251 (S09-01): start direction-0 fade from -1 sentinel at 254 when floor < 255.
    if (currentAlpha === -1 && this.patchEnabled('ROP1-B251') && floor < 255) {
      currentAlpha = 254;
      this.firePatch('ROP1-B251', 'vm.execute.op44', { mapId: this.mapId, floor }, true);
    }
    // Approved ROP1-B359 (S04-V01): keep 255 at floor 255 (no 1/255 tint blip).
    if (currentAlpha === 255 && (!this.patchEnabled('ROP1-B359') || floor < 255)) currentAlpha = 254;
    return currentAlpha;
  }

  // ---- Pack 1 character, object, cursor, camera, text & sprite helpers ----

  clearSameProfileRows(/** @type {any} */ row) {
    const data = this.characterData;
    if (data === null) return;
    let profile;
    try {
      profile = data.profileOfRow(row);
    } catch (error) {
      if (error instanceof RangeError) return;
      throw error;
    }
    if (profile === null || profile === undefined) return;
    for (let other = 0; other < 28; other++) {
      if (other === row || getSwitchChar(this.game, other) <= 0) continue;
      let otherProfile;
      try {
        otherProfile = data.profileOfRow(other);
      } catch (error) {
        if (error instanceof RangeError) continue;
        throw error;
      }
      if (otherProfile === profile) {
        setSwitchChar(this.game, other, 0);
        this.effects.push({ type: 'charReg', mapId: this.mapId, row: other, value: 0, updated: true, clearedByProfile: row });
      }
    }
  }

  characterPopupTitle(/** @type {any} */ row) {
    const data = this.characterData;
    if (data === null) return null;
    try {
      const profile = data.profileOfRow(row);
      if (profile === null || profile === undefined) return null;
      return data.profileName(profile) ?? null;
    } catch (error) {
      if (error instanceof RangeError) return null;
      throw error;
    }
  }

  resolveSharedObject(/** @type {any} */ kind, /** @type {any} */ index) {
    if (kind < 1 || kind > 6) return { x: 0, y: 0 };
    const override = this.game.objPos?.[`${kind}:${index}`];
    if (override !== undefined) return { x: override.x, y: override.y };
    const map = this.mapsById.get(this.mapId);
    const resolver = Number.isInteger(kind) ? SHARED_OBJECT_RESOLVERS[kind] : undefined;
    const obj = resolver ? resolver(this, map, index) : null;
    if (obj && Number.isFinite(obj.x) && Number.isFinite(obj.y)) return { x: obj.x, y: obj.y };
    return { x: 0, y: 0 };
  }

  startFocusMove(/** @type {any} */ target) {
    if (this.gamePack.id === 1) this.cursorCameraTarget = null;
    this.cameraTarget = target;
    this.cameraKind = 'smooth';
    this.cameraEffOn = true;
    this.cameraPhase = null;
    this.effects.push({ type: 'cameraStart', mapId: this.mapId, kind: 'focus', target: { ...target } });
  }

  clampCursorTarget(/** @type {any} */ x, /** @type {any} */ y) {
    const lo = PLAYER_CURSOR_MIN;
    const hiX = Math.max(lo, this.viewport.dims.w - PLAYER_CURSOR_MAX_MARGIN);
    const hiY = Math.max(lo, this.viewport.dims.h - PLAYER_CURSOR_MAX_MARGIN);
    return { tx: Math.max(lo, Math.min(hiX, x)), ty: Math.max(lo, Math.min(hiY, y)) };
  }

  applyScriptedCursorDelta(/** @type {any} */ view, /** @type {any} */ dx, /** @type {any} */ dy, /** @type {any} */ axes = ['x', 'y']) {
    if (this.gamePack.id !== 1) return applyCursorDelta(this.game.cursor, this.camera, view, dx, dy);
    const cursor = { ...this.game.cursor };
    const b160 = this.patchEnabled('ROP1-B160');
    const b409 = this.patchEnabled('ROP1-B409');
    for (const axis of axes) {
      this._applyScriptedCursorAxis({ cursor, view, axis, delta: axis === 'x' ? dx : dy, b160, b409 });
    }
    return { cursor, camera: { ...this.camera } };
  }

  _applyScriptedCursorAxis(/** @type {any} */ ctx) {
    const { cursor, view, axis, delta, b160, b409 } = ctx;
    const [size, deadzone, halfLcd] = axis === 'x'
      ? ['w', PLAYER_DEADZONE_X, 120] : ['h', PLAYER_DEADZONE_Y, 200];
    const candidate = cursor[axis] + delta;
    const camera = this.camera[axis];
    const maximum = view.maxscroll[axis];
    const direction = scriptedCursorDirection({
      delta, candidate, camera, maximum, displayedSize: view.displayed[size], deadzone,
    });
    if (direction) {
      this.cursorCameraTarget = {
        ...this.camera, [axis]: Math.max(0, Math.min(maximum, camera + direction * halfLcd)),
      };
    }
    // Approved ROP1-B160 (S05-01): clamp X candidate to PLAYER_CURSOR_MIN even when camX != 0.
    // Approved ROP1-B409 (S05-R1-01): clamp Y candidate to PLAYER_CURSOR_MIN even when camY != 0.
    const patchClamp = axis === 'x' ? b160 : b409;
    let lowClampedCandidate = candidate;
    if (candidate < PLAYER_CURSOR_MIN && (camera === 0 || patchClamp)) {
      lowClampedCandidate = PLAYER_CURSOR_MIN;
      if (axis === 'y' && camera !== 0) {
        this.firePatch('ROP1-B409', 'vm.applyScriptedCursorDelta', {
          mapId: this.mapId, axis, camera, before: candidate, after: PLAYER_CURSOR_MIN,
        });
      }
    }
    cursor[axis] = Math.min(view.dims[size] - PLAYER_CURSOR_MAX_MARGIN, lowClampedCandidate);
    this.refreshNativeCursorContact(cursor);
  }

  refreshNativeCursorContact(cursor = this.game.cursor, checkEdge = true) {
    if (this.gamePack.id !== 1 || this.viewport === null || this.mapId === null) return null;
    const policy = this.effectivePatchPolicy();
    this.nativeCursorInput ??= new NativeCursorInput(this.nativeDirectionKeys, policy);
    const snapshot = this.snapshot();
    snapshot.cursor = { ...snapshot.cursor, ...cursor };
    return checkNativeCursorContact(this.nativeCursorInput, snapshot,
      this.mapsById.get(this.mapId), this.nativeCursorSpriteDefs, { checkEdge, policy });
  }

  progressCursorCamera() {
    const target = this.cursorCameraTarget;
    if (target === null) return;
    if (this.skipping) {
      this.camera = { ...target };
      this.cursorCameraTarget = null;
      return;
    }
    const dx = target.x - this.camera.x;
    const dy = target.y - this.camera.y;
    if (dx === 0 && dy === 0) { this.cursorCameraTarget = null; return; }
    const step = (/** @type {any} */ d) => Math.sign(d) * Math.min(Math.abs(d), CAMERA_SMOOTH_STEP);
    this.camera = { x: this.camera.x + step(dx), y: this.camera.y + step(dy) };
  }

  /** Approved ROP1-B232 (S05-V04): drop scripted glide pan when cursor returns inside dead zone. */
  dropScriptedGestureCameraTarget() {
    if (!this.patchEnabled('ROP1-B232') || this.cursorCameraTarget === null || this.viewport === null) return;
    const target = this.cursorCameraTarget;
    const { displayed } = this.viewport;
    const screenX = this.game.cursor.x - this.camera.x;
    const screenY = this.game.cursor.y - this.camera.y;
    const armedX = target.x === this.camera.x ? null : target.x > this.camera.x;
    const armedY = target.y === this.camera.y ? null : target.y > this.camera.y;
    const stillOutX = armedX === null
      || (armedX ? screenX > displayed.w - PLAYER_DEADZONE_X : screenX < PLAYER_DEADZONE_X);
    const stillOutY = armedY === null
      || (armedY ? screenY > displayed.h - PLAYER_DEADZONE_Y : screenY < PLAYER_DEADZONE_Y);
    if (!stillOutX || !stillOutY) {
      this.cursorCameraTarget = null;
      this.firePatch('ROP1-B232', 'vm.dropScriptedGestureCameraTarget', { mapId: this.mapId });
    }
  }

  moveCursorImmediate(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ kind) {
    const { tx, ty } = this.clampCursorTarget(x, y);
    const view = {
      dims: { ...this.viewport.dims },
      displayed: { ...this.viewport.displayed },
      maxscroll: { ...this.viewport.maxscroll },
    };
    const next = this.applyScriptedCursorDelta(
      view, tx - this.game.cursor.x, ty - this.game.cursor.y,
    );
    this.game.cursor = next.cursor;
    this.camera = next.camera;
    this.effects.push({ type: 'cursorMove', mapId: this.mapId, kind, x: next.cursor.x, y: next.cursor.y });
  }

  startCursorGlide(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ kind) {
    const { tx, ty } = this.clampCursorTarget(x, y);
    this.cursorGlide = { tx, ty };
    this.effects.push({ type: 'cursorMove', mapId: this.mapId, kind, x: tx, y: ty });
  }

  startCamera(/** @type {any} */ kind, /** @type {any} */ target, /** @type {any} */ operands) {
    if (this.gamePack.id === 1) this.cursorCameraTarget = null;
    this.cameraTarget = target;
    this.cameraKind = kind;
    this.cameraEffOn = true;
    this.cameraPhase = kind === 'direct' ? 'pending' : 'moving';
    this.effects.push({
      type: 'cameraStart', mapId: this.mapId, kind,
      worldCenter: { x: toSigned16(operands[0], operands[1]), y: toSigned16(operands[2], operands[3]) },
      target: { ...target },
    });
    this.wait = 'camera';
  }

  startText(/** @type {any} */ opcode, /** @type {any} */ operands, /** @type {any} */ diag) {
    if (opcode === 35) {
      const [a, bRaw, textId] = operands;
      const motion = toSigned8(bRaw);
      const faceId = a % 10;
      const profileBase = (a % 100) <= 10 ? a % 10 : 10;
      const speaker = (a > 100 ? 100 : 0) + profileBase;
      const side = a > 99 ? 'right' : 'left';
      const rawText = this.mapString(textId, diag);
      this.dialogue = { rawText, profileId: speaker, mode: 0, side, textId, face: { a, faceId, motion, speaker } };
      this.effects.push({ type: 'portrait', mapId: this.mapId, a, faceId, motion, speaker, textId });
      return;
    }
    if (opcode === 36) {
      const [closeupId, textId] = operands;
      const rawText = this.mapString(textId, diag);
      this.dialogue = { rawText, profileId: null, mode: 0, side: 'none', textId, face: null, closeup: { id: closeupId, resource: `u/RPU${closeupId}` } };
      this.effects.push({ type: 'closeup', mapId: this.mapId, closeupId, textId, resource: `u/RPU${closeupId}` });
      return;
    }
    if (opcode === 37) {
      const [profileId, textId] = operands;
      const rawText = this.mapString(textId, diag);
      const side = profileId === 255 ? 'none' : (profileId <= 99 ? 'left' : 'right');
      this.dialogue = { rawText, profileId, mode: 0, side, textId, face: null };
      this.effects.push({ type: 'textbox', mapId: this.mapId, profileId, textId, mode: 0 });
      return;
    }
    if (opcode === 38) {
      const [textId] = operands;
      const rawText = this.mapString(textId, diag);
      this.dialogue = { rawText, profileId: null, mode: 3, side: 'none', textId, face: null };
      this.effects.push({ type: 'textbox', mapId: this.mapId, profileId: null, textId, mode: 3 });
      return;
    }
    if (opcode === 39) {
      const [textId] = operands;
      const rawText = this.mapString(textId, diag);
      this.dialogue = { rawText, profileId: null, mode: 1, side: 'none', textId, face: null };
      this.effects.push({ type: 'textbox', mapId: this.mapId, profileId: null, textId, mode: 1, fullscreen: true });
      return;
    }
    this.halt({ message: `Game: unsupported text opcode ${opcode}`, ...diag });
  }

  blockOnSpriteMode(/** @type {any} */ mode, /** @type {any} */ _diag = undefined) {
    if (mode === 1) return 1;
    this.wait = 'animation';
    return 0;
  }

  spriteFrameCount(/** @type {any} */ spriteId, /** @type {any} */ seq, /** @type {any} */ diag) {
    const sequences = this.spriteFrames.get(`s/RCES${spriteId}`);
    if (sequences === undefined) {
      this.halt({ message: `Game: unknown effect sprite s/RCES${spriteId} at map ${this.mapId} chunk ${diag.chunkId} offset ${diag.offset}`, ...diag });
    }
    const frameCount = sequences[seq];
    if (!Number.isInteger(frameCount)) {
      this.halt({ message: `Game: effect sprite s/RCES${spriteId} has no sequence ${seq} at map ${this.mapId} chunk ${diag.chunkId} offset ${diag.offset}`, ...diag });
    }
    return frameCount;
  }

  // Approved ROP1-B319 (S20-05): opcode 50/51 option labels served via script-overlay.js under PatchPolicy.
  // Approved ROP1-B333 (S10-01): Pack 1 serves the standard spellings for the declared choice labels; strict-original and non-Pack-1 keep shipped text.
  servedChoiceLabel(/** @type {any} */ textId, /** @type {any} */ diag) {
    const rawText = this.mapString(textId, diag);
    return lookupChoiceLabelOverlay(rawText, {
      packId: this.gamePack?.id ?? 1,
      mapId: this.mapId,
      textId,
      policy: this.effectivePatchPolicy(),
    });
  }

  // ---- core composition delegates (src/platform/event-vm/vm-core.js) ----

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
