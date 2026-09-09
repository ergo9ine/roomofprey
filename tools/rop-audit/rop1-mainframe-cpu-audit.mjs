#!/usr/bin/env node
// Counter-owner seam only. No rendered original route is claimed here.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOM_BOOT } from './rop1-scene-cpu-audit.mjs';
import { runCpuJob, verifyCpuRuntime, sha } from './rop1-cpu-render-harness.mjs';
import { verifyNativeCommands } from './rop1-mini-action-pixel-audit.mjs';
import { HOST_NAMES, loadDialogueChoiceModules, makeDialogueChoiceHost } from './rop1-dialogue-choice-fast-audit.mjs';
import { extractHostFunctions } from './rop1-audio-fast-audit.mjs';

const fingerprint = root => JSON.parse(execFileSync(process.execPath,
  [resolve(root, 'tools/rop-audit/source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));

export function mainframeCommands() {
  const commands = [...ROOM_BOOT.map(call => ({ call })),
    { call: 'onMsgLoadMap', args: [8] }, { call: 'GameFrame_SetElementFunc' }];
  for (let tick = 1; tick <= 1004; tick++) {
    commands.push({ call: 'MainFrame_Process' });
    if (tick >= 999) commands.push({ read: { symbol: 'mainFrame', size: 4 } });
  }
  return commands;
}

export async function compareMainframe(root, native) {
  verifyNativeCommands(native, mainframeCommands()); verifyCpuRuntime(native);
  assert.equal(native.apk_sha256, sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'))));
  assert.equal(native.guest_sha256, sha(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))));
  const expected = native.observations.filter(r => r.read?.symbol === 'mainFrame')
    .map(r => Buffer.from(r.hex, 'hex').readUInt32LE());
  assert.deepEqual(expected, [999, 1000, 1001, 0, 1, 2]);
  const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
  const host = extractHostFunctions(source, HOST_NAMES), modules = await loadDialogueChoiceModules(root);
  const run = candidate => {
    // Production gameStep with an unchanged, waiting textbox: no observed
    // native counter is fed to this host. Fixture ticks from its initial zero.
    const h = makeDialogueChoiceHost(candidate, modules, { opcode: 37, command: [37, 255, 7], text: 'ABCD' });
    const counters = [];
    for (let tick = 1; tick <= 1004; tick++) { h.step(); if (tick >= 999) counters.push(h.ctx.gameFrame); }
    return counters;
  };
  const actual = run(host);
  assert.deepEqual(actual, expected, 'Live host must reproduce original MainFrame wrap');
  const needle = 'gameFrame > 1000';
  assert.equal(host.source.split(needle).length, 2, 'One production room wrap guard');
  const unbounded = run({ ...host, source: host.source.replace(needle, 'false') });
  assert.deepEqual(unbounded, [999, 1000, 1001, 1002, 1003, 1004]);
  assert.notDeepEqual(unbounded, expected, 'Removing the product guard must fail');
  return { native: expected, web: actual, unbounded_negative_control: unbounded, ticks: 1004,
    compared_counter_observations: expected.length, host_function_lf_sha256: host.hashes_lf };
}

export async function runMainframeAudit(root, output, nativePath = null) {
  root = resolve(root); output = resolve(output); assert.ok(!existsSync(output), 'Fresh output required');
  const before = fingerprint(root);
  if (nativePath) { nativePath = resolve(nativePath); assert.ok(existsSync(nativePath)); }
  else { nativePath = `${output}.native.json`; await runCpuJob(root, mainframeCommands(), nativePath); }
  const bytes = readFileSync(nativePath), native = JSON.parse(bytes), nativeHash = sha(bytes);
  const result = await compareMainframe(root, native), after = fingerprint(root);
  verifyCpuRuntime(native);
  assert.equal(sha(readFileSync(nativePath)), nativeHash, 'Native artifact changed during audit');
  assert.equal(native.apk_sha256, sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'))));
  assert.equal(native.guest_sha256, sha(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))));
  const report = { schema_version: 1, kind: 'pack1-mainframe-wrap-counter-seam',
    status: before.fingerprint === after.fingerprint ? 'CHECKED_DOMAINS_MATCH' : 'INCOMPLETE',
    source_before: before, source_after: after, native_artifact: { path: nativePath, sha256: nativeHash },
    original_apk_sha256: native.apk_sha256, ...result, full_pack_parity: 'NOT_PROVEN',
    not_checked: ['Native fixture executes process only, not MainFrame_Render or a full normal-play route',
      'Host fixture holds one textbox; cross-owner rendered pixels and physical Android/browser output remain separate'] };
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' }); return report;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), seen = new Set(); let output, native;
  for (let i = 0; i < args.length; i += 2) {
    assert.ok(['--output', '--native'].includes(args[i]) && !seen.has(args[i]) && args[i + 1]);
    seen.add(args[i]); if (args[i] === '--output') output = args[i + 1]; else native = args[i + 1];
  }
  assert.ok(output, '--output required');
  const report = await runMainframeAudit(process.cwd(), output, native);
  console.log(JSON.stringify({ output, status: report.status, counters: report.web, control: report.unbounded_negative_control }));
  if (report.status === 'INCOMPLETE') process.exitCode = 2;
}
