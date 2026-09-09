/** RoP4 per-scene image split: staged bytes prove out against the sources.
 *
 *  Proves `public/assets4/images/` (written by `scripts/rop4-stage.mjs`)
 *  against the SOURCES, never against itself: raw VFS record dumps under
 *  `.analysis/rop4/analysis/records/` decoded through the committed
 *  `decodeContainer`/`decodeChild`, plus the scene headers and room
 *  keyed image tables the grouping is built from. A missing record, a
 *  sha drift, or a count mismatch is a FAILURE, never a skip.
 *
 *  Covers (all tallies measured here, not quoted from a plan):
 *  - census: 742 containers / 2,713 children + 168 raw singles = 2,881
 *    children, every record exact-EOF (served files rebuild raw bytes;
 *    unreferenced records re-decoded here for their child counts).
 *  - coverage 2881/2881: 1,407 served children (540 records, exactly one
 *    asset file each: 386 scene-referenced + 65 bank-only +
 *    38 effect group + 51 ui group incl. the eight minimap pictures, the help illustration, and the cursor trio df1876..df1878) + 1,474 unreferenced children (370 records, every
 *    name listed in the staged manifest, none referenced by any scene,
 *    bank, UI or CG group). A move back to 537/1388/373/1493 would mean
 *    the cursor trio was unstaged again (a move back to 536/1387/374/1494
 *    would mean the help illustration was unstaged again).
 *    The UI group itself (`ui.json`, 51 records / 415 children — was 48/396 before the cursor trio joined, 47/395 before the help illustration df2131_0 joined via Help ctor @0x9f81c/@0x9f828, 39/387 before the eight minimap pictures joined) is proven
 *    in `tests/rop4-uiart.test.js`; here it is reconciled, not re-proven.
 *    The CG group (`cg.json`, 38 records / 169 children) is proven in
 *    `tests/rop4-cg.test.js`; here it is reconciled, not re-proven.
 *  - byte fidelity: EVERY served asset file rebuilds its raw VFS record
 *    exactly (header + palette + pixel bytes per child, container
 *    framing included).
 *  - transparency: staged transparentIndex == decoder measurement;
 *    staged expansion == `decodeChildToRgba` byte-for-byte (key-only
 *    alpha; black opaque); 4bpp nibble order pinned.
 *  - grouping == draw calls: for ALL 172 scenes AND all 138 staged
 *    banks (123 op80-targeted + 15 op80-unreached save-resumable;
 *    asset 436 padding unstaged), the manifest's asset set equals the
 *    `buildRoP4RoomDrawList` output — the room loads what it draws, and
 *    the renderer's draw-call contract is unchanged (format tag pinned,
 *    no edit to scene.js).
 *  - loader (`src/render/rop4/images.js`): scene groups + bank groups +
 *    pixels load, every draw call of the funnel rooms (0/48/163) and of
 *    bank 459 resolves, scene 287 fail-closes as a scene key,
 *    bad shapes throw.
 *  - sizes: staged total, per-scene min/median/max, per-bank
 *    min/median/max and the first-room payload re-measured from disk and
 *    equal to the manifest.
 *  - unknowns: scene 287 has no scene group (served as bank 459 instead);
 *    DrawGameOver's column choice resolves no file (its pixels df1499_0
 *    ride the UI group); UI wire-art / lock-container / orphan-SPR fenced.
 *
 *  Reads only: raw dumps, analysis manifest, staged public/assets4.
 *  Never opens/views an image: pixel evidence is structured numbers,
 *  dims, byte lengths and hashes only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  decodeContainer,
  decodeChild,
  decodeChildToRgba,
  childPixelIndex,
  TRANSPARENT_KEY_565,
} from '../src/render/rop4/image-codec.js';
import { decodeRoP4MapFile } from '../src/game/rop4/scene4.js';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import {
  buildRoP4RoomDrawList,
  ROP4_DRAWLIST_FORMAT,
} from '../src/render/rop4/scene.js';
import {
  loadSceneImageGroup,
  loadBankImageGroup,
  loadScenePixels,
  pixelAssetsForCall,
  nonPixelForCall,
  resolveCallPixels,
  expandStagedChild,
  stagedPixelIndex,
  sceneImageGroupUrl,
  scenePixelAssetUrl,
  sceneBgPixelAsset,
  bankAssetForOp80,
  bankImageGroupUrl,
  transparentKey,
  ROP4_IMAGE_ASSET_FORMAT,
  ROP4_SCENE_IMAGES_FORMAT,
  ROP4_BANK_IMAGES_FORMAT,
  ROP4_IMAGES_MANIFEST_FORMAT,
  ROP4_BANK_IMAGE_BASE,
} from '../src/render/rop4/images.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const A4 = path.join(ROOT, 'public', 'assets4');
const IMG = path.join(A4, 'images');
const SCENARIO_FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const OP80_TARGETS_FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'rop4-addressing', 'op80-targets.json');

assert.ok(fs.existsSync(R4MAN), 'RoP4 manifest absent although the corpus is declared present');
assert.ok(fs.existsSync(R4REC), 'RoP4 records dir absent although the corpus is declared present');
assert.ok(fs.existsSync(path.join(IMG, 'manifest.json')), 'staged images/manifest.json absent — run scripts/rop4-stage.mjs');
const analysis = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
assert.equal(analysis.records.length, 2206, 'manifest holds all 2,206 records');
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));
const stagedManifest = JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8'));

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** Raw record bytes; absence or size/sha drift is a FAILURE, never a skip. */
function readRaw(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} is not in the RoP4 manifest although the corpus declares it`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `${name} dump absent although the corpus declares it`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name}: dump size matches manifest`);
  assert.equal(sha256(bytes), rec.sha256, `${name}: dump sha256 matches manifest`);
  return bytes;
}

/** Disk fetchJson for the loader (staged JSON in, objects out). */
const fetchJson = async (url) => {
  assert.ok(url.startsWith('/assets4/'), `loader asked outside the pack: ${url}`);
  const p = path.join(ROOT, 'public', url.slice(1));
  assert.ok(fs.existsSync(p), `staged file absent for ${url} although the split declares it`);
  return JSON.parse(fs.readFileSync(p, 'utf8'));
};

/** Reference graph re-derived from scene headers + room keyed tables. */
function referenceGraph() {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO_FIXTURE, 'utf8')));
  assert.equal(scenario.sceneCount, 172, 'scenes 172/172');
  const refScenes = new Map();
  const sceneAssets = new Map();
  for (const [, scene] of scenario.byScene) {
    const mf = decodeRoP4MapFile(readRaw(`df${scene.header.mapFile}_0`), { name: `df${scene.header.mapFile}_0` });
    assert.equal(mf.exactEof, true, `map df${scene.header.mapFile}_0 exact EOF`);
    const pixel = new Set([`df${0x1e4 + scene.header.bg}_0`]);
    for (const e of mf.keyedA) pixel.add(`df${614 + e.f[0]}_0`);
    for (const e of mf.keyedB) pixel.add(`df${1262 + e[0]}_0`);
    for (const e of mf.keyedC) pixel.add(`df${1460 + e[0]}_0`);
    sceneAssets.set(scene.id, pixel);
    for (const a of pixel) {
      if (!refScenes.has(a)) refScenes.set(a, []);
      refScenes.get(a).push(scene.id);
    }
  }
  return { scenario, refScenes, sceneAssets };
}

/** Bank reference graph re-derived from op80 targets + bank headers.
 * Covers the 123 over-171 op80 targets AND the 15 save-only extras (zero
 * inbound op80 sites, but Continue-restorable mapIds with real LoadScene
 * chains — see scripts/rop4-stage.mjs BANK_EXTRA_ASSETS). Asset 436
 * (header-only padding) is asserted ABSENT, never smuggled in. */
const SAVE_ONLY_BANK_ASSETS = [
  368, 369, 376, 378, 382, 437,
  471, 472, 473, 474, 476, 477, 478, 479, 480,
];
function bankReferenceGraph(scenario) {
  const targets = JSON.parse(fs.readFileSync(OP80_TARGETS_FIXTURE, 'utf8'));
  assert.equal(targets.overDistinct.length, 123, 'op80 bank targets 123/123');
  assert.equal(SAVE_ONLY_BANK_ASSETS.length, 15, 'save-only bank extras 15/15');
  assert.ok(!SAVE_ONLY_BANK_ASSETS.includes(436), 'asset 436 padding stays unstaged');
  const wanted = [
    ...targets.overDistinct.map(({ target, asset }) => ({ target, asset })),
    ...SAVE_ONLY_BANK_ASSETS.map((asset) => ({ target: asset - 172, asset })),
  ];
  const bankAssets = new Map();
  const refBanks = new Map();
  for (const { target, asset } of wanted) {
    assert.equal(asset, 172 + target, `bank target ${target} -> asset 172+v`);
    const bank = scenario.bySystem.get(asset);
    assert.ok(bank, `system bank ${asset} in the scenario join`);
    const mf = decodeRoP4MapFile(readRaw(`df${bank.header.mapFile}_0`), { name: `df${bank.header.mapFile}_0` });
    assert.equal(mf.exactEof, true, `bank ${asset} map df${bank.header.mapFile}_0 exact EOF`);
    const pixel = new Set([`df${0x1e4 + bank.header.bg}_0`]);
    for (const e of mf.keyedA) pixel.add(`df${614 + e.f[0]}_0`);
    for (const e of mf.keyedB) pixel.add(`df${1262 + e[0]}_0`);
    for (const e of mf.keyedC) pixel.add(`df${1460 + e[0]}_0`);
    bankAssets.set(asset, { pixel, op80: target, header: bank.header });
    for (const a of pixel) {
      if (!refBanks.has(a)) refBanks.set(a, []);
      refBanks.get(a).push(asset);
    }
  }
  return { bankAssets, refBanks };
}

/* ------------------------------ census -------------------------------- */

test('rop4 images: staged census pins 742 / 2713 + 168 = 2881 exact-EOF', () => {
  assert.equal(stagedManifest.format, ROP4_IMAGES_MANIFEST_FORMAT);
  assert.deepEqual(
    [stagedManifest.census.containers, stagedManifest.census.containerChildren, stagedManifest.census.rawSingles,
      stagedManifest.census.totalChildren, stagedManifest.census.oggSkipped, stagedManifest.census.nonImageRecords],
    [742, 2713, 168, 2881, 87, 1209],
  );
  assert.equal(stagedManifest.coverage.total, '2881/2881');
});

/* ------------------------------ coverage ------------------------------- */

test('rop4 images: coverage 2881/2881 — 1407 served + 1474 listed unreferenced', () => {
  const { refScenes, scenario } = referenceGraph();
  const { bankAssets, refBanks } = bankReferenceGraph(scenario);
  assert.equal(refScenes.size, 386, 'scene-referenced image records 386/386');
  assert.equal(bankAssets.size, 138, 'bank groups 138/138');
  const union = new Set([...refScenes.keys(), ...refBanks.keys()]);
  assert.equal(union.size, 451, 'scene/bank served image records 451/451');
  const uiDoc = JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8'));
  assert.equal(uiDoc.assets.length, 51, 'UI served image records 51/51 (was 48; +3 cursor trio df1876..df1878; before that +8 minimap, +1 help illustration)');
  for (const a of uiDoc.assets) assert.ok(!union.has(a), `${a} served ONLY by the UI group`);
  const cgDoc = JSON.parse(fs.readFileSync(path.join(IMG, 'cg.json'), 'utf8'));
  assert.equal(cgDoc.assets.length, 38, 'CG effect-group records 38/38 (8 CG + 4 staged draw-arm gaps + the argrole-23 live gaps + 2 gauge strips + the df2120 select-timer digit strip)');
  for (const a of cgDoc.assets) assert.ok(!union.has(a) && !uiDoc.assets.includes(a), `${a} served ONLY by the CG group`);
  const all = new Set([...union, ...uiDoc.assets, ...cgDoc.assets]);
  assert.equal(all.size, 540, 'served image records 540/540 (move back to 537 = cursor staging reverted; 536 = help illustration reverted; 528 = minimap reverted; 527 = df2120 digit strip)');
  assert.equal(stagedManifest.coverage.servedRecords, 540);
  assert.equal(stagedManifest.coverage.servedChildren, 1407);
  // Every referenced record has exactly one staged asset file.
  let servedKids = 0;
  for (const name of all) {
    const p = path.join(IMG, `${name}.json`);
    assert.ok(fs.existsSync(p), `${name} served asset file on disk`);
    const doc = JSON.parse(fs.readFileSync(p, 'utf8'));
    assert.equal(doc.format, ROP4_IMAGE_ASSET_FORMAT, `${name} format`);
    assert.equal(doc.asset, name, `${name} self-names`);
    assert.equal(doc.children.length, doc.childCount, `${name} children == count`);
    servedKids += doc.childCount;
  }
  assert.equal(servedKids, 1407, 'served children 1407/1407 in exactly one file each (was 1388; +19 cursor children)');
  // Every manifest-listed unreferenced record re-decodes as an image here,
  // is genuinely unreferenced by scenes AND banks AND UI AND CG, and the
  // child counts sum exactly.
  const unref = stagedManifest.coverage.unreferenced;
  assert.equal(unref.length, 370, 'unreferenced records 370/370 (was 373; cursor trio staged out; before that 374/382)');
  assert.deepEqual([...unref].sort(), unref, 'unreferenced list sorted');
  assert.equal(new Set(unref).size, 370, 'unreferenced names unique');
  let unrefKids = 0;
  let unrefContainers = 0;
  let unrefRaw = 0;
  for (const name of unref) {
    assert.ok(!union.has(name), `${name} listed unreferenced but a scene or bank references it`);
    const bytes = readRaw(name);
    let framed = null;
    try {
      framed = decodeContainer(bytes, { name, decodeChildren: false });
    } catch {
      framed = null;
    }
    if (framed) {
      for (const c of framed.children) decodeChild(c.bytes, { name: `${name} child[${c.index}]` });
      unrefKids += framed.childCount;
      unrefContainers += 1;
      continue;
    }
    const k = decodeChild(bytes, { name: `${name}:raw` });
    assert.ok(k.kind.startsWith('gbm'), `${name} listed unreferenced but is not a GBM image`);
    unrefKids += 1;
    unrefRaw += 1;
  }
  assert.equal(unrefKids, 1474, 'unreferenced children 1474/1474 (was 1493; cursor trio staged out; before that 1502/1494)');
  assert.equal(stagedManifest.coverage.unreferencedChildren, 1474);
  assert.equal(servedKids + unrefKids, 2881, 'served + unreferenced = 2881/2881');
  // Kind totals reconcile with the codec census (742 / 2713 / 168).
  let servedContainers = 0;
  let servedRaw = 0;
  let servedContainerKids = 0;
  for (const name of all) {
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, `${name}.json`), 'utf8'));
    if (doc.kind === 'container') {
      servedContainers += 1;
      servedContainerKids += doc.childCount;
    } else {
      servedRaw += 1;
    }
  }
  assert.equal(servedContainers + unrefContainers, 742, 'containers 742/742');
  assert.equal(servedContainerKids + (unrefKids - unrefRaw), 2713, 'container children 2713/2713');
  assert.equal(servedRaw + unrefRaw, 168, 'raw singles 168/168');
});

/* ---------------------------- byte fidelity ---------------------------- */

function childRawBytes(staged, pixels) {
  // Rebuild the exact GBM child bytes: header + LE palette + pixel rows.
  const pal = staged.palette;
  const header = new Uint8Array(staged.headerBytes);
  if (staged.headerBytes === 8) {
    const bppFlag = staged.bpp | (staged.flag ? 0x40 : 0);
    header[0] = 0x80 | bppFlag;
    header[1] = 0xff;
    header[2] = staged.w & 0xff;
    header[3] = (staged.w >> 8) & 0xff;
    header[4] = staged.h & 0xff;
    header[5] = (staged.h >> 8) & 0xff;
    header[6] = staged.paletteCount & 0xff;
    header[7] = (staged.paletteCount >> 8) & 0xff;
  } else {
    header[0] = staged.bpp | (staged.flag ? 0x10 : 0);
    header[1] = staged.paletteCount;
    header[2] = staged.w & 0xff;
    header[3] = (staged.w >> 8) & 0xff;
    header[4] = staged.h & 0xff;
    header[5] = (staged.h >> 8) & 0xff;
  }
  const palBytes = new Uint8Array(pal.length * 2);
  for (let i = 0; i < pal.length; i += 1) {
    palBytes[2 * i] = pal[i] & 0xff;
    palBytes[2 * i + 1] = (pal[i] >> 8) & 0xff;
  }
  const out = new Uint8Array(staged.byteLength);
  out.set(header, 0);
  out.set(palBytes, staged.headerBytes);
  out.set(pixels, staged.headerBytes + pal.length * 2);
  return out;
}

test('rop4 images: EVERY served asset file rebuilds its raw VFS record exactly', () => {
  const { refScenes, scenario } = referenceGraph();
  const { refBanks } = bankReferenceGraph(scenario);
  const union = new Set([...refScenes.keys(), ...refBanks.keys()]);
  const uiDoc = JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8'));
  for (const a of uiDoc.assets) union.add(a);
  const cgDoc = JSON.parse(fs.readFileSync(path.join(IMG, 'cg.json'), 'utf8'));
  for (const a of cgDoc.assets) union.add(a);
  assert.equal(union.size, 540);
  let checked = 0;
  let checkedKids = 0;
  for (const name of union) {
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, `${name}.json`), 'utf8'));
    const raw = readRaw(name);
    const rec = byName.get(name);
    assert.deepEqual(doc.record, { index: rec.index, hash: rec.hash, size: rec.size, sha256: rec.sha256 },
      `${name} record provenance`);
    const rebuilt = [];
    for (const staged of doc.children) {
      const pixels = Buffer.from(staged.pixelsB64, 'base64');
      assert.equal(pixels.length, staged.stride * staged.h, `${name}#${staged.index} pixel bytes == stride*h`);
      const childBytes = childRawBytes(staged, pixels);
      assert.equal(childBytes.length, staged.byteLength, `${name}#${staged.index} byteLength`);
      // The rebuilt child must decode to the same dims the decoder measures.
      const fresh = decodeChild(childBytes, { name: `${name}#${staged.index}` });
      assert.deepEqual([fresh.w, fresh.h, fresh.bpp, fresh.flag, fresh.paletteCount, fresh.transparentIndex],
        [staged.w, staged.h, staged.bpp, staged.flag, staged.paletteCount, staged.transparentIndex],
        `${name}#${staged.index} staged == fresh decode`);
      assert.deepEqual([...fresh.palette], staged.palette, `${name}#${staged.index} palette == fresh`);
      rebuilt.push(childBytes);
      checkedKids += 1;
    }
    let expected;
    if (doc.kind === 'container') {
      const parts = [new Uint8Array(4)];
      parts[0][0] = doc.childCount & 0xff;
      parts[0][1] = (doc.childCount >> 8) & 0xff;
      parts[0][2] = (doc.childCount >> 16) & 0xff;
      parts[0][3] = (doc.childCount >> 24) & 0xff;
      for (const childBytes of rebuilt) {
        const len = new Uint8Array(4);
        len[0] = childBytes.length & 0xff;
        len[1] = (childBytes.length >> 8) & 0xff;
        len[2] = (childBytes.length >> 16) & 0xff;
        len[3] = (childBytes.length >> 24) & 0xff;
        parts.push(len, childBytes);
      }
      expected = Buffer.concat(parts.map((u) => Buffer.from(u)));
    } else {
      assert.equal(rebuilt.length, 1, `${name} raw-single holds one child`);
      expected = Buffer.from(rebuilt[0]);
    }
    assert.equal(expected.length, raw.length, `${name} rebuilt length == raw`);
    assert.equal(expected.toString('hex'), Buffer.from(raw).toString('hex'), `${name} staged bytes == raw VFS bytes`);
    checked += 1;
  }
  assert.equal(checked, 540, 'byte-exact asset files 540/540 (was 537; cursor trio rebuild byte-exact too)');
  assert.equal(checkedKids, 1407, 'byte-exact children 1407/1407 (was 1388; +19 cursor children)');
});

/* ---------------------------- transparency ----------------------------- */

test('rop4 images: transparency is the 0xF81F key — staged expansion == decoder RGBA', () => {
  assert.equal(transparentKey(), TRANSPARENT_KEY_565);
  assert.equal(TRANSPARENT_KEY_565, 0xf81f);
  // Served assets spanning 8bpp keyless, 8bpp keyed, 4bpp key-at-0.
  const samples = [
    { asset: 'df524_0', child: 0 }, // scene 0 bg 400x240 8bpp, no key: black opaque
    { asset: 'df484_0', child: 0 }, // scene 1 bg 324x240 8bpp, no key
  ];
  // Plus the first served 4bpp keyed child found on disk (key position varies).
  const { refScenes } = referenceGraph();
  let keyed4 = null;
  for (const name of refScenes.keys()) {
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, `${name}.json`), 'utf8'));
    const hit = doc.children.find((c) => c.bpp === 4 && c.transparentIndex >= 0);
    if (hit) {
      keyed4 = { asset: name, child: hit.index };
      break;
    }
  }
  assert.ok(keyed4, 'a served 4bpp keyed child exists');
  samples.push(keyed4);
  for (const { asset, child } of samples) {
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, `${asset}.json`), 'utf8'));
    const staged = doc.children.find((c) => c.index === child);
    assert.ok(staged, `${asset}#${child} staged`);
    const raw = readRaw(asset);
    let decoded;
    try {
      decoded = decodeContainer(raw, { name: asset }).children[staged.index].child;
    } catch {
      decoded = decodeChild(raw, { name: asset });
    }
    assert.equal(staged.transparentIndex, decoded.transparentIndex, `${asset}#${child} key index == decoder`);
    // Pixel indices agree (4bpp high-nibble-first included).
    for (const [x, y] of [[0, 0], [decoded.w - 1, 0], [0, decoded.h - 1], [decoded.w - 1, decoded.h - 1]]) {
      assert.equal(stagedPixelIndex(staged, x, y), childPixelIndex(decoded, x, y),
        `${asset}#${child} index (${x},${y})`);
    }
    const fromStaged = expandStagedChild(staged);
    const fromDecoder = decodeChildToRgba(decoded);
    assert.equal(fromStaged.length, fromDecoder.length, `${asset}#${child} RGBA length`);
    assert.deepEqual(Buffer.from(fromStaged), Buffer.from(fromDecoder), `${asset}#${child} staged RGBA == decoder RGBA`);
  }
  // Black-is-opaque on a keyless bg: pixel (0,0) is palette 0 == 0x0000.
  const bg = JSON.parse(fs.readFileSync(path.join(IMG, 'df484_0.json'), 'utf8'));
  assert.equal(bg.children[0].transparentIndex, -1, 'df484_0 carries no key');
  assert.equal(bg.children[0].palette[0], 0x0000, 'df484_0 palette[0] is black');
  const rgba = expandStagedChild(bg.children[0]);
  assert.deepEqual([rgba[0], rgba[1], rgba[2], rgba[3]], [0, 0, 0, 255], 'black pixel opaque');
  // Keyed pixel is transparent: first pixel of the 4bpp keyed sample.
  const kd = JSON.parse(fs.readFileSync(path.join(IMG, `${keyed4.asset}.json`), 'utf8'));
  const ks = kd.children.find((c) => c.index === keyed4.child);
  const kx = stagedPixelIndex(ks, 0, 0);
  if (kx === ks.transparentIndex) {
    assert.equal(expandStagedChild(ks)[3], 0, `${keyed4.asset}#${keyed4.child} key pixel transparent`);
  }
});

/* ------------------------- grouping == draw calls ----------------------- */

test('rop4 images: all 172 scene manifests match the renderer draw-call pixels', () => {
  const { scenario, sceneAssets } = referenceGraph();
  assert.equal(scenario.byScene.size, 172);
  for (const [id, scene] of scenario.byScene) {
    const group = JSON.parse(fs.readFileSync(path.join(IMG, `scene_${id}.json`), 'utf8'));
    assert.equal(group.format, ROP4_SCENE_IMAGES_FORMAT, `scene ${id} format`);
    assert.equal(group.scene, id, `scene ${id} self-names`);
    assert.equal(group.mapFile, scene.header.mapFile, `scene ${id} mapFile`);
    assert.equal(group.bgAsset, `df${0x1e4 + scene.header.bg}_0`, `scene ${id} bg asset`);
    assert.deepEqual([...group.assets].sort(), [...sceneAssets.get(id)].sort(), `scene ${id} manifest == reference graph`);
    // The renderer's draw calls (contract unchanged) need exactly these pixels.
    const mf = decodeRoP4MapFile(readRaw(`df${scene.header.mapFile}_0`), { name: `df${scene.header.mapFile}_0` });
    const bgRaw = readRaw(group.bgAsset);
    let bg;
    try {
      bg = decodeContainer(bgRaw, { name: group.bgAsset }).children[0].child;
    } catch {
      bg = decodeChild(bgRaw, { name: group.bgAsset });
    }
    const list = buildRoP4RoomDrawList({
      scene: { id, mapFile: scene.header.mapFile, bgm: scene.header.bgm, entry: scene.header.entry, bg: scene.header.bg },
      mapFile: mf,
      bg: { asset: group.bgAsset, w: bg.w, h: bg.h, bpp: bg.bpp },
    });
    assert.equal(list.format, ROP4_DRAWLIST_FORMAT, `scene ${id} draw-list contract unchanged`);
    const needed = new Set();
    const dataNames = new Set();
    for (const call of list.calls) {
      for (const a of pixelAssetsForCall(call)) needed.add(a);
      for (const a of nonPixelForCall(call)) dataNames.add(a);
    }
    assert.deepEqual([...needed].sort(), [...group.assets].sort(),
      `scene ${id}: room loads exactly what it draws (${needed.size} pixel assets)`);
    assert.ok([...dataNames].every((a) => group.nonPixel.includes(a)),
      `scene ${id}: sprite-def data names listed as non-pixel`);
  }
  // Scene 0 spot: background only.
  const s0 = JSON.parse(fs.readFileSync(path.join(IMG, 'scene_0.json'), 'utf8'));
  assert.deepEqual(s0.assets, ['df524_0'], 'scene 0 loads only its bg');
});

test('rop4 images: all 138 bank manifests match the renderer draw-call pixels', () => {
  const { scenario } = referenceGraph();
  const { bankAssets } = bankReferenceGraph(scenario);
  assert.equal(bankAssets.size, 138);
  for (const [asset, { pixel, op80, header }] of bankAssets) {
    const group = JSON.parse(fs.readFileSync(path.join(IMG, `bank_${asset}.json`), 'utf8'));
    assert.equal(group.format, ROP4_BANK_IMAGES_FORMAT, `bank ${asset} format`);
    assert.equal(group.asset, asset, `bank ${asset} self-names`);
    assert.equal(group.op80, op80, `bank ${asset} op80 == asset - 172`);
    assert.equal(group.mapFile, header.mapFile, `bank ${asset} mapFile`);
    assert.equal(group.bgAsset, `df${0x1e4 + header.bg}_0`, `bank ${asset} bg asset`);
    assert.deepEqual([...group.assets].sort(), [...pixel].sort(), `bank ${asset} manifest == reference graph`);
    // The renderer's draw calls (contract unchanged; system rooms carry a
    // null scene id) need exactly these pixels.
    const mf = decodeRoP4MapFile(readRaw(`df${header.mapFile}_0`), { name: `df${header.mapFile}_0` });
    const bgRaw = readRaw(group.bgAsset);
    let bg;
    try {
      bg = decodeContainer(bgRaw, { name: group.bgAsset }).children[0].child;
    } catch {
      bg = decodeChild(bgRaw, { name: group.bgAsset });
    }
    const list = buildRoP4RoomDrawList({
      scene: { id: null, mapFile: header.mapFile, bgm: header.bgm, entry: header.entry, bg: header.bg },
      mapFile: mf,
      bg: { asset: group.bgAsset, w: bg.w, h: bg.h, bpp: bg.bpp },
    });
    assert.equal(list.format, ROP4_DRAWLIST_FORMAT, `bank ${asset} draw-list contract unchanged`);
    const needed = new Set();
    const dataNames = new Set();
    for (const call of list.calls) {
      for (const a of pixelAssetsForCall(call)) needed.add(a);
      for (const a of nonPixelForCall(call)) dataNames.add(a);
    }
    assert.deepEqual([...needed].sort(), [...group.assets].sort(),
      `bank ${asset}: room loads exactly what it draws (${needed.size} pixel assets)`);
    assert.ok([...dataNames].every((a) => group.nonPixel.includes(a)),
      `bank ${asset}: sprite-def data names listed as non-pixel`);
  }
  // Bank 459 spot (scene 48 F1 op80 v287): bg 527 + one ncolAni sprite.
  const b459 = JSON.parse(fs.readFileSync(path.join(IMG, 'bank_459.json'), 'utf8'));
  assert.deepEqual(b459.assets, ['df1333_0', 'df527_0'], 'bank 459 loads its bg + map-167 sprite');
  assert.equal(b459.bgAsset, 'df527_0', 'bank 459 bg asset 527 (bg 43)');
  assert.equal(b459.mapFile, 167, 'bank 459 map file 167');
  // Save-only spot (bank 368, op80 v196, zero inbound sites): same
  // LoadScene chain shape, served because a Continue can land in it.
  const b368 = JSON.parse(fs.readFileSync(path.join(IMG, 'bank_368.json'), 'utf8'));
  assert.equal(b368.format, ROP4_BANK_IMAGES_FORMAT, 'bank 368 format');
  assert.equal(b368.op80, 196, 'bank 368 op80 == asset - 172');
  assert.equal(b368.bgAsset, 'df521_0', 'bank 368 bg asset 521 (bg 37)');
  assert.equal(b368.mapFile, 151, 'bank 368 map file 151');
  assert.ok(b368.assets.includes('df521_0'), 'bank 368 loads its bg');
  // Asset 436 padding has no group file — fail-closed, never a blank room.
  assert.ok(!fs.existsSync(path.join(IMG, 'bank_436.json')), 'no bank_436.json on disk — padding, not a room');
});

test('rop4 images: background-width census — 164 narrow, 6 exact, 2 wide', () => {
  // Dims only (staged child headers), never pixels. A placement rule that
  // works for scene 163's 324-wide bg must also hold for the other 163
  // narrow rooms and the 2 rooms wider than the playfield.
  const widths = new Map();
  for (let id = 0; id <= 171; id += 1) {
    const group = JSON.parse(fs.readFileSync(path.join(IMG, `scene_${id}.json`), 'utf8'));
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, `${group.bgAsset}.json`), 'utf8'));
    const child = doc.children[0];
    assert.equal(child.h, 240, `scene ${id} bg height 240`);
    widths.set(child.w, (widths.get(child.w) ?? 0) + 1);
  }
  assert.deepEqual([...widths.entries()].sort((a, b) => a[0] - b[0]),
    [[324, 158], [360, 3], [399, 3], [400, 6], [421, 2]]);
  const narrow = [...widths.entries()].filter(([w]) => w < 400).reduce((n, [, c]) => n + c, 0);
  const exact = widths.get(400) ?? 0;
  const wide = [...widths.entries()].filter(([w]) => w > 400).reduce((n, [, c]) => n + c, 0);
  assert.equal(narrow, 164, 'backgrounds narrower than the 400-wide playfield');
  assert.equal(exact, 6, 'backgrounds exactly 400 wide');
  assert.equal(wide, 2, 'backgrounds wider than the playfield');
  assert.equal(narrow + exact + wide, 172, 'census covers all 172 rooms');
});

/* -------------------------------- loader ------------------------------- */

test('rop4 images: loader resolves bank 459 (op80 v287) without touching the draw contract', async () => {
  assert.equal(ROP4_BANK_IMAGE_BASE, 172);
  assert.equal(bankAssetForOp80(287), 459, 'op80 v287 -> bank asset 459');
  assert.equal(bankAssetForOp80(172), 344, 'op80 v172 -> bank asset 344');
  assert.equal(bankAssetForOp80(310), 482, 'op80 v310 -> bank asset 482');
  assert.throws(() => bankAssetForOp80(171), /C-band bank operand/);
  assert.throws(() => bankAssetForOp80(311), /C-band bank operand/);
  assert.equal(bankImageGroupUrl(459), '/assets4/images/bank_459.json');
  assert.throws(() => bankImageGroupUrl(343), /C band/);
  assert.throws(() => bankImageGroupUrl(483), /C band/);
  const group = await loadBankImageGroup(fetchJson, 459);
  assert.equal(group.asset, 459);
  assert.equal(group.op80, 287);
  assert.equal(group.bgAsset, 'df527_0');
  assert.deepEqual([...group.assets].sort(), ['df1333_0', 'df527_0']);
  const pixels = await loadScenePixels(fetchJson, group);
  assert.equal(pixels.size, group.assets.length, `bank 459 pixel files ${pixels.size}/${group.assets.length}`);
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO_FIXTURE, 'utf8')));
  const bank = scenario.bySystem.get(459);
  assert.equal(bank.header.mapFile, 167);
  assert.equal(bank.header.bg, 43);
  const mf = decodeRoP4MapFile(readRaw(`df${bank.header.mapFile}_0`), { name: `df${bank.header.mapFile}_0` });
  const bgRaw = readRaw(group.bgAsset);
  let bg;
  try {
    bg = decodeContainer(bgRaw, { name: group.bgAsset }).children[0].child;
  } catch {
    bg = decodeChild(bgRaw, { name: group.bgAsset });
  }
  const list = buildRoP4RoomDrawList({
    scene: { id: null, mapFile: bank.header.mapFile, bgm: bank.header.bgm, entry: bank.header.entry, bg: bank.header.bg },
    mapFile: mf,
    bg: { asset: group.bgAsset, w: bg.w, h: bg.h, bpp: bg.bpp },
  });
  let resolved = 0;
  for (const call of list.calls) {
    const frames = resolveCallPixels(call, pixels);
    if (call.kind === 'hotspot') assert.equal(frames.length, 0, 'bank 459 hotspot resolves no pixels');
    else assert.ok(frames.length >= 1, `bank 459 ${call.kind} resolves frames`);
    resolved += 1;
  }
  assert.equal(resolved, list.calls.length, `bank 459 calls resolved ${resolved}/${list.calls.length}`);
  assert.equal(list.calls[0].kind, 'background');
  assert.equal(list.calls[0].asset, 'df527_0');
});

test('rop4 images: loader resolves funnel rooms without touching the draw contract', async () => {
  for (const sceneId of [0, 48, 163]) {
    const group = await loadSceneImageGroup(fetchJson, sceneId);
    assert.equal(group.scene, sceneId);
    const pixels = await loadScenePixels(fetchJson, group);
    assert.equal(pixels.size, group.assets.length, `scene ${sceneId} pixel files ${pixels.size}/${group.assets.length}`);
    const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO_FIXTURE, 'utf8')));
    const scene = scenario.byScene.get(sceneId);
    const mf = decodeRoP4MapFile(readRaw(`df${scene.header.mapFile}_0`), { name: `df${scene.header.mapFile}_0` });
    const bgRaw = readRaw(group.bgAsset);
    let bg;
    try {
      bg = decodeContainer(bgRaw, { name: group.bgAsset }).children[0].child;
    } catch {
      bg = decodeChild(bgRaw, { name: group.bgAsset });
    }
    const list = buildRoP4RoomDrawList({
      scene: { id: sceneId, mapFile: scene.header.mapFile, bgm: scene.header.bgm, entry: scene.header.entry, bg: scene.header.bg },
      mapFile: mf,
      bg: { asset: group.bgAsset, w: bg.w, h: bg.h, bpp: bg.bpp },
    });
    let resolved = 0;
    for (const call of list.calls) {
      const frames = resolveCallPixels(call, pixels);
      if (call.kind === 'hotspot') assert.equal(frames.length, 0, `scene ${sceneId} hotspot resolves no pixels`);
      else assert.ok(frames.length >= 1, `scene ${sceneId} ${call.kind} resolves frames`);
      resolved += 1;
    }
    assert.equal(resolved, list.calls.length, `scene ${sceneId} calls resolved ${resolved}/${list.calls.length}`);
  }
  // URL helpers + bg helper mirror the native bindings.
  assert.equal(sceneImageGroupUrl(0), '/assets4/images/scene_0.json');
  assert.equal(scenePixelAssetUrl('df524_0'), '/assets4/images/df524_0.json');
  assert.equal(sceneBgPixelAsset(40), 'df524_0');
  assert.equal(sceneBgPixelAsset(0), 'df484_0');
});

test('rop4 images: loader fail-closed — scene 287, bank range, bad shapes, missing pixels', async () => {
  await assert.rejects(loadSceneImageGroup(fetchJson, 287), /outside 0\.\.171/,
    'scene 287 (scene 48 F1 op80 target) has no SCENE group and fail-closes');
  assert.ok(!fs.existsSync(path.join(IMG, 'scene_287.json')), 'no scene_287.json on disk — not invented');
  // The same target resolves through the bank path instead.
  assert.equal(bankAssetForOp80(287), 459);
  const bank459 = await loadBankImageGroup(fetchJson, 459);
  assert.equal(bank459.bgAsset, 'df527_0');
  await assert.rejects(loadBankImageGroup(fetchJson, 343), /C band/,
    'bank asset below C band fail-closes');
  await assert.rejects(loadBankImageGroup(fetchJson, 483), /C band/,
    'bank asset above C band fail-closes');
  await assert.rejects(loadBankImageGroup(fetchJson, 459.5), /integer/);
  await assert.rejects(loadBankImageGroup(null, 459), /fetchJson/);
  const real459 = await fetchJson('/assets4/images/bank_459.json');
  await assert.rejects(
    loadBankImageGroup(async () => real459, 460),
    /answers for bank/,
    'bank group answering for the wrong asset fail-closes');
  await assert.rejects(
    loadBankImageGroup(async () => ({ ...real459, format: 'nope' }), 459),
    /format/,
    'bank group with a foreign format fail-closes');
  assert.throws(() => sceneImageGroupUrl(172), /outside/);
  assert.throws(() => scenePixelAssetUrl('df524'), /df<id>_0/);
  assert.throws(() => scenePixelAssetUrl('../manifest'), /df<id>_0/);
  await assert.rejects(loadSceneImageGroup(fetchJson, 0.5), /integer/);
  await assert.rejects(loadSceneImageGroup(null, 0), /fetchJson/);
  await assert.rejects(loadScenePixels(fetchJson, { assets: ['df524_0', 'dfNOPE_0'] }), /df<id>_0|absent/,
    'unknown pixel asset fail-closes');
  const group = await loadSceneImageGroup(fetchJson, 0);
  const pixels = await loadScenePixels(fetchJson, group);
  assert.throws(() => resolveCallPixels({ kind: 'sprite', imgAsset: 'df999_0' }, pixels), /not loaded/);
  assert.throws(() => resolveCallPixels({ kind: 'nope' }, pixels), /unknown draw-call kind/);
  assert.throws(() => pixelAssetsForCall(null), /object/);
  assert.deepEqual(nonPixelForCall({ kind: 'hotspot' }), []);
  assert.throws(() => expandStagedChild({ w: 0, h: 1, bpp: 8, paletteCount: 1, palette: [0], transparentIndex: -1, stride: 1, pixelsB64: 'AA==' }), /bad dims/);
  assert.throws(() => stagedPixelIndex({ w: 2, h: 2, bpp: 8, paletteCount: 1, palette: [0], transparentIndex: -1, stride: 2, pixelsB64: 'AAAA' }, 2, 0), /outside/);
});

/* -------------------------------- sizes -------------------------------- */

test('rop4 images: sizes re-measured from disk equal the manifest', () => {
  const sizeOf = (p) => fs.statSync(p).size;
  const assetFiles = readdirAssets();
  assert.equal(assetFiles.length, 540, 'served asset files 540/540 (was 537; the cursor trio df1876..df1878 staged in)');
  let assetTotal = 0;
  for (const name of assetFiles) {
    assetTotal += sizeOf(path.join(IMG, name));
  }
  let sceneTotal = 0;
  const payloads = [];
  for (const row of stagedManifest.scenes) {
    const group = JSON.parse(fs.readFileSync(path.join(IMG, `scene_${row.scene}.json`), 'utf8'));
    let bytes = sizeOf(path.join(IMG, `scene_${row.scene}.json`));
    for (const a of group.assets) bytes += sizeOf(path.join(IMG, `${a}.json`));
    assert.equal(bytes, row.bytes, `scene ${row.scene} payload == manifest`);
    sceneTotal += 0;
    payloads.push({ scene: row.scene, assets: group.assets.length, bytes });
  }
  void sceneTotal;
  payloads.sort((a, b) => a.bytes - b.bytes);
  const median = payloads[Math.floor(payloads.length / 2)];
  assert.deepEqual(stagedManifest.sizes.perScene.min, payloads[0], 'per-scene min == disk');
  assert.deepEqual(stagedManifest.sizes.perScene.median, median, 'per-scene median == disk');
  assert.deepEqual(stagedManifest.sizes.perScene.max, payloads[payloads.length - 1], 'per-scene max == disk');
  const firstRoom = payloads.find((p) => p.scene === 0);
  assert.deepEqual(stagedManifest.sizes.firstRoom, firstRoom, 'first-room payload == disk');
  // Bank payloads re-measured the same way.
  assert.equal(stagedManifest.banks.length, 138, 'bank rows 138/138');
  const bankPayloads = [];
  for (const row of stagedManifest.banks) {
    const group = JSON.parse(fs.readFileSync(path.join(IMG, `bank_${row.bank}.json`), 'utf8'));
    assert.equal(group.format, ROP4_BANK_IMAGES_FORMAT, `bank ${row.bank} format`);
    let bytes = sizeOf(path.join(IMG, `bank_${row.bank}.json`));
    for (const a of group.assets) bytes += sizeOf(path.join(IMG, `${a}.json`));
    assert.equal(bytes, row.bytes, `bank ${row.bank} payload == manifest`);
    bankPayloads.push({ bank: row.bank, op80: row.op80, assets: group.assets.length, bytes });
  }
  bankPayloads.sort((a, b) => a.bytes - b.bytes);
  const bankMedian = bankPayloads[Math.floor(bankPayloads.length / 2)];
  assert.deepEqual(stagedManifest.sizes.perBank.min, bankPayloads[0], 'per-bank min == disk');
  assert.deepEqual(stagedManifest.sizes.perBank.median, bankMedian, 'per-bank median == disk');
  assert.deepEqual(stagedManifest.sizes.perBank.max, bankPayloads[bankPayloads.length - 1], 'per-bank max == disk');
  assert.deepEqual(stagedManifest.sizes.firstBank, bankPayloads.find((p) => p.bank === 459), 'bank-459 payload == disk');
  const manifestBytes = sizeOf(path.join(IMG, 'manifest.json'));
  let sceneFilesBytes = 0;
  for (let id = 0; id <= 171; id += 1) sceneFilesBytes += sizeOf(path.join(IMG, `scene_${id}.json`));
  let bankFilesBytes = 0;
  for (const row of stagedManifest.banks) bankFilesBytes += sizeOf(path.join(IMG, `bank_${row.bank}.json`));
  const uiBytes = sizeOf(path.join(IMG, 'ui.json'));
  const cgBytes = sizeOf(path.join(IMG, 'cg.json'));
  assert.equal(stagedManifest.sizes.stagedImagesBytes + manifestBytes, assetTotal + sceneFilesBytes + bankFilesBytes + uiBytes + cgBytes + manifestBytes,
    'staged total reconciles with disk');
  // UI growth is measured, not free: the cap moves 12 -> 13 MB with the
  // UI-auto resolution's +197 staged children as the cited cause; the CG
  // group adds a further +32 children (+357,414 B total) as its own cited
  // cause; the argrole-23 staging adds +106 children (+2,588,135 B measured)
  // and moves the cap 13 -> 16 MB as its own cited cause. A move back under
  // 13,287,732 would mean the argrole-23 staging was reverted and
  // twenty-three reachable-play images paint nothing again (and a move back
  // under 12,772,002 would mean the CG group was unstaged again).
  assert.ok(stagedManifest.sizes.stagedImagesBytes < 16 * 1048576, 'staged images under 16 MB on disk');
  assert.ok(firstRoom.bytes < 200 * 1024, 'first-room payload under 200 KB');
});

function readdirAssets() {
  return fs.readdirSync(IMG).filter((f) => f.startsWith('df') && f.endsWith('.json'));
}

/* -------------------------------- unknowns ------------------------------ */

test('rop4 images: open questions fenced — scene 287 as scene key, DrawGameOver, UI, CG', () => {
  assert.equal(stagedManifest.unknowns.length, 9, 'nine fenced unknowns (2 room + 3 UI + 2 bank-group + 2 CG)');
  assert.ok(stagedManifest.unknowns[0].includes('287'), 'scene-287-as-scene-key addressing fenced');
  assert.ok(stagedManifest.unknowns[1].toLowerCase().includes('drawgameover'), 'DrawGameOver columns UNKNOWN');
  assert.ok(stagedManifest.unknowns[2].includes('UNKNOWN-ui-wire-art-RESOLVED'), 'UI wire-art namespace resolved');
  assert.ok(stagedManifest.unknowns[3].includes('436'), 'asset-436 padding fenced (stays unstaged)');
  assert.ok(stagedManifest.unknowns[4].includes('save-only'), 'save-only banks fenced (staged, why cited)');
  assert.ok(stagedManifest.unknowns[5].includes('UNKNOWN-lock-strips-RESOLVED'), 'lock container conflict resolved');
  assert.ok(stagedManifest.unknowns[6].includes('UNKNOWN-synchro-fx-RESOLVED'), 'orphan ids resolved (2181 stays open)');
  assert.ok(stagedManifest.unknowns[7].includes('UNKNOWN-effect-cg-STAGED'), 'reachable effect CG staged (why cited)');
  assert.ok(stagedManifest.unknowns[8].includes('UNKNOWN-large-cg-7'), '7 unknown-loader CG fenced (left alone)');
  // The split serves room pixels only: no staged file claims an ending overlay.
  for (const name of readdirAssets()) {
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, name), 'utf8'));
    assert.ok(!JSON.stringify(doc).toLowerCase().includes('drawgameover'), `${name} claims no DrawGameOver column`);
  }
  // Scene manifests cover 0..171 exactly — 287 is not smuggled in; the
  // bank manifests cover the 138 staged C-band assets (123 op80-targeted
  // + 15 save-only) instead. Asset 436 padding is absent from both.
  const ids = stagedManifest.scenes.map((r) => r.scene).sort((a, b) => a - b);
  assert.equal(ids.length, 172, 'scene rows 172/172');
  assert.deepEqual([ids[0], ids[ids.length - 1]], [0, 171]);
  assert.ok(!ids.includes(287), 'scene 287 absent from the scene split');
  const bankIds = stagedManifest.banks.map((r) => r.bank).sort((a, b) => a - b);
  assert.equal(bankIds.length, 138, 'bank rows 138/138');
  assert.ok(bankIds.includes(459), 'bank 459 served (op80 v287)');
  assert.ok(bankIds.includes(368), 'bank 368 served (save-only v196)');
  assert.ok(!bankIds.includes(436), 'bank 436 absent (padding, not a room)');
  assert.ok(bankIds.every((a) => a >= 344 && a <= 482), 'bank rows stay inside C band 344..482');
  assert.ok(fs.existsSync(path.join(IMG, 'bank_459.json')), 'bank_459.json on disk');
  assert.ok(!fs.existsSync(path.join(IMG, 'bank_436.json')), 'bank_436.json absent on disk');
  // Every bank row's op80 satisfies asset = 172 + op80.
  for (const row of stagedManifest.banks) {
    assert.equal(row.bank, 172 + row.op80, `bank ${row.bank} == 172 + op80 ${row.op80}`);
  }
});
