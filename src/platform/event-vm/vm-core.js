// @ts-check
/**
 * Pure, pack-neutral EventMgr VM composition core (`E2` G2, `E4` S2).
 *
 * Shared by Packs 1–4 (`RoP1`..`RoP4`) via direct composition
 * (`createEventVmCore(host, config)` — zero superclass inheritance shims).
 * Owns only the pack-neutral event FIFO, condition-tree evaluator, wait-slot
 * state machine, effect outbox, map-entry/drain lifecycle, snapshot/serialize
 * projections, and input normalizers.
 *
 * Invariants:
 * - 0 Pack 1 constants, 0 `ROP*-B*` patches, 0 `gamePack.id === N` branches.
 * - 0 imports from `src/game/`, `src/render/`, `src/ui/`, or `src/packs/`.
 * - 0 browser globals (`window`, `document`, `localStorage`, `console`, ...).
 */

import { hexToBytes } from '../primitives/binary.js';

/**
 * @typedef {{message?: string, mapId?: number | null, chunkId?: number | null, offset?: number | null, opcode?: unknown, cause?: unknown}} VmHaltOptions
 * @typedef {{id: number, imageId: number, doors?: Array<{x: number, y: number, eventId?: any, resourceIndex: number}>, conditions?: {chunks?: Array<{id: number, hex: string}>}, strings?: {entries?: Array<{id: any, text: string}>}}} VmMap
 * @typedef {{profileOfRow: (row: any) => any, profileName: (profile: any) => any}} VmCharacterData
 * @typedef {{x?: number, y?: number, w?: number, h?: number}} VmViewportRectInput
 * @typedef {{dims: {w: number, h: number}, displayed: {w: number, h: number}, origin: {x: number, y: number}, maxscroll: {x: number, y: number}}} VmViewport
 * @typedef {{createGameState: (opts: {clearCount: number}) => any, snapshotState: (game: any) => any, stateVersion: number, inventoryMaxSlots: number, minimapAddress?: (mapId: number) => ({bit: any} | null), setSwitchMiniMap?: (game: any, bit: any, value: boolean) => void, setSwitchQuest: (game: any, questId: any, value: number) => void, setUseItemSlot: (game: any, slot: number) => void, initUseData: (game: any) => void, setUseChar: (game: any, charId: number) => void, edgeEventFor: (game: any, edge: number) => number}} VmStateAdapter
 * @typedef {{createProfile: (...args: any[]) => any, exportProfile: (profile: any) => any, canStartNewCycle: (profile: any) => boolean, getSwitchEnd: (profile: any, id: number) => any}} VmProfileAdapter
 * @typedef {Record<string, any>} VmHooks
 * @typedef {{label: string, defaultGamePack: any, viewportRect: {x: number, y: number, w: number, h: number}, defaultImageDims: {w: number, h: number} | null, maxAutoSteps: number, entryChunk: number, entryTrigger: number, inspectTrigger: number, newGameMapId: number, vmVersion: number, checkpointVersion: number, state: VmStateAdapter, profile: VmProfileAdapter, hooks: VmHooks}} VmConfig
 * @typedef {{id: any, pc: number, instructions: any[]}} VmQueueEntry
 * @typedef {{bodyTextId?: any, options: Array<Record<string, any>>, selected?: number, id?: any, gen?: any, opcode?: any, confirmed?: boolean, confirmedIndex?: any, questId?: any}} VmSelectState
 * @typedef {{edgeMap: number[], covered: boolean, titleCounter: number | null, statusChanged: boolean, cursorDefSpd: number, cursorFastSpd: number, triggerType: number, doors: Array<Record<string, any>>, zones: Array<Record<string, any>>, objPos: Record<string, any>, objShow: Record<string, any>, spriteMotions: Record<string, any>, bgImageId: any, mapInverted: boolean, bgInvertCount: number, focus: any, focusMove: any, cursorType: number, cursorVisible: boolean, shake: any, screenAlpha: any, blind: any, cover: any, flash: any, bgmId: any, bgmEnabled: any, selectedBgm: any, cursor: Record<string, any>, timer: Record<string, any>, eventBytes: number[], underBytes: number[], charBytes: number[], questBytes: number[], keywordBytes: number[], minimapBytes: number[], itemSlots: number[], useData: number[], useCursorIdx: number, npcSwitches: Record<string, Record<string, any>>, clearCount: number, flashlight: any}} VmGameState
 * @typedef {{gamePack: any, scriptGeometry: any, mapsById: Map<number, VmMap>, spriteFrames: Map<string, number[]>, imageDims: Map<number, {w: number, h: number}>, initialClearCount: number, effects: any[], game: VmGameState, profile: any, characterData: VmCharacterData | null, selectGen: number, nativeWaitAck: any, mapId: number | null, funcQueue: VmQueueEntry[], wait: string | null, yieldTo: any, delayTicks: number, effectImage: any, effectSprite: any, dialogue: any, black: boolean, alpha: number, screenColor: {r: number, g: number, b: number}, skipping: boolean, mapFx: any, cursorGlide: any, camera: {x: number, y: number}, cameraTarget: any, cameraKind: any, cameraEffOn: boolean, cameraPhase: any, viewport: VmViewport | null, fade: any, popup: any, select: VmSelectState | null, pendingRequest: any, pendingMapId: number | null, error: {message?: string, mapId?: any, chunkId?: any, offset?: any, opcode?: any} | null, snapshot: (...args: any[]) => any, pump: (...args: any[]) => any, halt: (opts: VmHaltOptions) => never, throwIfBlocked: (...args: any[]) => any, enterMap: (...args: any[]) => any, initCamera: (...args: any[]) => any, resetTransient: (...args: any[]) => any, endEventToIdle: (...args: any[]) => any, tickNormal: (...args: any[]) => any, tickSkipping: (...args: any[]) => any, progressCursor: (...args: any[]) => any, progressCamera: (...args: any[]) => any, progressMapFx: (...args: any[]) => any, progressFocus: (...args: any[]) => any, progressFade: (...args: any[]) => any, progressScreenAlpha: (...args: any[]) => any, progressShake: (...args: any[]) => any, progressTitle: (...args: any[]) => any, fireYieldAction: (...args: any[]) => any, consumeNativeWaitAck?: (...args: any[]) => any, releaseFinishedSprite: (...args: any[]) => any, evaluateAndQueue: (...args: any[]) => any, evalList: (...args: any[]) => any, evaluateCondition: (...args: any[]) => any, decodeFunction: (...args: any[]) => any, loadConditionChunk: (...args: any[]) => any, execute: (...args: any[]) => any, postDrain: (...args: any[]) => any, moveCenter: (...args: any[]) => any, dispatchEvent: (...args: any[]) => any, beginSelectConfirm: (...args: any[]) => any, finishSelectResume: (...args: any[]) => any, finishCameraInstant: (...args: any[]) => any, finishFocusInstant: (...args: any[]) => any, finishCursorInstant: (...args: any[]) => any}} VmHost
 */

export const VM_CORE_VERSION = 1;
export const DEFAULT_CHECKPOINT_VERSION = 1;
export const DEFAULT_MAX_AUTO_STEPS = 10000;
export const DEFAULT_ENTRY_CHUNK = 0;
export const DEFAULT_ENTRY_TRIGGER = 255;
export const DEFAULT_INSPECT_TRIGGER = 1;
export const DEFAULT_CAMERA_SMOOTH_STEP = 5;

const DEFAULT_VIEWPORT_RECT = Object.freeze({ x: 0, y: 0, w: 240, h: 296 });

const BASE_EVENT_WAITS = new Set([
  'delay', 'animation', 'image', 'yield', 'yieldTo', 'camera', 'cursor',
  'effect', 'mapEffect', 'focus', 'fade', 'fade44', 'shake', 'title',
  'dialogue', 'popup', 'select',
]);

const BASE_VALID_WAITS = new Set([
  null, ...BASE_EVENT_WAITS, 'minigame', 'gameover', 'credits', 'loader',
]);

/** Halt error thrown (and retained in `snapshot().error`) on unsupported input. */
export class GameHaltError extends Error {
  /** @param {VmHaltOptions} [options] */
  constructor({ message, mapId = null, chunkId = null, offset = null, opcode = null, cause } = {}) {
    super(
      message ?? `Game halt at map ${mapId} chunk ${chunkId} offset ${offset}`,
      cause === undefined ? undefined : { cause },
    );
    this.name = 'GameHaltError';
    this.mapId = mapId;
    this.chunkId = chunkId;
    this.offset = offset;
    this.opcode = opcode;
  }
}

/** Normalize map collections (`{ maps: [...] }`, array, or `Map`) to `Map<id, map>`. @param {unknown} input @param {string} [label] @returns {Map<number, VmMap>} */
export function normalizeMaps(input, label = 'GameSession') {
  if (input instanceof Map) return new Map(input);
  const list = Array.isArray(input) ? input : (/** @type {{maps?: unknown}} */ (input))?.maps;
  if (!Array.isArray(list)) {
    throw new TypeError(`${label}: mapsJson must be { maps: [...] }, an array, or a Map`);
  }
  const byId = new Map();
  for (const map of list) {
    if (map == null || !Number.isInteger(map.id)) {
      throw new TypeError(`${label}: map record without integer id`);
    }
    if (byId.has(map.id)) {
      throw new Error(`${label}: duplicate map id ${map.id}`);
    }
    byId.set(map.id, map);
  }
  return byId;
}

/** Normalize sprite metadata to `Map<name, number[]>` sequence frame counts. @param {unknown} input @param {string} [label] @returns {Map<string, number[]>} */
export function normalizeSpriteFrames(input, label = 'GameSession') {
  const frames = new Map();
  /** @param {string} name @param {any} record */
  const put = (name, record) => {
    const sequences = /** @type {Array<{frameCount: number}>} */ (record?.parsed?.sequences);
    if (!Array.isArray(sequences)) return;
    frames.set(name, sequences.map((s) => s.frameCount));
  };
  if (input instanceof Map) {
    for (const [name, record] of input) put(name, record);
    return frames;
  }
  const list = Array.isArray(input) ? input : (Array.isArray((/** @type {{sprites?: unknown}} */ (input))?.sprites) ? (/** @type {{sprites?: any}} */ (input)).sprites : null);
  if (list === null) {
    throw new TypeError(`${label}: spritesJson must be { sprites: [...] }, an array, or a Map`);
  }
  for (const record of list) put(record?.name, record);
  return frames;
}

/** Normalize image dimensions (`Map` or plain record) to `Map<id, { w, h }>`. @param {unknown} input @param {{w: number, h: number} | null} [defaultDims] @param {string} [label] @returns {Map<number, {w: number, h: number}>} */
export function normalizeImageDimensions(input, defaultDims = null, label = 'GameSession') {
  const dims = new Map();
  if (input !== undefined) {
    const entries = input instanceof Map ? input.entries() : Object.entries(/** @type {Record<string, {w?: unknown, h?: unknown} | null>} */ (input));
    for (const [key, value] of entries) {
      const id = Number(key);
      if (!Number.isInteger(id) || value == null || !Number.isInteger(value.w) || !Number.isInteger(value.h)) {
        throw new TypeError(`${label}: imageDimensions must map image id to {w,h} integers`);
      }
      dims.set(id, { w: /** @type {number} */ (value.w), h: /** @type {number} */ (value.h) });
    }
  }
  if (defaultDims && !dims.has(0)) {
    dims.set(0, { w: defaultDims.w, h: defaultDims.h });
  }
  return dims;
}

/** Normalize optional character catalog dependency `{ profileOfRow, profileName }`. @param {unknown} input @param {string} [label] @returns {VmCharacterData | null} */
export function normalizeCharacterData(input, label = 'GameSession') {
  if (input === null || input === undefined) return null;
  if (typeof input !== 'object') {
    throw new TypeError(`${label}: characterData must be an object or null`);
  }
  const { profileOfRow, profileName } = /** @type {{profileOfRow?: unknown, profileName?: unknown}} */ (input);
  if (typeof profileOfRow !== 'function' || typeof profileName !== 'function') {
    throw new TypeError(`${label}: characterData needs profileOfRow/profileName functions`);
  }
  return /** @type {VmCharacterData} */ ({ profileOfRow, profileName });
}

/** Validate and clone a 3-tuple of signed bytes (`[-128..127]`). @param {unknown} value @param {string} [label] @returns {number[]} */
export function copyNativeUseData(value, label = 'GameSession') {
  if (!Array.isArray(value) || value.length !== 3) {
    throw new TypeError(`${label}: nativeUseData must be a 3-tuple`);
  }
  for (const byte of value) {
    if (!Number.isInteger(byte) || byte < -128 || byte > 127) {
      throw new RangeError(`${label}: nativeUseData must hold signed bytes`);
    }
  }
  return [...value];
}

/** Compute displayed window, centered origin, and maxscroll for a map size. @param {number} width @param {number} height @param {VmViewportRectInput} [viewportRect] @returns {VmViewport} */
export function computeCoreViewport(width, height, viewportRect = DEFAULT_VIEWPORT_RECT) {
  const vx = viewportRect.x ?? 0;
  const vy = viewportRect.y ?? 0;
  const vw = viewportRect.w ?? 240;
  const vh = viewportRect.h ?? 296;
  const dispW = Math.min(width, vw);
  const dispH = Math.min(height, vh);
  const originX = vx + ((vw - dispW) >> 1);
  const originY = vy + ((vh - dispH) >> 1);
  const maxX = Math.max(0, width - vw);
  const maxY = Math.max(0, height - vh);
  return {
    dims: { w: width, h: height },
    displayed: { w: dispW, h: dispH },
    origin: { x: originX, y: originY },
    maxscroll: { x: maxX, y: maxY },
  };
}

/** Clamp a world-center camera target to `[0..maxscroll]`. @param {number} worldX @param {number} worldY @param {{displayed: {w: number, h: number}, maxscroll: {x: number, y: number}}} viewport @returns {{x: number, y: number}} */
export function computeTargetScroll(worldX, worldY, viewport) {
  const halfW = viewport.displayed.w >> 1;
  const halfH = viewport.displayed.h >> 1;
  const x = Math.max(0, Math.min(viewport.maxscroll.x, worldX - halfW));
  const y = Math.max(0, Math.min(viewport.maxscroll.y, worldY - halfH));
  return { x, y };
}

function makeInertDoor() {
  return { x: 0, y: 0, eventId: null, imageIndex: -1, w: 0, h: 0, state: 0, unconfigured: true };
}

/** @param {Record<string, any>} record @returns {Record<string, any>} */
function cloneNestedRecord(record) {
  return Object.fromEntries(Object.entries(record).map(([k, v]) => [k, { ...v }]));
}

/** @param {Record<string, any> | null} dialogue @returns {Record<string, any> | null} */
function cloneDialogueSnapshot(dialogue) {
  if (dialogue === null) return null;
  const face = dialogue.face === undefined
    ? undefined
    : (dialogue.face === null ? null : { ...dialogue.face });
  const closeup = dialogue.closeup === undefined
    ? undefined
    : (dialogue.closeup === null ? null : { ...dialogue.closeup });
  return { ...dialogue, face, closeup };
}

/** @param {VmSelectState | null} select */
function cloneSelectSnapshot(select) {
  if (select === null) return null;
  return {
    bodyTextId: select.bodyTextId,
    options: select.options.map((o) => ({ ...o })),
    selected: select.selected,
    id: select.id ?? null,
    gen: select.gen ?? null,
    opcode: select.opcode ?? null,
    confirmed: select.confirmed === true,
    confirmedIndex: select.confirmedIndex ?? null,
    questId: select.questId ?? null,
  };
}

/** @param {VmViewport | null} viewport */
function cloneViewportSnapshot(viewport) {
  if (viewport === null) return null;
  return {
    dims: { ...viewport.dims },
    displayed: { ...viewport.displayed },
    origin: { ...viewport.origin },
    maxscroll: { ...viewport.maxscroll },
  };
}

/** @param {VmHost} host @returns {string} */
function resolveSnapshotStatus(host) {
  if (host.error !== null) return 'blocked';
  if (host.wait !== null || host.funcQueue.length > 0) return 'waiting';
  return 'done';
}

/** @param {string} wait @param {any} data @param {(cond: unknown, message: string) => void} need */
function validateWaitPayloadField(wait, data, need) {
  /** @type {Record<string, () => void>} */ const checks = {
    dialogue: () => need(data.dialogue !== null, 'dialogue wait without dialogue'),
    popup: () => need(data.popup !== null, 'popup wait without popup'),
    select: () => need(data.select !== null, 'select wait without select'),
    yieldTo: () => need(data.yieldTo !== null, 'yieldTo wait without action'),
    camera: () => need(data.cameraTarget !== null && data.cameraKind !== null, 'camera wait without target'),
    mapEffect: () => need(data.mapFx !== null && data.mapFx !== undefined, 'mapEffect wait without map effect state'),
    focus: () => need(data.game?.focus !== null && data.game?.focus !== undefined, 'focus wait without focus state'),
    fade: () => need(data.fade !== null, 'fade wait without fade state'),
    fade44: () => need(data.game?.screenAlpha !== null, 'fade44 wait without screen alpha'),
    shake: () => need(data.game?.shake !== null, 'shake wait without shake state'),
    animation: () => need(data.effectSprite !== null, 'animation wait without effect sprite'),
    image: () => need(data.effectImage !== null, 'image wait without effect image'),
    delay: () => need(Number.isInteger(data.delayTicks) && data.delayTicks >= 0, 'delay wait without counter'),
    minigame: () => need(data.pendingRequest !== null, `${wait} wait without pending request`),
    gameover: () => need(data.pendingRequest !== null, `${wait} wait without pending request`),
  };
  const check = checks[wait];
  if (check) check();
}

/** @param {unknown} bank @param {string} key @param {string} label */
function validateByteBank(bank, key, label) {
  if (!Array.isArray(bank)) throw new TypeError(`${label}.deserialize: ${key} must be an array`);
  for (const byte of bank) {
    if (!Number.isInteger(byte) || byte < 0 || byte > 255) {
      throw new RangeError(`${label}.deserialize: ${key} must hold u8 bytes`);
    }
  }
}

/** @param {VmMap} map */
function buildInitialDoors(map) {
  return (map.doors ?? []).map((door) => ({
    x: door.x,
    y: door.y,
    eventId: door.eventId ?? null,
    imageIndex: door.resourceIndex === 0 ? -1 : door.resourceIndex,
    w: 0,
    h: 0,
    state: 0,
    unconfigured: false,
  }));
}

/** @param {VmHost} host @param {any} options @param {VmConfig} cfg */
function initHostFields(host, options, cfg) {
  const { label } = cfg;
  const mapsInput = options.mapsJson ?? options.maps;
  const spritesInput = options.spritesJson ?? options.sprites;
  if (mapsInput === undefined) throw new TypeError(`${label}: mapsJson is required`);
  if (spritesInput === undefined) throw new TypeError(`${label}: spritesJson is required`);
  const clearCount = options.clearCount ?? 0;
  if (!Number.isInteger(clearCount)) {
    throw new TypeError(`${label}: clearCount must be an integer`);
  }
  const gamePack = options.gamePack ?? null;
  if (gamePack !== null && gamePack !== undefined && !Number.isInteger(gamePack?.id)) {
    throw new TypeError(`${label}: gamePack must be a registry pack or null`);
  }
  host.gamePack = gamePack ?? cfg.defaultGamePack;
  host.scriptGeometry = host.gamePack?.opcodes ?? null;
  host.mapsById = normalizeMaps(mapsInput, label);
  host.spriteFrames = normalizeSpriteFrames(spritesInput, label);
  host.imageDims = normalizeImageDimensions(options.imageDimensions, cfg.defaultImageDims, label);
  host.initialClearCount = clearCount;
  host.effects = [];
  host.game = cfg.state.createGameState({ clearCount });
  host.profile = options.profile === undefined
    ? cfg.profile.createProfile()
    : cfg.profile.createProfile(cfg.profile.exportProfile(options.profile));
  host.characterData = normalizeCharacterData(options.characterData ?? null, label);
  host.selectGen = 0;
}

/** @param {VmHost} host */
function resetCoreTransientFields(host) {
  host.nativeWaitAck = null;
  host.mapId = null;
  host.funcQueue = [];
  host.wait = null;
  host.yieldTo = null;
  host.delayTicks = 0;
  host.effectImage = null;
  host.effectSprite = null;
  host.dialogue = null;
  host.black = false;
  host.alpha = -1;
  host.screenColor = { r: 0, g: 0, b: 0 };
  host.skipping = false;
  host.mapFx = null;
  host.cursorGlide = null;
  host.camera = { x: 0, y: 0 };
  host.cameraTarget = null;
  host.cameraKind = null;
  host.cameraEffOn = false;
  host.cameraPhase = null;
  host.viewport = null;
  host.fade = null;
  host.popup = null;
  host.select = null;
  host.pendingRequest = null;
  host.pendingMapId = null;
  host.error = null;
}

/** @param {VmHost} host @param {VmConfig} cfg */
function resetMapEntryTransientFields(host, cfg) {
  host.nativeWaitAck = null;
  host.game.edgeMap = [-1, -1, -1, -1];
  host.funcQueue = [];
  host.wait = null;
  host.yieldTo = null;
  host.delayTicks = 0;
  host.dialogue = null;
  host.cameraTarget = null;
  host.cameraKind = null;
  host.cameraEffOn = false;
  host.cameraPhase = null;
  host.fade = null;
  host.popup = null;
  host.select = null;
  host.pendingMapId = null;
  host.effectImage = null;
  host.effectSprite = null;
  host.black = false;
  host.alpha = -1;
  host.game.covered = false;
  host.game.titleCounter = null;
  host.game.statusChanged = false;
  host.game.cursorDefSpd = 5;
  host.game.cursorFastSpd = 9;
  host.game.triggerType = cfg.entryTrigger;
}

/** @param {VmHost} host @param {VmConfig} cfg */
function buildCoreSnapshot(host, cfg) {
  const current = host.funcQueue[0] ?? null;
  const g = host.game;
  const extra = cfg.hooks.onSnapshotExtra ? cfg.hooks.onSnapshotExtra() : null;
  return {
    mapId: host.mapId,
    funcId: current === null ? null : current.id,
    pc: current === null ? 0 : current.pc,
    queue: host.funcQueue.map((entry) => ({ id: entry.id, pc: entry.pc, length: entry.instructions.length })),
    status: resolveSnapshotStatus(host),
    wait: host.error !== null ? 'blocked' : host.wait,
    triggerType: g.triggerType,
    delayTicks: host.delayTicks,
    effectImage: host.effectImage === null ? null : { ...host.effectImage },
    effectSprite: host.effectSprite === null ? null : { ...host.effectSprite },
    dialogue: cloneDialogueSnapshot(host.dialogue),
    black: host.black,
    alpha: host.alpha,
    screenColor: { ...host.screenColor },
    mapEffect: host.mapFx === null || host.mapFx.settle === true ? null : { ...host.mapFx },
    covered: g.covered === true,
    skipping: host.skipping === true,
    camera: { ...host.camera },
    cameraTarget: host.cameraTarget === null ? null : { ...host.cameraTarget },
    cameraKind: host.cameraKind,
    cameraEffOn: host.cameraEffOn,
    viewport: cloneViewportSnapshot(host.viewport),
    bgm: { id: g.bgmId, enabled: g.bgmEnabled, selected: g.selectedBgm },
    fade: host.fade === null ? null : { ...host.fade },
    screenAlpha: g.screenAlpha === null ? null : { ...g.screenAlpha },
    blind: g.blind === null ? null : { ...g.blind },
    cover: g.cover === null ? null : { ...g.cover },
    flash: g.flash === null ? null : { ...g.flash },
    shake: g.shake === null ? null : { ...g.shake },
    titleCounter: g.titleCounter,
    popup: host.popup === null ? null : { ...host.popup },
    select: cloneSelectSnapshot(host.select),
    pendingRequest: host.pendingRequest === null ? null : { ...host.pendingRequest },
    pendingMapId: host.pendingMapId,
    cursor: { ...g.cursor, type: g.cursorType, visible: g.cursorVisible },
    cursorSpeeds: { def: g.cursorDefSpd, fast: g.cursorFastSpd },
    focus: g.focus === null ? null : { ...g.focus },
    focusMove: g.focusMove === null ? null : { ...g.focusMove },
    flashlight: g.flashlight,
    mapInverted: g.mapInverted,
    bgInvertCount: g.bgInvertCount,
    bgImageId: g.bgImageId,
    timer: { ...g.timer },
    switches: {
      events: [...g.eventBytes],
      under: [...g.underBytes],
      char: [...g.charBytes],
      quest: [...g.questBytes],
      keywords: [...g.keywordBytes],
      minimap: [...g.minimapBytes],
    },
    inventory: [...g.itemSlots],
    useData: [...g.useData],
    edgeMap: [...g.edgeMap],
    doors: g.doors.map((d) => ({ ...d })),
    zones: g.zones.map((z) => ({ ...z })),
    spriteMotions: { ...g.spriteMotions },
    objPos: cloneNestedRecord(g.objPos),
    objShow: { ...g.objShow },
    npcSwitches: cloneNestedRecord(g.npcSwitches),
    clearCount: g.clearCount,
    statusChanged: g.statusChanged,
    error: host.error === null ? null : { ...host.error },
    ...(extra ?? {}),
  };
}

/** @param {VmHost} host @param {VmConfig} cfg */
function buildCoreSerialize(host, cfg) {
  if (host.nativeWaitAck != null) {
    throw new Error(`${cfg.label}.serialize: pending native acknowledgement must be serviced or cancelled first`);
  }
  if (cfg.hooks.onBeforeSerialize) cfg.hooks.onBeforeSerialize();
  const extra = cfg.hooks.onSerializeExtra ? cfg.hooks.onSerializeExtra() : null;
  return {
    version: cfg.vmVersion,
    stateVersion: cfg.state.stateVersion,
    game: cfg.state.snapshotState(host.game),
    mapId: host.mapId,
    funcQueue: host.funcQueue.map((entry) => ({ id: entry.id, pc: entry.pc })),
    wait: host.wait,
    yieldTo: host.yieldTo === null ? null : { ...host.yieldTo },
    delayTicks: host.delayTicks,
    effectImage: host.effectImage === null ? null : { ...host.effectImage },
    effectSprite: host.effectSprite === null ? null : { ...host.effectSprite },
    dialogue: host.dialogue === null ? null : JSON.parse(JSON.stringify(host.dialogue)),
    black: host.black,
    alpha: host.alpha,
    screenColor: { ...host.screenColor },
    skipping: host.skipping === true,
    mapFx: host.mapFx === null ? null : { ...host.mapFx },
    covered: host.game.covered === true,
    cursorGlide: host.cursorGlide === null ? null : { ...host.cursorGlide },
    camera: { ...host.camera },
    cameraTarget: host.cameraTarget === null ? null : { ...host.cameraTarget },
    cameraKind: host.cameraKind,
    cameraEffOn: host.cameraEffOn,
    cameraPhase: host.cameraPhase,
    viewport: host.viewport === null ? null : JSON.parse(JSON.stringify(host.viewport)),
    fade: host.fade === null ? null : { ...host.fade },
    popup: host.popup === null ? null : { ...host.popup },
    select: host.select === null ? null : JSON.parse(JSON.stringify(host.select)),
    selectGen: host.selectGen,
    pendingRequest: host.pendingRequest === null ? null : { ...host.pendingRequest },
    pendingMapId: host.pendingMapId,
    ...(extra ?? {}),
  };
}

/** @param {VmHost} host @param {VmConfig} cfg */
function createWaitHandlers(host, cfg) {
  const normal = {
    delay() {
      host.delayTicks -= 1;
      if (host.delayTicks <= 0) {
        host.delayTicks = 0;
        host.wait = null;
        host.pump();
      }
    },
    image() { host.wait = null; host.pump(); },
    yield() { host.wait = null; host.pump(); },
    effect() { host.wait = null; host.pump(); },
    cursor() { host.progressCursor(); },
    camera() { host.progressCamera(); },
    mapEffect() { host.progressMapFx(); },
    focus() { host.progressFocus(); },
    fade() { host.progressFade(); },
    fade44() { host.progressScreenAlpha(); },
    shake() { host.progressShake(); },
    title() { host.progressTitle(); },
    yieldTo() {
      const action = host.yieldTo;
      host.yieldTo = null;
      host.wait = null;
      host.fireYieldAction(action);
    },
    dialogue() { host.consumeNativeWaitAck?.(); },
    popup() { host.consumeNativeWaitAck?.(); },
    select() {},
    animation() {},
    minigame() {},
    gameover() {},
    credits() {},
  };

  function skipNull() {
    host.pump();
    if (host.wait === null) {
      host.skipping = false;
      if (cfg.hooks.onSkipEnded) cfg.hooks.onSkipEnded();
      return { done: true, snapshot: host.snapshot() };
    }
    if (!host.skipping) return { done: true, snapshot: host.snapshot() };
    return { done: false };
  }

  function skipDialogue() {
    if (host.select !== null) return { done: true, snapshot: host.snapshot() };
    if (cfg.hooks.onSkipDialogue) cfg.hooks.onSkipDialogue();
    host.dialogue = null;
    host.wait = null;
    host.pump();
    return { done: false };
  }

  function skipAnimation() {
    const sprite = host.effectSprite;
    if (sprite !== null && sprite.mode === 0) {
      sprite.counter = sprite.frameCount;
    }
    const released = host.releaseFinishedSprite();
    if (released && cfg.hooks.shouldReturnOnSkipSpriteRelease?.()) {
      return { done: true, snapshot: host.snapshot() };
    }
    host.wait = null;
    host.pump();
    return { done: false };
  }

  function skipMapEffect() {
    if (cfg.hooks.onSkipMapEffect) {
      cfg.hooks.onSkipMapEffect();
    } else {
      host.mapFx = null;
      host.effects.push({ type: 'mapFxDone', mapId: host.mapId, via: 'skip' });
    }
    host.wait = null;
    host.pump();
    return { done: false };
  }

  function skipShake() {
    const shake = host.game.shake;
    if (cfg.hooks.onSkipShake) cfg.hooks.onSkipShake(shake);
    host.game.shake = null;
    host.effects.push({ type: 'shakeDone', mapId: host.mapId, count: shake === null ? 0 : shake.count, via: 'skip' });
    host.wait = null;
    host.pump();
    return { done: false };
  }

  function skipFade() {
    if (cfg.hooks.onSkipFade) {
      return { done: true, snapshot: cfg.hooks.onSkipFade() };
    }
    if (host.wait === 'fade') host.progressFade();
    else host.progressScreenAlpha();
    return { done: true, snapshot: host.snapshot() };
  }

  function skipYieldTo() {
    const action = host.yieldTo;
    host.yieldTo = null;
    host.wait = null;
    host.fireYieldAction(action);
    if (host.wait === null && host.funcQueue.length === 0) {
      host.skipping = false;
      return { done: true, snapshot: host.snapshot() };
    }
    return { done: false };
  }

  function skipTerminal() {
    host.skipping = false;
    if (cfg.hooks.onSkipEnded) cfg.hooks.onSkipEnded();
    return { done: true, snapshot: host.snapshot() };
  }

  const skip = {
    dialogue: skipDialogue,
    delay() { host.delayTicks = 0; host.wait = null; host.pump(); return { done: false }; },
    animation: skipAnimation,
    camera() { host.finishCameraInstant(); host.wait = null; host.pump(); return { done: false }; },
    mapEffect: skipMapEffect,
    focus() { host.finishFocusInstant(); host.wait = null; host.pump(); return { done: false }; },
    shake: skipShake,
    cursor() { host.finishCursorInstant(); host.wait = null; host.pump(); return { done: false }; },
    title() {
      host.game.titleCounter = null;
      host.effects.push({ type: 'titleDone', mapId: host.mapId, via: 'skip' });
      host.wait = null;
      host.pump();
      return { done: false };
    },
    image() { host.wait = null; host.pump(); return { done: false }; },
    yield() { host.wait = null; host.pump(); return { done: false }; },
    effect() { host.wait = null; host.pump(); return { done: false }; },
    fade: skipFade,
    fade44: skipFade,
    yieldTo: skipYieldTo,
    popup() { return { done: true, snapshot: host.snapshot() }; },
    select() { return { done: true, snapshot: host.snapshot() }; },
    loader() {
      if (cfg.hooks.onSkipLoader) return { done: true, snapshot: cfg.hooks.onSkipLoader() };
      host.halt({ message: `Game: unsupported loader owner for pack ${host.gamePack?.id}` });
      return { done: true, snapshot: host.snapshot() };
    },
    minigame: skipTerminal,
    gameover: skipTerminal,
    credits: skipTerminal,
  };

  return { normal, skip, skipNull };
}

/** @param {VmHost} host */
function lifecycleThrowIfBlocked(host) {
  if (host.error !== null) {
    throw new GameHaltError({ ...host.error });
  }
}

/** @param {VmHost} host @param {VmHaltOptions} [opts] @returns {never} */
function lifecycleHalt(host, { message, mapId = host.mapId, chunkId = null, offset = null, opcode = null, cause } = {}) {
  if (host.error === null) {
    host.error = { message, mapId, chunkId, offset, opcode };
  }
  host.wait = 'blocked';
  throw new GameHaltError({ message, mapId, chunkId, offset, opcode, cause });
}

/** @param {VmHost} host @returns {boolean} */
function lifecycleIsBusy(host) {
  return host.error !== null || host.wait !== null || host.funcQueue.length > 0;
}

/** @param {VmHost} host */
function lifecycleGetProfile(host) {
  return host.profile;
}

/** @param {VmHost} host @param {VmConfig} cfg */
function lifecycleExportProfile(host, cfg) {
  return cfg.profile.exportProfile(host.profile);
}

/** @param {VmHost} host @param {VmConfig} cfg */
function lifecycleCanStartNewCycle(host, cfg) {
  return cfg.profile.canStartNewCycle(host.profile);
}

/** @param {VmHost} host @param {VmConfig} cfg @param {number} id @returns {boolean} */
function lifecycleHasEnding(host, cfg, id) {
  return cfg.profile.getSwitchEnd(host.profile, id) === 1;
}

/** @param {VmHost} host @param {VmConfig} cfg */
function lifecycleResetTransient(host, cfg) {
  resetCoreTransientFields(host);
  if (cfg.hooks.onResetTransient) cfg.hooks.onResetTransient();
}

/** @param {VmHost} host @param {VmConfig} cfg @param {number} mapId */
function lifecycleLoadMap(host, cfg, mapId) {
  host.throwIfBlocked();
  if (!Number.isInteger(mapId)) throw new TypeError(`loadMap: mapId must be an integer, got ${mapId}`);
  if (host.wait !== null || host.funcQueue.length > 0 || cfg.hooks.isLoadMapBusy?.()) {
    throw new Error(`loadMap: event busy (wait=${host.wait})`);
  }
  host.enterMap(mapId);
  return host.snapshot();
}

/** @param {VmHost} host @param {VmConfig} cfg @param {{route?: number, clearCount?: number}} [opts] */
function lifecycleStartNewGame(host, cfg, { route, clearCount } = {}) {
  let next = clearCount ?? host.initialClearCount;
  if (route !== undefined) {
    if (route !== 0 && route !== 1) {
      throw new RangeError(`startNewGame: route must be 0 or 1, got ${route}`);
    }
    next = route;
  }
  host.effects = [];
  host.game = cfg.state.createGameState({ clearCount: next });
  if (cfg.hooks.onNewGameState) cfg.hooks.onNewGameState(next);
  host.resetTransient();
  host.effects.push({ type: 'newGame', mapId: null, route: next });
  host.enterMap(cfg.newGameMapId);
  return host.snapshot();
}

/** @param {VmHost} host @param {VmConfig} cfg @param {any} [kind] */
function lifecycleReturnToMenu(host, cfg, kind = null) {
  host.throwIfBlocked();
  if (cfg.hooks.isReturnToMenuBlocked?.()) {
    throw new Error('returnToMenu: pending loader in flight');
  }
  host.funcQueue = host.funcQueue.filter((entry) => entry.pc < entry.instructions.length);
  if (host.funcQueue.length > 0 || BASE_EVENT_WAITS.has(/** @type {string} */ (host.wait))) {
    throw new Error(`returnToMenu: event busy (wait=${host.wait}, queued=${host.funcQueue.length})`);
  }
  if (host.wait !== null && host.wait !== 'gameover' && host.wait !== 'credits') {
    throw new Error(`returnToMenu: cannot leave wait ${host.wait}`);
  }
  host.endEventToIdle();
  host.pendingRequest = null;
  if (cfg.hooks.onReturnToMenuCleanup) cfg.hooks.onReturnToMenuCleanup();
  host.mapId = null;
  host.effects.push({ type: 'menu', mapId: null, gameOverId: kind });
  return host.snapshot();
}

/** @param {VmHost} host @param {VmConfig} cfg @param {number} mapId */
function lifecycleEnterMap(host, cfg, mapId) {
  const map = host.mapsById.get(mapId);
  if (map === undefined) {
    host.halt({ message: `Game: unknown map ${mapId}`, mapId, chunkId: null });
  }
  const hadMap = host.mapId !== null;
  host.mapId = mapId;
  resetMapEntryTransientFields(host, cfg);
  host.game.doors = buildInitialDoors(map);
  host.game.zones = [];
  host.game.objPos = Object.create(null);
  host.game.objShow = Object.create(null);
  host.game.spriteMotions = Object.create(null);
  if (!cfg.hooks.shouldRestoreNpcSwitches || cfg.hooks.shouldRestoreNpcSwitches(mapId)) {
    const ownNpc = host.game.npcSwitches[String(mapId)] ?? {};
    for (const [index, motion] of Object.entries(ownNpc)) {
      host.game.spriteMotions[index] = motion;
    }
  }
  host.game.bgImageId = null;
  host.game.mapInverted = false;
  host.game.bgInvertCount = 0;
  if (cfg.state.minimapAddress && cfg.state.setSwitchMiniMap) {
    const visit = cfg.state.minimapAddress(mapId);
    if (visit !== null) cfg.state.setSwitchMiniMap(host.game, visit.bit, true);
  }
  host.game.focus = null;
  host.game.focusMove = null;
  if (hadMap) host.game.cursorType = 0;
  host.skipping = false;
  host.mapFx = null;
  host.cursorGlide = null;
  if (cfg.hooks.onEnterMapBeforeCamera) cfg.hooks.onEnterMapBeforeCamera(map, mapId, hadMap);
  host.initCamera(map, mapId);
  if (cfg.hooks.onEnterMapAfterCamera) cfg.hooks.onEnterMapAfterCamera(map, mapId, hadMap);
  host.moveCenter(true);
  host.game.cursorVisible = true;
  host.effects.push({ type: 'mapEnter', mapId, imageId: map.imageId });
  const chunk = map?.conditions?.chunks?.find((item) => item.id === cfg.entryChunk);
  if (chunk === undefined) {
    host.halt({
      message: `Game: missing condition chunk ${cfg.entryChunk} for map ${mapId}`,
      mapId,
      chunkId: cfg.entryChunk,
    });
  }
  host.evaluateAndQueue(map, chunk, cfg.entryChunk);
  host.pump(true);
}

/** @param {VmHost} host @param {VmConfig} cfg @param {VmMap} map @param {number} mapId */
function lifecycleInitCamera(host, cfg, map, mapId) {
  const dims = host.imageDims.get(map.imageId);
  if (dims === undefined) {
    host.halt({ message: `Game: unknown image dimensions for map ${mapId} image ${map.imageId}`, mapId, chunkId: null });
  }
  host.viewport = computeCoreViewport(dims.w, dims.h, cfg.viewportRect);
  host.camera = computeTargetScroll(dims.w >> 1, dims.h >> 1, host.viewport);
  host.cameraTarget = null;
  host.cameraKind = null;
  host.cameraEffOn = false;
  host.cameraPhase = null;
  if (cfg.hooks.onInitCamera) cfg.hooks.onInitCamera(map, mapId);
}

/** @param {VmHost} host @param {VmConfig} cfg @param {boolean} [idleDrain] */
function lifecycleEndEventToIdle(host, cfg, idleDrain = false) {
  host.nativeWaitAck = null;
  host.game.cursorVisible = true;
  host.funcQueue = [];
  host.wait = null;
  host.yieldTo = null;
  host.delayTicks = 0;
  host.dialogue = null;
  host.cameraTarget = null;
  host.cameraKind = null;
  host.cameraPhase = null;
  host.popup = null;
  host.select = null;
  host.skipping = false;
  host.mapFx = null;
  host.cursorGlide = null;
  if (cfg.hooks.onEndEventToIdle) cfg.hooks.onEndEventToIdle(idleDrain);
}

/** @param {VmHost} host @param {VmConfig} cfg */
function createLifecycleApi(host, cfg) {
  function throwIfBlocked() { return lifecycleThrowIfBlocked(host); }
  /** @param {VmHaltOptions} [opts] @returns {never} */
  function halt({ message, mapId = host.mapId, chunkId = null, offset = null, opcode = null, cause } = {}) {
    return lifecycleHalt(host, { message, mapId, chunkId, offset, opcode, cause });
  }
  function isBusy() { return lifecycleIsBusy(host); }
  function getProfile() { return lifecycleGetProfile(host); }
  function exportProfile() { return lifecycleExportProfile(host, cfg); }
  function canStartNewCycle() { return lifecycleCanStartNewCycle(host, cfg); }
  /** @param {number} id @returns {boolean} */
  function hasEnding(id) { return lifecycleHasEnding(host, cfg, id); }
  function resetTransient() { return lifecycleResetTransient(host, cfg); }
  /** @param {number} mapId */
  function loadMap(mapId) { return lifecycleLoadMap(host, cfg, mapId); }
  /** @param {{route?: number, clearCount?: number}} [opts] */
  function startNewGame({ route, clearCount } = {}) { return lifecycleStartNewGame(host, cfg, { route, clearCount }); }
  /** @param {any} [kind] */
  function returnToMenu(kind = null) { return lifecycleReturnToMenu(host, cfg, kind); }
  /** @param {number} mapId */
  function enterMap(mapId) { return lifecycleEnterMap(host, cfg, mapId); }
  /** @param {VmMap} map @param {number} mapId */
  function initCamera(map, mapId) { return lifecycleInitCamera(host, cfg, map, mapId); }
  /** @param {boolean} [idleDrain] */
  function endEventToIdle(idleDrain = false) { return lifecycleEndEventToIdle(host, cfg, idleDrain); }

  return {
    throwIfBlocked, halt, isBusy,
    getProfile, exportProfile, canStartNewCycle, hasEnding,
    resetTransient, loadMap, startNewGame, returnToMenu,
    enterMap, initCamera, endEventToIdle,
  };
}

/** @param {VmHost} host @param {VmConfig} cfg @param {any} waitHandlers */
function createTickApi(host, cfg, waitHandlers) {
  function tick() {
    host.throwIfBlocked();
    if (cfg.hooks.onTickBeforeWait) {
      const early = cfg.hooks.onTickBeforeWait();
      if (early?.handled) return early.snapshot;
    }
    if (host.releaseFinishedSprite()) return host.snapshot();
    if (host.skipping) return host.tickSkipping();
    return host.tickNormal();
  }

  function tickNormal() {
    if (host.wait === null) {
      host.pump(false, host.funcQueue.length === 0 && !host.skipping);
      return host.snapshot();
    }
    if (cfg.hooks.onTickNormalWait && cfg.hooks.onTickNormalWait(host.wait)) {
      return host.snapshot();
    }
    const handler = waitHandlers.normal[host.wait];
    if (handler) {
      handler();
      return host.snapshot();
    }
    host.halt({ message: `Game: unknown wait kind ${host.wait} at map ${host.mapId}` });
    return host.snapshot();
  }

  function tickSkipping() {
    if (cfg.hooks.onTickSkippingEnter) {
      const early = cfg.hooks.onTickSkippingEnter();
      if (early?.handled) return early.snapshot;
    }
    let guard = 0;
    for (;;) {
      if (guard++ > cfg.maxAutoSteps) {
        host.halt({ message: `Game: skip budget ${cfg.maxAutoSteps} exceeded at map ${host.mapId}` });
      }
      if (cfg.hooks.shouldYieldOnSkipLoop?.(guard)) return host.snapshot();
      if (!host.skipping) {
        if (cfg.hooks.shouldStopSkipWhenCleared?.(guard)) return host.snapshot();
        return host.tickNormal();
      }
      const step = host.wait === null
        ? waitHandlers.skipNull()
        : (waitHandlers.skip[host.wait] ? waitHandlers.skip[host.wait]() : null);
      if (step === null) {
        host.halt({ message: `Game: unknown wait kind ${host.wait} at map ${host.mapId}` });
      }
      if (step.done) return step.snapshot;
    }
  }

  /** @param {boolean} flag */
  function setSkipEvent(flag) {
    host.throwIfBlocked();
    if (cfg.hooks.onSetSkipEvent) {
      const early = cfg.hooks.onSetSkipEvent(flag);
      if (early?.handled) return early.snapshot;
    }
    host.skipping = flag === true;
    return host.snapshot();
  }

  function isSkipping() { return host.skipping === true; }

  function cutDelay() {
    host.throwIfBlocked();
    if (host.skipping) return host.snapshot();
    if (host.wait === 'delay') host.delayTicks = 0;
    return host.snapshot();
  }

  function didRender() {
    host.throwIfBlocked();
    if (cfg.hooks.onDidRender) {
      const early = cfg.hooks.onDidRender();
      if (early?.handled) return early.snapshot;
    }
    const sprite = host.effectSprite;
    if (sprite !== null && sprite.mode !== -1) {
      if (!Number.isInteger(sprite.frameCount) || sprite.frameCount <= 0) {
        host.halt({ message: `Game: effect sprite ${sprite.id} seq ${sprite.seq} has no frames`, opcode: null });
      }
      if (!(sprite.mode === 0 && sprite.counter >= sprite.frameCount)) {
        sprite.counter += 1;
        sprite.frame = sprite.counter % sprite.frameCount;
      }
    }
    if (host.game.titleCounter !== null) {
      host.game.titleCounter -= 1;
    }
    return host.snapshot();
  }

  function releaseFinishedSprite() {
    const sprite = host.effectSprite;
    if (sprite === null || sprite.mode !== 0) return false;
    if (sprite.counter < sprite.frameCount) return false;
    host.effectSprite = null;
    host.effects.push({ type: 'releaseSprite', mapId: host.mapId, spriteId: sprite.id, seq: sprite.seq });
    if (host.wait === 'animation') {
      host.wait = null;
      host.pump();
      return true;
    }
    return false;
  }

  return {
    tick, tickNormal, tickSkipping, setSkipEvent, isSkipping,
    cutDelay, didRender, releaseFinishedSprite,
  };
}

/** @param {VmHost} host */
function interactionAdvanceDialogue(host) {
  host.throwIfBlocked();
  if (host.skipping) return host.snapshot();
  if (host.wait !== 'dialogue') {
    throw new Error(`advanceDialogue: not waiting for dialogue (wait=${host.wait})`);
  }
  if (host.select !== null) {
    throw new Error('advanceDialogue: select popup owns its body text; call respondSelect');
  }
  host.nativeWaitAck = null;
  host.dialogue = null;
  host.wait = null;
  host.pump();
  return host.snapshot();
}

/** @param {VmHost} host */
function interactionDismissPopup(host) {
  host.throwIfBlocked();
  if (host.skipping) return host.snapshot();
  if (host.wait !== 'popup') {
    throw new Error(`dismissPopup: not waiting for popup (wait=${host.wait})`);
  }
  host.nativeWaitAck = null;
  host.popup = null;
  host.wait = null;
  host.pump();
  return host.snapshot();
}

/** @param {VmHost} host @param {VmConfig} cfg @param {number} index @param {unknown} [expectedId] */
function interactionBeginSelectConfirm(host, cfg, index, expectedId = undefined) {
  host.throwIfBlocked();
  if (host.skipping) return host.snapshot();
  if (host.wait !== 'select' || host.select === null) {
    throw new Error(`beginSelectConfirm: not waiting for selection (wait=${host.wait})`);
  }
  if (expectedId !== undefined && expectedId !== null && expectedId !== host.select.id) {
    throw new Error(`beginSelectConfirm: stale choice id ${String(expectedId)} (live ${String(host.select.id)})`);
  }
  if (host.select.confirmed === true) {
    throw new Error('beginSelectConfirm: choice already confirmed');
  }
  if (!Number.isInteger(index) || index < 0 || index >= host.select.options.length) {
    throw new RangeError(`beginSelectConfirm: index ${index} out of range for ${host.select.options.length} options`);
  }
  const option = host.select.options[index];
  cfg.state.setSwitchQuest(host.game, option.questId, 1);
  host.effects.push({
    type: 'selectResult', mapId: host.mapId, index,
    questId: option.questId, selectId: host.select.id, gen: host.select.gen ?? null,
  });
  host.select.selected = index;
  host.select.confirmed = true;
  host.select.confirmedIndex = index;
  host.select.questId = option.questId;
  return host.snapshot();
}

/** @param {VmHost} host @param {VmConfig} cfg @param {string} expectedId */
function interactionFinishSelectResume(host, cfg, expectedId) {
  host.throwIfBlocked();
  if (host.wait !== 'select' || host.select === null) {
    throw new Error(`finishSelectResume: not waiting for selection (wait=${host.wait})`);
  }
  if (typeof expectedId !== 'string' || expectedId.length === 0) {
    throw new TypeError('finishSelectResume: select id required');
  }
  if (expectedId !== host.select.id) {
    throw new Error(`finishSelectResume: stale choice id ${String(expectedId)} (live ${String(host.select.id)})`);
  }
  if (host.select.confirmed !== true) {
    throw new Error('finishSelectResume: choice not confirmed');
  }
  const finished = { index: host.select.confirmedIndex, questId: host.select.questId, selectId: host.select.id };
  host.select = null;
  if (!cfg.hooks.shouldKeepDialogueOnSelectResume?.()) {
    host.dialogue = null;
  }
  host.wait = null;
  host.effects.push({ type: 'selectResume', mapId: host.mapId, ...finished });
  if (!cfg.hooks.shouldDeferPumpOnSelectResume?.()) {
    host.pump();
  }
  return host.snapshot();
}

/** @param {VmHost} host @param {VmConfig} cfg @param {number} index */
function interactionRespondSelect(host, cfg, index) {
  host.throwIfBlocked();
  if (host.wait !== 'select' || host.select === null) {
    throw new Error(`respondSelect: not waiting for selection (wait=${host.wait})`);
  }
  if (host.select.confirmed === true) {
    throw new Error('respondSelect: choice already confirmed; finishSelectResume releases after the native paint countdown');
  }
  if (!Number.isInteger(index) || index < 0 || index >= host.select.options.length) {
    throw new RangeError(`respondSelect: index ${index} out of range for ${host.select.options.length} options`);
  }
  const liveId = host.select.id;
  host.beginSelectConfirm(index, liveId);
  const snap = host.finishSelectResume(liveId);
  if (cfg.hooks.onRespondSelectPostFinish) {
    const next = cfg.hooks.onRespondSelectPostFinish(snap);
    if (next !== undefined) return next;
  }
  return snap;
}

/** @param {VmHost} host @param {VmConfig} cfg @param {number} slot */
function interactionSelectUseSlot(host, cfg, slot) {
  host.throwIfBlocked();
  cfg.state.setUseItemSlot(host.game, slot);
  host.effects.push({ type: 'useItem', mapId: host.mapId, slot, itemType: host.game.useData[0] });
  return host.snapshot();
}

/** @param {VmHost} host @param {VmConfig} cfg @param {number} index */
function interactionSetUseCursorIndex(host, cfg, index) {
  host.throwIfBlocked();
  if (!Number.isInteger(index) || index < -1) {
    throw new RangeError('setUseCursorIndex: invalid item index');
  }
  host.game.useCursorIdx = index;
  if (index !== -1) host.game.cursorType = 1;
  else if (host.game.cursorType === 1) host.game.cursorType = 0;
  if (cfg.hooks.onSetUseCursorIndex) cfg.hooks.onSetUseCursorIndex(index);
  return host.snapshot();
}

/** @param {VmHost} host @param {VmConfig} cfg */
function interactionClearUseData(host, cfg) {
  if (cfg.hooks.onBeforeClearUseData) cfg.hooks.onBeforeClearUseData();
  cfg.state.initUseData(host.game);
  return host.snapshot();
}

/** @param {VmHost} host @param {VmConfig} cfg @param {number} charId */
function interactionSelectUseChar(host, cfg, charId) {
  host.throwIfBlocked();
  cfg.state.setUseChar(host.game, charId);
  host.effects.push({ type: 'useChar', mapId: host.mapId, charId });
  return host.snapshot();
}

/** @param {VmHost} host */
function interactionNotifyStatusChanged(host) {
  host.game.statusChanged = true;
}

/** @param {VmHost} host */
function interactionDrainEffects(host) {
  const pending = host.effects;
  host.effects = [];
  return pending;
}

/** @param {VmHost} host @param {VmConfig} cfg */
function createInteractionApi(host, cfg) {
  function advanceDialogue() { return interactionAdvanceDialogue(host); }
  function dismissPopup() { return interactionDismissPopup(host); }
  /** @param {number} index @param {unknown} [expectedId] */
  function beginSelectConfirm(index, expectedId = undefined) { return interactionBeginSelectConfirm(host, cfg, index, expectedId); }
  /** @param {string} expectedId */
  function finishSelectResume(expectedId) { return interactionFinishSelectResume(host, cfg, expectedId); }
  /** @param {number} index */
  function respondSelect(index) { return interactionRespondSelect(host, cfg, index); }
  /** @param {number} slot */
  function selectUseSlot(slot) { return interactionSelectUseSlot(host, cfg, slot); }
  /** @param {number} index */
  function setUseCursorIndex(index) { return interactionSetUseCursorIndex(host, cfg, index); }
  function clearUseData() { return interactionClearUseData(host, cfg); }
  /** @param {number} charId */
  function selectUseChar(charId) { return interactionSelectUseChar(host, cfg, charId); }
  function notifyStatusChanged() { return interactionNotifyStatusChanged(host); }
  function drainEffects() { return interactionDrainEffects(host); }

  return {
    advanceDialogue, dismissPopup, beginSelectConfirm, finishSelectResume, respondSelect,
    selectUseSlot, setUseCursorIndex, clearUseData, selectUseChar,
    notifyStatusChanged, drainEffects,
  };
}

/** @param {VmHost} host @param {number} triggerType @param {number} eventId @returns {boolean} */
function queueDispatchEvent(host, triggerType, eventId) {
  host.throwIfBlocked();
  if (!Number.isInteger(triggerType) || triggerType < 0 || triggerType > 255) {
    throw new RangeError(`dispatchEvent: triggerType must be a u8, got ${triggerType}`);
  }
  if (!Number.isInteger(eventId)) {
    throw new TypeError(`dispatchEvent: eventId must be an integer, got ${eventId}`);
  }
  if (eventId < 0) return false;
  host.game.triggerType = triggerType;
  if (host.wait !== null || host.funcQueue.length > 0) return false;
  const map = host.mapsById.get(/** @type {number} */ (host.mapId));
  if (map === undefined) return false;
  const chunk = map?.conditions?.chunks?.find((item) => item.id === eventId);
  if (chunk === undefined) return false;
  const queued = host.evaluateAndQueue(map, chunk, eventId);
  if (queued.length === 0) return false;
  host.pump(true);
  return true;
}

/** @param {VmHost} host @param {VmConfig} cfg @param {number} eventId @returns {boolean} */
function queueInspect(host, cfg, eventId) {
  return host.dispatchEvent(cfg.inspectTrigger, eventId);
}

/** @param {VmHost} host @param {VmConfig} cfg @param {number} edge @returns {boolean} */
function queueMoveEdge(host, cfg, edge) {
  host.throwIfBlocked();
  const mapped = cfg.state.edgeEventFor(host.game, edge);
  if (mapped < 0) {
    host.effects.push({ type: 'edgeBlocked', mapId: host.mapId, edge });
    return false;
  }
  return host.dispatchEvent(cfg.entryTrigger, mapped);
}

/** @param {VmHost} host @param {any[]} nodes @param {any[]} queue @param {number} chunkId @returns {string} */
function queueEvalList(host, nodes, queue, chunkId) {
  for (const node of nodes) {
    if (node.kind === 'func') {
      queue.push({ id: node.id, offset: node.offset });
    } else if (node.kind === 'cond') {
      if (!host.evaluateCondition(node, chunkId)) return 'stopped';
    } else if (node.kind === 'branch') {
      for (const branch of node.branches) {
        const before = queue.length;
        host.evalList(branch, queue, chunkId);
        if (queue.length > before) break;
      }
    } else {
      host.halt({ message: `Game: unknown condition node kind ${node && node.kind}`, chunkId, offset: node?.offset ?? null });
    }
  }
  return 'eof';
}

/** @param {VmHost} host @param {VmMap} map @param {{id: number, hex: string}} chunk @param {number} chunkId */
function queueEvaluateAndQueue(host, map, chunk, chunkId) {
  let nodes;
  try {
    const bytes = hexToBytes(chunk.hex);
    nodes = host.loadConditionChunk(map, bytes, chunkId);
  } catch (error) {
    host.halt({
      message: `Game: condition decode failed for map ${map.id} chunk ${chunkId}: ${(/** @type {{message?: unknown}} */ (error)).message}`,
      mapId: map.id,
      chunkId,
      offset: (/** @type {{byteOffset?: number | null}} */ (error))?.byteOffset ?? null,
      opcode: (/** @type {{opcode?: unknown}} */ (error))?.opcode ?? null,
      cause: error,
    });
  }
  /** @type {Array<{id: any, offset: any}>} */ const refs = [];
  host.evalList(nodes, refs, chunkId);
  const appended = [];
  for (const ref of refs) {
    appended.push({ id: ref.id, pc: 0, instructions: host.decodeFunction(map, ref.id) });
  }
  host.funcQueue.push(...appended);
  return appended;
}

/** @param {VmHost} host @param {number} eventId @returns {boolean} */
function queueEventWouldFire(host, eventId) {
  const map = host.mapsById.get(/** @type {number} */ (host.mapId));
  const chunk = map?.conditions?.chunks?.find((item) => item.id === eventId);
  if (chunk === undefined) return false;
  let nodes;
  try {
    nodes = host.loadConditionChunk(map, hexToBytes(chunk.hex), eventId);
  } catch {
    /* expected: pure probe treats undecodable condition chunks as non-firing */
    return false;
  }
  /** @type {Array<{id: any, offset: any}>} */ const refs = [];
  host.evalList(nodes, refs, eventId);
  return refs.length > 0;
}

/** @param {VmHost} host @param {number} index */
function queueDoorSlot(host, index) {
  for (let i = 0; i < index; i += 1) {
    if (host.game.doors[i] === undefined || host.game.doors[i] === null) {
      host.game.doors[i] = makeInertDoor();
    }
  }
  let door = host.game.doors[index];
  if (door === undefined || door === null) {
    door = makeInertDoor();
    host.game.doors[index] = door;
    host.effects.push({ type: 'doorUnconfigured', mapId: host.mapId, index });
  }
  return door;
}

/** @param {VmHost} host @param {VmConfig} cfg @param {boolean} [startEvent] @param {boolean} [idleDrain] */
function queuePump(host, cfg, startEvent = false, idleDrain = false) {
  if (cfg.hooks.onPumpStart && host.funcQueue.length > 0) cfg.hooks.onPumpStart();
  let steps = 0;
  while (host.wait === null && host.funcQueue.length > 0) {
    const current = host.funcQueue[0];
    if (current.pc >= current.instructions.length) {
      host.funcQueue.shift();
      continue;
    }
    if (steps >= cfg.maxAutoSteps) {
      host.halt({
        message: `Game: instruction budget ${cfg.maxAutoSteps} exceeded at map ${host.mapId} chunk ${current.id} pc ${current.pc}`,
      });
    }
    steps += 1;
    const ins = current.instructions[current.pc];
    host.execute(current, ins);
    if (cfg.hooks.onAfterExecute) cfg.hooks.onAfterExecute(current, ins);
  }
  if (host.wait === null && host.funcQueue.length === 0) {
    host.postDrain(idleDrain);
  }
  if (startEvent && host.wait !== null) host.game.cursorVisible = false;
}

/** @param {VmHost} host @param {VmConfig} cfg @param {boolean} [idleDrain] */
function queuePostDrain(host, cfg, idleDrain = false) {
  if (host.game.statusChanged) {
    idleDrain = false;
    host.game.statusChanged = false;
    const map = host.mapsById.get(/** @type {number} */ (host.mapId));
    const chunk = map?.conditions?.chunks?.find((item) => item.id === 1);
    if (chunk !== undefined) {
      host.effects.push({ type: 'statusRecheck', mapId: host.mapId, triggerType: host.game.triggerType });
      const queued = host.evaluateAndQueue(map, chunk, 1);
      if (queued.length > 0) {
        host.pump();
        return;
      }
    }
  }
  if (cfg.hooks.onPostDrainBeforeMapLoad?.(idleDrain)) return;
  if (host.pendingMapId !== null) {
    const target = host.pendingMapId;
    host.pendingMapId = null;
    host.endEventToIdle();
    host.effects.push({ type: 'mapLoad', mapId: host.mapId, targetMapId: target });
    if (cfg.hooks.onPostDrainMapLoad?.(target)) return;
    host.enterMap(target);
    return;
  }
  host.endEventToIdle(idleDrain);
  if (cfg.hooks.onPostDrainAfterIdle) cfg.hooks.onPostDrainAfterIdle();
}

/** @param {VmHost} host @param {VmConfig} cfg @param {boolean} [force] @returns {boolean} */
function queueMoveCenter(host, cfg, force = false) {
  if (host.viewport === null) return false;
  const rx = host.camera.x;
  const ry = host.camera.y;
  const w = host.viewport.displayed.w;
  const h = host.viewport.displayed.h;
  const { x, y } = host.game.cursor;
  const loX = rx === 0 ? 0 : 40;
  const loY = ry === 0 ? 0 : 20;
  const hiX = w - (rx === host.viewport.maxscroll.x ? 0 : 40);
  const hiY = h - (ry === host.viewport.maxscroll.y ? 0 : 20);
  if (!force && x >= rx + loX && x <= rx + hiX && y >= ry + loY && y <= ry + hiY) return false;
  host.game.cursor = cfg.hooks.onMoveCenterCoords
    ? cfg.hooks.onMoveCenterCoords(rx, ry, w, h)
    : { x: rx + cfg.viewportRect.x + (w >> 1), y: ry + cfg.viewportRect.y + (h >> 1) };
  if (cfg.hooks.onAfterMoveCenter) cfg.hooks.onAfterMoveCenter();
  return true;
}

/** @param {VmHost} host @param {VmConfig} cfg @param {number} textId @param {any} diag */
function queueMapString(host, cfg, textId, diag) {
  if (cfg.hooks.onResolveMapString) {
    const resolved = cfg.hooks.onResolveMapString(textId, diag);
    if (resolved !== undefined) return resolved;
  }
  const map = host.mapsById.get(/** @type {number} */ (host.mapId));
  const entry = map?.strings?.entries?.find((item) => item.id === textId);
  if (entry === undefined) {
    host.halt({ message: `Game: unknown string ${textId} at map ${host.mapId} chunk ${diag.chunkId} offset ${diag.offset}`, ...diag });
  }
  return entry.text;
}

/** @param {VmHost} host @param {VmConfig} cfg */
function createQueueApi(host, cfg) {
  /** @param {number} triggerType @param {number} eventId @returns {boolean} */
  function dispatchEvent(triggerType, eventId) { return queueDispatchEvent(host, triggerType, eventId); }
  /** @param {number} eventId @returns {boolean} */
  function inspect(eventId) { return queueInspect(host, cfg, eventId); }
  /** @param {number} edge @returns {boolean} */
  function moveEdge(edge) { return queueMoveEdge(host, cfg, edge); }
  /** @param {any[]} nodes @param {any[]} queue @param {number} chunkId @returns {string} */
  function evalList(nodes, queue, chunkId) { return queueEvalList(host, nodes, queue, chunkId); }
  /** @param {VmMap} map @param {{id: number, hex: string}} chunk @param {number} chunkId */
  function evaluateAndQueue(map, chunk, chunkId) { return queueEvaluateAndQueue(host, map, chunk, chunkId); }
  /** @param {number} eventId @returns {boolean} */
  function eventWouldFire(eventId) { return queueEventWouldFire(host, eventId); }
  /** @param {number} index */
  function doorSlot(index) { return queueDoorSlot(host, index); }
  /** @param {boolean} [startEvent] @param {boolean} [idleDrain] */
  function pump(startEvent = false, idleDrain = false) { return queuePump(host, cfg, startEvent, idleDrain); }
  /** @param {boolean} [idleDrain] */
  function postDrain(idleDrain = false) { return queuePostDrain(host, cfg, idleDrain); }
  /** @param {boolean} [force] @returns {boolean} */
  function moveCenter(force = false) { return queueMoveCenter(host, cfg, force); }
  /** @param {number} textId @param {any} diag */
  function mapString(textId, diag) { return queueMapString(host, cfg, textId, diag); }

  return {
    dispatchEvent, inspect, moveEdge, evalList, evaluateAndQueue,
    eventWouldFire, doorSlot, pump, postDrain, moveCenter, mapString,
  };
}

/** @param {VmHost} host @param {VmConfig} cfg */
function createPersistenceApi(host, cfg) {
  function snapshot() { return buildCoreSnapshot(host, cfg); }
  function serialize() { return buildCoreSerialize(host, cfg); }

  function validateRunBanks() {
    const { label, state } = cfg;
    for (const key of ['eventBytes', 'underBytes', 'charBytes', 'questBytes', 'keywordBytes', 'minimapBytes']) {
      validateByteBank((/** @type {Record<string, any>} */ (host.game))[key], key, label);
    }
    if (!Array.isArray(host.game.itemSlots) || host.game.itemSlots.length > state.inventoryMaxSlots) {
      throw new RangeError(`${label}.deserialize: inventory must hold at most ${state.inventoryMaxSlots} slots`);
    }
    for (const type of host.game.itemSlots) {
      if (!Number.isInteger(type) || type < 0 || type > 99) {
        throw new RangeError(`${label}.deserialize: inventory item ${type} outside 0..99`);
      }
    }
    if (!Array.isArray(host.game.useData) || host.game.useData.length !== 3) {
      throw new TypeError(`${label}.deserialize: useData must be a 3-tuple`);
    }
    if (!Number.isInteger(host.game.bgInvertCount) || host.game.bgInvertCount < 0) {
      throw new RangeError(`${label}.deserialize: bgInvertCount must be an integer >= 0`);
    }
    if (typeof host.game.mapInverted !== 'boolean'
      || host.game.mapInverted !== (host.game.bgInvertCount > 0)) {
      throw new RangeError(`${label}.deserialize: mapInverted must equal (bgInvertCount > 0)`);
    }
  }

  /** @param {any} data @param {Iterable<string> | null} [extraValidWaits] */
  function validateWaitPayload(data, extraValidWaits = null) {
    const valid = extraValidWaits
      ? new Set([...BASE_VALID_WAITS, ...extraValidWaits])
      : BASE_VALID_WAITS;
    if (!valid.has(data.wait)) {
      throw new RangeError(`${cfg.label}.deserialize: unsupported wait ${data?.wait}`);
    }
    /** @type {(cond: unknown, message: string) => void} */ const need = (cond, message) => {
      if (!cond) throw new RangeError(`${cfg.label}.deserialize: ${message}`);
    };
    if (cfg.hooks.onValidateWaitPayload) cfg.hooks.onValidateWaitPayload(data, need);
    validateWaitPayloadField(data.wait, data, need);
  }

  /** @param {{timerRemainingMs?: number | null}} [opts] */
  function exportCheckpoint({ timerRemainingMs = null } = {}) {
    host.throwIfBlocked();
    if (host.wait !== null || host.funcQueue.length > 0) {
      throw new Error(`exportCheckpoint: room not idle (wait=${host.wait}, queued=${host.funcQueue.length})`);
    }
    if (host.pendingRequest !== null || host.pendingMapId !== null || cfg.hooks.isExportCheckpointBlocked?.()) {
      throw new Error('exportCheckpoint: pending handoff or transition in flight');
    }
    if (timerRemainingMs !== null && (!Number.isFinite(timerRemainingMs) || timerRemainingMs < 0)) {
      throw new RangeError(`exportCheckpoint: timerRemainingMs must be null or finite >= 0, got ${timerRemainingMs}`);
    }
    const extra = cfg.hooks.onExportCheckpointExtra ? cfg.hooks.onExportCheckpointExtra() : null;
    const g = host.game;
    return {
      version: cfg.checkpointVersion,
      kind: 'room-checkpoint',
      route: g.clearCount,
      mapId: host.mapId,
      eventBytes: [...g.eventBytes],
      underBytes: [...g.underBytes],
      charBytes: [...g.charBytes],
      questBytes: [...g.questBytes],
      keywordBytes: [...g.keywordBytes],
      minimapBytes: [...g.minimapBytes],
      npcSwitches: cloneNestedRecord(g.npcSwitches),
      inventory: [...g.itemSlots],
      ...(extra ?? {}),
      timer: { ...g.timer },
      timerRemainingMs,
      statusChanged: g.statusChanged,
    };
  }

  return { snapshot, serialize, validateRunBanks, validateWaitPayload, exportCheckpoint };
}

/**
 * Create a pack-neutral EventMgr VM core bound to `host` via direct composition.
 *
 * Every overridable step (`execute`, `evaluateCondition`, `enterMap`, `pump`,
 * `postDrain`, `endEventToIdle`, `tickNormal`, `tickSkipping`, `snapshot`,
 * `initCamera`, `moveCenter`, `releaseFinishedSprite`, `halt`, ...) dispatches
 * through `host` so packs can customize cleanly without class inheritance.
 */
/** @param {VmHost} host @param {any} [config] */
export function createEventVmCore(host, config = {}) {
  /** @type {VmConfig} */ const cfg = {
    label: config.label ?? 'GameSession',
    defaultGamePack: config.defaultGamePack ?? null,
    viewportRect: config.viewportRect ?? DEFAULT_VIEWPORT_RECT,
    defaultImageDims: config.defaultImageDims ?? null,
    maxAutoSteps: config.maxAutoSteps ?? DEFAULT_MAX_AUTO_STEPS,
    entryChunk: config.entryChunk ?? DEFAULT_ENTRY_CHUNK,
    entryTrigger: config.entryTrigger ?? DEFAULT_ENTRY_TRIGGER,
    inspectTrigger: config.inspectTrigger ?? DEFAULT_INSPECT_TRIGGER,
    newGameMapId: config.newGameMapId ?? 0,
    vmVersion: config.vmVersion ?? VM_CORE_VERSION,
    checkpointVersion: config.checkpointVersion ?? DEFAULT_CHECKPOINT_VERSION,
    state: config.state,
    profile: config.profile,
    hooks: config.hooks ?? {},
  };

  if (!cfg.state || typeof cfg.state.createGameState !== 'function') {
    throw new TypeError('createEventVmCore: config.state.createGameState is required');
  }
  if (!cfg.profile || typeof cfg.profile.createProfile !== 'function') {
    throw new TypeError('createEventVmCore: config.profile.createProfile is required');
  }

  if (config.initialize !== false) {
    initHostFields(host, config.options ?? {}, cfg);
  }
  const waitHandlers = createWaitHandlers(host, cfg);
  return Object.freeze({
    ...createLifecycleApi(host, cfg),
    ...createTickApi(host, cfg, waitHandlers),
    ...createInteractionApi(host, cfg),
    ...createQueueApi(host, cfg),
    ...createPersistenceApi(host, cfg),
  });
}
