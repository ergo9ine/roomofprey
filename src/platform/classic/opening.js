// @ts-check
/** Pure opening state/step engine (real map 105 + 106 path, exact camera).
 *
 * Starts at map 105 condition chunk 0, evaluates the actual condition AST
 * and runs the actual function instructions decoded by src/game/script.js.
 * Read-only over the input records; never mutates them and never touches
 * src/game/script.js, the renderer, or the APK.
 *
 * Verified native contracts (see .analysis/opencode/review-notes.md):
 * - NewGame starts map 105 (0x69), never map 0; fresh `_cntClear` is 0.
 * - Condition 1 [bgmId, enabled] sets BGM and always succeeds; enabled 0
 *   is a stop, never silently dropped.
 * - Condition 7 [n] succeeds iff clearCount >= n.
 * - DoInterpreteEvent queues EVERY function reference, then keeps applying
 *   subsequent conditions until false/EOF; side effects and already-queued
 *   functions survive a false. A branch succeeds when it enqueued >= 1 and
 *   later branches are then skipped; evaluation continues past a funcref.
 *   The bounded engine runs a single enqueued function and halts
 *   explicitly on multi-function queues (never silently drops nodes).
 * - Caller rule EventMgr_doInterpreteScrit 0x39064..6c: handler return 1
 *   CONTINUES to the next token, 0 BLOCKS. Opcodes 15/21 return (mode == 1):
 *   mode 1 starts the background/looping effect and CONTINUES immediately,
 *   mode 0 BLOCKS until the sprite animation completes.
 * - Effect animation (drawEffSprite 0x36718, tickEffSprite 0x366d4): the
 *   draw path skips ONLY mode -1, so mode 1 renders AND advances during ALL
 *   waits and loops (out-of-range frame resets to 0). didRender is the
 *   ACKNOWLEDGEMENT AFTER the host paints snapshot.frame: it records one
 *   paint (counter += 1, frame = counter % N) and NEVER pumps the script.
 *   A mode 0 sprite is painted N times (frames 0..N-1); a SUBSEQUENT GAME
 *   TICK with counter >= frameCount releases the sprite (null) and resumes.
 * - Effect sprites use s/RCES{id} definitions (+ s/RMES{id} images),
 *   direction 1, base 120,200; frames advance ONCE PER RENDER (didRender),
 *   never by wall time or game tick.
 * - Text controls stay raw in the view state for the renderer; text waits
 *   for user advance, and advancing runs native initTextBox semantics:
 *   text/face/speaker are cleared BEFORE the script resumes, so no stale
 *   textbox survives into a delay/image/scene/fade/popup wait.
 * - Speaker 255 suppresses the name; else index id % 100, id <= 99 left,
 *   > 99 right. Opcode 35 is textbox mode 0 with a face (setTextBoxWithFace
 *   moves r1,#0 then setTextBox).
 * - Camera (Map_MoveGapXY, handlers @ 0x3805c/70, non-skip mode only):
 *   operands are signed i16LE WORLD-CENTER targets, never scroll values.
 *   Target scroll = clamp(worldCenter - floor(displayed/2), 0, maxscroll)
 *   per axis; viewport (0,52,240,296), displayed = min(map, viewport),
 *   origin centers the smaller map, maxscroll = max(0, map - viewport).
 *   Map entry initializes scroll to the map-center target. Op 1 DIRECT
 *   blocks: first tick applies the whole clamped delta and clears effOn,
 *   the following tick resumes. Op 2 SMOOTH blocks: each tick moves each
 *   axis by sign(delta)*min(|delta|,5) (fixed 5px, no easing); only a tick
 *   that STARTS already at the goal clears effOn (and centers the cursor,
 *   unmodelled here); the following tick resumes.
 * - 47 fade: stored alpha is the INVERSE of visible overlay opacity
 *   (visible = 255 - stored). Even kinds (0 black / 2 white) run TO the
 *   scene, odd kinds (1 / 3) run scene TO black/white. Accelerated step
 *   per setScreenFade/tickAlpha; the clamp tick holds, the next clears.
 *   A zero initial step (|duration| >= 64) completes on the next tick.
 *   Duration 0 is explicitly rejected (never hangs).
 * - 55 sets one event bit (1-bit LSB-first) iff value == 1, immediate.
 * - 56 writes a 2-bit MSB-first keyword iff old value <= 1 and always
 *   returns _isSkip: a written value of 2 opens the keyword acquisition
 *   popup (type 2, id, -1) with stop-skip + sound(0,0) and waits for
 *   explicit dismiss; every other outcome blocks exactly one game tick.
 *   Old value > 1 is left unchanged (still one tick, no popup).
 * - Unsupported commands halt with map/chunk/offset/opcode diagnostics and
 *   are never auto-completed.
 *
 * Browser-safe: no Buffer/process/fs. Hex decoding is manual.
 */
import { decodeFunctionChunk, parseConditionChunk } from './script.js';

/** Map id NEW GAME starts on (LoadFrame_Process 0x4d868). */
export const OPENING_MAP_ID = 105;

/** Condition chunk evaluated on map entry (onMsgMapEvent invokes (-1, 0)). */
export const OPENING_CONDITION_CHUNK = 0;

/** Effect sprite anchor: direction 1, base position. */
export const EFFECT_BASE_X = 120;
export const EFFECT_BASE_Y = 200;
export const EFFECT_DIRECTION = 1;

/** Native display window shared by all maps. */
export const VIEWPORT = Object.freeze({ x: 0, y: 52, w: 240, h: 296 });

/** Actual map-image 0 dimensions (275x206, verified for maps 105/106). */
export const DEFAULT_IMAGE_DIMENSIONS = Object.freeze({ 0: Object.freeze({ w: 275, h: 206 }) });

/** Fixed per-tick camera step for opcode 2 (each axis independently). */
export const CAMERA_SMOOTH_STEP = 5;

/** Bound on auto-executed instructions per pump; exceeding it halts. */
export const MAX_AUTO_STEPS = 10000;

import { PackError } from '../primitives/errors.js';

/**
 * Halt factory (retained in snapshot().error) on unsupported opcodes.
 * @param {any} [options]
 * @returns {any}
 */
export function createOpeningHaltError(options = {}) {
  const { message, mapId = null, chunkId = null, offset = null, opcode = null, cause } = options;
  return new PackError(
    'OPENING_HALT',
    message ?? `Opening halt at map ${mapId} chunk ${chunkId} offset ${offset}`,
    {
      pack: 'rop1',
      ...(cause === undefined ? {} : { cause }),
      props: { mapId, chunkId, offset, opcode, isHaltBoundary: true },
    },
  );
}

/**
 * Browser-safe hex -> bytes (maps.json stores chunk payloads as hex).
 * @param {any} hex
 * @returns {Uint8Array}
 */
export function hexToBytes(hex) {
  if (typeof hex !== 'string' || (hex.length % 2) !== 0) {
    throw new TypeError('hexToBytes: expected even-length hex string');
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    const hi = hexChar(hex.charCodeAt(i * 2));
    const lo = hexChar(hex.charCodeAt(i * 2 + 1));
    if (hi < 0 || lo < 0) throw new TypeError(`hexToBytes: invalid hex at pair ${i}`);
    out[i] = (hi << 4) | lo;
  }
  return out;
}

/**
 * @param {number} code
 * @returns {number}
 */
function hexChar(code) {
  if (code >= 48 && code <= 57) return code - 48; // 0-9
  if (code >= 97 && code <= 102) return code - 97 + 10; // a-f
  if (code >= 65 && code <= 70) return code - 65 + 10; // A-F
  return -1;
}

/** @type {(v:number)=>number} */
const toSigned8 = (v) => (v > 127 ? v - 256 : v);
/** @type {(lo:number,hi:number)=>number} */
const toSigned16 = (lo, hi) => {
  const u = (lo & 0xff) | ((hi & 0xff) << 8);
  return u > 32767 ? u - 65536 : u;
};
/** @type {(v:number,lo:number,hi:number)=>number} */
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

/**
 * @param {any} input
 * @returns {Map<any,any>}
 */
function normalizeMaps(input) {
  if (input instanceof Map) return new globalThis.Map(input);
  const list = Array.isArray(input) ? input : input?.maps;
  if (!Array.isArray(list)) throw new TypeError('OpeningSession: mapsJson must be { maps: [...] }, an array, or a Map');
  const byId = new Map();
  for (const map of list) {
    if (map == null || !Number.isInteger(map.id)) throw new TypeError('OpeningSession: map record without integer id');
    if (byId.has(map.id)) throw new Error(`OpeningSession: duplicate map id ${map.id}`);
    byId.set(map.id, map);
  }
  return byId;
}

/**
 * Copy exact per-sequence frameCounts for s/RCES{id} records.
 * @param {any} input
 * @returns {Map<any,any>}
 */
function normalizeSpriteFrames(input) {
  const frames = new Map();
  const put = (/** @type {any} */ name, /** @type {any} */ record) => {
    const sequences = record?.parsed?.sequences;
    if (!Array.isArray(sequences)) return;
    frames.set(name, sequences.map((s) => s.frameCount));
  };
  if (input instanceof Map) {
    for (const [name, record] of input) put(name, record);
  } else if (Array.isArray(input)) {
    for (const record of input) put(record?.name, record);
  } else if (Array.isArray(input?.sprites)) {
    for (const record of input.sprites) put(record?.name, record);
  } else {
    throw new TypeError('OpeningSession: spritesJson must be { sprites: [...] }, an array, or a Map');
  }
  return frames;
}

/**
 * @param {any} input
 * @returns {Map<number,{w:number,h:number}>}
 */
function normalizeImageDimensions(input) {
  if (input === undefined) return new Map([[0, { w: 275, h: 206 }]]);
  const dims = new Map();
  const entries = input instanceof Map ? input.entries() : Object.entries(input);
  for (const [key, value] of entries) {
    const id = Number(key);
    if (!Number.isInteger(id) || value == null || !Number.isInteger(value.w) || !Number.isInteger(value.h)) {
      throw new TypeError('OpeningSession: imageDimensions must map image id to {w,h} integers');
    }
    dims.set(id, { w: value.w, h: value.h });
  }
  if (!dims.has(0)) dims.set(0, { w: 275, h: 206 });
  return dims;
}

/**
 * Viewport geometry for a map image: displayed = min(map, viewport),
 * origin centers the smaller map in the window, maxscroll clamps the rest.
 */
/**
 * @param {number} mapW
 * @param {number} mapH
 */
export function computeViewport(mapW, mapH) {
  const displayed = { w: Math.min(mapW, VIEWPORT.w), h: Math.min(mapH, VIEWPORT.h) };
  const origin = {
    x: mapW >= VIEWPORT.w ? VIEWPORT.x : VIEWPORT.x + ((VIEWPORT.w - mapW) >> 1),
    y: mapH >= VIEWPORT.h ? VIEWPORT.y : VIEWPORT.y + ((VIEWPORT.h - mapH) >> 1),
  };
  const maxscroll = { x: Math.max(0, mapW - VIEWPORT.w), y: Math.max(0, mapH - VIEWPORT.h) };
  return { dims: { w: mapW, h: mapH }, displayed, origin, maxscroll };
}

/**
 * World-center target to clamped scroll (never treats the center as scroll).
 * @param {number} worldX
 * @param {number} worldY
 * @param {any} viewport
 */
export function targetScroll(worldX, worldY, viewport) {
  return {
    x: clamp(worldX - Math.floor(viewport.displayed.w / 2), 0, viewport.maxscroll.x),
    y: clamp(worldY - Math.floor(viewport.displayed.h / 2), 0, viewport.maxscroll.y),
  };
}

/**
 * Shallow-clone a nullable snapshot sub-object (null stays null).
 * @param {any} value
 * @returns {any}
 */
function cloneOrNull(value) {
  return value === null ? null : { ...value };
}

/**
 * @param {any} face
 * @returns {any}
 */
function cloneFace(face) {
  if (face === undefined) return undefined;
  return face === null ? null : { ...face };
}

/**
 * @param {any} dialogue
 * @returns {any}
 */
function cloneDialogue(dialogue) {
  if (dialogue === null) return null;
  return { ...dialogue, face: cloneFace(dialogue.face) };
}

/**
 * @param {any} viewport
 * @returns {any}
 */
function cloneViewport(viewport) {
  if (viewport === null) return null;
  return {
    dims: { ...viewport.dims },
    displayed: { ...viewport.displayed },
    origin: { ...viewport.origin },
    maxscroll: { ...viewport.maxscroll },
  };
}

/**
 * @param {any} session
 * @returns {string}
 */
function snapshotStatus(session) {
  if (session.error !== null) return 'blocked';
  if (session.wait !== null) return 'waiting';
  return session.pc < session.instructions.length ? 'waiting' : 'done';
}

export class OpeningSession {
  /** @type {any} */ mapsById;
  /** @type {any} */ spriteFrames;
  /** @type {any} */ imageDims;
  /** @type {any} */ initialClearCount;
  /** @type {any} */ effects;
  /** @type {any} */ mapId;
  /** @type {any} */ funcId;
  /** @type {any} */ instructions;
  /** @type {any} */ pc;
  /** @type {any} */ wait;
  /** @type {any} */ delayTicks;
  /** @type {any} */ effectImage;
  /** @type {any} */ effectSprite;
  /** @type {any} */ dialogue;
  /** @type {any} */ black;
  /** @type {any} */ alpha;
  /** @type {any} */ camera;
  /** @type {any} */ cameraTarget;
  /** @type {any} */ cameraKind;
  /** @type {any} */ cameraEffOn;
  /** @type {any} */ cameraPhase;
  /** @type {any} */ viewport;
  /** @type {any} */ bgm;
  /** @type {any} */ fade;
  /** @type {any} */ popup;
  /** @type {any} */ eventBytes;
  /** @type {any} */ keywordBytes;
  /** @type {any} */ pendingTransition;
  /** @type {any} */ clearCount;
  /** @type {any} */ skipping;
  /** @type {any} */ error;

  /**
   * @param {any} [opts]
   */
  constructor(opts = {}) {
    const { mapsJson, maps, spritesJson, sprites, imageDimensions, clearCount = 0 } = opts;
    const mapsInput = mapsJson ?? maps;
    const spritesInput = spritesJson ?? sprites;
    if (mapsInput === undefined) throw new TypeError('OpeningSession: mapsJson is required');
    if (spritesInput === undefined) throw new TypeError('OpeningSession: spritesJson is required');
    if (!Number.isInteger(clearCount) || clearCount < 0) {
      throw new TypeError('OpeningSession: clearCount must be a non-negative integer');
    }
    this.mapsById = normalizeMaps(mapsInput);
    this.spriteFrames = normalizeSpriteFrames(spritesInput);
    this.imageDims = normalizeImageDimensions(imageDimensions);
    this.initialClearCount = clearCount;
    this.effects = [];
    this.resetView();
  }

  resetView() {
    this.mapId = null;
    this.funcId = null;
    this.instructions = [];
    this.pc = 0;
    this.wait = null;
    this.delayTicks = 0;
    this.effectImage = null;
    this.effectSprite = null;
    this.dialogue = null;
    this.black = false;
    this.alpha = -1;
    this.camera = { x: 0, y: 0 };
    this.cameraTarget = null;
    this.cameraKind = null;
    this.cameraEffOn = false;
    this.cameraPhase = null;
    this.viewport = null;
    this.bgm = null;
    this.fade = null;
    this.popup = null;
    this.eventBytes = [];
    this.keywordBytes = [];
    this.pendingTransition = null;
    this.clearCount = this.initialClearCount;
    this.skipping = false;
    this.error = null;
  }

  /**
   * Skip-mode control matching GameSession / EventMgr_setSkipEvent 0x37a4c.
   * @param {any} enable
   */
  setSkipEvent(enable) {
    this.skipping = Boolean(enable);
  }

  /**
   * Start (or restart) NEW GAME: map 105, condition chunk 0.
   * @param {any} [opts]
   */
  startNewGame(opts = {}) {
    const { clearCount } = opts;
    this.effects = [];
    this.resetView();
    if (clearCount !== undefined) {
      if (!Number.isInteger(clearCount) || clearCount < 0) {
        throw new TypeError('startNewGame: clearCount must be a non-negative integer');
      }
      this.clearCount = clearCount;
    }
    this.enterMap(OPENING_MAP_ID);
    return this.snapshot();
  }

  /**
   * One game-logic tick: releases a finished mode 0 sprite (tickEffSprite),
   * then counts down delays, resolves image/switch waits, steps the camera,
   * progresses fades, and completes scene transitions. Dialogue,
   * unfinished-animation and popup waits are otherwise untouched (a
   * finished animation releases + resumes).
   */
  tick() {
    this.throwIfBlocked();
    if (this.releaseFinishedSprite()) return this.snapshot();
    this.tickWait();
    // 'dialogue', 'animation' (unfinished) and 'popup' waits ignore ticks.
    return this.snapshot();
  }

  /** Advance the current wait by one tick (sequential branches, not a ladder). */
  tickWait() {
    if (this.wait === 'delay') {
      this.delayTicks -= 1;
      if (this.delayTicks <= 0) {
        this.delayTicks = 0;
        this.wait = null;
        this.pump();
      }
      return;
    }
    if (this.wait === 'image' || this.wait === 'switch') {
      this.wait = null;
      this.pump();
      return;
    }
    if (this.wait === 'camera') {
      this.progressCamera();
      return;
    }
    if (this.wait === 'fade') {
      this.progressFade();
      return;
    }
    if (this.wait === 'scene') {
      this.completeTransition();
      return;
    }
    if (this.wait === null) this.pump();
  }

  /**
   * ACKNOWLEDGEMENT AFTER the host paints snapshot.effectSprite.frame:
   * records one paint (counter += 1, frame = counter % N, the NEXT frame
   * to draw) and NEVER pumps the script; completion is observed by the
   * next tick. Applies to ALL active sprites in every wait; mode 1 loops.
   * `advanceFrame()` is an alias.
   */
  didRender() {
    this.throwIfBlocked();
    const sprite = this.effectSprite;
    if (sprite !== null && sprite.mode !== -1) {
      if (!Number.isInteger(sprite.frameCount) || sprite.frameCount <= 0) {
        this.halt({ message: `Opening: effect sprite ${sprite.id} seq ${sprite.seq} has no frames`, opcode: null });
      }
      if (!(sprite.mode === 0 && sprite.counter >= sprite.frameCount)) {
        sprite.counter += 1; // one actual paint acknowledged
        sprite.frame = sprite.counter % sprite.frameCount; // next frame to draw
      }
      // A finished mode 0 sprite acks nothing more until the tick releases
      // it; the tick owns resume, never the render.
    }
    return this.snapshot();
  }

  advanceFrame() {
    return this.didRender();
  }

  /**
   * User advances the blocking textbox (native initTextBox: text, face and
   * speaker are cleared BEFORE the script resumes). Throws when not in a
   * dialogue wait. Never auto-advances.
   */
  advanceDialogue() {
    this.throwIfBlocked();
    if (this.wait !== 'dialogue') {
      throw new Error(`advanceDialogue: not waiting for dialogue (wait=${this.wait})`);
    }
    this.dialogue = null;
    this.wait = null;
    this.pump();
    return this.snapshot();
  }

  /** User dismisses the keyword acquisition popup; throws when none waits. */
  dismissPopup() {
    this.throwIfBlocked();
    if (this.wait !== 'popup') {
      throw new Error(`dismissPopup: not waiting for popup (wait=${this.wait})`);
    }
    this.popup = null;
    this.wait = null;
    this.pump();
    return this.snapshot();
  }

  /** Queued host effects since the last drain; clears the queue. */
  drainEffects() {
    const pending = this.effects;
    this.effects = [];
    return pending;
  }

  /** Renderer view (deep copy; safe to retain). */
  snapshot() {
    return {
      mapId: this.mapId,
      funcId: this.funcId,
      pc: this.pc,
      status: snapshotStatus(this),
      wait: this.error !== null ? 'blocked' : this.wait,
      delayTicks: this.delayTicks,
      effectImage: cloneOrNull(this.effectImage),
      effectSprite: cloneOrNull(this.effectSprite),
      dialogue: cloneDialogue(this.dialogue),
      black: this.black,
      alpha: this.alpha,
      camera: { ...this.camera },
      cameraTarget: cloneOrNull(this.cameraTarget),
      cameraKind: this.cameraKind,
      cameraEffOn: this.cameraEffOn,
      viewport: cloneViewport(this.viewport),
      bgm: cloneOrNull(this.bgm),
      fade: cloneOrNull(this.fade),
      popup: cloneOrNull(this.popup),
      switches: { events: [...this.eventBytes], keywords: [...this.keywordBytes] },
      pendingTransition: this.pendingTransition,
      clearCount: this.clearCount,
      skipping: this.skipping,
      error: cloneOrNull(this.error),
    };
  }

  // ---- internals ----

  throwIfBlocked() {
    if (this.error !== null) {
      throw createOpeningHaltError({ ...this.error });
    }
  }

  /**
   * @param {any} [opts]
   * @returns {never}
   */
  halt(opts = {}) {
    const { message, mapId = this.mapId, chunkId = this.funcId, offset = null, opcode = null, cause } = opts;
    this.error = { message, mapId, chunkId, offset, opcode };
    this.wait = 'blocked';
    throw createOpeningHaltError({ message, mapId, chunkId, offset, opcode, cause });
  }

  /**
   * @param {any} mapId
   */
  enterMap(mapId) {
    const map = this.mapsById.get(mapId);
    if (map === undefined) {
      this.halt({ message: `Opening: unknown map ${mapId}`, mapId, chunkId: null });
    }
    this.mapId = mapId;
    this.pc = 0;
    let nodes;
    try {
      const condChunk = conditionChunkHex(map, OPENING_CONDITION_CHUNK, mapId);
      nodes = parseConditionChunk(condChunk, map.functions.chunks.length, { mapId, chunkId: OPENING_CONDITION_CHUNK });
    } catch (error) {
      const decodeError = /** @type {any} */ (error);
      this.halt({
        message: `Opening: condition decode failed for map ${mapId}: ${decodeError.message}`,
        mapId, chunkId: OPENING_CONDITION_CHUNK,
        offset: decodeError?.byteOffset ?? null, opcode: decodeError?.opcode ?? null, cause: error,
      });
    }
    // Conditions are evaluated before camera init so an unported map
    // boundary (map 0) stays an explicit condition diagnostic.
    const funcId = this.evaluateEntries(nodes);
    this.initCamera(map, mapId);
    let instructions;
    try {
      instructions = decodeFunctionChunk(functionChunkHex(map, funcId, mapId), { mapId, chunkId: funcId });
    } catch (error) {
      const decodeError = /** @type {any} */ (error);
      this.halt({
        message: `Opening: function decode failed for map ${mapId} chunk ${funcId}: ${decodeError.message}`,
        mapId, chunkId: funcId,
        offset: decodeError?.byteOffset ?? null, opcode: decodeError?.opcode ?? null, cause: error,
      });
    }
    this.funcId = funcId;
    this.instructions = instructions;
    this.pc = 0;
    this.pump();
  }

  /**
   * Map entry scroll: world-center of the map image, clamped to maxscroll.
   * @param {any} map
   * @param {any} mapId
   */
  initCamera(map, mapId) {
    const dims = this.imageDims.get(map.imageId);
    if (dims === undefined) {
      this.halt({ message: `Opening: unknown image dimensions for map ${mapId} image ${map.imageId}`, mapId, chunkId: null });
    }
    this.viewport = computeViewport(dims.w, dims.h);
    this.camera = targetScroll(dims.w >> 1, dims.h >> 1, this.viewport);
    this.cameraTarget = null;
    this.cameraKind = null;
    this.cameraEffOn = false;
    this.cameraPhase = null;
  }

  completeTransition() {
    const target = this.pendingTransition;
    if (target === null || target === undefined) {
      this.halt({ message: `Opening: scene wait with no pending transition (map ${this.mapId})` });
    }
    this.pendingTransition = null;
    this.wait = null;
    this.enterMap(target);
  }

  /**
   * Native queue evaluation: every function reference is enqueued and
   * subsequent conditions still run until false/EOF; side effects and
   * queued functions survive a false. A branch table tries branches in
   * order and stops at the first that enqueued >= 1. Only conditions 1
   * (bgm, always true) and 7 (clear count) are proven. The bounded engine
   * runs one enqueued function; a second enqueue halts explicitly instead
   * of silently dropping nodes.
   * @param {any} nodes
   */
  evaluateEntries(nodes) {
    /** @type {any[]} */
    const queue = [];
    this.evalList(nodes, queue);
    if (queue.length === 0) {
      this.halt({ message: `Opening: no branch enqueued a function for map ${this.mapId}`, mapId: this.mapId, chunkId: OPENING_CONDITION_CHUNK });
    }
    return queue[0].id;
  }

  /**
   * @param {any} nodes
   * @param {any} queue
   */
  evalList(nodes, queue) {
    for (const node of nodes) {
      if (node.kind === 'func') {
        queue.push({ id: node.id, offset: node.offset });
        if (queue.length > 1) {
          this.halt({
            message: `Opening: unsupported multi-function queue at map ${this.mapId} chunk ${OPENING_CONDITION_CHUNK} offset ${node.offset}: ` +
              `function ${queue[0].id} already enqueued, refusing to interleave function ${node.id}`,
            mapId: this.mapId, chunkId: OPENING_CONDITION_CHUNK, offset: node.offset, opcode: node.id,
          });
        }
      } else if (node.kind === 'cond') {
        if (!this.evaluateCondition(node)) return 'stopped';
      } else if (node.kind === 'branch') {
        for (const branch of node.branches) {
          const before = queue.length;
          this.evalList(branch, queue);
          if (queue.length > before) break; // first branch that enqueued wins
        }
      } else {
        this.halt({ message: `Opening: unknown condition node kind ${(node && node.kind)}`, chunkId: OPENING_CONDITION_CHUNK, offset: node?.offset ?? null });
      }
    }
    return 'eof';
  }

  /**
   * @param {any} node
   * @returns {boolean}
   */
  evaluateCondition(node) {
    const operands = Array.from(node.operands);
    if (node.code === 1) {
      // Enabled 0 is a music stop, never silently dropped.
      this.bgm = { id: operands[0], enabled: operands[1], stopped: operands[1] === 0 };
      this.effects.push({ type: 'bgm', mapId: this.mapId, bgmId: operands[0], enabled: operands[1] });
      return true;
    }
    if (node.code === 7) {
      return this.clearCount >= operands[0];
    }
    this.halt({
      message: `Opening: unsupported condition code ${node.code} at map ${this.mapId} chunk ${OPENING_CONDITION_CHUNK} offset ${node.offset}`,
      chunkId: OPENING_CONDITION_CHUNK, offset: node.offset, opcode: node.code,
    });
    return false;
  }

  /** Auto-run immediate instructions until a wait, the end, or the budget. */
  pump() {
    let steps = 0;
    while (this.wait === null && this.pc < this.instructions.length) {
      if (steps >= MAX_AUTO_STEPS) {
        this.halt({ message: `Opening: instruction budget ${MAX_AUTO_STEPS} exceeded at map ${this.mapId} chunk ${this.funcId} pc ${this.pc}` });
      }
      steps += 1;
      this.execute(this.instructions[this.pc]);
    }
  }

  /** tickEffSprite: release a finished mode 0 sprite; resume if it blocked.
   *  Returns true when the release resumed the script (the tick is spent). */
  releaseFinishedSprite() {
    const sprite = this.effectSprite;
    if (sprite === null || sprite.mode !== 0) return false;
    if (sprite.counter < sprite.frameCount) return false;
    this.effectSprite = null;
    this.effects.push({ type: 'releaseSprite', mapId: this.mapId, spriteId: sprite.id, seq: sprite.seq });
    if (this.wait === 'animation') {
      this.wait = null;
      this.pump();
      return true;
    }
    return false;
  }

  /** Camera tick (non-skip mode only): direct applies, smooth steps 5px. */
  progressCamera() {
    if (this.cameraTarget === null || this.cameraKind === null) {
      this.halt({ message: `Opening: camera wait with no camera target (map ${this.mapId})` });
    }
    if (this.cameraKind === 'direct') {
      if (this.cameraPhase === 'applied') {
        this.cameraPhase = null;
        this.wait = null;
        this.effects.push({ type: 'cameraDone', mapId: this.mapId, kind: 'direct', x: this.camera.x, y: this.camera.y });
        this.pump();
        return;
      }
      this.camera = { ...this.cameraTarget };
      this.cameraEffOn = false;
      this.cameraPhase = 'applied';
      this.effects.push({ type: 'cameraApplied', mapId: this.mapId, kind: 'direct', x: this.camera.x, y: this.camera.y });
      return;
    }
    if (this.cameraKind === 'smooth') {
      if (this.cameraPhase === 'cleared') {
        this.cameraPhase = null;
        this.wait = null;
        this.effects.push({ type: 'cameraDone', mapId: this.mapId, kind: 'smooth', x: this.camera.x, y: this.camera.y });
        this.pump();
        return;
      }
      const dx = this.cameraTarget.x - this.camera.x;
      const dy = this.cameraTarget.y - this.camera.y;
      if (dx === 0 && dy === 0) {
        // Only the tick that starts already at the goal clears effOn; the
        // cursor-centering side effect is renderer/host-owned (unmodelled).
        this.cameraEffOn = false;
        this.cameraPhase = 'cleared';
        this.effects.push({ type: 'cameraApplied', mapId: this.mapId, kind: 'smooth', x: this.camera.x, y: this.camera.y });
        return;
      }
      const step = (/** @type {number} */ d) => Math.sign(d) * Math.min(Math.abs(d), CAMERA_SMOOTH_STEP);
      this.camera = { x: this.camera.x + step(dx), y: this.camera.y + step(dy) };
      return;
    }
    this.halt({ message: `Opening: unknown camera kind ${this.cameraKind} (map ${this.mapId})` });
  }

  /** tickAlpha: accelerated fade step; the clamp tick holds, next clears. */
  progressFade() {
    const fade = this.fade;
    if (fade === null) {
      this.halt({ message: `Opening: fade wait with no fade state (map ${this.mapId})` });
    }
    if (fade.phase === 'settle') {
      fade.phase = 'done';
      fade.step = 0;
      this.effects.push({ type: 'fadeDone', mapId: this.mapId, kind: fade.kind, alpha: fade.alpha });
      this.wait = null;
      this.pump();
      return;
    }
    const oldStep = fade.step;
    fade.alpha += oldStep;
    if (oldStep >= -49 && oldStep <= 49) {
      fade.step = oldStep + (oldStep >> 1); // arithmetic shift, as native
    }
    if (fade.alpha > 254) {
      fade.alpha = 255;
      fade.step = 0;
    } else if (fade.alpha < 0) {
      fade.alpha = 0;
      fade.step = 0;
    }
    if (fade.step === 0) fade.phase = 'settle';
  }

  /**
   * @param {number} id
   * @returns {number}
   */
  readKeyword(id) {
    const byte = this.keywordBytes[id >> 2] ?? 0;
    return (byte >> ((3 - (id & 3)) * 2)) & 3;
  }

  /**
   * @param {number} id
   * @param {number} value
   */
  writeKeyword(id, value) {
    const index = id >> 2;
    const shift = (3 - (id & 3)) * 2;
    const byte = this.keywordBytes[index] ?? 0;
    this.keywordBytes[index] = (byte & ~(3 << shift) | ((value & 3) << shift)) & 0xff;
  }

  /**
   * @param {any} ins
   * @returns {number}
   */
  execute(ins) {
    const ctx = {
      session: this,
      ins,
      operands: Array.from(ins.operands),
      diag: { chunkId: this.funcId, offset: ins.offset, opcode: ins.opcode },
    };
    const handler = OPENING_OPCODE_HANDLERS[ins.opcode];
    if (handler) return handler(ctx);
    this.halt({
      message: `Opening: unsupported function opcode ${ins.opcode} at map ${this.mapId} chunk ${this.funcId} offset ${ins.offset}`,
      ...ctx.diag,
    });
    return 0;
  }

  /**
   * Native 15/21 tail-call rule: continue iff mode == 1, else block.
   * @param {any} mode
   * @param {any} diag
   * @returns {number}
   */
  blockOnSpriteMode(mode, diag) {
    if (mode === 1) return 1;
    if (mode === 0) {
      this.wait = 'animation';
      return 0;
    }
    this.halt({ message: `Opening: unsupported sprite mode ${mode} at map ${this.mapId} chunk ${this.funcId} offset ${diag.offset}`, ...diag });
    return 0;
  }

  /**
   * @param {any} spriteId
   * @param {any} seq
   * @param {any} diag
   * @returns {any}
   */
  spriteFrameCount(spriteId, seq, diag) {
    const sequences = this.spriteFrames.get(`s/RCES${spriteId}`);
    if (sequences === undefined) {
      this.halt({ message: `Opening: unknown effect sprite s/RCES${spriteId} at map ${this.mapId} chunk ${this.funcId} offset ${diag.offset}`, ...diag });
    }
    const frameCount = sequences[seq];
    if (!Number.isInteger(frameCount)) {
      this.halt({ message: `Opening: effect sprite s/RCES${spriteId} has no sequence ${seq} at map ${this.mapId} chunk ${this.funcId} offset ${diag.offset}`, ...diag });
    }
    return frameCount;
  }

  /**
   * @param {any} textId
   * @param {any} diag
   * @returns {any}
   */
  mapString(textId, diag) {
    const map = this.mapsById.get(this.mapId);
    const entry = map?.strings?.entries?.find((/** @type {any} */ item) => item.id === textId);
    if (entry === undefined) {
      this.halt({ message: `Opening: unknown string ${textId} at map ${this.mapId} chunk ${this.funcId} offset ${diag.offset}`, ...diag });
    }
    return entry.text;
  }
}

// ---- opcode handlers (module-level; each takes the execute ctx bag) ----

/** @param {any} ctx @param {any} dialogue @param {any} effect @returns {number} */
function finishDialogue(ctx, dialogue, effect) {
  const s = ctx.session;
  s.dialogue = dialogue;
  s.effects.push(effect);
  s.wait = 'dialogue';
  s.pc += 1;
  return 0;
}

/** @param {any} profileId @returns {string} */
function dialogueSide(profileId) {
  if (profileId === 255) return 'none';
  return profileId <= 99 ? 'left' : 'right';
}

/** @param {any} ctx @returns {number} */
function executeOpcode46(ctx) {
  const s = ctx.session;
  const value = ctx.operands[0];
  if (value === 1) {
    s.black = true;
    s.alpha = 0;
  } else {
    s.black = false;
    s.alpha = -1;
  }
  s.effects.push({ type: 'fade', mapId: s.mapId, value, black: s.black, alpha: s.alpha });
  s.pc += 1;
  return 1;
}

/** @param {any} ctx @returns {number} */
function executeOpcode14(ctx) {
  const s = ctx.session;
  s.delayTicks = ctx.operands[0];
  s.wait = 'delay';
  s.effects.push({ type: 'delay', mapId: s.mapId, ticks: ctx.operands[0] });
  s.pc += 1;
  return 0;
}

/** @param {any} ctx @returns {number} */
function executeOpcode15(ctx) {
  const s = ctx.session;
  const [spriteId, mode] = ctx.operands;
  const frameCount = s.spriteFrameCount(spriteId, 0, ctx.diag);
  s.effectSprite = {
    id: spriteId, seq: 0, frame: 0, counter: 0, mode, frameCount,
    x: EFFECT_BASE_X, y: EFFECT_BASE_Y, direction: EFFECT_DIRECTION,
  };
  s.effects.push({ type: 'loadSprite', mapId: s.mapId, spriteId, seq: 0, mode, resource: `s/RCES${spriteId}` });
  s.pc += 1;
  return s.blockOnSpriteMode(mode, ctx.diag);
}

/** @param {any} ctx @returns {number} */
function executeOpcode16(ctx) {
  const s = ctx.session;
  s.effectImage = null;
  s.effects.push({ type: 'releaseImage', mapId: s.mapId });
  s.pc += 1;
  return 1;
}

/** @param {any} ctx @returns {number} */
function executeOpcode17(ctx) {
  const s = ctx.session;
  const [imageId, mode] = ctx.operands;
  s.effectImage = { id: imageId, mode, resource: `u/RPE${imageId}` };
  s.effects.push({ type: 'loadImage', mapId: s.mapId, imageId, mode, resource: `u/RPE${imageId}` });
  s.wait = 'image';
  s.pc += 1;
  return 0;
}

/** @param {any} ctx @returns {number} */
function executeOpcode21(ctx) {
  const s = ctx.session;
  const [seq, mode] = ctx.operands;
  if (s.effectSprite === null) {
    s.halt({ message: `Opening: opcode 21 with no active effect sprite at map ${s.mapId} chunk ${s.funcId} offset ${ctx.ins.offset}`, ...ctx.diag });
  }
  const frameCount = s.spriteFrameCount(s.effectSprite.id, seq, ctx.diag);
  s.effectSprite = { ...s.effectSprite, seq, frame: 0, counter: 0, mode, frameCount };
  s.effects.push({ type: 'spriteSeq', mapId: s.mapId, spriteId: s.effectSprite.id, seq, mode });
  s.pc += 1;
  return s.blockOnSpriteMode(mode, ctx.diag);
}

/** @param {any} ctx @returns {number} */
function executeOpcode25(ctx) {
  const s = ctx.session;
  s.pendingTransition = ctx.operands[0];
  s.wait = 'scene';
  s.effects.push({ type: 'transition', mapId: s.mapId, targetMapId: ctx.operands[0] });
  s.pc += 1;
  return 0;
}

/** @param {any} ctx @returns {number} */
function executeOpcode34(ctx) {
  const s = ctx.session;
  const [textId] = ctx.operands;
  const rawText = s.mapString(textId, ctx.diag);
  return finishDialogue(ctx,
    { rawText, profileId: null, mode: 2, side: 'none', textId, face: null },
    { type: 'textbox', mapId: s.mapId, profileId: null, textId, mode: 2 });
}

/** @param {any} ctx @returns {number} */
function executeOpcode37(ctx) {
  const s = ctx.session;
  const [profileId, textId] = ctx.operands;
  const rawText = s.mapString(textId, ctx.diag);
  return finishDialogue(ctx,
    { rawText, profileId, mode: 0, side: dialogueSide(profileId), textId, face: null },
    { type: 'textbox', mapId: s.mapId, profileId, textId, mode: 0 });
}

/**
 * @param {any} ctx
 * @param {string} kind
 * @param {string} phase
 * @returns {number}
 */
function executeCameraOp(ctx, kind, phase) {
  const s = ctx.session;
  const operands = ctx.operands;
  const worldX = toSigned16(operands[0], operands[1]);
  const worldY = toSigned16(operands[2], operands[3]);
  const target = targetScroll(worldX, worldY, s.viewport);
  s.cameraTarget = target;
  s.cameraKind = kind;
  s.cameraEffOn = true;
  s.cameraPhase = phase;
  s.effects.push({
    type: 'cameraStart', mapId: s.mapId, kind,
    worldCenter: { x: worldX, y: worldY },
    target: { ...target },
  });
  s.wait = 'camera';
  s.pc += 1;
  return 0;
}

/** @param {any} ctx @returns {number} */
function executeOpcode1(ctx) {
  return executeCameraOp(ctx, 'direct', 'pending'); // camera direct: world-center target, BLOCKING (non-skip)
}

/** @param {any} ctx @returns {number} */
function executeOpcode2(ctx) {
  return executeCameraOp(ctx, 'smooth', 'moving'); // camera smooth: BLOCKING, fixed 5px steps
}

/** @param {any} ctx @returns {number} */
function executeOpcode35(ctx) {
  const s = ctx.session;
  const [a, bRaw, textId] = ctx.operands;
  const motion = toSigned8(bRaw);
  const faceId = a % 10;
  const profileBase = (a % 100) <= 10 ? a % 10 : 10;
  const speaker = (a > 100 ? 100 : 0) + profileBase;
  const side = a > 99 ? 'right' : 'left';
  const rawText = s.mapString(textId, ctx.diag);
  return finishDialogue(ctx,
    { rawText, profileId: speaker, mode: 0, side, textId, face: { a, faceId, motion, speaker } },
    { type: 'portrait', mapId: s.mapId, a, faceId, motion, speaker, textId });
}

/** @param {any} ctx @returns {number} */
function executeOpcode39(ctx) {
  const s = ctx.session;
  const [textId] = ctx.operands;
  const rawText = s.mapString(textId, ctx.diag);
  return finishDialogue(ctx,
    { rawText, profileId: null, mode: 1, side: 'none', textId, face: null },
    { type: 'textbox', mapId: s.mapId, profileId: null, textId, mode: 1, fullscreen: true });
}

/** @param {any} ctx @returns {number} */
function executeOpcode47(ctx) {
  const s = ctx.session;
  const [kind, durationRaw] = ctx.operands;
  if (kind !== 0 && kind !== 1 && kind !== 2 && kind !== 3) {
    s.halt({ message: `Opening: unsupported 47 kind ${kind} at map ${s.mapId} chunk ${s.funcId} offset ${ctx.ins.offset}`, ...ctx.diag });
  }
  const duration = toSigned8(durationRaw);
  if (duration === 0) {
    s.halt({ message: `Opening: unsupported 47 duration 0 at map ${s.mapId} chunk ${s.funcId} offset ${ctx.ins.offset}`, ...ctx.diag });
  }
  const odd = (kind % 2) === 1;
  let step = Math.trunc(255 / (duration * 4));
  if (odd) step = -step;
  s.fade = {
    kind,
    color: kind < 2 ? 'black' : 'white',
    toScene: !odd,
    alpha: odd ? 254 : 1, // stored; visible overlay opacity = 255 - alpha
    step,
    // A zero initial step (|duration| >= 64) completes on the next
    // tick: it is already settled, with no extra hold.
    phase: step === 0 ? 'settle' : 'fading',
  };
  s.effects.push({ type: 'fadeStart', mapId: s.mapId, kind, duration, alpha: s.fade.alpha, step });
  s.wait = 'fade';
  s.pc += 1;
  return 0;
}

/** @param {any} ctx @returns {number} */
function executeOpcode55(ctx) {
  const s = ctx.session;
  const [eventId, valueRaw] = ctx.operands;
  const value = toSigned8(valueRaw);
  const index = eventId >> 3;
  const mask = 1 << (eventId & 7);
  const byte = s.eventBytes[index] ?? 0;
  s.eventBytes[index] = value === 1 ? (byte | mask) : (byte & ~mask);
  s.effects.push({ type: 'eventBit', mapId: s.mapId, eventId, value, set: value === 1 });
  s.pc += 1;
  return 1;
}

/** @param {any} ctx @returns {number} */
function executeOpcode56(ctx) {
  const s = ctx.session;
  const [idRaw, valueRaw] = ctx.operands;
  const id = toSigned8(idRaw);
  const value = toSigned8(valueRaw);
  if (id < 0) {
    s.halt({ message: `Opening: 56 negative keyword id ${id} at map ${s.mapId} chunk ${s.funcId} offset ${ctx.ins.offset}`, ...ctx.diag });
  }
  const oldValue = s.readKeyword(id);
  if (oldValue > 1) {
    s.effects.push({ type: 'keyword', mapId: s.mapId, id, value, updated: false, oldValue });
    s.pc += 1;
    if (s.skipping) return 1;
    s.wait = 'switch'; // _isSkip path still blocks one game tick
    return 0;
  }
  s.writeKeyword(id, value);
  s.effects.push({ type: 'keyword', mapId: s.mapId, id, value, updated: true, oldValue });
  s.pc += 1;
  if (value === 2) {
    s.skipping = false;
    // Acquisition popup (type 2, id, -1); title/text labels live in
    // keyword data not yet available, so they stay null, never invented.
    s.popup = { type: 2, keywordId: id, arg: -1, title: null, text: null };
    s.effects.push({ type: 'sound', mapId: s.mapId, a: 0, b: 0 });
    s.effects.push({ type: 'popup', mapId: s.mapId, keywordId: id });
    s.wait = 'popup';
    return 0;
  }
  if (s.skipping) return 1;
  s.wait = 'switch'; // _isSkip path still blocks one game tick
  return 0;
}

/** @type {any} */
const OPENING_OPCODE_HANDLERS = Object.freeze({
  1: executeOpcode1,
  2: executeOpcode2,
  14: executeOpcode14,
  15: executeOpcode15,
  16: executeOpcode16,
  17: executeOpcode17,
  21: executeOpcode21,
  25: executeOpcode25,
  34: executeOpcode34,
  35: executeOpcode35,
  37: executeOpcode37,
  39: executeOpcode39,
  46: executeOpcode46,
  47: executeOpcode47,
  55: executeOpcode55,
  56: executeOpcode56,
});

/**
 * @param {any} map
 * @param {any} chunkId
 * @param {any} mapId
 * @returns {Uint8Array}
 */
function conditionChunkHex(map, chunkId, mapId) {
  const chunk = map?.conditions?.chunks?.find((/** @type {any} */ item) => item.id === chunkId);
  if (chunk === undefined) {
    throw createOpeningHaltError({ message: `Opening: missing condition chunk ${chunkId} for map ${mapId}`, mapId, chunkId });
  }
  return hexToBytes(chunk.hex);
}

/**
 * @param {any} map
 * @param {any} chunkId
 * @param {any} mapId
 * @returns {Uint8Array}
 */
function functionChunkHex(map, chunkId, mapId) {
  const chunk = map?.functions?.chunks?.find((/** @type {any} */ item) => item.id === chunkId);
  if (chunk === undefined) {
    throw createOpeningHaltError({ message: `Opening: missing function chunk ${chunkId} for map ${mapId}`, mapId, chunkId });
  }
  return hexToBytes(chunk.hex);
}
