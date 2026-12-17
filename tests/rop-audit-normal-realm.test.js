// Synthetic modules plus the exact pure assets module on two-pixel fixtures.
// No actual app, game, native oracle, fingerprint or Canvas execution.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'acorn';

if (typeof vm.SourceTextModule !== 'function') {
  const result = spawnSync(process.execPath, ['--experimental-vm-modules', ...process.execArgv, ...process.argv.slice(1)], { stdio: 'inherit' });
  process.exit(result.status ?? 1);
}
import { createNormalRealm, assertNormalRealm, clockSites, commitWaiterReview, warnUnreviewedCommitWaiters, NORMAL_APP_OBSERVER } from '../tools/rop-audit/rop1-normal-realm.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
let sequence = 0;
function fixture(t, sources, options = {}) {
  const root = resolve('synthetic-normal-realm-' + ++sequence), sourceRoot = resolve(root, 'src');
  const files = new Map(Object.entries(sources).map(([name, source]) => [resolve(sourceRoot, name), Buffer.isBuffer(source) ? source : Buffer.from(source)]));
  const reads = [];
  const realm = createNormalRealm({ root, readSource(path) { reads.push(path); assert.ok(files.has(path), 'Unregistered synthetic source'); return files.get(path); },
    platform: {}, bridge: false, ...options });
  t.after(() => { if (!realm.summary().closed) realm.close(); });
  return { realm, root, sourceRoot, files, reads, path: name => resolve(sourceRoot, name) };
}
const array = value => Array.from(value);
const clockReads = realm => realm.ledger().filter(row => row.kind === 'clock-read');
const assetsBytes = () => readFileSync(new URL('../src/resources/assets.js', import.meta.url));
// Wave 3.5: the exact assets module imports the Pack-1 PatchPolicy accessor.
// This synthetic policy module keeps the isolated fixture free of the shared
// platform contract graph; it declares no Date/performance clock site.
const policyBytes = () => Buffer.from('export function getActivePatchPolicy() { return Object.freeze({ mode: "patched", isStrictOriginal: false, patchFired() {} }); }\n');
function assetsFixture(t, app = 'export { applyPngColorkey } from "./resources/assets.js";') {
  const original = assetsBytes(), f = fixture(t, { 'app.js': app, 'resources/assets.js': original,
    'packs/rop1/core/patches/policy.js': policyBytes() });
  return { ...f, original };
}

test('unbridged exact assets module rejects host ImageData-style bytes without mutating them', async () => {
  const original = assetsBytes(), context = vm.createContext({}, { codeGeneration: { strings: false, wasm: false } });
  const policy = new vm.SourceTextModule(policyBytes().toString('utf8'), { context, identifier: 'packs/rop1/core/patches/policy.js' });
  const module = new vm.SourceTextModule(original.toString('utf8'), { context, identifier: 'synthetic-unbridged-assets.js' });
  await module.link((specifier) => {
    assert.equal(specifier, '../packs/rop1/core/patches/policy.js', 'Exact assets module links only its Pack-1 policy module');
    return policy;
  });
  await module.evaluate({ timeout: 5000 });
  const image = { width: 2, height: 1, data: new Uint8ClampedArray([255, 0, 255, 231, 0, 0, 0, 0]) };
  const before = array(image.data);
  assert.throws(() => module.namespace.applyPngColorkey(image.data), { name: 'TypeError', message: 'colorkey expects RGBA bytes' });
  assert.deepEqual(array(image.data), before);
});

test('exact whole assets module accepts bridged host two-pixel data with original RGB and in-place alpha', async t => {
  const f = assetsFixture(t), entry = await f.realm.evaluateEntry();
  const image = { width: 2, height: 1, data: new Uint8ClampedArray([255, 0, 255, 231, 0, 0, 0, 0]) };
  const before = array(image.data), result = entry.applyPngColorkey(image.data);
  assert.equal(result, image.data, 'The actual helper must retain the same input object');
  assert.deepEqual(array(result), [255, 0, 255, 0, 0, 0, 0, 255]);
  for (const i of [0, 1, 2, 4, 5, 6]) assert.equal(result[i], before[i], 'RGB channels must not be rewritten');
  const saved = f.realm.inventory().find(row => row.path === f.path('resources/assets.js'));
  assert.ok(Buffer.from(saved.source).equals(f.original), 'The entire exact assets source is retained, not a retyped helper');
  assert.equal(saved.bytes, f.original.length); assert.equal(saved.sha256, sha(f.original));
  assert.equal(saved.compiled_sha256, sha(f.original)); assert.equal(saved.observer_appended, false);
  assert.deepEqual(saved.sites, []); assert.equal(f.realm.summary().reads, 0); assert.equal(f.realm.summary().denied, 0);
  assert.ok(f.realm.ledger().filter(row => row.kind === 'module-compiled').every(row => row.original_prefix_exact === true));
});

test('actual colorkey retains wrong-type and non-RGBA-length rejection after the brand bridge', async t => {
  const f = assetsFixture(t), entry = await f.realm.evaluateEntry();
  for (const value of [new Uint8Array(8), new Float32Array(8), Array(8).fill(0), new Uint8ClampedArray(7)]) {
    const before = array(value);
    assert.throws(() => entry.applyPngColorkey(value), { name: 'TypeError', message: 'colorkey expects RGBA bytes' });
    assert.deepEqual(array(value), before, 'Rejected inputs must not be modified');
  }
  const empty = new Uint8ClampedArray();
  assert.equal(entry.applyPngColorkey(empty), empty, 'Existing empty RGBA-array contract remains unchanged');
});

test('actual two-pixel colorkey writes through an offset subarray but preserves surrounding sentinels', async t => {
  const f = assetsFixture(t), entry = await f.realm.evaluateEntry();
  const backing = new Uint8ClampedArray([31, 32, 33, 34, 255, 0, 255, 199, 0, 0, 0, 23, 41, 42, 43, 44]);
  const view = backing.subarray(4, 12), buffer = backing.buffer;
  assert.equal(entry.applyPngColorkey(view), view);
  assert.equal(view.buffer, buffer); assert.equal(view.byteOffset, 4); assert.equal(view.byteLength, 8);
  assert.deepEqual(array(backing), [31, 32, 33, 34, 255, 0, 255, 0, 0, 0, 0, 255, 41, 42, 43, 44]);
});

test('fixed private clamped-array globals are shared by imports without changing host or platform descriptors', async t => {
  const host = Uint8ClampedArray;
  const descriptors = () => ({ global: Object.getOwnPropertyDescriptor(globalThis, 'Uint8ClampedArray'),
    constructor: Object.getOwnPropertyDescriptors(host), prototype: Object.getOwnPropertyDescriptors(host.prototype) });
  const before = descriptors(), platform = { Uint8ClampedArray() { throw new Error('Unsupported clamped-array substitute'); } };
  const platformBefore = Object.getOwnPropertyDescriptors(platform);
  const f = fixture(t, {
    'app.js': 'import { constructor as importedConstructor } from "./bytes.js"; export const shared = importedConstructor === Uint8ClampedArray; export const constructor = Uint8ClampedArray; export const descriptor = Object.getOwnPropertyDescriptor(globalThis, "Uint8ClampedArray"); export const otherIntrinsics = [Uint8Array, ArrayBuffer]; export function change() { globalThis.Uint8ClampedArray = Uint8Array; return [Uint8ClampedArray, Object.getOwnPropertyDescriptor(globalThis, "Uint8ClampedArray")]; }',
    'bytes.js': 'export const constructor = Uint8ClampedArray;',
  }, { platform });
  const entry = await f.realm.evaluateEntry();
  assert.equal(entry.shared, true); assert.equal(entry.constructor, host);
  assert.equal(entry.descriptor.value, host); assert.equal(entry.descriptor.writable, false);
  assert.equal(entry.descriptor.configurable, false); assert.equal(entry.descriptor.enumerable, true);
  assert.notEqual(entry.otherIntrinsics[0], Uint8Array); assert.notEqual(entry.otherIntrinsics[1], ArrayBuffer, 'No unrelated intrinsic is bridged');
  // Contextified globalThis may silently ignore assignment even in a module;
  // prove the live constructor and flags remain fixed, not an exception policy.
  const attemptedChange = entry.change(); assert.equal(attemptedChange[0], host);
  assert.equal(attemptedChange[1].value, host); assert.equal(attemptedChange[1].writable, false);
  assert.equal(attemptedChange[1].configurable, false); assert.equal(attemptedChange[1].enumerable, true);
  f.realm.close();
  const after = descriptors(); assert.deepEqual(after.global, before.global);
  for (const scope of ['constructor', 'prototype']) {
    assert.deepEqual(Reflect.ownKeys(after[scope]), Reflect.ownKeys(before[scope]));
    for (const key of Reflect.ownKeys(before[scope])) {
      assert.deepEqual(Reflect.ownKeys(after[scope][key]), Reflect.ownKeys(before[scope][key]));
      for (const field of Reflect.ownKeys(before[scope][key])) assert.equal(after[scope][key][field], before[scope][key][field]);
    }
  }
  assert.deepEqual(Object.getOwnPropertyDescriptors(platform), platformBefore);
});

test('bridged clamped arrays preserve standard clamp rounding, shared buffers and independent copies', async t => {
  const f = fixture(t, { 'app.js': `
    export function clamp(values) { return new Uint8ClampedArray(values); }
    export function offset(buffer) { return new Uint8ClampedArray(buffer, 4, 8); }
    export function realmBuffer() { const buffer = new ArrayBuffer(12); const data = new Uint8ClampedArray(buffer, 2, 8);
      data[0] = 300; return [buffer, data, data.buffer === buffer, ArrayBuffer.isView(data), data instanceof Uint8ClampedArray]; }
  ` });
  const entry = await f.realm.evaluateEntry();
  assert.deepEqual(array(entry.clamp([-1, 0.5, 1.5, 2.5, 255.1, 256, Infinity, -Infinity, NaN])), [0, 0, 2, 2, 255, 255, 255, 0, 0]);
  const backing = new Uint8ClampedArray(16); backing.fill(17);
  const view = entry.offset(backing.buffer); assert.equal(view.buffer, backing.buffer); assert.equal(view.byteOffset, 4);
  view[0] = 300; assert.equal(backing[4], 255); backing[5] = 91; assert.equal(view[1], 91);
  const copy = view.slice(); assert.notEqual(copy.buffer, backing.buffer); copy[0] = 0; assert.equal(view[0], 255);
  const result = entry.realmBuffer(); assert.equal(result[1].buffer, result[0]); assert.equal(result[1].byteOffset, 2);
  assert.deepEqual(array(result).slice(2), [true, true, true]); assert.equal(result[1][0], 255);
  assert.equal(f.realm.summary().reads, 0);
});

test('clamped-array constructor bridge remains an explicit non-security boundary', async t => {
  const f = fixture(t, { 'app.js': 'export function constantOnlyHostConstructor() { return Uint8ClampedArray.constructor("return 10")(); }' });
  const entry = await f.realm.evaluateEntry();
  assert.equal(entry.constantOnlyHostConstructor(), 10);
  assert.equal(f.realm.summary().security_sandbox, 'NOT_PROVEN_NOT_SECURITY_SANDBOX');
  assert.equal(f.realm.summary().reads, 0);
});

test('AST registry traverses expression/function/object children with exact call bytes and async ancestry', () => {
  const source = [
    'export function ordinary() { return Date.now(); }',
    'export const arrow = () => performance.now();',
    'export async function asynchronous() { return (() => Date.now())(); }',
    'const indirect = Date.now; const computed = () => Date["now"]();',
  ].join('\n');
  const sites = clockSites(source);
  assert.equal(sites.length, 3);
  assert.deepEqual(sites.map(row => [row.kind, row.line, row.async]), [['Date', 1, false], ['performance', 2, false], ['Date', 3, true]]);
  for (const site of sites) {
    const bytes = source.slice(site.start, site.end);
    assert.equal(site.sha256, sha(bytes));
    assert.ok(['Date.now()', 'performance.now()'].includes(bytes));
    assert.equal(source.split('\n')[site.call_line - 1].slice(site.call_column - 1, site.call_column - 1 + bytes.length), bytes);
    assert.equal(site.line, site.call_line);
    assert.equal(site.column, site.call_column + site.kind.length + 1);
    assert.equal(source.split('\n')[site.line - 1].slice(site.column - 1, site.column + 2), 'now');
  }
  assert.equal(sites[0].function_name, 'ordinary');
  assert.equal(sites[2].function_name, null);
});

test('all static imports share one logical Date/performance and module cache, leaving host clocks unchanged', async t => {
  const hostDate = Date, hostPerformance = performance;
  const beforeDate = Object.getOwnPropertyDescriptor(globalThis, 'Date');
  const beforePerformance = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  const f = fixture(t, {
    'app.js': 'import { sample, date, perf } from "./clock.js"; import { sampleAgain } from "./nested/consumer.js"; export function read() { return [sample(), sampleAgain(), date === Date, perf === performance]; }',
    'clock.js': 'export const date = Date; export const perf = performance; export function sample() { return [Date.now(), performance.now()]; }',
    'nested/consumer.js': 'import { sample } from "../clock.js"; export function sampleAgain() { return sample(); }',
  });
  const entry = await f.realm.evaluateEntry();
  const result = entry.read();
  assert.deepEqual(array(result).slice(0, 2).map(array), [[100000, 100000], [100000, 100000]]);
  assert.equal(result[2], true); assert.equal(result[3], true);
  assert.equal(f.realm.summary().reads, 4);
  assert.equal(f.realm.summary().modules, 3);
  assert.equal(f.reads.filter(path => path === f.path('clock.js')).length, 1);
  assert.equal(Date, hostDate); assert.equal(performance, hostPerformance);
  assert.deepEqual(Object.getOwnPropertyDescriptor(globalThis, 'Date'), beforeDate);
  assert.deepEqual(Object.getOwnPropertyDescriptor(globalThis, 'performance'), beforePerformance);
});

test('cyclic local modules preserve one namespace/cache and exact clock attribution', async t => {
  const f = fixture(t, {
    'app.js': 'import { callA } from "./a.js"; export function sample() { return [callA(0), callA(1)]; }',
    'a.js': 'import { callB } from "./b.js"; export function callA(depth) { return depth ? callB(depth - 1) : Date.now(); }',
    'b.js': 'import { callA } from "./a.js"; export function callB(depth) { return depth ? callA(depth - 1) : performance.now(); }',
  });
  const entry = await f.realm.evaluateEntry();
  assert.deepEqual(array(entry.sample()), [100000, 100000]);
  assert.equal(f.realm.summary().modules, 3);
  assert.equal(f.realm.summary().reads, 2);
  assert.equal(new Set(f.reads).size, 3); assert.equal(f.reads.length, 3);
  assert.deepEqual(clockReads(f.realm).map(row => row.identifier), [pathToFileURL(f.path('a.js')).href, pathToFileURL(f.path('b.js')).href]);
});

test('each admitted static call samples once; only monotone safe-integer advances change the clock', async t => {
  const f = fixture(t, { 'app.js': 'export function sample() { return [Date.now(), performance.now()]; }' });
  const entry = await f.realm.evaluateEntry();
  assert.deepEqual(array(entry.sample()), [100000, 100000]);
  assert.equal(f.realm.summary().reads, 2); assert.equal(f.realm.clock.now(), 100000);
  assert.deepEqual(array(entry.sample()), [100000, 100000]);
  assert.equal(f.realm.summary().reads, 4);
  for (const value of [100000, 99999, -1, NaN, Infinity, 100001.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => f.realm.clock.advance(value));
    assert.equal(f.realm.clock.now(), 100000);
  }
  f.realm.clock.advance(100050);
  assert.deepEqual(array(entry.sample()), [100050, 100050]);
  assert.equal(f.realm.summary().reads, 6);
  assert.deepEqual(f.realm.ledger().filter(row => row.kind === 'clock-advance').map(row => [row.previous, row.value]), [[100000, 100050]]);
  assert.equal(clockReads(f.realm).length, 6);
});

test('non-ASCII UTF8, CRLF and UTF16 call columns remain bound to the actual compiled module', async t => {
  const source = 'const greeting = "한글 🧭";\r\nexport function sample() { const note = "🧭"; return [greeting, Date.now(), performance.now()]; }\r\n';
  const f = fixture(t, { 'app.js': source });
  const entry = await f.realm.evaluateEntry();
  assert.deepEqual(array(entry.sample()), ['한글 🧭', 100000, 100000]);
  const reads = clockReads(f.realm);
  assert.equal(reads.length, 2);
  for (const row of reads) {
    assert.equal(row.source_sha256, sha(Buffer.from(source)));
    assert.equal(row.compiled_sha256, sha(Buffer.from(source)));
    assert.equal(row.site.line, 2);
    assert.equal(source.split('\r\n')[1].slice(row.site.column - 1, row.site.column + 2), 'now');
  }
});

test('standard Encoding API globals reach every imported module without changing host or source descriptors', async t => {
  const hostDecoder = TextDecoder, hostEncoder = TextEncoder;
  const descriptors = () => ({
    decoderGlobal: Object.getOwnPropertyDescriptor(globalThis, 'TextDecoder'),
    encoderGlobal: Object.getOwnPropertyDescriptor(globalThis, 'TextEncoder'),
    decoderConstructor: Object.getOwnPropertyDescriptors(hostDecoder), encoderConstructor: Object.getOwnPropertyDescriptors(hostEncoder),
    decoderPrototype: Object.getOwnPropertyDescriptors(hostDecoder.prototype), encoderPrototype: Object.getOwnPropertyDescriptors(hostEncoder.prototype),
  });
  const before = descriptors();
  const platform = { TextDecoder() { throw new Error('Unsupported decoder stand-in'); }, TextEncoder() { throw new Error('Unsupported encoder stand-in'); } };
  const platformBefore = Object.getOwnPropertyDescriptors(platform);
  const app = 'import { decode, decoder, encoder } from "./markup.js"; export function read() { return [decode(new Uint8Array([237,149,156,234,184,128])), decoder === TextDecoder, encoder === TextEncoder]; } export const globals = [Object.getOwnPropertyDescriptor(globalThis, "TextDecoder"), Object.getOwnPropertyDescriptor(globalThis, "TextEncoder")];';
  const markup = 'const reader = new TextDecoder("utf-8", { fatal: true }); export const decoder = TextDecoder, encoder = TextEncoder; export function decode(bytes) { return reader.decode(bytes); }';
  const f = fixture(t, { 'app.js': app, 'markup.js': markup }, { platform });
  const entry = await f.realm.evaluateEntry();
  assert.deepEqual(array(entry.read()), ['한글', true, true]);
  for (const [index, value] of [hostDecoder, hostEncoder].entries()) {
    const descriptor = entry.globals[index];
    assert.equal(descriptor.value, value);
    assert.equal(descriptor.writable, false); assert.equal(descriptor.configurable, false); assert.equal(descriptor.enumerable, true);
  }
  for (const row of f.realm.inventory()) {
    const original = row.path === f.path('app.js') ? app : markup;
    assert.equal(row.source, original); assert.equal(row.sha256, sha(original)); assert.equal(row.compiled_sha256, sha(original));
    assert.equal(row.observer_appended, false);
  }
  assert.equal(f.realm.summary().reads, 0); assert.equal(f.realm.summary().denied, 0);
  f.realm.close();
  const after = descriptors();
  for (const scope of Object.keys(before)) {
    if (scope.endsWith('Global')) { assert.deepEqual(after[scope], before[scope]); continue; }
    // Compare every descriptor field by identity. A descriptor-map's own
    // "constructor" descriptor is itself an object, not its constructor;
    // deepStrictEqual's constructor heuristic is unsuitable for these maps.
    assert.deepEqual(Reflect.ownKeys(after[scope]), Reflect.ownKeys(before[scope]));
    for (const key of Reflect.ownKeys(before[scope])) {
      assert.deepEqual(Reflect.ownKeys(after[scope][key]), Reflect.ownKeys(before[scope][key]));
      for (const field of Reflect.ownKeys(before[scope][key])) {
        assert.equal(after[scope][key][field], before[scope][key][field], `${scope}.${String(key)}.${String(field)}`);
      }
    }
  }
  assert.deepEqual(Object.getOwnPropertyDescriptors(platform), platformBefore);
});

test('TextDecoder preserves fatal UTF8, BOM and streaming boundaries without a fallback decoder', async t => {
  const f = fixture(t, { 'app.js': `
    export function decode(bytes, options) { return new TextDecoder('utf-8', options).decode(new Uint8Array(bytes)); }
    export function settings(options) { const decoder = new TextDecoder('UTF-8', options); return [decoder.encoding, decoder.fatal, decoder.ignoreBOM]; }
    export function streamedBom() { const decoder = new TextDecoder('utf-8', { fatal: true }); return [
      decoder.decode(new Uint8Array([239]), { stream: true }), decoder.decode(new Uint8Array([187]), { stream: true }),
      decoder.decode(new Uint8Array([191, 226, 130]), { stream: true }), decoder.decode(new Uint8Array([172]), { stream: true }), decoder.decode()]; }
    export function incompleteFlush() { const decoder = new TextDecoder('utf-8', { fatal: true }); decoder.decode(new Uint8Array([226, 130]), { stream: true }); return decoder.decode(); }
    export function invalidStream() { const decoder = new TextDecoder('utf-8', { fatal: true }); decoder.decode(new Uint8Array([226]), { stream: true }); return decoder.decode(new Uint8Array([40]), { stream: true }); }
  ` });
  const entry = await f.realm.evaluateEntry();
  assert.deepEqual(array(entry.settings()), ['utf-8', false, false]);
  assert.deepEqual(array(entry.settings({ fatal: true, ignoreBOM: true })), ['utf-8', true, true]);
  assert.equal(entry.decode([239, 187, 191, 65], { fatal: true }), 'A');
  assert.equal(entry.decode([239, 187, 191, 65], { fatal: true, ignoreBOM: true }), '\uFEFFA');
  assert.equal(entry.decode([65, 239, 187, 191, 66], { fatal: true }), 'A\uFEFFB');
  assert.deepEqual(array(entry.streamedBom()), ['', '', '', '€', '']);
  assert.equal(entry.decode([195, 40]), '\uFFFD(');
  for (const bytes of [[195, 40], [226, 130], [192, 175], [237, 160, 128], [244, 144, 128, 128]]) {
    assert.throws(() => entry.decode(bytes, { fatal: true }), { name: 'TypeError' });
  }
  assert.throws(() => entry.incompleteFlush(), { name: 'TypeError' });
  assert.throws(() => entry.invalidStream(), { name: 'TypeError' });
  assert.equal(f.realm.summary().reads, 0);
});

test('TextDecoder consumes only the supplied buffer view and rejects invalid API arguments', async t => {
  const f = fixture(t, { 'app.js': `
    export function views() { const bytes = new Uint8Array([120, 65, 226, 130, 172, 121]); const decoder = new TextDecoder('utf-8', { fatal: true });
      return [decoder.decode(new Uint8Array(bytes.buffer, 1, 4)), decoder.decode(new DataView(bytes.buffer, 1, 4)), decoder.decode(bytes.buffer), decoder.decode()]; }
    export function unknownEncoding() { return new TextDecoder('not-an-encoding'); }
    export function invalidInput() { return new TextDecoder().decode('not-a-buffer-source'); }
  ` });
  const entry = await f.realm.evaluateEntry();
  assert.deepEqual(array(entry.views()), ['A€', 'A€', 'xA€y', '']);
  assert.throws(() => entry.unknownEncoding(), { name: 'RangeError' });
  assert.throws(() => entry.invalidInput(), { name: 'TypeError' });
  assert.equal(f.realm.summary().reads, 0);
});

test('TextEncoder preserves UTF8 surrogate handling and encodeInto destination/read boundaries', async t => {
  const f = fixture(t, { 'app.js': `
    export function encoded(value) { const encoder = new TextEncoder(); return [encoder.encoding, Array.from(encoder.encode(value))]; }
    export function into(value, capacity) { const bytes = new Uint8Array(capacity); bytes.fill(255); const result = new TextEncoder().encodeInto(value, bytes);
      return [result.read, result.written, Array.from(bytes)]; }
    export function invalidDestination() { return new TextEncoder().encodeInto('A', new DataView(new ArrayBuffer(4))); }
  ` });
  const entry = await f.realm.evaluateEntry();
  const encoded = entry.encoded('A€🧭Z');
  assert.equal(encoded[0], 'utf-8'); assert.deepEqual(array(encoded[1]), [65, 226, 130, 172, 240, 159, 167, 173, 90]);
  assert.deepEqual(array(entry.encoded('A\uD800B')[1]), [65, 239, 191, 189, 66]);
  assert.deepEqual(array(entry.encoded('\uDC00')[1]), [239, 191, 189]);
  for (const [capacity, read, written, bytes] of [
    [0, 0, 0, []], [3, 1, 1, [65, 255, 255]], [4, 2, 4, [65, 226, 130, 172]],
    [8, 4, 8, [65, 226, 130, 172, 240, 159, 167, 173]], [9, 5, 9, [65, 226, 130, 172, 240, 159, 167, 173, 90]],
  ]) {
    const result = entry.into('A€🧭Z', capacity);
    assert.equal(result[0], read); assert.equal(result[1], written); assert.deepEqual(array(result[2]), bytes);
  }
  const tooSmall = entry.into('🧭', 3);
  assert.equal(tooSmall[0], 0); assert.equal(tooSmall[1], 0); assert.deepEqual(array(tooSmall[2]), [255, 255, 255]);
  assert.throws(() => entry.invalidDestination(), { name: 'TypeError' });
  assert.equal(f.realm.summary().reads, 0);
});

test('module inventory retains exact original UTF8 bytes and only the app appends the observer', async t => {
  const names = ['screen', 'session', 'renderer', 'request', 'gate', 'halt', 'lastSnap', 'gameFrame', 'titleFrame', 'titleMenu', 'titleMount',
    'nativeMenu', 'secondary', 'mg', 'pendingActions', 'paintOwner', 'titlePaintBusy', 'revealShown', 'pageIndex', 'lastGeometry', 'splash',
    'splashTitleReady', 'secondaryMount', 'timerRun', 'profile', 'appHidden', 'canvas', 'isRoomIdle'];
  const source = 'import { value } from "./values.js";\r\n' + names.map(name => `const ${name} = ${name === 'screen' ? '"synthetic-title"' : name === 'request' ? 'value' : 'null'};`).join('\r\n') + '\r\n';
  const imported = 'export const value = 7;\r\n';
  const f = fixture(t, { 'app.js': source, 'values.js': imported }, { bridge: true });
  await f.realm.evaluateEntry();
  const inventory = f.realm.inventory();
  const app = inventory.find(row => row.path === f.path('app.js')), dependency = inventory.find(row => row.path === f.path('values.js'));
  assert.equal(app.source, source); assert.equal(app.bytes, Buffer.byteLength(source)); assert.equal(app.sha256, sha(Buffer.from(source)));
  assert.equal(app.observer_appended, true); assert.equal(app.compiled_sha256, sha(source + NORMAL_APP_OBSERVER));
  assert.equal(dependency.source, imported); assert.equal(dependency.observer_appended, false); assert.equal(dependency.compiled_sha256, dependency.sha256);
  assert.ok(f.realm.ledger().filter(row => row.kind === 'module-compiled').every(row => row.original_prefix_exact === true));
  const observation = f.realm.readOwnerReferences();
  assert.equal(observation.screen, 'synthetic-title'); assert.equal(observation.request, 7);
  assert.deepEqual(Object.keys(observation).sort(), [...names].sort());
});

test('observer namespace collision and non-exact UTF8 source fail before execution', async t => {
  const collision = fixture(t, { 'app.js': 'export const __ropAuditReadOnlyOwnerReferences = 1;' });
  await assert.rejects(collision.realm.evaluateEntry(), /Observer namespace collision/);
  const invalid = fixture(t, { 'app.js': Buffer.from([0xff, 0xfe]) });
  await assert.rejects(invalid.realm.evaluateEntry(), /UTF8 exact/);
});

test('retained original bytes cannot be changed through the readSource caller buffer', async t => {
  const source = 'export const value = 17;\r\n';
  const f = fixture(t, { 'app.js': Buffer.from(source) });
  const entry = await f.realm.evaluateEntry();
  f.files.get(f.path('app.js')).fill(0x20);
  const inventory = f.realm.inventory()[0];
  assert.equal(entry.value, 17);
  assert.equal(inventory.source, source, 'Admission must own the retained source bytes, not a caller-owned mutable Buffer');
  assert.equal(inventory.sha256, sha(Buffer.from(inventory.source)));
});

test('inventory observations cannot mutate source-site permission or admit an async call', async t => {
  const f = fixture(t, { 'app.js': 'export async function unsupported() { return Date.now(); }' });
  const entry = await f.realm.evaluateEntry();
  const externalInventory = f.realm.inventory();
  assert.equal(externalInventory[0].sites[0].async, true);
  // Deliberately mutate the returned observation, not product state. A deep
  // frozen observation may throw; a detached copy may permit the local edit.
  try { externalInventory[0].sites[0].async = false; } catch (error) { assert.equal(error.name, 'TypeError'); }
  await assert.rejects(entry.unsupported(), /NORMAL_CLOCK_UNSUPPORTED/);
  assert.equal(f.realm.summary().reads, 0);
  assert.equal(f.realm.inventory()[0].sites[0].async, true);
});

test('observe callbacks cannot mutate the retained registry through module-compiled receipts', async t => {
  const observations = [];
  const f = fixture(t, { 'app.js': 'export async function unsupported() { return performance.now(); }' }, {
    observe(row) {
      observations.push(row);
      if (row.kind === 'module-compiled') {
        try { row.sites[0].async = false; } catch (error) { assert.equal(error.name, 'TypeError'); }
      }
    },
  });
  const entry = await f.realm.evaluateEntry();
  await assert.rejects(entry.unsupported(), /NORMAL_CLOCK_UNSUPPORTED/);
  assert.equal(f.realm.summary().reads, 0);
  assert.equal(f.realm.inventory()[0].sites[0].async, true);
  assert.equal(f.realm.ledger().filter(row => row.kind === 'module-compiled')[0].sites[0].async, true);
  assert.ok(observations.some(row => row.kind === 'module-compiled'));
});

test('absolute, node, bare and outside-src static imports cannot read a target module', async t => {
  const targets = ['node:fs', 'acorn', '/outside.js', 'C:/outside.js', 'file:///C:/outside.js', '../outside.js', './nested/../../outside.js', './not-js.mjs'];
  for (const specifier of targets) {
    const f = fixture(t, { 'app.js': `import ${JSON.stringify(specifier)}; export const unused = 1;` });
    await assert.rejects(f.realm.evaluateEntry(), /Only local relative product imports|Product import outside src/);
    assert.deepEqual(f.reads, [f.path('app.js')], specifier);
  }
});

test('absolute, node and escaping dynamic imports are denied without reading them', async t => {
  for (const specifier of ['node:fs', '/outside.js', '../outside.js']) {
    const f = fixture(t, { 'app.js': `export function load() { return import(${JSON.stringify(specifier)}); }` });
    const entry = await f.realm.evaluateEntry();
    await assert.rejects(entry.load(), /Only local relative product imports|Product import outside src/);
    assert.deepEqual(f.reads, [f.path('app.js')]);
  }
});

test('string eval and Function compilation are disabled inside the module realm', async t => {
  const f = fixture(t, { 'app.js': 'export function tryEval() { return eval("1 + 1"); } export function tryFunction() { return new Function("return 2")(); }' });
  const entry = await f.realm.evaluateEntry();
  assert.throws(() => entry.tryEval(), /Code generation from strings disallowed/);
  assert.throws(() => entry.tryFunction(), /Code generation from strings disallowed/);
});

test('host constructors are an explicit non-security-sandbox boundary, never an isolation proof', async t => {
  const f = fixture(t, { 'app.js': 'export function hostConstructor() { return Date.constructor("return 7")(); } export function encodingConstructors() { return [TextDecoder.constructor("return 8")(), TextEncoder.constructor("return 9")()]; }' });
  const entry = await f.realm.evaluateEntry();
  // Trusted, pinned product modules may receive host platform functions.
  // This finite constant-only probe demonstrates that VM string-generation
  // rejection is not a hostile-code sandbox or host isolation guarantee.
  assert.equal(entry.hostConstructor(), 7);
  assert.deepEqual(array(entry.encodingConstructors()), [8, 9]);
  assert.equal(f.realm.summary().security_sandbox, 'NOT_PROVEN_NOT_SECURITY_SANDBOX');
  assert.equal(f.realm.summary().reads, 0);
});

test('async functions and nested closures in async ancestry cannot acquire clock proof', async t => {
  const f = fixture(t, { 'app.js': 'export async function first() { return Date.now(); } export async function afterAwait() { await Promise.resolve(); return performance.now(); } export async function nested() { return (() => Date.now())(); }' });
  const entry = await f.realm.evaluateEntry();
  for (const name of ['first', 'afterAwait', 'nested']) await assert.rejects(entry[name](), /NORMAL_CLOCK_UNSUPPORTED/);
  assert.equal(f.realm.summary().reads, 0); assert.equal(f.realm.summary().denied, 3);
  assert.ok(f.realm.ledger().filter(row => row.kind === 'clock-denied').every(row => row.reason === 'ASYNC_CLOCK_CALL_UNSUPPORTED'));
});

test('only the direct app quicksave prefix samples the admitted clock before suspension', async t => {
  const source = 'let lastPlaytimeTick; export const clockDate = Date; export async function requestQuickSave() { lastPlaytimeTick = Date.now(); await Promise.resolve(); return lastPlaytimeTick; }';
  const f = fixture(t, { 'app.js': source }), entry = await f.realm.evaluateEntry();
  assert.equal(await entry.requestQuickSave(), 100000);
  f.realm.clock.advance(100055);
  assert.equal(await entry.requestQuickSave(), 100055);
  assert.equal(clockReads(f.realm).length, 2);
  assert.ok(clockReads(f.realm).every(row => row.site.async && row.site.async_prefix === 'QUICKSAVE_BEFORE_FIRST_AWAIT'));
  const clone = new vm.SourceTextModule(source, { context: vm.createContext({ Date: entry.clockDate }), identifier: pathToFileURL(f.path('app.js')).href });
  await clone.link(() => { throw new Error('No imports'); }); await clone.evaluate();
  await assert.rejects(clone.namespace.requestQuickSave(), /NORMAL_CLOCK_UNSUPPORTED/);
  const denied = f.realm.ledger().filter(row => row.kind === 'clock-denied').at(-1);
  assert.equal(denied.actual_script_hash, denied.expected_script_hash);
  assert.notEqual(denied.actual_context_id, denied.expected_context_id);
  assert.equal(clockReads(f.realm).length, 2);
});

test('quicksave exception rejects post-await, nested, duplicate and unrelated assignments', async t => {
  for (const body of [
    'await Promise.resolve(); lastPlaytimeTick = Date.now();',
    '(() => { lastPlaytimeTick = Date.now(); })();',
    'lastPlaytimeTick = Date.now(); lastPlaytimeTick = Date.now();',
    'otherTick = Date.now();',
    'if (true) { await Promise.resolve(); } lastPlaytimeTick = Date.now();',
  ]) {
    const source = 'let lastPlaytimeTick, otherTick; export async function requestQuickSave() { ' + body + ' }';
    assert.equal(clockSites(source).filter(site => site.async_prefix).length, 0);
    const f = fixture(t, { 'app.js': source }), entry = await f.realm.evaluateEntry();
    await assert.rejects(entry.requestQuickSave(), /NORMAL_CLOCK_UNSUPPORTED/);
    assert.equal(f.realm.summary().reads, 0);
  }
  const f = fixture(t, { 'app.js': 'let lastPlaytimeTick; export async function requestQuickSave() { lastPlaytimeTick = Date.now(); await Promise.resolve(); return Date.now(); }' });
  const entry = await f.realm.evaluateEntry();
  await assert.rejects(entry.requestQuickSave(), /NORMAL_CLOCK_UNSUPPORTED/);
  assert.equal(f.realm.summary().reads, 1); assert.equal(f.realm.summary().denied, 1);
});

test('same named quicksave in another compiled module does not acquire the app exception', async t => {
  const f = fixture(t, { 'app.js': 'export { requestQuickSave } from "./other.js";',
    'other.js': 'let lastPlaytimeTick; export async function requestQuickSave() { lastPlaytimeTick = Date.now(); await Promise.resolve(); }' });
  const entry = await f.realm.evaluateEntry();
  await assert.rejects(entry.requestQuickSave(), /NORMAL_CLOCK_UNSUPPORTED/);
  assert.equal(f.realm.summary().reads, 0);
});

test('exact modular Pack-1 quicksave lane samples the host wall seam before its first await', () => {
  const source = readFileSync(new URL('../src/packs/rop1/host/options-saves.js', import.meta.url), 'utf8');
  // The modular lane no longer owns a lexical Date.now quicksave prefix: it
  // samples the injected host wall seam synchronously, before suspending.
  assert.deepEqual(clockSites(source).filter(site => site.async_prefix), []);
  assert.equal(clockSites(source).length, 0, 'the lane reads no raw Date/performance site; it uses the injected wall seam');
  const declarations = parse(source, { ecmaVersion: 'latest', sourceType: 'module' }).body
    .map(row => row.type === 'ExportNamedDeclaration' ? row.declaration : row)
    .filter(row => row?.type === 'FunctionDeclaration');
  const quickSave = declarations.find(row => row.id.name === 'requestQuickSave');
  assert.ok(quickSave, 'requestQuickSave must stay a top-level declaration of the Pack-1 options/saves lane');
  assert.equal(quickSave.async, true);
  const detached = declarations.find(row => row.id.name === 'requestDetachedQuickSave');
  assert.ok(detached, 'requestDetachedQuickSave must stay a top-level declaration of the Pack-1 options/saves lane');
  assert.equal(detached.async, true);
  const body = source.slice(detached.start, detached.end);
  assert.ok(body.indexOf('rop1WallNow(c)') >= 0 && body.indexOf('rop1WallNow(c)') < body.indexOf('await '),
    'the playtime sample stays synchronous, before the first suspension');
});

// The exact text of one top-level function of the modular Pack-1 options/saves lane. Cut by the parsed declaration, not by the name of
// whatever function happens to follow it, so unrelated neighbours can come and go.
function optionsSavesFunctionSource(name) {
  const source = readFileSync(new URL('../src/packs/rop1/host/options-saves.js', import.meta.url), 'utf8');
  const fn = parse(source, { ecmaVersion: 'latest', sourceType: 'module' }).body
    .map(row => row.type === 'ExportNamedDeclaration' ? row.declaration : row)
    .find(row => row?.type === 'FunctionDeclaration' && row.id.name === name);
  assert.ok(fn, name + ' must stay a top-level function declaration of src/packs/rop1/host/options-saves.js');
  return source.slice(fn.start, fn.end);
}
const waiterRecord = (source, name) => commitWaiterReview(source).find(row => row.function_name === name);
function quickSaveCommitFixtureSource() { return optionsSavesFunctionSource('ensureQuickSaveCommit'); }
const modularQuickSaveCommitGlobals = `
const SAVE_COMMIT_TIMEOUT_MS = 2000, SAVE_COMMIT_INTERVAL_MS = 25;
const QUICKSAVE_PHASE_SAVING_OPEN = 29, QUICKSAVE_PHASE_SAVING_WRITE = 30;
const sleepMs = (ms) => new Promise((done) => setTimeout(done, ms));
function rop1WallNow(host) { return Date.now(); }
export const quicksaveState = { quicksave: { quickSavePaint: { gen: 1, seq: 0 }, quickSaveState: { gen: 1, phase: 29 } } };
export const clockDate = Date;
export function ready() { quicksaveState.quicksave.quickSavePaint.seq = 1; }
`;

test('exact modular quicksave commit waiter samples its wall seam after await without advancing it', async t => {
  const helper = quickSaveCommitFixtureSource();
  // The working-tree bytes may be edited at will: their actual hash is recorded and only the review label depends on it.
  const record = waiterRecord(helper, 'ensureQuickSaveCommit');
  assert.ok(['reviewed', 'unreviewed'].includes(record.status), 'edited or not, the live waiter keeps its two structural roles: ' + JSON.stringify(record));
  assert.equal(record.sha256, sha(helper)); assert.equal(record.admitted_sites.length, 2);
  assert.deepEqual(record.admitted_sites.map(site => site.role), ['deadline', 'poll']);
  assert.equal(clockSites(helper).length, 0, 'the modular waiter samples only the host wall seam, never a raw lexical clock');
  const source = modularQuickSaveCommitGlobals + 'export ' + helper;
  const f = fixture(t, { 'app.js': source }), entry = await f.realm.evaluateEntry();
  const options = () => ({ state: entry.quicksaveState, timeoutMs: 55, intervalMs: 1 });
  const waiting = entry.ensureQuickSaveCommit(() => true, 1, 0, options());
  assert.deepEqual(clockReads(f.realm).map(r => r.value), [100000, 100000]);
  f.realm.clock.advance(100055);
  assert.equal(await waiting, false);
  assert.deepEqual(clockReads(f.realm).map(r => r.value), [100000, 100000, 100055]);
  assert.equal(f.realm.clock.now(), 100055); assert.equal(f.realm.summary().denied, 0);
  entry.ready(); assert.equal(await entry.ensureQuickSaveCommit(() => true, 1, 0, options()), true);
  assert.equal(clockReads(f.realm).at(-1).value, 100055);
  assert.ok(clockReads(f.realm).every(row => row.site.function_name === 'rop1WallNow'), 'every admitted read is the injected wall seam');
  const clone = new vm.SourceTextModule(source, { context: vm.createContext({ Date: entry.clockDate }), identifier: pathToFileURL(f.path('app.js')).href });
  await clone.link(() => { throw new Error('No imports'); }); await clone.evaluate();
  await assert.rejects(clone.namespace.ensureQuickSaveCommit(() => true, 1, 0, { state: clone.namespace.quicksaveState }), /NORMAL_CLOCK_UNSUPPORTED/);
  const denial = f.realm.ledger().filter(r => r.kind === 'clock-denied').at(-1);
  assert.equal(denial.actual_script_hash, denial.expected_script_hash);
  assert.notEqual(denial.actual_context_id, denial.expected_context_id);
});

function savingCommitFixtureSource() { return optionsSavesFunctionSource('ensureSavingCommit'); }
const modularSavingCommitGlobals = `
const SAVE_COMMIT_TIMEOUT_MS = 2000, SAVE_COMMIT_INTERVAL_MS = 25;
const sleepMs = (ms) => new Promise((done) => setTimeout(done, ms));
function hostState(state) { return state; }
function nativeMenuOf(host) { return host?.nativeMenu ?? null; }
function rop1WallNow(host) {
  const realmClock = Date.now();
  return typeof hostWallNow === 'function' ? hostWallNow(host, realmClock) : realmClock;
}
export const savingState = { menu: { menuPaintIdentity: { epoch: 1, rev: 2, seq: 0 } } };
export const savingHost = { nativeMenu: { snapshot: () => ({ noticeKind: 'save-saving' }) } };
export const clockDate = Date;
export function ready() { savingState.menu.menuPaintIdentity.seq = 1; }
export function gameplayClock() { return Date.now(); }
`;

test('exact modular menu saving watchdog uses wall time after await without advancing gameplay time', async t => {
  const helper = savingCommitFixtureSource();
  const record = waiterRecord(helper, 'ensureSavingCommit');
  assert.ok(['reviewed', 'unreviewed'].includes(record.status), 'edited or not, the live waiter keeps its two structural roles: ' + JSON.stringify(record));
  assert.equal(record.sha256, sha(helper)); assert.equal(record.admitted_sites.length, 2);
  assert.deepEqual(record.admitted_sites.map(site => site.role), ['deadline', 'poll']);
  assert.equal(clockSites(helper).length, 0, 'the modular waiter samples only the host wall seam, never a raw lexical clock');
  const source = modularSavingCommitGlobals + 'export ' + helper, wallSamples = [];
  const f = fixture(t, { 'app.js': source }, { platform: { hostWallNow: (_host, realmClock) => {
    const value = Date.now(); wallSamples.push(value); return value;
  } } });
  const entry = await f.realm.evaluateEntry();
  const before = Date.now();
  const waiting = entry.ensureSavingCommit(() => true, 1, 2, 0, { state: entry.savingState, host: entry.savingHost, timeoutMs: 25, intervalMs: 2 });
  assert.equal(f.realm.clock.now(), 100000);
  f.realm.clock.advance(900000000);
  assert.equal(await waiting, false);
  const after = Date.now();
  assert.ok(after - before >= 25);
  assert.ok(wallSamples.length >= 3, 'The second watchdog read is also admitted after the real await');
  assert.ok(wallSamples.every(value => value >= before && value <= after));
  assert.equal(wallSamples.at(-1) - wallSamples[0] >= 25, true);
  assert.equal(entry.gameplayClock(), 900000000);
  assert.equal(clockReads(f.realm).at(-1).clock_domain, 'GAME_LOGICAL');
  assert.equal(f.realm.clock.now(), 900000000); assert.equal(f.realm.summary().denied, 0);
  const saved = f.realm.inventory().find(row => row.path === f.path('app.js'));
  const waiter = saved.commit_waiters.find(row => row.function_name === 'ensureSavingCommit');
  assert.equal(waiter.status, 'unreviewed');
  assert.deepEqual(waiter.admitted_sites.map(site => site.role), ['deadline', 'poll']);
  assert.equal(saved.source, source); assert.equal(saved.compiled_sha256, sha(source));
});

test('exact modular menu saving wall exception still requires a current receipt and rejects a cloned VM caller', async t => {
  const source = modularSavingCommitGlobals + 'export ' + savingCommitFixtureSource();
  const f = fixture(t, { 'app.js': source }), entry = await f.realm.evaluateEntry();
  const options = extra => ({ state: entry.savingState, host: entry.savingHost, ...extra });
  assert.equal(await entry.ensureSavingCommit(() => false, 1, 2, 0, options({})), false);
  const waiting = entry.ensureSavingCommit(() => true, 1, 2, 0, options({ timeoutMs: 100, intervalMs: 2 }));
  entry.ready(); assert.equal(await waiting, true);
  assert.equal(await entry.ensureSavingCommit(() => true, 2, 2, 0, options({ timeoutMs: 0 })), false);
  assert.equal(await entry.ensureSavingCommit(() => true, 1, 3, 0, options({ timeoutMs: 0 })), false);
  assert.equal(await entry.ensureSavingCommit(() => true, 1, 2, 1, options({ timeoutMs: 0 })), false);
  assert.equal(f.realm.clock.now(), 100000);
  const clone = new vm.SourceTextModule(source, { context: vm.createContext({ Date: entry.clockDate }), identifier: pathToFileURL(f.path('app.js')).href });
  await clone.link(() => { throw new Error('No imports'); }); await clone.evaluate();
  await assert.rejects(clone.namespace.ensureSavingCommit(() => true, 1, 2, 0, { state: clone.namespace.savingState,
    host: clone.namespace.savingHost }), /NORMAL_CLOCK_UNSUPPORTED/);
  const denial = f.realm.ledger().filter(r => r.kind === 'clock-denied').at(-1);
  assert.equal(denial.actual_script_hash, denial.expected_script_hash);
  assert.notEqual(denial.actual_context_id, denial.expected_context_id);
});

// ---- Commit-waiter review contract ------------------------------------------------------------------------------------------------
// Like the whole-file source epochs, the reviewed function hashes are provenance, not a gate (tools/rop-audit/README.md): editing
// ensureQuickSaveCommit / ensureSavingCommit records the actual hash as 'unreviewed' and does not fail. Admission is structural (the
// deadline read and the polling read); a clock site the structure does not identify uniquely stays denied where it is read. The contract
// is pinned on the immutable reviewed bytes embedded here, never on the working tree, and then mutated.
const REVIEWED_QUICKSAVE_COMMIT = [
  'async function ensureQuickSaveCommit(isValid, gen, startSeq, { timeoutMs = 2000, intervalMs = 25 } = {}) {',
  '  const deadline = Date.now() + timeoutMs;',
  '  for (;;) {',
  '    if (!isValid()) return false;',
  '    if (quickSavePaint.gen === gen && quickSavePaint.seq > startSeq',
  '      && quickSaveState && quickSaveState.gen === gen',
  '      && (quickSaveState.phase === QUICKSAVE_PHASE_SAVING_OPEN',
  '        || quickSaveState.phase === QUICKSAVE_PHASE_SAVING_WRITE)) {',
  '      return true;',
  '    }',
  '    if (Date.now() >= deadline) return false;',
  '    await sleepMs(intervalMs);',
  '  }',
  '}',
].join('\n');
const REVIEWED_SAVING_COMMIT = [
  'async function ensureSavingCommit(isValid, epoch, rev, startSeq, { timeoutMs = 2000, intervalMs = 25 } = {}) {',
  '  const deadline = Date.now() + timeoutMs;',
  '  for (;;) {',
  '    if (!isValid()) return false;',
  '    const id = menuPaintIdentity;',
  '    if (id.epoch === epoch && id.rev === rev && id.seq > startSeq',
  "      && nativeMenu.snapshot().noticeKind === 'save-saving') {",
  '      return true;',
  '    }',
  '    if (Date.now() >= deadline) return false;',
  '    await sleepMs(intervalMs);',
  '  }',
  '}',
].join('\n');
// Synthetic globals for the immutable embedded legacy waiter bytes; these are never paired with a working-tree app read.
const quickSaveCommitGlobals = 'const quickSavePaint={gen:1,seq:0}; const quickSaveState={gen:1,phase:29}; const QUICKSAVE_PHASE_SAVING_OPEN=29, QUICKSAVE_PHASE_SAVING_WRITE=30; const sleepMs=ms=>new Promise(done=>setTimeout(done,ms)); export const clockDate=Date; export function ready(){quickSavePaint.seq=1;}\n';
const savingCommitGlobals = 'const menuPaintIdentity={epoch:1,rev:2,seq:0}; const nativeMenu={snapshot:()=>({noticeKind:"save-saving"})}; const sleepMs=ms=>new Promise(done=>setTimeout(done,ms)); export const clockDate=Date; export function ready(){menuPaintIdentity.seq=1;} export function gameplayClock(){return Date.now();}\n';
const WAITERS = [
  { name: 'ensureQuickSaveCommit', reviewed: 'a0df8670c501868a4ddedc0883ec88eb66cdbb4ee99e5ed4634fcb878948cae7', source: REVIEWED_QUICKSAVE_COMMIT,
    globals: quickSaveCommitGlobals, pollIndex: 2, scope: 'EXACT_QUICKSAVE_COMMIT_LOGICAL_CLOCK', domain: 'GAME_LOGICAL',
    call: (entry, options) => entry.ensureQuickSaveCommit(() => true, 1, 0, options) },
  { name: 'ensureSavingCommit', reviewed: '27f800be7e308d2237096034300946eb422a8709e54273d99ebb5c70dae9388f', source: REVIEWED_SAVING_COMMIT,
    globals: savingCommitGlobals, pollIndex: 3, scope: 'EXACT_SAVING_COMMIT_WALL_CLOCK', domain: 'HOST_WALL',
    call: (entry, options) => entry.ensureSavingCommit(() => true, 1, 2, 0, options) },
];
// A negative timeout makes the very first poll expire: deadline read + polling read, no receipt, no sleep.
const EXPIRED = { timeoutMs: -1, intervalMs: 1 };
const edit = (source, from, to) => { assert.ok(source.includes(from), 'mutation anchor present: ' + from); return source.replace(from, to); };
const quietWarnings = t => t.mock.method(console, 'warn', () => {});
const appRow = f => f.realm.inventory().find(row => row.path === f.path('app.js'));

test('the reviewed commit waiter bytes are recognized as reviewed and keep byte-identical site rows', () => {
  for (const w of WAITERS) {
    assert.equal(sha(w.source), w.reviewed, w.name + ': the embedded text is the reviewed bytes');
    const record = waiterRecord(w.source, w.name);
    assert.deepEqual({ status: record.status, reason: record.reason, sha256: record.sha256, reviewed_sha256: record.reviewed_sha256 },
      { status: 'reviewed', reason: null, sha256: w.reviewed, reviewed_sha256: w.reviewed });
    assert.deepEqual(record.admitted_sites.map(site => site.role), ['deadline', 'poll']); assert.deepEqual(record.unadmitted_clock_sites, []);
    const rows = clockSites(w.source).filter(site => site.async_scope);
    assert.equal(rows.length, 2);
    for (const row of rows) {
      assert.equal(row.async_scope, w.scope);
      assert.deepEqual(Object.keys(row), ['kind', 'line', 'column', 'call_line', 'call_column', 'start', 'end', 'sha256', 'function_name', 'async', 'async_scope'],
        'reviewed rows carry no review fields, so saved evidence still re-derives byte for byte');
    }
    // Continuity: exactly the two calls the hash-pinned admission used to pick by statement position.
    const fn = parse(w.source, { ecmaVersion: 'latest', sourceType: 'module' }).body[0];
    assert.deepEqual(rows.map(row => row.start), [fn.body.body[0].declarations[0].init.left.start, fn.body.body[1].body.body[w.pollIndex].test.left.start]);
    assert.equal(commitWaiterReview(w.source).find(row => row.function_name !== w.name).status, 'missing', 'the absent sibling is reported, not silently skipped');
  }
});

test('the live modular options-saves lane still gives both commit waiters their two structural roles, whatever their bytes', () => {
  const records = commitWaiterReview(readFileSync(new URL('../src/packs/rop1/host/options-saves.js', import.meta.url), 'utf8'));
  assert.deepEqual(records.map(row => row.function_name), ['ensureQuickSaveCommit', 'ensureSavingCommit']);
  for (const record of records) {
    assert.ok(['reviewed', 'unreviewed'].includes(record.status), record.function_name + ' lost a structural role: ' + JSON.stringify(record));
    assert.equal(record.admitted_sites.length, 2);
    assert.deepEqual(record.admitted_sites.map(site => site.role), ['deadline', 'poll']);
    assert.match(record.sha256, /^[0-9a-f]{64}$/); assert.equal(record.reviewed_sha256, WAITERS.find(w => w.name === record.function_name).reviewed);
  }
});

// The realm itself needs vm.SourceTextModule (node --experimental-vm-modules). Everything about admission that is pure source analysis
// runs unconditionally; only the checks that execute the edited waiter inside a realm carry this guard (skipped, never failing, where
// the flag is absent).
const IN_REALM = typeof vm.SourceTextModule === 'function' ? {} : { skip: 'needs node --experimental-vm-modules' };

const BENIGN_EDITS = [
  ['changed default timeout', source => edit(source, 'timeoutMs = 2000', 'timeoutMs = 2001')],
  ['statement inserted ahead of the receipt check', source => edit(source, 'if (!isValid()) return false;', 'if (!isValid()) return false;\n    void 0;')],
  ['deadline variable renamed', source => source.replaceAll('deadline', 'limit')],
  ['strict polling comparison', source => edit(source, 'Date.now() >= deadline', 'Date.now() > deadline')],
  ['polling comparison joined into a larger condition', source => edit(source, 'if (Date.now() >= deadline) return false;', 'if (Date.now() >= deadline || !isValid()) return false;')],
];

test('an edited commit waiter is recorded unreviewed with its actual hash and keeps both structural sites', () => {
  for (const w of WAITERS) for (const [label, mutate] of BENIGN_EDITS) {
    const where = w.name + ' / ' + label, candidate = mutate(w.source);
    assert.notEqual(candidate, w.source, where);
    const record = waiterRecord(candidate, w.name);
    assert.equal(record.status, 'unreviewed', where); assert.equal(record.sha256, sha(candidate), where);
    assert.notEqual(record.sha256, w.reviewed, where); assert.equal(record.reviewed_sha256, w.reviewed, where);
    assert.deepEqual(record.admitted_sites.map(site => site.role), ['deadline', 'poll'], where); assert.deepEqual(record.unadmitted_clock_sites, [], where);
    const rows = clockSites(candidate).filter(site => site.async_scope);
    assert.equal(rows.length, 2, where);
    for (const row of rows) { assert.equal(row.async_scope, w.scope, where);
      assert.equal(row.function_review, 'unreviewed', where); assert.equal(row.function_sha256, sha(candidate), where); }
  }
});

test('an edited commit waiter is admitted in its own clock domain instead of failing the audit', IN_REALM, async t => {
  const warn = quietWarnings(t); let realms = 0;
  for (const w of WAITERS) for (const [label, mutate] of BENIGN_EDITS) {
    const where = w.name + ' / ' + label, candidate = mutate(w.source);
    const f = fixture(t, { 'app.js': w.globals + 'export ' + candidate }), entry = await f.realm.evaluateEntry(); realms++;
    const before = Date.now();
    assert.equal(await w.call(entry, EXPIRED), false, where);
    const reads = clockReads(f.realm), after = Date.now();
    assert.equal(reads.length, 2, where); assert.equal(f.realm.summary().denied, 0, where);
    assert.ok(reads.every(row => row.clock_domain === w.domain && row.site.function_review === 'unreviewed' && row.site.function_sha256 === sha(candidate)), where);
    if (w.domain === 'GAME_LOGICAL') assert.deepEqual(reads.map(row => row.value), [100000, 100000], where);
    else assert.ok(reads.every(row => row.value >= before && row.value <= after), where);
    // Recorded in the inventory (-> evidence) and visible in the summary; reviewed bytes would carry neither.
    const recorded = appRow(f).commit_waiters.find(row => row.function_name === w.name);
    assert.equal(recorded.status, 'unreviewed', where); assert.equal(recorded.sha256, sha(candidate), where);
    assert.match(f.realm.summary().async_clock_ownership, /_UNREVIEWED_COMMIT_WAITER_BYTES$/, where);
  }
  assert.equal(warn.mock.callCount(), realms, 'one console warning per realm for its edited waiter, never an error');
  assert.ok(warn.mock.calls.every(call => /UNREVIEWED/.test(call.arguments[0]) && /actual sha256 [0-9a-f]{64}/.test(call.arguments[0])));
});

test('reviewed commit waiters stay silent and are summarized as before', IN_REALM, async t => {
  const warn = quietWarnings(t);
  for (const w of WAITERS) {
    const f = fixture(t, { 'app.js': w.globals + 'export ' + w.source }), entry = await f.realm.evaluateEntry();
    assert.equal(await w.call(entry, EXPIRED), false);
    assert.ok(clockReads(f.realm).every(row => row.site.function_review === undefined));
    assert.equal(appRow(f).commit_waiters.find(row => row.function_name === w.name).status, 'reviewed');
    assert.doesNotMatch(f.realm.summary().async_clock_ownership, /UNREVIEWED/);
  }
  assert.equal(warn.mock.callCount(), 0);
});

const EXTRA_CLOCK_SITES = [
  ['read ahead of the deadline', 'Date', source => edit(source, 'const deadline', 'const started = Date.now();\n  const deadline')],
  ['read inside the loop', 'Date', source => edit(source, 'if (!isValid()) return false;', 'if (!isValid()) return false;\n    const mid = Date.now();')],
  ['read inside a nested closure', 'Date', source => edit(source, 'if (!isValid()) return false;', 'if (!isValid()) return false;\n    const peek = () => Date.now(); peek();')],
  ['performance.now read', 'performance', source => edit(source, 'if (!isValid()) return false;', 'if (!isValid()) return false;\n    const tick = performance.now();')],
];

test('a clock site added to an edited commit waiter is reported, never admitted as the original alias', () => {
  for (const w of WAITERS) for (const [label, kind, mutate] of EXTRA_CLOCK_SITES) {
    const where = w.name + ' / ' + label, candidate = mutate(w.source);
    const record = waiterRecord(candidate, w.name);
    assert.equal(record.status, 'unreviewed', where); assert.deepEqual(record.admitted_sites.map(site => site.role), ['deadline', 'poll'], where);
    assert.equal(record.unadmitted_clock_sites.length, 1, where); const [extra] = record.unadmitted_clock_sites; assert.equal(extra.kind, kind, where);
    const rows = clockSites(candidate), scoped = rows.filter(site => site.async_scope);
    assert.equal(scoped.length, 2, where);
    assert.ok(scoped.every(site => site.start !== extra.start), where + ': the new site is not one of the admitted two');
    const added = rows.find(site => site.start === extra.start);
    assert.equal(added.async, true, where); assert.equal(added.async_scope, undefined, where); assert.equal(added.function_review, undefined, where);
  }
});

test('a clock site added to an edited commit waiter is denied where it is read', IN_REALM, async t => {
  quietWarnings(t);
  for (const w of WAITERS) for (const [label, kind, mutate] of EXTRA_CLOCK_SITES) {
    const where = w.name + ' / ' + label, candidate = mutate(w.source);
    const [extra] = waiterRecord(candidate, w.name).unadmitted_clock_sites;
    const f = fixture(t, { 'app.js': w.globals + 'export ' + candidate }), entry = await f.realm.evaluateEntry();
    await assert.rejects(w.call(entry, EXPIRED), /NORMAL_CLOCK_UNSUPPORTED/, where);
    const denials = f.realm.ledger().filter(row => row.kind === 'clock-denied');
    assert.equal(denials.length, 1, where); assert.equal(f.realm.summary().denied, 1, where);
    assert.equal(denials[0].reason, 'ASYNC_CLOCK_CALL_UNSUPPORTED', where); assert.equal(denials[0].site_found, true, where);
    assert.equal(denials[0].line, extra.call_line + w.globals.split('\n').length - 1, where + ': the denied read is exactly the added site');
    assert.equal(denials[0].clock_kind, kind, where);
  }
});

const AMBIGUOUS_EDITS = [
  ['two deadline initializers', 'AMBIGUOUS_DEADLINE_INITIALIZER', source => edit(source, 'const deadline = Date.now() + timeoutMs;', 'const deadline = Date.now() + timeoutMs;\n  const spare = Date.now() + 1;')],
  ['two polling comparisons', 'AMBIGUOUS_POLL_COMPARISON', source => edit(source, 'if (Date.now() >= deadline) return false;', 'if (Date.now() >= deadline) return false;\n    if (Date.now() > deadline) return false;')],
  ['no deadline initializer', 'NO_DEADLINE_INITIALIZER', source => edit(source, 'const deadline = Date.now() + timeoutMs;', 'const deadline = timeoutMs;')],
  ['poll moved into a nested closure', 'NO_POLL_COMPARISON', source => edit(source, 'Date.now() >= deadline', '(() => Date.now())() >= deadline')],
  ['poll compares some other variable', 'NO_POLL_COMPARISON', source => edit(source, 'Date.now() >= deadline', 'Date.now() >= intervalMs')],
];

test('a commit waiter whose roles are ambiguous or lost admits nothing but still records its actual hash', () => {
  for (const w of WAITERS) for (const [label, reason, mutate] of AMBIGUOUS_EDITS) {
    const where = w.name + ' / ' + label, candidate = mutate(w.source);
    const record = waiterRecord(candidate, w.name);
    assert.equal(record.status, 'unadmitted', where); assert.equal(record.reason, reason, where);
    assert.deepEqual(record.admitted_sites, [], where); assert.ok(record.unadmitted_clock_sites.length >= 1, where);
    assert.equal(record.sha256, sha(candidate), where);
    assert.equal(clockSites(candidate).filter(site => site.async_scope).length, 0, where);
  }
});

test('a commit waiter whose roles are ambiguous or lost fails closed at the first clock read', IN_REALM, async t => {
  quietWarnings(t);
  for (const w of WAITERS) for (const [label, , mutate] of AMBIGUOUS_EDITS) {
    const where = w.name + ' / ' + label, f = fixture(t, { 'app.js': w.globals + 'export ' + mutate(w.source) }), entry = await f.realm.evaluateEntry();
    await assert.rejects(w.call(entry, EXPIRED), /NORMAL_CLOCK_UNSUPPORTED/, where);
    assert.equal(f.realm.summary().reads, 0, where); assert.equal(f.realm.summary().denied, 1, where);
    assert.doesNotMatch(f.realm.summary().async_clock_ownership, /PINNED/, where + ': no waiter ownership is claimed');
  }
});

test('a missing, relocated, renamed or unparsable commit waiter is not admitted', () => {
  for (const w of WAITERS) {
    const renamed = edit(w.source, w.name, w.name + 'Renamed');
    assert.equal(waiterRecord(renamed, w.name).status, 'missing'); assert.equal(clockSites(renamed).filter(site => site.async_scope).length, 0);
    const nested = 'function outer(){' + w.source + '}';
    assert.equal(waiterRecord(nested, w.name).status, 'missing'); assert.equal(clockSites(nested).filter(site => site.async_scope).length, 0);
    const broken = w.source.slice(0, -3);
    assert.throws(() => clockSites(broken), { name: 'SyntaxError' }); assert.throws(() => commitWaiterReview(broken), { name: 'SyntaxError' });
  }
});

test('a missing, relocated, renamed or unparsable commit waiter fails closed in the realm', IN_REALM, async t => {
  quietWarnings(t);
  for (const w of WAITERS) {
    const renamed = edit(w.source, w.name, w.name + 'Renamed');
    let f = fixture(t, { 'app.js': w.globals + 'export ' + renamed }), entry = await f.realm.evaluateEntry();
    await assert.rejects(w.call({ [w.name]: entry[w.name + 'Renamed'] }, EXPIRED), /NORMAL_CLOCK_UNSUPPORTED/);
    assert.equal(f.realm.summary().reads, 0);
    f = fixture(t, { 'app.js': 'export {' + w.name + '} from "./other.js";', 'other.js': w.globals + 'export ' + w.source });
    entry = await f.realm.evaluateEntry();
    assert.ok(appRow(f).commit_waiters.every(row => row.status === 'missing'), 'only the app module can own a waiter');
    await assert.rejects(w.call(entry, EXPIRED), /NORMAL_CLOCK_UNSUPPORTED/); assert.equal(f.realm.summary().reads, 0);
    f = fixture(t, { 'app.js': w.globals + 'export ' + w.source.slice(0, -3) });
    await assert.rejects(f.realm.evaluateEntry(), { name: 'SyntaxError' });
  }
});

test('unreviewed and missing commit waiters warn once each, reviewed ones never do', () => {
  const seen = [], warn = (...args) => seen.push(args.join(' '));
  assert.equal(warnUnreviewedCommitWaiters(commitWaiterReview(REVIEWED_QUICKSAVE_COMMIT + '\n' + REVIEWED_SAVING_COMMIT), { warn }), 0);
  assert.deepEqual(seen, []);
  const records = commitWaiterReview(edit(REVIEWED_SAVING_COMMIT, 'timeoutMs = 2000', 'timeoutMs = 2001'));
  assert.deepEqual(records.map(row => row.status), ['missing', 'unreviewed']);
  assert.equal(warnUnreviewedCommitWaiters(records, { warn }), 1, 'a missing waiter is only a warning where the real bridged app asks for it');
  assert.match(seen[0], /ensureSavingCommit is UNREVIEWED \(actual sha256 [0-9a-f]{64}, reviewed 27f800be/);
  assert.equal(warnUnreviewedCommitWaiters(records, { warn, includeMissing: true }), 2);
  assert.match(seen.at(-1), /ensureSavingCommit is UNREVIEWED/); assert.match(seen[1], /ensureQuickSaveCommit is MISSING/);
});

test('computed, aliased and reflected clock calls are denied as unknown source sites', async t => {
  const f = fixture(t, { 'app.js': 'export function computed() { return Date["now"](); } export function alias() { const now = Date.now; return now(); } export function reflected() { return Reflect.apply(performance.now, null, []); }' });
  const entry = await f.realm.evaluateEntry();
  for (const name of ['computed', 'alias', 'reflected']) assert.throws(() => entry[name](), /NORMAL_CLOCK_UNSUPPORTED/);
  assert.equal(f.realm.summary().reads, 0); assert.equal(f.realm.summary().denied, 3);
});

test('factory-owned brand rejects clones, prototype-derived facades and supplied lookalikes', t => {
  const f = fixture(t, { 'app.js': 'export const value = 1;' });
  assert.doesNotThrow(() => assertNormalRealm(f.realm));
  for (const forged of [null, {}, { ...f.realm }, Object.create(f.realm), Object.create(Object.getPrototypeOf(f.realm))]) {
    assert.throws(() => assertNormalRealm(forged), /factory-owned live realm/);
  }
});

test('unknown external callers cannot turn an exported clock provider into admitted proof', async t => {
  const f = fixture(t, { 'app.js': 'export const clockDate = Date; export const clockPerformance = performance; export function legitimate() { return Date.now(); }' });
  await f.realm.evaluateEntry();
  const date = f.realm.exported(f.path('app.js'), 'clockDate');
  const perf = f.realm.exported(f.path('app.js'), 'clockPerformance');
  assert.throws(() => date.now(), /NORMAL_CLOCK_UNSUPPORTED/);
  assert.throws(() => perf.now(), /NORMAL_CLOCK_UNSUPPORTED/);
  const foreign = new vm.Script('Date.now()', { filename: 'foreign-clock-caller.js' });
  assert.throws(() => foreign.runInNewContext({ Date: date }), /NORMAL_CLOCK_UNSUPPORTED/);
  assert.equal(f.realm.summary().reads, 0);
});

test('fake external VM filename/line/column matching an admitted site cannot forge module realm proof', async t => {
  const source = 'export const clockDate = Date;\nexport function legitimate() { return Date.now(); }\n';
  const f = fixture(t, { 'app.js': source });
  const entry = await f.realm.evaluateEntry();
  assert.equal(entry.legitimate(), 100000);
  const provider = f.realm.exported(f.path('app.js'), 'clockDate');
  const site = clockSites(source).find(row => row.kind === 'Date');
  const fakeSource = ' '.repeat(site.call_column - 1) + 'Date.now();';
  const foreign = new vm.Script(fakeSource, { filename: pathToFileURL(f.path('app.js')).href, lineOffset: site.line - 1 });
  const before = f.realm.summary().reads;
  assert.throws(() => foreign.runInNewContext({ Date: provider }), /NORMAL_CLOCK_UNSUPPORTED/, 'A registered filename is not proof of the actual caller realm');
  assert.equal(f.realm.summary().reads, before);
  const scriptDenial = f.realm.ledger().filter(row => row.kind === 'clock-denied').at(-1);
  assert.equal(scriptDenial.site_found, true, 'The forged script must actually match the registered source site');
  assert.notEqual(scriptDenial.actual_context_id, scriptDenial.expected_context_id);
  // Stronger control: the complete original module has the exact same hash,
  // identifier, function name and coordinates, but a different VM context.
  const clone = new vm.SourceTextModule(source, { context: vm.createContext({ Date: provider }), identifier: pathToFileURL(f.path('app.js')).href });
  await clone.link(() => { throw new Error('No imports in this synthetic clone'); });
  await clone.evaluate();
  assert.throws(() => clone.namespace.legitimate(), /NORMAL_CLOCK_UNSUPPORTED/);
  const cloneDenial = f.realm.ledger().filter(row => row.kind === 'clock-denied').at(-1);
  assert.equal(cloneDenial.site_found, true);
  assert.equal(cloneDenial.actual_script_hash, cloneDenial.expected_script_hash, 'Exact cloned source must match the compiled-source hash');
  assert.notEqual(cloneDenial.actual_context_id, cloneDenial.expected_context_id);
  assert.equal(f.realm.summary().reads, before);
});

test('closing the realm cancels registered timers and forbids new clock execution and advances', async t => {
  const f = fixture(t, { 'app.js': 'export function sample() { return Date.now(); } export function timer() { setTimeout(() => {}, 5000); }' });
  const entry = await f.realm.evaluateEntry();
  entry.timer(); assert.equal(f.realm.summary().timers, 1);
  const closed = f.realm.close();
  assert.equal(closed.closed, true); assert.equal(closed.timers, 0);
  assert.throws(() => entry.sample(), /outside admitted module execution/);
  assert.throws(() => f.realm.clock.advance(100050));
  assert.throws(() => f.realm.close());
});
