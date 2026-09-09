// Finite synthetic saved-file controls only. No producer recipe/worker, Canvas,
// product, game, runtime probe, fingerprint or native CPU execution is imported.
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { mkdtempSync, realpathSync, writeFileSync, rmSync } from 'node:fs';
import { join, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { digest, createEvidenceBudget, verifySavedPictures, verifyLockFrameEvidence } from '../tools/rop-audit/rop1-parity-evidence.mjs';

const APK = 'f59c1a42021bb78f36ab18706e0c29796f748ec5b1a0f70cfc348fc4e63a846a';
const GUEST = 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930';
const WIDTH = 240, HEIGHT = 400, PIXELS = WIDTH * HEIGHT;
const FRAMEBUFFER = Buffer.alloc(PIXELS * 2), FRAME_HASH = digest(FRAMEBUFFER);
const FRAME_WIRE = deflateSync(FRAMEBUFFER).toString('base64');
// Independent, explicit test inputs rather than imported producer constants.
const PLANS = [
  { name: '4-touch-up-50', id: 4, index: 0, channel: 'touch', direction: 'up', period: 50, frames: 125 },
  { name: '4-touch-down-55', id: 4, index: 0, channel: 'touch', direction: 'down', period: 55, frames: 28 },
  { name: '4-key-up-55', id: 4, index: 0, channel: 'key', direction: 'up', period: 55, frames: 28 },
  { name: '5-touch-up-50', id: 5, index: 1, channel: 'touch', direction: 'up', period: 50, frames: 125 },
  { name: '5-touch-down-55', id: 5, index: 1, channel: 'touch', direction: 'down', period: 55, frames: 28 },
  { name: '5-key-up-55', id: 5, index: 1, channel: 'key', direction: 'up', period: 55, frames: 28 },
  { name: '6-touch-up-50', id: 6, index: 2, channel: 'touch', direction: 'up', period: 50, frames: 125 },
  { name: '6-touch-down-55', id: 6, index: 2, channel: 'touch', direction: 'down', period: 55, frames: 28 },
  { name: '6-key-up-55', id: 6, index: 2, channel: 'key', direction: 'up', period: 55, frames: 28 },
];
const BOOT = ['AndroidInit_initGlobal', 'DM_Initialize', 'HF_Initialize', 'MainFrame_Initialize',
  'loadCommon', 'loadGameEtc', 'Cursor_loadCursor', 'initSwitch'];
const RUNTIME = { files: { 'synthetic-only-runtime.py': 'd'.repeat(64) } };

function crc(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) {
    value ^= byte;
    for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  }
  return (value ^ 0xffffffff) >>> 0;
}
function chunk(kind, bytes) {
  const result = Buffer.alloc(bytes.length + 12);
  result.writeUInt32BE(bytes.length); result.write(kind, 4); bytes.copy(result, 8);
  result.writeUInt32BE(crc(result.subarray(4, result.length - 4)), result.length - 4);
  return result;
}
function solidImage(red) {
  const rgba = Buffer.alloc(PIXELS * 4), scanlines = Buffer.alloc(HEIGHT * (WIDTH * 4 + 1));
  for (let pixel = 0; pixel < PIXELS; pixel++) { rgba[pixel * 4] = red; rgba[pixel * 4 + 3] = 255; }
  for (let y = 0; y < HEIGHT; y++) rgba.copy(scanlines, y * (WIDTH * 4 + 1) + 1, y * WIDTH * 4, (y + 1) * WIDTH * 4);
  const header = Buffer.alloc(13); header.writeUInt32BE(WIDTH); header.writeUInt32BE(HEIGHT, 4); header[8] = 8; header[9] = 6;
  const png = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(scanlines)), chunk('IEND', Buffer.alloc(0))]);
  return { png, rgba_hash: digest(rgba), png_hash: digest(png) };
}
const IMAGES = [solidImage(0), solidImage(1), solidImage(2)];

function syntheticNative(plan) {
  const observations = [], calls = [], labels = [];
  let clock = 100000;
  const call = (name, args = []) => {
    observations.push({ call: name, r0: 0 });
    calls.push({ name, args, at_ms: clock, instruction_limit: 0, timeout_ms: 30000,
      elapsed_ms: 0, pc: 0x200ff000, lr: 0x200ff000, args_at_return: [0, 0, 0, 0], stack_tail: Array(16).fill(0) });
  };
  const setClock = value => { clock = value; observations.push({ clock_ms: value }); };
  const heapBytes = Buffer.from([plan.index, 2, 4, 6, 0, 0, 0, 0]);
  const heap = () => observations.push({ read_heap: { symbol: '_iIDMiniLock', allocation_size: 8, size: 8 },
    pointer: 0x30000100, allocation_size: 8, hex: heapBytes.toString('hex') });
  const paint = label => {
    call('MainFrame_Process'); heap(); call('MainFrame_Render'); heap(); labels.push(label);
    observations.push({ frame: label, width: WIDTH, height: HEIGHT, format: 'RGB565LE', sha256: FRAME_HASH, deflate_base64: FRAME_WIRE });
  };
  const tick = label => { setClock(clock + plan.period); paint(label); };
  for (const name of BOOT) call(name);
  setClock(100000); call('onMsgLoadMap', [plan.id === 4 ? 22 : 25]);
  call('MiniGame_LoadMiniGame', [plan.id]); call('MiniGame_LoadRes'); call('MiniGame_SetElementFunc');
  call('MiniGame_KeyReleased', [53]); paint('intro');
  call('MainFrame_KeyPressed', [53]); tick('confirm'); call('MainFrame_KeyReleased', [53]);
  for (let selected = 0; selected < plan.index; selected++) {
    call('MainFrame_KeyPressed', [54]); tick(`select-${selected}`); call('MainFrame_KeyReleased', [54]);
  }
  const key = plan.direction === 'up' ? 50 : 56;
  const point = [106 + 15 * plan.index, plan.direction === 'up' ? 172 : 208, 0];
  if (plan.channel === 'touch') call('onHandleEvent', [19, ...point]); else call('MainFrame_KeyPressed', [key]);
  for (let held = 1; held <= plan.frames; held++) tick(`hold-${held}`);
  if (plan.channel === 'touch') call('onHandleEvent', [20, ...point]); else call('MainFrame_KeyReleased', [key]);
  for (let released = 1; released <= 5; released++) tick(`released-${released}`);
  return { labels, native: { status: 'CALLS_RETURNED', error: null, apk_sha256: APK, guest_sha256: GUEST,
    runtime_before: structuredClone(RUNTIME), runtime_after: structuredClone(RUNTIME), observations, calls, framebuffer_sha256: FRAME_HASH } };
}
function summary(frames, red) {
  return { frames, state_equal: frames, pixel_equal: frames, different_pixels: 0,
    exported_rgba_control_equal: red === 0 ? frames : 0, exported_rgba_max_channel_delta: red };
}
function refreshCoverage(result, nativeBytes) {
  let pngBytes = 0;
  for (const c of result.cases) {
    const indices = c.rows.map(row => row.index), bytes = c.screenshots.reduce((n, s) => n + s.original_bytes + s.web_bytes, 0);
    c.capture_policy = 'all-scheduled-raw-lock-frames';
    c.capture_coverage = { expected_frames: c.rows.length, observed_frames: c.rows.length, expected_indices: indices,
      exported_indices: c.screenshots.map(s => s.index), screenshot_pairs: c.screenshots.length,
      png_files: c.screenshots.length * 2, png_bytes: bytes, complete: true, all_raw_frames_exported: true };
    pngBytes += bytes;
  }
  const evidence_budget = { raw_limit_bytes: 536870912, decoded_limit_bytes: 805306368, files_limit: 8192, pairs_limit: 2048,
    png_file_limit_bytes: 8388608, native_file_limit_bytes: 134217728,
    native_json_bytes: nativeBytes, png_bytes: pngBytes, raw_bytes: nativeBytes + pngBytes,
    decoded_png_bytes: 472320000, decoded_native_rgb565_bytes: 118080000, files: 1239, pairs: 615, within_limits: true,
    scope: 'Actual stored native JSON and PNG bytes only; result/terminal/input files are checked separately by the suite. Compression ratio and saved-verification wall time are not guaranteed. Native RGB565 allocation is separate from cached PNG RGBA decoding.' };
  const indices = result.cases.flatMap(c => c.rows.map(row => row.index));
  result.capture_coverage = { expected_frames: 615, observed_frames: 615, expected_indices: indices,
    exported_indices: result.cases.flatMap(c => c.screenshots.map(s => s.index)), screenshot_pairs: 615,
    png_files: 1230, png_bytes: pngBytes, complete: true, all_raw_frames_exported: true, evidence_budget };
}
function fixture(t, red = 1) {
  const prefix = 'rop1-lock-saved-control-', directory = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  t.after(() => {
    const parent = realpathSync(tmpdir());
    assert.ok(directory.startsWith(parent + sep) && directory.slice(parent.length + 1).startsWith(prefix));
    rmSync(directory, { recursive: true });
  });
  const native_jobs = [], cases = [];
  let index = 0, nativeBytes = 0;
  for (const [case_index, plan] of PLANS.entries()) {
    const fake = syntheticNative(plan), path = join(directory, plan.name + '.json');
    const bytes = Buffer.from(JSON.stringify(fake.native)); writeFileSync(path, bytes, { flag: 'wx' });
    nativeBytes += bytes.length;
    native_jobs.push({ plan: structuredClone(plan), path, sha256: digest(bytes) });
    const rows = [], screenshots = [];
    for (const [frame_index, label] of fake.labels.entries()) {
      const original = join(directory, `p${index}-native.png`), web = join(directory, `p${index}-web.png`);
      writeFileSync(original, IMAGES[0].png, { flag: 'wx' }); writeFileSync(web, IMAGES[red].png, { flag: 'wx' });
      screenshots.push({ case_index, frame_index, index, case_name: plan.name, id: plan.id, label,
        original, original_sha256: IMAGES[0].png_hash, original_bytes: IMAGES[0].png.length,
        web, web_sha256: IMAGES[red].png_hash, web_bytes: IMAGES[red].png.length });
      const state = { selectedDigit: plan.index, digits: [2, 4, 6], counter: 0, direction: 0 };
      rows.push({ index, label, native_before_render: structuredClone(state), native_after_render: structuredClone(state),
        web: { selectedDigit: plan.index, digits: [2, 4, 6] }, state_equal: true, native_repeat_in_render: false,
        different_pixels: 0, non_opaque_pixels: 0, max_component_delta: 0, bounds: null,
        bands: { top: 0, picture: 0, version: 0, prompt: 0, bottom: 0 }, first: [], native_sha256: FRAME_HASH,
        rgba_sha256: IMAGES[red].rgba_hash,
        exported_rgba_control: { different_pixels: red === 0 ? 0 : PIXELS, max_channel_delta: red } });
      index++;
    }
    cases.push({ plan: structuredClone(plan), rows, screenshots, all_raw_frames_exported: true, summary: summary(rows.length, red) });
  }
  assert.equal(index, 615);
  const result = { schema_version: 1, pack: 1, audit_kind: 'actual-arm-lock-touch-key-hold-process-render',
    status: 'CHECKED_DOMAINS_MATCH', full_pack_parity: 'NOT_PROVEN', source_sealed: true, native_unchanged: true,
    reused_native_audit: null, web_view_control: null, failures: [], all_shots: true, all_raw_frames_exported: true,
    capture_policy: 'all-scheduled-raw-lock-frames', plans: structuredClone(PLANS), native_jobs, cases,
    summary: { plans: 9, completed: 9, ...summary(index, red) } };
  refreshCoverage(result, nativeBytes);
  return { result, directory };
}
function picturesFor(f, budget = createEvidenceBudget()) {
  return { budget, pictures: verifySavedPictures(f.result, f.directory, budget) };
}
function checked(f, budget = createEvidenceBudget()) {
  const pictures = verifySavedPictures(f.result, f.directory, budget);
  return { budget, pictures, value: verifyLockFrameEvidence(f.result, f.directory, pictures, budget) };
}

test('saved lock integration independently checks all 615 frames without hiding lower RGBA buckets', { timeout: 60000 }, t => {
  const f = fixture(t), budget = createEvidenceBudget(), limits = structuredClone(budget.limits);
  const r = checked(f, budget);
  const paths = f.result.cases.flatMap(c => c.screenshots.flatMap(s => [s.original, s.web]));
  assert.equal(new Set(paths).size, 1230); assert.equal(r.pictures.verified_png_pairs, 615);
  assert.equal(r.value.frames, 615); assert.equal(r.value.all_frames_independently_verified, true);
  assert.equal(r.value.rgb565_equal_frames, 615); assert.equal(r.value.rgb565_different_frame_pixels, 0);
  assert.equal(r.value.rgba_equal_frames, 0); assert.equal(r.value.rgba_different_frame_pixels, 59040000);
  assert.equal(r.value.alpha_different_frame_pixels, 0); assert.equal(r.value.observed_state_equal, 615);
  assert.deepEqual(r.value.input_counts, { commands: 3861, calls: 1401, clock_commands: 615, heap_reads: 1230, frames: 615, simulated_ms: 31350 });
  assert.equal(r.value.full_pack_parity, 'NOT_PROVEN'); assert.equal(r.value.physical_android_rgba, 'NOT_PROVEN');
  assert.equal(r.value.runtime_inventory_admission, 'CALLER_MUST_BIND_COMPLETE_ADMITTED_INVENTORY');
  assert.deepEqual(budget.limits, limits); assert.equal(budget.pairs, 615); assert.equal(budget.files.size, 1239);
  assert.equal(budget.decoded.size, 2); assert.equal(budget.decoded_bytes, 768000); assert.ok(budget.decode_cache_hits >= 2458);
});

test('native PNG tampering is rejected even after valid SHA replacement inside the same RGB565 bucket', { timeout: 60000 }, t => {
  const f = fixture(t), shot = f.result.cases[0].screenshots[0];
  writeFileSync(shot.original, IMAGES[2].png); shot.original_sha256 = IMAGES[2].png_hash; shot.original_bytes = IMAGES[2].png.length;
  refreshCoverage(f.result, f.result.capture_coverage.evidence_budget.native_json_bytes);
  const r = picturesFor(f);
  assert.equal(r.pictures.shots[0].rgb565_different_pixels, 0);
  assert.throws(() => verifyLockFrameEvidence(f.result, f.directory, r.pictures, r.budget), /Lock native PNG expansion/);
});

test('saved lock state, metrics, case/total counters and status cannot be forged', { timeout: 60000 }, t => {
  const f = fixture(t), { pictures } = picturesFor(f);
  for (const mutate of [
    r => { r.cases[0].rows[0].web.digits[0] = 9; },
    r => { r.cases[0].rows[0].different_pixels = 1; },
    r => { r.cases[0].summary.state_equal--; },
    r => { r.summary.frames--; },
    r => { r.capture_coverage.evidence_budget.png_bytes--; },
    r => { r.status = 'DIFFERENCES_FOUND'; },
  ]) {
    const result = structuredClone(f.result); mutate(result);
    assert.throws(() => verifyLockFrameEvidence(result, f.directory, pictures, createEvidenceBudget()));
  }
});

test('missing, duplicate, indexed, hashed or representative-only shots remain unverified', { timeout: 60000 }, t => {
  const f = fixture(t), { pictures } = picturesFor(f);
  for (const mutate of [
    r => { r.cases[0].screenshots.pop(); },
    r => { r.cases[0].screenshots[1].original = r.cases[0].screenshots[0].original; },
    r => { r.cases[0].screenshots[0].index = 1; },
    r => { r.cases[0].screenshots[0].original_sha256 = '0'.repeat(64); },
    r => { r.all_shots = false; },
    r => { for (const c of r.cases) c.screenshots = [c.screenshots.at(-1)]; },
  ]) {
    const result = structuredClone(f.result); mutate(result);
    assert.throws(() => verifyLockFrameEvidence(result, f.directory, pictures, createEvidenceBudget()));
  }
  const duplicate = structuredClone(f.result); duplicate.cases[0].screenshots.push(duplicate.cases[0].screenshots[0]);
  assert.throws(() => verifySavedPictures(duplicate, f.directory), /Duplicate picture pair/);
});

test('SHA-bound saved cache rereads changed paths before allowing a decoded hit', { timeout: 60000 }, t => {
  const f = fixture(t, 0), r = checked(f), hits = r.budget.decode_cache_hits;
  assert.equal(r.budget.decoded.size, 1); assert.equal(r.budget.decoded_bytes, 384000);
  writeFileSync(f.result.cases[0].screenshots[0].original, IMAGES[1].png);
  assert.throws(() => verifySavedPictures(f.result, f.directory, r.budget), /Evidence SHA changed/);
  assert.equal(r.budget.decode_cache_hits, hits);
});

test('saved integration preserves the fixed budget and denies decoded or pair exhaustion', { timeout: 60000 }, t => {
  const f = fixture(t), defaults = createEvidenceBudget().limits;
  assert.deepEqual(defaults, { files: 8192, raw_bytes: 536870912, decoded_bytes: 805306368, pairs: 2048, wall_ms: 60000 });
  const decoded = createEvidenceBudget(); decoded.limits.decoded_bytes = 384000;
  assert.throws(() => verifySavedPictures(f.result, f.directory, decoded), /decoded-byte cap/);
  assert.equal(decoded.decoded_bytes, 384000); assert.equal(decoded.decoded.size, 1);
  const pairs = createEvidenceBudget(); pairs.limits.pairs = 0;
  assert.throws(() => verifySavedPictures(f.result, f.directory, pairs), /Saved pair cap/);
  assert.equal(pairs.files.size, 0); assert.equal(pairs.decoded_bytes, 0);
  const unrelated = verifyLockFrameEvidence({ audit_kind: 'not-a-lock-frame-audit' }, f.directory, { shots: [] });
  assert.deepEqual(unrelated, { applicable: false, all_frames_independently_verified: false });
});
