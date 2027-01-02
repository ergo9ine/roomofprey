#!/usr/bin/env node
// Original GameFrame_drawGameLBack/RBack on the black gameplay HUD band.
// This is an explicit component fixture, not a normal-play route.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createSoftwareCanvas, NATIVE_BOOT, runCpuJob, nativeFrameBytes, compare565, verifyCpuRuntime, sha } from './rop1-cpu-render-harness.mjs';
import { verifyNativeCommands } from './rop1-mini-action-pixel-audit.mjs';

const fingerprint = root => JSON.parse(execFileSync(process.execPath,
  [resolve(root, 'tools/rop-audit/source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));

export function readHudNativeArtifact(path) {
  const bytes = readFileSync(path);
  return { native: JSON.parse(bytes), sha256: sha(bytes) };
}

export function assertHudNativeUnchanged(path, beforeHash) {
  const afterHash = sha(readFileSync(path));
  assert.equal(afterHash, beforeHash, 'HUD native artifact changed during comparison');
  return afterHash;
}

// Link the actual production function to the independently executed original
// table. Checking the formula only inside the auditor would allow a broken
// product to pass the black-HUD fixture (screen(S,0) is just a quantized S).
// This is the color-combination seam, not an arbitrary art/key-mode claim.
export function verifyHudScreenPixels(painter, nativeTable) {
  assert.equal(nativeTable.length, 1024, 'Complete original mode4 table required');
  let pixels = 0;
  for (let s = 0; s < 32; s++) for (let d = 0; d < 32; d++) {
    // Exercise both values of green's sixth source/destination bit. The
    // native table drops both before combining its five-bit channels.
    for (const sourceLow of [0, 4]) for (const destLow of [0, 4]) {
      const source = { w: 1, h: 1, data: Uint8ClampedArray.from([s << 3, (s << 3) | sourceLow, s << 3, 255]) };
      const prior = Uint8ClampedArray.from([d << 3, (d << 3) | destLow, d << 3, 255]);
      let written = null, reads = 0, writes = 0;
      const ctx = { canvas: { width: 1, height: 1 },
        getImageData(...r) { assert.deepEqual(r, [0, 0, 1, 1]); reads++; return { width: 1, height: 1, data: prior.slice() }; },
        putImageData(image, ...xy) { assert.deepEqual(xy, [0, 0]); writes++; written = [...image.data]; } };
      painter(ctx, source, 0, 0, { x: 0, y: 0, w: 1, h: 1 });
      const expected = nativeTable[s * 32 + d] << 3;
      assert.equal(reads, 1); assert.equal(writes, 1);
      assert.deepEqual(written, [expected, expected, expected, 255],
        `Production screen blend mismatch: source=${s}, destination=${d}, greenLow=${sourceLow}/${destLow}`);
      assert.deepEqual([...source.data], [s << 3, (s << 3) | sourceLow, s << 3, 255], 'Source art remains immutable');
      pixels++;
    }
  }
  return { source_destination_pairs: 1024, green_low_bit_combinations: 4, pixels, rgb_channel_checks: pixels * 3 };
}

export function hudCenterCommands() {
  return [...NATIVE_BOOT, 'loadCommon', 'loadGameEtc'].map(call => ({ call })).concat([
    { read: { symbol: 'BlendingTableIndex', size: 18 } },
    { read: { symbol: 'BlendingTable32Bit', offset: 4096, size: 1024 } },
    { watch: 'GM_DrawEffectClip' }, { watch: 'GM_DrawImageBlendingRotateClip' },
    { call: 'GameFrame_drawGameLBack', args: [400] },
    { call: 'GameFrame_drawGameRBack', args: [400] }, { frame: 'black-hud' },
  ]);
}

export async function compareHudCenter(root, native) {
  verifyNativeCommands(native, hudCenterCommands());
  verifyCpuRuntime(native);
  assert.equal(native.apk_sha256, sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'))));
  assert.equal(native.guest_sha256, sha(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))));
  const env = createSoftwareCanvas(root);
  try {
    const { Renderer } = await import(pathToFileURL(resolve(root, 'tests/helpers/legacy-canvas2d-renderer.js')).href);
    const { loadManifest, groupChildren, singleImage } = await import(pathToFileURL(resolve(root, 'src/resources/assets.js')).href);
    const { ROP1_HUD_DESCRIPTOR } = await import(pathToFileURL(resolve(root, 'src/platform/classic/native-hud.js')).href);
    const { paintNativeScreenImageClip } = await import(pathToFileURL(resolve(root, 'src/platform/classic/native-alpha.js')).href);
    const canvas = env.createCanvas(240, 400), renderer = new Renderer(canvas);
    const manifest = loadManifest(env.manifest);
    const ui = await Promise.all(groupChildren(manifest, 'p/_IMG_G_UI').map(a => renderer.loadImage(a.src, a.format)));
    const asset = singleImage(manifest, 'c/RPT_Touch'), touch = await renderer.loadImage(asset.src, asset.format);
    const frames = native.observations.filter(r => r.frame);
    assert.equal(frames.length, 1);
    const original = nativeFrameBytes(frames[0]);
    const table = Buffer.from(native.observations.find(r => r.read?.symbol === 'BlendingTable32Bit').hex, 'hex');
    const indices = Buffer.from(native.observations.find(r => r.read?.symbol === 'BlendingTableIndex').hex, 'hex');
    assert.equal(indices[4], 4);
    for (let s = 0; s < 32; s++) for (let d = 0; d < 32; d++) {
      assert.equal(table[s * 32 + d], 31 - Math.trunc((31 - s) * (31 - d) / 31));
    }
    const production_table = verifyHudScreenPixels(paintNativeScreenImageClip, table);
    const blend = native.observed_calls.filter(r => r.name === 'GM_DrawImageBlendingRotateClip');
    assert.deepEqual(blend.map(r => [r.args[1], r.args[2], r.args[3], r.args[4], r.args[9], r.return_to]),
      [[73,398,9,12,0,0x3cde8],[94,398,10,12,16,0x3ce40],[115,398,10,12,33,0x3ce9c],
        [137,398,8,12,50,0x3cef8],[157,398,10,12,66,0x3cf54]]);
    renderer.clear(); renderer.paintHudFullBottom(ui, touch, ROP1_HUD_DESCRIPTOR);
    const actual = compare565(original, canvas.getContext('2d').getImageData(0, 0, 240, 400).data);
    // Reproduce the old opaque center-copy path only. Same assets/geometry.
    renderer.drawNativeScreenImageClip = (image, x, y, crop) => {
      renderer.ctx.drawImage(image, crop.x, crop.y, crop.w, crop.h, x, y, crop.w, crop.h);
    };
    renderer.clear(); renderer.paintHudFullBottom(ui, touch, ROP1_HUD_DESCRIPTOR);
    const opaque_control = compare565(original, canvas.getContext('2d').getImageData(0, 0, 240, 400).data);
    assert.equal(actual.different_pixels, 0, JSON.stringify({ actual, opaque_control }));
    assert.equal(opaque_control.different_pixels, 275);
    return { actual, opaque_control, blend_table_cases: 1024, production_table,
      native_blend_calls: blend, software_canvas_runtime: env.runtime };
  } finally { env.restore(); }
}

export async function runHudCenterAudit(root, output, nativePath = null) {
  root = resolve(root); output = resolve(output);
  assert.ok(output && !existsSync(output));
  const before = fingerprint(root), apkPath = resolve(root, 'roomofprey1_64bit_v6.apk'), apkBefore = sha(readFileSync(apkPath));
  if (nativePath) { nativePath = resolve(nativePath); assert.ok(existsSync(nativePath), 'Explicit native input must exist'); }
  else { nativePath = `${output}.native.json`; await runCpuJob(root, hudCenterCommands(), nativePath); }
  // Parse the same bytes whose digest is recorded, then reject any end-of-run
  // replacement instead of attaching a new hash to results from old bytes.
  const { native, sha256: nativeBefore } = readHudNativeArtifact(nativePath);
  const result = await compareHudCenter(root, native), after = fingerprint(root);
  verifyCpuRuntime(native);
  assert.equal(sha(readFileSync(apkPath)), apkBefore, 'Original APK changed during HUD comparison');
  const nativeAfter = assertHudNativeUnchanged(nativePath, nativeBefore);
  const stable = before.fingerprint === after.fingerprint;
  const report = { schema_version: 2, kind: 'pack1-original-hud-center-blend', status: stable ? 'CHECKED_DOMAINS_MATCH' : 'INCOMPLETE',
    source_before: before, source_after: after,
    native_artifact: { path: nativePath, sha256: nativeBefore, sha256_after: nativeAfter },
    original_apk_sha256: apkBefore,
    ...result, full_pack_parity: 'NOT_PROVEN', not_checked: ['Nonblack composed HUD fixtures (the color-combination primitive is checked independently)',
      'Normal-play routes and physical Android/browser output', 'Other HUD owners and packs'] };
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  return report;
}

async function main() {
  const args = process.argv.slice(2), seen = new Set(); let output, nativePath;
  for (let i = 0; i < args.length; i += 2) {
    assert.ok(['--output', '--native'].includes(args[i]) && !seen.has(args[i]) && args[i + 1]);
    seen.add(args[i]);
    if (args[i] === '--output') output = resolve(args[i + 1]); else nativePath = resolve(args[i + 1]);
  }
  assert.ok(output, '--output required');
  const report = await runHudCenterAudit(process.cwd(), output, nativePath);
  console.log(JSON.stringify({ output, status: report.status, actual: report.actual.different_pixels,
    opaque_control: report.opaque_control.different_pixels, production_table: report.production_table }));
  if (report.status === 'INCOMPLETE') process.exitCode = 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
