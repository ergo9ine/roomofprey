/** P6-E asset-delivery proofs + P6-U hot-set measurement proofs: staged
 *  shape, the pack-6 runtime loader over REAL shipped bytes, container
 *  byte-identity to the archive, cache + eviction, the named refusal
 *  surface, the MEASURED loading slice (what the real boot+title+play
 *  requests, in order, with byte costs), and the hot==container equality
 *  proof for the whole measured candidate set 463.
 *
 * Design under test (`.analysis/rop6/audit/B-stage.md` §2 +
 * `.analysis/rop6/audit/U-hot.md`): 199 `ftt\0` containers serve
 * byte-identical under `public/assets6/containers/` and decode at runtime;
 * HOT_SETS is EMPTY BY MEASUREMENT — the shipped runtime's only touched set
 * (463, title art) was hot-staged for real, proven 23/23 byte-identical to
 * the container, and REJECTED because pre-expansion ships 3.06x the bytes
 * it shortcuts (+21.1% first-paint image wire). Every image therefore takes
 * the container path. No image is ever "viewed": every check is bytes,
 * sizes, hashes, and dimension arithmetic.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRop6AssetLoader, Rop6AssetError } from '../src/render/rop6/assets.js';
import {
  parseContainer,
  decodeEntry,
  parseImageMappings,
  parseImageInfos,
  setPixelSource,
  splitSetPixels,
  FTT6_ATLASFLAG_FORCE_RGBA,
} from '../scripts/rop6-pack.mjs';
import { rop6HotImageDoc, rop6HotImageRel } from '../scripts/rop6-stage.mjs';
import {
  createRoP6Boot,
  createRoP6TitleHosts,
  createRoP6PlayLoop,
} from '../src/game/rop6/boot.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const PACK = path.join(ROOT, '.analysis/rop6/native/assets/game/city2.offline.pack');
const manifest = JSON.parse(fs.readFileSync(path.join(ASSETS6, 'manifest.json'), 'utf8'));
const sha256 = (u8) => crypto.createHash('sha256').update(u8).digest('hex');
const fetchBytes = async (rel) => fs.readFileSync(path.join(ASSETS6, rel));

// ---------------------------------------------------------------------------
// 1. staged shape + manifest pins (delivery as MEASURED, not inherited)
// ---------------------------------------------------------------------------

test('census: manifest kind/delivery/count pins', () => {
  assert.equal(manifest.kind, 'rop6.manifest');
  assert.equal(manifest.packEntries, 13190);
  assert.equal(manifest.counts.fttContainers, 199);
  assert.equal(manifest.counts.imageSets, 1940);
  assert.equal(manifest.counts.imageFiles, 194);
  assert.equal(manifest.counts.stagedImages, 8316);
  assert.equal(manifest.counts.stagedRgbaBytes, 2432919564);
  assert.equal(manifest.counts.orphans, 0);
  assert.deepEqual(manifest.counts.nonPng, { mp3: 12982, mp4: 0, bare: ['.myst2_data_v1', 'rList', 'storage_align'] });
  assert.equal(manifest.delivery.containerDir, 'containers/');
  assert.equal(manifest.delivery.containerFiles, 199);
  assert.equal(manifest.delivery.containerBytes, 421860084);
  assert.deepEqual(manifest.delivery.hotSets, [], 'HOT_SETS is EMPTY BY MEASUREMENT (U-hot: candidate 463 staged, proven identical, rejected on bytes)');
  assert.equal(manifest.refused.length, 5);
});

test('census: manifest sha256 is the tracked P6-AN pin', () => {
  // [P6-U MOVE-BACK] 174f8cb4e5aabbb3a5a24f59e28ee75b90309619ecdeb24ebecef1ac3e6ffea7
  //   -> 5fd5f5c41e76c1036127c5cb7f568c257b0f456f0ac89dfe1b54987396d5f1d1: the
  //   delivery block gained the recorded hot decision (design string +
  //   hotDecision). All 14,972 file pins and every other manifest field are
  //   byte-identical to the round-1 census (field-compared against
  //   `git show HEAD:public/assets6/manifest.json` in the P6-U run).
  // [P6-AE MOVE-BACK] 5fd5f5c41e76c1036127c5cb7f568c257b0f456f0ac89dfe1b54987396d5f1d1
  //   -> f6a188c1c339e12004583a7e09bf1e0948c1c3bca521b77d82689d9f183325d3: the
  //   delivery block ALSO gained {stagedAudio, audioDecision} recording the
  //   MEASURED audio keep-all (.analysis/rop6/audit/AE-audio-delivery.md), applied
  //   in-place (audio/ tree UNTOUCHED, still 12,982 files / 734,720,237 B).
  // [P6-AN MOVE-BACK] f6a188c1…25d3 -> aefe6746a0f11498cddb6021df043305c119a36bb0b8f2b20c3343dc3cdc15e0:
  //   the P6-AE audio census was FALSE (AK-gate4 §5 — it missed the op64 voice
  //   lane); P6-AN re-derived every consumer and rewrote delivery.audioDecision
  //   (decision 'named-set', census recomputed in tests/rop6-stage.test.js).
  //   ONLY the delivery block moved: all 14,972 file pins stay byte-identical
  //   (the `tree == manifest` re-hash in tests/rop6-stage.test.js is the
  //   authority) and the live audio/ tree is UNTOUCHED — the pruned tree was
  //   staged SEPARATELY in public/assets6.next/ for the orchestrator's swap.
  // [P6-AO MOVE-BACK step b] aefe6746…c15e0 -> 9d30ebd71cf892ec2887d5642c67bf815e56702461d8574cce6dc9b97ffff16a:
  //   manifest bytes 1,751,956 -> 1,751,980 (+24, raw[2]-ONLY —
  //   CORRECTED step c per AV48 C1; the step-b "+53 encoding repair" story
  //   measured a PowerShell-pipe artifact, HEAD was already repaired).
  //   True delta, field-compared pipe-free: exactly ONE key differs.
  //   `git show 4b8eea8a:public/assets6/manifest.json`: exactly ONE key
  //   differs — raw[2] (*.mp3 aggregate) gained mode:"all" + pruned:0
  //   (EA restage shape).
  //   NOTE: the step-b draft told a +53 B encoding-repair story
  //   (1,751,927 B, `?????`) — that was a PowerShell-pipe
  //   artifact re-encoding multi-byte UTF-8 as `?`. Pipe-free:
  //   HEAD is 1,751,956 B already repaired. Intactness PROOF:
  //   all 14,972 file pins
  //   byte-identical (stage `tree == manifest` re-hash passes), the three
  //   raw file sha256 re-derived MATCH from disk (cmd.png 17,330 B /
  //   script000.png 1,251,872 B / NanumBarunGothic.ttf 2,326,316 B; the mp3
  //   aggregate stays sha:null by design), image-index.json hash MATCH, and
  //   the live audio/ tree holds 12,982 / 734,720,237 B.
  // [p6-INT6 MOVE-BACK] 9d30ebd7 -> f895e6c0: the AUA x STAGE census fix (scriptSoundOps
  // 538/103638545 -> 542/104179309: FX slot 2 legal per THEATER IsNotUseChannel @T 0x18daa8
  // + EvtPlaySound FX gate slot>2 @T 0x18e5ee). ONLY delivery.audioDecision.census.lanes.
  // scriptSoundOps moved (542/104179309 + 72-char note); all 14,972 file pins byte-identical,
  // size stable at 1,751,980 B (docs/EXTRACTED_ASSETS.md + build pins untouched by design).
  assert.equal(
    sha256(fs.readFileSync(path.join(ASSETS6, 'manifest.json'))),
    'f895e6c0e9844d7699e7a97f6217d02c035fe5f14341d01e015097f668126916',
  );
});

test('P6-AN: audio is the NAMED SET — decision recorded, live tree intact, .next pruned', () => {
  // The record next to hotDecision now says named-set (P6-AE's keep-all rested
  // on a census that missed op64; AN-audio-delivery2.md re-derived it).
  const ae = manifest.delivery.audioDecision;
  assert.equal(ae.decision, 'named-set');
  assert.equal(ae.ship, 'all', 'the build lane copies each tree exactly as its own manifest pins it');
  assert.equal(manifest.delivery.stagedAudio, 'all', 'the LIVE tree still ships the whole pack — nothing pruned under a sibling reader');
  // the shipped audio set is the whole staged tree:
  const audio = Object.keys(manifest.files).filter((r) => r.startsWith('audio/'));
  assert.equal(audio.length, 12982, 'live staging untouched: every shipped mp3 still pinned');
  // [P6-AE MOVE-BACK] this test used to pin ae.staticallyEnumerable.unionPresentFiles
  // === 547 and voiceFilesReachedOnlyByRuntimeRecords > 4000. FALSE both: the
  // 547 union missed the op64 voice lane; op64 alone names 3,898 of the 4,503
  // present voices. The re-derived census (542/9,650/5,021-band/25/2/1, union
  // 12,395 files / 717,938,819 B, unnamed 587 / 16,781,418 B) is RE-COMPUTED
  // and pinned by tests/rop6-stage.test.js (P6-AN).
  assert.equal(ae.census.namedSet.presentFiles, 12395);
  assert.equal(ae.census.unnamed.files, 587);
  // and the runtime loader's image path is unaffected by the audio decision:
  assert.deepEqual(manifest.delivery.hotSets, [], 'images stay container-path (U-hot), independent of audio');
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
  const { b, entries } = readPackIndex();
  for (const name of ['image.png', 'image00.png', 'image58.png', 'image71.png', 'image193.png', 'gameui.png', 'sprite.png', 'slm.png', 'costume.png']) {
    const e = entries.get(name);
    assert.ok(e, `pack has ${name}`);
    const lh = e.lho;
    assert.equal(b.readUInt32LE(lh), 0x04034b50, `${name} local header`);
    const off = lh + 30 + b.readUInt16LE(lh + 26) + b.readUInt16LE(lh + 28);
    const packed = b.subarray(off, off + e.csize);
    const staged = fs.readFileSync(path.join(ASSETS6, 'containers', name));
    assert.equal(Buffer.compare(staged, packed), 0, `${name} byte-identical (${staged.length} B)`);
  }
  // refused names are NOT shipped under containers/; the 5 manifest refusals
  // match exactly the round-1 list (script000 carries the tag.type 0x6f reason).
  const refusedName = 'ftt\uc724\ubc14\ud0d515053.png'; // ftt윤바탕15053.png (Korean name, UTF-8 file)
  assert.deepEqual(manifest.refused.map((r) => r.name),
    ['433.png', 'cmd.png', refusedName, 'libmyst2.png', 'script000.png']);
  assert.ok(manifest.refused.some((r) => r.name === 'script000.png' && /tag\.type: 0x6f/.test(r.reason)));
  assert.equal(fs.existsSync(path.join(ASSETS6, 'containers', 'script000.png')), false);
  assert.equal(fs.existsSync(path.join(ASSETS6, 'containers', refusedName)), false);
});

// ---------------------------------------------------------------------------
// 3. loader: REAL shipped bytes through the REAL runtime pipeline
// ---------------------------------------------------------------------------

test('loader: container path decodes real images end-to-end', async () => {
  const loader = createRop6AssetLoader({ fetchBytes });
  assert.deepEqual(await loader.hotSets(), [], 'no hot sets -> every load is the container path');
  // set 0 img 0: the opening backdrop (1612x768, image00.png child /0).
  const a = await loader.loadImage(0, 0);
  assert.equal(a.path, 'container');
  assert.equal(a.w, 1612);
  assert.equal(a.h, 768);
  assert.equal(a.rgba.length, 1612 * 768 * 4);
  assert.deepEqual({ ...a.src }, { container: 'image00.png', child: '/0', blobOffset: 0, blobBytes: 3714048 });
  // fmt8 verbatim 1x1 (set 2 img 1): stored fully transparent.
  const f8 = await loader.loadImage(2, 1);
  assert.deepEqual(Array.from(f8.rgba), [0, 0, 0, 0]);
  // plane 1x1 (set 0 img 1, bit14): alpha from the plane byte.
  const p1 = await loader.loadImage(0, 1);
  assert.equal(p1.rgba.length, 4);
  assert.equal(p1.rgba[3], 0);
  // the pins tests/rop6-ftt.test.js sets:
  assert.equal(sha256((await loader.loadImage(275, 44)).rgba), 'b389cf4ac021b988dbd2b593c7990d2c0dbda05d26a90cba87824c6379894bb6');
  assert.equal(sha256((await loader.loadImage(876, 3)).rgba), 'a813bf6bfd408931f330a4c44993188432669c77d6aa5da6c1a8aa8ea91cba73');
  assert.ok(loader.stats.containerFetches >= 2, 'image.png + per-file containers');
  assert.ok(loader.cachedBytes() > 0);
});

test('loader: same container reused across sets; children decoded once', async () => {
  const idx = JSON.parse(fs.readFileSync(path.join(ASSETS6, 'image-index.json'), 'utf8'));
  const srcOf = new Map(idx.sets.map((s) => [s.index, s.src.file]));
  assert.equal(srcOf.get(0), 'image00.png');
  const loader = createRop6AssetLoader({ fetchBytes });
  await loader.loadImage(0, 0);
  const fetches1 = loader.stats.containerFetches;
  const decodes1 = loader.stats.childDecodes;
  await loader.loadImage(0, 1); // same set, same child, same container
  assert.equal(loader.stats.containerFetches, fetches1, 'no refetch');
  assert.equal(loader.stats.childDecodes, decodes1, 'child decode cached');
});

test('loader: H-AX10 — N concurrent callers join ONE in-flight container fetch (byte-identical)', async () => {
  // The live defect (AX §12.1): 79 fetches for 71 containers, image17.png
  // x4 — concurrent per-cut decodes each fired their own fetch. The join:
  // one promise per container, shared by concurrent callers, cleared on
  // settle. The delay parks the fetch on a macrotask so all N callers
  // (microtasks) are guaranteed joined-or-fetching before it settles;
  // without the join this test observes N fetches, with it exactly 1.
  const counts = new Map();
  const fetchGated = async (rel) => {
    counts.set(rel, (counts.get(rel) ?? 0) + 1);
    if (rel === 'containers/image00.png') await new Promise((r) => setTimeout(r, 30));
    return fs.readFileSync(path.join(ASSETS6, rel));
  };
  const loader = createRop6AssetLoader({ fetchBytes: fetchGated });
  const N = 8;
  const calls = [];
  for (let i = 0; i < N; i += 1) calls.push(loader.loadImage(0, 0));
  const outs = await Promise.all(calls);
  assert.equal(counts.get('containers/image00.png'), 1, '8 concurrent callers -> 1 fetch');
  assert.equal(counts.get('containers/image.png'), 1, 'the index container joins too');
  for (let i = 1; i < N; i += 1) {
    assert.equal(outs[i].w, outs[0].w);
    assert.equal(outs[i].h, outs[0].h);
    assert.equal(Buffer.compare(Buffer.from(outs[i].rgba), Buffer.from(outs[0].rgba)), 0, `caller ${i} byte-identical`);
    assert.deepEqual(outs[i].src, outs[0].src);
  }
  // A later sequential caller hits the filled cache (no new fetch, no new policy).
  await loader.loadImage(0, 0);
  assert.equal(counts.get('containers/image00.png'), 1, 'the filled cache still serves sequentials');
});

test('loader: H-AX10 — a failed in-flight fetch rejects every joiner and poisons nothing (retry refetches)', async () => {
  let calls = 0;
  const fetchFlaky = async (rel) => {
    if (rel === 'containers/image00.png') {
      calls += 1;
      await new Promise((r) => setTimeout(r, 30));
      if (calls === 1) throw new Error('boom (injected once)');
    }
    return fs.readFileSync(path.join(ASSETS6, rel));
  };
  const loader = createRop6AssetLoader({ fetchBytes: fetchFlaky });
  const settled = await Promise.allSettled([
    loader.loadImage(0, 0), loader.loadImage(0, 0), loader.loadImage(0, 0), loader.loadImage(0, 0),
  ]);
  assert.equal(calls, 1, 'one fetch for 4 concurrent callers, even on failure');
  for (const s of settled) {
    assert.equal(s.status, 'rejected');
    assert.ok(s.reason instanceof Rop6AssetError && s.reason.name === 'rop6-asset-missing', 'the named fetch failure rides every joiner');
    assert.match(s.reason.message, /boom \(injected once\)/);
  }
  const ok = await loader.loadImage(0, 0);
  assert.equal(calls, 2, 'the rejection cleared the entry — the retry refetches');
  assert.equal(ok.w, 1612, 'the retry decodes the real bytes');
});

test('loader: LRU eviction keeps results correct after re-decode', async () => {
  const big = createRop6AssetLoader({ fetchBytes });
  const first = await big.loadImage(0, 0);
  const loader = createRop6AssetLoader({ fetchBytes, decodedBudgetBytes: 4 * 1024 * 1024 });
  await loader.loadImage(0, 0);
  await loader.loadImage(275, 44); // image27.png — forces the cap over budget
  assert.ok(loader.stats.evictions >= 1, `evictions ${loader.stats.evictions}`);
  const again = await loader.loadImage(0, 0);
  assert.deepEqual(Buffer.from(again.rgba), Buffer.from(first.rgba), 'post-eviction re-decode identical');
});

// ---------------------------------------------------------------------------
// 4. named refusals (never a silent blank, never a crashed caller)
// ---------------------------------------------------------------------------

test('refusals: every failure mode is named', async () => {
  // unknown set
  await assert.rejects(
    createRop6AssetLoader({ fetchBytes }).loadImage(999999, 0),
    (err) => err instanceof Rop6AssetError && err.name === 'rop6-asset-missing',
  );
  // unplaced image index inside a known set
  await assert.rejects(
    createRop6AssetLoader({ fetchBytes }).loadImage(0, 9999),
    (err) => err.name === 'rop6-asset-missing' && /no placement/.test(err.message),
  );
  // bad arguments
  await assert.rejects(
    createRop6AssetLoader({ fetchBytes }).loadImage(0, -1),
    (err) => err.name === 'rop6-asset-bad-record',
  );
  // transport failure -> rop6-asset-missing naming the manifest fetch
  const dead = createRop6AssetLoader({ fetchBytes: async () => { throw new Error('404'); } });
  await assert.rejects(
    dead.loadImage(0, 0),
    (err) => err.name === 'rop6-asset-missing' && /manifest\.json/.test(err.message),
  );
  // manifest without delivery -> named bad-manifest
  const noDelivery = { ...manifest };
  delete noDelivery.delivery;
  await assert.rejects(
    createRop6AssetLoader({ fetchBytes, manifest: noDelivery }).loadImage(0, 0),
    (err) => err.name === 'rop6-asset-bad-manifest',
  );
  // manifest of the wrong kind (a pack-5 manifest must NOT boot the pack-6 loader)
  await assert.rejects(
    createRop6AssetLoader({ fetchBytes, manifest: { kind: 'rop5.manifest' } }).loadImage(0, 0),
    (err) => err.name === 'rop6-asset-bad-manifest',
  );
  // manifest counts drift -> named bad-manifest via the index pin
  const drift = JSON.parse(JSON.stringify(manifest));
  drift.counts.imageSets = 1234;
  await assert.rejects(
    createRop6AssetLoader({ fetchBytes, manifest: drift }).loadImage(0, 0),
    (err) => err.name === 'rop6-asset-bad-manifest' && /manifest pins 1234/.test(err.message),
  );
  // container listed as refused -> rop6-asset-refused (no fetch attempt)
  const refusedM = JSON.parse(JSON.stringify(manifest));
  delete refusedM.files['containers/image00.png'];
  refusedM.refused.push({ name: 'image00.png', reason: 'test tamper' });
  await assert.rejects(
    createRop6AssetLoader({ fetchBytes, manifest: refusedM }).loadImage(0, 0),
    (err) => err.name === 'rop6-asset-refused' && /test tamper/.test(err.message),
  );
  // unstaged container (not refused, just absent) -> rop6-asset-missing
  const missingM = JSON.parse(JSON.stringify(manifest));
  delete missingM.files['containers/image00.png'];
  await assert.rejects(
    createRop6AssetLoader({ fetchBytes, manifest: missingM }).loadImage(0, 0),
    (err) => err.name === 'rop6-asset-missing' && /not staged/.test(err.message),
  );
  // size pin violation on a fetched container -> rop6-asset-bad-record
  const sizeM = JSON.parse(JSON.stringify(manifest));
  sizeM.files['containers/image00.png'] = { ...sizeM.files['containers/image00.png'], bytes: 12345 };
  await assert.rejects(
    createRop6AssetLoader({ fetchBytes, manifest: sizeM }).loadImage(0, 0),
    (err) => err.name === 'rop6-asset-bad-record' && /fetched .* B, manifest pins 12345 B/.test(err.message),
  );
  // shipped non-container bytes (the REAL script000.png raw blob, root tag
  // 0x6f) served under a container name whose size pin matches -> parse
  // failure -> rop6-asset-refused carrying the container/offset/field.
  const junkM = JSON.parse(JSON.stringify(manifest));
  const junkBytes = fs.readFileSync(path.join(ASSETS6, 'blobs', 'script000.png', 'container.bin'));
  assert.equal(junkBytes.length, 1251872);
  junkM.files['containers/image00.png'] = { bytes: junkBytes.length, sha256: 'irrelevant-size-pin-only' };
  await assert.rejects(
    createRop6AssetLoader({
      fetchBytes: async (rel) => {
        if (rel === 'containers/image00.png') return junkBytes;
        return fs.readFileSync(path.join(ASSETS6, rel));
      },
      manifest: junkM,
    }).loadImage(0, 0),
    (e) => e.name === 'rop6-asset-refused' && /tag\.type: 0x6f/.test(e.message),
  );
  // hot JSON with a bad kind tag -> rop6-asset-bad-record (no hot images are
  // staged; the manifest override stands in for a future hot lane; the
  // TRANSPORT is injected, the record shape is the loader's own contract):
  const hotM = { ...manifest, delivery: { ...manifest.delivery, hotSets: [0] } };
  const loaderBad = createRop6AssetLoader({
    fetchBytes,
    manifest: hotM,
    fetchJson: async (rel) => (rel === 'manifest.json' ? hotM : { kind: 'bogus' }),
  });
  await assert.rejects(
    loaderBad.loadImage(0, 0),
    (err) => err.name === 'rop6-asset-bad-record' && /bogus/.test(err.message),
  );
});

// ---------------------------------------------------------------------------
// 5. raw servables: mp3 + the single OTTO font serve without transformation
// ---------------------------------------------------------------------------

test('raw servables: mp3 and font bytes pass through unchanged', () => {
  const { b, entries } = readPackIndex();
  const names = [...entries.keys()];
  const mp3 = names.filter((n) => n.endsWith('.mp3')).sort()[0];
  const e = entries.get(mp3);
  assert.ok(e, `pack has ${mp3}`);
  const off = e.lho + 30 + b.readUInt16LE(e.lho + 26) + b.readUInt16LE(e.lho + 28);
  const packed = b.subarray(off, off + e.csize);
  const staged = fs.readFileSync(path.join(ASSETS6, 'audio', mp3));
  assert.equal(Buffer.compare(staged, packed), 0, `${mp3} byte-identical`);
  const buf = fs.readFileSync(path.join(ASSETS6, 'fonts', 'NanumBarunGothic.ttf'));
  assert.equal(buf.readUInt32BE(0), 0x4f54544f, 'OTTO flavor (round-1: the font is one OTTO/CFF)');
  const n = buf.readUInt16BE(4);
  let hasCmap = false;
  for (let i = 0; i < n; i += 1) if (buf.subarray(12 + i * 16, 16 + i * 16).toString('ascii') === 'cmap') hasCmap = true;
  assert.ok(hasCmap, 'cmap table present');
  assert.equal(manifest.counts.rawAudioFiles, 12982);
});

// ---------------------------------------------------------------------------
// 6. P6-U: the two delivery paths AGREE — hot JSON == container, byte-for-byte
//    for EVERY image of the measured candidate set 463. A hot set that
//    disagrees with the container it shortcuts is worse than no hot set, so
//    even though HOT_SETS ships EMPTY, the shortcut is PROVEN here: build the
//    exact bytes scripts/rop6-stage.mjs WOULD place (via its own writer) and
//    feed them through the REAL hot-JSON loader path, then compare rgba + src
//    against the REAL container path over the shipped containers.
// ---------------------------------------------------------------------------

function buildHot463() {
  // mirror pass-2 exactly: image.png index -> set 463 -> image46.png child /3.
  const indexBytes = fs.readFileSync(path.join(ASSETS6, 'containers', 'image.png'));
  const ip = parseContainer(indexBytes, { name: 'image.png' });
  const ik = new Map();
  const walk = (l) => { for (const e of l) { if (e.file) ik.set(e.path, decodeEntry(indexBytes, e, { name: 'image.png' })); else if (e.children) walk(e.children); } };
  walk(ip.entries);
  const mappings = parseImageMappings(ik.get('/0').data);
  const { sets } = parseImageInfos(ik.get('/1').data, mappings.count);
  const set = sets.find((s) => s.index === 463);
  const src = setPixelSource(mappings, 463);
  const cb = fs.readFileSync(path.join(ASSETS6, 'containers', src.file));
  const cp = parseContainer(cb, { name: src.file });
  const ck = new Map();
  const w2 = (l) => { for (const e of l) { if (e.file) ck.set(e.path, e); else if (e.children) w2(e.children); } };
  w2(cp.entries);
  const blob = decodeEntry(cb, ck.get(`/${src.sub}`), { name: src.file }).data;
  const split = splitSetPixels(set, blob.length);
  const atlas = new Map();
  set.atlases.forEach((a) => { for (const s of a.subs) atlas.set(s.img, (a.flags & FTT6_ATLASFLAG_FORCE_RGBA) !== 0); });
  const docs = new Map();
  let jsonBytes = 0; let rgbaBytes = 0;
  for (const p of split.placements) {
    const { doc, rgba } = rop6HotImageDoc({
      img: set.images[p.imageIndex],
      slice: blob.subarray(p.offset, p.offset + p.byteLength),
      atlasBit12: atlas.get(p.imageIndex) === true,
      setIndex: 463, container: src.file, child: `/${src.sub}`, placement: p,
    });
    const body = Buffer.from(JSON.stringify(doc));
    docs.set(rop6HotImageRel(463, p.imageIndex), doc);
    jsonBytes += body.length;
    rgbaBytes += rgba.rgba.length;
  }
  return { docs, count: split.placements.length, jsonBytes, rgbaBytes, srcFile: src.file, srcSub: src.sub };
}

test('P6-U: hot JSON == container path, byte-for-byte, all 23 images of set 463', async () => {
  const built = buildHot463();
  assert.equal(built.count, manifest.delivery.hotDecision.candidateRejected.hotImages);
  assert.equal(built.srcFile, 'image46.png');
  assert.equal(built.srcSub, 3);
  // the staged candidate census the manifest records (measured, this run):
  assert.equal(built.jsonBytes, manifest.delivery.hotDecision.candidateRejected.hotJsonBytes);
  assert.equal(built.rgbaBytes, manifest.delivery.hotDecision.candidateRejected.hotRgbaBytes);

  const hotManifest = { ...manifest, delivery: { ...manifest.delivery, hotSets: [463] } };
  const hotLoader = createRop6AssetLoader({
    fetchBytes,
    manifest: hotManifest,
    fetchJson: async (rel) => {
      if (rel === 'manifest.json') return hotManifest;
      const d = built.docs.get(rel);
      if (!d) throw new Error(`hot lane: no staged doc for ${rel}`);
      return d;
    },
  });
  const coldLoader = createRop6AssetLoader({ fetchBytes, bypassHot: true });
  let checked = 0;
  for (let img = 0; img < 23; img += 1) {
    const rel = rop6HotImageRel(463, img);
    if (!built.docs.has(rel)) continue; // placement present
    const hot = await hotLoader.loadImage(463, img);
    const cold = await coldLoader.loadImage(463, img);
    assert.equal(hot.path, 'hot-json');
    assert.equal(cold.path, 'container');
    assert.equal(hot.w, cold.w, `img ${img} w`);
    assert.equal(hot.h, cold.h, `img ${img} h`);
    assert.equal(hot.rgba.length, cold.rgba.length, `img ${img} len`);
    assert.equal(Buffer.compare(Buffer.from(hot.rgba), Buffer.from(cold.rgba)), 0, `img ${img} RGBA bytes differ`);
    assert.deepEqual(hot.src, cold.src, `img ${img} src record differs`);
    checked += 1;
  }
  assert.equal(checked, built.count, 'every placement checked');
  assert.equal(hotLoader.stats.containerFetches, 0, 'hot lane fetched ZERO containers (the shortcut is real)');
  assert.ok(coldLoader.stats.containerFetches >= 2, 'cold lane fetched image.png + image46.png');
});

// ---------------------------------------------------------------------------
// 7. P6-U: the measured loading SLICE — the REAL boot+title+play machine,
//    instrumented transports only. The title requests set 463 through the
//    runtime loader (image.png index + image46.png); the first playable
//    stretch (blocks 2009/2012/2006) requests ZERO image bytes. This is the
//    census HOT_SETS was decided from; if it drifts, the decision moves.
// ---------------------------------------------------------------------------

test('P6-U: boot->title->play touches exactly containers{image.png,image46.png}; play adds 0 image bytes', async () => {
  const fetched = [];
  const spyBytes = async (rel) => {
    const buf = fs.readFileSync(path.join(ASSETS6, rel));
    fetched.push({ rel, bytes: buf.length });
    return buf;
  };
  const spyJson = async (rel) => {
    const buf = fs.readFileSync(path.join(ASSETS6, rel));
    fetched.push({ rel, bytes: buf.length });
    return JSON.parse(buf.toString('utf8'));
  };
  const boot = await createRoP6Boot({ fetchJson: spyJson, fetchBytes: spyBytes, surface: { width: 1280, height: 768 } });
  const bootReads = fetched.length; // census(2 JSON) + xlsx + script000 — NO containers/, NO images/
  assert.deepEqual(fetched.map((f) => f.rel), [
    'manifest.json', 'image-index.json',
    'blobs/xlsx.png/container.bin', 'blobs/script000.png/container.bin',
  ]);
  const hosts = await createRoP6TitleHosts({
    fetchBytes: spyBytes, fetchJson: spyJson, tables: boot.tables, manifest: boot.manifest,
    surface: { width: 1280, height: 768 },
    createDrawable: async ({ key, w, h, rgba }) => ({ key, w, h, rgba }),
  });
  const titleReads = fetched.slice(bootReads).map((f) => f.rel);
  assert.deepEqual(titleReads, [
    'blobs/gameui.png/0.bin', 'blobs/gameui.png/1_32.bin', 'blobs/sprite.png/1_394.bin',
    'containers/image.png', 'containers/image46.png',
  ], 'the title pre-paint read set, IN ORDER (measure.mjs slice reproduced)');
  assert.equal(hosts.stats.groups, 9);
  // [p6-INT7] VPF3: the forms' steady art is state 1, so the title's painted parts draw from 15 distinct images (was 14 at state 0).
  assert.equal(hosts.stats.imageKeys, 15, '15 distinct images of ONE set carry every painted title part');
  // paint draws from the mounted cache: no new transport read
  const prePaint = fetched.length;
  hosts.formHost.enterForm();
  const list = hosts.formHost.drawList();
  let draws = 0;
  hosts.painters.paint({ drawImage: () => { draws += 1; }, save() {}, restore() {}, translate() {}, scale() {}, globalAlpha: 1, globalCompositeOperation: '' }, list);
  assert.equal(draws, 14);
  assert.equal(fetched.length, prePaint, 'paint triggers ZERO further reads');
  // the first playable stretch: 2009 (34 tap-lines -> done), 2012 (autosave ->
  // done), 2006 (stops at the earned QTE) — ZERO image reads between them.
  async function drive(loop) {
    let r = null;
    for (let i = 0; i < 8000; i += 1) {
      r = loop.tick();
      const w = r.waits || [];
      if (w.includes('text')) loop.advanceText();
      else if (w.includes('choice')) loop.answerChoice(0);
      else if (w.includes('itempop')) loop.closePopup();
      else if (w.includes('printpopup')) loop.resolvePrintPopup();
      if (r.status === 'done' || r.status === 'seam' || r.status === 'refused') break;
    }
    return r;
  }
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  const prePlay = fetched.length;
  const loop9 = createRoP6PlayLoop({ boot, tables: boot.tables, surface: { width: 1280, height: 768 }, storage });
  loop9.startBlock(2009);
  assert.equal((await drive(loop9)).status, 'done');
  const loop12 = createRoP6PlayLoop({ boot, tables: boot.tables, surface: { width: 1280, height: 768 }, storage });
  loop12.startBlock(2012);
  assert.equal((await drive(loop12)).status, 'done', 'op114 autosave releases and the block finishes');
  assert.ok(loop12.lastSave && loop12.lastSave.saved);
  const loop6 = createRoP6PlayLoop({ boot, tables: boot.tables, surface: { width: 1280, height: 768 }, storage });
  loop6.startBlock(2006);
  const r6 = await drive(loop6);
  assert.equal(r6.status, 'seam', 'the earned QTE stops the block (no auto-win)');
  assert.equal(r6.refusal.name, 'seam:wait:qte');
  assert.equal(fetched.length, prePlay, 'the whole first playable stretch reads ZERO staged files');
});

test('P6-U: the rejected hot decision is arithmetically justified (numbers in the manifest)', () => {
  const d = manifest.delivery.hotDecision.candidateRejected;
  // base64 JSON is 4/3 raw RGBA; the engine LZMA-compressed the SAME pixels to
  // the container it would shortcut, so pre-expansion ships MORE, not less.
  assert.ok(d.hotJsonBytes > d.replacedContainerBytes, `hot ${d.hotJsonBytes} > container ${d.replacedContainerBytes}`);
  assert.equal(+(d.hotJsonBytes / d.replacedContainerBytes).toFixed(2), 3.06);
  assert.ok(d.titlePaintImageWire.hotPath > d.titlePaintImageWire.containerPath, 'first-paint image wire GROWS under hot');
  assert.equal(+(d.titlePaintImageWire.hotPath / d.titlePaintImageWire.containerPath).toFixed(3), 1.211);
  // the only thing hot buys is decode time, which is cached/evictable anyway:
  assert.ok(d.firstPaintMsNode.hotPath < d.firstPaintMsNode.containerPath, 'hot path IS faster to decode');
  assert.equal(manifest.delivery.hotSets.length, 0, '...but we ship it EMPTY because +21.1% wire for ~580 ms is not worth 3.06x the bytes');
});
