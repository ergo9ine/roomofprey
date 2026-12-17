// Consolidated unit suite (1 source file): tests/unit/rop6/rop6-stage.test.js
import { DEFAULT_PACK, displayName, extractEntry, readCentralDirectory } from '../../../scripts/rop6-pack.mjs';
import { parseRoP6StageArgs, ROP6_AUDIO_BAND_OPS, ROP6_AUDIO_DECISION, rop6AudioEnumerableFiles, stageRoP6ReachableManifest } from '../../../scripts/rop6-stage.mjs';
import { rop6ChannelOk, rop6SoundAction } from '../../../src/packs/rop6/core/audio.js';
import { decodeRoP6File } from '../../../src/packs/rop6/core/script.js';
import { getRoP6SoundFileName, parseRoP6Tables } from '../../../src/packs/rop6/core/tables.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/** Pack-6 staging proofs: the tree under public/assets6 against the pack's
 *  own bytes — census with a stable hash, byte-identity, refusal paths.
 *
 * Owns ONLY this file. Reads (never writes): public/assets6/**, the
 * gitignored pack + guest binaries under .analysis/rop6/. Run `node
 * scripts/rop6-stage.mjs` first (gitignored trees regenerate; the two
 * census JSONs are tracked).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const OUT = path.join(ROOT, 'public/assets6');
const MANIFEST_PATH = path.join(OUT, 'manifest.json');
const shaBytes = (u8) => crypto.createHash('sha256').update(u8).digest('hex');
const shaFile = (p) => {
  const h = crypto.createHash('sha256');
  const fd = fs.openSync(p, 'r');
  try {
    const buf = Buffer.alloc(8 * 1024 * 1024);
    for (;;) {
      const n = fs.readSync(fd, buf, 0, buf.length, null);
      if (n <= 0) break;
      h.update(buf.subarray(0, n));
    }
  } finally {
    fs.closeSync(fd);
  }
  return h.digest('hex');
};
assert.ok(fs.existsSync(MANIFEST_PATH), 'run `node scripts/rop6-stage.mjs` first (manifest written LAST = complete stage)');
const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));

test('census: manifest is byte-stable across re-stages (stable hash)', () => {
  assert.equal(manifest.kind, 'rop6.manifest');
  assert.equal(manifest.packEntries, 13190);
  // sha256 of the whole manifest.json: THE census hash. Re-staging must
  // reproduce it (idempotence was proven over 3 consecutive runs).
  // [P6-U MOVE-BACK] 174f8cb4e5aabbb3a5a24f59e28ee75b90309619ecdeb24ebecef1ac3e6ffea7
  //   -> 5fd5f5c41e76c1036127c5cb7f568c257b0f456f0ac89dfe1b54987396d5f1d1.
  //   The ONLY delta is delivery{design-string,hotDecision} recording the
  //   MEASURED hot-set verdict (.analysis/rop6/audit/U-hot.md): every one of
  //   the 14,972 file pins and every counts/containers/refused/raw/opaque
  //   field was field-compared byte-identical against the round-1 manifest
  //   (`git show HEAD:public/assets6/manifest.json`), and image-index.json
  //   did not move at all. Restoring the old hash means someone edited
  //   delivery without re-measuring, or the stage wrote different bytes.
  // [P6-AE MOVE-BACK] 5fd5f5c4…f1d1 -> f6a188c1c339e12004583a7e09bf1e0948c1c3bca521b77d82689d9f183325d3.
  //   The ONLY delta is delivery{stagedAudio, audioDecision} recording the MEASURED
  //   audio-delivery decision (keep-all — .analysis/rop6/audit/AE-audio-delivery.md),
  //   applied in-place from scripts/rop6-stage.mjs's exported ROP6_AUDIO_DECISION.
  //   All 14,972 file pins stayed byte-identical and audio/ was UNCHANGED.
  // [P6-AN MOVE-BACK] f6a188c1…25d3 -> aefe6746a0f11498cddb6021df043305c119a36bb0b8f2b20c3343dc3cdc15e0.
  //   The audio census of that record was FALSE (AK-gate4 §5): the 547/103,784,733 B
  //   "statically-enumerable union" missed the op64 voice lane (9,650 ids over
  //   29,929 commands — this round's walk) and the six xlsx/operand-fed consumers.
  //   P6-AN RE-DERIVED every consumer, FLIPPED the decision to the NAMED SET
  //   (12,395 files / 717,938,819 B) and rebuilt the record IN PLACE from the
  //   stager's exported ROP6_AUDIO_DECISION. Manifest bytes 1,749,955 -> 1,751,924
  //   (delivery keys order-preserving; stagedAudio stays 'all': the LIVE audio/
  //   tree is untouched at 12,982 / 734,720,237 B until the orchestrator swaps
  //   public/assets6.next in). All 14,972 file pins byte-identical — the
  //   `tree == manifest` test re-hashes every one. Restoring the old hash means
  //   someone edited delivery without the re-derived census.
  // [P6-PINS2 MOVE-BACK] aefe6746.. -> 9d30ebd7.. (+24 B raw[2]-only: +mode:all/pruned:0; 1751956->1751980 B; 14,972 pins + image-index MATCH; AO-play4.md R10p2-b/c + AV48 C1).
  // [p6-INT6 MOVE-BACK] 9d30ebd7.. -> f895e6c0.. (AUA x STAGE census: scriptSoundOps 538/103638545
  // -> 542/104179309 + 72-char note; size-preserving, 1751980 B stable, 14,972 pins identical).
  // [Wave0 MOVE-BACK] f895e6c0.. -> 2c946dd4.. (+6 staged APK banner pins: 14,972 -> 14,978
  //   record files, +900,144 B; manifest 1,751,980 -> 1,752,763 B; rawFiles 4 -> 5 with the
  //   new apk-banners raw entry; image-index.json unchanged).
  assert.equal(shaFile(MANIFEST_PATH), '2c946dd48d11413918335400a471ab75bc8f024f28deeb16b1945e70d187592d');
  assert.equal(shaFile(path.join(OUT, 'image-index.json')), '82df2e23d55a25593fbdfb2033a971804dc5c74910f90a093416c178b6f80ffe');
});

test('census: delivery design in numbers (containers-as-is, hot list empty)', () => {
  assert.deepEqual(manifest.counts, {
    fttContainers: 199,
    magic0Containers: 1, // xlsx (parsed structurally, staged whole)
    opaqueContainers: 1,
    imageSets: 1940,
    imageFiles: 194,
    stagedImages: 8316,
    stagedRgbaBytes: 2432919564,
    hotImages: 0,
    hotRgbaBytes: 0,
    refused: 5,
    orphans: 0,
    nonPng: { mp3: 12982, mp4: 0, bare: ['.myst2_data_v1', 'rList', 'storage_align'] },
    rawFiles: 5,
    rawAudioFiles: 12982,
  });
  assert.equal(manifest.delivery.containerFiles, 199);
  assert.equal(manifest.delivery.containerBytes, 421860084);
  assert.deepEqual(manifest.delivery.hotSets, []);
  assert.deepEqual(manifest.delivery.measured, {
    packBytes: 1179147817,
    fttContainerBytes: 421860084,
    decodedChildBytes: 2124487084, // fully LZMA-decoded 2.12 GB in ~76 s
    audioBytes: 734720237,
  });
  // [P6-U] the hot-set question is now ANSWERED BY MEASUREMENT, and the
  // answer is recorded in the manifest itself (provenance
  // .analysis/rop6/audit/U-hot.md): the real boot+title+play touches exactly
  // one image set (463 — title art), and hot-staging it was tried FOR REAL
  // and rejected on the numbers below.
  assert.match(manifest.delivery.design, /EMPTY BY MEASUREMENT/);
  assert.deepEqual(manifest.delivery.hotDecision, {
    runtimeTouches: [463],
    candidateRejected: {
      set: 463,
      hotImages: 23,
      hotJsonBytes: 21771696, // staged all-23 base64 JSON (measured, not estimated)
      hotRgbaBytes: 16323752,
      replacedContainerBytes: 7108808, // containers/image.png + containers/image46.png
      titlePaintImageWire: { containerPath: 7108808, hotPath: 8611355 },
      firstPaintMsNode: { containerPath: 611.9, hotPath: 29.5 },
      byteEqualityProven: '23/23 rgba+dims+src identical hot vs container',
      verdict: 'rejected: hot ships 3.06x the bytes it shortcuts and +21.1% first-paint image wire; the ~580 ms JS decode it saves is once-per-session (cached, evictable, HTTP-cached on reload)',
    },
  });
  assert.equal(fs.existsSync(path.join(OUT, 'containers', 'xlsx.png')), false);
  // the measured candidate was REJECTED, so nothing ships hot; git cannot track an empty directory, so a
  // fresh checkout has NO images/ at all — absent and empty are the same state (nothing to request)
  const imagesDir = path.join(OUT, 'images');
  assert.equal(fs.existsSync(imagesDir) ? fs.readdirSync(imagesDir).length : 0, 0);
});

test('tree == manifest: every pinned file exists at pinned size with pinned sha256', () => {
  const rels = Object.keys(manifest.files);
  assert.equal(rels.length, 14978);
  let bytes = 0;
  for (const rel of rels) {
    const p = path.join(OUT, rel);
    const st = fs.statSync(p);
    assert.equal(st.size, manifest.files[rel].bytes, rel);
    assert.equal(shaFile(p), manifest.files[rel].sha256, rel);
    bytes += st.size;
  }
  assert.equal(bytes, 1164515699); // pinned staged payload (excludes manifest itself)
  // nothing on disk beyond the manifest's pins (plus the manifest itself)
  // Recurse on what the filesystem SAYS is a directory, not on the dirent type.
  // The repo verifies every commit against an exported index with the gitignored
  // asset trees junctioned in, and a junction is a symbolic link rather than a
  // directory entry — a dirent-typed walk would treat `containers/`, `images/`,
  // `audio/`, `blobs/` and `fonts/` as FILES there and report the staged tree as
  // five bogus entries. `statSync` follows the link, so this walk sees the same
  // tree in the working copy and in the export.
  const walk = (d, acc) => {
    for (const e of fs.readdirSync(d)) {
      const f = path.join(d, e);
      if (fs.statSync(f).isDirectory()) walk(f, acc);
      else acc.push(path.relative(OUT, f).split(path.sep).join('/'));
    }
    return acc;
  };
  const disk = walk(OUT, []).sort();
  assert.deepEqual(disk, [...rels, 'manifest.json'].sort());
});

test('containers are byte-identical to the pack entries they came from', () => {
  const samples = ['image.png', 'image00.png', 'image58.png', 'image100.png', 'image193.png', 'gameui.png', 'sprite.png', 'slm.png', 'costume.png'];
  for (const name of samples) {
    const { data } = extractEntry(DEFAULT_PACK, name); // crc32-verified read
    const disk = fs.readFileSync(path.join(OUT, 'containers', name));
    assert.equal(disk.length, data.length, name);
    assert.ok(disk.equals(data), `${name} staged bytes != pack bytes`);
  }
  // opaque/raw whole-bytes identities too
  for (const [name, rel] of [['xlsx.png', 'blobs/xlsx.png/container.bin'], ['script000.png', 'blobs/script000.png/container.bin'], ['cmd.png', 'blobs/cmd.png/container.bin']]) {
    const { data } = extractEntry(DEFAULT_PACK, name);
    assert.ok(fs.readFileSync(path.join(OUT, ...rel.split('/'))).equals(data), rel);
  }
});

test('raw servables: mp3 + font pass through unchanged; names are the engine\'s', () => {
  const small = extractEntry(DEFAULT_PACK, 'ab73f3e470f.mp3');
  assert.ok(fs.readFileSync(path.join(OUT, 'audio', 'ab73f3e470f.mp3')).equals(small.data));
  const big = extractEntry(DEFAULT_PACK, 's492.mp3'); // 4,145,540 B largest
  assert.equal(big.data.length, 4145540);
  assert.ok(fs.readFileSync(path.join(OUT, 'audio', 's492.mp3')).equals(big.data));
  const audio = fs.readdirSync(path.join(OUT, 'audio'));
  assert.equal(audio.length, 12982);
  const { entries } = readCentralDirectory(DEFAULT_PACK);
  const packMp3 = new Set(entries.map(displayName).filter((n) => n.endsWith('.mp3')));
  assert.equal(audio.filter((n) => !packMp3.has(n)).length, 0);
  const font = fs.readFileSync(path.join(OUT, 'fonts', 'NanumBarunGothic.ttf'));
  const srcFont = fs.readFileSync(path.join(ROOT, '.analysis/rop6/native/assets/NanumBarunGothic.png'));
  assert.ok(font.equals(srcFont), 'staged TTF != APK asset bytes');
  assert.equal(font.readUInt32BE(0), 0x4f54544f); // 'OTTO' CFF — pack 6's font is not the TrueType pair pack 5 shipped
  const rawKinds = manifest.raw.map((r) => r.kind).sort();
  assert.deepEqual(rawKinds, ['apk-banners', 'audio-files', 'font-sfnt', 'script-bytes', 'theater-lua']);
  const bannerRaw = manifest.raw.find((r) => r.kind === 'apk-banners');
  assert.deepEqual(bannerRaw, { name: '*.png', rel: 'banners/', bytes: 900144, sha256: null, kind: 'apk-banners', count: 6 });
  assert.equal(fs.readdirSync(path.join(OUT, 'banners')).length, 6, 'six staged APK banners on disk');
});

test('refusals: five named entries with structural reasons; nothing guessed shipped', () => {
  assert.deepEqual(manifest.refused.map((r) => r.name).sort(),
    ['433.png', 'cmd.png', 'ftt윤바탕15053.png', 'libmyst2.png', 'script000.png']);
  const by = Object.fromEntries(manifest.refused.map((r) => [r.name, r.reason]));
  assert.match(by['433.png'], /JPEG/);
  assert.match(by['cmd.png'], /theater Lua/);
  assert.match(by['ftt윤바탕15053.png'], /tag byte 0x35/);
  assert.match(by['libmyst2.png'], /ELF/);
  assert.match(by['script000.png'], /0x6f/);
  // none of the refused names appear as containers
  for (const name of Object.keys(by)) {
    assert.equal(fs.existsSync(path.join(OUT, 'containers', name)), false, name);
  }
  // the refusal record itself must survive JSON round-trip untouched (the
  // runtime reads the manifest and refuses BY NAME; a refusal never crashes a
  // caller — tests/rop6-pack.test.js pins the throwing helpers).
  const again = JSON.parse(JSON.stringify(manifest));
  assert.deepEqual(again.refused, manifest.refused);
});

test('missing asset: manifest simply has no pin (named lookup fails clean)', () => {
  assert.equal(manifest.files['containers/nope.png'], undefined);
  assert.equal(manifest.files['images/set0000_img00.json'], undefined); // hot list empty
  // xlsx child decode is NOT offered (opaque) — only the whole container:
  assert.equal(manifest.files['blobs/xlsx.png/0.bin'], undefined);
  assert.notEqual(manifest.files['blobs/xlsx.png/container.bin'], undefined);
  // gameui/sprite/slm/costume DO expose decoded children as blobs (pinned;
  // nested child paths are flattened with `_`: root /1 child 999 -> 1_999):
  assert.notEqual(manifest.files['blobs/gameui.png/0.bin'], undefined);
  assert.notEqual(manifest.files['blobs/gameui.png/1_9.bin'], undefined); // 57 children
  assert.notEqual(manifest.files['blobs/sprite.png/1_999.bin'], undefined); // 1,157 children
  assert.notEqual(manifest.files['blobs/slm.png/1_99.bin'], undefined); // 543 children
  assert.notEqual(manifest.files['blobs/costume.png/1_9.bin'], undefined); // 29 children
});

test('xlsx divergence table comes from pack-6 bytes (5, not pack-5 36)', () => {
  assert.equal(manifest.opaque.length, 1);
  assert.equal(manifest.opaque[0].name, 'xlsx.png');
  const d = manifest.opaque[0].diverged;
  assert.equal(d.length, 5);
  assert.deepEqual(d.map((x) => x.path), ['/1/0', '/1/34', '/1/35', '/1/36', '/1/37']);
  assert.deepEqual(d.map((x) => [x.span, x.workerRead]), [[8, 12], [4, 8], [4, 8], [4, 8], [4, 8]]);
  assert.deepEqual(d.map((x) => x.inFile), [true, true, true, true, false]);
  // /1/37 @180768 is the LAST child: the worker would read 8 B past EOF —
  // the same engine-OOB shape pack 5 found at its /1/44 (different build,
  // different addresses: offsets above are pack-6 container bytes).
});

test('Korean-safe: manifest and index are UTF-8 clean (no U+FFFD)', () => {
  for (const f of ['manifest.json', 'image-index.json']) {
    const text = fs.readFileSync(path.join(OUT, f), 'utf8');
    assert.equal((text.match(/\uFFFD/g) || []).length, 0, f);
  }
});

// ===========================================================================
// P6-AN — the audio-delivery census RE-DERIVED from shipped bytes, and the
//   NAMED-SET decision (.analysis/rop6/audit/AN-audio-delivery2.md). The
//   P6-AE record (547 files / 14.1% "statically enumerable", 8 "runtime"
//   consumers) was FALSE where it mattered (AK-gate4 §5): the op64 voice
//   operand names 9,650 ids, the six other "runtime" consumers read materialized
//   command operands or shipped xlsx cells, and the remaining engine lanes
//   replay ONLY ids ChPlaySound already recorded. This round re-walks the whole
//   corpus (303,665 commands — no sampling, trap #6), re-reads every one of the
//   15 `bl/b.w ChPlaySound @0x13dc94` callers from THIS build's bytes (zero
//   vtable/GOT-fed references to it exist in any data word — the xref census is
//   the whole consumer population), and re-derives the union against the
//   shipped SOUND sheet (SET_01, rows = ids, u16 fileIdx @ +6, bound [0, 13455)
//   pinned by the SetSoundInfos store @0x13d034 + the reject legs @0x13dc98/
//   @0x13dcaa). Every number below is RE-COMPUTED here, not copied from a doc.
// ===========================================================================

// thumb B.W / BL target decoder (the fixed halfword scan the V-tools2 lane proved).
const GUEST_BIN = path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32');
function blTargetFromBytes(bin, o) {
  const w1 = bin.readUInt16LE(o); const w2 = bin.readUInt16LE(o + 2);
  if ((w1 & 0xf800) !== 0xf000 || (w2 & 0xd000) !== 0xd000) return null; // not a wide B/BL
  const s = (w1 & 0x400) ? 1 : 0; const imm10 = w1 & 0x3ff;
  const j1 = (w2 & 0x2000) ? 1 : 0; const j2 = (w2 & 0x0800) ? 1 : 0; const imm11 = w2 & 0x7ff;
  const i1 = (~(j1 ^ s)) & 1; const i2 = (~(j2 ^ i1)) & 1;
  let imm = (s << 24) | (i1 << 23) | (i2 << 22) | (imm10 << 12) | (imm11 << 1);
  imm = (imm << 7) >> 7;
  return (o + 4 + imm) >>> 0;
}

test('P6-AN: the --audio flag defaults to all (the live tree); reachable = the named set, staged only into a separate tree', async () => {
  // default (no flags) == today: stage every mp3 into the live tree.
  assert.deepEqual(parseRoP6StageArgs([]), { audio: 'all', out: null, error: null });
  assert.equal(parseRoP6StageArgs(['--audio=all']).audio, 'all');
  assert.equal(parseRoP6StageArgs(['--audio=all']).out, null, 'all writes to the live tree');
  // reachable stays a SEPARATE-TREE mode: the live audio/ is read by siblings.
  assert.ok(parseRoP6StageArgs(['--audio=reachable']).error, 'reachable without --out refuses');
  assert.match(parseRoP6StageArgs(['--audio=reachable']).error, /separate-tree/);
  assert.equal(parseRoP6StageArgs(['--audio=reachable', '--out=public/assets6.next']).audio, 'reachable');
  assert.ok(parseRoP6StageArgs(['--audio=nope']).error, 'unknown audio mode refuses');
  // what shipped in the live manifest: the complete tree (stagedAudio 'all'),
  // with the named-set decision recorded for the SWAPPED-IN tree.
  assert.equal(manifest.delivery.stagedAudio, 'all');
  assert.equal(manifest.delivery.audioDecision.decision, 'named-set');
  assert.equal(manifest.delivery.audioDecision.ship, 'all', 'the build lane copies each tree exactly as its own manifest pins it');
  const audio = Object.entries(manifest.files).filter(([r]) => r.startsWith('audio/'));
  assert.equal(audio.length, 12982);
  assert.equal(audio.reduce((a, [, v]) => a + v.bytes, 0), 734720237);
  // stage `--audio=reachable` into an isolated temp directory (works on any clean clone without local public/assets6.next/):
  const nextPath = fs.mkdtempSync(path.join(os.tmpdir(), 'rop6-stage-reachable-'));
  try {
    await stageRoP6ReachableManifest({ fromDir: OUT, outDir: nextPath });
    const nextManifestPath = path.join(nextPath, 'manifest.json');
    assert.ok(fs.existsSync(nextManifestPath), 'the named-set delivery was staged');
    const next = JSON.parse(fs.readFileSync(nextManifestPath, 'utf8'));
    assert.equal(next.delivery.stagedAudio, 'reachable');
    assert.deepEqual(next.delivery.audioDecision, ROP6_AUDIO_DECISION);
    const nextAudio = Object.entries(next.files).filter(([r]) => r.startsWith('audio/'));
    assert.equal(nextAudio.length, manifest.delivery.audioDecision.census.namedSet.presentFiles);
    assert.equal(nextAudio.reduce((a, [, v]) => a + v.bytes, 0), manifest.delivery.audioDecision.census.namedSet.bytes);
    // idempotence: reproduces the exact P6-AN census hash byte-for-byte.
    // [Wave0 MOVE-BACK] 96a80c82.. -> d336709c..: the reachable manifest now carries the
    // 6 staged banner pins (non-audio 1,990 -> 1,996 pins; audio census unchanged).
    assert.equal(shaFile(nextManifestPath), 'd336709cf63fb0f068bb52598a796bd5d28dabb0a43f2ad4796d2adf6366ac6e'); // [p6-INT6] AUA x STAGE: .next audioDecision follows the fixed constant (542 / 104179309; size-preserving, bytes 1685808)
    // every non-audio pin of the reachable stage is byte-equal to the LIVE pin: the prune
    // touched audio selection and nothing else.
    let nonAudio = 0;
    for (const [rel, v] of Object.entries(next.files)) {
      if (rel.startsWith('audio/')) continue;
      assert.ok(manifest.files[rel], `non-audio pin ${rel} missing from live manifest`);
      assert.equal(v.sha256, manifest.files[rel].sha256, rel);
      nonAudio += 1;
    }
    assert.equal(nonAudio, 14391 - 12395, 'containers+blobs+fonts+banners+index pins unmoved');
  } finally {
    fs.rmSync(nextPath, { recursive: true, force: true });
  }
});

test('P6-AN: consumer census RE-DERIVED over the whole shipped corpus matches the named-set record (no sampling)', async () => {
  const xlsxBytes = new Uint8Array(fs.readFileSync(path.join(OUT, 'blobs/xlsx.png/container.bin')));
  const scriptBytes = new Uint8Array(fs.readFileSync(path.join(OUT, 'blobs/script000.png/container.bin')));
  const XLSX = parseRoP6Tables(xlsxBytes);
  const AUDIO = new Map(Object.entries(manifest.files).filter(([r]) => r.startsWith('audio/')).map(([r, v]) => [r.slice(6), v.bytes]));
  const bytesOf = (n) => AUDIO.get(n);
  const nameOf = (id) => getRoP6SoundFileName(XLSX, id);
  const maxId = XLSX.sheets.SET_01.count;
  assert.equal(maxId, 13455, 'SOUND rows == the ChPlaySound bound ([engine+0x10] store @0x13d034)');
  const rec = manifest.delivery.audioDecision.census;

  // ONE walk, all lanes. sound = the fetched operand of the EvtPlaySound ops;
  // op64 = s16@+10 (@0x14a4f6 `ldrsh.w r3,[sp,#0x6a]` -> arg3 @0x163d6a);
  // band = every halfword of the operand window for ROP6_AUDIO_BAND_OPS (a
  // sound supercorset of the materialized operands; op147 also carries
  // clamp(1-u32@28) @0x149aa8 so 1-v counts too).
  const FILE = decodeRoP6File(scriptBytes, { decompress: (p) => decompressLzmaAlone(p) });
  const mk = (c) => { const a = new Uint8Array(24); a.set(c.args.subarray(0, 16), 8); return a; };
  const sound = new Set(); const legal = new Set(); const op64 = new Set(); const band = new Set(); const slotsOf = new Map();
  let plays = 0; let rejected = 0; let op64Commands = 0; let bandCommands = 0;
  const clamp = (set, v) => { if (Number.isInteger(v) && v >= 0 && v < maxId) set.add(v); };
  for (const c of FILE.chunks) for (const b of c.blocks) for (const cmd of b.commands) {
    if (cmd.op === 93 || cmd.op === 95 || cmd.op === 97 || cmd.op === 99) {
      plays += 1;
      const a = rop6SoundAction(cmd.op, mk(cmd));
      sound.add(a.id);
      if (!slotsOf.has(a.id)) slotsOf.set(a.id, new Set());
      slotsOf.get(a.id).add(`${a.bus}:${a.slot}`);
      if (!rop6ChannelOk(a.bus, a.slot)) { rejected += 1; continue; }
      legal.add(a.id);
    } else if (cmd.op === 64) {
      op64Commands += 1;
      const dv = new DataView(cmd.args.buffer, cmd.args.byteOffset, cmd.args.byteLength);
      if (dv.byteLength >= 4) clamp(op64, dv.getInt16(2, true)); // s16@+10
    } else if (Object.prototype.hasOwnProperty.call(ROP6_AUDIO_BAND_OPS, cmd.op)) {
      bandCommands += 1;
      const dv = new DataView(cmd.args.buffer, cmd.args.byteOffset, cmd.args.byteLength);
      for (let k = 0; k + 2 <= dv.byteLength; k += 2) {
        const v = dv.getInt16(k, true);
        clamp(band, v);
        if (cmd.op === 147) clamp(band, 1 - v);
      }
    }
  }
  // the AE sound-lane census: 9,201 plays / 542 ids. [p6-AUA] pins moved: rejects 79 -> 1 and audible ids 538 -> 542
  // (THEATER IsNotUseChannel @T 0x18daa8 + EvtPlaySound's FX gate slot>2 @T 0x18e5ee-0x18e606: FX slot 2 is a legal
  // channel; only the lone FX slot-3 play is refused). The four ids ONLY FX slot 2 plays (20, 194, 216, 416) are audible.
  assert.equal(plays, 9201);
  assert.equal(rejected, 1, 'only the FX slot-3 play is refused (IsNotUseChannel @T 0x18daa8 + FX gate slot>2 @T 0x18e5ee)');
  assert.equal(sound.size, rec.lanes.scriptSoundOps.distinctIds);
  assert.equal(sound.size, 542);
  assert.equal(legal.size, 542, 'every distinct script-played id is audible');
  const legalBytes = [...legal].reduce((a, id) => a + bytesOf(nameOf(id)), 0);
  assert.equal(legalBytes, 104179309);
  // [p6-AUA] AUA2 RE-TIGHTENED (the V-AUA weakened-test order): the staged census must equal the LIVE table — exactly
  // one table is pinned, the byte-proven one (THEATER IsNotUseChannel @T 0x18daa8 + the EvtPlaySound FX gate slot>2
  // @T 0x18e5ee-0x18e606 + the ChStopSound FX gate @T 0x18e148-0x18e15c make FX slot 2 legal: rejects 1, audible
  // 542 / 104,179,309 B). [p6-INT6] CLOSED: the retired table (538 / 103,638,545 B) was fixed at
  // scripts/rop6-stage.mjs:187 + the staged manifests (live f895e6c0.., .next 96a80c82..) by the INT6
  // AUA x STAGE closure — no restage (size-preserving note, no staged byte moves). The live tree stages
  // all 12,982 files either way.
  // The retired/live delta, pinned from the corpus side (runs BEFORE the staged asserts below): exactly the four ids
  // FX slot 2 alone plays, 540,764 B — which is WHY the live table (not the retired one) is right: the retired table
  // refused the legal FX slot 2.
  const fx2Only = [...slotsOf.entries()].filter(([, s]) => s.size === 1 && s.has('1:2')).map(([id]) => id).sort((x, y) => x - y);
  assert.deepEqual(fx2Only, [20, 194, 216, 416], 'the corpus plays these four ids ONLY on FX slot 2 (78 FX2 plays)');
  assert.equal(fx2Only.reduce((a, id) => a + bytesOf(nameOf(id)), 0), 540764, 'their files = 104,179,309 - 103,638,545');
  const staged = { ids: rec.lanes.scriptSoundOps.distinctAudibleIds, bytes: rec.lanes.scriptSoundOps.audibleBytes };
  assert.equal(staged.ids, legal.size, `staged distinctAudibleIds == live audible ids (staged ${staged.ids}; owner: stage, scripts/rop6-stage.mjs:187 + restage)`);
  assert.equal(staged.bytes, legalBytes, `staged audibleBytes == live audible bytes (staged ${staged.bytes}; owner: stage, scripts/rop6-stage.mjs:187 + restage)`);
  assert.equal([...sound].reduce((a, id) => a + bytesOf(nameOf(id)), 0), 104179309);

  // the op64 VOICE lane — the number AE missed entirely.
  assert.equal(op64Commands, rec.lanes.printVoice64.commands, 'every PrintTextStart print carries its voice operand at s16@+10');
  assert.equal(op64Commands, 29929);
  assert.equal(op64.size, rec.lanes.printVoice64.distinctIds, 'distinct ids >= 0 across the population');
  assert.equal(op64.size, 9650);
  assert.equal([...op64].filter((id) => !AUDIO.has(nameOf(id))).length, 0, 'every op64 id names a SHIPPED file (AK-gate4: 9,650 all shipped)');
  assert.equal([...op64].reduce((a, id) => a + bytesOf(nameOf(id)), 0), rec.lanes.printVoice64.bytes);
  assert.equal(rec.lanes.printVoice64.bytes, 484153635);

  // the band (runtime-record) lanes, conservatively.
  assert.equal(bandCommands, rec.lanes.runtimeRecordBands.commands);
  assert.equal(bandCommands, 5021);
  assert.equal(band.size, rec.lanes.runtimeRecordBands.distinctIds);
  assert.equal(band.size, 4075);
  const bandMissing = [...band].filter((id) => !AUDIO.has(nameOf(id))).length;
  assert.equal(bandMissing, rec.lanes.runtimeRecordBands.downloadRowsNamed, 'band ids naming sheet rows with no offline bytes');
  assert.equal(bandMissing, 42);

  // the three shipped-sheet consumers.
  const s3 = XLSX.sheets.SET_03;
  const d3 = new DataView(s3.rows.buffer, s3.rows.byteOffset, s3.rows.byteLength);
  const ui = new Set(); for (let r = 0; r < s3.count; r++) { const v = d3.getInt16(r * s3.stride + 4, true); if (v >= 0) ui.add(v); }
  assert.equal(s3.count, 203);
  assert.equal(ui.size, 25, 'the AE figure survives: SET_03 exposes 25 real ids (+ the -1 null)');
  const s7 = XLSX.sheets.SET_07;
  const d7 = new DataView(s7.rows.buffer, s7.rows.byteOffset, s7.rows.byteLength);
  const xlsx = new Set();
  { // TitleMenu @0x17dbb0 ldr.w r1,[r3,#0x204] / MainMenu @0x191f60 #0x208:
    // the cell u32s are byte 516/520 of the SET_07 rows (stride 4) = rows 129/130.
    assert.equal(s7.stride, 4);
    for (const row of [129, 130]) {
      const cell = d7.getUint32(row * 4, true);
      const str = new TextDecoder('utf-8', { fatal: true }).decode(
        XLSX.pool.subarray(cell, XLSX.pool.indexOf(0, cell)));
      xlsx.add(parseInt(str, 10));
      if (row === 129) assert.equal(str, '471', 'title BGM: SET_07[129] pool-string "471"');
      else assert.equal(str, '472', 'menu BGM: SET_07[130] pool-string "472" (== the op93 first-chapter lane)');
    }
  }
  assert.equal(xlsx.size, 2);
  const s6 = XLSX.sheets.SET_06;
  const d6 = new DataView(s6.rows.buffer, s6.rows.byteOffset, s6.rows.byteLength);
  const collVals = new Set(); const coll = new Set();
  for (let r = 0; r < s6.count; r++) { const v = d6.getInt16(r * s6.stride + 2, true); collVals.add(v); clamp(coll, v); }
  assert.equal(s6.count, 151);
  assert.deepEqual([...collVals].sort((a, b) => a - b), [-1, 0], 'SET_06 s16@+2 = {-1, 0}; the blt guard @0x169cec leaves id 0 only');
  assert.deepEqual([...coll], [0]);

  // unions vs the record.
  const exactUnion = new Set([...sound, ...op64, ...ui, ...xlsx, ...coll]);
  assert.equal(exactUnion.size, rec.exactStaticUnion.ids);
  assert.equal(exactUnion.size, 10200, 'AK-gate4 said 10,199 for 9,650+542+25+2 minus overlaps — this round adds SET_06 id 0');
  assert.equal([...exactUnion].reduce((a, id) => a + bytesOf(nameOf(id)), 0), rec.exactStaticUnion.bytes);
  const all = new Set([...exactUnion, ...band]);
  assert.equal(all.size, rec.namedSet.ids);
  assert.equal(all.size, 12437);
  const namedFiles = new Set();
  for (const id of all) { try { namedFiles.add(nameOf(id)); } catch { /* beyond the sheet */ } }
  assert.equal(namedFiles.size, all.size, 'the named ids are pairwise-distinct files');
  const presentNamed = [...namedFiles].filter((n) => AUDIO.has(n));
  assert.equal(presentNamed.length, rec.namedSet.presentFiles);
  assert.equal(presentNamed.length, 12395);
  assert.equal(presentNamed.reduce((a, n) => a + bytesOf(n), 0), rec.namedSet.bytes);
  assert.equal(rec.namedSet.bytes, 717938819);
  // the stager's reachable selector == this union (the `--audio=reachable` copy set).
  const enumFiles = await rop6AudioEnumerableFiles({ xlsxBytes, scriptBytes });
  assert.equal(enumFiles.size, namedFiles.size);
  // and a temp `--audio=reachable` manifest stage matches it exactly:
  const nextTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rop6-stage-census-'));
  try {
    const { manifest: nextManifest } = await stageRoP6ReachableManifest({ fromDir: OUT, outDir: nextTmp });
    assert.deepEqual(Object.keys(nextManifest.files).filter((r) => r.startsWith('audio/')).map((r) => r.slice(6)).sort(), presentNamed.sort());
  } finally {
    fs.rmSync(nextTmp, { recursive: true, force: true });
  }

  // the split the decision turns on: what a prune would delete.
  const unnamed = [...AUDIO.keys()].filter((n) => !namedFiles.has(n));
  assert.equal(unnamed.length, rec.unnamed.files);
  assert.equal(unnamed.length, 587);
  assert.equal(unnamed.reduce((a, n) => a + AUDIO.get(n), 0), rec.unnamed.bytes);
  assert.equal(rec.unnamed.bytes, 16781418);
  const totalBytes = [...AUDIO.values()].reduce((a, b) => a + b, 0);
  assert.equal(totalBytes, 734720237);
  assert.equal(Math.round((rec.namedSet.bytes / totalBytes) * 1000) / 10, 97.7, 'named = 97.7% of the bytes (717,938,819 / 734,720,237)');
  // [P6-AE MOVE-BACK] the AE record claimed pruneWouldDelete.files = 12,435 /
  // 85.9% of bytes. FALSE — the union it pruned TO was itself wrong (547).
  // The true prune deletes 587 files / 2.2% of the bytes.

  // the voice split, with the numbers BOTH prior records got wrong.
  const vFiles = [...AUDIO.keys()].filter((n) => /^v\d+\.mp3$/.test(n));
  assert.equal(vFiles.length, 4503);
  const vNamed = vFiles.filter((n) => namedFiles.has(n));
  assert.equal(vNamed.length, rec.voices.named);
  assert.equal(vNamed.length, 4245);
  const v64 = new Set([...op64].map(nameOf));
  assert.equal(vFiles.filter((n) => v64.has(n)).length, rec.voices.namedByOp64, 'op64 alone names 3,898 of 4,503 voices (AK-gate4 §5, reproduced)');
  assert.equal(vFiles.filter((n) => v64.has(n)).length, 3898);
  assert.equal(rec.voices.notNamed, vFiles.length - vNamed.length);
  // and the decision object on disk is exactly the stager constant (byte-equal
  // on re-stage; the .next manifest carries the same object).
  assert.deepEqual(manifest.delivery.audioDecision, ROP6_AUDIO_DECISION);
});

test('P6-AN: every ChPlaySound caller decoded from THIS build — the 15-site consumer population, no vtable lane', () => {
  const bin = fs.readFileSync(GUEST_BIN);
  const sites = {
    'cSoundEngineController::ProcSound tail @0x13ded2': 0x13ded2,
    'CheckAndPlayForFirstPlay A @0x13e07a': 0x13e07a,
    'CheckAndPlayForFirstPlay B @0x13e0d2': 0x13e0d2,
    'PlayUISoundFx @0x13e122': 0x13e122,
    'PlayUISoundFx_byIndex @0x13e17c': 0x13e17c,
    'Talent::PlayVoice @0x15acee': 0x15acee,
    'BackLogMenu::OnAction_LogDataVoiceBtn @0x15da52': 0x15da52,
    'PrintTalk::PrintTextStart @0x163e42': 0x163e42,
    'CollectionMenu::OnBtnAction_ArtSound @0x169d3c': 0x169d3c,
    'CollectionMenu::__PlayBackupedSound A @0x16a02c': 0x16a02c,
    'CollectionMenu::__PlayBackupedSound B @0x16a044': 0x16a044,
    'TitleMenu::__Init @0x17dbec': 0x17dbec,
    'MainMenuState::__CreateNextMenu @0x191f9c': 0x191f9c,
    'QTEElementBase::__PlayTouchSEE @0x1a3b8a': 0x1a3b8a,
  };
  for (const [what, at] of Object.entries(sites)) {
    assert.equal(blTargetFromBytes(bin, at), 0x13dc94, `${what} is a bl to ChPlaySound @0x13dc94 in this build`);
  }
  // the 15th: EvtPlaySound's TAIL b.w (not a bl — the fixed scanner sees it).
  assert.equal(bin.readUInt16LE(0x13dfdc), 0xf7ff, 'b.w 16-bit head @0x13dfdc');
  assert.equal(bin.readUInt16LE(0x13dfde), 0xbe5a, 'b.w tail — xref 0x13dc94 reports `0013dfdc b.w #0x13dc94`');
  // [P6-AE MOVE-BACK] the AE row table cited BackLog @0x15da46 — that address is
  // the `ldrsh.w r2,[r5,#2]` id load (raw f9 b5 / 02 20 verified below); the
  // bl itself is @0x15da52.
  assert.equal(bin.readUInt16LE(0x15da46), 0xf9b5);
  assert.equal(bin.readUInt16LE(0x15da48), 0x2002);
  // the xlsx-fed title/menu lanes (AK-gate4 §5, re-read): cell load ldr.w
  // [r3,#0x204]/[#0x208], bl GetXlsString @0x1922ac, blx string->int
  // @0x10e224 (PLT naming retired — args/USE pinned, not the name).
  assert.equal(bin.readUInt32LE(0x17dbb0), 0x1204f8d3, 'TitleMenu: ldr.w r1,[r3,#0x204]');
  assert.equal(bin.readUInt32LE(0x191f60), 0x1208f8d3, 'MainMenu: ldr.w r1,[r3,#0x208]');
  assert.equal(blTargetFromBytes(bin, 0x17dbb4), 0x1922ac, 'TitleMenu calls GameUtilXls::GetXlsString @0x1922ac');
  assert.equal(blTargetFromBytes(bin, 0x191f64), 0x1922ac, 'MainMenuState calls GetXlsString too');
  assert.equal(bin.readUInt32LE(0x17dbba), 0xeb34f790, 'TitleMenu blx.w @0x10e224 (string->int)');
  assert.equal(bin.readUInt32LE(0x191f6a), 0xe95cf77c, 'MainMenuState blx.w @0x10e224');
  // GetXlsString body: base [inst+0x20] + cell (pool lane; tables.js mirror).
  assert.equal(bin.readUInt16LE(0x1922b4), 0x6a18, 'ldr r0,[r3,#0x20]');
  assert.equal(bin.readUInt16LE(0x1922b6), 0x1840, 'adds r0,r0,r1');
  // the op64 materialisation leg + sole-caller bl (AE cited @0x14a4f6 by
  // text; this pins it from bytes):
  assert.equal(bin.readUInt32LE(0x14a4f6), 0x306af9bd, 'ldrsh.w r3,[sp,#0x6a] — the s16@+10 fetch');
  assert.equal(blTargetFromBytes(bin, 0x14a4fc), 0x163d5c, 'the op64 case is PrintTextStart\'s sole direct caller');
  // Talent reads [Singleton<EventTalent]+0x24] (the AE row said "TalentObj",
  // AK said "[PrintTalk+0x24]" — the GOT chain says EventTalent @0x95388c):
  assert.equal(bin.readUInt16LE(0x15accc), 0x4b0a, 'Talent::PlayVoice ldr r3,[pc,#0x28]');
  assert.equal(bin.readUInt16LE(0x15acd8), 0x6a5a, 'ldr r2,[r3,#0x24]');
  // ChPlaySound records the played id (the closure of the engine lanes):
  assert.equal(bin.readUInt32LE(0x13dd4a), 0x4013f825, 'strh.w r4,[r5,r3,lsl #1] — id -> engine[0x80+2*bus]');
  // the UI name lane reaches GetUISndData @0x192390 (PlayUISoundFx @0x13e0e6).
  assert.equal(blTargetFromBytes(bin, 0x13e0e6), 0x192390, 'PlayUISoundFx calls GetUISndData @0x192390');
});
