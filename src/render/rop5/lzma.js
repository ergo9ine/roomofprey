/** LZMA1 raw-stream decoder for the ftt asset container (pack 5, Gray City).
 *
 * Engine source of truth: `LzmaDecode @0x1d2b01` in
 * `.analysis/rop5/native/assets/guest/libmyst.original.arm32`, which is the
 * stock LZMA-SDK range coder (`BitPt @0x1d2969`, `BitTreePt @0x1d29dd`,
 * `ReverseBitTreePt @0x1d2a15`, `LiteralPt @0x1d2a51`,
 * `LiteralMatchPt @0x1d2a6d`, `LenPt @0x1d2abd`, `DirectBits @0x1d2921`).
 * Behavioural pins taken from the binary, not from the SDK text:
 * - `code` is primed by folding 5 big-endian bytes (first byte dropped by
 *   the 32-bit shift @0x1d2b36-0x1d2b46); no first-byte-zero check exists.
 * - probabilities init to 0x400 (@0x1d2b18-0x1d2b2a).
 * - the main loop runs `while (produced < outSize)` (@0x1d2bc4-0x1d2bc6):
 *   decode STOPS at outSize; no end-of-stream marker is required (pack
 *   streams routinely yield outSize+1 bytes, e.g. image.png child1).
 * - `dist > pos` fails (@0x1d2bd0 `cmp/bhi`); there is no EOS-marker path.
 * - lc/lp/pb are compile-time constants 0/0/0 (no props input to
 *   LzmaDecode): every pack payload decodes with lc=0,lp=0,pb=0 and the
 *   framing props byte is 0x00 in all 3,480 LZMA children pack-wide.
 *
 * This module still takes (lc, lp, pb) as parameters and implements the
 * general index math, but callers MUST pass the engine's constants unless a
 * payload proves otherwise; `decodeFttLzma` in ftt.js enforces props==0.
 */

const PROB_INIT = 0x400;
const PROB_MOVE_BITS = 5;
const RANGE_TOP = 0x1000000;
const RANGE_SHIFT = 11;

const LEN_NUM_LOW_BITS = 3;
const LEN_NUM_MID_BITS = 3;
const LEN_NUM_HIGH_BITS = 8;
const LEN_NUM_POS_STATES = 1 << 4; // pb <= 4; engine pb = 0
const POS_SLOT_BITS = 6;
const LEN_TO_POS_STATES = 4;
const MATCH_MIN_LEN = 2;
const NUM_STATES = 12;

/** Probability-table layout (SDK LzmaDec order). Returns base offsets. */
function probLayout(lc, lp) {
  const litSize = 0x300 << (lc + lp);
  const isMatch = litSize;
  const isRep = isMatch + 192;
  const isRepG0 = isRep + 12;
  const isRepG1 = isRepG0 + 12;
  const isRepG2 = isRepG1 + 12;
  const isRep0Long = isRepG2 + 12;
  const posSlot = isRep0Long + 192;
  const specPos = posSlot + LEN_TO_POS_STATES * (1 << POS_SLOT_BITS);
  const align = specPos + (128 - 14);
  const lenCoder = align + 16;
  const lenLowSize = LEN_NUM_POS_STATES * (1 << LEN_NUM_LOW_BITS);
  const lenMidSize = LEN_NUM_POS_STATES * (1 << LEN_NUM_MID_BITS);
  const lenHighSize = 1 << LEN_NUM_HIGH_BITS;
  // Choice + Choice2, then Low/Mid/High (SDK CLenDecoder order).
  const lenOne = 2 + lenLowSize + lenMidSize + lenHighSize;
  const total = lenCoder + 2 * lenOne;
  return {
    total,
    litSize,
    isMatch,
    isRep,
    isRepG0,
    isRepG1,
    isRepG2,
    isRep0Long,
    posSlot,
    specPos,
    align,
    lenCoder,
    lenLowSize,
    lenMidSize,
    lenOne,
  };
}

export class LzmaError extends Error {
  constructor(message, info) {
    super(message);
    this.name = 'LzmaError';
    this.info = info || {};
  }
}

/**
 * Decode a raw LZMA1 stream.
 * @param {Uint8Array} src raw stream bytes (range-coded data only; the
 *   caller strips the 13-byte ftt framing).
 * @param {number} lc literal context bits (engine: 0).
 * @param {number} lp literal position bits (engine: 0).
 * @param {number} pb position bits (engine: 0).
 * @param {number} outSize exact output length (engine stops here).
 * @param {(ev: object) => void} [onConstruct] optional per-construct trace
 *   hook (diagnostics only): called with {pos, kind, len, dist, state}
 *   before each literal/match is emitted.
 * @returns {Uint8Array} `outSize` decoded bytes.
 * @throws {LzmaError} on truncation, distance overflow, or any state the
 *   engine's own checks reject.
 */
export function decodeLzmaRaw(src, lc, lp, pb, outSize, onConstruct) {
  if (!Number.isInteger(outSize) || outSize < 0) {
    throw new LzmaError(`lzma: bad outSize ${outSize}`);
  }
  if (lc < 0 || lp < 0 || pb < 0 || lc + lp > 4 || pb > 4) {
    throw new LzmaError(`lzma: bad lc/lp/pb ${lc}/${lp}/${pb}`);
  }
  const L = probLayout(lc, lp);
  const probs = new Uint16Array(L.total);
  probs.fill(PROB_INIT);
  const out = new Uint8Array(outSize);
  if (outSize === 0) return out;

  let sp = 0; // stream position
  let pos = 0; // output position (declared early: `need` names it on failure)
  const need = (n, what) => {
    if (sp + n > src.length) {
      throw new LzmaError(`lzma: truncated stream in ${what}`, {
        streamPos: sp,
        needBytes: n,
        produced: pos,
      });
    }
  };

  // Range-decoder prime: fold 5 bytes big-endian (@0x1d2b36-0x1d2b46).
  need(5, 'prime');
  let range = 0xffffffff;
  let code = 0;
  for (let i = 0; i < 5; i += 1) code = ((code << 8) | src[sp]) >>> 0, sp += 1;

  const normalize = () => {
    if (range < RANGE_TOP) {
      need(1, 'normalize');
      range = (range << 8) >>> 0;
      code = (((code << 8) | src[sp]) >>> 0);
      sp += 1;
    }
  };

  // BitPt @0x1d2969. Returns 0/1 and updates the probability in place.
  const bit = (pi) => {
    normalize();
    const prob = probs[pi];
    const bound = (Math.floor(range / 2048) * prob) >>> 0;
    let b;
    if (code < bound) {
      range = bound;
      probs[pi] = prob + ((0x800 - prob) >> PROB_MOVE_BITS);
      b = 0;
    } else {
      range = (range - bound) >>> 0;
      code = (code - bound) >>> 0;
      probs[pi] = prob - (prob >> PROB_MOVE_BITS);
      b = 1;
    }
    normalize();
    return b;
  };

  // BitTreePt @0x1d29dd.
  const bitTree = (base, numBits) => {
    let m = 1;
    for (let i = 0; i < numBits; i += 1) m = (m << 1) | bit(base + m);
    return m - (1 << numBits);
  };

  // ReverseBitTreePt @0x1d2a15.
  const reverseBitTree = (base, numBits) => {
    let m = 1;
    let sym = 0;
    for (let i = 0; i < numBits; i += 1) {
      const b = bit(base + m);
      m = (m << 1) | b;
      sym |= b << i;
    }
    return sym;
  };

  // DirectBits @0x1d2921.
  const directBits = (numBits) => {
    let res = 0;
    for (let i = 0; i < numBits; i += 1) {
      range >>>= 1;
      code = (code - range) >>> 0;
      const t = (0 - (code >>> 31)) >>> 0; // code>>31 ? 0xffffffff : 0
      code = (code + (range & t)) >>> 0;
      if (code === range) {
        throw new LzmaError('lzma: corrupted direct bits', { produced: pos });
      }
      normalize();
      res = (res << 1) | (t + 1);
    }
    return res >>> 0;
  };

  // LenPt @0x1d2abd.
  const lenBase = (coder) => L.lenCoder + coder * L.lenOne;
  const decodeLen = (coder, posState) => {
    const base = lenBase(coder);
    if (bit(base) === 0) return bitTree(base + 2 + posState * 8, 3);
    if (bit(base + 1) === 0) {
      return 8 + bitTree(base + 2 + L.lenLowSize + posState * 8, 3);
    }
    return 16 + bitTree(base + 2 + L.lenLowSize + L.lenMidSize, 8);
  };

  const pbMask = (1 << pb) - 1;
  const lpMask = (1 << lp) - 1;
  let state = 0;
  let rep0 = 1;
  let rep1 = 1;
  let rep2 = 1;
  let rep3 = 1;
  let prevByte = 0;

  while (pos < outSize) {
    const posState = pos & pbMask;
    if (bit(L.isMatch + (state << 4) + posState) === 0) {
      // Literal.
      const litState = ((pos & lpMask) << lc) >>> 0;
      const litBase = litState * 0x300;
      let sym;
      if (state >= 7) {
        if (rep0 > pos || rep0 === 0) {
          throw new LzmaError('lzma: literal match before output start', { produced: pos });
        }
        let matchByte = out[pos - rep0];
        sym = 1;
        do {
          const matchBit = (matchByte >> 7) & 1;
          matchByte = (matchByte << 1) & 0xff;
          const b = bit(litBase + 0x100 + (matchBit << 8) + sym);
          sym = (sym << 1) | b;
          if (matchBit !== b) {
            while (sym < 0x100) sym = (sym << 1) | bit(litBase + sym);
            break;
          }
        } while (sym < 0x100);
      } else {
        sym = 1;
        while (sym < 0x100) sym = (sym << 1) | bit(litBase + sym);
      }
      const byte = sym - 0x100;
      if (onConstruct) onConstruct({ pos, kind: 'lit', len: 1, dist: 0, state, sp });
      out[pos] = byte;
      prevByte = byte;
      pos += 1;
      // SDK literal state update.
      if (state < 4) state = 0;
      else if (state < 10) state -= 3;
      else state -= 6;
    } else {
      // Match / rep.
      let len;
      let sub = '';
      const isRepKind = bit(L.isRep + state) !== 0;
      if (!isRepKind) {
        state = state < 7 ? 7 : 10;
        len = decodeLen(0, posState) + MATCH_MIN_LEN;
        const lenState = len < 6 ? len - 2 : 3;
        const posSlotSym = bitTree(L.posSlot + lenState * 64, 6);
        sub = `m${posSlotSym < 4 ? 'S' : posSlotSym < 14 ? 'M' : 'L'}`;
        let dist;
        if (posSlotSym < 4) {
          dist = posSlotSym;
        } else {
          const numDirectBits = (posSlotSym >> 1) - 1;
          dist = ((2 | (posSlotSym & 1)) * 2 ** numDirectBits) >>> 0;
          if (posSlotSym < 14) {
            dist = (dist | reverseBitTree(L.specPos + dist - posSlotSym - 1, numDirectBits)) >>> 0;
          } else {
            dist = (dist | (directBits(numDirectBits - 4) << 4)) >>> 0;
            dist = (dist | reverseBitTree(L.align, 4)) >>> 0;
          }
        }
        dist = (dist + 1) >>> 0;
        if (dist > pos) {
          throw new LzmaError('lzma: distance overflow', {
            produced: pos,
            dist,
            len,
          });
        }
        if (dist === 0) {
          throw new LzmaError('lzma: zero distance', { produced: pos });
        }
        rep3 = rep2;
        rep2 = rep1;
        rep1 = rep0;
        rep0 = dist;
      } else {
        if (bit(L.isRepG0 + state) === 0) {
          if (bit(L.isRep0Long + (state << 4) + posState) === 0) {
            state = state < 7 ? 9 : 11;
            len = 1;
            sub = 'rS';
          } else {
            len = decodeLen(1, posState) + MATCH_MIN_LEN;
            state = state < 7 ? 8 : 11;
            sub = 'rG0';
          }
        } else {
          let dist;
          if (bit(L.isRepG1 + state) === 0) {
            dist = rep1;
            sub = 'rG1';
            // NOTE: rep2 is NOT touched on the G1 path (SDK order).
          } else if (bit(L.isRepG2 + state) === 0) {
            dist = rep2;
            rep2 = rep1;
            sub = 'rG2';
          } else {
            dist = rep3;
            rep3 = rep2;
            rep2 = rep1;
            sub = 'rG3';
          }
          rep1 = rep0;
          rep0 = dist;
          len = decodeLen(1, posState) + MATCH_MIN_LEN;
          state = state < 7 ? 8 : 11;
        }
        if (rep0 > pos) {
          throw new LzmaError('lzma: rep distance overflow', {
            produced: pos,
            dist: rep0,
            len,
          });
        }
        if (rep0 === 0) {
          throw new LzmaError('lzma: zero rep distance', { produced: pos });
        }
      }
      if (onConstruct) onConstruct({ pos, kind: isRepKind ? 'rep' : 'match', len, dist: rep0, state, sp, sub });
      if (pos + len > outSize) {
        throw new LzmaError('lzma: match overruns outSize', {
          produced: pos,
          len,
          outSize,
        });
      }
      for (let i = 0; i < len; i += 1) {
        const byte = out[pos - rep0];
        out[pos] = byte;
        pos += 1;
      }
      prevByte = out[pos - 1];
    }
  }
  return out;
}
