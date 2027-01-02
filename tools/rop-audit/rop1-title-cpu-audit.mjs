#!/usr/bin/env node
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRop1AuditContext, extractHostFunctions, readRop1HostSources } from './rop1-audio-fast-audit.mjs';
import { createSoftwareCanvas, runCpuJob, NATIVE_BOOT, nativeFrameBytes, compare565, sha, saveNativeFrame, verifyCpuRuntime } from './rop1-cpu-render-harness.mjs';
import { compareExpanded565, verifyNativeCommands } from './rop1-mini-action-pixel-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
export function readTitleEvidence(path, read = readFileSync) {
  const bytes = read(path);
  return { value: JSON.parse(bytes), sha256: sha(bytes) };
}
export function titleCpuCommands() {
  const commands = [...NATIVE_BOOT, 'LoadFrame_loadtitleBack', 'TitleFrame_Initialize', 'TitleFrame_SetElementFunc'].map(call => ({ call }));
  for (let n = 0; n < 42; n++) commands.push({ call: 'TitleFrame_Render' }, { frame: `title-${n}` });
  return commands;
}
export function verifyTitleNative(root, native) {
  verifyNativeCommands(native, titleCpuCommands());
  assert.equal(native.apk_sha256, sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'))));
  assert.equal(native.guest_sha256, sha(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))));
  verifyCpuRuntime(native);
}
export function verifyTitleAuditParent(parent) {
  assert.equal(parent.audit_kind, 'original-arm-vs-software-canvas-title');
  assert.ok(['CHECKED_DOMAINS_MATCH', 'DIFFERENCES_FOUND'].includes(parent.status));
  assert.ok(parent.source_before?.fingerprint);
  assert.equal(parent.source_before.fingerprint, parent.source_after?.fingerprint);
  assert.equal(parent.native_unchanged, true);
  assert.ok(!parent.raw_input_development_only);
  assert.ok(parent.native_artifact?.path && /^[a-f0-9]{64}$/.test(parent.native_artifact.sha256));
}
export async function compareTitleCpu(root, native, imagePrefix = null, gammaControl = false) {
  const m = {};
  for (const [key, path] of Object.entries({ renderer: 'tests/helpers/legacy-canvas2d-renderer.js', assets: 'src/resources/assets.js',
    title: 'src/packs/rop1/presentation/render/title.js', sprites: 'src/resources/sprites.js', font: 'src/platform/classic/font.js' }))
    m[key] = await import(pathToFileURL(resolve(root, path)).href);
  assert.equal(native.status, 'CALLS_RETURNED');
  const frames = native.observations.filter(r => r.frame);
  assert.equal(frames.length, 42); assert.deepEqual(frames.map(r => r.frame), Array.from({ length: 42 }, (_, i) => `title-${i}`));
  const canvasEnv = createSoftwareCanvas(root, { gammaControl });
  try {
    const manifest = m.assets.loadManifest(canvasEnv.manifest, { base: '/' });
    const sprites = new Map(JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json'))).sprites.map(s => [s.name, s]));
    const childItems = name => m.assets.groupChildren(manifest, name).map(i => ({ url: i.src, format: i.format }));
    const titleHost = createRop1AuditContext({
      sprites, childItems, ...m.title, directionParts: m.sprites.directionParts, manifest,
    });
    const canvas = canvasEnv.createCanvas(240, 400), renderer = new m.renderer.Renderer(canvas);
    renderer.setFont(m.font.createBitmapFont(JSON.parse(readFileSync(resolve(root, 'public/assets/font.json')))));
    const titleHostSource = extractHostFunctions(readRop1HostSources(root), ['titleOps']);
    const background = m.assets.singleImage(manifest, 'i/RTBP'), corner = m.assets.singleImage(manifest, 's/RPA');
    const rows = [];
    for (let frame = 0; frame < 42; frame++) {
      const state = { screen: 'title', bgm: null, background: { url: background.src, format: background.format }, backgroundAnchor: m.title.titleLayout.background,
        group: childItems('s/RMT'), corner: { url: corner.src, format: corner.format }, ops: titleHost.titleOps(frame % 41) };
      assert.equal(await renderer.render(state), 'painted');
      const rgba = canvas.getContext('2d').getImageData(0, 0, 240, 400).data;
      rows.push({ frame, ...compare565(nativeFrameBytes(frames[frame]), rgba), exported_rgba_control: compareExpanded565(nativeFrameBytes(frames[frame]), rgba) });
      if (imagePrefix && [0, 4, 7, 11, 24, 37, 41].includes(frame)) {
        saveNativeFrame(canvasEnv.api, frames[frame], `${imagePrefix}-native-${frame}.png`);
        writeFileSync(`${imagePrefix}-web-${frame}.png`, canvas.toBuffer('image/png'), { flag: 'wx' });
      }
    }
    return { rows, asset_requests: canvasEnv.requests, software_canvas_runtime: canvasEnv.runtime, software_canvas_package_sha256: canvasEnv.package_sha256,
      title_host_sha256: sha(titleHostSource.source), summary: { frames: rows.length, equal_frames: rows.filter(r => r.different_pixels === 0).length,
        differing_pixels: rows.reduce((s, r) => s + r.different_pixels, 0), max_component_delta: Math.max(...rows.map(r => r.max_component_delta)),
        exported_rgba_equal: rows.filter(r => r.exported_rgba_control.different_pixels === 0).length,
        exported_rgba_differing_pixels: rows.reduce((n, r) => n + r.exported_rgba_control.different_pixels, 0) } };
  } finally { canvasEnv.restore(); }
}
async function main() {
  let root = process.cwd(), output, nativeInput, nativeAudit, imagePrefix; const args = process.argv.slice(2), flags = new Set();
  for (let i = 0; i < args.length; i++) {
    const flag = args[i]; assert.ok(['--root', '--output', '--native-input', '--native-audit', '--image-prefix'].includes(flag) && !flags.has(flag) && args[i + 1]); flags.add(flag);
    const value = args[++i]; if (flag === '--root') root = resolve(value); else if (flag === '--output') output = resolve(value); else if (flag === '--native-input') nativeInput = resolve(value); else if (flag === '--native-audit') nativeAudit = resolve(value); else imagePrefix = resolve(value);
  }
  assert.ok(output && !existsSync(output), 'New output required');
  assert.ok(!(nativeInput && nativeAudit), 'Choose raw development input or sealed audit');
  const before = fingerprint(root), started = performance.now();
  let parentHash, parent;
  if (nativeAudit) {
    const loaded = readTitleEvidence(nativeAudit); parentHash = loaded.sha256; parent = loaded.value;
    verifyTitleAuditParent(parent);
  }
  const commands = titleCpuCommands(), nativePath = nativeInput ?? parent?.native_artifact.path ?? `${output}.native.json`;
  if (!nativeInput && !nativeAudit) await runCpuJob(root, commands, nativePath);
  const loaded = readTitleEvidence(nativePath), native = loaded.value, nativeHash = loaded.sha256;
  if (parent) assert.equal(nativeHash, parent.native_artifact.sha256, 'Pinned native artifact changed');
  verifyTitleNative(root, native);
  const comparison = await compareTitleCpu(root, native, imagePrefix);
  const gammaControl = await compareTitleCpu(root, native, null, true), after = fingerprint(root);
  const nativeUnchanged = nativeHash === sha(readFileSync(nativePath)) && (!nativeAudit || parentHash === sha(readFileSync(nativeAudit)));
  verifyTitleNative(root, native);
  const result = { schema_version: 1, pack: 1, audit_kind: 'original-arm-vs-software-canvas-title',
    status: nativeInput || before.fingerprint !== after.fingerprint || !nativeUnchanged ? 'INCOMPLETE' : comparison.summary.differing_pixels ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    full_pack_parity: 'NOT_PROVEN', source_before: before, source_after: after, reused_native: !!(nativeInput || nativeAudit),
    raw_input_development_only: !!nativeInput, native_audit_parent: nativeAudit ? { path: nativeAudit, sha256: parentHash } : null,
    native_artifact: { path: nativePath, sha256: nativeHash }, native_unchanged: nativeUnchanged,
    primary_pixel_domain: 'RGB565 framebuffer only; exported_rgba_control is a separate PNG expansion control, not verified Android presentation',
    native_apk_sha256: native.apk_sha256, native_guest_sha256: native.guest_sha256, ...comparison,
    native_audio_requests: native.audio_events,
    gamma_control: { purpose: 'Counterfactual decoder isolation only; original served files are untouched', ...gammaControl },
    not_checked: ['240x400 RGB565 native CPU buffer vs actual web renderer on software Skia; not Android GL or browser compositing',
      'MC audio, MX storage, allocator, clock and display are explicit supplied boundaries; no audible output, OS pacing or Android lifecycle certificate',
      'Native24-bit display expansion is not assumed: web output is quantized back to RGB565 for comparison',
      'Frame42 closes one title cycle; other game screens are separate audit rows'], duration_ms: Math.round(performance.now() - started) };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ output, status: result.status, summary: result.summary, rows: result.rows.map(r => ({ frame: r.frame, different: r.different_pixels, bands: r.bands, max: r.max_component_delta })), duration_ms: result.duration_ms }, null, 2));
  process.exitCode = result.status === 'INCOMPLETE' ? 2 : result.status === 'DIFFERENCES_FOUND' ? 1 : 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
