// Independent saved files only. Never import a worker, game, Canvas, CPU or probe.
import assert from 'node:assert/strict';
import { lstatSync } from 'node:fs';
import { resolve, dirname, relative, isAbsolute, sep } from 'node:path';
import { inflateSync } from 'node:zlib';
import { createEvidenceBudget, containedFile, readEvidence, digest, decodePng, verifySavedPictures, analyzeRgb565Representation } from './rop1-parity-evidence.mjs';
import { deriveNormalNativeSymbols } from './rop1-normal-elf-metadata.mjs';

const APK = 'f59c1a42021bb78f36ab18706e0c29796f748ec5b1a0f70cfc348fc4e63a846a';
const GUEST = 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930';
const VFS = '5d4c04ceb8f6e5c1ae6ce1285ace93cb557003ca0f34ab51475ddfa394697c6b';
const HASH = /^[0-9a-f]{64}$/;
const BASE = 0x10000000, RETURN = 0x200ff000;
const MAPS = Object.freeze([0, 7, 15, 17, 24, 29, 34]);
const BOOT = Object.freeze(['AndroidInit_initGlobal', 'DM_Initialize', 'HF_Initialize', 'MainFrame_Initialize', 'loadCommon', 'loadGameEtc', 'Cursor_loadCursor', 'initSwitch']);
const WATCH = Object.freeze(['DM_FillRectAlphaRGB', 'GM_DrawEffect', 'DM_DrawLineRGB', 'Map_drawMapTitle']);
const FUNCTIONS = Object.freeze([...BOOT, ...WATCH, 'onMsgLoadMap', 'EventMgr_onFunctions', 'DM_FillRectRGB', 'EvetMgr_drawMapTitle']);
const GLOBALS = Object.freeze({ _lcdG: 84, _mapTitleFrame: 1 });
const FRAME_BYTES = 192000, PNG_CAP = 8 * 1024 * 1024;
const WEB_RECIPE = { mode: 'direct-component-supplied-background', normal_earned_route: 'NOT_PROVEN', session_evaluate_and_queue: 'SUPPLIED_NOOP_RETURNS_EMPTY_ARRAY', session_pump: 'SUPPLIED_NOOP', map_entry: 'DIRECT_SESSION_ENTER_MAP_AT_COUNTER_23', title_counter: 'SUPPLIED_SNAPSHOT_23_MINUS_FRAME_INDEX', renderer: { screen: 'scene', map: null, overlay: { color: 'rgb(112,80,144)', opacity: 1 } }, clock_ms: 100000, counter_values: Array.from({ length: 24 }, (_, i) => 23 - i), post_cycle_counter: -1 };
const uint = n => Number.isSafeInteger(n) && n >= 0 && n <= 0xffffffff;
const integer = (n, min = 0, max = Number.MAX_SAFE_INTEGER) => assert.ok(Number.isSafeInteger(n) && n >= min && n <= max, 'Room-title bounded integer');
const keys = (o, names, message) => { assert.ok(o && typeof o === 'object' && !Array.isArray(o), message); assert.deepEqual(Object.keys(o).sort(), [...names].sort(), message); };
const inside = (base, path) => { const p = relative(base, path); return p && !isAbsolute(p) && p !== '..' && !p.startsWith('..' + sep); };
const identity = path => process.platform === 'win32' ? resolve(path).toLowerCase() : resolve(path);
function checkpoint(b) { assert.ok(Date.now() - b.started <= b.limits.wall_ms, 'Room-title saved verification time budget'); }
function saved(b, directory, pin, cap = 64 * 1024 * 1024) {
  checkpoint(b); assert.ok(pin && typeof pin.path === 'string'); assert.match(pin.sha256, HASH); integer(pin.bytes, 0, cap);
  const path = containedFile(directory, pin.path), size = lstatSync(path).size;
  if (!b.files.has(path)) { assert.ok(b.files.size < b.limits.files && b.raw_bytes + size <= b.limits.raw_bytes, 'Room-title cumulative evidence budget'); b.files.set(path, size); b.raw_bytes += size; }
  const read = readEvidence(directory, path, pin.sha256, cap); assert.equal(read.bytes.length, pin.bytes, 'Room-title saved bytes'); checkpoint(b); return read;
}
function png(b, bytes) {
  checkpoint(b); const hash = digest(bytes), cached = b.decoded.get(hash);
  if (cached) { b.decode_cache_hits++; return cached; }
  assert.ok(bytes.length >= 24); const extent = bytes.readUInt32BE(16) * bytes.readUInt32BE(20) * 4;
  assert.ok(Number.isSafeInteger(extent) && b.decoded_bytes + extent <= b.limits.decoded_bytes, 'Room-title decoded budget');
  const out = decodePng(bytes); b.decoded_bytes += extent; b.decoded.set(hash, out); checkpoint(b); return out;
}
function manifestIndex(pins) {
  assert.ok(Array.isArray(pins) && pins.length > 0 && pins.length <= 20000, 'Complete original admission required'); const out = new Map();
  for (const p of pins) { assert.ok(p && typeof p.path === 'string' && isAbsolute(p.path)); integer(p.bytes); assert.match(p.sha256, HASH);
    const path = identity(p.path); assert.ok(!out.has(path), 'Duplicate room-title admission path'); out.set(path, p); }
  return out;
}
function admitted(pin, inventory) { assert.ok(pin && typeof pin.path === 'string'); const p = inventory.get(identity(pin.path)); assert.ok(p, 'Room-title absent admission');
  assert.equal(pin.bytes, p.bytes, 'Room-title admitted bytes'); assert.equal(pin.sha256, p.sha256, 'Room-title admitted SHA'); return p; }

/** Parse only the already saved, hash-pinned original ELF. The normal parser
 * validates all ELF header/table/load metadata first; no native instructions
 * are loaded or executed. Additional exact named definitions are read here. */
export function deriveRoomTitleSymbols(bytes) {
  assert.equal(digest(bytes), GUEST, 'Original Pack1 ELF required'); const common = deriveNormalNativeSymbols(bytes);
  const shoff = bytes.readUInt32LE(32), shnum = bytes.readUInt16LE(48), phoff = bytes.readUInt32LE(28), phnum = bytes.readUInt16LE(44);
  const sections = Array.from({ length: shnum }, (_, i) => { const a = shoff + i * 40; return { type: bytes.readUInt32LE(a + 4), flags: bytes.readUInt32LE(a + 8), address: bytes.readUInt32LE(a + 12), offset: bytes.readUInt32LE(a + 16), size: bytes.readUInt32LE(a + 20), link: bytes.readUInt32LE(a + 24), entry: bytes.readUInt32LE(a + 36) }; });
  const loads = Array.from({ length: phnum }, (_, i) => { const a = phoff + i * 32; return { type: bytes.readUInt32LE(a), offset: bytes.readUInt32LE(a + 4), address: bytes.readUInt32LE(a + 8), file: bytes.readUInt32LE(a + 16), memory: bytes.readUInt32LE(a + 20), flags: bytes.readUInt32LE(a + 24) }; }).filter(p => p.type === 1);
  const wanted = new Set([...FUNCTIONS, ...Object.keys(GLOBALS)]), definitions = new Map();
  for (const table of sections.filter(s => s.type === 2 || s.type === 11)) {
    assert.equal(table.entry, 16); assert.equal(table.size % 16, 0); const strings = sections[table.link]; assert.equal(strings.type, 3); const seen = new Set();
    for (let p = table.offset; p < table.offset + table.size; p += 16) {
      const n = bytes.readUInt32LE(p); assert.ok(n < strings.size); const start = strings.offset + n, end = bytes.indexOf(0, start);
      assert.ok(end >= start && end < strings.offset + strings.size && end - start <= 2048); const name = bytes.toString('utf8', start, end), section = bytes.readUInt16LE(p + 14);
      if (!wanted.has(name) || !section || section >= 0xff00) continue;
      assert.ok(section < sections.length && !seen.has(name), 'Distinct exact title symbol'); seen.add(name);
      const record = { offset: bytes.readUInt32LE(p + 4), size: bytes.readUInt32LE(p + 8), type: bytes[p + 12] & 15, section_index: section };
      if (definitions.has(name)) assert.deepEqual(record, definitions.get(name), 'Conflicting title symbol'); else definitions.set(name, record);
    }
  }
  const functions = {}, globals = {};
  for (const name of wanted) {
    const r = definitions.get(name); assert.ok(r, 'Missing room-title symbol ' + name); const code = FUNCTIONS.includes(name), s = sections[r.section_index], offset = code ? r.offset - (r.offset & 1) : r.offset;
    assert.equal(r.type, code ? 2 : 1); assert.ok(r.size >= (code ? 1 : GLOBALS[name])); assert.ok(s.flags & 2);
    assert.ok(offset >= s.address && offset + r.size <= s.address + s.size, 'Title symbol section extent');
    assert.ok(loads.some(p => offset >= p.address && offset + r.size <= p.address + p.memory && (p.flags & (code ? 1 : 2))), 'Title symbol mapped extent');
    if (code) { assert.equal(s.type, 1); assert.ok(s.flags & 4); assert.equal(offset % (r.offset & 1 ? 2 : 4), 0); }
    else assert.ok([1, 8].includes(s.type));
    if (s.type === 1) assert.ok(loads.some(p => offset >= p.address && offset + r.size <= p.address + p.file && s.offset + offset - s.address === p.offset + offset - p.address), 'Title symbol file extent');
    (code ? functions : globals)[name] = { address: BASE + r.offset, code_offset: offset, size: r.size, section_index: r.section_index };
  }
  return { schema: 'rop1-room-title-symbols-v1', guest_sha256: common.guest_sha256, guest_bytes: common.guest_bytes, base: BASE, functions, globals };
}

function nativeProtocol(native, metadata, runtime, b) {
  assert.equal(native.kind, 'original-arm-cpu-with-explicit-host-adapters'); assert.equal(native.status, 'CALLS_RETURNED'); assert.equal(native.error, null);
  assert.equal(native.apk_sha256, APK); assert.equal(native.guest_sha256, GUEST); assert.equal(native.vfs_sha256, VFS);
  assert.ok(runtime, 'Independent CPU runtime admission required'); assert.deepEqual(native.runtime_before, runtime); assert.deepEqual(native.runtime_after, runtime);
  assert.deepEqual(native.outcomes, []); assert.equal(native.observations.length, 706); assert.equal(native.calls.length, 358);
  let at = 0, ca = 0, reads = 0; const frames = [];
  function call(name, args = []) {
    checkpoint(b); const o = native.observations[at++]; keys(o, ['call', 'r0'], 'Exact title call observation'); assert.equal(o.call, name); assert.ok(uint(o.r0));
    const r = native.calls[ca++]; assert.ok(r); assert.equal(r.name, name); assert.deepEqual(r.args, args); assert.equal(r.at_ms, 100000);
    assert.equal(r.instruction_limit, 0); assert.equal(r.timeout_ms, 30000); assert.equal(r.pc, RETURN);
    // Backend.call seeds LR with RETURN before execution, but saves the current
    // LR afterwards. Its completion contract is PC==RETURN, not LR invariance.
    assert.ok(uint(r.lr), 'Observed room-title return LR must be u32');
    assert.ok(Number.isFinite(r.elapsed_ms) && r.elapsed_ms >= 0); assert.ok(Array.isArray(r.args_at_return) && r.args_at_return.length === 4 && r.args_at_return.every(uint));
    assert.ok(Array.isArray(r.stack_tail) && r.stack_tail.length === 16 && r.stack_tail.every(uint)); assert.equal(r.args_at_return[0], o.r0);
  }
  function read(symbol, size) { const o = native.observations[at++]; keys(o, ['read', 'hex'], 'Exact title named read'); assert.deepEqual(o.read, { symbol, size }); assert.match(o.hex, new RegExp('^[0-9a-f]{' + size * 2 + '}$')); reads++; return Buffer.from(o.hex, 'hex'); }
  BOOT.forEach(name => call(name)); const lcd = read('_lcdG', 84), fb = lcd.readUInt32LE();
  assert.ok(fb >= 0x30000000 && fb + FRAME_BYTES <= 0x34000000, 'Actual LCD framebuffer heap extent');
  assert.deepEqual([0x44, 0x48, 0x4c, 0x50].map(p => lcd.readInt32LE(p)), [240, 400, 120, 200]);
  for (const name of WATCH) { const o = native.observations[at++]; keys(o, ['watch'], 'Exact title watch'); assert.equal(o.watch, name); }
  for (const map of MAPS) {
    call('onMsgLoadMap', [map]); call('EventMgr_onFunctions', [28, 0]);
    for (let frame_index = 0; frame_index < 24; frame_index++) {
      assert.equal(read('_mapTitleFrame', 1).readInt8(), 23 - frame_index, 'Actual title counter sequence');
      call('DM_FillRectRGB', [fb, 0, 0, 240, 400, 112, 80, 144]); call('EvetMgr_drawMapTitle');
      const observation_index = at, o = native.observations[at++], label = `room-title-${map}-${frame_index}`;
      keys(o, ['frame', 'width', 'height', 'format', 'sha256', 'deflate_base64'], 'Exact title raw frame'); assert.equal(o.frame, label); assert.deepEqual([o.width, o.height, o.format], [240, 400, 'RGB565LE']);
      assert.match(o.sha256, HASH); assert.equal(typeof o.deflate_base64, 'string'); assert.ok(o.deflate_base64.length > 0 && o.deflate_base64.length <= 1024 * 1024);
      const packed = Buffer.from(o.deflate_base64, 'base64'); assert.equal(packed.toString('base64'), o.deflate_base64, 'Canonical title compressed wire');
      const raw = inflateSync(packed, { maxOutputLength: FRAME_BYTES, info: true }); assert.equal(raw.engine.bytesWritten, packed.length, 'Trailing title compressed bytes');
      assert.equal(raw.buffer.length, FRAME_BYTES); assert.equal(digest(raw.buffer), o.sha256, 'Raw title framebuffer SHA');
      frames.push({ index: frames.length, map, frame_index, counter: 23 - frame_index, label, observation_index, raw: raw.buffer });
    }
    assert.equal(read('_mapTitleFrame', 1).readInt8(), -1, 'Actual title exhausted counter');
  }
  assert.equal(at, 706); assert.equal(ca, 358); assert.equal(reads, 176); assert.equal(native.framebuffer_sha256, digest(frames.at(-1).raw));
  assert.ok(Array.isArray(native.observed_calls) && native.observed_calls.length > 0 && native.observed_calls.length <= 100000);
  const owner = metadata.functions.EvetMgr_drawMapTitle;
  for (const o of native.observed_calls) { keys(o, ['name', 'args', 'return_to'], 'Exact title nested watcher'); assert.ok(WATCH.includes(o.name));
    assert.ok(Array.isArray(o.args) && o.args.length === 12 && o.args.every(uint)); assert.ok(uint(o.return_to));
    const pc = o.return_to - (o.return_to & 1); assert.ok(pc >= owner.code_offset && pc < owner.code_offset + owner.size, 'Title nested watcher original caller extent'); }
  checkpoint(b); return { frames, counts: { commands: at, calls: ca, named_reads: reads, counter_reads: 175, watches: 4, frames: 168, nested_watch_records: native.observed_calls.length } };
}

// Explicit independent stdin grammar, not an import/re-run of worker recipes.
function inputCommands() {
  const out = BOOT.map(call => ({ call })); out.push({ read: { symbol: '_lcdG', size: 84 } }); WATCH.forEach(watch => out.push({ watch }));
  for (const map of MAPS) { out.push({ call: 'onMsgLoadMap', args: [map] }, { call: 'EventMgr_onFunctions', args: [28, 0] });
    for (let frame = 0; frame < 24; frame++) out.push({ read: { symbol: '_mapTitleFrame', size: 1 } }, { call: 'DM_FillRectRGB', args: [{ indirect: { symbol: '_lcdG' } }, 0, 0, 240, 400, 112, 80, 144] }, { call: 'EvetMgr_drawMapTitle' }, { frame: `room-title-${map}-${frame}` });
    out.push({ read: { symbol: '_mapTitleFrame', size: 1 } }); }
  return out;
}

function compareRaw(raw, rgba) {
  let different = 0, nonOpaque = 0, max = 0; const bounds = [240, 400, -1, -1], bands = { top: 0, picture: 0, version: 0, prompt: 0, bottom: 0 }, first = [];
  for (let p = 0; p < 96000; p++) { const a = raw.readUInt16LE(p * 2), q = p * 4, c = ((rgba[q] >> 3) << 11) | ((rgba[q + 1] >> 2) << 5) | (rgba[q + 2] >> 3);
    if (rgba[q + 3] !== 255) nonOpaque++; if (a === c && rgba[q + 3] === 255) continue; different++;
    const x = p % 240, y = Math.floor(p / 240), delta = Math.max(Math.abs((a >>> 11) - (c >>> 11)), Math.abs(((a >>> 5) & 63) - ((c >>> 5) & 63)), Math.abs((a & 31) - (c & 31)));
    max = Math.max(max, delta); bounds[0] = Math.min(bounds[0], x); bounds[1] = Math.min(bounds[1], y); bounds[2] = Math.max(bounds[2], x); bounds[3] = Math.max(bounds[3], y);
    bands[y < 75 ? 'top' : y < 245 ? 'picture' : y < 285 ? 'version' : y < 330 ? 'prompt' : 'bottom']++; if (first.length < 6) first.push({ x, y, expected565: a, actual565: c, delta });
  }
  return { different_pixels: different, non_opaque_pixels: nonOpaque, max_component_delta: max, bounds: different ? bounds : null, bands, first, native_sha256: digest(raw), rgba_sha256: digest(rgba) };
}

/** Caller must already bind the independent full runtime/source inventory.
 * This accepts only the newly preserved fresh fixed 168-frame component domain.
 * Legacy claims lacking the raw PNG/call/admission/cleanup chain fail closed. */
export function verifyRoomTitleEvidence(result, directory, pictures, budget = createEvidenceBudget(), { expectedRuntime, source, manifestPins } = {}) {
  if (result.audit_kind !== 'room-title-component-full-counter-cycle') return { applicable: false, all_frames_independently_verified: false };
  checkpoint(budget); assert.equal(result.schema_version, 1); assert.equal(result.pack, 1); assert.equal(result.full_pack_parity, 'NOT_PROVEN'); assert.equal(result.normal_route_parity, 'NOT_PROVEN');
  assert.ok(['CHECKED_DOMAINS_MATCH', 'DIFFERENCES_FOUND'].includes(result.status), 'Complete room-title result required');
  assert.ok(source && typeof source.fingerprint === 'string'); assert.match(source.fingerprint, HASH); assert.equal(source.version, 1); assert.equal(source.pack, 1);
  assert.deepEqual(result.source_before, source); assert.deepEqual(result.source_after, source); assert.equal(result.source_sealed, true);
  assert.equal(result.native_unchanged, true); assert.equal(result.screenshots_unchanged, true); assert.equal(result.raw_input_development_only, false);
  assert.equal(result.native_audit_parent, null); assert.equal(result.native_input_artifact, null); assert.deepEqual(result.failures, []); assert.equal(result.all_shots, true);
  assert.equal(result.synthetic_services_injected, false); assert.deepEqual(result.web_recipe, WEB_RECIPE, 'Supplied component recipe must remain explicit');
  assert.equal(result.primary_pixel_domain, 'original-arm-rgb565le-vs-cpu-canvas-packed-rgb565'); assert.deepEqual(result.supplied_maps, MAPS);
  const inventory = manifestIndex(manifestPins); admitted(result.original_guest_admission_pin, inventory); assert.equal(result.original_guest_admission_pin.sha256, GUEST);
  const root = resolve(dirname(result.original_guest_admission_pin.path), '../../..');
  const expectedInputs = ['roomofprey1_64bit_v6.apk', '.analysis/rop4/native/libroomofprey1.arm32', 'public/assets/manifest.json'].map(p => { const pin = inventory.get(identity(resolve(root, p))); return pin && { path: pin.path, bytes: pin.bytes, sha256: pin.sha256 }; });
  assert.ok(expectedInputs.every(Boolean)); assert.equal(expectedInputs[0].sha256, APK); assert.equal(expectedInputs[1].sha256, GUEST);
  assert.deepEqual(result.input_pins_before, expectedInputs); assert.deepEqual(result.input_pins_after, expectedInputs); assert.deepEqual(result.original_guest_admission_pin, expectedInputs[1]);
  const guest = saved(budget, directory, result.original_guest_artifact, 4 * 1024 * 1024); assert.equal(guest.pin.bytes, expectedInputs[1].bytes); assert.equal(guest.pin.sha256, GUEST); const metadata = deriveRoomTitleSymbols(guest.bytes);
  assert.ok(expectedRuntime && expectedRuntime.files && Object.keys(expectedRuntime.files).length > 0); assert.equal(expectedRuntime.unicorn, '2.1.4'); assert.equal(expectedRuntime.pyelftools, '0.33');
  for (const [path, hash] of Object.entries(expectedRuntime.files)) { const pin = inventory.get(identity(path)); assert.ok(pin, 'CPU file absent admission'); assert.equal(pin.sha256, hash); }
  assert.deepEqual(result.runtime_before, expectedRuntime); assert.deepEqual(result.runtime_after, expectedRuntime);
  const canvas = result.canvas_runtime_before; keys(canvas, ['node', 'version', 'files'], 'Exact Canvas inventory'); assert.match(canvas.node, /^v\d+\.\d+\.\d+$/); assert.equal(canvas.version, '1.0.9');
  assert.deepEqual(result.canvas_runtime_after, canvas); assert.deepEqual(result.software_canvas_runtime, canvas); assert.equal(result.canvas_runtime_unchanged, true);
  const canvasBase = resolve(root, '.analysis/rop1/canvas-runtime/node_modules/@napi-rs'), canvasFiles = {};
  for (const [path, pin] of inventory) if (inside(canvasBase, path) && /\.(js|json|node|dat)$/.test(path)) canvasFiles[relative(canvasBase, path).split(sep).join('/')] = pin.sha256;
  assert.ok(Object.hasOwn(canvasFiles, 'canvas/package.json') && Object.keys(canvasFiles).some(p => p.endsWith('.node'))); assert.deepEqual(canvas.files, canvasFiles, 'Complete pinned Canvas inventory');
  assert.deepEqual(result.cleanup, { status: 'OBSERVED_GLOBALS_RESTORED', global_keys: ['document', 'Image', 'createImageBitmap', 'fetch'], settle_calls_completed: 168, restore_attempted: true, restore_returned: true, descriptor_identity_compared: true, global_descriptors_restored: true, errors: [] }, 'Positive observed room-title cleanup');
  const nativeFile = saved(budget, directory, result.native_artifact), text = nativeFile.bytes.toString('utf8'); assert.ok(Buffer.from(text).equals(nativeFile.bytes), 'Exact UTF8 native artifact');
  const native = JSON.parse(text), protocol = nativeProtocol(native, metadata, expectedRuntime, budget); assert.equal(result.rows.length, 168);
  assert.equal(result.native_terminal_proven, true); const terminal = result.native_terminal;
  assert.equal(terminal?.kind, 'original-arm-room-title-child-terminal-v1'); assert.equal(terminal.policy, 'suite-owned-child-no-local-relaunch');
  assert.ok(Array.isArray(terminal.argv) && terminal.argv.length === 7 && isAbsolute(terminal.argv[0]));
  const pythonPins = manifestPins.filter(p => p.role === 'python'); assert.equal(pythonPins.length, 1, 'Exactly one admitted Python executable');
  assert.equal(resolve(terminal.argv[0]), resolve(pythonPins[0].path), 'Actual room-title child admitted Python executable');
  assert.deepEqual(terminal.argv.slice(1), [resolve(root, 'tools/rop-audit/rop1_native_cpu.py'), '--root', root, '--job-stdin', '--output', nativeFile.path]);
  assert.equal(terminal.exit_code, 0); assert.equal(terminal.signal, null); assert.equal(terminal.error, null); assert.deepEqual(terminal.errors, []);
  assert.equal(terminal.timeout, false); assert.equal(terminal.overflow, false);
  for (const name of ['stdin_finished', 'stdout_eof', 'stderr_eof', 'close_observed', 'full_raw']) assert.equal(terminal[name], true, 'Complete title child ' + name);
  const stdin = saved(budget, directory, terminal.raw.stdin, 16 * 1024 * 1024), stdout = saved(budget, directory, terminal.raw.stdout, 16 * 1024 * 1024), stderr = saved(budget, directory, terminal.raw.stderr, 16 * 1024 * 1024);
  for (const file of [stdin, stdout]) assert.ok(Buffer.from(file.bytes.toString('utf8')).equals(file.bytes), 'Exact title terminal UTF8');
  assert.deepEqual(JSON.parse(stdin.bytes), { commands: inputCommands() }, 'Actual admitted title stdin recipe');
  assert.ok(Array.isArray(native.resource_reads) && native.resource_reads.length > 0 && native.resource_reads.length <= 8192, 'Nonempty bounded original resource receipts');
  for (const r of native.resource_reads) { keys(r, ['name', 'size', 'sha256', 'address'], 'Exact original resource receipt');
    assert.equal(typeof r.name, 'string'); assert.match(r.name, /^[\x20-\x7e]{1,1024}$/); integer(r.size, 1, 0x4000000); assert.match(r.sha256, HASH);
    integer(r.address, 0x30000000, 0x33ffffff); assert.ok(r.address + r.size <= 0x34000000, 'Original resource allocator extent'); }
  assert.deepEqual(JSON.parse(stdout.bytes), { output: nativeFile.path, status: native.status, error: null, outcomes: [], resource_reads: native.resource_reads.length }, 'Title stdout/raw native identity');
  assert.deepEqual(terminal.received_bytes, { stdout: stdout.bytes.length, stderr: stderr.bytes.length }); assert.deepEqual(terminal.retained_bytes, terminal.received_bytes);
  const mappingPaths = new Set();
  for (const f of protocol.frames) {
    const row = result.rows[f.index], s = row.screenshots;
    assert.deepEqual([row.index, row.label, row.map, row.frame_index, row.counter], [f.index, f.label, f.map, f.frame_index, f.counter], 'Exact title row/native identity');
    assert.deepEqual([s.index, s.label, s.map, s.frame_index, s.counter], [f.index, f.label, f.map, f.frame_index, f.counter], 'Exact title pair mapping');
    assert.deepEqual([s.width, s.height], [240, 400]);
    assert.deepEqual(row.native_frame, { artifact: nativeFile.path, observation_index: f.observation_index, label: f.label, width: 240, height: 400, format: 'RGB565LE', raw_bytes: FRAME_BYTES, sha256: digest(f.raw) }, 'Direct raw title frame reference');
    // Product buildSceneState emits no banner object when the supplied counter
    // is zero; the raw zero-counter frame must still be retained and compared.
    if (f.counter === 0) assert.equal(row.title, null, 'Actual zero-counter title is absent');
    else { assert.equal(row.title?.counter, f.counter); assert.equal(typeof row.title?.text, 'string'); assert.ok(row.title.text.length <= 2048); }
    for (const kind of ['original', 'web']) { assert.equal(typeof s[kind], 'string'); assert.ok(!mappingPaths.has(identity(s[kind])), 'Distinct title PNG path'); mappingPaths.add(identity(s[kind])); }
  }
  // A supplied pictures object is also re-read/recomputed; it is not authority.
  const checkedPictures = verifySavedPictures(result, directory, budget); assert.equal(checkedPictures.verified_png_pairs, 168);
  if (pictures) { assert.equal(pictures.verified_png_pairs, 168); assert.deepEqual(pictures.shots, checkedPictures.shots); }
  const pins = [nativeFile.pin, guest.pin, stdin.pin, stdout.pin, stderr.pin], paths = new Set(); let equal = 0, rgbaEqual = 0, different = 0, rgbaDifferent = 0, alphaDifferent = 0, pngBytes = 0;
  for (const f of protocol.frames) {
    checkpoint(budget); const row = result.rows[f.index], s = row.screenshots;
    const images = [];
    for (const kind of ['original', 'web']) { assert.ok(!paths.has(s[kind]), 'Distinct title PNG path'); paths.add(s[kind]); const file = saved(budget, directory, { path: s[kind], bytes: s[kind + '_bytes'], sha256: s[kind + '_sha256'] }, PNG_CAP); pins.push(file.pin); pngBytes += file.bytes.length; images.push(png(budget, file.bytes)); }
    const [a, w] = images; assert.deepEqual([a.width, a.height, w.width, w.height], [240, 400, 240, 400]);
    for (let p = 0; p < 96000; p++) { const v = f.raw.readUInt16LE(p * 2), q = p * 4;
      if (!(a.rgba[q] === Math.round((v >>> 11) * 255 / 31) && a.rgba[q + 1] === Math.round(((v >>> 5) & 63) * 255 / 63) && a.rgba[q + 2] === Math.round((v & 31) * 255 / 31) && a.rgba[q + 3] === 255)) assert.fail('Exact raw title native PNG expansion'); }
    const primary = compareRaw(f.raw, w.rgba); for (const [key, value] of Object.entries(primary)) assert.deepEqual(row[key], value, 'Independently derived title metric ' + key);
    const representation = analyzeRgb565Representation(a.rgba, w.rgba, 240, 400);
    assert.deepEqual(row.exported_rgba_control, representation, 'Independently derived full title RGBA representation');
    equal += Number(!primary.different_pixels); rgbaEqual += Number(!representation.rgba_different_pixels); different += primary.different_pixels; rgbaDifferent += representation.rgba_different_pixels; alphaDifferent += representation.alpha_different_pixels;
  }
  const expectedSummary = { frames: 168, equal, different_pixels: different, exported_rgba_control_equal: rgbaEqual, exported_rgba_control_different_pixels: rgbaDifferent, alpha_different_pixels: alphaDifferent };
  assert.deepEqual(result.summary, expectedSummary, 'Independently derived room-title summary'); assert.equal(result.status, different ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH');
  const coverage = { expected_frames: 168, observed_frames: 168, expected_indices: Array.from({ length: 168 }, (_, i) => i), exported_indices: Array.from({ length: 168 }, (_, i) => i), screenshot_pairs: 168, png_files: 336, png_bytes: pngBytes, complete: true, all_raw_frames_exported: true };
  assert.deepEqual(result.capture_coverage, coverage, 'Complete title scheduled-frame capture coverage');
  const terminalPaths = new Set([stdin.path, stdout.path, stderr.path]);
  for (const pin of pins) saved(budget, directory, pin, pin.path === guest.pin.path ? 4 * 1024 * 1024 : pin.path === nativeFile.pin.path ? 64 * 1024 * 1024 : terminalPaths.has(pin.path) ? 16 * 1024 * 1024 : PNG_CAP);
  return { applicable: true, status: 'SAVED_ROOM_TITLE_COMPONENT_VERIFIED', all_frames_independently_verified: true, frames: 168,
    rgb565_different_frame_pixels: different, rgba_different_frame_pixels: rgbaDifferent, alpha_different_frame_pixels: alphaDifferent, rgb565_equal_frames: equal, rgba_equal_frames: rgbaEqual,
    input_counts: protocol.counts, raw_native_command_ledger: 'INDEPENDENTLY_REDERIVED_FIXED_ROOM_TITLE_PROTOCOL', runtime_inventory_admission: 'COMPLETE_EXPECTED_RUNTIME_AND_CANVAS_PINNED_INVENTORY_MATCHED',
    original_guest_metadata: { schema: metadata.schema, sha256: metadata.guest_sha256, bytes: metadata.guest_bytes, functions: Object.keys(metadata.functions).length, globals: Object.keys(metadata.globals).length },
    audited_frame_domain: 'DIRECT_ROOM_TITLE_COMPONENT_SEVEN_MAPS_ALL_24_COUNTERS_SUPPLIED_BACKGROUND_ONLY', normal_route_parity: 'NOT_PROVEN', physical_android_rgba: 'NOT_PROVEN', physical_browser_pixel_parity: 'NOT_PROVEN', full_pack_parity: 'NOT_PROVEN',
    nested_watch_frame_binding: 'NOT_RECORDED_NO_COMMAND_INDEX', instruction_trace: 'NOT_PROVEN', saved_receipts: 'OBSERVED_DECLARATIONS_RECHECKED_NOT_LIVE_REEXECUTED',
    resource_read_record_shapes_checked: native.resource_reads.length, resource_receipt_bytes_independently_reconstructed: false,
    not_checked: ['Resource names/sizes/hash syntax/heap extents and stdout count are checked, but APK/VFS resource bytes and complete resource-call attribution are not independently reconstructed.',
      'Return PC matches the backend completion trampoline; LR is an observed u32 register, not an unchanged return-address or instruction-trace proof.',
      'Nested watchers lack per-frame command indices/entry PC/clock; original caller extent is metadata admission, not full instruction-trace proof.',
      'Direct component recipe supplies title counters, no-op session execution and solid background; no normal route, complete room composition, browser/Android display or full-pack parity credit.'], pins };
}
