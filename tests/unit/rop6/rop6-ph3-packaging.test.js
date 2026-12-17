/** rop6-ph3-packaging (PH3 / Phase 5 canonical esbuild): the boot-packaging units.
 *
 * A. SLIM PROJECTION (real staged record, no fixture): deriveSlimManifest
 *    projects public/assets6/manifest.json down to exactly what the runtime
 *    reads; every kept pin is deep-equal to the record; slimBytes is the true
 *    emitted length; unknown records refuse BY NAME.
 * B. CLIENT FLAG (source): without the build-time define the client fetches
 *    manifest.json exactly as before (no slim attempt, no 404); the
 *    size-normalized deferral probe is the identity for unstamped records.
 * C. BUILD PIECES (synthetic roots): stampServiceWorker / rewriteBuiltIndex /
 *    parseBuildArgs / runBuild end to end — canonical esbuild-required bundling
 *    (legacy --no-bundle / esbuild: 'off' fallbacks retired and refused loudly),
 *    zero dist/src/ wholesale copy, dist/pack-manifest.v2.json validated, slim
 *    part shipping for a pack-6-kind record and skipped for anything else.
 *
 * Suite by name: `node --test tests/rop6-ph3-packaging.test.js`
 * @module tests/rop6-ph3-packaging
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import {
  runBuild,
  parseBuildArgs,
  deriveSlimManifest,
  stampServiceWorker,
  rewriteBuiltIndex,
  PACK_MANIFEST_V2_NAME,
  ROP6_PH3_SLIM_NAME,
  ROP6_PH3_BUNDLE_DIR,
  ROP6_PH3_WORKER_ANCHOR,
  ROP6_PH3_INDEX_ANCHOR,
} from '../../../scripts/build.mjs';
import { validatePackManifestV2 } from '../../../scripts/lib/pack-manifest-v2.mjs';
import {
  rop6FetchManifest,
  rop6Ph3EffectiveMs,
  rop6Ph3SlimEnabled,
  ROP6_MANIFEST_BOOT,
  ROP6_MANIFEST_FULL,
} from '../../../src/packs/rop6/resources/slim-manifest.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

/** A small synthetic repo root whose shell mirrors the real contract (the
 *  index.html script anchor + a placeholder sw.js template). */
async function makeRoot({ kind6 = 'rop6', withWorker = false, badSyntax = false } = {}) {
  const rootDir = await mkdtemp(path.join(os.tmpdir(), 'rop6-ph3-'));
  const write = async (rel, body) => {
    await mkdir(path.dirname(path.join(rootDir, rel)), { recursive: true });
    await writeFile(path.join(rootDir, rel), body);
  };
  await write('public/index.html', '<!doctype html><title>t</title><script type="module" src="src/entry.js"></script>');
  await write('public/styles.css', 'body{}');
  await write('public/sw.js', "const BUILD_ID = '__ROP_BUILD_ID__';\nconst PRECACHE = __ROP_PRECACHE__;\n");
  await write('src/entry.js', badSyntax
    ? 'export const broken = (((;\n'
    : 'export const entry = 1;\nawait import("./packs/rop1/index.js");\n');
  await write('src/packs/rop1/index.js', withWorker
    ? `export const boot = 1;\nexport const workerUrl = new URL('${ROP6_PH3_WORKER_ANCHOR}', import.meta.url);\n`
    : 'export const boot = 1;\n');
  if (withWorker) await write('src/packs/rop6/resources/decode-worker.js', 'export const worker = 1;\n');
  for (const boot of ['manifest.json', 'sprites.json', 'maps.json', 'font.json', 'catalogs.json', 'linked-text.json']) {
    await write(`public/assets/${boot}`, '{}');
  }
  const bufs = {};
  const packFile = (rel, body) => {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body));
    bufs[rel] = buf;
    return { bytes: buf.length, sha256: sha(buf) };
  };
  const a5Files = { 'containers/c1.png': packFile('public/assets5/containers/c1.png', 'container-bytes') };
  const a6Files = {
    'containers/c1.png': packFile('public/assets6/containers/c1.png', 'container-bytes'),
    'blobs/ui.png/0.bin': packFile('public/assets6/blobs/ui.png/0.bin', 'blob-bytes'),
    'audio/a1.mp3': packFile('public/assets6/audio/a1.mp3', 'audio-one'),
  };
  await write('public/assets5/manifest.json', JSON.stringify({ kind: 'rop5', files: a5Files, delivery: { design: 'x', containerDir: 'containers/' } }));
  await write('public/assets6/manifest.json', JSON.stringify({
    kind: kind6,
    files: a6Files,
    counts: { fttContainers: 1, imageSets: 2, nonPng: { mp3: 1 } },
    delivery: { containerDir: 'containers/', hotSets: [] },
    refused: [{ name: 'r.png', reason: 'test' }],
  }));
  for (const [rel, buf] of Object.entries(bufs)) {
    await mkdir(path.dirname(path.join(rootDir, rel)), { recursive: true });
    await writeFile(path.join(rootDir, rel), buf);
  }
  return rootDir;
}

// ---------- A. the slim projection, on the REAL staged record ----------

test('slim projection keeps exactly the runtime-read fields; every pin is record-identical', () => {
  const fullPath = path.join(ROOT, 'public/assets6/manifest.json');
  const full = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
  const fullBytes = fs.statSync(fullPath).size;
  const { slim, text, bytes } = deriveSlimManifest(full, fullBytes);
  assert.deepEqual(Object.keys(slim).sort(), ['counts', 'delivery', 'files', 'fullBytes', 'kind', 'refused', 'slimBytes']);
  assert.equal(slim.kind, 'rop6.manifest');
  assert.deepEqual(slim.counts, full.counts);
  assert.deepEqual(slim.delivery, { containerDir: full.delivery.containerDir, hotSets: full.delivery.hotSets });
  assert.deepEqual(slim.refused, full.refused);
  const wantRels = Object.keys(full.files).filter((k) => k.startsWith('containers/'));
  assert.deepEqual(Object.keys(slim.files).sort(), wantRels.sort(), 'container pins only: no blob/audio/font/index pins');
  assert.equal(wantRels.length, 199);
  for (const rel of wantRels) assert.deepEqual(slim.files[rel], full.files[rel], `${rel} pin`);
  assert.equal(slim.fullBytes, fullBytes);
  assert.equal(fullBytes, 1752763, 'PINS the staged full record size; a restage re-pins');
  assert.equal(slim.slimBytes, bytes, 'the stamped probe length is the true emitted length');
  assert.equal(bytes, Buffer.byteLength(text, 'utf8'));
  assert.deepEqual(JSON.parse(text), slim, 'the shipped text round-trips');
  assert.equal(bytes, 24941, 'PINS the slim part at 24,941 B (1.4% of the record). MOVE BACK only when the stage restages (container count/pins change it).');
});

test('slim projection refuses unknown records BY NAME', () => {
  assert.throws(() => deriveSlimManifest({ kind: 'rop5.manifest' }, 10), /not 'rop6\.manifest'.*refusing to project/);
  assert.throws(() => deriveSlimManifest({ kind: 'rop6.manifest' }, 10), /delivery.*refusing to project/);
  assert.throws(() => deriveSlimManifest({ kind: 'rop6.manifest', delivery: { containerDir: 'c/', hotSets: [] } }, 10), /`files` record.*refusing to project/);
  assert.throws(
    () => deriveSlimManifest({ kind: 'rop6.manifest', delivery: { containerDir: 'c/', hotSets: [] }, files: { 'containers/x.png': { bytes: '1' } } }, 10),
    /malformed.*refusing to project/,
  );
});

// ---------- B. the client flag: dev/tests take the old path exactly ----------

test('without the build-time define the client fetches manifest.json only (no slim attempt)', async () => {
  assert.equal(rop6Ph3SlimEnabled(), false, 'the define exists only in the dist bundle');
  assert.equal(ROP6_MANIFEST_BOOT, 'manifest.boot.json');
  assert.equal(ROP6_MANIFEST_FULL, 'manifest.json');
  const seen = [];
  const doc = await rop6FetchManifest(async (rel) => { seen.push(rel); return { kind: 'rop6.manifest' }; });
  assert.equal(doc.kind, 'rop6.manifest');
  assert.deepEqual(seen, ['manifest.json'], 'one fetch, the old name: no 404, no order churn');
});

test('the size-normalized deferral probe is the identity for unstamped records and scales stamped slims', () => {
  assert.equal(rop6Ph3EffectiveMs(60, { kind: 'rop6.manifest' }), 60, 'full records (no stamps): PH2 predicate exactly');
  assert.equal(rop6Ph3EffectiveMs(60, null), 60);
  assert.equal(rop6Ph3EffectiveMs(60, { fullBytes: 1752763, slimBytes: 24941 }), (60 * 1752763) / 24941);
  for (const bad of [{ fullBytes: 10, slimBytes: 20 }, { fullBytes: 0, slimBytes: 1 }, { fullBytes: NaN, slimBytes: 5 }, { fullBytes: 100 }]) {
    assert.equal(rop6Ph3EffectiveMs(60, bad), 60, JSON.stringify(bad));
  }
  assert.ok(rop6Ph3EffectiveMs(300, { fullBytes: 1752763, slimBytes: 24941 }) >= 2500, 'Slow 4G still defers');
  assert.ok(rop6Ph3EffectiveMs(10, { fullBytes: 1752763, slimBytes: 24941 }) < 2500, 'a fast link still does not');
});

test('the build anchors it assumes: one worker URL in src/packs/rop6/index.js, one script tag in public/index.html', () => {
  const pack6 = fs.readFileSync(path.join(ROOT, 'src/packs/rop6/index.js'), 'utf-8');
  assert.equal(pack6.split(ROP6_PH3_WORKER_ANCHOR).length - 1, 1, 'exactly one import.meta-relative worker URL for the build to rewrite');
  const index = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf-8');
  assert.equal(index.split(ROP6_PH3_INDEX_ANCHOR).length - 1, 1, 'exactly one src/entry.js script tag for the build to rewrite');
});

test('public/sw.js is a stampable template: two placeholders, ASCII only, no console.*', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf-8');
  assert.equal(sw.split('__ROP_BUILD_ID__').length - 1, 1);
  assert.equal(sw.split('__ROP_PRECACHE__').length - 1, 1);
  assert.ok(!/[^\x00-\x7F]/.test(sw), 'ASCII only (no U+FFFD risk in the stamp)');
  assert.ok(!/\bconsole\s*\.\s*(log|warn|error|info|debug|trace)\s*\(/.test(sw), 'a worker console call would surface in the page console');
});

// ---------- C. stamp + rewrite units ----------

test('stampServiceWorker replaces both placeholders and nothing else; bad inputs refuse BY NAME', () => {
  const src = `const BUILD_ID = '__ROP_BUILD_ID__';\nconst PRECACHE = __ROP_PRECACHE__;\n-tail-`;
  const out = stampServiceWorker(src, { buildId: 'abcdef012345', precache: ['index.html', 'b/app.X.js'] });
  assert.ok(out.includes(`'abcdef012345'`));
  assert.ok(out.includes(`["index.html","b/app.X.js"]`));
  assert.ok(!out.includes('__ROP_'));
  assert.ok(out.endsWith('-tail-'));
  assert.throws(() => stampServiceWorker('no placeholders', { buildId: 'abcdef012345', precache: ['x'] }), /refusing to stamp/);
  assert.throws(() => stampServiceWorker(src, { buildId: 'xyz', precache: ['x'] }), /not 12 hex/);
  assert.throws(() => stampServiceWorker(src, { buildId: 'abcdef012345', precache: [] }), /precache list empty/);
});

test('rewriteBuiltIndex points at the bundle, registers the worker, and keeps the rest byte-identical', () => {
  const src = `<!doctype html><head></head><body>${ROP6_PH3_INDEX_ANCHOR}</body></html>`;
  const out = rewriteBuiltIndex(src, { entryFile: 'entry.A1B2C3.js' });
  assert.ok(out.includes(`<script type="module" src="${ROP6_PH3_BUNDLE_DIR}/entry.A1B2C3.js"></script>`));
  assert.ok(out.includes(`navigator.serviceWorker.register('./sw.js')`));
  assert.ok(out.includes('nosw=1'), 'the measurement hook rides the registration guard');
  assert.ok(out.startsWith('<!doctype html><head></head><body>') && out.endsWith('</body></html>'));
  assert.equal(out.split(`${ROP6_PH3_BUNDLE_DIR}/entry.A1B2C3.js`).length - 1, 1);
  assert.throws(() => rewriteBuiltIndex('no anchor here', { entryFile: 'entry.A1B2C3.js' }), /refusing to rewrite/);
  assert.throws(() => rewriteBuiltIndex(src, { entryFile: '../evil.js' }), /not an emitted bundle name/);
  assert.throws(() => rewriteBuiltIndex(src, { entryFile: 'app.A1B2C3.js' }), /not an emitted bundle name/, 'the ph3-draft app bundle name no longer rewrites');
});

// ---------- D. canonical esbuild-required runBuild on synthetic roots ----------

test('retired --no-bundle / esbuild option / unsupported flags and esbuild compile failures refuse loudly', async () => {
  assert.throws(() => parseBuildArgs(['--no-bundle']), (e) => e.buildRefusal === true && /--no-bundle.*retired/.test(e.message));
  assert.throws(() => parseBuildArgs(['--bogus']), (e) => e.buildRefusal === true && /unsupported build argument/.test(e.message));
  assert.throws(() => parseBuildArgs(['--audio']), (e) => e.buildRefusal === true && /--audio requires/.test(e.message));
  assert.throws(() => parseBuildArgs(['--packs']), (e) => e.buildRefusal === true && /--packs requires/.test(e.message));

  const rootDir = await makeRoot();
  const distDir = path.join(rootDir, 'dist');
  try {
    await assert.rejects(
      runBuild({ rootDir, distDir, quiet: true, esbuild: 'off' }),
      (e) => e.buildRefusal === true && /option 'esbuild' has been retired/.test(e.message),
    );
  } finally {
    await rm(rootDir, { recursive: true, force: true });
  }

  const brokenRoot = await makeRoot({ badSyntax: true });
  try {
    await assert.rejects(
      runBuild({ rootDir: brokenRoot, distDir: path.join(brokenRoot, 'dist'), quiet: true }),
      (e) => e.buildRefusal === true && /esbuild failed/.test(e.message),
    );
  } finally {
    await rm(brokenRoot, { recursive: true, force: true });
  }
});

test('synthetic pack-6-kind record: canonical bundled build emits slim projection + pack-manifest.v2 with no dist/src/', async () => {
  const rootDir = await makeRoot({ kind6: 'rop6.manifest' });
  const distDir = path.join(rootDir, 'dist');
  try {
    const report = await runBuild({ rootDir, distDir, quiet: true });
    assert.equal(report.bundled, true);
    assert.equal(fs.existsSync(path.join(distDir, 'src')), false, 'dist/src/ must not exist');
    assert.ok(report.slim && report.slim.bytes > 0);
    assert.equal(report.slim.files, 1, 'one container pin in the synthetic record');
    const slim = JSON.parse(fs.readFileSync(path.join(distDir, 'assets6', ROP6_PH3_SLIM_NAME), 'utf-8'));
    const full = JSON.parse(fs.readFileSync(path.join(distDir, 'assets6', 'manifest.json'), 'utf-8'));
    assert.deepEqual(slim.files, { 'containers/c1.png': full.files['containers/c1.png'] });
    assert.deepEqual(slim.delivery, { containerDir: 'containers/', hotSets: [] });
    assert.equal(slim.slimBytes, fs.statSync(path.join(distDir, 'assets6', ROP6_PH3_SLIM_NAME)).size);
    const v2 = JSON.parse(fs.readFileSync(path.join(distDir, PACK_MANIFEST_V2_NAME), 'utf-8'));
    assert.deepEqual(validatePackManifestV2(v2), { ok: true, errors: [] });
    assert.equal(v2.packs['6'].boot.slimManifest, `assets6/${ROP6_PH3_SLIM_NAME}`);
  } finally {
    await rm(rootDir, { recursive: true, force: true });
  }
});

test('synthetic canonical build: always bundles via esbuild, stamps sw.js + index.html, omits dist/src/', async () => {
  const rootDir = await makeRoot();
  const distDir = path.join(rootDir, 'dist');
  try {
    const report = await runBuild({ rootDir, distDir, quiet: true });
    assert.equal(report.bundled, true);
    assert.equal(fs.existsSync(path.join(distDir, 'src')), false, 'dist/src/ must not exist');
    assert.equal(report.slim, null, 'kind rop6 is not the pack-6 record: no slim projection');
    assert.equal(report.bundle.files.length >= 2, true, 'the entry plus its split game-host chunk');
    assert.match(report.buildId, /^[0-9a-f]{12}$/);
    assert.match(report.bundle.entryFile, /^entry\.[A-Za-z0-9]+\.js$/);
    assert.equal(report.bundle.workerFile, null, 'no worker entry in the synthetic root: entry-only bundle');
    for (const f of report.bundle.files) assert.ok(fs.existsSync(path.join(distDir, ROP6_PH3_BUNDLE_DIR, f.file)));
    const entryText = fs.readFileSync(path.join(distDir, ROP6_PH3_BUNDLE_DIR, report.bundle.entryFile), 'utf-8');
    assert.ok(entryText.includes('./chunk.'), 'the game-host import split into a chunk the entry references');
    assert.ok(!entryText.includes('./packs/'), 'no raw pack source specifier left in the entry chunk (the dynamic import split into a chunk)');
    const index = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8');
    assert.ok(index.includes(`${ROP6_PH3_BUNDLE_DIR}/${report.bundle.entryFile}`));
    assert.ok(index.includes(`navigator.serviceWorker.register('./sw.js')`));
    const sw = fs.readFileSync(path.join(distDir, 'sw.js'), 'utf-8');
    assert.ok(!sw.includes('__ROP_') && sw.includes(report.buildId));
    const v2 = JSON.parse(fs.readFileSync(path.join(distDir, PACK_MANIFEST_V2_NAME), 'utf-8'));
    assert.deepEqual(validatePackManifestV2(v2), { ok: true, errors: [] });
  } finally {
    await rm(rootDir, { recursive: true, force: true });
  }
});

test('synthetic worker entry: the host chunk worker URL is rewritten to the emitted worker chunk', async () => {
  const rootDir = await makeRoot({ withWorker: true });
  const distDir = path.join(rootDir, 'dist');
  try {
    const report = await runBuild({ rootDir, distDir, quiet: true });
    assert.equal(report.bundled, true);
    assert.equal(fs.existsSync(path.join(distDir, 'src')), false, 'dist/src/ must not exist');
    assert.match(report.bundle.workerFile, /^decode-worker\.[A-Za-z0-9]+\.js$/);
    const texts = report.bundle.files.map((f) => fs.readFileSync(path.join(distDir, ROP6_PH3_BUNDLE_DIR, f.file), 'utf-8'));
    const joined = texts.join('\n');
    assert.equal(joined.split(ROP6_PH3_WORKER_ANCHOR).length - 1, 0, 'no raw worker anchor left in any chunk');
    assert.equal(joined.split(`./${report.bundle.workerFile}`).length - 1, 1, 'exactly one rewritten worker URL across all chunks');
    for (const text of texts) assert.ok(!text.includes('ROP6_PH3_SLIM'), 'the define folded in every chunk');
  } finally {
    await rm(rootDir, { recursive: true, force: true });
  }
});
