// @ts-check
/**
 * Pure-JS PNG -> Image565 decoder (browser-safe, zero Node/DOM, zero imports).
 *
 * Decodes 8-bit non-interlaced PNGs (colorType 2 RGB, 3 indexed+PLTE,
 * 6 RGBA) with RFC 1951 stored/fixed/dynamic Huffman inflate, PNG filters
 * 0..4, PLTE/tRNS expansion, and optional gAMA recording (gAMA is ignored
 * natively, mirroring the original decoder). Conversion to frozen
 * Image565 words is pack-agnostic: callers pass explicit
 * `preserveAlpha` / `restoreOpaqueBlack` / `kind` flags (see
 * `decodePngToImage565` and `decodePngToImage565WithMeta`), so any pack
 * can gate its own alpha policy without duplicating decoder logic.
 */

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** @type {Record<number, number>} */
const BPP_BY_COLOR_TYPE = { 2: 3, 3: 1, 6: 4 };
const SUPPORTED_COLOR_TYPES = new Set([2, 3, 6]);
const MAGENTA_565 = 0xf81f;

const LEN_BASE = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31,
  35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258,
];
const LEN_EXTRA = [
  0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2,
  3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0,
];
const DIST_BASE = [
  1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193,
  257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577,
];
const DIST_EXTRA = [
  0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6,
  7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13,
];
const CL_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

/**
 * Throw the canonical png565 error.
 *
 * @param {string} message
 * @returns {never}
 */
function fail(message) {
  throw new Error(`png565: ${message}`);
}

/**
 * Pack 8-bit RGB channels into an RGB565 word.
 *
 * @param {number} r red channel (0..255)
 * @param {number} g green channel (0..255)
 * @param {number} b blue channel (0..255)
 * @returns {number} RGB565 word
 */
export function packRgb565(r, g, b) {
  return (((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3)) & 0xffff;
}

/**
 * True iff `value` is a non-null object with `kind === 'rop1-image565'` or
 * `kind === 'image565'`, non-negative integer `width`/`height`, and
 * `words`/`alpha` typed arrays of length `width * height`.
 *
 * @param {{ kind: string, width: number, height: number, words: Uint16Array, alpha: Uint8Array }} value
 * @returns {boolean}
 */
export function isImage565(value) {
  if (value === null || typeof value !== 'object') return false;
  if (value.kind !== 'rop1-image565' && value.kind !== 'image565') return false;
  if (!Number.isInteger(value.width) || !Number.isInteger(value.height)) return false;
  if (value.width < 0 || value.height < 0) return false;
  const pixels = value.width * value.height;
  return value.words instanceof Uint16Array && value.words.length === pixels
    && value.alpha instanceof Uint8Array && value.alpha.length === pixels;
}

/**
 * Read a big-endian u32 at `offset`.
 *
 * @param {Uint8Array} data
 * @param {number} offset
 * @returns {number}
 */
function readU32BE(data, offset) {
  return (data[offset] * 2 ** 24 + data[offset + 1] * 2 ** 16
    + data[offset + 2] * 2 ** 8 + data[offset + 3]) >>> 0;
}

/**
 * Read a big-endian u16 at `offset`.
 *
 * @param {Uint8Array} data
 * @param {number} offset
 * @returns {number}
 */
function readU16BE(data, offset) {
  return (data[offset] << 8) | data[offset + 1];
}

/**
 * Validate the 8-byte PNG signature.
 *
 * @param {Uint8Array} data
 * @returns {void}
 */
function validateSignature(data) {
  if (data.length < PNG_SIGNATURE.length) fail('missing PNG signature');
  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (data[i] !== PNG_SIGNATURE[i]) fail('missing PNG signature');
  }
}

/**
 * @returns {{ width: number, height: number, bitDepth: number, colorType: number, palette: Uint8Array | null, trns: Uint8Array | null, hasGamma: boolean, idatParts: Uint8Array[], seenIhdr: boolean, seenIend: boolean }}
 */
function createChunkState() {
  return {
    width: 0,
    height: 0,
    bitDepth: 0,
    colorType: 0,
    palette: null,
    trns: null,
    hasGamma: false,
    idatParts: [],
    seenIhdr: false,
    seenIend: false,
  };
}

/**
 * Read one chunk header at `offset` (bounds-checked).
 *
 * @param {Uint8Array} data
 * @param {number} offset
 * @returns {{ kind: string, length: number, end: number }}
 */
function readChunk(data, offset) {
  if (offset + 8 > data.length) fail('truncated chunk header');
  const length = readU32BE(data, offset);
  const kind = String.fromCharCode(data[offset + 4], data[offset + 5], data[offset + 6], data[offset + 7]);
  const end = offset + 12 + length;
  if (end > data.length) fail(`truncated ${kind} chunk`);
  return { kind, length, end };
}

/**
 * Validate and record the IHDR payload (13 bytes, 8-bit, non-interlaced).
 *
 * @param {ReturnType<typeof createChunkState>} state
 * @param {Uint8Array} payload
 * @returns {void}
 */
function applyIhdr(state, payload) {
  if (payload.length !== 13) fail('invalid IHDR length');
  state.width = readU32BE(payload, 0);
  state.height = readU32BE(payload, 4);
  state.bitDepth = payload[8];
  state.colorType = payload[9];
  if (state.width === 0 || state.height === 0) fail('invalid zero dimension');
  if (state.bitDepth !== 8) fail(`unsupported bitDepth ${state.bitDepth}`);
  if (!SUPPORTED_COLOR_TYPES.has(state.colorType)) fail(`unsupported colorType ${state.colorType}`);
  if (payload[10] !== 0 || payload[11] !== 0) fail('unsupported compression/filter method');
  if (payload[12] !== 0) fail('unsupported interlaced PNG');
  state.seenIhdr = true;
}

/**
 * Fold one chunk payload into the parse state.
 *
 * @param {ReturnType<typeof createChunkState>} state
 * @param {string} kind
 * @param {Uint8Array} payload
 * @returns {void}
 */
function handleChunk(state, kind, payload) {
  if (kind === 'IHDR') {
    applyIhdr(state, payload);
    return;
  }
  if (kind === 'PLTE') {
    state.palette = payload.slice();
    return;
  }
  if (kind === 'tRNS') {
    state.trns = payload.slice();
    return;
  }
  if (kind === 'gAMA') {
    state.hasGamma = true;
    return;
  }
  if (kind === 'IDAT') state.idatParts.push(payload);
}

/**
 * Require IHDR/IEND/IDAT (and PLTE for indexed images) after the scan.
 *
 * @param {ReturnType<typeof createChunkState>} state
 * @returns {void}
 */
function validateChunkState(state) {
  if (!state.seenIhdr) fail('missing IHDR chunk');
  if (!state.seenIend) fail('missing IEND chunk');
  if (state.idatParts.length === 0) fail('missing IDAT chunk');
  if (state.colorType === 3 && state.palette === null) fail('missing PLTE chunk');
}

/**
 * Parse all PNG chunks (signature, bounds, IHDR, IEND trailing bytes).
 *
 * @param {Uint8Array} data
 * @returns {ReturnType<typeof createChunkState>}
 */
function parsePngChunks(data) {
  validateSignature(data);
  const state = createChunkState();
  let offset = PNG_SIGNATURE.length;
  while (offset < data.length) {
    const chunk = readChunk(data, offset);
    const payload = data.subarray(offset + 8, offset + 8 + chunk.length);
    handleChunk(state, chunk.kind, payload);
    if (chunk.kind === 'IEND') {
      if (chunk.end !== data.length) fail('trailing bytes after IEND');
      state.seenIend = true;
      break;
    }
    offset = chunk.end;
  }
  validateChunkState(state);
  return state;
}

/**
 * Concatenate IDAT payloads into one zlib stream.
 *
 * @param {Uint8Array[]} idatParts
 * @returns {Uint8Array}
 */
function concatIdats(idatParts) {
  if (idatParts.length === 1) return idatParts[0];
  const joined = new Uint8Array(idatParts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of idatParts) {
    joined.set(part, at);
    at += part.length;
  }
  return joined;
}

/**
 * Build a bit-reversed Huffman lookup table from code lengths.
 *
 * @param {Uint8Array} lengths
 * @returns {{ table: Uint32Array, maxBits: number, mask: number }}
 */
function buildHuffman(lengths) {
  let maxBits = 1;
  for (let i = 0; i < lengths.length; i += 1) {
    if (lengths[i] > maxBits) maxBits = lengths[i];
  }
  const blCount = new Uint16Array(maxBits + 1);
  for (let i = 0; i < lengths.length; i += 1) {
    if (lengths[i] > 0) blCount[lengths[i]] += 1;
  }
  const nextCode = new Uint16Array(maxBits + 1);
  let code = 0;
  for (let bits = 1; bits <= maxBits; bits += 1) {
    code = (code + blCount[bits - 1]) << 1;
    nextCode[bits] = code;
  }
  const size = 1 << maxBits;
  const table = new Uint32Array(size);
  for (let sym = 0; sym < lengths.length; sym += 1) {
    const len = lengths[sym];
    if (len === 0) continue;
    let c = nextCode[len];
    nextCode[len] += 1;
    let rev = 0;
    for (let b = 0; b < len; b += 1) {
      rev = (rev << 1) | (c & 1);
      c >>>= 1;
    }
    const entry = (sym << 8) | len;
    for (let fill = rev; fill < size; fill += 1 << len) table[fill] = entry;
  }
  return { table, maxBits, mask: size - 1 };
}

const FIXED_HUFFMAN = Object.freeze((() => {
  const litLens = new Uint8Array(288);
  litLens.fill(8, 0, 144);
  litLens.fill(9, 144, 256);
  litLens.fill(7, 256, 280);
  litLens.fill(8, 280, 288);
  const distLens = new Uint8Array(32);
  distLens.fill(5);
  return { lit: buildHuffman(litLens), dist: buildHuffman(distLens) };
})());

/**
 * Adler-32 of `buf`.
 *
 * @param {Uint8Array} buf
 * @returns {number}
 */
function adler32Bytes(buf) {
  let a = 1;
  let b = 0;
  for (let i = 0; i < buf.length; i += 1) {
    a = (a + buf[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

/**
 * Validate the zlib header; returns the deflate end position (excl. Adler).
 *
 * @param {Uint8Array} zlibBytes
 * @returns {number}
 */
function validateZlibHeader(zlibBytes) {
  if (zlibBytes.length < 6) fail('truncated zlib stream');
  const cmf = zlibBytes[0];
  const flg = zlibBytes[1];
  if ((cmf & 0x0f) !== 8) fail('unsupported zlib header');
  if ((cmf >> 4) > 7) fail('unsupported zlib header');
  if ((((cmf << 8) | flg) % 31) !== 0) fail('unsupported zlib header');
  if ((flg & 0x20) !== 0) fail('unsupported zlib header');
  return zlibBytes.length - 4;
}

/**
 * Pull up to `need` bits into the inflate bit buffer.
 *
 * @param {{ data: Uint8Array, endPos: number, pos: number, bitBuf: number, bitCount: number }} state
 * @param {number} need
 * @returns {void}
 */
function pullBits(state, need) {
  while (state.bitCount < need && state.pos < state.endPos) {
    state.bitBuf |= state.data[state.pos] << state.bitCount;
    state.pos += 1;
    state.bitCount += 8;
  }
}

/**
 * Read `count` bits (LSB-first) from the inflate bit buffer.
 *
 * @param {{ data: Uint8Array, endPos: number, pos: number, bitBuf: number, bitCount: number }} state
 * @param {number} count
 * @returns {number}
 */
function readBits(state, count) {
  if (count === 0) return 0;
  pullBits(state, count);
  if (state.bitCount < count) fail('truncated deflate bits');
  const value = state.bitBuf & ((1 << count) - 1);
  state.bitBuf >>>= count;
  state.bitCount -= count;
  return value;
}

/**
 * Decode one Huffman symbol.
 *
 * @param {{ data: Uint8Array, endPos: number, pos: number, bitBuf: number, bitCount: number }} state
 * @param {{ table: Uint32Array, maxBits: number, mask: number }} huff
 * @returns {number}
 */
function decodeSymbol(state, huff) {
  pullBits(state, huff.maxBits);
  const entry = huff.table[state.bitBuf & huff.mask];
  const length = entry & 0xff;
  if (length === 0) fail('invalid huffman code');
  if (length > state.bitCount) fail('invalid huffman code');
  state.bitBuf >>>= length;
  state.bitCount -= length;
  return entry >>> 8;
}

/**
 * Decode a stored (uncompressed) deflate block.
 *
 * @param {{ data: Uint8Array, endPos: number, pos: number, bitBuf: number, bitCount: number, out: Uint8Array, outPos: number, expectedLength: number }} state
 * @returns {void}
 */
function decodeStoredBlock(state) {
  state.bitBuf = 0;
  state.bitCount = 0;
  if (state.pos + 4 > state.endPos) fail('truncated stored block');
  const len = state.data[state.pos] | (state.data[state.pos + 1] << 8);
  const nlen = state.data[state.pos + 2] | (state.data[state.pos + 3] << 8);
  state.pos += 4;
  if (((len ^ 0xffff) & 0xffff) !== nlen) fail('invalid stored block');
  if (state.pos + len > state.endPos) fail('invalid stored block');
  if (state.outPos + len > state.expectedLength) fail('deflate overflow');
  state.out.set(state.data.subarray(state.pos, state.pos + len), state.outPos);
  state.pos += len;
  state.outPos += len;
}

/**
 * Read a repeat count for code-length symbols 16/17/18.
 *
 * @param {{ data: Uint8Array, endPos: number, pos: number, bitBuf: number, bitCount: number }} state
 * @param {number} symbol
 * @returns {number}
 */
function readRepeatCount(state, symbol) {
  if (symbol === 16) return 3 + readBits(state, 2);
  if (symbol === 17) return 3 + readBits(state, 3);
  return 11 + readBits(state, 7);
}

/**
 * Apply one repeat code-length symbol; returns the repeat count.
 *
 * @param {{ data: Uint8Array, endPos: number, pos: number, bitBuf: number, bitCount: number }} state
 * @param {Uint8Array} lengths
 * @param {number} index
 * @param {number} symbol
 * @returns {number}
 */
function fillCodeLengths(state, lengths, index, symbol) {
  if (symbol === 16 && index === 0) fail('invalid repeat length');
  const count = readRepeatCount(state, symbol);
  if (index + count > lengths.length) fail('code length overflow');
  const value = symbol === 16 ? lengths[index - 1] : 0;
  for (let repeat = 0; repeat < count; repeat += 1) lengths[index + repeat] = value;
  return count;
}

/**
 * Decode `total` literal/distance code lengths via the code-length Huffman.
 *
 * @param {{ data: Uint8Array, endPos: number, pos: number, bitBuf: number, bitCount: number }} state
 * @param {{ table: Uint32Array, maxBits: number, mask: number }} clHuff
 * @param {number} total
 * @returns {Uint8Array}
 */
function readDynamicCodeLengths(state, clHuff, total) {
  const lengths = new Uint8Array(total);
  let index = 0;
  while (index < total) {
    const symbol = decodeSymbol(state, clHuff);
    if (symbol < 16) {
      lengths[index] = symbol;
      index += 1;
    } else {
      index += fillCodeLengths(state, lengths, index, symbol);
    }
  }
  return lengths;
}

/**
 * Read dynamic Huffman tables for one compressed block.
 *
 * @param {{ data: Uint8Array, endPos: number, pos: number, bitBuf: number, bitCount: number }} state
 * @returns {{ lit: { table: Uint32Array, maxBits: number, mask: number }, dist: { table: Uint32Array, maxBits: number, mask: number } }}
 */
function readDynamicHuffman(state) {
  const litCount = readBits(state, 5) + 257;
  const distCount = readBits(state, 5) + 1;
  const clCount = readBits(state, 4) + 4;
  const clLengths = new Uint8Array(19);
  for (let i = 0; i < clCount; i += 1) clLengths[CL_ORDER[i]] = readBits(state, 3);
  const clHuff = buildHuffman(clLengths);
  const allLengths = readDynamicCodeLengths(state, clHuff, litCount + distCount);
  return {
    lit: buildHuffman(allLengths.subarray(0, litCount)),
    dist: buildHuffman(allLengths.subarray(litCount)),
  };
}

/**
 * Copy one backreference match into the output.
 *
 * @param {{ data: Uint8Array, endPos: number, pos: number, bitBuf: number, bitCount: number, out: Uint8Array, outPos: number, expectedLength: number }} state
 * @param {{ table: Uint32Array, maxBits: number, mask: number }} distHuff
 * @param {number} lengthSymbol
 * @returns {void}
 */
function copyMatch(state, distHuff, lengthSymbol) {
  const lengthIndex = lengthSymbol - 257;
  if (lengthIndex >= LEN_BASE.length) fail('invalid length symbol');
  const length = LEN_BASE[lengthIndex] + readBits(state, LEN_EXTRA[lengthIndex]);
  const distSymbol = decodeSymbol(state, distHuff);
  if (distSymbol >= DIST_BASE.length) fail('invalid distance symbol');
  const dist = DIST_BASE[distSymbol] + readBits(state, DIST_EXTRA[distSymbol]);
  if (dist > state.outPos) fail('invalid backreference');
  if (state.outPos + length > state.expectedLength) fail('deflate overflow');
  for (let k = 0; k < length; k += 1) {
    state.out[state.outPos] = state.out[state.outPos - dist];
    state.outPos += 1;
  }
}

/**
 * Decode literals/matches until the end-of-block symbol.
 *
 * @param {{ data: Uint8Array, endPos: number, pos: number, bitBuf: number, bitCount: number, out: Uint8Array, outPos: number, expectedLength: number }} state
 * @param {{ lit: { table: Uint32Array, maxBits: number, mask: number }, dist: { table: Uint32Array, maxBits: number, mask: number } }} huff
 * @returns {void}
 */
function decodeCompressedBlock(state, huff) {
  for (;;) {
    const symbol = decodeSymbol(state, huff.lit);
    if (symbol < 256) {
      if (state.outPos >= state.expectedLength) fail('deflate overflow');
      state.out[state.outPos] = symbol;
      state.outPos += 1;
    } else if (symbol === 256) {
      return;
    } else {
      copyMatch(state, huff.dist, symbol);
    }
  }
}

/**
 * Decode one deflate block; returns its BFINAL bit.
 *
 * @param {{ data: Uint8Array, endPos: number, pos: number, bitBuf: number, bitCount: number, out: Uint8Array, outPos: number, expectedLength: number }} state
 * @returns {number}
 */
function inflateBlock(state) {
  const bfinal = readBits(state, 1);
  const btype = readBits(state, 2);
  if (btype === 0) {
    decodeStoredBlock(state);
    return bfinal;
  }
  if (btype === 3) fail('reserved deflate block type');
  const huff = btype === 2 ? readDynamicHuffman(state) : FIXED_HUFFMAN;
  decodeCompressedBlock(state, huff);
  return bfinal;
}

/**
 * Verify the trailing Adler-32 of the zlib stream.
 *
 * @param {{ data: Uint8Array, endPos: number, out: Uint8Array }} state
 * @returns {void}
 */
function verifyAdler32(state) {
  const expected = readU32BE(state.data, state.endPos);
  if (adler32Bytes(state.out) !== expected) fail('adler32 mismatch');
}

/**
 * Inflate a zlib stream to exactly `expectedLength` bytes (Adler-checked).
 *
 * @param {Uint8Array} zlibBytes
 * @param {number} expectedLength
 * @returns {Uint8Array}
 */
function inflateZlib(zlibBytes, expectedLength) {
  const state = {
    data: zlibBytes,
    endPos: validateZlibHeader(zlibBytes),
    out: new Uint8Array(expectedLength),
    outPos: 0,
    pos: 2,
    bitBuf: 0,
    bitCount: 0,
    expectedLength,
  };
  let bfinal = 0;
  while (bfinal === 0) bfinal = inflateBlock(state);
  if (state.outPos !== expectedLength) fail('unexpected scanline length');
  verifyAdler32(state);
  return state.out;
}

/**
 * PNG Paeth predictor.
 *
 * @param {number} a left
 * @param {number} b up
 * @param {number} c up-left
 * @returns {number}
 */
function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

/**
 * Undo one filter for a single byte.
 *
 * @param {number} filter
 * @param {number} raw
 * @param {number} left
 * @param {number} up
 * @param {number} upLeft
 * @returns {number}
 */
function unfilterByte(filter, raw, left, up, upLeft) {
  switch (filter) {
    case 0:
      return raw;
    case 1:
      return (raw + left) & 0xff;
    case 2:
      return (raw + up) & 0xff;
    case 3:
      return (raw + ((left + up) >>> 1)) & 0xff;
    case 4:
      return (raw + paethPredictor(left, up, upLeft)) & 0xff;
    default:
      fail(`unsupported filter ${filter}`);
      return raw;
  }
}

/**
 * @typedef {object} UnfilterRowContext
 * @property {Uint8Array} rawScan
 * @property {Uint8Array} out
 * @property {Uint8Array} prevRow
 * @property {number} stride
 * @property {number} bpp
 */

/**
 * Reconstruct one scanline in place.
 *
 * @param {UnfilterRowContext} ctx
 * @param {number} rowIn
 * @param {number} rowOut
 * @param {number} filter
 * @returns {void}
 */
function unfilterRow(ctx, rowIn, rowOut, filter) {
  for (let x = 0; x < ctx.stride; x += 1) {
    const left = x >= ctx.bpp ? ctx.out[rowOut + x - ctx.bpp] : 0;
    const upLeft = x >= ctx.bpp ? ctx.prevRow[x - ctx.bpp] : 0;
    ctx.out[rowOut + x] = unfilterByte(filter, ctx.rawScan[rowIn + 1 + x], left, ctx.prevRow[x], upLeft);
  }
}

/**
 * Undo all PNG scanline filters (0..4).
 *
 * @param {Uint8Array} rawScan
 * @param {number} width
 * @param {number} height
 * @param {number} bpp
 * @returns {Uint8Array}
 */
function unfilterScanlines(rawScan, width, height, bpp) {
  const stride = width * bpp;
  const out = new Uint8Array(width * height * bpp);
  const ctx = { rawScan, out, prevRow: new Uint8Array(stride), stride, bpp };
  for (let y = 0; y < height; y += 1) {
    const rowIn = y * (1 + stride);
    const rowOut = y * stride;
    unfilterRow(ctx, rowIn, rowOut, rawScan[rowIn]);
    ctx.prevRow.set(out.subarray(rowOut, rowOut + stride));
  }
  return out;
}

/**
 * Palette alpha for `index` from tRNS (missing entries default to 255).
 *
 * @param {Uint8Array | null} trns
 * @param {number} index
 * @returns {number}
 */
function paletteAlpha(trns, index) {
  if (trns === null) return 255;
  return index < trns.length ? trns[index] : 255;
}

/**
 * Expand indexed pixels through PLTE/tRNS into RGBA.
 *
 * @param {number} width
 * @param {number} height
 * @param {Uint8Array} indices
 * @param {Uint8Array} palette
 * @param {Uint8Array | null} trns
 * @returns {Uint8Array}
 */
function expandIndexed(width, height, indices, palette, trns) {
  if (palette.length % 3 !== 0) fail('invalid PLTE chunk');
  const entries = palette.length / 3;
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const index = indices[i];
    if (index >= entries) fail('palette index out of range');
    const p = index * 3;
    const o = i * 4;
    rgba[o] = palette[p];
    rgba[o + 1] = palette[p + 1];
    rgba[o + 2] = palette[p + 2];
    rgba[o + 3] = paletteAlpha(trns, index);
  }
  return rgba;
}

/**
 * Transparent RGB triple from a 6-byte colorType-2 tRNS, else null.
 *
 * @param {Uint8Array | null} trns
 * @returns {number[] | null}
 */
function transparentRgb(trns) {
  if (trns === null || trns.length !== 6) return null;
  return [readU16BE(trns, 0), readU16BE(trns, 2), readU16BE(trns, 4)];
}

/**
 * @param {number[] | null} key
 * @param {number} r
 * @param {number} g
 * @param {number} b
 * @returns {boolean}
 */
function isTransparentRgb(key, r, g, b) {
  if (key === null) return false;
  return r === key[0] && g === key[1] && b === key[2];
}

/**
 * Expand RGB pixels to RGBA, honouring a colorType-2 tRNS key.
 *
 * @param {number} width
 * @param {number} height
 * @param {Uint8Array} rgb
 * @param {Uint8Array | null} trns
 * @returns {Uint8Array}
 */
function expandRgb(width, height, rgb, trns) {
  const key = transparentRgb(trns);
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const s = i * 3;
    const o = i * 4;
    rgba[o] = rgb[s];
    rgba[o + 1] = rgb[s + 1];
    rgba[o + 2] = rgb[s + 2];
    rgba[o + 3] = isTransparentRgb(key, rgb[s], rgb[s + 1], rgb[s + 2]) ? 0 : 255;
  }
  return rgba;
}

/**
 * Expand unfiltered bytes to RGBA according to colorType.
 *
 * @param {ReturnType<typeof createChunkState>} state
 * @param {Uint8Array} unfiltered
 * @returns {Uint8Array}
 */
function expandToRgba(state, unfiltered) {
  if (state.colorType === 6) return unfiltered;
  if (state.colorType === 2) return expandRgb(state.width, state.height, unfiltered, state.trns);
  const palette = state.palette;
  if (palette === null) fail('missing PLTE chunk');
  return expandIndexed(state.width, state.height, unfiltered, palette, state.trns);
}

/**
 * Decode PNG bytes to raw RGBA (8-bit, non-interlaced).
 *
 * @param {Uint8Array | ArrayLike<number>} bytes
 * @returns {{ width: number, height: number, colorType: number, rgba: Uint8Array, hasTrns: boolean, hasGamma: boolean }}
 */
export function decodePngBytes(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes);
  const state = parsePngChunks(data);
  const bpp = BPP_BY_COLOR_TYPE[state.colorType];
  const stride = state.width * bpp;
  const rawScan = inflateZlib(concatIdats(state.idatParts), state.height * (1 + stride));
  const unfiltered = unfilterScanlines(rawScan, state.width, state.height, bpp);
  return {
    width: state.width,
    height: state.height,
    colorType: state.colorType,
    rgba: expandToRgba(state, unfiltered),
    hasTrns: state.trns !== null,
    hasGamma: state.hasGamma,
  };
}

/**
 * Alpha for a converted pixel: 0xf81f magenta is always transparent;
 * otherwise keep the source alpha or force opaque.
 *
 * @param {number} word
 * @param {number} a
 * @param {boolean} keepAlpha
 * @returns {number}
 */
function convertedAlpha(word, a, keepAlpha) {
  if (word === MAGENTA_565) return 0;
  return keepAlpha ? a : 255;
}

/**
 * @param {number} width
 * @param {number} height
 * @param {Uint8Array} rgba
 * @returns {void}
 */
function validateRgbaArgs(width, height, rgba) {
  if (!Number.isInteger(width) || !Number.isInteger(height)) fail('invalid dimensions');
  if (width < 0 || height < 0) fail('invalid dimensions');
  if (rgba.length !== width * height * 4) fail('rgba length does not match dimensions');
}

/**
 * Core RGBA -> Image565 conversion; also reports restored black pixels.
 *
 * @param {number} width
 * @param {number} height
 * @param {Uint8Array} rgba
 * @param {{ id: string, preserveAlpha: boolean, restoreOpaqueBlack: boolean, kind: string }} opts
 * @returns {{ image: object, restored: number }}
 */
function image565FromRgbaInternal(width, height, rgba, opts) {
  const count = width * height;
  const words = new Uint16Array(count);
  const alpha = new Uint8Array(count);
  let restored = 0;
  for (let i = 0; i < count; i += 1) {
    const o = i * 4;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    const a = rgba[o + 3];
    let word = packRgb565(r, g, b);
    if (opts.restoreOpaqueBlack && r === 0 && g === 0 && b === 0 && a === 0) {
      word = 0;
      alpha[i] = 255;
      restored += 1;
    } else {
      alpha[i] = convertedAlpha(word, a, opts.preserveAlpha || opts.restoreOpaqueBlack);
    }
    words[i] = word;
  }
  const image = Object.freeze({ kind: opts.kind, width, height, words, alpha, id: opts.id });
  return { image, restored };
}

/**
 * Convert RGBA bytes to a frozen Image565 (`words[i] = packRgb565(r,g,b)`).
 * `preserveAlpha` keeps source alpha (0xf81f magenta still transparent);
 * `restoreOpaqueBlack` restores genuine [0,0,0,0] pixels to opaque black;
 * otherwise alpha is 255 except 0xf81f -> 0. `kind` defaults to
 * `'rop1-image565'`; pass `'image565'` for the generic brand.
 * `policy`/`url` are accepted for API symmetry with
 * `decodePngToImage565` (conversion flags are explicit) and ignored.
 *
 * @param {number} width
 * @param {number} height
 * @param {Uint8Array | ArrayLike<number>} rgba
 * @param {{ id?: string, preserveAlpha?: boolean, restoreOpaqueBlack?: boolean, kind?: string, policy?: unknown, url?: string }} [opts]
 * @returns {object} frozen Image565
 */
export function image565FromRgba(width, height, rgba, opts = {}) {
  const {
    id = '', preserveAlpha = false, restoreOpaqueBlack = false,
    kind = 'rop1-image565', policy: _policy = null, url: _url = '',
  } = opts;
  void _policy;
  void _url;
  const data = rgba instanceof Uint8Array ? rgba : Uint8Array.from(rgba);
  validateRgbaArgs(width, height, data);
  return image565FromRgbaInternal(width, height, data, { id, preserveAlpha, restoreOpaqueBlack, kind }).image;
}

/**
 * Decode PNG bytes to a frozen Image565 plus conversion metadata.
 * Alpha behaviour is explicit: `preserveAlpha` keeps source alpha
 * (0xF81F magenta still transparent) and `restoreOpaqueBlack` restores
 * genuine [0,0,0,0] pixels to opaque black. `restored` counts those
 * restored pixels (nonzero only when `restoreOpaqueBlack` is set), so
 * pack wrappers can emit their own telemetry without duplicating
 * decoder logic. Unknown formats throw `png565: unknown format <format>`
 * after the PNG bytes decode, preserving the original error precedence.
 *
 * @param {Uint8Array | ArrayLike<number>} bytes
 * @param {{ format?: string, url?: string, preserveAlpha?: boolean, restoreOpaqueBlack?: boolean, kind?: string }} [opts]
 * @returns {{ image: object, restored: number }}
 */
export function decodePngToImage565WithMeta(bytes, opts = {}) {
  const {
    format = 'png', url = '', preserveAlpha = false,
    restoreOpaqueBlack = false, kind = 'rop1-image565',
  } = opts;
  const decoded = decodePngBytes(bytes);
  if (format !== 'png' && format !== 'rgb565-indexed') return fail(`unknown format ${String(format)}`);
  return image565FromRgbaInternal(decoded.width, decoded.height, decoded.rgba, {
    id: url, preserveAlpha, restoreOpaqueBlack, kind,
  });
}

/**
 * Decode PNG bytes to a frozen Image565 (see
 * `decodePngToImage565WithMeta` for the metadata form). Extra options a
 * pack asset store may pass (`policy`, `pack1`, `discardGamma`,
 * `nativeRgb565`) are ignored; the conversion flags above are explicit.
 *
 * @param {Uint8Array | ArrayLike<number>} bytes
 * @param {{ format?: string, url?: string, preserveAlpha?: boolean, restoreOpaqueBlack?: boolean, kind?: string }} [opts]
 * @returns {object} frozen Image565
 */
export function decodePngToImage565(bytes, opts = {}) {
  return decodePngToImage565WithMeta(bytes, opts).image;
}

