import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join, dirname } from 'node:path';
import { deflateSync } from 'node:zlib';
import { createEvidenceBudget, digest, verifySavedPictures } from '../tools/rop-audit/rop1-parity-evidence.mjs';
import { verifyRoomTitleEvidence, deriveRoomTitleSymbols } from '../tools/rop-audit/rop1-room-title-evidence.mjs';

const MAPS = [0, 7, 15, 17, 24, 29, 34];
const APK = 'f59c1a42021bb78f36ab18706e0c29796f748ec5b1a0f70cfc348fc4e63a846a';
const GUEST = 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930';
const VFS = '5d4c04ceb8f6e5c1ae6ce1285ace93cb557003ca0f34ab51475ddfa394697c6b';
const ZERO = '0'.repeat(64);
function crc(bytes) { let n = 0xffffffff; for (const b of bytes) { n ^= b; for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0); } return (n ^ 0xffffffff) >>> 0; }
function png(rgba) {
  function chunk(name, data) { const out = Buffer.alloc(data.length + 12); out.writeUInt32BE(data.length); out.write(name, 4); data.copy(out, 8); out.writeUInt32BE(crc(out.subarray(4, 8 + data.length)), 8 + data.length); return out; }
  const header = Buffer.alloc(13); header.writeUInt32BE(240); header.writeUInt32BE(400, 4); header[8] = 8; header[9] = 6;
  const scan = Buffer.alloc(400 * 961); for (let y = 0; y < 400; y++) rgba.copy(scan, y * 961 + 1, y * 960, (y + 1) * 960);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', deflateSync(scan)), chunk('IEND', Buffer.alloc(0))]);
}
function expanded(raw) { const rgba = Buffer.alloc(384000); for (let p = 0; p < 96000; p++) { const v = raw.readUInt16LE(p * 2), q = p * 4; rgba[q] = Math.round((v >>> 11) * 255 / 31); rgba[q + 1] = Math.round(((v >>> 5) & 63) * 255 / 63); rgba[q + 2] = Math.round((v & 31) * 255 / 31); rgba[q + 3] = 255; } return rgba; }
function exactRepresentation() { return { rgba_different_pixels: 0, rgb565_different_pixels: 0, alpha_different_pixels: 0, rgba_max_channel_delta: 0, difference_bounds: null, native_canonical_expansion_mismatches: 0, opaque_pair: true, classification: 'EXACT_RGBA8', cursor_contamination: 'NOT_ASSESSED', physical_display: 'NOT_PROVEN', full_pack_parity: 'NOT_PROVEN' }; }

/** Entirely synthetic call/state/pixel receipts; only saved original ELF metadata
 * is copied as parser input. No guest, game, Canvas or browser executes. */
export function buildSyntheticRoomTitleFixture(t) {
  const temporary = mkdtempSync(join(tmpdir(), 'rop-room-title-saved-')), directory = resolve(temporary, 'pixel-room-title'), capsule = resolve(directory, 'result.json.d'); mkdirSync(capsule, { recursive: true });
  t.after(() => rmSync(temporary, { recursive: true, force: true }));
  const root = resolve(temporary, 'source-tree'), resultPath = resolve(directory, 'result.json');
  const guestBytes = readFileSync(resolve('.analysis/rop4/native/libroomofprey1.arm32')), metadata = deriveRoomTitleSymbols(guestBytes);
  const source = { fingerprint: digest('synthetic source epoch'), version: 1, pack: 1, head: '1'.repeat(40), tracked_diff_sha256: ZERO, untracked_sha256: ZERO, untracked_files: [], ignored_inputs_sha256: ZERO, ignored_input_files: 0 };
  const manifestPins = [];
  function admit(path, bytes, hash) { const pin = { path: resolve(root, path), bytes, sha256: hash }; manifestPins.push(pin); return pin; }
  const inputs = [admit('roomofprey1_64bit_v6.apk', 9377521, APK), admit('.analysis/rop4/native/libroomofprey1.arm32', guestBytes.length, GUEST), admit('public/assets/manifest.json', 2, digest('{}'))];
  const cpuPin = admit('tools/rop-audit/rop1_native_cpu.py', 1, digest('x')), nativeBinary = admit('.analysis/rop1/unicorn-runtime/unicorn/lib/unicorn.dll', 1, digest('n'));
  const pythonPin = admit('python/python.exe', 1, digest('e')); pythonPin.role = 'python';
  const runtime = { python: '3.14.7 synthetic metadata only', unicorn: '2.1.4', pyelftools: '0.33', files: { [cpuPin.path]: cpuPin.sha256, [nativeBinary.path]: nativeBinary.sha256 } };
  const canvasPackage = admit('.analysis/rop1/canvas-runtime/node_modules/@napi-rs/canvas/package.json', 1, digest('p')), canvasBinary = admit('.analysis/rop1/canvas-runtime/node_modules/@napi-rs/canvas-win32-x64-msvc/canvas.node', 1, digest('c'));
  const canvas = { node: 'v24.0.0', version: '1.0.9', files: { 'canvas/package.json': canvasPackage.sha256, 'canvas-win32-x64-msvc/canvas.node': canvasBinary.sha256 } };
  const native = { kind: 'original-arm-cpu-with-explicit-host-adapters', status: 'CALLS_RETURNED', error: null, apk_sha256: APK, guest_sha256: GUEST, vfs_sha256: VFS, runtime_before: structuredClone(runtime), runtime_after: structuredClone(runtime), outcomes: [], calls: [], observations: [], observed_calls: [], resource_reads: [], framebuffer_sha256: null };
  const fb = 0x30000000, rows = [], rawFrames = [], rgbaFrames = [], commands = [];
  function call(name, args = []) { native.calls.push({ name, args, at_ms: 100000, instruction_limit: 0, timeout_ms: 30000, elapsed_ms: 1, pc: 0x200ff000, lr: 0x200ff000, args_at_return: [0, 0, 0, 0], stack_tail: Array(16).fill(0) }); native.observations.push({ call: name, r0: 0 });
    commands.push(args.length ? { call: name, args: name === 'DM_FillRectRGB' ? [{ indirect: { symbol: '_lcdG' } }, ...args.slice(1)] : [...args] } : { call: name }); }
  function read(symbol, bytes) { const spec = { symbol, size: bytes.length }; native.observations.push({ read: spec, hex: bytes.toString('hex') }); commands.push({ read: spec }); }
  for (const name of ['AndroidInit_initGlobal', 'DM_Initialize', 'HF_Initialize', 'MainFrame_Initialize', 'loadCommon', 'loadGameEtc', 'Cursor_loadCursor', 'initSwitch']) call(name);
  const lcd = Buffer.alloc(84); lcd.writeUInt32LE(fb); [240, 400, 120, 200].forEach((v, i) => lcd.writeInt32LE(v, 0x44 + i * 4)); read('_lcdG', lcd);
  for (const watch of ['DM_FillRectAlphaRGB', 'GM_DrawEffect', 'DM_DrawLineRGB', 'Map_drawMapTitle']) { native.observations.push({ watch }); commands.push({ watch }); }
  native.observed_calls.push({ name: 'DM_FillRectAlphaRGB', args: Array(12).fill(0), return_to: metadata.functions.EvetMgr_drawMapTitle.code_offset + 4 });
  function writePinned(path, bytes) { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, bytes); return { path, bytes: bytes.length, sha256: digest(bytes) }; }
  for (const map of MAPS) { call('onMsgLoadMap', [map]); call('EventMgr_onFunctions', [28, 0]);
    for (let frame_index = 0; frame_index < 24; frame_index++) {
      const index = rows.length, counter = 23 - frame_index, label = `room-title-${map}-${frame_index}`; read('_mapTitleFrame', Buffer.from([counter])); call('DM_FillRectRGB', [fb, 0, 0, 240, 400, 112, 80, 144]); call('EvetMgr_drawMapTitle');
      const raw = Buffer.alloc(192000); raw.writeUInt16LE(index + 1); const rgba = expanded(raw), observation_index = native.observations.length;
      native.observations.push({ frame: label, width: 240, height: 400, format: 'RGB565LE', sha256: digest(raw), deflate_base64: deflateSync(raw).toString('base64') }); commands.push({ frame: label }); rawFrames.push(raw); rgbaFrames.push(rgba);
      const n = writePinned(resolve(capsule, `native-${index}.png`), png(rgba)), w = writePinned(resolve(capsule, `web-${index}.png`), png(rgba));
      rows.push({ index, label, map, frame_index, counter, title: counter > 0 ? { counter, text: 'synthetic title' } : null, different_pixels: 0, non_opaque_pixels: 0, max_component_delta: 0, bounds: null, bands: { top: 0, picture: 0, version: 0, prompt: 0, bottom: 0 }, first: [], native_sha256: digest(raw), rgba_sha256: digest(rgba), exported_rgba_control: exactRepresentation(),
        native_frame: { artifact: resolve(capsule, 'native.json'), observation_index, label, width: 240, height: 400, format: 'RGB565LE', raw_bytes: 192000, sha256: digest(raw) },
        screenshots: { index, label, map, frame_index, counter, width: 240, height: 400, original: n.path, original_bytes: n.bytes, original_sha256: n.sha256, web: w.path, web_bytes: w.bytes, web_sha256: w.sha256 } });
    } read('_mapTitleFrame', Buffer.from([255]));
  }
  native.framebuffer_sha256 = digest(rawFrames.at(-1));
  native.resource_reads = Array.from({ length: 108 }, (_, i) => ({ name: `synthetic-resource-${i}`, size: 4, sha256: digest(Buffer.from([i])), address: 0x30100000 + i * 8 }));
  const result = { schema_version: 1, pack: 1, audit_kind: 'room-title-component-full-counter-cycle', full_pack_parity: 'NOT_PROVEN', normal_route_parity: 'NOT_PROVEN', primary_pixel_domain: 'original-arm-rgb565le-vs-cpu-canvas-packed-rgb565',
    status: 'CHECKED_DOMAINS_MATCH', source_before: structuredClone(source), source_after: structuredClone(source), source_sealed: true, native_unchanged: true, screenshots_unchanged: true, raw_input_development_only: false, native_audit_parent: null, native_input_artifact: null, failures: [], all_shots: true, supplied_maps: [...MAPS],
    original_guest_admission_pin: inputs[1], original_guest_artifact: writePinned(resolve(capsule, 'original-guest.arm32'), guestBytes), input_pins_before: structuredClone(inputs), input_pins_after: structuredClone(inputs),
    runtime_before: structuredClone(runtime), runtime_after: structuredClone(runtime), canvas_runtime_before: structuredClone(canvas), canvas_runtime_after: structuredClone(canvas), software_canvas_runtime: structuredClone(canvas), canvas_runtime_unchanged: true, cleanup: { attempted: true, restored: true, error: null },
    rows, summary: { frames: 168, equal: 168, different_pixels: 0, exported_rgba_control_equal: 168, exported_rgba_control_different_pixels: 0, alpha_different_pixels: 0 }, capture_coverage: null,
    synthetic_services_injected: false, native_terminal_proven: true,
    web_recipe: { mode: 'direct-component-supplied-background', normal_earned_route: 'NOT_PROVEN', session_evaluate_and_queue: 'SUPPLIED_NOOP_RETURNS_EMPTY_ARRAY', session_pump: 'SUPPLIED_NOOP', map_entry: 'DIRECT_SESSION_ENTER_MAP_AT_COUNTER_23', title_counter: 'SUPPLIED_SNAPSHOT_23_MINUS_FRAME_INDEX', renderer: { screen: 'scene', map: null, overlay: { color: 'rgb(112,80,144)', opacity: 1 } }, clock_ms: 100000, counter_values: Array.from({ length: 24 }, (_, i) => 23 - i), post_cycle_counter: -1 } };
  result.cleanup = { status: 'OBSERVED_GLOBALS_RESTORED', global_keys: ['document', 'Image', 'createImageBitmap', 'fetch'], settle_calls_completed: 168, restore_attempted: true, restore_returned: true, descriptor_identity_compared: true, global_descriptors_restored: true, errors: [] };
  function coverage() { result.capture_coverage = { expected_frames: 168, observed_frames: 168, expected_indices: Array.from({ length: 168 }, (_, i) => i), exported_indices: Array.from({ length: 168 }, (_, i) => i), screenshot_pairs: 168, png_files: 336, png_bytes: result.rows.reduce((n, r) => n + r.screenshots.original_bytes + r.screenshots.web_bytes, 0), complete: true, all_raw_frames_exported: true }; }
  function saveNative() { result.native_artifact = writePinned(resolve(capsule, 'native.json'), Buffer.from(JSON.stringify(native))); return result.native_artifact; }
  function saveResult() { writeFileSync(resultPath, JSON.stringify(result)); }
  function replacePng(index, side, bytes) { const row = result.rows[index], pin = writePinned(row.screenshots[side], bytes); row.screenshots[side + '_bytes'] = pin.bytes; row.screenshots[side + '_sha256'] = pin.sha256; coverage(); }
  saveNative();
  const stdin = writePinned(resolve(capsule, 'stdin.bin'), Buffer.from(JSON.stringify({ commands }))), stdout = writePinned(resolve(capsule, 'stdout.bin'), Buffer.from(JSON.stringify({ output: result.native_artifact.path, status: 'CALLS_RETURNED', error: null, outcomes: [], resource_reads: native.resource_reads.length }))), stderr = writePinned(resolve(capsule, 'stderr.bin'), Buffer.alloc(0));
  result.native_terminal = { kind: 'original-arm-room-title-child-terminal-v1', policy: 'suite-owned-child-no-local-relaunch', argv: [pythonPin.path, cpuPin.path, '--root', root, '--job-stdin', '--output', result.native_artifact.path], exit_code: 0, signal: null, error: null, errors: [], timeout: false, overflow: false, stdin_finished: true, stdout_eof: true, stderr_eof: true, close_observed: true, full_raw: true, received_bytes: { stdout: stdout.bytes, stderr: stderr.bytes }, retained_bytes: { stdout: stdout.bytes, stderr: stderr.bytes }, raw: { stdin, stdout, stderr } };
  coverage(); saveResult();
  return { directory, root, result, source, runtime, manifestPins, native, rawFrames, rgbaFrames, resultPath, saveNative, saveResult, replacePng, png, coverage, metadata };
}
function verify(f, options = {}) { return verifyRoomTitleEvidence(f.result, f.directory, undefined, createEvidenceBudget(), { expectedRuntime: f.runtime, source: f.source, manifestPins: f.manifestPins, ...options }); }

test('room title saved: exact 168-frame synthetic component chain verifies without executing a game', t => {
  const f = buildSyntheticRoomTitleFixture(t), out = verify(f); assert.equal(out.frames, 168); assert.equal(out.all_frames_independently_verified, true); assert.equal(out.input_counts.commands, 706); assert.equal(out.input_counts.calls, 358); assert.equal(out.input_counts.counter_reads, 175); assert.equal(out.normal_route_parity, 'NOT_PROVEN'); assert.equal(out.full_pack_parity, 'NOT_PROVEN'); assert.equal(out.nested_watch_frame_binding, 'NOT_RECORDED_NO_COMMAND_INDEX'); assert.equal(out.instruction_trace, 'NOT_PROVEN');
});

for (const [name, value] of [
  ['small LR register', 4],
  ['internal LR register', 0x10034d48],
  ['unclassified LR register', 0xdeadbeef],
]) test('room title saved positive observed ' + name + ' is not an instruction trace', t => {
  const f = buildSyntheticRoomTitleFixture(t); f.native.calls[0].lr = value; f.saveNative();
  const out = verify(f); assert.equal(out.frames, 168); assert.equal(out.instruction_trace, 'NOT_PROVEN'); assert.equal(out.full_pack_parity, 'NOT_PROVEN');
});
test('room title saved: non-applicable kind has no component credit', () => assert.deepEqual(verifyRoomTitleEvidence({ audit_kind: 'other' }), { applicable: false, all_frames_independently_verified: false }));
for (const [name, mutation] of [
  ['source after drift', f => f.result.source_after.fingerprint = ZERO],
  ['missing source admission', f => f.source = null],
  ['missing CPU admission', f => f.runtime = undefined],
  ['omitted runtime member', f => delete f.result.runtime_before.files[Object.keys(f.runtime.files)[0]]],
  ['unadmitted Canvas binary', f => f.manifestPins = f.manifestPins.filter(p => !p.path.endsWith('.node'))],
  ['Canvas after drift', f => f.result.canvas_runtime_after.node = 'v1.0.0'],
  ['duplicate admission', f => f.manifestPins.push(f.manifestPins[0])],
  ['Windows case alias admission', f => f.manifestPins.push({ ...f.manifestPins[0], path: f.manifestPins[0].path.toUpperCase() })],
  ['wrong APK', f => f.result.input_pins_before[0].sha256 = ZERO],
  ['raw-input development', f => f.result.raw_input_development_only = true],
  ['parent reuse', f => f.result.native_audit_parent = {}],
  ['cleanup not attempted', f => f.result.cleanup.restore_attempted = false],
  ['cleanup restoration failed', f => f.result.cleanup.global_descriptors_restored = false],
  ['cleanup error', f => f.result.cleanup.errors = [{ phase: 'restore', error: 'failure' }]],
  ['missing all-shots', f => delete f.result.all_shots],
  ['wrong map ordering', f => f.result.supplied_maps.reverse()],
  ['hidden normal-route promotion', f => f.result.normal_route_parity = 'PROVEN'],
  ['hidden full-pack promotion', f => f.result.full_pack_parity = 'PROVEN'],
  ['supplied recipe omitted', f => delete f.result.web_recipe],
  ['supplied counter recipe changed', f => f.result.web_recipe.counter_values[0] = 22],
  ['synthetic services admitted', f => f.result.synthetic_services_injected = true],
  ['wrong guest seal', f => f.result.original_guest_artifact.sha256 = ZERO],
]) test('room title saved rejects ' + name, t => { const f = buildSyntheticRoomTitleFixture(t); mutation(f); assert.throws(() => verify(f)); });
for (const [name, mutation] of [
  ['missing raw frame', f => f.native.observations.splice(18, 1)],
  ['call permutation', f => [f.native.calls[0], f.native.calls[1]] = [f.native.calls[1], f.native.calls[0]]],
  ['counter start forged', f => f.native.observations[15].hex = '16'],
  ['counter final not exhausted', f => f.native.observations[111].hex = '00'],
  ['call limit changed', f => f.native.calls[0].timeout_ms = 0],
  ['receipt R0 disagreement', f => f.native.calls[0].args_at_return[0] = 1],
  ['return trampoline changed', f => f.native.calls[0].pc++],
  ['invalid observed LR u32', f => f.native.calls[0].lr = 0x100000000],
  ['invalid stack word', f => f.native.calls[0].stack_tail[0] = 4294967296],
  ['extra command', f => f.native.observations.push({ clock_ms: 100000 })],
  ['stale raw hash', f => f.native.observations[18].sha256 = ZERO],
  ['trailing compressed frame bytes', f => { const o = f.native.observations[18]; o.deflate_base64 = Buffer.concat([Buffer.from(o.deflate_base64, 'base64'), Buffer.from([0])]).toString('base64'); }],
  ['wrong final framebuffer', f => f.native.framebuffer_sha256 = ZERO],
  ['nested hook outside original caller', f => f.native.observed_calls[0].return_to = 0],
  ['empty resource receipt ledger', f => f.native.resource_reads = []],
  ['resource extra field', f => f.native.resource_reads[0].unexpected = 1],
  ['resource name control character', f => f.native.resource_reads[0].name = 'bad\nname'],
  ['resource size boolean', f => f.native.resource_reads[0].size = true],
  ['resource hash invalid', f => f.native.resource_reads[0].sha256 = 'x'],
  ['resource address outside allocator', f => f.native.resource_reads[0].address = 0x40000000],
]) test('room title saved rejects native ' + name, t => { const f = buildSyntheticRoomTitleFixture(t); mutation(f); f.saveNative(); assert.throws(() => verify(f)); });
for (const [name, mutation] of [
  ['row permutation', f => [f.result.rows[0], f.result.rows[1]] = [f.result.rows[1], f.result.rows[0]]],
  ['missing PNG pair', f => delete f.result.rows[0].screenshots],
  ['stale PNG path', f => f.result.rows[0].screenshots.web = f.result.rows[1].screenshots.web],
  ['PNG SHA forged', f => f.result.rows[0].screenshots.original_sha256 = ZERO],
  ['wrong raw observation reference', f => f.result.rows[0].native_frame.observation_index++],
  ['visible zero-counter title', f => f.result.rows[23].title = { counter: 0, text: 'synthetic title' }],
  ['missing active title', f => f.result.rows[0].title = null],
  ['native expansion forged', f => { const rgba = Buffer.from(f.rgbaFrames[0]); rgba[2]++; f.replacePng(0, 'original', f.png(rgba)); }],
  ['primary metric forged', f => f.result.rows[0].different_pixels = 1],
  ['status forged', f => f.result.status = 'DIFFERENCES_FOUND'],
  ['summary forged', f => f.result.summary.frames = 167],
  ['coverage incomplete', f => f.result.capture_coverage.complete = false],
]) test('room title saved rejects picture ' + name, t => { const f = buildSyntheticRoomTitleFixture(t); mutation(f); assert.throws(() => verify(f)); });
for (const [name, mutation] of [
  ['missing proof', f => f.result.native_terminal_proven = false],
  ['missing terminal', f => f.result.native_terminal = null],
  ['wrong Python executable', f => f.result.native_terminal.argv[0] = resolve(f.root, 'unadmitted.exe')],
  ['wrong backend', f => f.result.native_terminal.argv[1] = resolve(f.root, 'wrong.py')],
  ['nonzero exit', f => f.result.native_terminal.exit_code = 1],
  ['overflow', f => f.result.native_terminal.overflow = true],
  ['stdin unfinished', f => f.result.native_terminal.stdin_finished = false],
  ['stdout unclosed', f => f.result.native_terminal.stdout_eof = false],
  ['stderr unclosed', f => f.result.native_terminal.stderr_eof = false],
  ['close unobserved', f => f.result.native_terminal.close_observed = false],
  ['retained byte mismatch', f => f.result.native_terminal.retained_bytes.stdout++],
  ['stdin pin forged', f => f.result.native_terminal.raw.stdin.sha256 = ZERO],
]) test('room title saved rejects terminal ' + name, t => { const f = buildSyntheticRoomTitleFixture(t); mutation(f); assert.throws(() => verify(f)); });
test('room title saved positive RGBA low bits stay visible despite primary RGB565 equality', t => {
  const f = buildSyntheticRoomTitleFixture(t), rgba = Buffer.from(f.rgbaFrames[0]); rgba[0] = 1; f.replacePng(0, 'web', f.png(rgba)); f.result.rows[0].rgba_sha256 = digest(rgba);
  f.result.rows[0].exported_rgba_control = { ...exactRepresentation(), rgba_different_pixels: 1, rgba_max_channel_delta: 1, difference_bounds: [0, 0, 0, 0], classification: 'SAME_RGB565_BUCKET_RGBA8_DIFFERENCE' };
  f.result.summary.exported_rgba_control_equal = 167; f.result.summary.exported_rgba_control_different_pixels = 1;
  const out = verify(f); assert.equal(out.rgb565_different_frame_pixels, 0); assert.equal(out.rgba_different_frame_pixels, 1); assert.equal(f.result.status, 'CHECKED_DOMAINS_MATCH');
});
test('room title saved positive cross-bucket difference rederives bounds bands summary and status', t => {
  const f = buildSyntheticRoomTitleFixture(t), rgba = Buffer.from(f.rgbaFrames[0]); rgba[0] = 8; f.replacePng(0, 'web', f.png(rgba));
  Object.assign(f.result.rows[0], { rgba_sha256: digest(rgba), different_pixels: 1, max_component_delta: 1, bounds: [0, 0, 0, 0], bands: { top: 1, picture: 0, version: 0, prompt: 0, bottom: 0 }, first: [{ x: 0, y: 0, expected565: 1, actual565: 2049, delta: 1 }] });
  f.result.rows[0].exported_rgba_control = { ...exactRepresentation(), rgba_different_pixels: 1, rgb565_different_pixels: 1, rgba_max_channel_delta: 8, difference_bounds: [0, 0, 0, 0], classification: 'UNCLASSIFIED_RGBA8_DIFFERENCE' };
  Object.assign(f.result.summary, { equal: 167, different_pixels: 1, exported_rgba_control_equal: 167, exported_rgba_control_different_pixels: 1 }); f.result.status = 'DIFFERENCES_FOUND';
  const out = verify(f); assert.equal(out.rgb565_different_frame_pixels, 1); assert.equal(out.rgba_different_frame_pixels, 1);
});
test('room title saved independently checks supplied picture receipt rather than trusting it', t => { const f = buildSyntheticRoomTitleFixture(t), budget = createEvidenceBudget(), pictures = verifySavedPictures(f.result, f.directory, budget); pictures.shots[0].rgba_different_pixels++; assert.throws(() => verifyRoomTitleEvidence(f.result, f.directory, pictures, budget, { expectedRuntime: f.runtime, source: f.source, manifestPins: f.manifestPins })); });
test('room title saved finite wall budget rejects before reading artifacts', t => { const f = buildSyntheticRoomTitleFixture(t), budget = createEvidenceBudget(); budget.started -= 60001; assert.throws(() => verifyRoomTitleEvidence(f.result, f.directory, undefined, budget, { expectedRuntime: f.runtime, source: f.source, manifestPins: f.manifestPins }), /time budget/); });
