#!/usr/bin/env node
// Calibrate actual original RGB565 alpha against actual software Canvas2D.
// This finite primitive probe does not itself certify every composed game frame.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSoftwareCanvas, runCpuJob, NATIVE_BOOT, nativeFrameBytes, compare565, sha } from './rop1-cpu-render-harness.mjs';

export const COLORS = [
  [[255, 255, 255], [0, 0, 0]], [[128, 128, 128], [0, 0, 0]],
  [[248, 252, 248], [255, 255, 255]], [[0, 0, 0], [128, 64, 192]],
  [[56, 132, 216], [229, 41, 117]], [[200, 80, 32], [27, 212, 233]],
];
export const rgb565 = ([r, g, b]) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
// Personally reviewed DM_FillRectAlphaRGB 0x32b20 (zero fast return),
// 0x32cc4..0x32d48 (RGB565 multiply, integer shifts, repack).
export function nativeAlpha565(dst, src, alpha) {
  if (!alpha) return rgb565(dst);
  const prior = [(dst[0] >> 3) << 3, (dst[1] >> 2) << 2, (dst[2] >> 3) << 3];
  return rgb565(src.map((v, i) => (v * alpha + prior[i] * (255 - alpha)) >> 8));
}
export function alphaCases() {
  return COLORS.flatMap(([dst, src], pair) => Array.from({ length: 256 }, (_, alpha) => {
    const index = pair * 256 + alpha;
    return { pair, dst, src, alpha, x: (index % 60) * 4, y: Math.floor(index / 60) * 4 };
  }));
}
export function alphaCommands(cases = alphaCases()) {
  const fb = { indirect: { symbol: '_lcdG' } }, commands = NATIVE_BOOT.map(call => ({ call }));
  for (const c of cases) commands.push({ call: 'DM_FillRectRGB', args: [fb, c.x, c.y, 4, 4, ...c.dst] },
    { call: 'DM_FillRectAlphaRGB', args: [fb, c.x, c.y, 4, 4, c.alpha, ...c.src] });
  commands.push({ frame: 'alpha-grid' }); return commands;
}
const HERE = dirname(fileURLToPath(import.meta.url));
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2), seen = new Set();
  for (let i = 0; i < args.length; i++) { const flag = args[i]; assert.ok(['--root', '--output'].includes(flag) && !seen.has(flag) && args[i + 1]); seen.add(flag);
    const value = args[++i]; if (flag === '--root') root = resolve(value); else output = resolve(value); }
  assert.ok(output && !existsSync(output));
  const before = fingerprint(root), started = performance.now(), cases = alphaCases();
  const native = await runCpuJob(root, alphaCommands(cases), `${output}.native.json`), env = createSoftwareCanvas(root);
  let rows, comparison;
  try {
    const bytes = nativeFrameBytes(native.observations.find(o => o.frame)), canvas = env.createCanvas(240, 400), ctx = canvas.getContext('2d');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 240, 400);
    rows = cases.map(c => {
      ctx.globalAlpha = 1; ctx.fillStyle = `rgb(${c.dst.join(',')})`; ctx.fillRect(c.x, c.y, 4, 4);
      ctx.globalAlpha = c.alpha / 255; ctx.fillStyle = `rgb(${c.src.join(',')})`; ctx.fillRect(c.x, c.y, 4, 4); ctx.globalAlpha = 1;
      const original = bytes.readUInt16LE((c.y * 240 + c.x) * 2), derived = nativeAlpha565(c.dst, c.src, c.alpha);
      assert.equal(original, derived, 'ARM execution must independently confirm reviewed integer formula');
      const web = rgb565(ctx.getImageData(c.x, c.y, 1, 1).data);
      return { ...c, original, derived, software_canvas: web, differs: original !== web };
    });
    comparison = compare565(bytes, ctx.getImageData(0, 0, 240, 400).data);
  } finally { env.restore(); }
  const after = fingerprint(root), result = { schema_version: 1, pack: 1, audit_kind: 'original-arm-alpha-primitive-calibration', full_pack_parity: 'NOT_PROVEN',
    status: before.fingerprint !== after.fingerprint ? 'INCOMPLETE' : rows.some(r => r.differs) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    source_before: before, source_after: after, software_canvas_runtime: env.runtime,
    native_artifact: { path: `${output}.native.json`, sha256: sha(readFileSync(`${output}.native.json`)) },
    summary: { color_pairs: COLORS.length, alpha_values: 256, cases: rows.length, original_formula_matches: rows.length, differing_cases: rows.filter(r => r.differs).length }, rows, comparison,
    not_checked: ['Six explicit source/destination colors, all256 alpha values, original16-bit framebuffer mode only',
      'Not a claim that all software-vs-native title/room differences are caused by this primitive', 'No browser/Android compositor or physical output is used'], duration_ms: Math.round(performance.now() - started) };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' }); console.log(JSON.stringify({ output, status: result.status, summary: result.summary, duration_ms: result.duration_ms }));
  process.exitCode = result.status === 'INCOMPLETE' ? 2 : result.status === 'DIFFERENCES_FOUND' ? 1 : 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
