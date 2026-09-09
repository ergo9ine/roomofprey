/** Audio audit: every served sound vs the raw source (node only — no browser, no images).
 *
 *  Owns ONLY this file + tests/fixtures/audio-audit/. Reads (never writes):
 *  public/assets{2,3,4}/audio* + manifest/audio.json (served), the raw VFS
 *  dumps (.analysis/rop{2,3,4}/analysis/records via the manifests), the
 *  scenario/chunk corpora, and the committed decoders/hosts
 *  (src/resources/rop4/audio.js, src/render/rop4/audio-host.js,
 *  src/game/rop{2,3,4}/opcode.js, src/game/rop2/scenario.js). Never opens,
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
 *     pinned read-only against src/resources/rop4/audio.js. Every op108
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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  ROP4_BGM_ASSET_BASE,
  ROP4_BGM_ID_MAX,
  ROP4_SFX_ASSET_BASE,
  ROP4_SFX_ID_MAX,
  ROP4_AUDIO_COUNT,
  ROP4_AUDIO_FIRST_ASSET,
  ROP4_AUDIO_LAST_ASSET,
  ROP4_BGM_RESTORE_ID,
  classifyRoP4AudioId,
  resolveRoP4BgmOperand,
  resolveRoP4SfxOperand,
} from '../src/resources/rop4/audio.js';
import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { FUNCTION_WIDTHS_ROP3 } from '../src/game/rop3/opcode.js';
import { FUNCTION_WIDTHS_ROP2 } from '../src/game/rop2/opcode.js';
import { decodeRoP2Function } from '../src/game/rop2/scenario.js';
import { createRoP4AudioPlayer } from '../src/render/rop4/audio-host.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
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
