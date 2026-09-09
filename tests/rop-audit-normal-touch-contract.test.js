import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { deriveNormalTouchContract, verifyNormalTouchContract, planNormalTouchCall,
  describeNormalTouchContract } from '../tools/rop-audit/rop1-normal-touch-contract.mjs';

// Only saved APK bytes / metadata are read. No APK/DEX/JNI/ARM/game execution.
// Logical argument mutations are synthetic plans, not gameplay evidence.
const apkPath = resolve('roomofprey1_64bit_v6.apk');
const apk = fs.readFileSync(apkPath), original = Buffer.from(apk);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
// Complete the explicit metadata request before registering the import-inert
// control; otherwise pending parser imports could overlap its filesystem seam.
const certificate = await deriveNormalTouchContract(apk);
const awaitedContract = certificate;
const clone = value => JSON.parse(JSON.stringify(value));

// Invariant: importing the module reads no artifact (the APK) and stats nothing; the only file access it may cause is the loader reading
// the module's own source. HOW the loader reads that source is a Node implementation detail (fs.readFileSync on some versions,
// fs.openSync + readSync on Node 22.22, fs.promises or internal bindings elsewhere), so this test no longer counts one specific loader
// call. It guards every public fs entry point that can open, read or stat a path (sync, callback and promise forms) and refuses any
// path other than the module's own source. The seam is proven armed by mutation: the same module bytes plus one artifact access at
// import time must be refused through each entry point.
// The probe runs in a fresh Node process so the patched fs can never disturb this test runner.
async function importProbeMain() {
  const { default: fs } = await import('node:fs');
  const { syncBuiltinESMExports } = await import('node:module');
  const { fileURLToPath } = await import('node:url');
  const { resolve } = await import('node:path');
  const spec = JSON.parse(process.env.ROP_IMPORT_PROBE), allowed = new Set(spec.allowed), seen = [];
  const pathOf = value => value instanceof URL ? fileURLToPath(value) : Buffer.isBuffer(value) ? resolve(value.toString('utf8'))
    : typeof value === 'string' ? (value.startsWith('file:') ? fileURLToPath(value) : resolve(value)) : null;
  const check = (api, target) => {
    const path = pathOf(target), permitted = path !== null && allowed.has(path);
    seen.push({ api, path, permitted });
    if (!permitted) throw new Error('Unexpected import ' + api + ' ' + path);
  };
  const guards = (holder, label, names, wrap) => {
    for (const name of names) {
      const original = holder[name];
      if (typeof original !== 'function') continue;
      holder[name] = Object.assign(wrap(label + name, original), original);
    }
  };
  const direct = (api, original) => function (...args) { check(api, args[0]); return original.apply(this, args); };
  const deferred = (api, original) => async function (...args) { check(api, args[0]); return original.apply(this, args); };
  guards(fs, 'fs.', ['readFileSync', 'statSync', 'lstatSync', 'openSync', 'existsSync', 'accessSync', 'readdirSync', 'opendirSync', 'realpathSync',
    'readFile', 'stat', 'lstat', 'open', 'access', 'readdir', 'opendir', 'realpath', 'exists', 'createReadStream'], direct);
  guards(fs.promises, 'fs.promises.', ['readFile', 'stat', 'lstat', 'open', 'access', 'readdir', 'opendir', 'realpath'], deferred);
  syncBuiltinESMExports();
  let outcome;
  try { const namespace = await import(spec.url); outcome = { imported: true, exports: Object.keys(namespace).sort() }; }
  catch (error) { outcome = { imported: false, error: String(error?.message ?? error) }; }
  process.stdout.write(JSON.stringify({ ...outcome, seen }));
}
const importProbe = ({ url, allowed = [] }) => JSON.parse(execFileSync(process.execPath,
  ['--input-type=module', '-e', importProbeMain.toString() + '\nawait importProbeMain();'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 20, env: { ...process.env, ROP_IMPORT_PROBE: JSON.stringify({ url, allowed }) } }));
const ownSource = resolve('tools/rop-audit/rop1-normal-touch-contract.mjs');
const EXPORTS = ['deriveNormalTouchContract', 'describeNormalTouchContract', 'planNormalTouchCall', 'verifyNormalTouchContract'];

test('import is inert: loader reads own module source only, no artifact read/stat', () => {
  // A query string forces a fresh evaluation of the real file, so its top-level code runs inside the guarded process.
  const result = importProbe({ url: pathToFileURL(ownSource).href + '?inert-synthetic-control', allowed: [ownSource] });
  assert.equal(result.imported, true, result.error);
  assert.deepEqual(result.exports, EXPORTS);
  assert.deepEqual(result.seen.filter(row => !row.permitted), [], 'No artifact or other path may be read, opened or stat-ed at import');
  assert.ok(result.seen.every(row => row.path === ownSource), 'Whatever the loader touched is the module source itself');
});

test('import-inert probe refuses an artifact read or stat at import through every guarded entry point (mutation control)', () => {
  const moduleSource = fs.readFileSync(ownSource, 'utf8').replace(/^#!.*\n/, '');
  const dataUrl = text => 'data:text/javascript,' + encodeURIComponent(text);
  const apk = JSON.stringify(apkPath), fsDefault = "(await import('node:fs')).default", promises = "(await import('node:fs/promises')).default";
  const control = importProbe({ url: dataUrl(moduleSource) });
  assert.equal(control.imported, true, control.error); assert.deepEqual(control.seen, []); assert.deepEqual(control.exports, EXPORTS);
  for (const [label, api, payload] of [
    ['readFileSync through the module own import binding', 'fs.readFileSync', 'readFileSync(' + apk + ');'],
    ['statSync through the module own import binding', 'fs.statSync', 'statSync(' + apk + ');'],
    ['openSync', 'fs.openSync', fsDefault + '.openSync(' + apk + ", 'r');"],
    ['lstatSync', 'fs.lstatSync', fsDefault + '.lstatSync(' + apk + ');'],
    ['existsSync', 'fs.existsSync', fsDefault + '.existsSync(' + apk + ');'],
    ['callback readFile', 'fs.readFile', fsDefault + '.readFile(' + apk + ', () => {});'],
    ['promise readFile', 'fs.promises.readFile', 'await ' + promises + '.readFile(' + apk + ');'],
    ['promise stat', 'fs.promises.stat', 'await ' + promises + '.stat(' + apk + ');'],
  ]) {
    const result = importProbe({ url: dataUrl(moduleSource + '\n' + payload + '\n') });
    assert.equal(result.imported, false, label + ': the mutated module must not import');
    assert.match(result.error, /Unexpected import/, label);
    const refused = result.seen.find(row => !row.permitted);
    assert.ok(refused, label + ': the artifact access must be observed'); assert.equal(refused.path, apkPath, label); assert.equal(refused.api, api, label);
  }
});

test('admitted source bytes derive exact method and JNI argument lineage without execution', async () => {
  const value = await certificate;
  assert.equal(value.schema, 'rop1-normal-public-touch-contract-v1');
  assert.equal(value.status, 'SOURCE_DERIVED_NOT_EXECUTED');
  assert.deepEqual(value.execution, { dex: 0, host: 0, guest: 0, touch: 0, game: 0, canvas: 0, fingerprint: 0 });
  assert.equal(value.source.apk.sha256, sha(original)); assert.equal(value.source.apk.bytes, original.length);
  assert.equal(value.arm.jni_arguments.env, 0x30004000); assert.equal(value.arm.jni_arguments.receiver, 0);
  assert.deepEqual(value.arm.jni_arguments.order, ['env', 'receiver', 'event', 'x', 'y', 'pointerId']);
  assert.equal(value.arm.jni_arguments.constant.hex, '0040003000000000');
  assert.equal(value.arm.guest_symbols.Java_co_kr_eamobile_CletEntry_nativeTouchHandleEvent.address, 0x10065380);
  assert.equal(value.arm.guest_symbols.Java_co_kr_eamobile_CletEntry_nativeTouchHandleEvent.size, 84);
  assert.equal(value.arm.guest_export_lookup.slot, 0x34);
  assert.deepEqual(value.java.methods.map(m => [m.id, m.body.bytes]),
    [[159, 108], [161, 62], [162, 62], [175, 28], [176, 28], [181, 86], [189, 44], [197, 364], [202, 28], [263, 0]]);
  assert.equal(value.java.gates.method_id, 197);
  assert.equal(value.java.gates.expression, 'started && !failed && bufferReady && !activityPauseRequested && geometry != null');
  assert.deepEqual(value.java.events.action_to_event, { 0: 19, 5: 19, 1: 20, 6: 20, 2: 21 });
  assert.match(value.java.events.cancel_action, /cancelActiveTouches/);
  assert.deepEqual(value.java.queued_chain.constructor, 175); assert.deepEqual(value.java.queued_chain.runnable, 176);
  assert.deepEqual(value.java.queued_chain.lambda, 189); assert.deepEqual(value.java.queued_chain.native, 263);
  assert.deepEqual(value.java.queued_chain.enqueue_method, 200);
  assert.deepEqual(value.java.coordinates.logical, [240, 400]); assert.deepEqual(value.java.coordinates.clamp, [[0, 239], [0, 399]]);
  assert.equal(value.normal_route, 'NOT_PROVEN'); assert.equal(value.historical_cursor_equivalence, 'NOT_PROVEN');
  assert.deepEqual(apk, original); assert.ok(Object.isFrozen(value.arm.guest_symbols));
});

test('every stored method body and native/host span hash recomputes from raw hex', async () => {
  const v = await certificate;
  const spans = [...v.java.methods.map(m => m.body), ...v.arm.guest_spans, ...v.arm.host_spans,
    v.arm.jni_arguments.constant, v.arm.guest_export_lookup.name_bytes];
  for (const span of spans) { const bytes = Buffer.from(span.hex, 'hex'); assert.equal(bytes.length, span.bytes); assert.equal(sha(bytes), span.sha256); }
  assert.equal(v.arm.guest_branches.length, 12); assert.equal(v.arm.guest_words.length, 20);
  assert.equal(v.arm.host_branches.length, 4); assert.equal(v.arm.host_words.length, 34);
  const calls = new Map(v.arm.guest_branches.map(row => [row.address, row.target]));
  assert.equal(calls.get(0x653bc), v.arm.guest_symbols.handleCletEvent.offset);
  assert.equal(calls.get(0x5699c), v.arm.guest_symbols.MainFrame_PointPress.offset);
  assert.equal(calls.get(0x569a8), v.arm.guest_symbols.MainFrame_PointRelease.offset);
});

test('saved exact source certificate rederives and becomes a fresh branded argument source', async () => {
  const v = await certificate, checked = await verifyNormalTouchContract(clone(v), apk);
  assert.notEqual(v, checked); assert.deepEqual(v, checked);
  const plan = planNormalTouchCall(checked, { event: 19, x: 149, y: 54, pointerId: 0 });
  assert.deepEqual(plan.args, [0x30004000, 0, 19, 149, 54, 0]);
  assert.equal(plan.symbol, 'Java_co_kr_eamobile_CletEntry_nativeTouchHandleEvent');
  assert.equal(plan.address, 0x10065380); assert.equal(plan.executed, false); assert.equal(plan.execution_authorized, false);
  assert.equal(plan.provenance.java_coordinates_observed, false); assert.equal(plan.provenance.runtime_gates_observed, false);
});

for (const [name, mutate] of [
  ['JNI symbol address swap', v => { const p = v.arm.guest_symbols.Java_co_kr_eamobile_CletEntry_nativeTouchHandleEvent;
    p.address = v.arm.guest_symbols.Cursor_moveDirectX.address; p.offset = v.arm.guest_symbols.Cursor_moveDirectX.offset; }],
  ['guest ELF byte rewrite even with locally recomputed span SHA', v => { const p = v.arm.guest_spans[0]; const bytes = Buffer.from(p.hex, 'hex'); bytes[0] ^= 1; p.hex = bytes.toString('hex'); p.sha256 = sha(bytes); }],
  ['DEX target changed to direct cursor method', v => { v.java.methods.find(m => m.id === 263).name = 'Cursor_moveDirectX'; }],
  ['DEX target instruction rewritten even with recomputed body SHA', v => { const m = v.java.methods.find(m => m.id === 189); m.units[1] = 238;
    const bytes = Buffer.from(m.body.hex, 'hex'); bytes.writeUInt16LE(238, 2); m.body.hex = bytes.toString('hex'); m.body.sha256 = sha(bytes); }],
  ['source epoch hash drift', v => { v.source.members[2].sha256 = '0'.repeat(64); }],
  ['boolean fake address', v => { v.arm.guest_symbols.Java_co_kr_eamobile_CletEntry_nativeTouchHandleEvent.address = true; }],
  ['boolean fake no execution count', v => { v.execution.guest = false; }],
  ['JNI env incorrectly zeroed', v => { v.arm.jni_arguments.env = 0; }],
  ['press/release slot swapped', v => { v.arm.guest_export_lookup.slot = 0x3c; }],
  ['forged normal route promotion', v => { v.normal_route = 'PASS'; }],
  ['unknown certificate key', v => { v.actual_touch_passed = true; }],
]) test('saved source contract rejects ' + name, async () => {
  const v = clone(await certificate); mutate(v); await assert.rejects(verifyNormalTouchContract(v, apk));
});

test('supplied and serialized certificates never directly authorize argument plans', async () => {
  const v = await certificate;
  for (const supplied of [clone(v), { ...v }, true, null]) assert.throws(() => planNormalTouchCall(supplied, { event: 19, x: 1, y: 1, pointerId: 0 }));
});

test('APK byte drift is rejected before lazy metadata parsing', async () => {
  const b = Buffer.from(apk); b[0] ^= 1; await assert.rejects(deriveNormalTouchContract(b), /Exact admitted original APK/);
  assert.deepEqual(apk, original);
});

test('nonbuffer, empty and shared input cannot be admitted', async () => {
  for (const b of [null, true, 'bytes', new Uint8Array(8), Buffer.alloc(0), Buffer.from(new SharedArrayBuffer(8))])
    await assert.rejects(deriveNormalTouchContract(b));
});

for (const event of [19, 20, 21]) test('synthetic logical event ' + event + ' keeps exact JNI ABI and no execution', async () => {
  const plan = planNormalTouchCall(await certificate, { event, x: 0, y: 399, pointerId: 0x7fffffff });
  assert.deepEqual(plan.args, [0x30004000, 0, event, 0, 399, 0x7fffffff]);
  assert.equal(plan.normal_route, 'NOT_PROVEN'); assert.equal(plan.execution_authorized, false); assert.ok(Object.isFrozen(plan.args));
});

for (const [name, patch] of [
  ['x lower bound', { x: -1 }], ['x upper bound', { x: 240 }], ['y lower bound', { y: -1 }], ['y upper bound', { y: 400 }],
  ['fraction x', { x: 1.5 }], ['NaN y', { y: NaN }], ['infinite x', { x: Infinity }], ['boolean x', { x: true }],
  ['string y', { y: '5' }], ['boolean event', { event: true }], ['other Android action as event', { event: 0 }],
  ['event above range', { event: 22 }], ['negative pointer', { pointerId: -1 }], ['pointer overflow', { pointerId: 0x80000000 }],
  ['boolean pointer', { pointerId: false }], ['fraction event', { event: 19.5 }], ['extra state injection', { map: 17 }],
]) test('synthetic argument planner rejects ' + name, async () => {
  assert.throws(() => planNormalTouchCall(awaitedContract, { event: 19, x: 149, y: 54, pointerId: 0, ...patch }));
});
test('upper/lower coordinate edge plans retain exact logical coordinates', () => {
  for (const [x, y] of [[0, 0], [239, 399], [239, 0], [0, 399]])
    assert.deepEqual(planNormalTouchCall(awaitedContract, { event: 20, x, y, pointerId: 0 }).args, [0x30004000, 0, 20, x, y, 0]);
});

test('explicit read-only describe preserves APK bookends and does not upgrade source proof', async () => {
  const v = await describeNormalTouchContract({ apkPath }); assert.equal(v.status, 'SOURCE_SEALED_NOT_EXECUTED');
  assert.deepEqual(v.before, v.after); assert.equal(v.source_unchanged, true); assert.deepEqual(v.contract, awaitedContract);
  assert.deepEqual(fs.readFileSync(apkPath), original);
});

test('describe and argument requests reject missing and unknown keys', async () => {
  for (const options of [null, {}, { apkPath, execute: true }, { apkPath: true }, { apkPath: 'bad\0path' }])
    await assert.rejects(describeNormalTouchContract(options));
  assert.throws(() => planNormalTouchCall(awaitedContract, { event: 19, x: 1, y: 1 }));
});

test('synthetic argument getter is rejected without running it', () => {
  let reads = 0;
  const input = { get event() { reads++; return reads === 1 ? 19 : true; }, x: 149, y: 54, pointerId: 0 };
  assert.throws(() => planNormalTouchCall(awaitedContract, input), /own data descriptor/);
  assert.equal(reads, 0);
});

test('synthetic setter-only argument descriptor is rejected without invoking it', () => {
  let writes = 0;
  const input = { set event(value) { writes += value; }, x: 149, y: 54, pointerId: 0 };
  assert.throws(() => planNormalTouchCall(awaitedContract, input), /own data descriptor/);
  assert.equal(writes, 0);
});

test('synthetic describe path getter is rejected without reads or source access', async () => {
  let reads = 0;
  await assert.rejects(describeNormalTouchContract({ get apkPath() { reads++; return apkPath; } }), /own data descriptor/);
  assert.equal(reads, 0);
});

test('custom prototype argument and describe requests are rejected', async () => {
  const input = Object.assign(Object.create({ inherited: 'not a plain data request' }), { event: 19, x: 149, y: 54, pointerId: 0 });
  assert.throws(() => planNormalTouchCall(awaitedContract, input), /plain object prototype/);
  const options = Object.assign(Object.create({ inherited: true }), { apkPath });
  await assert.rejects(describeNormalTouchContract(options), /plain object prototype/);
});

test('class instance requests cannot supply plain owned arguments', async () => {
  class Request { constructor(values) { Object.assign(this, values); } }
  assert.throws(() => planNormalTouchCall(awaitedContract, new Request({ event: 19, x: 149, y: 54, pointerId: 0 })), /plain object prototype/);
  await assert.rejects(describeNormalTouchContract(new Request({ apkPath })), /plain object prototype/);
});

test('symbol and nonenumerable extra request keys are rejected', async () => {
  const input = { event: 19, x: 149, y: 54, pointerId: 0, [Symbol('state injection')]: 17 };
  assert.throws(() => planNormalTouchCall(awaitedContract, input), /no symbol keys/);
  const hidden = { event: 19, x: 149, y: 54, pointerId: 0 }; Object.defineProperty(hidden, 'map', { value: 17 });
  assert.throws(() => planNormalTouchCall(awaitedContract, hidden), /exact own keys/);
  await assert.rejects(describeNormalTouchContract({ apkPath, [Symbol('execute')]: true }), /no symbol keys/);
});

test('null prototype and frozen plain data requests keep the source-only plan contract', () => {
  const input = Object.assign(Object.create(null), { event: 19, x: 149, y: 54, pointerId: 0 });
  const expected = [0x30004000, 0, 19, 149, 54, 0];
  assert.deepEqual(planNormalTouchCall(awaitedContract, input).args, expected);
  const plan = planNormalTouchCall(awaitedContract, Object.freeze({ event: 19, x: 149, y: 54, pointerId: 0 }));
  assert.deepEqual(plan.args, expected); assert.equal(plan.executed, false); assert.equal(plan.execution_authorized, false);
});

test('argument construction uses captured own data values, not later property reads', () => {
  const backing = { event: 19, x: 149, y: 54, pointerId: 0 }; let gets = 0;
  const input = new Proxy(backing, { get() { gets++; throw new Error('Unexpected repeated request value read'); } });
  assert.deepEqual(planNormalTouchCall(awaitedContract, input).args, [0x30004000, 0, 19, 149, 54, 0]);
  assert.equal(gets, 0);
});
