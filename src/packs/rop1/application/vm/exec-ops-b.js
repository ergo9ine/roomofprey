// @ts-check
/** Pack 1 bytecode opcode handlers 15-35. */
import { insertItem, writeNpcSwitch } from '../../../../platform/classic/state.js';
import { TITLE_INITIAL, EFFECT_BASE_X, EFFECT_BASE_Y, EFFECT_DIRECTION } from './constants.js';
import { toSigned8, toSigned16, OP31_MAP4_SITES } from './shared.js';

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp15(s, ctx) {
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
export function execOp16(s, ctx) {
  const { entry } = ctx;
  s.effectImage = null;
  s.effects.push({ type: 'releaseImage', mapId: s.mapId });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp17(s, ctx) {
  const { entry, operands } = ctx;
  const [imageId, mode] = operands;
  s.effectImage = { id: imageId, mode, resource: `u/RPE${imageId}` };
  s.effects.push({ type: 'loadImage', mapId: s.mapId, imageId, mode, resource: `u/RPE${imageId}` });
  s.wait = 'image';
  entry.pc += 1;
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp18(s, ctx) {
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
export function execOp21(s, ctx) {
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
export function execOp22(s, ctx) {
  const { entry, operands } = ctx;
  const minutes = operands[0];
  if (s.gamePack.id === 1) { s.pendingTimerExpiry = false; s.pendingTimerExpiryMapId = null; }
  s.game.timer = { minutes, running: minutes !== 0 };
  s.effects.push({ type: 'timer', mapId: s.mapId, minutes, running: s.game.timer.running });
  entry.pc += 1;
  return 1;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp23(s, ctx) {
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
export function execOp25(s, ctx) {
  const { entry, operands } = ctx;
  s.pendingMapId = operands[0];
  s.effects.push({ type: 'transition', mapId: s.mapId, targetMapId: operands[0] });
  entry.pc += 1;
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp26(s, ctx) {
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
export function execOp27(s, ctx) {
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
export function execOp28(s, ctx) {
  const { entry } = ctx;
  s.game.titleCounter = TITLE_INITIAL;
  s.effects.push({ type: 'title', mapId: s.mapId, counter: TITLE_INITIAL });
  entry.pc += 1;
  s.wait = 'title';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp29(s, ctx) {
  const { entry } = ctx;
  s.effects.push({ type: 'inert', mapId: s.mapId, opcode: 29 });
  entry.pc += 1;
  if (s.gamePack.id === 1 && s.skipping) return 1;
  s.wait = 'yield';
  return 0;
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp30(s, ctx) {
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

/** @param {any} s @param {any} ctx @returns {any} */
export function isOp31Map4Sprite6Move(s, ctx) {
  const { entry, ins, x, y, rawKind, index } = ctx;
  return s.patchEnabled('ROP1-B115') && s.mapId === 4 && rawKind === 4 && index === 6
    && OP31_MAP4_SITES.has(`${entry.id}:${ins.offset}:${x}:${y}`);
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp31(s, ctx) {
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
export function execOp32(s, ctx) {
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
export function execOp33(s, ctx) {
  const { entry, ins, operands } = ctx;
  // Approved ROP1-B141 (S01-01): remap eight map-4/14 op33 kind-4 hides to animated sprites (kind 5).
  // Approved ROP1-B247 (S03-01): remap map-7 F22@39 op33 kind-4 show to animated sprite 0 (kind 5).
  return s._execOp33ObjectShow(entry, ins, operands);
}

/** @param {any} s @param {any} ctx @returns {any} */
export function execOp34(s, ctx) {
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
export function execOp35(s, ctx) {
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
