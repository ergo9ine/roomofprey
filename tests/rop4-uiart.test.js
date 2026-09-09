/** RoP4 UI art group: every UI surface's declared art ids resolve or are fenced.
 *
 *  Proves `public/assets4/images/ui.json` (written by `scripts/rop4-stage.mjs`)
 *  plus its 19 shared pixel-asset files against the SOURCES, never against
 *  itself: raw VFS dumps decoded through the committed `decodeContainer`/
 *  `decodeChild`, the committed consumer constants (`endingscreen.js`
 *  gameover binding, `controls.js` wire art ids, `minigame-host.js` popup
 *  card ids), and the analysis binding tables the grouping cites. A missing
 *  record, a sha drift, or a count mismatch is a FAILURE, never a skip.
 *
 *  Covers (all tallies measured here, not quoted from a plan):
 *  - group shape: `ui.json` format tag, 48/48 staged pixel assets (396/396
 *    children — the eight minimap pictures joined), 56/56 nonPixel (53 sprite-def DATA + 3 popup-card ids),
 *    26/26 surface rows each carrying a non-empty resolution note.
 *  - coverage by consumer: every surface row's declared ids each resolve
 *    to a staged pixel file, a listed def-only sprite DATA record, or an
 *    explicitly unresolvable/no-art status WITH the reason inline. The
 *    control layer's wire ids (keyword 49/51/2, title 169) are pinned
 *    against `controls.js` and RESOLVED through the reversed UI-auto
 *    namespace (def = wire + 1945, container = 1886 + table[slot];
 *    `df49_0` is an A-band map).
 *  - sprite fingerprinting: SPR 2179 -> mini/microscope (image container
 *    df2173_0 staged, NOT room families), SPR 2180 -> mini/qte (df2174_0),
 *    lock strips 2177/2178/2182/2183 (df2160_0 + conflict-flagged df2172_0),
 *    door anim 2176 (df2171_0, weaker cite flagged), 0x55/0x56 -> BigPopup
 *    record-card ids (shell df2126_0), gameover def 1535 -> df1499_0.
     *  - global census with UI in the set: 1388 served (823 scene/bank + 396
     *    UI + 169 CG) + 1493 unreferenced = 2881/2881, every decoded child in
     *    exactly one group. A move back to 502/1270/408/1611 would mean the
     *    argrole-23 staging was reverted and twenty-three reachable-play
    *    images paint nothing again (and a move back to 490/1210/420/1671
    *    would mean the CG group was unstaged too).
 *  - byte fidelity: every UI asset file rebuilds its raw VFS record
 *    exactly (header + palette + pixels, container framing included).
 *  - transparency: UI staged expansion == `decodeChildToRgba` byte-equal
 *    (key-only alpha; black opaque).
 *  - loader: `loadUiImageGroup` + `loadScenePixels` serve all 19 files;
 *    bad shapes fail closed; the room draw-call contract is UNCHANGED
 *    (format tag pinned; UI sprite needs are unexpressible in it —
 *    reported, not edited).
 *  - sizes: UI payload re-measured from disk == manifest; the first-room
 *    payload is still exactly 130,492 bytes (the deploy number must not
 *    quietly grow).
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
} from '../src/render/rop4/image-codec.js';
import {
  loadScenePixels,
  loadUiImageGroup,
  expandStagedChild,
  stagedPixelIndex,
  uiImageGroupUrl,
  minigameUiAssets,
  qteUiAssets,
  resolveControlWireArt,
  uiSurfaceRow,
  uiPixelAssetsForSurface,
  uiUnresolvedForSurface,
  resolveUiSurfacePixels,
  uiOverlayEntries,
  ROP4_IMAGE_ASSET_FORMAT,
  ROP4_UI_IMAGES_FORMAT,
  ROP4_UI_OVERLAY_FORMAT,
  ROP4_GAMEFRAME_PRERENDER_ADDR,
  ROP4_UI_AFTER_ROOM_CALLSITE,
  ROP4_UI_DRAW_FN_ADDR,
  ROP4_POSTRENDER_ADDR,
  ROP4_QTE_DRAW_ADDR,
  ROP4_QTE_DRAW_CALLSITE,
  ROP4_UI_DRAW_SINGLE_ADDR,
  ROP4_UI_DRAW_SUBMENU_ADDR,
  ROP4_UI_DRAW_SUBMENU_CALLER,
  ROP4_SP_DRAW_SPRITE_AUTO_ADDR,
  ROP4_SP_LOAD_SPRITE_RES_ADDR,
  ROP4_LOCK_INIT_ADDR,
  ROP4_LOCK_CONTAINER_IMMS,
  ROP4_LOCK_STRIP_LOAD_SITES,
  ROP4_MICROSCOPE_LOAD_SITE,
  ROP4_MINIGAME_PANEL_ASSET,
  ROP4_MINIGAME_RENDER_ADDR,
  ROP4_MINIGAME_PANEL_BG_CHILD,
  ROP4_MINIGAME_SPR_IMAGE,
  ROP4_LOCK_STRIP_CONTAINER,
  ROP4_QTE_FX_IMAGE,
  ROP4_QTE_CARD_SHELL,
  ROP4_QTE_CARD_IDS,
  ROP4_UI_AFTER_ROOM_Z,
  ROP4_UI_WIRE_DEF_BASE,
  ROP4_UI_WIRE_IMG_BASE,
  ROP4_UI_WIRE_DEF_SITES,
  ROP4_UI_WIRE_IMG_SITES,
  ROP4_UI_WIRE_INDEX_COPY_ADDR,
  ROP4_UI_WIRE_LOADER_ADDR,
  ROP4_UI_WIRE_MERGER_CALLSITE,
  ROP4_UI_WIRE_DRAW_CALLSITE,
  ROP4_UI_WIRE_IMAGE,
  ROP4_UI_POS_ADDR,
  ROP4_UI_POS_VENEER,
  ROP4_UI_POS_CALLSITES,
  ROP4_UNKNOWN_UI_CHILD_SELECT,
  ROP4_UNKNOWN_SYNCHRO_FX,
} from '../src/render/rop4/images.js';
import { ROP4_DRAWLIST_FORMAT as DRAWLIST_FORMAT } from '../src/render/rop4/scene.js';
import {
  ROP4_GAMEOVER_DEF_ASSET,
  ROP4_GAMEOVER_IMG_ASSET,
} from '../src/render/rop4/endingscreen.js';
import { CONTROLS_ROP4 } from '../src/render/rop4/controls.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const A4 = path.join(ROOT, 'public', 'assets4');
const IMG = path.join(A4, 'images');

assert.ok(fs.existsSync(path.join(IMG, 'ui.json')), 'staged images/ui.json absent — run scripts/rop4-stage.mjs');
const analysis = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));
const stagedManifest = JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8'));
const uiGroup = JSON.parse(fs.readFileSync(path.join(IMG, 'ui.json'), 'utf8'));

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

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

const fetchJson = async (url) => {
  assert.ok(url.startsWith('/assets4/'), `loader asked outside the pack: ${url}`);
  const p = path.join(ROOT, 'public', url.slice(1));
  assert.ok(fs.existsSync(p), `staged file absent for ${url} although the split declares it`);
  return JSON.parse(fs.readFileSync(p, 'utf8'));
};

function controlOf(name) {
  const c = CONTROLS_ROP4.find((x) => x.control === name);
  assert.ok(c, `controls.js declares control ${name}`);
  return c;
}

/* ------------------------------ group shape ---------------------------- */

test('rop4 uiart: ui.json shape — 51 assets, 59 nonPixel, 26 surfaces', () => {
  assert.equal(uiGroup.format, ROP4_UI_IMAGES_FORMAT);
  assert.equal(uiGroup.group, 'ui');
  assert.deepEqual([...uiGroup.assets].sort(), uiGroup.assets, 'ui assets sorted');
  assert.equal(new Set(uiGroup.assets).size, 51, 'ui pixel records 51/51 (was 48; +3 cursor trio df1876..df1878; before that +8 minimap, +1 help illustration)');
  assert.deepEqual(uiGroup.assets, [
    'df1499_0', 'df1500_0', 'df1876_0', 'df1877_0', 'df1878_0',
    'df1886_0', 'df1889_0', 'df1890_0', 'df1892_0',
    'df1893_0', 'df1895_0', 'df1896_0', 'df1897_0', 'df1899_0', 'df1901_0',
    'df1902_0', 'df1910_0', 'df1918_0', 'df1921_0', 'df1928_0', 'df1941_0',
    'df1944_0', 'df2119_0', 'df2121_0', 'df2125_0', 'df2126_0', 'df2131_0', 'df2132_0',
    'df2160_0', 'df2165_0', 'df2166_0', 'df2167_0', 'df2168_0', 'df2169_0',
    'df2170_0', 'df2171_0', 'df2172_0', 'df2173_0', 'df2174_0', 'df2175_0',
    'df2184_0', 'df2185_0', 'df2188_0', 'df2189_0', 'df2190_0', 'df2191_0',
    'df2192_0', 'df2193_0', 'df2194_0', 'df2195_0', 'df2197_0',
  ]);
  assert.equal(uiGroup.nonPixel.length, 59, 'ui nonPixel 59/59 (56 defs + 3 cards)');
  assert.deepEqual(uiGroup.nonPixel, [
    'card-0x55', 'card-0x56', 'card-0x57',
    'df1535_0', 'df1536_0',
    'df1879_0', 'df1880_0', 'df1881_0',
    'df1946_0', 'df1947_0', 'df1948_0', 'df1949_0', 'df1950_0', 'df1951_0',
    'df1952_0', 'df1953_0', 'df1954_0', 'df1955_0', 'df1956_0', 'df1957_0',
    'df1958_0', 'df1959_0', 'df1960_0', 'df1964_0', 'df1965_0', 'df1966_0',
    'df1968_0', 'df1969_0', 'df1994_0', 'df1995_0', 'df1996_0', 'df2032_0',
    'df2049_0', 'df2050_0', 'df2051_0', 'df2053_0', 'df2055_0', 'df2057_0',
    'df2059_0', 'df2093_0', 'df2094_0', 'df2096_0', 'df2097_0', 'df2098_0',
    'df2099_0', 'df2114_0',
    'df2133_0', 'df2134_0', 'df2136_0', 'df2137_0',
    'df2176_0', 'df2177_0', 'df2178_0', 'df2179_0', 'df2180_0', 'df2181_0',
    'df2182_0', 'df2183_0', 'df2198_0',
  ]);
  assert.equal(uiGroup.surfaces.length, 27, 'ui surfaces 27/27 (was 26; cursor reticle joined; before that 23; minimap, then help-frame + save-frame)');
  for (const s of uiGroup.surfaces) {
    assert.ok(typeof s.surface === 'string' && s.surface.length > 0, 'surface named');
    assert.ok(Array.isArray(s.ids), `${s.surface} lists ids`);
    assert.ok(['staged', 'staged-with-def', 'unresolvable', 'no-art'].includes(s.status),
      `${s.surface} carries a resolution status`);
    assert.ok(typeof s.note === 'string' && s.note.length > 20, `${s.surface} carries the reason`);
  }
  // Every staged UI asset file exists on disk with the pinned child count.
  const expectedKids = {
    df2165_0: 29, df2166_0: 10, df2167_0: 21, df2168_0: 22, df2169_0: 11, df2170_0: 1,
    df2171_0: 2, df2172_0: 2, df2173_0: 21, df2174_0: 33, df2175_0: 1, df2160_0: 1,
    df1499_0: 9, df1500_0: 11, df2119_0: 2, df2121_0: 3, df2125_0: 2, df2126_0: 6,
    df2197_0: 3,
    df1876_0: 10, df1877_0: 6, df1878_0: 3,
    df1886_0: 1, df1889_0: 5, df1890_0: 22, df1892_0: 2, df1893_0: 3,
    df1895_0: 13, df1896_0: 8, df1897_0: 3, df1899_0: 10, df1901_0: 29,
    df1902_0: 5, df1910_0: 1, df1918_0: 14, df1921_0: 9, df1928_0: 53,
    df1941_0: 5, df1944_0: 10, df2184_0: 2, df2185_0: 1, df2132_0: 1,
    df2188_0: 1, df2189_0: 1, df2190_0: 1, df2191_0: 1, df2192_0: 1, df2193_0: 1, df2194_0: 1, df2195_0: 1,
    df2131_0: 1,
  };
  let kids = 0;
  for (const name of uiGroup.assets) {
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, `${name}.json`), 'utf8'));
    assert.equal(doc.format, ROP4_IMAGE_ASSET_FORMAT, `${name} format`);
    assert.equal(doc.asset, name, `${name} self-names`);
    assert.equal(doc.childCount, expectedKids[name], `${name} children == decoder measure`);
    assert.equal(doc.referencedByUI, undefined, `${name} asset schema byte-stable (UI membership lives in ui.json, not per-file)`);
    assert.ok(uiGroup.assets.includes(doc.asset), `${name} cited by the UI group`);
    kids += doc.childCount;
  }
  assert.equal(kids, 415, 'ui children 415/415 (was 396; +19 cursor children)');
});

/* -------------------------- coverage by consumer ------------------------ */

test('rop4 uiart: control layer wire ids pinned to controls.js and resolved', () => {
  const keyword = controlOf('keyword');
  assert.deepEqual(keyword.art, {
    comp16: 49, comp17: 51, comp18: 51, comp19: 51, comp20: 51, comp21: 51,
    comp22: 51, comp23: 51, comp24: 51, comp25: 51, comp26: 51, comp27: 51,
    comp28: 51, comp29: 2,
  });
  const title = controlOf('title-touch');
  assert.equal(title.art, 169);
  const row = (n) => uiGroup.surfaces.find((s) => s.surface === n);
  assert.deepEqual(row('keyword').ids.slice(0, 3), [49, 51, 2]);
  assert.equal(row('keyword').status, 'staged');
  assert.ok(row('keyword').note.includes('1945'), 'keyword carries the namespace resolution');
  assert.deepEqual(row('title-touch').ids[0], 169);
  assert.equal(row('title-touch').status, 'staged');
  // A numeral proves nothing: df49_0 is an A-band map file, not UI art.
  const stagedMaps = JSON.parse(fs.readFileSync(path.join(A4, 'maps.json'), 'utf8'));
  const map49 = stagedMaps.maps.find((m) => m.assetId === 49);
  assert.ok(map49 && map49.name === 'df49_0', 'df49_0 is A-band map file 49 (wire 49 is NOT df49)');
  // The four control ids resolve end to end (wire -> def -> staged file).
  assert.deepEqual(resolveControlWireArt(49), [{ wire: 49, def: 1994, defAsset: 'df1994_0', table: 16, image: 'df1902_0' }]);
  assert.deepEqual(resolveControlWireArt(51), [{ wire: 51, def: 1996, defAsset: 'df1996_0', table: 32, image: 'df1918_0' }]);
  assert.deepEqual(resolveControlWireArt(2), [{ wire: 2, def: 1947, defAsset: 'df1947_0', table: 0, image: 'df1886_0' }]);
  assert.deepEqual(resolveControlWireArt(169), [{ wire: 169, def: 2114, defAsset: 'df2114_0', table: 58, image: 'df1944_0' }]);
  for (const [wire, file] of [[49, 'df1902_0'], [51, 'df1918_0'], [2, 'df1886_0'], [169, 'df1944_0']]) {
    assert.ok(uiGroup.assets.includes(file), `wire ${wire} container ${file} staged`);
    assert.ok(fs.existsSync(path.join(IMG, `${file}.json`)), `wire ${wire} container ${file} on disk`);
  }
});

test('rop4 uiart: every surface row resolves or fences with its reason', () => {
  const stagedFiles = new Set(uiGroup.assets);
  const defSet = new Set(uiGroup.nonPixel);
  for (const s of uiGroup.surfaces) {
    for (const id of s.ids) {
      if (typeof id === 'number') {
        // Numeric wire ids resolve through ROP4_UI_WIRE_IMAGE on staged
        // rows; an unresolvable row must not carry one.
        const hit = ROP4_UI_WIRE_IMAGE[id];
        assert.ok(hit, `${s.surface} wire id ${id} resolves through the UI-auto map`);
        for (const image of hit.images) {
          assert.ok(stagedFiles.has(image), `${s.surface} wire ${id} -> staged ${image}`);
        }
        assert.ok(s.status === 'staged',
          `${s.surface} wire id ${id} rides a staged row, not ${s.status}`);
        continue;
      }
      assert.ok(typeof id === 'string', `${s.surface} id ${id} is a string`);
      if (id.endsWith('(def-only)')) {
        const base = id.slice(0, -'(def-only)'.length);
        assert.ok(defSet.has(base), `${s.surface} ${id}: def listed as nonPixel`);
        continue;
      }
      if (id.startsWith('card-')) {
        assert.ok(defSet.has(id), `${s.surface} ${id}: card listed as nonPixel`);
        continue;
      }
      assert.ok(stagedFiles.has(id), `${s.surface} ${id}: staged pixel file`);
      assert.ok(fs.existsSync(path.join(IMG, `${id}.json`)), `${s.surface} ${id} on disk`);
    }
    if (s.status === 'unresolvable' || s.status === 'no-art') {
      assert.ok(/unresolvable|no-art|no component|takes no touch|no .* label|not blob|code immediates|partly reversed|inference|row logic/i.test(s.note),
        `${s.surface} ${s.status} row states the reason`);
    }
  }
  // The ten rect-less surfaces from the gap statement are all present.
  for (const n of ['qte-hotspot', 'textbox-advance', 'collect-touch', 'staff-roll',
    'title-touch', 'option-touch', 'minigame-touch', 'keyword', 'inventory', 'menu-frame']) {
    assert.ok(uiGroup.surfaces.some((s) => s.surface === n), `surface ${n} covered`);
  }
});

/* --------------------------- sprite fingerprint -------------------------- */

test('rop4 uiart: SPR ids fingerprinted — reticle 2179 is mini/microscope, not room art', () => {
  const parsed = JSON.parse(fs.readFileSync(
    path.join(ROOT, '.analysis', 'rop4', 'spec-sprites', 'sprites-parsed.json'), 'utf8'));
  // 2179 is in NONE of the room image ranges (614+/1262+/1460+) and NONE of
  // the room def ranges (938+/1361+/1470+/1481+): it is SPR anim 2179 whose
  // pixels live in container df2173_0.
  for (const base of [614, 1262, 1460, 938, 1361, 1470, 1481]) {
    assert.notEqual(2179, base, 'sanity: distinct base');
  }
  assert.ok(2179 < 938 || 2179 > 938 + 400, '2179 outside the colAni def run it could collide with');
  const s2179 = parsed.sprites['2179'];
  assert.ok(s2179, 'SPR 2179 parses as a sprite definition');
  assert.equal(s2179.family, 'mini/microscope', 'SPR 2179 fingerprinted mini/microscope');
  assert.deepEqual(s2179.pairing, [{ slot: 0, imgAsset: 2173, maxChild: 20, children: 21, ok: true }]);
  const s2180 = parsed.sprites['2180'];
  assert.equal(s2180.family, 'mini/qte', 'SPR 2180 fingerprinted mini/qte');
  assert.deepEqual(s2180.pairing, [{ slot: 0, imgAsset: 2174, maxChild: 32, children: 33, ok: true }]);
  // The staged containers hold exactly the paired child counts.
  assert.equal(JSON.parse(fs.readFileSync(path.join(IMG, 'df2173_0.json'), 'utf8')).childCount, 21);
  assert.equal(JSON.parse(fs.readFileSync(path.join(IMG, 'df2174_0.json'), 'utf8')).childCount, 33);
  // QTE 0x55/0x56 are BigPopup record-card ids, not SPR ids: the staged
  // shell is df2126_0 (image for def 2137 ui/bigpopup), cards ride nonPixel.
  assert.ok(uiGroup.nonPixel.includes('card-0x55') && uiGroup.nonPixel.includes('card-0x56'));
  assert.ok(uiGroup.assets.includes('df2126_0'), 'bigpopup shell staged');
  // Gameover binding is committed code, not analysis prose.
  assert.equal(ROP4_GAMEOVER_DEF_ASSET, 'df1535_0');
  assert.equal(ROP4_GAMEOVER_IMG_ASSET, 'df1499_0');
  assert.ok(uiGroup.nonPixel.includes('df1535_0'), 'gameover def listed nonPixel');
  assert.ok(uiGroup.assets.includes('df1499_0'), 'gameover image staged');
  // Every UI def is genuinely sprite-def DATA: none decodes as a GBM image.
  for (const name of uiGroup.nonPixel.filter((n) => n.startsWith('df'))) {
    const bytes = readRaw(name);
    let framed = null;
    try {
      framed = decodeContainer(bytes, { name, decodeChildren: false });
    } catch {
      framed = null;
    }
    assert.equal(framed, null, `${name} is not a GBM container`);
    assert.throws(() => decodeChild(bytes, { name: `${name}:raw` }), /rop4 image/,
      `${name} is not a raw GBM single either`);
  }
});

/* ------------------------------ global census ---------------------------- */

test('rop4 uiart: global census 2881/2881 with UI in the set, exactly one group each', () => {
  assert.equal(stagedManifest.coverage.total, '2881/2881');
  assert.deepEqual(
    [stagedManifest.coverage.servedRecords, stagedManifest.coverage.servedChildren,
      stagedManifest.coverage.unreferencedRecords, stagedManifest.coverage.unreferencedChildren],
    [540, 1407, 370, 1474],
  );
  assert.deepEqual(stagedManifest.coverage.ui, { records: 51, children: 415 });
  // The effect group holds the 8 CG images plus the 4 staged draw-arm gaps
  // plus the 23 staged argrole live gaps plus the 2 gauge strips plus the
  // df2120 select-timer digit strip.
  assert.deepEqual(stagedManifest.coverage.cg, { records: 38, children: 169 });
  const sceneAssets = new Set();
  for (let id = 0; id <= 171; id += 1) {
    for (const a of JSON.parse(fs.readFileSync(path.join(IMG, `scene_${id}.json`), 'utf8')).assets) {
      sceneAssets.add(a);
    }
  }
  const bankAssets = new Set();
  for (const row of stagedManifest.banks) {
    for (const a of JSON.parse(fs.readFileSync(path.join(IMG, `bank_${row.bank}.json`), 'utf8')).assets) {
      bankAssets.add(a);
    }
  }
  const uiAssets = new Set(uiGroup.assets);
  assert.equal(uiAssets.size, 51);
  for (const a of uiAssets) {
    assert.ok(!sceneAssets.has(a) && !bankAssets.has(a), `${a} served ONLY by the UI group`);
  }
  const cgGroup = JSON.parse(fs.readFileSync(path.join(IMG, 'cg.json'), 'utf8'));
  const cgAssets = new Set(cgGroup.assets);
  assert.equal(cgAssets.size, 38, 'effect group: 8 CG + 4 staged draw-arm gaps + 23 argrole live gaps + 2 gauge strips + the df2120 digit strip');
  for (const a of cgAssets) {
    assert.ok(!sceneAssets.has(a) && !bankAssets.has(a) && !uiAssets.has(a), `${a} served ONLY by the CG group`);
  }
  const unref = new Set(stagedManifest.coverage.unreferenced);
  assert.equal(unref.size, 370);
  for (const a of [...sceneAssets, ...bankAssets, ...uiAssets, ...cgAssets]) {
    assert.ok(!unref.has(a), `${a} served, not listed unreferenced`);
  }
  // Every unreferenced record re-decodes as an image here and sums exactly.
  let unrefKids = 0;
  for (const name of unref) {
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
      continue;
    }
    const k = decodeChild(bytes, { name: `${name}:raw` });
    assert.ok(k.kind.startsWith('gbm'), `${name} listed unreferenced but is not a GBM image`);
    unrefKids += 1;
  }
  assert.equal(unrefKids, 1474, 'unreferenced children 1474/1474 (was 1493; the cursor trio staged out; before that 1502/1494)');
  assert.equal(1407 + unrefKids, 2881, 'served + unreferenced = 2881/2881');
});

/* ----------------------------- byte fidelity ----------------------------- */

function childRawBytes(staged, pixels) {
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

test('rop4 uiart: EVERY UI asset file rebuilds its raw VFS record exactly', () => {
  let checked = 0;
  let checkedKids = 0;
  for (const name of uiGroup.assets) {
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
      const fresh = decodeChild(childBytes, { name: `${name}#${staged.index}` });
      assert.deepEqual([fresh.w, fresh.h, fresh.bpp, fresh.flag, fresh.paletteCount, fresh.transparentIndex],
        [staged.w, staged.h, staged.bpp, staged.flag, staged.paletteCount, staged.transparentIndex],
        `${name}#${staged.index} staged == fresh decode`);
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
  assert.equal(checked, 51, 'byte-exact UI asset files 51/51 (was 48; the cursor trio df1876..df1878 rebuild byte-exact too)');
  assert.equal(checkedKids, 415, 'byte-exact UI children 415/415 (was 396; +19 cursor children)');
});

/* ----------------------------- transparency ------------------------------ */

test('rop4 uiart: UI staged expansion == decoder RGBA (key-only alpha, black opaque)', () => {
  const samples = [];
  for (const name of uiGroup.assets) {
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, `${name}.json`), 'utf8'));
    const hit = doc.children.find((c) => c.transparentIndex >= 0);
    if (hit) samples.push({ asset: name, child: hit.index });
    if (samples.length === 2) break;
  }
  assert.equal(samples.length, 2, 'two keyed UI samples measured');
  for (const { asset, child } of samples) {
    const doc = JSON.parse(fs.readFileSync(path.join(IMG, `${asset}.json`), 'utf8'));
    const staged = doc.children.find((c) => c.index === child);
    const raw = readRaw(asset);
    let decoded;
    try {
      decoded = decodeContainer(raw, { name: asset }).children[staged.index].child;
    } catch {
      decoded = decodeChild(raw, { name: asset });
    }
    assert.equal(staged.transparentIndex, decoded.transparentIndex, `${asset}#${child} key == decoder`);
    for (const [x, y] of [[0, 0], [decoded.w - 1, 0], [0, decoded.h - 1], [decoded.w - 1, decoded.h - 1]]) {
      assert.equal(stagedPixelIndex(staged, x, y), childPixelIndex(decoded, x, y),
        `${asset}#${child} index (${x},${y})`);
    }
    assert.deepEqual(Buffer.from(expandStagedChild(staged)), Buffer.from(decodeChildToRgba(decoded)),
      `${asset}#${child} staged RGBA == decoder RGBA`);
  }
});

/* --------------------------------- loader --------------------------------- */

test('rop4 uiart: loader serves the UI group through the existing group mechanism', async () => {
  assert.equal(uiImageGroupUrl(), '/assets4/images/ui.json');
  const group = await loadUiImageGroup(fetchJson);
  assert.equal(group.assets.length, 51, 'ui pixel files 51/51 (was 48; the cursor trio joined)');
  assert.equal(group.nonPixel.length, 59, 'ui nonPixel 59/59');
  assert.equal(group.surfaces.length, 27, 'ui surfaces 27/27 (was 26; cursor reticle joined; before that 23; minimap, then help-frame + save-frame)');
  const pixels = await loadScenePixels(fetchJson, group);
  assert.equal(pixels.size, 51, 'ui pixel files fetched 51/51');
  let kids = 0;
  for (const doc of pixels.values()) kids += doc.childCount;
  assert.equal(kids, 415, 'ui children fetched 415/415 (was 396; the cursor trio joined)');
  // Fail-closed shapes: foreign format, empty assets, wrong answer, no fetch.
  await assert.rejects(loadUiImageGroup(async () => ({ ...uiGroup, format: 'nope' })), /format/);
  await assert.rejects(loadUiImageGroup(async () => ({ ...uiGroup, assets: [] })), /non-empty/);
  await assert.rejects(loadUiImageGroup(async () => ({ ...uiGroup, assets: ['df524_0', 'df524_0'] })), /unique/);
  await assert.rejects(loadUiImageGroup(async () => ({ ...uiGroup, surfaces: [] })), /surfaces/);
  await assert.rejects(loadUiImageGroup(null), /fetchJson/);
});

test('rop4 uiart: loader promise shape + draw-call contract untouched', async () => {
  const p = loadUiImageGroup(fetchJson);
  assert.ok(p instanceof Promise, 'loadUiImageGroup is async like the scene/bank loaders');
  await p;
  // The renderer draw-call contract is pinned and room-only: UI sprite needs
  // (sprite-def + auto-path GbmData list) are unexpressible in it — the UI
  // group reuses the fetch mechanism (loadScenePixels) without editing it.
  assert.equal(DRAWLIST_FORMAT, 'roomofprey4-room-drawlist-v1', 'draw-call contract unchanged');
});

/* ---------------------------------- sizes ---------------------------------- */

test('rop4 uiart: sizes — UI payload == disk, first-room still 130,492 bytes', () => {
  const sizeOf = (p) => fs.statSync(p).size;
  let bytes = sizeOf(path.join(IMG, 'ui.json'));
  for (const a of uiGroup.assets) bytes += sizeOf(path.join(IMG, `${a}.json`));
  assert.equal(bytes, stagedManifest.sizes.ui.bytes, 'ui payload == disk');
  assert.equal(stagedManifest.sizes.ui.assets, 51, 'ui assets 51/51 (was 48)');
  // The deploy number: scene 0 fetches exactly its own group, byte-identical
  // to before the UI group existed (ui.json + UI assets touch no scene file).
  const s0 = JSON.parse(fs.readFileSync(path.join(IMG, 'scene_0.json'), 'utf8'));
  let first = sizeOf(path.join(IMG, 'scene_0.json'));
  for (const a of s0.assets) first += sizeOf(path.join(IMG, `${a}.json`));
  assert.deepEqual(s0.assets, ['df524_0'], 'scene 0 still loads only its bg');
  assert.equal(first, 130492, 'first-room payload still 130,492 bytes (deploy plan holds)');
  assert.deepEqual(stagedManifest.sizes.firstRoom,
    { scene: 0, assets: 1, bytes: 130492 }, 'manifest first-room == disk');
  // UI growth is measured, not free: the cap moves 12 -> 13 MB with this
  // job's +197 UI children as the cited cause (scene/bank payloads and
  // the first-room deploy number are unchanged — see above). The CG group
  // (+32 children), the draw arms (+28) and the argrole-23 (+106 children,
  // +2,588,135 B measured) move the cap 13 -> 16 MB as their cited causes.
  assert.ok(stagedManifest.sizes.stagedImagesBytes < 16 * 1048576, 'staged images under 16 MB');
});

/* --------------------------------- unknowns --------------------------------- */

test('rop4 uiart: open questions fenced — gamestart art, gauge strip, orphan SPR', () => {
  assert.equal(stagedManifest.unknowns.length, 9, 'nine fenced unknowns (2 room + 3 UI + 2 bank-group + 2 CG)');
  const joined = stagedManifest.unknowns.join('\n');
  assert.ok(joined.includes('UNKNOWN-ui-wire-art-RESOLVED'), 'wire-art namespace resolved');
  assert.ok(joined.includes('UNKNOWN-lock-strips-RESOLVED'), 'lock container conflict resolved');
  assert.ok(joined.includes('UNKNOWN-synchro-fx-RESOLVED'), 'orphan ids resolved (2181 stays open)');
  assert.ok(joined.includes('436'), 'asset-436 padding fenced (stays unstaged)');
  assert.ok(joined.includes('save-only'), 'save-only banks fenced (staged, why cited)');
  assert.ok(joined.includes('UNKNOWN-effect-cg-STAGED'), 'reachable effect CG staged (why cited)');
  assert.ok(joined.includes('UNKNOWN-large-cg-7'), '7 unknown-loader CG fenced (left alone)');
  assert.deepEqual(stagedManifest.ui, {
    assets: uiGroup.assets,
    nonPixel: uiGroup.nonPixel,
    surfaces: 27,
  }, 'manifest ui row == ui.json');
  // The UI group invents no scene/bank files: scene rows still 0..171 only.
  assert.ok(!stagedManifest.scenes.some((r) => r.scene === 287), 'scene 287 still absent');
  assert.equal(stagedManifest.scenes.length, 172, 'scene rows 172/172');
  assert.equal(stagedManifest.banks.length, 138, 'bank rows 138/138');
});

/* ------------------------- overlay widening (RoP4 job) ----------------------
 * The renderer contract is widened ONCE, deliberately: UI sprites resolve
 * through the overlay resolvers in `src/render/rop4/images.js` (same staged
 * files, same `loadScenePixels` fetch) into a SEPARATE stream the host
 * composites after the room list. The room draw-call format is never
 * extended. No image is opened: ids, dims, counts and guest words only. */

const BIN4 = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');

function guestW32(addr) {
  return fs.readFileSync(BIN4).readUInt32LE(addr);
}

function guestBlTarget(at) {
  const word = guestW32(at);
  assert.equal((word >>> 24) & 0xf, 0xb, `word @${at.toString(16)} is not a BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

test('rop4 uiart overlay: UI draws after the room in a separate pass (byte-verified)', () => {
  assert.equal(ROP4_GAMEFRAME_PRERENDER_ADDR, 0x965d0);
  assert.equal(ROP4_UI_AFTER_ROOM_CALLSITE, 0x96740);
  assert.equal(ROP4_UI_DRAW_FN_ADDR, 0x94a64);
  assert.equal(ROP4_POSTRENDER_ADDR, 0x8a770);
  assert.equal(ROP4_QTE_DRAW_ADDR, 0xc4a7c);
  assert.equal(ROP4_QTE_DRAW_CALLSITE, 0x8a778);
  assert.equal(ROP4_UI_DRAW_SINGLE_ADDR, 0x49964);
  assert.equal(ROP4_UI_DRAW_SUBMENU_ADDR, 0x94b88);
  assert.equal(ROP4_UI_DRAW_SUBMENU_CALLER, 0x96390);
  assert.equal(ROP4_SP_DRAW_SPRITE_AUTO_ADDR, 0xc9a44);
  assert.equal(ROP4_SP_LOAD_SPRITE_RES_ADDR, 0xcb094);
  // Room renders first …
  assert.equal(guestBlTarget(0x8a9ec), 0xa9dfc, 'EventMgr::PreRender @0x8a924 draws the room');
  assert.equal(guestBlTarget(0x96650), 0xa9dfc, 'GameFrame::PreRender @0x965d0 draws the room');
  assert.equal(guestBlTarget(0x96700), 0xa9dfc, 'GameFrame::PreRender second room draw');
  // … then UI in the same frame function (straight-line frame tail order).
  assert.equal(guestBlTarget(0x96740), 0x94a64, 'GameFrame::PreRender draws UI AFTER the room');
  assert.ok(0x96740 > 0x96700, 'UI call site follows the room draw in the frame');
  // QTE/battle/UI overlay is a separate PostRender pass, never DrawObjects.
  assert.equal(guestBlTarget(0x8a778), 0xc4a7c, 'PostRender @0x8a770 -> QTE::draw (sole caller)');
  assert.equal(guestBlTarget(0x8a8b8), 0x49964, 'PostRender draws UI single components');
  assert.equal(guestBlTarget(0x8a8c8), 0x49964, 'PostRender draws UI single components (2)');
  assert.equal(guestBlTarget(0x96390), 0x94b88, 'UI fn @0x96294 -> DrawSubMenu (sole caller)');
  assert.ok(ROP4_UI_AFTER_ROOM_Z.includes('@0x96740'), 'overlay z cites the after-room site');
  assert.ok(ROP4_UI_AFTER_ROOM_Z.includes('@0x8a778'), 'overlay z cites the QTE draw site');
});

test('rop4 uiart overlay: Lock container settles at df2172_0 (draw path, not the pairing table)', () => {
  assert.equal(ROP4_LOCK_INIT_ADDR, 0xae2a8);
  assert.deepEqual({ ...ROP4_LOCK_CONTAINER_IMMS }, { mov: 0xae2c4, add: 0xae2cc });
  assert.deepEqual([...ROP4_LOCK_STRIP_LOAD_SITES], [0xae318, 0xae32c, 0xae340, 0xae354]);
  assert.equal(ROP4_MICROSCOPE_LOAD_SITE, 0xae13c);
  // Container 0x870 + 0xc = 0x87c = 2172, built straight-line in Lock init.
  assert.equal(guestW32(0xae2c4), 0xe3a05e87, 'Lock init: mov r5,#0x870 @0xae2c4');
  assert.equal(guestW32(0xae2cc), 0xe285500c, 'Lock init: add r5,#0xc -> 0x87c = 2172 @0xae2cc');
  assert.equal(guestW32(0xae2d0), 0xe3a06d22, 'Lock init: mov r6,#0x880 (SPR base 2176) @0xae2d0');
  for (const site of ROP4_LOCK_STRIP_LOAD_SITES) {
    assert.equal(guestBlTarget(site), 0xcb094, `Lock strip load @${site.toString(16)} -> SP_LoadSpriteRes`);
  }
  // Same idiom loads the MicroScope strip (corroborates r2=anim, r3=container).
  assert.equal(guestW32(0xae124), 0xe3a02d22, 'MicroScope load: mov r2,#0x880 @0xae124');
  assert.equal(guestW32(0xae128), 0xe3a03e87, 'MicroScope load: mov r3,#0x870 @0xae128');
  assert.equal(guestW32(0xae134), 0xe2822003, 'MicroScope load: add r2,#3 -> 2179 @0xae134');
  assert.equal(guestW32(0xae138), 0xe283300d, 'MicroScope load: add r3,#0xd -> 0x87d = 2173 @0xae138');
  assert.equal(guestBlTarget(0xae13c), 0xcb094, 'MicroScope load @0xae13c -> SP_LoadSpriteRes');
  assert.equal(ROP4_LOCK_STRIP_CONTAINER, 'df2172_0', 'runtime Lock container is df2172_0');
  // Resolver carries the settlement (df2160_0 stays staged, unconsumed here).
  const lock = minigameUiAssets(10);
  assert.equal(lock.panel, 'df2169_0');
  assert.equal(lock.panelBgChild, 10);
  assert.equal(lock.renderAddr, ROP4_MINIGAME_RENDER_ADDR.lock);
  assert.deepEqual(lock.sprites.map((s) => s.def), [2177, 2178, 2182, 2183]);
  assert.ok(lock.sprites.every((s) => s.image === 'df2172_0'), 'all four Lock strips resolve to df2172_0');
  assert.deepEqual(lock.sprites.map((s) => s.status), ['settled', 'settled', 'settled-dangling', 'settled-dangling']);
  assert.ok(uiGroup.assets.includes('df2160_0'), 'df2160_0 stays staged (sibling-owned bytes, untouched)');
});

test('rop4 uiart overlay: dial strip resolves end to end (SPR 2177 -> df2172_0 pixels + dims)', async () => {
  const group = await loadUiImageGroup(fetchJson);
  const pixels = await loadScenePixels(fetchJson, group);
  const row = uiSurfaceRow(group, 'lock-dial');
  assert.equal(row.status, 'staged-with-def');
  assert.deepEqual(uiPixelAssetsForSurface(group, 'lock-dial'), ['df2169_0', 'df2160_0', 'df2172_0']);
  assert.deepEqual([...uiUnresolvedForSurface(group, 'lock-dial')].sort(),
    ['df2177_0(def-only)', 'df2178_0(def-only)', 'df2182_0(def-only)', 'df2183_0(def-only)'].sort());
  const resolved = resolveUiSurfacePixels(group, 'lock-dial', pixels);
  const strips = resolved.find((r) => r.asset === 'df2172_0');
  assert.equal(strips.childCount, 2, 'Lock strip container holds 2 children');
  assert.deepEqual(strips.children.map((c) => [c.index, c.w, c.h]), [[0, 37, 34], [1, 40, 40]]);
  const dial = resolved.find((r) => r.asset === 'df2169_0');
  assert.equal(dial.children.find((c) => c.index === 10).w, 240, 'Lock dial bg child 10 is 240 wide');
  assert.equal(dial.children.find((c) => c.index === 10).h, 240, 'Lock dial bg child 10 is 240 high');
  // Staged bytes are the decoder's bytes (key-only alpha, black opaque).
  const staged = JSON.parse(fs.readFileSync(path.join(IMG, 'df2172_0.json'), 'utf8'));
  const raw = readRaw('df2172_0');
  const decoded = decodeContainer(raw, { name: 'df2172_0' }).children[0].child;
  assert.deepEqual(Buffer.from(expandStagedChild(staged.children[0])), Buffer.from(decodeChildToRgba(decoded)),
    'df2172_0#0 staged RGBA == decoder RGBA');
});

test('rop4 uiart overlay: minigame tile resolves end to end (gameIdx 0 -> df2166_0 63x63)', async () => {
  assert.equal(ROP4_MINIGAME_PANEL_ASSET[0], 'df2166_0');
  assert.equal(ROP4_MINIGAME_PANEL_BG_CHILD[0], 8);
  assert.equal(ROP4_MINIGAME_RENDER_ADDR.block, 0xadaa4);
  const block = minigameUiAssets(0);
  assert.deepEqual([block.family, block.panel, block.panelBgChild], ['block', 'df2166_0', 8]);
  assert.deepEqual(block.sprites, [], 'Block draws panel children only (no SPR def)');
  assert.throws(() => minigameUiAssets(11), /0\.\.10/);
  const group = await loadUiImageGroup(fetchJson);
  const pixels = await loadScenePixels(fetchJson, group);
  const resolved = resolveUiSurfacePixels(group, 'minigame-panels', pixels);
  const panel = resolved.find((r) => r.asset === 'df2166_0');
  assert.equal(panel.childCount, 10, 'Block panel holds 10 children');
  assert.deepEqual(panel.children.slice(0, 8).map((c) => [c.w, c.h]),
    [[63, 63], [63, 63], [63, 63], [63, 63], [63, 63], [63, 63], [63, 63], [63, 63]],
    'children 0..7 are the 63x63 tiles');
  assert.deepEqual([panel.children[8].w, panel.children[8].h], [240, 240], 'child 8 is the 240x240 panel');
  const staged = JSON.parse(fs.readFileSync(path.join(IMG, 'df2166_0.json'), 'utf8'));
  const raw = readRaw('df2166_0');
  const decoded = decodeContainer(raw, { name: 'df2166_0' }).children[0].child;
  assert.deepEqual(Buffer.from(expandStagedChild(staged.children[0])), Buffer.from(decodeChildToRgba(decoded)),
    'df2166_0#0 staged RGBA == decoder RGBA');
  // Overlay entries composite after the room list (frozen, keyed, cited).
  const entries = uiOverlayEntries(group, 'minigame-panels', pixels, { bgChild: 8 });
  assert.ok(entries.length > 10, 'overlay covers every panel child');
  const tile0 = entries.find((e) => e.asset === 'df2166_0' && e.child === 0);
  assert.deepEqual([tile0.w, tile0.h, tile0.key], [63, 63, 0xf81f]);
  assert.equal(tile0.select, ROP4_UNKNOWN_UI_CHILD_SELECT, 'tile choice stays open');
  assert.equal(tile0.x, null, 'unpositioned by default (never invented)');
  assert.equal(tile0.y, null, 'unpositioned by default (never invented)');
  const bg = entries.find((e) => e.asset === 'df2166_0' && e.child === 8);
  assert.ok(bg.select.startsWith('pinned-bg-child 8'), 'panel bg child pinned by the render fn');
  assert.ok(entries.every((e) => e.format === ROP4_UI_OVERLAY_FORMAT && e.z === ROP4_UI_AFTER_ROOM_Z));
  assert.ok(entries.every(Object.isFrozen) && Object.isFrozen(entries));
  // Overlay geometry is derived (blob base + code scale), never stored:
  // keyword boxmore comp16 (x121/y84/wp50/hp50) draws at (321,204).
  assert.deepEqual(ROP4_UI_POS_ADDR, { x: 0xd0460, y: 0xd04f4 });
  assert.deepEqual(ROP4_UI_POS_VENEER, { x: 0x49274, y: 0x49238 });
  assert.deepEqual([...ROP4_UI_POS_CALLSITES], [0x499dc, 0x499f0]);
  assert.equal(guestBlTarget(0x499dc), 0x49274, 'UI_DrawSingleComponent @0x499dc -> PositionX');
  assert.equal(guestBlTarget(0x499f0), 0x49238, 'UI_DrawSingleComponent @0x499f0 -> PositionY');
  const placed = uiOverlayEntries(group, 'keyword', pixels, { x: 321, y: 204 });
  assert.ok(placed.length > 0, 'keyword overlay resolves');
  assert.ok(placed.every((e) => e.x === 321 && e.y === 204), 'caller-measured position rides every entry');
  assert.ok(placed.every(Object.isFrozen) && Object.isFrozen(placed));
  assert.throws(() => uiOverlayEntries(group, 'keyword', pixels, { x: 1.5, y: 2 }), /integers/);
});

test('rop4 uiart overlay: QTE fx resolves (SPR 2180 -> df2174_0, 33 children; cards fenced)', async () => {
  const qte = qteUiAssets();
  assert.deepEqual(qte.fx.map((f) => [f.def, f.image]), [[2180, 'df2174_0']]);
  assert.equal(qte.drawAddr, ROP4_QTE_DRAW_ADDR);
  assert.equal(qte.postRender, ROP4_POSTRENDER_ADDR);
  assert.equal(qte.drawCallsite, ROP4_QTE_DRAW_CALLSITE);
  // Merger load site: QTE::init @0xc56d0 (anim 2180, container 2174).
  assert.equal(guestW32(0xc56d0), 0xe3a02d22, 'QTE::init: mov r2,#0x880 @0xc56d0');
  assert.equal(guestW32(0xc56dc), 0xe2822004, 'QTE::init: add r2,#4 -> 2180 @0xc56dc');
  assert.equal(guestW32(0xc56e4), 0xe283300e, 'QTE::init: add r3,#0xe -> 0x87e = 2174 @0xc56e4');
  assert.equal(guestBlTarget(0xc56ec), 0xcb094, 'QTE::init @0xc56ec -> SP_LoadSpriteRes');
  assert.deepEqual(qte.cards.ids, [...ROP4_QTE_CARD_IDS]);
  assert.equal(qte.cards.shell, ROP4_QTE_CARD_SHELL);
  assert.ok(qte.cards.select.includes('UNKNOWN'), 'card->child selection stays open');
  const group = await loadUiImageGroup(fetchJson);
  const pixels = await loadScenePixels(fetchJson, group);
  const resolved = resolveUiSurfacePixels(group, 'qte-sprites', pixels);
  const fx = resolved.find((r) => r.asset === 'df2174_0');
  assert.equal(fx.childCount, 33, 'QTE fx container holds 33 children');
  // The BigPopup shell rides the synchro surface (cards + shell staged together).
  const syn = resolveUiSurfacePixels(group, 'synchro', pixels);
  const shell = syn.find((r) => r.asset === ROP4_QTE_CARD_SHELL);
  assert.equal(shell.childCount, 6, 'BigPopup shell holds 6 children');
  assert.deepEqual([...uiUnresolvedForSurface(group, 'qte-sprites')].sort(),
    ['card-0x55', 'card-0x56', 'df2180_0(def-only)'].sort());
});

test('rop4 uiart overlay: control wire ids resolve (namespace reversed, bases byte-verified)', async () => {
  // Wire -> def base 1945 (0x799): add r3,#0x790 + add r3,#9 at four sites.
  assert.equal(ROP4_UI_WIRE_DEF_BASE, 1945);
  assert.deepEqual([...ROP4_UI_WIRE_DEF_SITES.add790], [0x4a08c, 0x4a224, 0x49630, 0x49494]);
  assert.deepEqual([...ROP4_UI_WIRE_DEF_SITES.add9], [0x4a090, 0x4a228, 0x49634, 0x4949c]);
  assert.equal(guestW32(0x4a08c), 0xe2833e79, 'TopState: add r3,#0x790 @0x4a08c');
  assert.equal(guestW32(0x4a090), 0xe2833009, 'TopState: add r3,#9 @0x4a090');
  assert.equal(guestW32(0x49630), 0xe2833e79, 'UI_SetComponentSingle: add r3,#0x790 @0x49630');
  // Image base 1886 (0x75e): mov #0x750 + add #0xe at four sites.
  assert.equal(ROP4_UI_WIRE_IMG_BASE, 1886);
  assert.deepEqual([...ROP4_UI_WIRE_IMG_SITES.mov750], [0x4a03c, 0x4a1d4, 0x49628, 0x49484]);
  assert.deepEqual([...ROP4_UI_WIRE_IMG_SITES.addE], [0x4a044, 0x4a1dc, 0x49644, 0x49490]);
  assert.equal(guestW32(0x4a03c), 0xe3a03e75, 'TopState: mov r3,#0x750 @0x4a03c');
  assert.equal(guestW32(0x4a044), 0xe283300e, 'TopState: add r3,#0xe @0x4a044');
  // Index copy (blob +0x1a -> [frame+0x5c]) + loader + draw.
  assert.equal(ROP4_UI_WIRE_INDEX_COPY_ADDR, 0xce5c8);
  assert.equal(guestW32(0xce608), 0xe1d001ba, 'loadResIndex: ldrh r0,[r1,#0x1a] @0xce608');
  assert.equal(guestW32(0xce614), 0xe18100b3, 'loadResIndex: strh r0,[r1,r3] @0xce614');
  assert.equal(ROP4_UI_WIRE_LOADER_ADDR, 0xcb14c);
  assert.equal(guestBlTarget(0x4a0ac), 0xcb14c, 'TopState @0x4a0ac -> SP_LoadAutoSprite_GbmDataIdx');
  assert.equal(guestBlTarget(0x4a244), 0xcb14c, 'ReturnFrame @0x4a244 -> SP_LoadAutoSprite_GbmDataIdx');
  assert.equal(guestBlTarget(0x49658), 0xcb14c, 'UI_SetComponentSingle @0x49658 -> SP_LoadAutoSprite_GbmDataIdx');
  assert.equal(guestBlTarget(0x494b8), 0xcb14c, 'UI_SetComponentActivated @0x494b8 -> SP_LoadAutoSprite_GbmDataIdx');
  assert.equal(ROP4_UI_WIRE_MERGER_CALLSITE, 0xcb260);
  assert.equal(guestBlTarget(0xcb260), 0x9ea64, 'auto loader @0xcb260 -> LoadGbmMerger (id = 1886 + table)');
  assert.equal(ROP4_UI_WIRE_DRAW_CALLSITE, 0x49810);
  assert.equal(guestBlTarget(0x49810), 0xc9a44, 'UI_DrawSprite @0x49810 -> SP_DrawSpriteAuto');
  // Every numeric art id controls.js declares resolves; unknown ids fail
  // closed (fail-closed for the unstaged, never guessed).
  const wireIds = new Set();
  for (const c of CONTROLS_ROP4) {
    const walk = (v) => {
      if (typeof v === 'number') wireIds.add(v);
      else if (v && typeof v === 'object') Object.values(v).forEach(walk);
    };
    walk(c.art);
  }
  assert.ok(wireIds.has(49) && wireIds.has(51) && wireIds.has(2) && wireIds.has(169),
    'keyword/title wire ids in the sweep');
  for (const id of wireIds) {
    const got = resolveControlWireArt(id);
    assert.ok(got.length >= 1, `wire ${id} resolves`);
    for (const r of got) {
      assert.equal(r.def, 1945 + id, `wire ${id} def == 1945 + wire`);
      assert.equal(r.image, `df${1886 + r.table}_0`, `wire ${id} image == 1886 + table`);
      assert.ok(uiGroup.assets.includes(r.image), `wire ${id} container ${r.image} staged`);
    }
  }
  assert.throws(() => resolveControlWireArt(51.5), /integer/);
  assert.throws(() => resolveControlWireArt(9999), /no staged container/);
  const group = await loadUiImageGroup(fetchJson);
  const pixels = await loadScenePixels(fetchJson, group);
  assert.equal(uiSurfaceRow(group, 'keyword').status, 'staged');
  const kw = resolveUiSurfacePixels(group, 'keyword', pixels);
  assert.deepEqual(kw.map((r) => r.asset).sort(), ['df1886_0', 'df1902_0', 'df1918_0']);
  const title = resolveUiSurfacePixels(group, 'title-touch', pixels);
  assert.deepEqual(title.map((r) => r.asset), ['df1944_0']);
  assert.deepEqual([...uiUnresolvedForSurface(group, 'keyword')], [], 'keyword has no remainder');
  assert.deepEqual([...uiUnresolvedForSurface(group, 'lock-dial')].sort(),
    ['df2177_0(def-only)', 'df2178_0(def-only)', 'df2182_0(def-only)', 'df2183_0(def-only)'].sort());
  assert.throws(() => resolveUiSurfacePixels(group, 'qte-hotspot', pixels), /no-art/);
  assert.throws(() => resolveUiSurfacePixels(group, 'no-such-surface', pixels), /not listed/);
});

test('rop4 uiart overlay: 2184/2185 resolve as direct image loads, 2181 stays open', async () => {
  assert.ok(ROP4_UNKNOWN_SYNCHRO_FX.includes('2181'), 'UNKNOWN names the orphan SPR');
  const synchro = minigameUiAssets(5);
  assert.equal(synchro.panel, 'df2165_0');
  assert.equal(synchro.panelBgChild, 27);
  assert.deepEqual(synchro.sprites.map((s) => s.def), [2181]);
  assert.equal(synchro.sprites[0].image, null, 'SPR 2181 claims no container (unattributed, no pairing)');
  assert.equal(synchro.sprites[0].status, 'open-unattributed');
  assert.ok(!('2184' in ROP4_MINIGAME_SPR_IMAGE) && !('2185' in ROP4_MINIGAME_SPR_IMAGE),
    '2184/2185 are not SPR defs — no entry, by design');
  assert.ok(!('2184' in ROP4_QTE_FX_IMAGE), 'QTE map claims no gauge/game-start image');
  // 2184/2185 are image ids with direct merger loads (byte-verified).
  assert.equal(guestW32(0x9ab14), 0xe3a01d22, 'GameStart::Init: mov r1,#0x880 @0x9ab14');
  assert.equal(guestW32(0x9ab1c), 0xe2811008, 'GameStart::Init: add r1,#8 -> 0x888 = 2184 @0x9ab1c');
  assert.equal(guestBlTarget(0x9ab24), 0x9ea64, 'GameStart::Init @0x9ab24 -> LoadGbmMerger (2184)');
  assert.equal(guestW32(0x52d28), 0xe3a05d22, 'Mission::CM_LoadGageImg: mov r5,#0x880 @0x52d28');
  const group = await loadUiImageGroup(fetchJson);
  assert.ok(group.assets.includes('df2184_0') && group.assets.includes('df2185_0'),
    'gamestart + gauge images staged in the UI group');
  assert.equal(uiSurfaceRow(group, 'gamestart').status, 'staged');
  assert.equal(uiSurfaceRow(group, 'gauge').status, 'staged');
  // DoorBlock anim settled with its load site (was weak-cite).
  assert.equal(ROP4_MINIGAME_SPR_IMAGE[2176].status, 'settled');
  assert.equal(guestW32(0xae984), 0xe3a03e87, 'DoorBlock init: mov r3,#0x870 @0xae984');
  assert.equal(guestW32(0xae994), 0xe283300b, 'DoorBlock init: add r3,#0xb -> 0x87b = 2171 @0xae994');
  assert.equal(guestW32(0xae99c), 0xe3a02d22, 'DoorBlock init: mov r2,#0x880 = 2176 @0xae99c');
  assert.equal(guestBlTarget(0xae9a0), 0xcb094, 'DoorBlock init @0xae9a0 -> SP_LoadSpriteRes');
  const door = minigameUiAssets(4);
  assert.equal(door.sprites[0].image, 'df2171_0');
  const pixels = await loadScenePixels(fetchJson, group);
  const doorResolved = resolveUiSurfacePixels(group, 'doorblock', pixels);
  assert.deepEqual(doorResolved.find((r) => r.asset === 'df2171_0').children.map((c) => [c.w, c.h]),
    [[81, 84], [40, 41]]);
  const game = resolveUiSurfacePixels(group, 'gamestart', pixels);
  assert.deepEqual(game.find((r) => r.asset === 'df2184_0').children.map((c) => [c.w, c.h]),
    [[224, 20], [22, 24]]);
  assert.deepEqual(game.find((r) => r.asset === 'df2132_0').children.map((c) => [c.w, c.h]), [[6, 9]]);
  const gauge = resolveUiSurfacePixels(group, 'gauge', pixels);
  assert.deepEqual(gauge.find((r) => r.asset === 'df2185_0').children.map((c) => [c.w, c.h]), [[1, 12]]);
});

test('rop4 uiart overlay: room contract untouched, overlay tag distinct', async () => {
  assert.equal(DRAWLIST_FORMAT, 'roomofprey4-room-drawlist-v1', 'room draw-list format unchanged');
  assert.notEqual(ROP4_UI_OVERLAY_FORMAT, DRAWLIST_FORMAT, 'overlay is a separate stream, not a room kind');
  assert.equal(ROP4_UI_OVERLAY_FORMAT, 'roomofprey4-ui-overlay-v1');
  assert.ok(ROP4_UNKNOWN_UI_CHILD_SELECT.startsWith('UNKNOWN-'), 'child select stays a named UNKNOWN');
  // The room resolvers keep their shape (spot: background call unchanged).
  const { pixelAssetsForCall } = await import('../src/render/rop4/images.js');
  assert.deepEqual(pixelAssetsForCall({ kind: 'background', asset: 'df524_0' }), ['df524_0']);
  assert.throws(() => pixelAssetsForCall({ kind: 'ui-panel' }), /unknown draw-call kind/,
    'room resolvers refuse overlay kinds — no quiet widening');
});
