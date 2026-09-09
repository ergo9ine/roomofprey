/** P5-V asset-delivery proofs: staged shape, loader paths, byte-equality
 * between the two delivery paths, and the named refusal surface.
 *
 * Design under test (see `.analysis/rop5/audit/V-assets.md`): containers
 * serve byte-identical under `public/assets5/containers/`, the measured
 * title+ch1 sets stay pre-expanded as `images/setNNNN_imgNN.json`, and
 * `src/render/rop5/assets.js` loads either. No image is ever "viewed":
 * every check is bytes, sizes, hashes, and dimension arithmetic.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRop5AssetLoader, Rop5AssetError } from '../src/render/rop5/assets.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const ASSETS5 = path.join(ROOT, 'public', 'assets5');
const PACK = path.join(ROOT, '.analysis/rop5/native/assets/game/city1.offline.pack');
// `.analysis/` is gitignored: on a clean checkout the local pack is absent and the pack-backed assertions below
// use the reviewed reference manifest instead (it pins every pack entry by size + sha256; `npm run assets:verify
// -- --game 5` ties those pins to the pack's ZIP payloads). With the pack present the original byte comparison runs.
const HAVE_PACK = fs.existsSync(PACK);
const referencePins = new Map(JSON.parse(fs.readFileSync(path.join(ROOT, 'reference/assets/rop5/manifest.json'), 'utf8')).entries
  .map((e) => [e.name, e]));
const manifest = JSON.parse(fs.readFileSync(path.join(ASSETS5, 'manifest.json'), 'utf8'));
const sha256 = (u8) => crypto.createHash('sha256').update(u8).digest('hex');
const fetchBytes = async (rel) => fs.readFileSync(path.join(ASSETS5, rel));

// ---------------------------------------------------------------------------
// 1. staged shape + size census
// ---------------------------------------------------------------------------

test('census: delivery section pins (P5-V design in numbers)', () => {
  assert.equal(manifest.kind, 'rop5.manifest');
  assert.equal(manifest.packEntries, 4394);
  assert.deepEqual(manifest.counts.nonPng, { mp3: 4177, mp4: 1, bare: ['rList', 'ua'] });
  // legacy corpus keys keep their meaning (tests/rop5-ftt, rop5-title pins);
  // hot* are the new P5-V keys describing what is actually pre-expanded.
  assert.equal(manifest.counts.imageSets, 2051);
  assert.equal(manifest.counts.stagedImages, 8227);
  assert.equal(manifest.counts.stagedRgbaBytes, 1686756676);
  assert.equal(manifest.counts.hotImages, 72);
  assert.equal(manifest.counts.hotRgbaBytes, 5851176);
  assert.equal(manifest.delivery.design, 'containers-as-is + hot-set JSON (P5-V, .analysis/rop5/audit/V-assets.md)');
  assert.equal(manifest.delivery.containerDir, 'containers/');
  assert.equal(manifest.delivery.containerFiles, 210);
  assert.equal(manifest.delivery.containerBytes, 222434852);
  assert.deepEqual(manifest.delivery.hotSets, [264, 506, 544, 1156, 1157, 1158, 1160]);
});

test('census: on-disk tree matches the manifest exactly', () => {
  const diskRels = [];
  const walk = (dir, rel) => {
    for (const f of fs.readdirSync(path.join(ASSETS5, dir))) {
      const st = fs.statSync(path.join(ASSETS5, dir, f));
      if (st.isDirectory()) walk(path.join(dir, f), `${rel}${f}/`);
      else diskRels.push({ rel: `${rel}${f}`, bytes: st.size });
    }
  };
  walk('containers', 'containers/');
  walk('images', 'images/');
  assert.equal(diskRels.filter((r) => r.rel.startsWith('containers/')).length, 210);
  assert.equal(diskRels.filter((r) => r.rel.startsWith('images/')).length, 72);
  for (const { rel, bytes } of diskRels) {
    const pin = manifest.files[rel];
    assert.ok(pin, `${rel} recorded in manifest.files`);
    assert.equal(pin.bytes, bytes, `${rel} bytes`);
  }
  // every container pin hash-checked (222 MB of sha256, ~1 s)
  for (const { rel } of diskRels) {
    if (!rel.startsWith('containers/')) continue;
    assert.equal(sha256(fs.readFileSync(path.join(ASSETS5, rel))), manifest.files[rel].sha256, `${rel} sha256`);
  }
  // no stray files: images/ contains ONLY the hot set names
  const hot = new Set(manifest.delivery.hotSets);
  for (const { rel } of diskRels) {
    if (!rel.startsWith('images/')) continue;
    const m = rel.match(/^images\/set(\d+)_img\d+\.json$/);
    assert.ok(m && hot.has(Number(m[1])), `${rel} belongs to a hot set`);
  }
});

test('census: hot JSON slice is byte-identical to the pre-P5-V master slice', () => {
  // Aggregate pin over the 72 (name, sha256) pairs, captured from master's
  // staged output before the delivery change (backup diff: 72/72 identical).
  const rows = [];
  for (const rel of Object.keys(manifest.files).filter((r) => r.startsWith('images/')).sort()) {
    rows.push(`${rel}:${manifest.files[rel].sha256}`);
  }
  assert.equal(rows.length, 72);
  assert.equal(
    crypto.createHash('sha256').update(rows.join('\n')).digest('hex'),
    '15e641b0365e44d3d17afd3646014b4504f00e4f588aaa64350f5c535af686b1',
    'hot JSON census hash (moved from the pre-P5-V tree, not re-derived)',
  );
});

// ---------------------------------------------------------------------------
// 2. containers are shipped AS-IS (byte-identical to the pack entries)
// ---------------------------------------------------------------------------

function readPackIndex() {
  const b = fs.readFileSync(PACK);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 70000); i -= 1) {
    if (b.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  assert.ok(eocd > 0, 'EOCD');
  const count = b.readUInt16LE(eocd + 10);
  let o = b.readUInt32LE(eocd + 16);
  const entries = new Map();
  for (let i = 0; i < count; i += 1) {
    const csize = b.readUInt32LE(o + 20);
    const nlen = b.readUInt16LE(o + 28);
    const name = b.subarray(o + 46, o + 46 + nlen).toString('binary');
    entries.set(name, { csize, lho: b.readUInt32LE(o + 42) });
    o += 46 + nlen + b.readUInt16LE(o + 30) + b.readUInt16LE(o + 32);
  }
  return { b, entries };
}

test('containers: staged bytes == pack entry bytes (as-is, STORED)', () => {
  const names = ['image.png', 'image00.png', 'image35.png', 'gameui.png', 'sprite.png', 'slm.png', 'image167.png'];
  if (HAVE_PACK) {
    const { b, entries } = readPackIndex();
    for (const name of names) {
      const e = entries.get(name);
      assert.ok(e, `pack has ${name}`);
      const lh = e.lho;
      assert.equal(b.readUInt32LE(lh), 0x04034b50, `${name} local header`);
      const off = lh + 30 + b.readUInt16LE(lh + 26) + b.readUInt16LE(lh + 28);
      const packed = b.subarray(off, off + e.csize);
      const staged = fs.readFileSync(path.join(ASSETS5, 'containers', name));
      assert.equal(Buffer.compare(staged, packed), 0, `${name} byte-identical (${staged.length} B)`);
    }
  } else {
    for (const name of names) {
      const pin = referencePins.get(name);
      assert.ok(pin, `reference manifest pins pack entry ${name}`);
      const staged = fs.readFileSync(path.join(ASSETS5, 'containers', name));
      assert.equal(staged.length, pin.bytes, `${name} size == the reference pin`);
      assert.equal(sha256(staged), pin.sha256, `${name} sha256 == the reference pin (${staged.length} B)`);
      assert.equal(pin.path, `public/assets5/containers/${name}`, `${name} is delivered as-is at its reference path`);
    }
  }
  // refused names are NOT shipped; xlsx ships only whole under blobs/
  assert.equal(fs.existsSync(path.join(ASSETS5, 'containers', 'xlsx.png')), false);
  assert.deepEqual(manifest.refused.map((r) => r.name).sort(),
    ['ftt\uc724\ubc14\ud0d515028.png', 'ftt\uc724\ubc14\ud0d515038.png', 'script000.png'].sort());
});

// ---------------------------------------------------------------------------
// 3. loader: hot path serves the staged JSON bytes
// ---------------------------------------------------------------------------

const hotPairs = manifest.delivery.hotSets.flatMap((s) => {
  const re = new RegExp(`^images/set${String(s).padStart(4, '0')}_img(\\d+)\\.json$`);
  return Object.keys(manifest.files).filter((r) => re.test(r)).map((r) => [s, Number(r.match(re)[1])]);
}).sort((a, b) => a[0] - b[0] || a[1] - b[1]);

test('loader: hot path returns the exact staged JSON {w,h,rgba} for all 72 images', async () => {
  assert.equal(hotPairs.length, 72);
  const loader = createRop5AssetLoader({ fetchBytes });
  for (const [set, img] of hotPairs) {
    const got = await loader.loadImage(set, img);
    const doc = JSON.parse(fs.readFileSync(path.join(ASSETS5, `images/set${String(set).padStart(4, '0')}_img${String(img).padStart(2, '0')}.json`), 'utf8'));
    assert.equal(got.path, 'hot-json', `set ${set} img ${img} path`);
    assert.equal(got.w, doc.w);
    assert.equal(got.h, doc.h);
    assert.deepEqual(Buffer.from(got.rgba), Buffer.from(doc.rgba, 'base64'), `set ${set} img ${img} rgba`);
  }
});

// ---------------------------------------------------------------------------
// 4. loader byte-equality proof: the container path must agree EXACTLY
// ---------------------------------------------------------------------------

test('loader: container path == hot JSON path, every hot image, byte-for-byte', async () => {
  const cold = createRop5AssetLoader({ fetchBytes, bypassHot: true });
  for (const [set, img] of hotPairs) {
    const got = await cold.loadImage(set, img);
    const doc = JSON.parse(fs.readFileSync(path.join(ASSETS5, `images/set${String(set).padStart(4, '0')}_img${String(img).padStart(2, '0')}.json`), 'utf8'));
    assert.equal(got.path, 'container', `set ${set} img ${img} took the container path`);
    assert.equal(got.w, doc.w, `set ${set} img ${img} w`);
    assert.equal(got.h, doc.h);
    assert.deepEqual(Buffer.from(got.rgba), Buffer.from(doc.rgba, 'base64'), `set ${set} img ${img} rgba bytes`);
    // placement accounting identical too (not just pixels)
    assert.deepEqual({ ...got.src }, { ...doc.src }, `set ${set} img ${img} src record`);
  }
  // the 5 distinct hot containers + image.png were all fetched as-is
  // (sets 1156/1157/1158 share image115.png; manifest delivery census)
  assert.equal(cold.stats.containerFetches, 6, 'image.png + image{26,50,54,115,116}.png');
});

test('loader: cold set (no JSON staged) decodes with sane dims', async () => {
  const loader = createRop5AssetLoader({ fetchBytes });
  const got = await loader.loadImage(3, 0); // image00.png child /3, outside hot
  assert.equal(got.path, 'container');
  assert.ok(got.w > 0 && got.h > 0, `dims ${got.w}x${got.h}`);
  assert.equal(got.rgba.length, got.w * got.h * 4);
});

// ---------------------------------------------------------------------------
// 5. loader caching: one fetch per container, per-child decode accounting
// ---------------------------------------------------------------------------

test('loader: same container reused across sets; children decoded once', async () => {
  const loader = createRop5AssetLoader({ fetchBytes });
  // sets 3,4,5 all map to image00.png (manifest census: index.sets src.file)
  const idx = JSON.parse(fs.readFileSync(path.join(ASSETS5, 'image-index.json'), 'utf8'));
  const srcOf = new Map(idx.sets.map((s) => [s.index, s.src.file]));
  assert.equal(srcOf.get(3), 'image00.png');
  assert.equal(srcOf.get(4), 'image00.png');
  assert.equal(srcOf.get(5), 'image00.png');
  await loader.loadImage(3, 0);
  const fetches1 = loader.stats.containerFetches;
  await loader.loadImage(4, 0);
  await loader.loadImage(5, 0);
  assert.equal(loader.stats.containerFetches, fetches1, 'no second fetch of image00.png or image.png');
  // index children (/0,/1) + one pixel child per set
  assert.equal(loader.stats.childDecodes, 5);
  assert.ok(loader.cachedBytes() > 0);
});

test('loader: LRU eviction keeps results correct after re-decode', async () => {
  const big = createRop5AssetLoader({ fetchBytes });
  const first = await big.loadImage(3, 0);
  const loader = createRop5AssetLoader({ fetchBytes, decodedBudgetBytes: 4 * 1024 * 1024 });
  await loader.loadImage(3, 0);
  await loader.loadImage(350, 0); // image35.png: the pack's largest container (6.1 MB)
  assert.ok(loader.stats.evictions >= 1, `evictions ${loader.stats.evictions}`);
  const again = await loader.loadImage(3, 0);
  assert.deepEqual(Buffer.from(again.rgba), Buffer.from(first.rgba), 'post-eviction re-decode identical');
});

// ---------------------------------------------------------------------------
// 6. named refusals (never a silent blank)
// ---------------------------------------------------------------------------

test('refusals: every failure mode is named', async () => {
  // unknown set
  await assert.rejects(
    createRop5AssetLoader({ fetchBytes }).loadImage(999999, 0),
    (err) => err instanceof Rop5AssetError && err.name === 'rop5-asset-missing',
  );
  // unplaced image index inside a known set
  await assert.rejects(
    createRop5AssetLoader({ fetchBytes }).loadImage(3, 9999),
    (err) => err.name === 'rop5-asset-missing' && /no placement/.test(err.message),
  );
  // bad arguments
  await assert.rejects(
    createRop5AssetLoader({ fetchBytes }).loadImage(0, -1),
    (err) => err.name === 'rop5-asset-bad-record',
  );
  // transport failure -> rop5-asset-missing on the manifest fetch
  const dead = createRop5AssetLoader({ fetchBytes: async () => { throw new Error('404'); } });
  await assert.rejects(
    dead.loadImage(3, 0),
    (err) => err.name === 'rop5-asset-missing' && /manifest\.json/.test(err.message),
  );
  // manifest without delivery -> named bad-manifest
  const noDelivery = { ...manifest };
  delete noDelivery.delivery;
  await assert.rejects(
    createRop5AssetLoader({ fetchBytes, manifest: noDelivery }).loadImage(3, 0),
    (err) => err.name === 'rop5-asset-bad-manifest',
  );
  // manifest of the wrong kind
  await assert.rejects(
    createRop5AssetLoader({ fetchBytes, manifest: { kind: 'nope' } }).loadImage(3, 0),
    (err) => err.name === 'rop5-asset-bad-manifest',
  );
  // container listed as refused -> rop5-asset-refused (not a fetch attempt)
  const refusedM = JSON.parse(JSON.stringify(manifest));
  delete refusedM.files['containers/image00.png'];
  refusedM.refused.push({ name: 'image00.png', reason: 'test tamper' });
  await assert.rejects(
    createRop5AssetLoader({ fetchBytes, manifest: refusedM }).loadImage(3, 0),
    (err) => err.name === 'rop5-asset-refused' && /test tamper/.test(err.message),
  );
  // unstaged container (not refused, just absent) -> rop5-asset-missing
  const missingM = JSON.parse(JSON.stringify(manifest));
  delete missingM.files['containers/image00.png'];
  await assert.rejects(
    createRop5AssetLoader({ fetchBytes, manifest: missingM }).loadImage(3, 0),
    (err) => err.name === 'rop5-asset-missing' && /not staged/.test(err.message),
  );
  // size pin violation on a fetched container -> rop5-asset-bad-record
  const sizeM = JSON.parse(JSON.stringify(manifest));
  sizeM.files['containers/image00.png'] = { ...sizeM.files['containers/image00.png'], bytes: 12345 };
  await assert.rejects(
    createRop5AssetLoader({ fetchBytes, manifest: sizeM }).loadImage(3, 0),
    (err) => err.name === 'rop5-asset-bad-record' && /fetched .* B, manifest pins 12345 B/.test(err.message),
  );
  // hot JSON with a bad kind tag -> rop5-asset-bad-record
  const hotBad = { ...manifest };
  hotBad.files = { ...manifest.files, 'images/set0003_img00.json': manifest.files['images/set0003_img00.json'] };
  const loaderBad = createRop5AssetLoader({
    fetchBytes,
    fetchJson: async (rel) => (rel === 'manifest.json' ? manifest : { kind: 'bogus' }),
  });
  await assert.rejects(
    loaderBad.loadImage(264, 0),
    (err) => err.name === 'rop5-asset-bad-record' && /bogus/.test(err.message),
  );
  void hotBad;
});

// ---------------------------------------------------------------------------
// 7. web-native parts: mp3 + TrueType serve without transformation
// ---------------------------------------------------------------------------

test('raw servables: mp3 and TTF bytes pass through unchanged', () => {
  const staged = fs.readFileSync(path.join(ASSETS5, 'audio', 'hc04d16.mp3')); // the title BGM (pinned by tests/rop5-title)
  if (HAVE_PACK) {
    const { b, entries } = readPackIndex();
    const e = entries.get('hc04d16.mp3');
    assert.ok(e, 'pack has hc04d16.mp3');
    const off = e.lho + 30 + b.readUInt16LE(e.lho + 26) + b.readUInt16LE(e.lho + 28);
    const packed = b.subarray(off, off + e.csize);
    assert.equal(Buffer.compare(staged, packed), 0, 'mp3 byte-identical, no transformation');
  } else {
    const pin = referencePins.get('hc04d16.mp3');
    assert.ok(pin, 'reference manifest pins pack entry hc04d16.mp3');
    assert.equal(staged.length, pin.bytes, 'mp3 size == the reference pin');
    assert.equal(sha256(staged), pin.sha256, 'mp3 byte-identical to the pack entry (reference pin), no transformation');
  }
  for (const f of ['NanumGothic.ttf', 'yba.ttf']) {
    const buf = fs.readFileSync(path.join(ASSETS5, 'fonts', f));
    assert.equal(buf.readUInt32BE(0), 0x00010000, `${f} sfnt magic`);
    const n = buf.readUInt16BE(4);
    let hasCmap = false;
    for (let i = 0; i < n; i += 1) if (buf.subarray(12 + i * 16, 16 + i * 16).toString('ascii') === 'cmap') hasCmap = true;
    assert.ok(hasCmap, `${f} has cmap (TrueType served as-is)`);
  }
  assert.equal(manifest.counts.rawAudioFiles, 4177);
});
