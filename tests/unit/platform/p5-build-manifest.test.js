/** Phase 5 Wave 5A — Canonical esbuild Single-Bundle Build, Parallel I/O,
 *  Unified Pack Manifest v2 (`scripts/lib/pack-manifest-v2.mjs`), < 1 GiB
 *  6-Pack Core Deploy Profile, and Strict-Subpath Preview Verification.
 *
 * Suite by name: `node --test tests/p5-build-manifest.test.js`
 * @module tests/p5-build-manifest
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  SITE_LIMIT,
  PACK_MANIFEST_V2_NAME,
  ROP6_PH3_BUNDLE_DIR,
  ROP6_PH3_SLIM_NAME,
  runBuild,
} from '../../../scripts/build.mjs';
import {
  PACK_MANIFEST_V2_SCHEMA,
  PACK_DIR_BY_ID,
  buildPackManifestV2,
  validatePackManifestV2,
  runBoundedPool,
  compareAscii,
} from '../../../scripts/lib/pack-manifest-v2.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

async function makeSyntheticRepo() {
  const rootDir = await mkdtemp(path.join(os.tmpdir(), 'p5-build-syn-'));
  const write = async (rel, body) => {
    await mkdir(path.dirname(path.join(rootDir, rel)), { recursive: true });
    await writeFile(path.join(rootDir, rel), body);
  };
  await write('public/index.html', '<!doctype html><title>p5</title><script type="module" src="src/entry.js"></script>');
  await write('public/styles.css', 'body{margin:0}');
  await write('public/manifest.webmanifest', '{"name":"rop"}');
  await write('public/sw.js', "const BUILD_ID = '__ROP_BUILD_ID__';\nconst PRECACHE = __ROP_PRECACHE__;\n");
  await write('src/entry.js', 'export const ok = true;\nawait import("./packs/rop1/index.js");\n');
  await write('src/packs/rop1/index.js', 'export async function bootPack1() { return { pack: 1 }; }\n');
  for (const name of ['manifest.json', 'sprites.json', 'maps.json', 'font.json', 'catalogs.json', 'linked-text.json']) {
    await write(`public/assets/${name}`, `{"f":"${name}"}`);
  }
  await write('public/assets2/manifest.json', '{"pack":2}');
  await write('public/assets2/audio/bgm.ogg', 'ogg2');
  const p5Buf = Buffer.from('pack5-container');
  const p6Buf = Buffer.from('pack6-container');
  const p6Aud = Buffer.from('pack6-mp3');
  await write('public/assets5/containers/c1.png', p5Buf);
  await write('public/assets5/manifest.json', JSON.stringify({
    kind: 'rop5.manifest',
    files: { 'containers/c1.png': { bytes: p5Buf.length, sha256: sha(p5Buf) } },
    delivery: { containerDir: 'containers/', hotSets: [] },
  }));
  await write('public/assets6/containers/c1.png', p6Buf);
  await write('public/assets6/audio/a1.mp3', p6Aud);
  await write('public/assets6/manifest.json', JSON.stringify({
    kind: 'rop6.manifest',
    counts: { fttContainers: 1, imageSets: 1, nonPng: { mp3: 1 } },
    delivery: { containerDir: 'containers/', hotSets: [] },
    refused: [],
    files: {
      'containers/c1.png': { bytes: p6Buf.length, sha256: sha(p6Buf) },
      'audio/a1.mp3': { bytes: p6Aud.length, sha256: sha(p6Aud) },
    },
  }));
  return rootDir;
}

test('pack-manifest-v2: runBoundedPool preserves order and propagates errors', async () => {
  const input = [1, 2, 3, 4, 5, 6, 7, 8];
  const out = await runBoundedPool(input, 3, async (x) => {
    await new Promise((r) => setTimeout(r, (9 - x) * 2));
    return x * 10;
  });
  assert.deepEqual(out, [10, 20, 30, 40, 50, 60, 70, 80]);
  await assert.rejects(
    runBoundedPool([1, 2, 3, 4], 2, async (x) => {
      if (x === 3) throw new Error('boom-3');
      return x;
    }),
    /boom-3/,
  );
  assert.equal(compareAscii('a', 'b'), -1);
  assert.equal(compareAscii('b', 'a'), 1);
  assert.equal(compareAscii('a', 'a'), 0);
});

test('pack-manifest-v2: validatePackManifestV2 accepts valid docs and rejects malformed shapes', async () => {
  const tmpDist = await mkdtemp(path.join(os.tmpdir(), 'p5-v2-unit-'));
  try {
    await mkdir(path.join(tmpDist, 'assets'), { recursive: true });
    await writeFile(path.join(tmpDist, 'assets', 'manifest.json'), '{"ok":1}');
    await writeFile(path.join(tmpDist, 'assets', 'sprites.json'), '{"s":1}');
    const entryBuf = Buffer.from('export const x=1;');
    const built = await buildPackManifestV2({
      distDir: tmpDist,
      selectedPacks: [1],
      audioMode: 'all',
      siteLimitBytes: SITE_LIMIT,
      otherDistBytes: 1024,
      buildId: '0123456789ab',
      bundle: {
        dir: 'b',
        entryFile: 'entry.ABC123.js',
        workerFile: null,
        bytes: entryBuf.length,
        files: [{ file: 'entry.ABC123.js', bytes: entryBuf.length, sha256: sha(entryBuf) }],
      },
    });
    assert.deepEqual(validatePackManifestV2(built.doc), { ok: true, errors: [] });
    assert.equal(built.doc.schema, PACK_MANIFEST_V2_SCHEMA);
    assert.equal(built.doc.delivery.withinSiteLimit, true);
    assert.deepEqual(built.doc.packs['1'].boot.files, ['assets/manifest.json', 'assets/sprites.json']);

    // Mutated invalid shapes must fail validation cleanly
    assert.equal(validatePackManifestV2(null).ok, false);
    const badSchema = structuredClone(built.doc);
    badSchema.schema = 'rop.pack-manifest/1';
    assert.equal(validatePackManifestV2(badSchema).ok, false);

    const badSha = structuredClone(built.doc);
    badSha.packs['1'].files['manifest.json'].sha256 = 'not-a-sha';
    assert.equal(validatePackManifestV2(badSha).ok, false);

    const badBytes = structuredClone(built.doc);
    badBytes.packs['1'].totalBytes += 1;
    assert.equal(validatePackManifestV2(badBytes).ok, false);

    const badOrder = structuredClone(built.doc);
    badOrder.packs['1'].files = {
      'sprites.json': built.doc.packs['1'].files['sprites.json'],
      'manifest.json': built.doc.packs['1'].files['manifest.json'],
    };
    assert.equal(validatePackManifestV2(badOrder).ok, false);

    const badBoot = structuredClone(built.doc);
    badBoot.packs['1'].boot.files.push('assets/missing.json');
    assert.equal(validatePackManifestV2(badBoot).ok, false);

    const badBundle = structuredClone(built.doc);
    badBundle.delivery.bundle.bytes += 5;
    assert.equal(validatePackManifestV2(badBundle).ok, false);
  } finally {
    await rm(tmpDist, { recursive: true, force: true });
  }
});

test('parallel build determinism: two consecutive builds emit byte-identical bundle, sw.js, index.html, slim & pack-manifest.v2.json', async () => {
  const rootDir = await makeSyntheticRepo();
  const distA = path.join(rootDir, 'dist-a');
  const distB = path.join(rootDir, 'dist-b');
  try {
    const [repA, repB] = [
      await runBuild({ rootDir, distDir: distA, quiet: true }),
      await runBuild({ rootDir, distDir: distB, quiet: true }),
    ];
    assert.equal(repA.bundled, true);
    assert.equal(repB.bundled, true);
    assert.equal(fs.existsSync(path.join(distA, 'src')), false, 'dist-a has no src/');
    assert.equal(fs.existsSync(path.join(distB, 'src')), false, 'dist-b has no src/');
    assert.equal(repA.buildId, repB.buildId, 'deterministic buildId across parallel builds');
    assert.equal(repA.manifestV2.sha256, repB.manifestV2.sha256, 'byte-identical pack-manifest.v2.json across runs');
    assert.equal(
      (await readFile(path.join(distA, PACK_MANIFEST_V2_NAME))).compare(await readFile(path.join(distB, PACK_MANIFEST_V2_NAME))),
      0,
    );
    assert.equal(
      (await readFile(path.join(distA, 'sw.js'))).compare(await readFile(path.join(distB, 'sw.js'))),
      0,
    );
    assert.equal(
      (await readFile(path.join(distA, 'index.html'))).compare(await readFile(path.join(distB, 'index.html'))),
      0,
    );
    assert.equal(
      (await readFile(path.join(distA, 'assets6', ROP6_PH3_SLIM_NAME))).compare(await readFile(path.join(distB, 'assets6', ROP6_PH3_SLIM_NAME))),
      0,
    );
    assert.deepEqual(repA.bundle.files, repB.bundle.files);
  } finally {
    await rm(rootDir, { recursive: true, force: true });
  }
});

test('Phase 5 real 6-pack core profile (--packs=1..6 --audio=core): < 1 GiB, bundled, no dist/src/, valid v2 manifest, 0 cut-content loss & --strict-subpath preview', { timeout: 180_000 }, async () => {
  const distDir = await mkdtemp(path.join(os.tmpdir(), 'p5-core-6pack-'));
  let previewChild = null;
  try {
    const res = await runBuild({
      distDir,
      packs: [1, 2, 3, 4, 5, 6],
      audioMode: 'core',
      quiet: true,
    });
    assert.equal(res.bundled, true, 'bundled === true');
    assert.equal(fs.existsSync(path.join(distDir, 'src')), false, 'dist/src/ is absent');
    assert.equal(res.byPack.src, undefined, 'byPack.src is undefined');
    assert.ok(res.total < SITE_LIMIT, `all 6 packs core build must fit strictly under 1 GiB (${res.total} < ${SITE_LIMIT})`);
    assert.equal(res.profile.withinSiteLimit, true);
    assert.deepEqual(res.profile.packs, [1, 2, 3, 4, 5, 6]);
    assert.equal(res.profile.audioMode, 'core');

    // Bundle structure: entry + decode-worker + independent split pack chunks
    assert.match(res.bundle.entryFile, /^entry\.[A-Za-z0-9]+\.js$/);
    assert.match(res.bundle.workerFile, /^decode-worker\.[A-Za-z0-9]+\.js$/);
    assert.ok(res.bundle.files.length >= 8, `expected split pack chunks + entry + worker (got ${res.bundle.files.length})`);

    // Unified pack-manifest.v2.json covers all 6 packs with exact SHA-256 verification
    const v2Raw = await readFile(path.join(distDir, PACK_MANIFEST_V2_NAME), 'utf-8');
    const v2 = JSON.parse(v2Raw);
    assert.deepEqual(validatePackManifestV2(v2), { ok: true, errors: [] });
    assert.equal(v2.delivery.withinSiteLimit, true);
    assert.equal(v2.delivery.audioMode, 'core');
    assert.deepEqual(v2.delivery.packs, [1, 2, 3, 4, 5, 6]);
    assert.equal(v2.summary.presentPacks, 6);
    assert.equal(v2.packs['6'].boot.manifest, `assets6/${ROP6_PH3_SLIM_NAME}`);
    assert.equal(v2.packs['6'].boot.slimManifest, `assets6/${ROP6_PH3_SLIM_NAME}`);
    for (const id of [1, 2, 3, 4, 5, 6]) {
      const p = v2.packs[String(id)];
      assert.equal(p.present, true, `pack ${id} present in v2 manifest`);
      assert.equal(p.dir, PACK_DIR_BY_ID[id]);
      assert.equal(p.fileCount, res.byPack[p.dir].n, `pack ${id} fileCount matches byPack`);
      assert.equal(p.totalBytes, res.byPack[p.dir].bytes, `pack ${id} totalBytes matches byPack`);
      // Spot-check SHA-256 of each pack's boot manifest on disk
      const bootRel = p.boot.manifest.slice(`${p.dir}/`.length);
      const diskBuf = await readFile(path.join(distDir, p.dir, bootRel));
      assert.equal(p.files[bootRel].bytes, diskBuf.length);
      assert.equal(p.files[bootRel].sha256, sha(diskBuf));
    }

    // Core audio kept 552 MP3s in dist/ while ALL 12,982 source MP3s stay untouched
    const distAudio = Object.keys(v2.packs['6'].files).filter((k) => k.startsWith('audio/') && k.endsWith('.mp3'));
    assert.equal(distAudio.length, 552, 'core profile keeps 552 Pack 6 BGM+SFX MP3s in dist/');
    const srcAudio = fs.readdirSync(path.join(ROOT, 'public/assets6/audio')).filter((f) => f.endsWith('.mp3'));
    assert.equal(srcAudio.length, 12982, 'all 12,982 source Pack 6 MP3s preserved on disk (0 cut-content loss)');

    // Verify scripts/preview-pages.mjs --strict-subpath serves all 6 packs cleanly with MIME + Range
    const port = await freePort();
    previewChild = spawn(process.execPath, [path.join(ROOT, 'scripts', 'preview-pages.mjs'), '--strict-subpath'], {
      cwd: ROOT,
      env: { ...process.env, PAGES_PORT: String(port), PAGES_DIST_DIR: distDir },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const base = `http://127.0.0.1:${port}`;
    const t0 = Date.now();
    for (;;) {
      try {
        const probe = await fetch(`${base}/roomofprey/`);
        if (probe.ok) { await probe.text(); break; }
      } catch { /* waiting for listen */ }
      assert.ok(Date.now() - t0 < 10_000, 'preview-pages --strict-subpath did not start in time');
      await new Promise((r) => setTimeout(r, 100));
    }

    const rootReq = await fetch(`${base}/`);
    assert.equal(rootReq.status, 404, '--strict-subpath rejects domain root /');
    await rootReq.arrayBuffer();

    const srcReq = await fetch(`${base}/roomofprey/src/packs/rop1/index.js`);
    assert.equal(srcReq.status, 404, '/roomofprey/src/packs/rop1/index.js returns 404 (no dist/src/)');
    await srcReq.arrayBuffer();

    const entryReq = await fetch(`${base}/roomofprey/${ROP6_PH3_BUNDLE_DIR}/${res.bundle.entryFile}`);
    assert.equal(entryReq.status, 200);
    assert.equal(entryReq.headers.get('content-type'), 'text/javascript; charset=utf-8');
    await entryReq.arrayBuffer();

    const v2Req = await fetch(`${base}/roomofprey/${PACK_MANIFEST_V2_NAME}`);
    assert.equal(v2Req.status, 200);
    assert.equal(v2Req.headers.get('content-type'), 'application/json; charset=utf-8');
    await v2Req.arrayBuffer();

    // Check one asset from each of Packs 1..6 + Range 206 on Pack 5 & 6 audio/container
    for (const rel of [
      'assets/manifest.json',
      'assets2/manifest.json',
      'assets3/manifest.json',
      'assets4/manifest.json',
      'assets5/manifest.json',
      'assets6/manifest.boot.json',
    ]) {
      const r = await fetch(`${base}/roomofprey/${rel}`);
      assert.equal(r.status, 200, `${rel} serves 200 under --strict-subpath`);
      assert.equal(r.headers.get('content-type'), 'application/json; charset=utf-8');
      await r.arrayBuffer();
    }
    const r206 = await fetch(`${base}/roomofprey/assets6/containers/image.png`, { headers: { Range: 'bytes=0-63' } });
    assert.equal(r206.status, 206, 'Pack 6 container serves 206 Partial Content');
    assert.equal((await r206.arrayBuffer()).byteLength, 64);

    const mp3206 = await fetch(`${base}/roomofprey/assets6/audio/s472.mp3`, { headers: { Range: 'bytes=0-127' } });
    assert.equal(mp3206.status, 206, 'Pack 6 core MP3 serves 206 Partial Content');
    assert.equal(mp3206.headers.get('content-type'), 'audio/mpeg');
    assert.equal((await mp3206.arrayBuffer()).byteLength, 128);
  } finally {
    if (previewChild && previewChild.exitCode === null) previewChild.kill();
    await rm(distDir, { recursive: true, force: true });
  }
});
