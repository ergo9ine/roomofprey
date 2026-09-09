#!/usr/bin/env node
// Execute the unchanged APK's DM_MaskShape, then compare the production
// web primitive. No fitted image, ignored pixels or Canvas arc surrogate.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { paintNativeMask } from '../../src/render/native-mask.js';
import { runCpuJob, NATIVE_BOOT, createSoftwareCanvas, nativeFrameBytes, compare565, sha } from './rop1-cpu-render-harness.mjs';
import { runAuditPool } from './rop1-recheck-batch.mjs';

export const MASK_CASES = [
  ...[0, 1, 12, 58, 59, 60, 100, 480].map(radius => ({ x: 120, y: 200, radius, color: [255, 255, 255] })),
  { x: 0, y: 0, radius: 60, color: [56, 132, 216] },
  { x: 239, y: 399, radius: 59, color: [200, 80, 32] },
  { x: -5, y: 20, radius: 58, color: [27, 212, 233] },
  { x: 120, y: 252, radius: 60, color: [128, 128, 128] },
];
export function maskCommands(cases) {
  return [...NATIVE_BOOT.map(call => ({ call })), ...cases.flatMap((c, index) => [
    { call: 'DM_FillRectRGB', args: [{ indirect: { symbol: '_lcdG' } }, 0, 0, 240, 400, ...c.color] },
    { call: 'DM_MaskShape', args: [c.x, c.y, 0, c.radius] }, { frame: `mask-${index}` },
  ])];
}
export async function runMaskAudit(root, output) {
  root = resolve(root); output = resolve(output);
  assert.ok(!existsSync(output) && !existsSync(`${output}.d`), 'Fresh output required');
  const paths = ['src/render/native-mask.js', 'tools/rop-audit/rop1-mask-cpu-audit.mjs',
    'tools/rop-audit/rop1-cpu-render-harness.mjs', 'tools/rop-audit/rop1_native_cpu.py', 'roomofprey1_64bit_v6.apk'];
  const before = Object.fromEntries(paths.map(p => [p, sha(readFileSync(resolve(root, p)))]));
  mkdirSync(`${output}.d`);
  const groups = Array.from({ length: 4 }, (_, i) => MASK_CASES.slice(i * 3, i * 3 + 3));
  const jobs = await runAuditPool(groups, 3, async (cases, index) => {
    const path = resolve(`${output}.d`, `native-${index}.json`);
    return { cases, path, native: await runCpuJob(root, maskCommands(cases), path) };
  });
  const failures = jobs.filter(j => j.error).map(j => j.error), rows = [], nativeArtifacts = [];
  const env = createSoftwareCanvas(root), canvas = env.createCanvas(240, 400), ctx = canvas.getContext('2d');
  try {
    for (const job of jobs.filter(j => j.value)) {
      const { cases, path, native } = job.value;
      assert.equal(native.apk_sha256, before['roomofprey1_64bit_v6.apk']);
      nativeArtifacts.push({ path, sha256: sha(readFileSync(path)), guest_sha256: native.guest_sha256 });
      const frames = native.observations.filter(row => row.frame);
      assert.equal(frames.length, cases.length);
      cases.forEach((c, index) => {
        ctx.fillStyle = `rgb(${c.color.join(',')})`; ctx.fillRect(0, 0, 240, 400);
        paintNativeMask(ctx, c.x, c.y, c.radius, { x: 0, y: 0, w: 240, h: 400 });
        rows.push({ ...c, ...compare565(nativeFrameBytes(frames[index]), ctx.getImageData(0, 0, 240, 400).data) });
      });
    }
  } finally { env.restore(); }
  const after = Object.fromEntries(paths.map(p => [p, sha(readFileSync(resolve(root, p)))]));
  const sealed = JSON.stringify(before) === JSON.stringify(after);
  const summary = { cases: rows.length, equal: rows.filter(r => !r.different_pixels).length,
    differing_pixels: rows.reduce((n, r) => n + r.different_pixels, 0) };
  const result = { status: !sealed || failures.length || rows.length !== MASK_CASES.length ? 'INCOMPLETE'
    : summary.differing_pixels ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    scope: '12 explicit shape0 RGB565 full-frame primitive cases; composed frames and all possible inputs not certified',
    before, after, sealed, summary, failures, rows, native_artifacts: nativeArtifacts, runtime: env.runtime };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  return result;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.equal(process.argv.length, 4); assert.equal(process.argv[2], '--output');
  const result = await runMaskAudit(process.cwd(), process.argv[3]);
  console.log(JSON.stringify({ status: result.status, summary: result.summary, failures: result.failures }));
  process.exitCode = result.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
