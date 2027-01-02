// @ts-check
/** Pack 1 bytecode opcode handlers 0-14. */
import { targetScroll } from '../../../../platform/classic/opening.js';
import { removeItemAll } from '../../../../platform/classic/state.js';
import { toSigned16 } from './shared.js';

// Pack 1 bytecode opcode handlers (opcodes 0..59 + default), extracted
// verbatim from GameSession.execute's switch: each handler runs with the
// session as `s` and a ctx bag, preserving the original entry.pc += 1
// placement inside every arm.
/** @param {any} s @param {any} ctx @returns {any} */
export function execOp0(s, ctx) {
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
export function execOp1(s, ctx) {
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
export function execOp2(s, ctx) {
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
export function execOp3(s, ctx) {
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
export function execOp4(s, ctx) {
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
export function execOp5(s, ctx) {
  const { entry, operands } = ctx;
  s.game.flashlight = operands[0] === 1;
  s.effects.push({ type: 'flashlight', mapId: s.mapId, enabled: s.game.flashlight });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp6(s, ctx) {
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
export function execOp7(s, ctx) {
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
export function execOp8(s, ctx) {
  const { entry } = ctx;
  s.moveCenter(true);
  s.effects.push({ type: 'cursorMove', mapId: s.mapId, kind: 'center', ...s.game.cursor });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp9(s, ctx) {
  const { entry } = ctx;
  s.clearUseData();
  s.game.cursorType = 0;
  if (s.gamePack.id === 1) s.nativeCursorInput?.changeType('examine');
  s.effects.push({ type: 'useClear', mapId: s.mapId });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp10(s, ctx) {
  const { entry, operands } = ctx;
  s.game.cursorVisible = operands[0] === 1;
  s.effects.push({ type: 'cursorShow', mapId: s.mapId, visible: s.game.cursorVisible });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp11(s, ctx) {
  const { entry, operands } = ctx;
  s.game.cursorDefSpd = operands[0];
  s.game.cursorFastSpd = operands[1];
  s.effects.push({ type: 'cursorSpeed', mapId: s.mapId, def: operands[0], fast: operands[1] });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp12(s, ctx) {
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
export function execOp13(s, ctx) {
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
export function execOp14(s, ctx) {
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
