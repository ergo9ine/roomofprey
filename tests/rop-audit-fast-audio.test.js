import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { extractHostFunctions, nativeMapTrack, runFastAudit } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('audio oracle resets to map header and permits an immediate entry override', () => {
  assert.equal(nativeMapTrack(2), 'bgm:2');
  assert.equal(nativeMapTrack(2, { id: 6, enabled: 1 }), 'bgm:6');
  assert.equal(nativeMapTrack(2, { id: 6, enabled: 0 }), 'stop');
  for (const id of [-1, 9, 2.5, NaN]) assert.throws(() => nativeMapTrack(id), /0\.\.8/);
  assert.throws(() => nativeMapTrack(0, { id: 0, enabled: 2 }), /0 or 1/);
});

test('host extraction uses actual declarations and rejects missing seams', () => {
  const result = extractHostFunctions('export function chosen() { return 17; }\nfunction ignored() {}', ['chosen']);
  assert.equal(result.source, 'function chosen() { return 17; }');
  assert.match(result.hashes.chosen, /^[0-9a-f]{64}$/);
  const crlf = extractHostFunctions('function chosen() {\r\n return 17;\r\n}', ['chosen']);
  const lf = extractHostFunctions('function chosen() {\n return 17;\n}', ['chosen']);
  assert.notEqual(crlf.hashes.chosen, lf.hashes.chosen);
  assert.equal(crlf.hashes_lf.chosen, lf.hashes_lf.chosen);
  assert.throws(() => extractHostFunctions('function other() {}', ['chosen']), /Missing host function chosen/);
  assert.throws(() => extractHostFunctions('const chosen = () => 17;', ['chosen']), /Missing host function chosen/);
});

test('audio host seam retains partial/fail-closed coverage without pinning known game bugs', {
  skip: !existsSync(resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32')) && 'local reviewed ARM binary is not available',
}, async () => {
  const result = await runFastAudit(ROOT, { measureSource: false });
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.full_audio_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null);
  assert.equal(result.source_after, null);
  assert.equal(result.tools_unchanged, true);
  assert.deepEqual(result.checks.map((row) => row.cases), [90, 162, 162, 9]);
  assert.equal(result.cases, 423);
  assert.equal(result.mismatches, result.checks.reduce((sum, row) => sum + row.mismatches, 0));
  assert.equal(result.census.maps, 71);
  assert.ok(result.census.bgm_sites.length > 0);
  assert.equal(result.census.entry_bgm_sites + result.census.non_entry_bgm_sites, result.census.bgm_sites.length);
  assert.ok(result.census.bgm_sites.every((site) => Array.isArray(site.operands)));
  // 12 original seams + the three native map-BGM/quicksave-gate functions the Process now
  // calls (26d8ddcc/543ce62e); every extracted name is pinned so growth stays deliberate.
  const extractedNames = ['releaseAudioElement', 'mediaErrorOf', 'createAudioOwner', 'createAudioGuard',
    'trackKeyFor', 'ensureTrack', 'stopBgmPlayback', 'processEffects', 'gameStep',
    'syncPlacedBank', 'dialogueKeyOf', 'tickDialogueReveal',
    'nativeMapBgmKey', 'serviceNativeMapBgm', 'pendingQuickSaveIsCurrent'].sort();
  assert.deepEqual(Object.keys(result.extracted_host_sha256).sort(), extractedNames);
  assert.deepEqual(Object.keys(result.extracted_host_lf_sha256).sort(), extractedNames);
  assert.ok(result.not_checked.length > 0);
  await assert.rejects(runFastAudit(ROOT, { measureSource: false }), /fresh process/);
});
