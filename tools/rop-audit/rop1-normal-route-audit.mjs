#!/usr/bin/env node
// One registered normal-start profile. Native and actual web run in parallel;
// raw ledgers and failure receipts survive. No retry, browser or product edits.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { runNormalGameplayHost } from './rop1-normal-gameplay-host.mjs';
import { currentCpuRuntimeEvidence, canvasRuntimeEvidence, nativeFrameBytes, saveNativeFrame, compare565, createSoftwareCanvas } from './rop1-cpu-render-harness.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '../..');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const pin = path => { const bytes = readFileSync(path); return { path: resolve(path), bytes: bytes.length, sha256: sha(bytes) }; };
const freshJson = (path, value) => { assert.ok(!existsSync(path)); writeFileSync(path, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' }); return pin(path); };
const fingerprint = () => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', ROOT, '--pack', '1'],
  { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 64 * 1024 * 1024 }));

export function parseNormalRouteOptions(args) {
  assert.ok(Array.isArray(args) && args.length === 2 && args[0] === '--output' && typeof args[1] === 'string');
  const output = resolve(args[1]); assert.ok(output.startsWith(resolve(ROOT, 'scratch/rop1-audit-results') + '\\') || output.startsWith(resolve(ROOT, 'scratch/rop1-audit-results') + '/'));
  assert.equal(dirname(output).startsWith(resolve(ROOT, 'scratch/rop1-audit-results') + '\\') || dirname(output).startsWith(resolve(ROOT, 'scratch/rop1-audit-results') + '/'), true);
  assert.ok(!existsSync(output) && !existsSync(output + '.d')); return { output };
}

async function nativeStart(source, runtime, directory) {
  const path = resolve(directory, 'native.json'), input = { source_before: source, runtime_before: runtime };
  freshJson(resolve(directory, 'native-input.json'), input);
  const python = process.env.ROOMOFPREY_PYTHON ?? JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'run-native-elf.mjs'), '--probe'],
    { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 30000 })).python;
  return await new Promise((done, reject) => {
    const child = spawn(python, ['-B', resolve(HERE, 'rop1_normal_start_cpu.py'), '--root', ROOT, '--job-stdin', '--output', path],
      { cwd: ROOT, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', PYTHONIOENCODING: 'utf-8' } });
    const raw = { stdout: [], stderr: [] }; let bytes = 0, overflow = false, error = null, timeout = false;
    const started = Date.now(), timer = setTimeout(() => { timeout = true; child.kill(); }, 200000);
    for (const name of ['stdout', 'stderr']) child[name].on('data', b => { bytes += b.length;
      if (bytes <= 4 * 1024 * 1024) raw[name].push(b); else { overflow = true; child.kill(); } });
    child.once('error', e => { error = String(e); }); child.stdin.once('error', e => { error ??= String(e); });
    child.once('close', (code, signal) => {
      clearTimeout(timer);
      try { const receipts = {};
      for (const name of ['stdout', 'stderr']) { const saved = resolve(directory, 'native.' + name + '.bin'); writeFileSync(saved, Buffer.concat(raw[name]), { flag: 'wx' }); receipts[name] = pin(saved); }
      const terminal = { exit_code: Number.isInteger(code) ? code : null, signal, error, overflow, timeout, elapsed_ms: Date.now() - started,
        full_raw: !error && !overflow && !timeout && signal === null, raw: receipts };
      let value = null; try { if (existsSync(path)) value = JSON.parse(readFileSync(path)); } catch (e) { terminal.parse_error = String(e); }
      freshJson(resolve(directory, 'native.terminal.json'), terminal);
      done({ value, terminal, artifact: existsSync(path) ? pin(path) : null });
      } catch (e) { reject(new Error('Native child settled but durable evidence write failed: ' + String(e?.stack ?? e))); }
    });
    child.stdin.end(JSON.stringify(input));
  });
}

export async function runNormalRouteAudit({ output }) {
  const directory = output + '.d'; mkdirSync(directory);
  const result = { schema_version: 1, pack: 1, audit_kind: 'actual-normal-first-room-semantic-boundary', status: 'INCOMPLETE', full_pack_parity: 'NOT_PROVEN',
    source_before: null, source_after: null, source_sealed: false, failures: [], screenshots: [],
    native_artifact: null, web_artifact: null, summary: null, canvas_runtime_before: null, canvas_runtime_after: null,
    original_guest_artifact: null, original_guest_admission_pin: null,
    primary_pixel_domain: 'Native raw RGB565 against actual CPU Canvas at independently earned first stable room; separate exported RGBA control',
    not_checked: ['Normal whole story/minigames/outcomes/endings/reentry not executed by this finite profile',
      'Native BOOT8 bypasses Java startup splash; actual web boot includes it. Inputs/clock lanes remain distinct, not equal absolute frames',
      'Physical Android/browser/CSS/GPU/audio/OS/storage parity remains NOT_PROVEN', 'No cursor mask/crop/channel normalization/time alignment/expected-state repair'] };
  let raster;
  try {
    result.source_before = fingerprint();
    const guestPath = resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32');
    // This legacy cache directory contains the Pack1 original guest, not Pack4.
    // Preserve admitted bytes for saved-only symbol/address proof, no ELF load.
    const guest = readFileSync(guestPath); result.original_guest_admission_pin = pin(guestPath);
    assert.equal(sha(guest), result.original_guest_admission_pin.sha256);
    assert.equal(sha(guest), 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930');
    const guestSaved = resolve(directory, 'original-pack1-arm32.elf');
    writeFileSync(guestSaved, guest, { flag: 'wx' }); result.original_guest_artifact = pin(guestSaved);
    const runtime = currentCpuRuntimeEvidence(); result.canvas_runtime_before = canvasRuntimeEvidence();
    // Both lanes finish (or preserve failure) before source afterproof; no
    // sibling rerun/implicit retry if one lane fails.
    const lanes = await Promise.allSettled([nativeStart(result.source_before, runtime, directory),
      runNormalGameplayHost({ root: ROOT, outputDirectory: resolve(directory, 'web-frames') })]);
    for (const [index, lane] of lanes.entries()) if (lane.status === 'rejected') result.failures.push({ phase: index ? 'web-host' : 'native-host', error: String(lane.reason?.stack ?? lane.reason) });
    if (lanes[0].status === 'fulfilled') { result.native_artifact = lanes[0].value.artifact; result.native_terminal = lanes[0].value.terminal; }
    if (lanes[1].status === 'fulfilled') result.web_artifact = freshJson(resolve(directory, 'web.json'), lanes[1].value);
    assert.ok(lanes.every(lane => lane.status === 'fulfilled'), 'Normal lane failed; sibling settled before afterproof');
    const native = lanes[0].value, web = lanes[1].value;
    result.native_artifact = native.artifact; result.native_terminal = native.terminal;
    assert.equal(native.terminal.exit_code, 0); assert.equal(native.terminal.full_raw, true);
    assert.equal(native.value?.status, 'NATIVE_NORMAL_START_OBSERVED'); assert.equal(web.status, 'WEB_NORMAL_START_OBSERVED', web.error);
    assert.deepEqual(native.value.runtime_before, runtime); assert.deepEqual(native.value.runtime_after, runtime);
    const last = native.value.final, row = native.value.frames[last.frame_index], nativeFrame = native.value.observations[row.observation_index];
    assert.equal(row.label, 'first-room-stable-render'); const webFrame = web.rows.at(-1); assert.equal(webFrame.label, 'first-stable-room');
    assert.equal(webFrame.snapshot.mapId, 0); assert.equal(webFrame.pixel_credit, 'CAUSAL_CURRENT_RENDERER_RECEIPT');
    const { decodePng, pixelDifference } = await import('./rop1-parity-evidence.mjs');
    const decoded = decodePng(readFileSync(webFrame.image.path)); assert.deepEqual([decoded.width, decoded.height], [240, 400]); assert.equal(sha(decoded.rgba), webFrame.rgba_sha256);
    const control = compare565(nativeFrameBytes(nativeFrame), decoded.rgba);
    raster = createSoftwareCanvas(ROOT); const nativePng = resolve(directory, 'first-stable-room-native.png'); saveNativeFrame(raster.api, nativeFrame, nativePng);
    const original = pin(nativePng), webPin = webFrame.image;
    const exportControl = pixelDifference(decodePng(readFileSync(nativePng)).rgba, decoded.rgba);
    result.screenshots = [{ index: 0, label: 'first-stable-room', original: original.path, web: webPin.path,
      original_sha256: original.sha256, web_sha256: webPin.sha256, original_bytes: original.bytes, web_bytes: webPin.bytes }];
    result.summary = { semantic_pairs: 1, rgb565: control, exported_rgba_control: exportControl,
      native_captures_retained: native.value.frames.length, web_captures_retained: web.rows.length, web_saved_pngs: web.png_files.length,
      native_pulses: native.value.completed_ticks, web_pulses: web.summary.pulses, native_clock_ms: native.value.final.clock_ms,
      web_clock_ms: webFrame.clock_ms, native_inputs: native.value.inputs.length, web_inputs: web.summary.input_pairs,
      clock_lanes: 'DISTINCT_NO_ALIGNMENT_OR_EQUAL_INPUT_CLAIM', first_room_paint: 'BOTH_ACTUALLY_RENDERED_AFTER_STABLE_ROOM_ENTRY',
      exported_rgba_vs_android: 'NOT_PROVEN', full_game_behavior: 'NOT_PROVEN' };
    result.status = control.different_pixels || exportControl.rgba_different_pixels ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH';
  } catch (error) { result.failures.push({ phase: 'normal-first-room', error: String(error?.stack ?? error) }); }
  finally { try { raster?.restore(); } catch (error) { result.failures.push({ phase: 'export-raster-restore', error: String(error?.stack ?? error) }); } }
  try { result.canvas_runtime_after = canvasRuntimeEvidence(); assert.deepEqual(result.canvas_runtime_before, result.canvas_runtime_after); result.canvas_runtime_unchanged = true; }
  catch (error) { result.failures.push({ phase: 'canvas-runtime-afterproof', error: String(error?.stack ?? error) }); }
  try { result.source_after = fingerprint(); assert.deepEqual(result.source_before, result.source_after); result.source_sealed = true; }
  catch (error) { result.failures.push({ phase: 'source-afterproof', error: String(error?.stack ?? error) }); }
  if (result.failures.length || !result.source_sealed) result.status = 'INCOMPLETE';
  freshJson(output, result); return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await runNormalRouteAudit(parseNormalRouteOptions(process.argv.slice(2)));
  console.log(JSON.stringify({ status: result.status, summary: result.summary, failures: result.failures }));
  process.exitCode = result.status === 'CHECKED_DOMAINS_MATCH' ? 0 : result.status === 'DIFFERENCES_FOUND' ? 1 : 2;
}
