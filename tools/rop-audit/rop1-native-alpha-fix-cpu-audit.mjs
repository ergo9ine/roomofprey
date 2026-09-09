#!/usr/bin/env node
// Production alpha helper versus the unchanged APK's real RGB565 primitive.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { paintNativeAlphaRect } from '../../src/render/native-alpha.js';
import { alphaCases, alphaCommands } from './rop1-alpha-cpu-audit.mjs';
import { createSoftwareCanvas, runCpuJob, nativeFrameBytes, compare565, sha } from './rop1-cpu-render-harness.mjs';

export async function runNativeAlphaFixAudit(root, output) {
  root = resolve(root); output = resolve(output);
  assert.ok(!existsSync(output) && !existsSync(`${output}.native.json`), 'Fresh output required');
  const paths = ['src/render/native-alpha.js', 'tools/rop-audit/rop1-native-alpha-fix-cpu-audit.mjs',
    'tools/rop-audit/rop1-alpha-cpu-audit.mjs', 'tools/rop-audit/rop1-cpu-render-harness.mjs',
    'tools/rop-audit/rop1_native_cpu.py', 'roomofprey1_64bit_v6.apk'];
  const hashes = () => Object.fromEntries(paths.map(p => [p, sha(readFileSync(resolve(root, p)))]));
  const before = hashes(), cases = alphaCases(), nativePath = `${output}.native.json`;
  const native = await runCpuJob(root, alphaCommands(cases), nativePath);
  assert.equal(native.apk_sha256, before['roomofprey1_64bit_v6.apk']);
  const frames = native.observations.filter(o => o.frame); assert.equal(frames.length, 1);
  const env = createSoftwareCanvas(root), canvas = env.createCanvas(240, 400), ctx = canvas.getContext('2d');
  let comparison;
  try {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 240, 400);
    for (const c of cases) {
      ctx.fillStyle = `rgb(${c.dst.join(',')})`; ctx.fillRect(c.x, c.y, 4, 4);
      paintNativeAlphaRect(ctx, { x: c.x, y: c.y, w: 4, h: 4 }, c.alpha, c.src);
    }
    comparison = compare565(nativeFrameBytes(frames[0]), ctx.getImageData(0, 0, 240, 400).data);
  } finally { env.restore(); }
  const after = hashes(), sealed = JSON.stringify(before) === JSON.stringify(after);
  const result = { status: !sealed ? 'INCOMPLETE' : comparison.different_pixels ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    scope: '6 source/destination color pairs, 256 integer alphas each; production helper compared with original ARM primitive',
    full_pack_parity: 'NOT_PROVEN', before, after, sealed, cases: cases.length, comparison,
    native_artifact: { path: nativePath, sha256: sha(readFileSync(nativePath)), apk_sha256: native.apk_sha256, guest_sha256: native.guest_sha256 },
    runtime: env.runtime, not_checked: ['Arbitrary input colors/rectangle coordinates, composited game frames, browser/Android physical output'] };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' }); return result;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length, 4); assert.equal(process.argv[2], '--output');
  const result = await runNativeAlphaFixAudit(process.cwd(), process.argv[3]);
  console.log(JSON.stringify({ status: result.status, cases: result.cases, comparison: result.comparison }));
  process.exitCode = result.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
