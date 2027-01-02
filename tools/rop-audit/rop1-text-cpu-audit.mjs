#!/usr/bin/env node
// Original map-string bytes through actual ARM H3 vs production bitmap layout.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadVmBoundaryModules, readVmCorpus } from './rop1-vm-boundaries-fast-audit.mjs';
import { runAuditPool } from './rop1-recheck-batch.mjs';
import { createSoftwareCanvas, runCpuJob, NATIVE_BOOT, nativeFrameBytes, compare565, sha } from './rop1-cpu-render-harness.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
export function readMapStrings(root) {
  const maps = JSON.parse(readFileSync(resolve(root, 'public/assets/maps.json'))).maps, decoder = new TextDecoder('euc-kr', { fatal: true });
  const rows = [];
  for (const map of maps) {
    const raw = readFileSync(resolve(root, '.analysis/rop1/analysis/records', map.path.replace('/', '_') + '.bin'));
    for (const s of map.strings.entries) {
      const bytes = raw.subarray(s.offset, s.offset + s.byteLength);
      assert.equal(bytes.length, s.byteLength); assert.equal(raw[s.offset + s.byteLength], 0);
      assert.equal(decoder.decode(bytes), s.text); assert.ok(!bytes.includes(0));
      rows.push({ key: `${map.id}:${s.id}`, map: map.id, id: s.id, offset: s.offset, text: s.text,
        byteLength: s.byteLength, bytes_sha256: sha(bytes), hex: Buffer.concat([bytes, Buffer.from([0])]).toString('hex') });
    }
  }
  assert.equal(rows.length, 3960); return rows;
}
export function textCommands(rows) {
  const fb = { indirect: { symbol: '_lcdG' } }, commands = [...NATIVE_BOOT, 'loadCommon'].map(call => ({ call }));
  for (const s of rows) commands.push(
    { call: 'DM_FillRectRGB', args: [fb, 0, 0, 240, 400, 0, 0, 0] },
    { call: 'HF_SetColor', args: [255, 255, 255] },
    { call: 'HF_DrawTextAnchorH3', args: [fb, 11, 10, 218, 1, { hex: s.hex }, 0, 0, s.byteLength, 0] },
    { frame: s.key });
  return commands;
}
async function compareText(root, inputs, natives) {
  const m = {};
  for (const [key, path] of Object.entries({ assets: 'src/resources/assets.js', renderer: 'tests/helpers/legacy-canvas2d-renderer.js', font: 'src/platform/classic/font.js', text: 'src/platform/classic/text.js' }))
    m[key] = await import(pathToFileURL(resolve(root, path)).href);
  const env = createSoftwareCanvas(root), canvas = env.createCanvas(240, 400), ctx = canvas.getContext('2d');
  try {
    const font = m.font.createBitmapFont(JSON.parse(readFileSync(resolve(root, 'public/assets/font.json'))));
    const manifest = m.assets.loadManifest(env.manifest, { base: '/' }), renderer = new m.renderer.Renderer(canvas);
    const refs = m.assets.groupChildren(manifest, 'c/RPT1');
    const icons = await Promise.all(refs.map(i => renderer.loadImage(i.src, i.format))), byKey = new Map(inputs.map(r => [r.key, r])), rows = [];
    for (const native of natives) for (const frame of native.observations.filter(r => r.frame)) {
      const s = byKey.get(frame.frame); assert.ok(s); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 240, 400);
      const layout = m.text.layoutText(s.text, { font, width: 218, maxLines: 1000, iconWidths: refs.map(i => i.width) });
      assert.equal(layout.pages.length, 1);
      m.text.drawLaidOutPage(ctx, font, layout.pages[0], 11, 10, { drawIcon: (c, i, x, y) => c.drawImage(icons[i], x, y) });
      rows.push({ key: s.key, source_sha256: s.bytes_sha256, source_byte_length: s.byteLength,
        lines: layout.pages[0].lines.length, ...compare565(nativeFrameBytes(frame), ctx.getImageData(0, 0, 240, 400).data) });
    }
    return { rows, software_canvas_runtime: env.runtime, software_canvas_package_sha256: env.package_sha256 };
  } finally { env.restore(); }
}
async function main() {
  let root = process.cwd(), output, limit; const args = process.argv.slice(2), flags = new Set();
  for (let i = 0; i < args.length; i++) {
    const flag = args[i]; assert.ok(['--root', '--output', '--limit'].includes(flag) && !flags.has(flag) && args[i + 1]); flags.add(flag);
    const value = args[++i]; if (flag === '--root') root = resolve(value); else if (flag === '--output') output = resolve(value); else limit = Number(value);
  }
  assert.ok(output && !existsSync(output)); const outDir = `${output}.d`; assert.ok(!existsSync(outDir)); mkdirSync(outDir);
  const before = fingerprint(root), started = performance.now(), m = await loadVmBoundaryModules(root), corpus = readVmCorpus(root, m);
  const all = readMapStrings(root); if (limit !== undefined) assert.ok(Number.isInteger(limit) && limit > 0 && limit <= all.length);
  const inputs = all.slice(0, limit ?? all.length), groups = Array.from({ length: Math.ceil(inputs.length / 500) }, (_, i) => inputs.slice(i * 500, i * 500 + 500));
  const jobs = await runAuditPool(groups, 3, async (group, index) => {
    const output = resolve(outDir, `native-${index}.json`), native = await runCpuJob(root, textCommands(group), output);
    console.log(JSON.stringify({ finished_group: index, strings: group.length })); return { output, native };
  });
  const failures = jobs.filter(j => j.error).map(j => ({ keys: j.job.map(r => r.key), error: j.error }));
  const comparison = await compareText(root, inputs, jobs.filter(j => j.value).map(j => j.value.native));
  const after = fingerprint(root), summary = { corpus_strings: all.length, planned_strings: inputs.length, checked_strings: comparison.rows.length,
    equal_strings: comparison.rows.filter(r => r.different_pixels === 0).length,
    differing_strings: comparison.rows.filter(r => r.different_pixels > 0).length,
    strings_exceeding_screen_height: comparison.rows.filter(r => r.lines > 26).length };
  const result = { schema_version: 1, pack: 1, audit_kind: 'original-arm-h3-map-string-corpus', full_pack_parity: 'NOT_PROVEN',
    status: failures.length || comparison.rows.length !== inputs.length || before.fingerprint !== after.fingerprint ? 'INCOMPLETE' : summary.differing_strings ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH',
    source_before: before, source_after: after, original_map_digest: corpus.raw_map_digest, ...comparison, summary, failures,
    native_artifacts: jobs.filter(j => j.value).map(j => ({ path: j.value.output, sha256: sha(readFileSync(j.value.output)) })),
    not_checked: ['All original map strings at width218, left anchor11,10, full source length, white reset, unpaged',
      'Native ARM H3 and actual bitmap/markup painter, including inline colors/icons; this isolates text without room/dialogue chrome',
      'Long text clips at the actual240x400 screen; overflow below screen is reported, not claimed checked',
      'Paging/reveal timing and actual dialogue composition are separate tests; this is not full play or device output'],
    duration_ms: Math.round(performance.now() - started) };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ output, status: result.status, summary, failures, duration_ms: result.duration_ms }));
  process.exitCode = result.status === 'INCOMPLETE' ? 2 : result.status === 'DIFFERENCES_FOUND' ? 1 : 0;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
