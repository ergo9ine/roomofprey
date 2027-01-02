// @ts-check
/** State snapshot/restore cloning. */
import { STATE_VERSION, createGameState } from './shared.js';

/**
 * @param {any} value
 * @returns {any}
 */
function cloneNullableObject(value) {
  return value === null ? null : { ...value };
}

/**
 * @param {any} out
 * @param {any} state
 * @param {string} key
 */
function putClonedArray(out, state, key) {
  if (state[key] !== undefined) out[key] = [...state[key]];
}

/**
 * @param {any} out
 * @param {any} state
 * @param {string} key
 */
function putClonedScalar(out, state, key) {
  if (state[key] !== undefined) out[key] = state[key];
}

/**
 * @param {any} out
 * @param {any} state
 * @param {string} key
 */
function putClonedObject(out, state, key) {
  if (state[key] !== undefined) out[key] = { ...state[key] };
}

/**
 * @param {any} out
 * @param {any} state
 * @param {string} key
 */
function putClonedMap(out, state, key) {
  if (state[key] !== undefined) out[key] = new Map(state[key]);
}

/**
 * @param {any} out
 * @param {any} state
 * @param {string} key
 */
function putClonedNullableObject(out, state, key) {
  if (state[key] !== undefined) out[key] = cloneNullableObject(state[key]);
}

/**
 * Base (pack-shared) clone fields, in the frozen snapshot key order.
 * @param {any} state
 * @returns {any}
 */
function cloneStateBase(state) {
  return {
    version: STATE_VERSION,
    clearCount: state.clearCount,
    triggerType: state.triggerType,
    eventBytes: [...state.eventBytes],
    underBytes: [...state.underBytes],
    charBytes: [...state.charBytes],
    questBytes: [...state.questBytes],
    keywordBytes: [...state.keywordBytes],
    minimapBytes: [...state.minimapBytes],
    itemSlots: [...state.itemSlots],
    useData: [...state.useData],
    cursorType: state.cursorType,
    cursorVisible: state.cursorVisible,
    cursorDefSpd: state.cursorDefSpd,
    cursorFastSpd: state.cursorFastSpd,
    useCursorIdx: state.useCursorIdx ?? -1,
    cursor: { ...state.cursor },
    edgeMap: [...state.edgeMap],
    doors: state.doors.map((/** @type {any} */ d) => ({ ...d })),
    zones: state.zones.map((/** @type {any} */ z) => ({ ...z })),
    objPos: Object.assign(Object.create(null), state.objPos),
    objShow: Object.assign(Object.create(null), state.objShow),
    spriteMotions: Object.assign(Object.create(null), state.spriteMotions),
    npcSwitches: Object.fromEntries(
      Object.entries(state.npcSwitches).map((/** @type {any} */ pair) => [pair[0], { ...pair[1] }]),
    ),
    selectedBgm: state.selectedBgm,
    bgmId: state.bgmId,
    bgmEnabled: state.bgmEnabled,
    timer: { ...state.timer },
    titleCounter: state.titleCounter,
    flashlight: state.flashlight,
    mapInverted: state.mapInverted,
    bgInvertCount: state.bgInvertCount,
    bgImageId: state.bgImageId,
    focus: cloneNullableObject(state.focus),
    focusMove: cloneNullableObject(state.focusMove),
    blind: cloneNullableObject(state.blind),
    cover: cloneNullableObject(state.cover),
    covered: state.covered === true,
    flash: cloneNullableObject(state.flash),
    shake: cloneNullableObject(state.shake),
    screenAlpha: cloneNullableObject(state.screenAlpha),
    statusChanged: state.statusChanged,
  };
}

/**
 * Carry the RoP4 run banks only when present, in the original key order
 * (absent on RoP1 snapshots, so the shared frozen shape never changes).
 * @param {any} out
 * @param {any} state
 */
function putRoP4CloneFields(out, state) {
  putClonedArray(out, state, 'selectBytes4');
  putClonedArray(out, state, 'situBytes4');
  putClonedArray(out, state, 'situBBytes4');
  putClonedScalar(out, state, 'situSelect4');
  putClonedArray(out, state, 'charBytes4');
  putClonedArray(out, state, 'charMirrorBytes4');
  putClonedArray(out, state, 'keywordBytes4');
  putClonedArray(out, state, 'paramBytes4');
  putClonedArray(out, state, 'buyItems');
  putClonedArray(out, state, 'menuFlags4');
  putClonedScalar(out, state, 'menuByte4');
  putClonedScalar(out, state, 'showTitleBusy4');
  putClonedScalar(out, state, 'contextFlag');
  putClonedScalar(out, state, 'contextByte');
  putClonedObject(out, state, 'timer4');
  putClonedNullableObject(out, state, 'insTimer4');
  putClonedScalar(out, state, 'timerLatch4');
  putClonedMap(out, state, 'objSwitch4');
  putClonedMap(out, state, 'objMotion4');
  putClonedArray(out, state, 'opaqueDGameBytes');
  putClonedArray(out, state, 'opaqueCommonBytes');
  putClonedScalar(out, state, 'frameDelay4');
  putClonedScalar(out, state, 'toneLeft4');
  putClonedScalar(out, state, 'toneBusy4');
  putClonedScalar(out, state, 'toneMode4');
}

/**
 * @param {any} state
 * @returns {any}
 */
function cloneState(state) {
  /** @type {any} */
  const out = cloneStateBase(state);
  putRoP4CloneFields(out, state);
  return out;
}

/**
 * Deep copy safe to retain or JSON-serialize.
 * @param {any} state
 * @returns {any}
 */
export function snapshotState(state) {
  return cloneState(state);
}

/**
 * Restore a snapshot produced by snapshotState; validates the version.
 * @param {any} data
 * @returns {any}
 */
export function restoreState(data) {
  if (data === null || typeof data !== 'object' || data.version !== STATE_VERSION) {
    throw new TypeError(`restoreState: unsupported state version ${data?.version ?? 'missing'}`);
  }
  const fresh = createGameState({ clearCount: data.clearCount ?? 0 });
  const out = { ...fresh, ...cloneState(data) };
  out.version = STATE_VERSION;
  // Cumulative inversion count: strict u16-range integer; legacy saves
  // without the field derive exactly from the boolean (true == 1 op).
  if (data.bgInvertCount === undefined || data.bgInvertCount === null) {
    if (typeof data.mapInverted !== 'boolean' && data.mapInverted !== undefined) {
      throw new TypeError('restoreState: mapInverted must be a boolean');
    }
    out.bgInvertCount = data.mapInverted === true ? 1 : 0;
    out.mapInverted = out.bgInvertCount > 0;
  } else {
    if (!Number.isInteger(data.bgInvertCount) || data.bgInvertCount < 0) {
      throw new RangeError(`restoreState: bgInvertCount must be an integer >= 0, got ${data?.bgInvertCount}`);
    }
    if (typeof out.mapInverted !== 'boolean') {
      throw new TypeError('restoreState: mapInverted must be a boolean');
    }
    if (out.mapInverted !== (out.bgInvertCount > 0)) {
      throw new RangeError('restoreState: mapInverted must equal (bgInvertCount > 0)');
    }
  }
  return out;
}
