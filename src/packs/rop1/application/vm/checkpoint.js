// @ts-check
/** Room-checkpoint field validation for GameSession.importCheckpoint. */
import { INVENTORY_MAX_SLOTS } from '../../../../platform/classic/state.js';
import { CHECKPOINT_VERSION } from './constants.js';

export function copyCheckpointBytes(/** @type {any} */ value, /** @type {any} */ label) {
  if (!Array.isArray(value)) throw new TypeError(`GameSession.importCheckpoint: ${label} must be an array`);
  for (const byte of value) {
    if (!Number.isInteger(byte) || byte < 0 || byte > 255) {
      throw new RangeError(`GameSession.importCheckpoint: ${label} must hold u8 bytes`);
    }
  }
  return [...value];
}

export function validateCheckpointFields(/** @type {any} */ data) {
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

export function validateCheckpointInventoryAndTimer(/** @type {any} */ data) {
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

export function validateCheckpointTimer(/** @type {any} */ data) {
  if (data.timer === null || typeof data.timer !== 'object'
    || !Number.isInteger(data.timer.minutes) || data.timer.minutes < 0 || data.timer.minutes > 255
    || typeof data.timer.running !== 'boolean') {
    throw new TypeError('GameSession.importCheckpoint: timer must be { minutes u8, running bool }');
  }
}

export function validateCheckpointNpcSwitches(/** @type {any} */ npcSwitches) {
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
