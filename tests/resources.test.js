import test from 'node:test';
import assert from 'node:assert/strict';
import { BinaryReader } from '../src/core/binary.js';
import { resourceHash, parseVfs, parseCatalog, indexNamedResources } from '../src/resources/vfs.js';

const concat = (...arrays) => Uint8Array.from(arrays.flatMap(a => [...a]));
function u32(value) { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, value, true); return b; }
const record = (hash, bytes) => concat(u32(hash), u32(bytes.length), bytes);
const catalog = names => concat(u32(names.length), ...names.map(n => new TextEncoder().encode(n + '\0')));

test('binary reads respect subarray boundaries and little endian signedness', () => {
  const r = new BinaryReader(Uint8Array.of(99, 255, 0x34, 0x12, 88).subarray(1, 4));
  assert.equal(r.i8(), -1);
  assert.equal(r.u16(), 0x1234);
  assert.throws(() => r.u8(), RangeError);
  assert.throws(() => r.seek(-1), RangeError);
  assert.throws(() => r.take(0.5), RangeError);
});

test('native hash matches independently recovered real resource IDs', () => {
  assert.equal(resourceHash('c/RPT'), 0x0f19a74d);
  assert.equal(resourceHash('i/RDI0'), 5066860);
  assert.equal(resourceHash(Uint8Array.of(65, 0, 66)), 177638);
  assert.equal(resourceHash(''), 5381);
});

test('catalog links names to exact records without discarding binary payloads', () => {
  const input = concat(record(resourceHash('i/RDI0'), Uint8Array.of(1, 2, 3)), record(0xbc909d54, catalog(['i/RDI0'])));
  const out = indexNamedResources(input);
  assert.equal(out.records.length, 2);
  assert.deepEqual([...out.byName.get('i/RDI0').payload], [1, 2, 3]);
  assert.equal(out.byName.get('i/RDI0').payloadOffset, 8);
  assert.equal(out.unnamed.length, 1);
});

test('corrupt sizes, incomplete headers and duplicate hashes fail explicitly', () => {
  assert.throws(() => parseVfs(Uint8Array.of(1)), RangeError);
  assert.throws(() => parseVfs(concat(u32(1), u32(0xffffffff))), RangeError);
  assert.throws(() => parseVfs(concat(record(1, []), record(1, []))), /duplicate/);
});

test('catalog rejects invalid names, truncation, duplicate paths and trailing bytes', () => {
  assert.throws(() => parseCatalog(concat(u32(1), Uint8Array.of(65))), RangeError);
  assert.throws(() => parseCatalog(catalog(['a', 'a'])), /duplicate/);
  assert.throws(() => parseCatalog(catalog([''])), /empty/);
  assert.throws(() => parseCatalog(concat(catalog([]), Uint8Array.of(0))), /trailing/);
  assert.throws(() => indexNamedResources(record(0xbc909d54, catalog(['missing']))), /missing catalog resource/);
});
