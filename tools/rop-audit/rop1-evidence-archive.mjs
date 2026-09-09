// Optional lossless evidence codec. Existing evidence schemas/writers are untouched.
// Literal UTF-8 bytes and SHA-pinned selected subtrees reconstruct the original
// JSON bytes, including key order, number spelling and whitespace. No sentinels
// are inserted into user JSON. An iterator is verified only when fully drained.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync,
  renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { createGunzip, gzipSync, gunzipSync } from 'node:zlib';

export const EVIDENCE_ARCHIVE_LIMITS = Object.freeze({ source_bytes: 512 * 1024 * 1024,
  archive_bytes: 128 * 1024 * 1024, encoded_bytes: 512 * 1024 * 1024,
  chunk_bytes: 4 * 1024 * 1024, literal_bytes: 32 * 1024, dictionary_value_bytes: 1024 * 1024,
  dictionary_entries: 100000, chunks: 4096, records: 2000000, depth: 128,
  key_bytes: 64 * 1024, manifest_bytes: 16 * 1024 * 1024,
  dictionary_cache_bytes: 32 * 1024 * 1024, materialized_bytes: 512 * 1024 * 1024 });
const CODEC = 'ROP_JSON_BYTE_SPANS_SHA_DICT_V1', SELECTED = new Set(['snapshot', 'dom', 'menu', 'mini']);
const SHA = /^[0-9a-f]{64}$/;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const check = (ok, message) => assert.ok(ok, message);
function limitsOf(input = {}) {
  check(input && Object.getPrototypeOf(input) === Object.prototype, 'Plain limits');
  const limits = { ...EVIDENCE_ARCHIVE_LIMITS };
  for (const [key, value] of Object.entries(input)) {
    check(Object.hasOwn(limits, key) && Number.isSafeInteger(value) && value > 0 && value <= limits[key], 'Limits only lower fixed bounds');
    limits[key] = value;
  }
  check(limits.chunk_bytes >= 64 && limits.literal_bytes + 5 <= limits.chunk_bytes, 'Chunk holds complete records');
  return limits;
}
function newDirectory(path) {
  check(typeof path === 'string' && isAbsolute(path), 'Absolute new archive directory');
  const directory = resolve(path), parent = dirname(directory);
  check(directory !== parent && basename(directory) && !existsSync(directory), 'Archive output must be new');
  check(lstatSync(parent).isDirectory() && !lstatSync(parent).isSymbolicLink(), 'Real output parent');
  check(resolve(realpathSync(parent)).toLowerCase() === parent.toLowerCase(), 'No redirected output parent');
  mkdirSync(directory);
  return directory;
}
function regularFile(directory, name) {
  check(typeof name === 'string' && /^(data|dict)-\d{6}\.gz$/.test(name) && basename(name) === name, 'Archive path traversal');
  const path = join(directory, name), stat = lstatSync(path);
  check(stat.isFile() && !stat.isSymbolicLink(), 'Regular archive chunk');
  return { path, stat };
}

class Sink {
  constructor(directory, limits) {
    this.directory = directory; this.limits = limits; this.stored = 0; this.encoded = 0;
    this.data = []; this.dataBytes = 0; this.dict = []; this.dictBytes = 0; this.byHash = new Map();
    this.manifest = { schema_version: 1, codec: CODEC, status: 'INCOMPLETE', limits,
      source: { bytes: 0, sha256: null }, data_chunks: [], dictionary_chunks: [], dictionary: [],
      top_level: [], records: 0, stats: { references: 0, referenced_bytes: 0, dictionary_bytes: 0 } };
    this.persist();
  }
  persist() {
    const bytes = Buffer.from(JSON.stringify(this.manifest) + '\n');
    check(bytes.length <= this.limits.manifest_bytes && this.stored + bytes.length <= this.limits.archive_bytes, 'Archive manifest/total size bound');
    const temp = join(this.directory, 'manifest.next'); writeFileSync(temp, bytes);
    renameSync(temp, join(this.directory, 'manifest.json'));
    return { path: join(this.directory, 'manifest.json'), bytes: bytes.length, sha256: digest(bytes) };
  }
  flush(kind) {
    const dictionary = kind === 'dict', parts = dictionary ? this.dict : this.data;
    if (!parts.length) return;
    const raw = Buffer.concat(parts), list = dictionary ? this.manifest.dictionary_chunks : this.manifest.data_chunks;
    check(this.manifest.data_chunks.length + this.manifest.dictionary_chunks.length < this.limits.chunks, 'Archive chunk bound');
    const bytes = gzipSync(raw, { level: 6 }), name = kind + '-' + String(list.length).padStart(6, '0') + '.gz';
    check(this.stored + bytes.length <= this.limits.archive_bytes, 'Archive compressed size bound');
    writeFileSync(join(this.directory, name), bytes, { flag: 'wx' }); this.stored += bytes.length;
    list.push({ file: name, bytes: bytes.length, sha256: digest(bytes), raw_bytes: raw.length, raw_sha256: digest(raw) });
    if (dictionary) { this.dict = []; this.dictBytes = 0; } else { this.data = []; this.dataBytes = 0; }
  }
  record(bytes) {
    check(++this.manifest.records <= this.limits.records, 'Archive record bound');
    check(bytes.length <= this.limits.chunk_bytes && this.encoded + bytes.length <= this.limits.encoded_bytes, 'Archive encoded size bound');
    if (this.dataBytes + bytes.length > this.limits.chunk_bytes) this.flush('data');
    this.data.push(bytes); this.dataBytes += bytes.length; this.encoded += bytes.length;
  }
  literal(bytes) {
    for (let at = 0; at < bytes.length; at += this.limits.literal_bytes) {
      const part = bytes.subarray(at, at + this.limits.literal_bytes), header = Buffer.alloc(5);
      header[0] = 0; header.writeUInt32LE(part.length, 1); this.record(Buffer.concat([header, part]));
    }
  }
  reference(bytes) {
    const sha256 = digest(bytes); let entry = this.byHash.get(sha256);
    if (!entry) {
      check(this.byHash.size < this.limits.dictionary_entries, 'Archive dictionary entry bound');
      check(this.encoded + bytes.length <= this.limits.encoded_bytes, 'Archive encoded dictionary size bound');
      if (this.dictBytes + bytes.length > this.limits.chunk_bytes) this.flush('dict');
      entry = { sha256, chunk: this.manifest.dictionary_chunks.length, offset: this.dictBytes, bytes: bytes.length };
      this.dict.push(bytes); this.dictBytes += bytes.length; this.byHash.set(sha256, entry); this.manifest.dictionary.push(entry);
      this.manifest.stats.dictionary_bytes += bytes.length;
      this.encoded += bytes.length;
    }
    const record = Buffer.alloc(33); record[0] = 1; Buffer.from(sha256, 'hex').copy(record, 1); this.record(record);
    this.manifest.stats.references++; this.manifest.stats.referenced_bytes += bytes.length;
  }
  complete(source, topLevel) {
    this.flush('dict'); this.flush('data'); this.manifest.source = source; this.manifest.top_level = topLevel;
    this.manifest.encoded_bytes = this.encoded; this.manifest.status = 'COMPLETE';
    const pin = this.persist(); return { status: 'COMPLETE', ...pin, source, stats: this.manifest.stats,
      chunks: this.manifest.data_chunks.length + this.manifest.dictionary_chunks.length, archive_bytes: this.stored + pin.bytes };
  }
  incomplete(error) {
    this.manifest.status = 'INCOMPLETE'; this.manifest.error = String(error?.message ?? error).slice(0, 512);
    // Retain any already written chunks; never promote an incomplete run.
    try { this.persist(); } catch { /* original size/IO failure remains authoritative */ }
  }
}

// Streaming grammar validation and byte-span index. Only selected container
// values are buffered; oversized candidates fall back to original literal bytes.
class Scanner {
  constructor(limits, sink = null) {
    this.limits = limits; this.sink = sink; this.stack = []; this.root = 'value'; this.lex = null;
    this.offset = 0; this.capture = null; this.blockedDepth = null; this.top = []; this.topPending = null;
    this.utf8 = new TextDecoder('utf-8', { fatal: true });
  }
  frame() { return this.stack.at(-1); }
  needValue(at) {
    const f = this.frame(); check(f ? ['value', 'valueOrEnd'].includes(f.phase) : this.root === 'value', 'JSON value grammar');
    if (this.stack.length === 1 && f.kind === 'object') this.topPending = { key: f.key, start: at };
  }
  doneValue(at) {
    const f = this.frame();
    if (this.stack.length === 1 && f.kind === 'object') { check(this.topPending, 'Top-level source index'); this.top.push({ ...this.topPending, end: at }); this.topPending = null; }
    if (f) f.phase = 'commaOrEnd'; else this.root = 'done';
  }
  primitive(at) {
    const token = this.lex.parts.join('');
    check(token === 'true' || token === 'false' || token === 'null' || /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(token), 'JSON primitive grammar');
    this.lex = null; this.doneValue(at);
  }
  feed(bytes) {
    this.utf8.decode(bytes, { stream: true }); let literalStart = 0, captureStart = this.capture ? 0 : null;
    for (let i = 0; i < bytes.length; i++) {
      const c = bytes[i], at = this.offset + i;
      if (this.lex?.kind === 'primitive') {
        if (![9, 10, 13, 32, 44, 93, 125].includes(c)) { check(this.lex.parts.length < 128, 'JSON number/token bound'); this.lex.parts.push(String.fromCharCode(c)); continue; }
        this.primitive(at);
      }
      if (this.lex?.kind === 'string') {
        const s = this.lex;
        if (s.key) { s.parts.push(c); check(s.parts.length <= this.limits.key_bytes, 'JSON key bound'); }
        if (s.unicode) { check((c >= 48 && c <= 57) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102), 'JSON Unicode escape'); s.unicode--; continue; }
        if (s.escape) { check([34, 47, 92, 98, 102, 110, 114, 116, 117].includes(c), 'JSON string escape'); s.escape = false; if (c === 117) s.unicode = 4; continue; }
        check(c >= 32, 'JSON string control byte');
        if (c === 92) { s.escape = true; continue; }
        if (c === 34) {
          if (s.key) { const f = this.frame(); f.key = JSON.parse(Buffer.from(s.parts).toString('utf8')); f.phase = 'colon'; }
          else this.doneValue(at + 1);
          this.lex = null;
        }
        continue;
      }
      if ([9, 10, 13, 32].includes(c)) continue;
      const f = this.frame();
      if (c === 34) {
        const key = f?.kind === 'object' && ['key', 'keyOrEnd'].includes(f.phase);
        if (!key) this.needValue(at);
        this.lex = { kind: 'string', key, parts: key ? [34] : [], escape: false, unicode: 0 }; continue;
      }
      if (c === 123 || c === 91) {
        this.needValue(at);
        if (this.sink && !this.capture && this.blockedDepth === null && f?.kind === 'object' && SELECTED.has(f.key)) {
          this.sink.literal(bytes.subarray(literalStart, i));
          this.capture = { depth: this.stack.length, parts: [], bytes: 0 }; captureStart = i;
        }
        check(this.stack.length < this.limits.depth, 'JSON depth bound');
        this.stack.push({ kind: c === 123 ? 'object' : 'array', phase: c === 123 ? 'keyOrEnd' : 'valueOrEnd', key: null }); continue;
      }
      if (c === 125 || c === 93) {
        check(f && f.kind === (c === 125 ? 'object' : 'array') && (f.phase === 'commaOrEnd' || f.phase === (c === 125 ? 'keyOrEnd' : 'valueOrEnd')), 'JSON container close');
        this.stack.pop(); this.doneValue(at + 1);
        if (this.capture && this.stack.length === this.capture.depth) {
          const part = bytes.subarray(captureStart, i + 1); this.capture.parts.push(part); this.capture.bytes += part.length;
          const value = Buffer.concat(this.capture.parts);
          if (value.length <= this.limits.dictionary_value_bytes && value.length <= this.limits.chunk_bytes) this.sink.reference(value);
          else this.sink.literal(value);
          this.capture = null; captureStart = null; literalStart = i + 1;
        }
        if (this.blockedDepth === this.stack.length) this.blockedDepth = null;
        continue;
      }
      if (c === 58) { check(f?.kind === 'object' && f.phase === 'colon', 'JSON colon'); f.phase = 'value'; continue; }
      if (c === 44) { check(f?.phase === 'commaOrEnd', 'JSON comma'); f.phase = f.kind === 'object' ? 'key' : 'value'; continue; }
      this.needValue(at); check(c === 45 || (c >= 48 && c <= 57) || [116, 102, 110].includes(c), 'JSON token start');
      this.lex = { kind: 'primitive', parts: [String.fromCharCode(c)] };
    }
    if (this.capture) {
      const part = bytes.subarray(captureStart); this.capture.parts.push(part); this.capture.bytes += part.length;
      if (this.capture.bytes > Math.min(this.limits.dictionary_value_bytes, this.limits.chunk_bytes)) {
        for (const value of this.capture.parts) this.sink.literal(value);
        this.blockedDepth = this.capture.depth; this.capture = null;
      }
    } else if (this.sink) this.sink.literal(bytes.subarray(literalStart));
    this.offset += bytes.length;
  }
  finish() { this.utf8.decode(); if (this.lex?.kind === 'primitive') this.primitive(this.offset); check(!this.lex && !this.stack.length && this.root === 'done' && !this.capture, 'Complete JSON document'); return this.top; }
}

function* jsonTokens(value, limits, active = new Set(), depth = 0) {
  check(depth <= limits.depth, 'JSON value depth bound');
  if (value === null || typeof value === 'boolean' || typeof value === 'number') {
    check(typeof value !== 'number' || Number.isFinite(value), 'Finite JSON number'); yield Buffer.from(JSON.stringify(value)); return;
  }
  if (typeof value === 'string') {
    yield Buffer.from('"');
    for (let at = 0; at < value.length;) {
      let end = Math.min(at + 4096, value.length);
      if (end < value.length && value.charCodeAt(end - 1) >= 0xd800 && value.charCodeAt(end - 1) <= 0xdbff && value.charCodeAt(end) >= 0xdc00 && value.charCodeAt(end) <= 0xdfff) end--;
      yield Buffer.from(JSON.stringify(value.slice(at, end)).slice(1, -1)); at = end;
    }
    yield Buffer.from('"'); return;
  }
  check(value && typeof value === 'object' && (Array.isArray(value) || [Object.prototype, null].includes(Object.getPrototypeOf(value))), 'Plain JSON value');
  check(!active.has(value), 'No JSON cycles'); active.add(value);
  const hook = Object.getOwnPropertyDescriptor(value, 'toJSON');
  check(!hook || (Object.hasOwn(hook, 'value') && typeof hook.value !== 'function'), 'No JSON serialization hooks');
  const array = Array.isArray(value), keys = array ? null : Object.keys(value), length = array ? value.length : keys.length;
  yield Buffer.from(array ? '[' : '{');
  for (let index = 0; index < length; index++) {
    if (index) yield Buffer.from(','); const key = array ? String(index) : keys[index], property = Object.getOwnPropertyDescriptor(value, key);
    check(property && Object.hasOwn(property, 'value'), 'Own JSON data value, no holes/accessors');
    if (!array) { yield* jsonTokens(key, limits, active, depth + 1); yield Buffer.from(':'); }
    yield* jsonTokens(property.value, limits, active, depth + 1);
  }
  yield Buffer.from(array ? ']' : '}'); active.delete(value);
}
function* serialized(value, limits) {
  let parts = [], size = 0;
  for (const token of jsonTokens(value, limits)) {
    if (size + token.length > limits.literal_bytes && size) { yield Buffer.concat(parts); parts = []; size = 0; }
    parts.push(token); size += token.length;
  }
  parts.push(Buffer.from('\n')); yield Buffer.concat(parts);
}
async function writeStream(options, input) {
  const limits = limitsOf(options.limits), directory = newDirectory(options.directory), sink = new Sink(directory, limits);
  const scanner = new Scanner(limits, sink), sourceHash = createHash('sha256'); let sourceBytes = 0;
  try {
    for await (const incoming of input) {
      check(Buffer.isBuffer(incoming) || incoming instanceof Uint8Array, 'Byte stream input');
      const bytes = Buffer.from(incoming.buffer, incoming.byteOffset, incoming.byteLength);
      sourceBytes += bytes.length; check(sourceBytes <= limits.source_bytes, 'Archive source size bound'); sourceHash.update(bytes);
      for (let at = 0; at < bytes.length; at += limits.literal_bytes) scanner.feed(bytes.subarray(at, at + limits.literal_bytes));
    }
    return sink.complete({ bytes: sourceBytes, sha256: sourceHash.digest('hex') }, scanner.finish());
  } catch (error) { sink.manifest.source.bytes = sourceBytes; sink.incomplete(error); throw error; }
}
export async function writeEvidenceArchive({ directory, value, limits }) {
  return writeStream({ directory, limits }, serialized(value, limitsOf(limits)));
}
export async function writeEvidenceArchiveFromJsonFile({ directory, inputPath, encoding = 'identity', limits }) {
  check(typeof inputPath === 'string' && isAbsolute(inputPath) && lstatSync(inputPath).isFile() && !lstatSync(inputPath).isSymbolicLink(), 'Regular absolute JSON input');
  check(encoding === 'identity' || encoding === 'gzip', 'Declared input encoding');
  const input = createReadStream(inputPath, { highWaterMark: EVIDENCE_ARCHIVE_LIMITS.literal_bytes });
  const decoded = encoding === 'gzip' ? input.pipe(createGunzip()) : input;
  if (decoded !== input) input.on('error', error => decoded.destroy(error));
  try { return await writeStream({ directory, limits }, decoded); }
  finally { input.destroy(); if (decoded !== input) decoded.destroy(); }
}

function admitted(directory, expectedManifestSha256) {
  check(typeof directory === 'string' && isAbsolute(directory) && lstatSync(directory).isDirectory() && !lstatSync(directory).isSymbolicLink(), 'Real archive directory');
  const path = join(directory, 'manifest.json'), stat = lstatSync(path);
  check(stat.isFile() && !stat.isSymbolicLink() && stat.size <= EVIDENCE_ARCHIVE_LIMITS.manifest_bytes, 'Manifest file bound');
  const bytes = readFileSync(path); if (expectedManifestSha256 !== undefined) check(SHA.test(expectedManifestSha256) && digest(bytes) === expectedManifestSha256, 'Manifest SHA');
  const m = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  check(m.schema_version === 1 && m.codec === CODEC && m.status === 'COMPLETE', 'Only complete archive admitted');
  const limits = limitsOf(m.limits); check(SHA.test(m.source?.sha256) && Number.isSafeInteger(m.source.bytes) && m.source.bytes > 0 && m.source.bytes <= limits.source_bytes, 'Source pin');
  check(Array.isArray(m.data_chunks) && Array.isArray(m.dictionary_chunks) && Array.isArray(m.dictionary) && Array.isArray(m.top_level), 'Archive arrays');
  check(m.data_chunks.length + m.dictionary_chunks.length <= limits.chunks && m.dictionary.length <= limits.dictionary_entries, 'Archive array bounds');
  let total = bytes.length, encoded = 0;
  for (const [kind, chunks] of [['data', m.data_chunks], ['dict', m.dictionary_chunks]]) for (const [index, chunk] of chunks.entries()) {
    check(chunk.file === kind + '-' + String(index).padStart(6, '0') + '.gz' && SHA.test(chunk.sha256) && SHA.test(chunk.raw_sha256), 'Sequential pinned chunk');
    check(Number.isSafeInteger(chunk.bytes) && chunk.bytes > 0 && Number.isSafeInteger(chunk.raw_bytes) && chunk.raw_bytes > 0 && chunk.raw_bytes <= limits.chunk_bytes, 'Chunk sizes');
    const file = regularFile(directory, chunk.file); check(file.stat.size === chunk.bytes, 'Chunk file size'); total += chunk.bytes; encoded += chunk.raw_bytes;
  }
  check(total <= limits.archive_bytes && encoded === m.encoded_bytes && encoded <= limits.encoded_bytes, 'Archive cumulative sizes');
  check(Number.isSafeInteger(m.records) && m.records > 0 && m.records <= limits.records, 'Record count bound');
  return { directory, manifest: m, limits };
}
function chunkBytes(context, chunk) {
  const bytes = readFileSync(regularFile(context.directory, chunk.file).path); check(digest(bytes) === chunk.sha256, 'Compressed chunk SHA');
  const raw = gunzipSync(bytes, { maxOutputLength: context.limits.chunk_bytes });
  check(raw.length === chunk.raw_bytes && digest(raw) === chunk.raw_sha256, 'Raw chunk SHA/length'); return raw;
}
export async function* iterateEvidenceArchive({ directory, expectedManifestSha256 }) {
  const context = admitted(directory, expectedManifestSha256), { manifest: m, limits } = context, entries = new Map(), cache = new Map(); let cacheBytes = 0;
  const load = index => {
    if (cache.has(index)) { const bytes = cache.get(index); cache.delete(index); cache.set(index, bytes); return bytes; }
    const bytes = chunkBytes(context, m.dictionary_chunks[index]);
    while (cache.size && cacheBytes + bytes.length > limits.dictionary_cache_bytes) { const oldest = cache.keys().next().value; cacheBytes -= cache.get(oldest).length; cache.delete(oldest); }
    if (bytes.length <= limits.dictionary_cache_bytes) { cache.set(index, bytes); cacheBytes += bytes.length; } return bytes;
  };
  let previousChunk = -1, nextOffset = 0;
  for (const entry of m.dictionary) {
    check(SHA.test(entry.sha256) && !entries.has(entry.sha256) && Number.isSafeInteger(entry.chunk) && entry.chunk >= 0 && entry.chunk < m.dictionary_chunks.length, 'Dictionary identity');
    check(Number.isSafeInteger(entry.bytes) && entry.bytes > 0 && entry.bytes <= limits.dictionary_value_bytes && Number.isSafeInteger(entry.offset), 'Dictionary value bound');
    if (entry.chunk !== previousChunk) { check(entry.chunk === previousChunk + 1, 'Dictionary chunk order'); if (previousChunk >= 0) check(nextOffset === m.dictionary_chunks[previousChunk].raw_bytes, 'Dictionary full coverage'); previousChunk = entry.chunk; nextOffset = 0; }
    check(entry.offset === nextOffset && entry.offset + entry.bytes <= m.dictionary_chunks[entry.chunk].raw_bytes, 'Dictionary contiguous spans');
    const bytes = load(entry.chunk).subarray(entry.offset, entry.offset + entry.bytes); check(digest(bytes) === entry.sha256, 'Dictionary value SHA'); entries.set(entry.sha256, entry); nextOffset += entry.bytes;
  }
  check((previousChunk === -1 && !m.dictionary_chunks.length) || (previousChunk === m.dictionary_chunks.length - 1 && nextOffset === m.dictionary_chunks[previousChunk].raw_bytes), 'Dictionary coverage');
  const sourceHash = createHash('sha256'), scanner = new Scanner(limits); let sourceBytes = 0, records = 0;
  for (const chunk of m.data_chunks) {
    const raw = chunkBytes(context, chunk); let at = 0;
    while (at < raw.length) {
      check(++records <= limits.records, 'Read record bound'); const tag = raw[at++]; let bytes;
      if (tag === 0) { check(at + 4 <= raw.length, 'Literal header'); const length = raw.readUInt32LE(at); at += 4; check(length > 0 && length <= limits.literal_bytes && at + length <= raw.length, 'Literal span'); bytes = raw.subarray(at, at + length); at += length; }
      else { check(tag === 1 && at + 32 <= raw.length, 'Reference record'); const hash = raw.subarray(at, at + 32).toString('hex'); at += 32; const entry = entries.get(hash); check(entry, 'Known dictionary reference'); bytes = load(entry.chunk).subarray(entry.offset, entry.offset + entry.bytes); }
      sourceBytes += bytes.length; check(sourceBytes <= limits.source_bytes, 'Restored source bound'); sourceHash.update(bytes); scanner.feed(bytes); yield bytes;
    }
  }
  const top = scanner.finish(); check(records === m.records && sourceBytes === m.source.bytes && sourceHash.digest('hex') === m.source.sha256, 'Restored source SHA/length/order');
  check(JSON.stringify(top) === JSON.stringify(m.top_level), 'Verified top-level byte index');
}
export async function readEvidenceArchive({ directory, selectedTopLevel, expectedManifestSha256, materializedBytes = EVIDENCE_ARCHIVE_LIMITS.materialized_bytes }) {
  check(Number.isSafeInteger(materializedBytes) && materializedBytes > 0 && materializedBytes <= EVIDENCE_ARCHIVE_LIMITS.materialized_bytes, 'Materialization bound');
  const { manifest } = admitted(directory, expectedManifestSha256);
  if (selectedTopLevel !== undefined) check(Array.isArray(selectedTopLevel) && selectedTopLevel.every(key => typeof key === 'string') && new Set(selectedTopLevel).size === selectedTopLevel.length, 'Selected top-level names');
  const ranges = selectedTopLevel === undefined ? [{ start: 0, end: manifest.source.bytes, parts: [] }]
    : manifest.top_level.filter(item => selectedTopLevel.includes(item.key)).map(item => ({ ...item, parts: [] }));
  let offset = 0, retained = 0;
  for await (const bytes of iterateEvidenceArchive({ directory, expectedManifestSha256 })) {
    for (const range of ranges) { const start = Math.max(0, range.start - offset), end = Math.min(bytes.length, range.end - offset);
      if (end > start) { retained += end - start; check(retained <= materializedBytes, 'Selected/full materialization size bound'); range.parts.push(Buffer.from(bytes.subarray(start, end))); } }
    offset += bytes.length;
  }
  if (selectedTopLevel === undefined) return JSON.parse(Buffer.concat(ranges[0].parts).toString('utf8'));
  // Parse a reconstructed selected object, rather than assigning keys, so
  // __proto__ and duplicate original keys retain normal JSON semantics/order.
  let size = 2; const fields = ranges.map(range => { const key = Buffer.from(JSON.stringify(range.key) + ':'); const value = Buffer.concat(range.parts); size += key.length + value.length + 1; check(size <= materializedBytes, 'Selected object size bound'); return Buffer.concat([key, value]); });
  return JSON.parse(Buffer.concat([Buffer.from('{'), ...fields.flatMap((field, index) => index ? [Buffer.from(','), field] : [field]), Buffer.from('}')]).toString('utf8'));
}
