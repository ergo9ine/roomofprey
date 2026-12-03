// @ts-check
/** Canonical read-only Node.js ZIP EOCD / central-directory / local-header reader.
 *  Fixes the central-directory CRC-32 offset (+16, NOT +14 mod-date) once for all
 *  pack, staging, and asset-completeness callers. */
import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { crc32 as zlibCrc32, inflateRawSync } from 'node:zlib';

export const ZIP_EOCD_SIG = 0x06054b50;
export const ZIP_CD_SIG = 0x02014b50;
export const ZIP_LH_SIG = 0x04034b50;

const MAX_READ_CHUNK = 16 * 1024 * 1024;

/**
 * @param {string} message
 * @param {{ prefix?: string, code?: string }} [opts]
 * @returns {never}
 */
function failCorrupt(message, opts = {}) {
  const prefix = opts.prefix ?? 'zip-reader: corrupt zip';
  /** @type {Error & { code?: string }} */
  const error = new Error(`${prefix}: ${message}`);
  error.code = opts.code ?? 'ZIP_CORRUPT';
  throw error;
}

function asBuffer(source) {
  if (Buffer.isBuffer(source)) return source;
  if (source instanceof Uint8Array) return Buffer.from(source.buffer, source.byteOffset, source.byteLength);
  return null;
}

/** Read exactly `length` bytes at `position` from a file descriptor or Buffer. */
export function readAt(source, position, length, what, opts = {}) {
  const buf = asBuffer(source);
  if (buf) {
    if (position < 0 || length < 0 || position + length > buf.length) {
      failCorrupt(`short read in ${what} at ${position}`, opts);
    }
    return buf.subarray(position, position + length);
  }
  const out = Buffer.alloc(length);
  let done = 0;
  while (done < length) {
    const chunk = Math.min(length - done, MAX_READ_CHUNK);
    const n = readSync(source, out, done, chunk, position + done);
    if (n <= 0) failCorrupt(`short read in ${what} at ${position + done}`, opts);
    done += n;
  }
  return out;
}

/** Locate the end-of-central-directory record; returns its byte offset. */
export function findEocd(source, size, opts = {}) {
  const buf = asBuffer(source);
  const totalSize = size ?? (buf ? buf.length : fstatSync(source).size);
  const tailLength = Math.min(totalSize, 66000);
  const tail = readAt(source, totalSize - tailLength, tailLength, 'eocd scan', opts);
  for (let i = tail.length - 22; i >= 0; i -= 1) {
    if (tail.readUInt32LE(i) === ZIP_EOCD_SIG) {
      const commentLength = tail.readUInt16LE(i + 20);
      if (i + 22 + commentLength === tail.length) return totalSize - tailLength + i;
    }
  }
  failCorrupt('end-of-central-directory not found', opts);
}

/** Best-effort display name: UTF-8 text or `hex:<lowercase-hex>` when non-UTF-8. */
export function displayZipName(entry) {
  const text = entry.nameRaw.toString('utf8');
  if (text.includes(String.fromCharCode(0xfffd))) return `hex:${entry.nameRaw.toString('hex')}`;
  return text;
}

export function isUtf8CleanZipName(entry) {
  return !entry.nameRaw.toString('utf8').includes(String.fromCharCode(0xfffd));
}

/** Resolve an entry by exact UTF-8 name or `hex:<lowercase-hex>` byte selector. */
export function resolveZipSelector(entries, selector, label = 'zip-reader') {
  if (selector.startsWith('hex:')) {
    const want = selector.slice(4).toLowerCase();
    const found = entries.filter((e) => e.nameRaw.toString('hex') === want);
    if (found.length !== 1) throw new Error(`${label}: hex selector matches ${found.length} entries`);
    return found[0];
  }
  const want = Buffer.from(selector, 'utf8');
  const found = entries.filter((e) => e.nameRaw.equals(want));
  if (found.length !== 1) throw new Error(`${label}: name matches ${found.length} entries: ${selector}`);
  return found[0];
}

/** Parse central directory entries from a file path, open fd, or Buffer/Uint8Array.
 *  Always reads the real central-directory CRC-32 at offset +16 (not +14 mod-date). */
export function listZipEntries(source, opts = {}) {
  if (typeof source === 'string') {
    const fd = openSync(source, 'r');
    try {
      const res = listZipEntries(fd, opts);
      return { packPath: source, ...res };
    } finally {
      closeSync(fd);
    }
  }
  const buf = asBuffer(source);
  const size = buf ? buf.length : fstatSync(source).size;
  const eocd = findEocd(source, size, opts);
  const header = readAt(source, eocd, 22, 'eocd', opts);
  const count = header.readUInt16LE(10);
  const cdSize = header.readUInt32LE(12);
  const cdOff = header.readUInt32LE(16);
  const cd = readAt(source, cdOff, cdSize, 'central directory', opts);
  const entries = [];
  let o = 0;
  for (let i = 0; i < count; i += 1) {
    if (o + 46 > cd.length) failCorrupt(`central directory truncated at entry ${i}`, opts);
    if (cd.readUInt32LE(o) !== ZIP_CD_SIG) failCorrupt(`bad central sig at entry ${i}`, opts);
    const method = cd.readUInt16LE(o + 10);
    // ZIP APPNOTE §4.3.12: central directory CRC-32 lives at offset +16 (+14 is mod-date).
    const crc = cd.readUInt32LE(o + 16);
    const csize = cd.readUInt32LE(o + 20);
    const usize = cd.readUInt32LE(o + 24);
    const nl = cd.readUInt16LE(o + 28);
    const el = cd.readUInt16LE(o + 30);
    const cl = cd.readUInt16LE(o + 32);
    const lho = cd.readUInt32LE(o + 42);
    if (o + 46 + nl + el + cl > cd.length) failCorrupt(`central entry ${i} overruns central directory`, opts);
    const nameRaw = Buffer.from(cd.subarray(o + 46, o + 46 + nl));
    entries.push({ index: i, nameRaw, method, crc, csize, usize, lho });
    o += 46 + nl + el + cl;
  }
  return { size, count, entries };
}

/** Validate local header coherence and return the byte offset of the entry payload. */
export function localDataOffset(source, entry, opts = {}) {
  const name = displayZipName(entry);
  const lh = readAt(source, entry.lho, 30, `local header ${name}`, opts);
  if (lh.readUInt32LE(0) !== ZIP_LH_SIG) failCorrupt(`bad local sig for ${name}`, opts);
  if (lh.readUInt16LE(8) !== entry.method) failCorrupt(`method mismatch for ${name}`, opts);
  const nl = lh.readUInt16LE(26);
  const el = lh.readUInt16LE(28);
  const lname = readAt(source, entry.lho + 30, nl, `local name ${name}`, opts);
  if (!lname.equals(entry.nameRaw)) failCorrupt(`name mismatch for entry ${entry.index}`, opts);
  return entry.lho + 30 + nl + el;
}

/** Read and decode one entry from an open zip handle, fd, or Buffer. */
export function readZipEntry(zipOrSource, entry, opts = {}) {
  const source = zipOrSource && typeof zipOrSource === 'object' && 'fd' in zipOrSource
    ? zipOrSource.fd
    : zipOrSource;
  const name = displayZipName(entry);
  const dataOff = localDataOffset(source, entry, opts);
  const raw = readAt(source, dataOff, entry.csize, `data ${name}`, opts);
  const cdata = asBuffer(source) ? Buffer.from(raw) : raw;
  let out;
  if (entry.method === 0) {
    out = cdata;
  } else if (entry.method === 8) {
    if (opts.allowDeflate === false) {
      failCorrupt(opts.deflateMessage ?? `deflate entries not supported for ${name}`, opts);
    }
    out = inflateRawSync(cdata);
  } else {
    failCorrupt(`unsupported method ${entry.method} for ${name}`, opts);
  }
  if (out.length !== entry.usize) failCorrupt(`size mismatch for ${name}`, opts);
  if (opts.verifyCrc) {
    const got = zlibCrc32(out, 0) >>> 0;
    const want = entry.crc >>> 0;
    if (got !== want) {
      failCorrupt(`crc mismatch for ${name}: 0x${got.toString(16)} != 0x${want.toString(16)}`, opts);
    }
  }
  return out;
}

/**
 * @typedef {{
 *   index: number,
 *   nameRaw: Buffer,
 *   method: number,
 *   crc: number,
 *   csize: number,
 *   usize: number,
 *   lho: number,
 * }} ZipEntry
 */

/**
 * Open a ZIP file descriptor + central directory with deterministic `close()`.
 * @param {string} filePath
 * @param {{ prefix?: string, code?: string, label?: string, allowDeflate?: boolean, deflateMessage?: string, verifyCrc?: boolean }} [opts]
 */
export function openZip(filePath, opts = {}) {
  const fd = openSync(filePath, 'r');
  let closed = false;
  try {
    const { size, count, entries } = listZipEntries(fd, opts);
    const byName = new Map();
    for (const entry of entries) {
      const text = entry.nameRaw.toString('utf8');
      if (!byName.has(text)) byName.set(text, entry);
    }
    const close = () => {
      if (closed) return;
      closed = true;
      closeSync(fd);
    };
    return {
      filePath,
      fd,
      size,
      count,
      entries,
      byName,
      localDataOffset(entry) {
        return localDataOffset(fd, entry, opts);
      },
      readEntry(entryOrSelector, readOpts = {}) {
        const entry = typeof entryOrSelector === 'string'
          ? resolveZipSelector(entries, entryOrSelector, opts.label ?? 'zip-reader')
          : entryOrSelector;
        return readZipEntry(fd, entry, { ...opts, ...readOpts });
      },
      close,
      [Symbol.dispose]: close,
    };
  } catch (error) {
    closeSync(fd);
    throw error;
  }
}
