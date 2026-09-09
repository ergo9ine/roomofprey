import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve, sep } from 'node:path';
import { performance } from 'node:perf_hooks';
import { gunzipSync } from 'node:zlib';
import { durableNormalSecondCycleWebArtifact, NORMAL_SECOND_CYCLE_WEB_ARTIFACT_LIMITS } from '../tools/rop-audit/rop1-normal-second-cycle-artifact.mjs';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function sandbox(t) {
  const directory = mkdtempSync(join(tmpdir(), 'rop-second-cycle-artifact-test-'));
  t.after(() => { const target = resolve(directory); assert.ok(target.startsWith(resolve(tmpdir()) + sep) && basename(target).startsWith('rop-second-cycle-artifact-test-')); rmSync(target, { recursive: true, force: true }); }); return directory;
}

test('large arrays, Unicode/escape boundaries and repeated frozen references equal JSON.stringify bytes', async t => {
  const path = join(sandbox(t), 'web.json.gz'), state = Object.freeze({ use: Object.freeze([43, 1, -1]), text: '한😀'.repeat(1700) + '\ud800\\"\n' });
  const value = JSON.parse('{"__proto__":{"safe":true},"2":2,"1":1}'); value.rows = Array.from({ length: 5000 }, (_, index) => ({ index, clock_ms: index * 55, snapshot: state }));
  const expected = Buffer.from(JSON.stringify(value) + '\n'), pin = await durableNormalSecondCycleWebArtifact(path, value);
  const compressed = readFileSync(path), raw = gunzipSync(compressed);
  assert.equal(pin.uncompressed_bytes, expected.length); assert.equal(pin.uncompressed_sha256, sha(expected)); assert.equal(pin.sha256, sha(compressed)); assert.deepEqual(raw, expected);
  assert.deepEqual(JSON.parse(raw), JSON.parse(expected)); assert.equal(JSON.parse(readFileSync(path + '.seal.json')).status, 'COMPLETE');
});

test('only <=1MiB selected deeply frozen containers may be stringified, never the report/large arrays', async t => {
  const path = join(sandbox(t), 'web.json.gz'), state = Object.freeze({ use: Object.freeze([43, 1, -1]), x: 1 });
  const mutableChild = { x: 2 }, shallow = Object.freeze({ child: mutableChild }), big = Object.freeze(Array.from({ length: 200000 }, () => 0));
  const value = { snapshot: state, rows: [{ dom: state }, { menu: state }, { mini: shallow }], big,
    omitted: undefined, values: [undefined, NaN, Infinity, -0] };
  const expected = JSON.stringify(value) + '\n', original = JSON.stringify; let stateCalls = 0;
  JSON.stringify = function (input, ...args) {
    if (input && typeof input === 'object' && !['INCOMPLETE', 'COMPLETE'].includes(input.status)) {
      assert.equal(input, state, 'Only preflighted selected frozen subtree may stringify');
      stateCalls++; assert.ok(Buffer.byteLength(original(input)) <= 1024 * 1024);
    }
    return original.call(this, input, ...args);
  };
  try { await durableNormalSecondCycleWebArtifact(path, value); } finally { JSON.stringify = original; }
  assert.equal(stateCalls, 1, 'Same frozen identity reused across selected fields');
  assert.equal(gunzipSync(readFileSync(path)).toString(), expected); assert.equal(Object.isFrozen(mutableChild), false);
});

test('100000-entry selected cache saturation keeps uncached frozen values on the bounded native stringify path', async t => {
  const path = join(sandbox(t), 'saturated.gz'), sentinel = Object.freeze({ after_capacity: '한😀', value: 100000 });
  const value = { rows: Array.from({ length: 100000 }, (_, index) => ({ snapshot: Object.freeze({ index }) })) };
  value.rows.push({ snapshot: sentinel }, { snapshot: sentinel });
  const expected = Buffer.from(JSON.stringify(value) + '\n'), original = JSON.stringify;
  let sentinelCalls = 0;
  JSON.stringify = function (input, ...args) {
    if (input === sentinel) sentinelCalls++;
    return original.call(this, input, ...args);
  };
  let pin; const started = performance.now();
  try { pin = await durableNormalSecondCycleWebArtifact(path, value); } finally { JSON.stringify = original; }
  t.diagnostic(JSON.stringify({ synthetic_saturation_ms: performance.now() - started, raw_bytes: pin.uncompressed_bytes, sentinel_calls: sentinelCalls }));
  const compressed = readFileSync(path), raw = gunzipSync(compressed);
  assert.deepEqual(raw, expected); assert.equal(pin.uncompressed_sha256, sha(expected));
  assert.equal(pin.sha256, sha(compressed)); assert.equal(JSON.parse(readFileSync(path + '.seal.json')).status, 'COMPLETE');
  // Twice proves the eligible overflow value was serialized transiently on
  // each visit, not retained by silently exceeding the 100000-entry cap.
  assert.equal(sentinelCalls, 2);
});

test('large selected frozen subtrees fall back to streaming, and chunks preserve UTF8 and JSON key order', async t => {
  const path = join(sandbox(t), 'web.json.gz'), large = Object.freeze({ text: '한😀'.repeat(80000) });
  const selected = Object.freeze({ '\\"한': '😀'.repeat(900), values: Object.freeze([null, false, true, -0, Infinity]) });
  const value = { snapshot: large, dom: selected, again: { mini: selected }, text: '\ud800😀\udfff\\\n'.repeat(10000) };
  const expected = Buffer.from(JSON.stringify(value) + '\n'), original = JSON.stringify; let selectedCalls = 0;
  JSON.stringify = function (input, ...args) {
    if (input && typeof input === 'object' && !['INCOMPLETE', 'COMPLETE'].includes(input.status)) {
      assert.equal(input, selected); selectedCalls++;
    }
    return original.call(this, input, ...args);
  };
  try { await durableNormalSecondCycleWebArtifact(path, value, { limits: { chunk_bytes: 256 } }); } finally { JSON.stringify = original; }
  assert.equal(selectedCalls, 1); assert.deepEqual(gunzipSync(readFileSync(path)), expected);
});

test('hard caps and cyclic data retain partial bytes and an INCOMPLETE seal', async t => {
  const directory = sandbox(t), cycle = {}; cycle.self = cycle;
  const cached = Object.freeze({ nested: Object.freeze({ x: 1 }) });
  for (const [name, value, limits] of [
    ['raw', { text: 'x'.repeat(2000) }, { uncompressed_bytes: 100, chunk_bytes: 256 }],
    ['compressed', { text: Array.from({ length: 100 }, (_, index) => sha(Buffer.from(String(index)))).join('') }, { compressed_bytes: 20 }],
    ['cycle', cycle, {}],
    ['cached-depth', { snapshot: cached, rows: [{ snapshot: cached }] }, { depth: 3 }],
  ]) {
    const path = join(directory, name + '.gz'); await assert.rejects(durableNormalSecondCycleWebArtifact(path, value, { limits }));
    assert.equal(JSON.parse(readFileSync(path + '.seal.json')).status, 'INCOMPLETE'); assert.ok(readFileSync(path).length >= 0);
  }
});

test('existing output/seal and cap elevation are rejected without overwriting', async t => {
  const directory = sandbox(t), path = join(directory, 'existing.gz'); writeFileSync(path, 'preserve');
  await assert.rejects(durableNormalSecondCycleWebArtifact(path, {}), /no overwrite/); assert.equal(readFileSync(path, 'utf8'), 'preserve');
  const sealOnly = join(directory, 'seal.gz'); writeFileSync(sealOnly + '.seal.json', 'preserve'); await assert.rejects(durableNormalSecondCycleWebArtifact(sealOnly, {}), /no overwrite/);
  await assert.rejects(durableNormalSecondCycleWebArtifact(join(directory, 'raised.gz'), {}, { limits: { uncompressed_bytes: NORMAL_SECOND_CYCLE_WEB_ARTIFACT_LIMITS.uncompressed_bytes + 1 } }), /only lower/);
});

test('nonplain prototypes, inherited hooks, holes and toStringTag accessors reject without invoking getters/hooks', async t => {
  const directory = sandbox(t); let calls = 0;
  const inheritedFunction = Object.freeze(Object.assign(Object.create({ toJSON() { calls++; return { changed: true }; } }), { x: 1 }));
  const inheritedAccessor = Object.create(null); Object.defineProperty(inheritedAccessor, 'toJSON', { get() { calls++; return () => 1; } });
  const custom = Object.freeze(Object.assign(Object.create(inheritedAccessor), { x: 1 }));
  const tag = {}; Object.defineProperty(tag, Symbol.toStringTag, { get() { calls++; return 'Object'; } }); Object.freeze(tag);
  const ownHook = Object.freeze({ toJSON() { calls++; return 1; } });
  const getter = {}; Object.defineProperty(getter, 'x', { enumerable: true, get() { calls++; return 1; } }); Object.freeze(getter);
  for (const [index, value] of [inheritedFunction, custom, tag, ownHook, getter].entries()) {
    const path = join(directory, 'rejected-' + index + '.gz');
    await assert.rejects(durableNormalSecondCycleWebArtifact(path, { snapshot: value }));
    assert.equal(JSON.parse(readFileSync(path + '.seal.json')).status, 'INCOMPLETE'); assert.equal(calls, 0);
  }
  const previous = Object.getOwnPropertyDescriptor(Array.prototype, '0');
  try {
    Object.defineProperty(Array.prototype, '0', { value: 42, writable: true, configurable: true });
    await assert.rejects(durableNormalSecondCycleWebArtifact(join(directory, 'inherited-hole.gz'), { snapshot: Object.freeze(new Array(1)) }), /Dense own/);
    await assert.rejects(durableNormalSecondCycleWebArtifact(join(directory, 'mutable-hole.gz'), { rows: new Array(1) }), /Dense own/);
  } finally { if (previous) Object.defineProperty(Array.prototype, '0', previous); else delete Array.prototype[0]; }
  const oldHook = Object.getOwnPropertyDescriptor(Array.prototype, 'toJSON');
  try {
    for (const [index, descriptor] of [
      { value() { calls++; return [99]; }, writable: true, configurable: true },
      { get() { calls++; return () => [99]; }, configurable: true },
    ].entries()) {
      Object.defineProperty(Array.prototype, 'toJSON', descriptor);
      await assert.rejects(durableNormalSecondCycleWebArtifact(join(directory, 'inherited-array-hook-' + index + '.gz'), { mini: Object.freeze([1, 2]) }), /JSON hooks/);
      assert.equal(calls, 0);
    }
  } finally { if (oldHook) Object.defineProperty(Array.prototype, 'toJSON', oldHook); else delete Array.prototype.toJSON; }
  assert.equal(calls, 0);
});

test('mutable and frozen proxies reject before any proxy trap can alter serialization', async t => {
  const directory = sandbox(t); let traps = 0;
  for (const [index, target] of [{ x: 1 }, Object.freeze({ x: 1 })].entries()) {
    const value = new Proxy(target, {
      get() { traps++; return 2; },
      getPrototypeOf() { traps++; return Object.prototype; },
      ownKeys() { traps++; return ['x']; },
    });
    const path = join(directory, 'proxy-' + index + '.gz');
    await assert.rejects(durableNormalSecondCycleWebArtifact(path, { snapshot: value }), /proxies/);
    assert.equal(traps, 0);
    assert.equal(JSON.parse(readFileSync(path + '.seal.json')).status, 'INCOMPLETE');
  }
});
