#!/usr/bin/env node
// Independent original banner opcode and complete 23..0 paint cycle; no guest
// counter writes or observed geometry injected into the product renderer.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { ROOM_BOOT, makeSoftwareRoom } from './rop1-scene-cpu-audit.mjs';
import { extractHostFunctions } from './rop1-audio-fast-audit.mjs';
import { nativeFrameBytes, compare565, sha, verifyCpuRuntime, currentCpuRuntimeEvidence, canvasRuntimeEvidence, saveNativeFrame } from './rop1-cpu-render-harness.mjs';
import { verifyNativeCommands } from './rop1-mini-action-pixel-audit.mjs';
import { analyzeRgb565Representation } from './rop1-parity-evidence.mjs';

export const TITLE_MAPS = [0, 7, 15, 17, 24, 29, 34];
export function roomTitleCommands(ids = TITLE_MAPS) {
  const commands = ROOM_BOOT.map(call => ({ call })), fb = { indirect: { symbol: '_lcdG' } };
  commands.push({ read: { symbol: '_lcdG', size: 84 } });
  for (const call of ['DM_FillRectAlphaRGB', 'GM_DrawEffect', 'DM_DrawLineRGB', 'Map_drawMapTitle']) commands.push({ watch: call });
  for (const id of ids) {
    commands.push({ call: 'onMsgLoadMap', args: [id] }, { call: 'EventMgr_onFunctions', args: [28, 0] });
    for (let frame = 0; frame < 24; frame++) commands.push(
      { read: { symbol: '_mapTitleFrame', size: 1 } },
      { call: 'DM_FillRectRGB', args: [fb, 0, 0, 240, 400, 112, 80, 144] },
      { call: 'EvetMgr_drawMapTitle' }, { frame: `room-title-${id}-${frame}` });
    commands.push({ read: { symbol: '_mapTitleFrame', size: 1 } });
  }
  return commands;
}
export function verifyRoomTitleNative(root, native, ids = TITLE_MAPS, runtime = currentCpuRuntimeEvidence()) {
  assert.equal(native.status, 'CALLS_RETURNED');
  const lcd = native.observations.find(r => r.read?.symbol === '_lcdG');
  assert.equal(lcd?.read.size, 84); assert.match(lcd.hex, /^[0-9a-f]{168}$/);
  const lcdBytes = Buffer.from(lcd.hex, 'hex'), fb = lcdBytes.readUInt32LE();
  assert.ok(fb > 0); assert.deepEqual([0x44, 0x48, 0x4c, 0x50].map(p => lcdBytes.readInt32LE(p)), [240, 400, 120, 200]);
  verifyNativeCommands(native, roomTitleCommands(ids).map(c => c.call === 'DM_FillRectRGB' ? { ...c, args: [fb, ...c.args.slice(1)] } : c));
  verifyCpuRuntime(native, runtime);
  assert.equal(native.apk_sha256, sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'))));
  assert.equal(native.guest_sha256, sha(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))));
  const reads = native.observations.filter(r => r.read?.symbol === '_mapTitleFrame');
  assert.equal(reads.length, ids.length * 25);
  for (let i = 0; i < reads.length; i++) assert.equal(Buffer.from(reads[i].hex, 'hex').readInt8(), 23 - i % 25);
}
const HERE = dirname(fileURLToPath(import.meta.url));
const fingerprint = root => JSON.parse(execFileSync(process.execPath, ['tools/rop-audit/source-fingerprint.mjs', '--root', root, '--pack', '1'], { cwd: root, encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
const GLOBAL_KEYS = Object.freeze(['document', 'Image', 'createImageBitmap', 'fetch']);
const RAW_CAP = 16 * 1024 * 1024;
export const ROOM_TITLE_WEB_RECIPE = Object.freeze({ mode: 'direct-component-supplied-background', normal_earned_route: 'NOT_PROVEN',
  session_evaluate_and_queue: 'SUPPLIED_NOOP_RETURNS_EMPTY_ARRAY', session_pump: 'SUPPLIED_NOOP',
  map_entry: 'DIRECT_SESSION_ENTER_MAP_AT_COUNTER_23', title_counter: 'SUPPLIED_SNAPSHOT_23_MINUS_FRAME_INDEX',
  renderer: Object.freeze({ screen: 'scene', map: null, overlay: Object.freeze({ color: 'rgb(112,80,144)', opacity: 1 }) }),
  clock_ms: 100000, counter_values: Object.freeze(Array.from({ length: 24 }, (_, i) => 23 - i)), post_cycle_counter: -1 });
const pinFile = path => { const bytes = readFileSync(path); return { path: resolve(path), bytes: bytes.length, sha256: sha(bytes) }; };
const saveBytes = (path, bytes) => { writeFileSync(path, bytes, { flag: 'wx' }); return pinFile(path); };
export function expandRoomTitle565(raw) {
  assert.ok(Buffer.isBuffer(raw)); assert.equal(raw.length, 192000);
  const rgba = Buffer.alloc(384000);
  for (let i = 0; i < 96000; i++) {
    const n = raw.readUInt16LE(i * 2), p = i * 4;
    rgba[p] = Math.round((n >>> 11) * 255 / 31); rgba[p + 1] = Math.round(((n >>> 5) & 63) * 255 / 63);
    rgba[p + 2] = Math.round((n & 31) * 255 / 31); rgba[p + 3] = 255;
  }
  return rgba;
}
export function summarizeRoomTitleRows(rows) {
  return { frames: rows.length, equal: rows.filter(r => r.different_pixels === 0).length,
    different_pixels: rows.reduce((n, r) => n + r.different_pixels, 0),
    exported_rgba_control_equal: rows.filter(r => r.exported_rgba_control.rgba_different_pixels === 0).length,
    exported_rgba_control_different_pixels: rows.reduce((n, r) => n + r.exported_rgba_control.rgba_different_pixels, 0),
    alpha_different_pixels: rows.reduce((n, r) => n + r.exported_rgba_control.alpha_different_pixels, 0) };
}
export function roomTitleCoverage(rows, rawFrames) {
  const indices = rows.map(r => r.index), expected = Array.from({ length: 168 }, (_, i) => i);
  return { expected_frames: 168, observed_frames: rawFrames, expected_indices: expected, exported_indices: indices,
    screenshot_pairs: rows.length, png_files: rows.length * 2,
    png_bytes: rows.reduce((n, r) => n + r.screenshots.original_bytes + r.screenshots.web_bytes, 0),
    complete: rawFrames === 168 && indices.length === 168 && indices.every((n, i) => n === i),
    all_raw_frames_exported: rawFrames === 168 && rows.length === rawFrames };
}
async function prepareRoomHost(root, h) {
  h.c.minimapAddress = (await import(pathToFileURL(resolve(root, 'src/game/minimap.js')).href)).minimapAddress;
  vm.runInContext(extractHostFunctions(readFileSync(resolve(root, 'src/app.js'), 'utf8'), ['roomFloorForMap', 'mapTitleText']).source, h.c);
}
/** Same native recipe/argv as runCpuJob. Only terminal byte preservation is
 * added; no local retry, guest timeout/count change or WinJob claim. The suite
 * remains responsible for the owned tree and the enclosing worker deadline. */
export async function runRoomTitleNative(root, commands, output, directory) {
  assert.ok(!existsSync(output));
  const { python } = JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'run-native-elf.mjs'), '--probe'], { encoding: 'utf8', windowsHide: true }));
  const argv = [python, resolve(HERE, 'rop1_native_cpu.py'), '--root', root, '--job-stdin', '--output', output];
  const stdin = Buffer.from(JSON.stringify({ commands })), input = saveBytes(resolve(directory, 'native-stdin.raw'), stdin);
  return await new Promise(done => {
    const chunks = { stdout: [], stderr: [] }, received = { stdout: 0, stderr: 0 }, retained = { stdout: 0, stderr: 0 };
    const errors = []; let stdinFinished = false, stdoutEof = false, stderrEof = false;
    const child = spawn(python, argv.slice(1), { cwd: root, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
    for (const name of ['stdout', 'stderr']) {
      child[name].on('data', value => { const b = Buffer.from(value), n = Math.min(b.length, RAW_CAP - retained[name]);
        received[name] += b.length; if (n > 0) { chunks[name].push(b.subarray(0, n)); retained[name] += n; } });
      child[name].on('end', () => { if (name === 'stdout') stdoutEof = true; else stderrEof = true; });
      child[name].on('error', e => errors.push(`${name}: ${e.message}`));
    }
    child.on('error', e => errors.push(`spawn: ${e.message}`));
    child.stdin.on('error', e => errors.push(`stdin: ${e.message}`));
    child.stdin.on('finish', () => { stdinFinished = true; });
    child.on('close', (code, signal) => {
      const overflow = received.stdout !== retained.stdout || received.stderr !== retained.stderr;
      const raw = { stdin: input, stdout: saveBytes(resolve(directory, 'native-stdout.raw'), Buffer.concat(chunks.stdout)),
        stderr: saveBytes(resolve(directory, 'native-stderr.raw'), Buffer.concat(chunks.stderr)) };
      const terminal = { kind: 'original-arm-room-title-child-terminal-v1', policy: 'suite-owned-child-no-local-relaunch', argv,
        exit_code: Number.isInteger(code) ? code : null, signal: signal ?? null, error: errors[0] ?? null, errors,
        timeout: false, overflow, stdin_finished: stdinFinished, stdout_eof: stdoutEof, stderr_eof: stderrEof,
        close_observed: true, full_raw: !overflow && !errors.length && stdinFinished && stdoutEof && stderrEof,
        received_bytes: received, retained_bytes: retained, raw };
      done({ terminal });
    });
    child.stdin.end(stdin);
  });
}
const REAL_SERVICES = Object.freeze({ fingerprint, currentCpuRuntimeEvidence, canvasRuntimeEvidence, makeSoftwareRoom, prepareRoomHost, runNative: runRoomTitleNative });
/** Injection exists solely for inert unit controls. There is no CLI seam;
 * injected results are explicitly synthetic and never a checked game result. */
export async function runRoomTitleAudit(root, output, { nativeInput = null, nativeAudit = null, ids = TITLE_MAPS } = {}, injectedServices = null) {
  root = resolve(root); output = resolve(output); const directory = `${output}.d`;
  assert.ok(!existsSync(output) && !existsSync(directory), 'Fresh result and capsule required');
  assert.ok(!(nativeInput && nativeAudit)); assert.deepEqual(ids, TITLE_MAPS, 'Complete fixed 7-map title corpus required');
  const services = injectedServices ? { ...REAL_SERVICES, ...injectedServices } : REAL_SERVICES;
  mkdirSync(directory); const rows = [], failures = [], screenshotsPins = [], sourcePaths = [
    'roomofprey1_64bit_v6.apk', '.analysis/rop4/native/libroomofprey1.arm32', 'public/assets/manifest.json'];
  let before = null, after = null, runtime = null, runtimeAfter = null, canvasBefore = null, canvasAfter = null,
    inputBefore = [], inputAfter = [], parentPin = null, inputPin = null, guestPin = null, guestAdmission = null,
    nativePin = null, native = null, terminal = null, terminalAdmitted = false, terminalRawUnchanged = false,
    h = null, nativeUnchanged = false, screenshotsUnchanged = false, sourceSealed = false;
  const descriptors = new Map(GLOBAL_KEYS.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const cleanup = { status: 'INCOMPLETE', global_keys: [...GLOBAL_KEYS], settle_calls_completed: 0,
    restore_attempted: false, restore_returned: false, descriptor_identity_compared: false, global_descriptors_restored: false, errors: [] };
  const fail = (phase, error) => failures.push({ phase, error: String(error?.message ?? error) });
  const nativePath = resolve(directory, 'native.json');
  try {
    before = services.fingerprint(root); runtime = services.currentCpuRuntimeEvidence();
    inputBefore = sourcePaths.map(p => pinFile(resolve(root, p))); guestAdmission = inputBefore[1];
    guestPin = saveBytes(resolve(directory, 'original-guest.arm32'), readFileSync(guestAdmission.path));
    assert.equal(guestPin.sha256, guestAdmission.sha256); assert.equal(guestPin.bytes, guestAdmission.bytes);
    if (nativeAudit) {
      parentPin = pinFile(resolve(nativeAudit)); const parent = JSON.parse(readFileSync(parentPin.path));
      assert.equal(parent.audit_kind, 'room-title-component-full-counter-cycle');
      assert.ok(['CHECKED_DOMAINS_MATCH', 'DIFFERENCES_FOUND'].includes(parent.status));
      assert.equal(parent.raw_input_development_only, false); assert.deepEqual(parent.source_before, parent.source_after);
      assert.equal(parent.native_unchanged, true); assert.deepEqual(parent.supplied_maps, ids); assert.equal(parent.rows.length, 168);
      inputPin = pinFile(parent.native_artifact.path); assert.equal(inputPin.sha256, parent.native_artifact.sha256);
      if (parent.native_artifact.bytes !== undefined) assert.equal(inputPin.bytes, parent.native_artifact.bytes);
    } else if (nativeInput) inputPin = pinFile(resolve(nativeInput));
    if (inputPin) saveBytes(nativePath, readFileSync(inputPin.path));
    else terminal = (await services.runNative(root, roomTitleCommands(ids), nativePath, directory)).terminal;
    nativePin = pinFile(nativePath); native = JSON.parse(readFileSync(nativePath));
    if (!inputPin) {
      assert.equal(terminal.kind, 'original-arm-room-title-child-terminal-v1'); assert.equal(terminal.policy, 'suite-owned-child-no-local-relaunch');
      assert.equal(terminal.exit_code, 0); assert.equal(terminal.signal, null); assert.equal(terminal.error, null);
      assert.deepEqual(terminal.errors, []); assert.equal(terminal.full_raw, true); assert.equal(terminal.overflow, false);
      assert.equal(terminal.timeout, false); assert.equal(terminal.close_observed, true);
      for (const key of ['stdin_finished', 'stdout_eof', 'stderr_eof']) assert.equal(terminal[key], true);
      for (const key of ['stdin', 'stdout', 'stderr']) assert.deepEqual(pinFile(terminal.raw[key].path), terminal.raw[key]);
      for (const key of ['stdout', 'stderr']) {
        assert.ok(Number.isSafeInteger(terminal.received_bytes[key]) && terminal.received_bytes[key] >= 0 && terminal.received_bytes[key] <= RAW_CAP);
        assert.equal(terminal.received_bytes[key], terminal.retained_bytes[key]); assert.equal(terminal.retained_bytes[key], terminal.raw[key].bytes);
      }
      assert.deepEqual(JSON.parse(readFileSync(terminal.raw.stdin.path)), { commands: roomTitleCommands(ids) });
      const stdout = JSON.parse(readFileSync(terminal.raw.stdout.path, 'utf8'));
      assert.deepEqual(stdout, { output: nativePath, status: native.status, error: native.error, outcomes: native.outcomes, resource_reads: native.resource_reads.length });
      terminalAdmitted = true;
    }
    verifyRoomTitleNative(root, native, ids, runtime);
    canvasBefore = services.canvasRuntimeEvidence(); h = await services.makeSoftwareRoom(root);
    assert.deepEqual(h.env.runtime, canvasBefore); await services.prepareRoomHost(root, h);
    const frames = native.observations.flatMap((frame, observation_index) => frame.frame ? [{ frame, observation_index }] : []);
    assert.equal(frames.length, 168);
    for (let n = 0; n < frames.length; n++) {
      const { frame, observation_index } = frames[n], map = ids[Math.floor(n / 24)], frameIndex = n % 24, label = `room-title-${map}-${frameIndex}`;
      assert.equal(frame.frame, label); if (frameIndex === 0) h.session.enterMap(map);
      const title = h.c.buildSceneState({ ...h.session.snapshot(), titleCounter: 23 - frameIndex }).title;
      assert.equal((await h.renderer.render({ screen: 'scene', map: null, title, overlay: { color: 'rgb(112,80,144)', opacity: 1 } })).status, 'painted');
      await h.env.settle(); cleanup.settle_calls_completed++;
      const raw = nativeFrameBytes(frame), rgba = Buffer.from(h.canvas.getContext('2d').getImageData(0, 0, 240, 400).data);
      const comparison = compare565(raw, rgba), control = analyzeRgb565Representation(expandRoomTitle565(raw), rgba, 240, 400);
      const originalPath = resolve(directory, `${String(n).padStart(3, '0')}-native.png`), webPath = resolve(directory, `${String(n).padStart(3, '0')}-web.png`);
      saveNativeFrame(h.env.api, frame, originalPath); const original = pinFile(originalPath), web = saveBytes(webPath, h.canvas.toBuffer('image/png'));
      screenshotsPins.push(original, web);
      rows.push({ index: n, label, map, frame_index: frameIndex, counter: 23 - frameIndex, title, ...comparison, exported_rgba_control: control,
        native_frame: { artifact: nativePath, observation_index, label, width: 240, height: 400, format: 'RGB565LE', raw_bytes: raw.length, sha256: sha(raw) },
        screenshots: { index: n, label, map, frame_index: frameIndex, counter: 23 - frameIndex, width: 240, height: 400,
          original: original.path, original_bytes: original.bytes, original_sha256: original.sha256,
          web: web.path, web_bytes: web.bytes, web_sha256: web.sha256 } });
    }
  } catch (error) { fail('collection', error); }
  finally {
    if (h) {
      cleanup.restore_attempted = true;
      try { h.env.restore(); cleanup.restore_returned = true; }
      catch (error) { const item = { phase: 'restore', error: String(error?.message ?? error) }; cleanup.errors.push(item); fail(item.phase, error); }
    }
    try {
      cleanup.descriptor_identity_compared = true;
      cleanup.global_descriptors_restored = GLOBAL_KEYS.every(k => {
        const a = descriptors.get(k), b = Object.getOwnPropertyDescriptor(globalThis, k);
        if (!a || !b) return a === b;
        return ['value', 'get', 'set', 'writable', 'configurable', 'enumerable'].every(p => Object.hasOwn(a, p) === Object.hasOwn(b, p) && a[p] === b[p]);
      });
      if (!cleanup.global_descriptors_restored) throw new Error('Installed global descriptors not restored exactly');
    } catch (error) { cleanup.errors.push({ phase: 'global-descriptors', error: String(error?.message ?? error) }); fail('global-descriptors', error); }
    if (cleanup.restore_returned && cleanup.global_descriptors_restored && cleanup.errors.length === 0) cleanup.status = 'OBSERVED_GLOBALS_RESTORED';
    // Best-effort postseals always run; any failure remains explicit INCOMPLETE.
    for (const [phase, action] of [
      ['source-after', () => { after = services.fingerprint(root); sourceSealed = !!before && JSON.stringify(before) === JSON.stringify(after); }],
      ['input-after', () => { inputAfter = sourcePaths.map(p => pinFile(resolve(root, p))); }],
      ['native-after', () => {
        if (!nativePin && existsSync(nativePath)) nativePin = pinFile(nativePath);
        terminalRawUnchanged = !!terminal && Object.values(terminal.raw).every(p => JSON.stringify(p) === JSON.stringify(pinFile(p.path)));
        nativeUnchanged = !!nativePin && JSON.stringify(nativePin) === JSON.stringify(pinFile(nativePath))
          && JSON.stringify(inputBefore) === JSON.stringify(inputAfter) && inputBefore.length === 3
          && (!inputPin || JSON.stringify(inputPin) === JSON.stringify(pinFile(inputPin.path)))
          && (!parentPin || JSON.stringify(parentPin) === JSON.stringify(pinFile(parentPin.path)))
          && !!guestPin && JSON.stringify(guestPin) === JSON.stringify(pinFile(guestPin.path)) && (!terminal || terminalRawUnchanged);
      }],
      ['native-runtime-after', () => { runtimeAfter = services.currentCpuRuntimeEvidence(); if (native) verifyCpuRuntime(native, runtimeAfter); }],
      ['canvas-runtime-after', () => { if (canvasBefore) { canvasAfter = services.canvasRuntimeEvidence(); assert.deepEqual(canvasBefore, canvasAfter); } }],
      ['screenshots-after', () => { screenshotsUnchanged = screenshotsPins.every(p => JSON.stringify(p) === JSON.stringify(pinFile(p.path))); }],
    ]) { try { action(); } catch (error) { fail(phase, error); } }
  }
  const coverage = roomTitleCoverage(rows, native?.observations?.filter(r => r.frame).length ?? 0), summary = summarizeRoomTitleRows(rows);
  const terminalProven = !inputPin && terminalAdmitted && terminalRawUnchanged && !!terminal && terminal.exit_code === 0 && terminal.signal === null && terminal.error === null
    && terminal.errors.length === 0 && terminal.full_raw === true && terminal.overflow === false && terminal.timeout === false;
  const canvasUnchanged = !!canvasBefore && !!canvasAfter && JSON.stringify(canvasBefore) === JSON.stringify(canvasAfter);
  const incomplete = !!injectedServices || !!nativeInput || !terminalProven || failures.length > 0 || !sourceSealed || !nativeUnchanged
    || !canvasUnchanged || !screenshotsUnchanged || !coverage.complete || cleanup.status !== 'OBSERVED_GLOBALS_RESTORED' || cleanup.settle_calls_completed !== 168;
  const result = { schema_version: 1, pack: 1, audit_kind: 'room-title-component-full-counter-cycle', full_pack_parity: 'NOT_PROVEN', normal_route_parity: 'NOT_PROVEN',
    primary_pixel_domain: 'original-arm-rgb565le-vs-cpu-canvas-packed-rgb565',
    status: incomplete ? 'INCOMPLETE' : summary.different_pixels ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    source_before: before, source_after: after, source_sealed: sourceSealed, input_pins_before: inputBefore, input_pins_after: inputAfter,
    runtime_before: runtime, runtime_after: runtimeAfter, native_unchanged: nativeUnchanged, screenshots_unchanged: screenshotsUnchanged,
    raw_input_development_only: !!nativeInput, synthetic_services_injected: !!injectedServices,
    native_audit_parent: parentPin, native_input_artifact: inputPin, native_artifact: nativePin,
    original_guest_artifact: guestPin, original_guest_admission_pin: guestAdmission, native_terminal: terminal, native_terminal_proven: terminalProven,
    supplied_maps: [...ids], all_shots: true, web_recipe: ROOM_TITLE_WEB_RECIPE,
    software_canvas_runtime: h?.env.runtime ?? null, canvas_runtime_before: canvasBefore, canvas_runtime_after: canvasAfter, canvas_runtime_unchanged: canvasUnchanged,
    cleanup, failures, capture_coverage: coverage, summary, rows,
    not_checked: ['Direct component calls, supplied background, no-op evaluateAndQueue/pump, supplied snapshot titleCounter and direct enterMap; not earned story, normal boot or complete room composition',
      'Software Canvas RGB565 is primary; exported canonical RGBA is a separate numeric control, not Android compositor, browser CSS/color management or physical timing proof',
      'All 24 counters in seven representative maps; other floors and prior route histories are not verified',
      'No complete ARM instruction trace or raw SP; watched calls lack per-frame command/PC/clock attribution',
      'Canvas restore/settle and installed-global descriptor identity are observed; private pending queues and original application rAF shutdown are not observed',
      'Reused native evidence without its original independently sealed child terminal remains INCOMPLETE'] };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' }); return result;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opts = {}; let output;
  const seen = new Set();
  for (let i = 0; i < args.length; i += 2) { assert.ok(args[i + 1] && !seen.has(args[i])); seen.add(args[i]); if (args[i] === '--output') output = args[i + 1]; else if (args[i] === '--native-input') opts.nativeInput = args[i + 1]; else if (args[i] === '--native-audit') opts.nativeAudit = args[i + 1]; else throw new Error(`Unknown option ${args[i]}`); }
  assert.ok(output); const r = await runRoomTitleAudit(process.cwd(), output, opts); console.log(JSON.stringify({ output, status: r.status, summary: r.summary }));
  process.exitCode = r.status === 'INCOMPLETE' ? 2 : r.status === 'DIFFERENCES_FOUND' ? 1 : 0;
}
