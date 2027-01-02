// @ts-check
/** Save codec byte helpers (leaf). */
import { PackError } from '../../../../platform/primitives/errors.js';
import { applyRoP2Patch } from '../patches/policy.js';
import { RUN_SAVE_BYTES, PLAYTIME_CLAMP_MS } from './shared.js';
/**
 * @typedef {ReturnType<typeof import('../patches/policy.js').resolveRoP2PatchPolicy>} Rop2Policy
 * @typedef {Uint8Array | ArrayBuffer | number[]} Rop2RecordBytes
 * @typedef {{ name: string, offset: number, width: number, signed: boolean, kind: string, session?: string, cite?: string, allowMinusOne?: boolean, clamp?: number, slots?: number }} Rop2SaveField
 * @typedef {{ options: number[], endings: number[], smsAgreeCount: number }} Rop2OptionProfile
 * @typedef {{ itemSlots: number[], collSwitch: number }} Rop2ItemRecord
 * @typedef {{ row: number, value: number }} Rop2NpcEntry
 */

/* ------------------------------------------------------------ byte helpers -- */

/**
 * @param {any} value candidate record bytes
 * @param {number} size expected byte length
 * @param {string} label record label for errors
 * @returns {Uint8Array} the bytes as a Uint8Array
 */
export function asRecordBytes(value, size, label) {
  if (value instanceof Uint8Array) {
    if (value.length !== size) throw new RangeError(`${label}: record must be exactly ${size} bytes, got ${value.length}`);
    return value;
  }
  if (value instanceof ArrayBuffer) return asRecordBytes(new Uint8Array(value), size, label);
  if (Array.isArray(value)) {
    for (const b of value) {
      if (!Number.isInteger(b) || b < 0 || b > 255) {
        throw new RangeError(`${label}: byte array must hold u8 bytes, got ${String(b)}`);
      }
    }
    return asRecordBytes(Uint8Array.from(value), size, label);
  }
  throw new TypeError(`${label}: expected Uint8Array/ArrayBuffer/byte array, got ${value === null ? 'null' : typeof value}`);
}

/**
 * @param {any} value candidate u8 value
 * @param {string} name field name for the error message
 * @param {number} [dflt] value for absent input
 * @returns {number} validated u8
 */
export function requireU8(value, name, dflt = 0) {
  if (value === undefined || value === null) return dflt;
  if (!Number.isInteger(value) || value < 0 || value > 255) {
    throw new RangeError(`encode: ${name} must be a u8 0..255, got ${String(value)}`);
  }
  return value;
}

/**
 * @param {any} value candidate s8 value
 * @param {string} name field name for the error message
 * @param {number} [dflt] value for absent input
 * @returns {number} validated s8
 */
export function requireS8(value, name, dflt = 0) {
  if (value === undefined || value === null) return dflt;
  if (!Number.isInteger(value) || value < -128 || value > 127) {
    throw new RangeError(`encode: ${name} must be an s8 -128..127, got ${String(value)}`);
  }
  return value;
}

/**
 * @param {any} value candidate u16 value
 * @param {string} name field name for the error message
 * @param {number} [dflt] value for absent input
 * @returns {number} validated u16
 */
export function requireU16(value, name, dflt = 0) {
  if (value === undefined || value === null) return dflt;
  if (!Number.isInteger(value) || value < 0 || value > 0xffff) {
    throw new RangeError(`encode: ${name} must be a u16 0..65535, got ${String(value)}`);
  }
  return value;
}

/**
 * @param {number} b unsigned byte
 * @returns {number} signed 8-bit view
 */
export const sign8 = (b) => (b > 127 ? b - 256 : b);

/** Check whether an `"at"` record holds valid 508-byte run-save data.
 * @param {any} atData candidate record payload
 * @returns {boolean} true when the shape is a plausible 508-byte record
 */
export function hasValidRunSaveData(atData) {
  if (typeof atData === 'string') {
    return atData.length === RUN_SAVE_BYTES * 2 && /^[0-9a-f]+$/i.test(atData);
  }
  if (atData instanceof Uint8Array || Array.isArray(atData)) {
    return atData.length === RUN_SAVE_BYTES;
  }
  if (atData instanceof ArrayBuffer) {
    return atData.byteLength === RUN_SAVE_BYTES;
  }
  return false;
}

/**
 * ROP2-B18: clear the web-only delayed-pickup queue on a run-reset boundary,
 * but ONLY when the state already carries that web property. This pure codec
 * must never mint `pendingBagPickups` on a native-only shape (e.g. an empty
 * `{}` through a non-full `applyLoad` keeps exactly the carry-over keys);
 * the host envelope layer owns creating/installing the property.
 * @param {Record<string, any>} state live session state
 * @returns {void}
 */
export function clearPendingBagPickupsIfPresent(state) {
  if ('pendingBagPickups' in state) state.pendingBagPickups = [];
}

/**
 * @param {string} fieldName clock field name
 * @param {any} value candidate clock word (bigint or number)
 * @param {Rop2Policy | null} policy resolved patch policy
 * @param {string} site patch site label
 * @returns {any} the (possibly clamped) clock word
 */
export function clampClockWord(fieldName, value, policy, site) {
  if (typeof value === 'bigint') {
    if (value < 0n && applyRoP2Patch(policy, 'ROP2-B24', site, { field: fieldName, value: Number(value) })) {
      return 0n;
    }
    return value;
  }
  if (typeof value === 'number' && value < 0
    && applyRoP2Patch(policy, 'ROP2-B24', site, { field: fieldName, value })) {
    return 0;
  }
  return value;
}

/** 0x42ad0: the clamped value is folded back into _lPlayTime 0x419b0 BEFORE
 *  the clearCount==1 rank copy 0x41a50, so the rank slot stores the CLAMP too.
 * @param {any} value candidate playtime word
 * @param {Rop2Policy | null} [policy] resolved patch policy
 * @returns {any} the clamped playtime word
 */
export function clampPlaytime(value, policy = null) {
  if (value === undefined || value === null) return value;
  const floored = clampClockWord('playTimeMs', value, policy, 'GameFrame_PlaytimeForRank:clamp-negative-playtime');
  if (typeof floored === 'bigint') return floored > BigInt(PLAYTIME_CLAMP_MS) ? BigInt(PLAYTIME_CLAMP_MS) : floored;
  return typeof floored === 'number' && floored > PLAYTIME_CLAMP_MS ? PLAYTIME_CLAMP_MS : floored;
}
/**
 * @param {number} lo low byte
 * @param {number} hi high byte
 * @returns {number} signed 16-bit little-endian view
 */
export const sign16 = (lo, hi) => {
  const u = lo | (hi << 8);
  return u > 32767 ? u - 65536 : u;
};

/** UM_Int64ToByte 0x75d5c: base[off+0..3] = lo LE, base[off+4..7] = hi LE.
 * @param {Uint8Array} bytes destination record
 * @param {Rop2SaveField} field i64le field descriptor
 * @param {any} value integer ms count (bigint or number)
 * @param {Rop2Policy | null} [policy] resolved patch policy
 * @returns {void}
 */
function writeI64(bytes, field, value, policy = null) {
  let big;
  if (typeof value === 'bigint') big = value;
  else if (value === undefined || value === null) big = 0n;
  else if (Number.isInteger(value)) big = BigInt(value);
  else throw new TypeError(`encode: ${field.name} must be an integer ms count, got ${String(value)}`);
  if (field.name === 'playTimeMs' || field.name === 'rankTimeMs') {
    big = clampClockWord(field.name, big, policy, 'GameData_SaveGame:clamp-non-negative-clock');
  }
  if (field.clamp !== undefined && big > BigInt(field.clamp)) big = BigInt(field.clamp); // GameFrame_PlaytimeForRank @0x42ad0
  if (!field.signed && big < 0n) throw new RangeError(`encode: ${field.name} must be >= 0, got ${String(value)}`);
  if (big < -(2n ** 63n) || big > 2n ** 63n - 1n) {
    throw new RangeError(`encode: ${field.name} exceeds int64 range: ${String(big)}`);
  }
  let u = big < 0n ? big + 2n ** 64n : big;
  for (let i = 0; i < 8; i += 1) {
    bytes[field.offset + i] = Number(u & 0xffn);
    u >>= 8n;
  }
}

/**
 * @param {Uint8Array} bytes source record
 * @param {Rop2SaveField} field i64le field descriptor
 * @returns {number} decoded signed/unsigned milliseconds
 */
function readI64(bytes, field) {
  let u = 0n;
  for (let i = 7; i >= 0; i -= 1) u = (u << 8n) | BigInt(bytes[field.offset + i]);
  const big = field.signed && u >= 2n ** 63n ? u - 2n ** 64n : u;
  if (big > BigInt(Number.MAX_SAFE_INTEGER) || big < -BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError(`decode: ${field.name} exceeds the safe Number range (corrupt record?)`);
  }
  return Number(big);
}

/**
 * @param {Uint8Array} bytes destination record
 * @param {Rop2SaveField} field bytes field descriptor
 * @param {any} value raw bank bytes
 * @returns {void}
 */
function writeBank(bytes, field, value) {
  if (value === undefined || value === null) return; // native memset(r5,0,0x1fc) already zeroed
  if (!Array.isArray(value) && !(value instanceof Uint8Array)) {
    throw new TypeError(`encode: ${field.name} must be a byte array, got ${typeof value}`);
  }
  if (value.length > field.width) {
    throw new RangeError(`encode: ${field.name} holds ${value.length} bytes, record field is ${field.width} (offset 0x${field.offset.toString(16)})`);
  }
  for (let i = 0; i < value.length; i += 1) {
    let b = value[i];
    if (b === -1 && field.allowMinusOne) b = 0xff; // unset answer-store sentinel
    if (!Number.isInteger(b) || b < 0 || b > 255) {
      throw new RangeError(`encode: ${field.name}[${i}] must be a u8 (or -1 unset), got ${String(value[i])}`);
    }
    bytes[field.offset + i] = b;
  }
}

/**
 * @param {Uint8Array} bytes destination record
 * @param {Rop2SaveField} field field descriptor
 * @param {any} value field value
 * @param {Rop2Policy | null} [policy] resolved patch policy
 * @returns {void}
 */
export function writeField(bytes, field, value, policy = null) {
  switch (field.kind) {
    case 'u8': bytes[field.offset] = requireU8(value, field.name); break;
    case 's8': bytes[field.offset] = requireS8(value, field.name) & 0xff; break;
    case 'u16le': {
      const v = requireU16(value, field.name);
      bytes[field.offset] = v & 0xff;
      bytes[field.offset + 1] = (v >>> 8) & 0xff;
      break;
    }
    case 'i64le': writeI64(bytes, field, value, policy); break;
    case 'bytes': writeBank(bytes, field, value); break;
    default: throw new PackError('ROP2_SAVES', `codec table: unknown kind ${field.kind} for ${field.name}`);
  }
}

/**
 * @param {Uint8Array} bytes source record
 * @param {Rop2SaveField} field field descriptor
 * @returns {any} decoded scalar or byte array
 */
export function readField(bytes, field) {
  switch (field.kind) {
    case 'u8': return bytes[field.offset];
    case 's8': return sign8(bytes[field.offset]);
    case 'u16le': return sign16(bytes[field.offset], bytes[field.offset + 1]) & 0xffff;
    case 'i64le': return readI64(bytes, field);
    case 'bytes': return Array.from(bytes.subarray(field.offset, field.offset + field.width));
    default: throw new PackError('ROP2_SAVES', `codec table: unknown kind ${field.kind} for ${field.name}`);
  }
}
