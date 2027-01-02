// @ts-check
/** OpeningSession class: internal state/methods are #private behind preserved accessors. */
import { decodeFunctionChunk, parseConditionChunk } from '../script.js';
import { PackError } from '../../primitives/errors.js';
import { CAMERA_SMOOTH_STEP, MAX_AUTO_STEPS, OPENING_CONDITION_CHUNK, OPENING_MAP_ID, cloneDialogue, cloneOrNull, cloneViewport, computeViewport, createOpeningHaltError, normalizeImageDimensions, normalizeMaps, normalizeSpriteFrames, snapshotStatus, targetScroll } from './shared.js';
import { OPENING_OPCODE_HANDLERS, conditionChunkHex, functionChunkHex } from './opcodes.js';

export class OpeningSession {
  /** @type {any} */ #mapsById;
  /** @type {any} */ #spriteFrames;
  /** @type {any} */ #imageDims;
  /** @type {any} */ #initialClearCount;
  /** @type {any} */ #effects;
  /** @type {any} */ #mapId;
  /** @type {any} */ #funcId;
  /** @type {any} */ #instructions;
  /** @type {any} */ #pc;
  /** @type {any} */ #wait;
  /** @type {any} */ #delayTicks;
  /** @type {any} */ #effectImage;
  /** @type {any} */ #effectSprite;
  /** @type {any} */ #dialogue;
  /** @type {any} */ #black;
  /** @type {any} */ #alpha;
  /** @type {any} */ #camera;
  /** @type {any} */ #cameraTarget;
  /** @type {any} */ #cameraKind;
  /** @type {any} */ #cameraEffOn;
  /** @type {any} */ #cameraPhase;
  /** @type {any} */ #viewport;
  /** @type {any} */ #bgm;
  /** @type {any} */ #fade;
  /** @type {any} */ #popup;
  /** @type {any} */ #eventBytes;
  /** @type {any} */ #keywordBytes;
  /** @type {any} */ #pendingTransition;
  /** @type {any} */ #clearCount;
  /** @type {any} */ #skipping;
  /** @type {any} */ #error;
  /** @returns {any} */ get mapsById() { return this.#mapsById; }
  /** @param {any} value */ set mapsById(value) { this.#mapsById = value; }
  /** @returns {any} */ get spriteFrames() { return this.#spriteFrames; }
  /** @param {any} value */ set spriteFrames(value) { this.#spriteFrames = value; }
  /** @returns {any} */ get imageDims() { return this.#imageDims; }
  /** @param {any} value */ set imageDims(value) { this.#imageDims = value; }
  /** @returns {any} */ get initialClearCount() { return this.#initialClearCount; }
  /** @param {any} value */ set initialClearCount(value) { this.#initialClearCount = value; }
  /** @returns {any} */ get effects() { return this.#effects; }
  /** @param {any} value */ set effects(value) { this.#effects = value; }
  /** @returns {any} */ get mapId() { return this.#mapId; }
  /** @param {any} value */ set mapId(value) { this.#mapId = value; }
  /** @returns {any} */ get funcId() { return this.#funcId; }
  /** @param {any} value */ set funcId(value) { this.#funcId = value; }
  /** @returns {any} */ get instructions() { return this.#instructions; }
  /** @param {any} value */ set instructions(value) { this.#instructions = value; }
  /** @returns {any} */ get pc() { return this.#pc; }
  /** @param {any} value */ set pc(value) { this.#pc = value; }
  /** @returns {any} */ get wait() { return this.#wait; }
  /** @param {any} value */ set wait(value) { this.#wait = value; }
  /** @returns {any} */ get delayTicks() { return this.#delayTicks; }
  /** @param {any} value */ set delayTicks(value) { this.#delayTicks = value; }
  /** @returns {any} */ get effectImage() { return this.#effectImage; }
  /** @param {any} value */ set effectImage(value) { this.#effectImage = value; }
  /** @returns {any} */ get effectSprite() { return this.#effectSprite; }
  /** @param {any} value */ set effectSprite(value) { this.#effectSprite = value; }
  /** @returns {any} */ get dialogue() { return this.#dialogue; }
  /** @param {any} value */ set dialogue(value) { this.#dialogue = value; }
  /** @returns {any} */ get black() { return this.#black; }
  /** @param {any} value */ set black(value) { this.#black = value; }
  /** @returns {any} */ get alpha() { return this.#alpha; }
  /** @param {any} value */ set alpha(value) { this.#alpha = value; }
  /** @returns {any} */ get camera() { return this.#camera; }
  /** @param {any} value */ set camera(value) { this.#camera = value; }
  /** @returns {any} */ get cameraTarget() { return this.#cameraTarget; }
  /** @param {any} value */ set cameraTarget(value) { this.#cameraTarget = value; }
  /** @returns {any} */ get cameraKind() { return this.#cameraKind; }
  /** @param {any} value */ set cameraKind(value) { this.#cameraKind = value; }
  /** @returns {any} */ get cameraEffOn() { return this.#cameraEffOn; }
  /** @param {any} value */ set cameraEffOn(value) { this.#cameraEffOn = value; }
  /** @returns {any} */ get cameraPhase() { return this.#cameraPhase; }
  /** @param {any} value */ set cameraPhase(value) { this.#cameraPhase = value; }
  /** @returns {any} */ get viewport() { return this.#viewport; }
  /** @param {any} value */ set viewport(value) { this.#viewport = value; }
  /** @returns {any} */ get bgm() { return this.#bgm; }
  /** @param {any} value */ set bgm(value) { this.#bgm = value; }
  /** @returns {any} */ get fade() { return this.#fade; }
  /** @param {any} value */ set fade(value) { this.#fade = value; }
  /** @returns {any} */ get popup() { return this.#popup; }
  /** @param {any} value */ set popup(value) { this.#popup = value; }
  /** @returns {any} */ get eventBytes() { return this.#eventBytes; }
  /** @param {any} value */ set eventBytes(value) { this.#eventBytes = value; }
  /** @returns {any} */ get keywordBytes() { return this.#keywordBytes; }
  /** @param {any} value */ set keywordBytes(value) { this.#keywordBytes = value; }
  /** @returns {any} */ get pendingTransition() { return this.#pendingTransition; }
  /** @param {any} value */ set pendingTransition(value) { this.#pendingTransition = value; }
  /** @returns {any} */ get clearCount() { return this.#clearCount; }
  /** @param {any} value */ set clearCount(value) { this.#clearCount = value; }
  /** @returns {any} */ get skipping() { return this.#skipping; }
  /** @param {any} value */ set skipping(value) { this.#skipping = value; }
  /** @returns {any} */ get error() { return this.#error; }
  /** @param {any} value */ set error(value) { this.#error = value; }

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
    this.#mapsById = normalizeMaps(mapsInput);
    this.#spriteFrames = normalizeSpriteFrames(spritesInput);
    this.#imageDims = normalizeImageDimensions(imageDimensions);
    this.#initialClearCount = clearCount;
    this.#effects = [];
    this.#resetView();
  }

  #resetView() {
    this.#mapId = null;
    this.#funcId = null;
    this.#instructions = [];
    this.#pc = 0;
    this.#wait = null;
    this.#delayTicks = 0;
    this.#effectImage = null;
    this.#effectSprite = null;
    this.#dialogue = null;
    this.#black = false;
    this.#alpha = -1;
    this.#camera = { x: 0, y: 0 };
    this.#cameraTarget = null;
    this.#cameraKind = null;
    this.#cameraEffOn = false;
    this.#cameraPhase = null;
    this.#viewport = null;
    this.#bgm = null;
    this.#fade = null;
    this.#popup = null;
    this.#eventBytes = [];
    this.#keywordBytes = [];
    this.#pendingTransition = null;
    this.#clearCount = this.#initialClearCount;
    this.#skipping = false;
    this.#error = null;
  }

  /**
   * Skip-mode control matching GameSession / EventMgr_setSkipEvent 0x37a4c.
   * @param {any} enable
   */
  setSkipEvent(enable) {
    this.#skipping = Boolean(enable);
  }

  /**
   * Start (or restart) NEW GAME: map 105, condition chunk 0.
   * @param {any} [opts]
   */
  startNewGame(opts = {}) {
    const { clearCount } = opts;
    this.#effects = [];
    this.#resetView();
    if (clearCount !== undefined) {
      if (!Number.isInteger(clearCount) || clearCount < 0) {
        throw new TypeError('startNewGame: clearCount must be a non-negative integer');
      }
      this.#clearCount = clearCount;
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
    if (this.#releaseFinishedSprite()) return this.snapshot();
    this.#tickWait();
    // 'dialogue', 'animation' (unfinished) and 'popup' waits ignore ticks.
    return this.snapshot();
  }

  /** Advance the current wait by one tick (sequential branches, not a ladder). */
  #tickWait() {
    if (this.#wait === 'delay') {
      this.#delayTicks -= 1;
      if (this.#delayTicks <= 0) {
        this.#delayTicks = 0;
        this.#wait = null;
        this.#pump();
      }
      return;
    }
    if (this.#wait === 'image' || this.#wait === 'switch') {
      this.#wait = null;
      this.#pump();
      return;
    }
    if (this.#wait === 'camera') {
      this.#progressCamera();
      return;
    }
    if (this.#wait === 'fade') {
      this.#progressFade();
      return;
    }
    if (this.#wait === 'scene') {
      this.#completeTransition();
      return;
    }
    if (this.#wait === null) this.#pump();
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
    const sprite = this.#effectSprite;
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
    if (this.#wait !== 'dialogue') {
      throw new PackError('OPENING_ERROR', `advanceDialogue: not waiting for dialogue (wait=${this.#wait})`);
    }
    this.#dialogue = null;
    this.#wait = null;
    this.#pump();
    return this.snapshot();
  }

  /** User dismisses the keyword acquisition popup; throws when none waits. */
  dismissPopup() {
    this.throwIfBlocked();
    if (this.#wait !== 'popup') {
      throw new PackError('OPENING_ERROR', `dismissPopup: not waiting for popup (wait=${this.#wait})`);
    }
    this.#popup = null;
    this.#wait = null;
    this.#pump();
    return this.snapshot();
  }

  /** Queued host effects since the last drain; clears the queue. */
  drainEffects() {
    const pending = this.#effects;
    this.#effects = [];
    return pending;
  }

  /** Renderer view (deep copy; safe to retain). */
  snapshot() {
    return {
      mapId: this.#mapId,
      funcId: this.#funcId,
      pc: this.#pc,
      status: snapshotStatus(this),
      wait: this.#error !== null ? 'blocked' : this.#wait,
      delayTicks: this.#delayTicks,
      effectImage: cloneOrNull(this.#effectImage),
      effectSprite: cloneOrNull(this.#effectSprite),
      dialogue: cloneDialogue(this.#dialogue),
      black: this.#black,
      alpha: this.#alpha,
      camera: { ...this.#camera },
      cameraTarget: cloneOrNull(this.#cameraTarget),
      cameraKind: this.#cameraKind,
      cameraEffOn: this.#cameraEffOn,
      viewport: cloneViewport(this.#viewport),
      bgm: cloneOrNull(this.#bgm),
      fade: cloneOrNull(this.#fade),
      popup: cloneOrNull(this.#popup),
      switches: { events: [...this.#eventBytes], keywords: [...this.#keywordBytes] },
      pendingTransition: this.#pendingTransition,
      clearCount: this.#clearCount,
      skipping: this.#skipping,
      error: cloneOrNull(this.#error),
    };
  }

  // ---- internals ----

  throwIfBlocked() {
    if (this.#error !== null) {
      throw createOpeningHaltError({ ...this.#error });
    }
  }

  /**
   * @param {any} [opts]
   * @returns {never}
   */
  halt(opts = {}) {
    const { message, mapId = this.#mapId, chunkId = this.#funcId, offset = null, opcode = null, cause } = opts;
    this.#error = { message, mapId, chunkId, offset, opcode };
    this.#wait = 'blocked';
    throw createOpeningHaltError({ message, mapId, chunkId, offset, opcode, cause });
  }

  /**
   * @param {any} mapId
   */
  enterMap(mapId) {
    const map = this.#mapsById.get(mapId);
    if (map === undefined) {
      this.halt({ message: `Opening: unknown map ${mapId}`, mapId, chunkId: null });
    }
    this.#mapId = mapId;
    this.#pc = 0;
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
    const funcId = this.#evaluateEntries(nodes);
    this.#initCamera(map, mapId);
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
    this.#funcId = funcId;
    this.#instructions = instructions;
    this.#pc = 0;
    this.#pump();
  }

  /**
   * Map entry scroll: world-center of the map image, clamped to maxscroll.
   * @param {any} map
   * @param {any} mapId
   */
  #initCamera(map, mapId) {
    const dims = this.#imageDims.get(map.imageId);
    if (dims === undefined) {
      this.halt({ message: `Opening: unknown image dimensions for map ${mapId} image ${map.imageId}`, mapId, chunkId: null });
    }
    this.#viewport = computeViewport(dims.w, dims.h);
    this.#camera = targetScroll(dims.w >> 1, dims.h >> 1, this.#viewport);
    this.#cameraTarget = null;
    this.#cameraKind = null;
    this.#cameraEffOn = false;
    this.#cameraPhase = null;
  }

  #completeTransition() {
    const target = this.#pendingTransition;
    if (target === null || target === undefined) {
      this.halt({ message: `Opening: scene wait with no pending transition (map ${this.#mapId})` });
    }
    this.#pendingTransition = null;
    this.#wait = null;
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
  #evaluateEntries(nodes) {
    /** @type {any[]} */
    const queue = [];
    this.evalList(nodes, queue);
    if (queue.length === 0) {
      this.halt({ message: `Opening: no branch enqueued a function for map ${this.#mapId}`, mapId: this.#mapId, chunkId: OPENING_CONDITION_CHUNK });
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
            message: `Opening: unsupported multi-function queue at map ${this.#mapId} chunk ${OPENING_CONDITION_CHUNK} offset ${node.offset}: ` +
              `function ${queue[0].id} already enqueued, refusing to interleave function ${node.id}`,
            mapId: this.#mapId, chunkId: OPENING_CONDITION_CHUNK, offset: node.offset, opcode: node.id,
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
      this.#bgm = { id: operands[0], enabled: operands[1], stopped: operands[1] === 0 };
      this.#effects.push({ type: 'bgm', mapId: this.#mapId, bgmId: operands[0], enabled: operands[1] });
      return true;
    }
    if (node.code === 7) {
      return this.#clearCount >= operands[0];
    }
    this.halt({
      message: `Opening: unsupported condition code ${node.code} at map ${this.#mapId} chunk ${OPENING_CONDITION_CHUNK} offset ${node.offset}`,
      chunkId: OPENING_CONDITION_CHUNK, offset: node.offset, opcode: node.code,
    });
    return false;
  }

  /** Auto-run immediate instructions until a wait, the end, or the budget. */
  #pump() {
    let steps = 0;
    while (this.#wait === null && this.#pc < this.#instructions.length) {
      if (steps >= MAX_AUTO_STEPS) {
        this.halt({ message: `Opening: instruction budget ${MAX_AUTO_STEPS} exceeded at map ${this.#mapId} chunk ${this.#funcId} pc ${this.#pc}` });
      }
      steps += 1;
      this.execute(this.#instructions[this.#pc]);
    }
  }

  /** tickEffSprite: release a finished mode 0 sprite; resume if it blocked.
   *  Returns true when the release resumed the script (the tick is spent). */
  #releaseFinishedSprite() {
    const sprite = this.#effectSprite;
    if (sprite === null || sprite.mode !== 0) return false;
    if (sprite.counter < sprite.frameCount) return false;
    this.#effectSprite = null;
    this.#effects.push({ type: 'releaseSprite', mapId: this.#mapId, spriteId: sprite.id, seq: sprite.seq });
    if (this.#wait === 'animation') {
      this.#wait = null;
      this.#pump();
      return true;
    }
    return false;
  }

  /** Camera tick (non-skip mode only): direct applies, smooth steps 5px. */
  #progressCamera() {
    if (this.#cameraTarget === null || this.#cameraKind === null) {
      this.halt({ message: `Opening: camera wait with no camera target (map ${this.#mapId})` });
    }
    if (this.#cameraKind === 'direct') {
      if (this.#cameraPhase === 'applied') {
        this.#cameraPhase = null;
        this.#wait = null;
        this.#effects.push({ type: 'cameraDone', mapId: this.#mapId, kind: 'direct', x: this.#camera.x, y: this.#camera.y });
        this.#pump();
        return;
      }
      this.#camera = { ...this.#cameraTarget };
      this.#cameraEffOn = false;
      this.#cameraPhase = 'applied';
      this.#effects.push({ type: 'cameraApplied', mapId: this.#mapId, kind: 'direct', x: this.#camera.x, y: this.#camera.y });
      return;
    }
    if (this.#cameraKind === 'smooth') {
      if (this.#cameraPhase === 'cleared') {
        this.#cameraPhase = null;
        this.#wait = null;
        this.#effects.push({ type: 'cameraDone', mapId: this.#mapId, kind: 'smooth', x: this.#camera.x, y: this.#camera.y });
        this.#pump();
        return;
      }
      const dx = this.#cameraTarget.x - this.#camera.x;
      const dy = this.#cameraTarget.y - this.#camera.y;
      if (dx === 0 && dy === 0) {
        // Only the tick that starts already at the goal clears effOn; the
        // cursor-centering side effect is renderer/host-owned (unmodelled).
        this.#cameraEffOn = false;
        this.#cameraPhase = 'cleared';
        this.#effects.push({ type: 'cameraApplied', mapId: this.#mapId, kind: 'smooth', x: this.#camera.x, y: this.#camera.y });
        return;
      }
      const step = (/** @type {number} */ d) => Math.sign(d) * Math.min(Math.abs(d), CAMERA_SMOOTH_STEP);
      this.#camera = { x: this.#camera.x + step(dx), y: this.#camera.y + step(dy) };
      return;
    }
    this.halt({ message: `Opening: unknown camera kind ${this.#cameraKind} (map ${this.#mapId})` });
  }

  /** tickAlpha: accelerated fade step; the clamp tick holds, next clears. */
  #progressFade() {
    const fade = this.#fade;
    if (fade === null) {
      this.halt({ message: `Opening: fade wait with no fade state (map ${this.#mapId})` });
    }
    if (fade.phase === 'settle') {
      fade.phase = 'done';
      fade.step = 0;
      this.#effects.push({ type: 'fadeDone', mapId: this.#mapId, kind: fade.kind, alpha: fade.alpha });
      this.#wait = null;
      this.#pump();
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
    const byte = this.#keywordBytes[id >> 2] ?? 0;
    return (byte >> ((3 - (id & 3)) * 2)) & 3;
  }

  /**
   * @param {number} id
   * @param {number} value
   */
  writeKeyword(id, value) {
    const index = id >> 2;
    const shift = (3 - (id & 3)) * 2;
    const byte = this.#keywordBytes[index] ?? 0;
    this.#keywordBytes[index] = (byte & ~(3 << shift) | ((value & 3) << shift)) & 0xff;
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
      diag: { chunkId: this.#funcId, offset: ins.offset, opcode: ins.opcode },
    };
    const handler = OPENING_OPCODE_HANDLERS[ins.opcode];
    if (handler) return handler(ctx);
    this.halt({
      message: `Opening: unsupported function opcode ${ins.opcode} at map ${this.#mapId} chunk ${this.#funcId} offset ${ins.offset}`,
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
      this.#wait = 'animation';
      return 0;
    }
    this.halt({ message: `Opening: unsupported sprite mode ${mode} at map ${this.#mapId} chunk ${this.#funcId} offset ${diag.offset}`, ...diag });
    return 0;
  }

  /**
   * @param {any} spriteId
   * @param {any} seq
   * @param {any} diag
   * @returns {any}
   */
  spriteFrameCount(spriteId, seq, diag) {
    const sequences = this.#spriteFrames.get(`s/RCES${spriteId}`);
    if (sequences === undefined) {
      this.halt({ message: `Opening: unknown effect sprite s/RCES${spriteId} at map ${this.#mapId} chunk ${this.#funcId} offset ${diag.offset}`, ...diag });
    }
    const frameCount = sequences[seq];
    if (!Number.isInteger(frameCount)) {
      this.halt({ message: `Opening: effect sprite s/RCES${spriteId} has no sequence ${seq} at map ${this.#mapId} chunk ${this.#funcId} offset ${diag.offset}`, ...diag });
    }
    return frameCount;
  }

  /**
   * @param {any} textId
   * @param {any} diag
   * @returns {any}
   */
  mapString(textId, diag) {
    const map = this.#mapsById.get(this.#mapId);
    const entry = map?.strings?.entries?.find((/** @type {any} */ item) => item.id === textId);
    if (entry === undefined) {
      this.halt({ message: `Opening: unknown string ${textId} at map ${this.#mapId} chunk ${this.#funcId} offset ${diag.offset}`, ...diag });
    }
    return entry.text;
  }
}

// ---- opcode handlers (module-level; each takes the execute ctx bag) ----
