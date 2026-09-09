#!/usr/bin/env node
// Actual original EventMgr retirement: global phase, framebuffer hold, and
// composed web pixels. Direct map entry is not a proved fresh-game route.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { entryCursorCommands, compareEntryGroup } from './rop1-entry-pixel-cpu-audit.mjs';
import { runCpuJob, verifyCpuRuntime, currentCpuRuntimeEvidence, sha } from './rop1-cpu-render-harness.mjs';
import { verifyNativeCommands } from './rop1-mini-action-pixel-audit.mjs';
import { runAuditPool } from './rop1-recheck-batch.mjs';

export const EVENT_END_MAPS = Object.freeze(Array.from({ length: 15 }, (_, i) => i + 35));
export function eventEndCommands(ids) {
  return ['onMsgLoadMap', 'MainFrame_Render', 'DM_MaskShape', 'EventMgr_initTemp', 'EventMgr_initTextBox']
    .map(watch => ({ watch })).concat(entryCursorCommands(ids, 12).flatMap(c => c.frame
      ? [{ read: { symbol: 'mainFrame', size: 4 } }, c] : [c]));
}
export function eventEndNativeFrames(native, ids) {
  let map = null, active = null, index = 0;
  const rows = [];
  for (const call of native.observed_calls) {
    if (call.name === 'onMsgLoadMap') { map = call.args[0]; active = null; index = 0; }
    else if (call.name === 'MainFrame_Render') {
      assert.ok(ids.includes(map));
      active = { map, frame: index++, masks: [], init_temp: 0, init_textbox: 0 };
      rows.push(active);
    } else if (active && call.name === 'DM_MaskShape') active.masks.push(call.args.slice(0, 4));
    else if (active && call.name === 'EventMgr_initTemp') active.init_temp++;
    else if (active && call.name === 'EventMgr_initTextBox') active.init_textbox++;
  }
  const frames = native.observations.filter(r => r.frame);
  const clocks = native.observations.filter(r => r.read?.symbol === 'mainFrame');
  assert.equal(rows.length, ids.length * 12); assert.equal(frames.length, rows.length); assert.equal(clocks.length, rows.length);
  rows.forEach((row, i) => {
    assert.equal(frames[i].frame, `entry-${row.map}-${row.frame}`);
    row.mainframe = Buffer.from(clocks[i].hex, 'hex').readUInt32LE();
    row.framebuffer_sha256 = frames[i].sha256;
    row.held_from_previous = row.frame > 0 && frames[i].sha256 === frames[i - 1].sha256;
  });
  return rows;
}
const fingerprint = root => JSON.parse(execFileSync(process.execPath,
  [resolve(root, 'tools/rop-audit/source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));

export async function runEventEndAudit(root, output, nativeAudit = null) {
  root = resolve(root); output = resolve(output);
  assert.ok(!existsSync(output) && !existsSync(`${output}.d`), 'Fresh output required');
  const before = fingerprint(root), apk = sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk')));
  const guest = sha(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const cachedBytes = nativeAudit ? readFileSync(resolve(nativeAudit)) : null;
  const cached = cachedBytes && JSON.parse(cachedBytes);
  if (cached) {
    assert.equal(cached.audit_kind, 'rop1-event-end-cpu');
    assert.equal(cached.source_before.fingerprint, cached.source_after.fingerprint);
    assert.deepEqual(cached.maps, EVENT_END_MAPS); assert.equal(cached.apk_sha256, apk); assert.equal(cached.guest_sha256, guest);
    assert.ok(cached.native_unchanged); assert.equal(cached.native_artifacts.length, 3);
  }
  mkdirSync(`${output}.d`);
  const groups = Array.from({ length: 3 }, (_, i) => EVENT_END_MAPS.slice(i * 5, i * 5 + 5));
  const jobs = await runAuditPool(groups, 3, async (ids, index) => {
    const old = cached?.native_artifacts[index], path = old?.path ?? resolve(`${output}.d`, `native-${index}.json`);
    if (!old) await runCpuJob(root, eventEndCommands(ids), path);
    // Parse and seal the same read, including fresh jobs. A second read must
    // never silently bind an unrelated artifact to the compared object.
    const bytes = readFileSync(path), hash = sha(bytes), native = JSON.parse(bytes);
    if (old) { assert.deepEqual(old.maps, ids); assert.equal(hash, old.sha256); }
    const artifact = { maps: ids, path, sha256: hash };
    verifyNativeCommands(native, eventEndCommands(ids)); verifyCpuRuntime(native);
    assert.equal(native.apk_sha256, apk); assert.equal(native.guest_sha256, guest);
    return { artifact, native, ids };
  });
  const failures = jobs.filter(j => j.error).map(j => String(j.error)), artifacts = [], rows = [];
  let canvasRuntime = null;
  // Software Canvas globals are process-local and intentionally not raced.
  for (const job of jobs.filter(j => j.value)) {
    const { native, ids, artifact } = job.value;
    const original = eventEndNativeFrames(native, ids);
    const web = await compareEntryGroup(root, native, ids, 12, `${output}.d`, new Set());
    canvasRuntime = web.canvas_runtime;
    rows.push(...web.rows.map((row, i) => ({ ...row, native_owner: original[i],
      mainframe_equal: row.web_mainframe === original[i].mainframe,
      hold_equal: row.web_frame_held === (original[i].init_temp > 0 && original[i].masks.length === 0 && original[i].held_from_previous) })));
    artifact.sha256_after = sha(readFileSync(artifact.path)); artifacts.push(artifact);
  }
  const finalRuntime = currentCpuRuntimeEvidence();
  for (const job of jobs.filter(j => j.value)) verifyCpuRuntime(job.value.native, finalRuntime);
  assert.equal(sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'))), apk, 'APK changed during audit');
  assert.equal(sha(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))), guest, 'Guest ELF changed during audit');
  if (cachedBytes) assert.equal(sha(readFileSync(resolve(nativeAudit))), sha(cachedBytes), 'Cached audit changed during audit');
  const after = fingerprint(root), nativeUnchanged = artifacts.every(a => a.sha256 === a.sha256_after);
  const summary = { frames: rows.length, rgb565_equal_frames: rows.filter(r => r.different_pixels === 0).length,
    rgb565_differing_pixels: rows.reduce((s, r) => s + r.different_pixels, 0),
    exported_rgba_equal_frames: rows.filter(r => r.exported_rgba_control.different_pixels === 0).length,
    exported_rgba_differing_pixels: rows.reduce((s, r) => s + r.exported_rgba_control.different_pixels, 0),
    mainframe_mismatches: rows.filter(r => !r.mainframe_equal).length, hold_mismatches: rows.filter(r => !r.hold_equal).length,
    held_frames: rows.filter(r => r.web_frame_held).length };
  const incomplete = before.fingerprint !== after.fingerprint || !nativeUnchanged || failures.length || rows.length !== 180;
  const report = { audit_kind: 'rop1-event-end-cpu', status: incomplete ? 'INCOMPLETE'
    : summary.rgb565_differing_pixels || summary.mainframe_mismatches || summary.hold_mismatches ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_pack_parity: 'NOT_PROVEN', primary_pixel_domain: 'RGB565', maps: EVENT_END_MAPS,
    apk_sha256: apk, guest_sha256: guest, source_before: before, source_after: after, native_unchanged: nativeUnchanged,
    native_artifacts: artifacts, reused_native_audit_sha256: cachedBytes ? sha(cachedBytes) : null,
    canvas_runtime: canvasRuntime, summary, rows, failures,
    scope: '15 original map entries x12 process/render cycles; no native state or reference pixels enter production. Independent native function-watch/counter evidence plus actual web composed pixels. Actual app gameStep ownership has separate regression tests.',
    not_checked: ['Complete new-game reachability', 'All event/input/loader/modal paths', 'Strict 8-bit RGBA parity and Android display presentation', 'Audio/OS/browser display'] };
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  return report;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), options = {};
  for (let i = 0; i < args.length; i += 2) {
    assert.ok(['--output', '--native-audit'].includes(args[i]) && args[i + 1] && !options[args[i]], 'Invalid or duplicate option');
    options[args[i]] = args[i + 1];
  }
  assert.ok(options['--output'], '--output required');
  const r = await runEventEndAudit(process.cwd(), options['--output'], options['--native-audit']);
  console.log(JSON.stringify({ status: r.status, summary: r.summary, failures: r.failures }));
  process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
