#!/usr/bin/env node
// Component primitive: actual APK MiniGame_DrawPopUp versus production painter.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { paintMiniPopup } from '../../src/packs/rop1/domain/minigames/popup.js';
import { createBitmapFont } from '../../src/platform/classic/font.js';
import { Renderer } from '../../tests/helpers/legacy-canvas2d-renderer.js';
import { groupChildren, loadManifest } from '../../src/resources/assets.js';
import { ROOM_BOOT } from './rop1-scene-cpu-audit.mjs';
import { ENTRY } from './rop1-mini-exit-fast-audit.mjs';
import { runAuditPool } from './rop1-recheck-batch.mjs';
import { verifyNativeCommands } from './rop1-mini-action-pixel-audit.mjs';
import { createSoftwareCanvas, runCpuJob, nativeFrameBytes, compare565, sha, saveNativeFrame } from './rop1-cpu-render-harness.mjs';

export const POPUP_PHASES = [0, 1, 2, 6, 7];
export const POPUP_BG = [56, 132, 216];
export function popupPrimitiveCommands(id) {
  const commands = ROOM_BOOT.map(call => ({ call }));
  commands.push({ call: 'onMsgLoadMap', args: [ENTRY[id].map] }, { call: 'MiniGame_LoadMiniGame', args: [id] },
    { call: 'MiniGame_LoadRes' }, { call: 'MiniGame_SetElementFunc' }, { read: { symbol: '_lcdG', size: 4 } });
  // Direct component popup selection is explicit: this is primitive coverage,
  // NOT an earned play route or proof that every popup is reachable for an ID.
  let frame = 0;
  for (const phase of POPUP_PHASES) {
    while (frame < phase) { commands.push({ call: 'MainFrame_Process' }); frame++; }
    for (const popup of [0, 2, 3]) commands.push({ call: 'MiniGame_SetPop', args: [popup] },
      { call: 'DM_FillRectRGB', args: [{ indirect: { symbol: '_lcdG' } }, 0, 0, 240, 400, ...POPUP_BG] },
      { call: 'MiniGame_DrawPopUp' }, { read: { symbol: 'mainFrame', size: 4 } }, { frame: `${id}-${popup}-${phase}` });
  }
  return commands;
}

/** Resolve only the explicitly observed framebuffer descriptor pointer.
 * Native call receipts contain integers, not the job's symbolic argument.
 * The read remains part of the exact ordered command/observation check.
 */
export function verifyPopupPrimitive(native, commands) {
  const reads = native.observations.filter(o => o.read?.symbol === '_lcdG');
  assert.equal(reads.length, 1); assert.deepEqual(reads[0].read, { symbol: '_lcdG', size: 4 });
  assert.match(reads[0].hex, /^[0-9a-f]{8}$/);
  const pointer = Buffer.from(reads[0].hex, 'hex').readUInt32LE();
  assert.ok(pointer >= 0x30000000 && pointer + 20 <= 0x34000000, 'Framebuffer descriptor must be in the allocated heap');
  const resolved = commands.map(command => !command.call ? command : { ...command, args: (command.args ?? []).map(arg => {
    if (typeof arg === 'number') return arg;
    assert.deepEqual(arg, { indirect: { symbol: '_lcdG' } }, 'Only the reviewed framebuffer pointer is symbolic');
    return pointer;
  }) });
  verifyNativeCommands(native, resolved);
}

export function parseMiniPopupPixelOptions(args) {
  assert.ok(Array.isArray(args));
  const seen = new Set(); let output, allShots = false;
  for (let i = 0; i < args.length; i++) {
    const flag = args[i]; assert.ok(!seen.has(flag)); seen.add(flag);
    if (flag === '--all-shots') { allShots = true; continue; }
    assert.equal(flag, '--output');
    assert.ok(typeof args[i + 1] === 'string' && args[i + 1].length && !args[i + 1].startsWith('--'));
    output = args[++i];
  }
  assert.ok(output); return { output, allShots };
}

export function popupPrimitiveShot(directory, id, popup, phase, allShots = false) {
  assert.equal(typeof allShots, 'boolean');
  assert.ok(Number.isInteger(id) && id >= 0 && id <= 6);
  assert.ok([0, 2, 3].includes(popup) && POPUP_PHASES.includes(phase));
  const index = id * 15 + POPUP_PHASES.indexOf(phase) * 3 + [0, 2, 3].indexOf(popup);
  const label = `${id}-${popup}-${phase}`;
  if (!allShots && !(id === 4 && popup === 0 && phase === 1)) return null;
  const prefix = allShots ? `popup-${String(index).padStart(3, '0')}-${label}` : 'popup';
  return { index, label, id, popup, phase,
    original: resolve(directory, `${prefix}-native.png`), web: resolve(directory, `${prefix}-web.png`) };
}

export function savePopupPrimitiveShot(shot, api, observation, canvas) {
  assert.ok(shot && observation.frame === shot.label);
  saveNativeFrame(api, observation, shot.original);
  writeFileSync(shot.web, canvas.toBuffer('image/png'), { flag: 'wx' });
  return { ...shot, original_sha256: sha(readFileSync(shot.original)), web_sha256: sha(readFileSync(shot.web)) };
}

export function popupPrimitiveCoverage(rows, nativeArtifacts, allShots = false) {
  assert.equal(typeof allShots, 'boolean');
  assert.ok(Array.isArray(rows) && rows.length <= 105 && Array.isArray(nativeArtifacts) && nativeArtifacts.length <= 7);
  const pairs = rows.filter(r => r.screenshots).map(r => r.screenshots);
  const allRows = rows.length === 105 && rows.every((r, i) => r.index === i && r.label === `${r.id}-${r.popup}-${r.phase}`
    && r.frame === r.phase && r.index === r.id * 15 + POPUP_PHASES.indexOf(r.phase) * 3 + [0, 2, 3].indexOf(r.popup)
    && Number.isInteger(r.id) && r.id >= 0 && r.id <= 6 && POPUP_PHASES.includes(r.phase) && [0, 2, 3].includes(r.popup));
  const allNative = nativeArtifacts.length === 7 && nativeArtifacts.every((a, i) => a.id === i);
  const allPairs = pairs.length === (allShots ? 105 : 1) && pairs.every(s => {
    const r = rows.find(row => row.index === s.index);
    return r && s.label === r.label && s.id === r.id && s.popup === r.popup && s.phase === r.phase
      && /^[0-9a-f]{64}$/.test(s.original_sha256) && /^[0-9a-f]{64}$/.test(s.web_sha256);
  }) && new Set(pairs.map(s => s.index)).size === pairs.length
    && new Set(pairs.flatMap(s => [s.original, s.web])).size === pairs.length * 2
    && (allShots || pairs[0]?.index === 63);
  return { complete: allRows && allNative && allPairs, screenshot_pairs: pairs.length, png_files: pairs.length * 2 };
}

export function emitMiniPopupPhase(phase, details = {}, emit = value => console.log(JSON.stringify(value))) {
  assert.ok(['before-fingerprint-start', 'before-fingerprint-complete', 'native-start', 'native-complete',
    'web-start', 'web-id-complete', 'after-fingerprint-start', 'after-fingerprint-complete', 'result-complete'].includes(phase));
  emit({ ...details, audit_kind: 'original-arm-mini-popup-primitive-frame-comparison', phase });
}

export async function runMiniPopupPixelAudit(root, output, { allShots = false } = {}) {
  assert.equal(typeof allShots, 'boolean');
  root = resolve(root); output = resolve(output);
  assert.ok(!existsSync(output) && !existsSync(`${output}.d`)); mkdirSync(`${output}.d`);
  const fingerprint = () => JSON.parse(execFileSync(process.execPath,
    [resolve(root, 'tools/rop-audit/source-fingerprint.mjs'), '--root', root, '--pack', '1'],
    { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
  emitMiniPopupPhase('before-fingerprint-start');
  const sourceBefore = fingerprint();
  emitMiniPopupPhase('before-fingerprint-complete');
  const manifest = loadManifest(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'))));
  const arrowEntry = groupChildren(manifest, 'p/RMGC')[4];
  const paths = ['src/packs/rop1/domain/minigames/popup.js', 'src/packs/rop1/domain/minigames/constants.js', 'src/platform/classic/native-alpha.js', 'src/platform/classic/font.js',
    'public/assets/font.json', 'public/assets/manifest.json', `public${arrowEntry.src}`,
    '.analysis/rop4/native/libroomofprey1.arm32', 'tools/rop-audit/rop1-mini-popup-pixel-cpu-audit.mjs', 'tools/rop-audit/rop1_native_cpu.py',
    'tools/rop-audit/rop1-cpu-render-harness.mjs', 'roomofprey1_64bit_v6.apk'];
  const hashes = () => Object.fromEntries(paths.map(p => [p, sha(readFileSync(resolve(root, p)))]));
  const before = hashes(), jobs = await runAuditPool([0, 1, 2, 3, 4, 5, 6], 3, async id => {
    const path = resolve(`${output}.d`, `native-${id}.json`);
    emitMiniPopupPhase('native-start', { id });
    const commands = popupPrimitiveCommands(id), native = await runCpuJob(root, commands, path);
    verifyPopupPrimitive(native, commands);
    assert.equal(native.apk_sha256, before['roomofprey1_64bit_v6.apk']);
    assert.equal(native.guest_sha256, before['.analysis/rop4/native/libroomofprey1.arm32']);
    assert.equal(native.runtime_before.files[resolve(root, 'tools/rop-audit/rop1_native_cpu.py')], before['tools/rop-audit/rop1_native_cpu.py']);
    for (const [file, hash] of Object.entries(native.runtime_before.files)) assert.equal(sha(readFileSync(file)), hash);
    emitMiniPopupPhase('native-complete', { id, frames: native.observations.filter(o => o.frame).length });
    return { path, native, hash: sha(readFileSync(path)) };
  });
  const failures = jobs.filter(j => j.error).map(j => j.error), rows = [], nativeArtifacts = [];
  emitMiniPopupPhase('web-start');
  const env = createSoftwareCanvas(root), canvas = env.createCanvas(240, 400), ctx = canvas.getContext('2d');
  try {
    const font = createBitmapFont(JSON.parse(readFileSync(resolve(root, 'public/assets/font.json'))));
    const renderer = new Renderer(canvas);
    const arrow = await renderer.loadImage(arrowEntry.src, arrowEntry.format); await env.settle();
    for (const j of jobs.filter(j => j.value)) {
      const { path, native } = j.value; assert.equal(native.apk_sha256, before['roomofprey1_64bit_v6.apk']);
      nativeArtifacts.push({ id: j.job, path, sha256: sha(readFileSync(path)), guest_sha256: native.guest_sha256 });
      let observedFrame;
      for (const o of native.observations) {
        if (o.read?.symbol === 'mainFrame') observedFrame = Buffer.from(o.hex, 'hex').readInt32LE();
        if (!o.frame) continue;
        const [id, popup, frame] = o.frame.split('-').map(Number); assert.equal(observedFrame, frame);
        assert.equal(id, j.job); assert.equal(o.frame, `${id}-${popup}-${frame}`);
        const shot = popupPrimitiveShot(`${output}.d`, id, popup, frame, allShots);
        ctx.fillStyle = `rgb(${POPUP_BG.join(',')})`; ctx.fillRect(0, 0, 240, 400);
        paintMiniPopup(ctx, { id, popup }, { font, arrow, frame });
        const comparison = compare565(nativeFrameBytes(o), ctx.getImageData(0, 0, 240, 400).data);
        const row = { id, popup, frame, phase: frame, index: id * 15 + POPUP_PHASES.indexOf(frame) * 3 + [0, 2, 3].indexOf(popup),
          label: o.frame, ...comparison };
        if (shot) row.screenshots = savePopupPrimitiveShot(shot, env.api, o, canvas);
        rows.push(row);
      }
      emitMiniPopupPhase('web-id-complete', { id: j.job, rows: rows.length });
    }
  } finally { env.restore(); }
  emitMiniPopupPhase('after-fingerprint-start');
  const after = hashes(), sourceAfter = fingerprint();
  emitMiniPopupPhase('after-fingerprint-complete');
  const nativeUnchanged = jobs.filter(j => j.value).every(({ value }) => sha(readFileSync(value.path)) === value.hash
    && Object.entries(value.native.runtime_before.files).every(([file, hash]) => sha(readFileSync(file)) === hash));
  const coverage = popupPrimitiveCoverage(rows, nativeArtifacts, allShots);
  const screenshotsUnchanged = rows.filter(r => r.screenshots).every(({ screenshots: s }) =>
    sha(readFileSync(s.original)) === s.original_sha256 && sha(readFileSync(s.web)) === s.web_sha256);
  const sealed = JSON.stringify(before) === JSON.stringify(after) && sourceBefore.fingerprint === sourceAfter.fingerprint && nativeUnchanged && screenshotsUnchanged;
  const summary = { cases: rows.length, equal: rows.filter(r => !r.different_pixels).length,
    differing_frame_pixels: rows.reduce((n, r) => n + r.different_pixels, 0), screenshot_pairs: coverage.screenshot_pairs, png_files: coverage.png_files };
  const result = { schema_version: 1, pack: 1, audit_kind: 'original-arm-mini-popup-primitive-frame-comparison', all_shots: allShots,
    status: failures.length || !sealed || !coverage.complete || rows.length !== 105 ? 'INCOMPLETE'
    : summary.differing_frame_pixels ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    scope: '7 IDs x 3 explicit popup states x 5 MainFrame phases over one synthetic RGB565 background', full_pack_parity: 'NOT_PROVEN',
    source_before: sourceBefore, source_after: sourceAfter, before, after, sealed, native_unchanged: nativeUnchanged,
    summary, rows, failures, native_artifacts: nativeArtifacts, runtime: env.runtime, screenshot_coverage: coverage, screenshots_unchanged: screenshotsUnchanged,
    not_checked: ['Direct MiniGame_SetPop is component setup, not an earned input path; some popup/ID pairs are unreachable in normal play',
      'Only popup primitive over one fixed background and explicit phases, not Android/browser physical output or the full game'] };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  emitMiniPopupPhase('result-complete', { status: result.status, rows: rows.length, screenshot_pairs: coverage.screenshot_pairs }); return result;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { output, allShots } = parseMiniPopupPixelOptions(process.argv.slice(2));
  const result = await runMiniPopupPixelAudit(process.cwd(), output, { allShots });
  console.log(JSON.stringify({ status: result.status, summary: result.summary, failures: result.failures }));
  process.exitCode = result.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
