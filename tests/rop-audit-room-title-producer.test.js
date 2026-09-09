// Pure injected controls only: no source FP, native runtime, guest, product VM,
// Canvas library, OS API or real child is initialized by this test file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname, basename } from 'node:path';
import { deflateSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { runRoomTitleAudit, roomTitleCommands, TITLE_MAPS, ROOM_TITLE_WEB_RECIPE,
  expandRoomTitle565, summarizeRoomTitleRows, roomTitleCoverage } from '../tools/rop-audit/rop1-room-title-cpu-audit.mjs';
import { decodePng, verifySavedPictures, createEvidenceBudget, analyzeRgb565Representation } from '../tools/rop-audit/rop1-parity-evidence.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const pin = path => { const b = readFileSync(path); return { path, bytes: b.length, sha256: hash(b) }; };
const save = (path, bytes) => { writeFileSync(path, bytes, { flag: 'wx' }); return pin(path); };
const BOOT = ['AndroidInit_initGlobal', 'DM_Initialize', 'HF_Initialize', 'MainFrame_Initialize', 'loadCommon', 'loadGameEtc', 'Cursor_loadCursor', 'initSwitch'];
const WATCH = ['DM_FillRectAlphaRGB', 'GM_DrawEffect', 'DM_DrawLineRGB', 'Map_drawMapTitle'];
const RAW = Buffer.alloc(192000, 255), RGBA = Buffer.alloc(384000, 255);
const DEFLATE = deflateSync(RAW).toString('base64'), RUNTIME = { kind: 'synthetic-cpu-not-installed', files: { synthetic: 'a'.repeat(64) } };
const CANVAS = { kind: 'synthetic-canvas-not-installed', files: { synthetic: 'b'.repeat(64) } };
const SOURCE = { head: 'c'.repeat(40), fingerprint: 'd'.repeat(64), synthetic: true };
function crc(bytes) { let n = 0xffffffff; for (const b of bytes) { n ^= b; for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0); } return (n ^ 0xffffffff) >>> 0; }
function chunk(name, bytes) {
  const type = Buffer.from(name), out = Buffer.alloc(bytes.length + 12); out.writeUInt32BE(bytes.length); type.copy(out, 4); bytes.copy(out, 8);
  out.writeUInt32BE(crc(Buffer.concat([type, bytes])), bytes.length + 8); return out;
}
function png(rgba) {
  const h = Buffer.alloc(13); h.writeUInt32BE(240); h.writeUInt32BE(400, 4); h[8] = 8; h[9] = 6;
  const scan = Buffer.alloc(400 * 961); for (let y = 0; y < 400; y++) rgba.copy(scan, y * 961 + 1, y * 960, (y + 1) * 960);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', h), chunk('IDAT', deflateSync(scan)), chunk('IEND', Buffer.alloc(0))]);
}
const WHITE_PNG = png(RGBA);
function fixture(t, hooks = {}) {
  const root = mkdtempSync(join(tmpdir(), 'rop1-room-title-producer-test-'));
  t.after(() => {
    assert.ok(resolve(root).startsWith(resolve(tmpdir())) && basename(root).startsWith('rop1-room-title-producer-test-'));
    rmSync(root, { recursive: true, force: false });
  });
  for (const [name, data] of [['roomofprey1_64bit_v6.apk', Buffer.from('synthetic-apk')],
    ['.analysis/rop4/native/libroomofprey1.arm32', Buffer.from('synthetic-ELF-not-executable')],
    ['public/assets/manifest.json', Buffer.from('{"images":[]}')]]) {
    const path = resolve(root, name); mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, data);
  }
  const native = { status: 'CALLS_RETURNED', error: null, runtime_before: RUNTIME, runtime_after: RUNTIME,
    apk_sha256: pin(resolve(root, 'roomofprey1_64bit_v6.apk')).sha256,
    guest_sha256: pin(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')).sha256,
    calls: [], observations: [], outcomes: [], resource_reads: [] };
  const call = (name, args = []) => { native.observations.push({ call: name, r0: 0 }); native.calls.push({ name, args, at_ms: 100000 }); };
  BOOT.forEach(name => call(name)); const lcd = Buffer.alloc(84); lcd.writeUInt32LE(0x30000000);
  [240, 400, 120, 200].forEach((v, i) => lcd.writeInt32LE(v, 0x44 + i * 4));
  native.observations.push({ read: { symbol: '_lcdG', size: 84 }, hex: lcd.toString('hex') });
  WATCH.forEach(watch => native.observations.push({ watch }));
  for (const map of [0, 7, 15, 17, 24, 29, 34]) {
    call('onMsgLoadMap', [map]); call('EventMgr_onFunctions', [28, 0]);
    for (let i = 0; i < 24; i++) {
      native.observations.push({ read: { symbol: '_mapTitleFrame', size: 1 }, hex: (23 - i).toString(16).padStart(2, '0') });
      call('DM_FillRectRGB', [0x30000000, 0, 0, 240, 400, 112, 80, 144]); call('EvetMgr_drawMapTitle');
      native.observations.push({ frame: `room-title-${map}-${i}`, width: 240, height: 400, format: 'RGB565LE', sha256: hash(RAW), deflate_base64: DEFLATE });
    }
    native.observations.push({ read: { symbol: '_mapTitleFrame', size: 1 }, hex: 'ff' });
  }
  const count = { fp: 0, cpu: 0, canvas: 0, make: 0, native: 0, settle: 0, restore: 0, render: 0, enter: [] };
  const webRGBA = Buffer.from(hooks.rgba ?? RGBA), webPNG = png(webRGBA);
  const fakeApi = { createCanvas(width, height) {
    assert.deepEqual([width, height], [240, 400]); let image;
    return { getContext(kind) { assert.equal(kind, '2d'); return {
      createImageData(w, h) { assert.deepEqual([w, h], [240, 400]); return { data: new Uint8ClampedArray(384000) }; },
      putImageData(im, x, y) { assert.deepEqual([x, y], [0, 0]); image = Buffer.from(im.data); },
    }; }, toBuffer(kind) { assert.equal(kind, 'image/png'); assert.deepEqual(image, RGBA); return WHITE_PNG; } };
  } };
  const h = { env: { runtime: CANVAS, api: fakeApi,
    async settle() { count.settle++; await hooks.settle?.(count, root); }, restore() { count.restore++; hooks.restore?.(count, root); } },
    c: { buildSceneState(snap) { return { title: { text: `synthetic-${snap.mapId}`, counter: snap.titleCounter } }; } },
    session: { map: null, enterMap(map) { this.map = map; count.enter.push(map); }, snapshot() { return { mapId: this.map }; } },
    renderer: { async render(value) { count.render++; assert.equal(value.map, null); assert.deepEqual(value.overlay, { color: 'rgb(112,80,144)', opacity: 1 });
      await hooks.render?.(count, root); return { status: 'painted' }; } },
    canvas: { getContext(kind) { assert.equal(kind, '2d'); return { getImageData(x, y, w, h) { assert.deepEqual([x, y, w, h], [0, 0, 240, 400]); return { data: new Uint8ClampedArray(webRGBA) }; } }; },
      toBuffer(kind) { assert.equal(kind, 'image/png'); return webPNG; } } };
  const services = {
    fingerprint() { count.fp++; return hooks.fingerprint?.(count, root) ?? structuredClone(SOURCE); },
    currentCpuRuntimeEvidence() { count.cpu++; return hooks.cpu?.(count, root) ?? structuredClone(RUNTIME); },
    canvasRuntimeEvidence() { count.canvas++; return hooks.canvas?.(count, root) ?? structuredClone(CANVAS); },
    async makeSoftwareRoom() { count.make++; await hooks.make?.(count, root); return h; },
    async prepareRoomHost() {},
    async runNative(_root, commands, output, directory) {
      count.native++; assert.equal(commands.length, 706); hooks.native?.(native, count, root);
      save(output, Buffer.from(JSON.stringify(native)));
      const raw = { stdin: save(resolve(directory, 'native-stdin.raw'), Buffer.from(JSON.stringify({ commands }))),
        stdout: save(resolve(directory, 'native-stdout.raw'), Buffer.from(JSON.stringify({ output, status: native.status, error: native.error, outcomes: [], resource_reads: 0 }))),
        stderr: save(resolve(directory, 'native-stderr.raw'), Buffer.alloc(0)) };
      const terminal = { kind: 'original-arm-room-title-child-terminal-v1', policy: 'suite-owned-child-no-local-relaunch',
        argv: ['synthetic-python', 'synthetic-backend', '--root', root, '--job-stdin', '--output', output], exit_code: 0, signal: null, error: null, errors: [],
        timeout: false, overflow: false, stdin_finished: true, stdout_eof: true, stderr_eof: true, close_observed: true, full_raw: true,
        received_bytes: { stdout: raw.stdout.bytes, stderr: 0 }, retained_bytes: { stdout: raw.stdout.bytes, stderr: 0 }, raw };
      hooks.terminal?.(terminal, native, count, root); return { terminal };
    },
  };
  const output = resolve(root, 'result.json'); return { root, output, native, services, count, run: opts => runRoomTitleAudit(root, output, opts, services) };
}

test('fixed original recipe remains exactly 706 commands/358 calls/176 reads/168 frames/4 watches', () => {
  const commands = roomTitleCommands(); assert.deepEqual(TITLE_MAPS, [0, 7, 15, 17, 24, 29, 34]);
  assert.equal(commands.length, 706); assert.equal(commands.filter(c => c.call).length, 358);
  assert.equal(commands.filter(c => c.read).length, 176); assert.equal(commands.filter(c => c.frame).length, 168);
  assert.deepEqual(commands.slice(0, 8), BOOT.map(call => ({ call }))); assert.deepEqual(commands.slice(9, 13), WATCH.map(watch => ({ watch })));
  assert.ok(commands.every(c => !Object.hasOwn(c, 'write') && !Object.hasOwn(c, 'clock_ms') && !Object.hasOwn(c, 'timeout_ms') && !Object.hasOwn(c, 'instruction_limit')));
  const frames = commands.filter(c => c.frame).map(c => c.frame);
  assert.deepEqual(frames, TITLE_MAPS.flatMap(id => Array.from({ length: 24 }, (_, i) => `room-title-${id}-${i}`)));
});
test('web supplied seams and unproved normal route are explicit', () => {
  assert.equal(ROOM_TITLE_WEB_RECIPE.normal_earned_route, 'NOT_PROVEN'); assert.equal(ROOM_TITLE_WEB_RECIPE.session_pump, 'SUPPLIED_NOOP');
  assert.equal(ROOM_TITLE_WEB_RECIPE.session_evaluate_and_queue, 'SUPPLIED_NOOP_RETURNS_EMPTY_ARRAY');
  assert.deepEqual(ROOM_TITLE_WEB_RECIPE.counter_values, Array.from({ length: 24 }, (_, i) => 23 - i));
  assert.deepEqual(ROOM_TITLE_WEB_RECIPE.renderer, { screen: 'scene', map: null, overlay: { color: 'rgb(112,80,144)', opacity: 1 } });
  assert.equal(ROOM_TITLE_WEB_RECIPE.clock_ms, 100000); assert.equal(ROOM_TITLE_WEB_RECIPE.post_cycle_counter, -1);
});
test('canonical expansion covers all 96000 pixels without a mask, crop or gamma rewrite', () => {
  const raw = Buffer.alloc(192000); raw.writeUInt16LE(0xffff, 191998); raw.writeUInt16LE(0x0821);
  const rgba = expandRoomTitle565(raw); assert.deepEqual([...rgba.subarray(0, 4)], [8, 4, 8, 255]);
  assert.deepEqual([...rgba.subarray(383996)], [255, 255, 255, 255]); assert.equal(rgba.length, 384000);
  assert.throws(() => expandRoomTitle565(Buffer.alloc(191998))); assert.throws(() => expandRoomTitle565(new Uint8Array(192000)));
});
test('all 168 raw frames and 336 PNGs are persisted with exact pins and independently decoded', async t => {
  const f = fixture(t), result = await f.run();
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.synthetic_services_injected, true);
  assert.equal(result.normal_route_parity, 'NOT_PROVEN'); assert.equal(result.full_pack_parity, 'NOT_PROVEN');
  assert.equal(result.primary_pixel_domain, 'original-arm-rgb565le-vs-cpu-canvas-packed-rgb565');
  assert.equal(result.source_sealed, true); assert.deepEqual(result.failures, []); assert.equal(result.native_terminal_proven, true);
  assert.equal(result.native_unchanged, true); assert.equal(result.screenshots_unchanged, true); assert.equal(result.all_shots, true);
  assert.deepEqual(result.native_artifact, pin(result.native_artifact.path)); assert.deepEqual(result.original_guest_artifact, pin(result.original_guest_artifact.path));
  assert.equal(result.original_guest_artifact.sha256, result.original_guest_admission_pin.sha256);
  assert.deepEqual(readFileSync(result.native_artifact.path), Buffer.from(JSON.stringify(f.native)));
  assert.deepEqual(result.input_pins_before, result.input_pins_after); assert.deepEqual(result.runtime_before, result.runtime_after);
  assert.deepEqual(result.canvas_runtime_before, result.canvas_runtime_after); assert.equal(result.canvas_runtime_unchanged, true);
  assert.deepEqual(result.summary, { frames: 168, equal: 168, different_pixels: 0, exported_rgba_control_equal: 168, exported_rgba_control_different_pixels: 0, alpha_different_pixels: 0 });
  assert.equal(result.capture_coverage.png_files, 336); assert.equal(result.capture_coverage.complete, true);
  assert.equal(result.capture_coverage.all_raw_frames_exported, true); assert.equal(result.capture_coverage.png_bytes, WHITE_PNG.length * 336);
  assert.deepEqual(result.cleanup, { status: 'OBSERVED_GLOBALS_RESTORED', global_keys: ['document', 'Image', 'createImageBitmap', 'fetch'],
    settle_calls_completed: 168, restore_attempted: true, restore_returned: true, descriptor_identity_compared: true, global_descriptors_restored: true, errors: [] });
  assert.equal(f.count.native, 1); assert.equal(f.count.restore, 1); assert.equal(f.count.settle, 168); assert.deepEqual(f.count.enter, TITLE_MAPS);
  assert.equal(readdirSync(`${f.output}.d`).filter(s => s.endsWith('.png')).length, 336); assert.equal(Object.hasOwn(result, 'screenshots'), false);
  for (const row of result.rows) {
    assert.equal(f.native.observations[row.native_frame.observation_index].frame, row.label);
    assert.equal(row.native_frame.raw_bytes, 192000); assert.equal(row.native_frame.sha256, hash(RAW));
    assert.equal(row.counter, 23 - row.frame_index); assert.equal(row.screenshots.index, row.index);
    for (const side of ['original', 'web']) {
      const bytes = readFileSync(row.screenshots[side]); assert.equal(bytes.length, row.screenshots[`${side}_bytes`]);
      assert.equal(hash(bytes), row.screenshots[`${side}_sha256`]); assert.deepEqual(decodePng(bytes).rgba, RGBA);
    }
  }
  const saved = verifySavedPictures(result, f.root, createEvidenceBudget()); assert.equal(saved.verified_png_pairs, 168);
  assert.ok(saved.shots.every(s => s.rgba_different_pixels === 0));
});
test('RGB565 primary and full canonical RGBA metrics remain separate even for last-pixel bucket differences', async t => {
  const web = Buffer.from(RGBA); web[383996] = 248;
  const f = fixture(t, { rgba: web }), result = await f.run();
  assert.equal(result.summary.different_pixels, 0); assert.equal(result.summary.equal, 168);
  assert.equal(result.summary.exported_rgba_control_different_pixels, 168); assert.equal(result.summary.exported_rgba_control_equal, 0);
  const c = result.rows[0].exported_rgba_control; assert.equal(c.rgba_different_pixels, 1); assert.equal(c.rgba_max_channel_delta, 7);
  assert.equal(c.classification, 'SAME_RGB565_BUCKET_RGBA8_DIFFERENCE'); assert.deepEqual(c.difference_bounds, [239, 399, 239, 399]);
  assert.deepEqual(c, analyzeRgb565Representation(RGBA, web, 240, 400));
});
test('alpha errors are unmasked and included in primary RGB565 mismatch', async t => {
  const web = Buffer.from(RGBA); web[383999] = 0;
  const result = await fixture(t, { rgba: web }).run(); assert.equal(result.summary.different_pixels, 168);
  assert.equal(result.summary.alpha_different_pixels, 168); assert.equal(result.rows[167].non_opaque_pixels, 1);
  assert.equal(result.rows[167].exported_rgba_control.rgba_max_channel_delta, 255);
});
test('fresh result and capsule refusal prevents duplicate launch or overwrite', async t => {
  const f = fixture(t); mkdirSync(`${f.output}.d`); await assert.rejects(f.run(), /Fresh result/); assert.equal(f.count.native, 0);
  const g = fixture(t); writeFileSync(g.output, 'keep'); await assert.rejects(g.run(), /Fresh result/); assert.equal(readFileSync(g.output, 'utf8'), 'keep');
});
test('subset maps and dual native inputs fail before any source probe or launch', async t => {
  const f = fixture(t); await assert.rejects(f.run({ ids: [0] }), /Complete fixed/); assert.equal(f.count.fp, 0); assert.equal(f.count.native, 0);
  await assert.rejects(f.run({ nativeInput: 'x', nativeAudit: 'y' })); assert.equal(existsSync(`${f.output}.d`), false);
});
for (const [name, mutate] of [
  ['native nonzero exit', x => { x.exit_code = 1; }], ['signal', x => { x.signal = 'SIGTERM'; }],
  ['not full raw', x => { x.full_raw = false; }], ['overflow', x => { x.overflow = true; }],
  ['timeout', x => { x.timeout = true; }], ['no close', x => { x.close_observed = false; }],
  ['stdin not finished', x => { x.stdin_finished = false; }], ['stdout missing EOF', x => { x.stdout_eof = false; }],
  ['stderr missing EOF', x => { x.stderr_eof = false; }], ['received byte mismatch', x => { x.received_bytes.stdout++; }],
  ['explicit raw error', x => { x.error = 'EPIPE'; x.errors = ['EPIPE']; }],
]) test(`${name} fails closed before web paint and retains native capsule`, async t => {
  const f = fixture(t, { terminal: mutate }), result = await f.run(); assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.rows.length, 0); assert.equal(f.count.make, 0); assert.equal(f.count.native, 1);
  assert.ok(result.failures.length); assert.ok(result.native_artifact); assert.ok(result.native_terminal.raw.stdout.path);
});
for (const [name, mutate] of [
  ['counter', n => { n.observations.find(o => o.read?.symbol === '_mapTitleFrame').hex = '16'; }],
  ['frame order', n => { n.observations.find(o => o.frame).frame = 'room-title-0-1'; }],
  ['call clock', n => { n.calls[0].at_ms = 100001; }],
  ['extra call', n => { n.calls.push({ name: 'extra', args: [], at_ms: 100000 }); }],
  ['missing frame', n => { n.observations.splice(n.observations.findIndex(o => o.frame), 1); }],
  ['guest SHA', n => { n.guest_sha256 = '0'.repeat(64); }],
]) test(`mutated ${name} is not rendered or accepted`, async t => {
  const f = fixture(t, { native: mutate }), result = await f.run(); assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.rows.length, 0);
  assert.ok(result.failures.length); assert.equal(f.count.make, 0);
});
test('collection failure preserves prior pairs and observes finally restore', async t => {
  const f = fixture(t, { render(count) { if (count.render === 2) throw new Error('synthetic-render-error'); } }), result = await f.run();
  assert.equal(result.rows.length, 1); assert.equal(result.capture_coverage.png_files, 2); assert.equal(result.capture_coverage.complete, false);
  assert.equal(result.cleanup.restore_returned, true); assert.equal(f.count.restore, 1); assert.ok(result.failures.some(x => x.error === 'synthetic-render-error'));
});
test('settle failure is retained without invented pending counts or cleanup success', async t => {
  const f = fixture(t, { settle() { throw new Error('synthetic-settle-error'); } }), result = await f.run();
  assert.equal(result.cleanup.settle_calls_completed, 0); assert.equal(result.rows.length, 0); assert.equal(f.count.restore, 1);
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(Object.hasOwn(result.cleanup, 'pending'), false);
});
test('restore failure does not fabricate positive cleanup', async t => {
  const f = fixture(t, { render() { throw new Error('stop-before-paint'); }, restore() { throw new Error('restore-failed'); } }), result = await f.run();
  assert.equal(result.cleanup.restore_attempted, true); assert.equal(result.cleanup.restore_returned, false);
  assert.equal(result.cleanup.status, 'INCOMPLETE'); assert.ok(result.cleanup.errors.some(e => e.error === 'restore-failed'));
});
test('source and runtime afterseal failures are preserved independently without native retry', async t => {
  const f = fixture(t, { render() { throw new Error('stop-before-paint'); },
    fingerprint(count) { return count.fp === 1 ? SOURCE : { ...SOURCE, fingerprint: 'e'.repeat(64) }; },
    cpu(count) { return count.cpu === 1 ? RUNTIME : { ...RUNTIME, changed: true }; },
    canvas(count) { return count.canvas === 1 ? CANVAS : { ...CANVAS, changed: true }; } }), result = await f.run();
  assert.equal(result.source_sealed, false); assert.equal(result.canvas_runtime_unchanged, false); assert.equal(result.status, 'INCOMPLETE');
  assert.ok(result.failures.some(e => e.phase === 'native-runtime-after')); assert.ok(result.failures.some(e => e.phase === 'canvas-runtime-after'));
  assert.equal(f.count.native, 1); assert.equal(f.count.cpu, 2); assert.equal(f.count.fp, 2);
});
test('input mutation is detected in original pin bookends', async t => {
  const f = fixture(t, { render(_count, root) { writeFileSync(resolve(root, 'public/assets/manifest.json'), '{"changed":true}'); throw new Error('stop'); } });
  const result = await f.run(); assert.equal(result.native_unchanged, false); assert.notDeepEqual(result.input_pins_before, result.input_pins_after);
});
test('original terminal raw mutation cannot retain terminal proof', async t => {
  const f = fixture(t, { render(_count, root) {
    writeFileSync(resolve(`${root}/result.json.d`, 'native-stdout.raw'), '{}'); throw new Error('stop');
  } }), result = await f.run(); assert.equal(result.native_terminal_proven, false); assert.equal(result.native_unchanged, false);
  assert.equal(result.status, 'INCOMPLETE');
});
test('exact installed global descriptor identity, not shallow equality, is required', async t => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'Image');
  const f = fixture(t, { make() { Object.defineProperty(globalThis, 'Image', { configurable: true, enumerable: true, value: () => 'fake' }); },
    render() { throw new Error('stop'); } });
  try {
    const result = await f.run(); assert.equal(result.cleanup.restore_returned, true);
    assert.equal(result.cleanup.global_descriptors_restored, false); assert.equal(result.cleanup.status, 'INCOMPLETE');
    assert.ok(result.failures.some(e => e.phase === 'global-descriptors'));
  } finally { if (prior) Object.defineProperty(globalThis, 'Image', prior); else delete globalThis.Image; }
});
test('development native input is byte copied but has no fabricated launch/terminal credit', async t => {
  const f = fixture(t, { render() { throw new Error('stop'); } }), input = resolve(f.root, 'saved-native.json');
  save(input, Buffer.from(JSON.stringify(f.native))); const result = await f.run({ nativeInput: input });
  assert.equal(f.count.native, 0); assert.equal(result.raw_input_development_only, true); assert.equal(result.native_terminal_proven, false);
  assert.equal(result.native_terminal, null); assert.deepEqual(readFileSync(result.native_artifact.path), readFileSync(input));
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.native_input_artifact.sha256, result.native_artifact.sha256);
});
test('parent reuse requires original pin agreement and cannot promote a terminal-less historical result', async t => {
  const f = fixture(t, { render() { throw new Error('stop'); } }), input = save(resolve(f.root, 'parent-native.json'), Buffer.from(JSON.stringify(f.native)));
  const parent = { audit_kind: 'room-title-component-full-counter-cycle', status: 'CHECKED_DOMAINS_MATCH', raw_input_development_only: false,
    source_before: SOURCE, source_after: SOURCE, native_unchanged: true, supplied_maps: TITLE_MAPS, rows: Array.from({ length: 168 }, () => ({})), native_artifact: input };
  const path = resolve(f.root, 'parent.json'); save(path, Buffer.from(JSON.stringify(parent))); const result = await f.run({ nativeAudit: path });
  assert.equal(f.count.native, 0); assert.equal(result.native_terminal_proven, false); assert.equal(result.status, 'INCOMPLETE');
  assert.deepEqual(result.native_audit_parent, pin(path)); assert.equal(result.native_input_artifact.sha256, input.sha256);
});
test('parent source drift and pin mutation are rejected before any child or web initialization', async t => {
  const f = fixture(t), input = save(resolve(f.root, 'parent-native.json'), Buffer.from(JSON.stringify(f.native)));
  const path = resolve(f.root, 'parent.json'); save(path, Buffer.from(JSON.stringify({ audit_kind: 'room-title-component-full-counter-cycle',
    status: 'CHECKED_DOMAINS_MATCH', raw_input_development_only: false, source_before: SOURCE, source_after: { changed: true }, native_unchanged: true,
    supplied_maps: TITLE_MAPS, rows: Array.from({ length: 168 }, () => ({})), native_artifact: input })));
  const result = await f.run({ nativeAudit: path }); assert.equal(result.status, 'INCOMPLETE'); assert.equal(f.count.native, 0); assert.equal(f.count.make, 0);
  assert.ok(result.failures.length);
});
test('coverage refuses missing/duplicate/out-of-order frame credit while summary keeps two pixel domains', () => {
  const rows = Array.from({ length: 168 }, (_, index) => ({ index, different_pixels: 0,
    exported_rgba_control: { rgba_different_pixels: 1, alpha_different_pixels: 0 }, screenshots: { original_bytes: 10, web_bytes: 12 } }));
  assert.equal(roomTitleCoverage(rows, 168).complete, true); assert.equal(roomTitleCoverage(rows, 167).complete, false);
  rows[167].index = 166; assert.equal(roomTitleCoverage(rows, 168).complete, false);
  assert.equal(roomTitleCoverage(rows.slice(0, 167), 168).all_raw_frames_exported, false);
  assert.deepEqual(summarizeRoomTitleRows(rows), { frames: 168, equal: 168, different_pixels: 0,
    exported_rgba_control_equal: 0, exported_rgba_control_different_pixels: 168, alpha_different_pixels: 0 });
});
