// Consolidated unit suite (1 source file): tests/unit/rop5/rop5-asset-completeness.test.js
import { DEFAULT_ROOT, PINS, runRop5AssetCompleteness } from "../../../tools/asset-completeness-rop5.mjs";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { before } from "node:test";

/** Pack 5 (회색도시) asset COMPLETENESS: the tools/asset-completeness-rop5.mjs checker run over the
 *  tracked tree, plus negative controls proving the checker is not vacuous.
 *
 *  `npm run assets:verify -- --game 5` proves the tracked bytes equal the reviewed manifests; this
 *  suite proves the layer above — every file the manifest lists exists with its size and sha256 and
 *  nothing is unlisted, every original pack entry (4,394 + the 2 APK fonts) is accounted, the derived
 *  data (image-index.json, hot JSON, gameui/slm/sprite blobs) is the re-derived decode of the shipped
 *  containers, and every resource id the decoded data names (sprite parts -> image sets, form controls,
 *  slm elements, xlsx art slots, script operands, SOUND rows) resolves to a present file.
 *
 *  It needs no APK and no `.analysis/` pack (the pack-backed rop5-* suites do: they fail on a clean
 *  checkout with ENOENT on `.analysis/rop5/native/assets/game/city1.offline.pack`). Whole run: a few
 *  seconds. The deep LZMA re-decode of every container child (`--deep`) stays CLI-only.
 */

const ROOT = DEFAULT_ROOT;

let rep;
before(async () => {
  rep = await runRop5AssetCompleteness();
}, { timeout: 120_000 });

const check = (id) => rep.checks.find((c) => c.id === id);
const ev = (id) => check(id)?.evidence;
const failIds = (r) => r.checks.filter((c) => !c.ok).map((c) => c.id);

const CHECK_IDS = [
  'inventory.manifest-shape', 'inventory.files-present-sized-hashed', 'inventory.no-unlisted', 'inventory.case-fold',
  'inventory.lane-counts', 'inventory.git-tracked',
  'census.sections', 'reference.accounting', 'reference.runtime-equals-manifest',
  'containers.parse-and-census', 'containers.exact-eof', 'index.rederive', 'hot.json', 'blobs.children-complete',
  'script.decode', 'tables.parse', 'audio.bijection', 'audio.mp3-frames', 'fonts.truetype',
  'closure.sprites', 'closure.forms', 'closure.slm', 'closure.tables', 'closure.script', 'closure.coverage',
  'explain.script000', 'explain.xlsx', 'explain.font-caches', 'explain.bare',
  'sources.paths', 'sources.app-and-css',
  'packaging.build', 'packaging.service-worker', 'packaging.pins',
];

test('the whole checker passes: no failure in any check, every check present', () => {
  assert.deepEqual(rep.findings.filter((f) => f.severity === 'fail'), []);
  assert.equal(rep.ok, true);
  assert.deepEqual(rep.checks.map((c) => c.id), CHECK_IDS);
});

test('A. inventory: 6,003 listed files at their pinned size+sha256, 6,004 on disk, nothing unlisted, tracked by git', () => {
  assert.deepEqual(ev('inventory.manifest-shape'), { files: 6003, manifestBytes: 736967 });
  assert.deepEqual(ev('inventory.files-present-sized-hashed'), { verified: 6003, bytes: 418653321, missing: 0, badSize: 0, badSha: 0 });
  assert.deepEqual(ev('inventory.no-unlisted'), { onDisk: 6004, unlisted: 0, absent: 0, symlinks: 0 });
  assert.deepEqual(ev('inventory.case-fold'), { paths: 6004 });
  const lane = ev('inventory.lane-counts');
  assert.deepEqual(lane.lane.audio, [4177, 172273925]);
  assert.deepEqual(lane.lane.containers, [210, 222434852]);
  assert.equal(lane.lane.images[0], 72);
  assert.equal(lane.lane.blobs[0], 1541);
  assert.equal(lane.lane.fonts[0], 2);
  assert.deepEqual(lane.blobDirs, { 'gameui.png': 77, 'script000.png': 1, 'slm.png': 199, 'sprite.png': 1263, 'xlsx.png': 1 });
  const git = ev('inventory.git-tracked');
  if (!git.skipped) assert.deepEqual(git, { tracked: 6004, untracked: 0, stray: 0 });
  assert.equal(PINS.wholeTreeBytes, PINS.recordBytes + PINS.manifestBytes);
});

test('B. every one of the 4,396 reference entries is delivered byte-exact or preserved byte-exact; runtime pins == manifest', () => {
  const a = ev('reference.accounting');
  assert.deepEqual(a.classes, { audio: 4177, containers: 210, blobs: 2, fonts: 2, referenceOnly: 5 });
  assert.deepEqual(a.referenceOnly.map((r) => r.name).sort(), ['ftt윤바탕15028.png', 'ftt윤바탕15038.png', 'rList', 'splash.mp4', 'ua']);
  assert.deepEqual(ev('reference.runtime-equals-manifest'), { files: 6004, diff: 0 });
  assert.deepEqual(ev('census.sections'), { containers: 211, shipped: 210, refused: 3, raw: 4 });
});

test('C. derived data is re-derived from the shipped containers and equals what ships', () => {
  assert.deepEqual(ev('containers.parse-and-census'), { parsed: 211, fileLeaves: 3638, decodedBytes: 1230120032 });
  assert.deepEqual(ev('containers.exact-eof'), { leavesChecked: 3592, xlsxDiverged: 36, xlsxOverrunsEof: 1 });
  assert.deepEqual(ev('index.rederive'), { sets: 2051, placements: 8227, rgbaBytes: 1686756676, containersUsed: 206, imageContainers: 207, orphans: 0 });
  assert.deepEqual(ev('hot.json'), { hotSets: [264, 506, 544, 1156, 1157, 1158, 1160], images: 72, rgbaBytes: 5851176, dimBad: 0 });
  assert.deepEqual(ev('blobs.children-complete'), {
    'gameui.png': { children: 77, byteEqual: 77 },
    'slm.png': { children: 199, byteEqual: 199 },
    'sprite.png': { children: 1263, byteEqual: 1263 },
  });
  assert.deepEqual(ev('script.decode'), { chunks: 216, blocks: 23754, commands: 193004 });
  assert.deepEqual(ev('tables.parse'), { sets: 41, soundRows: 4177, poolBytes: 253444 });
});

test('D1. audio: SOUND sheet <-> audio/*.mp3 is a bijection (0 referenced-absent, 0 present-unreferenced); every mp3 opens with an MPEG frame', () => {
  assert.deepEqual(ev('audio.bijection'), { soundRows: 4177, audioFiles: 4177, referencedAbsent: 0, presentUnreferenced: 0 });
  const m = ev('audio.mp3-frames');
  assert.equal(m.files, 4177);
  assert.equal(m.validFirstFrame, 4177);
  assert.equal(m.bytes, 172273925);
  assert.equal(rep.counts.audioReferencedAbsent, 0);
  assert.equal(rep.counts.audioPresentUnreferenced, 0);
});

test('D2. closure: every id the data names resolves (sprite parts, form controls, slm elements, table art slots, script operands)', () => {
  const sp = ev('closure.sprites');
  assert.equal(sp.sprites, 1262);
  assert.equal(sp.frameParts, 204298);
  assert.equal(sp.partsUnresolved, 0);
  assert.equal(sp.cuts, 59381);
  assert.equal(sp.cutsBad, 0);
  assert.equal(sp.linksBad, 0);
  assert.equal(sp.imageSetsReferenced, 1254);
  assert.equal(sp.emptySpriteSets, 53);
  assert.deepEqual(ev('closure.forms'), { forms: 76, controlKinds: { Panel: 2622, Sprite: 2779, Custom: 31 }, spriteControls: 2779, unresolved: 0 });
  assert.deepEqual(ev('closure.slm'), { maps: 198, spriteElements: 1514, imageElements: 0, unresolved: 0 });
  const t = ev('closure.tables');
  assert.equal(t.characters.rows, 53);
  assert.deepEqual(t.characters.rowsWithoutSpriteSet, [28, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52]);
  assert.deepEqual(t.characters.rowsWithEmptySpriteSet, [16]);
  assert.equal(t.characters.cutInArtImages, 46);
  assert.deepEqual(t.set40, { row0Bytes: 4, slotsResolved: 11, qteRecords: 26, deadScreenBase: 764 });
  assert.deepEqual(t.closeups, { rows: 76, withArt: 76 });
  assert.deepEqual(t.clues, { rows: 6, iconImages: 16 });
  assert.deepEqual(t.worldMap, { rows: 22, mapRefs: 22 });
  const s = ev('closure.script');
  assert.deepEqual(s.dynamicOperands, {}, 'no var-sourced operand among the asset-bearing op families: the static enumeration is complete for them');
  assert.deepEqual(s.operandsChecked, {
    'op65-sound': 18376, 'op95-sound': 388, 'op97-sound': 5336, 'op101-sound': 1416,
    'op135-talkchar': 3117, 'op137-talkchar': 1650, 'op189-effsprite': 769, 'op190-effsprite': 928, 'op249-presprite': 127,
    'op197-cutin': 52, 'op198-cutin': 28, 'op199-cutin': 20, 'op200-cutin': 33, 'op201-closeup': 223,
    'op75-loadmap': 240, 'op76-loadmap': 49, 'op155-clue': 4, 'op186-deadscreen': 12,
  });
  assert.equal(s.directSoundIds, 3882);
  assert.deepEqual(s.engineIgnoredCharActionsPastDataCount, ['block 173131 op 137@38852: character 8 action 46 >= 42 data in sprite set 41']);
  assert.equal(s.op190MotionOperandsPastDataCount, 3);
  assert.deepEqual(ev('closure.coverage'), {
    sprite: { total: 1262, referenced: 893, unreferenced: 369 },
    image: { total: 2051, referenced: 1354, unreferenced: 697 },
    map: { total: 198, referenced: 165 },
    sound: { total: 4177, scriptDirect: 3882, neverNamedByScriptImmediates: 295 },
  });
});

test('E. the 3 refused + 1 opaque container and the 4 bare pack entries each have a computed verdict', () => {
  const ex = rep.explain;
  assert.equal(ex.script000.portNeeds, true);
  assert.equal(ex.script000.evidence.bytes, 702642);
  assert.equal(ex.xlsx.portNeeds, true);
  assert.equal(ex.xlsx.evidence.divergences, 36);
  assert.equal(ex.fontCaches.portNeeds, false);
  for (const f of ex.fontCaches.evidence) {
    assert.equal(f.codes, 2605);
    assert.equal(f.mismatched, 0, `${f.name}: every face-mapped cached advance == round(hmtx*size/upem) of the shipped yba.ttf`);
    assert.equal(f.matched, 2478);
    assert.equal(f.codesWithoutFaceGlyph, 127);
  }
  assert.deepEqual(ex.fontCaches.evidence.map((f) => f.size), [28, 38]);
  assert.equal(ex.bare.rList.portNeeds, false);
  assert.equal(ex.bare.ua.portNeeds, false);
  assert.equal(ex.bare.splashMp4.portNeeds, false);
  for (const p of Object.values(ex.bare.preservedAt)) assert.ok(fs.existsSync(path.join(ROOT, p)), `${p} preserved`);
});

test('F. sources, stylesheet and packaging: every requested path resolves, the font URLs are base-path safe, build/sw/pins cover pack 5', () => {
  assert.deepEqual(ev('sources.paths').families, [
    'audio/*', 'blobs/gameui.png/0.bin', 'blobs/gameui.png/1_*.bin', 'blobs/gameui.png/1_2.bin', 'blobs/gameui.png/1_35.bin', 'blobs/gameui.png/1_37.bin',
    'blobs/script000.png/container.bin', 'blobs/slm.png/0.bin',
    'blobs/slm.png/1_*.bin', 'blobs/sprite.png/1_*.bin', 'blobs/sprite.png/1_459.bin', 'blobs/xlsx.png/container.bin',
    'fonts/NanumGothic.ttf', 'fonts/yba.ttf',
    'image-index.json', 'images/set*_img*.json', 'manifest.json',
  ]);
  const css = ev('sources.app-and-css').urls;
  assert.equal(css.length, 2);
  for (const u of css) {
    assert.equal(u.rootAbsolute, false, `${u.url} must not be root-absolute (README: one build serves / and /roomofprey/)`);
    assert.match(u.underSubpath, /^\/roomofprey\/assets5\/fonts\//);
  }
  assert.deepEqual(ev('packaging.build'), { keep: 6004, dropped: 0, mode: 'all' });
  assert.deepEqual(ev('packaging.pins'), { wholeFiles: 6004, wholeBytes: 419390288 });
  assert.equal(ev('packaging.service-worker').pack5AudioBytes, 172273925);
});

// ---------------------------------------------------------------------------
// negative controls: a checker that cannot fail proves nothing
// ---------------------------------------------------------------------------

function linkTree(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const d = path.join(dst, e.name);
    if (e.isDirectory()) linkTree(s, d);
    else {
      try { fs.linkSync(s, d); } catch { fs.copyFileSync(s, d); }
    }
  }
}

/** A scratch repo root under os.tmpdir(): hard links of the two asset trees + copies of the text inputs the checker reads.
 *  Mutations always UNLINK before writing, so the real files are never touched, and the temp dir is always removed in `finally`. */
async function withScratchRoot(mutate, run) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rop5-completeness-'));
  try {
    linkTree(path.join(ROOT, 'public', 'assets5'), path.join(tmp, 'public', 'assets5'));
    linkTree(path.join(ROOT, 'reference', 'assets', 'rop5'), path.join(tmp, 'reference', 'assets', 'rop5'));
    for (const rel of ['scripts/build.mjs', 'public/sw.js', 'public/styles.css', 'tests/unit/rop6/rop6-build.test.js', 'docs/EXTRACTED_ASSETS.md', '.gitattributes', 'src/platform/adapters/ftt-asset-loader.js', 'src/runtime/browser-ports.js']) {
      fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true });
      fs.copyFileSync(path.join(ROOT, rel), path.join(tmp, rel));
    }
    fs.cpSync(path.join(ROOT, 'src/packs/rop5'), path.join(tmp, 'src/packs/rop5'), { recursive: true });
    mutate(tmp);
    return await run(tmp);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
const rewrite = (file, fn) => { const b = fs.readFileSync(file); fs.unlinkSync(file); fs.writeFileSync(file, fn(b)); };

test('negative control: the scratch root of an untouched copy passes (the controls below fail for the mutation alone)', async () => {
  const r = await withScratchRoot(() => {}, (root) => runRop5AssetCompleteness({ root }));
  assert.deepEqual(failIds(r), []);
});

test('negative control: one flipped byte in a sprite blob fails the size/sha pass and the container re-derivation', async () => {
  const r = await withScratchRoot(
    (tmp) => rewrite(path.join(tmp, 'public/assets5/blobs/sprite.png/1_5.bin'), (b) => { const c = Buffer.from(b); c[c.length - 1] ^= 0x01; return c; }),
    (root) => runRop5AssetCompleteness({ root }),
  );
  assert.ok(failIds(r).includes('inventory.files-present-sized-hashed'));
  assert.ok(failIds(r).includes('blobs.children-complete'));
});

test('negative control: a deleted mp3 and a stray file fail the presence and no-unlisted checks', async () => {
  const r = await withScratchRoot((tmp) => {
    fs.unlinkSync(path.join(tmp, 'public/assets5/audio/hc04d16.mp3'));
    fs.writeFileSync(path.join(tmp, 'public/assets5/blobs/sprite.png/stray.bin'), 'x');
  }, (root) => runRop5AssetCompleteness({ root }));
  const ids = failIds(r);
  assert.ok(ids.includes('inventory.files-present-sized-hashed'), 'missing mp3');
  assert.ok(ids.includes('inventory.no-unlisted'), 'stray file / absent file');
});

test('negative control: a root-absolute @font-face URL fails the base-path guard', async () => {
  const r = await withScratchRoot(
    (tmp) => rewrite(path.join(tmp, 'public/styles.css'), (b) => Buffer.from(b.toString('utf8').replace('url("assets5/fonts/yba.ttf")', 'url("/assets5/fonts/yba.ttf")'))),
    (root) => runRop5AssetCompleteness({ root }),
  );
  assert.deepEqual(failIds(r), ['sources.app-and-css']);
});

test('negative control: a stale dist-size pin fails packaging.pins', async () => {
  const r = await withScratchRoot(
    (tmp) => rewrite(path.join(tmp, 'tests/unit/rop6/rop6-build.test.js'), (b) => Buffer.from(b.toString('utf8').replace("'assets5': { n: 6004, bytes: 419390288 }", "'assets5': { n: 6004, bytes: 419390287 }"))),
    (root) => runRop5AssetCompleteness({ root }),
  );
  assert.deepEqual(failIds(r), ['packaging.pins']);
});

test('negative control: a sprite part pointing at an image that is not placed fails the closure', async () => {
  // sprite 1: rewrite the first frame part's image index to 0xffff (header-valid, nothing placed there)
  const r = await withScratchRoot((tmp) => {
    const rel = 'blobs/sprite.png/1_100.bin';
    const full = path.join(tmp, 'public/assets5', rel);
    let patched = null;
    rewrite(full, (b) => {
      const c = Buffer.from(b);
      const linkCount = c.readUInt32LE(0x18);
      let at = 28 + linkCount * 12;
      const frames = c.readUInt16LE(0x12);
      for (let f = 0; f < frames && patched === null; f += 1) {
        const parts = c.readUInt32LE(at);
        if (parts > 0) { c.writeUInt16LE(0xffff, at + 8); patched = at + 8; }
        at += 8 + parts * 12;
      }
      return c;
    });
    assert.notEqual(patched, null, 'sprite 100 has a frame with a part');
    // keep the manifest pin consistent so only the closure (not the sha pass) is under test
    const mf = path.join(tmp, 'public/assets5/manifest.json');
    rewrite(mf, (b) => {
      const m = JSON.parse(b.toString('utf8'));
      m.files[rel].sha256 = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
      return Buffer.from(JSON.stringify(m));
    });
  }, (root) => runRop5AssetCompleteness({ root }));
  assert.ok(failIds(r).includes('closure.sprites'), 'unresolved sprite part');
});
