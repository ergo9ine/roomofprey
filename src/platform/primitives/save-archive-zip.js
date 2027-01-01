// @ts-check
/**
 * Canonical save-archive ZIP, CRC-32, SHA-256, and bounded raw-deflate/inflate
 * framing (`E10` §2.2 `DUP-06`).
 *
 * Consolidates the shared transport/crypto/ZIP framing between Pack 5
 * (`src/game/rop5/transfer.js`) and Pack 6 (`src/game/rop6/savearchive.js`)
 * while keeping pack-specific root policies, dex strings, and manifest rules
 * strictly separate (`FF-10`).
 *
 * Preserves Phase 0 `BUG-01`: concurrent 64 KiB reader/writer pump with
 * mid-stream `maxBytes` abort (`reader.cancel()` + `writer.abort()`) and clean
 * `pump.catch(() => {})` draining (zero `unhandledRejection`).
 */

import { PackError } from './errors.js';
import { bytesToHex, readU16LE, readU32LE } from './binary.js';
import { base64ToU8, base64UrlToU8, u8ToBase64, u8ToBase64Url } from './base64.js';

export const ARCHIVE_CHUNK_BYTES = 65536;

const UTF8_ENCODER = new TextEncoder();
const UTF8_DECODER = new TextDecoder('utf-8');

/**
 * UTF-8 encode (`String.getBytes(UTF_8)`).
 * @param {string} text
 * @returns {Uint8Array}
 */
export function utf8Encode(text) {
  return UTF8_ENCODER.encode(String(text));
}

/**
 * UTF-8 decode with U+FFFD replacement (`new String(bytes, UTF_8)`).
 * @param {Uint8Array} bytes
 * @returns {string}
 */
export function utf8Decode(bytes) {
  return UTF8_DECODER.decode(bytes instanceof Uint8Array ? bytes : new Uint8Array(0));
}

const SHA256_K = Object.freeze([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/** @param {number} x @param {number} n @returns {number} */
const rotr32 = (x, n) => (x >>> n) | (x << (32 - n));

/**
 * Synchronous FIPS 180-4 SHA-256 digest (`Uint8Array(32)`).
 * @param {Uint8Array} bytes
 * @returns {Uint8Array}
 */
export function sha256(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(0);
  const ml = u8.length * 8;
  const padLen = (((u8.length + 8) >> 6) + 1) << 6;
  const msg = new Uint8Array(padLen);
  msg.set(u8);
  msg[u8.length] = 0x80;
  const dv = new DataView(msg.buffer);
  dv.setUint32(padLen - 4, ml >>> 0);
  dv.setUint32(padLen - 8, Math.floor(ml / 4294967296));
  let h0 = 0x6a09e667; let h1 = 0xbb67ae85; let h2 = 0x3c6ef372; let h3 = 0xa54ff53a;
  let h4 = 0x510e527f; let h5 = 0x9b05688c; let h6 = 0x1f83d9ab; let h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr32(w[i - 15], 7) ^ rotr32(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr32(w[i - 2], 17) ^ rotr32(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let a = h0; let b = h1; let c = h2; let d = h3;
    let e = h4; let f = h5; let g = h6; let h = h7;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + SHA256_K[i] + w[i]) | 0;
      const S0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
      const mj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + mj) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
  }
  const out = new Uint8Array(32);
  const od = new DataView(out.buffer);
  od.setUint32(0, h0); od.setUint32(4, h1); od.setUint32(8, h2); od.setUint32(12, h3);
  od.setUint32(16, h4); od.setUint32(20, h5); od.setUint32(24, h6); od.setUint32(28, h7);
  return out;
}

/**
 * Lowercase 64-char SHA-256 hex digest.
 * @param {Uint8Array} bytes
 * @returns {string}
 */
export function sha256Hex(bytes) {
  return bytesToHex(sha256(bytes));
}

const CRC32_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

/**
 * Unsigned 32-bit IEEE 802.3 CRC-32.
 * @param {Uint8Array} bytes
 * @returns {number}
 */
export function crc32(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(0);
  let c = 0xffffffff;
  for (let i = 0; i < u8.length; i += 1) c = CRC32_TABLE[(c ^ u8[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * True iff `text` is 64 lowercase hexadecimal digits.
 * @param {unknown} text
 * @returns {boolean}
 */
export function isSha256Hex(text) {
  if (typeof text !== 'string' || text.length !== 64) return false;
  for (let i = 0; i < 64; i += 1) {
    const c = text.charCodeAt(i);
    if (!((c >= 48 && c <= 57) || (c >= 97 && c <= 102))) return false;
  }
  return true;
}

/**
 * Strip a single trailing `\r` (preserving other whitespace).
 * @param {unknown} line
 * @returns {string}
 */
export function trimTrailingCr(line) {
  const s = String(line);
  return s.endsWith('\r') ? s.slice(0, -1) : s;
}

/** @param {string} seg @returns {boolean} */
function hasIsoControlChar(seg) {
  for (let i = 0; i < seg.length; i += 1) {
    const c = seg.charCodeAt(i);
    if (c <= 0x1f || (c >= 0x7f && c <= 0x9f)) return true;
  }
  return false;
}

/**
 * Archive path containment check (no leading `/` or `\`, no `\` or NUL,
 * non-empty <= 1024 chars, no empty/`.`/`..` segments, no ISO control chars).
 */
/** @param {unknown} path @returns {boolean} */
export function isValidArchivePath(path) {
  if (typeof path !== 'string' || path.length === 0 || path.length > 1024) return false;
  if (path.startsWith('/') || path.startsWith('\\')) return false;
  if (path.indexOf('\\') >= 0 || path.indexOf('\0') >= 0) return false;
  const segs = path.split('/');
  for (const seg of segs) {
    if (seg === '' || seg === '.' || seg === '..' || hasIsoControlChar(seg)) return false;
  }
  return true;
}

/**
 * Java `Integer.parseInt` (strict optional sign + ASCII digits in int32 range); `null` on invalid.
 * @param {unknown} text
 * @returns {number | null}
 */
export function parseJavaInt(text) {
  const s = String(text);
  if (!/^[+-]?\d+$/.test(s)) return null;
  let v;
  try {
    v = BigInt(s);
  } catch {
    /* expected: invalid integer literal */
    return null;
  }
  if (v < -2147483648n || v > 2147483647n) return null;
  return Number(v);
}

/**
 * Java `Long.parseLong` (strict optional sign + ASCII digits in int64 range); returns `BigInt | null`.
 * @param {unknown} text
 * @returns {bigint | null}
 */
export function parseJavaLong(text) {
  const s = String(text);
  if (!/^[+-]?\d+$/.test(s)) return null;
  let v;
  try {
    v = BigInt(s);
  } catch {
    /* expected: invalid long literal */
    return null;
  }
  if (v < -9223372036854775808n || v > 9223372036854775807n) return null;
  return v;
}

/**
 * Format `when` as UTC ISO `yyyy-MM-ddTHH:mm:ssZ`.
 * @param {Date | number | string} [when]
 * @returns {string}
 */
export function formatUtcIso(when = new Date()) {
  const d = when instanceof Date ? when : new Date(when);
  /** @param {number} n @param {number} [w] @returns {string} */
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(d.getUTCFullYear(), 4)}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`
    + `T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}Z`;
}

/**
 * Format `when` as `yyyyMMdd-HHmmss` in a fixed offset timezone (default UTC+9 = +540 min).
 * @param {Date | number | string} [when]
 * @param {number} [zoneMinutes]
 * @returns {string}
 */
export function formatZoneTimestamp(when = new Date(), zoneMinutes = 540) {
  const ms = (when instanceof Date ? when : new Date(when)).getTime() + zoneMinutes * 60000;
  const d = new Date(ms);
  /** @param {number} n @param {number} [w] @returns {string} */
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(d.getUTCFullYear(), 4)}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}`
    + `-${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`;
}

/**
 * Strict UTC parse (`yyyy-MM-ddTHH:mm:ssZ`) formatted as `yyyy.MM.dd HH:mm`
 * in `zoneMinutes`. Invalid inputs echo unchanged.
 */
/** @param {string} createdUtc @param {number} [zoneMinutes] @returns {string} */
export function formatDisplayTime(createdUtc, zoneMinutes = 540) {
  if (typeof createdUtc !== 'string') return createdUtc;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})Z$/.exec(createdUtc);
  if (!m) return createdUtc;
  const [Y, Mo, D, H, Mi, Se] = m.slice(1, 7).map(Number);
  if (Mo < 1 || Mo > 12 || D < 1 || D > 31 || H > 23 || Mi > 59 || Se > 59) return createdUtc;
  const ms = Date.UTC(Y, Mo - 1, D, H, Mi, Se);
  const back = new Date(ms);
  if (back.getUTCFullYear() !== Y || back.getUTCMonth() !== Mo - 1 || back.getUTCDate() !== D
    || back.getUTCHours() !== H || back.getUTCMinutes() !== Mi || back.getUTCSeconds() !== Se) {
    return createdUtc;
  }
  const shifted = new Date(ms + zoneMinutes * 60000);
  /** @param {number} n @returns {string} */
  const p = (n) => String(n).padStart(2, '0');
  return `${shifted.getUTCFullYear()}.${p(shifted.getUTCMonth() + 1)}.${p(shifted.getUTCDate())}`
    + ` ${p(shifted.getUTCHours())}:${p(shifted.getUTCMinutes())}`;
}

/**
 * Format byte count as `<n> B` / `%.1f KB` / `%.1f MB`.
 * @param {number} n
 * @param {{ negativeAsRaw?: boolean }} [options]
 * @returns {string}
 */
export function formatHumanBytes(n, { negativeAsRaw = false } = {}) {
  const v = Number(n);
  if (negativeAsRaw && !(v >= 0)) return `${String(n)} B`;
  if (!(v >= 1024)) return `${negativeAsRaw ? Math.trunc(v) : v} B`;
  if (v < 1048576) return `${(v / 1024).toFixed(1)} KB`;
  return `${(v / 1048576).toFixed(1)} MB`;
}

/**
 * UTF-16 code-unit path comparison (`String.compareTo`).
 * @param {unknown} a
 * @param {unknown} b
 * @returns {number}
 */
export function compareCodeUnitPaths(a, b) {
  const x = String(a);
  const y = String(b);
  if (x === y) return 0;
  const n = Math.min(x.length, y.length);
  for (let i = 0; i < n; i += 1) {
    const diff = x.charCodeAt(i) - y.charCodeAt(i);
    if (diff !== 0) return diff < 0 ? -1 : 1;
  }
  return x.length < y.length ? -1 : 1;
}

/** @param {Uint8Array[]} chunks @returns {Uint8Array} */
function concatChunks(chunks) {
  let len = 0;
  for (const c of chunks) len += c.length;
  const out = new Uint8Array(len);
  let p = 0;
  for (const c of chunks) {
    out.set(c, p);
    p += c.length;
  }
  return out;
}

/**
 * @typedef {object} PumpTransformOptions
 * @property {number} [maxBytes]
 * @property {number} [chunkSize]
 * @property {() => Error} [makeCapError]
 * @property {((err: unknown) => Error) | null} [wrapErr]
 * @typedef {PumpTransformOptions & { makeMissingError?: (() => Error) | null }} TransformStreamOptions
 */

/**
 * Bounded concurrent stream pump (`BUG-01` discipline):
 * - Pumps input in 64 KiB slices concurrently with reading (avoids deadlock).
 * - Cancels `reader` and aborts `writer` mid-stream the instant output crosses `maxBytes`.
 * - Drains `pump.catch(() => {})` on every exit path (zero `unhandledRejection`).
 * @param {{ readable: ReadableStream<Uint8Array>, writable: WritableStream<BufferSource> }} stream
 * @param {Uint8Array} bytes
 * @param {PumpTransformOptions} [options]
 * @returns {Promise<Uint8Array>}
 */
export async function pumpTransformStream(stream, bytes, options = {}) {
  const maxBytes = options.maxBytes ?? Infinity;
  const chunkSize = options.chunkSize ?? ARCHIVE_CHUNK_BYTES;
  const makeCapError = options.makeCapError
    ?? (() => new PackError('ARCHIVE_INFLATE_CAP', `stream output exceeded cap ${maxBytes}`));
  const wrapErr = options.wrapErr ?? null;

  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(0);
  const reader = stream.readable.getReader();
  const writer = stream.writable.getWriter();
  /** @type {Uint8Array[]} */
  const chunks = [];
  let outTotal = 0;
  let capped = false;
  /** @type {unknown} */
  let pumpErr = null;

  const pump = (async () => {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) return;
        outTotal += value.length;
        if (outTotal > maxBytes) {
          capped = true;
          chunks.length = 0;
          try { await reader.cancel(); } catch { /* expected: cap error surfaces below */ }
          return;
        }
        chunks.push(value);
      }
    } catch (err) {
      pumpErr = err;
    } finally {
      try { reader.releaseLock(); } catch { /* expected: reader lock already released */ }
    }
  })();

  try {
    for (let p = 0; p < u8.length; p += chunkSize) {
      if (capped) break;
      await writer.write(/** @type {Uint8Array<ArrayBuffer>} */ (u8.subarray(p, Math.min(p + chunkSize, u8.length))));
    }
    if (capped) {
      await writer.abort().catch(() => { /* expected: stream already aborted on cap */ });
    } else {
      await writer.close();
    }
  } catch (err) {
    try { await reader.cancel(err); } catch { /* expected: pump already settled */ }
    await pump.catch(() => { /* expected: pump rejection drained */ });
    if (capped) throw makeCapError();
    if (wrapErr) throw wrapErr(err);
    throw err;
  } finally {
    try { writer.releaseLock(); } catch { /* expected: writer lock already released */ }
  }

  await pump.catch(() => { /* expected: pump rejection drained */ });
  if (capped) throw makeCapError();
  if (pumpErr) {
    if (wrapErr) throw wrapErr(pumpErr);
    throw pumpErr;
  }
  return concatChunks(chunks);
}

/**
 * Raw-deflate bytes via Web `CompressionStream('deflate-raw')`.
 * @param {Uint8Array} bytes
 * @param {TransformStreamOptions} [options]
 * @returns {Promise<Uint8Array>}
 */
export async function deflateRaw(bytes, options = {}) {
  const CS = globalThis.CompressionStream;
  if (typeof CS !== 'function') {
    if (options.makeMissingError) throw options.makeMissingError();
    throw new PackError('ARCHIVE_NO_DEFLATE', 'CompressionStream unavailable');
  }
  return pumpTransformStream(new CS('deflate-raw'), bytes, options);
}

/**
 * Bounded raw-inflate via Web `DecompressionStream('deflate-raw')`.
 * @param {Uint8Array} bytes
 * @param {TransformStreamOptions} [options]
 * @returns {Promise<Uint8Array>}
 */
export async function inflateRaw(bytes, options = {}) {
  const DS = globalThis.DecompressionStream;
  if (typeof DS !== 'function') {
    if (options.makeMissingError) throw options.makeMissingError();
    throw new PackError('ARCHIVE_NO_INFLATE', 'DecompressionStream unavailable');
  }
  return pumpTransformStream(new DS('deflate-raw'), bytes, options);
}

/**
 * @param {Uint8Array} nameBytes
 * @param {number} method
 * @param {number} flags
 * @param {number} crc
 * @param {number} compLen
 * @param {number} rawLen
 * @returns {Uint8Array}
 */
function buildLocalHeader(nameBytes, method, flags, crc, compLen, rawLen) {
  const lh = new Uint8Array(30 + nameBytes.length);
  const dv = new DataView(lh.buffer);
  dv.setUint32(0, 0x04034b50, true);
  dv.setUint16(4, 20, true);
  dv.setUint16(6, flags, true);
  dv.setUint16(8, method, true);
  dv.setUint16(10, 0, true);
  dv.setUint16(12, 0, true);
  dv.setUint32(14, crc, true);
  dv.setUint32(18, compLen, true);
  dv.setUint32(22, rawLen, true);
  dv.setUint16(26, nameBytes.length, true);
  dv.setUint16(28, 0, true);
  lh.set(nameBytes, 30);
  return lh;
}

/**
 * @param {Uint8Array} nameBytes
 * @param {{ flags: number, method: number, crc: number, compLen: number, rawLen: number, offset: number }} meta
 * @returns {Uint8Array}
 */
function buildCentralHeader(nameBytes, meta) {
  const ch = new Uint8Array(46 + nameBytes.length);
  const dv = new DataView(ch.buffer);
  dv.setUint32(0, 0x02014b50, true);
  dv.setUint16(4, 20, true);
  dv.setUint16(6, 20, true);
  dv.setUint16(8, meta.flags, true);
  dv.setUint16(10, meta.method, true);
  dv.setUint16(12, 0, true);
  dv.setUint16(14, 0, true);
  dv.setUint32(16, meta.crc, true);
  dv.setUint32(20, meta.compLen, true);
  dv.setUint32(24, meta.rawLen, true);
  dv.setUint16(28, nameBytes.length, true);
  dv.setUint32(42, meta.offset, true);
  ch.set(nameBytes, 46);
  return ch;
}

/** @param {Uint8Array} bytes @returns {boolean} */
function isAsciiBytes(bytes) {
  for (let i = 0; i < bytes.length; i += 1) {
    if (bytes[i] >= 128) return false;
  }
  return true;
}

/**
 * Write a standard ZIP archive with DOS time/date 0, upfront sizes, CRC-32,
 * and UTF-8 EFS flag when names contain non-ASCII bytes.
 * @param {Array<{ name: string, bytes?: Uint8Array, method?: number }>} entries
 * @param {{ deflateRaw?: (bytes: Uint8Array) => Promise<Uint8Array>, allowStored?: boolean }} [options]
 */
export async function zipWrite(entries, options = {}) {
  const deflater = options.deflateRaw ?? deflateRaw;
  const allowStored = options.allowStored ?? true;
  const parts = [];
  const centrals = [];
  let offset = 0;
  let centralSize = 0;

  for (const e of entries) {
    const nameBytes = utf8Encode(e.name);
    const raw = e.bytes instanceof Uint8Array ? e.bytes : new Uint8Array(0);
    const method = allowStored && e.method === 0 ? 0 : 8;
    const comp = method === 0 ? raw : await deflater(raw);
    const crc = crc32(raw);
    const flags = isAsciiBytes(nameBytes) ? 0 : 0x0800;
    const lh = buildLocalHeader(nameBytes, method, flags, crc, comp.length, raw.length);
    const ch = buildCentralHeader(nameBytes, {
      flags, method, crc, compLen: comp.length, rawLen: raw.length, offset,
    });
    parts.push(lh, comp);
    centrals.push(ch);
    offset += lh.length + comp.length;
    centralSize += ch.length;
  }

  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const out = new Uint8Array(offset + centralSize + 22);
  let p = 0;
  for (const part of parts) { out.set(part, p); p += part.length; }
  for (const c of centrals) { out.set(c, p); p += c.length; }
  out.set(end, p);
  return out;
}

/** @param {Uint8Array} u8 @param {boolean} strictCommentLength @returns {number} */
function findEocdOffset(u8, strictCommentLength) {
  const scanFrom = Math.max(0, u8.length - 22 - 65535);
  for (let p = u8.length - 22; p >= scanFrom; p -= 1) {
    if (readU32LE(u8, p) !== 0x06054b50) continue;
    if (strictCommentLength && p + 22 + readU16LE(u8, p + 20) !== u8.length) continue;
    return p;
  }
  return -1;
}

/**
 * @param {Uint8Array} u8
 * @param {number} localOff
 * @param {number} compSize
 * @param {(kind: string, detail: string, cause?: unknown) => never} fail
 * @returns {Uint8Array}
 */
function extractLocalSlice(u8, localOff, compSize, fail) {
  if (localOff + 30 > u8.length || readU32LE(u8, localOff) !== 0x04034b50) {
    fail('local-header', 'local header broken');
  }
  const localNameLen = readU16LE(u8, localOff + 26);
  const localExtraLen = readU16LE(u8, localOff + 28);
  const dataOff = localOff + 30 + localNameLen + localExtraLen;
  if (dataOff + compSize > u8.length) fail('data-overrun', 'entry data overrun');
  return u8.subarray(dataOff, dataOff + compSize);
}

/**
 * @typedef {object} ZipListEntry
 * @property {string} name
 * @property {number} method
 * @property {number} flags
 * @property {number} crc
 * @property {number} compSize
 * @property {number} size
 * @property {number} offset
 * @property {Uint8Array} [data]
 */

/**
 * Parse a ZIP archive's central directory.
 * @param {Uint8Array} bytes
 * @param {{
 *   strictCommentLength?: boolean,
 *   eagerLocalData?: boolean,
 *   requireKnownMethod?: boolean,
 *   onError?: (kind: string, detail: string) => Error,
 * }} [options]
 * @returns {ZipListEntry[]}
 */
export function zipList(bytes, options = {}) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(0);
  const strictCommentLength = options.strictCommentLength ?? false;
  const eagerLocalData = options.eagerLocalData ?? false;
  const requireKnownMethod = options.requireKnownMethod ?? false;
  /** @type {(kind: string, detail: string) => never} */
  const fail = (kind, detail) => {
    if (options.onError) throw options.onError(kind, detail);
    throw new PackError(`ZIP_${kind.toUpperCase()}`, `zip: ${detail}`);
  };
  if (u8.length < 22) fail('too-short', 'too short');
  const eocd = findEocdOffset(u8, strictCommentLength);
  if (eocd < 0) fail('no-eocd', 'end of central directory not found');
  const count = readU16LE(u8, eocd + 10);
  const centralSize = readU32LE(u8, eocd + 12);
  const centralOff = readU32LE(u8, eocd + 16);
  const centralLimit = strictCommentLength ? u8.length : eocd;
  if (centralOff + centralSize > centralLimit) fail('central-range', 'central directory out of range');

  /** @type {ZipListEntry[]} */
  const out = [];
  let p = centralOff;
  for (let i = 0; i < count; i += 1) {
    if (p + 46 > u8.length || readU32LE(u8, p) !== 0x02014b50) {
      fail('central-header', 'central header broken');
    }
    const flags = readU16LE(u8, p + 8);
    const method = readU16LE(u8, p + 10);
    const crc = readU32LE(u8, p + 16);
    const compSize = readU32LE(u8, p + 20);
    const size = readU32LE(u8, p + 24);
    const nameLen = readU16LE(u8, p + 28);
    const extraLen = readU16LE(u8, p + 30);
    const commentLen = readU16LE(u8, p + 32);
    const offset = readU32LE(u8, p + 42);
    const nameEnd = p + 46 + nameLen;
    if (nameEnd > u8.length || nameEnd + extraLen + commentLen > u8.length) {
      fail('central-overrun', 'central entry overrun');
    }
    if ((flags & 0x0001) !== 0) fail('encrypted', 'encrypted entry');
    if (requireKnownMethod && method !== 0 && method !== 8) fail('method', `method ${method}`);
    const name = utf8Decode(u8.subarray(p + 46, nameEnd));
    /** @type {ZipListEntry} */
    const entry = { name, method, flags, crc, compSize, size, offset };
    if (eagerLocalData) entry.data = extractLocalSlice(u8, offset, compSize, fail);
    out.push(entry);
    p = nameEnd + extraLen + commentLen;
  }
  return out;
}

/**
 * @typedef {object} ZipReadEntryLike
 * @property {number} method
 * @property {number} compSize
 * @property {number} size
 * @property {number} crc
 * @property {number} offset
 * @property {Uint8Array} [data]
 */

/**
 * Extract and validate one ZIP entry (method 0 stored or method 8 deflated)
 * with streaming `maxBytes` cap, size check, and CRC-32 verification.
 * @param {Uint8Array} bytes
 * @param {ZipReadEntryLike} entry
 * @param {{ inflateRaw?: (bytes: Uint8Array, options: PumpTransformOptions) => Promise<Uint8Array>, maxBytes?: number, onError?: (kind: string, detail: string, cause?: unknown) => Error }} [options]
 * @returns {Promise<Uint8Array>}
 */
export async function zipReadEntry(bytes, entry, options = {}) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(0);
  const inflater = options.inflateRaw ?? inflateRaw;
  const maxBytes = options.maxBytes ?? Infinity;
  /** @type {(kind: string, detail: string, cause?: unknown) => never} */
  const fail = (kind, detail, cause) => {
    if (options.onError) throw options.onError(kind, detail, cause);
    throw new PackError(`ZIP_${kind.toUpperCase()}`, `zip: ${detail}`, { cause });
  };
  if (entry.method !== 0 && entry.method !== 8) {
    fail('method', `method ${entry.method}`);
  }
  const comp = entry.data instanceof Uint8Array
    ? entry.data
    : extractLocalSlice(u8, entry.offset, entry.compSize, fail);

  let data;
  if (entry.method === 0) {
    if (comp.length > maxBytes) fail('cap', `stored entry exceeded cap ${maxBytes}`);
    data = Uint8Array.from(comp);
  } else {
    data = await inflater(comp, { maxBytes });
    if (data.length > maxBytes) fail('cap', `inflated entry exceeded cap ${maxBytes}`);
  }
  if (data.length !== entry.size) fail('size', `size ${data.length} != ${entry.size}`);
  if (crc32(data) !== (entry.crc >>> 0)) fail('crc', 'crc mismatch');
  return data;
}

/**
 * In-memory root store (`rel -> Uint8Array`) with atomic snapshot/restore.
 * @param {Map<string, unknown> | null} [initial]
 * @param {{ coerceBytes?: boolean }} [options]
 */
export function createMapStore(initial = null, { coerceBytes = false } = {}) {
  /** @type {Map<string, unknown>} */
  const map = new Map();
  if (initial instanceof Map) {
    for (const [k, v] of initial) map.set(String(k), v);
  }
  return {
    list() { return [...map.keys()]; },
    /** @param {unknown} rel @returns {unknown} */
    read(rel) {
      const k = String(rel);
      return map.has(k) ? map.get(k) : null;
    },
    /** @param {unknown} rel @param {unknown} bytes @returns {void} */
    write(rel, bytes) {
      const val = coerceBytes ? (bytes instanceof Uint8Array ? bytes : new Uint8Array(0)) : bytes;
      map.set(String(rel), val);
    },
    /** @param {unknown} rel @returns {void} */
    remove(rel) { map.delete(String(rel)); },
    clear() { map.clear(); },
    snapshot() { return new Map(map); },
    /** @param {Map<string, unknown>} snap @returns {void} */
    restore(snap) {
      map.clear();
      for (const [k, v] of snap) map.set(k, v);
    },
  };
}

/**
 * In-memory single-blob undo slot store.
 * @param {unknown} [initial]
 * @param {{ strictBytes?: boolean }} [options]
 */
export function createSlotStore(initial = null, { strictBytes = false } = {}) {
  let slot = strictBytes ? (initial instanceof Uint8Array ? initial : null) : initial;
  return {
    has() { return strictBytes ? slot instanceof Uint8Array : (slot !== null && slot !== undefined); },
    read() { return slot; },
    /** @param {unknown} bytes @returns {void} */
    write(bytes) {
      slot = strictBytes ? (bytes instanceof Uint8Array ? bytes : new Uint8Array(0)) : bytes;
    },
    clear() { slot = null; },
  };
}

export {
  u8ToBase64 as b64Encode,
  base64ToU8 as b64Decode,
  u8ToBase64Url as b64UrlEncode,
  base64UrlToU8 as b64UrlDecode,
  bytesToHex as toHex,
};
