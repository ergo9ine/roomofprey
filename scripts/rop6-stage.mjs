#!/usr/bin/env node
/** Stage pack-6 (Gray City 2) images: ftt containers -> public/assets6/.
 *
 * Modelled on scripts/rop5-stage.mjs, but EVERY format rule is the pack-6
 * one proven in scripts/rop6-pack.mjs (header cites the byte evidence): the
 * stage fails fast (exit 1) on any proof mismatch and writes the manifest
 * LAST, so manifest presence means a complete stage. Idempotent: all six
 * generated trees are wiped at start and the manifest is removed before any
 * work, so a crash can never leave old pins over a partial tree.
 *
 * Pipeline:
 * 1. Read the offline pack (13,190 STORED entries; zip reader in
 *    scripts/rop6-pack.mjs, real crc32 verified).
 * 2. image.png first: parse + decode, Blob M/I -> the image index (1,940
 *    sets / 8,316 records; walk ends exactly at EOF or the stage dies).
 * 3. Every imageNN container: parse + decode ALL children (codec 0/6,
 *    framing, span==worker-read each), split every mapped set with exact
 *    accounting (consumed+pad == blob), tally the whole-corpus RGBA census,
 *    then release the pixels (memory stays bounded at ~1 container).
 * 4. (Delivery design, measured in .analysis/rop6/audit/B-stage.md and
 *    RE-MEASURED against the running title by .analysis/rop6/audit/U-hot.md:
 *    containers are 421,860,084 B shipping vs 647,349,731 B PNG re-encode
 *    (pack-6 art zlib ratio 0.2661 over a 142-image stride sample) vs
 *    2,432,919,564 B full pre-expansion) stage the ftt containers
 *    BYTE-IDENTICAL under `containers/`; pre-expand ONLY measured hot sets
 *    under `images/`. HOT_SETS is EMPTY BY MEASUREMENT: the runtime's only
 *    image set (463, title) was hot-staged for real and REJECTED by the
 *    numbers (see the HOT_SETS block) — add a set index only with a new
 *    measurement that beats them (one-line list, re-stage, deterministic).
 * 5. Non-image containers (sprite/slm/gameui/costume) -> decoded child .bin
 *    blobs; xlsx.png -> OPAQUE whole bytes + span-divergence table (no
 *    proven table-loader consumes per-child decodes; same verdict shape as
 *    pack 5, recomputed from pack-6 xlsx bytes); script000.png (root tag
 *    0x6f @+12, refused as container) + cmd.png (theater Lua text, refused)
 *    -> raw whole bytes under blobs/. Refusals BY NAME: the Korean font
 *    precache (tag.type 0x35), 433.png (JPEG), libmyst2.png (ELF copy of
 *    the theater guest binary, proven byte-equal) — never shipped, never
 *    guessed.
 * 6. Raw servables: every .mp3 byte-identical (12,982 / 734,720,237 B), the
 *    APK-asset font `NanumBarunGothic.png` (TrueType/CFF bytes with a
 *    `.png` name — pack 5's NanumGothic/yba literals are ABSENT from both
 *    pack-6 binaries) verified as an sfnt and staged as .ttf, and the 6 APK
 *    banners (`assets/banners/*_0.png`, PNG-signature verified) staged
 *    byte-identical under `banners/`.
 * 7. image-index.json + manifest.json (written LAST; every emitted file
 *    carries bytes + sha256).
 *
 * Exit codes: 0 staged / 1 proof failed / 2 missing source.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync, rmSync, readSync, writeSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifySfntHeader } from './lib/stage-pack.mjs';
import { withFileDescriptor } from './lib/node-resources.mjs';
import {
  DEFAULT_PACK,
  readCentralDirectory,
  displayName,
  extractEntry,
} from './rop6-pack.mjs';
import {
  parseFttContainer as parseContainer,
  decodeFttEntry as decodeEntry,
  parseImageMappings,
  parseImageInfos,
  setPixelSource,
  splitSetPixels,
  decodeImageRgba,
  FTT_PXFMT_RGBA as FTT6_PXFMT_RGBA,
  FTT_IMGFLAG_TRANSPARENT as FTT6_IMGFLAG_TRANSPARENT,
  FTT_IMGFLAG_ALPHA_PLANE as FTT6_IMGFLAG_ALPHA_PLANE,
  FTT_ATLASFLAG_FORCE_RGBA as FTT6_ATLASFLAG_FORCE_RGBA,
  FTT_NO_ATLAS as FTT6_NO_ATLAS,
  FTT_CHECKSUM_BIT as FTT6_CHECKSUM_BIT,
} from '../src/platform/primitives/ftt-container.js';
import { isPackError } from '../src/platform/primitives/errors.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PACK = DEFAULT_PACK;

/**
 * Audio delivery mode + stage target (P6-AE, re-decided by P6-AN). The DEFAULT
 * `all` preserves the live tree byte-for-byte: every mp3 the pack carries is
 * staged. `--audio=reachable` stages ONLY the NAMED SET — every file that any
 * ChPlaySound @0x13dc94 consumer can receive from shipped bytes (P6-AN
 * re-derivation: `ROP6_AUDIO_DECISION` below) — and it MUST be combined with
 * `--out=<separate-tree>`: three lanes read the live `public/assets6/audio`
 * concurrently, and the orchestrator swaps trees on a quiet board. It is a
 * sound SUPERCORSET of the playable files (never a subset — trap #4 inverted:
 * a prune may not silence a file a player can hear), so an over-name costs
 * bytes, never audio. Import-safe: a test's argv carries neither flag, so
 * `audio='all'` and `out=null` (the live tree).
 */
export function parseRoP6StageArgs(argv) {
  let audio = 'all';
  let out = null;
  let error = null;
  for (const a of argv) {
    if (a === '--audio=all' || a === '--audio=reachable') audio = a.slice('--audio='.length);
    else if (a.startsWith('--audio=')) error = `unknown --audio=${a.slice('--audio='.length)} (want all|reachable)`;
    else if (a === '--audio' || a === '--out') error = `${a} needs a value`;
    else if (a.startsWith('--out=')) out = a.slice('--out='.length);
  }
  if (!error && audio === 'reachable' && out === null) {
    error = '--audio=reachable needs --out=<separate-tree>: the live audio tree is read by sibling lanes; the named-set stage lands in public/assets6.next and the orchestrator swaps it';
  }
  return { audio, out: out ? resolve(out) : null, error };
}
const STAGE_ARGS = parseRoP6StageArgs(process.argv.slice(2));
const OUT = STAGE_ARGS.out ?? join(ROOT, 'public/assets6');
const IMAGES = join(OUT, 'images');
const CONTAINERS = join(OUT, 'containers');
// Measured hot sets: EMPTY BY MEASUREMENT (P6-U, .analysis/rop6/audit/U-hot.md).
// The real boot+title+play machinery (instrumented transports over
// src/render/rop6/assets.js) touches exactly ONE image set: 463 (title art,
// 14 of its 23 images painted; blocks 2009/2012/2006 read ZERO image files).
// 463 was HOT-STAGED for real and measured: pre-expanded = 21,771,696 B of
// JSON (+3.06x the 7,108,808 B of containers it shortcuts — image.png index
// + image46.png; hot==container proven
// 23/23 byte-identical, src records included), and the title's first-paint
// IMAGE wire GROWS 7,108,808 -> 8,611,355 B (+21.1%) because this art LZMA's
// to 0.43 raw while base64-JSON costs 1.33. The 582 ms of JS decode hot saves
// is once-per-session (children cached, LRU-evictable, HTTP-cached on reload).
// Pack 5's hot slice paid for itself (7.8 MB JSON replacing ~30 MB of
// containers); pack 6's does not — a hot set that ships MORE bytes than the
// container it shortcuts is worse than no hot set. Add an index here +
// re-stage ONLY with a new measurement that beats these numbers.
const HOT_SETS = [];
const BLOBS = join(OUT, 'blobs');
const AUDIO = join(OUT, 'audio');
const FONTS = join(OUT, 'fonts');
// APK-asset font (sfnt bytes named `.png`; structurally verified below).
const FONT_SOURCES = [
  { src: join(ROOT, '.analysis/rop6/native/assets/NanumBarunGothic.png'), out: 'NanumBarunGothic.ttf' },
];
const BANNERS = join(OUT, 'banners');
// The 6 legacy APK banners (`assets/banners/*_0.png` in the APK, STORED
// zip entries): read from the native-asset extraction when present, else
// extracted directly from the APK (extractEntry verifies the zip CRC).
// Staged byte-identical (PNG-signature verified) under `banners/`.
const APK_PATH = join(ROOT, '회색도시2_64bit_v5.apk');
export const BANNER_SOURCES = Object.freeze([
  'coupon_0.png',
  'epi_0.png',
  'free_0.png',
  'movie_0.png',
  'shop_0.png',
  'shop_left_0.png',
].map((name) => Object.freeze({
  name,
  entry: `assets/banners/${name}`,
  native: join(ROOT, '.analysis/rop6/native/assets/banners', name),
})));
const PNG_SIGNATURE = Object.freeze([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * THE audio-delivery decision, RE-ENUMERATED FROM SHIPPED BYTES (P6-AN).
 * Supersedes the P6-AE record (`.analysis/rop6/audit/AE-audio-delivery.md` —
 * its 547/14.1% census was FALSE, see AK-gate4 §5 and AN-audio-delivery2.md).
 * ChPlaySound @0x13dc94 has exactly 15 direct callers (`xref` on THIS build;
 * zero vtable/GOT-fed references to it exist in any data word, so the xref set
 * is the whole consumer population). Every caller's id chain ends in shipped
 * data — the script corpus, three xlsx sheets, or the engine's own record of
 * ids it already played — so the honest delivery is the NAMED SET (the union
 * of everything those chains can carry), built in public/assets6.next/.
 * The live tree keeps every mp3 until the orchestrator swaps it; the record
 * below carries the true numbers. Pinned and RE-COMPUTED by
 * tests/rop6-stage.test.js (a drift here fails that test by name).
 */
export const ROP6_AUDIO_BAND_OPS = Object.freeze({
  // ops whose fetched operands can reach ChPlaySound through a runtime record
  // (the P6-AE "8 runtime consumers", re-read this round). For these ops the
  // census takes EVERY halfword of the command operand window — a sound
  // SUPERCORSET (over-naming costs bytes, never audio): every id channel ends
  // in a materialized operand fetched into sp+0x68..0x94 or a register
  // (@0x1488ac/@0x148970), and the only computed voice seen is op147's
  // clamp(1-u32@28) (@0x149aa8 `rsbs.w r2,r0,#1` + `it lo; movs r2,#0` ->
  // {0,1}), which the window already covers.
  69: 'SetMono @0x1639c4 (case g2 @0x14a484) -> AddLog @0x15d160 [LogData+2] @0x15d196 -> BackLogMenu replay @0x15da46/bl @0x15da52',
  70: 'SetMono (case g2 @0x14a43a) — same lane',
  71: 'SetMono (case g2 @0x14b7a8) — same lane',
  135: 'Play_Rush @0x1a9de8 (case g2 @0x14aee6) -> QTEElement +0x14 @0x1a43e0 -> __PlayTouchSEE @0x1a3b82',
  136: 'Play_Release @0x1a9e60 (case g2 @0x14aeb2) — same lane',
  137: 'Play_Timing @0x1a9c0c (case g2 @0x14b778) — same lane',
  138: 'Play_Slide @0x1a9c8c (case g2 @0x14b76a) — same lane',
  139: 'Play_TabRush @0x1a9d04 (case g2 @0x14b1ae) — same lane',
  140: 'Set_TabRushNode @0x1a9af4 (case g2 @0x14b184) — same lane',
  141: 'Play_Tab @0x1a9d68 (case @0x149926); element id = u32@20 via [sp,#0x2c] @0x1a9d94 -> +0x14 @0x1a43e0',
  146: 'SetTalk @0x15c7e0 (case @0x149b9e): voice = u32@12 raw (r8 fetch @0x149b36 -> r2 -> SetTalkDef @0x15c85c r3 -> [EventTalent+0x24] store @0x15a404) -> Talent::PlayVoice @0x15acd8/bl @0x15acee',
  147: 'SetTalkStop @0x15c6f4 (case @0x149ad6): voice = clamp(1 - u32@28) @0x149aa8-@0x149abe -> {0,1} -> same field',
  228: 'MiniGame_QTE::Create @0x1a99a4 (case @0x14a01e): per-element id operand -> +0x14 -> __PlayTouchSEE',
});

/** The audio-delivery decision record (P6-AN re-derivation). Every number is
 *  re-computed by tests/rop6-stage.test.js over the shipped xlsx + script000. */
export const ROP6_AUDIO_DECISION = Object.freeze({
  question: 'public/assets6/audio ships every mp3 the pack carries (12,982 files / 734,720,237 B). Every ChPlaySound consumer was re-enumerated from shipped bytes — prune to the NAMED SET?',
  optimises: 'deploy size + cache footprint, NOT first paint — an mp3 is fetched on first play, so (unlike the U-hot image decision) this cannot be read off the title wire',
  soundSheet: { set: 'SET_01', rows: 13455, stride: 24, idEqRowIndex: true, fileIdxU16At: 6, bounds: '0 <= id < [engine+0x10] = the SetSoundInfos count (str @0x13d034; check @0x13dc98 blt + @0x13dcaa bge reject)', citeName: 'getRoP6SoundFileName / pool lane `add r7,lr` @0x13d0ba (audio.js)' },
  consumers: Object.freeze([
    Object.freeze({ lane: 'scriptSoundOps', cite: 'EvtPlaySound @0x13df24, exactly 4 callers, all VM cases @0x14953c/@0x14ad3c/@0x14ad60/@0x14adbe (ops 93/95/97/99) -> ChPlaySound tail @0x13dfdc; id = the fetched s16 operand' }),
    Object.freeze({ lane: 'printVoice64', cite: 'op64 s16@+10 materialized @0x14a4f6 (`ldrsh.w r3,[sp,#0x6a]`), sole caller PrintTextStart @0x163d5c (bl @0x14a4fc) -> r8 @0x163d6a -> ChPlaySound @0x163e42 bus 2' }),
    Object.freeze({ lane: 'runtimeRecordBands', cite: 'the 13 ops of ROP6_BAND_OPS — QTE elements (+0x14 @0x1a43e0 -> @0x1a3b82 bus 1), SetTalk/SetTalkStop ([EventTalent+0x24] @0x15a404 -> @0x15acee), SetMono ([LogData+2] @0x15d196 -> @0x15da52)' }),
    Object.freeze({ lane: 'uiSoundSheet', cite: 'PlayUISoundFx @0x13e0d9 (76 name-literal callers), _byIndex @0x13e131 (bounded by SET_03 203 rows, null guard @0x13e140), ForOption @0x13e189 (6 callers), ForOption_byIndex @0x13e1fd — ids from SET_03 s16@+4' }),
    Object.freeze({ lane: 'xlsxTitleMenu', cite: 'TitleMenu::__Init @0x17dbaa-ec: r1 = [[[GameUtilXls singleton]+0x18]+0x204] = SET_07 row 129 pool string "471" via GetXlsString @0x1922ac (@0x17dbb4) + atoi @0x10e224 (@0x17dbba), ChPlaySound bus 0 @0x17dbec; MainMenuState @0x191f5e-9c: SET_07 row 130 "+0x208" = "472"' }),
    Object.freeze({ lane: 'collectionArt', cite: 'CollectionMenu::OnBtnAction_ArtSound @0x169d3c: s16 [[slot+0x24]+2] @0x169ce6; the slot rows are SET_06 (column+0 name read @0x16b8ba via GetXlsString); SET_06 s16@+2 = {-1, 0} over all 151 rows; blt guard @0x169cec -> id 0 only' }),
    Object.freeze({ lane: 'engineClosed', cite: 'ChPlaySound records every played id at engine[0x80+2*bus] @0x13dd4a (InitBgmFxVoice @0x13d728 seeds -1; the +0x86..+0x8c group has NO other writer — whole-range store scan). CheckAndPlayForFirstPlay @0x13e07a/@0x13e0d2 (sole caller IngameMain::LoadIngameState @0x177662), ProcSound fade-resume @0x13ded2, and CollectionMenu::__PlayBackupedSound @0x16a02c/@0x16a044 (+0x7e8/+0x7f0 snapshots of +0x80/+0x86 written @0x168d86/@0x168d9a) replay ONLY recorded ids — the union is closed under them.' }),
  ]),
  census: {
    method: 'static enumeration over ALL 367 shipped chunks + the shipped xlsx (trap #6 — no sampling); one forward walk of 303,665 commands',
    lanes: {
      scriptSoundOps: { ops: [93, 95, 97, 99], plays: 9201, distinctIds: 542, distinctAudibleIds: 542, audibleBytes: 104179309, note: 'THEATER IsNotUseChannel @0x18daa8 + FX gate slot>2 @0x18e5ee:slot2 legal' }, // [p6-INT6] AUA x STAGE: FX slot 2 is a legal channel (THEATER IsNotUseChannel @T 0x18daa8 + EvtPlaySound FX gate slot>2 @T 0x18e5ee) — the retired table (538 / 103638545) wrongly rejected 79 FX plays; only the lone FX slot-3 play is refused now (re-derivation: D:/p6-brief/tmp-INT6/census-derive.mjs). Size-preserving note (72 chars): no staged byte moves.
      printVoice64: { commands: 29929, distinctIds: 9650, presentFiles: 9650, bytes: 484153635 },
      runtimeRecordBands: { conservative: true, commands: 5021, distinctIds: 4075, presentFiles: 4033, bytes: 260823107, downloadRowsNamed: 42 },
      uiSoundSheet: { set: 'SET_03', rows: 203, distinctIds: 25, presentFiles: 25, bytes: 360875 },
      xlsxTitleMenu: { ids: [471, 472], cells: 'SET_07[129] = pool+210189 = "471"; SET_07[130] = pool+210193 = "472"', presentFiles: 2, bytes: 6912583, firstMentionFiles: 0 },
      collectionArt: { ids: [0], presentFiles: 1, bytes: 36462, firstMentionFiles: 0 },
    },
    exactStaticUnion: { description: 'lanes WITHOUT the band window', ids: 10200, presentFiles: 10200, bytes: 588398352 },
    namedSet: { ids: 12437, presentFiles: 12395, bytes: 717938819, pctOfShippedBytes: 97.7 },
    unnamed: { files: 587, bytes: 16781418, pctOfShippedBytes: 2.3 },
    voices: { present: 4503, named: 4245, namedByOp64: 3898, notNamed: 258 },
    downloadLane: { sheetRowsWithoutBytes: 473, note: 'AA: rows->files is bijective over present bytes; 473 rows (472 v<digit> + ybd32574c03.mp3) name files the pack does not carry' },
  },
  corrections: {
    ae: 'P6-AE recorded 547 files / 103,784,733 B / 14.1% as "the statically-enumerable union" and 4,446 voices as runtime-record-bound. FALSE: op64 names 9,650 ids (3,898 present v<digit> files alone), and every "runtime" consumer reads shipped-data-bounded ids (AK-gate4 §5, confirmed by re-trace this round).',
    ak: 'AK-gate4 §5 counted 10,199 named / 2,783 unnamed — that is the EXACT-STATIC union only; adding the conservative operand windows of the 13 band ops names 12,395 / leaves 587.',
  },
  ship: 'all',
  decision: 'named-set',
  verdict: 'PRUNE TO THE NAMED SET: 12,395 files / 717,938,819 B (97.7% of the audio bytes) are named by enumerated consumers; 587 files / 16,781,418 B (2.3%) are named by NO offline chain (hash-named FX alternates, 258 v<digit> and 64 s<digit> rows with no operand anywhere in the corpus — download/shop-pack lanes with no offline play writer). The named set is a SUPERCORSET of everything playable: every ChPlaySound caller was traced to the corpus, SET_03/06/07, or the engine record closed under ChPlaySound itself. The pruned tree is staged in public/assets6.next (audio + the full manifest; re-stage idempotence proven x2); the LIVE tree keeps all 12,982 until the orchestrator swaps it. ship:"all" tells the build lane to copy each tree exactly as its own manifest pins.',
  stagedModeDefault: 'all',
  nextTree: { rel: 'public/assets6.next', audioMode: 'reachable', audioFiles: 12395, audioBytes: 717938819, idempotentRuns: 2 },
  provenance: '.analysis/rop6/audit/AN-audio-delivery2.md — every vaddr re-derived THIS round from libmyst2.original.4a6c17d3.arm32 (.dynsym, fixed scanner); no pack-5 address trusted; the census recomputes by tests/rop6-stage.test.js',
});

/**
 * THE audio-delivery census (P6-AN) — every ChPlaySound id, enumerated from
 * the shipped xlsx + script000 corpus (no sampling; trap #6). Returns the
 * per-lane id sets plus `namedFiles`, the set of staged-basename mp3s that ANY
 * consumer can receive (a sound supercorset: over-naming costs bytes, never
 * audio). `rop6AudioEnumerableFiles` (the `--audio=reachable` selector) is
 * exactly this set. Pure over the two shipped containers. Dynamic-imports the
 * src authorities so the default `all` staging path never depends on them.
 */
export async function rop6AudioCensus({ xlsxBytes, scriptBytes }) {
  const { parseRoP6Tables, getRoP6SoundFileName } = await import('../src/packs/rop6/core/tables.js');
  const { decodeRoP6File } = await import('../src/packs/rop6/core/script.js');
  const { rop6SoundAction } = await import('../src/packs/rop6/core/audio.js');
  const { decompressLzmaAlone } = await import('../src/platform/primitives/lzma.js');
  const tables = parseRoP6Tables(xlsxBytes);
  const file = decodeRoP6File(scriptBytes, { decompress: (p) => decompressLzmaAlone(p) });
  const maxId = tables.sheets.SET_01.count; // ChPlaySound bound: 0 <= id < [engine+0x10]
  const lanes = { sound: new Set(), op64: new Set(), band: new Set(), ui: new Set(), xlsx: new Set(), coll: new Set() };
  let op64Commands = 0;
  let bandCommands = 0;
  const clamp = (set, v) => { if (Number.isInteger(v) && v >= 0 && v < maxId) set.add(v); };
  const mk = (cmd) => { const a = new Uint8Array(24); a.set(cmd.args.subarray(0, 16), 8); return a; };
  for (const c of file.chunks) for (const b of c.blocks) for (const cmd of b.commands) {
    if (cmd.op === 93 || cmd.op === 95 || cmd.op === 97 || cmd.op === 99) {
      clamp(lanes.sound, rop6SoundAction(cmd.op, mk(cmd)).id);
    } else if (cmd.op === 64) {
      op64Commands += 1;
      const dv = new DataView(cmd.args.buffer, cmd.args.byteOffset, cmd.args.byteLength);
      if (dv.byteLength >= 4) clamp(lanes.op64, dv.getInt16(2, true)); // s16@+10 (PrintTextStart arg3 @0x163d6a)
    } else if (Object.prototype.hasOwnProperty.call(ROP6_AUDIO_BAND_OPS, cmd.op)) {
      bandCommands += 1;
      const dv = new DataView(cmd.args.buffer, cmd.args.byteOffset, cmd.args.byteLength);
      for (let k = 0; k + 2 <= dv.byteLength; k += 2) {
        const v = dv.getInt16(k, true);
        clamp(lanes.band, v);
        if (cmd.op === 147) clamp(lanes.band, 1 - v); // clamp(1 - u32@28) @0x149aa8
      }
    }
  }
  const s3 = tables.sheets.SET_03;
  const d3 = new DataView(s3.rows.buffer, s3.rows.byteOffset, s3.rows.byteLength);
  for (let r = 0; r < s3.count; r += 1) clamp(lanes.ui, d3.getInt16(r * s3.stride + 4, true));
  const s7 = tables.sheets.SET_07;
  const d7 = new DataView(s7.rows.buffer, s7.rows.byteOffset, s7.rows.byteLength);
  for (const row of [129, 130]) {
    const cell = d7.getUint32(row * s7.stride, true);
    const end = tables.pool.indexOf(0, cell);
    const str = new TextDecoder('utf-8', { fatal: true }).decode(tables.pool.subarray(cell, end < 0 ? tables.pool.length : end));
    clamp(lanes.xlsx, parseInt(str, 10));
  }
  const s6 = tables.sheets.SET_06;
  const d6 = new DataView(s6.rows.buffer, s6.rows.byteOffset, s6.rows.byteLength);
  for (let r = 0; r < s6.count; r += 1) clamp(lanes.coll, d6.getInt16(r * s6.stride + 2, true));
  const all = new Set();
  for (const set of Object.values(lanes)) for (const id of set) all.add(id);
  const namedFiles = new Set();
  for (const id of all) {
    try { namedFiles.add(`${getRoP6SoundFileName(tables, id)}`); } catch { /* row out of the sheet — ChPlaySound rejects it too */ }
  }
  return { lanes, all, namedFiles, stats: { op64Commands, bandCommands } };
}

/**
 * Pure `--audio=reachable` manifest projection over a live `all` manifest.
 * Keeps every non-audio pin byte-identical and filters `audio/` to `reachableSet`,
 * matching the exact JSON layout emitted by `main()` under `--audio=reachable`.
 */
export function buildRoP6ReachableManifest(liveManifest, reachableSet) {
  const files = {};
  let keptAudio = 0;
  let prunedAudio = 0;
  let audioBytes = 0;
  for (const [rel, pin] of Object.entries(liveManifest.files)) {
    if (rel.startsWith('audio/')) {
      const name = rel.slice('audio/'.length);
      if (!reachableSet.has(name)) {
        prunedAudio += 1;
        continue;
      }
      keptAudio += 1;
      audioBytes += pin.bytes;
    }
    files[rel] = pin;
  }
  return {
    ...liveManifest,
    counts: {
      ...liveManifest.counts,
      rawAudioFiles: keptAudio,
    },
    delivery: {
      ...liveManifest.delivery,
      measured: {
        ...liveManifest.delivery.measured,
        audioBytes,
      },
      stagedAudio: 'reachable',
      audioDecision: ROP6_AUDIO_DECISION,
    },
    raw: liveManifest.raw.map((r) => (
      r.kind === 'audio-files'
        ? { ...r, bytes: audioBytes, count: keptAudio, mode: 'reachable', pruned: prunedAudio }
        : r
    )),
    files,
  };
}

/**
 * Stages a `--audio=reachable` manifest into `outDir` from an existing live
 * `public/assets6` tree (`fromDir`), verifying every selected reachable mp3
 * exists on disk without requiring a 1.07 GiB local `public/assets6.next/` copy.
 */
export async function stageRoP6ReachableManifest({ fromDir = join(ROOT, 'public/assets6'), outDir }) {
  if (!outDir) throw new Error('stageRoP6ReachableManifest requires outDir');
  const liveManifest = JSON.parse(readFileSync(join(fromDir, 'manifest.json'), 'utf8'));
  const reachableSet = await rop6AudioEnumerableFiles({
    xlsxBytes: new Uint8Array(readFileSync(join(fromDir, 'blobs/xlsx.png/container.bin'))),
    scriptBytes: new Uint8Array(readFileSync(join(fromDir, 'blobs/script000.png/container.bin'))),
  });
  const nextManifest = buildRoP6ReachableManifest(liveManifest, reachableSet);
  for (const rel of Object.keys(nextManifest.files)) {
    if (rel.startsWith('audio/') && !existsSync(join(fromDir, rel))) {
      throw new Error(`reachable audio file missing from live tree: ${rel}`);
    }
  }
  mkdirSync(outDir, { recursive: true });
  const manifestPath = join(outDir, 'manifest.json');
  writeFileSync(manifestPath, JSON.stringify(nextManifest));
  return { manifest: nextManifest, manifestPath, reachableSet };
}

/** The `--audio=reachable` selection: the NAMED SET (see ROP6_AUDIO_DECISION). */
export async function rop6AudioEnumerableFiles(opts) {
  return (await rop6AudioCensus(opts)).namedFiles;
}

const fail = (msg) => {
  console.error(`rop6-stage: proof failed: ${msg}`);
  process.exit(1);
};
const sha256 = (u8) => createHash('sha256').update(u8).digest('hex');

/** Staged hot-image rel path — the loader's `imageRel` contract (mirror in
 *  src/render/rop6/assets.js; pinned equal by tests/rop6-assets.test.js). */
export const rop6HotImageRel = (set, img) =>
  `images/set${String(set).padStart(4, '0')}_img${String(img).padStart(2, '0')}.json`;

/**
 * THE one hot-JSON writer (P6-U). Pass 2's hot branch AND the
 * tests/rop6-assets.test.js hot==container equality proof call THIS, so a
 * future HOT_SETS fill can never diverge from the proven shape. Pure over
 * (img record, placement slice, atlas bit12): decodes RGBA and returns the
 * staged doc + the decoded pixels.
 */
export function rop6HotImageDoc({ img, slice, atlasBit12 = false, setIndex, container, child, placement: p }) {
  const rgba = decodeImageRgba(img, slice, { atlasBit12 });
  const doc = {
    kind: 'rop6.image',
    set: setIndex,
    index: p.imageIndex,
    w: rgba.width,
    h: rgba.height,
    pixFormat: img.format === FTT6_PXFMT_RGBA ? 'rgba8888' : 'rgb565',
    flags: `0x${img.flags.toString(16)}`,
    bit11Transparent: (img.flags & FTT6_IMGFLAG_TRANSPARENT) !== 0,
    bit14AlphaPlane: (img.flags & FTT6_IMGFLAG_ALPHA_PLANE) !== 0,
    aux: img.aux === FTT6_NO_ATLAS ? -1 : img.aux,
    placement: p.atlas >= 0 ? { atlas: p.atlas, x: p.x, y: p.y } : null,
    src: { container, child, blobOffset: p.offset, blobBytes: p.byteLength },
    rgba: Buffer.from(rgba.rgba).toString('base64'),
  };
  return { doc, rgba };
}

// ---------------------------------------------------------------------------
// streaming helpers over the STORED pack
// ---------------------------------------------------------------------------

function entryRange(pack, entry) {
  if (entry.method !== 0 || entry.csize !== entry.usize) {
    fail(`entry ${displayName(entry)} method ${entry.method} csize ${entry.csize} usize ${entry.usize} (want STORED, equal)`);
  }
  const lhBuf = Buffer.alloc(30);
  const lh = entry.lho;
  if (readSync(pack.fd, lhBuf, 0, 30, lh) !== 30 || lhBuf.readUInt32LE(0) !== 0x04034b50) {
    fail(`local header sig bad for ${displayName(entry)}`);
  }
  const off = lh + 30 + lhBuf.readUInt16LE(26) + lhBuf.readUInt16LE(28);
  return { start: off, length: entry.usize };
}

/** Whole-entry bytes (STORED verified; csize==usize checked by caller census). */
function readEntryBytes(pack, entry) {
  const { start, length } = entryRange(pack, entry);
  const out = Buffer.alloc(length);
  let done = 0;
  while (done < length) {
    const n = readSync(pack.fd, out, done, Math.min(length - done, 16 * 1024 * 1024), start + done);
    if (n <= 0) fail(`short read for ${displayName(entry)}`);
    done += n;
  }
  return out;
}

/** Stream one entry to disk; returns {bytes, sha256}. */
function copyEntryTo(pack, entry, full) {
  const { start, length } = entryRange(pack, entry);
  const hash = createHash('sha256');
  const buf = Buffer.alloc(16 * 1024 * 1024);
  let done = 0;
  withFileDescriptor(full, 'w', (fd) => {
    while (done < length) {
      const n = readSync(pack.fd, buf, 0, Math.min(buf.length, length - done), start + done);
      if (n <= 0) fail(`short read copying ${displayName(entry)}`);
      hash.update(buf.subarray(0, n));
      let written = 0;
      while (written < n) written += writeSync(fd, buf, written, n - written);
      done += n;
    }
  });
  return { bytes: length, sha256: hash.digest('hex') };
}

// Structural sfnt check via scripts/lib/stage-pack.mjs (`glyf` or `OTTO` CFF).
function verifySfnt(bytes, what) {
  try {
    return verifySfntHeader(bytes, what, { allowCff: true });
  } catch (err) {
    fail(err instanceof Error ? err.message : String(err));
  }
}

/** Bytes of one APK banner: the native-asset extraction when present,
 *  else the APK zip entry itself (`extractEntry` verifies its CRC). */
function bannerBytesOf(banner) {
  if (existsSync(banner.native)) return readFileSync(banner.native);
  try {
    return extractEntry(APK_PATH, banner.entry).data;
  } catch (err) {
    fail(`banner ${banner.entry}: ${err instanceof Error ? err.message : String(err)}`);
    return Buffer.alloc(0);
  }
}

/** Stage the 6 banners byte-identical under `banners/` (PNG-signature
 *  verified); returns their total byte count. */
function stageBannerFiles(writeOut) {
  mkdirSync(BANNERS, { recursive: true });
  let total = 0;
  for (const banner of BANNER_SOURCES) {
    const bytes = bannerBytesOf(banner);
    if (bytes.length < PNG_SIGNATURE.length || PNG_SIGNATURE.some((b, i) => bytes[i] !== b)) {
      fail(`banner ${banner.name}: PNG signature mismatch`);
    }
    writeOut(`banners/${banner.name}`, Buffer.from(bytes));
    total += bytes.length;
  }
  return total;
}

/** The `image-index.json` document (pass 5): mappings + per-set sources. */
function buildRoP6ImageIndexDoc(mappings, sets) {
  return {
    kind: 'rop6.imageIndex',
    setCount: mappings.count,
    array1: mappings.array1,
    array2: mappings.array2,
    sets: sets.map((s) => ({
      index: s.index,
      countA: s.countA,
      countB: s.countB,
      countC: s.countC,
      src: setPixelSource(mappings, s.index),
    })),
  };
}

// Worker read size for the pack-6 framing: raw reads outSize, lzma reads
// align4(compSize), each +4 when the checksum bit is set (bit never fires:
// decodeEntry refuses it for this build — see scripts/rop6-pack.mjs).
const workerNeed = (f) => (f.codec === 0 ? f.outSize : ((f.compSize + 3) & ~3))
  + ((f.lo & FTT6_CHECKSUM_BIT) !== 0 ? 4 : 0);

// ---------------------------------------------------------------------------
// staging passes (extracted from main: one cohesive helper per pass/step)
// ---------------------------------------------------------------------------
// sprintf `image%02d.png` (literal @0x7b4774 original / @0x8613dc theater)
// pads to MINIMUM two digits: g>=100 names are three digits (image100.png).
const isImageFile = (name) => name === 'image.png' || /^image\d{2,}\.png$/.test(name);

function validateStageSources() {
  if (STAGE_ARGS.error) {
    console.error(`rop6-stage: ${STAGE_ARGS.error}`);
    process.exit(1);
  }
  if (!existsSync(PACK)) {
    console.error(`rop6-stage: missing source ${PACK}`);
    process.exit(2);
  }
  for (const f of FONT_SOURCES) {
    if (!existsSync(f.src)) {
      console.error(`rop6-stage: missing source ${f.src}`);
      process.exit(2);
    }
  }
  for (const banner of BANNER_SOURCES) {
    if (!existsSync(banner.native) && !existsSync(APK_PATH)) {
      console.error(`rop6-stage: missing source ${banner.native} and ${APK_PATH} (banner ${banner.entry})`);
      process.exit(2);
    }
  }
}

function prepareOutTree() {
  try {
    unlinkSync(join(OUT, 'manifest.json'));
    unlinkSync(join(OUT, 'image-index.json'));
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }
  // Stale-tree wipe: everything under OUT except the two census JSONs
  // (removed just above) is fully regenerable — remove all six trees so
  // the staged census describes exactly what this run wrote.
  for (const dir of [IMAGES, CONTAINERS, BLOBS, AUDIO, FONTS, BANNERS]) {
    rmSync(dir, { recursive: true, force: true });
  }
}

function recordFile(ctx, rel, bytes, digest) {
  ctx.files[rel] = { bytes, sha256: digest };
}

function writeOutTo(ctx, rel, data) {
  const full = join(OUT, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, data);
  recordFile(ctx, rel, data.length, sha256(data));
}

function createStageContext({ pack, entries, size, count }) {
  const pngEntries = entries.filter((e) => e.nameRaw.toString('utf8').endsWith('.png'));
  const mp3Entries = entries.filter((e) => e.nameRaw.toString('utf8').endsWith('.mp3'));
  const bareEntries = entries.filter((e) => !/\.(png|mp3)$/.test(e.nameRaw.toString('utf8')));
  return {
    pack,
    entries,
    size,
    count,
    pngEntries,
    mp3Entries,
    bareEntries,
    byName: new Map(entries.map((e) => [displayName(e), e])),
    containers: [], // per-container census (ftt only)
    refused: [], // {name, bytes, reason} — never staged
    opaque: [], // structurally parsed but staged whole (xlsx)
    files: {}, // relpath -> {bytes, sha256}
    rawStaged: [], // {name, rel, bytes, sha256, kind}
    mappings: null,
    sets: [],
    sourceBySet: [],
    setsByFile: new Map(), // imageNN name -> [{set, sub}]
    imageStats: { totalImages: 0, totalRgbaBytes: 0 },
    hotStats: { images: 0, bytes: 0 },
    hotWanted: new Set(HOT_SETS),
    hotSeen: new Set(),
    orphansAll: [],
    audioStats: { seenAudio: new Set(), audioBytes: 0, prunedMp3: 0 },
  };
}

function decodeKidOrFail(bytes, entry, name, wrapDecode) {
  let dec;
  if (!wrapDecode) {
    dec = decodeEntry(bytes, entry, { name });
    return dec;
  }
  try {
    dec = decodeEntry(bytes, entry, { name });
  } catch (err) {
    fail(`${name} child ${entry.path}: ${err instanceof Error ? err.message : err}`);
  }
  return dec;
}

function walkFileKids(bytes, list, name, opts, kids) {
  for (const entry of list) {
    if (entry.file) {
      const dec = decodeKidOrFail(bytes, entry, name, opts.wrapDecode);
      if (dec.readBytes !== dec.spanBytes) fail(`${name} child ${entry.path}: span ${dec.spanBytes} != ${opts.workerRead ? 'worker read' : 'read'} ${dec.readBytes}`);
      kids.set(entry.path, { entry, decoded: dec });
    } else if (entry.children) walkFileKids(bytes, entry.children, name, opts, kids);
  }
}

function collectFileKids(bytes, list, name, opts) {
  const kids = new Map();
  walkFileKids(bytes, list, name, opts, kids);
  return kids;
}

// -- pass 1: image.png index first (mappings decide what pixels matter) --
function stageImageIndexPass(ctx) {
  const indexEntry = ctx.byName.get('image.png');
  if (!indexEntry) fail('pack entry image.png missing');
  const indexBytes = readEntryBytes(ctx.pack, indexEntry);
  let indexParsed;
  try {
    indexParsed = parseContainer(indexBytes, { name: 'image.png' });
  } catch (err) {
    fail(`image.png: ${err instanceof Error ? err.message : err}`);
  }
  const indexKids = collectFileKids(indexBytes, indexParsed.entries, 'image.png', { wrapDecode: false, workerRead: false });
  const blobM = indexKids.get('/0');
  const blobI = indexKids.get('/1');
  if (!blobM || !blobI) fail('image.png lacks children /0 (mappings) or /1 (infos)');
  let mappings;
  let sets;
  try {
    mappings = parseImageMappings(blobM.decoded.data);
    ({ sets } = parseImageInfos(blobI.decoded.data, mappings.count));
  } catch (err) {
    fail(`image.png index: ${err instanceof Error ? err.message : err}`);
  }
  console.error(`rop6-stage: index: ${mappings.count} sets, ${sets.reduce((a, s) => a + s.images.length, 0)} records, ${mappings.mapCount} files`);
  ctx.mappings = mappings;
  ctx.sets = sets;
  // set -> source pre-pass; every mapped source file must exist in the pack.
  ctx.sourceBySet = sets.map((set) => {
    const src = setPixelSource(mappings, set.index);
    if (!ctx.byName.has(src.file)) fail(`set ${set.index}: pixel file ${src.file} missing from pack`);
    return src;
  });
}

function buildSetsByFile(sets, sourceBySet) {
  const setsByFile = new Map();
  sets.forEach((set, si) => {
    const src = sourceBySet[si];
    if (!setsByFile.has(src.file)) setsByFile.set(src.file, []);
    setsByFile.get(src.file).push({ set, sub: src.sub });
  });
  return setsByFile;
}

function atlasBit12Map(set) {
  const atlasBit12 = new Map();
  set.atlases.forEach((atl) => {
    for (const s of atl.subs) atlasBit12.set(s.img, (atl.flags & FTT6_ATLASFLAG_FORCE_RGBA) !== 0);
  });
  return atlasBit12;
}

function stageHotImages(ctx, { set, sub, child, split, name }) {
  if (!ctx.hotWanted.has(set.index)) return;
  ctx.hotSeen.add(set.index);
  const atlasBit12 = atlasBit12Map(set);
  for (const p of split.placements) {
    let built;
    try {
      built = rop6HotImageDoc({
        img: set.images[p.imageIndex],
        slice: child.decoded.data.subarray(p.offset, p.offset + p.byteLength),
        atlasBit12: atlasBit12.get(p.imageIndex) === true,
        setIndex: set.index,
        container: name,
        child: `/${sub}`,
        placement: p,
      });
    } catch (err) {
      fail(`set ${set.index} img ${p.imageIndex}: ${err instanceof Error ? err.message : err}`);
    }
    writeOutTo(ctx, rop6HotImageRel(set.index, p.imageIndex), Buffer.from(JSON.stringify(built.doc)));
    ctx.hotStats.images += 1;
    ctx.hotStats.bytes += built.rgba.rgba.length;
  }
}

/** Exact pixel accounting for every set one image file carries (+ hot JSON). */
function accountSetPixels(ctx, name, fileKids) {
  for (const { set, sub } of ctx.setsByFile.get(name) || []) {
    const child = fileKids.get(`/${sub}`);
    if (!child) fail(`set ${set.index}: ${name} lacks child /${sub}`);
    const split = splitSetPixels(set, child.decoded.data.length);
    for (const orph of split.orphans) ctx.orphansAll.push({ set: set.index, image: orph });
    ctx.imageStats.totalImages += split.placements.length;
    for (const p of split.placements) {
      const img = set.images[p.imageIndex];
      ctx.imageStats.totalRgbaBytes += img.w * img.h * 4;
    }
    stageHotImages(ctx, { set, sub, child, split, name });
  }
}

function fttContainerCensus(name, entryBytes, parsed, fileChildren, decodedBytes) {
  return {
    name,
    entryBytes,
    magic: `0x${parsed.header.magic.toString(16).padStart(8, '0')}`,
    variant: `0x${parsed.header.variant.toString(16).padStart(8, '0')}`,
    rootChildren: parsed.entries.length,
    fileChildren,
    decodedBytes,
  };
}

// -- pass 2: every imageNN container: full parse+decode proof, exact
// pixel accounting per mapped set, census; pixels released per container.
function processImageContainerEntry(ctx, e) {
  const name = displayName(e);
  if (!isImageFile(name)) return;
  const bytes = readEntryBytes(ctx.pack, e);
  let parsed;
  try {
    parsed = parseContainer(bytes, { name });
  } catch (err) {
    ctx.refused.push({ name, bytes: e.usize, reason: isPackError(err, 'FTT_ERROR') ? err.message : String(err) });
    return;
  }
  const fileKids = collectFileKids(bytes, parsed.entries, name, { wrapDecode: true, workerRead: true });
  let decodedBytes = 0;
  for (const { decoded: d } of fileKids.values()) decodedBytes += d.data.length;
  if (name !== 'image.png') accountSetPixels(ctx, name, fileKids);
  ctx.containers.push(fttContainerCensus(name, bytes.length, parsed, fileKids.size, decodedBytes));
  // byte-identical container copy (the bytes proven above are the bytes served)
  const r = copyEntryTo(ctx.pack, e, join(CONTAINERS, name));
  recordFile(ctx, `containers/${name}`, r.bytes, r.sha256);
}

function stageImageContainersPass(ctx) {
  mkdirSync(IMAGES, { recursive: true });
  mkdirSync(CONTAINERS, { recursive: true });
  ctx.setsByFile = buildSetsByFile(ctx.sets, ctx.sourceBySet);
  for (const e of ctx.pngEntries) processImageContainerEntry(ctx, e);
  for (const h of HOT_SETS) if (!ctx.hotSeen.has(h)) fail(`hot set ${h} not present in the image index`);
  console.error(`rop6-stage: image containers: ${ctx.containers.length}, ${ctx.imageStats.totalImages} images / ${ctx.imageStats.totalRgbaBytes} RGBA bytes, hot JSON: ${ctx.hotStats.images}`);
}

// -- pass 3: non-image ftt containers -> decode proof + blobs ------------
function oddEntryReason(magic0, bytes) {
  if (magic0 === 0xe0ffd8ff) return 'JPEG (bytes ff d8 ff e0 at +0), not a container; purpose unproven';
  if (magic0 === 0x464c457f) return 'ELF (bytes 7f 45 4c 46 at +0): embedded copy of the theater guest binary (proven byte-equal in tests/rop6-pack.test.js), not a container';
  if (magic0 === 0x9cec0700) return 'cSmartCacheFont precache: root tag byte 0x35 at +12 (outside {0,1}); regenerable from the TTF, never shipped';
  return `magic 0x${magic0.toString(16)}, root tag byte 0x${bytes[12].toString(16)} (outside {0,1})`;
}

/** Odd (non-ftt, non-zero-magic) entries: refused BY NAME with their structural reason
 *  (magics read u32LE at entry offset +0; bytes: 433.png `ff d8 ff e0`, libmyst2.png
 *  `7f 45 4c 46`, ftt윤바탕15053.png `00 07 ...` + tag byte 0x35 @+12); cmd.png staged raw. */
function handleOddMagic(ctx, name, bytes, e, magic0) {
  if (magic0 === 0x00747466 || magic0 === 0) return false;
  if (name === 'cmd.png' && bytes.subarray(0, 6).toString('utf8') === '-- /**') {
    ctx.refused.push({ name, bytes: e.usize, reason: 'theater Lua binding text (starts `-- /**`, names `cmd.m2t`; literal `cmd.png` @0x85daec in the theater guest binary); not a container; staged raw for the theater lane' });
    writeOutTo(ctx, 'blobs/cmd.png/container.bin', bytes);
    ctx.rawStaged.push({ name, rel: 'blobs/cmd.png/container.bin', bytes: bytes.length, sha256: ctx.files['blobs/cmd.png/container.bin'].sha256, kind: 'theater-lua' });
    return true;
  }
  ctx.refused.push({ name, bytes: e.usize, reason: oddEntryReason(magic0, bytes) });
  return true;
}

function handleScript000(ctx, name, bytes, e) {
  if (name !== 'script000.png') return false;
  // script-VM container: framing check like pack 5's stage (u32@0==0,
  // u32@8==length), refused as an ftt container (root tag 0x6f @+12),
  // staged RAW for the VM lane.
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0 || view.getUint32(8, true) !== bytes.length) {
    fail('script000.png framing bad (magic u32 != 0 or total != length)');
  }
  let why = '';
  try {
    parseContainer(bytes, { name });
    why = 'parsed as container (unexpected)';
  } catch (err) {
    why = err instanceof Error ? err.message : String(err);
  }
  ctx.refused.push({ name, bytes: e.usize, reason: `${why}; staged raw under blobs/script000.png/` });
  writeOutTo(ctx, 'blobs/script000.png/container.bin', bytes);
  ctx.rawStaged.push({ name, rel: 'blobs/script000.png/container.bin', bytes: bytes.length, sha256: ctx.files['blobs/script000.png/container.bin'].sha256, kind: 'script-bytes' });
  return true;
}

function scanXlsxDiverged(bytes, list, diverged) {
  for (const entry of list) {
    if (entry.file) {
      const need = workerNeed(entry.file);
      if (entry.file.bodyBytes !== need) {
        diverged.push({
          path: entry.path,
          offset: entry.offset,
          span: entry.file.bodyBytes,
          workerRead: need,
          inFile: entry.file.payloadAt + need <= bytes.length,
        });
      }
    } else if (entry.children) scanXlsxDiverged(bytes, entry.children, diverged);
  }
}

function handleXlsx(ctx, name, bytes, e) {
  if (name !== 'xlsx.png') return false;
  // Tables container: parses structurally, staged OPAQUE (whole bytes +
  // divergence table). Pack-5 xlsx had 36 span/read divergences; this
  // pack's xlsx is RECOMPUTED below from pack-6 bytes, not inherited.
  let parsed;
  try {
    parsed = parseContainer(bytes, { name });
  } catch (err) {
    ctx.refused.push({ name, bytes: e.usize, reason: isPackError(err, 'FTT_ERROR') ? err.message : String(err) });
    return true;
  }
  const diverged = [];
  scanXlsxDiverged(bytes, parsed.entries, diverged);
  writeOutTo(ctx, 'blobs/xlsx.png/container.bin', bytes);
  ctx.opaque.push({ name, bytes, diverged });
  ctx.containers.push({
    name,
    entryBytes: bytes.length,
    magic: `0x${parsed.header.magic.toString(16).padStart(8, '0')}`,
    variant: `0x${parsed.header.variant.toString(16).padStart(8, '0')}`,
    rootChildren: parsed.entries.length,
    fileChildren: null,
    decodedBytes: null,
    opaque: 'xlsx tables container: staged whole, per-child decode unproven',
    diverged,
  });
  return true;
}

/** sprite/slm/gameui/costume: strict-clean ftt containers -> decode proof
 *  + per-child .bin blobs (RGBA semantics belong to a later lane). */
function stageSpriteContainer(ctx, name, bytes, e) {
  let parsed;
  try {
    parsed = parseContainer(bytes, { name });
  } catch (err) {
    ctx.refused.push({ name, bytes: e.usize, reason: isPackError(err, 'FTT_ERROR') ? err.message : String(err) });
    return;
  }
  const fileKids = collectFileKids(bytes, parsed.entries, name, { wrapDecode: true, workerRead: true });
  let decodedBytes = 0;
  const safe = name.replace(/[^\w.\-]+/g, '_');
  for (const [path, { decoded: d }] of fileKids) {
    const rel = `blobs/${safe}/${path.replace(/\//g, '_').replace(/^_/, '') || 'root'}.bin`;
    writeOutTo(ctx, rel, Buffer.from(d.data));
    decodedBytes += d.data.length;
  }
  const fullRel = `containers/${name}`;
  const r = copyEntryTo(ctx.pack, e, join(OUT, fullRel));
  recordFile(ctx, fullRel, r.bytes, r.sha256);
  ctx.containers.push(fttContainerCensus(name, bytes.length, parsed, fileKids.size, decodedBytes));
}

function processNonImageEntry(ctx, e) {
  const name = displayName(e);
  if (isImageFile(name)) return;
  const bytes = readEntryBytes(ctx.pack, e);
  const magic0 = bytes.readUInt32LE(0) >>> 0;
  if (handleOddMagic(ctx, name, bytes, e, magic0)) return;
  if (handleScript000(ctx, name, bytes, e)) return;
  if (handleXlsx(ctx, name, bytes, e)) return;
  stageSpriteContainer(ctx, name, bytes, e);
}

function stageNonImagePass(ctx) {
  mkdirSync(BLOBS, { recursive: true });
  for (const e of ctx.pngEntries) processNonImageEntry(ctx, e);
  console.error(`rop6-stage: non-image ftt: ${ctx.containers.length} containers total, ${ctx.opaque.length} opaque, ${ctx.refused.length} refused`);
}

// -- pass 4: raw servables — mp3 byte-identical + the sfnt font ----------
async function loadReachableSet() {
  if (STAGE_ARGS.audio !== 'reachable') return null;
  try {
    return await rop6AudioEnumerableFiles({
      xlsxBytes: new Uint8Array(readFileSync(join(OUT, 'blobs/xlsx.png/container.bin'))),
      scriptBytes: new Uint8Array(readFileSync(join(OUT, 'blobs/script000.png/container.bin'))),
    });
  } catch (err) {
    fail(`--audio=reachable cannot enumerate the reachable set (${err instanceof Error ? err.message : String(err)}); refusing to stage a partial audio tree`);
    return null;
  }
}

function stageAudioFiles(ctx, reachableSet) {
  const seenAudio = new Set();
  let audioBytes = 0;
  let prunedMp3 = 0;
  for (const e of ctx.mp3Entries) {
    const name = displayName(e);
    if (!/^[A-Za-z0-9]+\.mp3$/.test(name)) fail(`pack mp3 name refused ${JSON.stringify(name)}`);
    if (seenAudio.has(name)) fail(`pack mp3 name collision ${JSON.stringify(name)}`);
    if (reachableSet && !reachableSet.has(name)) { prunedMp3 += 1; continue; }
    seenAudio.add(name);
    const r = copyEntryTo(ctx.pack, e, join(AUDIO, name));
    recordFile(ctx, `audio/${name}`, r.bytes, r.sha256);
    audioBytes += r.bytes;
  }
  ctx.audioStats = { seenAudio, audioBytes, prunedMp3 };
}

function stageFonts(ctx) {
  for (const f of FONT_SOURCES) {
    const bytes = new Uint8Array(readFileSync(f.src));
    const checked = verifySfnt(bytes, f.src);
    const rel = `fonts/${f.out}`;
    writeOutTo(ctx, rel, Buffer.from(bytes));
    ctx.rawStaged.push({ name: f.out, rel, bytes: bytes.length, sha256: ctx.files[rel].sha256, kind: 'font-sfnt', tables: checked.tables, flavor: checked.flavor });
  }
}

async function stageRawServablesPass(ctx) {
  mkdirSync(AUDIO, { recursive: true });
  mkdirSync(FONTS, { recursive: true });
  // P6-AE/P6-AN: --audio=all (the DEFAULT) stages every mp3 — the live tree is
  // never pruned under a sibling's feet. --audio=reachable stages ONLY the
  // NAMED SET — every file an enumerated ChPlaySound consumer can receive
  // (rop6AudioCensus / ROP6_AUDIO_DECISION, re-derived P6-AN) — and MUST carry
  // --out (a separate tree): the pruned delivery lands in
  // public/assets6.next/ and the orchestrator swaps it on a quiet board.
  const reachableSet = await loadReachableSet();
  stageAudioFiles(ctx, reachableSet);
  const { seenAudio, audioBytes, prunedMp3 } = ctx.audioStats;
  ctx.rawStaged.push({ name: '*.mp3', rel: 'audio/', bytes: audioBytes, sha256: null, kind: 'audio-files', count: seenAudio.size, mode: STAGE_ARGS.audio, pruned: prunedMp3 });
  stageFonts(ctx);
  const bannerBytesTotal = stageBannerFiles((rel, data) => writeOutTo(ctx, rel, data));
  ctx.rawStaged.push({ name: '*.png', rel: 'banners/', bytes: bannerBytesTotal, sha256: null, kind: 'apk-banners', count: BANNER_SOURCES.length });
  console.error(`rop6-stage: raw: ${seenAudio.size} mp3 (${audioBytes} B) [audio=${STAGE_ARGS.audio}${prunedMp3 ? `, pruned ${prunedMp3}` : ''}] + ${FONT_SOURCES.length} sfnt + ${BANNER_SOURCES.length} banners (${bannerBytesTotal} B)`);
}

// -- pass 5: parsed index + manifest (LAST: presence = complete stage) ---
function buildManifest(ctx) {
  return {
    kind: 'rop6.manifest',
    packEntries: ctx.count,
    containers: ctx.containers,
    counts: {
      fttContainers: ctx.containers.filter((c) => c.magic === '0x00747466').length,
      magic0Containers: ctx.containers.filter((c) => c.magic === '0x00000000').length,
      opaqueContainers: ctx.opaque.length,
      imageSets: ctx.sets.length,
      imageFiles: ctx.mappings.mapCount,
      stagedImages: ctx.imageStats.totalImages,
      stagedRgbaBytes: ctx.imageStats.totalRgbaBytes,
      hotImages: ctx.hotStats.images,
      hotRgbaBytes: ctx.hotStats.bytes,
      refused: ctx.refused.length,
      orphans: ctx.orphansAll.length,
      nonPng: {
        mp3: ctx.mp3Entries.length,
        mp4: 0,
        bare: ctx.bareEntries.map((e) => displayName(e)),
      },
      rawFiles: ctx.rawStaged.length,
      rawAudioFiles: ctx.audioStats.seenAudio.size,
    },
    delivery: {
      design: 'containers-as-is + measured hot JSON (hot list EMPTY BY MEASUREMENT: set 463 — the runtime\'s only touched set — was hot-staged for real, proven 23/23 byte-identical, and rejected: it grows the title first-paint image wire 7,108,808 -> 8,611,355 B; .analysis/rop6/audit/U-hot.md)',
      containerDir: 'containers/',
      // on-disk `containers/` copies (xlsx is NOT among them: it ships whole
      // under blobs/xlsx.png/container.bin like pack 5's P5-V).
      containerFiles: Object.keys(ctx.files).filter((r) => r.startsWith('containers/')).length,
      containerBytes: Object.entries(ctx.files)
        .filter(([r]) => r.startsWith('containers/'))
        .reduce((a, [, v]) => a + v.bytes, 0),
      hotSets: [...HOT_SETS].sort((a, b2) => a - b2),
      measured: {
        packBytes: ctx.size,
        fttContainerBytes: ctx.containers.filter((c) => c.magic === '0x00747466').reduce((a, c) => a + c.entryBytes, 0),
        decodedChildBytes: ctx.containers.reduce((a, c) => a + (c.decodedBytes || 0), 0),
        audioBytes: ctx.audioStats.audioBytes,
      },
      // P6-U measurement record (provenance .analysis/rop6/audit/U-hot.md):
      // the REAL boot+title+play, instrumented transports only. Constants
      // here are the measured slice, pinned by tests/rop6-stage.test.js;
      // they stay valid while HOT_SETS stays empty — re-measure on change.
      hotDecision: {
        runtimeTouches: [463], // title art set; play reads ZERO image files
        candidateRejected: {
          set: 463,
          hotImages: 23,
          hotJsonBytes: 21771696, // staged all-23 base64 JSON (measured, not estimated)
          hotRgbaBytes: 16323752,
          replacedContainerBytes: 7108808, // containers/image.png (28,600) + image46.png (7,080,208)
          titlePaintImageWire: { containerPath: 7108808, hotPath: 8611355 }, // 14 painted images
          firstPaintMsNode: { containerPath: 611.9, hotPath: 29.5 },
          byteEqualityProven: '23/23 rgba+dims+src identical hot vs container',
          verdict: 'rejected: hot ships 3.06x the bytes it shortcuts and +21.1% first-paint image wire; the ~580 ms JS decode it saves is once-per-session (cached, evictable, HTTP-cached on reload)',
        },
      },
      // P6-AE audio-delivery decision (provenance .analysis/rop6/audit/
      // AE-audio-delivery.md): the MEASURED keep-all record. Kept in sync with
      // scripts/rop6-stage.mjs's ROP6_AUDIO_DECISION by the live-tree in-place
      // edit and pinned (re-derived from shipped xlsx + script000) by
      // tests/rop6-stage.test.js. Staged audio mode for THIS run:
      stagedAudio: STAGE_ARGS.audio,
      audioDecision: ROP6_AUDIO_DECISION,
    },
    orphans: ctx.orphansAll,
    refused: ctx.refused,
    opaque: ctx.opaque.map((o) => ({ name: o.name, diverged: o.diverged })),
    raw: ctx.rawStaged,
    files: ctx.files,
  };
}

function writeImageIndexAndManifest(ctx) {
  const indexDoc = buildRoP6ImageIndexDoc(ctx.mappings, ctx.sets);
  const indexBody = JSON.stringify(indexDoc);
  writeFileSync(join(OUT, 'image-index.json'), indexBody);
  recordFile(ctx, 'image-index.json', indexBody.length, sha256(Buffer.from(indexBody)));
  const manifest = buildManifest(ctx);
  writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest));
  console.error(`rop6-stage: done: ${ctx.imageStats.totalImages} images, ${ctx.containers.length} containers, ${ctx.opaque.length} opaque, ${ctx.refused.length} refused, ${ctx.rawStaged.length} raw groups, ${Object.keys(ctx.files).length} files pinned`);
}

async function runStage({ pack, entries, size, count }) {
  const ctx = createStageContext({ pack, entries, size, count });
  console.error(`rop6-stage: pack ${size} B, ${count} entries (${ctx.pngEntries.length} png / ${ctx.mp3Entries.length} mp3 / ${ctx.bareEntries.length} bare)`);
  stageImageIndexPass(ctx);
  stageImageContainersPass(ctx);
  stageNonImagePass(ctx);
  await stageRawServablesPass(ctx);
  writeImageIndexAndManifest(ctx);
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

async function main() {
  validateStageSources();
  prepareOutTree();
  const { size, count, entries } = readCentralDirectory(PACK);
  await withFileDescriptor(PACK, 'r', async (packFd) => {
    await runStage({ pack: { fd: packFd }, entries, size, count });
  });
}

// import-safe (same guard as scripts/rop6-pack.mjs:690): tests import the
// hot-JSON writer to prove hot==container; only direct runs stage.
const invoked = process.argv[1] ? resolve(process.argv[1]) : '';
if (invoked === fileURLToPath(import.meta.url)) main().catch((err) => { console.error(`rop6-stage: ${err && err.stack ? err.stack : err}`); process.exit(1); });
