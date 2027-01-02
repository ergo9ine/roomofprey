// @ts-check
/*
 * Canonical LZMA1 raw-stream and LZMA-alone decoder (`E10` §2.2 `DUP-03`).
 *
 * Consolidates the former Pack 5/6 decoders (`src/game/rop5/lzma.js`,
 * `src/render/rop5/lzma.js`, `src/render/rop6/lzma.js`) into one fast
 * `Uint8Array`-backed range coder matching native `LzmaDecode` (`@0x1d2b01`
 * Pack 5 / `@0x1fb565` Pack 6 — byte-identical 648-byte Thumb routines).
 *
 * Preserves all Phase 0 security & correctness fixes:
 * - `BUG-08`: LZMA-alone unknown-size (`0xFFFFFFFFFFFFFFFF`) EOS (`0xFFFFFFFF`)
 *   handling, premature-EOS rejection, and pre-copy `unpackSize`/`maxOut` cap
 *   enforcement (zero 272 B overrun).
 * - `BUG-25`: `litState` includes `prevByte >>> (8 - lc)` when `lc > 0`.
 * - Hot-loop distance calculation uses `((2 | (posSlotSym & 1)) << numDirectBits) >>> 0`.
 */

import { PackError } from './errors.js';

const PROB_INIT = 0x400;
const PROB_MOVE_BITS = 5;
const RANGE_TOP = 0x1000000;

const LEN_NUM_POS_STATES = 1 << 4; // pb <= 4
const POS_SLOT_BITS = 6;
const LEN_TO_POS_STATES = 4;
const MATCH_MIN_LEN = 2;
const DEFAULT_MAX_OUT = 64 * 1024 * 1024;

/** Engine-hardcoded FTT raw LZMA constants (`LzmaDecode` at `0x1d2b01`/`0x1fb565`). */
export const FTT_LZMA_LC = 0;
export const FTT_LZMA_LP = 0;
export const FTT_LZMA_PB = 0;
/** 13-byte LZMA-alone / FTT framing header: `[u8 props][u32 dict][u64 unpackSize]`. */
export const FTT_LZMA_FRAMING_SIZE = 13;

/**
 * @typedef {object} LzmaLayout
 * @property {number} total
 * @property {number} litSize
 * @property {number} isMatch
 * @property {number} isRep
 * @property {number} isRepG0
 * @property {number} isRepG1
 * @property {number} isRepG2
 * @property {number} isRep0Long
 * @property {number} posSlot
 * @property {number} specPos
 * @property {number} align
 * @property {number} lenCoder
 * @property {number} lenLowSize
 * @property {number} lenMidSize
 * @property {number} lenOne
 * @typedef {object} LzmaTraceEvent
 * @property {number} pos
 * @property {string} kind
 * @property {number} len
 * @property {number} dist
 * @property {number} state
 * @property {number} sp
 * @property {string} [sub]
 * @typedef {object} LzmaDecodeConfig
 * @property {number} lc
 * @property {number} lp
 * @property {number} pb
 * @property {number} unpackSize
 * @property {boolean} unknownSize
 * @property {number} maxOut
 * @property {boolean} allowEos
 * @property {boolean} requireZeroFirst
 * @property {((ev: LzmaTraceEvent) => void) | null} [onConstruct]
 * @typedef {object} LzmaCtx
 * @property {Uint16Array} probs
 * @property {Uint8Array} src
 * @property {number} srcLen
 * @property {Int32Array} rc
 * @property {number} lc
 * @property {number} lpMask
 */

/** @param {string} message @param {Record<string, unknown>} [info] @returns {PackError} */
function lzmaError(message, info = {}) {
  return new PackError('LZMA_ERROR', message, { detail: info, info: info || {} });
}

/**
 * Probability-table layout (SDK `LzmaDec` flat `Uint16Array` order).
 * @param {number} lc
 * @param {number} lp
 * @returns {LzmaLayout}
 */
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
  const lenLowSize = LEN_NUM_POS_STATES * 8;
  const lenMidSize = LEN_NUM_POS_STATES * 8;
  const lenHighSize = 1 << 8;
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

/** @param {Uint8Array} out @param {number} needed @param {number} maxOut @returns {Uint8Array} */
function ensureCapacity(out, needed, maxOut) {
  if (needed <= out.length) return out;
  let nextLen = Math.max(out.length, 1024);
  while (nextLen < needed) nextLen *= 2;
  if (nextLen > maxOut) nextLen = maxOut;
  const grown = new Uint8Array(nextLen);
  grown.set(out);
  return grown;
}

/** @param {number} pos @param {number} addLen @param {number} unpackSize @param {boolean} unknownSize @param {number} maxOut @returns {void} */
function checkOutputBounds(pos, addLen, unpackSize, unknownSize, maxOut) {
  if (!unknownSize && pos + addLen > unpackSize) {
    throw lzmaError(
      `lzma: match len ${addLen} at ${pos} overruns declared size ${unpackSize}`,
      { produced: pos, len: addLen, outSize: unpackSize },
    );
  }
  if (pos + addLen > maxOut) {
    throw lzmaError(
      `lzma: match len ${addLen} at ${pos} exceeds cap ${maxOut}`,
      { produced: pos, len: addLen, maxOut },
    );
  }
}

const SIGN_BIT = -2147483648; // 0x80000000 | 0: flips int32 order to uint32 order
const RANGE_TOP_MASK = -16777216; // 0xff000000 | 0: (range & mask) === 0 <=> (range >>> 0) < 0x01000000

/** @param {number} sp @param {number} pos @returns {never} */
function failTruncated(sp, pos) {
  throw lzmaError('lzma: truncated stream in normalize', {
    streamPos: sp,
    needBytes: 1,
    produced: pos,
  });
}

/** @param {LzmaCtx} ctx @param {number} pi @returns {number} */
function decodeBit(ctx, pi) {
  const { probs, src, srcLen, rc } = ctx;
  let range = rc[0];
  let code = rc[1];
  let sp = rc[2];
  const prob = probs[pi];
  const bound = Math.imul(range >>> 11, prob);
  let bit;
  if ((code ^ SIGN_BIT) < (bound ^ SIGN_BIT)) {
    range = bound;
    probs[pi] = prob + ((0x800 - prob) >> PROB_MOVE_BITS);
    bit = 0;
  } else {
    range = (range - bound) | 0;
    code = (code - bound) | 0;
    probs[pi] = prob - (prob >> PROB_MOVE_BITS);
    bit = 1;
  }
  if ((range & RANGE_TOP_MASK) === 0) {
    if (sp >= srcLen) failTruncated(sp, rc[3]);
    range <<= 8;
    code = (code << 8) | src[sp++];
  }
  rc[0] = range;
  rc[1] = code;
  rc[2] = sp;
  return bit;
}

/** @param {LzmaCtx} ctx @param {number} base @param {number} limit @param {number} symInit @returns {number} */
function decodeTree(ctx, base, limit, symInit) {
  const { probs, src, srcLen, rc } = ctx;
  let range = rc[0];
  let code = rc[1];
  let sp = rc[2];
  let m = symInit;
  while (m < limit) {
    const pi = base + m;
    const prob = probs[pi];
    const bound = Math.imul(range >>> 11, prob);
    if ((code ^ SIGN_BIT) < (bound ^ SIGN_BIT)) {
      range = bound;
      probs[pi] = prob + ((0x800 - prob) >> PROB_MOVE_BITS);
      m <<= 1;
    } else {
      range = (range - bound) | 0;
      code = (code - bound) | 0;
      probs[pi] = prob - (prob >> PROB_MOVE_BITS);
      m = (m << 1) | 1;
    }
    if ((range & RANGE_TOP_MASK) === 0) {
      if (sp >= srcLen) failTruncated(sp, rc[3]);
      range <<= 8;
      code = (code << 8) | src[sp++];
    }
  }
  rc[0] = range;
  rc[1] = code;
  rc[2] = sp;
  return m - limit;
}

/** @param {LzmaCtx} ctx @param {number} litBase @param {number} matchByteInit @returns {number} */
function decodeMatchedLiteral(ctx, litBase, matchByteInit) {
  const { probs, src, srcLen, rc } = ctx;
  let range = rc[0];
  let code = rc[1];
  let sp = rc[2];
  let matchByte = matchByteInit;
  let sym = 1;
  while (sym < 0x100) {
    const matchBit = (matchByte >> 7) & 1;
    matchByte = (matchByte << 1) & 0xff;
    const pi = litBase + 0x100 + (matchBit << 8) + sym;
    const prob = probs[pi];
    const bound = Math.imul(range >>> 11, prob);
    let bit;
    if ((code ^ SIGN_BIT) < (bound ^ SIGN_BIT)) {
      range = bound;
      probs[pi] = prob + ((0x800 - prob) >> PROB_MOVE_BITS);
      bit = 0;
    } else {
      range = (range - bound) | 0;
      code = (code - bound) | 0;
      probs[pi] = prob - (prob >> PROB_MOVE_BITS);
      bit = 1;
    }
    if ((range & RANGE_TOP_MASK) === 0) {
      if (sp >= srcLen) failTruncated(sp, rc[3]);
      range <<= 8;
      code = (code << 8) | src[sp++];
    }
    sym = (sym << 1) | bit;
    if (matchBit !== bit) break;
  }
  while (sym < 0x100) {
    const pi = litBase + sym;
    const prob = probs[pi];
    const bound = Math.imul(range >>> 11, prob);
    if ((code ^ SIGN_BIT) < (bound ^ SIGN_BIT)) {
      range = bound;
      probs[pi] = prob + ((0x800 - prob) >> PROB_MOVE_BITS);
      sym <<= 1;
    } else {
      range = (range - bound) | 0;
      code = (code - bound) | 0;
      probs[pi] = prob - (prob >> PROB_MOVE_BITS);
      sym = (sym << 1) | 1;
    }
    if ((range & RANGE_TOP_MASK) === 0) {
      if (sp >= srcLen) failTruncated(sp, rc[3]);
      range <<= 8;
      code = (code << 8) | src[sp++];
    }
  }
  rc[0] = range;
  rc[1] = code;
  rc[2] = sp;
  return sym - 0x100;
}

/** @param {LzmaCtx} ctx @param {number} coderBase @param {number} lenLowSize @param {number} lenLowMidSize @param {number} posState @returns {number} */
function decodeLen(ctx, coderBase, lenLowSize, lenLowMidSize, posState) {
  const { probs, src, srcLen, rc } = ctx;
  let range = rc[0];
  let code = rc[1];
  let sp = rc[2];
  let prob = probs[coderBase];
  let bound = Math.imul(range >>> 11, prob);
  let bit;
  if ((code ^ SIGN_BIT) < (bound ^ SIGN_BIT)) {
    range = bound;
    probs[coderBase] = prob + ((0x800 - prob) >> PROB_MOVE_BITS);
    bit = 0;
  } else {
    range = (range - bound) | 0;
    code = (code - bound) | 0;
    probs[coderBase] = prob - (prob >> PROB_MOVE_BITS);
    bit = 1;
  }
  if ((range & RANGE_TOP_MASK) === 0) {
    if (sp >= srcLen) failTruncated(sp, rc[3]);
    range <<= 8;
    code = (code << 8) | src[sp++];
  }
  let treeBase;
  let limit;
  let baseAdd;
  if (bit === 0) {
    treeBase = coderBase + 2 + (posState << 3);
    limit = 8;
    baseAdd = MATCH_MIN_LEN;
  } else {
    const pi2 = coderBase + 1;
    prob = probs[pi2];
    bound = Math.imul(range >>> 11, prob);
    if ((code ^ SIGN_BIT) < (bound ^ SIGN_BIT)) {
      range = bound;
      probs[pi2] = prob + ((0x800 - prob) >> PROB_MOVE_BITS);
      bit = 0;
    } else {
      range = (range - bound) | 0;
      code = (code - bound) | 0;
      probs[pi2] = prob - (prob >> PROB_MOVE_BITS);
      bit = 1;
    }
    if ((range & RANGE_TOP_MASK) === 0) {
      if (sp >= srcLen) failTruncated(sp, rc[3]);
      range <<= 8;
      code = (code << 8) | src[sp++];
    }
    if (bit === 0) {
      treeBase = coderBase + 2 + lenLowSize + (posState << 3);
      limit = 8;
      baseAdd = 8 + MATCH_MIN_LEN;
    } else {
      treeBase = coderBase + 2 + lenLowMidSize;
      limit = 256;
      baseAdd = 16 + MATCH_MIN_LEN;
    }
  }
  let m = 1;
  while (m < limit) {
    const pi = treeBase + m;
    const p = probs[pi];
    const b = Math.imul(range >>> 11, p);
    if ((code ^ SIGN_BIT) < (b ^ SIGN_BIT)) {
      range = b;
      probs[pi] = p + ((0x800 - p) >> PROB_MOVE_BITS);
      m <<= 1;
    } else {
      range = (range - b) | 0;
      code = (code - b) | 0;
      probs[pi] = p - (p >> PROB_MOVE_BITS);
      m = (m << 1) | 1;
    }
    if ((range & RANGE_TOP_MASK) === 0) {
      if (sp >= srcLen) failTruncated(sp, rc[3]);
      range <<= 8;
      code = (code << 8) | src[sp++];
    }
  }
  rc[0] = range;
  rc[1] = code;
  rc[2] = sp;
  return baseAdd + (m - limit);
}

/** @param {LzmaCtx} ctx @param {number} posSlotBase @param {number} specPosBase @param {number} alignBase @param {number} len @returns {number} */
function decodeDistance(ctx, posSlotBase, specPosBase, alignBase, len) {
  const { probs, src, srcLen, rc } = ctx;
  let range = rc[0];
  let code = rc[1];
  let sp = rc[2];
  const lenState = len < 6 ? len - 2 : 3;
  const slotBase = posSlotBase + (lenState << 6);
  let m = 1;
  while (m < 64) {
    const pi = slotBase + m;
    const prob = probs[pi];
    const bound = Math.imul(range >>> 11, prob);
    if ((code ^ SIGN_BIT) < (bound ^ SIGN_BIT)) {
      range = bound;
      probs[pi] = prob + ((0x800 - prob) >> PROB_MOVE_BITS);
      m <<= 1;
    } else {
      range = (range - bound) | 0;
      code = (code - bound) | 0;
      probs[pi] = prob - (prob >> PROB_MOVE_BITS);
      m = (m << 1) | 1;
    }
    if ((range & RANGE_TOP_MASK) === 0) {
      if (sp >= srcLen) failTruncated(sp, rc[3]);
      range <<= 8;
      code = (code << 8) | src[sp++];
    }
  }
  const posSlotSym = m - 64;
  rc[4] = posSlotSym;
  if (posSlotSym < 4) {
    rc[0] = range;
    rc[1] = code;
    rc[2] = sp;
    return posSlotSym;
  }
  const numDirectBits = (posSlotSym >> 1) - 1;
  let dist = ((2 | (posSlotSym & 1)) << numDirectBits) >>> 0;
  let revBase;
  let revBits;
  if (posSlotSym < 14) {
    revBase = specPosBase + dist - posSlotSym - 1;
    revBits = numDirectBits;
  } else {
    let dres = 0;
    for (let i = 0; i < numDirectBits - 4; i += 1) {
      range >>>= 1;
      code = (code - range) | 0;
      const t = code >> 31;
      code = (code + (range & t)) | 0;
      if (code === range) {
        throw lzmaError('lzma: corrupted direct bits', { produced: rc[3] });
      }
      if ((range & RANGE_TOP_MASK) === 0) {
        if (sp >= srcLen) failTruncated(sp, rc[3]);
        range <<= 8;
        code = (code << 8) | src[sp++];
      }
      dres = (dres << 1) | (t + 1);
    }
    dist = (dist | (dres << 4)) >>> 0;
    revBase = alignBase;
    revBits = 4;
  }
  let rm = 1;
  let rsym = 0;
  for (let i = 0; i < revBits; i += 1) {
    const pi = revBase + rm;
    const prob = probs[pi];
    const bound = Math.imul(range >>> 11, prob);
    if ((code ^ SIGN_BIT) < (bound ^ SIGN_BIT)) {
      range = bound;
      probs[pi] = prob + ((0x800 - prob) >> PROB_MOVE_BITS);
      rm <<= 1;
    } else {
      range = (range - bound) | 0;
      code = (code - bound) | 0;
      probs[pi] = prob - (prob >> PROB_MOVE_BITS);
      rm = (rm << 1) | 1;
      rsym |= 1 << i;
    }
    if ((range & RANGE_TOP_MASK) === 0) {
      if (sp >= srcLen) failTruncated(sp, rc[3]);
      range <<= 8;
      code = (code << 8) | src[sp++];
    }
  }
  rc[0] = range;
  rc[1] = code;
  rc[2] = sp;
  return (dist | rsym) >>> 0;
}

/** @param {LzmaCtx} ctx @param {LzmaLayout} layout @param {Uint32Array} st @param {number} posState @returns {number} */
function decodeRepState(ctx, layout, st, posState) {
  const state = st[0];
  if (decodeBit(ctx, layout.isRepG0 + state) === 0) {
    if (decodeBit(ctx, layout.isRep0Long + (state << 4) + posState) === 0) {
      st[0] = state < 7 ? 9 : 11;
      return 1; // short rep ('rS')
    }
    st[0] = state < 7 ? 8 : 11;
    return 2; // rep0 long ('rG0')
  }
  let dist;
  let tag;
  if (decodeBit(ctx, layout.isRepG1 + state) === 0) {
    dist = st[2];
    tag = 3; // 'rG1'
  } else if (decodeBit(ctx, layout.isRepG2 + state) === 0) {
    dist = st[3];
    st[3] = st[2];
    tag = 4; // 'rG2'
  } else {
    dist = st[4];
    st[4] = st[3];
    st[3] = st[2];
    tag = 5; // 'rG3'
  }
  st[2] = st[1];
  st[1] = dist;
  st[0] = state < 7 ? 8 : 11;
  return tag;
}

const REP_TRACE_SUBS = ['', 'rS', 'rG0', 'rG1', 'rG2', 'rG3'];

/** @param {Uint8Array} src @param {number} startPos @param {boolean} requireZeroFirst @returns {{ code: number, sp: number }} */
function primeRangeCoder(src, startPos, requireZeroFirst) {
  if (startPos + 5 > src.length) {
    throw lzmaError('lzma: truncated stream in prime', {
      streamPos: startPos,
      needBytes: 5,
      produced: 0,
    });
  }
  let code = 0;
  let sp = startPos;
  for (let i = 0; i < 5; i += 1) {
    const b = src[sp++];
    if (requireZeroFirst && i === 0 && b !== 0) {
      throw lzmaError('lzma: stream must start with a zero byte', { streamPos: startPos });
    }
    code = (code << 8) | b;
  }
  return { code, sp };
}

/** @param {Uint8Array} out @param {number} pos @param {number} rep0 @param {number} len @returns {number} */
function copyMatchBytes(out, pos, rep0, len) {
  if (rep0 === 1) {
    out.fill(out[pos - 1], pos, pos + len);
    return pos + len;
  }
  if (rep0 >= len && len >= 16) {
    out.copyWithin(pos, pos - rep0, pos - rep0 + len);
    return pos + len;
  }
  let srcIdx = pos - rep0;
  let cur = pos;
  const endPos = pos + len;
  while (cur < endPos) {
    out[cur++] = out[srcIdx++];
  }
  return cur;
}

/** @param {Uint8Array} out @param {number} pos @param {number} addLen @param {number} unpackSize @param {boolean} unknownSize @param {number} maxOut @returns {Uint8Array} */
function ensureOutSpace(out, pos, addLen, unpackSize, unknownSize, maxOut) {
  if (unknownSize) {
    if (pos + addLen > maxOut) checkOutputBounds(pos, addLen, unpackSize, unknownSize, maxOut);
    if (pos + addLen > out.length) return ensureCapacity(out, pos + addLen, maxOut);
    return out;
  }
  if (pos + addLen > unpackSize) checkOutputBounds(pos, addLen, unpackSize, unknownSize, maxOut);
  return out;
}

/** @param {LzmaCtx} ctx @param {Uint32Array} st @param {Uint8Array} out @param {number} pos @param {number} prevByte @param {((ev: LzmaTraceEvent) => void) | null} onConstruct @returns {number} */
function decodeLiteralByte(ctx, st, out, pos, prevByte, onConstruct) {
  const litBase = (((pos & ctx.lpMask) << ctx.lc) | (ctx.lc ? (prevByte >> (8 - ctx.lc)) : 0)) * 0x300;
  let byte = 0;
  if (st[0] < 7) {
    byte = decodeTree(ctx, litBase, 0x100, 1);
  } else {
    const rep0 = st[1];
    if (rep0 > pos || rep0 === 0) {
      throw lzmaError('lzma: literal match before output start', { produced: pos });
    }
    byte = decodeMatchedLiteral(ctx, litBase, out[pos - rep0]);
  }
  if (onConstruct) emitLitTrace(ctx, st, pos, onConstruct);
  const state = st[0];
  st[0] = state < 4 ? 0 : state < 10 ? state - 3 : state - 6;
  return byte;
}

/** @param {number} rawDist @param {number} pos @param {number} len @param {Uint32Array} st @param {{ allowEos: boolean, unknownSize: boolean, unpackSize: number }} cfg @returns {boolean} */
function handleMatchDist(rawDist, pos, len, st, cfg) {
  if (rawDist === 0xffffffff) {
    if (!cfg.allowEos) throw lzmaError('lzma: zero distance', { produced: pos });
    if (!cfg.unknownSize && pos !== cfg.unpackSize) {
      throw lzmaError(`lzma: premature EOS at ${pos}, expected ${cfg.unpackSize}`, {
        produced: pos,
        outSize: cfg.unpackSize,
      });
    }
    return true;
  }
  const dist = (rawDist + 1) >>> 0;
  if (dist > pos) {
    throw lzmaError('lzma: distance overflow', { produced: pos, dist, len });
  }
  st[4] = st[3];
  st[3] = st[2];
  st[2] = st[1];
  st[1] = dist;
  return false;
}

/** @param {number} srcLen @param {number} unpackSize @param {boolean} unknownSize @param {number} maxOut @returns {number} */
function initialOutSize(srcLen, unpackSize, unknownSize, maxOut) {
  if (!unknownSize) return unpackSize;
  return Math.min(Math.max(4096, srcLen * 4), Math.max(1, maxOut));
}

/** @param {LzmaCtx} ctx @param {Uint32Array} st @param {number} pos @param {((ev: LzmaTraceEvent) => void)} onConstruct @returns {void} */
function emitLitTrace(ctx, st, pos, onConstruct) {
  onConstruct({ pos, kind: 'lit', len: 1, dist: 0, state: st[0], sp: ctx.rc[2] });
}

/** @param {LzmaCtx} ctx @param {Uint32Array} st @param {number} pos @param {number} len @param {((ev: LzmaTraceEvent) => void)} onConstruct @returns {void} */
function emitMatchTrace(ctx, st, pos, len, onConstruct) {
  const isMatch = ctx.rc[5] === 1;
  /** @type {string} */
  let sub;
  if (isMatch) {
    sub = ctx.rc[4] < 4 ? 'mS' : ctx.rc[4] < 14 ? 'mM' : 'mL';
  } else {
    sub = REP_TRACE_SUBS[ctx.rc[6]];
  }
  onConstruct({ pos, kind: isMatch ? 'match' : 'rep', len, dist: st[1], state: st[0], sp: ctx.rc[2], sub });
}

/** @param {Uint8Array} src @param {number} startPos @param {LzmaDecodeConfig} cfg @returns {Uint8Array} */
function decodeCore(src, startPos, cfg) {
  const { lc, lp, pb, unpackSize, unknownSize, maxOut, requireZeroFirst, onConstruct } = cfg;
  const layout = probLayout(lc, lp);
  const probs = new Uint16Array(layout.total);
  probs.fill(PROB_INIT);

  const initialSize = initialOutSize(src.length, unpackSize, unknownSize, maxOut);
  if (initialSize === 0) return new Uint8Array(0);
  /** @type {Uint8Array} */
  let out = new Uint8Array(initialSize);

  const primed = primeRangeCoder(src, startPos, requireZeroFirst);
  const rc = new Int32Array(7); // [range, code, sp, pos, lastPosSlot, traceKindCode, repTag]
  rc[0] = -1;
  rc[1] = primed.code;
  rc[2] = primed.sp;
  const ctx = { probs, src, srcLen: src.length, rc, lc, lpMask: (1 << lp) - 1 };

  // st: [state, rep0, rep1, rep2, rep3]
  const st = new Uint32Array([0, 1, 1, 1, 1]);
  const pbMask = (1 << pb) - 1;
  const isMatchBase = layout.isMatch;
  const isRepBase = layout.isRep;
  const lenCoderBase = layout.lenCoder;
  const repLenCoderBase = layout.lenCoder + layout.lenOne;
  const lenLowSize = layout.lenLowSize;
  const lenLowMidSize = layout.lenLowSize + layout.lenMidSize;
  const posSlotBase = layout.posSlot;
  const specPosBase = layout.specPos;
  const alignBase = layout.align;
  const traceFn = typeof onConstruct === 'function' ? onConstruct : null;
  const posLimit = unknownSize ? Infinity : unpackSize;
  let pos = 0;
  let prevByte = 0;

  for (; pos < posLimit;) {
    rc[3] = pos;
    const posState = pos & pbMask;

    if (decodeBit(ctx, isMatchBase + (st[0] << 4) + posState) === 0) {
      const byte = decodeLiteralByte(ctx, st, out, pos, prevByte, traceFn);
      out = ensureOutSpace(out, pos, 1, unpackSize, unknownSize, maxOut);
      out[pos] = byte;
      prevByte = byte;
      pos += 1;
      continue;
    }

    let len;
    if (decodeBit(ctx, isRepBase + st[0]) === 0) {
      st[0] = st[0] < 7 ? 7 : 10;
      len = decodeLen(ctx, lenCoderBase, lenLowSize, lenLowMidSize, posState);
      const rawDist = decodeDistance(ctx, posSlotBase, specPosBase, alignBase, len);
      if (handleMatchDist(rawDist, pos, len, st, cfg)) break;
      rc[5] = 1;
      rc[6] = 0;
    } else {
      const repTag = decodeRepState(ctx, layout, st, posState);
      len = repTag === 1 ? 1 : decodeLen(ctx, repLenCoderBase, lenLowSize, lenLowMidSize, posState);
      if (st[1] > pos || st[1] === 0) {
        throw lzmaError('lzma: rep distance overflow', { produced: pos, dist: st[1], len });
      }
      rc[5] = 2;
      rc[6] = repTag;
    }
    if (traceFn) emitMatchTrace(ctx, st, pos, len, traceFn);
    out = ensureOutSpace(out, pos, len, unpackSize, unknownSize, maxOut);
    pos = copyMatchBytes(out, pos, st[1], len);
    prevByte = out[pos - 1];
  }
  return unknownSize ? out.slice(0, pos) : out;
}

/**
 * Decode a raw LZMA1 stream (framing already stripped by caller).
 * Matches `LzmaDecode` at `0x1d2b01` / `0x1fb565` (stops at `outSize`, no EOS).
 * @param {Uint8Array} src
 * @param {number} lc
 * @param {number} lp
 * @param {number} pb
 * @param {number} outSize
 * @param {((ev: LzmaTraceEvent) => void)} [onConstruct]
 * @returns {Uint8Array}
 */
export function decodeLzmaRaw(src, lc, lp, pb, outSize, onConstruct) {
  if (!(src instanceof Uint8Array)) {
    throw lzmaError('lzma: input must be a Uint8Array');
  }
  if (!Number.isInteger(outSize) || outSize < 0) {
    throw lzmaError(`lzma: bad outSize ${outSize}`);
  }
  if (lc < 0 || lp < 0 || pb < 0 || lc + lp > 4 || pb > 4) {
    throw lzmaError(`lzma: bad lc/lp/pb ${lc}/${lp}/${pb}`);
  }
  return decodeCore(src, 0, {
    lc,
    lp,
    pb,
    unpackSize: outSize,
    unknownSize: false,
    maxOut: outSize,
    allowEos: false,
    requireZeroFirst: false,
    onConstruct,
  });
}

/**
 * Parse and validate a 13-byte LZMA-alone header.
 * @param {Uint8Array} bytes
 * @param {{ maxOut?: number, expectedProps?: number | null }} [options]
 */
export function parseLzmaAloneHeader(bytes, options = {}) {
  const maxOut = options.maxOut ?? DEFAULT_MAX_OUT;
  const expectedProps = options.expectedProps ?? null;
  if (!(bytes instanceof Uint8Array)) {
    throw lzmaError('lzma: input must be a Uint8Array');
  }
  if (bytes.length < FTT_LZMA_FRAMING_SIZE) {
    throw lzmaError(`lzma: header needs 13 bytes, have ${bytes.length}`);
  }
  const props = bytes[0];
  if (props >= 9 * 5 * 5) {
    throw lzmaError(`lzma: bad props byte ${props}`);
  }
  if (expectedProps !== null && props !== expectedProps) {
    throw lzmaError(`lzma: unexpected props byte ${props}, expected ${expectedProps}`);
  }
  const pb = Math.floor(props / 45);
  const rem = props - pb * 45;
  const lp = Math.floor(rem / 9);
  const lc = rem % 9;
  if (pb > 4) {
    throw lzmaError(`lzma: bad pos bits ${pb}`);
  }
  const dictSize = (bytes[1] | (bytes[2] << 8) | (bytes[3] << 16) | (bytes[4] << 24)) >>> 0;
  if (dictSize < 1) {
    throw lzmaError('lzma: bad dictionary size 0');
  }
  let unpackSize = 0;
  let unknownSize = true;
  for (let i = 0; i < 8; i += 1) {
    if (bytes[5 + i] !== 0xff) unknownSize = false;
    unpackSize += bytes[5 + i] * 2 ** (8 * i);
  }
  if (!unknownSize && unpackSize > maxOut) {
    throw lzmaError(`lzma: declared size ${unpackSize} exceeds cap ${maxOut}`);
  }
  return Object.freeze({ props, lc, lp, pb, dictSize, unpackSize, unknownSize });
}

/**
 * Decompress one LZMA-alone payload (13-byte header + range-coded stream).
 * Accepts either a numeric `maxOut` cap or `{ maxOut, expectedProps }`.
 * @param {Uint8Array} bytes
 * @param {number | { maxOut?: number, expectedProps?: number | null }} [maxOutOrOpts]
 * @returns {Uint8Array}
 */
export function decompressLzmaAlone(bytes, maxOutOrOpts = DEFAULT_MAX_OUT) {
  /** @type {{ maxOut?: number, expectedProps?: number | null }} */
  const opts = typeof maxOutOrOpts === 'number'
    ? { maxOut: maxOutOrOpts }
    : (maxOutOrOpts && typeof maxOutOrOpts === 'object' ? maxOutOrOpts : {});
  const maxOut = opts.maxOut ?? DEFAULT_MAX_OUT;
  const header = parseLzmaAloneHeader(bytes, { maxOut, expectedProps: opts.expectedProps ?? null });
  return decodeCore(bytes, FTT_LZMA_FRAMING_SIZE, {
    lc: header.lc,
    lp: header.lp,
    pb: header.pb,
    unpackSize: header.unpackSize,
    unknownSize: header.unknownSize,
    maxOut,
    allowEos: true,
    requireZeroFirst: true,
    onConstruct: null,
  });
}
