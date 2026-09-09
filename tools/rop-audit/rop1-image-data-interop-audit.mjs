#!/usr/bin/env node
// Import is inert. Native mode is an explicit, fresh, pinned CPU-Canvas
// diagnostic of ONE exact product helper, not a game/APK/browser execution.
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdirSync, lstatSync, realpathSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createSoftwareCanvas, canvasRuntimeEvidence } from './rop1-cpu-render-harness.mjs';
import { createNormalRealm } from './rop1-normal-realm.mjs';
import { durableJson } from './rop1-parity-suite.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '../..');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const inside = (base, path) => { const r = relative(base, path); return r !== '' && !isAbsolute(r) && r !== '..' && !r.startsWith('..' + sep); };
const PROFILES = Object.freeze({ NATIVE: 'NATIVE_PINNED_CANVAS_EXACT_PRODUCT_MODULE', SYNTHETIC: 'SYNTHETIC_TOOL_QUALIFICATION' });
const PHASES = ['native-input', 'colorkey-inplace', 'native-roundtrip', 'shared-subarray', 'dirty-rectangle'];
const SEED = [255, 0, 255, 255, 0, 0, 0, 255], KEYED = [255, 0, 255, 0, 0, 0, 0, 255];
const READ_KEYED = [0, 0, 0, 0, 0, 0, 0, 255], SHARED = [255, 0, 255, 0, 12, 34, 56, 255];
const READ_SHARED = [0, 0, 0, 0, 12, 34, 56, 255], DIRTY_BASE = [10, 20, 30, 255, 40, 50, 60, 255];
const DIRTY_INPUT = [255, 0, 255, 255, 70, 80, 90, 255], DIRTY_KEYED = [255, 0, 255, 0, 70, 80, 90, 255];
const READ_DIRTY = [10, 20, 30, 255, 70, 80, 90, 255];
function arrayInfo(data) {
  return { constructor_name: data?.constructor?.name ?? null, tag: Object.prototype.toString.call(data),
    host_clamped_instance: data instanceof Uint8ClampedArray, prototype_is_host_clamped: Object.getPrototypeOf(data) === Uint8ClampedArray.prototype,
    bytes_per_element: data?.BYTES_PER_ELEMENT ?? null, length: data?.length ?? null, byte_offset: data?.byteOffset ?? null,
    byte_length: data?.byteLength ?? null, buffer_byte_length: data?.buffer?.byteLength ?? null,
    buffer_is_host_array_buffer: data?.buffer instanceof ArrayBuffer, bytes: Array.from(data) };
}
function imageInfo(image, ImageData, data = image.data) {
  return { constructor_name: image.constructor?.name ?? null, native_image_data_instance: image instanceof ImageData,
    native_image_data_prototype_identity: Object.getPrototypeOf(image) === ImageData.prototype,
    width: image.width, height: image.height, repeated_data_identity: image.data === data, array: arrayInfo(data) };
}
function collect({ createCanvas, ImageData, applyColorkey }, profile) {
  assert.equal(typeof createCanvas, 'function'); assert.equal(typeof ImageData, 'function'); assert.equal(typeof applyColorkey, 'function');
  assert.ok(Object.values(PROFILES).includes(profile)); const canvas = createCanvas(2, 1), ctx = canvas.getContext('2d');
  assert.deepEqual([canvas.width, canvas.height], [2, 1]); const observations = [], operations = []; let image, originalData;
  const operation = (name, args, imageArg = null) => operations.push({ index: operations.length, name, args,
    input_is_original_image: imageArg === null ? null : imageArg === image,
    input_data_is_original_data: imageArg === null ? null : imageArg.data === originalData });
  const get = () => { operation('getImageData', [0, 0, 2, 1]); return ctx.getImageData(0, 0, 2, 1); };
  const put = (frame, ...args) => { operation('putImageData', args, frame); ctx.putImageData(frame, ...args); };
  const phase = (name, body) => { const row = { index: observations.length, phase: name, error: null }; observations.push(row);
    try { body(row); } catch (error) { row.error = String(error?.stack ?? error); } };
  phase('native-input', row => {
    operation('createImageData', [2, 1]); const seed = ctx.createImageData(2, 1); seed.data.set(SEED); row.seed = imageInfo(seed, ImageData);
    put(seed, 0, 0); image = get(); originalData = image.data; row.input = imageInfo(image, ImageData, originalData);
  });
  phase('colorkey-inplace', row => {
    row.before = imageInfo(image, ImageData, originalData); const prototype = Object.getPrototypeOf(originalData);
    operation('applyPngColorkey', ['original-native-getImageData.data']); const returned = applyColorkey(originalData);
    row.return_is_input = returned === originalData; row.image_data_is_original_data = image.data === originalData;
    row.array_prototype_unchanged = Object.getPrototypeOf(originalData) === prototype; row.after = imageInfo(image, ImageData, originalData);
  });
  phase('native-roundtrip', row => { put(image, 0, 0); row.output = imageInfo(get(), ImageData); });
  phase('shared-subarray', row => {
    const subarray = originalData.subarray(4, 8); row.before = arrayInfo(subarray); row.same_buffer = subarray.buffer === originalData.buffer;
    row.same_constructor = subarray.constructor === originalData.constructor; row.same_prototype = Object.getPrototypeOf(subarray) === Object.getPrototypeOf(originalData);
    subarray.set([12, 34, 56, 255]); row.after = arrayInfo(subarray); row.parent = imageInfo(image, ImageData, originalData);
    put(image, 0, 0); row.output = imageInfo(get(), ImageData);
  });
  phase('dirty-rectangle', row => {
    operation('createImageData', [2, 1]); const base = ctx.createImageData(2, 1); base.data.set(DIRTY_BASE); put(base, 0, 0); row.baseline = imageInfo(get(), ImageData);
    const dirty = get(), dirtyData = dirty.data; dirtyData.set(DIRTY_INPUT); row.input = imageInfo(dirty, ImageData, dirtyData);
    const returned = applyColorkey(dirtyData); row.return_is_input = returned === dirtyData; row.image_data_is_original_data = dirty.data === dirtyData;
    row.keyed = imageInfo(dirty, ImageData, dirtyData); row.put = { x: 0, y: 0, dirty_x: 1, dirty_y: 0, dirty_width: 1, dirty_height: 1 };
    put(dirty, 0, 0, 1, 0, 1, 1); row.output = imageInfo(get(), ImageData);
  });
  return { schema: 'rop1-imagedata-interop-observations-v1', mode: profile, dimensions: [2, 1], observations, operations,
    normalization: 'NONE', array_replacement: false, prototype_mutation: false, pixels_masked: false,
    game_executions: 0, original_executions: 0, game_pixel_credit: 0, physical_display: 'NOT_PROVEN', full_pack_parity: 'NOT_PROVEN' };
}

/** Synthetic seam cannot claim native mode, even when a caller supplies an API. */
export function collectImageDataInteropFixture(options) { return collect(options, PROFILES.SYNTHETIC); }

function arrayCheck(array, expected) {
  assert.equal(array.constructor_name, 'Uint8ClampedArray'); assert.equal(array.tag, '[object Uint8ClampedArray]');
  assert.equal(array.host_clamped_instance, true); assert.equal(array.prototype_is_host_clamped, true); assert.equal(array.buffer_is_host_array_buffer, true);
  assert.equal(array.bytes_per_element, 1); assert.equal(array.length, expected.length); assert.equal(array.byte_length, expected.length);
  assert.ok(Number.isSafeInteger(array.byte_offset) && array.byte_offset >= 0);
  assert.ok(Number.isSafeInteger(array.buffer_byte_length) && array.buffer_byte_length >= array.byte_offset + array.byte_length); assert.deepEqual(array.bytes, expected);
}
function imageCheck(image, expected) {
  assert.deepEqual([image.width, image.height], [2, 1]); assert.equal(image.native_image_data_instance, true);
  assert.equal(image.native_image_data_prototype_identity, true); assert.equal(image.repeated_data_identity, true); arrayCheck(image.array, expected);
}
/** Byte/shape/identity arithmetic only, never opens Canvas or executes product. */
export function verifyImageDataInteropObservations(raw) {
  assert.equal(raw.schema, 'rop1-imagedata-interop-observations-v1'); assert.ok(Object.values(PROFILES).includes(raw.mode));
  assert.deepEqual(raw.dimensions, [2, 1]); assert.equal(raw.normalization, 'NONE');
  for (const field of ['array_replacement', 'prototype_mutation', 'pixels_masked']) assert.equal(raw[field], false);
  for (const field of ['game_executions', 'original_executions', 'game_pixel_credit']) assert.equal(raw[field], 0);
  assert.equal(raw.physical_display, 'NOT_PROVEN'); assert.equal(raw.full_pack_parity, 'NOT_PROVEN');
  assert.deepEqual(raw.observations.map(row => row.phase), PHASES); const [input, keyed, roundtrip, shared, dirty] = raw.observations;
  for (const [index, row] of raw.observations.entries()) { assert.equal(row.index, index); assert.equal(row.error, null, 'Interop phase failed'); }
  imageCheck(input.seed, SEED); imageCheck(input.input, SEED); imageCheck(keyed.before, SEED); imageCheck(keyed.after, KEYED);
  assert.equal(keyed.return_is_input, true); assert.equal(keyed.image_data_is_original_data, true); assert.equal(keyed.array_prototype_unchanged, true);
  imageCheck(roundtrip.output, READ_KEYED); arrayCheck(shared.before, [0, 0, 0, 255]); arrayCheck(shared.after, [12, 34, 56, 255]);
  for (const field of ['same_buffer', 'same_constructor', 'same_prototype']) assert.equal(shared[field], true);
  assert.equal(shared.before.byte_offset, keyed.after.array.byte_offset + 4); assert.equal(shared.after.byte_offset, shared.before.byte_offset);
  assert.equal(shared.before.buffer_byte_length, keyed.after.array.buffer_byte_length); assert.equal(shared.after.buffer_byte_length, shared.before.buffer_byte_length);
  imageCheck(shared.parent, SHARED); imageCheck(shared.output, READ_SHARED);
  imageCheck(dirty.baseline, DIRTY_BASE); imageCheck(dirty.input, DIRTY_INPUT); imageCheck(dirty.keyed, DIRTY_KEYED); imageCheck(dirty.output, READ_DIRTY);
  assert.equal(dirty.return_is_input, true); assert.equal(dirty.image_data_is_original_data, true);
  assert.deepEqual(dirty.put, { x: 0, y: 0, dirty_x: 1, dirty_y: 0, dirty_width: 1, dirty_height: 1 });
  assert.deepEqual(raw.operations.map(row => [row.name, row.args]), [
    ['createImageData', [2, 1]], ['putImageData', [0, 0]], ['getImageData', [0, 0, 2, 1]],
    ['applyPngColorkey', ['original-native-getImageData.data']], ['putImageData', [0, 0]], ['getImageData', [0, 0, 2, 1]],
    ['putImageData', [0, 0]], ['getImageData', [0, 0, 2, 1]], ['createImageData', [2, 1]], ['putImageData', [0, 0]],
    ['getImageData', [0, 0, 2, 1]], ['getImageData', [0, 0, 2, 1]], ['putImageData', [0, 0, 1, 0, 1, 1]], ['getImageData', [0, 0, 2, 1]],
  ]);
  for (const [index, op] of raw.operations.entries()) assert.equal(op.index, index);
  for (const index of [4, 6]) { assert.equal(raw.operations[index].input_is_original_image, true); assert.equal(raw.operations[index].input_data_is_original_data, true); }
  return { status: 'SAVED_IMAGE_DATA_INTEROP_OBSERVATIONS_VERIFIED', mode: raw.mode, phases_verified: 5, dimensions: [2, 1],
    same_input_array_returned: true, native_image_data_preserved: true, subarray_shared_mutation_verified: true, dirty_rectangle_verified: true,
    transparent_roundtrip: 'OBSERVED_ZERO_RGB_FOR_ALPHA_ZERO_NO_REWRITING_OR_MASK', game_executions: 0, original_executions: 0,
    game_pixel_credit: 0, accepted_scoped_result: false, physical_display: 'NOT_PROVEN', full_pack_parity: 'NOT_PROVEN',
    observation_binding: 'STORED_IDENTITIES_AND_EXACT_BYTES_NOT_A_FRESH_NATIVE_RUN' };
}

export function parseImageDataInteropOptions(args, root = ROOT) {
  assert.ok(Array.isArray(args) && args.length === 2 && args[0] === '--output' && typeof args[1] === 'string' && args[1].length);
  const output = resolve(args[1]), base = resolve(root, 'scratch/rop1-audit-results');
  assert.ok(inside(base, output) && inside(base, dirname(output)), 'Fresh nested owned interop output');
  assert.ok(!existsSync(output) && !existsSync(output + '.d'), 'No overwrite or automatic retry');
  let parent = dirname(output); while (!existsSync(parent)) parent = dirname(parent);
  assert.ok(!lstatSync(parent).isSymbolicLink() && (resolve(parent) === resolve(root) || inside(resolve(root), parent)), 'Owned output ancestor');
  assert.equal(realpathSync(parent), parent, 'No output reparse/alias target'); return { output };
}
const fingerprint = () => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', ROOT, '--pack', '1'],
  { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 64 * 1024 * 1024 }));

/** Close/restoration are required positives, not inferred from absent errors. */
export function sealImageDataInteropResult(result) {
  try {
    assert.equal(result.cleanup.realm_closed, true, 'Interop cleanup realm must close'); assert.equal(result.cleanup.pending_wall_timers, 0, 'Interop cleanup pending timers must be zero');
    assert.equal(result.cleanup.global_descriptors_restored, true, 'Interop cleanup globals must be restored'); assert.deepEqual(result.cleanup.errors, []);
    assert.deepEqual(result.cleanup.steps, ['retain-realm-metadata', 'close-product-realm', 'restore-software-canvas-globals', 'prove-global-descriptors-restored'].map(phase => ({ phase, ok: true })), 'Interop cleanup ordered positive steps');
    for (const pin of [result.observations_artifact, ...result.raw_artifacts]) {
      assert.ok(pin && typeof pin.path === 'string'); const bytes = readFileSync(pin.path); assert.equal(bytes.length, pin.bytes); assert.equal(sha(bytes), pin.sha256);
    }
    assert.equal(result.raw_artifacts.length, 5, 'All five durable raw phase artifacts required');
  } catch (error) { result.failures.push({ phase: 'interop-cleanup-and-artifact-afterproof', error: String(error?.stack ?? error) }); }
  if (result.failures.length || !result.source_sealed) { result.status = 'INCOMPLETE'; result.diagnostic_observed = false; }
  return result;
}

/** Root may execute once after source/test freeze; this function never retries. */
export async function runImageDataInteropAudit(options) {
  assert.ok(options && Object.getPrototypeOf(options) === Object.prototype); assert.deepEqual(Reflect.ownKeys(options), ['output']);
  const { output } = parseImageDataInteropOptions(['--output', options.output]), directory = output + '.d';
  mkdirSync(dirname(output), { recursive: true }); mkdirSync(directory);
  const result = { schema_version: 1, pack: 1, audit_kind: 'software-canvas-imagedata-product-interop-diagnostic', status: 'INCOMPLETE',
    diagnostic_observed: false, game_pixel_credit: 0, accepted_scoped_result: false, full_pack_parity: 'NOT_PROVEN',
    source_before: null, source_after: null, source_sealed: false, canvas_runtime_before: null, canvas_runtime_after: null,
    product_source: null, realm_modules: [], realm_ledger: [], realm_clock: null, observations_artifact: null, raw_artifacts: [], failures: [], cleanup: null,
    not_checked: ['Game/app boot, original APK/native game, browser and physical display', 'Whole ROP1 paths, minigames, sound/OS/storage parity'] };
  let raster, realm, raw; const globals = ['document', 'Image', 'createImageBitmap', 'fetch'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  try {
    result.source_before = fingerprint(); result.canvas_runtime_before = canvasRuntimeEvidence();
    const productPath = resolve(ROOT, 'src/resources/assets.js'), bytes = readFileSync(productPath); assert.equal(Buffer.from(bytes.toString('utf8')).equals(bytes), true);
    result.product_source = { path: productPath, bytes: bytes.length, sha256: sha(bytes), source: bytes.toString('utf8') };
    raster = createSoftwareCanvas(ROOT);
    realm = createNormalRealm({ root: ROOT, bridge: false, platform: {}, readSource: path => { assert.equal(resolve(path), productPath); const current = readFileSync(path); assert.ok(current.equals(bytes)); return current; } });
    await realm.evaluateEntry(productPath); const applyColorkey = realm.exported(productPath, 'applyPngColorkey'); assert.equal(typeof applyColorkey, 'function');
    raw = collect({ createCanvas: raster.createCanvas, ImageData: raster.api.ImageData, applyColorkey }, PROFILES.NATIVE);
    for (const row of raw.observations) result.raw_artifacts.push(durableJson(resolve(directory, String(row.index + 1).padStart(2, '0') + '-' + row.phase + '.json'), row));
    result.observations_artifact = durableJson(resolve(directory, 'observations.json'), raw);
    result.independent_observations = verifyImageDataInteropObservations(raw);
    assert.deepEqual(raster.requests, [], 'No media/game resources requested by interop diagnostic'); result.status = 'IMAGE_DATA_INTEROP_DIAGNOSTIC_RECORDED'; result.diagnostic_observed = true;
  } catch (error) { result.failures.push({ phase: 'image-data-interop', error: String(error?.stack ?? error) }); }
  finally {
    const errors = [], steps = [], attempt = (phase, fn) => { try { const value = fn(); steps.push({ phase, ok: true }); return value; }
      catch (error) { steps.push({ phase, ok: false }); errors.push({ phase, error: String(error?.stack ?? error) }); return null; } };
    attempt('retain-realm-metadata', () => { if (realm) { result.realm_modules = realm.inventory(); result.realm_ledger = realm.ledger(); result.realm_clock = realm.summary(); } });
    const closed = attempt('close-product-realm', () => realm?.close()); attempt('restore-software-canvas-globals', () => raster?.restore());
    const descriptorsRestored = attempt('prove-global-descriptors-restored', () => { for (const [key, old] of globals) assert.deepEqual(Object.getOwnPropertyDescriptor(globalThis, key), old); return true; });
    result.cleanup = { steps, errors, realm_closed: closed?.closed ?? false, pending_wall_timers: closed?.timers ?? null,
      global_descriptors_restored: descriptorsRestored === true, source_product_not_rewritten: true, prototype_mutation: false };
    if (errors.length) result.failures.push(...errors);
  }
  try { result.canvas_runtime_after = canvasRuntimeEvidence(); assert.deepEqual(result.canvas_runtime_before, result.canvas_runtime_after); }
  catch (error) { result.failures.push({ phase: 'canvas-runtime-afterproof', error: String(error?.stack ?? error) }); }
  try { result.source_after = fingerprint(); assert.deepEqual(result.source_before, result.source_after); result.source_sealed = true; }
  catch (error) { result.failures.push({ phase: 'source-afterproof', error: String(error?.stack ?? error) }); }
  sealImageDataInteropResult(result);
  durableJson(output, result); return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await runImageDataInteropAudit(parseImageDataInteropOptions(process.argv.slice(2)));
  console.log(JSON.stringify({ status: result.status, diagnostic_observed: result.diagnostic_observed, failures: result.failures,
    game_pixel_credit: 0, product_source_sha256: result.product_source?.sha256 ?? null })); process.exitCode = result.diagnostic_observed ? 0 : 2;
}
