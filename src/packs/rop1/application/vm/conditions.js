// @ts-check
/** Pack 1 condition-code handlers 0-15. */
import { getSwitchEvent, getSwitchChar, getSwitchQuest, condDefaultSw, condUnderSw, setEdgeMap, haveItem } from '../../../../platform/classic/state.js';
import { toSigned8, toSigned16 } from './shared.js';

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
/** @type {any} */
export const CONDITION_HANDLERS = [];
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
