#!/usr/bin/env node
// Original ARM touch/key owner versus actual mounted lock view. No state writes.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { ROOM_BOOT } from './rop1-scene-cpu-audit.mjs';
import { HOST_NAMES, ENTRY, loadMiniExitModules, createMiniExitHost } from './rop1-mini-exit-fast-audit.mjs';
import { extractHostFunctions, readRop1HostSources } from './rop1-audio-fast-audit.mjs';
import { createRasterMiniEnvironment } from './rop1-ui-cpu-audit.mjs';
import { browserKey, dispatchMiniPanelKey, verifyNativeCommands, compareExpanded565 } from './rop1-mini-action-pixel-audit.mjs';
import { runCpuJob, nativeFrameBytes, compare565, sha, saveNativeFrame, canvasRuntimeEvidence, currentCpuRuntimeEvidence, verifyCpuRuntime } from './rop1-cpu-render-harness.mjs';
import { readLockHoldContract } from './rop1-lock-hold-fast-audit.mjs';
import { readPack1ApkMember } from './rop1-opening-resource-fast-audit.mjs';
import { runAuditPool } from './rop1-recheck-batch.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
const heap = () => ({ read_heap: { symbol: '_iIDMiniLock', allocation_size: 8, size: 8 } });
export function lockRepeatCpuPlans() {
  return [4, 5, 6].flatMap(id => [
    { name: `${id}-touch-up-50`, id, index: id - 4, channel: 'touch', direction: 'up', period: 50, frames: 125 },
    { name: `${id}-touch-down-55`, id, index: id - 4, channel: 'touch', direction: 'down', period: 55, frames: 28 },
    { name: `${id}-key-up-55`, id, index: id - 4, channel: 'key', direction: 'up', period: 55, frames: 28 },
  ]);
}
export function lockRepeatCpuCommands(plan) {
  assert.ok([4, 5, 6].includes(plan.id) && Number.isInteger(plan.index) && plan.index >= 0 && plan.index <= 2);
  assert.ok(['touch', 'key'].includes(plan.channel) && ['up', 'down'].includes(plan.direction));
  assert.ok(Number.isInteger(plan.period) && plan.period > 0 && plan.period <= 250);
  assert.ok(Number.isInteger(plan.frames) && plan.frames > 0 && plan.frames <= 300);
  const commands = ROOM_BOOT.map(call => ({ call })); let time = 100000;
  const sample = label => commands.push(heap(), { frame: label });
  const frame = label => { time += plan.period; commands.push({ clock_ms: time }, { call: 'MainFrame_Process' }, heap(), { call: 'MainFrame_Render' }); sample(label); };
  commands.push({ clock_ms: time }, { call: 'onMsgLoadMap', args: [ENTRY[plan.id].map] },
    { call: 'MiniGame_LoadMiniGame', args: [plan.id] }, { call: 'MiniGame_LoadRes' }, { call: 'MiniGame_SetElementFunc' },
    { call: 'MiniGame_KeyReleased', args: [53] }, { call: 'MainFrame_Process' }, heap(), { call: 'MainFrame_Render' }); sample('intro');
  commands.push({ call: 'MainFrame_KeyPressed', args: [53] }); frame('confirm'); commands.push({ call: 'MainFrame_KeyReleased', args: [53] });
  for (let i = 0; i < plan.index; i++) { commands.push({ call: 'MainFrame_KeyPressed', args: [54] }); frame(`select-${i}`); commands.push({ call: 'MainFrame_KeyReleased', args: [54] }); }
  const point = [106 + 15 * plan.index, plan.direction === 'up' ? 172 : 208, 0], key = plan.direction === 'up' ? 50 : 56;
  commands.push(plan.channel === 'touch' ? { call: 'onHandleEvent', args: [19, ...point] } : { call: 'MainFrame_KeyPressed', args: [key] });
  for (let i = 1; i <= plan.frames; i++) frame(`hold-${i}`);
  commands.push(plan.channel === 'touch' ? { call: 'onHandleEvent', args: [20, ...point] } : { call: 'MainFrame_KeyReleased', args: [key] });
  for (let i = 1; i <= 5; i++) frame(`released-${i}`);
  return commands;
}
export function projectLockHeap(hex) {
  assert.match(hex, /^[0-9a-f]{16}$/); const b = Buffer.from(hex, 'hex');
  return { selectedDigit: b.readInt8(), digits: [...b.subarray(1, 4)], counter: b.readInt16LE(4), direction: b.readInt8(6) };
}
export function lockCpuFrames(native) {
  const rows = []; let reads = [];
  for (const item of native.observations) {
    if (item.read_heap) {
      assert.deepEqual(item.read_heap, heap().read_heap); assert.equal(item.allocation_size, 8);
      assert.ok(item.pointer >= 0x30000000 && item.pointer + 8 <= 0x34000000);
      reads.push(projectLockHeap(item.hex));
    }
    if (item.frame) { assert.equal(reads.length, 2); rows.push({ frame: item, before_render: reads[0], after_render: reads[1] }); reads = []; }
  }
  assert.equal(reads.length, 0); return rows;
}
export function verifyLockNative(native, commands, { apkSha, guestSha, runtime = currentCpuRuntimeEvidence() }) {
  assert.match(apkSha, /^[a-f0-9]{64}$/); assert.match(guestSha, /^[a-f0-9]{64}$/);
  assert.equal(native.apk_sha256, apkSha); assert.equal(native.guest_sha256, guestSha);
  verifyCpuRuntime(native, runtime); verifyNativeCommands(native, commands);
}
export function parseLockRepeatCpuOptions(args) {
  assert.ok(Array.isArray(args));
  let output, nativeAudit = null, webViewRef = null, allShots = false; const seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const key = args[i]; assert.ok(['--output', '--native-audit', '--web-view-ref', '--all-shots'].includes(key) && !seen.has(key)); seen.add(key);
    if (key === '--all-shots') { allShots = true; continue; }
    assert.ok(typeof args[i + 1] === 'string' && args[i + 1] && !args[i + 1].startsWith('--'));
    if (key === '--output') output = args[++i]; else if (key === '--native-audit') nativeAudit = args[++i]; else webViewRef = args[++i];
  }
  assert.ok(output); return { output, nativeAudit, webViewRef, allShots };
}
export function lockRepeatCaptureLayout(plan) {
  const plans = lockRepeatCpuPlans(), caseIndex = plans.findIndex(p => p.name === plan?.name); assert.ok(caseIndex >= 0);
  assert.deepEqual(Object.keys(plan).sort(), Object.keys(plans[caseIndex]).sort());
  for (const key of Object.keys(plan)) assert.equal(plan[key], plans[caseIndex][key]);
  const labels = ['intro', 'confirm', ...Array.from({ length: plan.index }, (_, i) => `select-${i}`),
    ...Array.from({ length: plan.frames }, (_, i) => `hold-${i + 1}`), ...Array.from({ length: 5 }, (_, i) => `released-${i + 1}`)];
  return { case_index: caseIndex, index_offset: plans.slice(0, caseIndex).reduce((n, p) => n + p.frames + p.index + 7, 0), labels };
}
export function lockRepeatShotIndices(rows, allShots = false) {
  assert.equal(typeof allShots, 'boolean'); assert.ok(Array.isArray(rows) && rows.length > 0 && rows.length <= 309);
  return allShots ? rows.map((_, i) => i) : [...new Set([rows.findIndex(r => !r.state_equal), rows.findIndex(r => r.different_pixels),
    rows.findIndex(r => r.label !== 'hold-1' && r.native_repeat_in_render), rows.length - 1])].filter(i => i >= 0);
}
export function lockRepeatShotDescriptors(outputDir, plan, rows, allShots = false) {
  const layout = lockRepeatCaptureLayout(plan); assert.equal(rows.length, layout.labels.length);
  assert.ok(rows.every((r, i) => r.label === layout.labels[i]));
  return lockRepeatShotIndices(rows, allShots).map(i => {
    const prefix = resolve(outputDir, `${plan.name}-${rows[i].label}`);
    return { index: layout.index_offset + i, frame_index: i, case_index: layout.case_index, label: rows[i].label,
      case_name: plan.name, id: plan.id, original: `${prefix}-native.png`, web: `${prefix}-web.png` };
  });
}
export function saveLockRepeatShot(shot, api, nativeFrame, webPng) {
  assert.equal(nativeFrame.frame, shot.label); assert.ok(Buffer.isBuffer(webPng) && webPng.length > 0 && webPng.length <= 8 * 1024 * 1024);
  saveNativeFrame(api, nativeFrame, shot.original); writeFileSync(shot.web, webPng, { flag: 'wx' });
  const original = readFileSync(shot.original), web = readFileSync(shot.web);
  assert.ok(original.length > 0 && original.length <= 8 * 1024 * 1024); assert.equal(sha(web), sha(webPng));
  return { ...shot, original_sha256: sha(original), web_sha256: sha(web), original_bytes: original.length, web_bytes: web.length };
}
export function lockRepeatCaptureCoverage(plan, rows, screenshots, allShots = false) {
  const layout = lockRepeatCaptureLayout(plan); assert.equal(typeof allShots, 'boolean');
  assert.ok(Array.isArray(rows) && Array.isArray(screenshots));
  const selected = rows.length > 0 && rows.length <= 309 ? lockRepeatShotIndices(rows, allShots) : [];
  const expected = selected.map(i => layout.index_offset + i), paths = new Set(); let pngBytes = 0;
  let complete = rows.length === layout.labels.length && rows.every((r, i) => r.label === layout.labels[i]
    && r.index === layout.index_offset + i && r.frame_index === i) && screenshots.length === selected.length;
  for (let at = 0; at < screenshots.length; at++) {
    const s = screenshots[at], i = selected[at], label = layout.labels[i];
    complete &&= !!s && s.index === layout.index_offset + i && s.frame_index === i && s.case_index === layout.case_index
      && s.label === label && s.case_name === plan.name && s.id === plan.id
      && typeof s.original === 'string' && typeof s.web === 'string' && resolve(s.original) === s.original && resolve(s.web) === s.web
      && s.original.endsWith(`${plan.name}-${label}-native.png`) && s.web === s.original.replace(/-native\.png$/, '-web.png')
      && /^[0-9a-f]{64}$/.test(s.original_sha256) && /^[0-9a-f]{64}$/.test(s.web_sha256);
    for (const channel of ['original', 'web']) {
      const p = s?.[channel], bytes = s?.[channel + '_bytes'];
      complete &&= typeof p === 'string' && !paths.has(p) && Number.isSafeInteger(bytes) && bytes > 0 && bytes <= 8 * 1024 * 1024;
      paths.add(p); if (Number.isSafeInteger(bytes) && bytes >= 0) pngBytes += bytes;
    }
  }
  return { expected_frames: layout.labels.length, observed_frames: rows.length, expected_indices: expected,
    exported_indices: screenshots.map(s => s?.index ?? null), screenshot_pairs: screenshots.length, png_files: screenshots.length * 2,
    png_bytes: pngBytes, complete, all_raw_frames_exported: allShots && complete };
}
export function lockRepeatEvidenceBudget(frames, screenshotPairs, pngBytes, nativeJsonSizes) {
  assert.ok(Number.isSafeInteger(frames) && frames >= 0 && frames <= 615);
  assert.ok(Number.isSafeInteger(screenshotPairs) && screenshotPairs >= 0 && screenshotPairs <= 615);
  assert.ok(Number.isSafeInteger(pngBytes) && pngBytes >= 0 && Array.isArray(nativeJsonSizes) && nativeJsonSizes.length <= 9);
  assert.ok(nativeJsonSizes.every(n => Number.isSafeInteger(n) && n >= 0));
  const nativeBytes = nativeJsonSizes.reduce((n, size) => n + size, 0), decodedBytes = screenshotPairs * 2 * 240 * 400 * 4;
  return { raw_limit_bytes: 512 * 1024 * 1024, decoded_limit_bytes: 768 * 1024 * 1024, files_limit: 8192, pairs_limit: 2048,
    png_file_limit_bytes: 8 * 1024 * 1024, native_file_limit_bytes: 128 * 1024 * 1024,
    native_json_bytes: nativeBytes, png_bytes: pngBytes, raw_bytes: nativeBytes + pngBytes, decoded_png_bytes: decodedBytes,
    decoded_native_rgb565_bytes: frames * 240 * 400 * 2, files: nativeJsonSizes.length + screenshotPairs * 2, pairs: screenshotPairs,
    within_limits: nativeBytes + pngBytes <= 512 * 1024 * 1024 && decodedBytes <= 768 * 1024 * 1024
      && nativeJsonSizes.every(n => n <= 128 * 1024 * 1024) && nativeJsonSizes.length + screenshotPairs * 2 <= 8192 && screenshotPairs <= 2048,
    scope: 'Actual stored native JSON and PNG bytes only; result/terminal/input files are checked separately by the suite. Compression ratio and saved-verification wall time are not guaranteed. Native RGB565 allocation is separate from cached PNG RGBA decoding.' };
}
async function compareLock(root, plan, native, outputDir, viewSource = null, allShots = false) {
  let m = await loadMiniExitModules(root);
  if (viewSource !== null) {
    const patched = viewSource.replace(/from (['"])(\.[^'"]+)\1/g, (_, q, file) => `from ${JSON.stringify(pathToFileURL(resolve(root, 'src/packs/rop1/presentation/minigames', file)).href)}`);
    m = { ...m, miniView: await import(`data:text/javascript;base64,${Buffer.from(patched).toString('base64')}`) };
  }
  const host = extractHostFunctions(readRop1HostSources(root), HOST_NAMES);
  const env = createRasterMiniEnvironment(root); let h;
  try {
    h = createMiniExitHost(host, m, env, plan.id, { beforeMount(c) {
      c.childItems = name => m.assets.groupChildren(m.manifest, name).map(i => ({ url: i.src, format: i.format })); c.sprites = m.sprites;
    } });
    await env.raster.settle();
    assert.equal(h.walk(e => /불러오지 못|그림 일부가 없어|그림을 찾을 수 없|크기가 다릅니다/.test(e.textContent ?? '')).length, 0);
    const canvas = h.walk(e => e.tagName === 'CANVAS' && e.width === 240 && e.height === 400); assert.equal(canvas.length, 1);
    const frameCanvas = canvas[0], ctx = frameCanvas.getContext('2d'), source = lockCpuFrames(native), rows = [], pictures = [], layout = lockRepeatCaptureLayout(plan);
    const capture = label => {
      const n = source[rows.length]; assert.equal(n.frame.frame, label);
      const snap = h.mounted.session.snapshot(), actual = { selectedDigit: snap.selectedDigit, digits: snap.digits };
      const expected = { selectedDigit: n.after_render.selectedDigit, digits: n.after_render.digits };
      const nativeBytes = nativeFrameBytes(n.frame), rgba = ctx.getImageData(0, 0, 240, 400).data;
      rows.push({ index: layout.index_offset + rows.length, frame_index: rows.length, label, native_before_render: n.before_render, native_after_render: n.after_render,
        web: actual, state_equal: isDeepStrictEqual(actual, expected),
        native_repeat_in_render: n.after_render.counter >= 0 && !isDeepStrictEqual(n.before_render.digits, n.after_render.digits),
        ...compare565(nativeBytes, rgba), exported_rgba_control: compareExpanded565(nativeBytes, rgba) });
      pictures.push(frameCanvas.toBuffer('image/png'));
    };
    const frame = label => { h.advanceFrame(plan.period); capture(label); };
    const key = (value, type) => dispatchMiniPanelKey(h, browserKey(plan.id, value, h.mounted.session.popup), type);
    // Intro is the settled render at the first MainFrame_Process boundary
    // (host gameFrame 1, popup 0, one scheduled frame pending). An extra
    // advanceFrame(0) would tick to gameFrame 2 and shift the popup arrow
    // phase away from the native intro; sample the live settled canvas.
    assert.equal(h.ctx.gameFrame, 1, `settled intro lock ${plan.name} render must be at gameFrame 1 (first MainFrame_Process boundary)`);
    assert.equal(h.mounted.session.snapshot().popup, 0, `settled intro lock ${plan.name} render must still show the instructions popup`);
    assert.equal(h.pending(), 1, `settled intro lock ${plan.name} render must be the live scheduled canvas (one frame pending)`);
    capture('intro'); h.click('확인'); frame('confirm'); key(53, 'keyup');
    for (let i = 0; i < plan.index; i++) { key(54, 'keydown'); frame(`select-${i}`); key(54, 'keyup'); }
    const heldKey = plan.direction === 'up' ? 50 : 56;
    const pointer = type => {
      // Native arrow coordinates land on the actual DOM hit-layer button.
      // Dispatching directly to the canvas would test its single-tap fallback.
      const target = type === 'pointerdown' ? h.walk(e => e.getAttribute?.('aria-label') === `자릿수 ${plan.index + 1} ${plan.direction === 'up' ? '올리기' : '내리기'}`)[0] : h.container.children[0];
      assert.ok(target); target.dispatchEvent({ type, pointerId: 7, bubbles: true,
        clientX: 106 + 15 * plan.index, clientY: plan.direction === 'up' ? 172 : 208, button: 0 });
    };
    if (plan.channel === 'touch') pointer('pointerdown'); else key(heldKey, 'keydown');
    for (let i = 1; i <= plan.frames; i++) frame(`hold-${i}`);
    if (plan.channel === 'touch') pointer('pointerup'); else key(heldKey, 'keyup');
    for (let i = 1; i <= 5; i++) frame(`released-${i}`);
    assert.equal(rows.length, source.length); assert.equal(h.resolves.length, 0);
    const screenshots = lockRepeatShotDescriptors(outputDir, plan, rows, allShots)
      .map(shot => saveLockRepeatShot(shot, env.raster.api, source[shot.frame_index].frame, pictures[shot.frame_index]));
    const captureCoverage = lockRepeatCaptureCoverage(plan, rows, screenshots, allShots); assert.ok(captureCoverage.complete);
    return { plan, rows, screenshots, capture_policy: allShots ? 'all-scheduled-raw-lock-frames' : 'legacy-first-state-diff-first-pixel-diff-first-repeat-last-frame',
      capture_coverage: captureCoverage, all_raw_frames_exported: captureCoverage.all_raw_frames_exported, summary: { frames: rows.length, state_equal: rows.filter(r => r.state_equal).length,
      pixel_equal: rows.filter(r => r.different_pixels === 0).length, different_pixels: rows.reduce((a, r) => a + r.different_pixels, 0),
      exported_rgba_control_equal: rows.filter(r => r.exported_rgba_control.different_pixels === 0).length,
      exported_rgba_max_channel_delta: Math.max(...rows.map(r => r.exported_rgba_control.max_channel_delta)) } };
  } finally { try { h?.close(); } finally { env.restore(); } }
}
export async function runLockRepeatCpuAudit(root, { output, nativeAudit = null, webViewRef = null, allShots = false } = {}) {
  assert.equal(typeof allShots, 'boolean');
  root = resolve(root); output = resolve(output); assert.ok(!existsSync(output) && !existsSync(`${output}.d`)); mkdirSync(`${output}.d`);
  const before = fingerprint(root), toolsBefore = sha(readFileSync(fileURLToPath(import.meta.url))), plans = lockRepeatCpuPlans();
  const toolFiles = new Map(readdirSync(HERE).filter(n => /^(rop1-.*\.mjs|source-fingerprint\.mjs)$/.test(n)).map(n => [resolve(HERE, n), sha(readFileSync(resolve(HERE, n)))]));
  const apk = readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk')), contract = readLockHoldContract(readPack1ApkMember(apk, 'assets/guest/libroomofprey1.arm32'));
  const guestSha = sha(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))), runtimeFiles = new Map(), runtime = currentCpuRuntimeEvidence();
  let viewSource = null, viewControl = null;
  if (webViewRef !== null) {
    const ref = execFileSync('git', ['rev-parse', `${webViewRef}^{commit}`], { cwd: root, encoding: 'utf8', windowsHide: true }).trim();
    assert.match(ref, /^[a-f0-9]{40}$/);
    viewSource = execFileSync('git', ['show', `${ref}:src/minigames/view.js`], { cwd: root, encoding: 'utf8', windowsHide: true, maxBuffer: 1024 * 1024 });
    viewControl = { kind: 'git-view-only-in-memory-counterfactual', ref, sha256: sha(viewSource) };
  }
  let jobs, cachedSha = null;
  if (nativeAudit) {
    const cachedBytes = readFileSync(nativeAudit), cached = JSON.parse(cachedBytes); cachedSha = sha(cachedBytes);
    assert.equal(cached.audit_kind, 'actual-arm-lock-touch-key-hold-process-render');
    assert.deepEqual(cached.failures, []); assert.deepEqual(cached.plans, plans); assert.equal(cached.apk_sha256, sha(apk));
    jobs = cached.native_jobs.map(j => { assert.equal(sha(readFileSync(j.path)), j.sha256); return { job: j.plan, value: { path: j.path, native: JSON.parse(readFileSync(j.path)) } }; });
    assert.deepEqual(jobs.map(j => j.job), plans);
  } else jobs = await runAuditPool(plans, 3, async plan => {
    const path = resolve(`${output}.d`, `native-${plan.name}.json`), native = await runCpuJob(root, lockRepeatCpuCommands(plan), path);
    console.log(JSON.stringify({ finished_native: plan.name })); return { path, native };
  });
  const failures = jobs.filter(j => j.error).map(j => ({ plan: j.job, error: j.error })), cases = [], nativeJobs = [];
  for (const { job: plan, value } of jobs.filter(j => j.value)) {
    try {
      verifyLockNative(value.native, lockRepeatCpuCommands(plan), { apkSha: sha(apk), guestSha, runtime });
      assert.equal(value.native.runtime_before.files[resolve(HERE, 'rop1_native_cpu.py')], sha(readFileSync(resolve(HERE, 'rop1_native_cpu.py'))));
      for (const [path, digest] of Object.entries(value.native.runtime_before.files)) {
        assert.equal(sha(readFileSync(path)), digest); if (runtimeFiles.has(path)) assert.equal(runtimeFiles.get(path), digest); else runtimeFiles.set(path, digest);
      }
      nativeJobs.push({ plan, path: value.path, sha256: sha(readFileSync(value.path)) });
      cases.push(await compareLock(root, plan, value.native, `${output}.d`, viewSource, allShots));
    } catch (error) { failures.push({ plan, error: error.stack }); }
  }
  const after = fingerprint(root), nativeUnchanged = sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'))) === sha(apk)
    && sha(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))) === guestSha
    && isDeepStrictEqual(currentCpuRuntimeEvidence(), runtime)
    && [...runtimeFiles].every(([path, digest]) => sha(readFileSync(path)) === digest)
    && nativeJobs.every(j => sha(readFileSync(j.path)) === j.sha256) && (!nativeAudit || sha(readFileSync(nativeAudit)) === cachedSha);
  const sealed = nativeUnchanged && before.fingerprint === after.fingerprint && [...toolFiles].every(([path, digest]) => sha(readFileSync(path)) === digest);
  const all = cases.flatMap(c => c.rows), summary = { plans: plans.length, completed: cases.length, frames: all.length,
    state_equal: all.filter(r => r.state_equal).length, pixel_equal: all.filter(r => r.different_pixels === 0).length,
    different_pixels: all.reduce((a, r) => a + r.different_pixels, 0),
    exported_rgba_control_equal: all.filter(r => r.exported_rgba_control.different_pixels === 0).length,
    exported_rgba_max_channel_delta: all.length ? Math.max(...all.map(r => r.exported_rgba_control.max_channel_delta)) : null };
  const shots = cases.flatMap(c => c.screenshots), pngUnchanged = shots.every(s => sha(readFileSync(s.original)) === s.original_sha256
    && readFileSync(s.original).length === s.original_bytes && sha(readFileSync(s.web)) === s.web_sha256 && readFileSync(s.web).length === s.web_bytes);
  const budget = lockRepeatEvidenceBudget(all.length, shots.length, cases.reduce((n, c) => n + c.capture_coverage.png_bytes, 0), nativeJobs.map(j => readFileSync(j.path).length));
  const captureComplete = pngUnchanged && cases.length === plans.length && all.length === 615 && cases.every(c => c.capture_coverage.complete)
    && new Set(shots.flatMap(s => [s.original, s.web])).size === shots.length * 2 && budget.within_limits;
  const captureCoverage = { expected_frames: 615, observed_frames: all.length,
    expected_indices: allShots ? Array.from({ length: 615 }, (_, i) => i) : cases.flatMap(c => c.capture_coverage.expected_indices), exported_indices: shots.map(s => s.index),
    screenshot_pairs: shots.length, png_files: shots.length * 2, png_bytes: budget.png_bytes, complete: captureComplete,
    all_raw_frames_exported: allShots && captureComplete, evidence_budget: budget };
  const result = { schema_version: 1, pack: 1, audit_kind: 'actual-arm-lock-touch-key-hold-process-render', all_shots: allShots,
    capture_policy: allShots ? 'all-scheduled-raw-lock-frames' : 'legacy-first-state-diff-first-pixel-diff-first-repeat-last-frame',
    capture_coverage: captureCoverage, all_raw_frames_exported: captureCoverage.all_raw_frames_exported,
    status: !sealed || !captureComplete || failures.length || cases.length !== plans.length ? 'INCOMPLETE' : summary.state_equal === all.length && summary.pixel_equal === all.length ? 'CHECKED_DOMAINS_MATCH' : 'DIFFERENCES_FOUND',
    full_pack_parity: 'NOT_PROVEN', source_before: before, source_after: after, source_sealed: sealed,
    primary_pixel_domain: 'RGB565LE; status does not assert exported RGBA or Android presentation equality',
    tool_sha256: toolsBefore, tool_files_sha256: Object.fromEntries(toolFiles), native_unchanged: nativeUnchanged,
    reused_native_audit: nativeAudit ? { path: nativeAudit, sha256: cachedSha, scope: 'Native raw jobs only; each command, input bytes and runtime revalidated even if prior web source seal was incomplete' } : null,
    software_canvas_runtime: canvasRuntimeEvidence(), apk_sha256: sha(apk), contract,
    plans, web_view_control: viewControl, native_jobs: nativeJobs, cases, failures, summary,
    not_checked: ['Supplied native room/minigame entry and deterministic 50/55ms owner frames, not an earned complete game route or Android OS timing',
      'All-shots exports every scheduled native raw lock frame and matching mounted web frame; neither LoadMiniGame input binding nor projected lock heap proves a directly read current-owner global or an earned production route',
      'Touch uses original onHandleEvent(19/20,x,y,0) against mounted arrow-button pointerdown/up; canvas-only fallback and hit testing are separate. Key holds use MainFrame_KeyPressed/Released controls',
      'Initial input-to-render pending touch timing is not matched: the web still applies a touch immediately. Samples begin at scheduled frame boundaries; rapid same-frame tap queue behavior remains unresolved',
      'Optional git-view control replaces view.js in memory only, not the full old checkout. Current host/VM/renderer remain loaded; lock IDs4/5/6 never call the ID0 wallRandomSample function',
      'Default web logical Canvas versus original RGB565 framebuffer; exact 8-bit display expansion, GPU, audio and device display are not certified'] };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' }); return result;
}
async function main() {
  const { output, nativeAudit, webViewRef, allShots } = parseLockRepeatCpuOptions(process.argv.slice(2));
  const r = await runLockRepeatCpuAudit(process.cwd(), { output, nativeAudit, webViewRef, allShots });
  console.log(JSON.stringify({ output, status: r.status, summary: r.summary, failures: r.failures }, null, 2));
  process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : r.status === 'DIFFERENCES_FOUND' ? 1 : 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
