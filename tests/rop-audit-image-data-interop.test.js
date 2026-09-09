// Synthetic byte-backed context only. Never load @napi, run a VM/game/APK,
// browser or fingerprint; exact product colorkey is a pure host-array helper.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { parse } from 'acorn';
import { applyPngColorkey } from '../src/resources/assets.js';
import { collectImageDataInteropFixture, verifyImageDataInteropObservations, parseImageDataInteropOptions,
  runImageDataInteropAudit, sealImageDataInteropResult } from '../tools/rop-audit/rop1-image-data-interop-audit.mjs';

function syntheticApi({ byteOffset = 0, wrongArray = false, copiedGetter = false, ignoreDirty = false, copySubarray = false, wrongAlpha = false } = {}) {
  class FixtureImageData {
    constructor(width, height, getterArray = false) {
      this.width = width; this.height = height;
      const Type = wrongArray && getterArray ? Uint8Array : Uint8ClampedArray;
      const bytes = new Type(new ArrayBuffer(byteOffset + width * height * 4 + 3), byteOffset, width * height * 4);
      if (copiedGetter) Object.defineProperty(this, 'data', { get: () => new Type(bytes) }); else this.data = bytes;
      if (copySubarray) bytes.subarray = function (a, b) { return new Type(Type.prototype.subarray.call(this, a, b)); };
    }
  }
  return { ImageData: FixtureImageData, createCanvas(width, height) {
    const store = new Uint8ClampedArray(width * height * 4);
    const context = {
      createImageData(w, h) { return new FixtureImageData(w, h); },
      getImageData(x, y, w, h) {
        assert.deepEqual([x, y, w, h], [0, 0, width, height]); const result = new FixtureImageData(w, h, true); result.data.set(store); return result;
      },
      putImageData(image, x, y, dirtyX = 0, dirtyY = 0, dirtyWidth = image.width, dirtyHeight = image.height) {
        if (ignoreDirty) { dirtyX = 0; dirtyY = 0; dirtyWidth = image.width; dirtyHeight = image.height; }
        for (let py = dirtyY; py < dirtyY + dirtyHeight; py++) for (let px = dirtyX; px < dirtyX + dirtyWidth; px++) {
          const src = (py * image.width + px) * 4, dst = ((y + py) * width + x + px) * 4;
          // Byte-backed synthetic storage models transparent Canvas roundtrip.
          // No such rewrite exists in the native runner or product helper.
          for (let c = 0; c < 4; c++) store[dst + c] = c < 3 && image.data[src + 3] === 0 ? 0 : image.data[src + c];
          if (wrongAlpha) store[dst + 3] = 255;
        }
      },
    };
    return { width, height, getContext(type) { assert.equal(type, '2d'); return context; } };
  }, applyColorkey: applyPngColorkey };
}
const collected = options => collectImageDataInteropFixture(syntheticApi(options));
const clone = value => structuredClone(value);

test('faithful synthetic two-pixel/native-image-data/shared-view/dirty-rectangle controls verify without native credit', () => {
  const raw = collected(), out = verifyImageDataInteropObservations(raw);
  assert.equal(raw.mode, 'SYNTHETIC_TOOL_QUALIFICATION'); assert.equal(out.mode, raw.mode); assert.equal(out.phases_verified, 5);
  assert.equal(out.game_pixel_credit, 0); assert.equal(out.accepted_scoped_result, false); assert.equal(out.original_executions, 0);
  assert.equal(out.physical_display, 'NOT_PROVEN'); assert.equal(out.full_pack_parity, 'NOT_PROVEN');
  assert.deepEqual(raw.observations[1].after.array.bytes, [255, 0, 255, 0, 0, 0, 0, 255]);
  assert.deepEqual(raw.observations[2].output.array.bytes, [0, 0, 0, 0, 0, 0, 0, 255]);
  assert.deepEqual(raw.observations[4].output.array.bytes, [10, 20, 30, 255, 70, 80, 90, 255]);
});
test('nonzero original byte offset is preserved through native-data/subarray metadata', () => {
  const raw = collected({ byteOffset: 7 }); assert.equal(raw.observations[1].after.array.byte_offset, 7);
  assert.equal(raw.observations[3].before.byte_offset, 11); assert.equal(raw.observations[3].same_buffer, true); verifyImageDataInteropObservations(raw);
});
for (const [name, options] of [
  ['plain Uint8Array brand', { wrongArray: true }], ['copying ImageData.data getter', { copiedGetter: true }],
  ['copied subarray instead of shared view', { copySubarray: true }], ['dirty rectangle ignored', { ignoreDirty: true }], ['alpha mask in context', { wrongAlpha: true }],
]) test('synthetic incompatible platform rejects ' + name + ' while retaining all five attempted observations', () => {
  const raw = collected(options); assert.equal(raw.observations.length, 5); assert.throws(() => verifyImageDataInteropObservations(raw));
});
test('product type failure is preserved verbatim instead of normalizing input', () => {
  const raw = collected({ wrongArray: true }); assert.match(raw.observations[1].error, /TypeError: colorkey expects RGBA bytes/);
  assert.equal(raw.observations[0].input.array.constructor_name, 'Uint8Array'); assert.equal(raw.normalization, 'NONE'); assert.equal(raw.array_replacement, false);
});
test('returned copy cannot impersonate in-place array identity', () => {
  const api = syntheticApi(); api.applyColorkey = bytes => new Uint8ClampedArray(applyPngColorkey(bytes));
  const raw = collectImageDataInteropFixture(api); assert.equal(raw.observations[1].return_is_input, false); assert.throws(() => verifyImageDataInteropObservations(raw));
});
test('RGB mutation by a replacement helper is exposed, not masked', () => {
  const api = syntheticApi(); api.applyColorkey = bytes => { applyPngColorkey(bytes); bytes[0] = 0; return bytes; };
  const raw = collectImageDataInteropFixture(api); assert.equal(raw.observations[1].after.array.bytes[0], 0); assert.throws(() => verifyImageDataInteropObservations(raw));
});
test('synthetic caller cannot opt into native mode through extra flags', () => {
  const raw = collectImageDataInteropFixture({ ...syntheticApi(), mode: 'NATIVE_PINNED_CANVAS_EXACT_PRODUCT_MODULE' });
  assert.equal(raw.mode, 'SYNTHETIC_TOOL_QUALIFICATION');
});

for (const [name, mutate] of [
  ['missing phase', r => r.observations.pop()], ['reordered phases', r => r.observations.reverse()],
  ['error hidden as success', r => { r.observations[2].error = 'stored failed operation'; }],
  ['host type claim', r => { r.observations[0].input.array.host_clamped_instance = false; }],
  ['prototype identity', r => { r.observations[0].input.array.prototype_is_host_clamped = false; }],
  ['native ImageData identity', r => { r.observations[0].input.native_image_data_instance = false; }],
  ['different input array return', r => { r.observations[1].return_is_input = false; }],
  ['different ImageData.data object', r => { r.observations[1].image_data_is_original_data = false; }],
  ['prototype changed after helper', r => { r.observations[1].array_prototype_unchanged = false; }],
  ['wrong subarray byte offset', r => { r.observations[3].before.byte_offset++; }],
  ['copied subarray buffer', r => { r.observations[3].same_buffer = false; }],
  ['wrong parent mutation', r => { r.observations[3].parent.array.bytes[4]++; }],
  ['dirty rectangle alpha/RGB', r => { r.observations[4].output.array.bytes[0]++; }],
  ['dirty rectangle dimensions', r => { r.observations[4].put.dirty_width = 2; }],
  ['native put receives cloned frame', r => { r.operations[4].input_is_original_image = false; }],
  ['native put receives cloned bytes', r => { r.operations[4].input_data_is_original_data = false; }],
  ['missing primitive call', r => r.operations.splice(4, 1)],
  ['altered primitive call', r => { r.operations[12].args = [0, 0]; }],
  ['normalization enabled', r => { r.normalization = 'COPY'; }],
  ['pixel mask enabled', r => { r.pixels_masked = true; }],
  ['physical/full scope promotion', r => { r.full_pack_parity = 'PROVEN'; }],
  ['game credit promotion', r => { r.game_pixel_credit = 1; }],
]) test('saved arithmetic rejects ' + name, () => { const raw = clone(collected()); mutate(raw); assert.throws(() => verifyImageDataInteropObservations(raw)); });

function tempRoot(t) { const root = mkdtempSync(resolve(tmpdir(), 'rop-imagedata-options-test-'));
  t.after(() => { assert.ok(root.startsWith(resolve(tmpdir(), 'rop-imagedata-options-test-'))); rmSync(root, { recursive: true, force: true }); }); return root; }
test('CLI only accepts two literal args and fresh nested scratch output', t => {
  const root = tempRoot(t), output = resolve(root, 'scratch/rop1-audit-results/one/result.json');
  assert.deepEqual(parseImageDataInteropOptions(['--output', output], root), { output });
  for (const args of [[], ['--output'], ['--output', output, '--fixtures'], ['--output', output, '--retry'], ['--root', root], ['--output', resolve(root, 'outside.json')],
    ['--output', resolve(root, 'scratch/rop1-audit-results/result.json')], ['--output', '']]) assert.throws(() => parseImageDataInteropOptions(args, root));
});
test('CLI rejects existing result or artifact directory without touching either', t => {
  const root = tempRoot(t), parent = resolve(root, 'scratch/rop1-audit-results/one'); mkdirSync(parent, { recursive: true });
  const output = resolve(parent, 'result.json'); writeFileSync(output, 'preserve'); assert.throws(() => parseImageDataInteropOptions(['--output', output], root));
  assert.equal(readFileSync(output, 'utf8'), 'preserve'); const next = resolve(parent, 'next.json'); mkdirSync(next + '.d'); assert.throws(() => parseImageDataInteropOptions(['--output', next], root));
});
test('native run rejects expanded options before fingerprint, modules or raster load', async () => {
  await assert.rejects(runImageDataInteropAudit({ output: 'unused', fixture: true })); await assert.rejects(runImageDataInteropAudit(Object.create({ output: 'unused' })));
});
test('worker import has no direct product module or actual Canvas evaluation at top level', () => {
  const path = resolve(dirname(fileURLToPath(import.meta.url)), '../tools/rop-audit/rop1-image-data-interop-audit.mjs'), source = readFileSync(path, 'utf8');
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  assert.ok(ast.body.filter(row => row.type === 'ImportDeclaration').every(row => !row.source.value.startsWith('../../src/')));
  assert.ok(source.includes('bridge: false')); assert.ok(source.includes("realm.evaluateEntry(productPath)"));
  assert.ok(!source.includes('GameSession')); assert.ok(!source.includes('new Uint8ClampedArray')); assert.ok(!source.includes('Object.setPrototypeOf'));
});
function afterproofFixture(t) {
  const directory = tempRoot(t), raw = collected(), save = (name, value) => {
    const path = resolve(directory, name), bytes = Buffer.from(JSON.stringify(value)); writeFileSync(path, bytes);
    return { path, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  };
  return { status: 'IMAGE_DATA_INTEROP_DIAGNOSTIC_RECORDED', diagnostic_observed: true, source_sealed: true,
    failures: [], raw_artifacts: raw.observations.map(row => save(row.phase + '.json', row)), observations_artifact: save('observations.json', raw),
    cleanup: { realm_closed: true, pending_wall_timers: 0, global_descriptors_restored: true, errors: [],
      steps: ['retain-realm-metadata', 'close-product-realm', 'restore-software-canvas-globals', 'prove-global-descriptors-restored'].map(phase => ({ phase, ok: true })) } };
}
test('synthetic afterproof baseline has all five raw files and observations and passes seal without native execution', t => {
  const result = afterproofFixture(t); sealImageDataInteropResult(result); assert.deepEqual(result.failures, []);
  assert.equal(result.status, 'IMAGE_DATA_INTEROP_DIAGNOSTIC_RECORDED'); assert.equal(result.diagnostic_observed, true);
  assert.equal(JSON.parse(readFileSync(result.observations_artifact.path)).mode, 'SYNTHETIC_TOOL_QUALIFICATION');
});
for (const [name, changed, message] of [
  ['unclosed realm', { realm_closed: false }, /Interop cleanup realm must close/],
  ['pending wall timer', { pending_wall_timers: 1 }, /Interop cleanup pending timers must be zero/],
  ['unrestored globals', { global_descriptors_restored: false }, /Interop cleanup globals must be restored/],
  ['missing cleanup step', { steps: [] }, /Interop cleanup ordered positive steps/],
]) test('cleanup afterproof downgrades ' + name + ' from otherwise complete sealed artifact fixture', t => {
  const baseline = afterproofFixture(t); sealImageDataInteropResult(baseline); assert.deepEqual(baseline.failures, []);
  const result = clone(baseline); Object.assign(result.cleanup, changed); sealImageDataInteropResult(result);
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.diagnostic_observed, false);
  assert.equal(result.failures.length, 1); assert.equal(result.failures[0].phase, 'interop-cleanup-and-artifact-afterproof');
  assert.match(result.failures[0].error, message);
});
test('artifact afterproof detects changed raw bytes from a baseline known to pass', t => {
  const baseline = afterproofFixture(t); sealImageDataInteropResult(baseline); assert.deepEqual(baseline.failures, []);
  const result = clone(baseline); writeFileSync(result.raw_artifacts[2].path, 'changed'); sealImageDataInteropResult(result);
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.diagnostic_observed, false); assert.equal(result.failures.length, 1);
});
