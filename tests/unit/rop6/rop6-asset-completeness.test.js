// Consolidated unit suite (1 source file): tests/unit/rop6/rop6-asset-completeness.test.js
import { blobRelOfChild, buildContext, buildImageGraph, checkAudio, checkDerived, checkFiles, checkImages, checkLanes, checkReference, loadLaneContext, MAX_CONCURRENCY, mpegFrameLength, parseSfnt, probeMp3, runChecks, runtimeRelOfEntry, walkTree } from '../../../tools/asset-completeness-rop6.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test, { before } from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/** Pack 6 (회색도시 2) asset COMPLETENESS: the tools/asset-completeness-rop6.mjs checker run over
 *  the tracked tree, plus negative controls proving the checker is not vacuous.
 *
 *  `npm run assets:verify -- --game 6` proves the tracked bytes equal the reviewed manifests; this
 *  suite proves the layer above — every file listed exists with its size and sha256 and nothing is
 *  unlisted, every original pack entry (13,197) is accounted, the derived blobs are the decoded
 *  container children, and every resource id the decoded data names (image sets, sprite sets, SLM
 *  maps, costume sets, effect/item/art columns, audio rows, fonts) resolves to a present file.
 *  Whole run: about 10 s (the 1.16 GB hash pass streams, parallelism 2). The deep LZMA re-decode of
 *  every container child (`--deep`, minutes) and the temp-dir build (`--build`) stay CLI-only.
 */

let report;
before(async () => {
  report = await runChecks({ hash: true });
}, { timeout: 300_000 });

const laneOf = (name) => report.sections.lanes.lanes.find((l) => l.name.startsWith(name));

test('the whole checker passes: no failure in any section', () => {
  assert.deepEqual(report.failures, []);
  assert.equal(report.ok, true);
  assert.deepEqual(Object.keys(report.sections), ['files', 'reference', 'derived', 'images', 'lanes', 'code', 'audio', 'fonts', 'delivery']);
  for (const sec of Object.values(report.sections)) assert.equal(sec.ok, true, sec.name);
  assert.equal(MAX_CONCURRENCY, 2, 'parallelism ceiling of the tool');
});

test('A. files: all 14,978 listed files exist at their pinned size and sha256; no unlisted file, symlink or case twin', () => {
  const f = report.sections.files;
  assert.equal(f.listed, 14978);
  assert.equal(f.onDisk, 14979, '14,978 listed + manifest.json');
  assert.equal(f.listedBytes, 1164515699);
  assert.equal(f.hashed, 14978);
  assert.equal(f.bytesHashed, 1164515699);
  assert.deepEqual([f.missing, f.unlisted, f.sizeBad, f.shaBad, f.symlinks, f.foldTwins], [[], [], [], [], [], []]);
  assert.deepEqual(f.byDir, {
    containers: { n: 199, bytes: 421860084 },
    blobs: { n: 1789, bytes: 4536418 },
    audio: { n: 12982, bytes: 734720237 },
    banners: { n: 6, bytes: 900144 },
    fonts: { n: 1, bytes: 2326316 },
    '(root)': { n: 1, bytes: 172500 }, // image-index.json (manifest.json itself is not in its own record)
  });
});

test('B. reference: both reviewed manifests agree pin-for-pin and every one of the 13,197 originals is accounted', () => {
  const r = report.sections.reference;
  assert.equal(r.originals, 13197, '13,190 pack entries + the APK font + 6 APK banners');
  assert.equal(r.runtimePins, 14979);
  assert.deepEqual(r.originalsByRuntimeDir, { audio: 12982, banners: 6, blobs: 3, containers: 199, fonts: 1, 'reference-only': 6 });
  assert.equal(r.dedupePointers, 187, '187 audio originals are byte-identical to an earlier file; their path is a pointer, their own copy still ships');
  assert.deepEqual(r.preservedOnlyInReference.map((e) => e.name), ['.myst2_data_v1', '433.png', 'ftt윤바탕15053.png', 'libmyst2.png', 'rList', 'storage_align']);
  assert.equal(r.preservedVerified, 6, 'the six preserved-only originals re-hash to their pins');
  assert.equal(r.derivedRuntimeFiles, 1788);
  assert.deepEqual(r.derivedByDir, { blobs: 1786, 'image-index.json': 1, 'manifest.json': 1 });
  assert.equal(r.manifestSha, '2c946dd48d11413918335400a471ab75bc8f024f28deeb16b1945e70d187592d', 'public/assets6/manifest.json = the tracked reference runtime pin');
});

test('C. derived: 1,786 blob children are the decoded children of their containers; image-index.json, script000, xlsx recomputed', () => {
  const d = report.sections.derived;
  assert.equal(d.blobChildrenIdentical, 1786);
  assert.deepEqual(d.blobContainers, {
    'costume.png': { children: 29, blobsListed: 29, identical: 29 },
    'gameui.png': { children: 57, blobsListed: 57, identical: 57 },
    'slm.png': { children: 543, blobsListed: 543, identical: 543 },
    'sprite.png': { children: 1157, blobsListed: 1157, identical: 1157 },
  });
  assert.equal(d.imageIndexRecomputed, true);
  assert.deepEqual(d.script, { chunks: 367, blocks: 39618, commands: 303665 });
  assert.equal(d.xlsxSheets, 34);
});

test('D. images: 1,940 sets -> 195 image containers -> 3,728 children, exact pixel accounting, no orphan container or child', () => {
  const i = report.sections.images;
  assert.equal(i.imageSets, 1940);
  assert.equal(i.imageSetsResolved, 1940);
  assert.equal(i.imageRecords, 8316);
  assert.equal(i.rgbaBytes, 2432919564);
  assert.equal(i.imageContainers, 195, 'image.png (index) + image00..image193');
  assert.deepEqual(i.blobContainers, ['costume.png', 'gameui.png', 'slm.png', 'sprite.png']);
  assert.equal(i.containerChildren, 3728);
  assert.deepEqual(i.unusedContainers, []);
  assert.equal(i.unusedChildren, 0);
  assert.equal(i.deep, null, '--deep is CLI-only');
});

test('E. lanes: every id the decoded data names resolves — counts per lane', () => {
  const pin = (name, refs, targets) => {
    const l = laneOf(name);
    assert.ok(l, name);
    assert.deepEqual({ refs: l.refs, targets: l.distinctTargets, unresolved: l.unresolved }, { refs, targets, unresolved: 0 }, name);
  };
  pin('sprite.png sets', 1156, 1153);
  pin('slm.png map records', 542, 542);
  pin('map ids named by data', 763, 369);
  pin('gameui.png sprite groups', 3813, 139); // Wave 2 decoded all 5 slots of SpriteGroup @0x1bc7e8 (+1 in form 2, +5 in forms 4/5: 3807 -> 3813)
  pin('costume.png catalogue', 343, 316);
  pin('SET_13', 27, 27);
  pin('SET_09', 64, 59);
  pin('SET_11 item icons', 282, 242);
  pin('SET_21', 30, 30);
  pin('SET_18', 222, 222);
  pin('fixed host constants', 7, 7);
  pin('named host art tables', 130, 82); // +12 from ROP6_MAINMENU_PLACED_SETS covering all 27 Form-25 sets (unresolved: 0)
  const slm = laneOf('slm.png map records');
  assert.deepEqual(slm.absentIdsInRange, [312], 'map id 312 has no record (the device has no data node for it); nothing names it');
  assert.equal(slm.spriteChildren, 2451);
  assert.equal(slm.motionBeyondDataCount.count, 0);
  const maps = laneOf('map ids named by data');
  assert.deepEqual(maps.commands, { 72: 516, 73: 223 });
  assert.deepEqual(maps.hubMaps.slice(0, 6), [1, 31, 69, 170, 245, 322]);
  const gu = laneOf('gameui.png sprite groups');
  assert.equal(gu.slotsWithDataUnset, 37, 'slots whose data index is (s16)-1 (state unset): the engine paints nothing for them (+5 unset slot-4 entries in forms 4/5)');
  assert.deepEqual(laneOf('SET_09').op182SetsUsed.length > 0, true);
  assert.deepEqual(report.sections.lanes.census, {
    spriteSets: 1156,
    spriteSetsReachedByDecodedLanes: 876,
    imageSets: 1940,
    imageSetsReachedByDecodedLanes: 1631,
    mapRecords: 542,
    mapIdsNamedByScriptOrHubs: 369,
    mapRecordsNotNamedByScriptOrHubs: 173,
  });
  const sp = laneOf('sprite.png sets');
  assert.deepEqual(sp.partImageOutOfRange, [{ set: 909, imageSet: 1436, maxPartImage: 7, imageCount: 1 }], 'the one native data anomaly: sprite set 909 (shared image set with 911), named by no decoded lane');
  assert.ok(report.sections.lanes.findings.some((n) => /sprite set 909/.test(n) && /referenced by no decoded lane/.test(n)));
});

test('F. code: every literal asset path of the pack-6 host resolves; every template id space is staged without a hole', () => {
  const c = report.sections.code;
  assert.deepEqual(c.unresolved, []);
  assert.deepEqual(c.rootAbsolute, [], 'no "/assets6" root-absolute URL (the site is served under /roomofprey/)');
  assert.equal(c.literalPaths, 25); // +4 staged banner literals (banners/epi_0.png, shop_0.png, movie_0.png, shop_left_0.png)
  assert.deepEqual(c.templateFamilies.map((t) => t.family).sort(), ['blobs/costume.png/1_', 'blobs/gameui.png/1_', 'blobs/slm.png/1_', 'blobs/sprite.png/1_']);
  assert.deepEqual(c.idSpaces, {
    'blobs/sprite.png/1_<set>': { count: 1156, missing: 0 },
    'blobs/slm.png/1_<index>': { count: 542, missing: 0 },
    'blobs/gameui.png/1_<form>': { count: 56, missing: 0 },
    'blobs/costume.png/1_<model>': { count: 28, missing: 0 },
  });
  for (const lit of ['blobs/xlsx.png/container.bin', 'blobs/script000.png/container.bin', 'blobs/cmd.png/container.bin', 'fonts/NanumBarunGothic.ttf', 'image-index.json', 'containers/image02.png']) {
    assert.ok(c.literals.includes(lit), lit);
  }
});

test('G. audio: absent-but-referenced and present-but-never-referenced are exactly the explained sets', () => {
  const a = report.sections.audio;
  assert.equal(a.mp3Files, 12982);
  assert.equal(a.soundRows, 13455);
  assert.equal(a.soundRowsWithFile, 12982);
  assert.deepEqual(a.soundRowsFileIdx0, [0], 'row 0 is the single unplayable marker');
  assert.equal(a.soundRowsAbsent, 473);
  assert.deepEqual(a.soundRowsAbsentByKind, { vDigit: 472, other: ['8483:ybd32574c03.mp3'] }, 'the download lane: no staged bytes in the pack');
  assert.equal(a.shippedMp3NotInSoundSheet, 0, 'every shipped mp3 is addressable by a SOUND row');
  assert.deepEqual(a.exactStaticUnion, { ids: 10200, absent: 0 }, 'no script/voice/UI/title/collection consumer names an absent file');
  assert.deepEqual(a.consumerLanes.sound, { ids: 542, absent: 0 });
  assert.deepEqual(a.consumerLanes.op64, { ids: 9650, absent: 0 });
  assert.deepEqual(a.consumerLanes.band, { ids: 4075, absent: 42 });
  assert.deepEqual(a.namedByAnyLane, { ids: 12437, presentFiles: 12395 });
  assert.equal(a.referencedButAbsent.count, 42);
  assert.ok(a.referencedButAbsent.names.every((n) => /^v\d+\.mp3$/.test(n)), 'only download-lane v<digit> rows');
  assert.deepEqual(a.presentButNeverNamed, { files: 587, bytes: 16781418, byKind: { 'hash-named': 265, 's<digit>': 64, 'v<digit>': 258 } });
  assert.deepEqual(a.collectionSoundSheet, { rows: 30, absent: 0, notInCensus: 0 });
  assert.deepEqual(a.mp3Probe, { probed: 12982, noValidFrameChain: 0, withoutId3: 19, paddedBeforeFirstFrame: 12 });
  assert.equal(a.recordedCensusMatches, true, 'the stager-recorded P6-AN census (delivery.audioDecision.census) equals this re-derivation from the shipped bytes');
});

test('H. fonts: the staged face is a checksum-clean OTTO sfnt the host names', () => {
  const f = report.sections.fonts;
  assert.equal(f.bytes, 2326316);
  assert.equal(f.flavor, 'OTTO');
  assert.equal(f.tables.length, 13);
  assert.deepEqual(f.hostFontFiles, ['fonts/NanumBarunGothic.ttf']);
  assert.equal(f.faceMetricsParse, 'ok');
});

test('I. delivery: the build copy list keeps pack 6 (and 5) whole; the dist pins equal the record arithmetic; sw.js has no pack rule', () => {
  const d = report.sections.delivery;
  assert.deepEqual(d.packs.assets6, {
    recordFiles: 14978, recordBytes: 1164515699, deliveredByBuild: 14979, dropped: 0, audioDecision: 'all', audioListed: 12982, audioMissing: 0, missing: 0, unlisted: 0, sizeBad: 0, manifestBytes: 1752763,
  });
  assert.equal(d.packs.assets5.deliveredByBuild, 6004);
  assert.equal(d.packs.assets5.audioMissing, 0, 'no assets5 audio is missing for the build');
  assert.deepEqual([d.packs.assets5.missing, d.packs.assets5.unlisted, d.packs.assets5.sizeBad], [0, 0, 0]);
  assert.deepEqual(d.expected, {
    assets6Delivered: 14979, assets6RecordBytes: 1164515699, assets6DistFiles: 14980, assets6DistBytes: 1166293403, assets5Delivered: 6004, assets5DistBytes: 419390288,
  });
  assert.deepEqual(d.slimBootManifest, { bytes: 24941, containerPins: 199 });
  assert.ok(Object.values(d.testPinsPresent).every(Boolean), 'tests/rop6-build.test.js carries every pin');
  if (d.git.available) {
    assert.equal(d.git.tracked, 14979, 'a fresh clone receives every record file + manifest.json');
    assert.deepEqual([d.git.missingFromIndex, d.git.trackedNotListed, d.git.untracked], [[], [], []]);
    assert.equal(d.git.textAttr, 'unset', 'public/assets6/** is -text: no EOL rewriting can break a pin');
  }
  assert.equal(d.serviceWorker.mentionsAssets6, false);
  assert.equal(d.serviceWorker.sameOriginGetCacheFirst, true);
  assert.deepEqual(d.buildPackTrees, ['assets5', 'assets6']);
  assert.deepEqual(d.buildNeverShip, ['assets6.next']);
});

test('J. every native item the port does not stage is explained (native behaviour, port need, substitute)', () => {
  const items = Object.fromEntries(report.unstaged.map((u) => [u.item, u]));
  for (const name of ['.myst2_data_v1', '433.png', 'cmd.png', 'ftt윤바탕15053.png', 'libmyst2.png', 'rList', 'script000.png', 'storage_align', 'xlsx.png']) {
    const u = items[name];
    assert.ok(u, name);
    assert.ok(u.nativeBehaviour && u.portNeed && u.substitute, `${name} carries all three explanations`);
    assert.ok(u.sha256 && Number.isInteger(u.bytes), `${name} is pinned by the reviewed original manifest`);
  }
  assert.match(items['script000.png'].portNeed, /REQUIRED/);
  assert.match(items['xlsx.png'].portNeed, /REQUIRED/);
  assert.match(items['433.png'].kind, /JPEG 580x240/);
  const refused = report.unstaged.filter((u) => !/^APK/.test(u.item)).map((u) => u.item).sort();
  assert.equal(refused.length, 9, '5 manifest-refused + 3 bare entries + the opaque xlsx container');
});

// ---------------------------------------------------------------------------
// negative controls: the checker must FAIL on every defect class it claims to catch
// ---------------------------------------------------------------------------

async function miniTree(extra = {}) {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'rop6-completeness-'));
  const mk = async (rel, body) => { await fsp.mkdir(path.dirname(path.join(dir, rel)), { recursive: true }); await fsp.writeFile(path.join(dir, rel), body); };
  const sha = (b) => createHash('sha256').update(b).digest('hex');
  const files = { 'audio/a.mp3': Buffer.from('aaaa'), 'containers/c.png': Buffer.from('cccccc'), ...extra };
  const record = {};
  for (const [rel, body] of Object.entries(files)) { await mk(rel, body); record[rel] = { bytes: body.length, sha256: sha(body) }; }
  await mk('manifest.json', '{}');
  const ctx = {
    manifest: { files: record },
    tree: await walkTree(dir),
    abs: (rel) => path.join(dir, rel),
  };
  return { dir, ctx, mk };
}

test('negative: a clean mini tree passes; tamper / same-size tamper / missing / unlisted / symlink / case twin each fail', async () => {
  const { dir, ctx, mk } = await miniTree();
  try {
    const clean = await checkFiles(ctx, { hash: true });
    assert.equal(clean.ok, true, clean.failures.join('; '));
    assert.equal(clean.hashed, 2);
    // same-size tamper: size check passes, sha check must catch it
    await fsp.writeFile(path.join(dir, 'audio/a.mp3'), Buffer.from('aaab'));
    const sameSize = await checkFiles({ ...ctx, tree: await walkTree(dir) }, { hash: true });
    assert.equal(sameSize.ok, false);
    assert.deepEqual(sameSize.shaBad, ['audio/a.mp3']);
    assert.deepEqual(sameSize.sizeBad, []);
    assert.equal((await checkFiles({ ...ctx, tree: await walkTree(dir) }, { hash: false })).ok, true, '--no-hash is size-only (documented)');
    await fsp.writeFile(path.join(dir, 'audio/a.mp3'), Buffer.from('aaaa'));
    // size tamper
    await fsp.writeFile(path.join(dir, 'containers/c.png'), Buffer.from('c'));
    assert.deepEqual((await checkFiles({ ...ctx, tree: await walkTree(dir) }, { hash: false })).sizeBad, ['containers/c.png']);
    await fsp.writeFile(path.join(dir, 'containers/c.png'), Buffer.from('cccccc'));
    // unlisted
    await mk('audio/extra.mp3', 'x');
    const unlisted = await checkFiles({ ...ctx, tree: await walkTree(dir) }, { hash: false });
    assert.deepEqual(unlisted.unlisted, ['audio/extra.mp3']);
    assert.equal(unlisted.ok, false);
    await fsp.rm(path.join(dir, 'audio/extra.mp3'));
    // case/NFC twin: construct trees with colliding paths directly so the
    // checkFiles() foldTwins detector is exercised identically on both
    // case-sensitive (Linux ext4) and case-insensitive (Windows NTFS / macOS APFS)
    // filesystems without overwriting audio/a.mp3 on disk.
    const baseTree = await walkTree(dir);
    const caseTwinFiles = new Map(baseTree.files);
    caseTwinFiles.set('audio/A.mp3', 4);
    const twin = await checkFiles({ ...ctx, tree: { ...baseTree, files: caseTwinFiles } }, { hash: false });
    assert.equal(twin.foldTwins.length, 1);
    assert.equal(twin.ok, false);
    const nfcTwinFiles = new Map(baseTree.files);
    nfcTwinFiles.set('audio/\u00e9.mp3', 4);
    nfcTwinFiles.set('audio/e\u0301.mp3', 4);
    const nfcTwin = await checkFiles({ ...ctx, tree: { ...baseTree, files: nfcTwinFiles } }, { hash: false });
    assert.equal(nfcTwin.foldTwins.length, 1);
    assert.equal(nfcTwin.ok, false);
    // symlink
    await fsp.symlink(path.join(dir, 'audio/a.mp3'), path.join(dir, 'audio/link.mp3'));
    const link = await checkFiles({ ...ctx, tree: await walkTree(dir) }, { hash: false });
    assert.equal(link.symlinks.length, 1);
    assert.equal(link.ok, false);
    await fsp.rm(path.join(dir, 'audio/link.mp3'));
    // missing
    await fsp.rm(path.join(dir, 'audio/a.mp3'));
    const gone = await checkFiles({ ...ctx, tree: await walkTree(dir) }, { hash: true });
    assert.deepEqual(gone.missing, ['audio/a.mp3']);
    assert.equal(gone.ok, false);
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
});

test('negative: sfnt checksum, mp3 frame chain and entry naming rules reject what they should', async () => {
  const font = new Uint8Array(fs.readFileSync(path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..', 'public/assets6/fonts/NanumBarunGothic.ttf')));
  assert.deepEqual(parseSfnt(font).problems, []);
  const bad = font.slice();
  bad[bad.length - 1] ^= 0xff; // the last byte belongs to the last table's data
  assert.ok(parseSfnt(bad).problems.length > 0, 'a flipped table byte breaks a checksum');
  const cut = font.slice(0, 1000);
  assert.ok(parseSfnt(cut).problems.some((p) => /overruns/.test(p)), 'a truncated font overruns its table directory');
  // mp3: a real frame header chain passes, noise fails
  const frame = Buffer.alloc(417); // MPEG1 L3 128 kbps 44.1 kHz = 417 bytes
  frame.set([0xff, 0xfb, 0x90, 0x00], 0);
  assert.equal(mpegFrameLength(frame, 0), 417);
  assert.equal(mpegFrameLength(Buffer.from([0xff, 0xfb, 0xf0, 0x00]), 0), 0, 'bitrate index 15 is invalid');
  assert.equal(mpegFrameLength(Buffer.from([0x00, 0x00, 0x00, 0x00]), 0), 0);
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'rop6-mp3-'));
  try {
    const good = Buffer.concat([Buffer.alloc(5), frame, frame, frame]);
    const noise = Buffer.alloc(5000, 0x41);
    await fsp.writeFile(path.join(dir, 'good.mp3'), good);
    await fsp.writeFile(path.join(dir, 'noise.mp3'), noise);
    const fg = await fsp.open(path.join(dir, 'good.mp3'), 'r');
    const fn = await fsp.open(path.join(dir, 'noise.mp3'), 'r');
    try {
      assert.deepEqual(await probeMp3(fg), { ok: true, id3: false, lead: 5 });
      assert.equal((await probeMp3(fn)).ok, false);
    } finally { await fg.close(); await fn.close(); }
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
  // naming rules the original accounting relies on
  assert.equal(runtimeRelOfEntry({ name: 'x.mp3' }), 'audio/x.mp3');
  assert.equal(runtimeRelOfEntry({ name: 'image00.png' }), 'containers/image00.png');
  assert.equal(runtimeRelOfEntry({ name: 'xlsx.png' }), 'blobs/xlsx.png/container.bin');
  assert.equal(runtimeRelOfEntry({ name: 'assets/NanumBarunGothic.png' }), 'fonts/NanumBarunGothic.ttf');
  assert.equal(runtimeRelOfEntry({ name: 'assets/banners/shop_0.png' }), 'banners/shop_0.png');
  assert.equal(runtimeRelOfEntry({ name: 'rList' }), null);
  assert.equal(blobRelOfChild('slm.png', '/0'), 'blobs/slm.png/0.bin');
  assert.equal(blobRelOfChild('slm.png', '/1/312'), 'blobs/slm.png/1_312.bin');
});

// the same defects injected into the REAL context (in-memory copies of the two manifests and the tree
// listing; nothing on disk is touched): each section must turn red for the defect it claims to catch
test('negative: reference, derived, images, lanes and audio sections each fail on an injected defect', async () => {
  const ctx = await buildContext();
  const mutated = (fn) => {
    const c = { ...ctx, manifest: structuredClone(ctx.manifest), ref: structuredClone(ctx.ref), tree: { ...ctx.tree, files: new Map(ctx.tree.files) } };
    fn(c);
    return c;
  };
  // reference: an original whose bytes differ from its runtime pin; a pin only one manifest knows
  const r1 = await checkReference(mutated((c) => { c.ref.entries[10].sha256 = '0'.repeat(64); }), { hash: false });
  assert.equal(r1.ok, false);
  assert.match(r1.failures.join('\n'), /no runtime file .* pinned to the original's bytes/);
  const r2 = await checkReference(mutated((c) => { delete c.ref.runtime.files['audio/s472.mp3']; }), { hash: false });
  assert.match(r2.failures.join('\n'), /pinned only by public\/assets6\/manifest\.json/);
  const r3 = await checkReference(mutated((c) => { c.ref.entries.pop(); }), { hash: false });
  assert.equal(r3.ok, false, 'an unaccounted original (the APK font) turns the section red');
  // derived: a staged blob that is not its container child
  const d1 = await checkDerived(mutated((c) => { c.manifest.files['blobs/slm.png/1_5.bin'].sha256 = '1'.repeat(64); }));
  assert.equal(d1.ok, false);
  assert.match(d1.failures.join('\n'), /blobs\/slm\.png\/1_5\.bin: decoded child differs/);
  const d2 = await checkDerived(mutated((c) => { delete c.manifest.files['blobs/sprite.png/1_7.bin']; }));
  assert.match(d2.failures.join('\n'), /container child\(ren\) have no blob/);
  // images + lanes: a staged container removed from the record leaves sets with no pixels, and every sprite/UI/costume ref into them red
  const cut = mutated((c) => { delete c.manifest.files['containers/image10.png']; });
  const ftt = await import("../../../src/platform/primitives/ftt-container.js");
  const graph = await buildImageGraph(cut, ftt);
  assert.ok(graph.problems.length > 0 && graph.problems.every((p) => /image10\.png not staged/.test(p)));
  const i1 = await checkImages(cut, { graph });
  assert.equal(i1.ok, false);
  const l1 = await checkLanes(cut, { L: await loadLaneContext(cut, graph) });
  assert.equal(l1.ok, false);
  assert.match(l1.failures.join('\n'), /sprite\.png sets -> image sets: \d+ unresolved/);
  const l2 = await checkLanes(mutated((c) => { delete c.manifest.files['blobs/slm.png/1_100.bin']; }));
  assert.match(l2.failures.join('\n'), /slm\.png map records: 1 unresolved/);
  // audio: an exact-lane file removed from the tree (the title BGM) must be caught
  const a1 = await checkAudio(mutated((c) => { c.tree.files.delete('audio/s472.mp3'); }), { hash: false });
  assert.equal(a1.ok, false);
  assert.match(a1.failures.join('\n'), /EXACT consumer lanes/);
});
