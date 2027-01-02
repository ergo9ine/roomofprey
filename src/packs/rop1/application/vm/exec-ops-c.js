// @ts-check
/** Pack 1 bytecode opcode handlers 40-59 and the default arm. */
import { VIEWPORT } from '../../../../platform/classic/opening.js';
import {
  setSwitchEvent,
  setSwitchUnder,
  getSwitchChar,
  setSwitchChar,
  setSwitchQuest,
  getSwitchKeyword,
  setSwitchKeyword,
  setSwitchMiniMap,
} from '../../../../platform/classic/state.js';
import { setSwitchEndOn, ENDING_MAX_ID } from '../../../../platform/classic/profile.js';
import { toSigned8 } from './shared.js';

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp40(s, ctx) {
  const { entry } = ctx;
  s.effects.push({ type: 'inert', mapId: s.mapId, opcode: 40 });
  entry.pc += 1;
  if (s.skipping) return 1;
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp41(s, ctx) {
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
export function execOp42(s, ctx) {
  const { entry, ins } = ctx;
  s.effects.push({ type: 'inert', mapId: s.mapId, opcode: ins.opcode });
  entry.pc += 1;
  if (s.skipping) return 1;
  s.wait = 'effect';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp44(s, ctx) {
  const { entry, operands } = ctx;
  return s._execOp44ScreenAlpha(entry, operands);
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp45(s, ctx) {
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
export function execOp45CoverFx(s, ctx) {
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
export function execOp46(s, ctx) {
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
export function execOp47(s, ctx) {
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
export function execOp48(s, ctx) {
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
export function execOp49(s, ctx) {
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
export function execOp50(s, ctx) {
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
export function execOp52(s, ctx) {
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
export function execOp53(s, ctx) {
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
export function execOp54(s, ctx) {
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
export function execOp55(s, ctx) {
  const { entry, operands } = ctx;
  const [eventId, valueRaw] = operands;
  const value = toSigned8(valueRaw);
  setSwitchEvent(s.game, eventId, value);
  s.effects.push({ type: 'eventBit', mapId: s.mapId, eventId, value, set: value === 1 });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp56(s, ctx) {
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
export function execOp57(s, ctx) {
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
export function execOp58(s, ctx) {
  const { entry, operands } = ctx;
  const [questId, valueRaw] = operands;
  const value = toSigned8(valueRaw);
  setSwitchQuest(s.game, questId, value & 3);
  s.effects.push({ type: 'quest', mapId: s.mapId, questId, value });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp59(s, ctx) {
  const { entry, operands } = ctx;
  const [underId, valueRaw] = operands;
  const value = toSigned8(valueRaw);
  setSwitchUnder(s.game, underId, value);
  s.effects.push({ type: 'under', mapId: s.mapId, underId, value, set: value === 1 });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOpDefault(s, ctx) {
  const { entry } = ctx;
  entry.pc += 1;
  if (s.skipping) return 1;
  s.wait = 'yield';
  return 0;
}
