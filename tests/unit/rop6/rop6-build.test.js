/** rop6-build (P6-AF): the deploy build follows the delivery record, and the
 * static preview serves what pack 6 asks for. Three proof planes:
 *
 * A. MANIFEST-DRIVEN LIST (real records, no fixture): assets6/manifest.json
 *    .files is the copy list; delivery.audioDecision (the audio lane's landed
 *    record: decision "keep-all", provenance .analysis/rop6/audit/
 *    AE-audio-delivery.md) governs the audio lane; the empty images/ dir is
 *    never materialised; public/assets6.next/ is never an input; every shipped
 *    byte hashes to its record at source AND in dist. assets5 has no
 *    audioDecision -> copied as today (same record-driven walk proves today
 *    already equals the record). Unknown decision shapes refuse by name.
 * B. PACK 1-5 BYTE IDENTITY: a full real build, walked against source —
 *    counts + bytes + per-file sha256, plus the measured totals pinned against
 *    a 1 GiB / 100 MB reference size (NOT a deploy-target limit: the public target
 *    is GPT Sites per README §배포, which publishes no size limit; GitHub Pages is not used).
 * C. PREVIEW SERVER: scripts/preview-pages.mjs serves dist/ at / AND
 *    /roomofprey/ with correct types (mp3/otf/bin/webmanifest) and HTTP byte
 *    ranges (the dev-server P5-DD contract), because <audio> seeking speaks
 *    Range and Chromium aborts on a 200-to-a-ranged-request.
 *
 * Suite by name: `node --test tests/rop6-build.test.js` (one full build runs
 * once in `before`; the pack-1-5 copy of ~500 MB is walked twice, ~1 min).
 *
 * [p6-PH3] D. BOOT PACKAGING (XS-G1): dist/assets6/manifest.boot.json (the
 * title's own part, derived from the verified record, ALWAYS shipped for the
 * pack-6 record) + dist/b/*.js (the esbuild bundle) + the stamped dist/sw.js
 * + the rewritten dist/index.html (shipped when esbuild resolves, else the
 * loud legacy fallback: report.bundled=false). Every pin below branches on
 * buildReport.bundled, so the suite passes with and without a bundler; run it
 * WITH esbuild (an installed esbuild package or $ROP_ESBUILD) to exercise the
 * bundled path. resolveDelivery/keep stay record-pure (14,973).
 * @module tests/rop6-build
 */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import {
  runBuild,
  parseAudioDecision,
  resolveDelivery,
  rewriteBuiltIndex,
  PACK_MANIFEST_V2_NAME,
  ROP6_PH3_SLIM_NAME,
  ROP6_PH3_BUNDLE_DIR,
  ROP6_PH3_WORKER_ANCHOR,
} from '../../../scripts/build.mjs';
import { PACK_MANIFEST_V2_SCHEMA, validatePackManifestV2 } from '../../../scripts/lib/pack-manifest-v2.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const INPLACE_DIST = process.env.ROP6_BUILD_DIST_INPLACE === '1' || process.argv.includes('--dist-inplace');
const DIST = INPLACE_DIST
  ? path.join(ROOT, 'dist')
  : fs.mkdtempSync(path.join(os.tmpdir(), 'rop6-build-dist-'));
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const SITE_LIMIT = 1_073_741_824;
const FILE_LIMIT = 104_857_600;

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

// A directory junction is a symlink dirent on Windows (the verification export
// links the gitignored asset trees in that way): resolve through stat first.
function isDirEntry(e, full) {
  if (e.isSymbolicLink()) { try { return fs.statSync(full).isDirectory(); } catch { return false; } }
  return e.isDirectory();
}
function walkPaths(rootDir, base = '') {
  const out = [];
  for (const e of fs.readdirSync(rootDir, { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (isDirEntry(e, path.join(rootDir, e.name))) out.push(...walkPaths(path.join(rootDir, e.name), rel));
    else out.push(rel);
  }
  return out;
}
const shaFile = (p) => sha(fs.readFileSync(p));

/** A small synthetic repo root whose pack trees speak the real record shape. */
async function makeRoot(extra = {}) {
  const rootDir = await mkdtemp(path.join(os.tmpdir(), 'rop6-build-'));
  const files = {
    'public/index.html': '<!doctype html><title>t</title><script type="module" src="src/entry.js"></script>',
    'public/styles.css': 'body{}',
    'public/sw.js': 'const BUILD_ID = \'__ROP_BUILD_ID__\';\nconst PRECACHE = __ROP_PRECACHE__;\n',
    'public/src-marker': 'x',
    'src/entry.js': 'export const entry = 1;\nawait import("./packs/rop1/index.js");\n',
    'src/packs/rop1/index.js': 'export const bootPack1 = async () => {};\n',
    'public/assets/manifest.json': '{}',
    'public/assets/sprites.json': '{}',
    'public/assets/maps.json': '{}',
    'public/assets/font.json': '{}',
    'public/assets/catalogs.json': '{}',
    'public/assets/linked-text.json': '{}',
  };
  const bufs = {};
  const packFile = (rel, body) => {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body));
    bufs[rel] = buf;
    return { bytes: buf.length, sha256: sha(buf) };
  };
  const a5Files = {
    'containers/c1.png': packFile('public/assets5/containers/c1.png', 'container-bytes'),
    'blobs/ui.png/0.bin': packFile('public/assets5/blobs/ui.png/0.bin', 'blob-bytes'),
    'audio/a5.mp3': packFile('public/assets5/audio/a5.mp3', 'mp3-bytes'),
  };
  const a6Files = {
    'containers/c1.png': packFile('public/assets6/containers/c1.png', 'container-bytes'),
    'blobs/ui.png/0.bin': packFile('public/assets6/blobs/ui.png/0.bin', 'blob-bytes'),
    'fonts/font.png': packFile('public/assets6/fonts/font.png', 'font-bytes'),
    'image-index.json': packFile('public/assets6/image-index.json', '{"kind":"i"}'),
    'audio/a1.mp3': packFile('public/assets6/audio/a1.mp3', 'audio-one'),
    'audio/a2.mp3': packFile('public/assets6/audio/a2.mp3', 'audio-two'),
  };
  if (extra.a6Files) for (const [rel, rec] of Object.entries(extra.a6Files)) a6Files[rel] = packFile(`public/assets6/${rel}`, rec.content);
  const a5Manifest = JSON.stringify({ kind: 'rop5', files: a5Files, delivery: extra.a5Delivery ?? { design: 'containers-as-is', containerDir: 'containers/' } });
  const a6Manifest = JSON.stringify({
    kind: 'rop6',
    files: a6Files,
    delivery: { design: 'containers-as-is', containerDir: 'containers/', hotSets: [], ...(extra.a6Delivery ?? {}) },
  });
  for (const [rel, body] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(rootDir, rel)), { recursive: true });
    await writeFile(path.join(rootDir, rel), body);
  }
  await mkdir(path.join(rootDir, 'public/assets6/images'), { recursive: true });
  await mkdir(path.join(rootDir, 'public/assets6.next/stage'), { recursive: true });
  await writeFile(path.join(rootDir, 'public/assets6.next/stage/0.bin'), 'staging-never-ships');
  for (const [rel, buf] of Object.entries(bufs)) {
    await mkdir(path.dirname(path.join(rootDir, rel)), { recursive: true });
    await writeFile(path.join(rootDir, rel), buf);
  }
  await writeFile(path.join(rootDir, 'public/assets5/manifest.json'), a5Manifest);
  await writeFile(path.join(rootDir, 'public/assets6/manifest.json'), a6Manifest);
  for (const rel of Object.keys(extra.plant ?? {})) {
    await mkdir(path.dirname(path.join(rootDir, 'public', rel)), { recursive: true });
    await writeFile(path.join(rootDir, 'public', rel), extra.plant[rel]);
  }
  return rootDir;
}

let buildReport = null;

before(async () => {
  buildReport = await runBuild({ distDir: DIST, quiet: true });
}, { timeout: 600_000 });

after(async () => {
  if (!INPLACE_DIST) await rm(DIST, { recursive: true, force: true });
});

// ---------- A. the manifest-driven list, on the REAL records ----------

test('pack 6 delivery list = every manifest-named file; the audio lane keeps all 12,982 at decision keep-all', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets6/manifest.json'), 'utf-8'));
  const { keep, drop, decision } = resolveDelivery(manifest);
  assert.equal(decision.mode, 'all', 'the lane landed decision "keep-all" — the build follows it and ships every named audio file');
  assert.equal(drop.size, 0, 'keep-all drops nothing');
  assert.equal(keep.size, Object.keys(manifest.files).length + 1, 'copy list = record + manifest.json itself');
  assert.equal(keep.size, 14979, 'PINS 14,979 delivered files (14,978 record + manifest) as of the keep-all audioDecision. MOVE BACK if the audio lane ships a prune: recompute = record count minus dropped audio.');
  const audio = [...keep].filter((k) => k.startsWith('audio/'));
  assert.equal(audio.length, manifest.counts.nonPng.mp3, 'audio lane count equals the census mp3 count');
  assert.equal(audio.length, 12982, 'PINS 12,982 mp3 at keep-all; a prune list re-pins this to the decision.files length');
  assert.equal(buildReport.trees.assets6.dropped, 0);
  assert.equal(buildReport.trees.assets6.n, 14979);
});

test('pack 5 has no audioDecision -> copied as today, record-driven all the same (6,004 files)', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets5/manifest.json'), 'utf-8'));
  assert.equal(manifest.delivery?.audioDecision, undefined, 'pack 5 carries hotSets but NO audioDecision record');
  assert.equal(parseAudioDecision(manifest.delivery?.audioDecision).mode, 'all', 'absent decision = all files = today’s behaviour');
  const { keep } = resolveDelivery(manifest);
  assert.equal(keep.size, 6004, 'PINS assets5 delivery = 6,003 record files + manifest.json');
  assert.equal(buildReport.trees.assets5.n, 6004);
});

test('audioDecision shapes: every understood spelling resolves; every unknown shape refuses BY NAME', () => {
  assert.deepEqual(parseAudioDecision(undefined), { mode: 'all' });
  assert.deepEqual(parseAudioDecision(null), { mode: 'all' });
  assert.deepEqual(parseAudioDecision('all'), { mode: 'all' });
  assert.deepEqual(parseAudioDecision({ decision: 'keep-all' }), { mode: 'all' });
  assert.deepEqual(parseAudioDecision({ ship: 'all' }), { mode: 'all' });
  assert.deepEqual(parseAudioDecision({ mode: 'none' }), { mode: 'none' });
  assert.deepEqual(parseAudioDecision({ files: ['audio/a.mp3'] }), { mode: 'list', files: ['audio/a.mp3'] });
  assert.deepEqual(parseAudioDecision({ pruned: true, files: ['audio/a.mp3'] }), { mode: 'list', files: ['audio/a.mp3'] });
  assert.deepEqual(parseAudioDecision({ decision: 'prune', files: [] }), { mode: 'list', files: [] });
  assert.throws(() => parseAudioDecision({ ship: 'shuffle' }), /refused by name/, 'an unknown mode never guesses');
  assert.throws(() => parseAudioDecision('prune-half'), /refused by name/);
  assert.throws(() => parseAudioDecision({ decision: 'keep-all', dir: 'public/assets6.next' }), /never reads a staging tree/, 'pointing at .next is refused');
  assert.throws(() => parseAudioDecision({ ship: 'list' }), /names no files array/);
  assert.throws(() => parseAudioDecision(42), /refused by name/);
});

test('resolveDelivery rejects a list the record does not back', () => {
  const manifest = { files: { 'audio/a.mp3': { bytes: 1, sha256: 'x' } }, delivery: { audioDecision: { files: ['audio/ghost.mp3'] } } };
  assert.throws(() => resolveDelivery(manifest), /ghost\.mp3.*refused by name/);
  assert.throws(() => resolveDelivery({ delivery: {} }), /carries no `files` record/);
});

// ---------- B. runBuild behaviour on synthetic roots ----------

test('synthetic keep-all: containers+blobs+fonts+all audio+index+manifest ship; empty images/ and assets6.next never do', async () => {
  const rootDir = await makeRoot();
  const distDir = path.join(rootDir, 'dist');
  try {
    const report = await runBuild({ rootDir, distDir, quiet: true });
    const got = walkPaths(distDir).sort();
    assert.ok(got.includes('assets6/audio/a1.mp3') && got.includes('assets6/audio/a2.mp3'), 'absent audioDecision ships all named audio');
    assert.ok(got.includes('assets6/containers/c1.png') && got.includes('assets6/blobs/ui.png/0.bin') && got.includes('assets6/fonts/font.png'));
    assert.ok(got.includes('assets6/image-index.json') && got.includes('assets6/manifest.json'), 'the census pair ships too');
    assert.ok(!got.some((k) => k.startsWith('assets6.next')), 'staging never lands in dist');
    assert.ok(!fs.existsSync(path.join(distDir, 'assets6', 'images')), 'the empty images/ dir is not materialised');
    assert.ok(got.includes('index.html') && got.includes('styles.css'), 'shell rides the wholesale copy');
    assert.equal(fs.existsSync(path.join(distDir, 'src')), false, 'dist/src/ is permanently retired');
    assert.ok(!got.some((k) => k.startsWith('src/')), 'zero src/ files ship in dist');
    assert.ok(got.includes(PACK_MANIFEST_V2_NAME), 'unified pack-manifest.v2.json ships in dist');
    assert.equal(report.slim, null, 'kind rop6 is not the pack-6 record: no slim projection');
    assert.ok(!got.includes(`assets6/${ROP6_PH3_SLIM_NAME}`));
    assert.equal(report.bundled, true, 'canonical build always bundles via esbuild');
    for (const f of report.bundle.files) assert.ok(got.includes(`${ROP6_PH3_BUNDLE_DIR}/${f.file}`), `bundle file ${f.file} ships`);
    const index = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8');
    assert.ok(index.includes(`${ROP6_PH3_BUNDLE_DIR}/${report.bundle.entryFile}`) && index.includes(`navigator.serviceWorker.register('./sw.js')`));
    const sw = fs.readFileSync(path.join(distDir, 'sw.js'), 'utf-8');
    assert.ok(!sw.includes('__ROP_') && sw.includes(report.buildId), 'sw.js stamped, no placeholder left');
    const v2 = JSON.parse(fs.readFileSync(path.join(distDir, PACK_MANIFEST_V2_NAME), 'utf-8'));
    assert.deepEqual(validatePackManifestV2(v2), { ok: true, errors: [] });
  } finally { await rm(rootDir, { recursive: true, force: true }); }
});

test('synthetic audioDecision prune: only the listed audio ships, everything else is untouched', async () => {
  const rootDir = await makeRoot({ a6Delivery: { audioDecision: { decision: 'prune', files: ['audio/a1.mp3'] } } });
  const distDir = path.join(rootDir, 'dist');
  try {
    const report = await runBuild({ rootDir, distDir, quiet: true });
    assert.equal(fs.existsSync(path.join(distDir, 'assets6/audio/a1.mp3')), true);
    assert.equal(fs.existsSync(path.join(distDir, 'assets6/audio/a2.mp3')), false, 'the pruned file does not ship');
    assert.equal(report.trees.assets6.dropped, 1);
    assert.ok(fs.existsSync(path.join(distDir, 'assets6/containers/c1.png')), 'non-audio lanes are never touched by an audio decision');
  } finally { await rm(rootDir, { recursive: true, force: true }); }
});

test('synthetic drop-all: decision none ships zero audio', async () => {
  const rootDir = await makeRoot({ a6Delivery: { audioDecision: 'none' } });
  const distDir = path.join(rootDir, 'dist');
  try {
    await runBuild({ rootDir, distDir, quiet: true });
    assert.equal(fs.existsSync(path.join(distDir, 'assets6/audio')), false);
  } finally { await rm(rootDir, { recursive: true, force: true }); }
});

test('the record is the guard: unlisted bytes, tampered bytes, and missing bytes all refuse BY NAME', async () => {
  const stray = await makeRoot({ plant: { 'assets6/containers/ghost.png': 'unlisted' } });
  await assert.rejects(runBuild({ rootDir: stray, distDir: path.join(stray, 'dist'), quiet: true }), /ghost\.png.*refusing to ship unlisted bytes/);
  await rm(stray, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });

  const native = await makeRoot({ plant: { 'evil.so': Buffer.from([0x7f, 0x45, 0x4c, 0x46]) } });
  await assert.rejects(runBuild({ rootDir: native, distDir: path.join(native, 'dist'), quiet: true }), /forbidden artifact/);
  await rm(native, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });

  const tampered = await makeRoot();
  const buf = await readFile(path.join(tampered, 'public/assets6/containers/c1.png'));
  buf[0] ^= 0xff;
  await writeFile(path.join(tampered, 'public/assets6/containers/c1.png'), buf);
  await assert.rejects(runBuild({ rootDir: tampered, distDir: path.join(tampered, 'dist'), quiet: true }), /sha256/);
  await rm(tampered, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });

  const missing = await makeRoot();
  await rm(path.join(missing, 'public/assets6/fonts/font.png'));
  await assert.rejects(runBuild({ rootDir: missing, distDir: path.join(missing, 'dist'), quiet: true }), /missing on disk/);
  await rm(missing, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
});

// ---------- B'. pack 1-5 byte identity on the REAL tree ----------

test('pack 1-5 + shell bytes are identical between source and the built dist (0 diffs over the full walk)', () => {
  const src = new Set(walkPaths(path.join(ROOT, 'public')));
  const out = new Set(walkPaths(DIST));
  // assets6.next/ is the audio lane's staging area (gitignored, NEVER_SHIP): it lives
  // under public/ in the live tree but is not a build input, so it is not walked.
  const light = [...src].filter((k) => !k.startsWith('assets5/') && !k.startsWith('assets6/') && !k.startsWith('assets6.next/'));
  let compared = 0;
  assert.equal(buildReport.bundled, true, 'canonical build always bundles via esbuild');
  for (const rel of light) {
    // [p6-PH3] bundled mode rewrites index.html (bundle tag + SW registration) and stamps sw.js: pinned structurally below, not by identity.
    if (rel === 'index.html' || rel === 'sw.js') continue;
    if (!out.has(rel)) throw new Error(`LOST ${rel}`);
    assert.equal(shaFile(path.join(DIST, rel)), shaFile(path.join(ROOT, 'public', rel)), `${rel} differs`);
    compared += 1;
  }
  assert.ok(compared > 4500, `pack 1-4 + shell walked and byte-compared (${compared} files)`);
  assert.equal(fs.existsSync(path.join(DIST, 'src')), false, 'dist/src/ is permanently retired (canonical build ships dist/b/*.js only)');
  assert.equal(buildReport.byPack.src, undefined, 'byPack carries no src entry');
  const v2Path = path.join(DIST, PACK_MANIFEST_V2_NAME);
  assert.equal(fs.existsSync(v2Path), true, 'dist/pack-manifest.v2.json is emitted');
  const v2Doc = JSON.parse(fs.readFileSync(v2Path, 'utf-8'));
  assert.equal(v2Doc.schema, PACK_MANIFEST_V2_SCHEMA);
  assert.deepEqual(validatePackManifestV2(v2Doc), { ok: true, errors: [] });
  assert.deepEqual(v2Doc.delivery.packs, [1, 2, 3, 4, 5, 6]);
  assert.equal(v2Doc.packs['6'].boot.manifest, `assets6/${ROP6_PH3_SLIM_NAME}`);
  assert.equal(buildReport.manifestV2.sha256, shaFile(v2Path));
  const srcIndex = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf-8');
  assert.equal(
    fs.readFileSync(path.join(DIST, 'index.html'), 'utf-8'),
    rewriteBuiltIndex(srcIndex, { entryFile: buildReport.bundle.entryFile }),
    'dist/index.html is exactly the rewrite of the source shell (bundle tag + SW registration, rest identical)',
  );
  const sw = fs.readFileSync(path.join(DIST, 'sw.js'), 'utf-8');
  assert.ok(!sw.includes('__ROP_'), 'dist/sw.js carries no placeholder');
  assert.ok(sw.includes(buildReport.buildId), 'dist/sw.js carries this build id');
  assert.match(buildReport.buildId, /^[0-9a-f]{12}$/);
  for (const f of buildReport.bundle.files) {
    assert.ok(fs.existsSync(path.join(DIST, ROP6_PH3_BUNDLE_DIR, f.file)), `bundle file ${f.file} ships`);
  }
  assert.ok(buildReport.bundle.workerFile, 'the real tree bundles the decode worker entry too');
  assert.match(buildReport.bundle.entryFile, /^entry\.[A-Za-z0-9]+\.js$/);
  const bundleTexts = new Map(buildReport.bundle.files.map((f) => [f.file, fs.readFileSync(path.join(DIST, ROP6_PH3_BUNDLE_DIR, f.file), 'utf-8')]));
  const joinedBundle = [...bundleTexts.values()].join('\n');
  for (const [file, text] of bundleTexts) assert.ok(!text.includes('ROP6_PH3_SLIM'), `the define folded everywhere: no dev-path leak (${file})`);
  assert.equal(joinedBundle.split(ROP6_PH3_WORKER_ANCHOR).length - 1, 0, 'the dev worker path is gone from every chunk');
  assert.equal(joinedBundle.split(`./${buildReport.bundle.workerFile}`).length - 1, 1, 'exactly one worker URL across all chunks, pointing at the emitted worker chunk');
  assert.ok(joinedBundle.includes(ROP6_PH3_SLIM_NAME), 'the slim part name is compiled into the bundle');
  assert.ok(joinedBundle.includes('series-select'), 'the chooser ships in the bundle (the built bare URL keeps its front door)');
  const entryText = bundleTexts.get(buildReport.bundle.entryFile);
  assert.ok(entryText.includes('./chunk.'), 'the game-host import split into a chunk the entry references');
  assert.ok(!entryText.includes('./packs/'), 'no raw pack source specifier left in the entry chunk (the dynamic import split into a chunk)');
  for (const pack of ['assets5', 'assets6']) {
    const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', pack, 'manifest.json'), 'utf-8'));
    const { keep } = resolveDelivery(manifest);
    const distRels = new Set(walkPaths(path.join(DIST, pack)));
    // [p6-PH3] the slim part is build-derived from the verified record, not record-named: the one allow-listed sibling.
    const want = pack === 'assets6' ? [...keep, ROP6_PH3_SLIM_NAME].sort() : [...keep].sort();
    assert.deepEqual(want, [...distRels].sort(), `${pack} dist carries exactly the delivery list${pack === 'assets6' ? ' + the derived slim part' : ''}`);
    let n = 0; let bytes = 0;
    for (const rel of distRels) {
      const full = path.join(DIST, pack, rel);
      if (rel === 'manifest.json') {
        assert.equal(shaFile(full), shaFile(path.join(ROOT, 'public', pack, 'manifest.json')), 'the manifest itself ships byte-identical');
        continue;
      }
      if (pack === 'assets6' && rel === ROP6_PH3_SLIM_NAME) {
        const slim = JSON.parse(fs.readFileSync(full, 'utf-8'));
        assert.deepEqual(Object.keys(slim).sort(), ['counts', 'delivery', 'files', 'fullBytes', 'kind', 'refused', 'slimBytes']);
        assert.deepEqual(slim.counts, manifest.counts);
        assert.deepEqual(slim.delivery, { containerDir: manifest.delivery.containerDir, hotSets: manifest.delivery.hotSets });
        assert.deepEqual(slim.refused, manifest.refused);
        const wantPins = Object.keys(manifest.files).filter((k) => k.startsWith('containers/'));
        assert.deepEqual(Object.keys(slim.files).sort(), wantPins.sort(), 'the slim part pins exactly the containers');
        for (const pinned of wantPins) assert.deepEqual(slim.files[pinned], manifest.files[pinned], `${pinned} pin identical`);
        assert.equal(slim.slimBytes, fs.statSync(full).size, 'the stamped probe length is the true file size');
        assert.equal(buildReport.slim.bytes, slim.slimBytes);
        assert.equal(buildReport.slim.sha256, shaFile(full));
        continue;
      }
      const rec = manifest.files[rel];
      assert.ok(rec, `${rel} present but unnamed`);
      assert.equal(shaFile(full), rec.sha256, `${rel} sha`);
      n += 1; bytes += rec.bytes;
    }
    if (pack === 'assets5') {
      assert.equal(n, 6003);
      assert.equal(bytes, 418653321, 'PINS assets5 record bytes (+736,967 manifest = the 419,390,288 whole tree). assets5 audio NEVER ships pruned (no decision there); re-pin only if the assets5 tree itself restages.');
    } else {
      assert.equal(n, 14978);
      assert.equal(bytes, 1164515699, 'PINS assets6 record bytes at keep-all (+1,752,763 manifest = the 1,166,268,462 whole tree). MOVE BACK: a prune of X audio bytes re-pins to this minus X; the fit arithmetic lives in the limits test.');
    }
  }
});

test('measured dist against a 1 GiB reference (no host limit applies; deploy target is GPT Sites, not Pages): per-pack totals pinned, no file over 100 MB, the audio-fit arithmetic', () => {
  const sum = Object.values(buildReport.byPack).reduce((t, p) => t + p.bytes, 0);
  assert.equal(buildReport.total, sum, 'the walk is internally consistent');
  // Static (public-tree) pins — src/ is excluded because the P6-AB/AC/AD lanes
  // edit it live mid-round; today's src byte total moves without the delivery
  // changing. The before/after walks (.analysis/rop6/audit/AF-build-{before,after}.json)
  // matched file-for-file at src = 9,023,214 B: total 1,661,593,316 / 26,107 files.
  const EXPECT = {
    // [p6-INT5 MOVE-BACK] master a0f98cdb9 TRACKS the extracted web assets of games 1-6 (docs/EXTRACTED_ASSETS.md; verified by
    // `npm run assets:verify`): packs 1-3 were re-extracted by their owners, so these three pins move to the tracked trees:
    // assets 8,042,945 -> 7,910,140 B (719 files), assets2 12,059,371 -> 11,703,521 B (1,358 files), assets3 1,711 files /
    // 15,297,307 B -> 1,712 files / 15,120,057 B. assets4/5/6 are unchanged (995 / 6,004 / 14,973 files).
    'assets': { n: 719, bytes: 7910140 },
    'assets2': { n: 1358, bytes: 11703521 },
    'assets3': { n: 1712, bytes: 15123785 },
    // [P4-NATIVE-PORT MOVE-BACK] assets4 995 files / 32,341,546 B -> 2,056 files / 45,690,331 B (+1,061 files, +13,348,785 B): the pack-4
    // native-frame port stages the data the shipped frames read that the old extraction never served (the added files are
    // assets4/rest/* (1,037), assets4/ui/* (22: the frame UI data), defs (1) and font-mx.json, plus the rewritten manifest; staged by
    // scripts/build_rop4_extras.py and scripts/rop4-stage-*.mjs). Checked against git: `git ls-files public/assets4` = 2,056 files = the
    // bytes the build walks.
    'assets4': { n: 2056, bytes: 45690331 },
    'assets5': { n: 6004, bytes: 419390288 },
    // [P6-AN MOVE-BACK] 1165365544 -> 1165367511: the manifest's delivery block grew by
    // 1,967 B when the audio census was re-derived (files unchanged: 14,973).
    // [P6-PINS2 MOVE-BACK] 1165367511 -> 1165367535: the manifest grew by 24 B
    // (raw[2] +mode:all/pruned:0; AO-play4.md R10p2-b/c + AV48 C1). Files unchanged: 14,973.
    // [p6-PH3 MOVE-BACK] +1 file / +24,941 B: the build-derived manifest.boot.json sibling
    // (the record itself is untouched: delivery list stays 14,973, pinned above).
    // [Wave0 MOVE-BACK] +6 files / +900,927 B: the 6 staged APK banners (+900,144 B record)
    // and the manifest growth (+783 B: 1,751,980 -> 1,752,763); delivery list 14,979, slim unchanged.
    'assets6': { n: 14980, bytes: 1166293403 },
    'icons': { n: 3, bytes: 46837 },
    '.nojekyll': { n: 1, bytes: 0 },
  };
  // The text shell files are pinned by their LF-normalised size: the working tree
  // checks them out CRLF on Windows (index.html 3,558 B here) while every LF checkout
  // — the export worktree, a Linux deploy — sees the stored bytes (3,497 B). What
  // must hold everywhere is that dist ships exactly the source bytes.
  // [P6-PP MOVE-BACK] 21544 -> 21897: the file itself changed — H4 hides
  // #rop6-shell in production (QA1 M1/m1: the visible flex item cropped 58 px
  // off the portrait canvas). dist-ships-source-bytes above still holds.
  // [SELECTOR MOVE-BACK] index.html 3497 -> 3499 and styles.css 21897 -> 29666: the
  // file itself changed — the 검은방 1-6 series selector (0755e5b) repoints the page
  // script at src/entry.js and appends the .series-select rules (chooser grid,
  // short-viewport layouts, keyboard hint, coming-soon page); its fix-up round grew
  // the same rules. manifest.webmanifest is unchanged. dist-ships-source-bytes
  // above still holds; the staticTotal pin below subtracts these three files, so
  // it does not move.
  // [P5-ASSETS MOVE-BACK] styles.css 29666 -> 29835 (+169): the file itself changed — the two RoP5 @font-face URLs
  // were root-absolute (/assets5/fonts/...), which 404s under the /roomofprey/ sub-path the README promises; they are
  // now stylesheet-relative (assets5/fonts/...) and carry a 3-line comment saying why (tools/asset-completeness-rop5.mjs
  // `sources.app-and-css` guards it).
  // [ACCOUNT-SHELL MOVE-BACK] index.html 3499 -> 4546 (+1,047) and styles.css 29835 -> 35690 (+5,855): the files
  // themselves changed — the local/account status shell markup & dark-theme styling landed in public/{index.html,styles.css}
  // ahead of Phase 2C; dist-ships-source-bytes still holds and staticTotal subtracts textShellDistBytes unchanged.
  // [SELECTOR-REDESIGN MOVE-BACK] styles.css 35690 -> 42492 (+6,802): the file itself changed — .series-select rules (from
  // /* Series front door to EOF) updated for the Obsidian Sanctuary redesign; lines 1..883 are byte-identical and
  // dist-ships-source-bytes / staticTotal arithmetic remain unchanged.
  // [PG6-20 MOVE-BACK] styles.css 42658 -> 43305 (+647): appended html[data-pack="6"][data-inspect="1"]
  // 1280/768 non-stretch shell & inspect wrap rules; dist-ships-source-bytes / staticTotal / manifest pins remain unchanged.
  // [P6-UI-25 MOVE-BACK] styles.css 43305 -> 48544 (+5,239): the file itself changed — appended after line 1520 the
  // ScreenRate 31 `화면 전체` (fullview type 1) present, keyed on canvas#game[data-rop6-opt-fullview="1"] via
  // :has(), which makes the stage / .frame-wrap / canvas take the live viewport (100vw x 100svh/100dvh, no aspect
  // box, so the pointer projection stays exact), plus the 412x915 portrait-phone responsive rules (max-width: 767px
  // and orientation: portrait, packs 5/6 only); dist-ships-source-bytes / staticTotal / manifest pins remain unchanged.
  // [Wave-4 MOVE-BACK] styles.css 48544 -> 49420 (+876): the file itself changed — scoped
  // [data-rop6-opt-fullview="1"] fill to landscape and preserved 960/640 & 1280/768 portrait containment
  // without vertical stretching; dist-ships-source-bytes / staticTotal / manifest pins remain unchanged.
  // [Wave-1 MOVE-BACK] styles.css 49420 -> 50266 (+846): the file itself changed in 24a9f09b5 (Wave 1 RW-3
  // pack-neutral .frame-wrap / html[data-pack="4"|"5"] custom properties); lines outside that block are unchanged.
  // [Wave-4E MOVE-BACK] styles.css 50266 -> 50294 (+28): public/styles.css:1519-1525
  // html[data-pack="6"][data-inspect="1"] .frame-wrap gains aspect-ratio: 1280 / 768, overriding the
  // portrait 240/400 base ratio so the inspect wrap is 720x432 like canvas#game (not 720x776, y=172);
  // dist-ships-source-bytes / staticTotal arithmetic remain unchanged.
  // [MOVE-BACK] styles.css 50294 -> 49963 (-331): removal of `[p4-H2] canvas[data-game="4"] { cursor: none; }` rule so OS mouse pointer stays visible.
  // [W9-CSS-SEALS MOVE-BACK] styles.css 49963 -> 51552 (+1,589): X-05 generalizes
  // html[data-pack="1"] #boot-loading to html[data-pack] (audit stripToSealed
  // normalizes it back and restores the [p4-H2] block for the sealed control);
  // X-06/P4-G11 adds packs 2-4 to the canvas#game:focus-visible ring; P1-G04 adds
  // @media (max-height: 399px) pack-1 image-rendering: auto; P5-G13 adds the
  // pack-5 portrait .stage::after rotation hint. All but X-05 sit after
  // /* Series front door so the audit seal slice strips them; dist-ships-
  // source-bytes / staticTotal arithmetic remain unchanged (TEXT_SHELL subtracted).
  // [Wave0 MOVE-BACK] styles.css 51552 -> 51613 (+61): the file itself changed in Wave 0
  // (Stage 1); dist-ships-source-bytes / staticTotal arithmetic remain unchanged (TEXT_SHELL subtracted).
  // [MOVE-BACK] styles.css 51613 -> 51877 (+264): the tracked public/styles.css from
  // commit c2883a122; dist-ships-source-bytes / staticTotal arithmetic remain unchanged
  // (TEXT_SHELL subtracted).
  // [MOVE-BACK] styles.css 51877 -> 68251 (+16374): Liquid Glass series front door redesign
  // (commit 2afd4d1a2); dist-ships-source-bytes / staticTotal arithmetic remain unchanged
  // (TEXT_SHELL subtracted).
  const TEXT_SHELL = { 'index.html': 4546, 'styles.css': 68251, 'manifest.webmanifest': 469 };
  let textShellDistBytes = 0;
  for (const [k, lfBytes] of Object.entries(TEXT_SHELL)) {
    const src = fs.readFileSync(path.join(ROOT, 'public', k));
    assert.equal(buildReport.byPack[k]?.n, 1, `${k} ships as one file`);
    // [p6-PH3] the bundled dist/index.html is the rewrite (pinned by rewrite-equality above); the other two ride wholesale in both modes.
    if (k !== 'index.html' || !buildReport.bundled) {
      assert.equal(buildReport.byPack[k]?.bytes, src.length, `${k}: dist ships the source bytes`);
    }
    const lf = src.toString('utf8').split(String.fromCharCode(13) + String.fromCharCode(10)).join(String.fromCharCode(10));
    assert.equal(Buffer.byteLength(lf), lfBytes, `PINS ${k} LF-normalised: ${lfBytes} B. MOVE BACK only when the file itself changes.`);
    textShellDistBytes += buildReport.byPack[k].bytes;
  }
  for (const [k, v] of Object.entries(EXPECT)) {
    assert.deepEqual(buildReport.byPack[k], v, `PINS ${k}: ${v.n} files / ${v.bytes} B. MOVE BACK only when that tree itself restages (the assets6 manifest is rewritten when the audio lane edits its record).`);
  }
  // [p6-PH3 / Phase 5] the static pin excludes every live/derived surface (b/, the dist text shell,
  // dist sw.js, the slim part, pack-manifest.v2.json — each pinned structurally where it ships),
  // so the number below is the exact delivered record trees.
  const staticTotal = sum
    - (buildReport.byPack[ROP6_PH3_BUNDLE_DIR]?.bytes ?? 0)
    - textShellDistBytes
    - (buildReport.byPack['sw.js']?.bytes ?? 0)
    - (buildReport.slim?.bytes ?? 0)
    - (buildReport.byPack[PACK_MANIFEST_V2_NAME]?.bytes ?? 0);
  // [P6-PINS2 MOVE-BACK] +24: the pinned tree above re-pinned (assets6 manifest +24 B, raw[2] +mode:all/pruned:0).
  // [p6-INT5 MOVE-BACK] 1,652,545,829 -> 1,651,879,924 (-665,905 B = the three re-pinned trees above: -132,805 - 355,850 - 177,250 = the
  // tracked sum 7,910,140 + 11,703,521 + 15,120,057 + 32,341,546 + 419,390,288 + 1,165,367,535 + icons 46,837 + .nojekyll 0).
  // [P4-NATIVE-PORT MOVE-BACK x p6-INT6] 1,651,879,924 -> 1,665,228,709 (+13,348,785 B = the assets4 re-pin above and nothing else; the INT6 merge measured
  // 1,651,879,924 before it: staticTotal is mode-independent by construction — src/, b/, the dist text shell, dist sw.js and slim are ALL subtracted).
  // assets6 reconciliation (old -> new): the EXPECT pin 14974 / 1165392476 already equals tracked reality 14973 / 1165367535 + the slim sibling 1 / 24941. No change.
  // [SB-17 MOVE-BACK] 1,665,228,709 -> 1,665,230,725 (+2,016 B = assets3 particles.json stages the 16 po/PAR_PO_* configs, P3-C10).
  // [SB-19 MOVE-BACK] 1,665,230,725 -> 1,665,232,437 (+1,712 B = assets3 content.json + linked-text.json stage t/T_NET, P3-C29).
  // [Wave0 MOVE-BACK] 1,665,232,437 -> 1,666,133,364 (+900,927 = the assets6 re-pin above:
  // +900,144 B staged banners + 783 B manifest growth; slim/text-shell/sw are subtracted, so
  // the styles.css +61 B does not move this pin).
  assert.equal(staticTotal, 1666133364, 'PINS the delivered record trees MINUS every live/derived surface (src/, b/, dist text shell, dist sw.js, slim). Re-pin when a pinned tree above re-pins.');
  const audio6 = 734720237, audio5 = 172273925;
  const nonAudio = buildReport.total - audio6 - audio5;
  assert.equal(nonAudio + audio6 + audio5, buildReport.total);
  // The number the audio decision would have to achieve, NOT a recommendation:
  // fit = limit - nonAudio - audio5 = limit - total + audio6 (src included live).
  const budget2G = SITE_LIMIT - buildReport.total + audio6;
  const budget10 = 1_000_000_000 - buildReport.total + audio6;
  assert.ok(budget2G < audio6 && budget10 < budget2G, 'as delivered the pack-6 audio must shrink below BOTH readings of the ~1 GB limit');
  assert.equal(budget2G + buildReport.total - SITE_LIMIT, audio6, 'PINS the arithmetic: overflow(2^30) = audio6 - budget. [p6-PH3 snapshot at build 3b319a43775c, total 1,668,973,677:] overflow 595,231,853 B, budget 139,488,384 B (19.0% of 734,720,237).');
  assert.equal(budget10 + buildReport.total - 1_000_000_000, audio6, 'decimal-1 GB reading: [p6-PH3 snapshot at build 3b319a43775c:] overflow 668,973,677 B, budget 65,746,560 B (8.9%). The lane-union 547-file set is 103,784,733 B: fits 2^30, not 10^9.');
  assert.equal(buildReport.files, Object.values(buildReport.byPack).reduce((t, x) => t + x.n, 0), 'file counts add up');
  for (const l of buildReport.largest) {
    assert.ok(l.bytes < FILE_LIMIT, `${l.file} ${l.bytes} stays under the 100 MB per-file limit`);
  }
  assert.equal(buildReport.largest[0].file, 'assets6/containers/image58.png', 'PINS the largest shipped file');
  assert.equal(buildReport.largest[0].bytes, 15384596);
});

// ---------- C. the static preview serves what the game asks for ----------

test('preview-pages: subpath + root, correct types, Range 206/416 for containers AND mp3 (in-process spawn)', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(DIST, 'assets6/manifest.json'), 'utf-8'));
  const mp3Rel = Object.keys(manifest.files).find((k) => k.startsWith('audio/'));
  assert.ok(mp3Rel, 'the record names audio (keep-all)');
  const mp3 = fs.readFileSync(path.join(DIST, 'assets6', mp3Rel));
  assert.ok(mp3.length > 1000);
  const binRel = Object.keys(manifest.files).find((k) => k.startsWith('blobs/') && k.endsWith('.bin'));
  const bin = fs.readFileSync(path.join(DIST, 'assets6', binRel));
  const png = fs.readFileSync(path.join(DIST, 'assets6/containers/image.png'));
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(ROOT, 'scripts', 'preview-pages.mjs')], {
    cwd: ROOT,
    env: { ...process.env, PAGES_PORT: String(port), PAGES_DIST_DIR: DIST },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr.on('data', (c) => { stderr += String(c); });
  const base = `http://127.0.0.1:${port}`;
  const t0 = Date.now();
  for (;;) {
    try { const r = await fetch(`${base}/roomofprey/`); if (r.ok) { await r.text(); break; } } catch { /* wait */ }
    assert.ok(Date.now() - t0 < 10000, `preview-pages never answered: ${stderr}`);
    await new Promise((r) => setTimeout(r, 100));
  }
  try {
    const html = await (await fetch(`${base}/roomofprey/`)).text();
    assert.match(html, /id="game"/, '/roomofprey/ serves the shell');
    const rootHtml = await fetch(`${base}/`);
    assert.equal(rootHtml.status, 200, 'the root base path answers too');
    await rootHtml.text();

    const json = await fetch(`${base}/roomofprey/assets6/manifest.json`);
    assert.equal(json.headers.get('content-type'), 'application/json; charset=utf-8');
    await json.arrayBuffer();

    const img = await fetch(`${base}/roomofprey/assets6/containers/image.png`);
    assert.equal(img.status, 200);
    assert.equal(img.headers.get('content-type'), 'image/png');
    assert.equal(img.headers.get('accept-ranges'), 'bytes');
    assert.equal(Buffer.from(await img.arrayBuffer()).compare(png), 0, 'full container bytes');

    const ranged = await fetch(`${base}/roomofprey/assets6/containers/image.png`, { headers: { Range: 'bytes=100-199' } });
    assert.equal(ranged.status, 206, 'containers answer Range (the runtime fetches them with seeks)');
    assert.equal(ranged.headers.get('content-range'), `bytes 100-199/${png.length}`);
    assert.equal(Buffer.from(await ranged.arrayBuffer()).compare(png.subarray(100, 200)), 0);

    const audio = await fetch(`${base}/roomofprey/assets6/${mp3Rel}`);
    assert.equal(audio.headers.get('content-type'), 'audio/mpeg', 'pack 6 audio is mp3 — the type pack 1-4 ogg taught the preview is not enough');
    await audio.arrayBuffer();
    const suffix = await fetch(`${base}/roomofprey/assets6/${mp3Rel}`, { headers: { Range: 'bytes=-300' } });
    assert.equal(suffix.status, 206, '<audio> seeking speaks suffix ranges');
    assert.equal(suffix.headers.get('content-range'), `bytes ${mp3.length - 300}-${mp3.length - 1}/${mp3.length}`);
    assert.equal(Buffer.from(await suffix.arrayBuffer()).compare(mp3.subarray(mp3.length - 300)), 0);
    const unsat = await fetch(`${base}/roomofprey/assets6/${mp3Rel}`, { headers: { Range: `bytes=${mp3.length * 10}-` } });
    assert.equal(unsat.status, 416);
    assert.equal(unsat.headers.get('content-range'), `bytes */${mp3.length}`);
    await unsat.arrayBuffer();
    const multi = await fetch(`${base}/roomofprey/assets6/${mp3Rel}`, { headers: { Range: 'bytes=0-9,20-29' } });
    assert.equal(multi.status, 200, 'multi-range answers full, like the dev-server contract');
    assert.equal(Buffer.from(await multi.arrayBuffer()).compare(mp3), 0);

    const blob = await fetch(`${base}/roomofprey/assets6/${binRel}`, { headers: { Range: `bytes=0-${bin.length - 1}` } });
    assert.equal(blob.headers.get('content-type'), 'application/octet-stream', 'manifest-named blobs ship as bytes');
    assert.equal(blob.status, 206);
    assert.equal(Buffer.from(await blob.arrayBuffer()).compare(bin), 0);

    const head = await fetch(`${base}/roomofprey/assets6/${mp3Rel}`, { method: 'HEAD', headers: { Range: 'bytes=0-49' } });
    assert.equal(head.status, 206);
    assert.equal(head.headers.get('content-length'), '50');
    assert.equal(Buffer.from(await head.arrayBuffer()).length, 0);

    const srcGone = await fetch(`${base}/roomofprey/src/entry.js`);
    assert.equal(srcGone.status, 404, 'dist/src/ is retired: /roomofprey/src/entry.js must 404');
    await srcGone.arrayBuffer();
    const bundle = await fetch(`${base}/roomofprey/${ROP6_PH3_BUNDLE_DIR}/${buildReport.bundle.entryFile}`);
    assert.equal(bundle.status, 200);
    assert.equal(bundle.headers.get('content-type'), 'text/javascript; charset=utf-8');
    assert.equal(Buffer.from(await bundle.arrayBuffer()).compare(fs.readFileSync(path.join(DIST, ROP6_PH3_BUNDLE_DIR, buildReport.bundle.entryFile))), 0, 'full bundle bytes');
    const sw = await fetch(`${base}/roomofprey/sw.js`);
    assert.equal(sw.status, 200);
    assert.equal(sw.headers.get('content-type'), 'text/javascript; charset=utf-8');
    await sw.arrayBuffer();
    const manV2 = await fetch(`${base}/roomofprey/${PACK_MANIFEST_V2_NAME}`);
    assert.equal(manV2.status, 200, 'pack-manifest.v2.json serves out of dist/');
    assert.equal(manV2.headers.get('content-type'), 'application/json; charset=utf-8');
    await manV2.arrayBuffer();
    const slim = await fetch(`${base}/roomofprey/assets6/${ROP6_PH3_SLIM_NAME}`);
    assert.equal(slim.status, 200, 'the slim part serves out of dist/');
    assert.equal(slim.headers.get('content-type'), 'application/json; charset=utf-8');
    await slim.arrayBuffer();
    const wm = await fetch(`${base}/roomofprey/manifest.webmanifest`);
    assert.equal(wm.headers.get('content-type'), 'application/manifest+json', 'the PWA manifest type the dev-server carries');
    await wm.arrayBuffer();
    const gone = await fetch(`${base}/roomofprey/assets6/audio/does-not-exist.mp3`);
    assert.equal(gone.status, 404);
    await gone.arrayBuffer();
  } finally {
    child.kill();
  }
});
