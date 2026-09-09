/** Bounds-checked little-endian reader shared by the native web resource codecs. */
export class BinaryReader {
  constructor(bytes, label = 'binary', offset = 0) {
    if (!(bytes instanceof Uint8Array)) throw new TypeError('Expected Uint8Array');
    this.bytes = bytes;
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.label = label;
    this.offset = 0;
    this.seek(offset);
  }

  get remaining() { return this.bytes.length - this.offset; }

  require(size) {
    if (!Number.isSafeInteger(size) || size < 0 || size > this.remaining) {
      throw new RangeError(`${this.label}: need ${size} bytes at ${this.offset}, ${this.remaining} remain`);
    }
  }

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
  u32() { this.require(4); const v = this.view.getUint32(this.offset, true); this.offset += 4; return v; }

  take(size) {
    this.require(size);
    const result = this.bytes.subarray(this.offset, this.offset + size);
    this.offset += size;
    return result;
  }
}
