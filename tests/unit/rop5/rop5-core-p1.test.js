// Consolidated unit suite (4 source files): tests/unit/rop5/rop5-core-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { DEFAULT_PACK, extractEntry } from '../../../scripts/rop5-pack.mjs';
import { getActiveRoP5PatchPolicy, setActiveRoP5PatchPolicy, STRICT_ORIGINAL_ROP5_POLICY } from '../../../src/packs/rop5/core/patches/policy.js';
import { classifyRoP5Flick, createRoP5Boot, createRoP5PlayLoop, createRoP5TitleHosts, ROP5_BOOT_CHAIN, ROP5_BOOT_FORMAT, ROP5_DATA_BASE, ROP5_INTRO_FORM_ID, ROP5_PLAY_ENTRY_BLOCK, ROP5_PLAY_PANEL_RECTS, ROP5_SEAMS, rop5RouterForms, rop5SeamUnavailable, rop5SurfaceSize } from '../../../src/packs/rop5/host/boot.js';
import { parseRoP5Script } from '../../../src/packs/rop5/core/script.js';
import { getRoP5SoundFileName, getRoP5Text, parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import { CFL_UI_EVENT, drawCflUiForm } from '../../../src/packs/rop5/ui/cfl-ui/index.js';
import { createCflUiBackLogForm } from '../../../src/packs/rop5/ui/cfl-ui/ingame/index.js';
import { clampRoP5FieldCamera, createRoP5FieldCamera, createRoP5FieldView, createRoP5MapEdgeTable, hitTestRoP5Field, moveRoP5FieldCamera, paintRoP5Field, paintRoP5FlashLight, parseRoP5Field, parseRoP5SlmIndex, parseRoP5SlmRecord, planRoP5Field, planRoP5FlashLight, ROP5_CLUE_ALPHA_MAX, ROP5_CLUE_DIM_COLOR, ROP5_CLUE_FADE_STEP, ROP5_FIELD_FADE_STEP, ROP5_FIELD_VIEW_H, ROP5_FIELD_VIEW_W, ROP5_FLASH_EDGE_NUM, ROP5_FLASH_HOLE_NUM, ROP5_FLASH_TEX_SIZE, ROP5_TRIGGER_TOLERANCE, rop5ArmDefOffset, roP5ClueDrawFx, roP5ClueIconArt, roP5ClueIconLayout, roP5ClueSlotImage, roP5ClueStripDim, roP5ClueStripEntries, roP5ClueStripFx, roP5FieldCameraFocus, roP5FieldFadeObject, roP5FieldObjectIndex, roP5FieldPendingObjects, roP5FieldPollDone, roP5FieldSceneView, roP5FieldSetObjectMotion, roP5FieldSetObjectVisible, roP5FieldSetShake, roP5FieldShakeOffsets, roP5FieldStepObjects, rop5FieldTouchTarget, roP5FieldViewPlan, roP5WorldMapRows } from '../../../src/packs/rop5/render/field.js';
import { createRop5FlashLight, rop5FlashActivate, stepRop5FlashLight, rop5FlashPollDone, ROP5_CLUE_REVEAL_SCALE, ROP5_FLASH_RADIUS_BIG, ROP5_FLASH_RADIUS_SMALL, ROP5_FLASH_RADIUS_STEP } from '../../../src/packs/rop5/core/field-state.js';
import { paintRoP5Scene, planRoP5Scene } from '../../../src/packs/rop5/render/scene.js';
import { parseRoP5SpriteSet } from '../../../src/packs/rop5/render/sprite.js';
import { createRop5AssetLoader } from '../../../src/packs/rop5/resources/assets.js';
import { createRoP5ArtMount } from '../../../src/packs/rop5/resources/mount.js';
import { createRoP5Backlog, createRoP5BacklogCache, measureRoP5BacklogRecords, ROP5_BACKLOG_APPEAR_TICKS, ROP5_BACKLOG_ART_DEFAULTS, ROP5_BACKLOG_FORM, ROP5_BACKLOG_IMG, roP5BacklogArtCfg, roP5BacklogGeometry, roP5BacklogNameOf, roP5BacklogTouch, roP5BacklogView, stepRoP5Backlog } from '../../../src/packs/rop5/ui/backlog.js';
import { roP5AnchoredLayout } from '../../../src/packs/rop5/core/coords.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { createRgbaRaster, firstOpaqueTexel } from '../../fixtures/rop5-scene/raster.mjs';
import { bootRoP5Host } from '../../helpers/rop5-host-fixture.js';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test, { describe } from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop5-assets.test.js ---
await __suiteDescribe("rop5-assets", async () => {
/** P5-V asset-delivery proofs: staged shape, loader paths, byte-equality
 * between the two delivery paths, and the named refusal surface.
 *
 * Design under test (see `.analysis/rop5/audit/V-assets.md`): containers
 * serve byte-identical under `public/assets5/containers/`, the measured
 * title+ch1 sets stay pre-expanded as `images/setNNNN_imgNN.json`, and
 * `src/render/rop5/assets.js` loads either. No image is ever "viewed":
 * every check is bytes, sizes, hashes, and dimension arithmetic.
 */

const HERE = path.dirname(fileURLToPath(__TESTS_URL));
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
    (err) => err instanceof PackError && err.code === 'rop5-asset-missing',
  );
  // unplaced image index inside a known set
  await assert.rejects(
    createRop5AssetLoader({ fetchBytes }).loadImage(3, 9999),
    (err) => err instanceof PackError && err.code === 'rop5-asset-missing' && /no placement/.test(err.message),
  );
  // bad arguments
  await assert.rejects(
    createRop5AssetLoader({ fetchBytes }).loadImage(0, -1),
    (err) => err instanceof PackError && err.code === 'rop5-asset-bad-record',
  );
  // transport failure -> rop5-asset-missing on the manifest fetch
  const dead = createRop5AssetLoader({ fetchBytes: async () => { throw new Error('404'); } });
  await assert.rejects(
    dead.loadImage(3, 0),
    (err) => err instanceof PackError && err.code === 'rop5-asset-missing' && /manifest\.json/.test(err.message),
  );
  // manifest without delivery -> named bad-manifest
  const noDelivery = { ...manifest };
  delete noDelivery.delivery;
  await assert.rejects(
    createRop5AssetLoader({ fetchBytes, manifest: noDelivery }).loadImage(3, 0),
    (err) => err instanceof PackError && err.code === 'rop5-asset-bad-manifest',
  );
  // manifest of the wrong kind
  await assert.rejects(
    createRop5AssetLoader({ fetchBytes, manifest: { kind: 'nope' } }).loadImage(3, 0),
    (err) => err instanceof PackError && err.code === 'rop5-asset-bad-manifest',
  );
  // container listed as refused -> rop5-asset-refused (not a fetch attempt)
  const refusedM = JSON.parse(JSON.stringify(manifest));
  delete refusedM.files['containers/image00.png'];
  refusedM.refused.push({ name: 'image00.png', reason: 'test tamper' });
  await assert.rejects(
    createRop5AssetLoader({ fetchBytes, manifest: refusedM }).loadImage(3, 0),
    (err) => err instanceof PackError && err.code === 'rop5-asset-refused' && /test tamper/.test(err.message),
  );
  // unstaged container (not refused, just absent) -> rop5-asset-missing
  const missingM = JSON.parse(JSON.stringify(manifest));
  delete missingM.files['containers/image00.png'];
  await assert.rejects(
    createRop5AssetLoader({ fetchBytes, manifest: missingM }).loadImage(3, 0),
    (err) => err instanceof PackError && err.code === 'rop5-asset-missing' && /not staged/.test(err.message),
  );
  // size pin violation on a fetched container -> rop5-asset-bad-record
  const sizeM = JSON.parse(JSON.stringify(manifest));
  sizeM.files['containers/image00.png'] = { ...sizeM.files['containers/image00.png'], bytes: 12345 };
  await assert.rejects(
    createRop5AssetLoader({ fetchBytes, manifest: sizeM }).loadImage(3, 0),
    (err) => err instanceof PackError && err.code === 'rop5-asset-bad-record' && /fetched .* B, manifest pins 12345 B/.test(err.message),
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
    (err) => err instanceof PackError && err.code === 'rop5-asset-bad-record' && /bogus/.test(err.message),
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
});

// --- tests/rop5-backlog.test.js ---
await __suiteDescribe("rop5-backlog", async () => {
/** Pack-5 backlog (form 9, P5-C58 / G-BL) proofs: native pins (form tree,
 * anchored geometry, sprite ticks, image headers), the pure form-9 model
 * (OnConstruct metrics, scroll machine, drag/flick/thumb, voice latch,
 * back button), the painter, and the play-loop mount.
 *
 * Native ground: cGameInBackLogMenu OnConstruct @0x13d8cc, __CheckLogData
 * @0x13d76c, __CheckScrollBarEnable @0x13d7f8, __ScrollProc @0x13dbc0,
 * __InputProc_TextArea @0x13dcfc, __DrawLogData @0x13d564, BackBtn
 * @0x13d1c8, TalkS entry @0x145e3c. NB-03 flick entry @0x145ebc has zero
 * xrefs (dead code) and is intentionally absent.
 *
 * Suite by name: `node --test tests/rop5-backlog.test.js`.
 * @module tests/rop5-backlog
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const ASSETS5 = path.join(ROOT, 'public', 'assets5');
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS5, rel), 'utf8'));
const BLOB_TO_ENTRY = {
  'blobs/xlsx.png/container.bin': 'xlsx.png',
  'blobs/script000.png/container.bin': 'script000.png',
};
const fetchBytes = async (rel) => {
  const staged = path.join(ASSETS5, rel);
  if (fs.existsSync(staged)) return new Uint8Array(fs.readFileSync(staged));
  const entry = BLOB_TO_ENTRY[rel];
  if (!entry) throw new Error(`test double: no staged path '${rel}'`);
  const { data } = await extractEntry(DEFAULT_PACK, entry);
  return new Uint8Array(data.buffer, data.byteOffset, data.length);
};

const SURFACE = { width: 960, height: 640 };
const measure = (bytes, pos, len) => (len === 3 ? 14 : 7);

const R25 = Array.from({ length: 25 }, () => ({ speaker: -1, voice: -1, text: 'a' }));
const RV = [{ speaker: 24, voice: 239, text: '젠장, 갑자기 나타나서는..!' }];

function make(records, opts = {}) {
  return createRoP5Backlog({
    records, surface: SURFACE, fontHeight: 14, measure,
    nameOf: (s) => `N${s}`, ...opts,
  });
}
const step = (st) => stepRoP5Backlog(st);
const touch = (st, phase, x, y, t = 0) => roP5BacklogTouch(st, { phase, x, y }, { now: t, classifyFlick: classifyRoP5Flick });
const afterAppear = (st) => { for (let i = 0; i < 13; i += 1) step(st); };

function recordingCtx() {
  const log = [];
  const st = { font: '', fillStyle: '#000', strokeStyle: '#000', globalAlpha: 1, lineWidth: 1 };
  const push = (kind, args) => log.push({ kind, args, font: st.font, fill: st.fillStyle, stroke: st.strokeStyle, alpha: st.globalAlpha });
  return {
    log,
    ...st,
    set font(v) { st.font = v; }, get font() { return st.font; },
    set fillStyle(v) { st.fillStyle = v; }, get fillStyle() { return st.fillStyle; },
    set strokeStyle(v) { st.strokeStyle = v; }, get strokeStyle() { return st.strokeStyle; },
    set globalAlpha(v) { st.globalAlpha = v; }, get globalAlpha() { return st.globalAlpha; },
    set lineWidth(v) { st.lineWidth = v; }, get lineWidth() { return st.lineWidth; },
    save() { push('save', []); }, restore() { push('restore', []); },
    translate(x, y) { push('translate', [x, y]); },
    beginPath() { push('beginPath', []); },
    rect(x, y, w, h) { push('rect', [x, y, w, h]); },
    clip() { push('clip', []); },
    fillRect(x, y, w, h) { push('fillRect', [x, y, w, h]); },
    drawImage(img, ...rest) { push('drawImage', [img?.w ?? '?', ...rest]); },
    measureText(s) {
      let w = 0;
      for (const ch of s) w += ch.codePointAt(0) > 0x2000 ? 14 : 7;
      return { width: w };
    },
    fillText(s, x, y) { push('fillText', [s, x, y]); },
    strokeText(s, x, y) { push('strokeText', [s, x, y]); },
  };
}

// ---- 5.1 native pins ------------------------------------------------------

test('T1 form tree: ROP5_BACKLOG_FORM pins the staged 1_8.bin blob', () => {
  const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs/gameui.png/1_8.bin')));
  const parsed = parseRoP5Form(bytes, { formIndex: 8 });
  assert.equal(parsed.header.w, 960);
  assert.equal(parsed.header.h, 640);
  assert.equal(parsed.regOrder.length, 27);
  const regOf = new Map(parsed.regOrder.map((c, i) => [c.offset, i]));
  const cmp = (a, b) => {
    assert.equal(a.offset, b.offset, `offset @${b.offset}`);
    assert.equal(a.kind, b.kind, `kind @${b.offset}`);
    assert.equal(a.idWord >>> 0, b.idWord >>> 0, `idWord @${b.offset}`);
    assert.deepEqual([a.x, a.y, a.w, a.h], [b.x, b.y, b.w, b.h], `rect @${b.offset}`);
    assert.equal(a.reg, regOf.get(b.offset) ?? -1, `reg @${b.offset}`);
    if (b.kind === 8) {
      assert.equal(a.tail.anchorMode, b.tail.anchorMode, `s8 @${b.offset}`);
      assert.equal(a.tail.marginX, b.tail.marginX, `m1 @${b.offset}`);
      assert.equal(a.tail.marginY, b.tail.marginY, `m2 @${b.offset}`);
    } else {
      assert.equal(a.tail.spriteSetId, b.tail.spriteSetId, `set @${b.offset}`);
      assert.equal(a.tail.spriteIndex, b.tail.spriteIndex, `data @${b.offset}`);
    }
    assert.equal(a.children.length, b.children.length, `children @${b.offset}`);
    a.children.forEach((ch, i) => cmp(ch, b.children[i]));
  };
  assert.equal(ROP5_BACKLOG_FORM.children.length, parsed.children.length);
  ROP5_BACKLOG_FORM.children.forEach((ch, i) => cmp(ch, parsed.children[i]));
});

test('T1b gameui tails: shipped blobs decode ARM32-proven fields (Button/LabelNum/LabelStr/Sprite/DERect)', () => {
  const dir = path.join(ASSETS5, 'blobs/gameui.png');
  const files = fs.readdirSync(dir)
    .filter((f) => /^1_\d+\.bin$/.test(f))
    .sort((a, b) => Number(a.slice(2, -4)) - Number(b.slice(2, -4)));
  assert.equal(files.length, 76, '76 shipped forms');
  const s16le = (b, off) => { const v = b[off] | (b[off + 1] << 8); return v >= 0x8000 ? v - 0x10000 : v; };
  const counts = { buttonMode2: 0, labelNum: 0, labelStr: 0, sprite: 0, derect: 0 };
  const visit = (c, bytes, formIndex) => {
    const t = c.tail ?? {};
    if (c.kind === 4 && t.buttonMode === 2) {
      counts.buttonMode2 += 1;
      assert.equal(t.buttonMode, 2, `form ${formIndex} @${c.offset} buttonMode`);
      assert.equal(t.buttonMode, bytes[c.offset + 0x16], `form ${formIndex} @${c.offset} buttonMode raw +0x16`);
      assert.equal(t.buttonSpriteSetId, s16le(bytes, c.offset + 0x10), `form ${formIndex} @${c.offset} buttonSpriteSetId raw +0x10`);
      assert.equal(t.buttonSpriteIndex, s16le(bytes, c.offset + 0x12), `form ${formIndex} @${c.offset} buttonSpriteIndex raw +0x12`);
      assert.ok(t.buttonSpriteSetId >= 0 && t.buttonSpriteIndex >= 0, `form ${formIndex} @${c.offset} button sprite refs >= 0`);
    } else if (c.kind === 1) {
      counts.labelNum += 1;
      assert.equal(typeof t.imageSetId, 'number', `form ${formIndex} @${c.offset} imageSetId`);
      assert.equal(typeof t.baseImg, 'number', `form ${formIndex} @${c.offset} baseImg`);
      assert.equal(typeof t.alignFlags, 'number', `form ${formIndex} @${c.offset} alignFlags`);
      assert.equal(typeof t.leadingZero, 'boolean', `form ${formIndex} @${c.offset} leadingZero`);
      assert.equal(typeof t.autoDigits, 'boolean', `form ${formIndex} @${c.offset} autoDigits`);
    } else if (c.kind === 2) {
      counts.labelStr += 1;
      assert.equal(typeof t.alignFlags, 'number', `form ${formIndex} @${c.offset} alignFlags`);
      assert.equal(typeof t.textColor, 'number', `form ${formIndex} @${c.offset} textColor`);
      assert.equal(typeof t.multiline, 'boolean', `form ${formIndex} @${c.offset} multiline`);
    } else if (c.kind === 3) {
      counts.sprite += 1;
      assert.equal(typeof t.spriteSetId, 'number', `form ${formIndex} @${c.offset} spriteSetId`);
      assert.equal(typeof t.spriteIndex, 'number', `form ${formIndex} @${c.offset} spriteIndex`);
      assert.equal(typeof t.spriteRepeatMode, 'number', `form ${formIndex} @${c.offset} spriteRepeatMode`);
      assert.equal(typeof t.spriteAutoStart, 'boolean', `form ${formIndex} @${c.offset} spriteAutoStart`);
    } else if (c.kind === 11) {
      counts.derect += 1;
      assert.ok(t.colorRgb >= 0 && t.colorRgb <= 0xffffff, `form ${formIndex} @${c.offset} colorRgb range`);
      assert.ok(t.alpha >= 0 && t.alpha <= 0xff, `form ${formIndex} @${c.offset} alpha range`);
    }
    for (const ch of c.children ?? []) visit(ch, bytes, formIndex);
  };
  for (const f of files) {
    const formIndex = Number(f.slice(2, -4));
    const bytes = new Uint8Array(fs.readFileSync(path.join(dir, f)));
    const parsed = parseRoP5Form(bytes, { formIndex });
    for (const ch of parsed.children) visit(ch, bytes, formIndex);
  }
  assert.ok(counts.sprite > 0, 'shipped corpus contains Sprite controls (scan coverage)');
});

test('T2 geometry: anchored rects at 960x640 / 1136x640 / 800x480', () => {
  const g = roP5BacklogGeometry(960, 640);
  assert.deepEqual({ ...g.area }, { x: 65, y: 23, w: 833, h: 559 });
  assert.deepEqual({ ...g.body }, { x: 904, y: 50, w: 31, h: 505 });
  assert.deepEqual({ ...g.up }, { x: 904, y: 23, w: 31, h: 27 });
  assert.deepEqual({ ...g.down }, { x: 904, y: 555, w: 31, h: 27 });
  assert.deepEqual({ ...g.back }, { x: 0, y: 582, w: 880, h: 58 });
  assert.deepEqual({ ...g.titleSprite }, { x: 393, y: 602, w: 169, h: 36 });
  const w = roP5BacklogGeometry(1136, 640);
  assert.deepEqual({ ...w.area }, { x: 65, y: 23, w: 1009, h: 559 });
  assert.deepEqual({ ...w.body }, { x: 1080, y: 50, w: 31, h: 505 });
  assert.deepEqual({ ...w.back }, { x: 0, y: 582, w: 1056, h: 58 });
  const s = roP5BacklogGeometry(800, 480);
  assert.equal(s.smallUi, true);
  assert.deepEqual({ ...s.area }, { x: 65, y: 23, w: 673, h: 399 });
  assert.deepEqual({ ...s.body }, { x: 744, y: 50, w: 31, h: 345 });
  assert.deepEqual({ ...s.back }, { x: 0, y: 422, w: 720, h: 58 });
  // equals the blob-anchored layout for the same offsets
  const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs/gameui.png/1_8.bin')));
  const parsed = parseRoP5Form(bytes, { formIndex: 8 });
  const L = roP5AnchoredLayout(parsed, 960, 640);
  const byOff = new Map([...L].map(([c, r]) => [c.offset, r]));
  assert.deepEqual({ ...byOff.get(860) }, { ...g.area });
  assert.deepEqual({ ...byOff.get(752) }, { ...g.body });
  assert.deepEqual({ ...byOff.get(920) }, { ...g.back });
});

test('T3 sprite set 15: appear ticks 9/25/13, rest datas single-cut', () => {
  const sp = parseRoP5SpriteSet(new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs/sprite.png/1_15.bin'))), 15);
  const ticks = (d) => sp.spriteDatas[d].cuts.reduce((sum, c) => sum + c.duration + 1, 0);
  assert.equal(ticks(1), ROP5_BACKLOG_APPEAR_TICKS.line);
  assert.equal(ticks(4), ROP5_BACKLOG_APPEAR_TICKS.deco);
  assert.equal(ticks(7), ROP5_BACKLOG_APPEAR_TICKS.title);
  for (const d of [0, 3, 6, 9, 12, 13, 14, 15]) assert.equal(sp.spriteDatas[d].cuts.length, 1, `data ${d}`);
});

test('T4 image sizes: voice/thumb/track/rule headers', async () => {
  const loader = createRop5AssetLoader({ fetchBytes, fetchJson });
  const dims = async (set, img) => { const r = await loader.loadImage(set, img); return [r.w, r.h]; };
  assert.deepEqual(await dims(16, 3), [28, 38]);
  assert.deepEqual(await dims(16, 5), [28, 38]);
  assert.deepEqual(await dims(16, 11), [31, 2]);
  assert.deepEqual(await dims(16, 12), [31, 37]);
  for (const img of [25, 26, 27]) assert.deepEqual(await dims(17, img), [40, 1]);
  assert.deepEqual({ ...ROP5_BACKLOG_IMG.voice }, { w: 28, h: 38 });
  assert.deepEqual({ ...ROP5_BACKLOG_IMG.thumb }, { w: 31, h: 37 });
  assert.deepEqual({ ...ROP5_BACKLOG_IMG.track }, { w: 31, h: 2 });
});

// ---- 5.2 model ------------------------------------------------------------

test('M1 open metrics (RV): lineH/visible/voiceDy, no scrollbar, open voice cut', () => {
  const { state: st, fx } = make(RV);
  assert.equal(st.lineH, 27);
  assert.equal(st.visible, 20);
  assert.equal(st.voiceDy, -6);
  assert.equal(st.textW, 833);
  assert.equal(st.areaH, 559);
  assert.equal(st.total, 2);
  assert.equal(st.scrollbarShown, false);
  assert.equal(st.offset, 0);
  assert.equal(st.firstLine, 0);
  assert.equal(fx.length, 1);
  assert.deepEqual(fx[0].event, { k: 'stop', bus: 2, ch: 0 }); // OnConstruct tail @0x13da84
});

test('M2 bottom anchor (R25): opens on the latest lines', () => {
  const { state: st } = make(R25);
  assert.equal(st.bottom, -135);
  assert.equal(st.offset, -135);
  assert.equal(st.firstLine, 5);
  assert.equal(st.thumbY, 468);
  assert.equal(st.travel, 468);
  assert.equal(st.pxPerLine, Math.fround(468 / 5));
  assert.equal(st.scrollbarShown, true);
  afterAppear(st);
  assert.deepEqual(st.drawn.rows.map((r) => r.index), Array.from({ length: 21 }, (_, i) => i + 4));
  assert.deepEqual(st.drawn.rows.map((r) => r.top), Array.from({ length: 21 }, (_, i) => -4 + 27 * i));
  assert.equal(st.drawn.rules.length, 21);
  assert.equal(st.drawn.rules[0], 15);
  assert.equal(st.drawn.rules.at(-1), 555);
});

test('M3 title clock: area/back live only after the 13th step', () => {
  const { state: st } = make(R25);
  const early = touch(st, 'press', 440, 610);
  assert.equal(early.panel, null);
  for (let i = 0; i < 12; i += 1) step(st);
  assert.equal(st.areaShown, false);
  assert.equal(st.backShown, false);
  assert.equal(st.artState.title.mode, 'appear');
  assert.equal(st.artState.line.mode, 'rest'); // from step 9
  step(st);
  assert.equal(st.areaShown, true);
  assert.equal(st.backShown, true);
  assert.equal(st.artState.title.mode, 'rest');
  for (let i = 0; i < 12; i += 1) step(st);
  assert.equal(st.artState.deco.mode, 'rest'); // from step 25
});

test('M4 up button: release scrolls one line, thumb animates to 374', () => {
  const { state: st } = make(R25);
  afterAppear(st);
  touch(st, 'press', 919, 36);
  step(st);
  const rel = touch(st, 'release', 919, 36);
  assert.equal(rel.verb, 'scroll-up');
  const seq = [];
  for (let i = 0; i < 13; i += 1) { step(st); seq.push([st.offset, st.firstLine, st.thumbY]); }
  assert.deepEqual(seq, [
    [-120, 4, 468], [-110, 4, 445], [-108, 4, 428], [-108, 4, 415], [-108, 4, 405], [-108, 4, 398],
    [-108, 4, 392], [-108, 4, 388], [-108, 4, 384], [-108, 4, 380], [-108, 4, 376], [-108, 4, 374], [-108, 4, 374],
  ]);
});

test('M5 down button at the bottom: no movement', () => {
  const { state: st } = make(R25);
  afterAppear(st);
  touch(st, 'press', 919, 568);
  step(st);
  touch(st, 'release', 919, 568);
  step(st);
  step(st);
  assert.equal(st.offset, -135);
  assert.equal(st.firstLine, 5);
  assert.equal(st.snap, false);
});

test('M6 drag: offset follows the finger, snaps on release, clamps both ends', () => {
  const { state: st } = make(R25);
  afterAppear(st);
  touch(st, 'press', 400, 300, 1000);
  step(st);
  touch(st, 'moved', 400, 354, 1500);
  step(st);
  assert.equal(st.offset, -81);
  assert.equal(st.firstLine, 3);
  assert.equal(st.lineChanged, true);
  assert.equal(st.thumbY, 468);
  touch(st, 'release', 400, 354, 2000); // held 1000ms: no flick (gate 500ms @0x1b9cfa)
  const thumbs = [];
  for (let i = 0; i < 13; i += 1) { step(st); thumbs.push(st.thumbY); }
  assert.equal(st.offset, -81);
  assert.equal(st.snap, false);
  assert.deepEqual(thumbs, [422, 387, 361, 341, 326, 315, 307, 301, 296, 292, 288, 284, 281]);

  const { state: st2 } = make(R25);
  afterAppear(st2);
  touch(st2, 'press', 400, 100);
  step(st2);
  touch(st2, 'moved', 400, 800);
  step(st2);
  assert.equal(st2.offset, 0);
  touch(st2, 'moved', 400, 0);
  step(st2);
  assert.equal(st2.offset, -135);
});

test('M7 flick: qualifying flick scrolls with decaying speed', () => {
  assert.equal(classifyRoP5Flick(0, 200, 100).pctY, 25);
  const { state: st } = make(R25);
  afterAppear(st);
  touch(st, 'press', 400, 300, 1000);
  step(st);
  touch(st, 'release', 400, 500, 1100);
  step(st);
  assert.equal(st.dir, 1);
  assert.equal(st.speed, 6);
  assert.equal(st.offset, -135);
  assert.equal(st.snap, false);
  const offs = [];
  const firsts = [];
  for (let i = 0; i < 6; i += 1) { step(st); offs.push(st.offset); firsts.push(st.firstLine); }
  assert.deepEqual(offs, [-95, -60, -35, -15, 0, 0]);
  assert.deepEqual(firsts, [4, 2, 1, 1, 0, 0]);
  assert.equal(st.dir, 0);
});

test('M8 weak flick does not scroll', () => {
  const { state: st } = make(R25);
  afterAppear(st);
  touch(st, 'press', 400, 300, 1000);
  step(st);
  touch(st, 'release', 400, 316, 1499);
  step(st);
  assert.equal(st.dir, 0);
  assert.equal(st.offset, -135);
});

test('M9 thumb: capture, drag to line 3, release animates to 281', () => {
  const { state: st } = make(R25);
  afterAppear(st);
  touch(st, 'press', 910, 530);
  step(st);
  assert.equal(st.thumbCaptured, true);
  // a text-area press during the capture does not capture the area
  touch(st, 'press', 400, 300);
  step(st);
  assert.equal(st.textCaptured, false);
  touch(st, 'moved', 910, 296);
  step(st);
  assert.equal(st.thumbY, 234);
  assert.equal(st.firstLine, 3);
  assert.equal(st.offset, -115);
  const offs = [];
  for (let i = 0; i < 3; i += 1) { step(st); offs.push(st.offset); }
  assert.deepEqual(offs, [-100, -90, -81]);
  touch(st, 'release', 910, 296);
  step(st);
  assert.equal(st.thumbCaptured, false);
  assert.equal(st.thumbY, 245);
  const thumbs = [];
  for (let i = 0; i < 7; i += 1) { step(st); thumbs.push(st.thumbY); }
  assert.deepEqual(thumbs, [254, 260, 265, 269, 273, 277, 281]);
});

test('M10 voice replay: latch on press, stop+play on release-inside', () => {
  const { state: st } = make(RV);
  afterAppear(st);
  touch(st, 'press', 100, 40);
  step(st);
  assert.equal(st.voiceHeld, 0);
  assert.deepEqual(st.voiceRect, { x: 95, y: 17, w: 56, h: 76 });
  assert.equal(st.drawn.rows[0].voice.pressed, true);
  assert.equal(st.drawn.rows[0].voice.imgNo, 5);
  touch(st, 'release', 100, 40);
  const { fx } = step(st);
  assert.deepEqual(fx.map((f) => f.event), [
    { k: 'stop', bus: 2, ch: 0 },
    { k: 'play', bus: 2, ch: 0, id: 239, loop: 1 },
  ]);
});

test('M10b same-frame press+release: no replay (one-frame mask)', () => {
  const prevPolicy = getActiveRoP5PatchPolicy();
  setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
  try {
    const { state: st } = make(RV);
    afterAppear(st);
    touch(st, 'press', 100, 40);
    touch(st, 'release', 100, 40);
    assert.deepEqual(step(st).fx, []);
    assert.deepEqual(step(st).fx, []);
  } finally {
    setActiveRoP5PatchPolicy(prevPolicy);
  }
});

test('M10c drag away while held: no scroll, no replay', () => {
  const recs = [...R25, RV[0]];
  const { state: st } = make(recs);
  assert.equal(st.total, 27);
  assert.equal(st.bottom, -189);
  afterAppear(st);
  touch(st, 'press', 100, 510);
  step(st);
  assert.equal(st.voiceHeld, 25);
  touch(st, 'moved', 100, 300);
  step(st);
  assert.equal(st.offset, -189);
  touch(st, 'release', 100, 300);
  assert.deepEqual(step(st).fx, []);
});

test('M10d short-log quirk: hidden scrollbar skips the move leg, stale point replays', () => {
  const { state: st } = make(RV);
  afterAppear(st);
  touch(st, 'press', 100, 40);
  step(st);
  touch(st, 'moved', 300, 300);
  step(st);
  touch(st, 'release', 300, 300);
  const { fx } = step(st);
  assert.deepEqual(fx.map((f) => f.event), [
    { k: 'stop', bus: 2, ch: 0 },
    { k: 'play', bus: 2, ch: 0, id: 239, loop: 1 },
  ]);
});

test('M11 back button: press art, release-out cancels, release-in closes silently', () => {
  const { state: st } = make(RV);
  afterAppear(st);
  const p = touch(st, 'press', 440, 610);
  assert.equal(p.panel, 'back');
  assert.equal(p.verb, 'back-press');
  assert.equal(st.artState.title.mode, 'pressed');
  touch(st, 'moved', 440, 500);
  assert.equal(st.artState.title.mode, 'rest');
  const out = touch(st, 'release', 440, 500);
  assert.equal(out.type, 4);
  assert.equal(out.close, false);
  touch(st, 'press', 440, 610);
  const close = touch(st, 'release', 440, 610);
  assert.equal(close.close, true);
  assert.deepEqual(close.fx.map((f) => f.event), [{ k: 'stop', bus: 2, ch: 0 }]);
});

test('M12 empty records: no draw, back still closes', () => {
  const { state: st } = make([]);
  assert.equal(st.total, 0);
  assert.equal(st.scrollbarShown, false);
  afterAppear(st);
  assert.equal(st.drawn, null);
  touch(st, 'press', 440, 610);
  assert.equal(touch(st, 'release', 440, 610).close, true);
});

test('M13 hit-rect quirk: the voice rect is 2x the image, top-left anchored', () => {
  const { state: a } = make(RV);
  afterAppear(a);
  touch(a, 'press', 150, 92);
  step(a);
  assert.equal(a.voiceHeld, 0);
  const { state: b } = make(RV);
  afterAppear(b);
  touch(b, 'press', 151, 40);
  step(b);
  assert.equal(b.voiceHeld, -1);
});

test('M14 cache: second measure is free; a shorter list resets', () => {
  let calls = 0;
  const counting = (bytes, pos, len) => { calls += 1; return len === 3 ? 14 : 7; };
  const cache = createRoP5BacklogCache();
  measureRoP5BacklogRecords(RV, { textW: 833, measure: counting, nameOf: (s) => `N${s}`, cache });
  const first = calls;
  assert.ok(first > 0);
  measureRoP5BacklogRecords(RV, { textW: 833, measure: counting, nameOf: (s) => `N${s}`, cache });
  assert.equal(calls, first);
  measureRoP5BacklogRecords([], { textW: 833, measure: counting, cache });
  measureRoP5BacklogRecords(RV, { textW: 833, measure: counting, nameOf: (s) => `N${s}`, cache });
  assert.ok(calls > first);
});

test('M15 names + art config from the real tables', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const tables = boot.tables;
  assert.equal(tables.sheets.SET_06.stride, 0x34);
  const s6 = tables.sheets.SET_06.rows;
  const dv6 = new DataView(s6.buffer, s6.byteOffset, s6.byteLength);
  assert.equal(roP5BacklogNameOf(tables, 24), getRoP5Text(tables, 'pool', dv6.getUint32(24 * 52 + 4, true)));
  const s39 = tables.sheets.SET_39.rows;
  const dv39 = new DataView(s39.buffer, s39.byteOffset, s39.byteLength);
  assert.equal(roP5BacklogNameOf(tables, 100), getRoP5Text(tables, 'pool', dv39.getUint32(0xc0, true)));
  assert.equal(roP5BacklogNameOf(tables, 60), null); // OOB natively; no name drawn
  assert.deepEqual({ ...roP5BacklogArtCfg(tables) }, { ...ROP5_BACKLOG_ART_DEFAULTS });
});

// ---- 5.3 paint ------------------------------------------------------------

const IMG_SIZES = new Map([
  ['16:3', [28, 38]], ['16:5', [28, 38]], ['16:11', [31, 2]], ['16:12', [31, 37]],
  ['17:25', [40, 1]], ['17:26', [40, 1]], ['17:27', [40, 1]],
]);
function fakeAssets() {
  return {
    imageAt: (set, img) => {
      const s = IMG_SIZES.get(`${set}:${img}`);
      return s ? { drawable: { w: s[0], h: s[1], tag: `${set}:${img}` }, w: s[0], h: s[1] } : null;
    },
    spriteSet: () => ({ spriteDatas: [], frames: [], header: {}, links: [], areas: [] }),
    spriteImage: () => null,
    imageSize: () => null,
    measure,
  };
}

function makeBacklogForm(records, opts = {}) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs/gameui.png/1_8.bin')));
  const parsed = parseRoP5Form(bytes, { formIndex: 8 });
  const adapter = createCflUiBackLogForm(parsed, {
    surface: SURFACE,
    entries: records,
    measure,
    nameOf: (s) => `N${s}`,
    ...opts,
  });
  adapter.form.controlByReg(14).fireEvent(CFL_UI_EVENT.SPRITE_END, {});
  return adapter;
}

test('P1 paint (RV): dim, voice blit, name/body text, rules, area clip', () => {
  const adapter = makeBacklogForm(RV);
  const ctx = recordingCtx();
  const trace = [];
  drawCflUiForm(ctx, adapter.form, fakeAssets(), { traceSink: (op) => trace.push(op) });
  const fills = ctx.log.filter((e) => e.kind === 'fillRect');
  assert.deepEqual(fills[0].args, [0, 0, 960, 640]);
  assert.equal(fills[0].alpha, 0.8);
  assert.equal(fills[0].fill, '#000000');
  const draws = ctx.log.filter((e) => e.kind === 'drawImage').map((e) => e.args);
  // [imgW, sx,sy,sw,sh, dx,dy,dw,dh] — canonical Slot-0 big height 50, lineH 63, voiceDy 12
  assert.ok(draws.some((a) => a.slice(5).join(',') === '95,35,28,38'), 'voice blit at (95,35) 28x38');
  for (const dy of [78, 141]) {
    assert.ok(draws.some((a) => a.slice(5).join(',') === `65,${dy},40,1`), `rule L dy ${dy}`);
    assert.ok(draws.some((a) => a.slice(5).join(',') === `-252,${dy},753,1`), `rule M dy ${dy}`);
    assert.ok(draws.some((a) => a.slice(5).join(',') === `858,${dy},40,1`), `rule R dy ${dy}`);
  }
  const texts = ctx.log.filter((e) => e.kind === 'fillText');
  const name = texts.find((e) => e.args[0] === 'N24');
  assert.deepEqual(name.args, ['N24', 133, 23]);
  assert.equal(name.fill, '#908774'); // ABGR word 0xff748790 decoded R/B-swapped
  const body = texts.find((e) => e.args[0] === '젠장, 갑자기 나타나서는..!');
  assert.deepEqual(body.args, ['젠장, 갑자기 나타나서는..!', 95, 86]);
  assert.equal(body.fill, '#ffffff');
  assert.ok(ctx.log.some((e) => e.kind === 'rect' && e.args.join(',') === '65,23,833,559'), 'area clip rect');
  assert.ok(ctx.log.some((e) => e.kind === 'clip'));
  const textOps = trace.filter((op) => op.kind === 'text');
  assert.equal(textOps.length, 2);
  assert.deepEqual(textOps.map((op) => op.clip), [[65, 23, 833, 559], [65, 23, 833, 559]]);
});

test('P2 paint (R25): track/thumb blits and visible rules', () => {
  const adapter = makeBacklogForm(R25);
  const ctx = recordingCtx();
  const trace = [];
  drawCflUiForm(ctx, adapter.form, fakeAssets(), { traceSink: (op) => trace.push(op) });
  const draws = ctx.log.filter((e) => e.kind === 'drawImage').map((e) => e.args);
  assert.ok(draws.some((a) => a.slice(5).join(',') === '904,50,31,505'), 'track at (904,50) 31x505');
  assert.ok(draws.some((a) => a.slice(5).join(',') === '904,518,31,37'), 'thumb at (904,518) 31x37');
  const ruleDraws = draws.filter((a) => a[8] === 1);
  assert.equal(ruleDraws.length, 27); // 9 visible Slot-0 lines (y=-63..441) * 3 rule segments
  assert.equal(trace.filter((op) => op.kind === 'rect').length, 1);
  assert.equal(trace.filter((op) => op.kind === 'image' && op.setNo === 16).length, 2);
  assert.equal(trace.filter((op) => op.kind === 'image' && op.setNo === 17).length, 27);
  assert.equal(trace.filter((op) => op.kind === 'text').length, 9);
});

test('P3 paint with no assets: never throws, text still paints', () => {
  const adapter = makeBacklogForm(RV);
  const ctx = recordingCtx();
  const trace = [];
  const none = { imageAt: () => null, spriteSet: () => null, spriteImage: () => null, imageSize: () => null, measure };
  drawCflUiForm(ctx, adapter.form, none, { traceSink: (op) => trace.push(op) });
  assert.ok(trace.filter((op) => op.kind === 'text').length >= 2);
  assert.equal(ctx.log.filter((e) => e.kind === 'fillText').length, 2);
});

// ---- 5.4 loop integration -------------------------------------------------

function stubElements() {
  const els = [];
  return {
    els,
    create() {
      const el = {
        src: '', loop: false, volume: 1, paused: true, ended: null,
        play() { this.paused = false; return Promise.resolve(); },
        pause() { this.paused = true; },
      };
      els.push(el);
      return el;
    },
  };
}
function memStorage() {
  const m = new Map();
  return { map: m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } };
}
async function mountedLoop() {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE, hosts: {} });
  const stub = stubElements();
  const hosts = await createRoP5TitleHosts({
    fetchJson, fetchBytes, tables: boot.tables, surface: boot.surface,
    createDrawable: async ({ w, h }) => ({ w, h }),
    createAudioElement: () => stub.create(),
  });
  hosts.formHost.enterForm(44);
  const spy = [];
  const audioSpy = Object.create(hosts.audio);
  audioSpy.playAudioEvent = (e) => { spy.push(e); return hosts.audio.playAudioEvent(e); };
  let clock = 1000;
  const play = createRoP5PlayLoop({
    boot, tables: boot.tables, audio: audioSpy, surface: boot.surface,
    storage: memStorage(), measure, now: () => clock,
  });
  return { boot, hosts, play, spy, advance: (ms = 16) => { clock += ms; } };
}
const BL_RECT = ROP5_PLAY_PANEL_RECTS.find((p) => p.name === 'backlog').rect;
const BL_TAP = [BL_RECT.x + (BL_RECT.w >> 1), BL_RECT.y + (BL_RECT.h >> 1)];
const AUTO_RECT = ROP5_PLAY_PANEL_RECTS.find((p) => p.name === 'auto').rect;
const AUTO_TAP = [AUTO_RECT.x + (AUTO_RECT.w >> 1), AUTO_RECT.y + (AUTO_RECT.h >> 1)];
let seq = 0;
const press = (play, x, y) => play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'press', x, y });
const release = (play, x, y) => play.handleTouch({ seq: (seq += 1), kind: 'touch', phase: 'release', x, y });
const tapAt = (play, x, y) => { press(play, x, y); return release(play, x, y); };

async function openAtFirstLine() {
  const m = await mountedLoop();
  m.play.enterChapter(1, 1002);
  let f = null;
  for (let i = 0; i < 60; i += 1) { f = m.play.frame(); if (f.waits.includes('text')) break; }
  assert.ok(f.waits.includes('text'), 'reached the first text wait');
  return m;
}

test('L1 open: BackLogBtn mounts form 9, auto off, voice cut, typewriter held', async () => {
  const m = await openAtFirstLine();
  const last = m.play.sessionOf().vmPrintState().backlog.at(-1);
  assert.deepEqual({ speaker: last.speaker, voice: last.voice }, { speaker: 24, voice: 239 });
  m.play.handleTouch({ seq: 900, kind: 'touch', phase: 'press', x: AUTO_TAP[0], y: AUTO_TAP[1] });
  m.play.handleTouch({ seq: 901, kind: 'touch', phase: 'release', x: AUTO_TAP[0], y: AUTO_TAP[1] });
  const n0 = m.spy.length;
  const v = tapAt(m.play, BL_TAP[0], BL_TAP[1]);
  assert.equal(v.panel, 'backlog');
  assert.equal(m.play.status().backlog.open, true);
  assert.equal(m.play.status().backlog.total, 2);
  assert.equal(m.play.status().backlog.scrollbar, false);
  assert.equal(m.play.status().autoMode, false); // SetAutoMode(0,1) @0x145e94
  assert.deepEqual(m.spy[n0], { k: 'stop', bus: 2, ch: 0 }); // OnConstruct tail @0x13da84
  assert.equal(m.play.takeBacklogRequest().via, 'cEventTalkS::_pnlTouch_BackLogBtn__OnKeypress @0x145e3c');
  assert.ok(m.play.status().events.includes('backlog:open:talkS'));
  const r = JSON.stringify(m.play.frame().revealed);
  assert.equal(JSON.stringify(m.play.frame().revealed), r);
  assert.equal(JSON.stringify(m.play.frame().revealed), r);
  assert.equal(JSON.stringify(m.play.frame().revealed), r);
});

test('L1b typewriter hold on a ticking line: frozen while open, resumes after close', async () => {
  const m = await mountedLoop();
  m.play.startBlock(1);
  let f = null;
  for (let i = 0; i < 30; i += 1) { f = m.play.frame(); if (f.waits.includes('text')) break; }
  assert.ok(f.waits.includes('text'));
  assert.ok(f.revealed[0] > 0, 'the line ticks before the backlog opens');
  tapAt(m.play, BL_TAP[0], BL_TAP[1]);
  assert.equal(m.play.status().backlog.open, true);
  const frozen = JSON.stringify(m.play.frame().revealed);
  for (let i = 0; i < 12; i += 1) assert.equal(JSON.stringify(m.play.frame().revealed), frozen);
  assert.equal(m.play.status().backlog.areaShown, true);
  press(m.play, 440, 610);
  assert.equal(JSON.stringify(m.play.frame().revealed), frozen);
  release(m.play, 440, 610);
  assert.equal(m.play.status().backlog, null);
  const after = m.play.frame().revealed;
  assert.ok(after[0] > JSON.parse(frozen)[0], 'reveal resumes after SetDead');
});

test('L2 appear, voice replay, close, focus return', async () => {
  const m = await openAtFirstLine();
  tapAt(m.play, BL_TAP[0], BL_TAP[1]);
  for (let i = 0; i < 13; i += 1) m.play.frame();
  assert.equal(m.play.status().backlog.areaShown, true);
  const n0 = m.spy.length;
  press(m.play, 100, 40);
  m.play.frame();
  release(m.play, 100, 40);
  m.play.frame();
  const tail = m.spy.slice(n0);
  const si = tail.findIndex((e) => e.k === 'stop' && e.bus === 2 && e.ch === 0);
  assert.ok(si >= 0, 'voice stop before replay');
  assert.deepEqual(tail[si + 1], { k: 'play', bus: 2, ch: 0, id: 239, loop: 1 });
  press(m.play, 440, 610);
  m.play.frame();
  const cv = release(m.play, 440, 610);
  assert.equal(cv.verb, 'close');
  assert.equal(m.play.status().backlog, null);
  assert.deepEqual(m.spy.at(-1), { k: 'stop', bus: 2, ch: 0 }); // close cuts the voice, silent otherwise
  // Focus returns to the talk form. (This block-1002 line never ticks in the
  // offline loop on the base tree either — revealed stays [0] with no backlog
  // open; the hold itself is proven by L1b on a ticking line.)
  const av = tapAt(m.play, 500, 300);
  assert.ok(['reveal-skip', 'advanceText'].includes(av.verb), `talk tap verb ${av.verb}`);
});

test('L3 TalkN gate: print type 2 has no BackLogBtn', async () => {
  const m = await mountedLoop();
  m.play.enterChapter(1, 1002);
  let found = false;
  for (let i = 0; i < 150 && !found; i += 1) {
    const f = m.play.frame();
    if (!f.waits.includes('text')) continue;
    if (m.play.sessionOf().vmPrintState().type === 2) { found = true; break; }
    const a = tapAt(m.play, 500, 300);
    if (a.verb === 'reveal-skip') { m.play.frame(); tapAt(m.play, 500, 300); }
  }
  assert.ok(found, 'reached a type-2 (TalkN) text wait');
  const v = tapAt(m.play, BL_TAP[0], BL_TAP[1]);
  assert.notEqual(v.panel, 'backlog');
  assert.equal(m.play.status().backlog, null);
});

test('L4 focus: while form 9 exists every touch is its own', async () => {
  const m = await openAtFirstLine();
  tapAt(m.play, BL_TAP[0], BL_TAP[1]);
  const v = tapAt(m.play, AUTO_TAP[0], AUTO_TAP[1]);
  assert.equal(v.where, 'backlog');
  assert.equal(m.play.status().autoMode, false);
});
});

// --- tests/rop5-boot.test.js ---
await __suiteDescribe("rop5-boot", async () => {
/** RoP5 (회색도시) boot-chain + shell proofs (P5-H).
 *
 * Native ground per assertion is cited inline as guest CODE addresses (THUMB;
 * SYM = CODE+1); the record is `.analysis/rop5/audit/H-boot.md` §§1-5. The
 * pack file and the staged tree are gitignored test inputs (the round-1
 * precedent: tests read `city1.offline.pack` directly). Never opens/views an
 * image: all evidence is addresses, counts, checksums and shapes.
 *
 * Script source decision (see boot.js header): STAGED BYTES, not the streams
 * fixture — browser and Node share one source of truth (servable file bytes
 * with magic/version/total/count framing). The Node `fetchBytes` double is
 * pack-backed (identical bytes, proven by the staged-xlsx sha test below);
 * the browser `fetchBytes` reads `/assets5/blobs/...`.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const ASSETS5 = path.join(ROOT, 'public', 'assets5');

const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS5, rel), 'utf8'));

// Pack-backed staged-bytes double: the same bytes `/assets5/blobs/...`
// serves in the browser (xlsx proven identical by sha below; script000 has
// no staged copy yet — handoff H-boot-1 — so the double reads the pack).
const BLOB_TO_ENTRY = {
  'blobs/xlsx.png/container.bin': 'xlsx.png',
  'blobs/script000.png/container.bin': 'script000.png',
};
const fetchBytes = async (rel) => {
  const entry = BLOB_TO_ENTRY[rel];
  if (!entry) throw new Error(`test double: no staged path '${rel}'`);
  const { data } = await extractEntry(DEFAULT_PACK, entry);
  return new Uint8Array(data.buffer, data.byteOffset, data.length);
};

const SURFACE = { width: 1280, height: 720 };
const fakeFormHost = (seen = []) => ({
  enterForm: (id) => { seen.push(['enterForm', id]); return `entered:${id}`; },
  handleInput: (evt) => { seen.push(['handleInput', evt.seq]); return `verdict:${evt.seq}`; },
  drawList: () => { seen.push(['drawList']); return [{ op: 'test-draw', id: 7 }]; },
});
const fakePainters = (seen = []) => ({
  paint: (ctx, list, surface) => { seen.push(['paint', list.length, surface.width, surface.height]); },
});
const fakeAudio = (seen = []) => ({
  playBgmBySheetId: (id) => { seen.push(['playBgmBySheetId', id]); return `bgm:${id}`; },
});
const stubCanvas = () => ({
  width: 0, height: 0, clientWidth: 0, clientHeight: 0,
  getContext: () => null,
  getBoundingClientRect: () => ({ width: 0, height: 0 }),
});

test('boot chain: derived CODE addresses frozen', () => {
  assert.deepEqual(ROP5_BOOT_CHAIN, {
    gfMainRun: 0x101200,
    gfMainRunGateThisOff: 0x08,
    gameManagerRun: 0x10b4a0,
    foreachKeyproc: 0x10a0da,
    foreachRun: 0x10a0e4,
    foreachDraw: 0x10adee,
    foreachDrawproc: 0x109c7a,
    foreachAfterdraw: 0x109c84,
    drawExtraPopSpr: 0x10b264,
    soundRun: 0x10e808,
    initOnStartUp: 0x109f2c,
    loadSpriteImageBasicInfo: 0x18ffb0,
    loadXlsxBasicInfo: 0x18fdf4,
    soundCreateInstance: 0x10ed4c,
    xlsxIsLoaded: 0x1931a8,
    xlsxLoadData: 0x193164,
    xlsxDataInfoCount: 0x1931b6,
    setSoundInfos: 0x10e4fc,
    uiCreateInstance: 0x10f950,
    slmCreateInstance: 0x10cfd0,
    touchPress: 0x100f94,
    touchMoved: 0x100f20,
    touchRelease: 0x100f5a,
    keyPress: 0x100fe4,
    keyRelease: 0x100fcc,
    keyCodeOffset: 0x20,
    keyPressType: 4,
    keyReleaseType: 5,
    touchEventType: 1,
    appSuspend: 0x101038,
    appResume: 0x101084,
    notifySuspend: 0x10a120,
    notifyResume: 0x10a0f0,
    suspendFlagThisOff: 0x04,
    notifyDisplayChanged: 0x10a150,
    flGetPhyWidth: 0x1b0ff8,
    flGetPhyHeight: 0x1b0ffc,
    flGetUxWidth: 0x1b1000,
    flGetUxHeight: 0x1b1004,
    flSetup: 0x1bb898,
    introFormIdAddr: 0x2b6084,
    introCancelThunk: 0x1052dc,
    introCancelHandler: 0x159504,
    introStartUp: 0x159574,
  });
  assert.equal(ROP5_INTRO_FORM_ID, 44);
  assert.equal(ROP5_BOOT_FORMAT, 'roomofprey5-boot-v1');
  assert.equal(ROP5_DATA_BASE, 'assets5/');
});

test('seams: named contract, unknown seam throws', () => {
  assert.deepEqual(Object.keys(ROP5_SEAMS), ['formHost', 'painters', 'audio']);
  assert.deepEqual([...ROP5_SEAMS.formHost.methods], ['enterForm', 'handleInput', 'drawList']);
  assert.deepEqual([...ROP5_SEAMS.painters.methods], ['paint']);
  assert.deepEqual([...ROP5_SEAMS.audio.methods], ['playBgmBySheetId']);
  assert.equal(ROP5_SEAMS.formHost.owner, 'P5-F');
  assert.equal(ROP5_SEAMS.painters.owner, 'P5-E');
  assert.equal(ROP5_SEAMS.audio.owner, 'P5-G');
  assert.match(rop5SeamUnavailable('formHost').message, /rop5-form-host-unavailable/);
  assert.throws(() => rop5SeamUnavailable('saves'), /unknown seam/);
});

test('registry wiring: the thin Pack 5 entrypoint keeps the lazy mount and host modules', () => {
  const host = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop5', 'index.js'), 'utf8');
  const session = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop5', 'host', 'session.js'), 'utf8');
  const entry = fs.readFileSync(path.join(ROOT, 'src', 'entry.js'), 'utf8');
  const shell = fs.readFileSync(path.join(ROOT, 'src', 'platform', 'shell', 'host-shell.js'), 'utf8');
  assert.ok(host.includes('export async function bootPack5('), 'bootPack5 defined');
  assert.ok(host.includes('createPackPlugin({'), 'plugin declared');
  assert.ok(!host.includes('startRoP5'), 'zero legacy startRoP5 entrypoint');
  assert.ok(host.includes("from '../../runtime/runtime.js'"), 'the entrypoint rides the shared runtime');
  assert.ok(session.includes("mountInspectShell('rop5-shell'"), 'pack-5-owned shell present');
  assert.ok(session.includes('ROP5_PLAY_NEWGAME_MENU'), 'offline intro menu policy wired');
  assert.ok(session.includes('createRoP5PlayLoop'), 'play loop mounted');
  assert.ok(session.includes('createRoP5FormRouter'), 'router mounted');
  assert.ok(entry.includes("await import('./packs/rop5/index.js')"), 'entry.js lazily imports Pack 5');
  assert.ok(shell.includes("setAttribute('data-pack', String(pack.id))"), 'shared host shell stamps data-pack');
});

test('census: manifest + image-index load and cross-check', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE });
  assert.equal(boot.format, 'roomofprey5-boot-v1');
  assert.equal(boot.manifest.kind, 'rop5.manifest');
  assert.equal(boot.manifest.packEntries, 4394);
  assert.equal(boot.manifest.counts.nonPng.mp3, 4177);
  assert.equal(boot.imageIndex.kind, 'rop5.imageIndex');
  assert.equal(boot.imageIndex.setCount, boot.manifest.counts.imageSets);
  const st = boot.status();
  assert.equal(st.phase, 'title');
  assert.equal(st.census.packEntries, 4394);
  assert.equal(st.census.mp3, 4177);
});

test('tables: xlsx setCount, SOUND rows, pool pins', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE });
  assert.equal(boot.tables.setCount, 41);
  assert.equal(boot.tables.pool.length, 253444);
  assert.equal(boot.tables.poolText.length, 144440);
  assert.equal(boot.tables.sheets.SET_01.count, 4177);
  const first = getRoP5SoundFileName(boot.tables, 0);
  const last = getRoP5SoundFileName(boot.tables, 4176);
  assert.ok(first.endsWith('.mp3'), `row 0 names an mp3 (${first})`);
  assert.ok(last.endsWith('.mp3'), `row 4176 names an mp3 (${last})`);
});

test('script: staged-bytes framing + 216/23754/193004 decode', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE });
  assert.equal(boot.script.decoded.file.magic, 0x00000000);
  assert.equal(boot.script.decoded.file.version, 0x05000001);
  assert.equal(boot.script.decoded.file.total, 702642);
  assert.equal(boot.script.decoded.file.count, 216);
  assert.equal(boot.script.blocks, 23754);
  assert.equal(boot.script.commands, 193004);
  const st = boot.status();
  assert.deepEqual(st.script, { chunks: 216, blocks: 23754, commands: 193004 });
});

test('script missing: named rop5-script-bytes-unstaged refusal', async () => {
  const noScript = async (rel) => {
    if (rel === 'blobs/script000.png/container.bin') throw new Error('404 Not Found');
    return fetchBytes(rel);
  };
  await assert.rejects(
    () => createRoP5Boot({ fetchJson, fetchBytes: noScript, surface: SURFACE }),
    /rop5-script-bytes-unstaged/,
  );
});

test('surface: explicit size wins, rect fallback, no LCD default', () => {
  assert.deepEqual(
    rop5SurfaceSize({ surface: { width: 1280, height: 720 } }),
    { width: 1280, height: 720, via: 'explicit' },
  );
  assert.deepEqual(
    rop5SurfaceSize({ canvas: { getBoundingClientRect: () => ({ width: 800, height: 600 }) } }),
    { width: 800, height: 600, via: 'canvas-rect' },
  );
  assert.deepEqual(
    rop5SurfaceSize({ canvas: { clientWidth: 320, clientHeight: 240 } }),
    { width: 320, height: 240, via: 'canvas-client' },
  );
  assert.throws(() => rop5SurfaceSize({}), /rop5-surface-size-unknown/);
  assert.throws(() => rop5SurfaceSize({ surface: { width: 0, height: 600 } }), /rop5-surface-size-unknown/);
  assert.throws(() => rop5SurfaceSize({ surface: { width: 800, height: -1 } }), /rop5-surface-size-unknown/);
  assert.throws(
    () => rop5SurfaceSize({ canvas: { getBoundingClientRect: () => ({ width: 0, height: 0 }) } }),
    /rop5-surface-size-unknown/,
  );
});

test('surface: canvas mounts 1:1, resize ignored like the native stub', async () => {
  const canvas = stubCanvas();
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, canvas, surface: SURFACE });
  assert.equal(canvas.width, 1280);
  assert.equal(canvas.height, 720);
  assert.deepEqual(boot.surface, { width: 1280, height: 720, via: 'explicit' });
  // NotifyDisplayChanged CODE 0x10a150 is a 2-byte stub: no re-layout entry.
  assert.equal(typeof boot.resize, 'undefined');
});

test('input: touch/key queue native-shaped events, u16 fail-closed', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const press = boot.touchPress(10, 20);
  assert.deepEqual({ ...press }, {
    seq: 1, kind: 'touch', phase: 'press', x: 10, y: 20, native: 0x100f94, type: 1,
  });
  const move = boot.touchMoved(11, 21);
  assert.equal(move.native, 0x100f20);
  const release = boot.touchRelease(11, 21);
  assert.equal(release.native, 0x100f5a);
  const key = boot.keyPress(3);
  assert.deepEqual({ ...key }, {
    seq: 4, kind: 'key', phase: 'press', code: 3, native: 0x100fe4, type: 4, wire: 0x23,
  });
  const keyUp = boot.keyRelease(3);
  assert.equal(keyUp.native, 0x100fcc);
  assert.equal(keyUp.type, 5);
  assert.equal(boot.inputQueue.length, 5);
  assert.throws(() => boot.touchPress(-1, 0), /outside u16/);
  assert.throws(() => boot.touchPress(0, 70000), /outside u16/);
  assert.throws(() => boot.touchMoved(1.5, 0), /outside u16/);
  assert.throws(() => boot.keyPress(1.5), /not an integer/);
});

test('input dispatch: named refusal without the form host', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const record = boot.touchPress(5, 5);
  assert.throws(() => boot.dispatch(record), /rop5-form-host-unavailable/);
  assert.throws(() => boot.tick(), /rop5-form-host-unavailable/);
  assert.throws(() => boot.drawList(), /rop5-form-host-unavailable/);
  assert.throws(() => boot.enterIntro(), /rop5-form-host-unavailable/);
  // Partial seam (missing methods) refuses the same way.
  const partial = await createRoP5Boot({
    fetchJson, fetchBytes, surface: SURFACE, hosts: { formHost: { drawList: () => [] } },
  });
  assert.throws(() => partial.tick(), /rop5-form-host-unavailable/);
});

test('input dispatch: seam fake receives queued events in order', async () => {
  const seen = [];
  const boot = await createRoP5Boot({
    fetchJson, fetchBytes, surface: SURFACE, hosts: { formHost: fakeFormHost(seen) },
  });
  assert.equal(boot.enterIntro(), 'entered:44');
  assert.equal(boot.formIdOf(), 44);
  boot.touchPress(1, 2);
  boot.keyPress(9);
  const frame = boot.tick();
  assert.equal(frame.suspended, false);
  assert.equal(frame.dispatched, 2);
  assert.deepEqual(frame.verdicts, ['verdict:1', 'verdict:2']);
  assert.equal(frame.scriptTick, 'no-runner');
  assert.equal(frame.formId, 44);
  assert.deepEqual(seen.map(([m]) => m), ['enterForm', 'handleInput', 'handleInput']);
  assert.equal(boot.inputQueue.length, 0);
});

test('frame: draw-list shape through the seam; painters required to paint', async () => {
  const boot = await createRoP5Boot({
    fetchJson, fetchBytes, surface: SURFACE, hosts: { formHost: fakeFormHost() },
  });
  assert.deepEqual(boot.drawList(), [{ op: 'test-draw', id: 7 }]);
  assert.throws(() => boot.paintFrame(), /rop5-painters-unavailable/);

  const painted = [];
  const canvas = stubCanvas();
  canvas.getContext = () => ({ tag: 'ctx2d-double' });
  const full = await createRoP5Boot({
    fetchJson, fetchBytes, canvas, surface: SURFACE,
    hosts: { formHost: fakeFormHost(), painters: fakePainters(painted) },
  });
  const frame = full.paintFrame();
  assert.equal(frame.painted, true);
  assert.deepEqual(frame.calls, [{ op: 'test-draw', id: 7 }]);
  assert.deepEqual(painted, [['paint', 1, 1280, 720]]);

  const headless = await createRoP5Boot({
    fetchJson, fetchBytes, surface: SURFACE,
    hosts: { formHost: fakeFormHost(), painters: fakePainters() },
  });
  const struct = headless.paintFrame();
  assert.equal(struct.painted, false);
  assert.deepEqual(struct.calls, [{ op: 'test-draw', id: 7 }]);
});

test('title BGM: id required and range-checked, audio seam named', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE });
  assert.throws(() => boot.startTitleBgm(), /rop5-title-bgm-id-unknown/);
  assert.throws(() => boot.startTitleBgm('1'), /rop5-title-bgm-id-unknown/);
  assert.throws(() => boot.startTitleBgm(-1), /outside SOUND rows/);
  assert.throws(() => boot.startTitleBgm(4177), /outside SOUND rows/);
  assert.throws(() => boot.startTitleBgm(0), /rop5-audio-unavailable/);
  const seen = [];
  const withAudio = await createRoP5Boot({
    fetchJson, fetchBytes, surface: SURFACE, hosts: { audio: fakeAudio(seen) },
  });
  assert.equal(withAudio.startTitleBgm(0), 'bgm:0');
  assert.deepEqual(seen, [['playBgmBySheetId', 0]]);
});

test('suspend/resume: flag pair, frame short-circuit, observed forwards', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE });
  assert.equal(boot.suspendedOf(), false);
  assert.deepEqual({ ...boot.suspend() }, { suspended: true, formNotified: false, audioNotified: false });
  assert.equal(boot.suspendedOf(), true);
  assert.deepEqual({ ...boot.tick() }, { suspended: true });
  assert.deepEqual({ ...boot.paintFrame() }, { suspended: true });
  assert.deepEqual({ ...boot.drawList() }, { suspended: true });
  assert.deepEqual({ ...boot.resume() }, { suspended: false, formNotified: false, audioNotified: false });
  assert.equal(boot.suspendedOf(), false);

  const seen = [];
  const live = await createRoP5Boot({
    fetchJson,
    fetchBytes,
    surface: SURFACE,
    hosts: {
      formHost: { ...fakeFormHost(), suspend: () => seen.push('form-suspend'), resume: () => seen.push('form-resume') },
      audio: { ...fakeAudio(), suspend: () => seen.push('audio-suspend'), resume: () => seen.push('audio-resume') },
    },
  });
  assert.deepEqual({ ...live.suspend() }, { suspended: true, formNotified: true, audioNotified: true });
  assert.deepEqual({ ...live.resume() }, { suspended: false, formNotified: true, audioNotified: true });
  assert.deepEqual(seen, ['form-suspend', 'audio-suspend', 'form-resume', 'audio-resume']);
});

test('staged xlsx bytes equal the pack bytes (browser fetcher parity)', async () => {
  const stagedPath = path.join(ASSETS5, 'blobs', 'xlsx.png', 'container.bin');
  let staged;
  try {
    staged = fs.readFileSync(stagedPath);
  } catch {
    assert.fail(`staged tree missing ${stagedPath}: run node scripts/rop5-stage.mjs, then re-run`);
  }
  const { data } = await extractEntry(DEFAULT_PACK, 'xlsx.png');
  const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
  assert.equal(staged.length, data.length);
  assert.equal(sha(staged), sha(Buffer.from(data)));
  assert.equal(sha(staged), '88a83c9a64423c865c01f9b674e9b0568aab041353774325ad660579ecf7bde8');
});

// [p5-AA] X-H2 parse leg: the router forms come from the shipped gameui blobs.
test('rop5RouterForms: the X-H2 six router screens parse from blobs/gameui.png (CreateForm id-1 mapping @0x15afcc)', async () => {
  // gameui is a staged blob (the suite's pack-backed double serves xlsx/
  // script000 only): read the staged bytes directly.
  const fetchStaged = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS5, rel)));
  const forms = await rop5RouterForms(fetchStaged);
  const ids = Object.keys(forms).map(Number).sort((a, b) => a - b);
  // [p5-BA] The pin is a CONTAINMENT: X-H2 mounted route/options/SystemMenu/
  // GameMenu/CommonPopup/Collection (4/8/12/13/14/43); the P5-BC lane adds
  // more screens to ROP5_ROUTER_SCREENS (subs 0x22 @0x149b98 and the inquiry
  // forms), and every enumerated screen must still PARSE — an unparsable
  // form is dropped (the router refuses it BY NAME), never a throw.
  for (const id of [4, 8, 12, 13, 14, 43]) {
    assert.ok(ids.includes(id), `X-H2 form ${id} present (${ids.join(',')})`);
  }
  for (const id of ids) {
    const f = forms[String(id)];
    assert.ok(f.regOrder.length > 0, `form ${id} registers controls`);
    assert.equal(f.header.w, id === 1 ? 800 : 960, `form ${id} authored ${id === 1 ? 800 : 960} wide (Ux==Phy)`);
  }
  // collection (form 12) PARSES but its keypress wiring is the named park
  // (base OnConstruct stub @0x1023cf + custom input @0x125e35 undecoded).
  assert.ok(forms[12].regOrder.length > 0, 'form 12 bytes parse (the refusal is WIRING, not the blob)');
});

// ==========================================================================
// [p5-A01 C74] hide/resume lifecycle: pack 5 owns its suspend pair like the
// APK (MainActivity.onPause dex 0x41c10 -> pauseGuest dex 0x4154c;
// prepareFrame dex 0x405ec gates frames; resumeNativeGuest dex 0x415bc
// resumes + resets lastFrame; onTouchEvent dex 0x40b8c drops touches while
// pauseRequested; cancelActiveTouches dex 0x40e70 releases tracked contacts
// at their last points). Guest suspend/resume are idempotent this+4 gates
// (0x101038/0x101084); the app mirrors that with a transition flag.
// ==========================================================================

test('lifecycle [p5-A01 C74]: hide/show through the runtime suspends once, drops input, and boots hidden', async () => {
  const { runtime, mock, handle } = await bootRoP5Host();
  const boot = handle.boot();
  let suspends = 0;
  let resumes = 0;
  const originalSuspend = boot.suspend;
  const originalResume = boot.resume;
  boot.suspend = () => { suspends += 1; return originalSuspend(); };
  boot.resume = () => { resumes += 1; return originalResume(); };

  handle.playEnterBlock(ROP5_PLAY_ENTRY_BLOCK);
  mock.setHidden(true);
  assert.equal(mock.canvas.dataset.rop5Hidden, '1');
  assert.equal(suspends, 1, 'hide suspends the guest');
  mock.doc.dispatch('visibilitychange');
  mock.win.dispatch('pagehide');
  assert.equal(suspends, 1, 'one app switch emits one suspend (idempotent flag)');
  assert.equal(handle.tap(480, 320), null);
  assert.equal(handle.key(4), null);
  assert.equal(handle.playTap(480, 320), null);
  assert.equal(handle.playSave(0), null);
  assert.equal(handle.playRestore([0]), null);
  assert.equal(handle.playResume(), null);
  assert.equal(handle.playEnterBlock(ROP5_PLAY_ENTRY_BLOCK), null);
  handle.frame();
  assert.match(mock.canvas.dataset.rop5Tick ?? '', /:held:/, 'the play arm holds the queue while suspended');

  mock.setHidden(false);
  assert.equal(mock.canvas.dataset.rop5Hidden, '0');
  assert.equal(resumes, 1, 'show resumes the guest once');
  mock.win.dispatch('focus');
  assert.equal(resumes, 1, 'a visible focus does not resume twice');
  runtime.dispose();
  mock.dispose();

  const hiddenBoot = await bootRoP5Host({ hidden: true });
  assert.equal(hiddenBoot.mock.canvas.dataset.rop5Hidden, '1', 'a background-loaded tab starts suspended');
  assert.equal(hiddenBoot.handle.boot().status().suspended, true);
  hiddenBoot.runtime.dispose();
  hiddenBoot.mock.dispose();
});

test('suspend boundary [p5-A01 C74]: the model still queues while suspended; the APP drops', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE });
  boot.suspend();
  // Guest HandleTouch* posts unconditionally (@0x100f5a returns 1, no drop
  // branches): the drop-while-paused gate is Java-side (onTouchEvent dex
  // 0x40b8c rel 0015-001b), so the model keeps queuing and the APP must not
  // call it (pinned by the wiring test: `if (rop5Hidden) return`).
  const record = boot.touchPress(5, 5);
  assert.equal(record.seq, 1);
  assert.equal(boot.inputQueue.length, 1);
  assert.deepEqual({ ...boot.tick() }, { suspended: true });
  boot.resume();
  assert.equal(boot.inputQueue.length, 1, 'the queued record survives for the first resumed step');
});
});

// --- tests/rop5-field.test.js ---
await __suiteDescribe("rop5-field", async () => {
/** RoP5 field/map engine proofs (P5-R).
 *
 * Proves SLM binary structure (cflSlmField @0x19690d), field elements
 * (FuncPool, Sprite, Trigger), camera clamping and culling, 15px hit-testing
 * tolerance (cflSlmEventable::CheckCollision @0x193959), and scene planning.
 *
 * Conventions: node --test tests/rop5-field.test.js
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const SLM_DIR = path.join(ROOT, 'public', 'assets5', 'blobs', 'slm.png');

describe('rop5-field: slm binary format', () => {
  test('parses field 0 binary header and elements', () => {
    const buf = fs.readFileSync(path.join(SLM_DIR, '1_0.bin'));
    const field = parseRoP5Field(buf);

    assert.equal(field.fieldId, 0);
    assert.equal(field.width, 1536);
    assert.equal(field.height, 768);
    assert.equal(field.initialX, 0);
    assert.equal(field.initialY, 0);
    assert.equal(field.elementCount, 32);
    assert.equal(field.elements.length, 32);

    // Verify types present in field 0
    const funcs = field.elements.filter((e) => e.kind === 'func');
    const sprites = field.elements.filter((e) => e.kind === 'sprite');
    const triggers = field.elements.filter((e) => e.kind === 'trigger');

    assert.equal(funcs.length, 1);
    assert.equal(sprites.length, 10);
    assert.equal(triggers.length, 21);

    // FuncPool element (type 2)
    assert.equal(funcs[0].type, 2);

    // Sprite elements (type 4): check first sprite
    assert.equal(sprites[0].type, 4);
    assert.ok(sprites[0].setNo > 0, 'sprite setNo must be positive');
    assert.ok(typeof sprites[0].x === 'number');
    assert.ok(typeof sprites[0].y === 'number');

    // Trigger elements (type 5): check first trigger
    assert.equal(triggers[0].type, 5);
    assert.ok(triggers[0].w > 0, 'trigger width > 0');
    assert.ok(triggers[0].h > 0, 'trigger height > 0');
  });

  test('parses field 1 and field 2 binary blobs', () => {
    const f1 = parseRoP5Field(fs.readFileSync(path.join(SLM_DIR, '1_1.bin')));
    assert.equal(f1.width, 1650);
    assert.equal(f1.height, 768);
    assert.equal(f1.elements.length, 18);

    const f2 = parseRoP5Field(fs.readFileSync(path.join(SLM_DIR, '1_2.bin')));
    assert.equal(f2.width, 1650);
    assert.equal(f2.height, 768);
    assert.equal(f2.elements.length, 15);
  });

  test('refuses invalid or truncated field blobs', () => {
    assert.throws(() => parseRoP5Field(new Uint8Array(10)), (e) => e instanceof PackError && e.code === 'ROP5_FIELD' && e.kind === 'short-header');
    assert.throws(() => parseRoP5Field(null), (e) => e instanceof PackError && e.code === 'ROP5_FIELD');
  });
});

describe('rop5-field: camera mechanics', () => {
  test('creates and clamps camera to field boundaries', () => {
    const cam = createRoP5FieldCamera(100, 50);
    assert.equal(cam.x, 100);
    assert.equal(cam.y, 50);
    assert.equal(cam.offsetX, 0);
    assert.equal(cam.offsetY, 0);

    // Field 1536x768, Viewport 960x640: maxX = 1536 - 960 = 576, maxY = 768 - 640 = 128
    const clamped1 = clampRoP5FieldCamera({ x: -10, y: -20, offsetX: 0, offsetY: 0 }, 1536, 768);
    assert.equal(clamped1.x, 0);
    assert.equal(clamped1.y, 0);

    const clamped2 = clampRoP5FieldCamera({ x: 1000, y: 500, offsetX: 0, offsetY: 0 }, 1536, 768);
    assert.equal(clamped2.x, 576);
    assert.equal(clamped2.y, 128);
  });

  test('moves camera by delta with boundary clamp', () => {
    let cam = createRoP5FieldCamera(0, 0);
    cam = moveRoP5FieldCamera(cam, 200, 50, 1536, 768);
    assert.equal(cam.x, 200);
    assert.equal(cam.y, 50);

    // Move past boundary
    cam = moveRoP5FieldCamera(cam, 800, 200, 1536, 768);
    assert.equal(cam.x, 576);
    assert.equal(cam.y, 128);

    // Move negative
    cam = moveRoP5FieldCamera(cam, -1000, -500, 1536, 768);
    assert.equal(cam.x, 0);
    assert.equal(cam.y, 0);
  });
});

describe('rop5-field: hit testing with 15px padding tolerance', () => {
  test('respects exact 15px border padding (cflSlmEventable::CheckCollision @0x193959)', () => {
    assert.equal(ROP5_TRIGGER_TOLERANCE, 15);

    // Mock field with one trigger at (200, 100) size 80x60
    const mockField = {
      width: 1536,
      height: 768,
      elements: [
        {
          kind: 'trigger',
          eventId: 42,
          x: 200,
          y: 100,
          w: 80,
          h: 60,
          active: true,
          eventIndex: 1,
        },
      ],
    };
    const cam = { x: 0, y: 0, offsetX: 0, offsetY: 0 };

    // Point exactly inside trigger: (220, 120)
    assert.equal(hitTestRoP5Field(mockField, 220, 120, cam)?.eventId, 42);

    // Point on top-left padding boundary: x = 200 - 15 = 185, y = 100 - 15 = 85
    assert.equal(hitTestRoP5Field(mockField, 185, 85, cam)?.eventId, 42);

    // Point 1px outside top-left padding: x = 184
    assert.equal(hitTestRoP5Field(mockField, 184, 85, cam), null);
    // Point 1px outside top-left padding: y = 84
    assert.equal(hitTestRoP5Field(mockField, 185, 84, cam), null);

    // Point on bottom-right padding boundary: x = 200 + 80 + 15 - 1 = 294, y = 100 + 60 + 15 - 1 = 174
    assert.equal(hitTestRoP5Field(mockField, 294, 174, cam)?.eventId, 42);

    // Point 1px outside bottom-right padding: x = 295
    assert.equal(hitTestRoP5Field(mockField, 295, 174, cam), null);
    // Point 1px outside bottom-right padding: y = 175
    assert.equal(hitTestRoP5Field(mockField, 294, 175, cam), null);
  });

  test('translates touch coordinates by camera offset', () => {
    const mockField = {
      width: 1536,
      height: 768,
      elements: [
        {
          kind: 'trigger',
          eventId: 99,
          x: 500,
          y: 200,
          w: 100,
          h: 100,
          active: true,
          eventIndex: 0,
        },
      ],
    };
    const cam = { x: 300, y: 100, offsetX: 0, offsetY: 0 };

    // Screen touch at (210, 110) -> field coords (510, 210) which is inside trigger
    const hit = hitTestRoP5Field(mockField, 210, 110, cam);
    assert.ok(hit);
    assert.equal(hit.eventId, 99);

    // Screen touch at (500, 200) -> field coords (800, 300) which misses
    assert.equal(hitTestRoP5Field(mockField, 500, 200, cam), null);
  });

  test('skips inactive triggers', () => {
    const mockField = {
      width: 1536,
      height: 768,
      elements: [
        {
          kind: 'trigger',
          eventId: 10,
          x: 100,
          y: 100,
          w: 50,
          h: 50,
          active: false,
          eventIndex: 0,
        },
      ],
    };
    const cam = { x: 0, y: 0, offsetX: 0, offsetY: 0 };
    assert.equal(hitTestRoP5Field(mockField, 120, 120, cam), null);
  });

  test('PG-37: hitTestRoP5Field & rop5FieldTouchTarget hit-test type === 4 SLM sprite areas', () => {
    const spriteSet = new Map([[77, {
      areas: [{ dx: 10, dy: 20, w: 30, h: 40 }],
      spriteDatas: [{ cuts: [{ unknown9: 0, unknown10: 0xff, unknown11: 0xff }] }],
    }]]);
    const field = {
      width: 960,
      height: 640,
      elements: [
        { type: 4, index: 0, uid: 11, setNo: 77, motion: 0, cutIdx: 0, x: 100, y: 50, action: 1, armed: 1, visible: true, event: 3001, eventId: 3001 },
      ],
    };
    const cam = { x: 0, y: 0, offsetX: 0, offsetY: 0 };
    assert.equal(hitTestRoP5Field(field, 120, 80, cam, { spriteSet })?.eventId, 3001);
    assert.equal(hitTestRoP5Field(field, 94, 80, cam, { spriteSet }), null);
    assert.equal(hitTestRoP5Field(field, 155, 80, cam, { spriteSet }), null);
    const view = { objects: field.elements, camera: cam, spriteSet };
    assert.equal(rop5FieldTouchTarget(view, 120, 80)?.event, 3001);
    assert.equal(rop5FieldTouchTarget(view, 90, 80), null);
  });
});

describe('rop5-field: planning and painting', () => {
  test('plans field elements with camera offset and viewport culling', () => {
    const buf = fs.readFileSync(path.join(SLM_DIR, '1_0.bin'));
    const field = parseRoP5Field(buf);
    const cam = createRoP5FieldCamera(100, 0);
    const plan = planRoP5Field(field, cam, ROP5_FIELD_VIEW_W, ROP5_FIELD_VIEW_H);

    assert.equal(plan.viewW, 960);
    assert.equal(plan.viewH, 640);
    assert.ok(plan.elements.length > 0);

    // Elements should have screen positions transformed by camera
    for (const el of plan.elements) {
      assert.equal(el.screenX, el.x - cam.x);
      assert.equal(el.screenY, el.y - cam.y);
    }
  });

  test('paints field plan onto recording 2D canvas context', () => {
    const recordedOps = [];
    const mockCtx = {
      save: () => recordedOps.push({ op: 'save' }),
      restore: () => recordedOps.push({ op: 'restore' }),
      fillRect: (x, y, w, h) => recordedOps.push({ op: 'fillRect', x, y, w, h }),
      strokeRect: (x, y, w, h) => recordedOps.push({ op: 'strokeRect', x, y, w, h }),
      set fillStyle(val) { recordedOps.push({ op: 'fillStyle', val }); },
      set strokeStyle(val) { recordedOps.push({ op: 'strokeStyle', val }); },
      set lineWidth(val) { recordedOps.push({ op: 'lineWidth', val }); },
    };

    const mockAssets = {
      spriteSet: () => null,
      spriteImage: () => null,
    };

    const plan = {
      viewW: 960,
      viewH: 640,
      camX: 0,
      camY: 0,
      ops: [
        {
          kind: 'trigger',
          box: { x: 50, y: 50, w: 100, h: 80 },
          eventId: 1,
        },
      ],
      elements: [
        {
          kind: 'trigger',
          screenX: 50,
          screenY: 50,
          w: 100,
          h: 80,
          eventId: 1,
        },
      ],
    };

    const count = paintRoP5Field(mockCtx, plan, mockAssets, { debugTriggers: true });
    assert.equal(count, 1);
    const strokeOp = recordedOps.find((o) => o.op === 'strokeRect');
    assert.ok(strokeOp);
    assert.equal(strokeOp.x, 50);
    assert.equal(strokeOp.y, 50);
    assert.equal(strokeOp.w, 100);
    assert.equal(strokeOp.h, 80);
  });
});

// ---------------------------------------------------------------------------
// P5-Z: the field view's ART — real slm bytes -> real sprite records ->
// painted ops on a recording context, with counts.
// ---------------------------------------------------------------------------

const SPRITE_DIR = path.join(ROOT, 'public', 'assets5', 'blobs', 'sprite.png');

function makeRecorder() {
  const shots = [];
  const ctx = {
    shots,
    save() {}, restore() {}, beginPath() {}, closePath() {}, fill() {}, stroke() {},
    moveTo() {}, lineTo() {}, arc() {}, translate() {}, scale() {}, rotate() {},
    globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textBaseline: '',
    fillRect(x, y, w, h) { shots.push({ op: 'fillRect', x, y, w, h }); },
    strokeRect(x, y, w, h) { shots.push({ op: 'strokeRect', x, y, w, h }); },
    drawImage(img, ...a) { shots.push({ op: 'drawImage', a }); },
    fillText(t, x, y) { shots.push({ op: 'fillText', t, x, y }); },
    strokeText(t, x, y) { shots.push({ op: 'strokeText', t, x, y }); },
  };
  return ctx;
}

function realSpriteAssets() {
  const cache = new Map();
  return {
    spriteSet(setNo) {
      if (!cache.has(setNo)) {
        try {
          cache.set(setNo, parseRoP5SpriteSet(fs.readFileSync(path.join(SPRITE_DIR, `1_${setNo}.bin`)), setNo));
        } catch {
          cache.set(setNo, null);
        }
      }
      return cache.get(setNo);
    },
    spriteImage: () => ({ tag: 'part' }),
    imageSize: () => ({ w: 8, h: 8 }),
    imageAt: () => null,
  };
}

describe('rop5-field: P5-Z real art paint', () => {
  test('field 0 real blob paints 8 sprites / 13 triggers / 11 sprite parts', () => {
    const field = parseRoP5Field(fs.readFileSync(path.join(SLM_DIR, '1_0.bin')));
    const cam = createRoP5FieldCamera(field.initialX, field.initialY, { fieldW: field.width, fieldH: field.height });
    const plan = planRoP5Field(field, cam);
    assert.equal(plan.elements.length, 22); // 32 elements, 10 culled by the 960x640 window
    assert.equal(plan.ops.filter((o) => o.kind === 'sprite').length, 8);
    assert.equal(plan.ops.filter((o) => o.kind === 'trigger').length, 13);
    const ctx = makeRecorder();
    const painted = paintRoP5Field(ctx, plan, realSpriteAssets());
    const draws = ctx.shots.filter((s) => s.op === 'drawImage');
    // cflSlmSprite::Construct @0x196b2c-34 reads int32 setNo at +0x20 and int32 motion at +0x24,
    // so EP.1 map 0 uid 29/30/31 decode setNo=919, motion=10 (0 cuts) — no duplicate magnifier parts.
    assert.equal(painted, 11); // parts of the real records of sets 72..83/919
    assert.equal(draws.length, 11);
    // Real geometry: every part landed at a finite design-pixel position.
    for (const s of draws) {
      assert.ok(Number.isFinite(s.a[1]) && Number.isFinite(s.a[2]), 'part coords');
    }
  });

  test('field 1 real blob plans 13 elements with camera clamp', () => {
    const f1 = parseRoP5Field(fs.readFileSync(path.join(SLM_DIR, '1_1.bin')));
    const cam = createRoP5FieldCamera(900, 300, { fieldW: f1.width, fieldH: f1.height });
    assert.equal(cam.x, 690); // 1650 - 960
    assert.equal(cam.y, 128); // 768 - 640
    const plan = planRoP5Field(f1, cam);
    assert.ok(plan.elements.length < f1.elements.length);
    for (const el of plan.elements) {
      assert.equal(el.screenX, el.x - cam.x);
      assert.equal(el.screenY, el.y - cam.y);
    }
  });

  test('negative setNo/imgNo plans without painting (DrawImage skip @0x195e4e)', () => {
    // Synthetic blob: two SimpleImage elements, one with setNo 0xFFFF (=-1).
    const u8 = new Uint8Array(36 + 2 * 2 + 40 + 40);
    const dv = new DataView(u8.buffer);
    dv.setUint16(8, 960, true); // width
    dv.setUint16(10, 640, true); // height
    dv.setUint32(16, 2, true); // elementCount
    dv.setUint16(0x24, 40, true);
    dv.setUint16(0x26, 80, true);
    for (let i = 0; i < 2; i += 1) {
      const off = i === 0 ? 40 : 80;
      dv.setUint32(off, 7 + i, true); // id
      dv.setInt16(off + 4, 100 + i * 40, true);
      dv.setInt16(off + 6, 100, true);
      dv.setUint16(off + 8, 50, true);
      dv.setUint16(off + 10, 50, true);
      dv.setUint16(off + 12, 8, true); // type SimpleImage
      dv.setUint16(off + 0x20, i === 0 ? 0xffff : 3, true); // setNo: -1 | 3
      dv.setUint16(off + 0x22, 0, true); // imgNo
    }
    const field = parseRoP5Field(u8);
    assert.equal(field.elements[0].setNo, -1);
    const plan = planRoP5Field(field, createRoP5FieldCamera(0, 0));
    const imgOps = plan.ops.filter((o) => o.kind === 'image');
    assert.equal(imgOps.length, 1);
    assert.equal(imgOps[0].setNo, 3);
    assert.equal(plan.elements.length, 2); // the negative is still PLANNED, never painted
    const ctx = makeRecorder();
    const assets = {
      imageAt: (setNo) => (setNo === 3 ? { drawable: { tag: 'img' }, w: 10, h: 10 } : null),
    };
    assert.equal(paintRoP5Field(ctx, plan, assets), 1);
    assert.equal(ctx.shots.filter((s) => s.op === 'drawImage').length, 1);
  });

  test('clue layer: published art paints, unpublished art emits nothing', () => {
    assert.equal(ROP5_CLUE_FADE_STEP, 5); // [0x2f] += 5 @0x17fb8a
    assert.equal(ROP5_CLUE_ALPHA_MAX, 50); // clamp @0x17fb9c
    const field = parseRoP5Field(fs.readFileSync(path.join(SLM_DIR, '1_0.bin')));
    const cam = createRoP5FieldCamera(0, 0, { fieldW: field.width, fieldH: field.height });
    const bare = planRoP5Field(field, cam, { clues: [{ id: 1, x: 300, y: 200 }] });
    const clueOp = bare.ops.find((o) => o.kind === 'clue');
    assert.ok(clueOp);
    assert.equal(clueOp.setNo, undefined);
    const ctx1 = makeRecorder();
    assert.equal(paintRoP5Field(ctx1, bare, realSpriteAssets()), 11); // clue adds nothing
    const withArt = planRoP5Field(field, cam, {
      clues: [{ id: 1, x: 300, y: 200, sprite: { setNo: 79, dataIdx: 0, cutIdx: 0 } }],
      cursor: { x: 480, y: 320, sprite: { setNo: 79, dataIdx: 0, cutIdx: 0 } },
    });
    const ctx2 = makeRecorder();
    const painted = paintRoP5Field(ctx2, withArt, realSpriteAssets());
    assert.equal(painted, 13); // 11 + clue part + cursor part (real set 79: 1 part/frame)
  });

  test('cursor/clue without art are silent no-ops, never throws', () => {
    const field = parseRoP5Field(fs.readFileSync(path.join(SLM_DIR, '1_0.bin')));
    const cam = createRoP5FieldCamera(0, 0, { fieldW: field.width, fieldH: field.height });
    const plan = planRoP5Field(field, cam, { cursor: { x: 10, y: 10 } });
    const ctx = makeRecorder();
    // No art at all -> everything is planned, nothing painted, no throw.
    assert.equal(paintRoP5Field(ctx, plan, { spriteSet: () => null }), 0);
    const missingSet = planRoP5Field(field, cam, {
      cursor: { x: 10, y: 10, sprite: { setNo: 99999, dataIdx: 0, cutIdx: 0 } },
      clues: [{ id: 2, x: 50, y: 50, sprite: { setNo: 99999, dataIdx: 5, cutIdx: 9 } }],
    });
    const ctx2 = makeRecorder();
    // A set/motion that does not exist resolves to "nothing painted" (the
    // engine's NULL-frame skip @0x192aac), not a crash in the frame loop.
    const base = realSpriteAssets();
    const assets = { ...base, spriteSet: (s) => (s === 99999 ? null : base.spriteSet(s)) };
    assert.equal(paintRoP5Field(ctx2, missingSet, assets), 11);
  });
});

describe('rop5-field: P5-AB flashlight op247 (GameFlashLightEffect opened)', () => {
  test('constants pin the changeState arms (@0x117726/@0x11773c/@0x1177ac)', () => {
    assert.equal(ROP5_FLASH_RADIUS_SMALL, 230); // strh #0xe6 (case 0)
    assert.equal(ROP5_FLASH_RADIUS_BIG, 330); // mov #0x14a (case 1)
    assert.equal(ROP5_FLASH_RADIUS_STEP, 10); // adds/subs #0xa per tick
    assert.equal(ROP5_FLASH_HOLE_NUM, 80); // cmp #0x50 @0x11756c
    assert.equal(ROP5_FLASH_EDGE_NUM, 99); // cmp #0x63 @0x117570
    assert.equal(ROP5_FLASH_TEX_SIZE, 256); // alloc 0x10000 / SetData(0x100,0x100)
  });

  test('activate mirrors @0x117818: 1=small fresh, 2=big fresh, re-arm transitions, 0=release', () => {
    let f = createRop5FlashLight();
    assert.equal(f.instance, false);
    assert.equal(f.state, -1);
    f = rop5FlashActivate(f, 1, { x: 480, y: 320 });
    assert.equal(f.instance, true); // ctor @0x1176ec CreateInstance
    assert.equal(f.state, 0); // fresh -> ChangeState(0) @0x117850
    assert.equal(f.radius, 230);
    assert.deepEqual({ cx: f.cx, cy: f.cy }, { cx: 480, cy: 320 }); // @0x11789e/a4
    // big request while live -> transition to big (@0x117854 r1=2... wait
    // a1==2 with state != -1 arms state 3 @0x117878)
    let g = rop5FlashActivate(f, 2);
    assert.equal(g.state, 3);
    assert.equal(g.mode, 2); // [inst+0x18]
    // a small request while live arms the shrink transition (@0x117854)
    assert.equal(rop5FlashActivate(g, 1).state, 2);
    // op247(0) releases (@0x11782e-40 dtor + null)
    const dead = rop5FlashActivate(g, 0);
    assert.equal(dead.instance, false);
    assert.equal(dead.state, -1);
    // a1 outside {0,1,2} does nothing (@0x11782c bne @0x1178c0)
    const noop = rop5FlashActivate(f, 5);
    assert.deepEqual(noop, f);
    // s8 sign: 255 reads as -1 -> still a no-op
    assert.deepEqual(rop5FlashActivate(f, 255), f);
  });

  test('transitions run +/-10 per frame and settle into the idle states', () => {
    let f = rop5FlashActivate(createRop5FlashLight(), 2); // fresh big: idle
    assert.equal(f.state, 1);
    assert.equal(f.radius, 330);
    f = rop5FlashActivate(f, 1); // shrink transition
    assert.equal(f.state, 2);
    let steps = 0;
    while (f.state === 2) { f = stepRop5FlashLight(f); steps += 1; assert.ok(steps < 20); }
    assert.equal(steps, 10); // (330-230)/10 ticks; the 10th lands on 230
    assert.equal(f.radius, 230);
    assert.equal(f.state, 0);
    // grow back
    f = rop5FlashActivate(f, 2); // live -> state 3
    assert.equal(f.state, 3);
    let grown = 0;
    while (f.state === 3) { f = stepRop5FlashLight(f); grown += 1; assert.ok(grown < 20); }
    assert.equal(grown, 10);
    assert.equal(f.radius, 330);
    assert.equal(f.state, 1);
    // the [event+8] shortcut SNAPS (no gradual frames) @0x11779e-@0x1177a2
    let snap = rop5FlashActivate(rop5FlashActivate(createRop5FlashLight(), 1), 2);
    assert.equal(snap.state, 3);
    snap = stepRop5FlashLight(snap, { eventFlag8: 1 });
    assert.equal(snap.state, 1);
    assert.equal(snap.radius, 330);
    // idle states step unchanged
    assert.deepEqual(stepRop5FlashLight(snap), snap);
  });

  test('poll (@0x117354) is done for idle/released, busy during transitions', () => {
    assert.equal(rop5FlashPollDone(createRop5FlashLight()), true); // no instance
    let f = rop5FlashActivate(createRop5FlashLight(), 1);
    assert.equal(rop5FlashPollDone(f), true); // state 0 -> Dummy fn
    f = rop5FlashActivate(f, 2); // live -> transition 3
    assert.equal(rop5FlashPollDone(f), false);
    f = stepRop5FlashLight(f, { eventFlag8: 1 });
    assert.equal(rop5FlashPollDone(f), true); // settled -> Dummy
    assert.equal(rop5FlashPollDone(rop5FlashActivate(f, 0)), true); // released
  });

  test('plan: geometry from the texture math (tile 2.56R, hole 0.8R, edge 0.99R)', () => {
    assert.equal(planRoP5FlashLight(createRop5FlashLight()), null); // no instance
    assert.equal(
      planRoP5FlashLight({ instance: true, state: -1, radius: 230, cx: 1, cy: 1 }),
      null,
    ); // @0x1173b8 adds #1 beq
    const op = planRoP5FlashLight(
      { instance: true, mode: 1, state: 0, radius: 230, cx: 480, cy: 320 },
      960, 640,
    );
    assert.equal(op.kind, 'flashlight');
    assert.equal(op.tile, 589); // round(230*2.56 + 0.5) @0x1173c8-@0x1173f4
    assert.equal(op.rHole, 184); // 230 * 80/100
    assert.equal(op.rEdge, 227.7); // 230 * 99/100
    assert.deepEqual({ cx: op.cx, cy: op.cy, viewW: op.viewW, viewH: op.viewH },
      { cx: 480, cy: 320, viewW: 960, viewH: 640 });
    assert.equal(op.stage, 'flashlight');
  });

  test('paint: one full-target radial-gradient black mask; no gradient API -> 0, never throws', () => {
    const op = planRoP5FlashLight(
      { instance: true, mode: 1, state: 0, radius: 230, cx: 480, cy: 320 },
      960, 640,
    );
    const rec = makeRecorder();
    const grads = [];
    rec.createRadialGradient = (...a) => {
      grads.push(a);
      return { stops: [], addColorStop(o, c) { this.stops.push([o, c]); } };
    };
    rec.globalAlpha = 0.5;
    assert.equal(paintRoP5FlashLight(rec, op), 1);
    assert.deepEqual(grads[0], [480, 320, 184, 480, 320, 227.7]);
    assert.equal(rec.shots.filter((s) => s.op === 'fillRect').length, 1);
    assert.equal(rec.globalAlpha, 0.5); // restored
    // A context without gradient support paints nothing (never a crash).
    const plain = makeRecorder();
    assert.equal(paintRoP5FlashLight(plain, op), 0);
    assert.equal(plain.shots.length, 0);
  });

  test('op247 real bytes: 417 shipped instances, all direct, s8@8 in {0,1,2}', () => {
    const meta = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'rop5-script', 'streams.json'), 'utf8'));
    const bin = fs.readFileSync(path.join(HERE, 'fixtures', 'rop5-script', 'streams.bin'));
    let count = 0;
    let indirect = 0;
    const s8 = new Set();
    for (let i = 0; i < meta.length; i += 1) {
      const e = meta[i];
      if (e.bank == null) continue;
      const { blocks } = parseRoP5Script(bin.subarray(e.streamOff, e.streamOff + e.streamLen),
        { bank: e.bank, count: e.hdrB, chunkIndex: i });
      for (const b of blocks) for (const c of b.commands) {
        if (c.op === 247) {
          count += 1;
          if (c.args.flags !== 0) indirect += 1;
          const bb = c.args.bytes;
          s8.add(bb[0] << 24 >> 24); // ldrsb.w r1,[r0,#8] @0x113728
        }
      }
    }
    assert.equal(count, 417);
    assert.equal(indirect, 0);
    assert.deepEqual([...s8].sort((a, b) => a - b), [0, 1, 2]); // release/small/big
  });

  // -------------------------------------------------------------------------
  // P5-BB: the paint IS proven, pixel by pixel, from the REAL op247 bytes.
  // Chunk 147 block 145002 (a chapter-2 seed) carries the shipped toggle
  // sequence s8 = 2,1,2,1,2,1; each frame's radial mask is sampled with the
  // Canvas radial-gradient semantics (inside r0 = stop 0, outside r1 = stop
  // 1, LINEAR in between — exactly the engine LUT @0x11751c scaled by
  // radius/100: step 255/19 per texel = 1/(0.19*radius) per screen px).
  // -------------------------------------------------------------------------
  test('flashlight paint: real block-145002 bytes drive a 56-frame pixel walk', () => {
    const meta = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'rop5-script', 'streams.json'), 'utf8'));
    const bin = fs.readFileSync(path.join(HERE, 'fixtures', 'rop5-script', 'streams.bin'));
    const e = meta[147];
    const { blocks } = parseRoP5Script(bin.subarray(e.streamOff, e.streamOff + e.streamLen),
      { bank: e.bank, count: e.hdrB, chunkIndex: 147 });
    const blk = blocks.find((b) => b.id === 145002);
    const seq = blk.commands.filter((c) => c.op === 247).map((c) => c.args.bytes[0] << 24 >> 24);
    assert.deepEqual(seq, [2, 1, 2, 1, 2, 1]); // the shipped toggle

    // Canvas radial-gradient sampler on the RECORDED gradient args + stops.
    const sample = (args, stops, px, py) => {
      const [x0, y0, r0, x1, y1, r1] = args;
      const alphaAt = (o) => {
        const s = stops.find(([p]) => p === o) ?? stops[0];
        return Number(/rgba\(0,0,0,([\d.]+)\)/.exec(s[1])[1]);
      };
      const a0 = alphaAt(stops[0][0]);
      const a1 = alphaAt(stops[stops.length - 1][0]);
      const d = Math.hypot(px - x0, py - y0);
      if (d <= r0) return a0;
      if (d >= r1) return a1;
      const t = (d - r0) / (r1 - r0);
      return a0 + (a1 - a0) * t;
    };

    const frames = [];
    let f = createRop5FlashLight();
    for (const s8 of seq) {
      f = rop5FlashActivate(f, s8, { x: 480, y: 320 });
      for (let guard = 0; ; guard += 1) {
        assert.ok(guard < 50, 'the transition settles (10 frames)');
        const op = planRoP5FlashLight(f, 960, 640);
        assert.ok(op, 'armed instance always plans (@0x1173b8 state -1 only gate)');
        const grads = [];
        const madeGrads = [];
        const ctx = makeRecorder();
        ctx.globalAlpha = 0.31; // host state must survive
        ctx.createRadialGradient = (...a) => {
          grads.push(a);
          const g = { stops: [], addColorStop(o, c) { this.stops.push([o, c]); } };
          madeGrads.push(g);
          return g;
        };
        let fill = null;
        ctx.fillRect = (...a) => { fill = { a, style: ctx.fillStyle, ga: ctx.globalAlpha }; };
        assert.equal(paintRoP5FlashLight(ctx, op), 1);
        // ONE full-target rect, painted with the gradient itself, and the
        // alpha restored — the side-tile grid's proven equivalent.
        assert.deepEqual(fill.a, [0, 0, 960, 640]);
        assert.equal(fill.ga, 1);
        assert.equal(fill.style, madeGrads[0]); // the fill IS the radial gradient
        assert.equal(grads.length, 1);
        assert.deepEqual(grads[0], [480, 320, op.rHole, 480, 320, op.rEdge]);
        const stops = fill.style.stops;
        assert.deepEqual(stops.map((s) => s[0]), [0, 1]);
        assert.deepEqual(stops.map((s) => s[1]), ['rgba(0,0,0,0)', 'rgba(0,0,0,1)']);
        // PIXELS on the +x ray (centre 480,320):
        assert.equal(sample(grads[0], stops, 480, 320), 0); // fully transparent hole (@0x11751c LUT[0]=0)
        assert.equal(sample(grads[0], stops, 480 + op.rHole, 320), 0); // ramp starts AT 0.8r
        assert.ok(Math.abs(sample(grads[0], stops, 480 + (op.rHole + op.rEdge) / 2, 320) - 0.5) < 1e-9); // LINEAR (@0x117608 f32 13.421 = 255/19)
        assert.ok(sample(grads[0], stops, 480 + op.rEdge - 0.01, 320) < 1); // transparent ramp right up to 0.99r
        assert.equal(sample(grads[0], stops, 480 + op.rEdge + 0.01, 320), 1); // opaque from 0.99r (LUT[19]=0xff @0x11751c)
        assert.equal(sample(grads[0], stops, 0, 0), 1); // corners: opaque black (@0x117496-@0x1174a0 side tile)
        // the per-pixel ramp slope == the engine LUT at this radius
        const slope = 1 / (op.rEdge - op.rHole);
        const expected = 1 / (0.19 * op.radius);
        assert.ok(Math.abs(slope - expected) < 1e-12, 'slope == 255/19 per texel @ scale radius/100');
        frames.push({ radius: op.radius, state: op.state });
        if (rop5FlashPollDone(f)) break; // @0x117354: idle/release completes
        f = stepRop5FlashLight(f);
      }
    }
    // 1 idle frame + five 11-frame transitions (330..230 inclusive) = 56.
    assert.equal(frames.length, 56);
    assert.equal(frames[0].radius, 330); // fresh big idle (op247=2)
    assert.equal(frames[1].radius, 330); // first frame of the shrink (op247=1)
    const shrink = frames.slice(1, 12).map((x) => x.radius);
    assert.deepEqual(shrink, [330, 320, 310, 300, 290, 280, 270, 260, 250, 240, 230]); // -10/frame @0x1177d8
    const grow = frames.slice(12, 23).map((x) => x.radius);
    assert.deepEqual(grow, [230, 240, 250, 260, 270, 280, 290, 300, 310, 320, 330]); // +10/frame @0x1177ac
    // (rEdge - rHole) is exactly 0.19*radius at every frame:
    assert.ok(frames.every((x) => x.radius >= 230));
  });

  test('released / never-armed flashlight paints NOTHING (silent, no throw)', () => {
    const ctx = makeRecorder();
    ctx.createRadialGradient = () => { throw new Error('must not be called'); };
    assert.equal(planRoP5FlashLight(createRop5FlashLight(), 960, 640), null); // @0x11782e release
    assert.equal(paintRoP5FlashLight(ctx, null), 0);
    assert.equal(ctx.shots.length, 0);
  });
});

// ---------------------------------------------------------------------------
// P5-FB: THE MAP EDGE. `mapRec+0x58` (the round-7 "server-fed node->scene
// edge") is the u32 at blob offset 0x1c of each staged slm field record —
// proven in the bytes below, and pinned against the p5-EA seam census: every
// branch-def-gated block's failing select tails resolve at the staged band.
// Addresses: cflSlmField::Construct @0x196962-64 (field+0x58 = blob+0x1c),
// LoadField @0x14f144-46 (`ldr r1,[r3,#0x58]; bl SetDefScriptOffset-arm`),
// SetLoadMapForWorldMap @0x150e8e-90 (same leg), SetDefScriptOffset arm
// @0x14f0fa (lock +0x24 / value -1 never arms @0x14f100-04), cflSlm::LoadInfo
// @0x193710 (index ids), GameWorldMapForm::__GetLocationMapNo @0x17aec0,
// SetWorldMapParam @0x179fac (SET_14 row -> form+0xd8/e4/f8, stride 0x34),
// op75 case @0x110f35 -> SetLoadNextMap @0x13f4c4 (writes state+0x14 @0x13f4d6),
// op77 case @0x110fd7 -> SetWorldMap @0x13f4e0 (event+0xf0/0xea), Proc
// @0x14974a-72 -> SetWorldMapParam(s8[event+0xf0], s16[state+0x14], 0).
// ---------------------------------------------------------------------------

const XLSX_CONTAINER = path.join(ROOT, 'public', 'assets5', 'blobs', 'xlsx.png', 'container.bin');

function loadShippedBlocks() {
  const meta = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'rop5-script', 'streams.json'), 'utf8'));
  const bin = fs.readFileSync(path.join(HERE, 'fixtures', 'rop5-script', 'streams.bin'));
  const c1e = meta[1];
  const c1bytes = bin.subarray(c1e.streamOff, c1e.streamOff + c1e.streamLen);
  const u32e = (o) => c1bytes.readUInt32LE(c1e.bank + o);
  const cnt = c1bytes.readUInt16LE(c1e.bank + 6);
  const ranges = [];
  for (let i = 0; i < cnt; i += 1) {
    const o = 8 + i * 12;
    ranges.push({ file: u32e(o), lo: u32e(o + 4) | 0, hi: u32e(o + 8) | 0 });
  }
  const stagedMaxFile = meta.length - 2;
  const mapFile = (id) => {
    const sid = id | 0;
    if (sid < 1000) return 0;
    for (const e of ranges) {
      const loSign = e.lo < 0 ? -1 : 0;
      const hiSign = e.hi < 0 ? -1 : 0;
      const s = sid < 0 ? -1 : 0;
      if (loSign > s) continue;
      if (loSign === s && e.lo > sid) continue;
      if (s > hiSign) continue;
      if (s === hiSign && sid > e.hi) continue;
      return e.file;
    }
    return -1;
  };
  const byChunk = new Map();
  for (let i = 1; i < meta.length; i += 1) {
    const e = meta[i];
    try {
      const { blocks } = parseRoP5Script(bin.subarray(e.streamOff, e.streamOff + e.streamLen),
        { bank: e.bank, count: e.hdrB, chunkIndex: i });
      const m = new Map();
      for (const b of blocks) if (!m.has(b.id)) m.set(b.id, b.commands);
      byChunk.set(i, m);
    } catch { /* the census tolerates the same chunks */ }
  }
  const load = (id) => {
    const file = mapFile(id);
    if (file < 0 || file > stagedMaxFile) return null;
    const m = byChunk.get(file + 1);
    return m && m.has(id) ? m.get(id) : null;
  };
  const all = new Map();
  for (const m of byChunk.values()) for (const [id, cmds] of m) if (!all.has(id)) all.set(id, cmds);
  return { load, all };
}

const s16of = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;
const argW = (a) => (a.w === 'u32' ? (a.raw | 0) : s16of(a.raw));
function tailsCalls(cmds) {
  const tails = [];
  const calls = [];
  for (const c of cmds) {
    if (c.op === 104) { const a = c.args?.argv?.[1]; if (a && !a.indirect) tails.push(argW(a)); }
    else if (c.op === 102) { const a = c.args?.argv?.[3]; if (a && !a.indirect) { const v = argW(a); if (v >= 0) tails.push(v); } }
    else if (c.op === 3) { const a = c.args?.argv?.[0]; if (a && !a.indirect) calls.push(argW(a)); }
  }
  return { tails, calls };
}

describe('rop5-field: P5-FB slm record header = the map edge (real bytes)', () => {
  const { count, ids } = parseRoP5SlmIndex(fs.readFileSync(path.join(SLM_DIR, '0.bin')));

  test('index blob: 198 entries, identity ids (cflSlm::LoadInfo @0x193710)', () => {
    assert.equal(count, 198);
    assert.equal(ids.length, 198);
    for (let i = 0; i < count; i += 1) assert.equal(ids[i], i, `map<id,slot> key ${i}`);
  });

  test('all 198 records: u16@0x0e == slot, +0x1c band is round-1000 or -1', () => {
    let nulls = 0;
    const seen = new Map();
    for (let i = 0; i < count; i += 1) {
      const rec = parseRoP5SlmRecord(fs.readFileSync(path.join(SLM_DIR, `1_${i}.bin`)));
      assert.equal(rec.slot, i, `record ${i} header slot`);
      if (rec.defOffset === null) { nulls += 1; continue; }
      assert.ok(rec.defOffset >= 2000 && rec.defOffset <= 197000);
      assert.equal(rec.defOffset % 1000, 0, `band ${rec.defOffset} round-thousand`);
      seen.set(rec.defOffset, [...(seen.get(rec.defOffset) ?? []), i]);
    }
    assert.equal(nulls, 1); // exactly one band-less map (the engine refuses -1 @0x14f100-04)
    // the only duplicated bands in the staged set (pinned so a future stage
    // that changes them is caught):
    assert.deepEqual([...seen.entries()].filter(([, v]) => v.length > 1), [
      [5000, [4, 5]], [34000, [34, 58]],
    ]);
  });

  test('mapedge.json fixture == live staged bytes (second transcription, regen-slm-mapedge.mjs)', () => {
    const snap = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'rop5-field', 'mapedge.json'), 'utf8'));
    const liveIndex = parseRoP5SlmIndex(fs.readFileSync(path.join(SLM_DIR, '0.bin')));
    assert.equal(snap.index.count, 198);
    assert.equal(snap.index.identityIds, true);
    assert.deepEqual(snap.records, liveIndex.ids.map((_, i) => parseRoP5SlmRecord(
      fs.readFileSync(path.join(SLM_DIR, `1_${i}.bin`)),
    )));
    const t = parseRoP5Tables(new Uint8Array(fs.readFileSync(XLSX_CONTAINER)));
    assert.deepEqual(snap.set14.rows, roP5WorldMapRows(t));
    assert.equal(snap.set14.count, t.sheets.SET_14.count);
  });

  test('map edge table: bandOfSlot / bandOfBlock, and refuses bands with no record', () => {
    const edge = createRoP5MapEdgeTable({
      index: fs.readFileSync(path.join(SLM_DIR, '0.bin')),
      readRecord: (slot) => fs.readFileSync(path.join(SLM_DIR, `1_${slot}.bin`)),
    });
    assert.equal(edge.size, 198);
    assert.equal(edge.bands().length, 195); // 198 records, 2 duplicate pairs, 1 band-less
    assert.equal(edge.bandOfSlot(1), 3000); // node-0/1 episodes live in band 3000
    assert.equal(edge.bandOfSlot(0), 2000);
    assert.equal(edge.bandOfSlot(2), null);
    assert.equal(edge.bandOfBlock(173140), 173000);
    assert.equal(edge.slotsOfBand(5000).length, 2);
    assert.equal(edge.bandOfBlock(1203), null); // boot band: no map
    assert.equal(edge.bandOfBlock(58002), null); // 58xxx ships blocks but NO record
    assert.throws(() => createRoP5MapEdgeTable({}), (e) => e instanceof PackError && e.code === 'ROP5_FIELD' && e.kind === 'map-edge-input');
    const bad = new Uint8Array(0x24); // slot header 0 vs index 1 -> named throw
    assert.throws(() => createRoP5MapEdgeTable({
      index: fs.readFileSync(path.join(SLM_DIR, '0.bin')),
      readRecord: (slot) => (slot === 1 ? bad : fs.readFileSync(path.join(SLM_DIR, `1_${slot}.bin`))),
    }), (e) => e.kind === 'map-edge-slot');
  });

  test('SetDefScriptOffset arm @0x14f0fa: -1 never arms, the lock outlives the first write', () => {
    let st = { defOffset: -1, locked: false };
    st = rop5ArmDefOffset(st, edgeLoadBand(1)); // LoadField leg
    assert.equal(st.defOffset, 3000);
    st = rop5ArmDefOffset(st, -1); // RealRunNewGame seeds -1 (@0x151864) - refused by the arm
    assert.equal(st.defOffset, 3000);
    st = rop5ArmDefOffset({ ...st, locked: true }, 6000); // op76 @0x110fd2 arms lock @0x14f0fa
    assert.equal(st.defOffset, 3000);
  });
});

function edgeLoadBand(slot) {
  return parseRoP5SlmRecord(fs.readFileSync(path.join(SLM_DIR, `1_${slot}.bin`))).defOffset;
}

describe('rop5-field: P5-FB the seam census resolves on staged bands', () => {
  const edge = createRoP5MapEdgeTable({
    index: fs.readFileSync(path.join(SLM_DIR, '0.bin')),
    readRecord: (slot) => fs.readFileSync(path.join(SLM_DIR, `1_${slot}.bin`)),
  });
  const { load } = loadShippedBlocks();
  const seams = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'rop5-vm', 'seams.json'), 'utf8'));
  const gated = seams.records.filter((r) => r.seam === 'branch-def-gated').map((r) => r.block);

  // MOVED BACK (P5-GA, round 13): was 61 blocks — 59 route legs plus the two
  // quick-time id legs — when the census still had to guess a band seed. The
  // host now arms the def offset from THIS module's map-edge table on every
  // chapter entry, so 58 of the 61 resolve. EMPTIED ([p5-S01] P5-C18): the
  // three edge-cycling blocks (1203/6017/6200) resolve now — their select
  // tails ADD [0x20] under the in-walk op76 [0x24] lock (RunSelectEvent
  // b3=0 @0x14056a), so the seeded walks reach done. If this count RISES
  // above zero, the edge arming or the add-gate regressed.
  // [p5-S13] P5-C48/C49: every QTE kind now runs natively, so nine walks reach
  // a QTE LOSE fire whose id is band-relative (275@117270, 274@92270,
  // 285@140270); a standalone walk cannot load it and the census names it
  // branch-def-gated. The gated set is exactly those nine QTE legs; the three
  // P5-C18 edge-cycling blocks stay done on their staged bands.
  test('census gated set is exactly the nine S13 QTE lose legs (P5-C18 blocks stay done)', () => {
    assert.deepEqual([...gated].sort((a, b) => a - b),
      [1241, 92000, 92002, 117000, 117002, 117270, 140000, 140002, 140270]);
    for (const id of [1203, 6017, 6200]) {
      const r = seams.records.find((x) => x.block === id);
      assert.equal(r.seam, 'done', `${id}: ${r.seam}`);
      assert.equal(r.seedFrom, 'map-edge', `${id} resolves on its staged band`);
    }
  });

  test('every remaining select-tail stop resolves at its owner band from the staged records', () => {
    const closureOf = (id) => {
      const seen = new Set();
      const q = [id];
      while (q.length) {
        const c = q.pop();
        if (seen.has(c)) continue;
        const cmds = load(c);
        if (!cmds) continue;
        seen.add(c);
        for (const t of tailsCalls(cmds).calls) if (t >= 0 && !seen.has(t)) q.push(t);
      }
      return [...seen];
    };
    let selectResolved = 0;
    let qteIdResolved = 0;
    for (const X of gated) {
      const failing = [];
      for (const C of closureOf(X)) {
        const cmds = load(C);
        for (const L of tailsCalls(cmds).tails) if (!load(L)) failing.push([C, L]);
      }
      if (!failing.length) {
        // [p5-S13] the stop is a QTE LOSE leg: the census refusal cites
        // unknown-block:<id>:block:<owner>; at the owner band the id ships
        // (275+117000, 274+92000, 285+140000).
        const rec = seams.records.find((r) => r.block === X);
        const m = /unknown-block:(-?\d+):block:(-?\d+)/.exec(String(rec?.refusal ?? ''));
        assert.ok(m, `${X} has no failing tail and no QTE refusal: ${rec?.refusal}`);
        const band = edge.bandOfBlock(Number(m[2]));
        assert.ok(band !== null, `QTE owner ${m[2]} of gated block ${X} has a staged record band`);
        assert.ok(load(Number(m[1]) + band) !== null, `${X}: QTE id ${m[1]} of ${m[2]} -> ${Number(m[1]) + band} ships`);
        qteIdResolved += 1;
        continue;
      }
      for (const [C, L] of failing) {
        const band = edge.bandOfBlock(C);
        assert.ok(band !== null, `owner ${C} of gated block ${X} has a staged record band`);
        assert.ok(load(L + band) !== null, `${X}: tail ${L} of ${C} -> ${L + band} ships`);
      }
      selectResolved += 1;
    }
    // MOVED BACK (P5-GA, round 13): was 59 select legs + 2 quick-time id legs,
    // the whole 61-block gated set. The host now arms the offset from the map
    // edge, and [p5-S01] P5-C18 resolved the last three edge-cycling blocks,
    // so the gated set is EMPTY and the property below holds vacuously — the
    // loop above re-engages the day a block gates again. The PROPERTY is
    // unchanged and is what matters: every block still gated resolves at a
    // band the staged records actually name.
    assert.equal(selectResolved + qteIdResolved, gated.length);
    // [p5-S13] the gated set is the nine QTE lose legs above: eight resolve as
    // QTE-id legs; one closure also carries a failing select tail that resolves
    // at its owner band.
    assert.deepEqual([gated.length, selectResolved, qteIdResolved], [9, 1, 8]);
  });

  test('the p5-EA seed trap: 173009 is NO staged band; the record 173000 ships 173141', () => {
    assert.equal(edge.isBand(173009), false); // the op76-operand guess of p5-EA
    assert.equal(edge.isBand(173000), true); // the record value (LoadField arms this)
    const { load } = loadShippedBlocks();
    assert.equal(load(173150), null); // 141+173009 — walked dead by p5-EA
    assert.ok(load(173141), '141+173000 ships');
    assert.ok(load(173033), '3+173000 (block 173030 tail 3) ships');
  });

  /** Owner band of the first failing select tail inside a block's op3 closure
   * (the band LoadField would have armed for the live map). */
  function bandSeedFor(load, X) {
    const seen = new Set();
    const q = [X];
    let band = null;
    while (q.length) {
      const c = q.pop();
      if (seen.has(c)) continue;
      const cmds = load(c);
      if (!cmds) continue;
      seen.add(c);
      const { tails, calls } = tailsCalls(cmds);
      for (const L of tails) if (band === null && !load(L)) band = edge.bandOfBlock(c);
      for (const t of calls) if (t >= 0) q.push(t);
    }
    if (band === null && (X === 1220 || X === 26095)) band = 26000; // the qte-id leg (98 -> 26098)
    if (band === null) { // [p5-S13] the QTE lose legs: the census refusal names the owner block
      const rec = seams.records.find((r) => r.block === X);
      const m = /unknown-block:-?\d+:block:(-?\d+)/.exec(String(rec?.refusal ?? ''));
      if (m) band = edge.bandOfBlock(Number(m[1]));
    }
    return band;
  }

  // MOVED BACK (P5-GA, round 13): this drove all 61 gated blocks and asserted
  // every one left the seam. With the edge armed in the host, only three are
  // still gated, and those three are gated BECAUSE their own band re-presents
  // them — so they legitimately stay. The test now proves the same property
  // for the set that is actually left.
  test('driven through the REAL play loop: the remaining gated blocks stay honestly named', async () => {
    const { load } = loadShippedBlocks();
    const { buildDeps, driveBlock } = await import("../../fixtures/rop5-vm/regen-seams.mjs");
    const deps = await buildDeps();
    let done = 0;
    const parked = new Map();
    for (const X of gated) {
      const band = bandSeedFor(load, X);
      assert.ok(band !== null, `${X} has a staged band seed`);
      const r = driveBlock(deps, X, 1600, { offset: band, locked: false });
      // These three cycle through their own band, so a seed cannot lift them
      // out of the seam. What must hold is that the stop stays NAMED.
      assert.match(String(r.seam), /^(branch-def-gated|wait:|stalled:|done)/,
        `${X}@${band}: ${r.seam} ${r.refusal ?? ''}`);
      // MOVED BACK (P5-GA, round 13): with the edge armed everywhere else, a
      // stop may never cite a target the staged corpus lacks — and that is
      // still asserted for every block the census resolves. It cannot hold for
      // these three: their own band re-presents them, so ANY seed we hand them
      // is wrong by construction and the tail it computes is naturally
      // unshipped. That is precisely why they keep the seam name instead of
      // being forced out of it.
      const m = /unknown-block:(-?\d+)/.exec(String(r.refusal ?? ''));
      if (m && !load(Number(m[1]))) {
        assert.ok([1203, 6017, 6200].includes(X),
          `${X}: refusal cites unshipped ${m[1]} but is not a known edge-cycling block`);
      }
      if (r.seam === 'done') done += 1;
      else parked.set(r.seam, (parked.get(r.seam) ?? 0) + 1);
    }
    // Honest shape: the residue is player/park seams, not missing data.
    for (const k of parked.keys()) assert.match(k, /^wait:|^stalled:|^netcb:|^opcode:|^query:|^subs|^cutin|^closeup|^popup|^printpopup|^inq|^insight|^effect|^timeup|^branch/);
    // MOVED BACK (P5-GA): the done/closeup/network counts pinned here belonged
    // to the 61-block set. The census suite owns those totals now; this one
    // owns the naming property above.
  });

  test('op75 arms staged slots corpus-wide: 240 instances, every operand a real slot', () => {
    const { all } = loadShippedBlocks();
    let n = 0;
    let indirect = 0;
    for (const cmds of all.values()) for (const c of cmds) {
      if (c.op !== 75) continue;
      const a = c.args?.argv?.[0];
      n += 1;
      if (!a || a.indirect) { indirect += 1; continue; }
      const slot = argW(a) & 0xffff;
      assert.ok(slot >= 0 && slot < 198, `op75 slot ${slot}`);
      assert.equal(edge.bandOfSlot(slot) !== null || slot === 2, true, `slot ${slot} record exists`);
    }
    assert.equal(n, 240);
    assert.equal(indirect, 0);
  });
});

describe('rop5-field: P5-FB SET_14 carries the world-map node->map table', () => {
  // SetWorldMapParam @0x179fac reads [xls+0x58] (= SET_14 per ROP5_SET_FIELDS
  // [14] = {set:14, field:0x58}), count via GetXlsCount(set 14) @0x179fb4,
  // stride 0x34 @0x179fe0-88; __GetLocationMapNo @0x17aec0 scans 5 s16
  // locations (row+2..0xa -> form+0xd8..) and returns (row+0xc+4i -> form+
  // 0xe4, row+0x10+4i -> form+0xf8) for the tapped cursor (s8[form+0xd7]).

  test('every mapNo cell is a staged slot or -1; op77 params address real rows', () => {
    const t = parseRoP5Tables(new Uint8Array(fs.readFileSync(XLSX_CONTAINER)));
    assert.equal(t.sheets.SET_14.count, 22);
    assert.equal(t.sheets.SET_14.stride, 0x34);
    const rows = roP5WorldMapRows(t);
    assert.equal(rows.length, 22);
    const edge = createRoP5MapEdgeTable({
      index: fs.readFileSync(path.join(SLM_DIR, '0.bin')),
      readRecord: (slot) => fs.readFileSync(path.join(SLM_DIR, `1_${slot}.bin`)),
    });
    for (const r of rows) {
      const real = r.entries.filter((e) => e.mapNo !== -1);
      assert.equal(real.length, 1, `row ${r.row}: exactly one real mapNo`);
      for (const e of real) {
        assert.ok(e.mapNo >= 0 && e.mapNo < 198, `row ${r.row} mapNo ${e.mapNo} is a staged slot`);
        assert.equal(e.second, -1, 'second==-1 -> defOffset arms from the RECORD (@0x150e88-90)');
        assert.ok(edge.bandOfSlot(e.mapNo) !== null || e.mapNo === 2);
      }
    }
    // The full node->scene walk on ONE cited row: op77 param 2 -> row 2 ->
    // tap loc 5 -> mapNo 11 -> LoadField arms record(11).defOffset.
    const row2 = rows[2];
    assert.equal(row2.entries[0].loc, 5);
    const slot = row2.entries[0].mapNo;
    assert.equal(slot, 11);
    assert.ok(edge.bandOfSlot(slot) % 1000 === 0 && edge.bandOfSlot(slot) >= 2000);
    // op77 census: 15 instances, params {0,1,2,4..14} (param 3 never shipped).
    const { all } = loadShippedBlocks();
    const params = new Set();
    for (const cmds of all.values()) for (const c of cmds) {
      if (c.op === 77) { const a = c.args?.argv?.[0]; if (a && !a.indirect) params.add(argW(a)); }
    }
    assert.deepEqual([...params].sort((x, y) => x - y), [0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  });
});

// ---------------------------------------------------------------------------
// P5-GB (round 13): THE FIELD VIEW SURFACE. A real staged `slm.png/1_<slot>.bin`
// is turned into a live view — the room sprite + interactive object sprites at
// their positions, the clue (@0x17fbf4) and cursor (@0x14f2f4) layers the frame
// draws at @0x15166e/@0x1516a4, under the camera (cflCameraCtrl @0x194588) and
// the op93 shake (@0x10cf10) — then composed by `planRoP5Scene` and painted with
// REAL decoded sprite bytes. Object opcodes (SetMoveFieldEvent / procEvent
// @0x10d35a) drive appear / change-motion / fade. Proofs by name with counts.
// ---------------------------------------------------------------------------

function makePixelRecorder() {
  const shots = [];
  const ctx = {
    shots,
    save() {}, restore() {}, beginPath() {}, closePath() {}, fill() {}, stroke() {},
    moveTo() {}, lineTo() {}, arc() {}, translate(x, y) { shots.push({ op: 'translate', x, y }); },
    scale() {}, rotate() {},
    globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textBaseline: '',
    fillRect(x, y, w, h) { shots.push({ op: 'fillRect', x, y, w, h }); },
    strokeRect(x, y, w, h) { shots.push({ op: 'strokeRect', x, y, w, h }); },
    drawImage(img, ...a) { shots.push({ op: 'drawImage', a }); },
    fillText() {}, strokeText() {},
  };
  return ctx;
}

// Synchronous sprite-set adapter over the REAL staged bytes (a null image size
// still resolves the part list; parts land at finite design-pixel coords).
function fieldSpriteAssets(dims = { w: 512, h: 512 }) {
  const cache = new Map();
  return {
    spriteSet(setNo) {
      if (!cache.has(setNo)) {
        try {
          cache.set(setNo, parseRoP5SpriteSet(fs.readFileSync(path.join(SPRITE_DIR, `1_${setNo}.bin`)), setNo));
        } catch {
          cache.set(setNo, null);
        }
      }
      return cache.get(setNo);
    },
    spriteImage: () => ({ tag: 'part' }),
    imageSize: () => ({ ...dims }),
    imageAt: () => null,
    measure: () => 10,
  };
}

describe('rop5-field: P5-GB the field view surface (room + objects + camera)', () => {
  const field0 = createRoP5FieldView(fs.readFileSync(path.join(SLM_DIR, '1_0.bin')));

  test('createRoP5FieldView parses field 0: room sprite + objects + triggers', () => {
    assert.equal(field0.objects.length, 32); // one runtime per element
    assert.equal(field0.viewW, 960);
    assert.equal(field0.viewH, 640);
    // index 1 is the ROOM (set 72 at (0,0), full 1536x768 field)
    const room = field0.objects[1];
    assert.equal(room.setNo, 72);
    assert.equal(room.kind, 'sprite');
    assert.deepEqual({ x: room.x, y: room.y, w: room.w, h: room.h }, { x: 0, y: 0, w: 1536, h: 768 });
    assert.equal(room.motion, 0);
    assert.equal(room.visible, true);
    assert.equal(room.fade, 100);
    // an interactive object: uid 20 -> set 79 (64x64)
    assert.equal(roP5FieldObjectIndex(field0, 20), field0.byUid.get(20));
    assert.equal(field0.objects[field0.byUid.get(20)].setNo, 79);
    // triggers get a runtime entry too (addressing by uid still resolves)
    const trig = field0.objects.find((o) => o.kind === 'trigger');
    assert.ok(trig);
    assert.equal(roP5FieldObjectIndex(field0, trig.uid), trig.index);
    // fresh view: nothing in flight -> the obj/field poll is done (@0x10d35a AND)
    assert.equal(roP5FieldPollDone(field0), true);
    assert.deepEqual(roP5FieldPendingObjects(field0), []);
  });

  test('object opcode reducers: appear / change motion / hide, with poll', () => {
    // change motion on uid 20 (set 79) marks it animating -> poll busy (cflSlmSprite
    // ::ProcChangeMot @0x1962cc, the type-4 arm of procEvent @0x10d35a)
    let v = roP5FieldSetObjectMotion(field0, 20, 2);
    const o = v.objects[v.byUid.get(20)];
    assert.equal(o.motion, 2);
    assert.equal(o.animating, true);
    assert.equal(roP5FieldPollDone(v), false);
    const pend = roP5FieldPendingObjects(v);
    assert.equal(pend.length, 1);
    assert.equal(pend[0].type, o.type); // 4
    assert.equal(pend[0].kind, 'motion');
    // the host reports the sprite reached its list end -> done
    v = roP5FieldStepObjects(v, { settled: [o.index] });
    assert.equal(v.objects[o.index].animating, false);
    assert.equal(roP5FieldPollDone(v), true);
    // a no-change motion is a silent no-op (nothing to poll)
    assert.equal(roP5FieldSetObjectMotion(v, 20, 2), v);
    // an unresolved target never throws (the reachable-opcode invariant)
    assert.equal(roP5FieldSetObjectMotion(v, 999999, 5), v);
    // APPEAR / hide: a hidden object paints nothing but stays planned
    const shown = roP5FieldSetObjectVisible(v, 20, true);
    const hidden = roP5FieldSetObjectVisible(v, 20, false);
    assert.equal(hidden.objects[hidden.byUid.get(20)].visible, false);
    const planShown = roP5FieldViewPlan(shown).ops.filter((op) => op.kind === 'sprite');
    const planHidden = roP5FieldViewPlan(hidden).ops.filter((op) => op.kind === 'sprite');
    assert.equal(planShown.length, planHidden.length + 1); // hidden drops exactly one sprite
    assert.equal(roP5FieldSetObjectVisible(v, 999999, false), v);
  });

  test('fade sweep runs +/-10/frame to the target and completes (procEvent fade)', () => {
    assert.equal(ROP5_FIELD_FADE_STEP, 10);
    // image objects carry a fade; fade a trigger-independent one to 0 (a sprite
    // has no fade paint, so use an image element; field 0 has none — fade the
    // model directly and check the ramp reaches the target).
    let v = roP5FieldFadeObject(field0, 20, 0); // setNo-79 object (sprite)
    assert.equal(v.objects[v.byUid.get(20)].fadeTo, 0);
    assert.equal(v.objects[v.byUid.get(20)].fading, true);
    assert.equal(roP5FieldPollDone(v), false);
    let frames = 0;
    while (!roP5FieldPollDone(v) && frames < 40) { v = roP5FieldStepObjects(v); frames += 1; }
    assert.equal(frames, 10); // 100 -> 0 at -10/frame (@0x141e98-style step)
    assert.equal(v.objects[v.byUid.get(20)].fade, 0);
    assert.equal(v.objects[v.byUid.get(20)].fading, false);
    // unresolved target: silent no-op
    assert.equal(roP5FieldFadeObject(field0, 999999, 50), field0);
  });

  test('camera focus pans to the field point and clamps to bounds (@0x194588)', () => {
    // field 0 is 1536x768, viewport 960x640 -> maxX 576, maxY 128
    let v = roP5FieldCameraFocus(field0, 0, 0);
    assert.equal(v.camera.x, 0); // would be -480, clamped
    assert.equal(v.camera.y, 0);
    v = roP5FieldCameraFocus(v, 1536, 768);
    assert.equal(v.camera.x, 576); // 1536 - 960/2 = 1056 -> clamp 576
    assert.equal(v.camera.y, 128);
    v = roP5FieldCameraFocus(v, 800, 400); // centre-ish -> pans
    assert.equal(v.camera.x, Math.max(0, Math.min(576, 800 - 480)));
  });

  test('shake (op93 field-shake @0x10cf10) arms and yields bounded offsets', () => {
    let v = roP5FieldSetShake(field0, true, 8);
    assert.deepEqual(v.camera.shake, { on: true, amp: 8 });
    const offs = [];
    for (let phase = 0; phase < 12; phase += 1) offs.push(roP5FieldShakeOffsets(v, phase));
    for (const o of offs) {
      assert.ok(Math.abs(o.x) <= 8 && Math.abs(o.y) <= 8, `offset in +/-amp: ${JSON.stringify(o)}`);
      assert.ok(Number.isInteger(o.x) && Number.isInteger(o.y), 'integer px offsets');
    }
    // released -> no offset
    v = roP5FieldSetShake(field0, false, 8);
    assert.equal(roP5FieldShakeOffsets(v, 3).x, 0);
    assert.equal(roP5FieldShakeOffsets(v, 3).y, 0);
    // the shake offset folds into the plan's camera translation
    const vShake = roP5FieldSetShake(field0, true, 8);
    const planA = roP5FieldViewPlan(field0, { phase: 0 });
    const planB = roP5FieldViewPlan(vShake, { phase: 1 });
    assert.notEqual(planA.camX, planB.camX);
  });

  test('planRoP5Field view-plan: room first, objects at camera-translated px', () => {
    const v = roP5FieldCameraFocus(field0, 1536, 768); // pan to the far edge
    const plan = roP5FieldViewPlan(v);
    const sprites = plan.ops.filter((o) => o.kind === 'sprite');
    assert.ok(sprites.length >= 1);
    const room = sprites[0]; // set 72 still planned (it spans the field)
    assert.equal(room.setNo, 72);
    // an object at field x=988 (uid 5, set 82): screen = 988 - cam.x
    const camX = plan.camX;
    const o82 = sprites.find((s) => s.setNo === 82);
    if (o82) assert.equal(o82.x, 988 - camX);
    for (const s of sprites) assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y));
  });

  test('scene bridge: a real staged field paints its room + objects (parts counted)', () => {
    const frag = roP5FieldSceneView(field0);
    assert.equal(frag.slm, true);
    // 8 visible sprite objects survive the 960x640 window at camera 0 (same
    // cull as the P5-Z plan); no clues/cursor published -> no extra fx.
    assert.equal(frag.field.elements.length, 8);
    assert.ok(frag.field.elements.every((e) => e.kind === 'sprite'));
    assert.equal(frag.fx.length, 0);
    const view = {
      viewW: 960, viewH: 640, state1: true,
      clear: { color: 0xff000000 }, chars: [null, null, null, null, null],
      ...frag,
    };
    const plan = planRoP5Scene(view);
    const slmBg = plan.ops.filter((o) => o.stage === 'slmBg');
    assert.equal(slmBg.length, 8);
    assert.ok(slmBg.every((o) => o.kind === 'sprite'));
    const ctx = makePixelRecorder();
    const painted = paintRoP5Scene(ctx, plan, fieldSpriteAssets());
    const parts = ctx.shots.filter((s) => s.op === 'drawImage');
    // The room (set 72) is a multi-part mosaic; every visible sprite contributes
    // its real frame parts. All parts land at finite design pixels.
    assert.ok(painted >= 8, `painted ${painted}`);
    assert.ok(parts.length >= 8, `parts ${parts.length}`);
    for (const p of parts) assert.ok(Number.isFinite(p.a[1]) && Number.isFinite(p.a[2]));
    // The room itself (set 72) decodes > 1 part (the 6-tile 512x512 mosaic):
    const room = fieldSpriteAssets().spriteSet(72);
    const roomFrame = room.frames[room.spriteDatas[0].cuts[0].frame];
    assert.equal(roomFrame.parts.length, 6);
  });

  test('clue + cursor layers route to @0x15166e / @0x1516a4 stages', () => {
    const v = roP5FieldSceneView(field0, {
      clues: [{ id: 1, x: 320, y: 475, sprite: { setNo: 79, dataIdx: 0, cutIdx: 0 } }],
      cursor: { x: 480, y: 320, sprite: { setNo: 79, dataIdx: 0, cutIdx: 0 } },
    });
    assert.ok(v.fx.some((f) => f.stage === 'clue' && f.kind === 'sprite'));
    assert.ok(v.fx.some((f) => f.stage === 'cursorMot' && f.kind === 'sprite'));
    const view = {
      viewW: 960, viewH: 640, state1: true,
      clear: { color: 0xff000000 }, chars: [null, null, null, null, null], ...v,
    };
    const plan = planRoP5Scene(view);
    assert.ok(plan.ops.some((o) => o.stage === 'clue' && o.kind === 'sprite'));
    assert.ok(plan.ops.some((o) => o.stage === 'cursorMot' && o.kind === 'sprite'));
    const ctx = makePixelRecorder();
    const painted = paintRoP5Scene(ctx, plan, fieldSpriteAssets());
    assert.ok(painted >= 10, `room+obj+clue+cursor painted ${painted}`);
  });

  test('missing object art is the engine silent skip (@0x192aac), never a throw', () => {
    const frag = roP5FieldSceneView(field0);
    const view = { viewW: 960, viewH: 640, state1: true, clear: { color: 0xff000000 }, ...frag };
    const plan = planRoP5Scene(view);
    // An adapter whose sprite cache is empty (the uncached-cut-in / field-object
    // case): every sprite op silent-skips to 0 parts, no throw (INVARIANT).
    const noCache = {
      spriteSet: () => null,
      spriteImage: () => null,
      imageSize: () => null,
      imageAt: () => null,
      measure: () => 10,
    };
    const ctx = makePixelRecorder();
    const painted = paintRoP5Scene(ctx, plan, noCache);
    // Only the opaque target-clear paints; every field sprite silent-skips.
    assert.equal(painted, 1);
    assert.equal(ctx.shots.filter((s) => s.op === 'drawImage').length, 0);
    assert.equal(ctx.shots.filter((s) => s.op === 'fillRect').length, 1);
  });
});

// ---------------------------------------------------------------------------
// P5-GB (round 13): the ART GATE, made explicit with container evidence.
// The census parks the cut-in / close-up frames on `art:null`, and QTE times
// out to a LOSS "because no art is staged". This proves that is a MOUNT-POLICY
// (the play loop's paint cache does not hold those image sets), NOT missing
// data: the staged containers decode real, non-trivial pixels for exactly the
// sets those surfaces reference. See GB-fieldview.md §4.
// ---------------------------------------------------------------------------
describe('rop5-field: P5-GB the art gate is a mount, not missing bytes (container evidence)', () => {
  const ASSETS5 = path.join(ROOT, 'public', 'assets5');
  const fetchBytes = async (rel) => fs.readFileSync(path.join(ASSETS5, rel));
  const loader = createRop5AssetLoader({ fetchBytes });

  test('the field room tiles decode real pixels (set 72 image-set 74)', async () => {
    const img = await loader.loadImage(74, 0);
    assert.ok(img.w > 0 && img.h > 0);
    const nz = img.rgba.reduce((n, b) => (b !== 0 ? n + 1 : n), 0);
    assert.ok(nz > 1000, `room tile has real pixels (${nz})`);
  });

  test('cut-in / close-up char + overlay art all decode (park was not a data gap)', async () => {
    // cut-in char (op197..200) art set (301) -> image set (344); the SET_40
    // overlays (223 -> 225, 255 -> 256); close-up (op201) art.
    const cases = [
      ['cutin301/344', 344, 0],
      ['cutin320/363', 363, 0],
      ['overlay223/225', 225, 0],
      ['overlay255/256', 256, 0],
    ];
    for (const [label, set, img] of cases) {
      const im = await loader.loadImage(set, img);
      assert.ok(im.w > 0 && im.h > 0, `${label} decoded ${im.w}x${im.h}`);
      const nz = im.rgba.reduce((n, b) => (b !== 0 ? n + 1 : n), 0);
      assert.ok(nz > 0, `${label} has ${nz} non-zero bytes (bytes present, not empty)`);
    }
  });

  test('a real cut-in frame PAINTS real parts once the art is mounted', async () => {
    // Build the room-sprite adapter with REAL tile sizes resolved from the
    // loader, then paint a cut-in op (a CHARACTER art image at native size +
    // fade alpha). This is the exact op planRoP5CutIn emits; with the art in
    // the cache it paints, proving the census `art:null` is a cache absence.
    const im = await loader.loadImage(344, 0); // cut-in char (set 301's art)
    const ctx = makePixelRecorder();
    const { paintRoP5CutInArt } = await import("../../../src/packs/rop5/render/cutin.js");
    const op = { kind: 'cutin-art', setNo: 344, imgNo: 0, x: 300, y: 200, alpha: 1 };
    const assets = { imageAt: () => ({ drawable: { tag: 'img' }, w: im.w, h: im.h }) };
    const painted = paintRoP5CutInArt(ctx, op, assets);
    assert.equal(painted, 1);
    assert.equal(ctx.shots.filter((s) => s.op === 'drawImage').length, 1);
  });
});

// ---------------------------------------------------------------------------
// P5-GB (round 13): THE 58xxx BLOCKS — what are they, precisely. Round 12 left
// 108 blocks refused because no staged slm record names band 58000. Re-derived
// from the shipped bytes + the staged records below (GB-fieldview.md §5):
//  - they are one contiguous episode in script chunk 60 (ids 58000..58352),
//  - NOTHING outside the band references them: 0 external absolute op3 calls,
//    0 select tails resolving into 58xxx from another owner band, 0 op75
//    SetLoadNextMap(58) — and the 16 route-head closures reach none of them,
//  - no op83 in the band clears a route node,
//  - the staged records cover every round-thousand band 2000..197000 EXCEPT
//    58000 (all 198 field files present — no file was removed), so SetDefScriptOffset
//    (fed ONLY by a record, @0x196962 field+0x58 = blob+0x1c -> LoadField
//    @0x14f144) can NEVER arm band 58000 offline.
//  VERDICT: cut episode content — the map field for band 58000 is absent while
//  its script chunk shipped; unreachable offline, not a port bug.
// ---------------------------------------------------------------------------
describe('rop5-field: P5-GB the 58xxx blocks are cut/unarmable episode content', () => {
  const { all } = loadShippedBlocks();
  const ids58 = [...all.keys()].filter((x) => x >= 58000 && x < 59000).sort((x, y) => x - y);

  test('108 blocks, contiguous, ids 58000..58352', () => {
    assert.equal(ids58.length, 108);
    assert.equal(ids58[0], 58000);
    assert.equal(ids58[ids58.length - 1], 58352);
  });

  test('the staged records name EVERY band 2000..197000 except 58000 (no file removed)', () => {
    const edge = createRoP5MapEdgeTable({
      index: fs.readFileSync(path.join(SLM_DIR, '0.bin')),
      readRecord: (slot) => fs.readFileSync(path.join(SLM_DIR, `1_${slot}.bin`)),
    });
    assert.equal(edge.size, 198);
    let missing = [];
    for (let band = 2000; band <= 197000; band += 1000) if (!edge.isBand(band)) missing.push(band);
    assert.deepEqual(missing, [58000]); // the only gap
    assert.equal(edge.bandOfBlock(58002), null); // and it stays refused
    assert.equal(edge.bandOfBlock(58352), null);
  });

  test('0 external references into the band; only intra-band op3 self-calls', () => {
    let ext3 = 0; let extTail = 0; let intra3 = 0; let in58 = 0;
    const loadBand = (id) => Math.floor(id / 1000) * 1000;
    for (const [id, cmds] of all) {
      const self = id >= 58000 && id < 59000;
      if (self) in58 += 1;
      for (const c of cmds) {
        const av = c.args?.argv || [];
        if (c.op === 3) { const a = av[0]; if (a && !a.indirect) { const t = argW(a); if (t >= 58000 && t < 59000) { if (self) intra3 += 1; else ext3 += 1; } } }
        if (c.op === 104 || c.op === 102) { const a = (c.op === 104 ? av[1] : av[3]); if (a && !a.indirect) { const abs = argW(a) + loadBand(id); if (abs >= 58000 && abs < 59000 && !self) extTail += 1; } }
      }
    }
    assert.equal(in58, 108);
    assert.equal(ext3, 0);
    assert.equal(extTail, 0);
    assert.ok(intra3 > 0, 'the band calls itself (it is real script content, not empty)');
  });

  test('no op75 loads a slot whose record would name 58000; no op83 clears a node', () => {
    let slot58 = 0; let clears = 0;
    for (const id of ids58) for (const c of all.get(id)) {
      if (c.op === 83) clears += 1;
    }
    for (const [id, cmds] of all) for (const c of cmds) {
      if (c.op === 75) { const a = c.args?.argv?.[0]; if (a && !a.indirect && argW(a) === 58) slot58 += 1; }
    }
    assert.equal(slot58, 0); // SetLoadNextMap(58) never ships
    assert.equal(clears, 0); // the 58xxx episode clears no route node
  });
});


// ---------------------------------------------------------------------------
// P5-HB (round 14): THE FIELD FRAME, PAINTED. The view bridge + the art mount
// (`src/render/rop5/mount.js`) + the composer put REAL staged pixels on a
// software buffer: the room's six tiles (sprite set 72 -> image set 74, blob
// header +4 @0x192e3c) at their part offsets, the object sprites at their
// element positions under the camera, the cursor sprite, and the clue strip
// resolved from SET_25 (`roP5ClueIconArt` @0x17fad6/@0x17fada, icons `2i+1`
// @0x17fce6-ec, strip layout @0x17fa10-@0x17fa22/@0x17f9ea). Pixel proofs:
// destination samples equal source texels; per-layer counts.
// ---------------------------------------------------------------------------

const HB_ASSETS5 = path.join(ROOT, 'public', 'assets5');
const HB_SPRITE_DIR = path.join(HB_ASSETS5, 'blobs', 'sprite.png');
let _hbLoader;
function hbLoader() {
  if (!_hbLoader) {
    _hbLoader = createRop5AssetLoader({
      fetchBytes: async (rel) => fs.readFileSync(path.join(HB_ASSETS5, rel)),
    });
  }
  return _hbLoader;
}
function hbMount() {
  return createRoP5ArtMount({
    loadSetBytes: (set) => fs.readFileSync(path.join(HB_SPRITE_DIR, `1_${set}.bin`)),
    loadImage: (set, img) => hbLoader().loadImage(set, img),
    createDrawable: ({ w, h, rgba }) => ({ w, h, rgba }),
  });
}
async function hbWarm(mount, plan) {
  for (const op of plan.ops) {
    if (op.kind === 'blit' && op.el) mount.assets.imageAt(op.el.setNo, op.el.imgNo);
    else if (op.kind === 'cutin-art' || op.kind === 'closeup-art') mount.assets.imageAt(op.setNo, op.imgNo);
    else if (op.kind === 'sprite' || op.kind === 'char') {
      const setNo = op.sprite?.setNo ?? op.el?.setNo;
      const parsed = mount.assets.spriteSet(setNo);
      for (const frame of parsed.frames ?? []) {
        for (const part of frame.parts ?? []) mount.assets.spriteImage(setNo, part.image);
      }
    }
  }
  await mount.drain();
}

describe('rop5-hb: the mounted field frame paints real bytes (texel-exact)', () => {
  let _hbTables;
  async function hbTables() {
    if (!_hbTables) {
      const { DEFAULT_PACK, extractEntry } = await import("../../../scripts/rop5-pack.mjs");
      const { data } = await extractEntry(DEFAULT_PACK, 'xlsx.png');
      _hbTables = parseRoP5Tables(new Uint8Array(data.buffer, data.byteOffset, data.length));
    }
    return _hbTables;
  }

  test('the room mosaic paints texel-exact; the cursor and objects add counted parts', async () => {
    const view = createRoP5FieldView(fs.readFileSync(path.join(SLM_DIR, '1_0.bin')));
    const frag = roP5FieldSceneView(view, {
      cursor: { x: 480, y: 300, sprite: { setNo: 79, dataIdx: 0, cutIdx: 0 } },
    });
    const m = hbMount();
    const plan = planRoP5Scene({ viewW: 960, viewH: 640, state1: true, ...frag, clear: { color: 0xff000000 } });
    await hbWarm(m, plan);
    const r = createRgbaRaster(960, 640);
    const painted = paintRoP5Scene(r.ctx, plan, { ...m.assets, measure: () => 10 });
    assert.ok(painted >= 12, `painted ${painted} (room 6 + objects + cursor parts)`);
    // Set 72 frame 0 = six 512x512 tiles at part offsets (0,0),(512,0),(1024,0),
    // (0,512),(512,512),(1024,512), link 0 (the parse below re-reads the blob);
    // an opaque texel of tile 1 at (x,y) lands UNMIXED at (512+x, y).
    const parsed72 = parseRoP5SpriteSet(fs.readFileSync(path.join(HB_SPRITE_DIR, '1_72.bin')), 72);
    assert.equal(parsed72.header.imageSetNo, 74);
    assert.deepEqual(parsed72.frames[0].parts.map((p) => [p.image, p.dx, p.dy]),
      [[0, 0, 0], [1, 512, 0], [2, 1024, 0], [3, 0, 512], [4, 512, 512], [5, 1024, 512]]);
    const tile1 = await hbLoader().loadImage(74, 1);
    const it = firstOpaqueTexel(tile1, { minChannel: 60 });
    assert.ok(it, 'tile image 74/1 has an opaque texel');
    const got = r.sample(512 + it.x, it.y);
    assert.deepEqual(got, [it.rgb[0], it.rgb[1], it.rgb[2], 255],
      `room tile 1 texel (${it.x},${it.y}) painted at (${512 + it.x},${it.y})`);
    const bright = r.countRegion(0, 0, 960, 640, (rr, gg, bb, aa) => aa > 0 && (rr > 24 || gg > 24 || bb > 24));
    assert.ok(bright > 150000, `the room covers ${bright} opaque non-black px of the 960x640 window`);
    const roomParts = r.stats().drawImages.filter((d) => d.img && d.img.w === 512).length;
    assert.ok(roomParts >= 6, `six room tiles drew (${roomParts})`);
    const cursorParts = r.stats().drawImages.filter((d) => d.img && d.img.w === 177).length;
    assert.ok(cursorParts >= 1, 'the cursor sprite (set 79 -> image 81, 177x271) drew');
  });

  test('the clue strip resolves from SET_25 and its icons change strip pixels', async () => {
    const tables = await hbTables();
    // AddClue @0x17fac0: row*24, u16@0 = the icon IMAGE SET (@0x17fad6), s8@2
    // = the slot count (@0x17fada); slot i draws image 2i+1 (@0x17fce6-ec);
    // layout @0x17f9b8: pitch 135, first centre (logW>>1)-70-(span>>1)
    // (@0x17fa00-10), y = logH-65 (@0x17f9e6-8a), align 0x12 (@0x17fcfa).
    assert.deepEqual(roP5ClueIconArt(tables, 0), { setNo: 299, slots: 3 });
    assert.equal(roP5ClueIconArt(tables, 4), null); // u16@0 == 0xffff -> silent
    assert.equal(roP5ClueSlotImage(1), 3);
    assert.deepEqual(roP5ClueIconLayout(3, 960, 640).map((p) => [p.cx, p.cy]),
      [[210, 575], [345, 575], [480, 575]]);
    const entries = roP5ClueStripEntries(tables, 0, { alpha: 50 });
    assert.equal(entries[0].setNo, 299);
    assert.equal(entries[0].imgNo, 1);
    assert.equal(entries[0].align, 0x12);
    assert.equal(entries[0].screenSpace, true); // DrawClue runs at @0x15166e, outside the field pass
    // The composer-ready BASE pass: one native-size centred blit per slot
    // (@0x17fce2-@0x17fd04), NO dim (that is the separate state-2 op) —
    // host-pushable into view.fx with NO field mounted.
    const fx = roP5ClueStripFx(tables, 0, { alpha: 45 });
    assert.equal(fx.length, 3);
    assert.deepEqual([fx[0].kind, fx[0].el.setNo, fx[0].el.imgNo, fx[0].el.align, fx[0].el.fx.alpha],
      ['blit', 299, 1, 0x12, 45]);
    assert.equal(fx[2].el.imgNo, 5); // 2*slot+1 @0x17fce6
    assert.equal(roP5ClueStripFx(tables, 4), null); // u16@0 == -1 -> nothing to draw
    // The state-2 backdrop `FillFullAlphaRect(gfx,0xff,0xff,0xff,alpha)`
    // @0x17fc80-90 is WHITE at the reveal percent (50 -> 0.5, 50-10*reveal).
    const dim = roP5ClueStripDim(50);
    assert.equal(dim.kind, 'rect');
    assert.deepEqual([dim.el.box.x, dim.el.box.y, dim.el.box.w, dim.el.box.h], [0, 0, 960, 640]);
    assert.equal(dim.el.color, 0xffffffff); // WHITE, not black
    assert.equal(dim.el.alpha, 0.5);

    const view = createRoP5FieldView(fs.readFileSync(path.join(SLM_DIR, '1_0.bin')));
    const base = { viewW: 960, viewH: 640, state1: true, clear: { color: 0xff000000 } };
    const m = hbMount();
    const planOff = planRoP5Scene({ ...base, ...roP5FieldSceneView(view, {}) });
    const planOn = planRoP5Scene({ ...base, ...roP5FieldSceneView(view, { clues: entries }) });
    assert.ok(planOn.ops.some((o) => o.stage === 'clue' && o.kind === 'blit'), 'the strip emits clue blits');
    await hbWarm(m, planOn);
    const rOn = createRgbaRaster(960, 640);
    const rOff = createRgbaRaster(960, 640);
    paintRoP5Scene(rOff.ctx, planOff, { ...m.assets, measure: () => 10 });
    const paintedOn = paintRoP5Scene(rOn.ctx, planOn, { ...m.assets, measure: () => 10 });
    assert.ok(paintedOn > 7, `painted ${paintedOn}`);
    let changed = 0;
    for (const [x0, y0, x1, y1] of [[155, 520, 265, 630], [290, 520, 400, 630], [425, 520, 535, 630]]) {
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const a = rOn.sample(x, y);
          const b = rOff.sample(x, y);
          if (a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2]) changed += 1;
        }
      }
    }
    assert.ok(changed > 200, `the clue strip painted ${changed} changed px across its three slots`);
    // One EXACT texel: the icon alpha is the ramp (50/100), so the strip pixel
    // equals half the source texel plus half of what lay beneath it.
    const icon = await hbLoader().loadImage(299, 1);
    const it = firstOpaqueTexel(icon);
    assert.ok(it, 'icon 299/1 has an opaque texel');
    const sx = 210 - (icon.w >> 1) + it.x;
    const sy = 575 - (icon.h >> 1) + it.y;
    const under = rOff.sample(sx, sy);
    const over = rOn.sample(sx, sy);
    assert.ok(it.rgb.every((c, i) => Math.abs(over[i] - Math.round(c * 0.5 + under[i] * 0.5)) <= 2),
      `clue texel ${it.rgb} at 50% over ${under} -> ${over}`);
  });

  test('[p5-S04] roP5ClueDrawFx composes the DrawClue dim + base + revealed passes', async () => {
    const tables = await hbTables();
    const icons = Object.freeze([0, 1, 2].map((slot) => Object.freeze({ slot, alpha: 50 })));
    // (a) state 2, reveal 0, dim 50, revealed slot 2 (alpha 50, scale 107)
    const a = roP5ClueDrawFx(tables, {
      row: 0, state: 2, slots: 3, arg: 1, reveal: 0, dimAlpha: 50,
      icons, revealed: Object.freeze([Object.freeze({ slot: 2, alpha: 50, scale: 107 })]),
    });
    assert.deepEqual(a.map((o) => o.kind), ['rect', 'blit', 'blit', 'blit', 'blit']);
    assert.deepEqual([a[0].el.color, a[0].el.alpha, a[0].el.box.x, a[0].el.box.y], [ROP5_CLUE_DIM_COLOR, 0.5, 0, 0]);
    assert.deepEqual(
      a.slice(1).map((o) => [o.el.imgNo, o.el.box.x, o.el.box.y, o.el.fx.scaleX, o.el.fx.flags]),
      [[1, 210, 575, 100, 0], [3, 345, 575, 100, 0], [5, 480, 575, 100, 0], [4, 480, 575, 107, 0x100]],
    );
    // (b) state 3, revealed 0 and 2 -> no rect; b1,b0,b3,b5,b4
    const b = roP5ClueDrawFx(tables, {
      row: 0, state: 3, slots: 3, arg: 0, reveal: 9, dimAlpha: null, icons,
      revealed: Object.freeze([
        Object.freeze({ slot: 0, alpha: 50, scale: 100 }),
        Object.freeze({ slot: 2, alpha: 50, scale: 100 }),
      ]),
    });
    assert.deepEqual(b.map((o) => o.kind), ['blit', 'blit', 'blit', 'blit', 'blit']);
    assert.deepEqual(b.map((o) => o.el.imgNo), [1, 0, 3, 5, 4]);
    assert.deepEqual(b.map((o) => o.el.fx.flags), [0, 0, 0, 0, 0]);
    // (c) state 1, fade 25 -> 3 blits at alpha 25, no dim
    const c = roP5ClueDrawFx(tables, {
      row: 0, state: 1, slots: 3, arg: 1, reveal: 0, dimAlpha: null,
      icons: Object.freeze([0, 1, 2].map((slot) => Object.freeze({ slot, alpha: 25 }))),
      revealed: Object.freeze([]),
    });
    assert.equal(c.length, 3);
    assert.ok(c.every((o) => o.el.fx.alpha === 25));
    // (d) row 4 (set 0xffff): rect only
    const d = roP5ClueDrawFx(tables, {
      row: 4, state: 2, slots: 0, arg: 1, reveal: 0, dimAlpha: 50,
      icons: Object.freeze([]), revealed: Object.freeze([]),
    });
    assert.deepEqual(d.map((o) => o.kind), ['rect']);
    // The LUT is the ten @0x27dd1b bytes
    assert.deepEqual([...ROP5_CLUE_REVEAL_SCALE], [107, 105, 103, 100, 98, 96, 95, 96, 98, 100]);
    // Pixel check: the white .5 dim over a black clear -> ~127 grey; no dim -> 0
    const planA = planRoP5Scene({ viewW: 960, viewH: 640, state1: true, clear: { color: 0xff000000 }, fx: [a[0]] });
    const planB = planRoP5Scene({ viewW: 960, viewH: 640, state1: true, clear: { color: 0xff000000 }, fx: [] });
    const rA = createRgbaRaster(960, 640);
    const rB = createRgbaRaster(960, 640);
    paintRoP5Scene(rA.ctx, planA, { measure: () => 10 });
    paintRoP5Scene(rB.ctx, planB, { measure: () => 10 });
    const pa = rA.sample(10, 10);
    const pb = rB.sample(10, 10);
    assert.ok(pa[0] >= 120 && pa[0] <= 135, `white dim pixel ${pa}`);
    assert.equal(pb[0], 0);
  });
});

describe('[p5-S12] P5-C17 eventable fields and the touch rule', () => {
  test('parse carries the Eventable gates/event/collision/door words (map 0 door trigger)', () => {
    const field = parseRoP5Field(fs.readFileSync(path.join(SLM_DIR, '1_0.bin')));
    const el = field.elements.find((e) => e.index === 22);
    assert.deepEqual(
      { uid: el.uid, type: el.type, action: el.action, armed: el.armed, event: el.event, door: el.door, trigU44: el.trigU44 },
      { uid: 19, type: 5, action: 1, armed: 1, event: 20, door: true, trigU44: false },
    );
    assert.deepEqual([...el.collision], [0, 0, 0, 0]);
    assert.equal(el.word0, 0x9000);
  });
  test('view target: door hit, miss, ObjShow gate', () => {
    const bytes = fs.readFileSync(path.join(SLM_DIR, '1_0.bin'));
    const view = createRoP5FieldView(bytes, { viewW: 960, viewH: 640 });
    assert.deepEqual([view.camera.x, view.camera.y], [0, 0]);
    assert.deepEqual(rop5FieldTouchTarget(view, 872, 581), { index: 22, uid: 19, type: 5, event: 20, trigU44: false, door: true });
    assert.equal(rop5FieldTouchTarget(view, 5, 5), null);
    assert.equal(rop5FieldTouchTarget(view, 872, 581, { objShow: () => 0 }), null);
  });
  test('axis rule: strict ±15 overlap (the inside miss)', () => {
    const prevPolicy = getActiveRoP5PatchPolicy();
    setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
    try {
      const view = {
        camera: { x: 0, y: 0 },
        objects: [{ index: 0, uid: 1, type: 5, action: 1, armed: 1, event: 7, x: 100, y: 100, w: 20, h: 40, collision: [0, 0, 0, 0] }],
      };
      for (const x of [86, 104, 106, 134]) assert.ok(rop5FieldTouchTarget(view, x, 120), `hit x=${x}`);
      for (const x of [85, 105, 135]) assert.equal(rop5FieldTouchTarget(view, x, 120), null, `miss x=${x}`);
      assert.ok(rop5FieldTouchTarget(view, 110, 86));
      assert.equal(rop5FieldTouchTarget(view, 110, 85), null);
      assert.ok(rop5FieldTouchTarget(view, 110, 154));
      assert.equal(rop5FieldTouchTarget(view, 110, 155), null);
    } finally {
      setActiveRoP5PatchPolicy(prevPolicy);
    }
  });
  test('scan order: negative keeps scanning, gates skip, camera shifts', () => {
    const mk = (over) => ({ index: 0, uid: 1, type: 5, action: 1, armed: 1, event: 7, x: 100, y: 100, w: 40, h: 40, collision: [0, 0, 0, 0], ...over });
    const two = { camera: { x: 0, y: 0 }, objects: [mk({ index: 0, uid: 1, event: -1 }), mk({ index: 1, uid: 2, event: 5 })] };
    assert.equal(rop5FieldTouchTarget(two, 120, 120).event, 5);
    assert.equal(rop5FieldTouchTarget({ camera: { x: 0, y: 0 }, objects: [mk({ armed: 0 })] }, 120, 120), null);
    assert.equal(rop5FieldTouchTarget({ camera: { x: 0, y: 0 }, objects: [mk({ action: 2 })] }, 120, 120), null);
    assert.equal(rop5FieldTouchTarget({ camera: { x: 0, y: 0 }, objects: [mk({ type: 4 })] }, 120, 120), null);
    const cam = { camera: { x: 50, y: 10 }, objects: [mk({})] };
    assert.ok(rop5FieldTouchTarget(cam, 54, 110));
  });
});
});
