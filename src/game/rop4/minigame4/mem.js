/**
 * Pack-4 `MiniGame` object memory (0x358 bytes, `operator new(0x358)` @0x894d8): the native routines address
 * their state by byte offset from `this`, so the port keeps the same flat little-endian layout and every
 * ported routine reads / writes the same cells (the Unicorn oracle compares the whole object per frame).
 */
export const OBJ_SIZE = 0x358;

export const s8 = (v) => ((v & 0xff) << 24) >> 24;
export const s16 = (v) => ((v & 0xffff) << 16) >> 16;
export const s32 = (v) => v | 0;

export class Mem {
  constructor(size = OBJ_SIZE) {
    this.b = new Uint8Array(size);
    this.v = new DataView(this.b.buffer);
  }

  u8(o) { return this.b[o]; }
  s8(o) { return (this.b[o] << 24) >> 24; }
  w8(o, x) { this.b[o] = x & 0xff; }
  u16(o) { return this.v.getUint16(o, true); }
  s16(o) { return this.v.getInt16(o, true); }
  w16(o, x) { this.v.setUint16(o, x & 0xffff, true); }
  s32(o) { return this.v.getInt32(o, true); }
  u32(o) { return this.v.getUint32(o, true); }
  w32(o, x) { this.v.setUint32(o, x >>> 0, true); }
  /** Little-endian 64-bit cell as a BigInt (the native long long timers). */
  s64(o) { return this.v.getBigInt64(o, true); }
  w64(o, x) { this.v.setBigInt64(o, BigInt.asIntN(64, BigInt(x)), true); }
  fill(o, n, x) { this.b.fill(x & 0xff, o, o + n); }
  copy(o, bytes) { this.b.set(bytes, o); }
}
