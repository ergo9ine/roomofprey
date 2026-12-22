import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rop6Ph3EffectiveMs } from '../../../src/packs/rop6/resources/slim-manifest.js';
import { ROP6_PH2_DEFER_AFTER_MS } from '../../../src/packs/rop6/resources/asset-transport.js';

import {
  SITE_LIMIT,
  parseBuildArgs,
  parsePackSelection,
  runBuild,
} from '../../../scripts/build.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');

test('Phase 4 Pack 6: scripts/build.mjs deploy profile flags filter Pack 6 audio without deleting cut content', async () => {
  assert.deepEqual(parsePackSelection('1,2,3,4,5'), [1, 2, 3, 4, 5]);
  assert.deepEqual(parsePackSelection('6'), [6]);
  assert.deepEqual(parseBuildArgs(['--packs=6', '--audio=reachable']), { packs: [6], audioMode: 'reachable' });
  assert.deepEqual(parseBuildArgs(['--packs=1,2,3,4,5,6', '--audio=core']), { packs: [1, 2, 3, 4, 5, 6], audioMode: 'core' });
  assert.throws(() => parseBuildArgs(['--no-bundle']), /retired/);

  // Cut-content preservation on real repo disk (P6-01 12,982 MP3s incl. 587 unreferenced; P6-04 433.png)
  const audioFiles = fs.readdirSync(path.join(ROOT, 'public/assets6/audio')).filter((f) => f.endsWith('.mp3'));
  assert.equal(audioFiles.length, 12982, 'all 12,982 Pack 6 MP3s (incl. 587 unreferenced) preserved on disk');
  const bin433 = path.join(ROOT, 'reference/assets/rop6/files/000001.bin');
  assert.equal(fs.existsSync(bin433), true, '433.png preserved at reference/assets/rop6/files/000001.bin');
  assert.equal(fs.statSync(bin433).size, 41110, '433.png byte length intact');

  // Real isolated temp build verifying --packs=6 --audio=core runs bundled and stays strictly under 1 GiB SITE_LIMIT
  const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'rop6-p4-build-'));
  try {
    const coreRes = await runBuild({ distDir: dist, packs: [6], audioMode: 'core', quiet: true });
    assert.equal(coreRes.bundled, true, 'canonical build always bundles via devDependencies esbuild');
    assert.equal(fs.existsSync(path.join(dist, 'src')), false, 'dist/src/ is permanently retired');
    assert.equal(fs.existsSync(path.join(dist, 'pack-manifest.v2.json')), true, 'dist/pack-manifest.v2.json emitted');
    assert.ok(coreRes.total < SITE_LIMIT, `pack6 core build fits under SITE_LIMIT (${coreRes.total} < ${SITE_LIMIT})`);
    assert.equal(coreRes.profile.withinSiteLimit, true);
    assert.equal(coreRes.trees.assets6.decision, 'core');
    assert.equal(coreRes.trees.assets6.dropped, 12430, 'core drops voice + unreferenced MP3s in dist/ only');
    assert.equal(fs.existsSync(path.join(dist, 'assets')), false, '--packs=6 omits pack 1 assets from dist/');
    assert.equal(fs.existsSync(path.join(dist, 'assets6/audio/s472.mp3')), true, 'core retains BGM MP3');
    const slimPath = path.join(dist, 'assets6/manifest.boot.json');
    const slim = JSON.parse(fs.readFileSync(slimPath, 'utf8'));
    const stagedBytes = fs.statSync(path.join(ROOT, 'public/assets6/manifest.json')).size;
    assert.equal(slim.fullBytes, fs.statSync(path.join(dist, 'assets6/manifest.json')).size);
    assert.equal(slim.slimBytes, fs.statSync(slimPath).size);
    assert.ok(slim.fullBytes < stagedBytes, 'the filtered record shrank');
    assert.ok(rop6Ph3EffectiveMs(100, slim) >= ROP6_PH2_DEFER_AFTER_MS, 'a 100 ms core boot defers the story data');
    assert.ok(rop6Ph3EffectiveMs(10, slim) < ROP6_PH2_DEFER_AFTER_MS, 'local core boot stays fast');
    assert.equal(rop6Ph3EffectiveMs(100, slim), 100 * stagedBytes / slim.slimBytes);
    const distAudio = fs.readdirSync(path.join(dist, 'assets6/audio')).filter((f) => f.endsWith('.mp3'));
    assert.equal(distAudio.length, 552, 'core keeps 552 BGM+SFX MP3s in dist/');
    const afterSourceAudio = fs.readdirSync(path.join(ROOT, 'public/assets6/audio')).filter((f) => f.endsWith('.mp3'));
    assert.equal(afterSourceAudio.length, 12982, 'source public/assets6/audio/ untouched (0 deletions)');
  } finally {
    fs.rmSync(dist, { recursive: true, force: true });
  }
});
