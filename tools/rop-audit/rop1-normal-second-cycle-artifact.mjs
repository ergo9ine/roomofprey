// Fixed second-cycle-only writer. The old 512MiB/128MiB writer is untouched.
// JSON.stringify uses bounded strings/scalars or proven <=1MiB frozen selected
// subtrees, never the report/large arrays. Per-write identity caches are bounded.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, ftruncateSync, lstatSync, openSync, writeSync } from 'node:fs';
import { dirname, isAbsolute } from 'node:path';
import { Readable, Transform, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import { types } from 'node:util';

export const NORMAL_SECOND_CYCLE_WEB_ARTIFACT_LIMITS = Object.freeze({
  uncompressed_bytes: 2 * 1024 * 1024 * 1024, compressed_bytes: 256 * 1024 * 1024,
  chunk_bytes: 64 * 1024, depth: 128,
  serialization: 'streamed JSON.stringify-equivalent + newline, all fields retained',
});
function limitsOf(input = {}) {
  const result = { ...NORMAL_SECOND_CYCLE_WEB_ARTIFACT_LIMITS };
  for (const [key, value] of Object.entries(input)) {
    assert.ok(key !== 'serialization' && Object.hasOwn(result, key) && Number.isSafeInteger(value) && value > 0 && value <= result[key], 'Second-cycle limits only lower fixed caps'); result[key] = value;
  }
  assert.ok(result.chunk_bytes >= 256, 'Minimum bounded chunk'); return result;
}
// Selected fields may use JSON.stringify only after a conservative <=1MiB
// preflight proves every descendant frozen and the existing token semantics.
const SELECTED = new Set(['snapshot', 'dom', 'menu', 'mini']);
const CACHE_CAPS = Object.freeze({ selected_bytes: 1024 * 1024, retained_bytes: 128 * 1024 * 1024,
  entries: 100000, small_entries: 4096, small_bytes: 1024 * 1024, visits: 100000 });
const PUNCTUATION = Object.freeze(Object.fromEntries(['{', '}', '[', ']', ',', ':', '"', '\n', 'null', 'true', 'false'].map(token => [token, Buffer.from(token)])));
function contextOf(limits) { return { limits, selected: new WeakMap(), small: new Map(), retainedBytes: 0, entries: 0, smallBytes: 0 }; }
function smallToken(context, key, make) {
  if (context.small.has(key)) return context.small.get(key);
  const bytes = make(), cost = bytes.length + key.length * 2;
  if (context.small.size < CACHE_CAPS.small_entries && context.smallBytes + cost <= CACHE_CAPS.small_bytes) {
    context.small.set(key, bytes); context.smallBytes += cost;
  }
  return bytes;
}
function scalar(value, context) {
  if (value === null || typeof value === 'number' && !Number.isFinite(value)) return PUNCTUATION.null;
  if (typeof value === 'boolean') return PUNCTUATION[String(value)];
  if (typeof value === 'number') return smallToken(context, 'n:' + String(value), () => Buffer.from(JSON.stringify(value)));
  if (value.length <= 256) return smallToken(context, 's:' + value, () => Buffer.from(JSON.stringify(value)));
  return Buffer.from(JSON.stringify(value));
}
function containerShape(value) {
  assert.ok(value && typeof value === 'object', 'Plain JSON evidence');
  assert.ok(!types.isProxy(value), 'No JSON evidence proxies');
  const array = Array.isArray(value), proto = Object.getPrototypeOf(value);
  assert.ok(array ? proto === Array.prototype : proto === Object.prototype || proto === null, 'Plain JSON evidence prototype');
  for (let owner = value; owner; owner = Object.getPrototypeOf(owner)) {
    const hook = Object.getOwnPropertyDescriptor(owner, 'toJSON');
    assert.ok(!hook || Object.hasOwn(hook, 'value') && typeof hook.value !== 'function', 'No evidence JSON hooks');
    const tag = Object.getOwnPropertyDescriptor(owner, Symbol.toStringTag);
    assert.ok(!tag || Object.hasOwn(tag, 'value'), 'No JSON evidence accessors');
  }
  return array;
}
function frozenBound(value, context, depth) {
  let budget = CACHE_CAPS.selected_bytes, visits = 0, maximumDepth = depth; const active = new Set();
  function charge(bytes) { budget -= bytes; return budget >= 0; }
  function visit(node, at) {
    if (++visits > CACHE_CAPS.visits || at > context.limits.depth) return false;
    maximumDepth = Math.max(maximumDepth, at);
    if (node === null || typeof node === 'boolean') return charge(5);
    if (typeof node === 'number') return charge(32);
    if (typeof node === 'string') return charge(2 + node.length * 6);
    if (!node || typeof node !== 'object' || !Object.isFrozen(node) || active.has(node)) return false;
    const array = containerShape(node);
    active.add(node); if (!charge(2)) return false;
    const keys = array ? null : Object.keys(node), length = array ? node.length : keys.length;
    for (let index = 0; index < length; index++) {
      const key = array ? String(index) : keys[index], descriptor = Object.getOwnPropertyDescriptor(node, key);
      // Holes are outside the stored JSON-clone domain, even when inherited
      // numeric values exist. Neither shortcut nor fallback may admit them.
      assert.ok(!array || descriptor, 'Dense own JSON array indices');
      assert.ok(descriptor && Object.hasOwn(descriptor, 'value'), 'No JSON evidence accessors');
      const child = descriptor.value, absent = ['undefined', 'function', 'symbol'].includes(typeof child);
      if (absent && !array) continue;
      if (!charge(1 + (array ? 0 : 3 + key.length * 6)) || !visit(absent ? null : child, at + 1)) return false;
    }
    active.delete(node); return true;
  }
  return visit(value, depth) ? maximumDepth - depth : null;
}
function selectedToken(value, field, context, depth) {
  if (!SELECTED.has(field) || !value || typeof value !== 'object') return null;
  const found = context.selected.get(value);
  if (found) return depth + found.depth <= context.limits.depth ? found.bytes : null;
  const relativeDepth = frozenBound(value, context, depth); if (relativeDepth === null) return null;
  const bytes = Buffer.from(JSON.stringify(value));
  assert.ok(bytes.length <= CACHE_CAPS.selected_bytes, 'Bounded selected JSON subtree');
  // Cache capacity limits retention, not the already-proven bounded native
  // serialization. Overflow values remain transient and are revalidated on
  // each visit; neither identity entries nor retained bytes exceed their caps.
  if (context.entries < CACHE_CAPS.entries && context.retainedBytes + bytes.length <= CACHE_CAPS.retained_bytes) {
    context.selected.set(value, { bytes, depth: relativeDepth }); context.retainedBytes += bytes.length; context.entries++;
  }
  return bytes;
}
function* tokens(value, context, active = new Set(), depth = 0, field = '') {
  const limits = context.limits; assert.ok(depth <= limits.depth, 'Second-cycle JSON depth bound');
  if (typeof value === 'string') {
    if (2 + value.length * 6 <= limits.chunk_bytes) { yield scalar(value, context); return; }
    yield PUNCTUATION['"'];
    for (let at = 0; at < value.length;) {
      let end = Math.min(at + Math.min(4096, Math.floor(limits.chunk_bytes / 6)), value.length);
      if (end < value.length && value.charCodeAt(end - 1) >= 0xd800 && value.charCodeAt(end - 1) <= 0xdbff && value.charCodeAt(end) >= 0xdc00 && value.charCodeAt(end) <= 0xdfff) end--;
      yield Buffer.from(JSON.stringify(value.slice(at, end)).slice(1, -1)); at = end;
    }
    yield PUNCTUATION['"']; return;
  }
  if (value === null || typeof value === 'boolean' || typeof value === 'number') { yield scalar(value, context); return; }
  const array = containerShape(value);
  assert.ok(!active.has(value), 'No JSON cycles');
  const cached = selectedToken(value, field, context, depth);
  if (cached) { for (let at = 0; at < cached.length; at += limits.chunk_bytes) yield cached.subarray(at, at + limits.chunk_bytes); return; }
  active.add(value);
  const keys = array ? null : Object.keys(value), length = array ? value.length : keys.length;
  yield PUNCTUATION[array ? '[' : '{']; let emitted = 0;
  for (let index = 0; index < length; index++) {
    const key = array ? String(index) : keys[index], descriptor = Object.getOwnPropertyDescriptor(value, key);
    assert.ok(!array || descriptor, 'Dense own JSON array indices');
    assert.ok(descriptor && Object.hasOwn(descriptor, 'value'), 'No JSON evidence accessors');
    let child = descriptor?.value; const absent = ['undefined', 'function', 'symbol'].includes(typeof child);
    if (absent && !array) continue; if (absent) child = null;
    if (emitted++) yield PUNCTUATION[','];
    if (!array) {
      if (3 + key.length * 6 <= limits.chunk_bytes) {
        yield smallToken(context, 'k:' + key, () => Buffer.from(JSON.stringify(key) + ':'));
      } else { yield* tokens(key, context, active, depth + 1); yield PUNCTUATION[':']; }
    }
    yield* tokens(child, context, active, depth + 1, key);
  }
  yield PUNCTUATION[array ? ']' : '}']; active.delete(value);
}
function* chunks(value, limits) {
  const context = contextOf(limits); let parts = [], size = 0;
  for (const part of tokens(value, context)) {
    assert.ok(part.length <= limits.chunk_bytes, 'Bounded JSON fragment');
    if (size && size + part.length > limits.chunk_bytes) { yield Buffer.concat(parts); parts = []; size = 0; }
    parts.push(part); size += part.length;
  }
  if (size + 1 > limits.chunk_bytes) { yield Buffer.concat(parts); parts = []; }
  parts.push(PUNCTUATION['\n']); yield Buffer.concat(parts);
}
function writeAll(fd, bytes, position = null) { let at = 0; while (at < bytes.length) { const written = writeSync(fd, bytes, at, bytes.length - at, position === null ? null : position + at); assert.ok(written > 0, 'Artifact write progress'); at += written; } }
function seal(fd, value) { const bytes = Buffer.from(JSON.stringify(value) + '\n'); ftruncateSync(fd, 0); writeAll(fd, bytes, 0); fsyncSync(fd); }

export async function durableNormalSecondCycleWebArtifact(path, value, { limits: input } = {}) {
  const limits = limitsOf(input); assert.ok(typeof path === 'string' && isAbsolute(path), 'Absolute artifact output');
  assert.ok(lstatSync(dirname(path)).isDirectory() && !lstatSync(dirname(path)).isSymbolicLink(), 'Owned real artifact parent');
  const sealPath = path + '.seal.json'; assert.ok(!existsSync(path) && !existsSync(sealPath), 'New artifact output, no overwrite');
  let fd, sealFd, rawBytes = 0, compressedBytes = 0;
  const rawHash = createHash('sha256'), compressedHash = createHash('sha256');
  try {
    fd = openSync(path, 'wx'); sealFd = openSync(sealPath, 'wx'); seal(sealFd, { status: 'INCOMPLETE', path, caps: limits });
    const rawCounter = new Transform({ transform(bytes, encoding, callback) {
      if (bytes.length > limits.chunk_bytes || rawBytes + bytes.length > limits.uncompressed_bytes) return callback(new Error('Second-cycle uncompressed artifact cap'));
      rawBytes += bytes.length; rawHash.update(bytes); callback(null, bytes);
    } });
    const output = new Writable({ write(bytes, encoding, callback) {
      try { assert.ok(compressedBytes + bytes.length <= limits.compressed_bytes, 'Second-cycle compressed artifact cap'); writeAll(fd, bytes); compressedBytes += bytes.length; compressedHash.update(bytes); callback(); }
      catch (error) { callback(error); }
    } });
    await pipeline(Readable.from(chunks(value, limits)), rawCounter, createGzip({ level: 6 }), output);
    fsyncSync(fd);
    const pin = { path, bytes: compressedBytes, sha256: compressedHash.digest('hex'), encoding: 'gzip',
      serialization: limits.serialization, uncompressed_bytes: rawBytes, uncompressed_sha256: rawHash.digest('hex') };
    seal(sealFd, { status: 'COMPLETE', artifact: pin, caps: limits }); return pin;
  } catch (error) {
    if (fd !== undefined) try { fsyncSync(fd); } catch { /* retained partial remains incomplete */ }
    if (sealFd !== undefined) try { seal(sealFd, { status: 'INCOMPLETE', path, accepted_raw_bytes: rawBytes,
      accepted_compressed_bytes: compressedBytes, error: String(error?.message ?? error).slice(0, 512), caps: limits }); } catch { /* initial seal remains incomplete */ }
    error.partial_artifact = { path, seal_path: sealPath, status: 'INCOMPLETE' }; throw error;
  } finally { if (fd !== undefined) closeSync(fd); if (sealFd !== undefined) closeSync(sealFd); }
}
