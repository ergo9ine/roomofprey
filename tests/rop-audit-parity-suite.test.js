// Synthetic saved evidence only. Never calls prepare/run/FP/Python/guest/Canvas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join, basename } from 'node:path';
import { deflateSync } from 'node:zlib';
import { randomUUID } from 'node:crypto';
import { validateSuiteOptions, inspectSuiteArtifact, canonicalPinDigest, verifyParityBatch, recoverParityRun, invalidateSuiteRows } from '../tools/rop-audit/rop1-parity-suite.mjs';
import * as suite from '../tools/rop-audit/rop1-parity-suite.mjs';
import { digest, readEvidence, decodePng, pixelDifference, inspectTerminal, verifySavedPictures, verifyMiniFrameEvidence, verifyPopupFrameEvidence, createEvidenceBudget } from '../tools/rop-audit/rop1-parity-evidence.mjs';
import { parityJobs } from '../tools/rop-audit/rop1-parity-catalog.mjs';

test('boot worker is metadata-only diagnostic until raw independent verification, never accepted gameplay', () => {
  const [job] = parityJobs('normal-web-boot'), before = { head: 'a'.repeat(40), fingerprint: 'b'.repeat(64) };
  const value = { audit_kind: 'actual-module-web-boot-gate-diagnostic', status: 'NORMAL_BOOT_DIAGNOSTIC_RECORDED',
    diagnostic_observed: true, accepted_scoped_result: false, game_pixel_credit: 0 };
  assert.deepEqual(inspectSuiteArtifact(value, 0, before, job), {
    status: value.status, accepted_scoped_result: false, diagnostic_observed: false });
  for (const patch of [{ accepted_scoped_result: true }, { game_pixel_credit: 1 }, { audit_kind: 'actual-normal-first-room-semantic-boundary' }]) {
    assert.throws(() => inspectSuiteArtifact({ ...value, ...patch }, 0, before, job));
  }
  assert.throws(() => inspectSuiteArtifact(value, 0, before, parityJobs('normal-first-room')[0]));
});

test('global admission/source failure invalidates flags without losing observed normal or boot raw', () => {
  const values = [{ status: 'CHECKED_DOMAINS_MATCH', accepted_scoped_result: true, artifact: { path: 'saved-result' }, shots: [1], summary: { frames: 1 } },
    { status: 'NORMAL_BOOT_DIAGNOSTIC_RECORDED', accepted_scoped_result: false, diagnostic_observed: true, web_surfaces: [2] },
    { status: 'INCOMPLETE', accepted_scoped_result: false, diagnostic_observed: false, failures: ['raw-failure'] }];
  const rows = [...values.map(value => ({ value })), { error: 'RAW_WORKER_FAILURE' }, {}];
  const originals = structuredClone(values); invalidateSuiteRows(rows, 'SOURCE_DRIFT');
  for (const [i, v] of values.entries()) {
    assert.equal(rows[i].value, v); assert.equal(v.accepted_scoped_result, false);
    const expected = { ...originals[i], accepted_scoped_result: false };
    if (Object.hasOwn(expected, 'diagnostic_observed')) expected.diagnostic_observed = false;
    assert.deepEqual(v, expected);
  }
  assert.deepEqual(rows[3], { error: 'RAW_WORKER_FAILURE' });
  assert.deepEqual(rows[4].value, { status: 'BLOCKED', accepted_scoped_result: false, reason: 'SOURCE_DRIFT' });
});

const ROOT = resolve(import.meta.dirname, '..'), BEFORE = { head: 'a'.repeat(40), fingerprint: 'b'.repeat(64) };
function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'rop1-parity-suite-test-'));
  t.after(() => {
    const target = resolve(directory), prefix = resolve(tmpdir()) + '/';
    assert.ok(target.replaceAll('\\', '/').startsWith(prefix.replaceAll('\\', '/')));
    assert.ok(basename(target).startsWith('rop1-parity-suite-test-'));
    rmSync(target, { recursive: true, force: false });
  });
  return directory;
}
function crc(b) { let c = 0xffffffff; for (const v of b) { c ^= v; for (let n = 0; n < 8; n++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); } return (c ^ 0xffffffff) >>> 0; }
function chunk(type, bytes) {
  const kind = Buffer.from(type), out = Buffer.alloc(bytes.length + 12);
  out.writeUInt32BE(bytes.length); kind.copy(out, 4); bytes.copy(out, 8);
  out.writeUInt32BE(crc(Buffer.concat([kind, bytes])), bytes.length + 8); return out;
}
function image(rgba, width = 1, height = 1, extras = [], trailingDeflate = Buffer.alloc(0)) {
  const h = Buffer.alloc(13); h.writeUInt32BE(width); h.writeUInt32BE(height, 4); h[8] = 8; h[9] = 6;
  const raw = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', h), ...extras,
    chunk('IDAT', Buffer.concat([deflateSync(raw), trailingDeflate])), chunk('IEND', Buffer.alloc(0))]);
}
function saved(t, name, bytes, directory) { const path = resolve(directory, name); writeFileSync(path, bytes, { flag: 'wx' }); return { path, bytes: bytes.length, sha256: digest(bytes) }; }
function terminal() { return { exit_code: 0, primary_wait: 0, signal: null, assignedBeforeResume: true, resumed: true,
  fullRaw: true, overflow: false, spawn_error: null, setup_error: null, errors: [], stop_reasons: [],
  cleanup: { status: 'OBSERVED_SETTLED', zero_query: { activeProcesses: 0, assignedProcesses: 0, livePids: [] },
    rawReadersSettled: true, watchdogSettled: true, jobClosed: true, close_errors: [] }, worker: 'worker.mjs', worker_argv: ['--output', 'result.json'] }; }
function mini(t, alpha = 255) {
  const dir = fixture(t), framebuffer = Buffer.alloc(192000, 255), rgba = Buffer.alloc(384000, 255), web = Buffer.from(rgba); web[0] = 248; web[3] = alpha;
  const original = saved(t, 'native.png', image(rgba, 240, 400), dir), target = saved(t, 'web.png', image(web, 240, 400), dir);
  const info = Buffer.alloc(13), lock = Buffer.from([1, 6, 7, 8, 0, 0, 0]);
  const state = { id: 4, popup: 0, selectedDigit: 1, digits: [6, 7, 8] };
  const native = { status: 'CALLS_RETURNED', error: null, runtime_before: { files: {} }, runtime_after: { files: {} },
    observations: [ { read: { symbol: '_iCurMiniIdx', size: 1 }, hex: '04' },
      { read_heap: { symbol: '_iIDMiniInfo', allocation_size: 24, size: 13 }, allocation_size: 24, pointer: 0x30000000, hex: info.toString('hex') },
      { read_heap: { symbol: '_iIDMiniLock', allocation_size: 8, size: 7 }, allocation_size: 8, pointer: 0x30000030, hex: lock.toString('hex') },
      { frame: 'intro', width: 240, height: 400, format: 'RGB565LE', sha256: digest(framebuffer), deflate_base64: deflateSync(framebuffer).toString('base64') } ] };
  const pin = saved(t, 'native.json', Buffer.from(JSON.stringify(native)), dir), delta = alpha === 255 ? 0 : 1;
  const counters = { frames: 1, observed_state_equal: 1, equal_frames: delta === 0 ? 1 : 0, exported_rgba_control_equal: 0,
    differing_frame_pixels: delta, exported_rgba_control_differing_frame_pixels: 1 };
  const result = { audit_kind: 'original-arm-mini-input-earned-frame-comparison', status: delta === 0 ? 'CHECKED_DOMAINS_MATCH' : 'DIFFERENCES_FOUND', summary: { ...counters },
    cases: [{ plan: { id: 4, name: 'synthetic-non-admitted-mini' }, rows: [{ label: 'intro', native_state: state, web_state: structuredClone(state),
      differing_state_fields: [], different_pixels: delta, exported_rgba_control: { different_pixels: 1 } }],
      summary: { ...counters },
      screenshots: [{ index: 0, label: 'intro', original: original.path, original_sha256: original.sha256, web: target.path, web_sha256: target.sha256 }] }],
    native_artifacts: [{ case: 'synthetic-non-admitted-mini', path: pin.path, sha256: pin.sha256 }] };
  const rewrite = () => { const b = Buffer.from(JSON.stringify(native)); writeFileSync(pin.path, b); result.native_artifacts[0].sha256 = digest(b); };
  return { dir, native, result, rewrite };
}
// Independently authored fake protocol plus actual PNG bytes. Never imports a
// worker builder, renders a game, loads Canvas, or calls a native guest.
function popup(t, variant = 'hidden') {
  const dir = fixture(t), framebuffer = Buffer.alloc(192000, 255), rgba = Buffer.alloc(384000, 255), modified = Buffer.from(rgba);
  if (variant === 'hidden') modified[0] = 254;
  if (variant === 'packed') modified[0] = 247;
  if (variant === 'alpha') modified[3] = 254;
  const originalPng = image(rgba, 240, 400), modifiedPng = image(modified, 240, 400);
  const GUEST = 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930';
  const nativeArtifacts = [], rows = [], natives = [];
  for (let id = 0; id < 7; id++) {
    const observations = [], calls = [], pointer = 0x30000100;
    const call = (name, args = []) => {
      observations.push({ call: name, r0: 0 });
      calls.push({ name, args, at_ms: 100000, instruction_limit: 0, timeout_ms: 30000, elapsed_ms: 0,
        pc: 0x200ff000, lr: 0x200ff000, args_at_return: [0, 0, 0, 0], stack_tail: Array(16).fill(0) });
    };
    const read = (symbol, value) => { const b = Buffer.alloc(4); b.writeUInt32LE(value); observations.push({ read: { symbol, size: 4 }, hex: b.toString('hex') }); };
    for (const name of ['AndroidInit_initGlobal', 'DM_Initialize', 'HF_Initialize', 'MainFrame_Initialize', 'loadCommon', 'loadGameEtc', 'Cursor_loadCursor', 'initSwitch']) call(name);
    call('onMsgLoadMap', [[17, 19, 20, 22, 22, 25, 25][id]]); call('MiniGame_LoadMiniGame', [id]); call('MiniGame_LoadRes'); call('MiniGame_SetElementFunc'); read('_lcdG', pointer);
    let frame = 0;
    for (const phase of [0, 1, 2, 6, 7]) {
      while (frame < phase) { call('MainFrame_Process'); frame++; }
      for (const pop of [0, 2, 3]) {
        const index = rows.length, label = `${id}-${pop}-${phase}`;
        call('MiniGame_SetPop', [pop]); call('DM_FillRectRGB', [pointer, 0, 0, 240, 400, 56, 132, 216]); call('MiniGame_DrawPopUp'); read('mainFrame', phase);
        observations.push({ frame: label, width: 240, height: 400, format: 'RGB565LE', sha256: digest(framebuffer), deflate_base64: deflateSync(framebuffer).toString('base64') });
        const a = saved(t, `${index}-native.png`, originalPng, dir), b = saved(t, `${index}-web.png`, index === 0 ? modifiedPng : originalPng, dir);
        const changed = index === 0 && (variant === 'packed' || variant === 'alpha'), delta = variant === 'packed' ? 1 : 0;
        rows.push({ id, popup: pop, phase, frame: phase, index, label, different_pixels: changed ? 1 : 0,
          non_opaque_pixels: index === 0 && variant === 'alpha' ? 1 : 0, max_component_delta: changed ? delta : 0,
          bounds: changed ? [0, 0, 0, 0] : null, bands: { top: changed ? 1 : 0, picture: 0, version: 0, prompt: 0, bottom: 0 },
          first: changed ? [{ x: 0, y: 0, expected565: 65535, actual565: variant === 'packed' ? 63487 : 65535, delta }] : [],
          native_sha256: digest(framebuffer), rgba_sha256: digest(index === 0 ? modified : rgba),
          screenshots: { index, label, id, popup: pop, phase, original: a.path, web: b.path, original_sha256: a.sha256, web_sha256: b.sha256 } });
      }
    }
    const runtime = { files: { 'synthetic-runtime.py': 'a'.repeat(64) } };
    const native = { status: 'CALLS_RETURNED', error: null, apk_sha256: 'f59c1a42021bb78f36ab18706e0c29796f748ec5b1a0f70cfc348fc4e63a846a', guest_sha256: GUEST,
      runtime_before: runtime, runtime_after: structuredClone(runtime), observations, calls };
    natives.push(native);
    const artifact = saved(t, `native-${id}.json`, Buffer.from(JSON.stringify(native)), dir);
    nativeArtifacts.push({ id, path: artifact.path, sha256: artifact.sha256, guest_sha256: GUEST });
  }
  const differs = variant === 'packed' || variant === 'alpha';
  const result = { schema_version: 1, pack: 1, audit_kind: 'original-arm-mini-popup-primitive-frame-comparison', all_shots: true, full_pack_parity: 'NOT_PROVEN',
    sealed: true, native_unchanged: true, screenshots_unchanged: true, failures: [], native_artifacts: nativeArtifacts, rows,
    screenshot_coverage: { complete: true, screenshot_pairs: 105, png_files: 210 },
    summary: { cases: 105, equal: differs ? 104 : 105, differing_frame_pixels: differs ? 1 : 0, screenshot_pairs: 105, png_files: 210 },
    status: differs ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH' };
  return { dir, result, natives, rgba, originalPng, modifiedPng };
}
function popupCheck(f, budget = createEvidenceBudget()) {
  const pictures = verifySavedPictures(f.result, f.dir, budget);
  return { proof: verifyPopupFrameEvidence(f.result, f.dir, pictures, budget), budget, pictures };
}

test('popup saved integration checks all 105 native buffers and PNGs without hiding lower RGBA difference', t => {
  const f = popup(t), { proof, budget, pictures } = popupCheck(f);
  assert.equal(proof.frames, 105); assert.equal(proof.all_frames_independently_verified, true);
  assert.equal(proof.rgb565_different_frame_pixels, 0); assert.equal(proof.rgba_different_frame_pixels, 1);
  assert.equal(proof.physical_android_rgba, 'NOT_PROVEN'); assert.equal(proof.full_pack_parity, 'NOT_PROVEN');
  assert.equal(proof.input_counts.commands, 665); assert.equal(proof.input_counts.calls, 448);
  assert.equal(pictures.verified_png_pairs, 105); assert.equal(budget.decoded_bytes, 768000);
  assert.ok(budget.decode_cache_hits >= 418); assert.equal(budget.limits.decoded_bytes, 768 * 1024 * 1024);
});
test('popup actual packed-channel and alpha deltas rederive separately from worker summary', t => {
  for (const variant of ['packed', 'alpha']) {
    const { proof } = popupCheck(popup(t, variant));
    assert.equal(proof.rgb565_different_frame_pixels, 1); assert.equal(proof.rgba_different_frame_pixels, 1);
    assert.equal(proof.alpha_different_frame_pixels, variant === 'alpha' ? 1 : 0);
    assert.equal(proof.rgb565_equal_frames, 104);
  }
});
test('popup PNG forgery cannot pass merely by remaining in the same RGB565 bucket', t => {
  const f = popup(t), s = f.result.rows[0].screenshots, bytes = f.modifiedPng;
  writeFileSync(s.original, bytes); s.original_sha256 = digest(bytes);
  assert.throws(() => popupCheck(f), /Native PNG expansion/);
});
test('popup independently derived metrics, aggregate counters and verdict reject forged claims', t => {
  const f = popup(t), budget = createEvidenceBudget(), pictures = verifySavedPictures(f.result, f.dir, budget);
  f.result.rows[0].different_pixels = 1;
  assert.throws(() => verifyPopupFrameEvidence(f.result, f.dir, pictures, budget), /independently derived different_pixels/);
  f.result.rows[0].different_pixels = 0; f.result.summary.equal = 104;
  assert.throws(() => verifyPopupFrameEvidence(f.result, f.dir, pictures, budget), /independently derived summary equal/);
  f.result.summary.equal = 105; f.result.status = 'DIFFERENCES_FOUND';
  assert.throws(() => verifyPopupFrameEvidence(f.result, f.dir, pictures, budget));
});
test('popup all-shot proof refuses missing descriptor, duplicate pair and unsealed inputs', t => {
  const f = popup(t), budget = createEvidenceBudget(), pictures = verifySavedPictures(f.result, f.dir, budget);
  f.result.sealed = false; assert.throws(() => verifyPopupFrameEvidence(f.result, f.dir, pictures, budget)); f.result.sealed = true;
  const s = f.result.rows[1].screenshots; delete f.result.rows[1].screenshots;
  assert.throws(() => verifyPopupFrameEvidence(f.result, f.dir, pictures, budget), /Missing popup screenshot/);
  f.result.rows[1].screenshots = s; s.web = f.result.rows[0].screenshots.web;
  assert.throws(() => verifyPopupFrameEvidence(f.result, f.dir, pictures, budget), /Distinct popup PNG path/);
});
test('popup cache is never a substitute for each saved PNG SHA read', t => {
  const f = popup(t), budget = createEvidenceBudget(), pictures = verifySavedPictures(f.result, f.dir, budget);
  writeFileSync(f.result.rows[0].screenshots.web, f.originalPng);
  assert.throws(() => verifyPopupFrameEvidence(f.result, f.dir, pictures, budget), /Evidence SHA changed/);
});
test('non-popup scope cannot acquire popup raw-frame proof', () => {
  assert.deepEqual(verifyPopupFrameEvidence({ audit_kind: 'unregistered-other' }, '.', { shots: [] }), { applicable: false, all_frames_independently_verified: false });
});

function interrupted(t, intent = false, terminal = true) {
  const owned = realpathSync(resolve(ROOT, 'scratch/rop1-audit-results'));
  const top = mkdtempSync(join(owned, 'interrupted-fake-test-'));
  t.after(() => { const target = realpathSync(top); assert.ok(target.startsWith(owned + (process.platform === 'win32' ? '\\' : '/')) && basename(target).startsWith('interrupted-fake-test-')); rmSync(target, { recursive: true }); });
  const base = join(top, 'original'), output = join(top, 'recovered'); mkdirSync(base);
  const [job] = parityJobs('pixel-mini-popup105'), worker = resolve(ROOT, 'tools/rop-audit', job.tool);
  const inputs = { pins: [{ path: worker, role: 'source', bytes: 1, sha256: 'a'.repeat(64) }], bytes: 1, dependency_scope: 'SYNTHETIC_FAKE_ONLY_NOT_ADMITTED' };
  const closure = saved(t, 'inputs.json', Buffer.from(JSON.stringify(inputs)), base);
  const pins = inputs.pins.map(p => ({ ...p, role: 'worker' })), source = { head: BEFORE.head, pinSetSha256: canonicalPinDigest(pins) };
  const manifest = { schema: 'ROP1_PARITY_JOB_MANIFEST_V1', workspace: ROOT, job, worker, outputDirectory: join(base, job.name), source, target: { ...source },
    nativeAudit: null, pins, argv: ['--output', resolve(base, job.name, 'result.json'), ...job.args] };
  const mf = saved(t, job.name + '.manifest.json', Buffer.from(JSON.stringify(manifest)), base);
  if (terminal) {
    const raw = { stdout: saved(t, job.name + '.outer.stdout.bin', Buffer.alloc(0), base), stderr: saved(t, job.name + '.outer.stderr.bin', Buffer.alloc(0), base) };
    saved(t, job.name + '.outer.terminal.json', Buffer.from(JSON.stringify({ integer_exit: 1, timeout: false, full_raw: true, signal: null, error: null, overflow: false, raw })), base);
  }
  if (intent) saved(t, 'run-intent.json', Buffer.from(JSON.stringify({ schema_version: 1, pack: 1, audit_kind: 'reusable-rop1-parity-suite', status: 'LAUNCH_INTENT_NOT_TERMINAL',
    full_pack_parity: 'NOT_PROVEN', source_before: BEFORE, closure, rows: [{ job, manifest: mf }] })), base);
  return { top, base, output, manifest, mf, closure, inputs, job };
}
test('interrupted saved-only recovery keeps outer exit but cannot invent game entry, worker exit or cleanup', t => {
  const f = interrupted(t), before = readFileSync(f.mf.path), r = recoverParityRun(f.base, f.output);
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.summary.accepted_scoped_results, 0); assert.equal(r.summary.fresh_executions, 0);
  assert.equal(r.recovery_of.original_launch_intent, false); assert.equal(r.source_before, null); assert.equal(r.source_after, null);
  assert.equal(r.rows[0].diagnostics.outer_exit, 1); assert.equal(r.rows[0].diagnostics.outer_full_raw, true);
  assert.equal(r.rows[0].diagnostics.observed_exit, undefined); assert.equal(r.rows[0].diagnostics.cleanup_status, undefined);
  assert.equal(r.rows[0].value, undefined); assert.equal(r.coverage.counts.failed, 1); assert.equal(r.full_pack_parity, 'NOT_PROVEN');
  assert.deepEqual(readFileSync(f.mf.path), before); assert.equal(existsSync(join(f.base, f.job.name)), false);
  assert.equal(readdirSync(join(f.output, 'assets')).length, 3); assert.ok(readFileSync(join(f.output, 'report.html'), 'utf8').includes('INTERRUPTED_PARENT_NOT_PROMOTED'));
});
test('original prelaunch intent preserves original metadata but is never a completed source or terminal seal', t => {
  const f = interrupted(t, true), r = recoverParityRun(f.base, f.output);
  assert.deepEqual(r.source_before, BEFORE); assert.equal(r.recovery_of.original_launch_intent, true);
  assert.equal(r.source_after, null); assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.summary.accepted_scoped_results, 0);
});
test('missing interrupted outer terminal remains unknown, not proof of alive or terminated guest', t => {
  const f = interrupted(t, false, false), r = recoverParityRun(f.base, f.output);
  assert.equal(r.rows[0].outer, undefined); assert.equal(r.rows[0].diagnostic_error, 'OUTER_TERMINAL_MISSING_NO_EXIT_OR_CLEANUP_INFERENCE');
  assert.equal(r.summary.fresh_executions, 0); assert.equal(r.status, 'INCOMPLETE');
});
test('recovery refuses old completed batches, output overwrite and forged fixed catalog args', t => {
  const f = interrupted(t); writeFileSync(join(f.base, 'batch.json'), '{}');
  assert.throws(() => recoverParityRun(f.base, f.output), /must use verify/); assert.equal(existsSync(f.output), false);
  rmSync(join(f.base, 'batch.json')); f.manifest.job = { ...f.job, args: ['--root', 'elsewhere'] };
  writeFileSync(f.mf.path, JSON.stringify(f.manifest)); assert.throws(() => recoverParityRun(f.base, f.output));
  assert.equal(existsSync(f.output), false);
});
test('changed manifest cannot be retroactively relabeled under an original intent seal', t => {
  const f = interrupted(t, true); f.manifest.pins[0].role = 'source';
  f.manifest.source.pinSetSha256 = canonicalPinDigest(f.manifest.pins); f.manifest.target = { ...f.manifest.source };
  writeFileSync(f.mf.path, JSON.stringify(f.manifest)); assert.throws(() => recoverParityRun(f.base, f.output));
  assert.equal(existsSync(f.output), false);
});
test('recovery checks original input declarations and confines all saved files', t => {
  const f = interrupted(t); f.inputs.pins[0].sha256 = 'b'.repeat(64);
  writeFileSync(f.closure.path, JSON.stringify(f.inputs)); assert.throws(() => recoverParityRun(f.base, f.output));
  assert.throws(() => recoverParityRun(tmpdir(), f.output)); assert.equal(existsSync(f.output), false);
});
test('recovery rejects execution options, original overlap, duplicate pins and declared byte total forgery', t => {
  const f = interrupted(t);
  for (const key of ['jobs', 'workers', 'runMs', 'python', 'batch']) assert.throws(() => validateSuiteOptions({ mode: 'recover', inputDir: f.base, outputDir: f.output, [key]: 1 }), /execution options/);
  assert.throws(() => recoverParityRun(f.base, join(f.base, 'nested')), /overlap/);
  f.inputs.bytes = 2; writeFileSync(f.closure.path, JSON.stringify(f.inputs));
  assert.throws(() => recoverParityRun(f.base, f.output), /cumulative bytes/); f.inputs.bytes = 1;
  f.inputs.pins.push({ ...f.inputs.pins[0] }); writeFileSync(f.closure.path, JSON.stringify(f.inputs));
  assert.throws(() => recoverParityRun(f.base, f.output)); assert.equal(existsSync(f.output), false);
});
test('even readable typed exit0 and a saved result never trigger gameplay parsing or acceptance during recovery', t => {
  const f = interrupted(t), dir = join(f.base, f.job.name); mkdirSync(dir);
  const raw = {};
  for (const channel of ['stdout', 'stderr']) {
    const p = saved(t, `worker.${channel}.bin`, Buffer.alloc(0), dir);
    raw[channel] = { path: p.path, sha256_written_prefix: p.sha256, written_bytes: 0, durable_bytes: 0 };
  }
  const typed = saved(t, 'worker.terminal.json', Buffer.from(JSON.stringify({ exit_code: 0, stop_reasons: [],
    cleanup: { status: 'OBSERVED_SETTLED', zero_query: { activeProcesses: 0 } }, raw })), dir);
  saved(t, 'adapter.envelope.json', Buffer.from(JSON.stringify({ terminal_pin: typed })), dir);
  saved(t, 'result.json', Buffer.from('NOT_JSON_MUST_NEVER_BE_PARSED'), dir);
  const r = recoverParityRun(f.base, f.output);
  assert.equal(r.rows[0].diagnostics.observed_exit, 0); assert.equal(r.rows[0].value, undefined);
  assert.equal(r.summary.accepted_scoped_results, 0); assert.equal(r.status, 'INCOMPLETE');
  assert.equal(r.rows[0].diagnostic_error, 'RECOVERY_DIAGNOSTICS_ONLY_NO_RESULT_INSPECTION');
});
test('tampered interrupted outer raw remains a diagnostic failure, not a promoted zero-byte claim', t => {
  const f = interrupted(t), path = join(f.base, f.job.name + '.outer.stdout.bin');
  writeFileSync(path, Buffer.from('changed'));
  const r = recoverParityRun(f.base, f.output);
  assert.equal(r.summary.accepted_scoped_results, 0); assert.equal(r.rows[0].diagnostics.outer_raw.stdout, undefined);
  assert.ok(r.rows[0].diagnostic_error.includes('Evidence SHA changed')); assert.equal(r.status, 'INCOMPLETE');
});
test('recovery manifest pin duplication cannot replace a missing input even with a recomputed digest', t => {
  const f = interrupted(t), second = { path: resolve(ROOT, 'synthetic-declared-input'), role: 'source', bytes: 1, sha256: 'b'.repeat(64) };
  f.inputs.pins.push(second); f.inputs.bytes = 2; writeFileSync(f.closure.path, JSON.stringify(f.inputs));
  f.manifest.pins.push({ ...f.manifest.pins[0] });
  f.manifest.source.pinSetSha256 = canonicalPinDigest(f.manifest.pins); f.manifest.target = { ...f.manifest.source };
  writeFileSync(f.mf.path, JSON.stringify(f.manifest));
  assert.throws(() => recoverParityRun(f.base, f.output), /Duplicate manifest pin/); assert.equal(existsSync(f.output), false);
});

function jobEvidence(t, changes = {}, resultChanges = {}, outerChanges = {}, directory = null) {
  const dir = directory ?? fixture(t), [job] = parityJobs('fast-assets'), worker = resolve(ROOT, 'tools/rop-audit', job.tool);
  const source = { head: BEFORE.head, pinSetSha256: 'd'.repeat(64) }, argv = ['--output', resolve(dir, 'result.json'), ...job.args];
  const manifest = { job, worker, argv, workspace: ROOT, outputDirectory: dir, source, target: { ...source },
    pins: [{ role: 'worker', sha256: 'c'.repeat(64) }] };
  const raw = {};
  for (const channel of ['stdout', 'stderr']) {
    const pin = saved(t, 'worker.' + channel + '.bin', Buffer.from(channel === 'stdout' ? '{"fake":true}\n' : 'synthetic-only diagnostic\n'), dir);
    raw[channel] = { path: pin.path, received_bytes: pin.bytes, written_bytes: pin.bytes, durable_bytes: pin.bytes,
      sha256_written_prefix: pin.sha256, eof: true, complete: true, reader_settled: true, pipe_closed: true, fd_closed: true,
      counts_kind: 'EXACT_FINAL', unread_tail: 'NONE' };
  }
  const typed = { ...terminal(), worker, worker_argv: argv, worker_sha256: 'c'.repeat(64), source, target: { ...source }, raw, ...changes };
  const terminalPin = saved(t, 'worker.terminal.json', Buffer.from(JSON.stringify(typed)), dir);
  const envelopePin = saved(t, 'adapter.envelope.json', Buffer.from(JSON.stringify({ envelope_status: 'TERMINAL_CAPTURED', terminal_pin: terminalPin })), dir);
  const result = { pack: 1, status: 'INCOMPLETE', full_pack_parity: 'NOT_PROVEN', source_before: BEFORE, source_after: BEFORE,
    native_unchanged: true, summary: { cases: 1 }, failures: [], ...resultChanges };
  const artifactPin = saved(t, 'result.json', Buffer.from(JSON.stringify(result)), dir);
  const outerRaw = { stdout: saved(t, 'synthetic.outer.stdout.bin', Buffer.from([0, 1, 2, 255]), dir),
    stderr: saved(t, 'synthetic.outer.stderr.bin', Buffer.alloc(0), dir) };
  const outerPin = saved(t, 'synthetic.outer.terminal.json', Buffer.from(JSON.stringify({ integer_exit: 0, signal: null,
    timeout: false, full_raw: true, raw: outerRaw, ...outerChanges })), dir);
  return { dir, manifest, typed, terminalPin, envelopePin, artifactPin, outerPin, raw, outerRaw };
}

test('suite options default to plan/all and reject authority/root/limit/selection mistakes without writes', () => {
  const outputDir = resolve(ROOT, 'scratch/rop1-audit-results/synthetic-options-' + randomUUID());
  const good = validateSuiteOptions({ outputDir }); assert.equal(good.mode, 'plan'); assert.equal(good.selected.length, 46);
  for (const bad of [{ mode: 'unknown' }, { workers: 0 }, { workers: 5 }, { workers: true }, { runMs: 999 },
    { runMs: 300001 }, { jobs: [] }, { jobs: 'unknown' }, { mode: 'verify' }]) assert.throws(() => validateSuiteOptions({ outputDir, ...bad }));
  assert.throws(() => validateSuiteOptions({ outputDir: resolve(tmpdir(), 'outside-output-' + randomUUID()) }));
  assert.throws(() => validateSuiteOptions({ root: tmpdir(), outputDir }));
});

test('preflight mode and help are metadata-only options, with no implicit run or output writes', () => {
  const outputDir = resolve(ROOT, 'scratch/rop1-audit-results/synthetic-preflight-options-' + randomUUID());
  const options = validateSuiteOptions({ mode: 'preflight', jobs: 'normal-first-room', workers: 1, outputDir });
  assert.equal(options.mode, 'preflight'); assert.equal(options.selected.length, 1);
  assert.equal(options.selected[0].name, 'normal-first-room'); assert.equal(existsSync(outputDir), false);
  assert.match(suite.paritySuiteUsage(), /plan\|prepare\|preflight\|run\|verify\|recover/);
  assert.match(suite.paritySuiteUsage(), /no run-intent, game worker, or accepted gameplay results/);
  assert.match(suite.paritySuiteUsage(), /25s internally \/ 30s externally/);
});

test('preflight source has explicit metadata-only fallthrough and unchanged raw deadline boundaries', () => {
  const source = readFileSync(resolve(ROOT, 'tools/rop-audit/rop1-parity-suite.mjs'), 'utf8');
  assert.match(source, /if \(o\.mode === 'run'\) durableJson\(resolve\(o\.outputDir, 'run-intent\.json'\)/);
  assert.match(source, /if \(o\.mode === 'preflight'\) \{[\s\S]*?batch\.rows = prepared\.map[\s\S]*?\} else \{\s*assert\.ok\(batch\.supervisor_preflight/);
  assert.match(source, /runSupervisor\(runtime\.python, p\.pin, p\.job, o, p\.manifest\.limits\.runMs, true\)/);
  assert.match(source, /deadline = validateOnly \? 30000 : runMs \+ 35000/);
  assert.match(source, /assert\.equal\(batch\.summary\.executed, 0\); assert\.equal\(batch\.summary\.accepted_scoped_results, 0\)/);
  assert.match(source, /'PREFLIGHT_ADMITTED_NOT_EXECUTED' : 'INCOMPLETE'/);
  assert.match(source, /durableBytes\(base \+ '\.' \+ c \+ '\.bin', Buffer\.concat\(chunks\[c\]\)\)/);
});

for (const [status, execution_mode] of [['PREFLIGHT_ADMITTED_NOT_EXECUTED', 'preflight'], ['INCOMPLETE', 'preflight'],
  ['SCOPED_RESULTS_RECORDED', 'preflight'], ['PREFLIGHT_ADMITTED_NOT_EXECUTED', undefined]]) {
  test('saved metadata-only preflight cannot promote a forged accepted gameplay row: ' + status + '/' + execution_mode, t => {
    const base = fixture(t), [job] = parityJobs('fast-assets'), jobDir = resolve(base, job.name); mkdirSync(jobDir);
    const f = jobEvidence(t, {}, { status: 'CHECKED_DOMAINS_MATCH' }, {}, jobDir);
    const manifestPin = saved(t, 'job.manifest.json', Buffer.from(JSON.stringify(f.manifest)), base);
    const old = { schema_version: 1, pack: 1, audit_kind: 'reusable-rop1-parity-suite', status,
      ...(execution_mode ? { execution_mode } : {}), source_before: BEFORE, source_after: BEFORE,
      summary: { planned: 1, executed: 1, accepted_scoped_results: 1 },
      rows: [{ job, manifest: manifestPin, outer: f.outerPin, value: { accepted_scoped_result: true, artifact: f.artifactPin } }] };
    const bytes = Buffer.from(JSON.stringify(old)), pin = saved(t, 'batch.json', bytes, base);
    const replay = verifyParityBatch(pin.path, resolve(base, 'verify'));
    assert.equal(replay.status, 'INCOMPLETE'); assert.equal(replay.full_pack_parity, 'NOT_PROVEN');
    assert.equal(replay.summary.executed, 0); assert.equal(replay.summary.accepted_scoped_results, 0);
    assert.equal(replay.summary.fresh_executions, 0); assert.equal(replay.coverage.counts.match, 0);
    assert.equal(replay.rows[0].value, undefined); assert.equal(replay.rows[0].error, 'PREFLIGHT_ONLY_NOT_GAME_RESULTS');
    assert.deepEqual(readFileSync(pin.path), bytes);
  });
}

test('saved failed preflight preserves original failure and independently hashes its raw diagnostics', t => {
  const base = fixture(t), [job] = parityJobs('fast-assets'), jobDir = resolve(base, job.name); mkdirSync(jobDir);
  const f = jobEvidence(t, {}, {}, { integer_exit: 1, timeout: true }, jobDir);
  const old = { schema_version: 1, pack: 1, audit_kind: 'reusable-rop1-parity-suite', execution_mode: 'preflight', status: 'INCOMPLETE',
    source_before: BEFORE, source_after: null, summary: { planned: 1, executed: 0, accepted_scoped_results: 0 },
    rows: [{ job, outer: f.outerPin, error: 'ORIGINAL_METADATA_TIMEOUT', diagnostics: { scope: 'PREFLIGHT_METADATA_ONLY_NO_GAME_EXECUTION_OR_ACCEPTANCE', outer_raw: f.outerRaw } }] };
  const pin = saved(t, 'batch.json', Buffer.from(JSON.stringify(old)), base);
  const replay = verifyParityBatch(pin.path, resolve(base, 'verify'));
  assert.equal(replay.rows[0].error, 'ORIGINAL_METADATA_TIMEOUT'); assert.equal(replay.status, 'INCOMPLETE');
  assert.equal(replay.summary.executed, 0); assert.equal(replay.summary.accepted_scoped_results, 0);
  assert.equal(replay.rows[0].value, undefined); assert.equal(readdirSync(resolve(base, 'verify/assets')).length, 3);
  writeFileSync(f.outerRaw.stderr.path, Buffer.from('tampered saved metadata stderr'));
  assert.throws(() => verifyParityBatch(pin.path, resolve(base, 'verify-tampered')), /Evidence SHA changed/);
});

test('catalog-derived per-job budget is finite, explicit and never a timeout retry', () => {
  assert.equal(typeof suite.jobRunBudget, 'function');
  for (const [estimated_ms, expected] of [[0, 120000], [59999, 120000], [60001, 120001], [200000, 260000], [900000, 300000]])
    assert.equal(suite.jobRunBudget({ estimated_ms }), expected);
  for (const explicit of [1000, 120000, 300000]) assert.equal(suite.jobRunBudget({ estimated_ms: 0 }, explicit), explicit);
  for (const explicit of [999, 300001, true, NaN, Infinity, 1000.5, '120000'])
    assert.throws(() => suite.jobRunBudget({ estimated_ms: 0 }, explicit));
  for (const estimated_ms of [-1, 0.5, NaN, Infinity, '1000', Number.MAX_SAFE_INTEGER + 1])
    assert.throws(() => suite.jobRunBudget({ estimated_ms }));
  const outputDir = resolve(ROOT, 'scratch/rop1-audit-results/synthetic-budget-options-' + randomUUID());
  assert.equal(validateSuiteOptions({ outputDir }).runMs, null);
  assert.equal(validateSuiteOptions({ outputDir, runMs: 1000 }).runMs, 1000);
  assert.equal(validateSuiteOptions({ outputDir, runMs: 300000 }).runMs, 300000);
});

test('canonical pin digest is order-independent and uses exact ASCII Unicode wire', () => {
  const pins = [{ bytes: 2, path: 'C:/z', role: 'runtime', sha256: '2'.repeat(64) },
    { bytes: 0, path: 'C:/가', role: 'source', sha256: '0'.repeat(64) }];
  const text = '[{"bytes":2,"path":"C:/z","role":"runtime","sha256":"' + '2'.repeat(64) + '"},'
    + '{"bytes":0,"path":"C:/\\uac00","role":"source","sha256":"' + '0'.repeat(64) + '"}]';
  assert.equal(canonicalPinDigest(pins), digest(Buffer.from(text)));
  assert.equal(canonicalPinDigest(pins), canonicalPinDigest([...pins].reverse()));
  assert.notEqual(canonicalPinDigest(pins), canonicalPinDigest([{ ...pins[0], bytes: 3 }, pins[1]]));
});

test('artifact inspection does not promote incomplete, drifted, failed or full-pass claims', () => {
  const [job] = parityJobs('fast-assets'), value = { pack: 1, status: 'CHECKED_DOMAINS_MATCH', full_pack_parity: 'NOT_PROVEN',
    source_before: BEFORE, source_after: BEFORE, native_unchanged: true, summary: { cases: 1 }, failures: [] };
  assert.equal(inspectSuiteArtifact(value, 0, BEFORE, job).accepted_scoped_result, true);
  assert.equal(inspectSuiteArtifact({ ...value, status: 'DIFFERENCES_FOUND' }, 1, BEFORE, job).accepted_scoped_result, true);
  for (const bad of [{ status: 'INCOMPLETE' }, { status: 'PASS' }, { failures: ['broken'] },
    { source_after: { ...BEFORE, head: 'c'.repeat(40) } }, { native_unchanged: false }])
    assert.equal(inspectSuiteArtifact({ ...value, ...bad }, 0, BEFORE, job).accepted_scoped_result, false);
  assert.equal(inspectSuiteArtifact(value, 1, BEFORE, job).accepted_scoped_result, false);
  assert.throws(() => inspectSuiteArtifact({ ...value, pack: 2 }, 0, BEFORE, job));
  assert.throws(() => inspectSuiteArtifact({ ...value, full_pack_parity: 'PASS' }, 0, BEFORE, job));
});

test('saved INCOMPLETE is preserved without touching missing manifests or old input bytes', t => {
  const dir = fixture(t), [job] = parityJobs('fast-assets');
  const old = { schema_version: 1, pack: 1, audit_kind: 'reusable-rop1-parity-suite', status: 'INCOMPLETE', full_pack_parity: 'NOT_PROVEN',
    source_before: BEFORE, source_after: BEFORE, input_error: 'SOURCE_DRIFT', summary: { planned: 1, accepted_scoped_results: 0 },
    rows: [{ job, manifest: { path: resolve(dir, 'must-not-read.json'), sha256: 'f'.repeat(64) },
      value: { status: 'CHECKED_DOMAINS_MATCH', accepted_scoped_result: true, exit_code: 0 } }] };
  const original = Buffer.from(JSON.stringify(old)); const path = saved(t, 'batch.json', original, dir).path;
  const replay = verifyParityBatch(path, resolve(dir, 'new-verification'));
  assert.equal(replay.status, 'INCOMPLETE'); assert.equal(replay.full_pack_parity, 'NOT_PROVEN');
  assert.equal(replay.rows[0].error, 'ORIGINAL_BATCH_INCOMPLETE_NOT_PROMOTED'); assert.equal(replay.coverage.counts.match, 0);
  assert.deepEqual(readFileSync(path), original);
});

test('global postseal failure saved replay preserves unaccepted observation and rechecks readable raw', t => {
  const base = fixture(t), [job] = parityJobs('fast-assets'), jobDir = resolve(base, job.name); mkdirSync(jobDir);
  const f = jobEvidence(t, {}, { status: 'INCOMPLETE' }, {}, jobDir);
  const manifest = saved(t, 'postseal.manifest.json', Buffer.from(JSON.stringify(f.manifest)), base);
  const value = { status: 'CHECKED_DOMAINS_MATCH', accepted_scoped_result: false, exit_code: 0,
    artifact: f.artifactPin, summary: { frames: 2 }, shots: [{ native: 'javascript:attack', web: 'untrusted' }] };
  const old = { schema_version: 1, pack: 1, audit_kind: 'reusable-rop1-parity-suite', status: 'INCOMPLETE',
    source_before: BEFORE, source_after: null, input_error: 'POSTSEAL_FAILED', rows: [{ job, manifest, outer: f.outerPin, value }] };
  const pin = saved(t, 'postseal-batch.json', Buffer.from(JSON.stringify(old)), base), out = resolve(base, 'postseal-check');
  const result = verifyParityBatch(pin.path, out), row = result.rows[0];
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.summary.accepted_scoped_results, 0);
  assert.equal(row.value, undefined); assert.deepEqual(row.unaccepted_original_value, value);
  assert.deepEqual(row.diagnostics.terminal, f.terminalPin); assert.deepEqual(row.diagnostics.raw.stderr, f.raw.stderr && {
    path: f.raw.stderr.path, bytes: f.raw.stderr.durable_bytes, sha256: f.raw.stderr.sha256_written_prefix });
  const html = readFileSync(resolve(out, 'report.html'), 'utf8'); assert.ok(html.includes('원래 관측 선언 보존'));
  assert.equal(html.includes('<img'), false); assert.equal(html.includes('href="javascript:'), false);
});

test('zero-row and originally unaccepted saved batches cannot become PASS', t => {
  const dir = fixture(t), [job] = parityJobs('fast-assets');
  for (const [name, rows] of [['empty', []], ['unaccepted', [{ job, value: { accepted_scoped_result: false } }]]]) {
    const old = { schema_version: 1, pack: 1, audit_kind: 'reusable-rop1-parity-suite', status: 'SCOPED_RESULTS_RECORDED',
      source_before: BEFORE, source_after: BEFORE, rows };
    const path = saved(t, name + '.json', Buffer.from(JSON.stringify(old)), dir).path;
    const replay = verifyParityBatch(path, resolve(dir, name + '-verify'));
    assert.equal(replay.status, 'INCOMPLETE'); assert.equal(replay.full_pack_parity, 'NOT_PROVEN');
  }
});

test('saved verify rederives rejected-row summary instead of repeating historical accepted count', t => {
  const dir = fixture(t), [job] = parityJobs('fast-assets');
  const old = { schema_version: 1, pack: 1, audit_kind: 'reusable-rop1-parity-suite', status: 'SCOPED_RESULTS_RECORDED',
    full_pack_parity: 'NOT_PROVEN', source_before: BEFORE, source_after: BEFORE,
    summary: { planned: 1, workers: 3, executed: 1, accepted_scoped_results: 1 },
    rows: [{ job, manifest: { path: resolve(dir, 'missing-manifest.json'), sha256: 'f'.repeat(64) },
      value: { status: 'CHECKED_DOMAINS_MATCH', accepted_scoped_result: true, exit_code: 0 } }] };
  const bytes = Buffer.from(JSON.stringify(old)), path = saved(t, 'batch.json', bytes, dir).path;
  const replay = verifyParityBatch(path, resolve(dir, 'new-verification'));
  assert.equal(replay.status, 'INCOMPLETE'); assert.equal(replay.full_pack_parity, 'NOT_PROVEN');
  assert.ok(replay.rows[0].error); assert.equal(replay.coverage.counts.match, 0);
  assert.equal(replay.summary.accepted_scoped_results, 0);
  assert.deepEqual(replay.original_summary, old.summary);
  assert.deepEqual(readFileSync(path), bytes);
  const durable = JSON.parse(readFileSync(resolve(dir, 'new-verification', 'batch.json')));
  assert.equal(durable.summary.accepted_scoped_results, 0); assert.deepEqual(durable.original_summary, old.summary);
});

test('saved zero-row and old INCOMPLETE summaries never retain an old accepted claim', t => {
  const dir = fixture(t), [job] = parityJobs('fast-assets');
  const cases = [
    { name: 'zero', status: 'SCOPED_RESULTS_RECORDED', rows: [], summary: { planned: 0, executed: 0, accepted_scoped_results: 2 } },
    { name: 'old-incomplete', status: 'INCOMPLETE', rows: [{ job, value: { accepted_scoped_result: true } }],
      summary: { planned: 1, executed: 1, accepted_scoped_results: 1 } },
  ];
  for (const c of cases) {
    const old = { schema_version: 1, pack: 1, audit_kind: 'reusable-rop1-parity-suite', source_before: BEFORE, source_after: BEFORE,
      full_pack_parity: 'NOT_PROVEN', ...c };
    const path = saved(t, c.name + '.json', Buffer.from(JSON.stringify(old)), dir).path;
    const replay = verifyParityBatch(path, resolve(dir, c.name + '-verify'));
    assert.equal(replay.status, 'INCOMPLETE'); assert.equal(replay.summary.accepted_scoped_results, 0);
    assert.deepEqual(replay.original_summary, c.summary); assert.equal(replay.coverage.counts.match, 0);
    assert.equal(replay.full_pack_parity, 'NOT_PROVEN');
  }
});

test('failed saved job keeps verified terminal, adapter envelope and raw-channel pins on its row', t => {
  const f = jobEvidence(t), bytesBefore = new Map([f.terminalPin, f.envelopePin, f.artifactPin, f.outerPin]
    .map(p => [p.path, readFileSync(p.path)]));
  assert.equal(typeof suite.inspectSuiteJob, 'function', 'Saved-only run-row seam must not launch a process');
  const row = suite.inspectSuiteJob(f.manifest, BEFORE, f.dir, f.outerPin);
  assert.deepEqual(row.job, f.manifest.job); assert.deepEqual(row.outer, f.outerPin);
  assert.ok(row.error); assert.equal(row.value, undefined);
  assert.deepEqual(row.diagnostics.terminal, f.terminalPin); assert.deepEqual(row.diagnostics.envelope, f.envelopePin);
  assert.equal(row.diagnostics.observed_exit, 0); assert.deepEqual(row.diagnostics.stop_reasons, []);
  assert.equal(row.diagnostics.cleanup_status, 'OBSERVED_SETTLED'); assert.equal(row.diagnostics.active_processes, 0);
  assert.deepEqual(row.diagnostics.outer_raw, f.outerRaw);
  for (const c of ['stdout', 'stderr']) assert.deepEqual(row.diagnostics.raw[c], {
    path: f.raw[c].path, bytes: f.raw[c].durable_bytes, sha256: f.raw[c].sha256_written_prefix });
  for (const [path, bytes] of bytesBefore) assert.deepEqual(readFileSync(path), bytes, 'Saved evidence is immutable');
});

test('invalid or unknown typed worker exit remains evidence, never accepted scoped result', t => {
  for (const [code, outerCode] of [[2, 0], [null, 0], [null, 1]]) {
    const f = jobEvidence(t, { exit_code: code, stop_reasons: ['SYNTHETIC_TIMEOUT'],
      cleanup: { ...terminal().cleanup, status: 'OBSERVED_NOT_SETTLED', zero_query: { activeProcesses: 1, assignedProcesses: 1, livePids: [123] } } },
    {}, { integer_exit: outerCode });
    const row = suite.inspectSuiteJob(f.manifest, BEFORE, f.dir, f.outerPin);
    assert.ok(row.error); assert.equal(row.value, undefined);
    assert.deepEqual(row.diagnostics.terminal, f.terminalPin); assert.deepEqual(row.diagnostics.envelope, f.envelopePin);
    assert.equal(row.diagnostics.observed_exit, code); assert.deepEqual(row.diagnostics.stop_reasons, ['SYNTHETIC_TIMEOUT']);
    assert.equal(row.diagnostics.cleanup_status, 'OBSERVED_NOT_SETTLED'); assert.equal(row.diagnostics.active_processes, 1);
    assert.equal(row.diagnostics.outer_exit, outerCode); assert.deepEqual(row.diagnostics.outer_raw, f.outerRaw);
    assert.equal(row.diagnostics.raw.stderr.sha256, f.raw.stderr.sha256_written_prefix);
  }
});

test('failed raw-channel hash check does not manufacture a verified raw pin', t => {
  const f = jobEvidence(t);
  writeFileSync(f.raw.stderr.path, Buffer.from('different original bytes\n'));
  const row = suite.inspectSuiteJob(f.manifest, BEFORE, f.dir, f.outerPin);
  assert.ok(row.error); assert.equal(row.value, undefined);
  assert.deepEqual(row.diagnostics.terminal, f.terminalPin); assert.deepEqual(row.diagnostics.envelope, f.envelopePin);
  assert.equal(row.diagnostics.raw.stderr, undefined);
  assert.equal(row.diagnostics.raw.stdout.sha256, f.raw.stdout.sha256_written_prefix);
});

test('missing typed terminal does not invent an exit, cleanup or terminal pin', t => {
  const f = jobEvidence(t); rmSync(f.terminalPin.path);
  const row = suite.inspectSuiteJob(f.manifest, BEFORE, f.dir, f.outerPin);
  assert.ok(row.error); assert.equal(row.value, undefined); assert.deepEqual(row.outer, f.outerPin);
  assert.equal(row.diagnostics.terminal, undefined); assert.equal(row.diagnostics.observed_exit, undefined);
  assert.equal(row.diagnostics.cleanup_status, undefined); assert.equal(row.diagnostics.active_processes, undefined);
});

test('normal failed result retains diagnostic pins without acceptance or recovery result inspection', t => {
  const f = jobEvidence(t, { exit_code: 2 }, { audit_kind: 'actual-normal-first-room-semantic-boundary', status: 'INCOMPLETE',
    failures: [{ phase: 'synthetic-web', error: 'synthetic failure' }], native_artifact: null, web_artifact: null });
  [f.manifest.job] = parityJobs('normal-first-room');
  const row = suite.inspectSuiteJob(f.manifest, BEFORE, f.dir, f.outerPin);
  assert.ok(row.error); assert.equal(row.value, undefined); assert.deepEqual(row.diagnostics.result, f.artifactPin);
  assert.equal(row.diagnostics.result_inspection, 'HASHED_JSON_METADATA_ONLY_NOT_ACCEPTANCE');
  assert.equal(row.diagnostics.reported_result_status, 'INCOMPLETE');
  assert.deepEqual(row.diagnostics.reported_failures, [{ phase: 'synthetic-web', error: 'synthetic failure' }]);
  const recovery = suite.inspectSuiteJob(f.manifest, BEFORE, f.dir, f.outerPin, { diagnosticsOnly: true });
  assert.equal(recovery.error, 'RECOVERY_DIAGNOSTICS_ONLY_NO_RESULT_INSPECTION'); assert.equal(recovery.diagnostics.result, undefined);
});

test('saved failed batch recovers diagnostics and exact safe report links without promoting the original', t => {
  const base = fixture(t), [job] = parityJobs('fast-assets'), jobDir = resolve(base, job.name); mkdirSync(jobDir);
  const f = jobEvidence(t, { exit_code: null, stop_reasons: ['SYNTHETIC_TIMEOUT'] }, {}, { integer_exit: 1 }, jobDir);
  const manifestPin = saved(t, 'job.manifest.json', Buffer.from(JSON.stringify(f.manifest)), base);
  const old = { schema_version: 1, pack: 1, audit_kind: 'reusable-rop1-parity-suite', status: 'INCOMPLETE',
    full_pack_parity: 'NOT_PROVEN', source_before: BEFORE, source_after: BEFORE,
    summary: { planned: 1, executed: 1, accepted_scoped_results: 0 },
    rows: [{ job, manifest: manifestPin, outer: f.outerPin, error: 'ORIGINAL_SYNTHETIC_TIMEOUT' }] };
  const oldBytes = Buffer.from(JSON.stringify(old)), oldPin = saved(t, 'batch.json', oldBytes, base), output = resolve(base, 'verify');
  const replay = verifyParityBatch(oldPin.path, output), row = replay.rows[0];
  assert.equal(replay.status, 'INCOMPLETE'); assert.equal(replay.full_pack_parity, 'NOT_PROVEN');
  assert.equal(replay.summary.accepted_scoped_results, 0); assert.equal(replay.summary.fresh_executions, 0);
  assert.equal(row.error, old.rows[0].error); assert.ok(row.diagnostic_error); assert.equal(row.value, undefined);
  assert.deepEqual(row.diagnostics.terminal, f.terminalPin); assert.deepEqual(row.diagnostics.envelope, f.envelopePin);
  assert.equal(row.diagnostics.observed_exit, null); assert.equal(row.diagnostics.outer_exit, 1);
  const pins = [f.outerPin, f.terminalPin, f.envelopePin, ...Object.values(f.outerRaw),
    ...Object.values(row.diagnostics.raw)];
  const copies = readdirSync(resolve(output, 'assets')); assert.equal(copies.length, pins.length);
  const html = readFileSync(resolve(output, 'report.html'), 'utf8');
  for (const pin of pins) {
    const name = job.name + '-' + digest(Buffer.from(pin.path)).slice(0, 16) + '-' + basename(pin.path);
    assert.deepEqual(readFileSync(resolve(output, 'assets', name)), readFileSync(pin.path));
    assert.ok(html.includes('href="assets/' + name + '"'), 'Report only links verified exact-byte copies');
  }
  assert.ok(!html.includes('href="../')); assert.deepEqual(readFileSync(oldPin.path), oldBytes);
});

test('diagnostic replay can observe now-readable matching files but cannot accept an old failed row', t => {
  const base = fixture(t), [job] = parityJobs('fast-assets'), jobDir = resolve(base, job.name); mkdirSync(jobDir);
  const f = jobEvidence(t, {}, { status: 'CHECKED_DOMAINS_MATCH' }, {}, jobDir);
  const manifestPin = saved(t, 'job.manifest.json', Buffer.from(JSON.stringify(f.manifest)), base);
  const old = { schema_version: 1, pack: 1, audit_kind: 'reusable-rop1-parity-suite', status: 'INCOMPLETE',
    source_before: BEFORE, source_after: BEFORE, summary: { accepted_scoped_results: 1 },
    rows: [{ job, manifest: manifestPin, outer: f.outerPin, error: 'ORIGINAL_FAILURE_MUST_REMAIN' }] };
  const oldPin = saved(t, 'batch.json', Buffer.from(JSON.stringify(old)), base);
  const replay = verifyParityBatch(oldPin.path, resolve(base, 'verify'));
  assert.equal(replay.rows[0].error, 'ORIGINAL_FAILURE_MUST_REMAIN'); assert.equal(replay.rows[0].value, undefined);
  assert.equal(replay.rows[0].diagnostic_error, 'ORIGINAL_BATCH_INCOMPLETE_NOT_PROMOTED');
  assert.equal(replay.rows[0].diagnostics.observed_exit, 0); assert.equal(replay.summary.accepted_scoped_results, 0);
  assert.equal(replay.coverage.counts.match, 0); assert.equal(replay.status, 'INCOMPLETE');
  assert.equal(replay.full_pack_parity, 'NOT_PROVEN');
});

test('evidence reads reject outside path, changed SHA and physical byte-cap overflow', t => {
  const dir = fixture(t), owned = resolve(dir, 'owned'); mkdirSync(owned);
  const p = saved(t, 'inside.bin', Buffer.from([0, 1, 2]), owned), outside = saved(t, 'outside.bin', Buffer.from([0]), dir);
  assert.deepEqual(readEvidence(owned, p.path, p.sha256, 3).bytes, Buffer.from([0, 1, 2]));
  assert.throws(() => readEvidence(owned, outside.path)); assert.throws(() => readEvidence(owned, p.path, '0'.repeat(64)));
  assert.throws(() => readEvidence(owned, p.path, p.sha256, 2));
});

test('strict PNG decoder and metric keep alpha separate from 565-hidden channel differences', () => {
  const bytes = image(Buffer.from([31, 63, 95, 255])); assert.deepEqual([...decodePng(bytes).rgba], [31, 63, 95, 255]);
  assert.deepEqual(pixelDifference(Buffer.from([0, 0, 0, 255]), Buffer.from([7, 3, 7, 255])),
    { rgba_different_pixels: 1, rgb565_different_pixels: 0, alpha_different_pixels: 0 });
  assert.deepEqual(pixelDifference(Buffer.from([0, 0, 0, 255]), Buffer.from([0, 0, 0, 254])),
    { rgba_different_pixels: 1, rgb565_different_pixels: 1, alpha_different_pixels: 1 });
  const crcBad = Buffer.from(bytes); crcBad[crcBad.length - 1] ^= 1;
  for (const bad of [crcBad, Buffer.concat([bytes, Buffer.from([0])]), bytes.subarray(0, bytes.length - 1)]) assert.throws(() => decodePng(bad));
});

test('PNG decoder rejects CRC-valid trailing compressed input, not only PNG trailing bytes', () => {
  assert.throws(() => decodePng(image(Buffer.from([0, 0, 0, 255]), 1, 1, [], Buffer.from([0x41, 0x42]))));
});

test('PNG decoder refuses APNG unsupported semantics even with static valid first-frame IDAT', () => {
  const actl = Buffer.alloc(8); actl.writeUInt32BE(1);
  assert.throws(() => decodePng(image(Buffer.from([0, 0, 0, 255]), 1, 1, [chunk('acTL', actl)])));
});

test('terminal requires integer result plus owned process and reader cleanup', () => {
  assert.equal(inspectTerminal(terminal(), 'worker.mjs', ['--output', 'result.json']), 0);
  for (const mutate of [t => t.exit_code = null, t => t.fullRaw = false, t => t.cleanup.zero_query.activeProcesses = 1,
    t => t.cleanup.jobClosed = false, t => t.cleanup.rawReadersSettled = false, t => t.worker_argv = ['other']]) {
    const t = terminal(); mutate(t); assert.throws(() => inspectTerminal(t, 'worker.mjs', ['--output', 'result.json']));
  }
});

test('tiny synthetic native heap/full-frame checks expose exporter difference but never physical Android PASS', t => {
  const f = mini(t), pictures = verifySavedPictures(f.result, f.dir), checked = verifyMiniFrameEvidence(f.result, f.dir, pictures);
  assert.equal(pictures.verified_png_pairs, 1); assert.equal(pictures.shots[0].rgba_different_pixels, 1);
  assert.equal(checked.frames, 1); assert.equal(checked.rgb565_different_frame_pixels, 0); assert.equal(checked.rgba_different_frame_pixels, 1);
  assert.equal(checked.physical_android_rgba, 'NOT_PROVEN');
  assert.equal(checked.raw_native_command_ledger, 'WORKER_CHECKED_NOT_INDEPENDENTLY_REDERIVED');
});

test('synthetic alpha changes count as both 565-control and alpha differences', t => {
  const f = mini(t, 254), checked = verifyMiniFrameEvidence(f.result, f.dir, verifySavedPictures(f.result, f.dir));
  assert.equal(checked.rgb565_different_frame_pixels, 1); assert.equal(checked.rgba_different_frame_pixels, 1);
});

test('native saved evidence rederives all provided case and total counters', t => {
  const f = mini(t), pictures = verifySavedPictures(f.result, f.dir);
  for (const target of [f.result.summary, f.result.cases[0].summary]) {
    for (const key of Object.keys(target)) {
      const original = target[key]; target[key] = original + 1;
      assert.throws(() => verifyMiniFrameEvidence(f.result, f.dir, pictures), /counter|strictly equal/);
      target[key] = original;
    }
  }
});

test('native saved evidence rejects a forged overall match or difference verdict', t => {
  const matching = mini(t), matchingPictures = verifySavedPictures(matching.result, matching.dir);
  matching.result.status = 'DIFFERENCES_FOUND';
  assert.throws(() => verifyMiniFrameEvidence(matching.result, matching.dir, matchingPictures), /verdict/);
  const different = mini(t, 254), differentPictures = verifySavedPictures(different.result, different.dir);
  different.result.status = 'CHECKED_DOMAINS_MATCH';
  assert.throws(() => verifyMiniFrameEvidence(different.result, different.dir, differentPictures), /verdict/);
});

test('empty mini result cannot manufacture a zero-frame checked verdict', t => {
  const dir = fixture(t), empty = { audit_kind: 'original-arm-mini-input-earned-frame-comparison',
    status: 'CHECKED_DOMAINS_MATCH', summary: { frames: 0, observed_state_equal: 0, equal_frames: 0,
      exported_rgba_control_equal: 0, differing_frame_pixels: 0, exported_rgba_control_differing_frame_pixels: 0 },
    cases: [], native_artifacts: [] };
  assert.throws(() => verifyMiniFrameEvidence(empty, dir, verifySavedPictures(empty, dir)), /No empty mini PASS/);
});

test('native full-frame acceptance requires correct allocator extent and every original PNG', t => {
  const f = mini(t), pictures = verifySavedPictures(f.result, f.dir);
  f.native.observations[2].allocation_size = 7; f.rewrite(); assert.throws(() => verifyMiniFrameEvidence(f.result, f.dir, pictures));
  f.native.observations[2].allocation_size = 8; f.rewrite(); f.result.cases[0].screenshots = [];
  assert.throws(() => verifyMiniFrameEvidence(f.result, f.dir, pictures), /Unsaved mini frames/);
});

test('owner raw read and heap pointer reject extra bytes or fractional addresses', t => {
  const f = mini(t), pictures = verifySavedPictures(f.result, f.dir);
  f.native.observations[0].hex = '0400'; f.rewrite(); assert.throws(() => verifyMiniFrameEvidence(f.result, f.dir, pictures));
  f.native.observations[0].hex = '04'; f.native.observations[2].pointer += 0.5; f.rewrite();
  assert.throws(() => verifyMiniFrameEvidence(f.result, f.dir, pictures));
});

test('unsupported non-mini scopes get saved PNG controls, never all-frame native parity', t => {
  const dir = fixture(t), rgba = Buffer.from([0, 0, 0, 255]), a = saved(t, 'a.png', image(rgba), dir), b = saved(t, 'b.png', image(rgba), dir);
  const result = { audit_kind: 'some-source-model', screenshots: [{ index: 0, original: a.path, web: b.path, original_sha256: a.sha256, web_sha256: b.sha256 }] };
  const pictures = verifySavedPictures(result, dir); assert.equal(pictures.all_frames_independently_verified, false);
  assert.deepEqual(verifyMiniFrameEvidence(result, dir, pictures), { applicable: false, all_frames_independently_verified: false });
});
