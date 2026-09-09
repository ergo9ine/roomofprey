/** RoP5 LZMA1 ("alone" format) decoder.
 *
 * Native ground: leaf codec 6 (`hdr & 0x7f`) decompresses through
 * `fnDecompress2` @0x1c0b4d into `LzmaDecode` @0x1d2b01. The stored payload is
 * a 13-byte header (1 props byte + u32 dict size + u64 unpacked size, the
 * classic LZMA-alone layout: `fnDecompress2` skips 0xd bytes and passes
 * `csize - 0xd` to the decoder) followed by the range-coded stream.
 *
 * This is a dependency-free, from-spec implementation so the browser port and
 * the node tests share one decoder. Every xlsx/slm/gameui leaf output is
 * pinned by sha256 in tests/fixtures/rop5-tables/census.json, cross-checked
 * against an independent oracle (Python's lzma module, FORMAT_ALONE) during
 * development. P5-A (image leaves) and P5-B (script leaves) use the same
 * codec: reuse this module rather than writing a second decoder.
 */

const K_NUM_STATES = 12;
const K_NUM_POS_BITS_MAX = 4;
const K_MATCH_MIN_LEN = 2;
const K_NUM_FULL_DISTANCES = 128;
const K_END_POS_MODEL_INDEX = 14;

/** Range decoder over a byte stream, MSB-first like the native LzmaDecode. */
class RangeDecoder {
  constructor(bytes, pos) {
    this.bytes = bytes;
    this.pos = pos;
    this.range = 0xffffffff;
    this.code = 0;
    for (let i = 0; i < 5; i += 1) {
      const b = this.readByte();
      if (i === 0 && b !== 0) {
        throw new Error('rop5 lzma: stream must start with a zero byte');
      }
      this.code = ((this.code << 8) | b) >>> 0;
    }
  }

  readByte() {
    if (this.pos >= this.bytes.length) {
      throw new Error(`rop5 lzma: truncated stream at input offset ${this.pos}`);
    }
    return this.bytes[this.pos++];
  }

  /** Decode one bit with the 11-bit probability at probs[index]. */
  decodeBit(probs, index) {
    const prob = probs[index];
    const bound = (Math.floor(this.range / 2048) * prob) >>> 0;
    let bit;
    if (this.code < bound) {
      this.range = bound;
      probs[index] = prob + Math.floor((2048 - prob) / 32);
      bit = 0;
    } else {
      this.range = (this.range - bound) >>> 0;
      this.code = (this.code - bound) >>> 0;
      probs[index] = prob - Math.floor(prob / 32);
      bit = 1;
    }
    if ((this.range & 0xff000000) === 0) {
      this.code = ((this.code << 8) | this.readByte()) >>> 0;
      this.range = (this.range << 8) >>> 0;
    }
    return bit;
  }

  decodeDirectBits(numBits) {
    let result = 0;
    for (let i = 0; i < numBits; i += 1) {
      this.range >>>= 1;
      const t = (this.code - this.range) >>> 0;
      const bit = this.range <= this.code ? 1 : 0;
      if (bit === 1) this.code = t;
      result = (result << 1) | bit;
      if ((this.range & 0xff000000) === 0) {
        this.code = ((this.code << 8) | this.readByte()) >>> 0;
        this.range = (this.range << 8) >>> 0;
      }
    }
    return result >>> 0;
  }
}

function makeProbs(n) {
  const p = new Uint16Array(n);
  p.fill(1024);
  return p;
}

function decodeBitTree(rd, probs, numBits, offset) {
  let m = 1;
  for (let i = 0; i < numBits; i += 1) {
    m = (m << 1) | rd.decodeBit(probs, offset + m);
  }
  return m - (1 << numBits);
}

function decodeReverseBitTree(rd, probs, numBits, offset) {
  let m = 1;
  let symbol = 0;
  for (let i = 0; i < numBits; i += 1) {
    const bit = rd.decodeBit(probs, offset + m);
    m = (m << 1) | bit;
    symbol |= bit << i;
  }
  return symbol >>> 0;
}

function decodeLen(rd, choice, low, mid, high, posState) {
  if (rd.decodeBit(choice, 0) === 0) {
    return decodeBitTree(rd, low, 3, posState * 8);
  }
  if (rd.decodeBit(choice, 1) === 0) {
    return 8 + decodeBitTree(rd, mid, 3, posState * 8);
  }
  return 16 + decodeBitTree(rd, high, 8, 0);
}

/**
 * Decompress one LZMA-alone payload (13-byte header + stream).
 *
 * @param {Uint8Array} bytes payload bytes (exactly the stored csize)
 * @param {number} [maxOut] fail-closed cap on output bytes
 * @returns {Uint8Array} decompressed bytes
 */
export function decompressLzmaAlone(bytes, maxOut = 64 * 1024 * 1024) {
  if (!(bytes instanceof Uint8Array)) {
    throw new Error('rop5 lzma: input must be a Uint8Array');
  }
  if (bytes.length < 13) {
    throw new Error(`rop5 lzma: header needs 13 bytes, have ${bytes.length}`);
  }
  const props = bytes[0];
  if (props >= 9 * 5 * 5) {
    throw new Error(`rop5 lzma: bad props byte ${props}`);
  }
  const pb = Math.floor(props / (9 * 5));
  const rem = props - pb * 9 * 5;
  const lp = Math.floor(rem / 9);
  const lc = rem % 9;
  if (pb > K_NUM_POS_BITS_MAX) {
    throw new Error(`rop5 lzma: bad pos bits ${pb}`);
  }
  const dictSize =
    bytes[1] | (bytes[2] << 8) | (bytes[3] << 16) | (bytes[4] * 0x1000000);
  if (dictSize < 1) {
    throw new Error('rop5 lzma: bad dictionary size 0');
  }
  let unpackSize = 0;
  let unknownSize = true;
  for (let i = 0; i < 8; i += 1) {
    if (bytes[5 + i] !== 0xff) unknownSize = false;
    unpackSize += bytes[5 + i] * 2 ** (8 * i);
  }
  if (!unknownSize && unpackSize > maxOut) {
    throw new Error(`rop5 lzma: declared size ${unpackSize} exceeds cap ${maxOut}`);
  }

  const numPosStates = 1 << pb;
  const isMatch = [];
  for (let i = 0; i < K_NUM_STATES; i += 1) isMatch.push(makeProbs(numPosStates));
  const isRep = makeProbs(K_NUM_STATES);
  const isRepG0 = makeProbs(K_NUM_STATES);
  const isRepG1 = makeProbs(K_NUM_STATES);
  const isRepG2 = makeProbs(K_NUM_STATES);
  const isRep0Long = makeProbs(K_NUM_STATES * numPosStates);
  const posSlotDecoder = [];
  for (let i = 0; i < 6; i += 1) posSlotDecoder.push(makeProbs(1 << 6));
  const posDecoders = makeProbs(K_NUM_FULL_DISTANCES - K_END_POS_MODEL_INDEX);
  const posAlignDecoder = makeProbs(1 << 4);
  const lenChoice = makeProbs(2);
  const lenLow = makeProbs(numPosStates << 3);
  const lenMid = makeProbs(numPosStates << 3);
  const lenHigh = makeProbs(1 << 8);
  const repLenChoice = makeProbs(2);
  const repLenLow = makeProbs(numPosStates << 3);
  const repLenMid = makeProbs(numPosStates << 3);
  const repLenHigh = makeProbs(1 << 8);
  const literalProbs = makeProbs(0x300 << (lc + lp));

  const out = [];
  const rd = new RangeDecoder(bytes, 13);
  let state = 0;
  let rep0 = 0;
  let rep1 = 0;
  let rep2 = 0;
  let rep3 = 0;

  while (unknownSize || out.length < unpackSize) {
    if (out.length >= maxOut) {
      throw new Error(`rop5 lzma: output exceeded cap ${maxOut}`);
    }
    const posState = out.length & (numPosStates - 1);
    if (rd.decodeBit(isMatch[state], posState) === 0) {
      // Literal.
      const litState =
        ((out.length & ((1 << lp) - 1)) << lc) |
        ((out.length === 0 ? 0 : out[out.length - 1]) >> (8 - lc));
      const probs = literalProbs;
      const base = 0x300 * litState;
      let symbol = 1;
      if (state >= 7) {
        if (rep0 >= out.length) {
          throw new Error('rop5 lzma: literal match byte out of range');
        }
        let matchByte = out[out.length - rep0 - 1];
        do {
          const matchBit = (matchByte >> 7) & 1;
          matchByte = (matchByte << 1) & 0xff;
          const bit = rd.decodeBit(probs, base + ((1 + matchBit) << 8) + symbol);
          symbol = (symbol << 1) | bit;
          if (matchBit !== bit) {
            while (symbol < 0x100) {
              symbol = (symbol << 1) | rd.decodeBit(probs, base + symbol);
            }
            break;
          }
        } while (symbol < 0x100);
      } else {
        while (symbol < 0x100) {
          symbol = (symbol << 1) | rd.decodeBit(probs, base + symbol);
        }
      }
      out.push(symbol - 0x100);
      // kLiteralNextStates: 0-3 -> 0, 4-6 -> 1-3, 7-9 -> 4-6, 10-11 -> 4-5.
      state = state < 4 ? 0 : state < 10 ? state - 3 : state - 6;
    } else {
      // Match or rep.
      let len;
      if (rd.decodeBit(isRep, state) === 0) {
        rep3 = rep2;
        rep2 = rep1;
        rep1 = rep0;
        len = decodeLen(rd, lenChoice, lenLow, lenMid, lenHigh, posState);
        state = state < 7 ? 7 : 10;
        const posSlot = decodeBitTree(rd, posSlotDecoder[len < 4 ? len : 3], 6, 0);
        let dist;
        if (posSlot < 4) {
          dist = posSlot;
        } else {
          const numDirectBits = (posSlot >> 1) - 1;
          dist = (2 | (posSlot & 1)) << numDirectBits;
          if (posSlot < 14) {
            dist |= decodeReverseBitTree(rd, posDecoders, numDirectBits, dist - posSlot - 1);
          } else {
            dist |= rd.decodeDirectBits(numDirectBits - 4) << 4;
            dist |= decodeReverseBitTree(rd, posAlignDecoder, 4, 0);
          }
        }
        rep0 = dist >>> 0;
        len += K_MATCH_MIN_LEN;
        // NOTE: dictSize is an allocation hint, not a validity bound; the
        // decidable check is dist < emitted length.
        if (rep0 >= out.length) {
          throw new Error(`rop5 lzma: bad distance ${rep0} at out ${out.length}`);
        }
      } else {
        if (rd.decodeBit(isRepG0, state) === 0) {
          if (rd.decodeBit(isRep0Long, state * numPosStates + posState) === 0) {
            state = state < 7 ? 9 : 11;
            if (rep0 >= out.length) {
              throw new Error('rop5 lzma: short rep with empty output');
            }
            out.push(out[out.length - rep0 - 1]);
            continue;
          }
        } else {
          let dist;
          if (rd.decodeBit(isRepG1, state) === 0) {
            // rep1: rotate rep0 <-> rep1 only; rep2 untouched (native
            // LzmaDecode @0x1d2d52 swaps sb/[sp+0x10] and nothing else).
            dist = rep1;
          } else {
            if (rd.decodeBit(isRepG2, state) === 0) {
              dist = rep2;
            } else {
              dist = rep3;
              rep3 = rep2;
            }
            rep2 = rep1;
          }
          rep1 = rep0;
          rep0 = dist;
        }
        len =
          decodeLen(rd, repLenChoice, repLenLow, repLenMid, repLenHigh, posState) +
          K_MATCH_MIN_LEN;
        state = state < 7 ? 8 : 11;
        if (rep0 >= out.length) {
          throw new Error(`rop5 lzma: bad rep distance ${rep0} at out ${out.length}`);
        }
      }
      for (let i = 0; i < len; i += 1) {
        out.push(out[out.length - rep0 - 1]);
      }
    }
  }
  return Uint8Array.from(out);
}
