// @ts-check
/** Opening opcode handlers over the session context bag. */
import { EFFECT_BASE_X, EFFECT_BASE_Y, EFFECT_DIRECTION, createOpeningHaltError, hexToBytes, targetScroll, toSigned16, toSigned8 } from './shared.js';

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
export const OPENING_OPCODE_HANDLERS = Object.freeze({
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
export function conditionChunkHex(map, chunkId, mapId) {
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
export function functionChunkHex(map, chunkId, mapId) {
  const chunk = map?.functions?.chunks?.find((/** @type {any} */ item) => item.id === chunkId);
  if (chunk === undefined) {
    throw createOpeningHaltError({ message: `Opening: missing function chunk ${chunkId} for map ${mapId}`, mapId, chunkId });
  }
  return hexToBytes(chunk.hex);
}
