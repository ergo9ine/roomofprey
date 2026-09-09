/** GAME-PACK 4 (RoP4) audio-band proofs (node only — no browser, no images).
 *
 * Oracles: the RAW audio records `df<1596+i>_0` under
 * `.analysis/rop4/analysis/records/` (sha256 = `.analysis/rop4/assets/manifest.json`),
 * the Ogg page/CRC walk (`scripts/extract_assets.py::validate_ogg`), and the
 * native loader (`SoundMgr::PlaySound @0xc9574`, `StopSound @0xc9570`,
 * `IsBGSound @0xc90e0`, `IsEffSound @0xc90fc`, `SM_LoadBGMSound @0xc91ac`,
 * `SM_LoadEffectSound @0xc923c`, `CUSTOM_mdaClipPutDataByFile @0x3dd10`,
 * `MC::mdaPlay @0xd931c` — full trace in `.analysis/rop4/spec-content/audio.md`).
 *
 * Proves: 87/87 audio records present and Ogg-valid with exact EOF (a missing
 * or unparseable record is a FAILURE, never a silent skip), 87/87 carry a
 * Vorbis identification header as packet 0, the JS page walk reproduces the
 * extractor's page counts, four byte-exact spot checks, the BGM/SFX namespace
 * bounds from the loader (not the corpus), the served `public/assets4/audio.json`
 * bundle is identical to a fresh decode, and every op108 (1462) + op109 (4966)
 * corpus operand — re-tallied here from the scenario fixture under the
 * committed width table — lands on a record that exists.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP4_AUDIO_FORMAT,
  ROP4_BGM_ASSET_BASE,
  ROP4_BGM_ID_MAX,
  ROP4_BGM_COUNT,
  ROP4_SFX_ASSET_BASE,
  ROP4_SFX_ID_MAX,
  ROP4_SFX_COUNT,
  ROP4_AUDIO_COUNT,
  ROP4_AUDIO_FIRST_ASSET,
  ROP4_AUDIO_LAST_ASSET,
  ROP4_BGM_RESTORE_ID,
  walkRoP4OggPages,
  parseRoP4VorbisIdent,
  rop4OggFirstPacket,
  classifyRoP4AudioId,
  resolveRoP4BgmOperand,
  resolveRoP4SfxOperand,
  decodeRoP4AudioRecord,
  buildRoP4AudioManifest,
  loadRoP4Audio,
  getRoP4AudioTrack,
  getRoP4BgmTrack,
  getRoP4SfxTrack,
} from '../src/resources/rop4/audio.js';
import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const BUNDLE = path.join(ROOT, 'public', 'assets4', 'audio.json');
const FIXTURE = path.join(ROOT, 'tests', 'fixtures', 'rop4-audio', 'spot-checks.json');
const SCENARIO = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byname = new Map(manifest.records.filter((r) => r.name).map((r) => [r.name, r]));

/** Declared audio record without bytes on disk is a FAILURE — no skip path exists. */
function readRecord(name) {
  const rec = byname.get(name);
  assert.ok(rec, `${name} is not in the RoP4 manifest although the audio band declares it`);
  const prefix = String(rec.index).padStart(4, '0');
  const file = fs.readdirSync(R4REC).find((f) => f.startsWith(`${prefix}-`));
  assert.ok(file, `${name} (index ${rec.index}) has no record file although the audio band declares it`);
  return { raw: new Uint8Array(fs.readFileSync(path.join(R4REC, file))), rec };
}

test('rop4 audio: loader namespace bounds are the native range checks', () => {
  assert.equal(ROP4_BGM_ASSET_BASE, 0x63c);
  assert.equal(ROP4_BGM_ID_MAX, 0x15);
  assert.equal(ROP4_BGM_COUNT, 22);
  assert.equal(ROP4_SFX_ASSET_BASE, 0x652);
  assert.equal(ROP4_SFX_ID_MAX, 0x40);
  assert.equal(ROP4_SFX_COUNT, 65);
  assert.equal(ROP4_AUDIO_COUNT, 87);
  assert.equal(ROP4_AUDIO_FIRST_ASSET, 1596);
  assert.equal(ROP4_AUDIO_LAST_ASSET, 1682);
  // Boundary classification mirrors IsBGSound/IsEffSound exactly.
  assert.deepEqual(classifyRoP4AudioId(1596), { kind: 'bgm', index: 0 });
  assert.deepEqual(classifyRoP4AudioId(1617), { kind: 'bgm', index: 21 });
  assert.deepEqual(classifyRoP4AudioId(1618), { kind: 'sfx', index: 0 });
  assert.deepEqual(classifyRoP4AudioId(1682), { kind: 'sfx', index: 64 });
  assert.equal(classifyRoP4AudioId(1595), null);
  assert.equal(classifyRoP4AudioId(1683), null);
  // op108 specials: 100 restores, negative stops (SetPlayBg @0x83558).
  assert.deepEqual(resolveRoP4BgmOperand(100), { mode: 'restore', assetId: null });
  assert.deepEqual(resolveRoP4BgmOperand(-1), { mode: 'stop', assetId: null });
  assert.deepEqual(resolveRoP4BgmOperand(0), { mode: 'play', assetId: 1596 });
  assert.deepEqual(resolveRoP4BgmOperand(21), { mode: 'play', assetId: 1617 });
  assert.throws(() => resolveRoP4BgmOperand(22), /0x15/);
  assert.equal(resolveRoP4SfxOperand(0), 1618);
  assert.equal(resolveRoP4SfxOperand(64), 1682);
  assert.throws(() => resolveRoP4SfxOperand(65), /0x40/);
  assert.equal(ROP4_BGM_RESTORE_ID, 100);
});

test('rop4 audio: 87/87 records Ogg-valid with exact EOF, 0 unparseable', () => {
  const failures = [];
  let vorbis = 0;
  for (let id = ROP4_AUDIO_FIRST_ASSET; id <= ROP4_AUDIO_LAST_ASSET; id += 1) {
    const name = `df${id}_0`;
    assert.ok(byname.get(name), `band asset ${name} missing from the VFS manifest`);
    const { raw } = readRecord(name);
    try {
      const decoded = decodeRoP4AudioRecord(raw, id);
      assert.equal(decoded.exactEof, true);
      assert.equal(decoded.vorbis.codec, 'vorbis');
      assert.ok(decoded.samplesTotal > 0, `${name} has no audio samples`);
      assert.ok(decoded.ogg.seqOk, `${name} page sequence broken`);
      vorbis += 1;
    } catch (err) {
      failures.push(`${name}: ${err.message}`);
    }
  }
  assert.deepEqual(failures, [], `${failures.length} audio records do not parse`);
  assert.equal(vorbis, ROP4_AUDIO_COUNT);
});

test('rop4 audio: byte-exact spot checks (raw head vs decoded ident)', () => {
  const spots = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')).spots;
  assert.equal(spots.length, 4);
  for (const spot of spots) {
    const assetId = Number(spot.record.slice(2, spot.record.indexOf('_')));
    const { raw } = readRecord(spot.record);
    assert.equal(raw.length, spot.size, `${spot.record} size drifted`);
    assert.equal(
      Buffer.from(raw.slice(0, 64)).toString('hex'),
      spot.headHex,
      `${spot.record} head bytes drifted`,
    );
    const decoded = decodeRoP4AudioRecord(raw, assetId);
    assert.equal(decoded.vorbis.codec, 'vorbis');
    assert.ok(decoded.durationSec > 0);
  }
  // df1596: stereo BGM; df1664: 11.025 kHz mono SFX (loader namespace, not duration, decides kind).
  const bgm = decodeRoP4AudioRecord(readRecord('df1596_0').raw, 1596);
  assert.equal(bgm.kind, 'bgm');
  assert.equal(bgm.vorbis.channels, 2);
  assert.equal(bgm.vorbis.sampleRate, 44100);
  const lo = decodeRoP4AudioRecord(readRecord('df1664_0').raw, 1664);
  assert.equal(lo.kind, 'sfx');
  assert.equal(lo.vorbis.channels, 1);
  assert.equal(lo.vorbis.sampleRate, 11025);
});

test('rop4 audio: decoder is fail-closed (truncation, CRC, band, bounds)', () => {
  const { raw } = readRecord('df1596_0');
  assert.throws(() => decodeRoP4AudioRecord(raw.slice(0, raw.length - 10), 1596), /truncat|bounds|EOF/);
  const badCrc = raw.slice();
  badCrc[100] ^= 0xff;
  assert.throws(() => decodeRoP4AudioRecord(badCrc, 1596), /CRC/);
  const badMagic = raw.slice();
  badMagic[0] = 0x00;
  assert.throws(() => walkRoP4OggPages(badMagic), /OggS/);
  assert.throws(() => decodeRoP4AudioRecord(raw, 1595), /outside/);
  assert.throws(() => decodeRoP4AudioRecord(raw, 1683), /outside/);
  assert.throws(() => parseRoP4VorbisIdent(new Uint8Array(30)), /vorbis/);
  assert.throws(() => rop4OggFirstPacket(new Uint8Array([1, 2, 3]), { pages: [] }), /never terminates/);
});

test('rop4 audio: served bundle is identical to a fresh decode', () => {
  const bundle = JSON.parse(fs.readFileSync(BUNDLE, 'utf8'));
  assert.equal(bundle.format, ROP4_AUDIO_FORMAT);
  assert.equal(bundle.schemaVersion, 1);
  assert.deepEqual(bundle.counts, { tracks: 87, bgm: 22, sfx: 65, oggValid: 87, vorbisIdent: 87 });
  assert.equal(bundle.tracks.length, 87);
  assert.equal(bundle.playback.strategy, 'direct');
  assert.equal(bundle.playback.synth, null);
  const decoded = [];
  for (const t of bundle.tracks) {
    const { raw } = readRecord(t.record);
    const d = decodeRoP4AudioRecord(raw, t.assetId, { sha256: t.vfs.sha256 });
    assert.equal(t.vfs.size, raw.length);
    assert.equal(t.ogg.pages, d.ogg.pages, `${t.record} page count drifted`);
    assert.equal(t.vorbis.channels, d.vorbis.channels);
    assert.equal(t.vorbis.sampleRate, d.vorbis.sampleRate);
    assert.equal(t.samplesTotal, d.samplesTotal);
    decoded.push(d);
  }
  const rebuilt = buildRoP4AudioManifest(decoded, {
    source: bundle.source,
    verification: bundle.verification,
    vfsByAsset: Object.fromEntries(bundle.tracks.map((t) => [t.assetId, t.vfs])),
  });
  assert.deepEqual(rebuilt.counts, bundle.counts);
  assert.deepEqual(rebuilt.tracks.map((t) => t.assetId), bundle.tracks.map((t) => t.assetId));
  const content = loadRoP4Audio(bundle);
  assert.equal(content.tracks.length, 87);
  assert.equal(content.bgmTracks.length, 22);
  assert.equal(content.sfxTracks.length, 65);
  assert.equal(getRoP4AudioTrack(content, 1596)?.kind, 'bgm');
  assert.equal(getRoP4AudioTrack(content, 1682)?.kind, 'sfx');
  assert.equal(getRoP4AudioTrack(content, 1683), null);
  assert.equal(getRoP4BgmTrack(content, 0)?.assetId, 1596);
  assert.equal(getRoP4BgmTrack(content, 21)?.assetId, 1617);
  assert.equal(getRoP4BgmTrack(content, 22), null);
  assert.equal(getRoP4SfxTrack(content, 0)?.assetId, 1618);
  assert.equal(getRoP4SfxTrack(content, 64)?.assetId, 1682);
  assert.equal(getRoP4SfxTrack(content, 65), null);
  assert.throws(() => loadRoP4Audio({ tracks: [] }), /unexpected/);
  assert.throws(() => buildRoP4AudioManifest(decoded.slice(0, 86)), /87/);
});

test('rop4 audio: all 1462 op108 + 4966 op109 operands land on records that exist', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[108], 1);
  assert.equal(FUNCTION_WIDTHS_ROP4[109], 1);
  const scenario = JSON.parse(fs.readFileSync(SCENARIO, 'utf8'));
  const bgmOps = [];
  const sfxOps = [];
  const walk = (chunks) => {
    for (const ch of chunks) {
      const bytes = Buffer.from(ch.hex, 'hex');
      let p = 0;
      while (p < bytes.length) {
        const op = bytes[p];
        p += 1;
        assert.ok(op <= 120, `opcode ${op} out of range`);
        const w = FUNCTION_WIDTHS_ROP4[op];
        const ops = bytes.slice(p, p + w);
        p += w;
        assert.equal(ops.length, w, 'truncated operand');
        if (op === 108) bgmOps.push(ops[0]);
        else if (op === 109) sfxOps.push(ops[0]);
      }
    }
  };
  for (const sc of scenario.scenes) walk(sc.functions.chunks);
  for (const sb of scenario.systemBanks) walk(sb.functions.chunks);
  assert.equal(bgmOps.length, 1462);
  assert.equal(sfxOps.length, 4966);
  const danglingBgm = [];
  let stops = 0;
  for (const b of bgmOps) {
    const s8 = b > 127 ? b - 256 : b;
    if (s8 === 100) { danglingBgm.push(`restore@${b}`); continue; }
    if (s8 < 0) { stops += 1; continue; }
    try {
      resolveRoP4BgmOperand(s8);
    } catch {
      danglingBgm.push(s8);
    }
  }
  // 534 stops, 100-restore has zero corpus sites; every play id lands 0..21.
  assert.equal(stops, 534);
  assert.deepEqual(danglingBgm, []);
  const playIds = new Set(bgmOps.filter((b) => b <= 127).map(Number));
  assert.equal(Math.min(...playIds), 0);
  assert.equal(Math.max(...playIds), 21);
  const danglingSfx = [];
  for (const b of sfxOps) {
    try {
      resolveRoP4SfxOperand(b);
    } catch {
      danglingSfx.push(b);
    }
  }
  assert.deepEqual(danglingSfx, []);
  const sfxIds = new Set(sfxOps.map(Number));
  assert.equal(sfxIds.size, 61);
  assert.equal(Math.min(...sfxIds), 0);
  assert.equal(Math.max(...sfxIds), 63);
});
