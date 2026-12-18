// Consolidated unit suite (6 source files): tests/unit/rop6/rop6-core-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { rop6HotImageDoc, rop6HotImageRel } from '../../../scripts/rop6-stage.mjs';
import { ROP5_OPCODES } from '../../../src/packs/rop5/core/opcodes.js';
import { createRoP6AudioController, ROP6_AUDIO_REFUSALS, ROP6_BUS_BGM, ROP6_BUS_FX, ROP6_BUS_VOICE, ROP6_BUSES, ROP6_CORPUS_PLAY, ROP6_DUCK, ROP6_FIRST_BGM, ROP6_LOOP_OPERAND, ROP6_OPT_VIB, ROP6_ROW_LOOP, ROP6_SOUND_OPS, ROP6_SOUND_SHEET, ROP6_SOUNDMODE, ROP6_UI_SOUND_SHEET, ROP6_UI_SOUNDS, ROP6_VOLUME_DEFAULTS, rop6ChannelOk, rop6ClampVol, rop6DuckDown, rop6ElementVolume, rop6LinkedUiSounds, rop6LoopFromOperand, rop6MixVol, rop6QteTouchSeId, rop6SoundAction, rop6SoundActionFromBytes, rop6TheaterSoundAction } from '../../../src/packs/rop6/core/audio.js';
import { getActiveRoP6PatchPolicy, setActiveRoP6PatchPolicy, STRICT_ORIGINAL_ROP6_POLICY } from '../../../src/packs/rop6/core/patches/policy.js';
import { createRoP6Boot, createRoP6PlayLoop, createRoP6TitleHosts, ROP6_BOOT_FORMAT, ROP6_DATA_BASE, ROP6_SCRIPT_BLOCKS, ROP6_SCRIPT_CHUNKS, ROP6_SCRIPT_COMMANDS, ROP6_SOUND_ROWS, ROP6_STALE_ENTRY_TARGET, ROP6_TITLE_FORM_ID, ROP6_TITLE_SPRITE_SET, rop6BootEntryProof, rop6DecodeScript, rop6FieldRecord, roP6FullViewFrame, rop6SpriteGroupSlots, rop6SurfaceSize } from '../../../src/packs/rop6/host/boot.js';
import { answerRoP6Net, ROP6_NET_BYTE_OFF, ROP6_NET_BYTE_SITES, ROP6_NET_REFUSALS, ROP6_NETCBS, ROP6_SCRIPT_NET } from '../../../src/packs/rop6/core/net.js';
import { ROP6_OPCODES } from '../../../src/packs/rop6/core/opcodes.js';
import { createRoP6GameSwitch, readRoP6Save, rop6EventBitLoc, writeRoP6Save } from '../../../src/packs/rop6/core/save.js';
import { decodeRoP6File, parseRoP6Script, parseRoP6ScriptFile } from '../../../src/packs/rop6/core/script.js';
import { createRoP6Stepper, ROP6_FRAME_PERIOD_MS } from '../../../src/packs/rop6/core/stepper.js';
import { createRoP6MemoryStorage, ROP6_PH2_NOTICE_PLAY_MS, ROP6_PH2_NOTICE_SAVE_MS, ROP6_PH2_STORAGE_NOTICE, ROP6_PH2_STORAGE_PROBE_KEY, rop6Ph2EnsureStorage, rop6Ph2IsQuotaError, rop6Ph2MountStorageNotice, rop6Ph2NoticeVisible, rop6Ph2ProbeStorage } from '../../../src/packs/rop6/core/storage-fallback.js';
import { getRoP6SoundFileName, getRoP6Text, parseRoP6Tables } from '../../../src/packs/rop6/core/tables.js';
import { createRoP6Session, rop6ChunksFromDecode } from '../../../src/packs/rop6/core/vm.js';
import { paintRoP6Backlog, paintRoP6BacklogScrollbar, planRoP6Backlog } from '../../../src/packs/rop6/render/backlog-paint.js';
import { createRoP6FetchScheduler, createRoP6Ph2Profile, createRoP6RangeFetch, ROP6_PH2_DEFER_AFTER_MS, ROP6_PH2_HEAD_BYTES, ROP6_PH2_SPAN_SLACK, rop6Ph2ParseContentRange, rop6Ph2ParseHead, rop6Ph2ProfileOf, rop6Ph2RegisterProfile } from '../../../src/packs/rop6/resources/asset-transport.js';
import { createRop6AssetLoader } from '../../../src/packs/rop6/resources/assets.js';
import { rop6Ph2Predecompress, rop6Ph2ScriptPayloads, rop6Ph2XlsxPayloads } from '../../../src/packs/rop6/resources/boot-predecompress.js';
import { createRoP6DecodeClient } from '../../../src/packs/rop6/resources/decode-client.js';
import { createRoP6DecodeCore, ROP6_DECODE_PROTOCOL, rop6DecodeChildSpan, rop6FrameChildSpan } from '../../../src/packs/rop6/resources/decode-core.js';
import { createRoP6AudioHost, ROP6_AUDIO_CHANNEL_IDS, ROP6_SILENT_WAV, rop6AudioChannelOf } from '../../../src/packs/rop6/ui/audio-host.js';
import { mountRoP6BacklogScreen, ROP6_BACKLOG_COLOR_OTHER, ROP6_BACKLOG_COLOR_SAME, ROP6_BACKLOG_RECTS, rop6BacklogNameColor, rop6BacklogSameCharacter } from '../../../src/packs/rop6/ui/backlog.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import { createRoP6OptionScreen, ROP6_OPTION_BUTTONS, ROP6_OPTION_TABS } from '../../../src/packs/rop6/ui/options.js';
import { rop6AdjustFormTree } from '../../../src/packs/rop6/ui/summary.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { decodeFttEntry as decodeEntry, decodeImageRgba, FTT_ATLASFLAG_FORCE_RGBA as FTT6_ATLASFLAG_FORCE_RGBA, parseFttContainer as parseContainer, parseImageInfos, parseImageMappings, setPixelSource, splitSetPixels } from '../../../src/platform/primitives/ftt-container.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;
function withStrictPolicy(fn) {
  const prev = getActiveRoP6PatchPolicy();
  setActiveRoP6PatchPolicy(STRICT_ORIGINAL_ROP6_POLICY);
  try {
    return fn();
  } finally {
    setActiveRoP6PatchPolicy(prev);
  }
}
async function withStrictPolicyAsync(fn) {
  const prev = getActiveRoP6PatchPolicy();
  setActiveRoP6PatchPolicy(STRICT_ORIGINAL_ROP6_POLICY);
  try {
    return await fn();
  } finally {
    setActiveRoP6PatchPolicy(prev);
  }
}

// --- tests/rop6-assets.test.js ---
await __suiteDescribe("rop6-assets", async () => {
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

const HERE = path.dirname(fileURLToPath(__TESTS_URL));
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
  // [Wave 0 MOVE-BACK]: 6 APK banners staged under `public/assets6/banners/` (900,144 B total; 14,978 listed files; `manifest.json` 1,752,763 B).
  assert.equal(
    sha256(fs.readFileSync(path.join(ASSETS6, 'manifest.json'))),
    '2c946dd48d11413918335400a471ab75bc8f024f28deeb16b1945e70d187592d',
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
    assert.ok(s.reason instanceof PackError && s.reason.code === 'rop6-asset-missing', 'the named fetch failure rides every joiner');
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
    (err) => err instanceof PackError && err.code === 'rop6-asset-missing',
  );
  // unplaced image index inside a known set
  await assert.rejects(
    createRop6AssetLoader({ fetchBytes }).loadImage(0, 9999),
    (err) => err instanceof PackError && err.code === 'rop6-asset-missing' && /no placement/.test(err.message),
  );
  // bad arguments
  await assert.rejects(
    createRop6AssetLoader({ fetchBytes }).loadImage(0, -1),
    (err) => err instanceof PackError && err.code === 'rop6-asset-bad-record',
  );
  // transport failure -> rop6-asset-missing naming the manifest fetch
  const dead = createRop6AssetLoader({ fetchBytes: async () => { throw new Error('404'); } });
  await assert.rejects(
    dead.loadImage(0, 0),
    (err) => err instanceof PackError && err.code === 'rop6-asset-missing' && /manifest\.json/.test(err.message),
  );
  // manifest without delivery -> named bad-manifest
  const noDelivery = { ...manifest };
  delete noDelivery.delivery;
  await assert.rejects(
    createRop6AssetLoader({ fetchBytes, manifest: noDelivery }).loadImage(0, 0),
    (err) => err instanceof PackError && err.code === 'rop6-asset-bad-manifest',
  );
  // manifest of the wrong kind (a pack-5 manifest must NOT boot the pack-6 loader)
  await assert.rejects(
    createRop6AssetLoader({ fetchBytes, manifest: { kind: 'rop5.manifest' } }).loadImage(0, 0),
    (err) => err instanceof PackError && err.code === 'rop6-asset-bad-manifest',
  );
  // manifest counts drift -> named bad-manifest via the index pin
  const drift = JSON.parse(JSON.stringify(manifest));
  drift.counts.imageSets = 1234;
  await assert.rejects(
    createRop6AssetLoader({ fetchBytes, manifest: drift }).loadImage(0, 0),
    (err) => err instanceof PackError && err.code === 'rop6-asset-bad-manifest' && /manifest pins 1234/.test(err.message),
  );
  // container listed as refused -> rop6-asset-refused (no fetch attempt)
  const refusedM = JSON.parse(JSON.stringify(manifest));
  delete refusedM.files['containers/image00.png'];
  refusedM.refused.push({ name: 'image00.png', reason: 'test tamper' });
  await assert.rejects(
    createRop6AssetLoader({ fetchBytes, manifest: refusedM }).loadImage(0, 0),
    (err) => err instanceof PackError && err.code === 'rop6-asset-refused' && /test tamper/.test(err.message),
  );
  // unstaged container (not refused, just absent) -> rop6-asset-missing
  const missingM = JSON.parse(JSON.stringify(manifest));
  delete missingM.files['containers/image00.png'];
  await assert.rejects(
    createRop6AssetLoader({ fetchBytes, manifest: missingM }).loadImage(0, 0),
    (err) => err instanceof PackError && err.code === 'rop6-asset-missing' && /not staged/.test(err.message),
  );
  // size pin violation on a fetched container -> rop6-asset-bad-record
  const sizeM = JSON.parse(JSON.stringify(manifest));
  sizeM.files['containers/image00.png'] = { ...sizeM.files['containers/image00.png'], bytes: 12345 };
  await assert.rejects(
    createRop6AssetLoader({ fetchBytes, manifest: sizeM }).loadImage(0, 0),
    (err) => err instanceof PackError && err.code === 'rop6-asset-bad-record' && /fetched .* B, manifest pins 12345 B/.test(err.message),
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
    (e) => e instanceof PackError && e.code === 'rop6-asset-refused' && /tag\.type: 0x6f/.test(e.message),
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
    (err) => err instanceof PackError && err.code === 'rop6-asset-bad-record' && /bogus/.test(err.message),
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
  // Title preloads all 23 set-463 images (463/0 backdrop + every slot-0
  // appear and slot-1 steady cut image) from the SAME single
  // containers/image46.png read above — zero extra container reads.
  assert.equal(hosts.stats.imageKeys, 23, '23 distinct set-463 images (backdrop + appear + steady lanes) ride the one image46.png read');
  // paint draws from the mounted cache: no new transport read. At tick 0
  // the settled list is 8 calls / 12 parts (backdrop + 7 appear-lane
  // groups; @812 account hidden, @496 touch not yet visible).
  const prePaint = fetched.length;
  hosts.formHost.enterForm();
  const list = hosts.formHost.drawList();
  let draws = 0;
  hosts.painters.paint({ drawImage: () => { draws += 1; }, save() {}, restore() {}, translate() {}, scale() {}, globalAlpha: 1, globalCompositeOperation: '' }, list);
  assert.equal(draws, 12);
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
});

// --- tests/rop6-audio-mobile.test.js ---
await __suiteDescribe("rop6-audio-mobile", async () => {
  const parseFttContainer = parseContainer;
  const decodeFttEntry = decodeEntry;
/** RoP6 (회색도시 2) [p6-AUA] the phone player HEARS the game: the sound controller's device rules and the phone audio
 *  host, proved on shipped bytes. Every device rule is read on the THEATER guest (libmyst2.theater.5579f076.arm32, the
 *  build the device runs; PT_LOAD-mapped reads via Tat) and pinned by its bytes; the controller runs over the staged
 *  xlsx/script/gameui containers; the host (src/game/rop6/audiohost.js) runs over a recording document/window.
 *  Record: .analysis/rop6/audit/AUA1-audio-apply.md. */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A6 = path.join(ROOT, 'public', 'assets6');
const XLSX = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs/xlsx.png/container.bin'))));
const AUDIO_FILES = new Set(fs.readdirSync(path.join(A6, 'audio')));
const hex = (b) => b.toString('hex');
// THEATER blob: VA != file offset, reads go through the PT_LOAD map.
const TBIN = new Uint8Array(fs.readFileSync(path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32')));
const TSEGS = (() => {
  const dv = new DataView(TBIN.buffer, TBIN.byteOffset, TBIN.byteLength);
  const phoff = dv.getUint32(0x1c, true);
  const segs = [];
  for (let i = 0; i < dv.getUint16(0x2c, true); i += 1) {
    const o = phoff + i * dv.getUint16(0x2a, true);
    if (dv.getUint32(o, true) === 1) segs.push([dv.getUint32(o + 0x8, true), dv.getUint32(o + 0x10, true), dv.getUint32(o + 0x4, true)]);
  }
  return segs;
})();
const Tat = (va, n) => {
  for (const [v, m, o] of TSEGS) if (va >= v && va + n <= v + m) return Buffer.from(TBIN.subarray(o + (va - v), o + (va - v) + n));
  throw new Error(`T VA ${va.toString(16)}+${n} unmapped`);
};

/** Recording channel elements (key = the controller's bus:slot key). */
function recorder() {
  const byKey = new Map();
  const log = [];
  const factory = ({ key }) => {
    const el = {
      key, src: '', loop: false, volume: 1, playing: false, plays: 0, pauses: 0, vols: [],
      play() { this.playing = true; this.plays += 1; log.push(`${key}:play`); },
      pause() { this.playing = false; this.pauses += 1; log.push(`${key}:pause`); },
    };
    const proxy = new Proxy(el, { set(t, p, v) { if (p === 'volume') t.vols.push(v); t[p] = v; return true; } });
    byKey.set(key, proxy);
    return proxy;
  };
  return { byKey, log, factory };
}
const seeded = (rec, vols = ROP6_VOLUME_DEFAULTS) => {
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n), createAudioElement: rec ? rec.factory : null });
  ctl.initFirstVolValue(vols);
  return ctl;
};
const near = (a, b) => Math.abs(a - b) < 1e-9;

// ---------------------------------------------------------------------------------------------------------------------
// gates
test('AUA gates: BGM{0} FX{0,1,2} VOICE{0,1} — the THEATER IsNotUseChannel + the inline FX gate, in both executors', () => {
  assert.deepEqual(ROP6_BUSES.map((b) => b.slots), [1, 3, 2]);
  const ok = [];
  for (let bus = 0; bus < 3; bus += 1) for (let slot = 0; slot < 4; slot += 1) if (rop6ChannelOk(bus, slot)) ok.push(`${bus}:${slot}`);
  assert.deepEqual(ok, ['0:0', '1:0', '1:1', '1:2', '2:0', '2:1']);
  assert.equal(hex(Tat(0x18dabc, 20)), 'a1f10200414241eb0001012ad4bf002001f00100', 'IsNotUseChannel second term = bus==2 && slot>1 @T 0x18dabc-0x18dacc');
  assert.equal(hex(Tat(0x18e5fa, 14)), '022ad4bf00230cf00103002b35d1', 'EvtPlaySound: cmp slot,#2 / ite le — FX slot>2 refused @T 0x18e5fa-0x18e606');
  const ctl = seeded(recorder());
  assert.equal(ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 2, id: 346, target: 100, loop: 1, frames: 0 }).op, 'play', 'FX slot 2 plays (78 shipped commands)');
  assert.equal(ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 3, id: 423, target: 100, loop: 1, frames: 0 }).op, 'play-refused', 'FX slot 3 refused (1 shipped command)');
  assert.equal(ctl.execute({ k: 'EvtPlaySound', bus: 2, slot: 2, id: 578, target: 100, loop: 1, frames: 0 }).op, 'play-refused', 'VOICE slot 2 refused');
  assert.equal(ctl.chPlaySound(2, 2, 578, 1).op, 'play-silent', 'the host verb refuses VOICE slot 2 by name');
});

// ---------------------------------------------------------------------------------------------------------------------
// mix + InitFirstVolValue + device defaults
test('AUA mix: real = trunc(s8 opt * vol / 100), element = real/100 clamped; InitFirstVolValue seeds slot 0 of each bus (THEATER bytes)', () => withStrictPolicy(() => {
  assert.equal(rop6MixVol(50, 50), 25);
  assert.equal(rop6MixVol(60, 100), 60);
  assert.equal(rop6MixVol(-56, 100), -56, 's8 option byte (corrupt save)');
  assert.equal(rop6ElementVolume(127), 1, 'an element throws IndexSizeError above 1: clamp (the bridge caps at 1.0f)');
  assert.equal(rop6ElementVolume(-56), 0);
  // InitFirstVolValue T @0x18e914: movw r2,#0x29e2 (BGM byte) @0x18e91a, bl ChSetVol @0x18e92e, movw r3,#0x29e3 @0x18e934,
  // ldrsb.w r2,[r3,#0x1e4] (GS+0x32800+0x1e4 = VOICE byte) @0x18e952 — three ChSetVol(bus, opt, SLOT 0)
  assert.equal(hex(Tat(0x18e91a, 4)), '42f6e212');
  assert.equal(hex(Tat(0x18e92e, 4)), 'fff77ffa');
  assert.equal(hex(Tat(0x18e934, 4)), '42f6e313');
  assert.equal(hex(Tat(0x18e952, 4)), '93f9e421');
  // InitBgmFxVoice T @0x18dd00 (ctor): stored vol 0 (`str r0,[r7,#4]!` @0x18dd42) and id -1 (@0x18dd48) for BGM0, FX0..2, VOICE0
  assert.equal(hex(Tat(0x18dd42, 4)), '47f8040f');
  assert.equal(hex(Tat(0x18dd48, 4)), 'a3f88810');
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n) });
  assert.deepEqual(ctl.channelState().map((b) => b.map((c) => c.vol)), [[0], [0, 0, 0], [0, 0]], 'the ctor zeroes every stored vol');
  const opts = ctl.initFirstVolValue(ROP6_VOLUME_DEFAULTS);
  assert.deepEqual(opts, { bgm: 50, eff: 60, voice: 100 }, 'device defaults (SetOptDefVal SET_07 50/60/100)');
  assert.deepEqual(ctl.channelState().map((b) => b.map((c) => c.vol)), [[50], [60, 0, 0], [100, 0]], 'slot 0 of each bus only — FX 1/2 keep the ctor 0');
}));

test('AUA levels at the device defaults: title/hub BGM 0.25, script BGM 0.5, SE 0.6, ambience 60 -> 0.36, voice 1.0, ducked BGM 0.35', () => {
  const rec = recorder();
  const ctl = seeded(rec);
  // TitleMenu::__Init / MainMenuState::__CreateNextMenu: ChSetVol(0, opt, 0) + ChPlaySound(0, id, 0, -1)
  ctl.chSetVol(0, 0, ctl.getBusOption(0));
  ctl.chPlaySound(0, 0, 471, -1);
  assert.equal(rec.byKey.get('bgm').volume, 0.25, 'mix(50, 50)');
  ctl.execute(rop6SoundAction(93, Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 0, 0xd8, 0x01, 0xff, 0, 0, 0, 100, 0, 0, 0, 0, 0, 0, 0, 0, 0]))); // op93 472, target 100
  assert.equal(rec.byKey.get('bgm').volume, 0.5, 'op93 target 100 at opt 50');
  ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 1, id: 146, target: 100, loop: 1, frames: 1 });
  assert.equal(rec.byKey.get('1:1').volume, 0.6, 'SE target 100 at EFF 60');
  ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 0, id: 27, target: 60, loop: -1, frames: 1 });
  assert.equal(rec.byKey.get('1:0').volume, 0.36, 'ambience target 60 at EFF 60');
  ctl.chPlaySound(2, 0, 1361, 1); // a dialogue voice: no volume leg, the STORED voice vol (100) is programmed
  assert.equal(rec.byKey.get('2:0').volume, 1);
  assert.equal(rec.byKey.get('bgm').volume, 0.35, 'duck: trunc(100*70/100) = 70 -> mix(50, 70)');
});

// ---------------------------------------------------------------------------------------------------------------------
// duck latch + release gate
test('AUA duck: SetBgmVolDown latches before the voice starts; SetBgmOriginVol releases only with FX slot 1 idle and IsPlayingVoice clear', () => {
  // ChPlaySound: cmp r6,#2 @T 0x18e378 -> bl SetBgmVolDown @T 0x18e418 (BEFORE playSoundImpl), latch store `str r5,[r4,#0x3c]` @T 0x18e2ee
  assert.equal(hex(Tat(0x18e378, 2)), '022e');
  assert.equal(hex(Tat(0x18e418, 4)), 'fff744ff');
  assert.equal(hex(Tat(0x18e2ee, 2)), 'e563');
  // SetBgmOriginVol @T 0x18e014: ldrb [+0xfc] (FX slot 1 playing) / ldrb [+0xfe] (IsPlayingVoice) gates, latch := -1 @0x18e030-0x18e034
  assert.equal(hex(Tat(0x18e014, 4)), '90f8fc30');
  assert.equal(hex(Tat(0x18e01e, 4)), '90f8fe10');
  assert.equal(hex(Tat(0x18e030, 4)) + hex(Tat(0x18e034, 2)), '4ff0ff33e363');
  // ChFreeWithObject: FX slot 1 end tail-calls SetBgmOriginVol (cmp r7,#1 @T 0x18e08e, b.w @T 0x18e0a0); ChStopSound VOICE tail @T 0x18e1c4
  assert.equal(hex(Tat(0x18e08e, 2)), '012f');
  assert.equal(hex(Tat(0x18e0a0, 4)), 'fff7b8bf');
  assert.equal(hex(Tat(0x18e1c4, 4)), 'fff726bf');
  const rec = recorder();
  const ctl = seeded(rec);
  ctl.execute({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 472, target: 100, loop: -1, frames: 0 });
  const bgm = rec.byKey.get('bgm');
  assert.equal(bgm.volume, 0.5);
  ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 1, id: 146, target: 100, loop: 1, frames: 0 });
  const n0 = ctl.callsOf().length;
  ctl.chPlaySound(2, 0, 1361, 1);
  const seg = ctl.callsOf().slice(n0).map((c) => c.op);
  assert.deepEqual(seg, ['duck', 'play'], 'the duck precedes the voice play (device order)');
  assert.equal(bgm.volume, 0.35);
  assert.equal(ctl.isPlayingVoice(), true);
  ctl.channelEnded(2, 0); // the voice ends first while FX slot 1 still plays
  assert.equal(bgm.volume, 0.35, '[+0xfc] gate: FX slot 1 playing holds the duck');
  assert.equal(ctl.callsOf().at(-1).op, 'unduck-skipped');
  ctl.channelEnded(1, 1); // FX slot 1 ends: ChFreeWithObject tail -> SetBgmOriginVol releases
  assert.equal(bgm.volume, 0.5, 'released to the latched vol');
  // IsPlayingVoice gate: an SE ending while the slot-0 voice plays keeps the duck
  ctl.chPlaySound(2, 0, 1362, 1);
  assert.equal(bgm.volume, 0.35);
  ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 1, id: 146, target: 100, loop: 1, frames: 0 });
  ctl.channelEnded(1, 1);
  assert.equal(bgm.volume, 0.35, '[+0xfe] gate: the voice still plays');
  ctl.stopChannel(2, 0); // skip's ChStopSound(2,0): the VOICE tail releases
  assert.equal(bgm.volume, 0.5);
  assert.equal(ctl.isPlayingVoice(), false);
});

test('AUA duck quirks kept: the latch survives a BGM change; a slot-1 voice end clears IsPlayingVoice; ChStopAll releases through its VOICE stop', () => withStrictPolicy(() => {
  const rec = recorder();
  const ctl = seeded(rec);
  ctl.execute({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 472, target: 100, loop: -1, frames: 0 });
  const bgm = rec.byKey.get('bgm');
  ctl.chPlaySound(2, 0, 1361, 1); // latch 100, BGM stored 70
  ctl.execute({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 489, target: 60, loop: -1, frames: 0 }); // a new track while ducked
  assert.equal(bgm.volume, 0.3, 'the new track starts at its own target (mix(50, 60))');
  ctl.channelEnded(2, 0);
  assert.equal(bgm.volume, 0.5, 'the release restores the OLD latch (100) over the new track — device-true (latch only written by InitBgmFxVoice / SetBgmVolDown / SetBgmOriginVol)');
  ctl.chPlaySound(2, 0, 1361, 1);
  ctl.execute({ k: 'EvtPlaySound', bus: 2, slot: 1, id: 578, target: 100, loop: 1, frames: 0 });
  ctl.channelEnded(2, 1); // ChFreeSound(2, any slot) clears [+0xfe] (@T 0x18dc48-0x18dc4e) -> the duck releases although slot 0 still plays
  assert.equal(ctl.isPlayingVoice(), false);
  assert.equal(bgm.volume, 0.5);
  ctl.chPlaySound(2, 0, 1362, 1);
  assert.equal(bgm.volume, 0.35);
  ctl.stopAll(); // IngameMain::StartGame -> ChStopAll @T 0x1c8e6a
  assert.equal(bgm.volume, 0.5, 'ChStopAll: FX stops clear [+0xfc], the VOICE0 stop releases');
  assert.ok(ctl.channelState().every((b) => b.every((c) => c.id === -1)));
}));

// ---------------------------------------------------------------------------------------------------------------------
// fades + retrigger in guest ticks
test('AUA fades: EvtChangeVol ramps step once per ProcSound tick (IngameMain::Run calls ProcSound() last @T 0x1c776e)', () => {
  assert.equal(hex(Tat(0x1c776e, 4)), 'c6f7fdfe', 'bl ProcSound() @T 0x1c776e, the last call of IngameMain::Run');
  assert.equal(hex(Tat(0x18e48e, 4)), 'b8f1010f', 'cmp r8,#1 @T 0x18e48e: the last frame snaps to the target');
  const rec = recorder();
  const ctl = seeded(rec, { bgm: 100, eff: 100, voice: 100 });
  ctl.execute({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 472, target: 100, loop: -1, frames: 0 });
  const bgm = rec.byKey.get('bgm');
  // |diff| >= frames: step trunc(diff/frames) every tick
  ctl.execute({ k: 'EvtChangeVol', bus: 0, slot: 0, target: 0, frames: 30 });
  assert.equal(bgm.volume, 1, 'nothing moves before the first tick');
  const seen = [];
  for (let i = 0; i < 30; i += 1) { ctl.tick(); seen.push(Math.round(bgm.volume * 100)); }
  assert.deepEqual(seen.slice(0, 4), [97, 94, 91, 88], 'step trunc(-100/30) = -3 per guest tick');
  assert.equal(seen[28], 13);
  assert.equal(seen[29], 0, 'the 30th tick snaps to the target');
  ctl.tick();
  assert.equal(bgm.volume, 0, 'the ramp is done');
  // |diff| < frames: +-1 every trunc(frames/|diff|) ticks
  ctl.execute({ k: 'EvtChangeVol', bus: 0, slot: 0, target: 3, frames: 12 });
  const slow = [];
  for (let i = 0; i < 12; i += 1) { ctl.tick(); slow.push(Math.round(bgm.volume * 100)); }
  assert.deepEqual(slow, [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3], '+1 when left % 4 == 0, snap on the last');
  // equal target: skipped (nothing armed); frames <= 1: immediate
  ctl.execute({ k: 'EvtChangeVol', bus: 0, slot: 0, target: 3, frames: 10 });
  ctl.tick();
  assert.equal(Math.round(bgm.volume * 100), 3);
  ctl.execute({ k: 'EvtChangeVol', bus: 0, slot: 0, target: 80, frames: 1 });
  assert.equal(bgm.volume, 0.8);
});

test('AUA fades follow the stepped 30 fps guest tick, not the display refresh (60 / 120 / 144 Hz rAF)', () => {
  const at = (hz, wallMs) => {
    const rec = recorder();
    const ctl = seeded(rec, { bgm: 100, eff: 100, voice: 100 });
    ctl.execute({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 472, target: 100, loop: -1, frames: 0 });
    ctl.execute({ k: 'EvtChangeVol', bus: 0, slot: 0, target: 0, frames: 30 });
    const stepper = createRoP6Stepper();
    let ticks = 0;
    for (let f = 0; (f * 1000) / hz <= wallMs; f += 1) { const n = stepper.step((f * 1000) / hz); for (let i = 0; i < n; i += 1) { ctl.tick(); ticks += 1; } }
    return { ticks, vol: Math.round(rec.byKey.get('bgm').volume * 100) };
  };
  const half = [60, 120, 144].map((hz) => at(hz, 500));
  assert.ok(half.every((r) => r.ticks === half[0].ticks), `same guest ticks at every refresh: ${JSON.stringify(half)}`);
  assert.equal(half[0].ticks, Math.floor(500 / ROP6_FRAME_PERIOD_MS) + 1, 'one tick per 33 ms period (+ the anchor tick)');
  assert.ok(half.every((r) => r.vol === 100 - 3 * r.ticks), `the 30-frame fade is mid-way at 0.5 s whatever the refresh: ${JSON.stringify(half)}`);
  const full = [60, 144].map((hz) => at(hz, 1000));
  assert.ok(full.every((r) => r.vol === 0), 'done after ~1 s (30 guest ticks)');
});

test('AUA periodic retrigger: op95 loop 0xFF with period P plays once, then ChPlaySound re-fires every P+1 guest ticks after the clip ends', () => {
  // op95 operand fetch @T 0x199c7c (s16@12 -> period) / @T 0x199c8c (s16@14 -> frames)
  const a = new Uint8Array(24);
  a.set([0xa9, 0x01, 1, 0xff, 10, 0, 1, 0, 100], 8); // id 425 (0x1a9), slot 1, loop 0xFF, period 10, frames 1, target 100
  const act = rop6SoundAction(95, a);
  assert.deepEqual([act.id, act.slot, act.loop, act.period, act.frames, act.target], [425, 1, -1, 10, 1, 100]);
  const rec = recorder();
  const ctl = seeded(rec);
  const p = ctl.execute(act);
  assert.equal(p.loop, false, 'the retrigger leg plays ONE-SHOT (loop 1 @T 0x18e6ca-0x18e6de)');
  const el = rec.byKey.get('1:1');
  for (let i = 0; i < 20; i += 1) ctl.tick();
  assert.equal(el.plays, 1, 'no replay while the clip still plays ([+0xfb] set)');
  ctl.channelEnded(1, 1); // the clip ended: ChFreeWithObject keeps the FX id cell
  let replayAt = -1;
  for (let i = 1; i <= 30 && replayAt < 0; i += 1) { ctl.tick(); if (el.plays === 2) replayAt = i; }
  assert.equal(replayAt, 11, 'counter 0..10 then ChPlaySound(1, id, slot, 1) on the 11th tick (@T 0x18e504-0x18e564)');
  ctl.stopChannel(1, 1); // ChStopSound clears the loop flag [+0xf8] (@T 0x18e1d2)
  for (let i = 0; i < 30; i += 1) ctl.tick();
  assert.equal(el.plays, 2, 'a stopped channel never retriggers');
});

// ---------------------------------------------------------------------------------------------------------------------
// option volume mapping
test('AUA option volumes: out of game the setters store the byte (BGM/VOICE slot 0, EFF slots 0..2); in game the stored vols are kept', () => withStrictPolicy(() => {
  // SetBGSndVol @T 0x1a3ef4: bl IngameMain::GetInstance @T 0x1a3f02; out of game ldrsb r2 (the byte) @T 0x1a3f1e -> ChSetVol(0, byte, 0)
  assert.equal(hex(Tat(0x1a3f02, 4)), '24f09bfb');
  assert.equal(hex(Tat(0x1a3f1e, 2)), '2a57');
  const rec = recorder();
  const ctl = seeded(rec);
  ctl.chSetVol(0, 0, 50);
  ctl.chPlaySound(0, 0, 472, -1);
  const bgm = rec.byKey.get('bgm');
  assert.equal(bgm.volume, 0.25);
  ctl.setVolumes({ bgm: 80 }, { inGame: false }); // the hub options screen
  assert.equal(bgm.volume, 0.64, 'hub: stored := 80, mix(80, 80)');
  ctl.execute({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 489, target: 100, loop: -1, frames: 0 });
  assert.equal(bgm.volume, 0.8);
  ctl.setVolumes({ bgm: 40 }, { inGame: true }); // the in-game options screen
  assert.equal(bgm.volume, 0.4, 'in game: ChApplyOptionValueInGame keeps stored 100, mix(40, 100)');
  ctl.setVolumes({ bgm: 127 }, { inGame: true });
  assert.equal(bgm.volume, 1, 'a corrupt s8 byte above 100 clamps at the element (never IndexSizeError)');
  const fresh = seeded(recorder());
  fresh.setVolumes({ eff: 30, voice: 70 }, { inGame: false });
  assert.deepEqual(fresh.channelState()[1].map((c) => c.vol), [30, 30, 30], 'SetEffSndVol out of game loops FX slots 0..2 (@T 0x1a3f72-0x1a3f86)');
  assert.deepEqual(fresh.channelState()[2].map((c) => c.vol), [70, 0], 'SetVoiceSndVol out of game: slot 0 only (@T 0x1a3fb8-0x1a3fca)');
}));

// ---------------------------------------------------------------------------------------------------------------------
// UI sounds
test('AUA UI sounds: the generic linked sprite-group sound (hub twins) and the center popup show aliasing VOICE slot 0', () => withStrictPolicy(() => {
  // cflUiElement::__ChangeLinkedSpriteGroupState_byInput: movs r1,#5 + bl ChangeState @T 0x246f64; ChangeState(5) -> PlayUISoundFx @T 0x246d06;
  // cflUiSpriteGroup::Construct memcpy of the record's 0x30 bytes @T 0x247034
  assert.equal(hex(Tat(0x246f64, 4)), '0521fff7');
  assert.equal(hex(Tat(0x246d06, 4)), '47f735fd');
  assert.equal(hex(Tat(0x247034, 4)), '01f7f2e9');
  const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'containers/gameui.png')));
  const parsed = parseFttContainer(bytes, { name: 'gameui.png' });
  const files = new Map();
  const walk = (l) => { for (const e of l) { if (e.file) files.set(e.path, e); else if (e.children) walk(e.children); } };
  walk(parsed.entries);
  const info = decodeFttEntry(bytes, files.get('/0'), { name: 'gameui.png' }).data;
  const formOf = (idx) => { const b = decodeFttEntry(bytes, files.get(`/1/${idx}`), { name: 'gameui.png' }).data; return { form: parseRoP6Form(b, { formIndex: idx }), b }; };
  const hub = formOf(24);
  const m = rop6LinkedUiSounds(hub.form, hub.b, info);
  assert.equal(m.get('m_pnlTouch_EpisodeSelectBtn'), 'main_menu_episode_btn');
  assert.equal(m.get('m_pnlTouch_OptionBtn'), 'main_menu_option_btn');
  assert.equal(m.get('m_pnlTouch_MistTheaterBtn'), 'main_menu_theater_btn');
  const sr = formOf(30);
  assert.equal(rop6LinkedUiSounds(sr.form, sr.b, info).get('m_pnlTouch_DecisionBtn'), 'screenrate_menu_decision_btn');
  const rec = recorder();
  const ctl = seeded(rec, { bgm: 50, eff: 60, voice: 50 });
  const play = ctl.playUISound(m.get('m_pnlTouch_EpisodeSelectBtn'));
  assert.deepEqual([play.op, play.id, play.slot], ['ui-play', 450, 2], 'SET_03 main_menu_episode_btn = s450 on FX slot 2');
  assert.equal(rec.byKey.get('1:2').volume, 0.6);
  // CommonPop::SetPopupValue tail PlayUISoundFx("popup_center_show") @T 0x1e0366: id -1 slot 3 — silent, but ChSetVol(1,100,3) has no
  // gate (ChSetVol @T 0x18de30-0x18de76) and lands on cell 3*1+3 = VOICE slot 0, programmed with the FX option
  ctl.chPlaySound(2, 0, 1361, 1);
  const voice = rec.byKey.get('2:0');
  assert.equal(voice.volume, 0.25, 'voice: mix(VOICE 50, stored 50)');
  const show = ctl.playUISound('popup_center_show');
  assert.equal(show.op, 'ui-silent');
  assert.equal(voice.volume, 0.6, 'the playing voice is re-programmed with mix(FX 60, 100)');
  assert.equal(ctl.channelState()[2][0].vol, 100, 'VOICE slot 0 stored vol := 100');
}));

test('AUA UI sounds (O-11): every wired screen twin resolves its linked group; every direct name resolves its SET_03 row; silent twins stay silent', () => {
  // --- byte pins: the direct call sites (each ldr-literal + add was verified by whole-segment scan to
  // materialize its claimed string; the PlayUISoundFx BL follows the standard 8-byte shape) ---
  // inven [+0x476]==0 gate: ldrsb.w r3,[r4,#0x476] @T 0x1aa502; cmp r3,#0 @T 0x1aa506; bl @T 0x1aa516
  assert.equal(hex(Tat(0x1aa502, 4)), '94f97634');
  assert.equal(hex(Tat(0x1aa506, 4)), '002b7ff4');
  assert.equal(hex(Tat(0x1aa516, 4)), 'e4f72df9');
  // backbtn (BackButtonProcManager::ProcBackButton, dynsym — refused: the hardware key has no web tap site)
  assert.equal(hex(Tat(0x1a6074, 4)), 'e8f77efb');
  // talent press (Talent::SelectTrueLieBut): ldr @T 0x1ac246
  assert.equal(hex(Tat(0x1ac246, 8)), '14497b441b687944');
  // keypad keys: number/back/enter @T 0x1fef3a/0x1ff004/0x1ff1ae; passDecode @T 0x1fd570/0x1fd5aa/0x1fd594
  assert.equal(hex(Tat(0x1fef3a, 8)), '13497b441b687944');
  assert.equal(hex(Tat(0x1ff004, 8)), '09497b441b687944');
  assert.equal(hex(Tat(0x1ff1ae, 8)), '1c497b441b687944');
  assert.equal(hex(Tat(0x1fd570, 8)), '1549e35879441868');
  assert.equal(hex(Tat(0x1fd5aa, 8)), '0949e35879441868');
  assert.equal(hex(Tat(0x1fd594, 8)), '0d49e35879441868');
  // terminal states: dial success/fail, pass success/fail, lockpick success
  assert.equal(hex(Tat(0x1faefc, 8)), '1b497b441b687944');
  assert.equal(hex(Tat(0x1faf36, 8)), '0f497b441b687944');
  assert.equal(hex(Tat(0x1fcd20, 8)), '2f49f35879441868');
  assert.equal(hex(Tat(0x1fcd64, 8)), '1f49f35879441868');
  assert.equal(hex(Tat(0x1f6b6c, 8)), '3749c4f830317944');
  // terminal states (AUA3 M1): keypad success/fail + roll/scratch/jigsaw success — the ldr windows and
  // the PlayUISoundFx BL encodings (targets decoded to 0x18e774 in the M2 test's blTargetsIn sanity leg)
  assert.equal(hex(Tat(0x1ff0ce, 8)), '254900227b441b68');
  assert.equal(hex(Tat(0x1ff11e, 8)), '134900227b441b68');
  assert.equal(hex(Tat(0x1fe10e, 8)), '144900227b441b68');
  assert.equal(hex(Tat(0x1f9752, 8)), '104900227b441b68');
  assert.equal(hex(Tat(0x1f548c, 8)), '0e497b441b68a0f8');
  assert.equal(hex(Tat(0x1ff0de, 4)), '8ff749fb');
  assert.equal(hex(Tat(0x1ff12e, 4)), '8ff721fb');
  assert.equal(hex(Tat(0x1fe11e, 4)), '90f729fb');
  assert.equal(hex(Tat(0x1f9762, 4)), '95f707f8');
  assert.equal(hex(Tat(0x1f54a0, 4)), '99f768f9');
  // dial commit-match (AUA4 MF1): ldr r1,[pc] @T 0x1fb0ee + add r1,pc @T 0x1fb0f2 feeding the tail b.w
  // @T 0x1fb0fa (its target decodes to 0x18e774 in the M1/M2 test below); wheels-remain blt @T 0x1fb02a
  assert.equal(hex(Tat(0x1fb0ee, 8)), '0a49f35879441868');
  assert.equal(hex(Tat(0x1fb0fa, 4)), '93f73bbb');
  assert.equal(hex(Tat(0x1fb02a, 2)), '4adb');
  // collection tab/mode (BLs @T 0x1bb7b4/0x1bb930), title tap (BL @T 0x1cf37a), ExtraPop show (BL @T 0x1e0cd6)
  assert.equal(hex(Tat(0x1bb7aa, 8)), '05497b441b687944');
  assert.equal(hex(Tat(0x1bb926, 8)), '05497b441b687944');
  assert.equal(hex(Tat(0x1cf370, 8)), '09497b441b687944');
  assert.equal(hex(Tat(0x1e0cce, 8)), '7a49e35879441868');
  // --- linked maps over the staged gameui container ---
  const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'containers/gameui.png')));
  const parsed = parseFttContainer(bytes, { name: 'gameui.png' });
  const files = new Map();
  const walk = (l) => { for (const e of l) { if (e.file) files.set(e.path, e); else if (e.children) walk(e.children); } };
  walk(parsed.entries);
  const info = decodeFttEntry(bytes, files.get('/0'), { name: 'gameui.png' }).data;
  const linked = (idx) => {
    const b = decodeFttEntry(bytes, files.get(`/1/${idx}`), { name: 'gameui.png' }).data;
    return rop6LinkedUiSounds(parseRoP6Form(b, { formIndex: idx }), b, info);
  };
  // form 22 (options): rows, default, mainmenu, cancel, copy, CS, withdraw, Set — List3/tabs/inputs unlinked
  const o22 = linked(21);
  assert.equal(o22.get('m_pnlTouch_GameOp_List0_LBtn'), 'option_menu_ingame_vib_btn');
  assert.equal(o22.get('m_pnlTouch_GameOp_List1_RBtn'), 'option_menu_ingame_msg_btn');
  assert.equal(o22.get('m_pnlTouch_GameOp_List2_LBtn'), 'option_menu_ingame_screen_btn');
  assert.equal(o22.get('m_pnlTouch_SoundOp_List0_RBtn'), 'option_menu_sound_bgm_btn');
  assert.equal(o22.get('m_pnlTouch_SoundOp_List2_LBtn'), 'option_menu_sound_voice_btn');
  assert.equal(o22.get('m_pnlTouch_DefaultBtn'), 'option_menu_default_set_btn');
  assert.equal(o22.get('m_pnlTouch_MainMenuBtn'), 'option_menu_main_menu_btn');
  assert.equal(o22.get('m_pnlTouch_CancelBtn'), 'option_menu_close_btn');
  assert.equal(o22.get('m_pnlTouchUserID_CopyBtn'), 'option_menu_account_id_copy_btn');
  assert.equal(o22.get('m_pnlTouch_Account_ID_CopyBtn'), 'option_menu_account_id_copy_btn');
  assert.equal(o22.get('m_pnlTouch_NetworkOp_CSBtn'), 'option_menu_network_cs_btn');
  assert.equal(o22.get('m_pnlTouch_NetworkOp_WithdrawBtn'), 'option_menu_network_drapout_btn');
  assert.equal(o22.get('m_pnlTouch_Account_SetBtn'), 'option_menu_account_set_btn');
  assert.equal(o22.get('m_pnlTouch_CollaboBtn'), 'option_menu_collabo_mv_btn');
  assert.equal(o22.get('m_pnlTouch_GameOp_List3_LBtn'), undefined);
  assert.equal(o22.get('m_pnlTouch_TabBtn0'), undefined);
  assert.equal(o22.get('m_pnlTouch_Account_Mail_InputBtn'), undefined);
  // form 19 (summary): scroll + cancel; bookmarks unlinked (tab taps are device-silent)
  const s19 = linked(18);
  assert.equal(s19.get('m_pnlTouch_ScrollPrevBtn'), 'summary_menu_scroll_btn');
  assert.equal(s19.get('m_pnlTouch_ScrollNextBtn'), 'summary_menu_scroll_btn');
  assert.equal(s19.get('m_pnlTouch_CancelBtn'), 'summary_menu_close_btn');
  assert.equal(s19.get('m_pnlTouch_BookmarkBtn0'), undefined);
  // form 20 (costume): arrows/default/cashshop/scroll/cancel; tabs/character/areas unlinked
  const c20 = linked(19);
  assert.equal(c20.get('m_pnlTouch_Costume_Head_LeftBtn'), 'character_menu_costume_scroll_btn');
  assert.equal(c20.get('m_pnlTouch_Costume_Body_RightBtn'), 'character_menu_costume_scroll_btn');
  assert.equal(c20.get('m_pnlTouch_Costume_DefaultBtn'), 'character_menu_costume_default_btn');
  assert.equal(c20.get('m_pnlTouch_Costume_CashShopBtn'), 'character_menu_costume_cashshop_btn');
  assert.equal(c20.get('m_pnlTouch_CharacterList_LeftBtn'), 'character_menu_bottom_scroll_btn');
  assert.equal(c20.get('m_pnlTouch_CancelBtn'), 'character_menu_close_btn');
  assert.equal(c20.get('m_pnlTouch_CostumeTabBtn'), undefined);
  assert.equal(c20.get('m_pnlTouch_CharacterBtn'), undefined);
  // form 21 (collection): cancel only — tabs/modes/rows sound direct or not at all
  const c21 = linked(20);
  assert.equal(c21.get('m_pnlTouch_CancelBtn'), 'collection_menu_close_btn');
  assert.equal(c21.get('m_pnlTouch_TabBtn0'), undefined);
  assert.equal(c21.get('m_pnlTouch_SoundBtn'), undefined);
  assert.equal(c21.get('m_pnlTouch_ArtSoundFile_PlayBtn'), undefined);
  // form 30 (shop): buy/link/cashbuy/close; slots/banner unlinked (slots play shop_menu_item_slot direct)
  const s30 = linked(29);
  assert.equal(s30.get('m_pnlTouch_BuyBtn'), 'shop_menu_buy_btn');
  assert.equal(s30.get('m_pnlTouch_LinkBtn'), 'shop_menu_link_btn');
  assert.equal(s30.get('m_pnlCashBuyBtn'), 'shop_menu_cashshop_btn');
  assert.equal(s30.get('m_pnlTouch_CloseBtn'), 'shop_menu_close_btn');
  assert.equal(s30.get('m_pnlTouch_Slot0'), undefined);
  // form 26 (cashshop): all eleven twins linked
  const c26 = linked(25);
  assert.equal(c26.size, 11);
  assert.equal(c26.get('m_pnlTouch_Slot0_BuyBtn'), 'cash_shop_slot_btn');
  assert.equal(c26.get('m_pnlTouch_CouponBtn'), 'cash_shop_coupon_btn');
  assert.equal(c26.get('m_pnlTouch_HelpBtn'), 'cash_shop_help_btn');
  assert.equal(c26.get('m_pnlTouch_CloseBtn'), 'cash_shop_close_btn');
  // form 27 (postbox): close + receive-all; the single receive twin is unlinked (no direct call derived)
  const p27 = linked(26);
  assert.equal(p27.get('m_pnlTouch_CloseBtn'), 'postbox_close_btn');
  assert.equal(p27.get('m_pnlTouch_ReceiveAllBtn'), 'postbox_receive_all_btn');
  assert.equal(p27.get('m_pnlTouch_ListItem_ReceiveBtn'), undefined);
  // minigame cancels: jigsaw/scratch/keypad/roll/dial; lockpick (form 8) binds no twins at all
  assert.equal(linked(8).get('m_pnlTouch_CancelBtn'), 'minigame_jigsaw_close_btn');
  assert.equal(linked(9).get('m_pnlTouch_CancelBtn'), 'minigame_scratch_close_btn');
  assert.equal(linked(10).get('m_pnlTouch_CancelBtn'), 'minigame_keypad_close_btn');
  assert.equal(linked(10).get('m_pnlTouch_Key1'), undefined);
  assert.equal(linked(11).get('m_pnlTouch_CancelBtn'), 'minigame_rolllock_close_btn');
  assert.equal(linked(12).get('m_pnlTouch_CancelBtn'), 'minigame_diallock_close_btn');
  assert.equal(linked(7).size, 0);
  // theater: every form 43-56 carries linked groups (spot: form 44 cancel + slotbuy)
  for (let idx = 42; idx <= 55; idx += 1) assert.ok(linked(idx).size > 0, `theater form ${idx + 1} has linked twins`);
  assert.equal(linked(43).get('m_pnlTopBar_Touch_CancelBtn'), 'theater_cancel_common');
  assert.equal(linked(43).get('m_pnlTouch_SlotBuyBtn'), 'theater_decision_common');
  // form 39 (AccountRegister): twins exist but the screen is refused (server-fed) — no port tap site
  assert.equal(linked(38).get('m_pnlTouch_CloseBtn'), 'option_menu_close_btn');
  // form 28 (episode entries): the twins sit at negative design coords in this build (unreachable by a real
  // canvas tap) but resolve their linked groups for the shell verb path
  const e28 = linked(27);
  assert.equal(e28.get('m_pnlTouch_NewStartBtn'), 'episode_menu_start_btn');
  assert.equal(e28.get('m_pnlTouch_ContinueBtn'), 'episode_menu_continue_btn');
  // --- every direct name resolves to its played row (id, FX slot 2) ---
  const ctl = seeded(null);
  const ui = (name) => { const r = ctl.playUISound(name); return [r.op, r.id, r.slot]; };
  const rows = [
    ['shop_menu_item_slot', 446], ['collection_menu_tab_btn', 445], ['collection_menu_mode_btn', 445],
    ['screenrate_menu_oriscreen_btn', 446], ['screenrate_menu_fullscreen_btn', 446], ['option_menu_tab_btn', 445],
    ['title_menu_screen_tap', 450], ['popup_up_show', 449], ['inven_press_cancel_btn', 457],
    ['talent_press_select_btn', 450], ['minigame_keypad_number_btn', 204], ['minigame_keypad_back_btn', 204],
    ['minigame_keypad_enter_btn', 204], ['minigame_passdecoder_number_btn', 204], ['minigame_passdecoder_back_btn', 204],
    ['minigame_passdecoder_enter_btn', 204], ['minigame_diallock_success', 87], ['minigame_diallock_fail', 88],
    ['minigame_diallock_dial_match', 148],
    ['minigame_passdecoder_success', 200], ['minigame_passdecoder_fail', 203], ['minigame_lockpick_success', 140],
    ['minigame_keypad_success', 200], ['minigame_keypad_fail', 203], ['minigame_rolllock_success', 87],
    ['minigame_scratch_success', 87], ['minigame_jigsaw_success', 87],
    ['backbtn_common', 457], ['talent_start_restart', 88], ['talent_start_success', 87],
    ['talent_start_talkstop', 94], ['talent_start_talkattack', 466], ['talent_stop_talk', 101],
  ];
  for (const [name, id] of rows) assert.deepEqual(ui(name), ['ui-play', id, 2], `SET_03 ${name} = s${id} on FX slot 2`);
  // --- options.js: refused intents carry the blob (Set @6584 sounds, the @6488/6520/6552 inputs stay silent) ---
  const opt = createRoP6OptionScreen({
    mode: 'standalone', option9: [1, 1, 0, 1, 50, 60, 100, 0, 0],
    strings: {
      tab: ['g', 's', 'n', 'a'], gameTitle: ['v', 'p', 's'], gameLabels: [['a', 'b'], ['a', 'b'], ['a', 'b']],
      soundTitle: ['b', 'e', 'v'], soundZero: 'off', accountTitle: ['i', 'm', 'p', 'r'],
      defaultGame: 'd', defaultSound: 'd', exit: 'e',
    },
  });
  const at = (r) => [r.x + (r.w >> 1), r.y + (r.h >> 1)];
  const tab2 = ROP6_OPTION_TABS[2].rect;
  assert.equal(opt.tap(...at(tab2))[0].type, 'option-tab');
  const cs = opt.tap(...at(ROP6_OPTION_BUTTONS.cs))[0];
  assert.deepEqual([cs.type, cs.name, cs.blob], ['option-refused', 'option-cs-webview', 3604]);
  const tab3 = ROP6_OPTION_TABS[3].rect;
  assert.equal(opt.tap(...at(tab3))[0].type, 'option-tab');
  const set = opt.tap(...at(ROP6_OPTION_BUTTONS.accountSet))[0];
  assert.deepEqual([set.type, set.name, set.blob], ['option-refused', 'option-account-server', 6584]);
  const mail = opt.tap(...at(ROP6_OPTION_BUTTONS.accountMail))[0];
  assert.deepEqual([mail.type, mail.name, mail.blob], ['option-refused', 'option-account-server', 6488]);
  const copy = opt.tap(...at(ROP6_OPTION_BUTTONS.accountIdCopy))[0];
  assert.deepEqual([copy.type, copy.field], ['option-copy', 'account-id']);
});

test('AUA minigame terminals (M1/M2): a cancel quiets the terminal on every armed game; earned win/lose still sound', async () => {
  // --- byte proof: no cancel leg carries a PlayUISoundFx BL (decoded targets, not fingerprints) ---
  const blTargetsIn = (lo, hi) => {
    const out = [];
    for (let va = lo; va + 4 <= hi; va += 2) {
      const b = Tat(va, 4);
      const hw1 = b[0] | (b[1] << 8);
      const hw2 = b[2] | (b[3] << 8);
      if ((hw1 & 0xf800) !== 0xf000 || (hw2 & 0xd000) !== 0xd000) continue; // not a 32-bit BL (B.W / blx / mov.w excluded)
      const S = (hw1 >> 10) & 1;
      const I1 = (~(((hw2 >> 13) & 1) ^ S)) & 1;
      const I2 = (~(((hw2 >> 11) & 1) ^ S)) & 1;
      let imm = (S << 24) | (I1 << 23) | (I2 << 22) | ((hw1 & 0x3ff) << 12) | ((hw2 & 0x7ff) << 1);
      if (S) imm -= 0x2000000;
      out.push((va + 4 + imm) >>> 0);
    }
    return out;
  };
  assert.deepEqual(blTargetsIn(0x1ff0de, 0x1ff0e2), [0x18e774], 'the decoder resolves a known M1 BL to PlayUISoundFx');
  // dial commit-match (AUA4 MF1): the tail b.w @T 0x1fb0fa decodes to PlayUISoundFx with the same S:I1:I2
  // form; its ldr literal resolves to the dial_match string; the wheels-remain blt lands on @T 0x1fb0c2
  const bwTargetAt = (va) => {
    const b = Tat(va, 4);
    const hw1 = b[0] | (b[1] << 8);
    const hw2 = b[2] | (b[3] << 8);
    const S = (hw1 >> 10) & 1;
    const I1 = (~(((hw2 >> 13) & 1) ^ S)) & 1;
    const I2 = (~(((hw2 >> 11) & 1) ^ S)) & 1;
    let imm = (S << 24) | (I1 << 23) | (I2 << 22) | ((hw1 & 0x3ff) << 12) | ((hw2 & 0x7ff) << 1);
    if (S) imm -= 0x2000000;
    return (va + 4 + imm) >>> 0;
  };
  assert.equal(bwTargetAt(0x1fb0fa), 0x18e774, 'dial commit-match tail b.w @T 0x1fb0fa resolves to PlayUISoundFx');
  assert.equal((0x1fb0f2 + 4 + Tat(0x1fb118, 4).readUInt32LE(0)) >>> 0, 0x85c14c, 'commit-match ldr literal resolves to VA 0x85c14c');
  const matchStr = Tat(0x85c14c, 29);
  assert.equal(matchStr.subarray(0, 28).toString('latin1'), 'minigame_diallock_dial_match', 'VA 0x85c14c carries the dial_match string');
  assert.equal(matchStr[28], 0, 'the dial_match string is NUL-terminated');
  assert.equal(Tat(0x1fb02a, 2)[1] & 0xf, 0xb, 'the wheels-remain branch is a blt (cond LT)');
  assert.equal(0x1fb02a + 4 + Tat(0x1fb02a, 2)[0] * 2, 0x1fb0c2, 'blt @T 0x1fb02a lands on the @T 0x1fb0c2 leg');
  // [cancel-thunk movs VA, state, TBB VA, table len, table index, cancel-leg VA, leg end, the leg's only BLs]
  const cancelLegs = [
    ['dialLock', 0x1fb5d8, 4, 0x1fae7a, 5, 4, 0x1fae80, 0x1fae9a, [0x246c68]],
    ['keypad', 0x1ff178, 4, 0x1ff046, 5, 4, 0x1ff04c, 0x1ff074, [0x246c68]],
    ['rollNumber', 0x1fe390, 3, 0x1fe0be, 4, 3, 0x1fe0c2, 0x1fe0de, [0x246c68]],
    ['scratch', 0x1f97a0, 5, 0x1f9704, 5, 4, 0x1f970a, 0x1f9722, [0x246c68]], // TBB over r1-1
    ['jigsaw', 0x1f54d4, 4, 0x1f5432, 5, 4, 0x1f5438, 0x1f5450, [0x246c68]],
    ['passDecode', 0x1fcdf4, 5, 0x1fcc5e, 6, 5, 0x1fccc4, 0x1fcce8, [0x246c68, 0x246c68]],
  ];
  for (const [game, movVa, imm, tbbVa, tbbLen, idx, legVa, legEnd, bls] of cancelLegs) {
    assert.equal(hex(Tat(movVa, 2)), `0${imm}21`, `${game} cancel passes state ${imm}`);
    assert.equal(tbbVa + 2 * Tat(tbbVa, tbbLen)[idx], legVa, `${game} TBB sends state ${imm} to the cancel leg`);
    assert.deepEqual(blTargetsIn(legVa, legEnd), bls, `${game} cancel leg carries no success/fail BL`);
  }
  // (lockpick has no MiniGame_Lockpick cancel thunk in dynsym at all — its cancel is a non-action, pinned below.)
  // --- behavior: every armed game through the real loop (shipped blocks, MG-lane keys) ---
  const uiSince = (hosts, mark) => hosts.audio.callsOf().slice(mark).filter((c) => c.op === 'ui-play').map((c) => c.name);
  const park = (loop, block) => {
    assert.equal(loop.startBlock(block).status, 'running', `block ${block} runs`);
    for (let i = 0; i < 4000; i += 1) {
      const vs = loop.verdictState();
      if (vs.minigame && vs.minigame.game) {
        assert.equal(vs.minigame.refused, null, `block ${block} parks playable (${vs.minigame.game})`);
        return vs.minigame.game;
      }
      const r = loop.tick();
      const waits = r.waits || [];
      if (waits.includes('text')) loop.advanceText();
      else if (waits.includes('choice')) loop.answerChoice(0);
      assert.ok(r.status !== 'done' && r.status !== 'refused', `block ${block} reaches its park (status ${r.status})`);
    }
    assert.fail(`block ${block} never parked a minigame`);
  };
  const releaseOf = (r) => (r.resolved || []).find((e) => e && e.kind === 'minigame') || null;
  const drainTicks = (loop, max = 150) => {
    for (let i = 0; i < max; i += 1) {
      const hit = releaseOf(loop.minigameInput('tick'));
      if (hit) return hit;
      if (loop.verdictState().minigame === null) return { kind: 'minigame', scp: null, refusal: 'released-unseen' };
    }
    return null;
  };
  const terminalOf = (loop, acted) => releaseOf(acted) || drainTicks(loop);
  const PAD = '0123456789*#';
  // keypad 9400 ("1189", win 25 / lose 26)
  {
    const { hosts, loop } = await loopRig();
    const type = (code) => { for (const ch of code) loop.minigameInput('digit', PAD.indexOf(ch)); };
    const ticks = (n) => { for (let i = 0; i < n; i += 1) loop.minigameInput('tick'); };
    assert.equal(park(loop, 9400), 'keypad');
    ticks(2); // intro mode 3 -> 0
    let mark = hosts.audio.callsOf().length;
    type('1189');
    const w = terminalOf(loop, loop.minigameInput('enter'));
    assert.ok(w && w.scp === 25, 'keypad win fires scp 25');
    assert.deepEqual(uiSince(hosts, mark), ['minigame_keypad_success'], 'the win sounds minigame_keypad_success once');
    assert.equal(park(loop, 9400), 'keypad');
    ticks(2);
    mark = hosts.audio.callsOf().length;
    type('1188');
    const l = terminalOf(loop, loop.minigameInput('enter'));
    assert.ok(l && l.scp === 26, 'keypad wrong code fires scp 26');
    assert.deepEqual(uiSince(hosts, mark), ['minigame_keypad_fail'], 'the loss sounds minigame_keypad_fail once');
    assert.equal(park(loop, 9400), 'keypad');
    ticks(2); // intro mode 3 -> 0 (cancel gated on mode === 0)
    mark = hosts.audio.callsOf().length;
    const c = terminalOf(loop, loop.minigameInput('cancel'));
    assert.ok(c && c.scp === 26, 'keypad cancel fires scp 26 (the lose script still runs)');
    assert.deepEqual(uiSince(hosts, mark), [], 'cancel plays nothing loop-side (close-only: the router owns minigame_keypad_close_btn)');
    assert.equal(park(loop, 9400), 'keypad');
    ticks(2);
    loop.minigameInput('cancel');
    type('1189'); // mode === 4 (cancel outro): digit/enter gated on mode === 0
    mark = hosts.audio.callsOf().length;
    const rj = terminalOf(loop, loop.minigameInput('enter'));
    assert.ok(rj && rj.scp === 26, 'ENTER during cancel outro is ignored; cancel still fires scp 26');
    assert.deepEqual(uiSince(hosts, mark), [], 'cancel outro stays silent');
    assert.equal(park(loop, 9400), 'keypad');
    ticks(2);
    type('1188');
    loop.minigameInput('enter'); // mode 2 (pause); the harvest has not run yet
    mark = hosts.audio.callsOf().length;
    const cp = terminalOf(loop, loop.minigameInput('cancel'));
    assert.ok(cp && cp.scp === 26, 'pause-cancel still fires scp 26');
    assert.deepEqual(uiSince(hosts, mark), ['minigame_keypad_fail'], 'the earned fail is not swallowed by a pause-cancel');
  }
  // rollNumber 8021/8022 (key 3195, win 23 / lose 24)
  {
    const { hosts, loop } = await loopRig();
    assert.equal(park(loop, 8021), 'rollNumber');
    let mark = hosts.audio.callsOf().length;
    let w = null;
    for (let i = 0; i < 4; i += 1) { const r = loop.minigameInput('roll', i, [3, 1, 9, 5][i]); w = releaseOf(r) || w; }
    assert.ok(w && w.scp === 23, 'roll win fires scp 23');
    assert.deepEqual(uiSince(hosts, mark), ['minigame_rolllock_rolling', 'minigame_rolllock_rolling', 'minigame_rolllock_rolling', 'minigame_rolllock_rolling', 'minigame_rolllock_success'], 'each non-zero wheel roll sounds minigame_rolllock_rolling (boot-tick onSfx lane) before the win sounds minigame_rolllock_success once');
    assert.equal(park(loop, 8022), 'rollNumber');
    mark = hosts.audio.callsOf().length;
    const c = terminalOf(loop, loop.minigameInput('cancel'));
    assert.ok(c && c.scp === 24, 'roll cancel fires scp 24');
    assert.deepEqual(uiSince(hosts, mark), [], 'roll cancel plays nothing loop-side (close-only)');
  }
  // scratch 178301 (win 302 / lose 303)
  {
    const { hosts, loop } = await loopRig();
    assert.equal(park(loop, 178301), 'scratch');
    let mark = hosts.audio.callsOf().length;
    let w = null; // [p6-C24] rub both FG tiles full (coordinate API; avg >= 80 wins)
    for (const x0 of [0, 448]) {
      for (let y = -10; y <= 310 && !w; y += 35) {
        loop.minigameInput('scratchPress', x0 - 20, y);
        w = terminalOf(loop, loop.minigameInput('scratchMove', x0 + 120, y));
      }
    }
    assert.ok(w && w.scp === 302, 'scratch 80% fires scp 302');
    assert.deepEqual(uiSince(hosts, mark), ['minigame_scratch_success'], 'the win sounds minigame_scratch_success once');
    assert.equal(park(loop, 178301), 'scratch');
    mark = hosts.audio.callsOf().length;
    const c = terminalOf(loop, loop.minigameInput('cancel'));
    assert.ok(c && c.scp === 303, 'scratch cancel fires scp 303');
    assert.deepEqual(uiSince(hosts, mark), [], 'scratch cancel plays nothing loop-side (close-only)');
  }
  // passDecode 357037 ("962", maxTries 6, win 35 / lose 36)
  {
    const { hosts, loop } = await loopRig();
    assert.equal(park(loop, 357037), 'passDecode');
    for (let i = 0; i < 11; i += 1) loop.minigameInput('tick'); // intro -> mode 0
    let mark = hosts.audio.callsOf().length;
    for (const ch of '962') loop.minigameInput('keyPress', PAD.indexOf(ch));
    const w = terminalOf(loop, loop.minigameInput('enter'));
    assert.ok(w && w.scp === 35, 'passDecode win fires scp 35');
    assert.deepEqual(uiSince(hosts, mark), ['minigame_passdecoder_success'], 'the win sounds minigame_passdecoder_success once');
    assert.equal(park(loop, 357037), 'passDecode');
    for (let i = 0; i < 11; i += 1) loop.minigameInput('tick'); // intro -> mode 0
    mark = hosts.audio.callsOf().length;
    const c = terminalOf(loop, loop.minigameInput('cancel'));
    assert.ok(c && c.scp === 36, 'passDecode cancel fires scp 36');
    assert.deepEqual(uiSince(hosts, mark), [], 'passDecode cancel plays nothing loop-side (close-only)');
  }
  // dialLock 222075 (key 6/33/35, win 76 / lose 77)
  {
    const { hosts, loop } = await loopRig();
    const mgR5 = () => loop.minigameInput(function () { return this.preview(); }).out;
    assert.equal(park(loop, 222075), 'dialLock');
    for (let i = 0; i < 12; i += 1) loop.minigameInput('tick'); // intro -> mode 0
    let mark = hosts.audio.callsOf().length;
    const dialTo = (target) => {
      loop.minigameInput('press');
      const r0 = mgR5(); // probe the shed sign once per wheel, then step closed-loop to the target
      loop.minigameInput('rotate', -7.3);
      const step = ((mgR5() - r0 + 50) % 50) === 1 ? -7.3 : 7.3;
      for (let g = 0; g < 60 && mgR5() !== target; g += 1) loop.minigameInput('rotate', step);
      assert.equal(mgR5(), target, `dial wheel reaches r5 ${target}`);
      return loop.minigameInput('enter').out;
    };
    // AUA4 MF1: wheels-remain commits play dial_match (tail b.w @T 0x1fb0fa); the final-wheel commit
    // plays nothing itself — the win harvest below is the only terminal sound. Every shed rotate
    // in dialTo also plays dial_roll in-model via the boot-tick onSfx lane (6/27/2 sheds for the
    // 6/33/35 targets from the parked dial), before each commit's match leg.
    const dialRolls = (n) => Array(n).fill('minigame_diallock_dial_roll');
    for (let wi = 0; wi < 3; wi += 1) {
      const wmark = hosts.audio.callsOf().length;
      const e = dialTo([6, 33, 35][wi]);
      assert.equal(e.committed, true, 'the wheel commits');
      if (wi < 2) {
        assert.equal(e.matched, null, `wheel ${wi} of 3 commits with wheels left (matched:null)`);
        assert.deepEqual(uiSince(hosts, wmark), [...dialRolls([6, 27][wi]), 'minigame_diallock_dial_match'], `wheel ${wi} of 3: dialTo sheds play dial_roll, then the commit plays dial_match once`);
      } else {
        assert.equal(e.matched, true, 'the final-wheel commit judges the code');
        assert.deepEqual(uiSince(hosts, wmark), dialRolls(2), 'the final-wheel commit plays nothing itself (only dialTo sheds)');
      }
    }
    const w = drainTicks(loop);
    assert.ok(w && w.scp === 76, 'dial win fires scp 76');
    assert.deepEqual(uiSince(hosts, mark), [...dialRolls(6), 'minigame_diallock_dial_match', ...dialRolls(27), 'minigame_diallock_dial_match', ...dialRolls(2), 'minigame_diallock_success'], 'dial sheds, two commit matches, then the win harvest, in order');
    assert.equal(park(loop, 222075), 'dialLock');
    for (let i = 0; i < 12; i += 1) loop.minigameInput('tick');
    mark = hosts.audio.callsOf().length;
    for (let wi = 0; wi < 3; wi += 1) {
      const e = dialTo(wi < 2 ? [6, 33][wi] : 34); // wrong last wheel: 6/33/34 != 6/33/35
      assert.equal(e.committed, true, 'the wheel commits');
      if (wi === 2) assert.equal(e.matched, false, 'the final-wheel commit misjudges the code');
    }
    const l = drainTicks(loop);
    assert.ok(l && l.scp === 77, 'dial loss fires scp 77');
    assert.deepEqual(uiSince(hosts, mark), [...dialRolls(6), 'minigame_diallock_dial_match', ...dialRolls(27), 'minigame_diallock_dial_match', ...dialRolls(1), 'minigame_diallock_fail'], 'dial sheds (6/27/1 for targets 6/33/34), two commit matches, then the fail harvest, in order');
    assert.equal(park(loop, 222075), 'dialLock');
    for (let i = 0; i < 12; i += 1) loop.minigameInput('tick'); // intro -> mode 0
    mark = hosts.audio.callsOf().length;
    const c = terminalOf(loop, loop.minigameInput('cancel'));
    assert.ok(c && c.scp === 77, 'dial cancel fires scp 77');
    assert.deepEqual(uiSince(hosts, mark), [], 'dial cancel plays nothing loop-side (close-only)');
    assert.equal(park(loop, 222075), 'dialLock');
    for (let i = 0; i < 12; i += 1) loop.minigameInput('tick');
    loop.minigameInput('cancel');
    assert.equal(loop.minigameInput('press').out.armed, false, 'press during the cancel outro refuses (mode 4)');
    assert.equal(loop.minigameInput('enter').out.committed, false, 'commit during the cancel outro refuses (mode 4)');
    mark = hosts.audio.callsOf().length;
    const c2 = drainTicks(loop);
    assert.ok(c2 && c2.scp === 77, 'the outro still fires scp 77');
    assert.deepEqual(uiSince(hosts, mark), [], 'refused outro hands keep the cancel silent');
  }
  // lockpick 36025: no cancel button exists — cancel is a non-action (no sound, game stays live)
  {
    const { hosts, loop } = await loopRig();
    assert.equal(park(loop, 36025), 'lockpick');
    const mark = hosts.audio.callsOf().length;
    const r = loop.minigameInput('cancel');
    assert.equal(r.status, 'input', 'cancel routes');
    assert.equal(releaseOf(r), null, 'lockpick cancel resolves nothing');
    const vs = loop.verdictState();
    assert.ok(vs.minigame && vs.minigame.done === false, 'the game stays live');
    assert.deepEqual(uiSince(hosts, mark), [], 'lockpick cancel plays nothing at all');
  }
  // jigsaw never arms (op226 ships 0 commands): byte pins + SET_03 row pins above are the whole proof.
});

test('AUA theater sounds (MF4): every theater-play sound event maps to the EvtPlaySound/EvtChangeVol call the shipped cmd.m2t Lua makes', () => {
  // the derivation source itself: the seven Lua bodies in the shipped theater command script.
  const lua = fs.readFileSync(path.join(A6, 'blobs/cmd.png/container.bin'), 'utf8').split('\r\n');
  const line = (n) => lua[n - 1].trim();
  assert.equal(line(182), 'SoundEngineControllerInstance:EvtPlaySound(0, 0, a, d, b, c, 0)');
  assert.equal(line(188), 'SoundEngineControllerInstance:EvtChangeVol(0, 0, b, a)');
  assert.equal(line(199), 'SoundEngineControllerInstance:EvtPlaySound(1, b, a, f, set_c, e, d)');
  assert.equal(line(205), 'SoundEngineControllerInstance:EvtChangeVol(1, a, c, b)');
  assert.equal(line(211), 'SoundEngineControllerInstance:EvtPlaySound(2, 0, a, b, 1, 0, 0)');
  assert.equal(line(217), 'SoundEngineControllerInstance:EvtChangeVol(2, 0, b, a)');
  assert.equal(line(223), 'SoundEngineControllerInstance:EvtPlaySound(2, 1, a, b, 1, 0, 0)');
  // EvtPlaySound(bus, slot, id, target, loop, frames, period) per its own body (r1/r2/r3/[sp+0]/[sp+4]/[sp+8]/[sp+12]).
  assert.deepEqual(rop6TheaterSoundAction('bgm', ['471', '-1', '30', '80']),
    { k: 'EvtPlaySound', bus: 0, slot: 0, id: 471, target: 80, loop: -1, frames: 30, period: 0 });
  assert.deepEqual(rop6TheaterSoundAction('sfx', ['450', '2', '-1', '5', '10', '90']),
    { k: 'EvtPlaySound', bus: 1, slot: 2, id: 450, target: 90, loop: -1, frames: 10, period: 5 });
  assert.deepEqual(rop6TheaterSoundAction('sfx', ['450', '2', '0', '0', '0', '90']).loop, 1, 'set_c = 1 unless tonumber(c) == -1');
  assert.deepEqual(rop6TheaterSoundAction('sfx', ['450', '2', '', '0', '0', '90']).loop, 1, "tonumber('') is nil, not -1");
  assert.deepEqual(rop6TheaterSoundAction('voice', ['1361', '100']),
    { k: 'EvtPlaySound', bus: 2, slot: 0, id: 1361, target: 100, loop: 1, frames: 0, period: 0 });
  assert.deepEqual(rop6TheaterSoundAction('reaction', ['1361', '100']),
    { k: 'EvtPlaySound', bus: 2, slot: 1, id: 1361, target: 100, loop: 1, frames: 0, period: 0 });
  assert.deepEqual(rop6TheaterSoundAction('bgmVol', ['12', '70']), { k: 'EvtChangeVol', bus: 0, slot: 0, target: 70, frames: 12 });
  assert.deepEqual(rop6TheaterSoundAction('sfxVol', ['1', '8', '60']), { k: 'EvtChangeVol', bus: 1, slot: 1, target: 60, frames: 8 });
  assert.deepEqual(rop6TheaterSoundAction('voiceVol', ['6', '90']), { k: 'EvtChangeVol', bus: 2, slot: 0, target: 90, frames: 6 });
  assert.equal(rop6TheaterSoundAction('talk', ['1', '2', 'hi']), null, 'a non-sound event sounds nothing');
  assert.deepEqual(rop6TheaterSoundAction('bgm', []),
    { k: 'EvtPlaySound', bus: 0, slot: 0, id: 0, target: 0, loop: 0, frames: 0, period: 0 }, 'missing params read 0 (lua nil -> 0)');
});

test('AUA QTE touch SE (O-2): every QTE op maps to its Play_* touch-SE operand; the corpus census pins each offset', () => {
  // the mechanism bytes: the <0 gate, the FX2 stop/set/play legs, the base-ctor 4th-arg store.
  assert.equal(hex(Tat(0x1f7fb8, 2)), '4369', 'ldr r3,[r0,#0x14] @T 0x1f7fb8');
  assert.equal(hex(Tat(0x1f7fbe, 4)), '002b17db', 'cmp r3,#0 / blt @T 0x1f7fbe-0x1f7fc0 (silent iff [this+0x14] < 0)');
  assert.equal(hex(Tat(0x1f8844, 4)), 'c4f814e0', 'str.w lr,[r4,#0x14] @T 0x1f8844 (the base ctor 4th arg)');
  const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs/script000.png/container.bin')));
  const FILE = decodeRoP6File(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const got = { 135: [], 136: [], 137: [], 138: [], 140: [], 141: [] };
  for (const c of FILE.chunks) for (const b of c.blocks) for (const cmd of b.commands) {
    if (Object.prototype.hasOwnProperty.call(got, cmd.op)) got[cmd.op].push(rop6QteTouchSeId(cmd.op, cmd.args));
  }
  const sort = (a) => a.sort((x, y) => x - y);
  assert.deepEqual(sort(got[135]), [0, 55, 75, 75, 104, 104, 104, 107, 108, 109, 115, 171, 173, 175], 'op135 rush: u32@16');
  assert.deepEqual(sort(got[136]), [104, 104, 104, 104, 104, 106, 108, 218, 230, 499, 499, 499, 499, 499, 499, 6403], 'op136 release: u32@16');
  assert.deepEqual(sort(got[137]), [-1, 0, 104, 147, 170, 236, 293, 293, 293, 293, 294, 294, 295, 295, 295, 295, 302, 319, 321, 321, 325, 331, 499], 'op137 timing: i32@24');
  assert.deepEqual(sort(got[138]), [55, 293, 293, 293, 293, 293, 293, 293, 293, 293, 294, 294, 295, 300, 321, 331, 341, 343], 'op138 slide: i32@20');
  assert.deepEqual(sort(got[140]), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 104, 104, 230, 230, 288, 288, 288, 288, 312, 325, 327, 327, 328, 329], 'op140 tabRush node: u32@16');
  assert.deepEqual(sort(got[141]), [74, 251, 321, 499], 'op141 tab: u32@20');
  assert.equal(rop6QteTouchSeId(139, new Uint8Array(12)), -1, 'op139 tabRush head: silent by construction');
  assert.equal(rop6QteTouchSeId(64, new Uint8Array(12)), null, 'a non-QTE op maps to nothing');
});

test('AUA talent voice (O-3): no writer of a real id to [Talent+0x24] exists — the only store is the StopVoice -1', () => {
  // Talent::PlayVoice @T 0x1abb30 plays [Talent+0x24] on VOICE0 iff != -1; Talent::StopVoice @T 0x1abb80 stops
  // VOICE0 and clears it. The Talent singleton slot is derived from PlayVoice's own literal, then EVERY +0x24
  // word store in the executable is resolved against it: the clearer must be the only hit.
  assert.equal(hex(Tat(0x1abb3c, 2)), '5a6a', 'ldr r2,[r3,#0x24] @T 0x1abb3c (PlayVoice reads the talent voice)');
  assert.equal(hex(Tat(0x1abb54, 4)), 'e2f7e0fb', 'bl ChPlaySound @T 0x1abb54 (2, id, 0, loop 1)');
  assert.equal(hex(Tat(0x1abb9e, 2)), '5a62', 'str r2,[r3,#0x24] @T 0x1abb9e (StopVoice clears it)');
  const dv = new DataView(TBIN.buffer, TBIN.byteOffset, TBIN.byteLength);
  const phoff = dv.getUint32(0x1c, true);
  const segs = [];
  for (let i = 0; i < dv.getUint16(0x2c, true); i++) {
    const o = phoff + i * dv.getUint16(0x2a, true);
    if (dv.getUint32(o, true) !== 1) continue;
    segs.push([dv.getUint32(o + 8, true), dv.getUint32(o + 16, true), dv.getUint32(o + 4, true), dv.getUint32(o + 24, true)]);
  }
  const at = (va, n) => { for (const s of segs) if (va >= s[0] && va + n <= s[0] + s[1]) return s[2] + (va - s[0]); return -1; };
  const u32 = (va) => { const f = at(va, 4); return f < 0 ? null : (((TBIN[f] | (TBIN[f + 1] << 8) | (TBIN[f + 2] << 16) | (TBIN[f + 3] << 24)) >>> 0)); };
  const slot = (((u32(0x1abb5c) + 0x1abb38) >>> 0)); // PlayVoice's literal + its `add r3,pc` (@T 0x1abb34 uses pc+4)
  assert.equal(slot, 0x9ef7cc, 'the Talent singleton slot');
  const fedBySlot = (S, f, k) => {
    for (let b = 2; b <= 60; b += 2) {
      const L = S - b, g = f + k - b;
      if (g < f) break;
      const lh = TBIN[g] | (TBIN[g + 1] << 8);
      const lits = [];
      if ((lh & 0xf800) === 0x4800) lits.push([(((L + 4) & ~3) + (lh & 0xff) * 4) >>> 0, [L + 2, L + 4, L + 6, L + 8, L + 10]]);
      if (TBIN[g] === 0xdf && TBIN[g + 1] === 0xf8) lits.push([(((L + 4) & ~3) + ((TBIN[g + 2] << 8) | TBIN[g + 3])) >>> 0, [L + 4, L + 6, L + 8, L + 10]]);
      for (const [litVA, adds] of lits) {
        const add = u32(litVA);
        if (add === null) continue;
        for (const A of adds) if ((((add + A + 4) >>> 0) === slot)) return true;
      }
    }
    return false;
  };
  const hits = [];
  for (const s of segs) {
    if (!(s[3] & 1)) continue;
    for (let k = 0; k + 4 < s[1]; k += 2) {
      const h = TBIN[s[2] + k] | (TBIN[s[2] + k + 1] << 8);
      if ((h & 0xffc0) === 0x6240 && fedBySlot(s[0] + k, s[2], k)) hits.push((s[0] + k).toString(16));
    }
  }
  assert.deepEqual(hits, ['1abb9e'], 'the ONLY Talent-singleton-fed +0x24 store in the executable is the clearer');
});

// ---------------------------------------------------------------------------------------------------------------------
// the real boot loop: dialogue voice, skip, ProcSound per loop tick
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(A6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
const S = { width: 1280, height: 768 };
async function loopRig() {
  const rec = recorder();
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: S });
  const hosts = await createRoP6TitleHosts({ fetchBytes, fetchJson, tables: b.tables, manifest: b.manifest, surface: S, createAudioElement: ({ key }) => rec.factory({ key }) });
  hosts.audio.initFirstVolValue(ROP6_VOLUME_DEFAULTS);
  let audioTicks = 0;
  const audio = { ...hosts.audio, tick: () => { audioTicks += 1; return hosts.audio.tick(); } };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: S, audio });
  return { rec, hosts, loop, ticks: () => audioTicks };
}
const voices = (hosts) => hosts.audio.callsOf().filter((c) => c.op === 'play' && c.bus === 2);
const pump = (loop, pred, max = 4000) => {
  for (let i = 0; i < max; i += 1) {
    const r = loop.tick();
    if (pred()) return true;
    if (r.status === 'done' || r.status === 'refused' || r.status === 'seam') return pred();
    if ((r.waits || []).includes('text')) loop.advanceText();
  }
  return pred();
};

test('AUA voice: a voiced line starts its dialogue voice on VOICE slot 0 (PrintTextStart -> ChPlaySound @T 0x1b4f48), ducks the BGM, SetSkip(1) cuts it', () => withStrictPolicyAsync(async () => {
  assert.equal(hex(Tat(0x1b4f48, 4)), 'd9f7e6f9', 'bl ChPlaySound @T 0x1b4f48 (bus 2, slot 0, loop 1)');
  assert.equal(hex(Tat(0x1b02a8, 4)), 'ddf73cff', 'SetSkip(1): bl ChStopSound(2,0) @T 0x1b02a8');
  const { rec, hosts, loop, ticks } = await loopRig();
  loop.startBlock(2009);
  assert.ok(pump(loop, () => voices(hosts).length >= 1), 'a dialogue voice was requested');
  const v = voices(hosts)[0];
  assert.deepEqual([v.bus, v.slot, v.loop], [2, 0, false]);
  const log = hosts.audio.callsOf();
  const iv = log.findIndex((c) => c.op === 'play' && c.bus === 2);
  assert.equal(log[iv - 1].op, 'duck', 'SetBgmVolDown ran right before the voice started (@T 0x18e416)');
  assert.deepEqual([log[iv - 1].from, log[iv - 1].to], [50, 35], 'the latch takes the seeded BGM stored vol (InitFirstVolValue 50) -> trunc(50*70/100)');
  const el = rec.byKey.get('2:0');
  assert.ok(el.playing && /\/audio\/.+\.mp3$/.test(el.src), `the VOICE element plays ${el.src}`);
  assert.equal(el.volume, 1, 'voice at mix(100, 100)');
  assert.equal(hosts.audio.isPlayingVoice(), true);
  assert.ok(ticks() > 0, 'the loop ran ProcSound');
  loop.setSkip(1);
  assert.equal(el.playing, false, 'skip cut the voice');
  assert.equal(hosts.audio.isPlayingVoice(), false);
  const n0 = voices(hosts).length;
  for (let i = 0; i < 300; i += 1) { const r = loop.tick(); if (r.status === 'done' || r.status === 'refused' || r.status === 'seam') break; if ((r.waits || []).includes('text')) loop.advanceText(); loop.setSkip(1); }
  assert.equal(voices(hosts).length, n0, 'no voice while skip is held ([IngameEvent+5] gate @T 0x1b4f2a-0x1b4f2e)');
}));

test('AUA voice-stop (MF1): advancing a voiced line runs PrintTalk::StopVoice — ChStopSound(2,0) and the duck release', () => withStrictPolicyAsync(async () => {
  // ProcPrint reads the [+0x11] advance flag and calls StopVoice @T 0x1b1c00; StopVoice stops VOICE0 when
  // [PrintTalk+0x24] (stored @T 0x1b4f34) != -1 and always clears it; the VOICE tail @T 0x18e1c4 releases the duck.
  assert.equal(hex(Tat(0x1b1d74, 4)), '467c3eb9', 'ldrb r6,[r0,#0x11] / cbnz r6 @T 0x1b1d74-0x1b1d76');
  assert.equal(hex(Tat(0x1b1d88, 4)), 'fff73aff', 'bl StopVoice @T 0x1b1d88');
  assert.equal(hex(Tat(0x1b1c04, 6)), '436a013307d0', 'ldr [r0,#0x24] / adds #1 / beq @T 0x1b1c04-0x1b1c08 (skip iff -1)');
  assert.equal(hex(Tat(0x1b1c16, 4)), 'dcf785fa', 'bl ChStopSound(2,0) @T 0x1b1c16');
  assert.equal(hex(Tat(0x1b4f34, 4)), 'c5f82480', 'str.w r8,[r5,#0x24] @T 0x1b4f34 (the line-voice store)');
  assert.equal(hex(Tat(0x18e1c4, 4)), 'fff726bf', 'VOICE tail b.w SetBgmOriginVol @T 0x18e1c4');
  const { rec, hosts, loop } = await loopRig();
  loop.startBlock(2009);
  assert.ok(pump(loop, () => voices(hosts).length >= 1), 'a dialogue voice was requested');
  const vel = rec.byKey.get('2:0');
  assert.equal(vel.playing, true, 'the voice element plays');
  // s255 on FX1 ends first: its ChFreeWithObject leg tails the release, which the playing voice still holds
  // ([this+0xfe] gate @T 0x18e01e-0x18e022), so the latch survives for the advance to release.
  hosts.audio.channelEnded(1, 1);
  assert.match(hosts.audio.callsOf().at(-1).why, /IsPlayingVoice/, 'FX1 end: unduck-skipped while the voice plays');
  const n0 = hosts.audio.callsOf().length;
  loop.advanceText();
  const added = hosts.audio.callsOf().slice(n0);
  assert.equal(added[0].op, 'stop', 'the advance opens with the StopVoice leg');
  assert.deepEqual([added[0].bus, added[0].slot], [2, 0], 'ChStopSound(2,0) @T 0x1b1c16');
  assert.equal(added[1].op, 'unduck', 'the VOICE tail @T 0x18e1c4 releases the duck');
  assert.deepEqual([added[1].from, added[1].to], [35, 50], 'stored BGM 35 -> latched 50');
  assert.equal(vel.playing, false, 'the voice element stopped');
  assert.equal(hosts.audio.isPlayingVoice(), false);
  const n1 = hosts.audio.callsOf().length;
  loop.advanceText();
  assert.ok(!hosts.audio.callsOf().slice(n1).some((c) => c.op === 'stop' && c.bus === 2), 'no second voice stop: [PrintTalk+0x24] was cleared (@T 0x1b1c1a-0x1b1c1e)');
}));

test('AUA vibration: PlayVib swallows a start while the vib option byte is 0 and always runs a stop (THEATER @0x18d970); the host gets ms clamped 0..5000', async () => {
  assert.equal(hex(Tat(0x18d972, 4)), '42f6de15', 'movw r5,#0x29de @T 0x18d972: the THEATER vib byte (GS option[0])');
  const { hosts } = await loopRig();
  const pulses = [];
  hosts.audio.setVibHost((ms) => { pulses.push(ms); return null; });
  hosts.audio.onVib({ k: 'vib', on: true, a: 500 }, { enabled: true });
  hosts.audio.onVib({ k: 'vib', on: true, a: 500 }, { enabled: false }); // cbnz r4 / cbz r1 @T 0x18d984-0x18d986: swallowed
  hosts.audio.onVib({ k: 'vib', on: false, a: 0 }, { enabled: false }); // the stop leg runs (vtbl+0x2c @T 0x18d98c-0x18d992)
  hosts.audio.onVib({ k: 'vib', on: true, a: 9000 }, { enabled: true });
  hosts.audio.onVib({ k: 'vib', on: true, a: 0 }, { enabled: true });
  assert.deepEqual(pulses, [500, 0, 5000, 500], 'start 500, (swallowed), stop 0, clamp 5000, default 500');
});

test('AUA facade: every audio verb the host (app.js) and the play loop (boot.js) call exists on the title-hosts facade', async () => {
  const { hosts } = await loopRig();
  const app = fs.readFileSync(path.join(ROOT, 'src/packs/rop6/index.js'), 'utf8');
  const hostDir = path.join(ROOT, 'src/packs/rop6/host');
  const hostSources = fs.readdirSync(hostDir)
    .filter((name) => name.endsWith('.js'))
    .map((name) => fs.readFileSync(path.join(hostDir, name), 'utf8'))
    .join('\n');
  const boot = fs.readFileSync(path.join(ROOT, 'src/packs/rop6/host/boot.js'), 'utf8');
  const verbs = new Set();
  for (const m of app.matchAll(/\b(?:titleHosts|play)\.audio\.([A-Za-z]\w*)/g)) verbs.add(m[1]);
  for (const m of hostSources.matchAll(/\b(?:titleHosts|play)\.audio\.([A-Za-z]\w*)/g)) verbs.add(m[1]);
  for (const m of boot.matchAll(/\baudio\?\.([A-Za-z]\w*)\?\.\(/g)) verbs.add(m[1]);
  for (const m of boot.matchAll(/\baudio\.(on[A-Z]\w*)\(/g)) verbs.add(m[1]);
  assert.ok(verbs.has('chPlaySound') && verbs.has('initFirstVolValue') && verbs.has('tick'), `scan found the AUA verbs (${[...verbs].join(',')})`);
  const missing = [...verbs].filter((v) => typeof hosts.audio[v] !== 'function');
  assert.deepEqual(missing, [], 'no host call can hit an undefined facade verb');
});

test('AUA loop: ProcSound runs exactly once per loop tick, i.e. once per stepped guest tick', async () => {
  const { loop, ticks } = await loopRig();
  loop.startBlock(2009);
  const before = ticks();
  for (let i = 0; i < 25; i += 1) loop.tick();
  assert.equal(ticks() - before, 25);
});

// ---------------------------------------------------------------------------------------------------------------------
// the phone audio host (src/game/rop6/audiohost.js) over a recording document/window
function fakeEnv({ volumeReadOnly = false } = {}) {
  const byId = new Map();
  const docL = new Map();
  const winL = new Map();
  const on = (m, t, f) => { if (!m.has(t)) m.set(t, []); m.get(t).push(f); };
  const env = { activated: false, policy: 'activation', plays: [], vibes: [], contexts: [] };
  class FakeMedia {
    constructor(tag) { this.tag = tag; this.attrs = new Map(); this.kids = []; this.l = new Map(); this.paused = true; this.ended = false; this.muted = false; this.vol = 1; this._id = ''; this.loads = 0; }
    set id(v) { this._id = v; byId.set(v, this); }
    get id() { return this._id; }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    removeAttribute(k) { this.attrs.delete(k); }
    set src(v) { this.attrs.set('src', String(v)); this.paused = true; this.ended = false; }
    get src() { return this.getAttribute('src') || ''; }
    get volume() { return this.vol; }
    set volume(v) { if (!volumeReadOnly) this.vol = v; }
    addEventListener(t, f) { on(this.l, t, f); }
    fire(t) { for (const f of this.l.get(t) || []) f({ type: t }); }
    appendChild(c) { this.kids.push(c); }
    load() { this.loads += 1; }
    play() {
      env.plays.push({ id: this._id, src: this.src, muted: this.muted });
      if (env.policy === 'abort') return Promise.reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
      if (env.policy === 'activation' && !env.activated) return Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' }));
      this.paused = false;
      return Promise.resolve();
    }
    pause() { if (!this.paused) { this.paused = true; this.fire('pause'); } }
  }
  class FakeCtx {
    constructor() { this.state = 'suspended'; this.gains = []; this.sources = []; this.destination = { dest: true }; env.contexts.push(this); }
    createMediaElementSource(el) { const n = { el, to: null, connect(x) { this.to = x; } }; this.sources.push(n); return n; }
    createGain() { const g = { gain: { value: 1 }, to: null, connect(x) { this.to = x; } }; this.gains.push(g); return g; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
  }
  const body = new FakeMedia('body');
  const doc = {
    body,
    visibilityState: 'visible',
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => new FakeMedia(tag),
    addEventListener: (t, f) => on(docL, t, f),
  };
  const win = {
    HTMLMediaElement: FakeMedia,
    Audio: function Audio() { return new FakeMedia('audio'); },
    AudioContext: FakeCtx,
    navigator: { vibrate: (ms) => { env.vibes.push(ms); return true; } },
    addEventListener: (t, f) => on(winL, t, f),
  };
  env.doc = doc;
  env.win = win;
  env.gesture = async (type = 'pointerup') => { env.activated = true; for (const f of docL.get(type) || []) f({ type, isTrusted: true }); await flush(); };
  env.untrusted = async (type = 'pointerup') => { for (const f of docL.get(type) || []) f({ type, isTrusted: false }); await flush(); };
  env.visibility = async (state) => { doc.visibilityState = state; for (const f of docL.get('visibilitychange') || []) f({}); await flush(); };
  env.win.fire = async (t) => { for (const f of winL.get(t) || []) f({ type: t }); await flush(); };
  return env;
}
const flush = async () => { for (let i = 0; i < 4; i += 1) await Promise.resolve(); };

test('AUA host retry: a play the autoplay policy blocks is remembered and re-issued by the first trusted gesture (not by an untrusted one)', async () => {
  const env = fakeEnv();
  const host = createRoP6AudioHost({ doc: env.doc, win: env.win });
  host.install();
  const bgm = host.make('rop6-snd-bgm');
  bgm.src = 'assets6/audio/s471.mp3';
  bgm.play(); // TitleMenu::__Init's ChPlaySound before any gesture
  await flush();
  assert.equal(bgm.paused, true, 'NotAllowedError: the title music is blocked before the first gesture');
  assert.equal(host.live.get(bgm).blocked, true);
  await env.untrusted();
  assert.equal(bgm.paused, true, 'a synthetic (untrusted) event retries nothing');
  await env.gesture();
  assert.equal(bgm.paused, false, 'the first trusted gesture re-issued the blocked play');
  assert.equal(host.live.get(bgm).blocked, false);
  assert.equal(env.plays.filter((p) => p.src.endsWith('s471.mp3')).length, 2, 'exactly one retry');
  // unlock: every channel element exists and was started once inside the gesture (muted silent WAV), then reset
  for (const id of ROP6_AUDIO_CHANNEL_IDS) assert.ok(env.doc.getElementById(id), `${id} created at unlock`);
  assert.ok(env.plays.filter((p) => p.src === ROP6_SILENT_WAV && p.muted).length >= 5, 'idle channels unlocked with a muted silent play');
  assert.equal(env.doc.getElementById('rop6-snd-1:1').getAttribute('src'), null, 'the unlock source is removed again');
  // an AbortError (a new src replaced the clip) is not a block
  env.policy = 'abort';
  const fx = env.doc.getElementById('rop6-snd-1:1');
  fx.src = 'assets6/audio/s146.mp3';
  fx.play();
  await flush();
  assert.equal(host.live.get(fx).blocked, false);
});

test('AUA host lifecycle: hidden/pagehide pause exactly the wanted playing channels, visible/pageshow resume them; an interrupted channel recovers', async () => {
  const env = fakeEnv();
  env.activated = true;
  const host = createRoP6AudioHost({ doc: env.doc, win: env.win });
  host.install();
  const ended = [];
  host.hooks.onEnded = (bus, slot) => ended.push(`${bus}:${slot}`);
  const bgm = host.make('rop6-snd-bgm');
  bgm.src = 'assets6/audio/s489.mp3';
  bgm.play();
  const amb = host.make('rop6-snd-1:0');
  amb.src = 'assets6/audio/s27.mp3';
  amb.play();
  const se = host.make('rop6-snd-1:1');
  se.src = 'assets6/audio/s146.mp3';
  se.play();
  await flush();
  se.pause(); // the game stopped this one (ChStopSound)
  await env.visibility('hidden');
  assert.deepEqual([bgm.paused, amb.paused], [true, true], 'hidden: the playing channels are paused');
  assert.deepEqual(env.vibes, [0], 'NotifySuspend also stops the vibrator');
  await env.visibility('visible');
  assert.deepEqual([bgm.paused, amb.paused, se.paused], [false, false, true], 'visible: the wanted ones resume; the stopped one stays stopped');
  await env.win.fire('pagehide');
  assert.equal(bgm.paused, true);
  await env.win.fire('pageshow');
  assert.equal(bgm.paused, false);
  // OS interruption: the native pause (bypassing the controller's pause) -> recovered by the next gesture
  env.win.HTMLMediaElement.prototype.pause.call(bgm);
  assert.equal(host.live.get(bgm).blocked, true, 'a pause nobody in the game asked for marks the channel interrupted');
  await env.gesture();
  assert.equal(bgm.paused, false, 'recovered on the next gesture');
  // media end -> the controller's ChFreeWithObject
  const v = host.make('rop6-snd-2:0');
  v.fire('ended');
  v.fire('error');
  assert.deepEqual(ended, ['2:0', '2:0']);
  assert.deepEqual(rop6AudioChannelOf('rop6-snd-bgm'), [0, 0]);
  assert.deepEqual(rop6AudioChannelOf('rop6-snd-1:2'), [1, 2]);
  assert.equal(rop6AudioChannelOf('rop6-bgm'), null);
});

test('AUA host iOS route [S]: where element.volume is read-only every channel goes MediaElementSource -> GainNode -> destination and the volume drives the gain', async () => {
  const env = fakeEnv({ volumeReadOnly: true });
  const host = createRoP6AudioHost({ doc: env.doc, win: env.win });
  assert.equal(host.volumeSettable, false, 'the feature test sees a read-only volume');
  const pre = host.make('rop6-snd-bgm'); // the app makes its title element before any gesture (TitleMenu::__Init's ChPlaySound)
  pre.volume = 0.25; // what the controller writes that early (mix(50, 50) / 100)
  assert.equal(host.context, null, 'MF3: make() creates no AudioContext');
  assert.equal(env.contexts.length, 0, 'MF3: no host AudioContext before the first gesture');
  host.install();
  await env.gesture();
  const ctx = env.contexts[0];
  assert.ok(ctx && env.contexts.length === 1, 'one host AudioContext, made inside the gesture');
  assert.equal(ctx.state, 'running');
  assert.equal(ctx.gains.length, ROP6_AUDIO_CHANNEL_IDS.length, 'one GainNode per channel element');
  assert.ok(ctx.sources.every((s) => s.to && ctx.gains.includes(s.to)) && ctx.gains.every((g) => g.to === ctx.destination));
  const bgm = env.doc.getElementById('rop6-snd-bgm');
  const g = ctx.gains[ctx.sources.findIndex((s) => s.el === bgm)];
  assert.equal(g.gain.value, 0.25, 'the pre-gesture volume rode s.vol onto the gain at attach');
  bgm.volume = 0.6;
  assert.equal(g.gain.value, 0.6, 'a post-gesture write drives the gain directly');
  assert.equal(bgm.vol, 1, 'the element itself stays at 1 (the platform rule)');
  await env.visibility('hidden');
  assert.equal(ctx.state, 'suspended');
  await env.visibility('visible');
  assert.equal(ctx.state, 'running');
  assert.ok(near(rop6ElementVolume(35), 0.35));
});
});

// --- tests/rop6-audio-net.test.js ---
await __suiteDescribe("rop6-audio-net", async () => {
/** RoP6 (회색도시 2) audio + net proofs, and the round-2 completion gate.
 *  Everything is driven by shipped bytes: the guest ELFs (the original
 *  libmyst2.original.4a6c17d3.arm32, file offset == vaddr, PT_LOAD @0, via
 *  at(); the theater libmyst2.theater.5579f076.arm32 via PT_LOAD-mapped
 *  Tat()), the staged xlsx/script containers and the staged audio tree.
 *  vaddr citations: .analysis/rop6/audit/L-audio.md (re-derived this round;
 *  no pack-5 address trusted). */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = new Uint8Array(fs.readFileSync(path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32')));
const at = (va, n) => Buffer.from(BIN.subarray(va, va + n));
const hex = (b) => b.toString('hex');
// Theater blob: VA != file offset, so reads go through a PT_LOAD map.
const TBIN = new Uint8Array(fs.readFileSync(path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32')));
const TSEGS = (() => {
  const dv = new DataView(TBIN.buffer, TBIN.byteOffset, TBIN.byteLength);
  const phoff = dv.getUint32(0x1c, true);
  const phentsize = dv.getUint16(0x2a, true);
  const phnum = dv.getUint16(0x2c, true);
  const segs = [];
  for (let i = 0; i < phnum; i++) {
    const o = phoff + i * phentsize;
    if (dv.getUint32(o, true) !== 1) continue; // PT_LOAD only
    segs.push([dv.getUint32(o + 0x8, true), dv.getUint32(o + 0x10, true), dv.getUint32(o + 0x4, true)]);
  }
  return segs;
})();
const Tat = (va, n) => {
  for (const [v, m, o] of TSEGS) {
    if (va >= v && va + n <= v + m) return Buffer.from(TBIN.subarray(o + (va - v), o + (va - v) + n));
  }
  throw new Error(`T VA ${va.toString(16)}+${n} unmapped`);
};

const XLSX = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(ROOT, 'public/assets6/blobs/xlsx.png/container.bin'))));
const AUDIO_FILES = new Set(fs.readdirSync(path.join(ROOT, 'public/assets6/audio')));
const SCRIPT_BYTES = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public/assets6/blobs/script000.png/container.bin')));

// ---- ELF helpers: .dynsym map + .rel.plt order-based name map ----
function elfSections(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const shoff = dv.getUint32(0x20, true);
  const shentsize = dv.getUint16(0x2e, true);
  const shnum = dv.getUint16(0x30, true);
  const shstrndx = dv.getUint16(0x32, true);
  const shstrOff = dv.getUint32(shoff + shstrndx * shentsize + 0x10, true);
  const secs = [];
  for (let i = 0; i < shnum; i++) {
    const o = shoff + i * shentsize;
    let e = shstrOff + dv.getUint32(o, true);
    while (buf[e]) e++;
    secs.push({
      name: Buffer.from(buf.subarray(shstrOff + dv.getUint32(o, true), e)).toString('latin1'),
      addr: dv.getUint32(o + 0xc, true),
      off: dv.getUint32(o + 0x10, true),
      size: dv.getUint32(o + 0x14, true),
    });
  }
  return secs;
}
const SECS = elfSections(BIN);
const secOf = (n) => SECS.find((s) => s.name === n);
const BIN_DV = new DataView(BIN.buffer, BIN.byteOffset, BIN.byteLength);
const u32le = (o) => BIN_DV.getUint32(o, true);
const strAt = (strOff, off) => {
  let e = strOff + off;
  while (BIN[e]) e++;
  return Buffer.from(BIN.subarray(strOff + off, e)).toString();
};
function symMap() {
  if (symMap._m) return symMap._m;
  const s = secOf('.dynsym');
  const str = secOf('.dynstr').off;
  const m = new Map();
  for (let i = 0; i * 16 < s.size; i++) {
    const o = s.off + i * 16;
    const name = strAt(str, u32le(o));
    if (name && !m.has(name)) m.set(name, { value: u32le(o + 4), size: u32le(o + 8) });
  }
  symMap._m = m;
  return m;
}
function symByMangled(name) {
  return symMap().get(name) || null;
}
function pltNameMap() {
  const rel = secOf('.rel.plt');
  const plt = secOf('.plt');
  const ds = secOf('.dynsym');
  const str = secOf('.dynstr').off;
  const out = new Map();
  for (let i = 0; i * 8 < rel.size; i++) {
    const sym = u32le(rel.off + 8 * i + 4) >> 8;
    const name = strAt(str, u32le(ds.off + sym * 16));
    out.set(plt.addr + 20 + 12 * i, name);
  }
  return out;
}

// ================= AUDIO =================

test('rop6 audio: buses/slots — BGM 1, FX 3, VOICE 2 (the THEATER gates); option stores are s8 unclamped', () => {
  // [p6-AUA] pin moved: [1,2,3] -> [1,3,2], (1,2) false -> true, (2,2) true -> false. THEATER IsNotUseChannel @T 0x18daa8
  // returns (bus==0 && slot>0) || (bus==2 && slot>1): its second term is `sub r0,r1,#2; rsbs r1,r0,#0; adc r1,r1,r0`
  // (= bus==2, carry of 0-x) then `cmp r2,#1; ite le; movs r0,#0; and r0,r1,#1` (@T 0x18dabc-0x18dacc — the ==1 idiom
  // read with its next two instructions, a plain select). FX is never restricted there; EvtPlaySound and ChStopSound
  // add `bus==1 && slot>2` inline (@T 0x18e5ee-0x18e606 / @T 0x18e148-0x18e15c). The old table gave the bus-2 term to bus 1.
  assert.deepEqual(ROP6_BUSES.map((b) => [b.id, b.name, b.slots]), [[0, 'BGM', 1], [1, 'FX', 3], [2, 'VOICE', 2]],
    'IsNotUseChannel @T 0x18daa8 + the inline FX gate of EvtPlaySound @T 0x18e5ee: BGM{0} FX{0,1,2} VOICE{0,1}');
  assert.equal(rop6ChannelOk(0, 0), true);
  assert.equal(rop6ChannelOk(0, 1), false);
  assert.equal(rop6ChannelOk(1, 1), true);
  assert.equal(rop6ChannelOk(1, 2), true, 'FX slot 2 is legal (the slot>2 gate @T 0x18e5fa-0x18e606)');
  assert.equal(rop6ChannelOk(1, 3), false, 'FX slot 3 is refused (EvtPlaySound bne @T 0x18e606)');
  assert.equal(rop6ChannelOk(2, 1), true);
  assert.equal(rop6ChannelOk(2, 2), false, 'VOICE slot 2 is refused (IsNotUseChannel bus==2 && slot>1)');
  assert.equal(hex(Tat(0x18daa8, 8)), 'd1f1010338bf0023', 'T predicate head @0x18daa8 (byte-identical to O @0x13d474)');
  assert.equal(hex(Tat(0x18dabc, 20)), 'a1f10200414241eb0001012ad4bf002001f00100', 'T bus==2 && slot>1 term @0x18dabc-0x18dacc');
  assert.equal(hex(Tat(0x18e5ee, 26)), 'a1f10103d3f1000c4ceb030c022ad4bf00230cf00103002b35d1', 'T EvtPlaySound FX gate bus==1 && slot>2 @0x18e5ee-0x18e606');
  assert.equal(hex(Tat(0x18e148, 22)), 'a1f10100474247eb0007022ad4bf002307f001031bbb', 'T ChStopSound FX gate @0x18e148-0x18e15c');
  assert.equal(hex(at(0x13d474, 8)), 'd1f1010338bf0023', 'rsbs r3,r1,#1 / it lo / movs r3,#0 — predicate head @0x13d474');
  // option bytes: BG @GS+0x329de, EFF @GS+0x329df, VOICE @GS+0x32800+0x1e0
  // (movt #3 sets the HIGH halfword 0x0003 — the old 0x30029dx misread the
  // movt; CE step b, settled on the bytes: PlayVib @0x13d33a-40).
  assert.equal(hex(at(0x1530f4, 12)), '70b542f6de14c0f20304 0546'.replace(' ', ''), 'SetBGSndVol prologue + movw/movt #0x329de');
  assert.equal(hex(at(0x153100, 2)), '0155', 'strb r1,[r0,r4] — UNCLAMPED option store @0x153100');
  assert.equal(hex(at(0x153144, 2)), 'c154', 'SetEffSndVol strb @0x153144 (GS+0x329df)');
  assert.equal(hex(at(0x153196, 8)), '00f54a3484f8e011', 'SetVoiceSndVol: add.w r4,r0,#0x32800 @0x153196 + strb.w r1,[r4,#0x1e0] @0x15319a (GS+0x329e0)');
  assert.equal(ROP6_OPT_VIB, 0x329da, 'PlayVib movw #0x29da @0x13d33a + movt #3 @0x13d340');
  assert.equal(hex(at(0x13d33a, 4)), '42f6da15', 'PlayVib movw #0x29da gate byte @0x13d33a');
  assert.equal(ROP6_BUS_BGM + ROP6_BUS_FX + ROP6_BUS_VOICE, 3);
});

test('rop6 audio: mix = trunc(s8opt * vol / 100) — full grid against exact integer division; clamp [0,100]', () => {
  assert.equal(hex(at(0x13d58e, 8)), '48f21f50c5f2eb10', 'reciprocal magic 0x51eb851f @0x13d58e-0x13d595 (ChCalcOptVolAndRealVol)');
  for (let opt = -128; opt < 128; opt++) {
    for (const vol of [0, 1, 5, 33, 64, 99, 100, 127]) {
      assert.equal(rop6MixVol(opt, vol), Math.trunc((((opt << 24) >> 24) * vol) / 100), `opt ${opt} vol ${vol}`);
    }
  }
  assert.equal(rop6MixVol(33, 70), 23);
  assert.equal(rop6ClampVol(101), 100);
  assert.equal(rop6ClampVol(-2), 0);
  assert.equal(rop6ClampVol(55), 55);
  assert.equal(hex(at(0x13d7f0, 8)), '0b68642b05dc002b', 'CorrectVolValue cmp #0x64/bgt + cmp #0/blt @0x13d7f0');
});

test('rop6 audio: id→file lane on REAL bytes — 13,455 ids == row index; row 0 is the fileIdx-0 null-sound; 473 download-lane names refused; 12,981 playable (12,982 shipped − s0.mp3)', () => {
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n) });
  assert.equal(XLSX.sheets.SET_01.count, ROP6_SOUND_SHEET.rows);
  assert.equal(XLSX.sheets.SET_01.stride, ROP6_SOUND_SHEET.stride);
  const rows = XLSX.sheets.SET_01.rows;
  const rv = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
  for (let r = 0; r < 13455; r++) assert.equal(rv.getUint16(r * 24, true), r, `row ${r}: id field == index`);
  let idx0 = 0, idx0Row = -1, download = 0, idx0Refused = 0, playable = 0;
  for (let r = 0; r < 13455; r++) {
    if (rv.getUint16(r * 24 + 6, true) === 0) { idx0++; idx0Row = r; }
    try { ctl.resolveSound(r); playable++; } catch (e) {
      assert.ok(e instanceof PackError && e.code === 'ROP6_AUDIO');
      if (e.kind === 'download-lane') download++;
      else if (e.kind === 'sound-fileidx0') idx0Refused++;
      else throw e;
    }
  }
  assert.equal(idx0, 1, 'exactly one fileIdx==0 row (ChPlaySound guard @0x13dcb8)');
  assert.equal(idx0Row, 0, 'row 0 ("s0.mp3") is the null-sound sentinel — shipped but never playable via ChPlaySound');
  assert.equal(idx0Refused, 1);
  assert.equal(download, 473, '472 v*.mp3 rows + ybd32574c03.mp3 (G-tables prose "473 v*" off by one)');
  assert.equal(playable, 12981);
  assert.equal(playable + download + idx0Refused, 13455);
  assert.equal(AUDIO_FILES.size, 12982, 'shipped mp3s = playable 12,981 + s0.mp3');
  assert.throws(() => ctl.resolveSound(13455), (e) => e.kind === 'sound-id-oob');
  assert.throws(() => ctl.resolveSound(-3), (e) => e.kind === 'sound-id-oob');
  assert.equal(hex(at(0x13d094, 2)), '1834', 'adds r4,#0x18 row stride @0x13d094');
  assert.equal(hex(at(0x13d096, 4)), 'bef80630', 'ldrh.w r3,[lr,#6] file index @0x13d096');
  assert.equal(hex(at(0x13ceae, 2)), '4263', 'str r2,[r0,#0x34] loop flag into record @0x13ceae');
});

test('rop6 audio: rop6SoundAction on REAL shipped commands (ops 94/95/96/99) and the stop form', () => {
  assert.deepEqual(Object.keys(ROP6_SOUND_OPS).map(Number), [37, 38, 93, 94, 95, 96, 97, 98, 99]);
  const FILE = decodeRoP6File(SCRIPT_BYTES, { decompress: (p) => decompressLzmaAlone(p) });
  const found = {};
  for (const c of FILE.chunks) for (const b of c.blocks) for (const cmd of b.commands) {
    if ([93, 94, 95, 96, 99].includes(cmd.op) && !found[cmd.op]) found[cmd.op] = cmd;
  }
  for (const op of [93, 94, 95, 96, 99]) assert.ok(found[op], `op ${op} must exist in shipped scripts`);
  assert.equal(ROP6_OPCODES[97].cnt, 0, 'op97 is a table slot no shipped script uses (F zero-count list)');
  assert.equal(ROP6_OPCODES[98].cnt, 0, 'op98 likewise unused in the corpus (voice CH0 change-vol)');
  const mk = (cmd) => { const a = new Uint8Array(24); a.set(cmd.args.subarray(0, 16), 8); return a; };
  assert.equal(rop6SoundAction(95, mk(found[95])).bus, ROP6_BUS_FX, 'op95 stage-2 block @0x14b788->0x149510 forces r1=1 (FX)');
  assert.equal(rop6SoundAction(99, mk(found[99])).slot, 1, 'op99 = VOICE slot 1 — legal ONLY in pack 6');
  assert.equal(rop6SoundAction(97, new Uint8Array(24)).slot, 0);
  assert.equal(rop6SoundAction(98, new Uint8Array(24)).bus, ROP6_BUS_VOICE);
  assert.equal(rop6SoundAction(93, mk(found[93])).bus, ROP6_BUS_BGM);
  assert.equal(rop6SoundAction(94, mk(found[94])).k, 'EvtChangeVol');
  assert.equal(rop6SoundAction(96, mk(found[96])).bus, ROP6_BUS_FX);
  const a95 = rop6SoundAction(95, mk(found[95]));
  assert.equal(rop6ChannelOk(a95.bus, a95.slot), true, 'real FX command lands on a legal slot');
  // stop form: id == -1 via crafted arg (bytes 8,9 = 0xff) — engine lane @0x13df9c/0x13e01e
  const stop = new Uint8Array(24); stop[8] = 0xff; stop[9] = 0xff;
  assert.equal(rop6SoundAction(95, stop).id, 0xffff, 'raw u16 — the engine sees -1 after sxth (id==0xFFFF); stop lane @0x13df9c/0x13e01e');
  assert.throws(() => rop6SoundAction(100, new Uint8Array(24)), (e) => e.kind === 'not-a-sound-op');
  assert.equal(rop6SoundAction(37, new Uint8Array(24)).start, 1);
  assert.equal(rop6SoundAction(38, new Uint8Array(24)).start, 0);
});

test('rop6 audio: refusals named; controller option/mix; nothing throws at load', () => {
  // MOVE-BACK (this round): round-2 count was 6. Two retired with addresses:
  // (a) "byte@3 UNREAD" and (b) "byte@5" — both are UNIFORM columns
  // (byte@3=3, byte@5=0 for 13,455/13,455, measured in the new loop-census test)
  // so they carry no per-sound data; and the "duck numeric rule" refusal became a
  // derived ROP6_DUCK (0.7x, latch -1). Kept: download-lane files, PlayVib, media
  // Play internals, record+0x13 runtime flag. 6 - 2 = 4. Round 9 (P6-CE H-CF3
  // neighbors: byIndex, ForOption, banner-show/screenrate-open, backlog) adds
  // four: 4 + 4 = 8.
  // Phase 4: PlayVib (@T 0x18d970 / @O 0x13d339) retired from refusals (8 -> 7)
  // via option-gated safe navigator.vibrate + vibHost controller wiring.
  assert.equal(ROP6_AUDIO_REFUSALS.length, 7);
  for (const r of ROP6_AUDIO_REFUSALS) assert.match(r.cite, /0x[0-9a-f]+|@0x/);
  const vibLog = [];
  const ctl = createRoP6AudioController({
    tables: XLSX,
    soundExists: () => true,
    vibHost: (ms) => { vibLog.push(ms); return true; },
  });
  const vs1 = ctl.execute({ k: 'PlayVib', start: 1, ms: 300 });
  assert.equal(vs1.op, 'vib');
  assert.equal(vs1.vibrated, true);
  assert.deepEqual(vibLog, [300]);
  ctl.setVibOption(false);
  const vs2 = ctl.execute({ k: 'PlayVib', start: 1, ms: 300 });
  assert.equal(vs2.suppressed, true);
  assert.equal(vs2.vibrated, false);
  assert.deepEqual(vibLog, [300], 'start suppressed when vib option byte == 0');
  const vs0 = ctl.execute({ k: 'PlayVib', start: 0 });
  assert.equal(vs0.start, 0);
  assert.deepEqual(vibLog, [300, 0], 'stop (mode 0) always runs vibrate(0)');
  ctl.setBusOption(ROP6_BUS_FX, 60);
  assert.equal(ctl.getBusOption(ROP6_BUS_FX), 60);
  assert.equal(ctl.mixVol(ROP6_BUS_FX, 50), 30);
  assert.throws(() => ctl.setBusOption(3, 1), (e) => e.kind === 'bad-bus');
  assert.throws(() => createRoP6AudioController({}), (e) => e.kind === 'no-sheet');
});

// ================= AUDIO: ROUND-3 (P6-AA) DEEPENING =================

test('P6-AA loop: row byte@4 -> record+0x34 is a UNIFORM load default (13,454 set / 1 clear); the audible loop is the command operand', () => {
  const rows = XLSX.sheets.SET_01.rows;
  const rv = new DataView(rows.buffer, rows.byteOffset, rows.byteLength);
  // counts over ALL 13,455 rows (not a sample)
  let set = 0, clear = 0, clearRow = -1;
  const b2 = new Map(), b3 = new Map(), b5 = new Map();
  for (let r = 0; r < 13455; r++) {
    const l = rv.getUint8(r * 24 + 4); if (l) set++; else { clear++; clearRow = r; }
    b2.set(rv.getUint8(r * 24 + 2), 1); b3.set(rv.getUint8(r * 24 + 3), 1); b5.set(rv.getUint8(r * 24 + 5), 1);
  }
  assert.deepEqual([set, clear, clearRow], [ROP6_ROW_LOOP.set, ROP6_ROW_LOOP.clear, ROP6_ROW_LOOP.clearRow], 'row loop default is 1 for every playable row, 0 only for the row-0 null sentinel');
  assert.deepEqual([...b2.keys()], [2], 'byte@2 (record+0x12) is uniformly 2 across the whole sheet');
  assert.deepEqual([...b3.keys()], [3], 'byte@3 (record+0x10) is uniformly 3 -> no per-sound data (round-2 "UNREAD" refusal retired)');
  assert.deepEqual([...b5.keys()], [0], 'byte@5 is uniformly 0 -> dead/never consumed');
  // the two loop byte-windows: Init store + playSoundImpl read (trap #1 — read the compare)
  assert.equal(hex(at(0x13ceae, 2)), '4263', 'Init: str r2,[r0,#0x34] stores byte@4 into the record @0x13ceae');
  assert.equal(hex(at(0x13d462, 4)), '426b002a', 'playSoundImpl: ldr r2,[r0,#0x34]; cmp r2,#0 @0x13d462 — returns (r2!=0)');
  assert.equal(rop6LoopFromOperand(ROP6_LOOP_OPERAND.oneShot), false, 'operand 1 = one-shot');
  assert.equal(rop6LoopFromOperand(ROP6_LOOP_OPERAND.infinite), true, 'operand -1 = infinite loop');
  assert.equal(rop6LoopFromOperand(ROP6_LOOP_OPERAND.bgm), true, 'operand 255 (BGM) = loop');
});

test('P6-AA mapping: rows->files is EXACT and bijective (12,982 hit / 473 miss / 0 orphan); the name is a VERBATIM pool string', () => {
  const s1 = XLSX.sheets.SET_01;
  const names = []; for (let r = 0; r < s1.count; r++) names.push(getRoP6SoundFileName(XLSX, r));
  assert.equal(new Set(names).size, 13455, 'distinct row names == row count (no duplicate -> unique file per row)');
  let hit = 0, miss = 0; const missPref = new Map();
  for (const n of names) { if (AUDIO_FILES.has(n)) hit++; else { miss++; missPref.set(n.replace(/\d+.*$/, ''), (missPref.get(n.replace(/\d+.*$/, '')) || 0) + 1); } }
  assert.equal(hit, 12982, 'rows whose name is staged == the shipped mp3 count');
  assert.equal(miss, 473);
  assert.deepEqual([...missPref.entries()].sort(), [['v', 472], ['ybd', 1]].sort(), 'the 473 misses are the download-lane v*.mp3 (472) + ybd32574c03.mp3');
  // 0 orphans: every staged file is named by exactly one sheet row (the stager used the engine's names)
  const nameSet = new Set(names);
  let orphan = 0; for (const f of AUDIO_FILES) if (!nameSet.has(f)) orphan++;
  assert.equal(orphan, 0, 'no staged mp3 is unnamed by the SOUND sheet');
  // the name lane @0x13d0ba is `add r7,lr` (pool + SOUND_FILE[idx] off), NOT string concatenation
  assert.equal(hex(at(0x13d0ba, 2)), '7744', 'add r7,lr @0x13d0ba — pool+off VERBATIM: the v/s/wb prefixes ARE the pool bytes');
});

test('P6-AA mapping: every sound-opcode operand in the 303,665-command corpus -> row -> file (79 channel-gate rejects, 9,122 file hits, 0 miss)', () => {
  const FILE = decodeRoP6File(SCRIPT_BYTES, { decompress: (p) => decompressLzmaAlone(p) });
  const mk = (cmd) => { const a = new Uint8Array(24); a.set(cmd.args.subarray(0, 16), 8); return a; };
  const slotsByBus = { 0: {}, 1: {}, 2: {} }; let total = 0, illegal = 0, hit = 0, miss = 0; const ids = new Set();
  for (const c of FILE.chunks) for (const b of c.blocks) for (const cmd of b.commands) {
    if (![93, 95, 99].includes(cmd.op)) continue;
    total++; const a = rop6SoundAction(cmd.op, mk(cmd)); ids.add(a.id);
    if (a.bus in slotsByBus) slotsByBus[a.bus][a.slot] = (slotsByBus[a.bus][a.slot] || 0) + 1;
    if (!rop6ChannelOk(a.bus, a.slot)) { illegal++; continue; } // IsNotUseChannel @0x13d474 rejects (engine @0x13dfe1)
    const name = getRoP6SoundFileName(XLSX, a.id); if (AUDIO_FILES.has(name)) hit++; else miss++;
  }
  assert.deepEqual([total, ROP6_CORPUS_PLAY.total], [9201, 9201], 'play commands (ops 93/95/99; op97 ships 0)');
  assert.equal(illegal, ROP6_CORPUS_PLAY.channelRejected, '79 plays ask for FX slots the bus lacks (slot2 x78, slot3 x1) -> engine rejects');
  assert.deepEqual([slotsByBus[1][2] || 0, slotsByBus[1][3] || 0], [78, 1], 'the rejects are all on FX (bus1) slot 2/3');
  assert.equal(hit, ROP6_CORPUS_PLAY.fileHits, 'every legal play id resolves to a staged file');
  assert.equal(miss, 0, 'no legal play id points at a missing (download-lane) file');
  assert.equal(ids.size, ROP6_CORPUS_PLAY.distinctIds, '542 distinct played ids');
  let inBand = 0; for (const id of ids) if (id >= 12874 && id <= 13454) inBand++;
  assert.equal(inBand, 0, 'no played id falls in the 12874..13454 download band -> the 473 missing rows cost the port nothing');
});

test('P6-AA first chapter BGM: block 2009 op93 starts id 472 (s472.mp3, 2,982,096 B) — a SCRIPT opcode, no engine BGM writer exists', () => {
  const FILE = decodeRoP6File(SCRIPT_BYTES, { decompress: (p) => decompressLzmaAlone(p) });
  const mk = (cmd) => { const a = new Uint8Array(24); a.set(cmd.args.subarray(0, 16), 8); return a; };
  let blk = null; for (const c of FILE.chunks) for (const b of c.blocks) if (b.id === 2009 && !blk) blk = b;
  const plays = blk.commands.filter((cmd) => [93, 95, 99].includes(cmd.op));
  const firstBgm = blk.commands.find((cmd) => cmd.op === 93);
  const act = rop6SoundAction(93, mk(firstBgm));
  assert.equal(act.bus, ROP6_BUS_BGM, 'op93 is the BGM bus');
  assert.deepEqual([act.id, getRoP6SoundFileName(XLSX, act.id)], [ROP6_FIRST_BGM.id, ROP6_FIRST_BGM.file], 'the first BGM id is 472 -> s472.mp3');
  assert.ok(firstBgm.at < plays[0].at + 100, 'op93 is the 2nd sound command (after an FX) in block 2009');
  // it is genuinely a music-length file, not a click
  assert.equal(fs.statSync(path.join(ROOT, 'public/assets6/audio', ROP6_FIRST_BGM.file)).size, ROP6_FIRST_BGM.bytes, 's472.mp3 = 2.84 MB (a track)');
  // later stretch blocks (2013/2006) carry NO op93, so 472 is the whole-chapter first BGM
  let later = 0; for (const bid of [2013, 2006]) { let bb = null; for (const c of FILE.chunks) for (const b of c.blocks) if (b.id === bid && !bb) bb = b; for (const cmd of bb.commands) if (cmd.op === 93) later++; }
  assert.equal(later, 0, '2013 and 2006 restart no BGM (id 472 plays on through)');
  // TRAP #3: look for an engine BGM writer (scene/map/episode) BEFORE trusting a name
  const sym = symMap();
  assert.ok(![...sym.keys()].some((n) => /PlayBgm|SetBgmId|MapBgm|BgmFile|BackMusic/i.test(n)), 'no PlayBgm/SetBgmId/MapBgm symbol exists in .dynsym');
  const bgmSyms = [...sym.keys()].filter((n) => /Bgm/i.test(n) && n.includes('cSoundEngineController')).map((n) => (n.match(/Controller\d+([A-Za-z]+)Ev/) || [, '?'])[1]).sort();
  assert.deepEqual(bgmSyms, ['GetIsPlayingBgm', 'InitBgmFxVoice', 'SetBgmOriginVol', 'SetBgmVolDown'], 'the only controller Bgm methods are a getter, an init and the two duck setters — NONE plays a BGM id');
});

test('P6-AA duck: numeric rule derived — voice play latches BGM engine+0x34 (idle -1) and drops it to trunc(orig*70/100)=0.7x', () => {
  assert.equal(hex(at(0x13d73c, 8)), '4ff0ff33c9f83430', 'InitBgmFxVoice: mov.w r3,#-1; str.w r3,[sb,#0x34] @0x13d740 — engine latch starts at -1');
  assert.equal(hex(at(0x13dc58, 6)), '636b013301d0', 'SetBgmVolDown: ldr r3,[r4,#0x34]; adds r3,#1; beq @0x13dc58 — runs only while latch==-1');
  assert.equal(hex(at(0x13dc6a, 2)), '6563', 'str r5,[r4,#0x34] @0x13dc6a — save the current BGM volume into the latch');
  assert.equal(hex(at(0x13dc6c, 8)), '48f21f52c5f2eb12', 'the /100 magic 0x51eb851f @0x13dc6c-0x13dc73 (same constant as the mix)');
  assert.equal(hex(at(0x13da0c, 2)), '6363', 'SetBgmOriginVol: str r3(=-1),[r4,#0x34] @0x13da0c — reset the latch to -1');
  assert.equal(hex(at(0x13dcf0, 2)), '022e', 'ChPlaySound: cmp r6,#2 (bus==2 VOICE) @0x13dcf0 -> SetBgmVolDown @0x13dd8d — the duck trigger');
  // derived arithmetic (0x13dc74-81: *5, *8-*, <<1 => *70, then /100)
  assert.equal(rop6DuckDown(100), 70); assert.equal(rop6DuckDown(80), 56);
  assert.equal(rop6DuckDown(30), 21); assert.equal(rop6DuckDown(1), 0, 'trunc(1*70/100)=0');
  assert.equal(ROP6_DUCK.factorNum * 1 / ROP6_DUCK.factorDen, 0.7);
});

test('P6-AA recording adapter: the first playable stretch (2009->2013->2006) drives an ORDERED play/stop/loop/volume/duck sequence', async () => {
  const fixture = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/rop6-audio/stretch.json'), 'utf8'));
  const FILE = decodeRoP6File(SCRIPT_BYTES, { decompress: (p) => decompressLzmaAlone(p) });
  const mk = (cmd) => { const a = new Uint8Array(24); a.set(cmd.args.subarray(0, 16), 8); return a; };
  const byId = new Map(); for (const c of FILE.chunks) for (const b of c.blocks) if (b.id != null && !byId.has(b.id)) byId.set(b.id, b);
  const elementLog = [];
  const recEl = (meta) => new Proxy({ set: {}, calls: [] }, {
    get(t, p) { if (p === 'play') return () => t.calls.push({ key: meta.key, call: 'play' }); if (p === 'pause') return () => t.calls.push({ key: meta.key, call: 'pause' }); return t.set[p]; },
    set(t, p, v) { t.set[p] = v; elementLog.push({ key: meta.key, set: p, value: v }); return true; },
  });
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n), createAudioElement: recEl });
  for (const bid of fixture.path) { const blk = byId.get(bid); for (const cmd of blk.commands) { if (![93, 94, 95, 96, 97, 98, 99].includes(cmd.op)) continue; ctl.execute(rop6SoundAction(cmd.op, mk(cmd))); } }
  const calls = ctl.callsOf();
  assert.deepEqual(calls, fixture.calls, 'the ordered executor log matches the shipped-bytes fixture exactly');
  // independent order facts (not just fixture equality):
  // [p6-AUA] pins moved (THEATER device order): 19 -> 20 plays and 1 -> 0 play-refused (FX slot 2 legal, IsNotUseChannel
  // @T 0x18daa8 + the FX gate slot>2 @T 0x18e5ee-0x18e606); every play is now 'stop' -> 'volume' -> 'play' (EvtPlaySound
  // @T 0x18e5b4: ChStopSound @T 0x18e638, EvtChangeVol @T 0x18e648, tail ChPlaySound @T 0x18e670).
  assert.equal(calls.filter((c) => c.op === 'play').length, 20, '20 legal plays across the stretch (the 2006 FX slot-2 s3 sounds)');
  assert.equal(calls.filter((c) => c.op === 'play-refused').length, 0, 'no play is engine-rejected on this stretch');
  assert.equal(calls.filter((c) => c.op === 'stop').length, 20, 'one ChStopSound leg per EvtPlaySound');
  const plays = calls.filter((c) => c.op === 'play');
  assert.deepEqual([plays[0].id, plays[1].id], [255, 472], 'first play is FX s255, second is BGM s472 (the chapter BGM)');
  assert.equal(plays[1].loop, true, 'the BGM play loops (operand 255); the first FX play (operand 1) does not');
  assert.equal(plays[0].loop, false);
  // device order: every play is immediately preceded by its EvtChangeVol leg, and that by its ChStopSound leg (same bus/slot)
  for (let i = 2; i < calls.length; i++) {
    if (calls[i].op !== 'play') continue;
    assert.equal(calls[i - 1].op, 'volume', `play @${i} is preceded by its fade leg`);
    assert.equal(calls[i - 2].op, 'stop', `play @${i} starts with its ChStopSound leg`);
    assert.deepEqual([calls[i - 2].bus, calls[i - 2].slot, calls[i - 1].bus, calls[i - 1].slot], [calls[i].bus, calls[i].slot, calls[i].bus, calls[i].slot]);
  }
  // op93 carries its fade (s16@12 -> EvtPlaySound param6 @T 0x19a8ba/0x19a8ce): the 2009 BGM fades in over 6 guest frames
  assert.equal(calls.find((c) => c.op === 'volume' && c.bus === 0).frames, 6, 'op93 frames = s16@12 (was a constant 0)');
  // the s3 FX slot-2 play now programs its element (FX slot 2 is a real channel)
  assert.ok(elementLog.some((e) => e.key === '1:2' && e.set === 'src' && e.value.includes('audio/s3.mp3')), 'the s3 slot-2 FX takes a src on element 1:2');
  // element src set == plays (each legal play set a src, in order)
  assert.equal(elementLog.filter((e) => e.set === 'src').length, 20, 'one src set per legal play');
  // the handoff helper (vm.js emits sound events without raw bytes; the boot loop will
  // call rop6SoundActionFromBytes on cmd.bytes/cmd.at) reads op@header + args@+8
  const stream = new Uint8Array(24);
  stream[0] = 93; stream[1] = 0; stream[2] = 8; // op93 header, len 8
  stream[8] = 216; stream[9] = 1; stream[10] = 255; stream[14] = 100; // id472, loop0xFF, target100
  const { op: hOp, action: hAct } = rop6SoundActionFromBytes(stream, 0);
  assert.equal(hOp, 93);
  assert.deepEqual([hAct.bus, hAct.id, hAct.target, hAct.loop], [ROP6_BUS_BGM, 472, 100, 255], 'helper == rop6SoundAction(op, mk) on the same window');
  assert.deepEqual(hAct, rop6SoundAction(93, mk({ args: stream.subarray(8) })), 'helper agrees with the corpus byte path');
});

test('P6-AA refusals: the download-lane refusal names the exact reader and the corpus proof that nothing plays it', () => {
  const dl = ROP6_AUDIO_REFUSALS.find((r) => r.name.includes('download-lane'));
  assert.ok(dl && dl.cite.includes('0x192390'), 'the download-lane refusal cites GetUISndData @0x192390');
  assert.ok(dl.cite.includes('9,201') || dl.cite.includes('0 of'), 'and records that 0 shipped play commands name it');
  // the controller refuses a download-lane id by name (row 12874 v12874.mp3), and execute() does not crash
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n) });
  assert.throws(() => ctl.resolveSound(12874), (e) => e.kind === 'download-lane');
  assert.throws(() => ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 1, id: 12874, target: 100, loop: 1, frames: 0 }), (e) => e.kind === 'download-lane');
  assert.equal(ctl.callsOf().length, 0, 'a refused play records nothing (no partial element) — @0x13dfe1 reject path');
});

// ================= NETWORK =================

test('rop6 net: 47-callback registry — every row resolved in .dynsym by exact mangled name (addr+size)', () => {
  assert.equal(ROP6_NETCBS.length, 47);
  for (const row of ROP6_NETCBS) {
    const cls = row.name.split('::')[0];
    const meth = row.name.split('::')[1];
    const mangled = `_ZN${cls.length}${cls}${meth.length}${meth}EPviii`;
    const sym = symByMangled(mangled);
    assert.ok(sym, `${row.name} (${mangled}) present in .dynsym`);
    assert.equal('0x' + sym.value.toString(16), row.at, `${row.name} addr`);
    assert.equal(sym.size, row.size, `${row.name} size`);
  }
});

test('rop6 net: the script-net lane — byte sites pinned; the 9-site [eng+0x36d] census', () => {
  assert.equal(ROP6_NET_BYTE_OFF, 0x36d);
  assert.equal(Object.keys(ROP6_NET_BYTE_SITES).length, 9);
  assert.equal(hex(at(0x148518, 4)), '80f86d23', 'strb r2 (=0) @0x148518: StartScriptNetwork CLEARS the byte');
  assert.equal(hex(at(0x147f62, 4)), '90f86d93', 'ldrb sb @0x147f62: op197 poll case');
  assert.equal(hex(at(0x147fc8, 4)), '90f86d33', 'ldrb r3 @0x147fc8: op198 poll case');
  assert.equal(hex(at(0x148568, 4)), '80f86d33', 'strb r3 (=1) @0x148568: NetCB releases');
  assert.equal(hex(at(0x14855e, 2)), '2229', 'cmp r1,#0x22 @0x14855e (retry lane: req 34 -> StartScriptNetwork(31) @0x14857a-80)');
  assert.equal(ROP6_SCRIPT_NET.reqScriptLane, 0x22);
  assert.equal(ROP6_SCRIPT_NET.retryRenum, 31);
  assert.equal(hex(at(0x14857a, 2)), '1f21', 'movs r1,#0x1f @0x14857a (re-issue id 31)');
});

test('rop6 net: the completion path is exactly op197 x6 + op198 x131 parks, both gated on [eng+0x36d]', () => {
  const FILE = decodeRoP6File(SCRIPT_BYTES, { decompress: (p) => decompressLzmaAlone(p) });
  const seen = { 197: 0, 198: 0 };
  for (const c of FILE.chunks) for (const b of c.blocks) for (const cmd of b.commands) if (cmd.op in seen) seen[cmd.op]++;
  assert.deepEqual(seen, { 197: 6, 198: 131 });
  assert.equal(ROP6_OPCODES[197].park, 1);
  assert.equal(ROP6_OPCODES[198].park, 1);
  assert.equal(hex(at(0x7b0960 + (197 - 64), 1)), '01');
  assert.equal(hex(at(0x7b0960 + (198 - 64), 1)), '01');
});

test('rop6 net: answer policy — unknown throws by name; script lane answers the release; ads are pack-5-only', () => {
  assert.throws(() => answerRoP6Net('Nobody::Nope'), (e) => e instanceof PackError && e.code === 'ROP6_NET' && e.kind === 'unknown-cb');
  assert.equal(answerRoP6Net('GameScript::GameScript_NetCB').result, 4);
  assert.equal(answerRoP6Net('CashShopMenu::NetCB_IAP_Transaction').owned, true);
  assert.equal(ROP6_NET_REFUSALS.length, 6);
  // no ad SDK survived into this build:
  assert.equal(symByMangled('_ZN18AdPOPcornHandlerD2Ev'), null);
});

// ================= THE GATE =================

test('GATE: save bit order MSB-first — 1<<(7-(id&7)) re-read at BOTH lanes', () => {
  assert.equal(hex(at(0x1501da, 8)), 'c3f1070312fa03f3', 'rsb #7 + lsls 1,r3 @0x1501da (SetBitSwitch mask build)');
  assert.equal(hex(at(0x1501aa, 4)), 'c0f10700', 'rsb #7 @0x1501aa (GetBitSwitch lane)');
  assert.deepEqual([rop6EventBitLoc(47).byte, rop6EventBitLoc(47).mask], [5, 0x01]);
  assert.deepEqual([rop6EventBitLoc(48).byte, rop6EventBitLoc(48).mask], [6, 0x80]);
});

test('GATE: theater bitmap @0x85954c = 84 parked ops (ops 64..250) and every ROP6_OPCODES row agrees byte-for-byte', () => {
  const raw = Tat(0x85954c, 187);
  assert.deepEqual([...new Set(raw)].sort(), [0, 1], 'bytes are strictly 0/1');
  const nonzero = raw.filter((b) => b).length;
  assert.equal(nonzero, 84);
  assert.equal(Object.entries(ROP6_OPCODES).filter(([, r]) => r.park === 1).length, 84);
  for (let op = 64; op <= 250; op++) {
    const r = ROP6_OPCODES[op];
    if (r) assert.equal(r.park, raw[op - 64] ? 1 : 0, `op ${op}`);
  }
});

test('GATE: corpus — independent walk of every chunk: 303,665 / 39,618 / 153 ops; ops 250..252 = 22/449/2', () => {
  const FILE = decodeRoP6File(SCRIPT_BYTES, { decompress: (p) => decompressLzmaAlone(p) });
  let cmds = 0, markerBlocks = 0;
  const hist = {};
  for (const c of FILE.chunks) {
    for (const b of c.blocks) {
      if (b.commands[0] && b.commands[0].op === 1) markerBlocks++;
      for (const cmd of b.commands) { cmds++; hist[cmd.op] = (hist[cmd.op] || 0) + 1; }
    }
  }
  assert.equal(cmds, 303665);
  assert.equal(markerBlocks, 39618, 'op-1 marker blocks == the round-2 figure');
  assert.equal(Object.keys(hist).length, 153);
  assert.equal(Math.max(...Object.keys(hist).map(Number)), 252);
  assert.equal(hist[250], 22);
  assert.equal(hist[251], 449, 'F-dispatch prose said x35 — WRONG; the rows/tests said 449 (G) — bytes confirm 449');
  assert.equal(hist[252], 2, 'F prose said x14 — WRONG; the pinned chunk-5 pair is the only op252 (bytes confirm 2)');
});

test('GATE: the 25 EXACT joins re-compared live — 23 fully clean; 108/110 cite swapped p5 numbers (true: 108->113, 110->115; T237 LoadPreSprite downgraded: 4 args vs p5-249\'s 3)', () => {
  const normW = (w) => ({ i16: 'u16', i8: 'u8', i32: 'u32' }[w] || w);
  const shape = (av) => (av || []).map((x) => `${normW(x[0])}@${x[1]}`).join(',');
  const fails = [];
  let exact = 0;
  for (const [op, r] of Object.entries(ROP6_OPCODES)) {
    if (!r.p5 || !r.p5.exact) continue;
    exact++;
    const p5 = ROP5_OPCODES[r.p5.op];
    if (!p5) { fails.push([Number(op), 'missing']); continue; }
    if (shape(r.av) !== shape(p5.av)) fails.push([Number(op), 'SHAPE', shape(r.av), shape(p5.av)]);
    const p5meths = (p5.calls || []).map((c) => String(c[1]).split('.').pop());
    for (const v of r.p5.via || []) if (!p5meths.includes(v)) fails.push([Number(op), 'P5CALLEE', v]);
  }
  assert.equal(exact, 25);
  assert.deepEqual(fails.map((f) => f[0]), [108, 110], 'only the two Item rows fail the strict callee check');
  // the true pairings, byte-side unchanged (both p5 113/114/115 fetch the same u16@8):
  assert.equal(ROP5_OPCODES[115].n, 'RemoveItemIdx', 'p5 op115 IS RemoveItemIdx — p6 110 should cite it');
  assert.ok(ROP5_OPCODES[113].calls.some((c) => String(c[1]).endsWith('InsertItem')), 'p5 op113 IS the InsertItem+SetShowPopup lane — p6 108 should cite it');
  assert.equal(ROP5_OPCODES[114].n, 'InsertItem');
  assert.equal(shape(ROP6_OPCODES[108].av), shape(ROP5_OPCODES[113].av), 'join 108->113 keeps the shape');
  assert.equal(shape(ROP6_OPCODES[110].av), shape(ROP5_OPCODES[115].av), 'join 110->115 keeps the shape');
});

test('GATE: join fwd claims — callee+shape hold for 231/234 but the strides drift (p6 12 vs p5 4; p6 4 vs p5 8)', () => {
  const FILE = decodeRoP6File(SCRIPT_BYTES, { decompress: (p) => decompressLzmaAlone(p) });
  const f231 = new Set(), f234 = new Set();
  for (const c of FILE.chunks) for (const b of c.blocks) for (const cmd of b.commands) {
    if (cmd.op === 231) f231.add(cmd.fwd);
    if (cmd.op === 234) f234.add(cmd.fwd);
  }
  assert.deepEqual([...f231], [12], 'every shipped op231 is 12-wide (p5 op246: 4)');
  assert.deepEqual([...f234], [4], 'every shipped op234 is 4-wide although its stub fetches a 3rd u16@12 (p5 op249: 8)');
  assert.equal(ROP6_OPCODES[231].fwd, 12);
  assert.equal(ROP6_OPCODES[234].fwd, 4);
});

test('GATE: fold PRESENT as movw/movt immediates — 7 paired sites this binary; LE-u32 really 0 (round-1 artifact; tables.js refusal rationale stale)', () => {
  assert.equal(hex(at(0x1e7db4, 8)), '43f6e752ccf69522', 'movw r2,#0x3de7 + movt r2,#0xca95 @0x1e7db4 (fnReadAndDecodeForRes)');
  const s = Buffer.from(BIN).toString('latin1');
  const mvw = [...s.matchAll(/[\x40-\x4f]\xf6\xe7[\x50-\x5f]/g)].map((m) => m.index);
  const mvt = [...s.matchAll(/\xcc\xf6\x95[\x20-\x2f]/g)].map((m) => m.index);
  const pairs = mvw.filter((w) => mvt.some((t) => t - w >= 0 && t - w <= 8));
  assert.equal(mvw.length, 7);
  assert.equal(mvt.length, 7);
  assert.equal(pairs.length, 7);
  assert.ok(!s.includes('\xe7\x3d\x95\xca'), 'the LE u32 never occurs — which is all round 1 measured');
});

test('GATE: /1/37 +4 over-claim — byte-exact; 5/5 subtype-1 leaves; sentinel payload ends at EOF', () => {
  assert.equal(XLSX.sentinels.length, 4);
  for (const s of XLSX.sentinels) assert.equal(s.claimOver, 4, `sentinel ${s.index}`);
  assert.equal(XLSX.sheets.SET_00.claimOver, 4);
  const last = XLSX.sentinels[3];
  assert.equal(last.index, 37);
  const f = fs.readFileSync(path.join(ROOT, 'public/assets6/blobs/xlsx.png/container.bin'));
  assert.equal(last.fileOffset + 12 + 4, f.length, 'claim runs 4 past EOF but the 4 real bytes end exactly at EOF');
  assert.equal(Buffer.from(f.subarray(last.fileOffset, last.fileOffset + 16)).toString('hex'), '0101010000080000080000 00fcffffff'.replace(' ', ''), 'the 16-byte sentinel record verbatim');
});

test('GATE: PLT refusal RETIRED — order-based .rel.plt map: 0x10e1b8=memset, 0x10e1d0=memcpy; a real blx site proves it', () => {
  const names = pltNameMap();
  assert.equal(names.size, 278, 'PLT0 20 B + 278 x 12 B entries == .plt size');
  assert.equal(secOf('.plt').size, 20 + 12 * 278);
  assert.equal(names.get(0x10e1b8), 'memset');
  assert.equal(names.get(0x10e1d0), 'memcpy');
  assert.equal((0x10e1c0 - (0x10e1a0 - 0)) % 12, 8, '0x10e1c0 is 8 bytes INSIDE memset entry 2 — the round-1 vote decoded mid-entry (hence "btowc")');
  assert.equal(hex(at(0x153570, 4)), 'baf722ee', 'blx #0x10e1b8 @0x153570: InitSaveDGameData really calls memset');
});

test('GATE: the sound sheet + shipped audio agree to the file (12,982); first file is a real mp3', () => {
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n) });
  const r = ctl.resolveSound(1);
  assert.match(r.file, /^audio\/[a-z0-9]+\.mp3$/);
  assert.equal(hex(at(0x13d0ae, 4)), 'd7f8 20e0'.replace(' ', ''), 'ldr r7,[r7,#0x20] — pool base read at @0x13d0ae (SetSoundInfos name lane)');
  const head = fs.readFileSync(path.join(ROOT, 'public/assets6', r.file)).subarray(0, 3);
  assert.equal(Buffer.from(head).toString('hex'), Buffer.from('ID3').toString('hex'));
});

// ================= ROUND 9 (P6-CE): H-CC3 + H-CF3 =================
// Retaining element double: elements are kept by key so the sound-mode and
// UI tests can assert pause/play/src/volume per slot.
function makeRetainingElements() {
  const byKey = new Map();
  const sets = [];
  const calls = [];
  const factory = (meta) => {
    const el = new Proxy({ set: {} }, {
      get(t, p) {
        if (p === 'set') return t.set;
        if (p === 'play') return () => calls.push({ key: meta.key, call: 'play' });
        if (p === 'pause') return () => calls.push({ key: meta.key, call: 'pause' });
        return t.set[p];
      },
      set(t, p, v) { t.set[p] = v; sets.push({ key: meta.key, set: p, value: v }); return true; },
    });
    byKey.set(meta.key, el);
    return el;
  };
  const callsFor = (key, call) => calls.filter((c) => c.key === key && c.call === call);
  return { factory, byKey, sets, callsFor };
}
function cstr(va) {
  let e = va;
  while (BIN[e]) e++;
  return Buffer.from(BIN.subarray(va, e)).toString('latin1');
}

test('P6-CE H-CC3: enterSoundMode snapshots BGM0/FX0 then ChStopAlls — the VOICE stops release the duck, FX2 stops ([p6-AUA])', () => withStrictPolicy(() => {
  const rec = makeRetainingElements();
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n), createAudioElement: rec.factory });
  ctl.setBusOption(ROP6_BUS_BGM, 50);
  ctl.execute({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 472, target: 100, loop: 255, frames: 0 });
  ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 0, id: 255, target: 80, loop: 1, frames: 0 });
  ctl.execute({ k: 'EvtPlaySound', bus: 2, slot: 0, id: 472, target: 100, loop: 1, frames: 0 }); // ducks BGM to 70
  ctl.playUISound('event_press_auto_btn'); // phantom FX slot 2 keeps ticking
  assert.equal(rec.callsFor('1:2', 'play').length, 1);
  const snap = ctl.enterSoundMode();
  assert.deepEqual(snap, { bgmId: 472, bgmVol: 70, fxId: 255 }, 'BGM id + ChGetVol(0,0)=70 (ducked stored vol) + FX0 id');
  // [p6-AUA] pins moved (THEATER ChStopAll @T 0x18e25c = ChStopSound @T 0x18e124 over the LEGAL channels): the 6 stops are
  // BGM0, FX0, FX1, FX2, VOICE0, VOICE1 (was ... VOICE2), and each VOICE stop tail-calls SetBgmOriginVol (@T 0x18e1c4):
  // FX slot 1 was just stopped ([+0xfc] = 0 @T 0x18e1ce) and ChFreeSound(2,0) cleared IsPlayingVoice (@T 0x18dc4e), so the
  // VOICE0 stop RELEASES the duck (latch 100 -> stored 100, latch -1 @T 0x18e02c-0x18e034). Old: "the duck latch survives".
  const ops = ctl.callsOf().slice(-8).map((c) => c.op);
  assert.deepEqual(ops, ['soundmode-backup', 'stop', 'stop', 'stop', 'stop', 'stop', 'unduck', 'stop'], 'backup + the 6 legal stops; the VOICE0 stop releases the duck');
  const stops = ctl.callsOf().slice(-7).filter((c) => c.op === 'stop');
  assert.deepEqual(stops.map((c) => [c.bus, c.slot]), [[0, 0], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1]]);
  for (const slots of ctl.channelState()) for (const c of slots) assert.equal(c.id, -1);
  assert.equal(ctl.channelState()[0][0].vol, 100, 'the BGM stored vol is the RESTORED latch (was 70: the duck no longer survives)');
  assert.equal(ctl.channelState()[1][0].vol, 80, 'other stored vols survive the stop-all');
  assert.equal(rec.callsFor('1:2', 'pause').length, 1, 'FX slot 2 is a real channel: ChStopAll stops the UI sound too (was 0)');
  assert.deepEqual(ctl.uiChannelState()[2], { id: -1, loop: false, vol: 100 }, 'the FX2 id cell is freed by its ChStopSound (ChFreeSound @T 0x18dc3e-0x18dc44)');
  assert.equal(ctl.unduckBgm().op, 'unduck-skipped', 'the latch is idle after enter (was: unduck)');
  assert.equal(hex(at(0x168d82, 4)), 'b0f98030', 'ldrsh r3,[r0,#0x80] @0x168d82 — BGM0 id backup read');
  assert.equal(hex(at(0x168d8a, 4)), 'd4f723fc', 'bl ChGetVol @0x168d8a (r6==0: BGM0 vol)');
  assert.equal(hex(at(0x168d96, 4)), 'b2f98630', 'ldrsh r3,[r2,#0x86] @0x168d96 — FX0 id backup read');
  assert.equal(hex(at(0x168d9e, 4)), 'd4f71bff', 'bl ChStopAll @0x168d9e — silence after the snapshot');
}));

test('P6-CE H-CC3: previewSound plays looped at the live BGM opt; silent ids stop+re-volume but never throw', () => withStrictPolicy(() => {
  const rec = makeRetainingElements();
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n), createAudioElement: rec.factory });
  ctl.setBusOption(ROP6_BUS_BGM, 50);
  ctl.enterSoundMode();
  const base = ctl.callsOf().length;
  const played = ctl.previewSound(472);
  assert.equal(played.op, 'play');
  assert.deepEqual([played.bus, played.slot, played.id, played.loop, played.loopOperand, played.volume], [0, 0, 472, true, -1, 50]);
  const seg = ctl.callsOf().slice(base).map((c) => c.op);
  assert.deepEqual(seg, ['stop', 'volume', 'play'], 'ChStopSound(0,0) + ChSetVol(opt) + ChPlaySound(loop -1)');
  assert.equal(ctl.callsOf()[base + 1].target, 50, 'the preview volume is the LIVE BGM option byte (s8 @0x329de)');
  const bgm = rec.byKey.get('bgm');
  assert.equal(bgm.set.loop, true);
  assert.ok(bgm.set.src.includes('audio/s472.mp3'));
  assert.equal(rec.callsFor('bgm', 'play').length, 1);
  // silent ids: the id<0 guard runs NO verbs; engine-rejected ids still ran stop+volume (device order)
  const n0 = ctl.callsOf().length;
  assert.equal(ctl.previewSound(-1).op, 'preview-silent');
  assert.equal(ctl.callsOf().length, n0 + 1, 'guard @0x169ce6-ec returns before any verb');
  for (const [bad, kind] of [[13455, 'sound-id-oob'], [0, 'sound-fileidx0'], [12874, 'download-lane']]) {
    const n1 = ctl.callsOf().length;
    const r = ctl.previewSound(bad);
    assert.equal(r.op, 'preview-silent');
    assert.ok(r.why.includes(kind), `${bad} silences as ${kind}`);
    assert.deepEqual(ctl.callsOf().slice(n1).map((c) => c.op), ['stop', 'volume', 'preview-silent'], 'setvol runs BEFORE the play checks (device order, unlike execute)');
  }
  assert.equal(hex(at(0x169d00, 4)), 'd3f7e6fe', 'bl ChStopSound @0x169d00 — single-slot (0,0), not "all"');
  assert.equal(hex(at(0x169d22, 4)), 'd3f771fd', 'bl ChSetVol @0x169d22');
  assert.equal(hex(at(0x169d3c, 4)), 'd3f7aaff', 'bl ChPlaySound @0x169d3c');
  assert.equal(hex(at(0x169f58, 4)), 'd3f7bafd', 'bl ChStopSound @0x169f58 — OnBtnAction_SoundStop, the CC §7 unread leg');
  assert.equal(hex(at(0x16a002, 4)), 'd3f7e9fd', 'bl ChStopAll @0x16a002 — restore entry');
}));

test('P6-CE H-CC3: stopPreview stops BGM0 only; leaveSoundMode restores BGM (setvol+looped) and FX (looped, no setvol)', () => withStrictPolicy(() => {
  const rec = makeRetainingElements();
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n), createAudioElement: rec.factory });
  ctl.execute({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 472, target: 100, loop: 255, frames: 0 });
  ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 0, id: 255, target: 80, loop: 1, frames: 0 });
  ctl.enterSoundMode();
  ctl.previewSound(472);
  const n1 = ctl.callsOf().length;
  assert.equal(ctl.stopPreview().op, 'stop', 'stop = ChStopSound(0,0) only, no restore');
  assert.equal(ctl.callsOf().length, n1 + 1);
  assert.equal(ctl.channelState()[0][0].id, -1);
  const n2 = ctl.callsOf().length;
  const back = ctl.leaveSoundMode();
  assert.deepEqual(back, { bgmId: 472, bgmVol: 100, fxId: 255 });
  const seg = ctl.callsOf().slice(n2);
  assert.deepEqual(seg.map((c) => c.op), ['stop', 'stop', 'stop', 'stop', 'stop', 'stop', 'volume', 'play', 'play'], 'ChStopAll + BGM setvol/play + FX play');
  const [bgmPlay, fxPlay] = seg.slice(-2);
  assert.deepEqual([bgmPlay.bus, bgmPlay.id, bgmPlay.loop, bgmPlay.loopOperand, bgmPlay.volume], [0, 472, true, -1, 100]);
  assert.deepEqual([fxPlay.bus, fxPlay.slot, fxPlay.id, fxPlay.loop, fxPlay.loopOperand, fxPlay.volume], [1, 0, 255, true, -1, 80], 'FX restores looped with NO setvol (device quirk, mirrored)');
  assert.ok(!seg.some((c) => c.op === 'volume' && c.bus === 1), 'no FX volume leg in the restore');
  assert.equal(rec.byKey.get('1:0').set.loop, true);
  // leave without enter: ctor-inited (-1,0,-1) backup — stops + two skips
  const fresh = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n) });
  fresh.leaveSoundMode();
  assert.deepEqual(fresh.callsOf().map((c) => c.op), ['stop', 'stop', 'stop', 'stop', 'stop', 'stop', 'restore-skip', 'restore-skip']);
  assert.deepEqual(ROP6_SOUNDMODE.ctorInit, { bgmId: -1, bgmVol: 0, fxId: -1 });
  assert.equal(hex(at(0x16a00a, 4)), '002b10db', 'cmp r3,#0 / blt @0x16a00a — the [0x7e8]>=0 restore guard');
  assert.equal(hex(at(0x16a8fc, 4)), 'fff77afb', 'bl __PlayBackupedSound @0x16a8fc — hide-while-mode-3 site');
}));

test('P6-CE H-CF3: SET_03 census + the three settled talk-extras names, each from its guest literal', () => {
  const s = XLSX.sheets.SET_03;
  assert.equal(s.count, ROP6_UI_SOUND_SHEET.count);
  assert.equal(s.stride, ROP6_UI_SOUND_SHEET.stride);
  const rv = new DataView(s.rows.buffer, s.rows.byteOffset, s.rows.byteLength);
  const cell = (r, at, w) => (w === 8 ? rv.getInt8(r * 12 + at) : w === 'u16' ? rv.getUint16(r * 12 + at, true) : rv.getInt16(r * 12 + at, true));
  const seen = new Map(); const dups = []; let empty = 0, filt = 0;
  const slotH = {}; const loopH = {}; const volH = {}; const neg = [];
  for (let r = 0; r < s.count; r++) {
    const name = getRoP6Text(XLSX, rv.getUint32(r * 12, true));
    if (name.length === 0) { empty++; continue; }
    if (name === ROP6_UI_SOUND_SHEET.filter) { filt++; continue; }
    if (seen.has(name)) { dups.push(r); continue; }
    seen.set(name, r);
  }
  assert.equal(empty, 0);
  assert.equal(filt, 0, 'no shipped row is named the "oryStream" filter');
  assert.deepEqual([seen.get('.'), ...dups], [10, 18, 19, 20], 'the 4x "." dup: row 10 wins (std::map first-wins)');
  assert.equal(seen.size, ROP6_UI_SOUND_SHEET.mapped);
  for (let r = 0; r < s.count; r++) { // histograms over ALL rows (dups included, like the sheet)
    const slot = cell(r, 6, 8); const loop = cell(r, 8, 'u16'); const vol = cell(r, 10, 16); const id = cell(r, 4, 16);
    slotH[slot] = (slotH[slot] || 0) + 1; loopH[loop] = (loopH[loop] || 0) + 1; volH[vol] = (volH[vol] || 0) + 1;
    if (id < 0) neg.push(r);
  }
  assert.deepEqual(slotH, { 2: 202, 3: 1 }, 'UI sounds live on the phantom FX slot 2 (+1 slot-3 row)');
  assert.deepEqual(loopH, { 0: 203 }, 'every row is loop 0 -> one-shot via the 0->1 rule');
  assert.deepEqual(volH, { 60: 2, 100: 201 }, 'vol 60 x2 (rows 156/157) + 100 elsewhere');
  assert.deepEqual(neg, [2, 13, 173, 189], 'id<0 rows: silent via the ChPlaySound blt-return');
  // the three settled names: sheet row + guest literal + string bytes
  const pins = [
    [ROP6_UI_SOUNDS.skipOn, 0x15f3a0, false], // add r1,pc @0x15f39c
    [ROP6_UI_SOUNDS.autoToggle, 0x15f5b8, true], // add r1,pc @0x15f5b4
    [ROP6_UI_SOUNDS.itempopShow, 0x18ef66, true], // add r1,pc @0x18ef62
  ];
  for (const [pin, addPc, staged] of pins) {
    const lit = new DataView(BIN.buffer, BIN.byteOffset + pin.literalAt, 4).getUint32(0, true);
    assert.equal(lit, pin.literal, `${pin.name}: literal u32 @0x${pin.literalAt.toString(16)}`);
    assert.equal(addPc + lit, pin.stringAt, `${pin.name}: pc + literal == string address`);
    assert.equal(cstr(pin.stringAt), pin.name, `${pin.name}: NUL-terminated bytes @0x${pin.stringAt.toString(16)}`);
    const r = pin.row;
    assert.equal(getRoP6Text(XLSX, rv.getUint32(r * 12, true)), pin.name);
    assert.deepEqual([cell(r, 4, 16), cell(r, 6, 8), cell(r, 8, 'u16'), cell(r, 10, 16)], [pin.id, pin.slot, pin.loop, pin.vol]);
    if (staged) assert.ok(AUDIO_FILES.has(pin.file), `${pin.name}: ${pin.file} is staged (audible)`);
    else assert.equal(pin.audible, false, `${pin.name}: id -1 is device-silent`);
  }
  assert.equal(hex(at(0x13e0ec, 2)), 'd8b1', 'cbz r0 @0x13e0ec — NULL record returns silently (ui-unknown)');
  assert.equal(hex(at(0x13dc98, 2)), '002a', 'cmp r2,#0 @0x13dc98 — the id<0 silent guard');
  assert.equal(hex(at(0x13dca8, 2)), '39db', 'blt @0x13dca8 — negative ids never reach the media lane');
  assert.equal(hex(at(0x15f386, 2)), '61b1', 'cbz r1 @0x15f386 — SetSkip(0) is silent');
  assert.equal(hex(at(0x15f5a8, 2)), '04b9', 'cbnz r4 @0x15f5a8 — the auto-toggle arg gates only the tick sound');
});

test('P6-CE H-CF3: playUISound — auto ticks on FX2 (a real channel, [p6-AUA]), skip stores-but-silences, unknown is silent, scripts play FX2 too', () => {
  const rec = makeRetainingElements();
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n), createAudioElement: rec.factory });
  ctl.setBusOption(ROP6_BUS_FX, 60);
  const tick = ctl.playUISound('event_press_auto_btn');
  assert.equal(tick.op, 'ui-play');
  assert.deepEqual([tick.id, tick.slot, tick.file, tick.loop, tick.loopOperand, tick.volume], [450, 2, 'audio/s450.mp3', false, 1, 100]);
  // [p6-AUA] pin moved 'stop-void' -> 'stop': FX slot 2 passes ChStopSound's gates (FX gate is slot>2 @T 0x18e148-0x18e15c).
  assert.deepEqual(ctl.callsOf().map((c) => c.op), ['stop', 'ui-volume', 'ui-play'], 'ChStopSound(1,2) is a real stop + ChSetVol store + one-shot play');
  assert.equal(ctl.callsOf()[1].real, 60, 'mix(FX opt 60, vol 100)');
  const ui = rec.byKey.get('1:2');
  assert.equal(ui.set.volume, 0.6);
  assert.equal(ui.set.loop, false);
  assert.ok(ui.set.src.includes('audio/s450.mp3'));
  assert.deepEqual(ctl.uiChannelState()[2], { id: 450, loop: false, vol: 100 });
  assert.ok(!ctl.callsOf().some((c) => c.op === 'duck'), 'bus-1 UI plays never duck');
  const n1 = ctl.callsOf().length;
  const skip = ctl.playUISound('event_press_skip_btn');
  assert.equal(skip.op, 'ui-silent');
  assert.ok(skip.why.includes('id<0'));
  assert.deepEqual(ctl.callsOf().slice(n1).map((c) => c.op), ['stop', 'ui-volume', 'ui-silent'], 'the stop+volume legs run before the silent play check');
  // [p6-AUA] pin moved id 450 -> -1: the real ChStopSound(1,2) frees the FX2 id cell (FX leg tail ChFreeSound @T 0x18e1de ->
  // id cell -1 @T 0x18dc3e-0x18dc44); the silent ChPlaySound (id<0 @T 0x18e31c) writes none.
  assert.deepEqual(ctl.uiChannelState()[2], { id: -1, loop: false, vol: 100 }, 'vol re-stored, id cell freed by the stop (no id write on the silent play)');
  assert.equal(rec.callsFor('1:2', 'play').length, 1, 'skip adds no play call');
  const n2 = ctl.callsOf().length;
  assert.equal(ctl.playUISound('nope-missing').op, 'ui-unknown');
  assert.equal(ctl.callsOf().length, n2 + 1, 'unknown names log one record and touch nothing');
  const pop = ctl.playUISound('popup_item_show');
  assert.deepEqual([pop.op, pop.id, pop.file], ['ui-play', 449, 'audio/s449.mp3']);
  // [p6-AUA] pin moved 'play-refused' -> 'play': the script path plays FX slot 2 too (EvtPlaySound's FX gate is slot>2 @T 0x18e5ee-0x18e606)
  assert.equal(ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 2, id: 450, target: 100, loop: 1, frames: 0 }).op, 'play', 'the SCRIPT path plays FX slot 2 (78 shipped commands)');
  assert.equal(ctl.execute({ k: 'EvtPlaySound', bus: 1, slot: 3, id: 450, target: 100, loop: 1, frames: 0 }).op, 'play-refused', 'FX slot 3 stays refused (the lone shipped slot-3 command)');
});

test('P6-CE H-CF3: stopChannel mirrors ChStopSound validation — skip cuts VOICE0, illegal slots void ([p6-AUA] FX3/VOICE2), untouched slots stay element-free', () => {
  const rec = makeRetainingElements();
  const ctl = createRoP6AudioController({ tables: XLSX, soundExists: (n) => AUDIO_FILES.has(n), createAudioElement: rec.factory });
  ctl.execute({ k: 'EvtPlaySound', bus: 2, slot: 0, id: 472, target: 100, loop: 1, frames: 0 });
  assert.equal(rec.callsFor('2:0', 'play').length, 1);
  assert.deepEqual(ctl.stopChannel(2, 0), { op: 'stop', bus: 2, slot: 0 }, "skip's ChStopSound(2,0) VOICE cut @0x15f38a-94");
  assert.equal(ctl.channelState()[2][0].id, -1);
  assert.equal(rec.callsFor('2:0', 'pause').length, 1);
  // [p6-AUA] pin moved 'stop-void' -> 'stop' for FX slot 2 (ChStopSound's FX gate is slot>2 @T 0x18e148-0x18e15c); slot 3 voids
  assert.equal(ctl.stopChannel(1, 2).op, 'stop', 'FX slot 2 is a real channel: the UI stop leg stops it');
  assert.equal(ctl.stopChannel(1, 3).op, 'stop-void', 'FX slot 3 returns silently (bne @T 0x18e15c)');
  assert.equal(ctl.stopChannel(2, 2).op, 'stop-void', 'VOICE slot 2 returns silently (@T 0x18e15e-0x18e172)');
  assert.equal(ctl.stopChannel(0, 9).op, 'stop-void');
  assert.equal(ctl.stopChannel(-1, 0).op, 'stop-void', 'negative args return silently too (orrs/bmi @0x13dad0-de)');
  assert.ok(!rec.byKey.has('1:1'), 'no element created yet for FX slot 1');
  assert.equal(ctl.stopChannel(1, 1).op, 'stop');
  assert.ok(!rec.byKey.has('1:1'), 'stopping a NULL-object slot creates no element (cbz @0x13db2e)');
});
});

// --- tests/rop6-backlog.test.js ---
await __suiteDescribe("rop6-backlog", async () => {
/**
 * RoP6 (회색도시 2) BackLog screen (gap G6) — in-block dialogue history.
 * Real ev.backlog lines from block 2009 through the real session, real
 * SET_13 names, real form-29 bytes; every behaviour cites the guest binary
 * (see src/ui/rop6/backlog.js + the CB record).
 * Run: node --test tests/rop6-backlog.test.js
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A6 = path.join(ROOT, 'public', 'assets6');
const BIN = path.join(ROOT, '.analysis', 'rop6', 'native', 'assets', 'guest', 'libmyst2.original.4a6c17d3.arm32');
const T = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'))));
const B = fs.readFileSync(BIN);

// ---- minimal ELF32 reader (the rop6-vm.test.js idiom) ----
const phoff = B.readUInt32LE(0x1c);
const SEGS = [];
for (let i = 0, n = B.readUInt16LE(0x2c); i < n; i += 1) {
  const e = phoff + i * B.readUInt16LE(0x2a);
  if (B.readUInt32LE(e) !== 1) continue;
  SEGS.push({ v: B.readUInt32LE(e + 8), o: B.readUInt32LE(e + 4), m: B.readUInt32LE(e + 16) });
}
const offOf = (va) => {
  for (const s of SEGS) if (s.v <= va && va < s.v + s.m) return s.o + (va - s.v);
  throw new Error(`vaddr 0x${va.toString(16)} in no PT_LOAD`);
};
const u16 = (va) => B.readUInt16LE(offOf(va));

// ---- the loop's REAL ev.backlog on block 2009 (34 op64 print lines) ----
function realBacklog2009() {
  const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'script000.png', 'container.bin')));
  const decoded = parseRoP6ScriptFile(bytes, { decompress: (p) => decompressLzmaAlone(p) });
  const chunks = rop6ChunksFromDecode(decoded);
  void parseRoP6Script;
  const sess = createRoP6Session({ chunks });
  sess.fireBlock(2009);
  // Non-verdict releases mirror regen-reachability.mjs releaseVerb ('delay' is
  // tick-driven; verdict/net kinds never appear on block 2009).
  const verbs = {
    text: 'advanceText', printpopup: 'resolvePrintPopup', itempop: 'closePopup', mono: 'resolveMono',
    field: 'resolveField', fieldzoom: 'resolveField', camera: 'resolveCamera', camera2: 'resolveCamera',
    obj: 'resolveObj', fadestate: 'resolveFade', effect: 'resolveEffect', cover: 'resolveCover',
    effwait: 'resolveEffWait', staff: 'resolveStaff', cutin: 'resolveCutIn', talk: 'resolveTalk',
    goal: 'resolveGoal', flashlight: 'resolveFlashLight',
  };
  // The loop clears the log where the device does (H-CB2 live: op72/73, op3,
  // fireBlock). Block 2009's scene-ending op73 wipes the 34 lines at the last
  // tick, so read the log at its peak — the fullest log the device would show.
  let peak = [];
  for (let i = 0; i < 6000; i += 1) {
    const st = sess.tick(1000 + i * 16);
    for (const w of st.waits || []) {
      if (w === 'choice') sess.answerChoice(0); // a PLAYER tap
      else if (verbs[w]) sess[verbs[w]]();
    }
    const snap = sess.vmPrintState().backlog; // frozen copies — safe to keep
    if (snap.length > peak.length) peak = snap;
    if (st.status === 'done' || st.status === 'seam' || st.status === 'refused') break;
  }
  return { peak, final: sess.vmPrintState().backlog };
}
let D2009 = null;
const drive2009 = () => (D2009 ??= realBacklog2009());
const backlog2009 = () => drive2009().peak;

const ffds = (s) => [...s].filter((ch) => ch === '\uFFFD').length;

function makeCtx(w = 1280, h = 768) {
  const ink = new Uint8Array(w * h);
  return {
    ink, texts: [],
    setFill() {},
    fillRect(x, y, rw, rh) {
      const x0 = Math.max(0, Math.trunc(x));
      const y0 = Math.max(0, Math.trunc(y));
      const x1 = Math.min(w, Math.ceil(x + rw));
      const y1 = Math.min(h, Math.ceil(y + rh));
      for (let yy = y0; yy < y1; yy += 1) for (let xx = x0; xx < x1; xx += 1) ink[yy * w + xx] = 1;
    },
    text(str, x, y, rw, rh) {
      this.texts.push(String(str));
      this.fillRect(x, y, Math.min(rw, 60), Math.min(rh, 12));
    },
    drawImage(art, x, y, rw, rh) { this.fillRect(x, y, rw, rh); void art; },
  };
}
const inkPx = (ctx) => ctx.ink.reduce((a, b) => a + b, 0);

test('rop6 backlog: guest record bytes pinned (stLogData + voice gate)', () => {
  assert.equal(u16(0x15d176), 0x201c, 'movs r0,#0x1c — operator new(28) @0x15d176');
  assert.equal(u16(0x15d18a), 0x8005, 'strh r5,[r0] — speaker s16 at +0 @0x15d18a');
  assert.equal(u16(0x15d196), 0xf8a4, 'strh.w r8,[r4,#2] — voice s16 at +2 @0x15d196');
  assert.equal(u16(0x15d5e2), 0x2b00, 'cmp r3,#0 — voice>=0 gate @0x15d5e2');
  assert.equal(u16(0x15d5e4), 0xdb2f, 'blt (voice<0 -> return) @0x15d5e4');
});

test('rop6 backlog: block 2009 logs 34 real lines; screen opens at the bottom', () => {
  const bl = backlog2009();
  assert.equal(bl.length, 34);
  assert.equal(drive2009().final.length, 0, 'scene-ending op73 clears via Reset @0x15d1f8 (H-CB2 live, H-AS6a)');
  let hangul = 0;
  for (const e of bl) {
    assert.ok(Number.isInteger(e.speaker) && Number.isInteger(e.voice));
    assert.ok(e.text.length > 0 && ffds(e.text) === 0);
    if ([...e.text].some((ch) => { const c = ch.codePointAt(0); return c >= 0xac00 && c <= 0xd7a3; })) hangul += 1;
  }
  assert.ok(hangul > 20, `Hangul lines ${hangul}`);
  const scr = mountRoP6BacklogScreen({ tables: T, lines: bl });
  const rows = scr.rows();
  assert.equal(rows.length, 34);
  assert.ok(scr.totalLines() >= 34); // +1 name header per speaker>=0 line @0x15d6e4-8e
  assert.ok(scr.maxScroll() > 0, '34 lines overflow the 662px area');
  assert.equal(scr.scroll(), scr.maxScroll()); // opens at total-1 @0x15d7a2-ae
  const w = scr.window();
  assert.equal(w.last, scr.totalLines() - 1); // the tail (latest line) is visible
});

test('rop6 backlog: speaker names resolve from SET_13; oob refuses by name', () => {
  const bl = backlog2009();
  const scr = mountRoP6BacklogScreen({ tables: T, lines: bl });
  const s13 = T.sheets.SET_13;
  assert.equal(s13.count, 59);
  let named = 0;
  for (let i = 0; i < bl.length; i += 1) {
    const { name, refusal } = scr.nameOf(i);
    if (bl[i].speaker >= 0 && bl[i].speaker < 59) {
      assert.ok(name && name.length > 0 && !refusal, `row ${i} named`);
      assert.equal(ffds(name), 0);
      named += 1;
    }
  }
  assert.ok(named > 0, 'at least one real speaker name resolved');
  const dv = new DataView(s13.rows.buffer, s13.rows.byteOffset, s13.rows.byteLength);
  assert.equal(scr.nameOf(0).name, bl[0].speaker >= 0 ? getRoP6Text(T, dv.getUint32(bl[0].speaker * s13.stride, true)) : null);
  const oob = mountRoP6BacklogScreen({ tables: T, lines: [{ speaker: 9999, voice: 1, text: 'x' }] });
  assert.deepEqual(oob.nameOf(0), { name: '???', refusal: null }); // fixed literal @0x7b10c8 (@0x15db8e leg)
  assert.deepEqual(oob.nameOf(7), { name: null, refusal: 'rop6-backlog-row-oob' });
  const lit = [0, 1, 2, 3].map((i) => B[offOf(0x7b10c8) + i]); // the literal's bytes
  assert.deepEqual(lit, [0x3f, 0x3f, 0x3f, 0x00]);
});

test('rop6 backlog: CheckSameCharacter rule (EventChar @0x161418) incl. -1 guards', () => {
  assert.equal(rop6BacklogSameCharacter(-1, 5), false); // `cbnz r3 -> 0` @0x161432
  assert.equal(rop6BacklogSameCharacter(5, -1), false);
  assert.equal(rop6BacklogSameCharacter(101, 201), true); // %100 classes @0x161434-5c
  assert.equal(rop6BacklogSameCharacter(101, 202), false);
  assert.equal(rop6BacklogNameColor(101, 201), ROP6_BACKLOG_COLOR_SAME); // @0x163dc0
  assert.equal(rop6BacklogNameColor(101, 202), ROP6_BACKLOG_COLOR_OTHER); // @0x163dba
  assert.equal(rop6BacklogNameColor(-1, 201), ROP6_BACKLOG_COLOR_OTHER); // narration via op64
  // Mono entries carry the loop-tagged SAME colour (SetMono @0x163a1c), NOT the rule.
  const mono = mountRoP6BacklogScreen({ tables: T, lines: [{ speaker: -1, voice: -1, text: 'mono', color: ROP6_BACKLOG_COLOR_SAME }] });
  assert.equal(mono.rows()[0].color, ROP6_BACKLOG_COLOR_SAME);
  assert.equal(mono.rows()[0].hasVoice, false); // voice<0: no button @0x15d5e2-84
  assert.equal(mono.rows()[0].height, mono.rows()[0].textLines); // no name header @0x15d6e4
});

test('rop6 backlog: voice taps replay the line id; close dismisses', () => {
  const bl = backlog2009();
  const voicedIdx = bl.findIndex((e) => e.voice >= 0);
  assert.ok(voicedIdx >= 0, 'block 2009 has voiced lines (op64 s16@+10)');
  const scr = mountRoP6BacklogScreen({ tables: T, lines: bl });
  scr.scrollToBottom();
  const c = ROP6_BACKLOG_RECTS.contents;
  const rows = scr.paintRows();
  const v = rows.find((r) => r.voiceRect && r.voiceRect.y >= c.y && r.voiceRect.y + 50 < c.y + c.h);
  assert.ok(v && v.voiceRect, 'visible voiced line in contents viewport has a button rect');
  const tap = scr.tap(v.voiceRect.x + 50, v.voiceRect.y + 50);
  assert.equal(tap.kind, 'replay-voice'); // OnAction_LogDataVoiceBtn @0x15da19
  assert.equal(tap.voice, bl[v.index].voice); // ChPlaySound(2,voice,0,1) @0x13dc94
  // A voiceless line never replays (the @0x15da2e-32 no-op leg).
  const plain = mountRoP6BacklogScreen({ tables: T, lines: [{ speaker: 3, voice: -1, text: 'quiet' }] });
  assert.equal(plain.rows()[0].hasVoice, false);
  assert.equal(plain.tap(plain.paintRows()[0].bodyRect.x + 5, plain.paintRows()[0].bodyRect.y + 5).kind, 'none');
  // Close bar (bottom): touch (482,703,393,65) over visual (552,705,258,63).
  assert.deepEqual(ROP6_BACKLOG_RECTS.closeTouch, { x: 482, y: 703, w: 393, h: 65 });
  const cc = scr.tap(600, 730);
  assert.equal(cc.kind, 'close'); // CloseBtn @0x15d825 -> ... -> SetDead @0x1be43c
  assert.equal(scr.tap(640, 384).kind, 'none');
});

test('rop6 backlog: drag scroll clamps 0..max; paint inks rules/names/bodies/voices', () => {
  const bl = backlog2009();
  const scr = mountRoP6BacklogScreen({ tables: T, lines: bl });
  assert.deepEqual(scr.dragBy(NaN), { kind: 'none', refusal: 'rop6-backlog-drag-nan' });
  scr.dragBy(-100000);
  assert.equal(scr.scroll(), 0); // SetMaxLine clamp @0x19d15c
  scr.dragBy(100000);
  assert.equal(scr.scroll(), scr.maxScroll());
  const plan = planRoP6Backlog(scr);
  assert.ok(plan.rules.length >= 10, `rule rows every 60px (${plan.rules.length})`); // __DrawLine loop @0x15dce8-f0
  assert.ok(plan.rules.every((r) => r.set === 0x146));
  assert.ok(plan.rows.length > 0);
  const ctx = makeCtx();
  const res = paintRoP6Backlog(ctx, plan);
  assert.ok(res.texts > 0 && res.voices > 0 && res.rules === plan.rules.length);
  assert.ok(inkPx(ctx) > 20000, `ink landed (${inkPx(ctx)} px)`);
  assert.ok(ctx.texts.some((t) => t.length > 4));
  const sctx = makeCtx();
  const sb = paintRoP6BacklogScrollbar(sctx, scr);
  assert.ok(sb.thumb && sb.thumb.h >= 20 && sb.thumb.h < ROP6_BACKLOG_RECTS.scrollBody.h);
  // Empty log: no texts, no voices — a blank buffer FAILS the ink bar.
  const empty = mountRoP6BacklogScreen({ tables: T, lines: [] });
  assert.equal(empty.totalLines(), 0);
  assert.deepEqual(paintRoP6BacklogScrollbar(makeCtx(), empty), { thumb: null });
  const ectx = makeCtx();
  const eres = paintRoP6Backlog(ectx, planRoP6Backlog(empty));
  assert.equal(eres.texts, 0);
  assert.equal(eres.voices, 0);
  assert.ok(inkPx(ectx) < inkPx(ctx), 'empty log paints strictly less ink');
});

// [p6-VPF] F6: host art suppresses the voice fills (the host paints 326:7).
test('rop6 backlog VPF: voice art probe routes fills vs drawImage', () => {
  const bl = backlog2009();
  const scr = mountRoP6BacklogScreen({ tables: T, lines: bl });
  const plan = planRoP6Backlog(scr);
  assert.ok(plan.rows.some((r) => r.voiceRect), 'fixture rows carry voice buttons');
  // No probe: legacy fills (a blank buffer still fails).
  const fctx = makeCtx();
  const fres = paintRoP6Backlog(fctx, plan);
  assert.ok(fres.voicesFill === fres.voices && fres.voicesFill > 0 && fres.voicesArt === 0);
  // Probe set: no voice fills; one drawImage per voice rect.
  const draws = [];
  const actx = makeCtx();
  actx.drawImage = (img, x, y, w, h) => { draws.push([x, y, w, h]); };
  const ares = paintRoP6Backlog(actx, plan, { voice: () => ({}) });
  assert.ok(ares.voicesArt === ares.voices && ares.voicesArt > 0 && ares.voicesFill === 0);
  assert.equal(draws.length, ares.voices);
  assert.ok(draws.every((d) => d[2] === 72 && d[3] === 72), 'native 72x72 clones');
  // Throwing probe: fills survive (never blank, never throw).
  const tres = paintRoP6Backlog(makeCtx(), plan, { voice: () => { throw new Error('x'); } });
  assert.ok(tres.voicesFill === tres.voices && tres.voicesFill > 0);
});

test('rop6 backlog: tree adjust reproduces the baked runtime rects from form-29 bytes', () => {
  const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_28.bin')));
  const form = parseRoP6Form(bytes, { formIndex: 28 });
  const adj = rop6AdjustFormTree(form, bytes);
  const at = (off) => {
    const r = adj.get(off);
    return { x: r.x, y: r.y, w: r.w, h: r.h };
  };
  assert.deepEqual(at(160), { ...ROP6_BACKLOG_RECTS.contents }); // 0x00
  assert.deepEqual(at(228), { ...ROP6_BACKLOG_RECTS.scrollBase }); // 0x80 right
  assert.deepEqual(at(332), { ...ROP6_BACKLOG_RECTS.scrollBody }); // 0x01 h-fill, r7=9
  assert.deepEqual(at(304), { x: 1232, y: 21, w: 34, h: 10 }); // top cap
  assert.deepEqual(at(400), { x: 1232, y: 673, w: 34, h: 10 }); // bottom cap
  assert.deepEqual(at(548), { ...ROP6_BACKLOG_RECTS.closeTouch }); // 0x08 bottom
});
});

// --- tests/rop6-boot-perf.test.js ---
await __suiteDescribe("rop6-boot-perf", async () => {
  const parseFttContainer = parseContainer;
  const decodeFttEntry = decodeEntry;
// [p6-PH2] PH2 boot reality (record .analysis/rop6/audit/PH2-boot-reality.md):
// (a) the storage-denied fallback, (b) the decode worker protocol + its
// main-thread fallback, (c) the cold-boot loader order (Range child reads,
// one shared container store, title first / the rest in the background).
// Pure node: no browser. Real staged bytes are read from public/assets6
// (READ-ONLY) where a byte claim needs them.


// ---------------------------------------------------------------------------
// (a) storage denied -> in-memory store + notice
// ---------------------------------------------------------------------------

const domErr = (name) => Object.assign(new Error(name), { name });

function realishStore(init = {}, { failWrite = null } = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { if (failWrite) throw domErr(failWrite); m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
    clear: () => m.clear(),
    _m: m,
  };
}

test('PH2 storage: the memory store keeps Web Storage semantics (strings, null for missing, key order, length, clear)', () => {
  const s = createRoP6MemoryStorage();
  assert.equal(s.getItem('a'), null);
  s.setItem('a', 1);
  s.setItem('b', { toString: () => 'B' });
  assert.equal(s.getItem('a'), '1');
  assert.equal(s.getItem('b'), 'B');
  assert.equal(s.length, 2);
  assert.equal(s.key(0), 'a');
  assert.equal(s.key(1), 'b');
  assert.equal(s.key(2), null);
  s.removeItem('a');
  assert.equal(s.length, 1);
  assert.equal(s.key(0), 'b');
  s.clear();
  assert.equal(s.length, 0);
  assert.equal(s.rop6Ph2Memory, true);
});

test('PH2 storage: the probe names every failure class and never throws', () => {
  const denied = { get localStorage() { throw domErr('SecurityError'); } };
  assert.deepEqual(
    { ok: rop6Ph2ProbeStorage(denied).ok, kind: rop6Ph2ProbeStorage(denied).kind, reason: rop6Ph2ProbeStorage(denied).reason },
    { ok: false, kind: 'denied', reason: 'denied:SecurityError' },
  );
  assert.equal(rop6Ph2ProbeStorage({ localStorage: null }).kind, 'null');
  assert.equal(rop6Ph2ProbeStorage({ localStorage: { nope: 1 } }).reason, 'not-a-store');
  const readThrows = { localStorage: { getItem() { throw domErr('SecurityError'); }, setItem() {} } };
  assert.equal(rop6Ph2ProbeStorage(readThrows).kind, 'read');
  const quota = rop6Ph2ProbeStorage({ localStorage: realishStore({}, { failWrite: 'QuotaExceededError' }) });
  assert.equal(quota.kind, 'quota');
  assert.ok(quota.readable, 'a readable-but-unwritable store is kept to seed the memory copy');
  assert.equal(rop6Ph2ProbeStorage({ localStorage: realishStore({}, { failWrite: 'InvalidStateError' }) }).kind, 'write');
  const ok = realishStore();
  const p = rop6Ph2ProbeStorage({ localStorage: ok });
  assert.equal(p.ok, true);
  assert.equal(ok._m.has(ROP6_PH2_STORAGE_PROBE_KEY), false, 'the probe key is removed again');
  assert.equal(rop6Ph2IsQuotaError({ name: 'QuotaExceededError' }), true);
  assert.equal(rop6Ph2IsQuotaError({ code: 22 }), true);
  assert.equal(rop6Ph2IsQuotaError({ name: 'SecurityError' }), false);
});

test('PH2 storage: a denied store is replaced by the memory store on the window, and a real save round-trips through it', () => {
  const win = {};
  Object.defineProperty(win, 'localStorage', { configurable: true, enumerable: true, get() { throw domErr('SecurityError'); } });
  const r = rop6Ph2EnsureStorage({ win });
  assert.equal(r.mode, 'memory');
  assert.equal(r.reason, 'denied:SecurityError');
  assert.equal(win.localStorage, r.store, 'window.localStorage now answers the memory store');
  assert.equal(typeof win.localStorage, 'object');
  assert.equal(rop6Ph2EnsureStorage({ win }), r, 'idempotent per window');
  // the real envelope writer/reader (save.js) work unchanged against it
  const gs = createRoP6GameSwitch({ charCount: 59, profileCount: 597 });
  gs.epiNum = 3;
  const vm = new TextEncoder().encode(JSON.stringify({ block: 21000, frame: 0 }));
  writeRoP6Save(win.localStorage, gs, vm, 1234);
  const back = readRoP6Save(win.localStorage);
  assert.ok(back.gs, 'the saved switch store reads back');
  assert.equal(back.gs.epiNum, 3);
  assert.equal(JSON.parse(new TextDecoder().decode(back.vm)).block, 21000);
});

test('PH2 storage: a null store and a zero-quota store fall back too; a working store is left alone', () => {
  const nullWin = { localStorage: null };
  Object.defineProperty(nullWin, 'localStorage', { configurable: true, value: null, writable: true });
  const n = rop6Ph2EnsureStorage({ win: nullWin });
  assert.equal(n.mode, 'memory');
  assert.equal(n.kind, 'null');
  // zero quota with an existing save: the save is still readable (seeded), new writes land in memory
  const legacy = realishStore({ 'roomofprey6.pos': '{"block":4000}', other: 'x' }, { failWrite: 'QuotaExceededError' });
  const qWin = {};
  Object.defineProperty(qWin, 'localStorage', { configurable: true, get: () => legacy });
  const q = rop6Ph2EnsureStorage({ win: qWin });
  assert.equal(q.mode, 'memory');
  assert.equal(q.kind, 'quota');
  assert.equal(qWin.localStorage.getItem('roomofprey6.pos'), '{"block":4000}', 'the old save survives into the memory copy');
  qWin.localStorage.setItem('roomofprey6.pos', '{"block":8047}');
  assert.equal(qWin.localStorage.getItem('roomofprey6.pos'), '{"block":8047}');
  // a working store: untouched
  const good = realishStore({ k: 'v' });
  const gWin = {};
  Object.defineProperty(gWin, 'localStorage', { configurable: true, get: () => good });
  const g = rop6Ph2EnsureStorage({ win: gWin });
  assert.equal(g.mode, 'local');
  assert.equal(gWin.localStorage, good);
});

test('PH2 storage: a window that refuses the redefinition is reported, never thrown', () => {
  const win = {};
  Object.defineProperty(win, 'localStorage', { configurable: false, get() { throw domErr('SecurityError'); } });
  const r = rop6Ph2EnsureStorage({ win });
  assert.equal(r.mode, 'unavailable');
  assert.match(r.reason, /denied:SecurityError:redefine-refused/);
});

test('PH2 storage: the notice shows on every non-play screen, for the first seconds of play and briefly after an in-memory save', () => {
  const v = (o) => rop6Ph2NoticeVisible({ mode: 'memory', ...o });
  assert.equal(rop6Ph2NoticeVisible({ mode: 'local', state: 'title' }), false);
  for (const state of ['boot', 'title', 'screenrate', 'mainmenu', 'episode', 'refused']) assert.equal(v({ state }), true, state);
  assert.equal(v({ state: 'play', playSinceMs: 0 }), true);
  assert.equal(v({ state: 'play', playSinceMs: ROP6_PH2_NOTICE_PLAY_MS - 1 }), true);
  assert.equal(v({ state: 'play', playSinceMs: ROP6_PH2_NOTICE_PLAY_MS }), false);
  assert.equal(v({ state: 'play', playSinceMs: 60000, saveSinceMs: ROP6_PH2_NOTICE_SAVE_MS - 1 }), true);
  assert.equal(v({ state: 'play', playSinceMs: 60000, saveSinceMs: ROP6_PH2_NOTICE_SAVE_MS }), false);
  assert.equal(rop6Ph2NoticeVisible({ mode: 'unavailable', state: 'title' }), true);
});

function fakeDom() {
  const els = new Map();
  const mk = (tag) => {
    const attrs = new Map();
    const el = {
      tagName: tag.toUpperCase(), id: '', style: { cssText: '' }, textContent: '', children: [], parentElement: null, dataset: {},
      setAttribute(k, val) { attrs.set(k, String(val)); }, getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      appendChild(c) { this.children.push(c); c.parentElement = this; if (c.id) els.set(c.id, c); return c; },
    };
    return el;
  };
  const doc = { createElement: mk, getElementById: (id) => els.get(id) ?? null, defaultView: {} };
  const wrap = mk('div');
  const canvas = mk('canvas');
  wrap.appendChild(canvas);
  return { doc, wrap, canvas };
}

test('PH2 storage: the notice mounts over the frame with pointer-events none (it never eats a canvas touch) and follows the oracle', () => {
  const { doc, wrap, canvas } = fakeDom();
  let t = 0;
  canvas.dataset.rop6State = 'title';
  const n = rop6Ph2MountStorageNotice({ doc, canvas, storage: { mode: 'memory' }, now: () => t });
  assert.ok(n.el, 'mounted');
  assert.equal(wrap.children.includes(n.el), true, 'inside the frame wrap (position:relative)');
  assert.match(n.el.style.cssText, /pointer-events:none/);
  assert.equal(n.el.textContent, ROP6_PH2_STORAGE_NOTICE);
  assert.equal(canvas.dataset.rop6Ph2Notice, 'shown');
  canvas.dataset.rop6State = 'play';
  assert.equal(n.update(), true, 'entering play: still shown');
  t += ROP6_PH2_NOTICE_PLAY_MS + 1;
  assert.equal(n.update(), false, 'hidden after the play window');
  assert.equal(canvas.dataset.rop6Ph2Notice, 'hidden');
  canvas.dataset.rop6Save = 'saved:21000';
  assert.equal(n.update(), true, 'an in-memory autosave re-shows it');
  t += ROP6_PH2_NOTICE_SAVE_MS + 1;
  assert.equal(n.update(), false);
  n.stop();
  // a working store mounts nothing
  const d2 = fakeDom();
  assert.equal(rop6Ph2MountStorageNotice({ doc: d2.doc, canvas: d2.canvas, storage: { mode: 'local' } }).el, null);
});

// ---------------------------------------------------------------------------
// shared fixtures: the staged pack-6 bytes (READ-ONLY) and a fake HTTP host
// ---------------------------------------------------------------------------

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const A6 = path.join(ROOT, 'public', 'assets6');
const fileBytes = (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
const fileJson = (rel) => JSON.parse(fs.readFileSync(path.join(A6, rel), 'utf8'));
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

/** A static host over public/assets6: honours one `bytes=a-b` Range with 206 + Content-Range (or ignores it: 200 whole). */
function fakeHost({ honorRange = true, totalSkew = 0, log = [] } = {}) {
  const fetchImpl = async (url, init) => {
    const rel = decodeURIComponent(new URL(url).pathname.replace(/^\/assets6\//, ''));
    const all = fileBytes(rel);
    const range = init && init.headers ? init.headers.Range : null;
    log.push({ rel, range });
    if (honorRange && range) {
      const m = /^bytes=(\d+)-(\d+)$/.exec(range);
      const a = Number(m[1]);
      const b = Math.min(Number(m[2]), all.length - 1);
      const body = all.slice(a, b + 1);
      const headers = new Map([['content-range', `bytes ${a}-${b}/${all.length + totalSkew}`]]);
      return { status: 206, headers, arrayBuffer: async () => body.buffer };
    }
    return { status: 200, headers: new Map(), arrayBuffer: async () => all.slice().buffer };
  };
  return { fetchImpl, log };
}

/** The image index (image.png /0 mappings + /1 infos), read the legacy way. */
function readIndex() {
  const bytes = fileBytes('containers/image.png');
  const parsed = parseFttContainer(bytes, { name: 'image.png' });
  const kid = (p) => decodeFttEntry(bytes, parsed.entries.find((e) => e.path === p), { name: 'image.png' }).data;
  const mappings = parseImageMappings(kid('/0'));
  const { sets } = parseImageInfos(kid('/1'), mappings.count);
  return { mappings, sets: new Map(sets.map((s) => [s.index, s])) };
}

// ---------------------------------------------------------------------------
// (b) the decode worker: same readers, a span framed alone, a protocol
// ---------------------------------------------------------------------------

test('PH2 decode: every child of a real container, framed alone from its span, decodes byte-identically to the whole-container read', () => {
  const name = 'image09.png';
  const whole = fileBytes(`containers/${name}`);
  const parsed = parseFttContainer(whole, { name });
  const files = [];
  const walk = (l) => { for (const e of l) { if (e.file) files.push(e); else if (e.children) walk(e.children); } };
  walk(parsed.entries);
  assert.ok(files.length >= 2, `${name} has children (${files.length})`);
  for (const e of files) {
    const ref = decodeFttEntry(whole, e, { name });
    // the span a Range read hands over: the tiled span + the 8-byte read slack (never past EOF)
    const span = whole.subarray(e.offset, Math.min(whole.length, e.offset + e.spanBytes + ROP6_PH2_SPAN_SLACK));
    const got = rop6DecodeChildSpan(span, name);
    assert.equal(got.data.length, ref.data.length, `${e.path} outSize`);
    assert.equal(Buffer.compare(Buffer.from(got.data), Buffer.from(ref.data)), 0, `${e.path} bytes`);
    assert.equal(got.codec, ref.codec);
    assert.deepEqual(got.checksum, ref.checksum, `${e.path} the fold is verified on the same payload bytes`);
  }
  // the framing is a one-child container the shipped parser accepts as-is
  const syn = rop6FrameChildSpan(new Uint8Array([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
  assert.equal(parseFttContainer(syn, { name: 'syn' }).entries.length, 1);
});

test('PH2 decode: the 4 KiB head read finds exactly the root child spans of the whole-container parse (title container image46.png)', () => {
  const whole = fileBytes('containers/image46.png');
  const head = rop6Ph2ParseHead(whole.subarray(0, ROP6_PH2_HEAD_BYTES), whole.length);
  const parsed = parseFttContainer(whole, { name: 'image46.png' });
  assert.ok(head, 'the head frames');
  assert.equal(head.count, parsed.entries.length);
  for (let i = 0; i < head.count; i += 1) {
    const e = parsed.entries[i];
    const start = head.base + head.offsets[i];
    const end = i + 1 < head.count ? head.base + head.offsets[i + 1] : whole.length;
    assert.equal(start, e.offset, `/${i} offset`);
    assert.equal(end - start, e.spanBytes, `/${i} span`);
  }
  // the title's art child (set 463 -> image46 /3) is 2,748,156 B at 330,760 of the 7,080,208-B file
  // (PH1's 7,080,441 is the WIRE size: + the response headers)
  assert.equal(whole.length, 7080208);
  assert.deepEqual([parsed.entries[3].offset, parsed.entries[3].spanBytes], [330760, 2748156]);
  assert.equal(rop6Ph2ParseHead(whole.subarray(0, 14), whole.length), null, 'a head that does not cover the table is refused (the whole-file reader names it)');
});

test('PH2 decode: the core protocol answers child/image/alone/drop/stats by id; errors keep their name; an evicted child says so', () => {
  const core = createRoP6DecodeCore();
  assert.deepEqual(core.handle({ id: 7, op: 'ping' }).message, { id: 7, ok: true, protocol: ROP6_DECODE_PROTOCOL });
  const bad = core.handle({ id: 8, op: 'nope' }).message;
  assert.equal(bad.ok, false);
  assert.equal(bad.error.name, 'Rop6DecodeError');
  const miss = core.handle({ id: 9, op: 'image', key: 'x', info: {}, offset: 0, byteLength: 0 }).message;
  assert.equal(miss.error.name, 'Rop6DecodeEvicted');
  // a real set out of image09.png: child decode in the core, one image out of it == the legacy decode
  const { mappings, sets } = readIndex();
  let set = null;
  let src = null;
  for (const s of sets.values()) {
    const p = setPixelSource(mappings, s.index);
    if (p.file === 'image09.png' && s.images.length) { set = s; src = p; break; }
  }
  assert.ok(set, 'a set lives in image09.png');
  const whole = fileBytes('containers/image09.png');
  const e = parseFttContainer(whole, { name: 'image09.png' }).entries.find((x) => x.path === `/${src.sub}`);
  const ref = decodeFttEntry(whole, e, { name: 'image09.png' }).data;
  const span = whole.subarray(e.offset, Math.min(whole.length, e.offset + e.spanBytes + ROP6_PH2_SPAN_SLACK));
  const key = `image09.png/${src.sub}`;
  const c = core.handle({ id: 10, op: 'child', key, name: 'image09.png', span }).message;
  assert.equal(c.ok, true);
  assert.equal(c.outSize, ref.length);
  assert.equal(c.data, undefined, 'without `want` the child stays in the core');
  const split = splitSetPixels(set, ref.length);
  const pl = split.placements[0];
  const info = set.images[pl.imageIndex];
  const im = core.handle({ id: 11, op: 'image', key, info, offset: pl.offset, byteLength: pl.byteLength, atlasBit12: false });
  const want = decodeImageRgba(info, ref.subarray(pl.offset, pl.offset + pl.byteLength), { atlasBit12: false });
  assert.equal(im.message.width, want.width);
  assert.equal(Buffer.compare(Buffer.from(im.message.rgba), Buffer.from(want.rgba)), 0, 'RGBA identical');
  assert.deepEqual(im.transfer, [im.message.rgba.buffer], 'the RGBA buffer is handed over (transferable), never a view of the child');
  // LZMA-alone payloads (the xlsx tables) == decompressLzmaAlone
  const xlsx = fileBytes('blobs/xlsx.png/container.bin');
  const pays = rop6Ph2XlsxPayloads(xlsx);
  assert.ok(pays.length >= 2, `xlsx LZMA leaves (${pays.length})`);
  const al = core.handle({ id: 12, op: 'alone', items: pays.slice(0, 3).map((b, i) => ({ key: i, bytes: b })) }).message;
  for (const it of al.items) assert.equal(Buffer.compare(Buffer.from(it.out), Buffer.from(decompressLzmaAlone(pays[it.key]))), 0);
  assert.equal(core.handle({ id: 13, op: 'stats' }).message.stats.resident, 1);
  assert.equal(core.handle({ id: 14, op: 'drop', key: 'image09.png*' }).message.dropped, 1);
  assert.equal(core.handle({ id: 15, op: 'image', key, info, offset: pl.offset, byteLength: pl.byteLength }).message.error.name, 'Rop6DecodeEvicted');
  // the core's LRU keeps it under budget: a tiny budget evicts the older child
  const small = createRoP6DecodeCore({ budgetBytes: ref.length + 1 });
  small.handle({ id: 1, op: 'child', key: 'a', name: 'image09.png', span });
  small.handle({ id: 2, op: 'child', key: 'b', name: 'image09.png', span });
  assert.equal(small.has('a'), false);
  assert.equal(small.has('b'), true);
  assert.equal(small.stats().evictions, 1);
});

/** A Worker stand-in that runs the REAL core asynchronously with structured-clone + transfer semantics. */
function fakeWorkerClass({ ready = true, failBeforeReady = false, dieOnRequest = 0 } = {}) {
  const instances = [];
  class FakeWorker {
    constructor(url, opts) {
      this.url = String(url);
      this.opts = opts;
      this.core = createRoP6DecodeCore();
      this.terminated = false;
      this.seen = 0;
      instances.push(this);
      setTimeout(() => {
        if (failBeforeReady) { if (this.onerror) this.onerror({ message: 'module load failed', preventDefault() {} }); return; }
        if (ready) this.emit({ id: 0, ok: true, ready: true, protocol: ROP6_DECODE_PROTOCOL });
      }, 1);
    }

    emit(data) { if (!this.terminated && this.onmessage) this.onmessage({ data }); }

    postMessage(msg) {
      const clone = structuredClone(msg);
      this.seen += 1;
      if (dieOnRequest && this.seen === dieOnRequest) {
        setTimeout(() => { if (this.onerror) this.onerror({ message: 'worker crashed', preventDefault() {} }); }, 1);
        return;
      }
      setTimeout(() => {
        if (this.terminated) return;
        const { message, transfer } = this.core.handle(clone);
        this.emit(structuredClone(message, { transfer }));
      }, 1);
    }

    terminate() { this.terminated = true; }
  }
  FakeWorker.instances = instances;
  return FakeWorker;
}

test('PH2 decode client: a module worker is started, requests made while it starts are queued and then answered by it', async () => {
  const W = fakeWorkerClass();
  const dc = createRoP6DecodeClient({ WorkerCtor: W, workerUrl: 'http://x/src/packs/rop6/resources/decode-worker.js' });
  assert.equal(dc.mode(), 'starting');
  assert.equal(W.instances[0].opts.type, 'module', 'a MODULE worker (it imports the same readers)');
  const pays = rop6Ph2XlsxPayloads(fileBytes('blobs/xlsx.png/container.bin')).slice(0, 2);
  const p = dc.alone(pays.map((b, i) => ({ key: i, bytes: b })));
  assert.equal(dc.stats().queued, 1, 'queued, not sent, before ready');
  const outs = await p;
  assert.equal(await dc.settled(), 'worker');
  assert.equal(outs.length, 2);
  for (const o of outs) assert.equal(Buffer.compare(Buffer.from(o.out), Buffer.from(decompressLzmaAlone(pays[o.key]))), 0);
  assert.match(dc.describe(), /^worker:s1\/a1\/m0\/r0$/);
  assert.equal(W.instances[0].core.stats().alone, 2, 'the WORKER decoded them');
  // an error inside the worker keeps its name across the protocol
  await assert.rejects(() => dc.image('missing', { info: {}, offset: 0, byteLength: 0 }), (err) => err.name === 'Rop6DecodeEvicted');
});

test('PH2 decode client: no Worker / a worker that fails to load / never says ready / dies mid-request -> the same core on the main thread, nothing lost', async () => {
  const pay = rop6Ph2XlsxPayloads(fileBytes('blobs/xlsx.png/container.bin'))[0];
  const want = decompressLzmaAlone(pay);
  const same = (outs) => assert.equal(Buffer.compare(Buffer.from(outs[0].out), Buffer.from(want)), 0);
  // 1) no Worker at all (an old WebView, a CSP that forbids workers)
  const none = createRoP6DecodeClient({ WorkerCtor: null, workerUrl: 'x' });
  assert.equal(none.mode(), 'main');
  same(await none.alone([{ key: 0, bytes: pay }]));
  assert.match(none.describe(), /^main:no-worker:s0\/a0\/m1\/r0$/);
  // 2) the module fails to load: the queued request replays in-process
  const failing = createRoP6DecodeClient({ WorkerCtor: fakeWorkerClass({ failBeforeReady: true }), workerUrl: 'x' });
  same(await failing.alone([{ key: 0, bytes: pay }]));
  assert.equal(await failing.settled(), 'main');
  assert.match(failing.describe(), /^main:error:module load failed:s0\/a0\/m1\/r1$/);
  // 3) never ready: the ready timeout falls back
  const silent = createRoP6DecodeClient({ WorkerCtor: fakeWorkerClass({ ready: false }), workerUrl: 'x', readyTimeoutMs: 20 });
  same(await silent.alone([{ key: 0, bytes: pay }]));
  assert.match(silent.describe(), /^main:ready-timeout:/);
  // 4) the worker dies with a request in flight: its input was a copy, it is replayed in-process
  const dying = createRoP6DecodeClient({ WorkerCtor: fakeWorkerClass({ dieOnRequest: 1 }), workerUrl: 'x' });
  await dying.settled();
  same(await dying.alone([{ key: 0, bytes: pay }]));
  assert.match(dying.describe(), /^main:error:worker crashed:s1\/a0\/m1\/r1$/);
  // 5) forced main (?rop6decode=main)
  const forced = createRoP6DecodeClient({ mode: 'main', WorkerCtor: fakeWorkerClass(), workerUrl: 'x' });
  assert.match(forced.describe(), /^main:forced:/);
});

test('PH2 boot LZMA: the xlsx tables and the 367-chunk script decoded through the decoder replay into the unchanged parsers with identical results', async () => {
  const dc = createRoP6DecodeClient({ mode: 'main' });
  const xlsx = fileBytes('blobs/xlsx.png/container.bin');
  const xPre = await rop6Ph2Predecompress(dc, rop6Ph2XlsxPayloads(xlsx));
  assert.deepStrictEqual(parseRoP6Tables(xlsx, { decompress: xPre.decompress }), parseRoP6Tables(xlsx));
  assert.equal(xPre.stats.misses, 0, 'every leaf came from the decoder');
  assert.equal(xPre.stats.hits, xPre.stats.payloads);
  const script = fileBytes('blobs/script000.png/container.bin');
  const sPre = await rop6Ph2Predecompress(dc, rop6Ph2ScriptPayloads(script));
  const viaPre = rop6DecodeScript(script, { decompress: sPre.decompress });
  const legacy = rop6DecodeScript(script, { decompress: (p) => decompressLzmaAlone(p) });
  assert.equal(sPre.stats.payloads, 366);
  assert.deepEqual([sPre.stats.hits, sPre.stats.misses], [366, 0]);
  assert.deepEqual([viaPre.decoded.file.count, viaPre.blocks, viaPre.commands], [367, 39618, 303665]);
  assert.deepEqual([legacy.blocks, legacy.commands], [viaPre.blocks, viaPre.commands]);
  for (const [idx, ch] of legacy.chunks) {
    assert.equal(Buffer.compare(Buffer.from(viaPre.chunks.get(idx).stream), Buffer.from(ch.stream)), 0, `chunk ${idx} stream`);
  }
  // a payload the hook does not know (another buffer) decodes in-process exactly as before
  const foreign = rop6Ph2XlsxPayloads(xlsx.slice())[0];
  assert.equal(Buffer.compare(Buffer.from(xPre.decompress(foreign)), Buffer.from(decompressLzmaAlone(foreign))), 0);
  assert.equal(xPre.stats.misses, 1);
});

// ---------------------------------------------------------------------------
// (c) the cold-boot loader: Range children, one store, title first
// ---------------------------------------------------------------------------

test('PH2 loader: the scheduler holds background work until the title, runs it by priority then FIFO, never above the concurrency limit, and yields to the foreground', async () => {
  const s = createRoP6FetchScheduler({ bgConcurrency: 2 });
  const order = [];
  let live = 0;
  let peak = 0;
  const job = (label, ms) => async () => { live += 1; peak = Math.max(peak, live); order.push(label); await sleep(ms); live -= 1; return label; };
  const ps = [
    s.bg(job('prefetch-c', 15), { prio: 5, label: 'prefetch-c' }),
    s.bg(job('script', 15), { prio: 0, label: 'script' }),
    s.bg(job('screenrate', 15), { prio: 1, label: 'screenrate' }),
    s.bg(job('prefetch-d', 15), { prio: 5, label: 'prefetch-d' }),
  ];
  await sleep(20);
  assert.deepEqual(order, [], 'nothing runs before the title milestone');
  const fgDone = s.fg(() => sleep(30));
  s.milestone('title');
  await sleep(5);
  assert.deepEqual(order, [], 'a foreground fetch in flight holds the background lane');
  await fgDone;
  assert.deepEqual(await Promise.all(ps), ['prefetch-c', 'script', 'screenrate', 'prefetch-d']);
  assert.deepEqual(order, ['script', 'screenrate', 'prefetch-c', 'prefetch-d']);
  assert.equal(peak, 2, 'concurrency limit 2');
  assert.deepEqual(s.stats().order, order);
  assert.equal(s.reached('title'), true);
});

test('PH2 loader: the Range transport checks Content-Range, takes a 200 as the whole file, backs a failing key off, and forgets the backoff when the link returns', async () => {
  assert.deepEqual(rop6Ph2ParseContentRange('bytes 10-19/100'), { start: 10, end: 20, total: 100 });
  assert.equal(rop6Ph2ParseContentRange('bytes */100'), null);
  let t = 1000;
  let calls = 0;
  let mode = '206';
  const listeners = {};
  const win = { addEventListener: (k, fn) => { listeners[k] = fn; } };
  const fr = createRoP6RangeFetch({
    base: 'http://h/assets6/',
    now: () => t,
    win,
    fetchImpl: async (url, init) => {
      calls += 1;
      if (mode === 'fail') throw new TypeError('Failed to fetch');
      if (mode === 'liar') return { status: 206, headers: new Map([['content-range', 'bytes 0-9/100']]), arrayBuffer: async () => new ArrayBuffer(10) };
      if (mode === '200') return { status: 200, headers: new Map(), arrayBuffer: async () => new ArrayBuffer(100) };
      assert.equal(init.headers.Range, 'bytes=10-19');
      return { status: 206, headers: new Map([['content-range', 'bytes 10-19/100']]), arrayBuffer: async () => new ArrayBuffer(10) };
    },
  });
  assert.deepEqual(await fr('c.png', 10, 20).then((r) => [r.whole, r.total, r.start, r.end, r.bytes.length]), [false, 100, 10, 20, 10]);
  mode = 'liar';
  await assert.rejects(() => fr('c.png', 10, 20), /rop6-asset-bad-record/);
  mode = '200';
  assert.deepEqual(await fr('c.png', 10, 20).then((r) => [r.whole, r.bytes.length]), [true, 100]);
  mode = 'fail';
  await assert.rejects(() => fr('d.png', 0, 4), /rop6-asset-missing: cannot fetch d\.png/);
  const before = calls;
  await assert.rejects(() => fr('d.png', 0, 4), /backing off after 1 failure/);
  assert.equal(calls, before, 'no request while backing off (never a per-frame storm)');
  t += 500;
  await assert.rejects(() => fr('d.png', 0, 4), /cannot fetch/);
  t += 100;
  await assert.rejects(() => fr('d.png', 0, 4), /backing off after 2 failure/);
  listeners.online();
  mode = '206';
  await assert.rejects(() => fr('d.png', 0, 4), (err) => !/backing off/.test(err.message), 'the online event forgets the backoff: the request goes out');
  assert.equal(fr.stats().backoffRefusals, 2);
  // a host body reader (e.g. a loading indicator's streaming counter) replaces arrayBuffer() when given
  let readerCalls = 0;
  const counted = createRoP6RangeFetch({
    base: 'http://h/assets6/',
    win: null,
    readBody: async (res) => { readerCalls += 1; return new Uint8Array(await res.arrayBuffer()); },
    fetchImpl: async () => ({ status: 206, headers: new Map([['content-range', 'bytes 0-3/9']]), arrayBuffer: async () => new ArrayBuffer(4) }),
  });
  assert.deepEqual(await counted('e.png', 0, 4).then((r) => [r.total, r.bytes.length]), [9, 4]);
  assert.equal(readerCalls, 1);
});

function ph2Rig({ honorRange = true, totalSkew = 0, defer = false, deferAfterMs = 0, manifestDelayMs = 0 } = {}) {
  const host = fakeHost({ honorRange, totalSkew });
  const wholeLog = [];
  const fetchBytes = async (rel) => { wholeLog.push(rel); return fileBytes(rel); };
  const fetchJson = async (rel) => {
    wholeLog.push(rel);
    if (rel === 'manifest.json' && manifestDelayMs) await sleep(manifestDelayMs);
    return fileJson(rel);
  };
  const profile = rop6Ph2RegisterProfile(fetchBytes, createRoP6Ph2Profile({
    fetchBytes,
    fetchJson,
    fetchRange: createRoP6RangeFetch({ base: 'http://h/assets6/', fetchImpl: host.fetchImpl, win: null }),
    decoder: createRoP6DecodeClient({ mode: 'main' }),
    defer,
    deferAfterMs, // 0 = always the slow-link path (the deferral tests); the fast-link test sets a real threshold
  }));
  return { host, wholeLog, fetchBytes, fetchJson, profile };
}

test('PH2 boot order: the deferral is ADAPTIVE — a fast manifest (under deferAfterMs) loads the script before the title as before, a slow one defers it', async () => {
  assert.equal(ROP6_PH2_DEFER_AFTER_MS, 2500);
  const fast = ph2Rig({ defer: true, deferAfterMs: 60000 });
  const b = await createRoP6Boot({ fetchJson: fast.fetchJson, fetchBytes: fast.fetchBytes, surface: { width: 1280, height: 768 } });
  assert.equal(b.lateReady(), true, 'fast link: the script is there at boot (a first title tap is never held)');
  assert.deepEqual(fast.wholeLog, ['manifest.json', 'image-index.json', 'blobs/xlsx.png/container.bin', 'blobs/script000.png/container.bin'], 'the old order');
  assert.match(fast.profile.deferState, /^fast:\d+ms$/);
  assert.match(fast.profile.describe(), /:defer:fast:\d+ms:/);
  assert.equal(b.ph2Stats().defer, false);
  assert.equal(b.ph2Stats().script.hits, 366, 'still decoded in the decoder');
  const slow = ph2Rig({ defer: true, deferAfterMs: 40, manifestDelayMs: 60 });
  const s = await createRoP6Boot({ fetchJson: slow.fetchJson, fetchBytes: slow.fetchBytes, surface: { width: 1280, height: 768 } });
  assert.equal(s.lateReady(), false, 'slow link: deferred behind the title');
  assert.match(slow.profile.deferState, /^on:\d+ms$/);
  assert.ok(s.ph2Stats().manifestMs >= 60);
  slow.profile.milestone('title');
  await s.ready();
  assert.equal(s.lateReady(), true);
});

test('PH2 loader: the title art (set 463) comes from ONE Range-read child span of image46.png, byte-identical to the legacy loader, and a second loader shares the store', async () => {
  const manifest = fileJson('manifest.json');
  const rig = ph2Rig();
  const loader = createRop6AssetLoader({ fetchBytes: rig.fetchBytes, fetchJson: rig.fetchJson, manifest });
  assert.equal(loader.stats.ph2, true, 'a registered transport gets the PH2 loader');
  const legacy = createRop6AssetLoader({ fetchBytes: async (rel) => fileBytes(rel), fetchJson: async (rel) => fileJson(rel), manifest });
  assert.equal(legacy.stats.ph2, undefined, 'an unregistered transport keeps the legacy loader');
  const { sets } = readIndex();
  const n = sets.get(463).images.length;
  let compared = 0;
  for (let img = 0; img < n; img += 1) {
    let a;
    try { a = await legacy.loadImage(463, img); } catch { continue; }
    const b = await loader.loadImage(463, img);
    assert.equal(b.path, a.path);
    assert.deepEqual([b.w, b.h], [a.w, a.h]);
    assert.equal(Buffer.compare(Buffer.from(b.rgba), Buffer.from(a.rgba)), 0, `463/${img} RGBA`);
    assert.deepEqual(b.src, a.src);
    compared += 1;
  }
  assert.ok(compared >= 1, `compared ${compared} title images`);
  const reads = rig.host.log.filter((r) => r.rel === 'containers/image46.png');
  assert.deepEqual(reads.map((r) => r.range), ['bytes=0-4095', `bytes=330760-${330760 + 2748156 + ROP6_PH2_SPAN_SLACK - 1}`], 'head + the /3 span, never the whole 7,080,208 B');
  assert.ok(!rig.wholeLog.includes('containers/image46.png'), 'no whole-file read of the title container');
  // the ScreenRate art (set 465 = /5) through ANOTHER loader over the same transport: one more span, no head, no refetch of /3
  const second = createRop6AssetLoader({ fetchBytes: rig.fetchBytes, fetchJson: rig.fetchJson, manifest });
  const r0 = rig.host.log.length;
  await second.loadImage(463, 0);
  assert.equal(rig.host.log.length, r0, 'the shared store answers a second loader without a fetch');
  const s465 = await second.loadImage(465, 0);
  const l465 = await legacy.loadImage(465, 0);
  assert.equal(Buffer.compare(Buffer.from(s465.rgba), Buffer.from(l465.rgba)), 0, '465/0 RGBA');
  assert.deepEqual(rig.host.log.slice(r0).map((r) => `${r.rel} ${r.range}`), [`containers/image46.png bytes=3749728-${3749728 + 1598296 + ROP6_PH2_SPAN_SLACK - 1}`]);
  const st = rig.profile.store.stats();
  assert.deepEqual([st.headFetches, st.spanFetches, st.wholeFetches, st.rangeIgnored], [1, 2, 1, 0], 'image.png (28,831 B) whole, image46 head + 2 spans');
  assert.match(rig.profile.describe(), /^range:on:h1\/s2\/w1\/i0:/);
});

test('PH2 loader: a host that ignores Range gets the whole file used as-is (same RGBA); a Content-Range total that contradicts the manifest pin is refused by name', async () => {
  const manifest = fileJson('manifest.json');
  const rig = ph2Rig({ honorRange: false });
  const loader = createRop6AssetLoader({ fetchBytes: rig.fetchBytes, fetchJson: rig.fetchJson, manifest });
  const legacy = createRop6AssetLoader({ fetchBytes: async (rel) => fileBytes(rel), manifest });
  const a = await legacy.loadImage(465, 0);
  const b = await loader.loadImage(465, 0);
  assert.equal(Buffer.compare(Buffer.from(b.rgba), Buffer.from(a.rgba)), 0);
  const st = rig.profile.store.stats();
  assert.equal(st.rangeIgnored, 1, 'the 200 answer to the head read was adopted whole');
  assert.equal(rig.host.log.filter((r) => r.rel === 'containers/image46.png').length, 1, 'one request, not a head + a re-read');
  const liar = ph2Rig({ totalSkew: 1 });
  const bad = createRop6AssetLoader({ fetchBytes: liar.fetchBytes, fetchJson: liar.fetchJson, manifest });
  await assert.rejects(() => bad.loadImage(465, 0), /rop6-asset-bad-record: container image46\.png: Content-Range total 7080209 B, manifest pins 7080208 B/);
});

test('PH2 loader: a sparse container that upgrades to its whole file releases the spans it held (the store budget counts the whole file once)', async () => {
  const rig = ph2Rig();
  const store = rig.profile.store;
  const rec = await store.container('image46.png', 'containers/image46.png', 7080208);
  await store.decodeChild(rec, '/5');
  assert.equal(store.heldBytes(), 1598296 + ROP6_PH2_SPAN_SLACK, 'one span held');
  // a nested path cannot be framed from the root table: the store reads the whole file (and names the missing child)
  await assert.rejects(() => store.decodeChild(rec, '/5/0'), /rop6-asset-missing: container image46\.png has no file child \/5\/0/);
  assert.equal(store.heldBytes(), 7080208, 'the whole file, counted once (the released span is not double-counted)');
  assert.equal(store.stats().upgrades, 1);
});

test('PH2 boot order: with a deferring profile the boot reaches its title-time state WITHOUT the script and image index; they load after the title milestone and match the legacy boot', async () => {
  const rig = ph2Rig({ defer: true });
  const b = await createRoP6Boot({ fetchJson: rig.fetchJson, fetchBytes: rig.fetchBytes, surface: { width: 1280, height: 768 } });
  assert.equal(rop6Ph2ProfileOf(rig.fetchBytes), rig.profile);
  assert.deepEqual(rig.wholeLog, ['manifest.json', 'blobs/xlsx.png/container.bin'], 'before the title: the manifest and the tables only');
  assert.equal(b.lateReady(), false);
  assert.equal(b.chunks, null);
  assert.equal(b.status().script.pending, true);
  assert.equal(b.status().entry.note, 'rop6-ph2-script-pending');
  assert.equal(b.status().tables.sets, 34, 'the tables (LZMA through the decoder) are there at once');
  await sleep(30);
  assert.equal(rig.wholeLog.length, 2, 'the background lane stays shut until the title');
  rig.profile.milestone('title');
  await b.ready();
  assert.deepEqual(rig.wholeLog.slice(2), ['image-index.json', 'blobs/script000.png/container.bin'], 'then the index and the script, in the old order');
  const s = b.status();
  assert.deepEqual([s.script.chunks, s.script.blocks, s.script.commands], [367, 39618, 303665]);
  assert.equal(`${s.entry.bootBlock}->${s.entry.target}:${s.entry.targetShips ? 'ships' : 'absent'}`, '1->1001:absent');
  assert.equal(b.ph2Stats().script.hits, 366);
  assert.equal(b.ph2Stats().script.misses, 0);
  // the legacy boot (no profile) over the same bytes: identical chunk streams
  const legacy = await createRoP6Boot({ fetchJson: async (rel) => fileJson(rel), fetchBytes: async (rel) => fileBytes(rel), surface: { width: 1280, height: 768 } });
  assert.equal(legacy.lateReady(), true);
  assert.equal(legacy.chunks.size, b.chunks.size);
  for (const [idx, ch] of legacy.chunks) assert.equal(Buffer.compare(Buffer.from(b.chunks.get(idx).stream), Buffer.from(ch.stream)), 0, `chunk ${idx}`);
  assert.deepEqual(Object.keys(b.imageIndex).sort(), Object.keys(legacy.imageIndex).sort());
});

test('PH2 boot order: a script that cannot be fetched is retried, then refused BY NAME through boot.ready() (never a silent hang); the next ready() tries again', async () => {
  const rig = ph2Rig({ defer: true });
  let scriptTries = 0;
  let healthy = false;
  const real = rig.fetchBytes;
  const flaky = async (rel) => {
    if (rel === 'blobs/script000.png/container.bin') { scriptTries += 1; if (!healthy) throw new Error('HTTP 503'); }
    return real(rel);
  };
  rop6Ph2RegisterProfile(flaky, rig.profile);
  const b = await createRoP6Boot({ fetchJson: rig.fetchJson, fetchBytes: flaky, surface: { width: 1280, height: 768 } });
  rig.profile.milestone('title');
  await assert.rejects(() => b.ready(), /rop6-script-bytes-unstaged .*HTTP 503/);
  assert.equal(scriptTries, 3, 'tried at 0 s, +1 s, +3 s');
  assert.match(b.ph2Stats().error, /rop6-script-bytes-unstaged/);
  assert.equal(b.lateReady(), false);
  // the link comes back: the next boot.ready() (the player's next title tap) queues the script again and lands it
  healthy = true;
  await b.ready();
  assert.equal(b.lateReady(), true);
  assert.equal(scriptTries, 4, 'one more fetch, which landed');
  assert.equal(b.status().script.blocks, 39618);
  assert.equal(b.ph2Stats().error, null);
});
});

// --- tests/rop6-boot.test.js ---
await __suiteDescribe("rop6-boot", async () => {
/** P6-M boot proofs: the pack-6 boot loads the STAGED census + tables + script
 *  over REAL shipped bytes (every count pinned), the boot ENTRY is proven NOT to
 *  be pack 5's (block 1 -> deleted scene 1001), the real title form (id 33)
 *  mounts its SpriteGroup art from the containers through the real loader and is
 *  PROVEN by pixel counts (not a screenshot), and a real tap answers the
 *  form-level AllOver handler (or refuses New Game by name). Every refusal names
 *  itself and never crashes its caller.
 *
 *  Design under test: src/game/rop6/boot.js (this round) over frozen
 *  game/rop6/{tables,script,vm,save,audio}.js and
 *  render/rop6/{assets,sprite,draw,text}.js + ui/rop6/{forms,input,hittest}.js.
 */

// [p6-AJ] the epi envelope read for the StartGame-lane proof

const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const manifest = JSON.parse(fs.readFileSync(path.join(ASSETS6, 'manifest.json'), 'utf8'));
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));

/** Minimal source-over software raster (integer dest). drawImage(img,sx,sy,sw,sh,dx,dy,dw,dh). */
function makeRaster(W, H) {
  const buf = new Uint8ClampedArray(W * H * 4);
  let galpha = 1;
  const ctx = {
    canvas: { width: W, height: H },
    globalCompositeOperation: 'source-over',
    get globalAlpha() { return galpha; },
    set globalAlpha(v) { galpha = v; },
    font: '', fillStyle: '', strokeStyle: '', lineWidth: 1, textBaseline: 'top',
    save() {}, restore() {}, clearRect() {}, beginPath() {}, rect() {}, fill() {},
    fillText() {}, strokeText() {}, measureText(t) { return { width: String(t).length * 14 }; },
    drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh) {
      const s = img.rgba;
      if (dw === undefined) { dw = sw; dh = sh; dx = sx; dy = sy; sx = 0; sy = 0; sw = img.w; sh = img.h; }
      for (let y = 0; y < dh; y += 1) {
        for (let x = 0; x < dw; x += 1) {
          const gx = dx + x; const gy = dy + y;
          if (gx < 0 || gy < 0 || gx >= W || gy >= H) continue;
          const u = Math.floor(sx + (x / dw) * sw); const v = Math.floor(sy + (y / dh) * sh);
          if (u < 0 || v < 0 || u >= img.w || v >= img.h) continue;
          const si = (v * img.w + u) * 4; const di = (gy * W + gx) * 4;
          const sa = (s[si + 3] / 255) * galpha; if (sa <= 0) continue; const inv = 1 - sa;
          buf[di] = s[si] * sa + buf[di] * inv;
          buf[di + 1] = s[si + 1] * sa + buf[di + 1] * inv;
          buf[di + 2] = s[si + 2] * sa + buf[di + 2] * inv;
          buf[di + 3] = s[si + 3] * sa + buf[di + 3] * inv;
        }
      }
    },
  };
  return { ctx, nz() { let n = 0; for (let i = 3; i < buf.length; i += 4) if (buf[i] > 0) n += 1; return n; } };
}

// ---------------------------------------------------------------------------
// 1. the boot loads everything and every count is pinned
// ---------------------------------------------------------------------------

test('boot: format, data base and census/tables/script pins', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  assert.equal(b.format, ROP6_BOOT_FORMAT);
  assert.equal(ROP6_DATA_BASE, 'assets6/');
  const st = b.status();
  assert.equal(st.census.fttContainers, 199);
  assert.equal(st.census.imageSets, 1940);
  assert.equal(st.census.mp3, 12982);
  assert.equal(st.tables.sets, 34);
  assert.equal(st.tables.soundRows, ROP6_SOUND_ROWS);
  assert.equal(st.script.chunks, ROP6_SCRIPT_CHUNKS);
  assert.equal(st.script.blocks, ROP6_SCRIPT_BLOCKS);
  assert.equal(st.script.commands, ROP6_SCRIPT_COMMANDS);
  assert.ok(b.chunks instanceof Map && b.chunks.get(1));
  assert.ok(b.gameSwitch && b.gameSwitch.events.length === 0x4e3);
  assert.ok(b.assets);
});

test('boot: rejects a wrong manifest kind and a non-positive surface by name', async () => {
  await assert.rejects(
    createRoP6Boot({ fetchJson: async () => ({ kind: 'nope' }), fetchBytes, surface: { width: 100, height: 100 } }),
    /manifest kind/,
  );
  assert.throws(() => rop6SurfaceSize({ surface: { width: 0, height: 100 } }), /rop6-surface-size-unknown/);
  assert.deepEqual(rop6SurfaceSize({ surface: { width: 1280, height: 768 } }), { width: 1280, height: 768, via: 'explicit' });
});

// ---------------------------------------------------------------------------
// 2. THE BOOT ENTRY IS NOT PACK 5'S (derived, not assumed)
// ---------------------------------------------------------------------------

test('entry: block 1 calls scene 1001, which does NOT ship (unique 1000..1046 gap)', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const e = rop6BootEntryProof(b.chunks);
  assert.equal(e.bootBlock, 1);
  assert.equal(e.target, ROP6_STALE_ENTRY_TARGET); // 1001
  assert.equal(e.targetShips, false);
  assert.equal(e.bootReachesScene, false);
  assert.match(e.note, /DOES NOT SHIP/);
  // The gap is the ONLY missing id of 1000..1046: 1000 and 1002 both ship.
  assert.notEqual(e.target, 1000);
  assert.notEqual(e.target, 1002);
});

test('decode: a script with a wrong framing fails closed (not a silent short read)', async () => {
  assert.throws(
    () => rop6DecodeScript(new Uint8Array(16), { decompress: () => new Uint8Array(0) }),
    /bad-count|bad-magic|bad-version|bad-total/,
  );
});

// ---------------------------------------------------------------------------
// 3. the SpriteGroup tail decodes to the proven title set (empirical, validated)
// ---------------------------------------------------------------------------

test('tail: rop6SpriteGroupSlots reads four u16 (set,data) pairs with a -1 pad', async () => {
  // a hand-built tail matching the shipped title pattern: 394/7, 394/6, 394/8, -1
  const raw = Uint8Array.from([0x8a, 0x01, 0x07, 0x00, 0x8a, 0x01, 0x06, 0x00, 0x8a, 0x01, 0x08, 0x00, 0xff, 0xff, 0xff, 0xff]);
  const slots = rop6SpriteGroupSlots({ tail: { raw } });
  assert.equal(slots.length, 3);
  assert.deepEqual(slots, [{ set: 394, data: 7 }, { set: 394, data: 6 }, { set: 394, data: 8 }]);
  assert.ok(slots.every((s) => s.set === ROP6_TITLE_SPRITE_SET));
});

// ---------------------------------------------------------------------------
// 4. the title form mounts its art; PIXELS land (not a screenshot, not a count)
// ---------------------------------------------------------------------------

test('title: form 33 mounts, paints real container art with >0 non-transparent pixels', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const R = makeRaster(1280, 768);
  const hosts = await createRoP6TitleHosts({
    fetchBytes, fetchJson, tables: b.tables, manifest: b.manifest, surface: { width: 1280, height: 768 },
    createDrawable: async ({ key, w, h, rgba }) => ({ key, w, h, rgba }),
  });
  assert.equal(hosts.form.formId, ROP6_TITLE_FORM_ID);
  assert.equal(hosts.stats.groups, 9, 'the title has nine SpriteGroup art controls');
  assert.equal(hosts.stats.groupsPaintable, 9, 'all nine reference the proven set 394');
  assert.equal(hosts.stats.refusedGroups, 0);
  assert.ok(hosts.stats.imageKeys > 0, 'real image sets decoded through the container loader');
  hosts.formHost.enterForm();
  // Tick 0 (construct-appear, ProcessTick @0x246e7a slot 0): the backdrop
  // + 7 active SpriteGroups; @812 account stays driver-hidden and @496
  // touch stays hidden until the logo shine leaves cut 0 (tick >= 122).
  const list = hosts.formHost.drawList(0);
  assert.equal(list.calls.length, 8, 'tick 0: backdrop + 7 active controls (@812 hidden, @496 delayed)');
  assert.equal(list.calls[0].kind, 'panel-bg', '463/0 bright title backdrop paints first before SpriteGroups');
  assert.deepEqual(list.calls[0].parts[0], { image: '463/0', x: -144, y: -1, flip: 0, fx: null });
  assert.equal(hosts.formHost.drawList(122).calls.length, 9, 'settled tick 122: touch joins once the logo shine leaves cut 0');
  // The software raster has no clip stack; panel clips do not change the
  // painted-part or source-pixel totals (the backdrop fills the frame).
  R.ctx.clip = () => {};
  const pr = hosts.painters.paint(R.ctx, list);
  assert.equal(pr.painted, 12, 'tick 0: backdrop + 11 appear-lane sprite parts blitted');
  assert.ok(pr.pixels > 1_000_000, `source pixels painted (${pr.pixels})`);
  const dst = R.nz();
  assert.ok(dst > 500_000, `rasterised dst non-transparent px = ${dst} (a count is not proof — the raster proves it landed)`);
});

// [p6-VPF] F4: title art plans at the ANCHORED device rects (the host used
// to paint authored (0,0), leaving the touch prompt + credit off-panel).
test('title VPF: touch + credit + logo parts land inside their anchored panels', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const hosts = await createRoP6TitleHosts({
    fetchBytes, fetchJson, tables: b.tables, manifest: b.manifest, surface: { width: 1280, height: 768 },
    createDrawable: async ({ key, w, h, rgba }) => ({ key, w, h, rgba }),
  });
  hosts.formHost.enterForm();
  const hitsIn = (parts, x, y, w, h) => parts.filter((p) => p.x + 20 > x && p.x < x + w && p.y + 20 > y && p.y < y + h);
  // Tick 0: credit + logo already anchor at their cascade panels; the
  // touch notice (@496) is driver-hidden until the logo shine leaves
  // cut 0, so it is proven on the settled tick-122 list instead.
  const parts0 = hosts.formHost.drawList(0).calls.flatMap((c) => c.parts);
  assert.ok(parts0.length > 0);
  assert.ok(hitsIn(parts0, 494, 733, 292, 32).length > 0, 'bottom credit paints at its anchored panel (cascade @412)');
  assert.ok(hitsIn(parts0, 205, 147, 980, 373).length > 0, 'logo paints at its anchored panel (cascade @612)');
  assert.ok(!parts0.some((p) => p.x === 0 && p.y === 0), 'nothing plans at authored (0,0)');
  const settled = hosts.formHost.drawList(122);
  const parts122 = settled.calls.flatMap((c) => c.parts);
  assert.ok(hitsIn(parts122, 525, 503, 223, 47).length > 0, 'touch notice paints at its anchored panel once settled (cascade @496)');
  const touch = settled.calls.find((c) => c.reg === 7);
  assert.ok(touch, 'touch call present at tick 122');
  assert.deepEqual([touch.parts[0].image, touch.parts[0].x, touch.parts[0].y], ['463/5', 525, 503], 'touch part lands exactly on its panel origin');
  assert.ok(!parts122.some((p) => p.x === 0 && p.y === 0), 'nothing plans at authored (0,0) once settled');
});

// [p6-VPF] VPF3: drawList(tick) steps the live title loops per NextCut
// (touch blink + logo shine); statics pin cut 0. Slot 1 throughout.
test('title VPF3: touch + logo step on the guest tick; statics pin cut 0', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const hosts = await createRoP6TitleHosts({
    fetchBytes, fetchJson, tables: b.tables, manifest: b.manifest, surface: { width: 1280, height: 768 },
    createDrawable: async ({ key, w, h, rgba }) => ({ key, w, h, rgba }),
  });
  hosts.formHost.enterForm();
  const callAt = (tick, reg) => hosts.formHost.drawList(tick).calls.find((c) => c.reg === reg);
  // Genuine settled progression (ProcessTick @0x246e7a): every group
  // constructs in slot-0 appear and auto-advances to slot-1 steady when
  // the appear cuts finish; the logo (reg 9) settles at tick 62, and
  // only then can its shine leave cut 0 — the driver's touch gate.
  const l0 = hosts.formHost.drawList(0);
  assert.equal(l0.calls.length, 8, 'tick 0: backdrop + 7 appear-lane groups (@812 hidden, @496 delayed)');
  assert.equal(callAt(0, 7), undefined, 'touch (@496) is driver-hidden at tick 0');
  const logo0 = callAt(0, 9);
  assert.deepEqual([logo0.state, logo0.data, logo0.cutIdx, logo0.parts.length], [0, 20, 0, 2], 'logo tick 0 = appear data 20 cut 0 base pair');
  const logo30 = callAt(30, 9);
  assert.deepEqual([logo30.state, logo30.data, logo30.cutIdx, logo30.parts.length], [0, 20, 15, 5], 'logo still in appear at tick 30');
  const logo45 = callAt(45, 9);
  assert.deepEqual([logo45.state, logo45.cutIdx, logo45.parts.length], [0, 22, 7], 'logo appear peaks at tick 45 (shine parts fanned)');
  assert.equal(callAt(45, 7), undefined, 'touch still hidden while the logo appears');
  const logo62 = callAt(62, 9);
  assert.deepEqual([logo62.state, logo62.data, logo62.cutIdx, logo62.parts.length], [1, 19, 0, 2], 'logo settles to steady data 19 at tick 62');
  assert.equal(callAt(62, 7), undefined, 'touch stays hidden while the settled logo rests on cut 0');
  const logo94 = callAt(94, 9);
  assert.deepEqual([logo94.state, logo94.cutIdx, logo94.parts.length], [1, 0, 2], 'settled logo still on cut 0 at tick 94 (no shine yet)');
  assert.equal(callAt(94, 7), undefined, 'touch still hidden at tick 94');
  // Tick 122: the shine leaves cut 0 (cut 1 = 3 parts incl. 463/18) and
  // the touch gate opens; its blink then peaks/troughs on its own cuts.
  const l122 = hosts.formHost.drawList(122);
  assert.equal(l122.calls.length, 9, 'tick 122: touch joins the 8 tick-0 calls');
  const logo122 = callAt(122, 9);
  assert.deepEqual([logo122.state, logo122.cutIdx, logo122.parts.length], [1, 1, 3], 'logo shine joins at tick 122');
  assert.ok(logo122.parts.some((p) => p.image === '463/18'), 'the shine part 463/18 rides the logo at tick 122');
  const touch122 = callAt(122, 7);
  assert.deepEqual([touch122.state, touch122.data, touch122.parts.length], [1, 9, 1], 'touch settles to steady data 9 at tick 122');
  assert.equal(touch122.parts[0].fx.alpha, 58, 'touch blink alpha at tick 122');
  assert.equal(callAt(129, 7).parts[0].fx.alpha, 100, 'touch blink peaks at tick 129');
  assert.equal(callAt(137, 7).parts[0].fx.alpha, 52, 'touch blink falls again by tick 137');
  assert.equal(callAt(144, 7).parts[0].fx.alpha, 10, 'touch blink trough (alpha 10) at tick 144');
  assert.deepEqual(
    l122.calls.filter((c) => c.live).map((c) => c.reg).sort((x, y) => x - y),
    [3, 7, 9],
    'once settled only vignette + touch + logo ride live',
  );
  // Single-cut statics pin their settled parts from tick 30 onward.
  const credit30 = callAt(30, 6).parts;
  for (const tick of [45, 62, 94, 122, 137]) {
    assert.deepEqual(callAt(tick, 6).parts, credit30, `credit static pinned at tick ${tick}`);
  }
  assert.deepEqual(callAt(137, 14).parts, callAt(30, 14).parts, 'corner statics stay pinned once settled');
});

test('title: [p6-AO round 10 step b] H-CC5 — the audio object forwards the collection sound-mode verbs', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const hosts = await createRoP6TitleHosts({
    fetchBytes, fetchJson, tables: b.tables, manifest: b.manifest, surface: { width: 1280, height: 768 },
    createDrawable: async ({ key, w, h, rgba }) => ({ key, w, h, rgba }),
  });
  for (const v of ['enterSoundMode', 'previewSound', 'stopPreview', 'leaveSoundMode']) {
    assert.equal(typeof hosts.audio[v], 'function', `audio.${v} forwards (CC calls it via play.audio)`);
  }
  assert.equal(hosts.audio.previewSound(-1).op, 'preview-silent', 'the forward reaches the controller (id<0 guard @0x169ce6-ec)');
  hosts.audio.enterSoundMode();
  hosts.audio.stopPreview();
  hosts.audio.leaveSoundMode();
  assert.ok(hosts.audio.calls().length >= 3, 'enter/stop/leave record on the controller log');
});

// ---------------------------------------------------------------------------
// 5. a real tap answers the form-level AllOver handler; New Game refuses by name
// ---------------------------------------------------------------------------

test('title: release-inside fires m_pnlTouch_AllOver @0x17dd54; New Game refuses unnamed', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const hosts = await createRoP6TitleHosts({ fetchBytes, fetchJson, tables: b.tables, manifest: b.manifest, surface: { width: 1280, height: 768 } });
  assert.equal(hosts.stats.strictTouchable, 0, 'no shipped title control passes the isTouchable gate (@0x10f2f5)');
  hosts.formHost.enterForm();
  hosts.formHost.handleInput({ kind: 'touch', phase: 'press', x: 640, y: 384 });
  const rel = hosts.formHost.handleInput({ kind: 'touch', phase: 'release', x: 640, y: 384 });
  assert.equal(rel.status, 'fire');
  assert.equal(rel.handlerId, 'TitleMenu::m_pnlTouch_AllOver');
  assert.equal(rel.touchType, 3);
  assert.equal(rel.newGame.status, 'refused');
  assert.match(rel.newGame.why, /caller-named/);
  // release-outside is type 4 and fires nothing
  hosts.formHost.handleInput({ kind: 'touch', phase: 'press', x: 640, y: 384 });
  const out = hosts.formHost.handleInput({ kind: 'touch', phase: 'release', x: 4000, y: 4000 });
  assert.equal(out.status, 'release-outside');
  assert.equal(out.touchType, 4);
});

test('title: a named New Game block routes the tap to the interpreter', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  let fired = null;
  const hosts = await createRoP6TitleHosts({
    fetchBytes, fetchJson, tables: b.tables, manifest: b.manifest, surface: { width: 1280, height: 768 },
    session: { _sentinel: true }, newGameBlock: 2009,
  });
  hosts.formHost.enterForm();
  hosts.formHost.handleInput({ kind: 'touch', phase: 'press', x: 640, y: 384 });
  const rel = hosts.formHost.handleInput({ kind: 'touch', phase: 'release', x: 640, y: 384 });
  fired = rel.newGame;
  assert.equal(fired.status, 'fire-script');
  assert.equal(fired.block, 2009);
});

test('title: a non-touch event and a wrong-form enter refuse by name', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const hosts = await createRoP6TitleHosts({ fetchBytes, fetchJson, tables: b.tables, manifest: b.manifest, surface: { width: 1280, height: 768 } });
  assert.throws(() => hosts.formHost.enterForm(44), /rop6-form-unavailable/);
  assert.throws(() => hosts.formHost.handleInput({ kind: 'touch', phase: 'press', x: 1, y: 1 }), /enterForm required/);
  hosts.formHost.enterForm();
  assert.throws(() => hosts.formHost.handleInput({ kind: 'touch', phase: 'bogus', x: 1, y: 1 }), /unknown touch phase/);
  assert.equal(hosts.formHost.handleInput({ kind: 'key', phase: 'press', code: 66 }).reason, 'rop6-key-path-unknown');
});

test('field: [p6-AC] rop6FieldRecord reads the REAL map-1/map-21 records — band @0x177ad2, scriptNo @0x1ad58d, uid @0x1ad6c6', async () => {
  const f1 = await fetchBytes(path.join('blobs', 'slm.png', '1_1.bin'));
  const r1 = rop6FieldRecord(f1, 1);
  assert.equal(r1.band, 2000, 'the map-1 record u32@+0x20 is the band the hub rides (ShowField @0x177ad2 arms [Event+4]=2000; RunMapFirstScript @0x177a74 fires 0+2000)');
  assert.deepEqual(r1.objects, [
    { uid: 2, scriptNo: 20 }, { uid: 3, scriptNo: 30 }, { uid: 4, scriptNo: 40 },
    { uid: 5, scriptNo: 50 }, { uid: 6, scriptNo: 60 }, { uid: 7, scriptNo: 70 }, { uid: 8, scriptNo: 80 },
  ], 'the 7 type-4 triggers, scriptNos 20..80 (u32@+0x2c @0x1ad58d); the 7 type-3 sprites carry -1 (no event) and are EXCLUDED by the IsHasEvent gate @0x1ad579');
  const f21 = await fetchBytes(path.join('blobs', 'slm.png', '1_21.bin'));
  const r21 = rop6FieldRecord(f21, 21);
  assert.equal(r21.band, 21000, 'map 21 arms its own band (the hub-cycle break the W lane named)');
  assert.deepEqual(r21.objects.map((o) => o.uid), [1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], 'the IsHasEvent gate @0x1ad579 keeps type-4 uid6 (scriptNo -1) OUT; [p6-AS step 5] H-BC1: the uid1 leg at +0x2c=20 is a Hittable type-3 SPRITE record (EventableBase machinery, Trigger s24 @0x933c10+0x60; flags&0x1000 set, scriptNum 20 >= 0, real cut-0 area, absent from the 44 never-hit) so the device dispatches taps to it — IN');
  assert.equal(r21.objects.find((o) => o.uid === 16).scriptNo, 160);
  // a wrong file name is a NAMED play fail (the id table is not identity past 312)
  assert.throws(() => rop6FieldRecord(f1, 2), /uid-mismatch/, 'the blob carries its own uid @0x0e; applying it as another map fails closed');
});

// ---------------------------------------------------------------------------
// [p6-AJ] THE SOUND LANE: title-host onSound drives the executor's ordered
// calls and REAL injected elements; the play loop feeds it every sound emit.
// ---------------------------------------------------------------------------

test('audio: [p6-AJ] title-hosts onSound executes byte-built actions in engine order on real elements; refusals record nothing and never throw', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const els = [];
  const hosts = await createRoP6TitleHosts({
    fetchBytes, fetchJson, tables: b.tables, manifest: b.manifest, surface: { width: 1280, height: 768 },
    createAudioElement: (opts) => {
      const el = { opts, src: '', loop: false, volume: 1, plays: 0, pauses: 0, play() { this.plays += 1; } };
      els.push(el);
      return el;
    },
  });
  // (1) a refused action records NOTHING and never throws (AA §6 hunk 2b).
  assert.equal(hosts.audio.onSound(null), null);
  const bad = hosts.audio.onSound({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 0, target: 100, loop: 255, frames: 0 });
  assert.equal(bad.refused, 'sound-fileidx0', 'SOUND row 0 is the fileIdx-0 unplayable marker (@0x13dcb8 cmp #0 beq) — a named refusal');
  assert.equal(els.length, 0, 'a refusal never programs an element');
  // (2) the first chapter's BGM: op93 472 -> the bgm element gets src+loop+play
  // with the volume leg FIRST (EvtPlaySound fades then starts @0x13dfb8->@0x13dfdc).
  const r472 = hosts.audio.onSound({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 472, target: 100, loop: 255, frames: 0 });
  assert.equal(r472.file, 'audio/s472.mp3');
  assert.equal(r472.loop, true, 'loop operand 255 = BGM loop (rop6LoopFromOperand)');
  const calls = hosts.audio.calls();
  // [p6-AUA] pin moved: calls[0] 'volume' -> 'stop' (THEATER EvtPlaySound @T 0x18e5b4 runs ChStopSound(bus,slot) FIRST @T 0x18e638,
  // then EvtChangeVol @T 0x18e648, then the tail ChPlaySound @T 0x18e670).
  assert.equal(calls[0].op, 'stop', 'the ChStopSound leg opens the play (engine order)');
  assert.equal(calls[1].op, 'volume', 'the fade leg precedes the play (engine order)');
  assert.equal(calls[2].op, 'play');
  const bgm = els.find((e) => e.opts.key === 'bgm');
  assert.ok(bgm.src.endsWith('audio/s472.mp3'), `the real element took the src (${bgm.src})`);
  assert.equal(bgm.loop, true);
  assert.equal(bgm.plays, 1, 'the element was asked to play');
});

test('audio: [p6-AJ] the play loop hands EVERY sound emit to the host and the real story order rides: 2009 = s255 FX then s472 BGM', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const hosts = await createRoP6TitleHosts({
    fetchBytes, fetchJson, tables: b.tables, manifest: b.manifest, surface: { width: 1280, height: 768 },
    createAudioElement: (opts) => ({ opts, src: '', loop: false, volume: 1, play() {} }),
  });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: { width: 1280, height: 768 }, audio: hosts.audio });
  loop.startBlock(2009);
  for (let i = 0; i < 4000; i += 1) {
    const r = loop.tick();
    if (r.status === 'done' || r.status === 'refused' || r.status === 'seam') break;
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
  }
  // [p6-AUA] pin moved: plays[1] was the BGM; the first voiced line now starts its dialogue voice on VOICE slot 0
  // (PrintTalk::PrintTextStart T @0x1b4e60 -> ChPlaySound(2, voice, 0, 1) @T 0x1b4f48) between the FX and the BGM, so
  // the SCRIPT story order is read from the script buses (0/1) and the voice is asserted on its own.
  const all = hosts.audio.calls().filter((c) => c.op === 'play');
  const plays = all.filter((c) => c.bus !== 2);
  assert.ok(plays.length >= 2, `the story sounded (${plays.length} plays)`);
  assert.equal(plays[0].name, 's255.mp3', 'first the one-shot FX (AA §3: one command before the music)');
  assert.equal(plays[1].name, 's472.mp3', 'then the chapter BGM through the REAL loader path');
  assert.equal(plays[1].bus, 0);
  assert.equal(plays[1].loop, true);
  const voices = all.filter((c) => c.bus === 2);
  assert.ok(voices.length >= 1, 'a voiced line of 2009 requested its dialogue voice');
  assert.deepEqual([voices[0].bus, voices[0].slot, voices[0].loop], [2, 0, false], 'ChPlaySound(2, voice, 0, loop 1): VOICE slot 0, one-shot');
});

test('epi: [p6-AJ] the loop StartGame lane restores a cleared chapter from the save the way the browser case proves it', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: { width: 1280, height: 768 }, storage });
  const se = loop.startEpisode({ epiNum: 4 });
  assert.equal(se.epiNum, 4);
  // autosave carries the armed episode word through the port envelope:
  loop.autosave({ via: 'test' });
  assert.equal(loop.lastSave.saved, true);
  const { gs } = readRoP6Save(storage);
  assert.equal(gs.epiNum, 4, 'the [GS+6] word rides the envelope (K-lane semantics, port carry)');
  assert.match(loop.startEpisode({ epiNum: -2 }).refusal, /0xc7|epinum/, 'an impossible epiNum refuses by name');
});

test('boot: [p6-AS step 10] H-CF2b — roP6FullViewFrame presents the byte-derived rect per mode (5:3 frame + frozen zoom)', () => {
  // Mode 0 (letterbox, manager mode 2): the 5:3 content frame 1:1 centred.
  assert.deepEqual(roP6FullViewFrame(1280, 768, 0),
    { mode: 0, mgr: 2, x: 0, y: 0, w: 1280, h: 768, fw: 1280, fh: 768, zoom: 100 });
  assert.deepEqual(roP6FullViewFrame(1280, 720, 0),
    { mode: 0, mgr: 2, x: 40, y: 0, w: 1200, h: 720, fw: 1200, fh: 720, zoom: 94 });
  // [p6-QX] the UI zoom truncates at both stages (THEATER `vcvt.s32.f32` RZ @0x1923a8 / @0x23f45a): an 1800 frame is
  // gm8 = trunc(140.625 + 0.5) = 141 -> +0x9c = trunc(0.5 + 141.0) = 141 (OLD 142: round-half-even's second stage took 141.5 to 142).
  assert.deepEqual(roP6FullViewFrame(1920, 1080, 0),
    { mode: 0, mgr: 2, x: 60, y: 0, w: 1800, h: 1080, fw: 1800, fh: 1080, zoom: 141 });
  // Mode 1 (fullview, manager mode 1): the full surface; the content frame
  // AND the zoom are the frozen boot values (sole callers @0x13edf0/@0x13f0c6).
  assert.deepEqual(roP6FullViewFrame(1280, 720, 1),
    { mode: 1, mgr: 1, x: 0, y: 0, w: 1280, h: 720, fw: 1200, fh: 720, zoom: 94 });
  // SetFullView's ite eq @0x152ffa: type 0 -> mode 2, ANY other -> mode 1.
  assert.equal(roP6FullViewFrame(1280, 720, 2).mode, 1, 'nonzero type is fullview (no invented mode)');
  assert.equal(roP6FullViewFrame(1280, 720, 0).mode, 0);
  // Bad dims refuse like the qte.js convention (null, never a throw).
  assert.equal(roP6FullViewFrame(-1, 720, 0), null);
  assert.equal(roP6FullViewFrame(1280, Number.NaN, 0), null);
  assert.equal(roP6FullViewFrame('1280', 720, 0), null);
});

test('boot: [p6-AS step 11] H-AX11 — screenRateGate reads the StateCheck bytes (chosen 0 fresh, flag 1 after netLogin)', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: { width: 1280, height: 768 }, storage });
  // Fresh: chosen 0 (option[rateGate], GS+0x329dd), fullview 1
  // (option[fullview], GS+0x329dc — the fresh Opt seed), flag 0 pre-login.
  assert.deepEqual(loop.screenRateGate(), { chosen: 0, fullview: 1, serverFlag: 0 });
  // The login chain arms the T4 result_switch flag ([ServerData+0x2e5]
  // @0x198694; the bridge sends result_switch:1 — AV27 §2).
  const login = loop.netLogin();
  assert.equal(login.ok, true, 'the start chain answers 0 on every leg');
  assert.deepEqual(loop.screenRateGate(), { chosen: 0, fullview: 1, serverFlag: 1 });
  // The decision stores through the existing Opt lane (saveOpt = store +
  // persist, the device's Save(3,-1,-1) @0x17e0d0) and survives a reload.
  const opt = loop.option9();
  opt[2] = 1; // chosen (GS+0x329dd)
  opt[3] = 1; // fullview type 1 (GS+0x329dc)
  assert.equal(loop.saveOpt(opt).saved, true);
  assert.deepEqual(loop.screenRateGate(), { chosen: 1, fullview: 1, serverFlag: 1 });
  // The app's reload path (readRoP6Save -> gameSwitch -> boot -> loop ->
  // netLogin): chosen rides the Opt A-slot, so the second run skips.
  const { gs: rgs } = readRoP6Save(storage);
  assert.equal(rgs.option[2], 1, 'the envelope carries chosen = 1');
  const b2 = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 }, gameSwitch: rgs });
  const loop2 = createRoP6PlayLoop({ boot: b2, tables: b2.tables, surface: { width: 1280, height: 768 }, storage });
  loop2.netLogin();
  assert.deepEqual(loop2.screenRateGate(), { chosen: 1, fullview: 1, serverFlag: 1 }, 'chosen survives the save/reload (second run skips)');
});

test('boot: [P6-C01 audit-fix] a first options-only save reboots with the native GS-init state (codex A-01)', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: { width: 1280, height: 768 }, storage });
  const newreadCount = (g) => {
    let n = 0;
    for (let i = 0; i < 99; i += 1) if (g.getChallengeNewread(i) === 1) n += 1;
    return n;
  };
  assert.equal(newreadCount(b.gameSwitch), 25, 'the fresh boot seeds the 25 SET_19 newread ones (InitChallenge)');
  assert.equal(b.gameSwitch.charPositions.length, b.tables.sheets.SET_13.count, 'the fresh boot sizes charPositions');
  // The FIRST save of the session is the ScreenRate/options Save(3):
  // A{opt} only, no D file, every other A lane unwritten (flag 0).
  const opt = loop.option9();
  opt[2] = 1;
  assert.equal(loop.saveOpt(opt).saved, true);
  const rd = readRoP6Save(storage);
  assert.equal(rd.hasD, false, 'no D checkpoint was created');
  assert.deepEqual(rd.aPresent, ['opt'], 'only the opt lane is written (SaveAData memset @0x1f0a3e + strb @0x1f09c0)');
  // The app reboot shape: the installed store goes back into boot.
  // LoadAData runs the unwritten challenge lane in init mode
  // (@0x1f07c8 -> InitChallengeData @0x1a1da4) and GS init sizes the
  // char arrays (InitCharPosition @0x1a29f4) — the 25 new indicators
  // and the 59 positions must be back, not fabricated zero bodies.
  const b2 = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 }, gameSwitch: rd.gs });
  assert.equal(newreadCount(b2.gameSwitch), 25, 'the init-mode seed restored the 25 newread entries');
  assert.equal(b2.gameSwitch.charPositions.length, b.tables.sheets.SET_13.count, 'charPositions re-sized from SET_13');
  assert.equal(b2.gameSwitch.option[2], 1, 'the saved option byte survives the reboot');
});

test('boot: [P6-C01 audit-fix] T37 sync-down persists a live K unlock through Save(9) (codex A-04)', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: { width: 1280, height: 768 }, storage });
  loop.autosave({ via: 'test' }); // a real D checkpoint first
  assert.equal(loop.lastSave.saved, true);
  const stampBefore = readRoP6Save(storage).savedAtMs;
  // A K-lane unlock lands live, then the T37 sync-down runs against the
  // built-in offline server: its THEATER tail Saves (7,6,9), and
  // Save(9)=A{3} is what carries the unlock into the file.
  b.gameSwitch.setSwitchSummary(5, null);
  const down = loop.net.syncDown();
  assert.equal(down.result, 0);
  const back = readRoP6Save(storage);
  assert.equal(back.gs.getSwitchSummary(5), 1, 'the summary unlock persisted (Save(9) @0x1ee37c)');
  assert.equal(back.hasD, true, 'the D checkpoint is still there');
  assert.equal(back.savedAtMs, stampBefore, 'the A-only trio never advanced the last-D stamp');
});
});
