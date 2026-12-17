// @ts-check
/**
 * Canonical pure binary, hex, integer, and rectangle primitives (`E5` §2.3,
 * `E10` §2.2 `DUP-15`). Replaces `src/core/binary.js`.
 */

import { base64ToU8, u8ToBase64 } from './base64.js';

const HEX_CHARS = '0123456789abcdef';

/** Bounds-checked little-endian reader shared by native web resource codecs. */
export class BinaryReader {
  /**
   * @param {Uint8Array} bytes
   * @param {string} [label]
   * @param {number} [offset]
   */
  constructor(bytes, label = 'binary', offset = 0) {
    if (!(bytes instanceof Uint8Array)) throw new TypeError('Expected Uint8Array');
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.label = label;
    this.offset = 0;
    this.seek(offset);
  }

  get remaining() { return this.bytes.length - this.offset; }

  /** @param {number} size @returns {void} */
  require(size) {
    if (!Number.isSafeInteger(size) || size < 0 || size > this.remaining) {
      throw new RangeError(`${this.label}: need ${size} bytes at ${this.offset}, ${this.remaining} remain`);
    }
  }

  /** @param {number} offset @returns {this} */
  seek(offset) {
    if (!Number.isSafeInteger(offset) || offset < 0 || offset > this.bytes.length) {
      throw new RangeError(`${this.label}: invalid offset ${offset}`);
    }
    this.offset = offset;
    return this;
  }

  u8() { this.require(1); return this.view.getUint8(this.offset++); }
  i8() { this.require(1); return this.view.getInt8(this.offset++); }
  u16() { this.require(2); const v = this.view.getUint16(this.offset, true); this.offset += 2; return v; }
  i16() { this.require(2); const v = this.view.getInt16(this.offset, true); this.offset += 2; return v; }
  u32() { this.require(4); const v = this.view.getUint32(this.offset, true); this.offset += 4; return v; }
  i32() { this.require(4); const v = this.view.getInt32(this.offset, true); this.offset += 4; return v; }

  /** @param {number} size @returns {Uint8Array} */
  take(size) {
    this.require(size);
    const result = this.bytes.subarray(this.offset, this.offset + size);
    this.offset += size;
    return result;
  }
}

/**
 * @param {Uint8Array} bytes
 * @param {number} offset
 * @returns {number}
 */
export function readU16LE(bytes, offset) {
  return (bytes[offset] | (bytes[offset + 1] << 8)) & 0xffff;
}

/**
 * @param {Uint8Array} bytes
 * @param {number} offset
 * @returns {number}
 */
export function readS16LE(bytes, offset) {
  const u = readU16LE(bytes, offset);
  return u >= 0x8000 ? u - 0x10000 : u;
}

/**
 * @param {Uint8Array} bytes
 * @param {number} offset
 * @returns {number}
 */
export function readU32LE(bytes, offset) {
  return (
    bytes[offset]
    | (bytes[offset + 1] << 8)
    | (bytes[offset + 2] << 16)
    | (bytes[offset + 3] << 24)
  ) >>> 0;
}

/**
 * @param {Uint8Array} bytes
 * @param {number} offset
 * @returns {number}
 */
export function readS32LE(bytes, offset) {
  return readU32LE(bytes, offset) | 0;
}

/**
 * @param {Uint8Array} bytes
 * @param {number} offset
 * @returns {number}
 */
export function readU16BE(bytes, offset) {
  return ((bytes[offset] << 8) | bytes[offset + 1]) & 0xffff;
}

/**
 * @param {Uint8Array} bytes
 * @param {number} offset
 * @returns {number}
 */
export function readU32BE(bytes, offset) {
  return (
    (bytes[offset] << 24)
    | (bytes[offset + 1] << 16)
    | (bytes[offset + 2] << 8)
    | bytes[offset + 3]
  ) >>> 0;
}

/**
 * Decode an even-length hexadecimal string into a `Uint8Array`.
 * @param {string | null | undefined} hex
 * @returns {Uint8Array}
 */
export function hexToBytes(hex) {
  const s = String(hex ?? '').trim();
  if (s.length === 0) return new Uint8Array(0);
  if (s.length % 2 !== 0 || /[^0-9a-fA-F]/.test(s)) {
    throw new RangeError(`binary: invalid hex string of length ${s.length}`);
  }
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(s.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * Encode a `Uint8Array` as lowercase hexadecimal text.
 * @param {Uint8Array | unknown} bytes
 * @returns {string}
 */
export function bytesToHex(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(0);
  let out = '';
  for (let i = 0; i < u8.length; i += 1) {
    const b = u8[i];
    out += HEX_CHARS[b >>> 4] + HEX_CHARS[b & 0x0f];
  }
  return out;
}

/**
 * @param {number | string} n
 * @returns {string}
 */
export function pad2(n) {
  return String(n).padStart(2, '0');
}

/**
 * Half-open rectangle containment test `[x, x+w) x [y, y+h)`.
 * @param {number} x
 * @param {number} y
 * @param {{ x: number, y: number, w: number, h: number } | null | undefined} rect
 * @returns {boolean}
 */
export function inRect(x, y, rect) {
  if (!rect) return false;
  return x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

export { base64ToU8 as b64ToU8, u8ToBase64 as u8ToB64 };
