/** Extracted-asset index from public/assets/manifest.json.
 *
 * Native color rules (reviewed; see .analysis/opencode/review-notes.md):
 * - PNG-origin images: in the APK, _knlGrpCreateImagePNG reads then DISCARDS
 *   tRNS, decodes RGB, converts to RGB565, and skips pixels equal to magenta
 *   0xF81F. Packs 2-6 keep that default (`stripPngTrns` + `applyPngColorkey`);
 *   Pack 1 honours PNG `tRNS` alpha while keeping the 0xF81F magenta key
 *   transparent per Approved ROP1-B143 (S20-02).
 * - packed RGB565-indexed images carry alpha from extraction (`[255,0,255,0]`
 *   for the first 0xF81F magenta key entry, `[0,0,0,0]` for genuine 0x0000
 *   black entries). Packs 2-6 keep both transparent; Pack 1 restores genuine
 *   0x0000 entries to opaque black (`[0,0,0,255]`) per Approved ROP1-B142
 *   (S20-01) while keeping the first 0xF81F key transparent.
 * - manifest records.imageIds is the exact group child order INCLUDING
 *   repeated images (e.g. p/RMI has 71 children with repeats); it is used
 *   verbatim, never deduplicated or re-sorted.
 */

import { getActivePatchPolicy } from '../platform/contracts/patch-policy.js';

/**
 * Directory path of a page URL, always ending with '/'.
 * '/roomofprey/index.html' -> '/roomofprey/', '/index.html' -> '/'.
 * This is the explicit site base the runtime media URLs resolve against,
 * so the same build works from the domain root and from a project
 * subpath. Pure (testable without a DOM).
 */
export function siteBaseFromUrl(href) {
  try {
    const path = new URL(String(href), 'http://localhost/').pathname;
    return path.slice(0, path.lastIndexOf('/') + 1) || '/';
  } catch {
    return '/';
  }
}

/**
 * Resolve one manifest media URL against the site base. Leading-'/' paths
 * (extraction provenance form, e.g. '/assets/images/x.png') are rebased;
 * relative, absolute-URL, data: and blob: sources pass through untouched.
 * Pure (testable without a DOM).
 */
export function resolveAssetSrc(src, base = '/') {
  if (typeof src !== 'string' || !src.startsWith('/')) return src;
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  return `${cleanBase}${src.slice(1)}`;
}

/** Site base of the running page, '/' outside a DOM. */
export function currentSiteBase() {
  if (typeof document !== 'undefined' && typeof document.baseURI === 'string') {
    return siteBaseFromUrl(document.baseURI);
  }
  return '/';
}

export function loadManifest(json, { base } = {}) {
  if (!json || json.schemaVersion !== 1 || !Array.isArray(json.records)) {
    throw new Error('manifest: unexpected schema');
  }
  // Normalize runtime media URLs against the explicit site base; the raw
  // extraction record (provenance) is never mutated.
  const siteBase = base === undefined ? currentSiteBase() : base;
  const recordByName = new Map();
  const imageById = new Map();
  for (const record of json.records) {
    if (record.name) {
      if (recordByName.has(record.name)) throw new Error(`manifest: duplicate ${record.name}`);
      recordByName.set(record.name, record);
    }
  }
  for (const image of json.images) {
    imageById.set(image.id, { ...image, src: resolveAssetSrc(image.src, siteBase) });
  }
  const audioByName = new Map((json.audio || []).map((a) => [a.name, { ...a, src: resolveAssetSrc(a.src, siteBase) }]));
  return { raw: json, recordByName, imageById, audioByName, siteBase };
}

/** Group children in exact manifest order, duplicates preserved. */
export function groupChildren(manifest, recordName) {
  const record = manifest.recordByName.get(recordName);
  if (!record) throw new Error(`manifest: unknown record ${recordName}`);
  return (record.imageIds || []).map((id, index) => {
    const image = manifest.imageById.get(id);
    if (!image) throw new Error(`manifest: ${recordName}[${index}] unknown image ${id}`);
    return image;
  });
}

/** Single-image record (mt backgrounds, s/RPA): exactly one occurrence. */
export function singleImage(manifest, recordName) {
  const children = groupChildren(manifest, recordName);
  if (children.length !== 1) throw new Error(`manifest: ${recordName} holds ${children.length} images`);
  return children[0];
}

export function rgb565Of(r, g, b) {
  return ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
}

/**
 * Resolve the Pack 1 alpha-preserving flag. Explicit callers keep their
 * boolean; policy-backed callers fall back to the active `ROP1-B143` flag.
 *
 * @param {boolean | undefined} preserveAlpha
 * @param {{ isEnabled: (id: string) => boolean } | null} policy
 * @returns {boolean}
 */
function resolvePreserveAlpha(preserveAlpha, policy) {
  if (typeof preserveAlpha === 'boolean') return preserveAlpha;
  return policy ? policy.isEnabled('ROP1-B143') : false;
}

/**
 * Apply the native PNG rule to RGBA pixels in place: every pixel whose
 * RGB565 quantization equals magenta becomes transparent; when
 * `preserveAlpha` is false (default, Packs 2-6), everything else becomes
 * fully opaque.
 */
// Approved ROP1-B143 (S20-02): the APK's _knlGrpCreateImagePNG 0x633b8 discards tRNS (0x63600-0x63628) and internalGrpCopyFrameBuffer 0x5f10c skips only 0xF81F; for Pack 1 (preserveAlpha: true) the port preserves decoded tRNS alpha while still keying 0xF81F magenta transparent.
export function applyPngColorkey(pixels, { preserveAlpha, policy = null } = {}) {
  if (!(pixels instanceof Uint8ClampedArray) || pixels.length % 4 !== 0) {
    throw new TypeError('colorkey expects RGBA bytes');
  }
  if (resolvePreserveAlpha(preserveAlpha, policy)) {
    for (let i = 0; i < pixels.length; i += 4) {
      if (rgb565Of(pixels[i], pixels[i + 1], pixels[i + 2]) === 0xf81f) {
        pixels[i + 3] = 0;
      }
    }
    return pixels;
  }
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i + 3] = rgb565Of(pixels[i], pixels[i + 1], pixels[i + 2]) === 0xf81f ? 0 : 255;
  }
  return pixels;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * Remove tRNS chunks from PNG bytes (bounds-checked) unless `keepTrns` is
 * enabled (Pack 1 per Approved ROP1-B143).
 * discardGamma is opt-in for the audited RoP1 title path: its original
 * decoder ignores gAMA. Defaults and source files remain unchanged.
 * The optional `policy` fallback applies only when `keepTrns` is omitted.
 */
// Approved ROP1-B143 (S20-02): the APK's _knlGrpCreateImagePNG 0x633b8 reads and discards tRNS (0x63600-0x63628); for Pack 1 (keepTrns: true) the port retains tRNS chunks while preserving PNG validation and optional gAMA removal.
export function stripPngTrns(bytes, { discardGamma = false, keepTrns, policy = null } = {}) {
  const data = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes);
  for (let i = 0; i < 8; i++) {
    if (data[i] !== PNG_SIGNATURE[i]) throw new Error('png: missing signature');
  }
  const keep = typeof keepTrns === 'boolean'
    ? keepTrns
    : (policy ? policy.isEnabled('ROP1-B143') : false);
  const kept = [data.slice(0, 8)];
  let offset = 8;
  let stripped = 0;
  while (offset < data.length) {
    if (offset + 8 > data.length) throw new Error('png: truncated chunk header');
    const length = (data[offset] * 2 ** 24 + data[offset + 1] * 2 ** 16
      + data[offset + 2] * 2 ** 8 + data[offset + 3]) >>> 0;
    const kind = String.fromCharCode(data[offset + 4], data[offset + 5], data[offset + 6], data[offset + 7]);
    const end = offset + 12 + length;
    if (end > data.length) throw new Error(`png: truncated ${kind} chunk`);
    if ((!keep && kind === 'tRNS') || (discardGamma && kind === 'gAMA')) stripped += 1;
    else kept.push(data.slice(offset, end));
    if (kind === 'IEND') {
      if (end !== data.length) throw new Error('png: trailing bytes after IEND');
      break;
    }
    offset = end;
  }
  const out = new Uint8Array(kept.reduce((sum, part) => sum + part.length, 0));
  let position = 0;
  for (const part of kept) {
    out.set(part, position);
    position += part.length;
  }
  return { bytes: out, stripped };
}

/** True only for Pack-1 image URLs (`/assets/images/...`), never Packs 2-6 (`/assets2/...` etc.). */
export function isPack1AssetUrl(url) {
  if (typeof url !== 'string' || url.length === 0) return false;
  try {
    const pathname = new URL(url, 'http://localhost/').pathname;
    return /(?:^|\/)assets\/images\//.test(pathname);
  } catch {
    return /(?:^|\/)assets\/images\//.test(url);
  }
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32Png(typeAscii, payload) {
  let c = 0xffffffff;
  for (let i = 0; i < 4; i += 1) c = CRC32_TABLE[(c ^ typeAscii.charCodeAt(i)) & 0xff] ^ (c >>> 8);
  for (let i = 0; i < payload.length; i += 1) c = CRC32_TABLE[(c ^ payload[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function adler32Bytes(buf) {
  let a = 1;
  let b = 0;
  for (let i = 0; i < buf.length; i += 1) {
    a = (a + buf[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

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

const FIXED_LIT = (() => {
  const lens = new Uint8Array(288);
  lens.fill(8, 0, 144);
  lens.fill(9, 144, 256);
  lens.fill(7, 256, 280);
  lens.fill(8, 280, 288);
  return buildHuffman(lens);
})();
const FIXED_DIST = (() => {
  const lens = new Uint8Array(32);
  lens.fill(5);
  return buildHuffman(lens);
})();

function inflateZlib(zlibBytes, expectedLength) {
  if (zlibBytes.length < 6) throw new Error('png: truncated zlib stream');
  const cmf = zlibBytes[0];
  const flg = zlibBytes[1];
  if ((cmf & 0x0f) !== 8 || (cmf >> 4) > 7 || (((cmf << 8) | flg) % 31) !== 0 || (flg & 0x20) !== 0) {
    throw new Error('png: unsupported zlib header');
  }
  const endPos = zlibBytes.length - 4;
  const out = new Uint8Array(expectedLength);
  let outPos = 0;
  let pos = 2;
  let bitBuf = 0;
  let bitCount = 0;
  const pull = (need) => {
    while (bitCount < need && pos < endPos) {
      bitBuf |= zlibBytes[pos] << bitCount;
      pos += 1;
      bitCount += 8;
    }
  };
  const readBits = (n) => {
    if (n === 0) return 0;
    pull(n);
    if (bitCount < n) throw new Error('png: truncated deflate bits');
    const val = bitBuf & ((1 << n) - 1);
    bitBuf >>>= n;
    bitCount -= n;
    return val;
  };
  const decodeSym = (huff) => {
    pull(huff.maxBits);
    const entry = huff.table[bitBuf & huff.mask];
    const len = entry & 0xff;
    if (len === 0 || len > bitCount) throw new Error('png: invalid huffman code');
    bitBuf >>>= len;
    bitCount -= len;
    return entry >>> 8;
  };
  let bfinal = 0;
  while (bfinal === 0) {
    bfinal = readBits(1);
    const btype = readBits(2);
    if (btype === 0) {
      bitBuf = 0;
      bitCount = 0;
      if (pos + 4 > endPos) throw new Error('png: truncated stored block');
      const len = zlibBytes[pos] | (zlibBytes[pos + 1] << 8);
      const nlen = zlibBytes[pos + 2] | (zlibBytes[pos + 3] << 8);
      pos += 4;
      if (((len ^ 0xffff) & 0xffff) !== nlen || pos + len > endPos || outPos + len > expectedLength) {
        throw new Error('png: invalid stored block');
      }
      out.set(zlibBytes.subarray(pos, pos + len), outPos);
      pos += len;
      outPos += len;
    } else if (btype === 1 || btype === 2) {
      let litHuff = FIXED_LIT;
      let distHuff = FIXED_DIST;
      if (btype === 2) {
        const hlit = readBits(5) + 257;
        const hdist = readBits(5) + 1;
        const hclen = readBits(4) + 4;
        const clLens = new Uint8Array(19);
        for (let i = 0; i < hclen; i += 1) clLens[CL_ORDER[i]] = readBits(3);
        const clHuff = buildHuffman(clLens);
        const allLens = new Uint8Array(hlit + hdist);
        let idx = 0;
        while (idx < allLens.length) {
          const sym = decodeSym(clHuff);
          if (sym < 16) {
            allLens[idx] = sym;
            idx += 1;
          } else if (sym === 16) {
            if (idx === 0) throw new Error('png: invalid repeat length');
            const prev = allLens[idx - 1];
            const rep = 3 + readBits(2);
            for (let r = 0; r < rep; r += 1) allLens[idx + r] = prev;
            idx += rep;
          } else {
            const rep = sym === 17 ? 3 + readBits(3) : 11 + readBits(7);
            idx += rep;
          }
        }
        litHuff = buildHuffman(allLens.subarray(0, hlit));
        distHuff = buildHuffman(allLens.subarray(hlit));
      }
      for (;;) {
        const sym = decodeSym(litHuff);
        if (sym < 256) {
          if (outPos >= expectedLength) throw new Error('png: deflate overflow');
          out[outPos] = sym;
          outPos += 1;
        } else if (sym === 256) {
          break;
        } else {
          const lIdx = sym - 257;
          if (lIdx >= LEN_BASE.length) throw new Error('png: invalid length symbol');
          const length = LEN_BASE[lIdx] + readBits(LEN_EXTRA[lIdx]);
          const dSym = decodeSym(distHuff);
          if (dSym >= DIST_BASE.length) throw new Error('png: invalid distance symbol');
          const dist = DIST_BASE[dSym] + readBits(DIST_EXTRA[dSym]);
          if (dist > outPos || outPos + length > expectedLength) throw new Error('png: invalid backreference');
          for (let k = 0; k < length; k += 1) {
            out[outPos] = out[outPos - dist];
            outPos += 1;
          }
        }
      }
    } else {
      throw new Error('png: reserved deflate block type');
    }
  }
  if (outPos !== expectedLength) throw new Error('png: unexpected scanline length');
  const expectedAdler = ((zlibBytes[endPos] * 2 ** 24) + (zlibBytes[endPos + 1] << 16)
    + (zlibBytes[endPos + 2] << 8) + zlibBytes[endPos + 3]) >>> 0;
  if (adler32Bytes(out) !== expectedAdler) throw new Error('png: adler32 mismatch');
  return out;
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

function writeU32BE(buf, offset, val) {
  buf[offset] = (val >>> 24) & 0xff;
  buf[offset + 1] = (val >>> 16) & 0xff;
  buf[offset + 2] = (val >>> 8) & 0xff;
  buf[offset + 3] = val & 0xff;
}

function makePngChunk(typeAscii, payload) {
  const chunk = new Uint8Array(12 + payload.length);
  writeU32BE(chunk, 0, payload.length);
  for (let i = 0; i < 4; i += 1) chunk[4 + i] = typeAscii.charCodeAt(i);
  chunk.set(payload, 8);
  writeU32BE(chunk, 8 + payload.length, crc32Png(typeAscii, payload));
  return chunk;
}

function encodeRgbaPng(ihdrPayload, width, height, rgba) {
  const stride = width * 4;
  const scan = new Uint8Array(height * (1 + stride));
  for (let y = 0; y < height; y += 1) {
    scan.set(rgba.subarray(y * stride, (y + 1) * stride), y * (1 + stride) + 1);
  }
  const blockCount = Math.max(1, Math.ceil(scan.length / 65535));
  const zlibOut = new Uint8Array(2 + blockCount * 5 + scan.length + 4);
  zlibOut[0] = 0x78;
  zlibOut[1] = 0x01;
  let zPos = 2;
  let sPos = 0;
  for (let b = 0; b < blockCount; b += 1) {
    const len = Math.min(65535, scan.length - sPos);
    const nlen = (~len) & 0xffff;
    zlibOut[zPos] = b === blockCount - 1 ? 1 : 0;
    zlibOut[zPos + 1] = len & 0xff;
    zlibOut[zPos + 2] = (len >>> 8) & 0xff;
    zlibOut[zPos + 3] = nlen & 0xff;
    zlibOut[zPos + 4] = (nlen >>> 8) & 0xff;
    zlibOut.set(scan.subarray(sPos, sPos + len), zPos + 5);
    zPos += 5 + len;
    sPos += len;
  }
  writeU32BE(zlibOut, zPos, adler32Bytes(scan));
  const ihdr = makePngChunk('IHDR', ihdrPayload);
  const idat = makePngChunk('IDAT', zlibOut);
  const iend = makePngChunk('IEND', new Uint8Array(0));
  const out = new Uint8Array(8 + ihdr.length + idat.length + iend.length);
  out.set(PNG_SIGNATURE, 0);
  out.set(ihdr, 8);
  out.set(idat, 8 + ihdr.length);
  out.set(iend, 8 + ihdr.length + idat.length);
  return out;
}

/**
 * Parse the RGBA8 IHDR + IDAT chunks needed by the Pack 1 opaque-black
 * restore. Returns null for unsupported PNG shapes (same early return as
 * the original inline decoder) and throws on truncated/trailing bytes.
 */
function readRgbaPngChunks(data) {
  let offset = 8;
  let ihdrPayload = null;
  let width = 0;
  let height = 0;
  const idats = [];
  while (offset < data.length) {
    if (offset + 8 > data.length) throw new Error('png: truncated chunk header');
    const length = (data[offset] * 2 ** 24 + data[offset + 1] * 2 ** 16
      + data[offset + 2] * 2 ** 8 + data[offset + 3]) >>> 0;
    const kind = String.fromCharCode(data[offset + 4], data[offset + 5], data[offset + 6], data[offset + 7]);
    const end = offset + 12 + length;
    if (end > data.length) throw new Error(`png: truncated ${kind} chunk`);
    if (kind === 'IHDR') {
      if (length !== 13) throw new Error('png: invalid IHDR length');
      ihdrPayload = data.subarray(offset + 8, offset + 21);
      width = (ihdrPayload[0] * 2 ** 24 + ihdrPayload[1] * 2 ** 16 + ihdrPayload[2] * 2 ** 8 + ihdrPayload[3]) >>> 0;
      height = (ihdrPayload[4] * 2 ** 24 + ihdrPayload[5] * 2 ** 16 + ihdrPayload[6] * 2 ** 8 + ihdrPayload[7]) >>> 0;
      if (!isRgba8Ihdr(ihdrPayload)) return null;
    } else if (kind === 'IDAT') {
      idats.push(data.subarray(offset + 8, offset + 8 + length));
    } else if (kind === 'IEND') {
      if (end !== data.length) throw new Error('png: trailing bytes after IEND');
      break;
    }
    offset = end;
  }
  if (!ihdrPayload || width === 0 || height === 0 || idats.length === 0) return null;
  return { ihdrPayload, width, height, idats };
}

function isRgba8Ihdr(ihdrPayload) {
  return ihdrPayload[8] === 8 && ihdrPayload[9] === 6
    && ihdrPayload[10] === 0 && ihdrPayload[11] === 0 && ihdrPayload[12] === 0;
}

function concatIdats(idats) {
  if (idats.length === 1) return idats[0];
  const joined = new Uint8Array(idats.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of idats) {
    joined.set(part, at);
    at += part.length;
  }
  return joined;
}

function unfilterPngRgba(rawScan, width, height) {
  const stride = width * 4;
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const rowIn = y * (1 + stride);
    const rowOut = y * stride;
    const filter = rawScan[rowIn];
    for (let x = 0; x < stride; x += 1) {
      const raw = rawScan[rowIn + 1 + x];
      const a = x >= 4 ? rgba[rowOut + x - 4] : 0;
      const b = y > 0 ? rgba[rowOut - stride + x] : 0;
      const c = (x >= 4 && y > 0) ? rgba[rowOut - stride + x - 4] : 0;
      if (filter === 0) rgba[rowOut + x] = raw;
      else if (filter === 1) rgba[rowOut + x] = (raw + a) & 0xff;
      else if (filter === 2) rgba[rowOut + x] = (raw + b) & 0xff;
      else if (filter === 3) rgba[rowOut + x] = (raw + ((a + b) >>> 1)) & 0xff;
      else if (filter === 4) rgba[rowOut + x] = (raw + paethPredictor(a, b, c)) & 0xff;
      else throw new Error(`png: unsupported filter ${filter}`);
    }
  }
  return rgba;
}

// Approved ROP1-B142 (S20-01): the APK's GM_LoadImageResID 0x40d18 + GM_DrawImageMirrorClip565 0x467dc treat every 0x0000 palette word as transparent; the port keeps only the first 0xF81F magenta key transparent and draws genuine 0x0000 entries opaque black.
function restoreOpaqueBlackPixels(rgba) {
  let restored = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] === 0 && rgba[i] === 0 && rgba[i + 1] === 0 && rgba[i + 2] === 0) {
      rgba[i + 3] = 255;
      restored += 1;
    }
  }
  return restored;
}

/**
 * Restore genuine RGB565 black (0x0000) pixels in extracted RGBA packed PNGs.
 * Extraction encodes the first 0xF81F magenta key entry as [255,0,255,0] and
 * genuine 0x0000 black entries as [0,0,0,0]. Rewriting [0,0,0,0] -> [0,0,0,255]
 * before browser premultiplication keeps only the magenta key transparent while
 * leaving every unaffected image byte-identical.
 *
 * `policy` gates the rewrite: `'strict-original'` / `ROP1-B142: false` returns
 * the extracted bytes unchanged so every 0x0000 word stays transparent.
 */
export function restorePackedOpaqueBlack(bytes, { policy = null } = {}) {
  const data = bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes);
  for (let i = 0; i < 8; i += 1) {
    if (data[i] !== PNG_SIGNATURE[i]) throw new Error('png: missing signature');
  }
  const effectivePolicy = policy ?? getActivePatchPolicy();
  if (!effectivePolicy.isEnabled('ROP1-B142')) return { bytes: data, restored: 0 };
  const chunks = readRgbaPngChunks(data);
  if (!chunks) return { bytes: data, restored: 0 };
  const zlibBytes = concatIdats(chunks.idats);
  const stride = chunks.width * 4;
  const rawScan = inflateZlib(zlibBytes, chunks.height * (1 + stride));
  const rgba = unfilterPngRgba(rawScan, chunks.width, chunks.height);
  const restored = restoreOpaqueBlackPixels(rgba);
  if (restored === 0) return { bytes: data, restored: 0 };
  effectivePolicy.patchFired({
    id: 'ROP1-B142',
    site: 'assets.restorePackedOpaqueBlack',
    detail: { restored, width: chunks.width, height: chunks.height },
  });
  return { bytes: encodeRgbaPng(chunks.ihdrPayload, chunks.width, chunks.height, rgba), restored };
}

/** Title BGM: SM_PlayBg(8) on first title render -> snd/_S_BG_08.ogg.
 *  (Was documented as SM_PlayBg(1)/_S_BG_01; the native loads 8 at both the
 *  title and menu sites, mov r0,#8 @0x5dd90 and @0x51f24, and all seven port
 *  title paths already resolve bgm:8 — the CODE was right, the comment wrong.)
 *  `audio` is an optional game-pack template (docs/MULTI_GAME.md); the
 *  default reproduces the exact RoP1 names byte-for-byte. */
export function bgmName(musicId, audio = null) {
  const a = audio ?? { bgmPrefix: 'snd/_S_BG_', pad: 2, extension: '.ogg' };
  return `${a.bgmPrefix}${String(musicId).padStart(a.pad ?? 2, '0')}${a.extension ?? '.ogg'}`;
}

export function bgmAudio(manifest, musicId, audio = null) {
  return manifest.audioByName.get(bgmName(musicId, audio)) || null;
}
