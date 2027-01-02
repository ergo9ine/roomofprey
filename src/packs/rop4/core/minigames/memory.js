// @ts-check
/**
 * Pack-4 `MiniGame` object memory (0x358 bytes, `operator new(0x358)` 0x894d8): the native routines address
 * their state by byte offset from `this`, so the port keeps the same flat little-endian layout and every
 * ported routine reads / writes the same cells (the Unicorn oracle compares the whole object per frame).
 */
export const OBJ_SIZE = 0x358;

/**
 * @param {any} v
 * @returns {any}
 */
export const s8 = (v) => ((v & 0xff) << 24) >> 24;
/**
 * @param {any} v
 * @returns {any}
 */
export const s16 = (v) => ((v & 0xffff) << 16) >> 16;
/**
 * @param {any} v
 * @returns {any}
 */
export const s32 = (v) => v | 0;

export class Mem {
  /**
   * @param {any} size
   */
  constructor(size = OBJ_SIZE) {
    this.b = new Uint8Array(size);
    this.v = new DataView(this.b.buffer);
  }

  /**
   * @param {any} o
   * @returns {any}
   */
  u8(o) { return this.b[o]; }
  /**
   * @param {any} o
   * @returns {any}
   */
  s8(o) { return (this.b[o] << 24) >> 24; }
  /**
   * @param {any} o
   * @param {any} x
   * @returns {any}
   */
  w8(o, x) { this.b[o] = x & 0xff; }
  /**
   * @param {any} o
   * @returns {any}
   */
  u16(o) { return this.v.getUint16(o, true); }
  /**
   * @param {any} o
   * @returns {any}
   */
  s16(o) { return this.v.getInt16(o, true); }
  /**
   * @param {any} o
   * @param {any} x
   * @returns {any}
   */
  w16(o, x) { this.v.setUint16(o, x & 0xffff, true); }
  /**
   * @param {any} o
   * @returns {any}
   */
  s32(o) { return this.v.getInt32(o, true); }
  /**
   * @param {any} o
   * @returns {any}
   */
  u32(o) { return this.v.getUint32(o, true); }
  /**
   * @param {any} o
   * @param {any} x
   * @returns {any}
   */
  w32(o, x) { this.v.setUint32(o, x >>> 0, true); }
  /** Little-endian 64-bit cell as a BigInt (the native long long timers). */
  /**
   * @param {any} o
   * @returns {any}
   */
  s64(o) { return this.v.getBigInt64(o, true); }
  /**
   * @param {any} o
   * @param {any} x
   * @returns {any}
   */
  w64(o, x) { this.v.setBigInt64(o, BigInt.asIntN(64, BigInt(x)), true); }
  /**
   * @param {any} o
   * @param {any} n
   * @param {any} x
   * @returns {any}
   */
  fill(o, n, x) { this.b.fill(x & 0xff, o, o + n); }
  /**
   * @param {any} o
   * @param {any} bytes
   * @returns {any}
   */
  copy(o, bytes) { this.b.set(bytes, o); }
}
