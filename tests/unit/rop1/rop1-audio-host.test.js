// Consolidated unit suite (2 source files): tests/unit/rop1/rop1-audio-host.test.js
import { describe as __suiteDescribe } from 'node:test';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { FUNCTION_WIDTHS_ROP2 } from '../../../src/packs/rop2/domain/opcode.js';
import { decodeRoP2Function } from '../../../src/packs/rop2/domain/scenario.js';
import { FUNCTION_WIDTHS_ROP3 } from '../../../src/packs/rop3/domain/opcode.js';
import { FUNCTION_WIDTHS_ROP4 } from '../../../src/packs/rop4/domain/opcode.js';
import { classifyRoP4AudioId, resolveRoP4BgmOperand, resolveRoP4SfxOperand, ROP4_AUDIO_COUNT, ROP4_AUDIO_FIRST_ASSET, ROP4_AUDIO_LAST_ASSET, ROP4_BGM_ASSET_BASE, ROP4_BGM_ID_MAX, ROP4_BGM_RESTORE_ID, ROP4_SFX_ASSET_BASE, ROP4_SFX_ID_MAX } from '../../../src/packs/rop4/adapters/audio-loader.js';
import { createRoP4AudioPlayer } from '../../../src/packs/rop4/presentation/ui/audio-host.js';
import { createAudioOwner } from '../../../src/packs/rop1/adapters/audio.js';
import { SFX_GATED_BY_SFX_OPTION } from '../../../src/packs/rop1/adapters/state.js';
import { createRop1HostContext, disposeRop1HostContext, makeStubCanvas, readRop1HostFile, settle as flush } from '../../helpers/rop1-host-test-harness.js';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/audio-audit.test.js ---
await __suiteDescribe("audio-audit", async () => {
/** Audio audit: every served sound vs the raw source (node only — no browser, no images).
 *
 *  Owns ONLY this file + tests/fixtures/audio-audit/. Reads (never writes):
 *  public/assets{2,3,4}/audio* + manifest/audio.json (served), the raw VFS
 *  dumps (.analysis/rop{2,3,4}/analysis/records via the manifests), the
 *  scenario/chunk corpora, and the committed decoders/hosts
 *  (src/packs/rop4/adapters/audio-loader.js, src/packs/rop4/presentation/ui/audio-host.js,
 *  src/game/rop{2,3,4}/opcode.js, src/packs/rop2/domain/scenario.js). Never opens,
 *  views or attaches any media: evidence is asset ids, byte lengths, hashes,
 *  counts and addresses only. Claims audibility of nothing — only resolution
 *  (every referenced id lands on a served asset) and integrity (served bytes
 *  are the source bytes).
 *
 *  What each test proves, and the comparison's own limits (written here, not
 *  hidden):
 *  1-2. Pack-4 inventory + served-vs-RAW-SOURCE: every served
 *     public/assets4/audio/<hash>.ogg (87) is hashed against the raw VFS
 *     record dump it was staged from (size + sha256 both sides, plus the
 *     vfs pin inside audio.json). Raw dumps ARE available for pack 4, so
 *     this proves byte-identity served == source. LIMIT: byte-identity
 *     proves integrity, not decodability — Ogg/CRC/Vorbis validity is the
 *     sibling-owned tests/rop4-audio.test.js (87/87 Ogg-valid, 87/87
 *     vorbis ident); this file checks the OggS magic only as a tripwire.
 *  3. Id resolution: BGM op108 operand -> asset 1596+b (+0x63c), SFX op109
 *     byte -> asset 1618+u (+0x652), with the native bounds and addresses
 *     pinned read-only against src/packs/rop4/adapters/audio-loader.js. Every op108
 *     (1462) + op109 (4966) operand re-tallied from the scenario fixture
 *     under the committed width table must resolve to a served asset; a
 *     referenced-but-unserved id fails loudly by id. Unreferenced-but-served
 *     assets are reported as dead weight, not defects.
 *  4-5. Packs 2/3 at honest depth: inventory + served-vs-raw-source
 *     byte-identity (raw dumps ARE available: recordIndex-addressed .bin
 *     files; 44/44 and 49/49 hash-matched both sides). Id rules are the
 *     filename namespaces (snd/S_BG_%02d / snd/S_EFF_%02d) with the native
 *     bounds pinned by the sibling audio-policy tests; this file re-walks
 *     the chunk corpora and reports unresolved/unreferenced both ways.
 *     LIMIT: same as pack 4 — byte-identity, not a fresh Ogg decode walk;
 *     Ogg page/CRC validity for 2/3 rests on the extractor
 *     (scripts/extract_assets.py::validate_ogg, decoder note "ogg" in the
 *     served manifests) and is NOT re-proved here.
 *  6. Background-tab behaviour is DESCRIBED, never decided: pins the
 *     pause-in-place / gesture-safe-retry mechanics the hidden<->visible
 *     path is built on. Whether pausing on hide is the desired product
 *     behaviour is the recorded OPEN USER DECISION.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const FIX = path.join(ROOT, 'tests', 'fixtures', 'audio-audit');
const TALLIES = JSON.parse(fs.readFileSync(path.join(FIX, 'tallies.json'), 'utf8'));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const OGGS = Buffer.from([0x4f, 0x67, 0x67, 0x53]); // 'OggS' tripwire, never a decode

/* ---------------- pack 4: inventory (never written down before) ---------------- */

const A4 = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'audio.json'), 'utf8'));
const A4DIR = path.join(ROOT, 'public', 'assets4', 'audio');
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');

test('audio audit: pack 4 inventory — 87 tracks, 9,346,896 B, Ogg Vorbis', () => {
  assert.equal(A4.tracks.length, 87);
  assert.deepEqual(A4.counts, { tracks: 87, bgm: 22, sfx: 65, oggValid: 87, vorbisIdent: 87 });
  const bgm = A4.tracks.filter((t) => t.kind === 'bgm');
  const sfx = A4.tracks.filter((t) => t.kind === 'sfx');
  assert.equal(bgm.length, 22);
  assert.equal(sfx.length, 65);
  const total = A4.tracks.reduce((a, t) => a + t.byteLength, 0);
  const bgmBytes = bgm.reduce((a, t) => a + t.byteLength, 0);
  const sfxBytes = sfx.reduce((a, t) => a + t.byteLength, 0);
  assert.equal(total, TALLIES.pack4.totalBytes);
  assert.equal(bgmBytes, TALLIES.pack4.bgmBytes);
  assert.equal(sfxBytes, TALLIES.pack4.sfxBytes);
  assert.deepEqual(
    { ...TALLIES.pack4 },
    {
      tracks: 87, bgmTracks: 22, sfxTracks: 65, totalBytes: 9346896,
      bgmBytes: 8393267, sfxBytes: 953629, format: 'Ogg Vorbis (.ogg)',
      firstAsset: 1596, lastAsset: 1682, audioJson: 'public/assets4/audio.json',
    },
  );
  // Contiguity: the whole band 1596..1682, no gaps, no extras.
  assert.deepEqual(
    A4.tracks.map((t) => t.assetId).sort((a, b) => a - b),
    Array.from({ length: 87 }, (_, i) => 1596 + i),
  );
  // Every served file exists on disk with the staged length.
  for (const t of A4.tracks) {
    const p = path.join(A4DIR, `${t.vfs.hash}.ogg`);
    assert.ok(fs.existsSync(p), `served file missing: ${t.record} -> ${t.vfs.hash}.ogg`);
    assert.equal(fs.statSync(p).size, t.byteLength, `${t.record}: disk size != bundle byteLength`);
  }
});

/* ----------- pack 4: served-vs-RAW-SOURCE byte-identity (raw dumps exist) ----------- */

function readR4Raw(vfs, record) {
  const p = path.join(R4REC, `${String(vfs.index).padStart(4, '0')}-${vfs.hash}.bin`);
  assert.ok(fs.existsSync(p), `${record}: raw dump absent although the band declares it`);
  const raw = fs.readFileSync(p);
  assert.equal(raw.length, vfs.size, `${record}: raw dump size != manifest size`);
  assert.equal(sha256(raw), vfs.sha256, `${record}: raw dump sha256 != manifest sha256`);
  return raw;
}

test('audio audit: pack 4 served 87/87 byte-identical to the raw VFS source', () => {
  const mism = [];
  for (const t of A4.tracks) {
    const raw = readR4Raw(t.vfs, t.record);
    const served = fs.readFileSync(path.join(A4DIR, `${t.vfs.hash}.ogg`));
    if (!raw.equals(served)) mism.push(`${t.record}: served bytes != raw source bytes`);
    if (!served.slice(0, 4).equals(OGGS)) mism.push(`${t.record}: served head is not OggS`);
  }
  assert.equal(A4.tracks.length, ROP4_AUDIO_COUNT);
  assert.deepEqual(mism, [], 'every served track is the raw source bytes (asset id named above)');
});

/* ---------------- pack 4: id namespaces + referenced/unreferenced ---------------- */

test('audio audit: pack 4 resolution rule — BGM +0x63c, SFX +0x652, with addresses', () => {
  // Native range checks, read-only against the committed decoder (drift fails loudly).
  assert.equal(ROP4_BGM_ASSET_BASE, 0x63c);
  assert.equal(ROP4_BGM_ID_MAX, 0x15);
  assert.equal(ROP4_SFX_ASSET_BASE, 0x652);
  assert.equal(ROP4_SFX_ID_MAX, 0x40);
  assert.equal(ROP4_BGM_RESTORE_ID, 100);
  assert.equal(ROP4_AUDIO_FIRST_ASSET, 1596);
  assert.equal(ROP4_AUDIO_LAST_ASSET, 1682);
  // BGM op108 (EventMgr::SetPlayBg @0x83558): 0..21 -> 1596+b; 100 restore; negative stop.
  for (let b = 0; b <= 21; b += 1) {
    assert.deepEqual(resolveRoP4BgmOperand(b), { mode: 'play', assetId: 1596 + b });
  }
  assert.deepEqual(resolveRoP4BgmOperand(100), { mode: 'restore', assetId: null });
  assert.deepEqual(resolveRoP4BgmOperand(-1), { mode: 'stop', assetId: null });
  assert.throws(() => resolveRoP4BgmOperand(22), /0x15/);
  // SFX op109 (SetParam1 @0x88708, @0x8880c u8+0x652): 0..64 -> 1618+u.
  for (const u of [0, 32, 64]) assert.equal(resolveRoP4SfxOperand(u), 1618 + u);
  assert.throws(() => resolveRoP4SfxOperand(65), /0x40/);
  // The namespaces are disjoint by consumer: the shared numerals 0..21 mean
  // BGM 1596+b under op108 and SFX 1618+u under op109 — a numeral alone is meaningless.
  assert.deepEqual(classifyRoP4AudioId(1596), { kind: 'bgm', index: 0 });
  assert.deepEqual(classifyRoP4AudioId(1617), { kind: 'bgm', index: 21 });
  assert.deepEqual(classifyRoP4AudioId(1618), { kind: 'sfx', index: 0 });
  assert.deepEqual(classifyRoP4AudioId(1682), { kind: 'sfx', index: 64 });
});

test('audio audit: pack 4 every reachable-chunk id resolves; 4 SFX served but never referenced', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[108], 1);
  assert.equal(FUNCTION_WIDTHS_ROP4[109], 1);
  const scenario = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8'),
  );
  const bgmOps = [];
  const sfxOps = [];
  const walk = (chunks) => {
    for (const ch of chunks) {
      const bytes = Buffer.from(ch.hex, 'hex');
      let p = 0;
      while (p < bytes.length) {
        const op = bytes[p];
        p += 1;
        const w = FUNCTION_WIDTHS_ROP4[op];
        const ops = bytes.slice(p, p + w);
        p += w;
        if (op === 108) bgmOps.push(ops[0]);
        else if (op === 109) sfxOps.push(ops[0]);
      }
    }
  };
  for (const sc of scenario.scenes) walk(sc.functions.chunks);
  for (const sb of scenario.systemBanks) walk(sb.functions.chunks);
  assert.equal(bgmOps.length, 1462);
  assert.equal(sfxOps.length, 4966);

  const served = new Set(A4.tracks.map((t) => t.assetId));
  // Referenced but NOT served: a real gap (silence where the app has sound).
  const unresolved = [];
  const playBgm = new Set();
  let stops = 0;
  let restores = 0;
  for (const b of bgmOps) {
    const s8 = b > 127 ? b - 256 : b;
    if (s8 === 100) { restores += 1; continue; }
    if (s8 < 0) { stops += 1; continue; }
    const { assetId } = resolveRoP4BgmOperand(s8);
    playBgm.add(s8);
    if (!served.has(assetId)) unresolved.push(`op108 bgm ${s8} -> df${assetId}_0`);
  }
  const playSfx = new Set();
  for (const b of sfxOps) {
    const assetId = resolveRoP4SfxOperand(b);
    playSfx.add(b);
    if (!served.has(assetId)) unresolved.push(`op109 sfx ${b} -> df${assetId}_0`);
  }
  assert.equal(stops, 534);
  assert.equal(restores, 0);
  assert.deepEqual(unresolved, [], 'no referenced id resolves to nothing');
  assert.deepEqual(TALLIES.unresolved.pack4, []);
  // Served but never referenced: dead weight, not a defect.
  const unrefBgm = [...Array(22).keys()].filter((b) => !playBgm.has(b));
  const unrefSfx = [...Array(65).keys()].filter((u) => !playSfx.has(u));
  assert.deepEqual(unrefBgm, [], 'every BGM asset is referenced by a reachable chunk');
  assert.deepEqual(unrefSfx, [40, 50, 53, 64], 'SFX 40/50/53/64 served but never referenced');
  assert.deepEqual(TALLIES.unreferenced.pack4bgm, []);
  assert.deepEqual(TALLIES.unreferenced.pack4sfx, [40, 50, 53, 64]);
});

/* ---------------- packs 2/3: inventory + served-vs-raw + namespaces ---------------- */

function auditPack2or3(pack, manifestPath, audioDirName, rawDir, bgmPrefix, sfxPrefix) {
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, manifestPath), 'utf8'));
  const audio = man.audio;
  const bgm = audio.filter((a) => a.name.startsWith(bgmPrefix));
  const sfx = audio.filter((a) => a.name.startsWith(sfxPrefix));
  return { man, audio, bgm, sfx };
}

test('audio audit: pack 2 inventory — 44 tracks, 5,209,830 B, Ogg Vorbis', () => {
  const { audio, bgm, sfx } = auditPack2or3(
    '2', 'public/assets2/manifest.json', 'audio',
    '.analysis/rop2/analysis/records', 'snd/S_BG_', 'snd/S_EFF_',
  );
  assert.equal(audio.length, 44);
  assert.equal(bgm.length, 16);
  assert.equal(sfx.length, 28);
  assert.deepEqual(
    bgm.map((a) => a.name),
    Array.from({ length: 16 }, (_, i) => `snd/S_BG_${String(i).padStart(2, '0')}.ogg`),
  );
  assert.deepEqual(
    sfx.map((a) => a.name),
    Array.from({ length: 28 }, (_, i) => `snd/S_EFF_${String(i).padStart(2, '0')}.ogg`),
  );
  // recordIndex contiguity: BGM 811..826, SFX 827..854.
  bgm.forEach((a, i) => assert.equal(a.recordIndex, 811 + i, `${a.name} recordIndex`));
  sfx.forEach((a, i) => assert.equal(a.recordIndex, 827 + i, `${a.name} recordIndex`));
  const total = audio.reduce((x, a) => x + a.size, 0);
  assert.equal(total, TALLIES.pack2.totalBytes);
  assert.equal(total, 5209830);
  assert.equal(bgm.reduce((x, a) => x + a.size, 0), 4939489);
  assert.equal(sfx.reduce((x, a) => x + a.size, 0), 270341);
});

test('audio audit: pack 2 served 44/44 byte-identical to the raw source dumps', () => {
  const { audio } = auditPack2or3(
    '2', 'public/assets2/manifest.json', 'audio',
    '.analysis/rop2/analysis/records', 'snd/S_BG_', 'snd/S_EFF_',
  );
  const mism = [];
  for (const a of audio) {
    const rawPath = path.join(ROOT, '.analysis', 'rop2', 'analysis', 'records',
      `${String(a.recordIndex).padStart(4, '0')}-${a.recordHash}.bin`);
    assert.ok(fs.existsSync(rawPath), `${a.name}: raw dump absent although the corpus declares it`);
    const raw = fs.readFileSync(rawPath);
    if (raw.length !== a.size || sha256(raw) !== a.sha256) {
      mism.push(`${a.name}: raw dump != manifest pin`);
      continue;
    }
    const served = fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'audio', `${a.id}.ogg`));
    if (!raw.equals(served)) mism.push(`${a.name}: served bytes != raw source bytes`);
    if (!served.slice(0, 4).equals(OGGS)) mism.push(`${a.name}: served head is not OggS`);
  }
  assert.deepEqual(mism, [], 'every served pack-2 track is the raw source bytes (name above)');
});

test('audio audit: pack 2 every reachable-chunk id resolves; nothing unreferenced', () => {
  assert.equal(FUNCTION_WIDTHS_ROP2[0x42], 1);
  assert.equal(FUNCTION_WIDTHS_ROP2[0x43], 1);
  assert.equal(FUNCTION_WIDTHS_ROP2[0x18], 0);
  const json = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
  assert.equal(json.scenes.length, 156);
  const s8 = (b) => (b > 127 ? b - 256 : b);
  let c66 = 0;
  let c67 = 0;
  const h66 = new Set();
  const h67 = new Set();
  const unresolved = [];
  let chunks = 0;
  for (let i = 0; i < json.scenes.length; i += 1) {
    for (const ch of json.scenes[i].functions?.chunks ?? []) {
      chunks += 1;
      const fns = decodeRoP2Function(ch.hex, { mapId: i, chunkId: ch.id });
      for (const fn of fns) {
        if (fn.opcode === 0x42) {
          c66 += 1;
          const v = s8(fn.operands[0]);
          if (v === -1 || v === 100) continue; // stop / scene-default: modes, not assets
          if (v < 0 || v > 15) unresolved.push(`SCR_M_${i}#${ch.id}: op66 BGM ${v}`);
          else h66.add(v);
        } else if (fn.opcode === 0x43) {
          c67 += 1;
          const v = s8(fn.operands[0]);
          if (v < 0 || v > 27) unresolved.push(`SCR_M_${i}#${ch.id}: op67 SFX ${v}`);
          else h67.add(v);
        }
      }
    }
  }
  assert.equal(chunks, 2595);
  // SCR_M_90 func#53 decodes on the global table (op33 is a 4-byte token,
  // `mov r2,#4` @0x3ae48): the old non-native 1-byte op33 exception hid the
  // chunk's `66 06` BGM site (475 -> 476).
  assert.equal(c66, 476);
  // F4 p2a-op55-width: op55 is a 2-byte token (@0x3a748 `mov r2,#2`), so the
  // corrected re-walk reveals the 7 op67 SFX sites the width-3 parse swallowed
  // as op55's phantom 3rd operand (1579 -> 1586). MOVE-BACK-MEANS (1579):
  // revert FUNCTION_WIDTHS_ROP2[55] to 3.
  // The same SCR_M_90 func#53 native decode (op33 width 4 @0x3ae48) also
  // restores one op67 SFX site the 1-byte op33 exception swallowed (1587).
  assert.equal(c67, 1587);
  assert.deepEqual(unresolved, [], 'no pack-2 referenced id resolves to nothing');
  // Native bounds: LoadBGMSound @0x717dc cmp r5,#0xf (0..15), LoadEffectSound
  // @0x716e8 cmp r8,#0x1c (0..27); every id in both ranges is referenced.
  assert.deepEqual([...h66].sort((a, b) => a - b), [...Array(16).keys()]);
  assert.deepEqual([...h67].sort((a, b) => a - b), [...Array(28).keys()]);
  assert.deepEqual(TALLIES.unreferenced.pack2bgm, []);
  assert.deepEqual(TALLIES.unreferenced.pack2sfx, []);
});

test('audio audit: pack 3 inventory — 49 tracks, 5,875,581 B, Ogg Vorbis', () => {
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'manifest.json'), 'utf8'));
  const bgm = man.audio.filter((a) => a.name.startsWith('snd/S_BG_'));
  const sfx = man.audio.filter((a) => a.name.startsWith('snd/S_EFF_'));
  assert.equal(man.audio.length, 49);
  assert.equal(bgm.length, 16);
  assert.equal(sfx.length, 33);
  bgm.forEach((a, i) => assert.equal(a.name, `snd/S_BG_${String(i).padStart(2, '0')}.ogg`));
  sfx.forEach((a, i) => assert.equal(a.name, `snd/S_EFF_${String(i).padStart(2, '0')}.ogg`));
  // recordIndex contiguity: BGM 997..1012, SFX 1013..1045.
  bgm.forEach((a, i) => assert.equal(a.recordIndex, 997 + i, `${a.name} recordIndex`));
  sfx.forEach((a, i) => assert.equal(a.recordIndex, 1013 + i, `${a.name} recordIndex`));
  assert.equal(man.audio.reduce((x, a) => x + a.size, 0), 5875581);
  assert.equal(bgm.reduce((x, a) => x + a.size, 0), 5581040);
  assert.equal(sfx.reduce((x, a) => x + a.size, 0), 294541);
  assert.equal(TALLIES.pack3.totalBytes, 5875581);
});

test('audio audit: pack 3 served 49/49 byte-identical to the raw source dumps', () => {
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'manifest.json'), 'utf8'));
  const mism = [];
  for (const a of man.audio) {
    const rawPath = path.join(ROOT, '.analysis', 'rop3', 'analysis', 'records',
      `${String(a.recordIndex).padStart(4, '0')}-${a.recordHash}.bin`);
    assert.ok(fs.existsSync(rawPath), `${a.name}: raw dump absent although the corpus declares it`);
    const raw = fs.readFileSync(rawPath);
    if (raw.length !== a.size || sha256(raw) !== a.sha256) {
      mism.push(`${a.name}: raw dump != manifest pin`);
      continue;
    }
    const served = fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'audio', `${a.id}.ogg`));
    if (!raw.equals(served)) mism.push(`${a.name}: served bytes != raw source bytes`);
    if (!served.slice(0, 4).equals(OGGS)) mism.push(`${a.name}: served head is not OggS`);
  }
  assert.deepEqual(mism, [], 'every served pack-3 track is the raw source bytes (name above)');
});

test('audio audit: pack 3 ids — op91 BGM 0..15 all resolve; op92 SFX 27+30 served but never referenced', () => {
  // Renumbered RoP2 trio: op91 set-BGM / op92 SFX / op28 release (widths 1/1/0).
  assert.equal(FUNCTION_WIDTHS_ROP3[91], 1);
  assert.equal(FUNCTION_WIDTHS_ROP3[92], 1);
  assert.equal(FUNCTION_WIDTHS_ROP3[28], 0);
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'maps.json'), 'utf8'));
  assert.equal(m.scenes.length, 221);
  let c91 = 0;
  let c92 = 0;
  const h91 = new Set();
  const h92 = new Set();
  const unresolved = [];
  let chunks = 0;
  for (let i = 0; i < m.scenes.length; i += 1) {
    for (const ch of m.scenes[i].functions?.chunks ?? []) {
      chunks += 1;
      const bytes = Buffer.from(ch.hex, 'hex');
      let p = 0;
      while (p < bytes.length) {
        const op = bytes[p];
        p += 1;
        const w = FUNCTION_WIDTHS_ROP3[op];
        const ops = bytes.slice(p, p + w);
        p += w;
        if (op === 91) {
          c91 += 1;
          const b = ops[0];
          const v = b > 127 ? b - 256 : b;
          if (v === -1 || v === 100) continue; // stop / scene-default: modes, not assets
          if (v < 0 || v > 15) unresolved.push(`scene ${i}#${ch.id}: op91 BGM ${v}`);
          else h91.add(v);
        } else if (op === 92) {
          c92 += 1;
          const v = ops[0];
          if (v < 0 || v > 32) unresolved.push(`scene ${i}#${ch.id}: op92 SFX ${v}`);
          else h92.add(v);
        }
      }
    }
  }
  assert.equal(chunks, 3774);
  assert.equal(c91, 865);
  assert.equal(c92, 2341);
  assert.deepEqual(unresolved, [], 'no pack-3 referenced id resolves to nothing');
  assert.deepEqual([...h91].sort((a, b) => a - b), [...Array(16).keys()]);
  const unrefSfx = [...Array(33).keys()].filter((u) => !h92.has(u));
  assert.deepEqual(unrefSfx, [27, 30], 'SFX 27/30 served but never referenced (dead weight, not a defect)');
  assert.deepEqual(TALLIES.unreferenced.pack3sfx, [27, 30]);
  assert.deepEqual(TALLIES.unreferenced.pack3bgm, []);
});

/* ---------------- background-tab: described, never decided ---------------- */

function fakeAudioElement() {
  return {
    src: '',
    currentTime: 0,
    paused: true,
    volume: 1,
    play() { this.paused = false; return Promise.resolve(); },
    pause() { this.paused = true; },
    load() {},
    remove() { this.removed = true; },
  };
}

test('audio audit: background-tab behaviour described — pause in place, gesture-safe retry, no policy choice', () => {
  // Recorded native/app behaviour (proved by tests/audio-lifecycle.test.js,
  // described here — the user decides whether it SHOULD behave this way):
  // hidden (visibilitychange hidden / pagehide / blur): gas timer paused,
  // playtime frozen, BGM paused IN PLACE (SM_StopSound native), minigame
  // controller setActive(false). Visible (visibilitychange visible /
  // pageshow / focus): clocks resume, the desired track is re-issued through
  // the gesture-safe retry path (token reused, { retry: true }); silent BGM
  // never spins a player. The pack-4 phone case (rop4-mobile-audio-bgm)
  // describes backgrounding as leaving pack-4 elements untouched.
  const made = [];
  const player = createRoP4AudioPlayer({
    createAudio: (src) => {
      const el = fakeAudioElement();
      el.src = src;
      made.push(el);
      return el;
    },
  });
  // The mechanics the background path is built on: a live BGM voice can be
  // stopped (the hide leg) and a later play re-issues the desired track.
  assert.equal(player.playBgm({ kind: 'bgm', action: 'play', bgmId: 6, src: '/assets4/audio/x.ogg', loop: true }), 'pending');
  assert.equal(player.snapshot().liveBgm, true);
  assert.equal(player.playBgm({ kind: 'bgm', action: 'stop' }), 'stopped');
  assert.equal(player.snapshot().liveBgm, false);
  assert.equal(player.playBgm({ kind: 'bgm', action: 'play', bgmId: 6, src: '/assets4/audio/x.ogg', loop: true }), 'pending');
  assert.equal(player.snapshot().bgmKey, 'bgm:6');
  // Autoplay-block retry (the gesture-safe visible leg) settles flagged and
  // replays from the gesture without inventing a new track.
  assert.equal(typeof player.retryBlocked, 'function');
  // SFX never touch the BGM voice, so a background SFX (if any ever fired)
  // could not cut or restart room music through this player.
  assert.equal(player.playSfx({ kind: 'sfx', action: 'play', byte: 0, src: '/assets4/audio/y.ogg', loop: false }), 'pending');
  assert.equal(player.snapshot().bgmKey, 'bgm:6');
  // OPEN USER DECISION (unchanged by this audit): whether hidden tabs SHOULD
  // pause (current) or keep playing. This test takes no position.
});
});

// --- tests/audio-lifecycle.test.js ---
await __suiteDescribe("audio-lifecycle", async () => {
/** PKG-G audio + background lifecycle (R17/R57/R58/R59/R60/R20).
 *
 * Real production behavior over the modular Pack-1 lanes: the ACTUAL
 * `createAudioOwner` (direct import), `installFirstGestureHooks` /
 * `toggleFullscreen` / `playEffectSound` / `previewMenuSound` (through
 * `createRop1HostContext`), and the ACTUAL chrome/frame-loop visibility
 * lifecycle listeners installed on fake document/window seams.
 *
 * Native evidence: GameFrame_HideNotify 0x3d768 (SM_StopSound,
 * PlaytimePause(1), TimerPause(1)), MainFrame_HideNotify 0x4e294
 * (MyTimer_unSetTimer, Stop), GameFrame_ShowNotify 0x3d748 (SM_PlayBg(1),
 * PlaytimePause(0), TimerPause(0)); onMsgLoadMap 0x50bfc -> releaseMap
 * 0x50b70 -> res_freeBGMSound 0x5c62c + CheckAndPlayBGM 0x5ca8c (restart
 * from 0); SM_SetPlayEff 0x5c280 inert (PlayLoadedEffect 0x5c64c has no
 * gate); SM_SetVolume(level*20); immersive enterImmersiveMode +
 * portrait screenOrientation=1.
 */

// Direct modular owner with fake players (+ optional AudioContext factory).
function ownerFixtureWithHelpers({ withGain = false, suspended = false, nativeSoundPool = false } = {}) {
  const log = { created: [], plays: [], notices: [] };
  const gains = [];
  const ctxState = { resumes: 0 };
  const makePlayer = (src) => {
    const el = {
      src, volume: 1, currentTime: 7.5, loop: false, paused: false,
      removed: false, loads: 0, onended: null, onerror: null,
      play() { el.paused = false; log.plays.push(el); return Promise.resolve(); },
      pause() { el.paused = true; },
      load() { el.loads += 1; },
      removeAttribute() { el.removed = true; },
    };
    log.created.push(el);
    return el;
  };
  const audioContextFactory = withGain ? () => {
    const ctx = {
      state: suspended ? 'suspended' : 'running',
      destination: {},
      createMediaElementSource() {
        return { connect() {} };
      },
      createGain() {
        const gain = { gain: { value: -1 }, connect() {} };
        gains.push(gain);
        return gain;
      },
      resume() {
        ctxState.resumes += 1;
        ctx.state = 'running';
        return Promise.resolve();
      },
    };
    return ctx;
  } : undefined;
  const owner = createAudioOwner({
    createPlayer: makePlayer,
    notify: (message) => { log.notices.push(String(message)); },
    noticeSeqOf: () => 0,
    createAudioContext: audioContextFactory,
    nativeSoundPool,
  });
  return { log, gains, ctxState, owner };
}

test('same-key re-request coalesces without a new element', async () => {
  const { log, owner } = ownerFixtureWithHelpers();
  assert.equal(owner.startBgm('bgm:1', 'a.ogg'), 'pending');
  await flush();
  assert.equal(owner.snapshot().ok, true);
  assert.equal(owner.startBgm('bgm:1', 'a.ogg'), 'coalesced-playing');
  assert.equal(log.created.length, 1, 'no replacement player spun');
});

test('markRoomTransition restarts the same key from offset 0 (R57)', async () => {
  const { log, owner } = ownerFixtureWithHelpers();
  assert.equal(owner.startBgm('bgm:1', 'a.ogg'), 'pending');
  await flush();
  assert.equal(owner.snapshot().ok, true);
  assert.equal(owner.markRoomTransition(), true);
  const outcome = owner.startBgm('bgm:1', 'a.ogg');
  assert.ok(outcome === 'pending' || outcome === 'retried', `restart, got ${outcome}`);
  assert.equal(log.created.length, 2, 'fresh element created');
  assert.equal(log.created[1].currentTime, 0, 'restart from offset 0');
  assert.equal(log.created[0].removed, true, 'old clip released (res_freeBGMSound)');
  await flush();
  assert.equal(owner.snapshot().ok, true);
  // One-shot: consumed, so the next same-key request coalesces again.
  assert.equal(owner.startBgm('bgm:1', 'a.ogg'), 'coalesced-playing');
  assert.equal(log.created.length, 2, 'no further replacement');
});

// onMsgLoadMap 0x50c08 -> releaseMap 0x50bdc -> SM_ReleaseBgSnd
// frees the clip while retaining _iBgIdx. SM_CheckReloadBg 0x5c2e0..0x5c308
// compares only that ID; onMsgMapEvent 0x397f4..0x39800 skips equal IDs.
// CheckAndPlayBGM 0x5ca70..0x5ca78 cannot reload current ID 0xff.
// Approved ROP1-B58 (S16-04) / ROP1-B75 (S19-06): reload freed clip so map106 plays BGM7.
for (const route of [0, 1]) test(`ROP1-B58 / ROP1-B75: shipped opening route ${route} reloads and plays in map106`, async () => {
  const s = new GameSession({
    mapsJson: JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL))),
    spritesJson: JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL))),
  });
  const { owner, log } = ownerFixtureWithHelpers();
  const c = createRop1HostContext({ session: s, screen: 'game', request: 1 });
  const transitions = [];
  async function service() {
    const effects = s.drainEffects();
    for (const entry of effects.filter(e => e.type === 'mapEnter')) {
      const key = c.nativeMapBgmKey(effects, entry);
      const reload = owner.markRoomTransition({ nativePack1: true, key });
      owner.startBgm(key, `${key}.ogg`, { nativeRoom: true, nativeMapLoad: true });
      await flush();
      transitions.push({ mapId: entry.mapId, key, reload, phase: owner.snapshot().nativeRoomPhase });
    }
    owner.serviceNativeBgm(); // EventMgr owner, never GameFrame's first draw.
    if (s.mapId === 106) {
      assert.equal(owner.snapshot().nativeRoomPhase, 'playing');
      assert.equal(log.plays.length, 2, 'map106 reloads and plays BGM7');
    }
  }
  s.startNewGame({ route });
  await service();
  for (let frame = 0; frame < 2000 && s.mapId !== 0; frame++) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick();
    s.didRender();
    await service();
  }
  assert.deepEqual(transitions, [
    { mapId: 105, key: 'bgm:7', reload: true, phase: 'playing' },
    { mapId: 106, key: 'bgm:7', reload: true, phase: 'playing' },
    { mapId: 0, key: 'bgm:2', reload: true, phase: 'playing' },
  ]);
  assert.deepEqual(log.plays.map(player => player.src), ['bgm:7.ogg', 'bgm:7.ogg', 'bgm:2.ogg']);
  assert.equal(log.created.length, 3);
  assert.equal(log.created[0].removed, true, 'the map105 clip was actually freed');
  disposeRop1HostContext(c);
});

// SM_CheckReloadBg 0x5c2e0 returns 0 for a same index in the APK.
// Under Approved ROP1-B58 (S16-04) and ROP1-B75 (S19-06), every non-null Pack1
// room transition reloads the destination track immediately (both 105->106 and equal-index rooms).
test('Approved ROP1-B58 (S16-04) / ROP1-B75 (S19-06): equal-key room transitions reload immediately', async () => {
  const { owner, log } = ownerFixtureWithHelpers();
  assert.equal(owner.markRoomTransition({ nativePack1: true, key: 'bgm:2' }), true);
  owner.startBgm('bgm:2', 'bgm:2.ogg', { nativeRoom: true, nativeMapLoad: true });
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(owner.markRoomTransition({ nativePack1: true, key: 'bgm:2' }), true);
  assert.equal(owner.snapshot().nativeRoomPhase, 'selected');
  owner.startBgm('bgm:2', 'bgm:2.ogg', { nativeRoom: true, nativeMapLoad: true });
  await flush();
  assert.equal(owner.snapshot().nativeRoomPhase, 'playing');
  assert.equal(log.plays.length, 2);
});

test('hidden pause settles the slot; only an explicit retry recreates (R17)', async () => {
  const { log, owner } = ownerFixtureWithHelpers();
  owner.startBgm('bgm:1', 'a.ogg');
  await flush();
  assert.equal(owner.snapshot().ok, true);
  assert.equal(owner.pauseBgm(), 'paused');
  assert.equal(log.created[0].paused, true, 'element paused in place');
  assert.equal(owner.snapshot().ok, false, 'slot settled, not playing');
  assert.equal(
    owner.startBgm('bgm:1', 'a.ogg'),
    'coalesced-blocked',
    'background ticks must not spin replacements',
  );
  assert.equal(log.created.length, 1, 'no replacement without a retry');
  assert.equal(owner.startBgm('bgm:1', 'a.ogg', { retry: true }), 'retried');
  assert.equal(log.created.length, 2, 'explicit retry recreates');
});

test('Pack1 volume row updates kept live BGM and live SFX immediately (R59 / ROP1-B96)', async () => {
  // Approved ROP1-B96 (S16-03): OptionMenu_OnMsgOpen 0x5a930 freed BGM in the APK so
  // SM_SetVolume 0x5c4dc only saw effects while PlayBgmSound 0x5c6fc -> SetBgmVolume 0x5c4e0
  // applied the stored level on reload. Pack 1 keeps the live clip across Options, so
  // setVolume updates the live BGM GainNode / element volume immediately as well.
  const live = ownerFixtureWithHelpers({ withGain: true, nativeSoundPool: true });
  live.owner.startBgm('bgm:1', 'a.ogg');
  await flush();
  assert.equal(live.gains.length, 1, 'BGM routed through a GainNode');
  assert.equal(live.gains[0].gain.value, 1, 'level 5 is unity');
  assert.equal(live.owner.playSfx('eff.ogg'), 'pending-load', 'Pack1 sample waits for decode readiness');
  live.log.created[1].oncanplaythrough();
  await flush();
  assert.equal(live.gains.length, 2, 'SFX routed through its own GainNode');
  live.owner.setVolume(0);
  assert.equal(live.gains[0].gain.value, 0, 'kept Pack1 BGM applies row 0 immediately');
  assert.equal(live.gains[1].gain.value, 0, 'live SFX applies row 0 immediately');
  live.owner.setVolume(3);
  // Approved ROP1-B23 (S08-13) / ROP1-B96 (S16-03): level 3 scales linearly to 3/5 = 0.6 on both kept Pack1 BGM and live SFX.
  assert.equal(live.gains[0].gain.value, 0.6, 'kept Pack1 BGM follows the linear level immediately');
  assert.equal(live.gains[1].gain.value, 0.6, 'live SFX follows the new level immediately');
  live.owner.setVolume(0);
  assert.equal(live.gains[0].gain.value, 0, 'kept Pack1 BGM mutes again on level 0');
  live.owner.stopBgm();
  live.owner.startBgm('bgm:2', 'b.ogg');
  await flush();
  assert.equal(live.gains.length, 3, 'a later BGM gets a fresh gain');
  assert.equal(live.gains[2].gain.value, 0, 'the next BGM starts at the stored level');
  // Without an AudioContext the legacy element volume still applies.
  const plain = ownerFixtureWithHelpers({ withGain: false, nativeSoundPool: true });
  plain.owner.startBgm('bgm:1', 'a.ogg');
  await flush();
  plain.owner.setVolume(0);
  assert.equal(plain.log.created[0].volume, 0, 'kept element fallback applies row 0 immediately');
  plain.owner.setVolume(2);
  assert.equal(plain.log.created[0].volume, 0.4, 'kept element fallback scales level 2 linearly to 0.4');
  plain.owner.setVolume(0);
  plain.owner.stopBgm();
  plain.owner.startBgm('bgm:2', 'b.ogg');
  assert.equal(plain.log.created[1].volume, 0, 'next element fallback uses the stored level');

  const legacy = ownerFixtureWithHelpers({ withGain: true });
  legacy.owner.startBgm('bgm:1', 'a.ogg');
  await flush();
  legacy.owner.setVolume(0);
  assert.equal(legacy.gains[0].gain.value, 0, 'legacy packs keep updating live BGM');
});

test('gesture retry resumes a suspended audio graph (R59)', async () => {
  const { ctxState, owner } = ownerFixtureWithHelpers({ withGain: true, suspended: true });
  owner.startBgm('bgm:1', 'a.ogg', { retry: true });
  await flush();
  assert.equal(ctxState.resumes, 1, 'context resumed inside the gesture path');
});

function runPlayEffect({ sfxOn = true, muted = false, gateCurrent = true, entry = { src: 's.ogg' } } = {}) {
  const played = [];
  const notices = [];
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    gate: { issue: () => 'tok', isCurrent: () => gateCurrent },
    muted,
    sfxEnabled: sfxOn,
    manifest: entry ? { audioByName: new Map([['snd/_S_EFF_04.ogg', entry]]) } : { audioByName: new Map() },
    notify: (message) => { notices.push(String(message)); },
    audioOwner: { playSfx: (src) => { played.push(src); return 'pending'; } },
  });
  try {
    c.playEffectSound(4, 'tok');
  } finally {
    disposeRop1HostContext(c);
  }
  return { played, notices };
}
function runPreviewMenu({ sfxOn = true, muted = false, entry = { src: 'm.ogg' } } = {}) {
  const played = [];
  const notices = [];
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    muted,
    sfxEnabled: sfxOn,
    sfxEntry: () => entry,
    notify: (message) => { notices.push(String(message)); },
    audioOwner: { playSfx: (src) => { played.push(src); return 'pending'; } },
  });
  c.api.sfxEntry = () => entry;
  try {
    c.previewMenuSound();
  } finally {
    disposeRop1HostContext(c);
  }
  return { played, notices };
}

test('SFX row honors the approved Pack1 effect-off correction (ROP1-B51)', () => {
  assert.equal(SFX_GATED_BY_SFX_OPTION, true, 'the approved correction is unconditional');
  // The native citation lives in the comment owning the declaration.
  const stateSrc = readRop1HostFile('src/packs/rop1/adapters/state.js');
  const declAt = stateSrc.indexOf('export const SFX_GATED_BY_SFX_OPTION');
  assert.ok(declAt > 0, 'single policy declaration present');
  assert.ok(
    stateSrc.slice(Math.max(0, declAt - 900), declAt).includes('SM_SetPlayEff'),
    'native setter cited at the policy switch',
  );
  assert.ok(
    readRop1HostFile('src/packs/rop1/adapters/audio.js').includes('ROP1-B51'),
    'the approved gate is cited at the Pack1 playback site',
  );
  assert.deepEqual(runPlayEffect({ sfxOn: false }).played, []);
  assert.deepEqual(runPlayEffect({ muted: true }).played, []);
  assert.deepEqual(runPlayEffect({ gateCurrent: false }).played, []);
  assert.deepEqual(runPreviewMenu({ sfxOn: false }).played, []);
  assert.deepEqual(runPreviewMenu({ muted: true }).played, []);
  assert.deepEqual(runPlayEffect({ sfxOn: true }).played, ['s.ogg']);
  assert.deepEqual(runPreviewMenu({ sfxOn: true }).played, ['m.ogg']);
  // Missing assets stay truthful instead of inventing sound.
  const missing = runPlayEffect({ entry: null });
  assert.deepEqual(missing.played, []);
  assert.ok(missing.notices.some((text) => /효과음 4번 자료가 없습니다/.test(text)));
});

function gestureFixture({ coarse = true, withDocument = true } = {}) {
  const listeners = {};
  const calls = { full: 0, unlock: 0, resume: 0 };
  const order = [];
  // Create the context without a document so the audio lane's own
  // registration stays inert; the fixture then binds its fake document
  // and registers exactly once through the per-context seam.
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    toggleFullscreen: () => { calls.full += 1; order.push('immersive'); return null; },
    unlockAudio: () => { calls.unlock += 1; order.push('unlock'); },
  });
  const owner = { resumeAudio() { calls.resume += 1; order.push('resume'); return true; } };
  let installed = false;
  let reinstalled = true;
  if (withDocument) {
    const fakeDoc = {
      addEventListener: (type, fn) => {
        (listeners[type] ??= []).push(fn);
      },
      removeEventListener: (type, fn) => {
        const list = listeners[type];
        if (!list) return;
        const at = list.indexOf(fn);
        if (at >= 0) list.splice(at, 1);
      },
    };
    const fakeWin = {
      matchMedia: () => ({ matches: coarse }),
    };
    c.doc = fakeDoc;
    c.win = fakeWin;
    c.runtime.document = fakeDoc;
    c.runtime.window = fakeWin;
    installed = c.installFirstGestureHooks(owner);
    reinstalled = c.installFirstGestureHooks(owner);
  } else {
    installed = c.installFirstGestureHooks(owner);
    reinstalled = installed;
  }
  const fire = (type, event) => {
    const fns = listeners[type] ?? [];
    for (const fn of [...fns]) fn(event);
    return fns.length;
  };
  return { calls, listeners, c, owner, order, installed, reinstalled, fire };
}

test('first gesture unlocks audio and attempts fullscreen once (R20/R60)', (t) => {
  const fix = gestureFixture({ coarse: true });
  t.after(() => disposeRop1HostContext(fix.c));
  assert.equal(fix.installed, true, 'hooks register');
  assert.equal(fix.reinstalled, false, 'exactly once per page');
  assert.ok((fix.listeners.pointerup ?? []).length >= 1, 'pointerup wired (activation event)');
  assert.ok((fix.listeners.click ?? []).length >= 1, 'document click delegates overlay buttons');
  assert.ok((fix.listeners.keydown ?? []).length >= 1, 'keydown wired');
  // A touch pointerup (activation-triggering, unlike pointerdown) retries
  // audio AND attempts the immersive shell once.
  assert.ok(fix.fire('pointerup', { isTrusted: true }) >= 1);
  assert.equal(fix.calls.unlock, 1, 'audio retried on pointerup');
  assert.equal(fix.calls.resume, 1, 'graph resumed on pointerup');
  assert.equal(fix.calls.full, 1, 'fullscreen attempted once');
  fix.fire('pointerup', { isTrusted: true });
  assert.equal(fix.calls.unlock, 2, 'audio retry stays live');
  assert.equal(fix.calls.full, 1, 'fullscreen never re-attempted');
  // Overlay DOM button activation reaches the same path via click.
  fix.fire('click', { isTrusted: true });
  assert.equal(fix.calls.unlock, 3, 'overlay button activation unlocks');
  // Untrusted synthetic events never drive shell or audio.
  fix.fire('pointerup', { isTrusted: false });
  assert.equal(fix.calls.unlock, 3, 'untrusted event ignored');
  assert.equal(fix.calls.full, 1, 'untrusted event never fullscreens');
});

test('handled native Enter reuses the trusted gesture callback before owner activation', (t) => {
  const fix = gestureFixture({ coarse: true });
  t.after(() => disposeRop1HostContext(fix.c));
  assert.equal(fix.listeners.pointerup[0], fix.listeners.click[0],
    'pointerup and click share the existing activation callback');
  fix.owner.resumeAudio = () => { fix.order.push('resume'); fix.calls.resume += 1; return true; };
  fix.c.unlockAudio = () => { fix.order.push('unlock'); fix.calls.unlock += 1; };
  fix.c.toggleFullscreen = () => { fix.order.push('immersive'); fix.calls.full += 1; return null; };
  fix.c.activateFirstGesture({ key: 'Enter', isTrusted: false });
  assert.deepEqual(fix.calls, { full: 0, unlock: 0, resume: 0 }, 'synthetic Enter stays inert');
  fix.c.activateFirstGesture({ key: 'Enter', isTrusted: true });
  assert.deepEqual(fix.calls, { full: 1, unlock: 1, resume: 1 });
  assert.deepEqual(fix.order, ['resume', 'unlock', 'immersive']);
  fix.fire('pointerup', { isTrusted: true });
  assert.deepEqual(fix.calls, { full: 1, unlock: 2, resume: 2 }, 'existing pointer path and fullscreen latch remain live');
});

test('fine-pointer devices keep audio unlock but never auto-fullscreen', (t) => {
  const fix = gestureFixture({ coarse: false });
  t.after(() => disposeRop1HostContext(fix.c));
  fix.fire('pointerup', { isTrusted: true });
  assert.equal(fix.calls.unlock, 1, 'audio still retried');
  assert.equal(fix.calls.full, 0, 'desktop keeps the F alias only');
});

test('gesture hooks are inert without a DOM', (t) => {
  const fix = gestureFixture({ withDocument: false });
  t.after(() => disposeRop1HostContext(fix.c));
  assert.equal(fix.installed, false);
});

function fullscreenFixture({ docOver = {}, elOver = {}, orientOver } = {}) {
  const calls = { request: 0, webkitRequest: 0, exit: 0, locked: [], notices: [] };
  const statusEl = {};
  Object.defineProperty(statusEl, 'textContent', {
    configurable: true,
    enumerable: true,
    get() { return ''; },
    set(value) { calls.notices.push(String(value)); },
  });
  const fakeDoc = {
    fullscreenElement: null,
    webkitFullscreenElement: undefined,
    fullscreenEnabled: true,
    exitFullscreen: () => { calls.exit += 1; return Promise.resolve(); },
    documentElement: {
      requestFullscreen: () => { calls.request += 1; return Promise.resolve(); },
      ...elOver,
    },
    addEventListener() {},
    removeEventListener() {},
    getElementById: (id) => (id === 'status' ? statusEl : null),
    ...docOver,
  };
  const fakeWin = {
    screen: {
      orientation: {
        lock: (mode) => { calls.locked.push(mode); return Promise.resolve(); },
      },
    },
    addEventListener() {},
    removeEventListener() {},
  };
  if (orientOver === null) fakeWin.screen.orientation = undefined;
  const canvas = makeStubCanvas({ ownerDocument: fakeDoc });
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 },
    canvas,
    doc: fakeDoc,
    win: fakeWin,
    runtime: { window: fakeWin, document: fakeDoc },
  });
  const out = c.toggleFullscreen();
  return { calls, c, out };
}

test('toggleFullscreen enters fullscreen then portrait-locks (R20)', async (t) => {
  const fix = fullscreenFixture();
  t.after(() => disposeRop1HostContext(fix.c));
  await fix.out;
  await flush();
  assert.equal(fix.calls.request, 1, 'unprefixed API used');
  assert.deepEqual(fix.calls.locked, ['portrait'], 'portrait locked after entry');
  assert.deepEqual(fix.calls.notices, [], 'no error surface on success');
});

test('toggleFullscreen failures notify instead of the reload-only error panel', async (t) => {
  const denied = fullscreenFixture({
    elOver: {
      requestFullscreen: () => Promise.reject(new Error('denied')),
    },
  });
  t.after(() => disposeRop1HostContext(denied.c));
  await denied.out.catch(() => {});
  await flush();
  assert.ok(denied.calls.notices.length >= 1, 'failure surfaced as a notice');
  assert.deepEqual(denied.calls.locked, [], 'no lock after a denial');
  const webkitCalls = { request: 0, webkitRequest: 0, exit: 0, locked: [], notices: [] };
  const webkitStatusEl = {};
  Object.defineProperty(webkitStatusEl, 'textContent', {
    configurable: true,
    enumerable: true,
    get() { return ''; },
    set(value) { webkitCalls.notices.push(String(value)); },
  });
  const webkitDoc = {
    fullscreenElement: null,
    fullscreenEnabled: false,
    documentElement: {
      requestFullscreen: undefined,
      webkitRequestFullscreen: () => { webkitCalls.webkitRequest += 1; },
    },
    addEventListener() {},
    removeEventListener() {},
    getElementById: (id) => (id === 'status' ? webkitStatusEl : null),
  };
  const webkitWin = {
    screen: { orientation: { lock: (mode) => { webkitCalls.locked.push(mode); } } },
    addEventListener() {},
    removeEventListener() {},
  };
  const webkitCanvas = makeStubCanvas({ ownerDocument: webkitDoc });
  const webkitC = createRop1HostContext({
    GAME_PACK: { id: 1 },
    canvas: webkitCanvas,
    doc: webkitDoc,
    win: webkitWin,
    runtime: { window: webkitWin, document: webkitDoc },
  });
  t.after(() => disposeRop1HostContext(webkitC));
  webkitC.toggleFullscreen();
  await flush();
  assert.equal(webkitCalls.webkitRequest, 1, 'prefixed iOS API used when unprefixed is absent');
  assert.deepEqual(webkitCalls.locked, ['portrait'], 'portrait lock still attempted');
  assert.deepEqual(webkitCalls.notices, [], 'prefixed success never notifies');
});

test('toggleFullscreen exits when already fullscreen and hints when unavailable', async (t) => {
  const fix = fullscreenFixture({ docOver: { fullscreenElement: {} } });
  t.after(() => disposeRop1HostContext(fix.c));
  await flush();
  assert.equal(fix.calls.exit, 1, 'exit path used');
  const none = fullscreenFixture({
    docOver: { fullscreenEnabled: false, webkitFullscreenEnabled: false },
    elOver: { requestFullscreen: undefined },
  });
  t.after(() => disposeRop1HostContext(none.c));
  await flush();
  assert.equal(none.calls.request, 0, 'nothing attempted');
  assert.ok(none.calls.notices.length >= 1, 'unavailability hinted, never reportError');
});

function lifecycleFixture({ bgmLive = true, packId = 1, secondary = null, screen = 'game', timerRunning = true, minigameId = null, wait = null, retainedBgmKey = 'bgm:1' } = {}) {
  const calls = {
    pauseTimer: 0, resumeTimer: 0, pauseBgm: 0, ensureTrack: [], setActive: [], order: [],
  };
  const docListeners = {};
  const winListeners = {};
  const record = (table) => (type, fn) => {
    (table[type] ??= []).push(fn);
  };
  const unrecord = (table) => (type, fn) => {
    const list = table[type];
    if (!list) return;
    const at = list.indexOf(fn);
    if (at >= 0) list.splice(at, 1);
  };
  const fakeDoc = {
    hidden: false,
    fullscreenElement: null,
    documentElement: {},
    addEventListener: record(docListeners),
    removeEventListener: unrecord(docListeners),
    getElementById: () => null,
  };
  const fakeWin = {
    addEventListener: record(winListeners),
    removeEventListener: unrecord(winListeners),
    screen: { orientation: { lock: () => Promise.resolve() } },
    matchMedia: () => ({ matches: false }),
  };
  const lastSnap = {
    error: null,
    queue: [],
    wait: minigameId === null ? wait : 'minigame',
    pendingLoader: null,
  };
  const sessionStub = {
    gamePack: { id: packId },
    wait: minigameId === null ? wait : 'minigame',
    pendingLoader: null,
    snapshot: () => lastSnap,
  };
  let clock = 17000;
  let live = bgmLive;
  const stubOwner = {
    snapshot: () => ({ ok: live, pending: false, nativeRoomKey: retainedBgmKey }),
    pauseBgm: () => { calls.pauseBgm += 1; calls.order.push('pauseBgm'); live = false; return 'paused'; },
    resumeAudio: () => true,
  };
  const c = createRop1HostContext({
    GAME_PACK: { id: packId },
    canvas: makeStubCanvas({ ownerDocument: fakeDoc }),
    doc: fakeDoc,
    win: fakeWin,
    runtime: { window: fakeWin, document: fakeDoc },
    screen,
    request: 7,
    session: sessionStub,
    lastSnap,
    secondary,
    mg: minigameId === null
      ? null
      : { id: minigameId, controller: { setActive: (active) => { calls.setActive.push(active); calls.order.push('setActive'); } } },
    nativeMenu: { isOpen: () => secondary !== null, snapshot: () => ({ open: false }) },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    retainedNativePlaytimePaused: false,
    retainedNativePlaytimeAnchor: 0,
    pendingCheckpointPlaytimeResume: null,
    pendingAppTimerResume: null,
    playtimeMs: 0,
    lastPlaytimeTick: 12345,
    lastTick: 12345,
    timerRun: { running: timerRunning, remainingMs: 299395, endsAt: 316395, minutes: 5 },
    gameTickMs: 55,
    TITLE_CADENCE_MS: 50,
    appHidden: false,
    paused: false,
    Date: { now: () => clock },
    performance: { now: () => clock },
    gameTouchClock: () => clock,
    desiredTrackKey: () => 'bgm:1',
    ensureTrack: (key, token, opts) => { calls.ensureTrack.push([key, token, opts]); live = true; },
  });
  // Drive the visibility boundary directly instead of through the mounted
  // frame-delivery mirror (the fixture has no in-flight guest callback).
  for (const holder of [c.runtime, c.ports]) {
    if (holder && Object.prototype.hasOwnProperty.call(holder, 'pack1FrameDelivery')) delete holder.pack1FrameDelivery;
  }
  c.pack1FrameDelivery = null;
  c.document = fakeDoc;
  Object.defineProperty(c, 'clock', {
    configurable: true,
    enumerable: true,
    get() { return clock; },
    set(value) { clock = value; },
  });
  c.audioOwner = stubOwner;
  c.api.audioOwner = stubOwner;
  if (c.runtime && typeof c.runtime === 'object') c.runtime.audioOwner = stubOwner;
  // Count only effective gas-clock transitions: the chrome and frame-loop
  // lanes both deliver the same Hide/Show, and the real receipts make the
  // second delivery a no-op (the original sandbox counted the one pause).
  const realPauseForHide = c.pauseTimerForAppHide;
  c.pauseTimerForAppHide = () => {
    const wasRunning = c.timerRun?.running === true;
    const result = realPauseForHide();
    if (wasRunning && c.timerRun?.running !== true) {
      calls.pauseTimer += 1;
      calls.order.push('pauseTimer');
    }
    return result;
  };
  const realResumeAfterShow = c.resumeTimerAfterAppShow;
  c.resumeTimerAfterAppShow = () => {
    const wasRunning = c.timerRun?.running === true;
    const result = realResumeAfterShow();
    if (!wasRunning && c.timerRun?.running === true) {
      calls.resumeTimer += 1;
      calls.order.push('resumeTimer');
    }
    return result;
  };
  const fire = (target, type, hidden, event) => {
    if (hidden !== undefined) fakeDoc.hidden = hidden;
    const table = target === 'document' ? docListeners : winListeners;
    assert.ok((table[type] ?? []).length >= 1, `${target} ${type} wired`);
    for (const fn of [...table[type]]) fn(event);
  };
  return { calls, context: c, c, fire, docListeners, winListeners };
}

test('hidden freezes clocks and BGM; visible resumes through the gesture-safe path (R17)', () => {
  const fix = lifecycleFixture({ bgmLive: true });
  fix.fire('document', 'visibilitychange', true);
  assert.equal(fix.calls.pauseTimer, 1, 'gas timer paused (TimerPause(1))');
  assert.equal(fix.context.lastPlaytimeTick, 17000, 'room Hide banks the wall-clock partial interval');
  assert.equal(fix.calls.pauseBgm, 1, 'BGM paused (SM_StopSound)');
  assert.deepEqual(fix.calls.setActive, [], 'the GameFrame fixture has no minigame owner');
  fix.fire('document', 'visibilitychange', false);
  assert.equal(fix.calls.resumeTimer, 1, 'gas timer resumed (TimerPause(0))');
  assert.equal(fix.context.lastPlaytimeTick, 17000, 'room Show uses its wall-clock anchor');
  assert.equal(fix.calls.ensureTrack.length, 1, 'BGM restarted (SM_PlayBg(1))');
  // Cross-realm option object: compare structurally, not by prototype.
  assert.equal(fix.calls.ensureTrack[0][0], 'bgm:1', 'desired track key re-issued');
  assert.equal(fix.calls.ensureTrack[0][1], 7, 'live request token reused');
  assert.equal(fix.calls.ensureTrack[0][2] && fix.calls.ensureTrack[0][2].retry, true, 'gesture-safe retry path');
  assert.deepEqual(fix.calls.setActive, [], 'mini activation is covered by the explicit mini owner cases');
});

test('Pack1 mounted minigame resumes its native clip after app suspension', () => {
  for (const [id, key] of [
    [1, 'bgm:3'],
    [3, 'bgm:2'],
    [4, 'bgm:2'],
    [5, 'bgm:2'],
    [6, 'bgm:2'],
    // MiniGame_LoadRes 0x56278 reserves the inherited index for 0/2;
    // Show is Null for these IDs, and the frame-tail checker restores it.
    [0, 'bgm:2'],
    [2, 'bgm:3'],
  ]) {
    const fix = lifecycleFixture({ bgmLive: true, minigameId: id, retainedBgmKey: key });
    fix.fire('document', 'visibilitychange', true);
    fix.fire('document', 'visibilitychange', false);
    assert.equal(fix.calls.ensureTrack.length, 1, `minigame ${id} resumes once`);
    assert.equal(fix.calls.ensureTrack[0][0], key, `minigame ${id} selects native audio`);
    assert.equal(fix.calls.ensureTrack[0][1], 7, 'current request is retained');
    assert.equal(fix.calls.ensureTrack[0][2]?.retry, true, 'autoplay retry path is retained');
  }
  const otherPack = lifecycleFixture({ packId: 2, minigameId: 3 });
  otherPack.fire('document', 'visibilitychange', true);
  otherPack.fire('document', 'visibilitychange', false);
  assert.equal(otherPack.calls.ensureTrack[0][0], 'bgm:1', 'other packs keep room-track policy');
});

test('visible without a live hidden pause restarts nothing; iOS/blur hooks share the owners', () => {
  const idle = lifecycleFixture({ bgmLive: false });
  idle.fire('document', 'visibilitychange', false);
  assert.equal(idle.calls.resumeTimer, 0, 'a show without a hide receipt cannot resume gas');
  assert.equal(idle.calls.ensureTrack.length, 0, 'silent BGM never spins a player');
  const fix = lifecycleFixture({ bgmLive: true });
  fix.fire('document', 'pagehide');
  assert.equal(fix.calls.pauseTimer, 1, 'pagehide pauses (iOS suspend)');
  assert.equal(fix.calls.pauseBgm, 1, 'pagehide pauses BGM');
  fix.fire('document', 'pageshow');
  assert.equal(fix.calls.ensureTrack.length, 1, 'pageshow restarts BGM');
  fix.fire('window', 'blur', true);
  assert.equal(fix.calls.pauseTimer, 2, 'blur pauses (nativeFocusLost)');
  fix.fire('window', 'focus');
  assert.equal(fix.calls.resumeTimer, 2, 'focus resumes (nativeFocusGained)');
  assert.equal(fix.calls.ensureTrack.length, 2, 'focus restarts BGM once per hide');
});

test('Pack1 overlapping hide notifications retain one BGM resume intent', () => {
  for (const hides of [
    [['window', 'blur', true], ['document', 'visibilitychange', true]],
    [['document', 'visibilitychange', true], ['window', 'blur', true], ['document', 'pagehide']],
  ]) {
    const fix = lifecycleFixture();
    for (const event of hides) fix.fire(...event);
    assert.equal(fix.calls.ensureTrack.length, 0);
    fix.fire('document', 'visibilitychange', false);
    fix.fire('window', 'focus');
    assert.equal(fix.calls.ensureTrack.length, 1, 'resume once after overlapping hides');
    assert.equal(fix.calls.ensureTrack[0][2].retry, true);
  }
  const idle = lifecycleFixture({ bgmLive: false });
  idle.fire('window', 'blur', true);
  idle.fire('document', 'visibilitychange', true);
  idle.fire('document', 'visibilitychange', false);
  assert.equal(idle.calls.ensureTrack.length, 0, 'do not start a previously silent track');
  const otherPack = lifecycleFixture({ packId: 2 });
  otherPack.fire('window', 'blur', true);
  otherPack.fire('document', 'visibilitychange', true);
  otherPack.fire('document', 'visibilitychange', false);
  assert.equal(otherPack.calls.ensureTrack.length, 0, 'retain other packs existing behavior');
});

test('Pack1 Options foreground consumes the hidden intent without restarting its freed BGM', () => {
  for (const screen of ['title', 'game']) {
    const fix = lifecycleFixture({ secondary: { kind: 'options' }, screen, timerRunning: false });
    fix.fire('window', 'blur', true);
    fix.fire('document', 'visibilitychange', true);
    fix.fire('document', 'visibilitychange', false);
    fix.fire('window', 'focus');
    assert.equal(fix.calls.ensureTrack.length, 0, `${screen} Options still owns audio`);
    assert.equal(fix.calls.resumeTimer, 0, 'the Options-owned paused timer stays paused');
    fix.context.secondary = null;
    fix.fire('window', 'focus');
    assert.equal(fix.calls.ensureTrack.length, 0, 'closing Options cannot replay a consumed foreground intent');
  }
});

test('Pack1 paused EventMgr gas survives both lifecycle listeners and repeated Show', () => {
  const fix = lifecycleFixture({ timerRunning: false, wait: 'dialogue' });
  const timer = fix.context.timerRun;
  fix.fire('document', 'visibilitychange', true);
  fix.context.onAppHidden();
  fix.fire('document', 'visibilitychange', false);
  fix.context.onAppVisible();
  const anchor = fix.context.lastTick;
  fix.context.clock += 25;
  fix.fire('window', 'focus');
  fix.context.onAppVisible();
  assert.equal(fix.calls.resumeTimer, 0, 'audio-only Show cannot unpause EventMgr gas');
  assert.equal(fix.context.timerRun, timer, 'the paused timer identity is preserved');
  assert.equal(timer.remainingMs, 299395);
  assert.equal(timer.running, false);
  assert.equal(anchor + 55, 17030, 'ordinary EventMgr Process first becomes due at30ms');
  assert.equal(fix.context.lastTick, anchor, 'the later clock listener and duplicate Show retain the deadline');
});

test('Pack1 live gas resumes once after overlapping hide notifications across both listeners', () => {
  const fix = lifecycleFixture();
  fix.fire('window', 'blur', true);
  fix.context.onAppHidden();
  fix.fire('document', 'visibilitychange', true);
  fix.context.onAppHidden();
  fix.fire('document', 'pagehide');
  const pausedTimer = fix.context.timerRun;
  assert.equal(pausedTimer.running, false);
  fix.fire('document', 'visibilitychange', false);
  fix.context.onAppVisible();
  const anchor = fix.context.lastTick;
  fix.context.clock += 25;
  fix.fire('window', 'focus');
  fix.context.onAppVisible();
  assert.equal(fix.calls.resumeTimer, 1, 'the first live intent is consumed once');
  assert.equal(fix.context.timerRun.running, true);
  assert.notEqual(fix.context.timerRun, pausedTimer);
  assert.equal(fix.context.timerRun.remainingMs, 299395);
  assert.equal(fix.context.lastTick, anchor);
});

test('Pack1 replaced timer, session or request cannot inherit an app-hide resume receipt', () => {
  for (const replace of [
    fix => { fix.context.timerRun = { ...fix.context.timerRun }; },
    fix => { fix.context.session = { gamePack: { id: 1 } }; },
    fix => { fix.context.request += 1; },
  ]) {
    const fix = lifecycleFixture();
    fix.fire('window', 'blur', true);
    replace(fix);
    fix.fire('window', 'focus');
    assert.equal(fix.calls.resumeTimer, 0, 'stale show cannot resume a successor owner');
    assert.equal(fix.context.lastTick, 12345, 'stale show cannot re-anchor a successor owner');
    assert.equal(fix.context.pendingAppTimerResume, null, 'stale intent is consumed');
  }
});

test('other packs retain their existing Options foreground BGM retry', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const fix = lifecycleFixture({ packId, secondary: { kind: 'options' } });
    fix.fire('window', 'blur', true);
    fix.fire('window', 'focus');
    assert.equal(fix.calls.ensureTrack.length, 1, `Pack${packId} keeps its legacy path`);
    assert.equal(fix.calls.ensureTrack[0][2].retry, true);
  }
});

test('Pack1 hide flushes tracked touch UPs before pausing timer and BGM (v6 app FIFO)', () => {
  // v6 pauseGuestForActivity (mid 198 @0x3d1a4 pc 0x00) queues the UP
  // lambdas before the pause lambda, and the touch lambda (mid 189) has
  // no pause-requested check: the guest sees every tracked lift before
  // any timer/BGM pause effect. The port flushes (setActive(false)) first
  // for the same guest-visible order (release stamps read the live clock).
  // Approved ROP1-B121 (S21-V02, round 10): active-phase minigame Hide pauses
  // the armed gas timer after touch-UP flush and BGM pause.
  const fix = lifecycleFixture({ bgmLive: true, minigameId: 1 });
  fix.fire('document', 'visibilitychange', true);
  assert.deepEqual(fix.calls.setActive, [false]);
  assert.equal(fix.calls.pauseTimer, 1, 'Approved ROP1-B121 (S21-V02): active minigame Hide pauses gas after touch flushing');
  assert.equal(fix.calls.pauseBgm, 1);
  assert.deepEqual(fix.calls.order, ['setActive', 'pauseBgm', 'pauseTimer']);
});

test('Pack1 visible window blur hides nothing (v6 window focus loss)', () => {
  // v6 MainActivity.onWindowFocusChanged (mid 244 @0x3dacc pc 0x03)
  // returns on focus loss without any guest event: a blur that leaves
  // the document visible must not pause clocks, BGM, or minigames.
  const fix = lifecycleFixture({ bgmLive: true, minigameId: 1 });
  fix.fire('window', 'blur', false, { type: 'blur' });
  assert.equal(fix.calls.pauseTimer, 0, 'a visible blur pauses no timer');
  assert.equal(fix.calls.pauseBgm, 0, 'and no BGM');
  assert.deepEqual(fix.calls.setActive, [], 'and flushes no touch UP');
  assert.equal(fix.context.document.hidden, false);
});

test('Pack1 blur while hidden still hides (the real-suspend twin)', () => {
  // The gate only skips blurs that leave the page visible: a blur that
  // arrives after the page hid (desktop Alt-Tab order, iOS suspend)
  // still runs the full hide exactly once.
  const fix = lifecycleFixture({ bgmLive: true, minigameId: 1 });
  fix.fire('window', 'blur', true, { type: 'blur' });
  assert.equal(fix.calls.pauseTimer, 1, 'Approved ROP1-B121 (S21-V02): hidden active minigame pauses armed gas');
  assert.equal(fix.calls.pauseBgm, 1);
  assert.deepEqual(fix.calls.setActive, [false]);
});

test('Pack 5 skips visible blur (BUG-21); Pack 6 keeps legacy blur-hides outside the v6 adapter', () => {
  const fix5 = lifecycleFixture({ packId: 5, bgmLive: true, minigameId: 1 });
  fix5.fire('window', 'blur', false, { type: 'blur' });
  assert.equal(fix5.calls.pauseTimer, 0, 'Pack5 visible blur skips pause');
  assert.equal(fix5.calls.pauseBgm, 0);
  assert.deepEqual(fix5.calls.setActive, []);
  fix5.fire('window', 'blur', true, { type: 'blur' });
  assert.equal(fix5.calls.pauseTimer, 1, 'Pack5 hidden blur still hides');

  const fix6 = lifecycleFixture({ packId: 6, bgmLive: true, minigameId: 1 });
  fix6.fire('window', 'blur', false, { type: 'blur' });
  assert.equal(fix6.calls.pauseTimer, 1, 'Pack6 keeps its legacy blur-hide');
  assert.equal(fix6.calls.pauseBgm, 1);
  assert.deepEqual(fix6.calls.setActive, [false]);
});
});
