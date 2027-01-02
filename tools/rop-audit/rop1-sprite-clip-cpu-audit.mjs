#!/usr/bin/env node
// Real C0 frames for normal MI and packed GM overhang witnesses. Not all routes.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPatchPolicy, getActivePatchPolicy, setActivePatchPolicy } from '../../src/packs/rop1/domain/patches/policy.js';
import { entryCursorCommands, compareEntryGroup } from './rop1-entry-pixel-cpu-audit.mjs';
import { runCpuJob, verifyCpuRuntime, sha } from './rop1-cpu-render-harness.mjs';
import { verifyNativeCommands } from './rop1-mini-action-pixel-audit.mjs';

export const CLIP_MAPS = [20, 107, 115];
export function spriteClipCommands() {
  const commands = entryCursorCommands(CLIP_MAPS, 12);
  commands.splice(9, 0, ...['Gbm_DrawGbmImg', 'GM_DrawImageMirrorClip565'].map(watch => ({ watch })));
  return commands;
}
const fingerprint = root => JSON.parse(execFileSync(process.execPath,
  [resolve(root, 'tools/rop-audit/source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));

export async function compareSpriteClip(root, native, imageDir) {
  verifyNativeCommands(native, spriteClipCommands()); verifyCpuRuntime(native);
  assert.equal(native.apk_sha256, sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'))));
  assert.equal(native.guest_sha256, sha(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))));
  const dispatch = native.observed_calls.filter(r => r.name === 'GM_DrawImageMirrorClip565'
    && r.args[1] === 131 && r.args[2] === 273 && r.args[3] === 65 && r.args[4] === 31);
  assert.ok(dispatch.length > 0, 'Actual packed-GM overhang dispatch must execute');
  // Baseline arm: strict-original (every approved clip patch off) is the
  // ARM-equivalent configuration. Placed sprites keep their native LCD
  // overhang there, so the full frames must match the original RGB565
  // frames exactly. Negative control: the same strict baseline with only
  // the rest-frame switch ROP1-B380 enabled. These witness maps sit at
  // rest (no shake, no cover wipe), so B380 is the situation-appropriate
  // switch; enabling it clips the overhang to the room rect and must
  // differ from the original on every witness. (The retired control
  // flipped sprite.nativeLcdClip, which the current clip decision in
  // resolvePlacedSpriteClip no longer reads.)
  const previousPolicy = getActivePatchPolicy();
  let actual, legacy;
  try {
    setActivePatchPolicy(createPatchPolicy({ mode: 'strict-original' }));
    actual = await compareEntryGroup(root, native, CLIP_MAPS, 12, imageDir, new Set(CLIP_MAPS));
    setActivePatchPolicy(createPatchPolicy({ mode: 'strict-original', overrides: { 'ROP1-B380': true } }));
    legacy = await compareEntryGroup(root, native, CLIP_MAPS, 12, imageDir, new Set());
  } finally { setActivePatchPolicy(previousPolicy); }
  const rows = actual.rows.map((r, i) => ({ map: r.supplied_map, frame: r.frame,
    different_pixels: r.different_pixels, legacy_different_pixels: legacy.rows[i].different_pixels,
    legacy_bounds: legacy.rows[i].bounds, native_sha256: r.native_sha256, rgba_sha256: r.rgba_sha256 }));
  assert.equal(rows.length, 36);
  assert.ok(rows.every(r => r.different_pixels === 0), 'Full-frame CPU witnesses must match');
  for (const map of CLIP_MAPS) assert.ok(rows.some(r => r.map === map && r.legacy_different_pixels > 0), 'Old clip must fail each witness');
  return { rows, images: actual.images, packed_native_dispatch: dispatch, canvas_runtime: actual.canvas_runtime,
    summary: { maps: CLIP_MAPS.length, frames: rows.length, different_pixels: 0,
      legacy_different_pixels: rows.reduce((n,r) => n + r.legacy_different_pixels, 0) } };
}

export async function runSpriteClipAudit(root, output, nativePath = null) {
  root = resolve(root); output = resolve(output);
  assert.ok(!existsSync(output) && !existsSync(`${output}.d`), 'Fresh output required');
  mkdirSync(`${output}.d`); const before = fingerprint(root);
  if (nativePath) { nativePath = resolve(nativePath); assert.ok(existsSync(nativePath)); }
  else { nativePath = `${output}.native.json`; await runCpuJob(root, spriteClipCommands(), nativePath); }
  const bytes = readFileSync(nativePath), nativeHash = sha(bytes), native = JSON.parse(bytes);
  const result = await compareSpriteClip(root, native, `${output}.d`), after = fingerprint(root);
  verifyCpuRuntime(native);
  assert.equal(sha(readFileSync(nativePath)), nativeHash, 'Native artifact changed');
  assert.equal(native.apk_sha256, sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'))));
  assert.equal(native.guest_sha256, sha(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))));
  const report = { schema_version: 1, kind: 'pack1-original-placed-sprite-lcd-clipping',
    status: before.fingerprint === after.fingerprint ? 'CHECKED_DOMAINS_MATCH' : 'INCOMPLETE',
    source_before: before, source_after: after, native_artifact: { path: nativePath, sha256: nativeHash },
    original_apk_sha256: native.apk_sha256, ...result, full_pack_parity: 'NOT_PROVEN',
    not_checked: ['Supplied three map IDs and 12 C0 frames each, not all normal-play histories',
      'RGB565 software framebuffers, not Android compositor/browser CSS/color management',
      'Other owners (cursor, masks, background, HUD) keep their separate clipping contracts'] };
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' }); return report;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), seen = new Set(); let output, native;
  for (let i = 0; i < args.length; i += 2) {
    assert.ok(['--output','--native'].includes(args[i]) && !seen.has(args[i]) && args[i+1]);
    seen.add(args[i]); if (args[i] === '--output') output = args[i+1]; else native = args[i+1];
  }
  assert.ok(output); const report = await runSpriteClipAudit(process.cwd(), output, native);
  console.log(JSON.stringify({output,status:report.status,summary:report.summary}));
  if (report.status === 'INCOMPLETE') process.exitCode = 2;
}
