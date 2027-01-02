#!/usr/bin/env node
/** Stage the served GAME-PACK 4 (Room of Prey 4) directory.
 *
 * Pack 4 boots (title flow, new game, funnel) but fail-closes because
 * `public/assets4/` holds only content.json, textbanks.json and audio.json
 * — no manifest, maps, sprites, font or scenario banks. This script stages
 * the missing banks the way `scripts/stage-rop2-pack.mjs` /
 * `scripts/stage-rop3-pack.mjs` do for packs 2 and 3: every served byte is
 * produced by a committed decoder (never hand-authored), and every bank is
 * proven exact-EOF during the stage — a mis-staged bank fails the stage,
 * never ships a partial pack.
 *
 * Sources (read-only, never written):
 * - `.analysis/rop4/assets/manifest.json` — the 2,206-record VFS census
 *   (size + sha256 per record; extraction provenance).
 * - `.analysis/rop4/analysis/records/<index>-<hash>.bin` — raw per-record
 *   payload bytes.
 * - `tests/fixtures/rop4-scenario/scenario.json` — the committed 172-scene
 *   + 139-system-bank fixture (172/172 Band-B and 139/139 C-band exact-EOF,
 *   func walk 5320/5320, cond walk 3894/3894 per tests/rop4-scenario.test.js).
 *
 * Served outputs (`public/assets4/`, shape mirrors public/assets2|3):
 * - `manifest.json` — analysis census with media URLs rewritten from the
 *   extraction provenance prefix `/assets/` to the pack-local `/assets4/`
 *   (packs 2/3 do the same rewrite to `/assets2|3/`).
 * - `scenario.json` — the validated fixture (loadRoP4Scenario + full
 *   function/condition walks re-run here; byte fidelity to the VFS is
 *   proven in tests/rop4-assets.test.js by re-slicing every raw record).
 * - `maps.json` — 172/172 A-band map files regenerated through the
 *   committed `decodeRoP4MapFile` (src/game/rop4/scene4.js).
 * - `content.json` — 13/13 catalogs regenerated through `decodeRoP4Catalog`
 *   + `buildRoP4Content` (src/resources/rop4/catalogs4.js).
 * - `textbanks.json` — 139/139 C-band banks regenerated through
 *   `decodeRoP4TextBank` + `buildRoP4TextBanks` (src/resources/rop4/textbanks.js).
 * - `audio.json` + `audio/*.ogg` — 87/87 tracks regenerated through
 *   `decodeRoP4AudioRecord` + `buildRoP4AudioManifest`
 *   (src/resources/rop4/audio.js); ogg bytes copied with sha256 proof.
 * - `font.json` — MXFont audit (record provenance + decoder-measured sheet
 *   geometry; no glyph bytes — mirrors the assets2 font.json audit role).
 * - `font-glyphs.json` — payload-bearing MXFont faces (raw 10,518 B face
 *   payloads as hex + inputsSha256 stale detection, the extract_rop2_font
 *   pattern).
 * - `defs/` — 36 sprite-definition DATA resources (df1527..df1562) as
 *   base64 raw bytes, each sha-verified and proven exact-EOF through the
 *   committed `parseRoP4SpriteDef` (the non-image family), PLUS the QTE fx
 *   def df2180_0 under the manifest's separate `extra` section (same proof;
 *   the 36-range census never moves — see ROP4_SPRITEDEF_EXTRA_IDS).
 * - `data/` — the two minimap CSV map tables (df1591_0 = 75 rooms,
 *   df1592_0 = 94 goal texts) as base64 raw bytes, each sha-verified and
 *   proven exact-EOF through `parseRoP4MapTable9`/`parseRoP4MapTable10`
 *   (src/game/rop4/minimap4.js). The reader-named minimap table source:
 *   content.json stays the catalog bundle (group 9's mislabels stand); the
 *   minimap never reads content.json. PLUS the UI string bank `t_ko`
 *   (record 2205 — the `SDKUtils::getString @0x77748` table: help page
 *   headers/bodies, slot empty/unbought lines, overwrite 예/아니오 labels)
 *   as base64 raw bytes under `data/textbank-manifest.json`, proven
 *   block-chained through the committed `decodeTextBank`
 *   (src/render/rop4/font.js) — system-menu-build job.
 * - `images/` — 2,881 GBM children split PER SCENE plus PER BANK: one
 *   pixel-asset file per scene- or bank-referenced image record
 *   (`df<id>_0.json`, indexed JSON: RGB565 palette + base64 pixel
 *   indices + transparentIndex) plus one `scene_<id>.json` reference
 *   manifest per scene (172/172) and one `bank_<asset>.json` per
  *   op80-targeted C-band system bank (138/138: operand v -> asset 172+v
  *   per `.analysis/rop4/spec-scene/addressing.md`, plus the 15
  *   op80-unreached save-resumable banks; asset 436 padding unstaged) and
  *  `images/manifest.json` (census 742/2713/168, coverage 2881/2881
  *  with the room-unreferenced records listed). Grouping follows the actual
  *  draw references — scene header bg (`0x1E4+s8`) + the room file's
  *  keyedA/B/C image tables (colAni img `614+id`, ncolAni img `1262+id`,
  *  par img `1460+id`) — never id ranges. Every staged byte comes from
  *  the committed `decodeContainer`/`decodeChild`
  *  (`src/packs/rop4/presentation/render/image-codec.js`); every record is exact-EOF.
  *
  * Bank groups cover 138/139 C-band system banks: the 123 over-171
  * op80-targeted assets (operand v -> asset 172+v per
  * `.analysis/rop4/spec-scene/addressing.md`) PLUS the 15 save-resumable
  * but op80-unreached banks (zero inbound op80 sites in the 554-site
  * census, yet a Continue checkpoint names any mapId 0..310 so the engine
  * can land in them with no pixels staged). The 139th bank, asset 436,
  * stays unstaged on purpose: 10-byte header-only padding (widths
  * [0,0,0], 0 funcs / 0 conds / 0 strings, no edges) — not a room, so
  * `bg-pixels-unstaged` still fires for it (fail-closed, never a blank
  * room). See `.analysis/rop4/spec-content/bankgroups.md`.
 *
 * NOT staged (honest gaps, see the report):
 * - `sprites.json` — no committed RoP4 sprite decoder exists (only the
 *   Python analysis `.analysis/rop4/spec-sprites/`); staging sprite
 *   definitions without a tested decoder would be hand-authored data.
 *   (The room draw calls' def/spr/raw names — colAni def `938+id`,
 *   ncolAni def `1361+id`, par spr `1470+id` / raw `1481+id` — are such
 *   data records; scene manifests list them as non-pixel, unserved.)
 *
 * CLI: node scripts/rop4-stage.mjs
 * Exit: 0 staged / 1 decoder proof failed / 2 missing source corpus.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  statSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadRoP4Scenario, walkBankFunctions, walkBankConditions } from '../src/packs/rop4/domain/scenario.js';
import { decodeRoP4MapFile } from '../src/packs/rop4/domain/scene.js';
import {
  decodeRoP4Catalog,
  buildRoP4Content,
  wrapRoP4Bundle,
  ROP4_MERGE_PHYSICAL_ROWS,
  ROP4_EXPECTED_HEADER,
  ROP4_CSV_ASSET_BASE,
} from '../src/packs/rop4/domain/data/catalogs.js';
import {
  decodeRoP4TextBank,
  buildRoP4TextBanks,
  wrapRoP4TextBanksBundle,
  cBandAssetName,
  ROP4_C_BAND_LO,
  ROP4_C_BAND_HI,
} from '../src/packs/rop4/domain/data/text-banks.js';
import {
  decodeRoP4AudioRecord,
  buildRoP4AudioManifest,
  ROP4_AUDIO_FIRST_ASSET,
  ROP4_AUDIO_LAST_ASSET,
  ROP4_AUDIO_COUNT,
} from '../src/packs/rop4/adapters/audio-loader.js';
import {
  decodeMXFontPair,
  MXFONT_RECORD_FIRST,
  MXFONT_RECORD_SECOND,
} from '../src/packs/rop4/presentation/render/mx-font.js';
import {
  decodeContainer,
  decodeChild,
  TRANSPARENT_KEY_565,
} from '../src/packs/rop4/presentation/render/image-codec.js';
import {
  parseRoP4SpriteDef,
  spriteDefPresentableFrame,
  spriteDefActionActiveSeqs,
} from '../src/packs/rop4/presentation/render/sprite-def.js';
import {
  parseRoP4MapTable9,
  parseRoP4MapTable10,
  ROP4_MAP_TABLE9,
  ROP4_MAP_TABLE10,
} from '../src/packs/rop4/domain/minimap.js';
import { decodeTextBank } from '../src/packs/rop4/presentation/render/font.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ANALYSIS_MANIFEST = join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const R4REC = join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const SCENARIO_FIXTURE = join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');
const DEST = join(ROOT, 'public', 'assets4');

const SCENE_COUNT = 172;
const SYSTEM_COUNT = 139;
const MAP_COUNT = 172;
const GROUPS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const hexOf = (u8) => Buffer.from(u8).toString('hex');
const b64Of = (u8) => Buffer.from(u8).toString('base64');

/** Sprite-definition resource family (RoP4 spritedef-build job): the
 *  `df1527`..`df1562` records the opcode-effect loaders (LoadEvtSpr @0x81100
 *  def 1527+t0, LoadFocusLine @0x810b4 def 1529, SetEffScroll @0xa7ec4 def
 *  1531) hand to `SP_LoadSpriteRes @0xcb094`. Staged as raw BYTE assets
 *  (base64 of the sha-verified record + an exact-EOF parse proof), NOT as
 *  images: they are sprite-def DATA (relImages / action / frame-extent
 *  tables), and the committed decoder `src/packs/rop4/presentation/render/sprite-def.js` reads
 *  them to feed the effect-sprite renderer's placement arm. */
const ROP4_SPRITEDEF_LO = 1527;
const ROP4_SPRITEDEF_HI = 1562;
const ROP4_SPRITEDEF_COUNT = ROP4_SPRITEDEF_HI - ROP4_SPRITEDEF_LO + 1;
/** QTE fx definition (RoP4 qte-presentation build): def 2180, loaded with
 *  image base 2174 by QTE::init @0xc56d0-@0xc56ec (`mov r2,#0x880` +4
 *  @0xc56dc, `mov r3,#0x870` +0xe @0xc56e4, `bl SP_LoadSpriteRes @0xcb094`
 *  @0xc56ec). Staged by the SAME stageDefs walk (readRecord size+sha, then
 *  parseRoP4SpriteDef exact-EOF) but listed under the manifest's SEPARATE
 *  `extra` section: the 36-record range census (count/totalRawBytes/exactEof
 *  36/36) is pinned by tests/rop4-spritedef-build.test.js and must not move
 *  (that file is not this job's to edit). The QTE painter reads
 *  defs/df2180_0.json through the committed loader; the win/lose cards are
 *  this def's actions 0x55/0x56 (see qte-build.md §1.2 — NOT df2172_0). */
const ROP4_SPRITEDEF_EXTRA_IDS = Object.freeze([2180]);
/** In-game stopwatch HUD sprite definition (RoP4 timer-hud build): `GameData::
 *  TimerOn @0x92964` arms sprite 2133 via `SP_LoadSpriteRes @0xcb094`
 *  (`mov r2,#0x850 @0x929fc` + `add r2,#5 @0x92a10` = 0x855 = 2133; image base
 *  `mov r3,#0x840 @0x92a04` + `add r3,#7 @0x92a14` = 0x847 = 2119) and
 *  `GameData::DrawTimer @0x92214` blits it at the live halves anchor. The
 *  native id IS the `df<id>_<sub>` name (the loader @0x73eec formats "/d"+"f"
 *  + id + "_" + sub — proven by the digit strip: id 2120 -> `df2120_0`, the
 *  108x14 4bpp 12-column strip, NOT VFS index 2120 = `df927_0`), so def 2133
 *  is `df2133_0` (198 B, 3 actions, action 0 presentable child 0, exact-EOF).
 *  Staged by the SAME per-record proof as the range loop (readRecord size+sha,
 *  parseRoP4SpriteDef exact-EOF). NOTE the audit's "df939_0" is a VFS-index
 *  slip: df939_0 (33 B, VFS index 2133) does NOT parse (frame past EOF). */
const ROP4_SPRITEDEF_TIMER_IDS = Object.freeze([2133]);
/** Cursor sprite definitions (Cursor::LoadRes @0x60508): hand 1879, foot 1880, effect 1881.
 *  Loaded via SP_LoadSprite @0xcaad0 -> UM_LoadRes @0xd2a80; all exact-EOF. */
const ROP4_SPRITEDEF_CURSOR_IDS = Object.freeze([1879, 1880, 1881]);
const SPRITEDEF_ASSET_FORMAT = 'roomofprey4-spritedef-asset-v1';
const SPRITEDEF_MANIFEST_FORMAT = 'roomofprey4-spritedef-manifest-v1';

function recordFile(rec) {
  return join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
}

/** Raw record bytes; absence or size/sha drift is a FAILURE, never a skip. */
function readRecord(byName, name) {
  const rec = byName.get(name);
  if (!rec) throw new Error(`rop4-stage: ${name} is not in the RoP4 manifest`);
  const file = recordFile(rec);
  if (!existsSync(file)) throw new Error(`rop4-stage: raw dump for ${name} missing at ${file}`);
  const bytes = new Uint8Array(readFileSync(file));
  if (bytes.length !== rec.size) {
    throw new Error(`rop4-stage: ${name} dump ${bytes.length} != manifest size ${rec.size}`);
  }
  const sha = sha256(bytes);
  if (sha !== rec.sha256) {
    throw new Error(`rop4-stage: ${name} sha256 ${sha} != manifest ${rec.sha256}`);
  }
  return { rec, bytes };
}

function stageManifest(analysis) {
  const staged = JSON.parse(JSON.stringify(analysis));
  for (const audio of staged.audio || []) {
    if (typeof audio.src === 'string' && audio.src.startsWith('/assets/')) {
      audio.src = `/assets4/${audio.src.slice('/assets/'.length)}`;
    }
  }
  // The extractor's `decoder` blurb is the RoP1-era rule ("every RGB565 zero pixel is
  // transparent"); pack 4's native draw compares the palette WORD with the 0xF81F key
  // (SDKGraphics::drawRegion @0x682a4 `cmp r7,r8` @0x69150 / `cmp r2,r8` @0x697c8) and black is
  // opaque (tests/rop4-parity-resources.test.js). Nothing reads this text; it is kept honest.
  if (staged.decoder) {
    staged.decoder['rgb565-indexed'] = 'GBM (gbm2native @0x719a8): RGB565 palette; high-nibble-first 4-bit or 8-bit indices; rows padded to ceil(w*bpp/8); a pixel is transparent iff its palette word equals the 0xF81F key (every such entry; black 0x0000 is opaque)';
  }
  // The analysis census carries no extracted images (images: []) — the
  // staged manifest repeats that honestly (no PNG pipeline is committed).
  writeFileSync(join(DEST, 'manifest.json'), `${JSON.stringify(staged)}\n`, 'utf8');
  console.log(`rop4-stage: manifest.json staged (${analysis.records.length} records,`
    + ` ${(staged.audio || []).length} audio media refs -> /assets4/)`);
}

function stageScenario() {
  const fixture = JSON.parse(readFileSync(SCENARIO_FIXTURE, 'utf8'));
  const scenario = loadRoP4Scenario(fixture);
  if (scenario.sceneCount !== SCENE_COUNT || scenario.systemBankCount !== SYSTEM_COUNT) {
    throw new Error(`rop4-stage: scenario join ${scenario.sceneCount}/${SCENE_COUNT} scenes,`
      + ` ${scenario.systemBankCount}/${SYSTEM_COUNT} banks`);
  }
  let funcChunks = 0;
  let condChunks = 0;
  const walkReports = [];
  for (const [, scene] of scenario.byScene) {
    walkReports.push(['scene', scene.id, walkBankFunctions(scene), walkBankConditions(scene)]);
  }
  for (const [, bank] of scenario.bySystem) {
    walkReports.push(['system', bank.id, walkBankFunctions(bank), walkBankConditions(bank)]);
  }
  for (const [kind, id, funcs, conds] of walkReports) {
    if (funcs.failures.length > 0 || conds.failures.length > 0) {
      throw new Error(`rop4-stage: ${kind} ${id} walk failures`
        + ` (func ${JSON.stringify(funcs.failures.slice(0, 3))},`
        + ` cond ${JSON.stringify(conds.failures.slice(0, 3))})`);
    }
    if (funcs.exact !== funcs.total || conds.exact !== conds.total) {
      throw new Error(`rop4-stage: ${kind} ${id} walk not exact`
        + ` (func ${funcs.exact}/${funcs.total}, cond ${conds.exact}/${conds.total})`);
    }
    funcChunks += funcs.total;
    condChunks += conds.total;
  }
  if (funcChunks !== 5320) throw new Error(`rop4-stage: func walk ${funcChunks}/5320`);
  if (condChunks !== 3894) throw new Error(`rop4-stage: cond walk ${condChunks}/3894`);
  writeFileSync(join(DEST, 'scenario.json'), `${JSON.stringify(fixture)}\n`, 'utf8');
  console.log(`rop4-stage: scenario.json staged (${scenario.sceneCount} scenes +`
    + ` ${scenario.systemBankCount} banks, func ${funcChunks}/5320, cond ${condChunks}/3894)`);
}

function stageMaps(byName) {
  const maps = [];
  for (let assetId = 0; assetId < MAP_COUNT; assetId += 1) {
    const name = `df${assetId}_0`;
    const { rec, bytes } = readRecord(byName, name);
    const map = decodeRoP4MapFile(bytes, { name });
    if (map.exactEof !== true || map.byteLength !== bytes.length) {
      throw new Error(`rop4-stage: map asset ${assetId} not exact-EOF`);
    }
    maps.push({
      assetId,
      name,
      recordIndex: rec.index,
      hash: rec.hash,
      size: rec.size,
      sha256: rec.sha256,
      map: JSON.parse(JSON.stringify(map)),
    });
  }
  const json = {
    format: 'roomofprey4-maps-v1',
    sourceApkSha256: '7f4f70224e61d4ade79cb2a0e86602cce3b77d3993484e8a89f97d01c53c6d78',
    framing: 'A-band map files 0..171 via Objects::LoadObject @0xbcf78 (see src/game/rop4/scene4.js); every file exact-EOF',
    mapCount: maps.length,
    maps,
  };
  writeFileSync(join(DEST, 'maps.json'), `${JSON.stringify(json)}\n`, 'utf8');
  console.log(`rop4-stage: maps.json staged (${maps.length}/${MAP_COUNT} A-band files exact-EOF)`);
}

function stageContent(byName) {
  const decoded = GROUPS.map((g) => {
    const name = `df${ROP4_CSV_ASSET_BASE + g}_0`;
    const { bytes } = readRecord(byName, name);
    return decodeRoP4Catalog(bytes, g, {
      rowCount: g === 1 ? ROP4_MERGE_PHYSICAL_ROWS : ROP4_EXPECTED_HEADER[g],
    });
  });
  for (const d of decoded) {
    if (d.exactEof !== true) throw new Error(`rop4-stage: catalog ${d.group} not exact-EOF`);
  }
  const built = buildRoP4Content(decoded);
  const recordSha256 = {};
  for (const g of GROUPS) recordSha256[`csv${g} df${ROP4_CSV_ASSET_BASE + g}_0`] = byName.get(`df${ROP4_CSV_ASSET_BASE + g}_0`).sha256;
  const bundle = wrapRoP4Bundle(built, {
    source: {
      apk: 'roomofprey4_64bit_v6.apk',
      guest: 'libroomofprey4.arm32',
      vfs: 'assets/data.vfs.mp3',
      assetIdScheme: 'CSVData::LoadCsvData(i) @0x4f8bc loads integer asset i+0x62E (1582..1594)',
      recordSha256,
    },
    verification: {
      method: 'scripts/rop4-stage.mjs: decodeRoP4Catalog over raw VFS payloads (sha256 = manifest), exact-EOF per group',
      groups: `${decoded.length}/13`,
      counts: built.counts,
    },
  });
  writeFileSync(join(DEST, 'content.json'), `${JSON.stringify(bundle)}\n`, 'utf8');
  console.log(`rop4-stage: content.json staged (${decoded.length}/13 catalogs exact-EOF)`);
}

function stageTextbanks(byName) {
  const decoded = [];
  for (let assetId = ROP4_C_BAND_LO; assetId <= ROP4_C_BAND_HI; assetId += 1) {
    const { bytes } = readRecord(byName, cBandAssetName(assetId));
    decoded.push(decodeRoP4TextBank(bytes, assetId));
  }
  const built = buildRoP4TextBanks(decoded);
  const recordSha256 = {};
  for (let assetId = ROP4_C_BAND_LO; assetId <= ROP4_C_BAND_HI; assetId += 1) {
    recordSha256[cBandAssetName(assetId)] = byName.get(cBandAssetName(assetId)).sha256;
  }
  const bundle = wrapRoP4TextBanksBundle(built, {
    source: {
      apk: 'roomofprey4_64bit_v6.apk',
      guest: 'libroomofprey4.arm32',
      vfs: 'assets/data.vfs.mp3',
      assetIdScheme: 'Scene::LoadScene(s16) @0xab4bc loads s + 0xAC; C band 344..482; names df<id>_0',
      recordSha256,
    },
    verification: {
      method: 'scripts/rop4-stage.mjs: decodeRoP4TextBank over raw VFS payloads (sha256 = manifest), exact-EOF per bank',
      counts: built.counts,
    },
  });
  writeFileSync(join(DEST, 'textbanks.json'), `${JSON.stringify(bundle)}\n`, 'utf8');
  console.log(`rop4-stage: textbanks.json staged (${built.counts.banks}/${SYSTEM_COUNT} banks,`
    + ` cond ${built.counts.conditions}/1027, func ${built.counts.functions}/1400, text ${built.counts.strings}/4420)`);
}

function stageAudio(byName) {
  const decoded = [];
  for (let assetId = ROP4_AUDIO_FIRST_ASSET; assetId <= ROP4_AUDIO_LAST_ASSET; assetId += 1) {
    const name = `df${assetId}_0`;
    const { rec, bytes } = readRecord(byName, name);
    decoded.push(decodeRoP4AudioRecord(bytes, assetId, { sha256: rec.sha256 }));
  }
  if (decoded.length !== ROP4_AUDIO_COUNT) throw new Error(`rop4-stage: audio ${decoded.length}/${ROP4_AUDIO_COUNT}`);
  const vfsByAsset = {};
  for (const d of decoded) {
    const rec = byName.get(d.record);
    vfsByAsset[d.assetId] = { index: rec.index, hash: rec.hash, size: rec.size, sha256: rec.sha256 };
  }
  const bundle = buildRoP4AudioManifest(decoded, {
    source: {
      apk: 'roomofprey4_64bit_v6.apk',
      guest: 'libroomofprey4.arm32',
      vfs: 'assets/data.vfs.mp3',
      assetIdScheme: 'SoundMgr::PlaySound @0xc9574: BGM id+0x63c / SFX u8+0x652; names df<id>_<sub>',
    },
    verification: {
      method: 'scripts/rop4-stage.mjs: decodeRoP4AudioRecord over raw VFS payloads (Ogg page CRC + exact EOF + vorbis ident)',
      records: `${decoded.length}/${ROP4_AUDIO_COUNT} Ogg-valid, ${decoded.length}/${ROP4_AUDIO_COUNT} vorbis ident`,
    },
    vfsByAsset,
  });
  writeFileSync(join(DEST, 'audio.json'), `${JSON.stringify(bundle)}\n`, 'utf8');
  const audioDir = join(DEST, 'audio');
  mkdirSync(audioDir, { recursive: true });
  for (const d of decoded) {
    const rec = byName.get(d.record);
    const src = recordFile(rec);
    const dest = join(audioDir, `${rec.hash}.ogg`);
    const bytes = readFileSync(src);
    if (sha256(bytes) !== rec.sha256) throw new Error(`rop4-stage: audio ${d.record} sha drift on copy`);
    writeFileSync(dest, bytes);
  }
  console.log(`rop4-stage: audio.json + audio/ staged (${decoded.length}/${ROP4_AUDIO_COUNT} tracks, sha-proven copies)`);
}

function stageFont(byName) {
  const first = readRecord(byName, 'df533_0');
  const second = readRecord(byName, 'df534_0');
  if (first.rec.index !== MXFONT_RECORD_FIRST || second.rec.index !== MXFONT_RECORD_SECOND) {
    throw new Error('rop4-stage: MXFont record indices drifted');
  }
  const pair = decodeMXFontPair(first.bytes, second.bytes, { name: 'rop4-stage mxfont' });
  if (pair.exactEof !== true) throw new Error('rop4-stage: MXFont pair not exact-EOF');
  const auditFace = (face, rec) => ({
    which: face.which,
    assetId: face.assetId,
    record: rec.name,
    recordIndex: rec.index,
    size: rec.size,
    sha256: rec.sha256,
    slotBase: face.slotBase,
    slotCount: face.slotCount,
    sheet: {
      kind: face.sheet.kind,
      bpp: face.sheet.bpp,
      flag: face.sheet.flag,
      w: face.sheet.w,
      h: face.sheet.h,
      paletteCount: face.sheet.paletteCount,
      stride: face.sheet.stride,
      headerBytes: face.sheet.headerBytes,
      pixelBytes: face.sheet.pixelBytes.length,
    },
    metrics: { ...face.metrics },
    byteLength: face.byteLength,
    exactEof: face.exactEof,
  });
  const font = {
    format: 'roomofprey4-font-audit-v1',
    sourceApkSha256: '7f4f70224e61d4ade79cb2a0e86602cce3b77d3993484e8a89f97d01c53c6d78',
    loader: 'EFont::LoadFont @0x7dbc4 builds MXFont from assets 1683/1684 via SDKUtils::loadMXFont @0x77698 (see src/render/rop4/mxfont.js)',
    note: 'audit only (record provenance + decoder-measured geometry); glyph payloads live in font-glyphs.json',
    faces: [auditFace(pair.secondary, first.rec), auditFace(pair.primary, second.rec)],
  };
  writeFileSync(join(DEST, 'font.json'), `${JSON.stringify(font)}\n`, 'utf8');
  const glyphs = {
    format: 'roomofprey4-font-glyphs-v1',
    sourceApkSha256: font.sourceApkSha256,
    inputsSha256: sha256(Buffer.concat([Buffer.from(first.bytes), Buffer.from(second.bytes)])),
    framing: 'raw 10,518 B MXFont face payloads (8 header + 510 palette + 10,000 pixels), exact size + sha256 proven against the manifest',
    faces: [
      { which: 'secondary', assetId: pair.secondary.assetId, payloadHex: hexOf(first.bytes) },
      { which: 'primary', assetId: pair.primary.assetId, payloadHex: hexOf(second.bytes) },
    ],
  };
  writeFileSync(join(DEST, 'font-glyphs.json'), `${JSON.stringify(glyphs)}\n`, 'utf8');
  console.log('rop4-stage: font.json + font-glyphs.json staged (MXFont 1683/1684, 2/2 faces exact-EOF)');
}

/** Per-scene image split (RoP4 images job).
 *
 * Grouping follows the actual draw references, never id ranges:
 * - scene record header bg -> pixel asset `df<0x1E4+s8>_0`
 *   (`Map::LoadMapImage @0xaac30`; bases mirror `src/packs/rop4/presentation/render/scene.js`
 *   so the renderer and the stage cannot drift).
 * - room file keyedA/B/C image tables -> colAni img `614+id`, ncolAni img
 *   `1262+id`, par img `1460+id` (the `Objects::LoadObject @0xbcf78`
 *   families; `decodeRoP4MapFile` output).
 * The def/spr/raw names on the same draw calls (colAni def `938+id`,
 * ncolAni def `1361+id`, par spr `1470+id` / raw `1481+id`) are sprite-def
 * DATA records (no committed RoP4 sprite decoder): listed per scene as
 * `nonPixel`, never served as images.
 *
 * Serving format: indexed JSON per image record (RGB565 palette +
 * base64 pixel indices + transparentIndex). NOT PNG (no committed PNG
 * encoder; hand-rolled bytes would be unaudited) and NOT RGBA (66.4 MB
 * vs 16.1 MB indexed for the same 17.4 M pixels). Transparency stays a
 * palette INDEX — the first 0xF81F entry per `gbm2native @0x71ab8`
 * (`SDKImage+0x2c` caller key, default 0xF81F = native no-op rewrite) —
 * so black 0x0000 stays opaque; the browser expands with the same
 * `rgb565ToRgb` math the codec tests pin.
 *
      *  Coverage: every one of the 2,881 decoded children lands in exactly one
      *  served asset file (1388 children in 537 records: 823 scene- or
      *  bank-referenced + 396 in the 48-record UI group + 169 in the 38-record
      *  effect-CG group) or is explicitly
      *  listed as unreferenced (1493 children in 373 records: bg variants and
      *  sprite ids no room, bank, UI or effect consumer references).
      *  1388 + 1493 = 2881.
  *
  *  Bank groups (C-band op80 targets + op80-unreached save-resumable
  *  banks): operand v > 171 loads asset 172+v (`add r0,r8,#0xac @0xab508`
  *  in `Scene::LoadScene @0xab4bc`;
  *  `.analysis/rop4/spec-scene/addressing.md`). The 123 over-171 distinct
  *  targets (`tests/fixtures/rop4-addressing/op80-targets.json`) each get
  *  a `bank_<asset>.json` serving the bank's own LoadScene chain (bg
  *  asset `0x1E4+s8` + the bank's map file + its image-table refs).
  *  First case: v287 -> bank 459 (bg 43 -> asset 527, map 167).
  *  The 15 op80-unreached banks (zero inbound op80 sites in the 554-site
  *  census, but any mapId 0..310 is Continue-restorable so a saved game
  *  can resume into them) get the same `bank_<asset>.json` treatment:
  *  368/369 (maps 151/152, outbound to scene 134), 376 (map 159, outbound
  *  to scene 88), 378 (map 0), 382 (map 164), 437 (map 168), 471-474 +
  *  476-480 (map 0 frame, outbound to banks 360/358). Asset 436 stays
  *  unstaged: 10-byte header-only padding (widths [0,0,0], 0/0/0
  *  funcs/conds/strings, no edges) — not a room.
 */
const IMAGE_FORMAT_ASSET = 'roomofprey4-image-asset-v1';
const IMAGE_FORMAT_SCENE = 'roomofprey4-scene-images-v1';
const IMAGE_FORMAT_BANK = 'roomofprey4-bank-images-v1';
const IMAGE_FORMAT_CG = 'roomofprey4-cg-images-v1';
const IMAGE_FORMAT_UI = 'roomofprey4-ui-images-v1';
const IMAGE_FORMAT_MANIFEST = 'roomofprey4-images-manifest-v1';
const OP80_TARGETS_FIXTURE = join(ROOT, 'tests', 'fixtures', 'rop4-addressing', 'op80-targets.json');
// Save-resumable but op80-unreached C-band bank assets (zero inbound op80
// sites in the 554-site census; a Continue checkpoint names any mapId
// 0..310 so the engine can land in them with no pixels staged). Each gets
// the same bank_<asset>.json LoadScene chain as an op80 target. Asset 436
// is DELIBERATELY absent: 10-byte header-only padding (widths [0,0,0],
// 0 funcs / 0 conds / 0 strings, no edges) — not a room, so
// `bg-pixels-unstaged` still fires for it. See
// `.analysis/rop4/spec-content/bankgroups.md`.
const BANK_EXTRA_ASSETS = [
  368, 369, 376, 378, 382, 437,
  471, 472, 473, 474, 476, 477, 478, 479, 480,
];

function stageImages(byName) {
  const imgDir = join(DEST, 'images');
  mkdirSync(imgDir, { recursive: true });

  // (a) Whole-corpus census through the committed decoders, exact EOF.
  // Two-phase per record (container walk WITHOUT children first) so a
  // container whose walk succeeds but whose child fails GBM is a loud
  // MIXED failure, never a silent downgrade to unclassified.
  const analysis = JSON.parse(readFileSync(ANALYSIS_MANIFEST, 'utf8'));
  let containers = 0;
  let containerChildren = 0;
  let rawSingles = 0;
  let oggSkipped = 0;
  const nonImage = [];
  const imageByName = new Map();
  for (const rec of analysis.records) {
    if (rec.kind === 'ogg') {
      oggSkipped += 1;
      continue;
    }
    const label = rec.name || `rec${rec.index}`;
    const bytes = new Uint8Array(readFileSync(recordFile(rec)));
    if (bytes.length !== rec.size || sha256(bytes) !== rec.sha256) {
      throw new Error(`rop4-stage: images census sha drift on ${label}`);
    }
    let framed = null;
    try {
      framed = decodeContainer(bytes, { name: label, decodeChildren: false });
    } catch {
      framed = null;
    }
    if (framed) {
      const kids = framed.children.map((c) => decodeChild(c.bytes, { name: `${label} child[${c.index}]` }));
      containers += 1;
      containerChildren += framed.childCount;
      if (rec.name) imageByName.set(rec.name, { kind: 'container', childCount: framed.childCount, children: kids });
      continue;
    }
    let single = null;
    try {
      single = decodeChild(bytes, { name: `${label}:raw` });
    } catch {
      single = null;
    }
    if (single && single.kind.startsWith('gbm')) {
      rawSingles += 1;
      if (rec.name) imageByName.set(rec.name, { kind: 'raw-single', childCount: 1, children: [single] });
      continue;
    }
    nonImage.push(label);
  }
  const totalChildren = containerChildren + rawSingles;
  if (containers !== 742) throw new Error(`rop4-stage: images containers ${containers}/742`);
  if (containerChildren !== 2713) throw new Error(`rop4-stage: images container children ${containerChildren}/2713`);
  if (rawSingles !== 168) throw new Error(`rop4-stage: images raw singles ${rawSingles}/168`);
  if (totalChildren !== 2881) throw new Error(`rop4-stage: images children ${totalChildren}/2881`);
  if (oggSkipped !== 87) throw new Error(`rop4-stage: images ogg ${oggSkipped}/87`);
  if (nonImage.length !== 1209) throw new Error(`rop4-stage: images non-image ${nonImage.length}/1209`);
  if (containers + rawSingles + nonImage.length + oggSkipped !== 2206) {
    throw new Error('rop4-stage: images census does not account for all 2206 records');
  }

  // (b) Reference graph: scene headers + room keyed image tables.
  // Bases mirror src/render/rop4/scene.js (the draw-call contract).
  const SCENE_BG_BASE = 0x1e4;
  const COL_IMG = 614;
  const NCOL_IMG = 1262;
  const PAR_IMG = 1460;
  const COL_DEF = 938;
  const NCOL_DEF = 1361;
  const PAR_SPR = 1470;
  const PAR_RAW = 1481;
  const fixture = JSON.parse(readFileSync(SCENARIO_FIXTURE, 'utf8'));
  const scenario = loadRoP4Scenario(fixture);
  if (scenario.sceneCount !== SCENE_COUNT) throw new Error(`rop4-stage: images scenes ${scenario.sceneCount}/172`);
  const sceneGroups = [];
  const referenced = new Map();
  for (const [id, scene] of scenario.byScene) {
    const { bytes } = readRecord(byName, `df${scene.header.mapFile}_0`);
    const mf = decodeRoP4MapFile(bytes, { name: `df${scene.header.mapFile}_0` });
    if (mf.exactEof !== true) throw new Error(`rop4-stage: images map ${scene.header.mapFile} not exact-EOF`);
    const pixel = new Set([`df${SCENE_BG_BASE + scene.header.bg}_0`]);
    const nonPixel = new Set();
    for (const e of mf.keyedA) {
      pixel.add(`df${COL_IMG + e.f[0]}_0`);
      nonPixel.add(`df${COL_DEF + e.f[0]}_0`);
    }
    for (const e of mf.keyedB) {
      pixel.add(`df${NCOL_IMG + e[0]}_0`);
      nonPixel.add(`df${NCOL_DEF + e[0]}_0`);
    }
    for (const e of mf.keyedC) {
      pixel.add(`df${PAR_IMG + e[0]}_0`);
      nonPixel.add(`df${PAR_SPR + e[0]}_0`);
      nonPixel.add(`df${PAR_RAW + e[0]}_0`);
    }
    for (const a of pixel) {
      if (!imageByName.has(a)) throw new Error(`rop4-stage: images scene ${id} pixel ${a} is not a decoded image`);
      if (!referenced.has(a)) referenced.set(a, []);
      referenced.get(a).push(id);
    }
    sceneGroups.push({
      scene: id,
      mapFile: scene.header.mapFile,
      bg: scene.header.bg,
      bgAsset: `df${SCENE_BG_BASE + scene.header.bg}_0`,
      assets: [...pixel].sort(),
      nonPixel: [...nonPixel].sort(),
    });
  }
  sceneGroups.sort((a, b) => a.scene - b.scene);
  if (referenced.size !== 386) throw new Error(`rop4-stage: images referenced records ${referenced.size}/386`);

  // (b2) Bank reference graph: every over-171 op80 target loads C-band
  // asset 172+v (addressing.md). Same LoadScene chain per bank: bg asset
  // 0x1E4+s8 + the bank's own map file + its image-table refs.
  const op80Targets = JSON.parse(readFileSync(OP80_TARGETS_FIXTURE, 'utf8'));
  const overDistinct = op80Targets.overDistinct ?? [];
  if (overDistinct.length !== 123) throw new Error(`rop4-stage: images op80 bank targets ${overDistinct.length}/123`);
  if (scenario.systemBankCount !== SYSTEM_COUNT) throw new Error(`rop4-stage: images banks ${scenario.systemBankCount}/139`);
  // Full bank target list: op80-reached (123) + op80-unreached but
  // save-resumable (15). The 139th bank (asset 436, header-only padding)
  // stays unstaged — fail-closed, never a blank room.
  const bankTargets = [
    ...overDistinct.map(({ target, asset }) => ({ target, asset, via: 'op80' })),
    ...BANK_EXTRA_ASSETS.map((asset) => ({ target: asset - 172, asset, via: 'save-only' })),
  ];
  if (BANK_EXTRA_ASSETS.length !== 15) throw new Error(`rop4-stage: images save-only bank extras ${BANK_EXTRA_ASSETS.length}/15`);
  if (BANK_EXTRA_ASSETS.includes(436)) throw new Error('rop4-stage: images asset 436 padding must stay unstaged');
  const bankGroups = [];
  const bankReferenced = new Map();
  for (const { target, asset, via } of bankTargets) {
    if (asset !== 172 + target) throw new Error(`rop4-stage: images bank target ${target} -> asset ${asset} != 172+v`);
    const bank = scenario.bySystem.get(asset);
    if (!bank) throw new Error(`rop4-stage: images bank asset ${asset} has no system bank`);
    const { bytes } = readRecord(byName, `df${bank.header.mapFile}_0`);
    const mf = decodeRoP4MapFile(bytes, { name: `df${bank.header.mapFile}_0` });
    if (mf.exactEof !== true) throw new Error(`rop4-stage: images bank ${asset} map ${bank.header.mapFile} not exact-EOF`);
    const pixel = new Set([`df${SCENE_BG_BASE + bank.header.bg}_0`]);
    const nonPixel = new Set();
    for (const e of mf.keyedA) {
      pixel.add(`df${COL_IMG + e.f[0]}_0`);
      nonPixel.add(`df${COL_DEF + e.f[0]}_0`);
    }
    for (const e of mf.keyedB) {
      pixel.add(`df${NCOL_IMG + e[0]}_0`);
      nonPixel.add(`df${NCOL_DEF + e[0]}_0`);
    }
    for (const e of mf.keyedC) {
      pixel.add(`df${PAR_IMG + e[0]}_0`);
      nonPixel.add(`df${PAR_SPR + e[0]}_0`);
      nonPixel.add(`df${PAR_RAW + e[0]}_0`);
    }
    for (const a of pixel) {
      if (!imageByName.has(a)) throw new Error(`rop4-stage: images bank ${asset} pixel ${a} is not a decoded image`);
      if (!bankReferenced.has(a)) bankReferenced.set(a, []);
      bankReferenced.get(a).push(asset);
    }
    bankGroups.push({
      asset,
      op80: target,
      via,
      mapFile: bank.header.mapFile,
      bg: bank.header.bg,
      bgAsset: `df${SCENE_BG_BASE + bank.header.bg}_0`,
      assets: [...pixel].sort(),
      nonPixel: [...nonPixel].sort(),
    });
  }
  bankGroups.sort((a, b) => a.asset - b.asset);
  if (bankGroups.length !== 138) throw new Error(`rop4-stage: images bank groups ${bankGroups.length}/138`);

  // (b3) UI reference graph: ONE shared group (ui.json), same pixel-asset
  // mechanism as scene/bank groups. Membership follows pinned consumers,
  // never id ranges — one entry per record with its evidence cite:
  // - minigame panels df2165..df2170: gbm container per gameIdx slot table
  //   (`.analysis/rop4/spec-minigames/README.md`: 0/1->2166, 2/3->2170,
  //   4->2168, 5/6->2165, 7/8/9->2167, 10->2169).
  // - sprite-image containers: df2173 (micro strip + SPR 2179 reticle),
  //   df2174 (QTE fx, 33 children + SPR 2180; `qte-battle.md`), df2171
  //   (door anim 2176 per README slot-04 evidence), df2175 (synchro fx per
  //   README shared-fx line), df2160 (lock strips 2177/2178 per the sprite
  //   binding table; df2172 ALSO staged: README claims lock strips in
  //   2172 while the binding table pairs them to 2160 — both staged, the
  //   conflict is a carried UNKNOWN, not a guess).
  // - event sprites: df1499 (gameover image for def 1535 per
  //   `src/packs/rop4/presentation/render/ending-screen.js` `LoadGameOver @0x80f6c`), df1500
  //   (showtitle/route image for def 1536 per the sprite binding table
  //   `LoadShowTitle`/`LoadRouteSelect` row).
  // - ui shells: df2119/df2121/df2125/df2126/df2197 (timeron/collectpopup/
  //   quicksave/bigpopup/titleframe images for defs 2133/2134/2136/2137/
  //   2198 per the binding table UI rows; BigPopup cards 0x55/0x56/0x57
  //   select inside the df2126 shell per `minigame-host.js` saveRecord).
  // Every entry must decode as a GBM image here AND be absent from the
  // scene/bank served sets (exactly-one-group invariant). Sprite defs
  // (1535/1536/2133/2134/2136/2137/2176-2183/2198) are sprite-def DATA
  // (no committed RoP4 sprite decoder): asserted non-image, listed as
  // nonPixel, never served as pixels.
  const UI_PIXELS = [
    [2165, 'minigame panels (synchro 5/6)'],
    [2166, 'minigame panels (block 0/1)'],
    [2167, 'minigame panels (keypad 7/8/9)'],
    [2168, 'minigame panels (doorblock 4)'],
    [2169, 'minigame panels (lock 10)'],
    [2170, 'minigame panels (microscope 2/3 strip)'],
    [2171, 'door anim 2176 container (MiniGame_DoorBlockInitialize @0xae99c: mov r3,#0x870 @0xae984 + 0xb @0xae994 = 0x87b = 2171, anim 0x880 @0xae99c, SP_LoadSpriteRes @0xcb094 @0xae9a0 — settled, was weak-cite)'],
    [2172, 'lock strips container (MiniGame_LockInitialize @0xae2a8: mov r5,#0x870 @0xae2c4 + 0xc @0xae2cc = 0x87c = 2172 — runtime settles here)'],
    [2173, 'micro SPR 2179 reticle container'],
    [2174, 'QTE SPR 2180 fx container (33 children; QTE::init @0xc56d0: anim 0x880+4 @0xc56dc = 2180, base 0x870+0xe @0xc56e4 = 2174, SP_LoadSpriteRes @0xc56ec — settled)'],
    [2175, 'synchro shared-fx container (README shared-fx line; 178x46 single — no load-site immediate verified, surface cite open)'],
    [2160, 'lock strips 2177/2178 image (sprite pairing table: n=1 merger path ignores table, id = imgBase 2160; runtime Lock passes 2172 instead — both staged, pairing explained, runtime settles on 2172)'],
    [1499, 'gameover image for def 1535 (endingscreen.js LoadGameOver @0x80f6c)'],
    [1500, 'showtitle/route image for def 1536 (binding table)'],
    [2119, 'timeron image for def 2133 (binding table UI row)'],
    [2121, 'collectpopup image for def 2134 (binding table UI row)'],
    [2125, 'quicksave image for def 2136 (binding table UI row)'],
    [2126, 'bigpopup image for def 2137 (cards 0x55/0x56/0x57 shell)'],
    [2197, 'titleframe image for def 2198 (binding table UI row)'],
    // UI-auto control containers (uiauto.md): wire id w -> sprite def
    // 1945+w (add #0x790/#9 @0x4a08c/0x4a090 et al.) -> image container
    // 1886+table[slot] (mov #0x750/add #0xe @0x4a03c/0x4a044 et al.,
    // SP_LoadAutoSprite_GbmDataIdx @0xcb14c, LoadGbmMerger @0x9ea64
    // @0xcb260). All 17 decode as GBM images here AND are absent from
    // the scene/bank served sets (exactly-one-group invariant, checked
    // below like the rest).
    [1886, 'UI-auto wire-2 (close) container (def 1947 table[0]=0 -> 1886)'],
    [1889, 'UI-auto wire-87 slot-1 container (def 2032 table[1]=3 -> 1889)'],
    [1890, 'UI-auto wire-1/114 container (defs 1946/2059 table=4 -> 1890)'],
    [1892, 'UI-auto wire-3 container (def 1948 table[0]=6 -> 1892)'],
    [1893, 'UI-auto wire-8 container (def 1953 table[0]=7 -> 1893)'],
    [1895, 'UI-auto wire-9..15 container (defs 1954..1960 table=9 -> 1895)'],
    [1896, 'UI-auto wire-19/20/151/152 + wire-24 slot-1 container (table=10 -> 1896)'],
    [1897, 'UI-auto wire-21/23 container (defs 1966/1968 table=11 -> 1897)'],
    [1899, 'UI-auto wire-4..7/153/154 container (table=13 -> 1899)'],
    [1901, 'UI-auto wire-24 slot-0 + wire-104/105/106 container (table=15 -> 1901)'],
    [1902, 'UI-auto wire-49 (boxmore) container (def 1994 table[0]=16 -> 1902)'],
    [1910, 'UI-auto wire-50 container (def 1995 table[0]=24 -> 1910)'],
    [1918, 'UI-auto wire-51 (keys) container (def 1996 table[0]=32 -> 1918)'],
    [1921, 'UI-auto wire-87 slot-0 container (def 2032 table[0]=35 -> 1921)'],
    [1928, 'UI-auto wire-108/110/112 container (table=42 -> 1928)'],
    [1941, 'UI-auto wire-148/149 container (defs 2093/2094 table=55 -> 1941)'],
    [1944, 'UI-auto wire-169 (title) container (def 2114 table[0]=58 -> 1944)'],
    // Loose-id images with direct merger loads (no sprite def involved):
    [2184, 'GameStart image (GameStart::Init @0x9ab14: mov r1,#0x880 + 8 @0x9ab1c = 0x888 = 2184, LoadGbmMerger @0x9ea64 @0x9ab24; no sprite-def record — expected, it is an image id, not a SPR id)'],
    [2185, 'gauge image (Mission::CM_LoadGageImg @0x52d28 / Keyword::KW_LoadGageImg @0xa6990 / ColEnd::CE_LoadGageImg @0xd41f8: mov #0x880 + 9 = 0x889 = 2185, LoadGbm @0x9ead8; 1x12 strip; no sprite-def record — expected)'],
    [2132, 'GameStart second image (GameStart::Init @0x9ab30: mov r1,#0x850 + 4 @0x9ab38 = 0x854 = 2132, LoadGbmMerger @0x9ab3c; 6x9 single)'],
    // Minimap pictures + room marker (MiniMap::Init @0xb47b8 via
    // MiniMap::LoadMiniMapImg @0xb41d8: add r0,r1,#0x880 @0xb41d8 +
    // add r0,#0xc @0xb41dc = image id r1 + 0x88c, then GrpMgr::LoadGbm
    // @0x9ead8 @0xb41e0). Direct image loads, no sprite def involved
    // (no def record is expected, not a gap — same standing as the
    // gamestart/gauge rows above).
    [2188, 'minimap map 1 (MiniMap::Init sub r1,#1 @0xb48e8 + LoadMiniMapImg @0xb48f0: id = 0x88c+mapId-1, [this+0x7c]; 178x116 raw-single)'],
    [2189, 'minimap map 2 (MiniMap::Init 0x88c+mapId-1 @0xb48f0; 178x116 raw-single)'],
    [2190, 'minimap map 3 (MiniMap::Init 0x88c+mapId-1 @0xb48f0; 178x116 raw-single)'],
    [2191, 'minimap map 4 (MiniMap::Init 0x88c+mapId-1 @0xb48f0; 178x116 raw-single)'],
    [2192, 'minimap map 5 (MiniMap::Init 0x88c+mapId-1 @0xb48f0; 178x116 raw-single)'],
    [2193, 'minimap map 6 (MiniMap::Init 0x88c+mapId-1 @0xb48f0; 178x116 raw-single)'],
    [2194, 'minimap map 7 (MiniMap::Init 0x88c+mapId-1 @0xb48f0; 178x116 raw-single)'],
    [2195, 'minimap room marker (MiniMap::Init mov r1,#7 @0xb48fc + LoadMiniMapImg @0xb4900 -> 2188+7 = 2195, [this+0x80]; 24x18 raw-single; drawn frame 4 @0xb45f0 at (W/2-59+mx,H/2-63+my), skipped when mx == -1 @0xb45c8)'],
    // Help (2,25) illustration (system-menu-build job): the ONE container the
    // guide browser blits on every page.
    [2131, 'help illustration (Help ctor @0x9f8f8: `mov r1,#0x850 @0x9f81c` + `add r1,r1,#3 @0x9f824` = 0x853 = 2131 -> LoadGbmMerger @0x9ea64 @0x9f828; ONE 226x80 child, drawn via SP_Draw @0x9e63c @0x9f5d4 at the (W>>1)-93,(H>>1)-27 centring anchor — save-help-frames.md §5.3)'],
    // [p4-H6] cursor-reticle art STAGED: `Cursor::LoadRes @0x60508` binds
    // hand def 1879 / img 1876, foot def 1880 / img 1877, effect def 1881 / img 1878
    // (r4=#0x750, +4/+5/+6 imgs, +7/+8/+9 defs). H2 previously refused them because
    // def and img registers were inverted. With correct pairing, all six decode
    // exact-EOF (images as GBM containers, defs as sprite definitions).
    [1876, 'cursor hand reticle container (Cursor::LoadRes @0x60508: r4=0x750 + 4 -> 1876 via SP_LoadSpriteImg @0xcaa10 -> LoadGbmMerger @0x9ea64; 10 children)'],
    [1877, 'cursor foot reticle container (Cursor::LoadRes @0x60508: r4=0x750 + 5 -> 1877 via SP_LoadSpriteImg @0xcaa10 -> LoadGbmMerger @0x9ea64; 6 children)'],
    [1878, 'cursor effect reticle container (Cursor::LoadRes @0x60508: r4=0x750 + 6 -> 1878 via SP_LoadSpriteImg @0xcaa10 -> LoadGbmMerger @0x9ea64; 3 children)'],
  ];
  const UI_DEFS = [1535, 1536, 1879, 1880, 1881, 2133, 2134, 2136, 2137, 2176, 2177, 2178, 2179, 2180, 2181, 2182, 2183, 2198,
    // UI-auto sprite defs behind the control wire ids (def = 1945 + wire;
    // sprite-def DATA per the parsed corpus, no committed JS sprite
    // decoder): asserted non-image, listed as nonPixel, never served.
    1946, 1947, 1948, 1949, 1950, 1951, 1952, 1953, 1954, 1955, 1956, 1957,
    1958, 1959, 1960, 1964, 1965, 1966, 1968, 1969, 1994, 1995, 1996, 2032,
    2049, 2050, 2051, 2053, 2055, 2057, 2059, 2093, 2094, 2096, 2097, 2098,
    2099, 2114];
  const UI_CARDS = ['card-0x55', 'card-0x56', 'card-0x57'];
  const servedNames = new Set([...referenced.keys(), ...bankReferenced.keys()]);
  if (servedNames.size !== 451) throw new Error(`rop4-stage: images served records ${servedNames.size}/451`);
  const uiNames = [];
  for (const [id, why] of UI_PIXELS) {
    const name = `df${id}_0`;
    if (!imageByName.has(name)) throw new Error(`rop4-stage: images UI pixel ${name} is not a decoded image (${why})`);
    if (servedNames.has(name)) throw new Error(`rop4-stage: images UI pixel ${name} already served by a scene/bank group (exactly-one-group violation)`);
    servedNames.add(name);
    uiNames.push(name);
  }
  uiNames.sort();
  if (uiNames.length !== 51) throw new Error(`rop4-stage: images UI pixel records ${uiNames.length}/51`);
  const uiDefs = UI_DEFS.map((id) => `df${id}_0`);
  for (const name of uiDefs) {
    if (imageByName.has(name)) throw new Error(`rop4-stage: images UI def ${name} decoded as an image (must be sprite-def DATA)`);
  }

  // (b4) Effect-CG reference graph: ONE shared group (cg.json), same
  // pixel-asset mechanism as scene/bank/UI groups. Membership follows pinned
  // opcode-effect loaders, never id ranges — one entry per record with its
  // evidence cite. These are room-play effects (VM effect records with no
  // pixel consumer), not room draw tables and not UI surfaces, so they get
  // their own group instead of joining either:
  // - event sprites df1491/df1492: LoadEvtSpr @0x81100 (def 1527+r1, img
  //   1491+r1; 3 SetEffectImage slots @0x87a68/@0x87aa4/@0x87ac0) via ops
  //   20/21 (SetEffectImage @0x87a0c slots 2/3 @0x87a38/@0x87a84, case
  //   @0x8b15c via @0x8b168); op20 149/188 reachable, op21 14/18.
  // - focus-line df1493: LoadFocusLine @0x810b4 (def 0x5F9=1529 via mov
  //   #0x5f0 @0x810d4 + add #9 @0x810e0, img 0x5D5=1493 via mov #0x5d0
  //   @0x810d8 + add #5 @0x810e4) via op93 (case @0x8b440, 718/805
  //   reachable) AND via op20/21 img slot 1491+2.
  // - eff-scroll df1495: def 1531 via SetEffScroll @0xa7ec4 (B @0x881c4
  //   inside SetScreenEffect slot @0x8811c = op101, 1482/1734 reachable)
  //   AND via op20/21 img slot 1491+4.
  // - eye-play banners df1563/df1564/df1571/df1572: LoadEyePlay @0x80fbc
  //   (operand guard cmp #8 @0x80fc0; def 1573+r1 via 0x620+5
  //   @0x80fe8/@0x80ff0, imgBase 1563 via 0x610+0xb @0x80ffc/@0x81004) via
  //   op25 (case @0x8b214 -> @0x8b22c); corpus operands {0,1,8} -> defs
  //   1573/1574/1581 tables [9,0]/[9,1]/[9,8] -> drawn union
  //   {1572,1563,1564,1571}; op25 36/63 reachable, banks [26,86].
  // Native paint per effect: EvtSpr draw fn @0x811ac (@0x81328/@0x813bc via
  // SP_DrawSprite_Res @0xca404 from @0x8a6b8); eye-play draw fn @0x819e8
  // (@0x81aa8 via SP_DrawSpriteEff @0xc9f2c from @0x8a730); focus-line cell
  // +0x2ce read render-side at PostRender @0x8a544; scroll via the
  // camera-effect path (TickMovie-92 @0x87194 / Camera::IsEffOn @0xa79c4).
  // Sprite defs (1527+t0 n=1 for the 27 staged op20/21 slots, 1573/1574/1581
  // n=2) are sprite-def DATA (no committed RoP4 sprite decoder): asserted
  // non-image, listed as nonPixel, never served as pixels. The 7 unstaged
  // op20/21 slots (t0 5/13/22/23/25/26/27 -> images
  // 1496/1504/1513/1514/1516/1517/1518) stay unreferenced with the 6 banners
  // (op25 operands exactly {0,1,8}, defs 1575-1580 never occur). The 2
  // gauge strips 2186/2187 and the select-timer digit strip 2120 (STimerOn
  // @0x804c8/@0x804d0 record 0x848 -> [evm,#0x744], painted by DrawSTimer
  // @0x85a3c) are staged below.
  const CG_PIXELS = [
    [1491, 'event sprite (LoadEvtSpr @0x81100 via ops 20/21 SetEffectImage slots @0x87a38/@0x87a84; 18 children)'],
    [1492, 'event sprite (LoadEvtSpr @0x81100 via ops 20/21; 58x120 single)'],
    [1493, 'focus-line (LoadFocusLine @0x810b4 via op93 @0x8b440 + op20/21 slot 1491+2; 4 children)'],
    [1495, 'eff-scroll (SetEffScroll @0xa7ec4 via op101 slot @0x8811c + op20/21 slot 1491+4; 80x120 single)'],
    // Argrole-23 live gaps (argrole.md; tests/fixtures/rop4-argrole/operands.json
    // liveGap): reachable op20/op21 operand bytes (t0) select images 1491+t0
    // through LoadEvtSpr @0x81100 -> SP_LoadSpriteRes @0xcb094 @0x81178 (r3 =
    // 1491+t0, r2 = 1527+t0 n=1, caller-passed register, never an immediate),
    // drawn by the generic EvtSpr draw fn @0x811ac (sites @0x81328/@0x813bc
    // via SP_DrawSprite_Res @0xca404 from the engine arm @0x8a6b8). Every one
    // paints >=1,000 disciplined pixels (weakest df1511_0 at 1,146). The 7
    // siblings (1496 zero-loader corpus-wide; 1504/1513/1514/1516/1517/1518
    // unreachable-only sites) stay unreferenced, never guessed.
    [1494, 'event sprite t0=3 (LoadEvtSpr @0x81100 via ops 20/21; 11 children)'],
    [1497, 'event sprite t0=6 (LoadEvtSpr @0x81100 via ops 20/21; 16 children)'],
    [1498, 'event sprite t0=7 (LoadEvtSpr @0x81100 via ops 20/21; 6 children)'],
    [1501, 'event sprite t0=10 (LoadEvtSpr @0x81100 via ops 20/21; 7 children)'],
    [1502, 'event sprite t0=11 (LoadEvtSpr @0x81100 via ops 20/21; 1 child)'],
    [1503, 'event sprite t0=12 (LoadEvtSpr @0x81100 via ops 20/21; 1 child)'],
    [1505, 'event sprite t0=14 (LoadEvtSpr @0x81100 via ops 20/21; 2 children)'],
    [1506, 'event sprite t0=15 (LoadEvtSpr @0x81100 via ops 20/21; 4 children)'],
    [1507, 'event sprite t0=16 (LoadEvtSpr @0x81100 via ops 20/21; 2 children)'],
    [1508, 'event sprite t0=17 (LoadEvtSpr @0x81100 via ops 20/21; 3 children)'],
    [1509, 'event sprite t0=18 (LoadEvtSpr @0x81100 via ops 20/21; 5 children)'],
    [1510, 'event sprite t0=19 (LoadEvtSpr @0x81100 via ops 20/21; 1 child)'],
    [1511, 'event sprite t0=20 (LoadEvtSpr @0x81100 via ops 20/21; 1 child, weakest painter 1,146)'],
    [1512, 'event sprite t0=21 (LoadEvtSpr @0x81100 via ops 20/21; 3 children)'],
    [1515, 'event sprite t0=24 (LoadEvtSpr @0x81100 via ops 20/21; 1 child)'],
    [1519, 'event sprite t0=28 (LoadEvtSpr @0x81100 via ops 20/21; 2 children)'],
    [1520, 'event sprite t0=29 (LoadEvtSpr @0x81100 via ops 20/21; 4 children; byte-identical twin of 1521)'],
    [1521, 'event sprite t0=30 (LoadEvtSpr @0x81100 via ops 20/21; 4 children; byte-identical twin of 1520)'],
    [1522, 'event sprite t0=31 (LoadEvtSpr @0x81100 via ops 20/21; 6 children, opaque pack-4, key -1)'],
    [1523, 'event sprite t0=32 (LoadEvtSpr @0x81100 via ops 20/21; 6 children, opaque pack-4, key -1)'],
    [1524, 'event sprite t0=33 (LoadEvtSpr @0x81100 via ops 20/21; 6 children, opaque pack-4, key -1)'],
    [1525, 'event sprite t0=34 (LoadEvtSpr @0x81100 via ops 20/21; 6 children, opaque pack-4, key -1)'],
    [1526, 'event sprite t0=35 (LoadEvtSpr @0x81100 via ops 20/21; 8 children, opaque pack-4, key -1)'],
    [1563, 'eye-play banner (LoadEyePlay @0x80fbc via op25 operand 0, def 1573 table [9,0] slot1; 196x94 single)'],
    [1564, 'eye-play banner (LoadEyePlay @0x80fbc via op25 operand 1, def 1574 table [9,1] slot1; 195x94 single)'],
    [1571, 'eye-play banner (LoadEyePlay @0x80fbc via op25 operand 8, def 1581 table [9,8] slot1; 196x94 single)'],
    [1572, 'eye-play shared slot0 (defs 1573/1574/1581 table slot0 = 9 -> 1572; always drawn with any banner; 5 children)'],
    // Draw-arms live gaps (drawarms.md + drawarms2.md, combined here — the two
    // proposal diffs were each written as if the only one, so pins below are
    // the COMBINED 8 -> 12 / 32 -> 60, re-derived by measurement, not summed
    // by guess: raw 100,891 B = 120 + 5,763 + 12,668 + 82,340; kids 28 =
    // 1 + 5 + 2 + 20 per the census fixture + fresh decodeContainer runs).
    [2123, 'map sliver (LoadMapSetBack @0x94b30 mov #0x850 @0x94b44 + add #7 @0x94b50 = def 2135 / mov #0x840 @0x94b48 + add #0xb @0x94b54 = img 2123 via SP @0xcb094 @0x94b58; 1 child)'],
    [2124, 'collect-popup icon (SetCollectPopup @0x95d6c first-popup arm mov #0x840 @0x95e48 + add #0xc @0x95e4c -> 0x84c via op117 kind-1 @0x87d10; 5 children)'],
    [2128, 'title plates (SetState state-20 arm @0xcd224 mov #0x850 @0xcd228 via merger @0x9ea64 @0xcd22c; 2 children)'],
    [2196, 'event icon thumbs (EventMgr::SetIconImg @0x8024c mov #0x890 @0x8025c + add #4 @0x80260 -> 0x894 via op75 slot @0x8a0a4; 20 children)'],
    // Achievement-bar live gaps (Mission @0x52d28, Keyword @0xa6990, ColEnd @0xd41f8):
    // mov #0x880 + 10 = 0x88a = 2186 (fill strip, 1x12 raw-single),
    // mov #0x880 + 11 = 0x88b = 2187 (tail cap, 1x12 raw-single) via LoadGbm @0x9ead8.
    [2186, 'achievement-bar fill strip (Mission::CM_LoadGageImg @0x52d28 / Keyword::KW_LoadGageImg @0xa6990 / ColEnd::CE_LoadGageImg @0xd41f8: mov #0x880 + 10 = 0x88a = 2186, LoadGbm @0x9ead8; 1x12 single; no sprite-def record — expected)'],
    [2187, 'achievement-bar tail cap (Mission::CM_LoadGageImg @0x52d28 / Keyword::KW_LoadGageImg @0xa6990 / ColEnd::CE_LoadGageImg @0xd41f8: mov #0x880 + 11 = 0x88b = 2187, LoadGbm @0x9ead8; 1x12 single; no sprite-def record — expected)'],
    // Select-timer digit strip (EventMgr::DrawSTimer @0x85a3c, sole caller bl
    // @0x85fc0 inside DrawSelect, armed only by SetSelect -> STimerOn @0x80488
    // bl @0x875c8/@0x876f0 — words pinned by
    // tests/rop4-options-gauges-hud-faithful.test.js):
    // mov r1,#0x840 @0x804c8 + add r1,#8 @0x804d0 = record 0x848 = 2120 via
    // merger b @0x9ea64 @0x804d8 into [evm,#0x744]; lazy re-load @0x85f1c/
    // @0x85f24 (same 0x840+8) when the paint finds [744] null; digits fetched
    // per frame bl getGbm @0x9ad80 @0x85bc4, painted by six blits @0x9adb4.
    [2120, 'select-timer digit strip (STimerOn @0x804c8 mov #0x840 + @0x804d0 add #8 = 0x848 = 2120 -> [evm,#0x744] via LoadGbmMerger @0x9ea64 @0x804d8; DrawSTimer @0x85a3c digits via bl getGbm @0x9ad80 @0x85bc4 + blit @0x9adb4; armed by SetSelect bl STimerOn @0x875c8/@0x876f0; second direct consumer LoadRouteSelect @0x8790c mov #0x840 + @0x87914 add #8 -> @0x87918 merger; 108x14/4 single child)'],
  ];
  const CG_DEFS = [1527, 1528, 1529, 1530, 1531, 1533, 1534, 1537, 1538, 1539,
    1541, 1542, 1543, 1544, 1545, 1546, 1547, 1548, 1551, 1555, 1556, 1557,
    1558, 1559, 1560, 1561, 1562, 1573, 1574, 1581, 2135];
  const cgNames = [];
  for (const [id, why] of CG_PIXELS) {
    const name = `df${id}_0`;
    if (!imageByName.has(name)) throw new Error(`rop4-stage: images CG pixel ${name} is not a decoded image (${why})`);
    if (servedNames.has(name)) throw new Error(`rop4-stage: images CG pixel ${name} already served by a scene/bank/UI group (exactly-one-group violation)`);
    servedNames.add(name);
    cgNames.push(name);
  }
  cgNames.sort();
  if (cgNames.length !== 38) throw new Error(`rop4-stage: images CG pixel records ${cgNames.length}/38`);
  const cgDefs = CG_DEFS.map((id) => `df${id}_0`);
  for (const name of cgDefs) {
    if (imageByName.has(name)) throw new Error(`rop4-stage: images CG def ${name} decoded as an image (must be sprite-def DATA)`);
  }

  // (c) Served asset files: one per referenced record, each child exactly once.
  const b64Of = (u8) => Buffer.from(u8).toString('base64');
  let servedChildren = 0;
  const assetBytes = new Map();
  const assetNames = [...servedNames].sort();
  for (const name of assetNames) {
    const rec = byName.get(name);
    const staged = imageByName.get(name);
    const doc = {
      format: IMAGE_FORMAT_ASSET,
      asset: name,
      record: { index: rec.index, hash: rec.hash, size: rec.size, sha256: rec.sha256 },
      kind: staged.kind,
      childCount: staged.childCount,
      framing: 'decodeContainer/decodeChild exact-EOF via src/render/rop4/image-codec.js (LoadSDKImage @0x6f34c; gbm2native @0x719a8; one format, kinds 1..8 share the [u32 count][u32 len] walk)',
      transparency: `key is palette INDEX ${TRANSPARENT_KEY_565.toString(16)} (first 0xF81F entry per gbm2native @0x71ab8; SDKImage+0x2c default 0xF81F); black 0x0000 is opaque`,
      children: staged.children.map((k, i) => ({
        index: i,
        w: k.w,
        h: k.h,
        bpp: k.bpp,
        flag: k.flag,
        paletteCount: k.paletteCount,
        palette: [...k.palette],
        transparentIndex: k.transparentIndex,
        stride: k.stride,
        headerBytes: k.headerBytes,
        byteLength: k.byteLength,
        pixelsB64: b64Of(k.pixelBytes),
      })),
      referencedByScenes: [...(referenced.get(name) ?? [])].sort((a, b) => a - b),
      referencedByBanks: [...(bankReferenced.get(name) ?? [])].sort((a, b) => a - b),
      // No referencedByUI / referencedByCG field: UI membership is proven by
      // ui.json's asset list and CG membership by cg.json's asset list (both
      // via the exactly-one-group audit: ui/cg names disjoint from scene and
      // bank sets). Keeping the asset schema byte-stable also keeps every
      // pre-existing file — and the first-room deploy number — untouched.
    };
    const json = `${JSON.stringify(doc)}\n`;
    writeFileSync(join(imgDir, `${name}.json`), json, 'utf8');
    assetBytes.set(name, Buffer.byteLength(json, 'utf8'));
    servedChildren += staged.childCount;
  }
  let uiChildren = 0;
  for (const name of uiNames) uiChildren += imageByName.get(name).childCount;
  if (uiChildren !== 415) throw new Error(`rop4-stage: images UI children ${uiChildren}/415`);
  let cgChildren = 0;
  for (const name of cgNames) cgChildren += imageByName.get(name).childCount;
  if (cgChildren !== 169) throw new Error(`rop4-stage: images CG children ${cgChildren}/169`);
  if (servedChildren !== 1407) throw new Error(`rop4-stage: images served children ${servedChildren}/1407`);
  if (servedNames.size !== 540) throw new Error(`rop4-stage: images served records ${servedNames.size}/540`);

  // (d) Per-scene reference manifests (what one room fetches).
  const sceneBytes = new Map();
  for (const g of sceneGroups) {
    const doc = {
      format: IMAGE_FORMAT_SCENE,
      scene: g.scene,
      mapFile: g.mapFile,
      bg: g.bg,
      bgAsset: g.bgAsset,
      assets: g.assets,
      nonPixel: g.nonPixel,
      note: 'assets: pixel files this room draws (fetch images/<asset>.json each); nonPixel: sprite-def DATA names on the same draw calls (938/1361/1470/1481 families, no committed decoder, not served as images)',
    };
    const json = `${JSON.stringify(doc)}\n`;
    writeFileSync(join(imgDir, `scene_${g.scene}.json`), json, 'utf8');
    sceneBytes.set(g.scene, Buffer.byteLength(json, 'utf8'));
  }
  if (sceneGroups.length !== 172) throw new Error(`rop4-stage: images scene groups ${sceneGroups.length}/172`);

  // (d2) Per-bank reference manifests (what one bank room fetches).
  const bankBytes = new Map();
  for (const g of bankGroups) {
    const doc = {
      format: IMAGE_FORMAT_BANK,
      asset: g.asset,
      op80: g.op80,
      mapFile: g.mapFile,
      bg: g.bg,
      bgAsset: g.bgAsset,
      assets: g.assets,
      nonPixel: g.nonPixel,
      note: 'assets: pixel files this bank room draws (fetch images/<asset>.json each); keyed by C-band asset id (172 + op80 operand per Scene::LoadScene @0xab4bc add r0,r8,#0xac @0xab508); nonPixel: sprite-def DATA names on the same draw calls (938/1361/1470/1481 families, no committed decoder, not served as images)',
    };
    const json = `${JSON.stringify(doc)}\n`;
    writeFileSync(join(imgDir, `bank_${g.asset}.json`), json, 'utf8');
    bankBytes.set(g.asset, Buffer.byteLength(json, 'utf8'));
  }

  // (d3) Shared UI reference manifest (what every UI surface fetches once).
  // Same group mechanism as scene/bank manifests: `assets` are staged
  // pixel files shared with this split, `nonPixel` are sprite-def DATA +
  // popup-card ids with no pixel file, `surfaces` is the per-consumer art
  // table (declared ids resolve to a staged file or carry an explicit
  // unresolvable reason — a half-resolving surface draws wrong).
  const WIRE_RESOLVED = 'staged: UI wire art id (u8 blob +0x1a) resolves via the UI-auto namespace (uiauto.md): def = wire + 1945 (add r3,#0x790 @0x4a08c + add r3,#9 @0x4a090 et al., loader SP_LoadAutoSprite_GbmDataIdx @0xcb14c) -> image container 1886 + table[slot] (mov #0x750 @0x4a03c + add #0xe @0x4a044 et al., LoadGbmMerger @0x9ea64 @0xcb260); draw SP_DrawSpriteAuto @0xc9a44 via UI_DrawSprite @0x49734 (df49_0 is an A-band map, not UI art — numerals prove nothing; every def fingerprinted ui-auto first)';
  const uiDoc = {
    format: IMAGE_FORMAT_UI,
    group: 'ui',
    assets: uiNames,
    nonPixel: [...uiDefs, ...UI_CARDS].sort(),
    note: 'assets: pixel files the UI surfaces draw (fetch images/<asset>.json each, same files the scene/bank split serves); nonPixel: sprite-def DATA names (no committed RoP4 sprite decoder, not served as images) + BigPopup record-card ids 0x55/0x56/0x57 (card selectors inside the df2126 shell, not sprite ids)',
    surfaces: [
      { surface: 'minigame-panels', ids: ['df2165_0', 'df2166_0', 'df2167_0', 'df2168_0', 'df2169_0', 'df2170_0'], status: 'staged', note: '240x240 panel child per gameIdx slot table (spec-minigames README); tiles/digits/dial/strip live here' },
      { surface: 'microscope', ids: ['df2170_0', 'df2179_0(def-only)', 'df2173_0'], status: 'staged-with-def', note: 'strip panel staged; SPR 2179 reticle fingerprinted mini/microscope (def df2179_0 sprite DATA, image container df2173_0 staged 21 children) — NOT room families (938/1361/1470 ranges hold no 2179)' },
      { surface: 'lock-dial', ids: ['df2169_0', 'df2177_0(def-only)', 'df2178_0(def-only)', 'df2182_0(def-only)', 'df2183_0(def-only)', 'df2160_0', 'df2172_0'], status: 'staged-with-def', note: 'dial panel + strips staged; runtime Lock init @0xae2a8 settles the container at df2172_0 (mov @0xae2c4 + add @0xae2cc = 0x87c); df2160_0 is the sprite-pairing merger container for 2177/2178 (n=1: id = imgBase, table ignored) — pairing explained, runtime settles on 2172; 2182/2183 pair dangling (maxChild 1 vs 1-child container, binding §7 quirk #2)' },
      { surface: 'keypad', ids: ['df2167_0'], status: 'staged', note: 'digit-pad panel staged (21 children: bg 0 240x240, keys 1..12 41x26, display 13 178x46); which child is which digit is unreversed (InputChar encoder + KeyPadSetting NOT opened) — child selection stays open' },
      { surface: 'doorblock', ids: ['df2168_0', 'df2176_0(def-only)', 'df2171_0'], status: 'staged-with-def', note: 'board panel staged; door anim 2176 settled: MiniGame_DoorBlockInitialize @0xae944 loads anim 0x880 @0xae99c + container 0x870+0xb @0xae984/0xae994 = 0x87b = 2171 via SP_LoadSpriteRes @0xcb094 @0xae9a0 (was weak-cite)' },
      { surface: 'synchro', ids: ['df2165_0', 'df2181_0(def-only)', 'card-0x55', 'card-0x56', 'card-0x57', 'df2126_0'], status: 'staged-with-def', note: 'panel + record-card shell staged; SPR 2181 def-only and unattributed (no SP_LoadSpriteRes call site passes 0x885, synchro render @0xb09c8 draws via getGbm directly — stays open); cards 0x55/0x56/0x57 are BigPopup record selectors (minigame-host.js saveRecord), not sprite ids; 2184/2185 are direct image loads (gamestart/gauge rows), not SPR ids' },
      { surface: 'qte-sprites', ids: ['df2180_0(def-only)', 'df2174_0', 'card-0x55', 'card-0x56'], status: 'staged-with-def', note: 'QTE fx settled: QTE::init @0xc56d0 loads anim 0x880+4 @0xc56dc = 2180 + container 0x870+0xe @0xc56e4 = 2174 via SP_LoadSpriteRes @0xcb094 @0xc56ec (33 children staged); win/lose 0x55/0x56 are BigPopup card ids (qte-battle.md phase-2), not SPR ids' },
      { surface: 'gameover', ids: ['df1535_0(def-only)', 'df1499_0'], status: 'staged-with-def', note: 'LoadGameOver @0x80f6c binds def 1535 + image 1499 (endingscreen.js); pixels staged (9 children); live column (EventMgr+0x143) unaudited' },
      { surface: 'title-sprites', ids: ['df1536_0(def-only)', 'df1500_0', 'df2198_0(def-only)', 'df2197_0'], status: 'staged-with-def', note: 'showtitle/route + titleframe shells staged (binding table rows); the title-touch wire id 169 resolves below (def 2114 -> df1944_0)' },
      { surface: 'popup-shells', ids: ['df2133_0(def-only)', 'df2119_0', 'df2134_0(def-only)', 'df2121_0', 'df2136_0(def-only)', 'df2125_0'], status: 'staged-with-def', note: 'timeron/collectpopup/quicksave shells staged (binding table UI rows)' },
      { surface: 'gamestart', ids: ['df2184_0', 'df2132_0'], status: 'staged', note: 'GameStart::Init loads image 0x880+8 @0x9ab14/0x9ab1c = 0x888 = 2184 (224x20 + 22x24) and image 0x850+4 @0x9ab30/0x9ab38 = 0x854 = 2132 (6x9) via LoadGbmMerger @0x9ea64 @0x9ab24/0x9ab3c — direct image loads, no sprite def involved (no def record is expected, not a gap)' },
      { surface: 'gauge', ids: ['df2185_0'], status: 'staged', note: 'shared gauge strip (1x12 raw-single): Mission::CM_LoadGageImg @0x52d28, Keyword::KW_LoadGageImg @0xa6990, ColEnd::CE_LoadGageImg @0xd41f8 (mov #0x880 + 9 = 0x889 = 2185, LoadGbm @0x9ead8) — direct image load, no sprite def involved' },
      { surface: 'keyword', ids: [49, 51, 2, 'df1902_0', 'df1918_0', 'df1886_0'], status: 'staged', note: `${WIRE_RESOLVED} (boxmore 49 -> def 1994 table 16 -> df1902_0; twelve keys 51 -> def 1996 table 32 -> df1918_0; close 2 -> def 1947 table 0 -> df1886_0 — controls.js keyword control, scene-7 bank coherence)` },
      { surface: 'title-touch', ids: [169, 'df1944_0'], status: 'staged', note: `${WIRE_RESOLVED} (wire 169 -> def 2114 table 58 -> df1944_0, 320x240 bg + 9 parts; bank scene 25 comp 0, fullscreen port rect — controls.js title-touch)` },
      { surface: 'qte-hotspot', ids: [], status: 'no-art', note: 'no-art: rect comes from QTE runtime struct fields +0x44/0x48/0x7c/0x80/0x8c/0x90 (Touch_Proc @0xc5154); no df1882 comp carries it' },
      { surface: 'textbox-advance', ids: [], status: 'no-art', note: 'no-art: no component on the OK-key path (KeyPressedInTextBox @0x85874); hint comp art16 frameless full-bleed only' },
      { surface: 'collect-touch', ids: [114, 'df1890_0'], status: 'staged', note: `${WIRE_RESOLVED} (visual 00_c_delivery wire 114 -> def 2059 table 4 -> df1890_0; SkipCollectPopup @0x953f4 takes no touch point — touch stays open, art resolved)` },
      { surface: 'staff-roll', ids: [], status: 'no-art', note: 'no-art: no staff|roll|credit|ending|movie label in any of the 685 blob comps; op43 text-drawn via release arm @0x86968' },
      { surface: 'option-touch', ids: [50, 2, 108, 110, 112, 'df1910_0', 'df1886_0', 'df1928_0'], status: 'staged', note: `${WIRE_RESOLVED} (50 -> def 1995 table 24 -> df1910_0; 2 -> df1886_0; 108/110/112 -> defs 2053/2055/2057 table 42 -> df1928_0; per-row touch logic still unread @0xbf7c4 — rects stay open, art resolved)` },
      { surface: 'minigame-touch', ids: [148, 149, 2, 50, 'df1941_0', 'df1886_0', 'df1910_0'], status: 'staged', note: `${WIRE_RESOLVED} (148/149 -> defs 2093/2094 table 55 -> df1941_0; 2 -> df1886_0; 50 -> df1910_0; tappable rects are code immediates @0xb1e64+ — rects stay open, art resolved)` },
      { surface: 'inventory', ids: [24, 104, 105, 106, 20, 2, 'df1901_0', 'df1896_0', 'df1886_0'], status: 'staged', note: `${WIRE_RESOLVED} (24 -> def 1969 tables [15,10] -> df1901_0 + df1896_0; 104/105/106 -> table 15 -> df1901_0; 20 -> df1896_0; 2 -> df1886_0; full touch path still needs @0xa2dac — rects stay open, art resolved)` },
      { surface: 'menu-frame', ids: [2, 'df1886_0'], status: 'staged', note: `${WIRE_RESOLVED} (wire 2 -> def 1947 table 0 -> df1886_0; popup set is scene-0 inference, flagged)` },
      { surface: 'controls-wire', ids: [19, 152, 1, 8, 9, 10, 11, 12, 13, 14, 15, 87, 20, 3, 4, 5, 6, 7, 151, 153, 154, 21, 23, 'df1886_0', 'df1896_0', 'df1897_0', 'df1890_0', 'df1892_0', 'df1893_0', 'df1895_0', 'df1899_0', 'df1901_0', 'df1921_0', 'df1889_0'], status: 'staged', note: `${WIRE_RESOLVED} (skip 19 -> df1896_0; menu 152 -> df1896_0; submenu 1 -> df1890_0, 8 -> df1893_0, 9..15 -> df1895_0; open-13 87 -> df1921_0 + df1889_0; system-17 20 -> df1896_0; menu-lock 3 -> df1892_0; select-box 4..7 -> df1899_0, 151 -> df1896_0, 153/154 -> df1899_0; routeselect 21/23 -> df1897_0; big-popup-close 2 -> df1886_0 — rects pinned in controls.js)` },
      { surface: 'minimap', ids: ['df2188_0', 'df2189_0', 'df2190_0', 'df2191_0', 'df2192_0', 'df2193_0', 'df2194_0', 'df2195_0'], status: 'staged', note: 'MiniMap (2,15) map pictures + room marker: direct LoadGbm image loads via MiniMap::LoadMiniMapImg @0xb41d8 (0x880+0xc = 0x88c base; map 0x88c+mapId-1 @0xb48f0 into [this+0x7c], marker 0x88c+7 = 2195 @0xb4900 into [this+0x80]) — no sprite def involved, no def record expected (same standing as the gamestart/gauge rows). Map chrome wires 91/92/93/94 (06_map_bg/line/chain/floor) + back 54 are unstaged UI-auto ids the minimap renderer names fail-closed; submenu 8..15 + close 2 ride the staged controls-wire containers with scene-11 child selection unreversed (UNKNOWN-ui-child-select), so the renderer names those fail-closed too — no invented pixels' },
      { surface: 'help-frame', ids: ['df2131_0'], status: 'staged', note: 'Help (2,25) illustration df2131_0 STAGED byte-verified (Help ctor @0x9f8f8 `mov r1,#0x850 @0x9f81c + add #3 @0x9f824` = 0x853, LoadGbmMerger @0x9ea64 @0x9f828; one 226x80 child, SP_Draw @0x9e63c @0x9f5d4). Chrome wire ids 78/79/138..141 (tab bar/arrows/tabs) + back 50 + close 2 + bgs 91/92/54 resolve by the UI-auto formula (def = wire + 1945 -> container) but their containers are UNSTAGED — the ids sit in the note, not in ids[] — so render/rop4/help.js names every one fail-closed and paints the illustration only' },
      { surface: 'cursor', ids: ['df1876_0', 'df1877_0', 'df1878_0', 'df1879_0(def-only)', 'df1880_0(def-only)', 'df1881_0(def-only)'], status: 'staged-with-def', note: 'cursor reticle family: Cursor::LoadRes @0x60508 binds hand (def 1879 / img 1876), foot (def 1880 / img 1877), effect (def 1881 / img 1878)' },
      { surface: 'save-frame', ids: [], status: 'unresolvable', note: `unresolvable in-port: Save (2,28) SelSaveSlotFrame chrome — slot newload wire 101 + btn_ok 102 + btn_no 103 + back 50 + popb 3 + close 2 + bgs 91/92/54 resolve by the UI-auto formula (def = wire + 1945) but no container is fingerprinted/staged for them in this job -> render/rop4/savemenu.js strokes + names, never composites. Slot LINE texts ride the t_ko string bank (staged public/assets4/data/t_ko.json: empty GetText(0x23) 'NO DATA' @0xc86e8, unbought 0x10 '구입 후 저장가능' @0xc88c4, overwrite 예/아니오 labels 0x1f/0x20) — the @0x77748 bank decodes through the committed font.js decodeTextBank` },
    ],
  };
  const uiJson = `${JSON.stringify(uiDoc)}\n`;
  writeFileSync(join(imgDir, 'ui.json'), uiJson, 'utf8');
  const uiBytes = Buffer.byteLength(uiJson, 'utf8');

  // (d4) Shared effect-CG reference manifest (what the opcode-effect path
  // fetches once). Same group mechanism as scene/bank/UI manifests: `assets`
  // are staged pixel files shared with this split, `nonPixel` are the
  // sprite-def DATA names on the same load calls (no committed RoP4 sprite
  // decoder, not served as images), `bindings` pins the op -> asset mapping
  // the resolvers in src/render/rop4/images.js serve (fail-closed: the 7
  // unstaged op20/21 slots 1496/1504/1513/1514/1516/1517/1518 have no pinned
  // reachable loader and are not listed).
  const cgDoc = {
    format: IMAGE_FORMAT_CG,
    group: 'cg',
    assets: cgNames,
    nonPixel: [...cgDefs].sort(),
    note: 'assets: pixel files the reachable opcode effects draw (fetch images/<asset>.json each, same files the scene/bank/UI split serves); nonPixel: sprite-def DATA names on the same LoadEvtSpr/LoadFocusLine/SetEffScroll/LoadEyePlay calls (1527+t0 n=1 for the 27 staged op20/21 slots, 1573/1574/1581 n=2 with tables [9,0]/[9,1]/[9,8])',
    bindings: [
      { op: 20, via: 'SetEffectImage slot 2 @0x87a38 -> LoadEvtSpr @0x81100 @0x87a68 (img 1491+t0)', images: ['df1491_0', 'df1492_0', 'df1493_0', 'df1494_0', 'df1495_0', 'df1497_0', 'df1498_0', 'df1501_0', 'df1502_0', 'df1503_0', 'df1505_0', 'df1506_0', 'df1507_0', 'df1508_0', 'df1509_0', 'df1510_0', 'df1511_0', 'df1512_0', 'df1515_0', 'df1519_0', 'df1520_0', 'df1521_0', 'df1522_0', 'df1523_0', 'df1524_0', 'df1525_0', 'df1526_0'], reachSites: 149, reach: '149/188' },
      { op: 21, via: 'SetEffectImage slot 3 @0x87a84 -> 2x LoadEvtSpr @0x87aa4/@0x87ac0', images: ['df1491_0', 'df1492_0', 'df1493_0', 'df1494_0', 'df1495_0', 'df1497_0', 'df1498_0', 'df1501_0', 'df1502_0', 'df1503_0', 'df1505_0', 'df1506_0', 'df1507_0', 'df1508_0', 'df1509_0', 'df1510_0', 'df1511_0', 'df1512_0', 'df1515_0', 'df1519_0', 'df1520_0', 'df1521_0', 'df1522_0', 'df1523_0', 'df1524_0', 'df1525_0', 'df1526_0'], reachSites: 14, reach: '14/18' },
      { op: 93, via: 'LoadFocusLine @0x810b4 @0x8b9d0 (def 1529 / img 1493)', images: ['df1493_0'], reachSites: 718, reach: '718/805' },
      { op: 101, via: 'SetEffScroll @0xa7ec4 @0x881c4 in SetScreenEffect slot @0x8811c (def 1531)', images: ['df1495_0'], reachSites: 1482, reach: '1482/1734' },
      { op: 25, via: 'LoadEyePlay @0x80fbc @0x8b22c (operands {0,1,8} -> defs 1573/1574/1581)', images: ['df1572_0', 'df1563_0', 'df1564_0', 'df1571_0'], reachSites: 36, reach: '36/63', reachBanks: [26, 86] },
      { op: 75, via: 'SetIconImg @0x8024c @0x8a0ec (img 0x894)', images: ['df2196_0'], reachSites: 35, reach: '35/35' },
      { op: 117, via: 'SetCollectPopup kind-1 @0x87d10 (img 0x84c)', images: ['df2124_0'], reachSites: 69, reach: '69/80' },
      { via: 'LoadMapSetBack @0x94b30 @0x96c18 (def 2135/img 2123)', images: ['df2123_0'], reach: 'frame-init/unconditional-draw' },
      { via: 'SetState(20) @0xcd868 (img 0x850)', images: ['df2128_0'], reach: 'title-boot/state1-20-6' },
      { op: 75, via: 'SetIconImg @0x8024c @0x8a0ec (img 0x894)', images: ['df2196_0'], reachSites: 35, reach: '35/35' },
      { op: 117, via: 'SetCollectPopup kind-1 @0x87d10 (img 0x84c)', images: ['df2124_0'], reachSites: 69, reach: '69/80' },
      { via: 'LoadMapSetBack @0x94b30 @0x96c18 (def 2135/img 2123)', images: ['df2123_0'], reach: 'frame-init/unconditional-draw' },
      { via: 'SetState(20) @0xcd868 (img 0x850)', images: ['df2128_0'], reach: 'title-boot/state1-20-6' },
    ],
  };
  const cgJson = `${JSON.stringify(cgDoc)}\n`;
  writeFileSync(join(imgDir, 'cg.json'), cgJson, 'utf8');
  const cgBytes = Buffer.byteLength(cgJson, 'utf8');

  // (e) Index manifest: coverage N/N, sizes, unknowns.
  const unreferenced = [];
  for (const name of imageByName.keys()) {
    if (!servedNames.has(name)) unreferenced.push(name);
  }
  unreferenced.sort();
  const unreferencedChildren = totalChildren - servedChildren;
  if (unreferenced.length !== 370) throw new Error(`rop4-stage: images unreferenced records ${unreferenced.length}/370`);
  if (unreferencedChildren !== 1474) throw new Error(`rop4-stage: images unreferenced children ${unreferencedChildren}/1474`);
  const payloadOf = (sceneId) => {
    const g = sceneGroups.find((x) => x.scene === sceneId);
    let bytes = sceneBytes.get(sceneId);
    for (const a of g.assets) bytes += assetBytes.get(a);
    return { scene: sceneId, assets: g.assets.length, bytes };
  };
  const bankPayloadOf = (asset) => {
    const g = bankGroups.find((x) => x.asset === asset);
    let bytes = bankBytes.get(asset);
    for (const a of g.assets) bytes += assetBytes.get(a);
    return { bank: asset, op80: g.op80, assets: g.assets.length, bytes };
  };
  const payloads = sceneGroups.map((g) => payloadOf(g.scene)).sort((a, b) => a.bytes - b.bytes);
  const median = payloads[Math.floor(payloads.length / 2)];
  const bankPayloads = bankGroups.map((g) => bankPayloadOf(g.asset)).sort((a, b) => a.bytes - b.bytes);
  const bankMedian = bankPayloads[Math.floor(bankPayloads.length / 2)];
  let stagedTotal = 0;
  for (const v of assetBytes.values()) stagedTotal += v;
  for (const v of sceneBytes.values()) stagedTotal += v;
  for (const v of bankBytes.values()) stagedTotal += v;
  stagedTotal += uiBytes;
  stagedTotal += cgBytes;
  let uiPayloadBytes = uiBytes;
  for (const a of uiNames) uiPayloadBytes += assetBytes.get(a);
  let cgPayloadBytes = cgBytes;
  for (const a of cgNames) cgPayloadBytes += assetBytes.get(a);
  const manifestDoc = {
    format: IMAGE_FORMAT_MANIFEST,
    servingFormat: 'indexed-json-v1 (RGB565 palette + base64 pixel indices + transparentIndex per child; NOT PNG: no committed PNG encoder exists and hand-rolled bytes would be unaudited; NOT RGBA: 66.38 MB vs 16.09 MB indexed for the same 17,401,936 pixels)',
    census: {
      containers, containerChildren, rawSingles, totalChildren,
      oggSkipped, nonImageRecords: nonImage.length, exactEof: 'all 742 containers + 168 raw singles consume their records exactly',
    },
    coverage: {
      servedRecords: servedNames.size,
      servedChildren,
      unreferencedRecords: unreferenced.length,
      unreferencedChildren,
      total: `${servedChildren + unreferencedChildren}/${totalChildren}`,
      unreferenced,
      unreferencedNote: 'unreferenced ONLY: no scene header bg, no room keyedA/B/C image table, no op80-targeted bank LoadScene chain, no pinned UI consumer (ui.json surfaces table), and no pinned opcode-effect loader (cg.json bindings) reaches these records. UI coverage is by consumer: every UI surface lists its declared art ids in ui.json as staged (pixel file), def-only (sprite DATA + staged image container), unresolvable (wire art id / card id / open mapping + reason), or no-art (no component on the path + reason). CG coverage is by opcode binding: effectImage/focusLine/battleCheck ids with a pinned LoadEvtSpr/LoadFocusLine/SetEffScroll/LoadEyePlay loader are staged in cg.json; the 7 large-CG containers with no reachable loader (1496 zero-loader corpus-wide, 1504/1513/1514/1516/1517/1518 unreachable-only sites) stay unreferenced.',
      ui: { records: uiNames.length, children: uiChildren },
      cg: { records: cgNames.length, children: cgChildren },
    },
    transparency: {
      key565: TRANSPARENT_KEY_565,
      rule: 'first 0xF81F palette entry per gbm2native @0x71ab8 rewritten with the SDKImage+0x2c caller key (default 0xF81F = no-op); draw path SDKGraphics::drawRegion @0x682a4 skips that index; black 0x0000 is opaque; served transparentIndex carries the decoder-measured index (-1 = no key)',
    },
    sizes: {
      stagedImagesBytes: stagedTotal,
      perScene: {
        min: payloads[0],
        median,
        max: payloads[payloads.length - 1],
      },
      perBank: {
        min: bankPayloads[0],
        median: bankMedian,
        max: bankPayloads[bankPayloads.length - 1],
      },
      firstRoom: payloadOf(0),
      firstBank: bankPayloadOf(459),
      funnelRooms: { scene0: payloadOf(0), scene48: payloadOf(48), scene163: payloadOf(163) },
      ui: { assets: uiNames.length, bytes: uiPayloadBytes },
      cg: { assets: cgNames.length, bytes: cgPayloadBytes },
      note: 'per-scene payload = scene_<id>.json + its asset files (bytes on disk); per-bank payload = bank_<asset>.json + its asset files; ui payload = ui.json + its 47 asset files (fetched once, shared by all UI surfaces); cg payload = cg.json + its 38 asset files (fetched once, shared by all opcode-effect binds); a room fetches exactly its own group and nothing else',
    },
    scenes: sceneGroups.map((g) => ({
      scene: g.scene,
      mapFile: g.mapFile,
      bgAsset: g.bgAsset,
      assets: g.assets.length,
      bytes: payloadOf(g.scene).bytes,
    })),
    banks: bankGroups.map((g) => ({
      bank: g.asset,
      op80: g.op80,
      via: g.via,
      mapFile: g.mapFile,
      bgAsset: g.bgAsset,
      assets: g.assets.length,
      bytes: bankPayloadOf(g.asset).bytes,
    })),
    ui: { assets: uiNames, nonPixel: uiDoc.nonPixel, surfaces: uiDoc.surfaces.length },
    cg: { assets: cgNames, nonPixel: cgDoc.nonPixel, bindings: cgDoc.bindings },
    unknowns: [
      'UNKNOWN-scene-287-as-scene-key: scene 48 F1 op80 targets operand 287, outside the 0..171 scene range; no scene_287.json exists and none is invented (loadSceneImageGroup(287) fail-closes). Served instead as bank 459 (bank_459.json: bg 43 -> asset 527, map 167) via loadBankImageGroup(459) = 172 + 287 per add r0,r8,#0xac @0xab508.',
      'UNKNOWN-drawgameover-columns: which action column DrawGameOver @0x81864 paints is unaudited (live EventMgr+0x143, see src/render/rop4/endingscreen.js); the gameover pixels df1499_0 are served via the UI group, the column choice is staged nowhere.',
      'UNKNOWN-ui-wire-art-RESOLVED: UI wire art ids (u8 blob +0x1a) resolve via the UI-auto namespace (uiauto.md): def = wire + 1945, image container = 1886 + table[slot]; loaders SP_LoadAutoSprite_GbmDataIdx @0xcb14c / SP_DrawSpriteAuto @0xc9a44. All 38 control wire ids resolve to staged files (ui.json surfaces table); other frames\' wire ids (mission/timeline/chars/costume banks) resolve by the same formula with containers unstaged — named boundary, not a gap.',
      'UNKNOWN-bank-436-padding: asset 436 (op80 264) is header-only padding (widths [0,0,0], 0 funcs / 0 conds / 0 strings, no inbound or outbound op80 edges) — not a room, so no bank_436.json is staged: a Continue there halts at the VM entry (no condition chunk 0) and any group/pixel fetch rejects, fail-closed before anything is drawn, never a blank room. The named bg-pixels-unstaged gap still guards genuinely missing bg files in renderRoom.',
      'UNKNOWN-save-only-banks: assets 368/369/376/378/382/437/471/472/473/474/476/477/478/479/480 have zero inbound op80 sites (unreachable in normal play) but are Continue-restorable (checkpoint mapId 0..310) with real LoadScene chains and decodable pixels, so they ship bank_<asset>.json groups (via: save-only) reusing staged files plus df1463_0/df1468_0 (1x1 bpp4 par refs of bank 382, moved out of unreferenced).',
      'UNKNOWN-lock-strips-RESOLVED: runtime Lock init @0xae2a8 settles the strip container at df2172_0; df2160_0 is the sprite-pairing merger container for defs 2177/2178 (n=1 merger path: id = imgBase, table ignored) — explained, both staged.',
      'UNKNOWN-synchro-fx-RESOLVED: 2184/2185 are direct IMAGE loads, not SPR defs — no def record is expected. 2184 = GameStart image (GameStart::Init @0x9ab14, LoadGbmMerger @0x9ea64 @0x9ab24, staged); 2185 = shared gauge strip (GageImg loaders @0x52d28/@0xa6990/@0xd41f8, staged). SPR 2181 stays open-unattributed (no merger load site passes 0x885; synchro render @0xb09c8 draws via getGbm directly).',
      'UNKNOWN-effect-cg-STAGED: ops 20/21 event sprites (1491/1492/1494/1497/1498/1501-1503/1505-1512/1515/1519-1526 via LoadEvtSpr @0x81100 img 1491+t0, 149/14 reachable sites), op93 focus-line 1493 (LoadFocusLine @0x810b4, 718 reachable sites), op101-slot eff-scroll 1495 (SetEffScroll @0xa7ec4 @0x881c4, 1482 reachable sites), op25 eye-play banners 1563/1564/1571/1572 + shared 1572 (LoadEyePlay @0x80fbc @0x8b22c, 36 reachable sites, banks 26/86), op75 event-icon thumbs 2196 (SetIconImg @0x8024c, 35/35 reachable sites), op117 collect-popup icon 2124 (SetCollectPopup @0x95d6c kind-1, 69/80 reachable sites), frame-init map sliver 2123 (LoadMapSetBack @0x94b30, def 2135) and title-boot plates 2128 (SetState state-20 @0xcd224) are staged as the 35-record cg.json group (166 children) with byte-equal decodeChildToRgba expansion. Paint sites: EvtSpr draw fn @0x811ac (@0x81328/@0x813bc via SP_DrawSprite_Res @0xca404 from @0x8a6b8), eye-play draw fn @0x819e8 (@0x81aa8 via SP_DrawSpriteEff @0xc9f2c from @0x8a730), focus cell +0x2ce at PostRender @0x8a544, scroll via TickMovie-92 @0x87194 / Camera::IsEffOn @0xa79c4, icon loop @0x8000c (via @0x7ffcc) blitting the evmgr+0x798 group via @0x9ad80/@0x9e6d4, popup kind-1 arm @0x95968 blitting child 1 of obj+0x130 via @0x9ad80/@0x9e63c, map thunk @0x94b0c (-> @0xca93c -> @0xca8d4 -> @0x9e838) plus mode-3 @0x94a64 (-> @0xca404) reading gameframe+0x138, title state-20 @0xce01c and state-6 @0xcdcd4 arms re-reading obj+0xc4 via @0x9ad80/@0x9e7a8. Staging binds pixels; the effect renderer that draws them is still open (staging alone renders nothing).',
      'UNKNOWN-large-cg-7: seven large-CG containers have no reachable loader (1496 zero-loader corpus-wide; 1504/1513/1514/1516/1517/1518 reachable-token bytes at unreachable-only sites) and stay unreferenced — named and left alone, not chased this session.',
    ],
  };
  const manifestJson = `${JSON.stringify(manifestDoc)}\n`;
  writeFileSync(join(imgDir, 'manifest.json'), manifestJson, 'utf8');
  stagedTotal += Buffer.byteLength(manifestJson, 'utf8');
  console.log(`rop4-stage: images/ staged (${containers}/742 containers, ${containerChildren}/2713 children + ${rawSingles}/168 raw = ${totalChildren}/2881 exact-EOF)`);
  console.log(`rop4-stage: images/ coverage ${servedChildren + unreferencedChildren}/${totalChildren} (${servedChildren} served in ${servedNames.size} records: 823 scene/bank + ${uiChildren} UI + ${cgChildren} CG, ${unreferencedChildren} unreferenced in ${unreferenced.length} records)`);
  console.log(`rop4-stage: images/ UI group ${(uiPayloadBytes / 1024).toFixed(1)} KB (${uiNames.length} assets + ui.json); CG group ${(cgPayloadBytes / 1024).toFixed(1)} KB (${cgNames.length} assets + cg.json); first-room scene 0 still ${(payloadOf(0).bytes / 1024).toFixed(1)} KB`);
  console.log(`rop4-stage: images/ total ${(stagedTotal / 1048576).toFixed(2)} MB; per-scene min ${(payloads[0].bytes / 1024).toFixed(1)} KB / median ${(median.bytes / 1024).toFixed(1)} KB / max ${(payloads[payloads.length - 1].bytes / 1024).toFixed(1)} KB; first-room scene 0 ${(payloadOf(0).bytes / 1024).toFixed(1)} KB`);
  console.log(`rop4-stage: images/ banks ${bankGroups.length}/138; per-bank min ${(bankPayloads[0].bytes / 1024).toFixed(1)} KB / median ${(bankMedian.bytes / 1024).toFixed(1)} KB / max ${(bankPayloads[bankPayloads.length - 1].bytes / 1024).toFixed(1)} KB; bank 459 ${(bankPayloadOf(459).bytes / 1024).toFixed(1)} KB`);
}

/** Sprite-definition family: `df1527`..`df1562` (36 records) staged as raw
 *  byte assets, each sha-verified against the analysis manifest (readRecord)
 *  AND proven exact-EOF through the committed `parseRoP4SpriteDef` before it
 *  is served. A def whose walk does not consume the record exactly fails the
 *  stage — never ships a truncated table the renderer would misplace off. */
function stageDefs(byName) {
  const dir = join(DEST, 'defs');
  mkdirSync(dir, { recursive: true });
  const rows = [];
  let totalRaw = 0;
  let exact = 0;
  for (let id = ROP4_SPRITEDEF_LO; id <= ROP4_SPRITEDEF_HI; id += 1) {
    const name = `df${id}_0`;
    const { rec, bytes } = readRecord(byName, name);
    const def = parseRoP4SpriteDef(bytes); // throws naming the offset on short/inconsistent bytes
    if (def.exactEof !== true || def.consumed !== bytes.length) {
      throw new Error(`rop4-stage: def ${name} not exact-EOF (${def.consumed}/${bytes.length})`);
    }
    exact += 1;
    const presentable = spriteDefPresentableFrame(def, 0);
    const doc = {
      format: SPRITEDEF_ASSET_FORMAT,
      asset: name,
      record: { index: rec.index, hash: rec.hash, size: rec.size, sha256: rec.sha256 },
      kind: 'sprite-def',
      framing: 'raw sprite-definition resource bytes, exact-EOF via src/render/rop4/spritedef.js parseRoP4SpriteDef (SP_LoadSpriteRes @0xcb094 / helper @0xcaad0; relImages + s16 extents @0xd2818 @0xca02c/@0xca03c; 6/11-byte frames @0xcad98-9c)',
      payloadB64: b64Of(bytes),
      parse: {
        relImgCount: def.relImgCount,
        relImages: [...def.relImages],
        actionCount: def.actionCount,
        consumed: def.consumed,
        exactEof: def.exactEof,
        action0ActiveSeqs: spriteDefActionActiveSeqs(def, 0),
        action0Presentable: presentable !== null,
        action0Child: presentable ? presentable.child : null,
        action0Extents: presentable ? [presentable.extentX, presentable.extentY] : null,
      },
    };
    writeFileSync(join(dir, `${name}.json`), `${JSON.stringify(doc)}\n`, 'utf8');
    totalRaw += rec.size;
    rows.push({
      name,
      index: rec.index,
      hash: rec.hash,
      size: rec.size,
      sha256: rec.sha256,
      actionCount: def.actionCount,
      exactEof: def.exactEof,
      action0Presentable: presentable !== null,
    });
  }
  if (exact !== ROP4_SPRITEDEF_COUNT) {
    throw new Error(`rop4-stage: defs exact-EOF ${exact}/${ROP4_SPRITEDEF_COUNT}`);
  }
  // QTE extra ids (ROP4_SPRITEDEF_EXTRA_IDS): the SAME per-record proof as
  // the range loop above (readRecord size+sha, parseRoP4SpriteDef exact-EOF),
  // deliberately duplicated — not refactored — so the shared loop's lines
  // stay byte-identical for the spritedef job. Census kept SEPARATE below.
  const extraRows = [];
  let extraRaw = 0;
  let extraExact = 0;
  for (const id of ROP4_SPRITEDEF_EXTRA_IDS) {
    const name = `df${id}_0`;
    const { rec, bytes } = readRecord(byName, name);
    const def = parseRoP4SpriteDef(bytes); // throws naming the offset on short/inconsistent bytes
    if (def.exactEof !== true || def.consumed !== bytes.length) {
      throw new Error(`rop4-stage: def ${name} not exact-EOF (${def.consumed}/${bytes.length})`);
    }
    extraExact += 1;
    const presentable = spriteDefPresentableFrame(def, 0);
    const doc = {
      format: SPRITEDEF_ASSET_FORMAT,
      asset: name,
      record: { index: rec.index, hash: rec.hash, size: rec.size, sha256: rec.sha256 },
      kind: 'sprite-def',
      framing: 'raw sprite-definition resource bytes, exact-EOF via src/render/rop4/spritedef.js parseRoP4SpriteDef (SP_LoadSpriteRes @0xcb094 / helper @0xcaad0; relImages + s16 extents @0xd2818 @0xca02c/@0xca03c; 6/11-byte frames @0xcad98-9c)',
      payloadB64: b64Of(bytes),
      parse: {
        relImgCount: def.relImgCount,
        relImages: [...def.relImages],
        actionCount: def.actionCount,
        consumed: def.consumed,
        exactEof: def.exactEof,
        action0ActiveSeqs: spriteDefActionActiveSeqs(def, 0),
        action0Presentable: presentable !== null,
        action0Child: presentable ? presentable.child : null,
        action0Extents: presentable ? [presentable.extentX, presentable.extentY] : null,
      },
    };
    writeFileSync(join(dir, `${name}.json`), `${JSON.stringify(doc)}\n`, 'utf8');
    extraRaw += rec.size;
    extraRows.push({
      name,
      index: rec.index,
      hash: rec.hash,
      size: rec.size,
      sha256: rec.sha256,
      actionCount: def.actionCount,
      exactEof: def.exactEof,
      action0Presentable: presentable !== null,
    });
  }
  if (extraExact !== ROP4_SPRITEDEF_EXTRA_IDS.length) {
    throw new Error(`rop4-stage: defs extra exact-EOF ${extraExact}/${ROP4_SPRITEDEF_EXTRA_IDS.length}`);
  }
  // Timer-HUD sprite def (timer-hud build): same per-record proof as above,
  // kept in its OWN manifest section so neither the pinned 36-range census nor
  // the qte `extra` section (ids [2180], count 1, 74,898 B — pinned by
  // tests/rop4-qte-wired.test.js) moves.
  const timerRows = [];
  let timerRaw = 0;
  let timerExact = 0;
  for (const id of ROP4_SPRITEDEF_TIMER_IDS) {
    const name = `df${id}_0`;
    const { rec, bytes } = readRecord(byName, name);
    const def = parseRoP4SpriteDef(bytes); // throws naming the offset on short/inconsistent bytes
    if (def.exactEof !== true || def.consumed !== bytes.length) {
      throw new Error(`rop4-stage: def ${name} not exact-EOF (${def.consumed}/${bytes.length})`);
    }
    timerExact += 1;
    const presentable = spriteDefPresentableFrame(def, 0);
    const doc = {
      format: SPRITEDEF_ASSET_FORMAT,
      asset: name,
      record: { index: rec.index, hash: rec.hash, size: rec.size, sha256: rec.sha256 },
      kind: 'sprite-def',
      framing: 'raw sprite-definition resource bytes, exact-EOF via src/render/rop4/spritedef.js parseRoP4SpriteDef (SP_LoadSpriteRes @0xcb094 / helper @0xcaad0; relImages + s16 extents @0xd2818 @0xca02c/@0xca03c; 6/11-byte frames @0xcad98-9c)',
      payloadB64: b64Of(bytes),
      parse: {
        relImgCount: def.relImgCount,
        relImages: [...def.relImages],
        actionCount: def.actionCount,
        consumed: def.consumed,
        exactEof: def.exactEof,
        action0ActiveSeqs: spriteDefActionActiveSeqs(def, 0),
        action0Presentable: presentable !== null,
        action0Child: presentable ? presentable.child : null,
        action0Extents: presentable ? [presentable.extentX, presentable.extentY] : null,
      },
    };
    writeFileSync(join(dir, `${name}.json`), `${JSON.stringify(doc)}\n`, 'utf8');
    timerRaw += rec.size;
    timerRows.push({
      name,
      index: rec.index,
      hash: rec.hash,
      size: rec.size,
      sha256: rec.sha256,
      actionCount: def.actionCount,
      exactEof: def.exactEof,
      action0Presentable: presentable !== null,
    });
  }
  if (timerExact !== ROP4_SPRITEDEF_TIMER_IDS.length) {
    throw new Error(`rop4-stage: defs timer exact-EOF ${timerExact}/${ROP4_SPRITEDEF_TIMER_IDS.length}`);
  }
  // Cursor sprite definitions (Cursor::LoadRes @0x60508): hand 1879, foot 1880, effect 1881
  const cursorRows = [];
  let cursorRaw = 0;
  let cursorExact = 0;
  for (const id of ROP4_SPRITEDEF_CURSOR_IDS) {
    const name = `df${id}_0`;
    const { rec, bytes } = readRecord(byName, name);
    const def = parseRoP4SpriteDef(bytes);
    if (def.exactEof !== true || def.consumed !== bytes.length) {
      throw new Error(`rop4-stage: def ${name} not exact-EOF (${def.consumed}/${bytes.length})`);
    }
    cursorExact += 1;
    const presentable = spriteDefPresentableFrame(def, 0);
    const doc = {
      format: SPRITEDEF_ASSET_FORMAT,
      asset: name,
      record: { index: rec.index, hash: rec.hash, size: rec.size, sha256: rec.sha256 },
      kind: 'sprite-def',
      framing: 'raw sprite-definition resource bytes, exact-EOF via src/render/rop4/spritedef.js parseRoP4SpriteDef (Cursor::LoadRes @0x60508; relImages + s16 extents @0xd2818; 6/11-byte frames @0xcad98-9c)',
      payloadB64: b64Of(bytes),
      parse: {
        relImgCount: def.relImgCount,
        relImages: [...def.relImages],
        actionCount: def.actionCount,
        consumed: def.consumed,
        exactEof: def.exactEof,
        action0ActiveSeqs: spriteDefActionActiveSeqs(def, 0),
        action0Presentable: presentable !== null,
        action0Child: presentable ? presentable.child : null,
        action0Extents: presentable ? [presentable.extentX, presentable.extentY] : null,
      },
    };
    writeFileSync(join(dir, `${name}.json`), `${JSON.stringify(doc)}\n`, 'utf8');
    cursorRaw += rec.size;
    cursorRows.push({
      name,
      index: rec.index,
      hash: rec.hash,
      size: rec.size,
      sha256: rec.sha256,
      actionCount: def.actionCount,
      exactEof: def.exactEof,
      action0Presentable: presentable !== null,
    });
  }
  if (cursorExact !== ROP4_SPRITEDEF_CURSOR_IDS.length) {
    throw new Error(`rop4-stage: defs cursor exact-EOF ${cursorExact}/${ROP4_SPRITEDEF_CURSOR_IDS.length}`);
  }
  const manifest = {
    format: SPRITEDEF_MANIFEST_FORMAT,
    sourceApkSha256: '7f4f70224e61d4ade79cb2a0e86602cce3b77d3993484e8a89f97d01c53c6d78',
    loader: 'SP_LoadSpriteRes @0xcb094 / SP_LoadSpriteRes_helper @0xcaad0 (LoadEvtSpr def 1527+t0 @0x81178, LoadFocusLine def 1529 @0x810ec, SetEffScroll def 1531 @0xa7fa0); decode .analysis/rop4/spec-content/spritedef.md; parse src/render/rop4/spritedef.js',
    defRange: [ROP4_SPRITEDEF_LO, ROP4_SPRITEDEF_HI],
    count: rows.length,
    totalRawBytes: totalRaw,
    exactEof: `${exact}/${ROP4_SPRITEDEF_COUNT}`,
    verifyMethod: 'scripts/rop4-stage.mjs: readRecord (dump size + sha256 == analysis manifest) then parseRoP4SpriteDef exact-EOF per record; raw bytes served as base64 (payloadB64) so a load re-verifies the record AND re-parses (a byte-exact codec proves nothing about what is handed to it)',
    records: rows,
    extra: {
      loader: 'QTE::init @0xc56d0-@0xc56ec def 2180 + image base 2174 via SP_LoadSpriteRes @0xcb094; decode .analysis/rop4/spec-content/qte-build.md §1.2; parse src/render/rop4/spritedef.js',
      ids: [...ROP4_SPRITEDEF_EXTRA_IDS],
      count: extraRows.length,
      totalRawBytes: extraRaw,
      exactEof: `${extraExact}/${ROP4_SPRITEDEF_EXTRA_IDS.length}`,
      verifyMethod: 'same per-record proof as the range census (readRecord size+sha, parseRoP4SpriteDef exact-EOF); listed separately so the pinned 36-range census never moves — move-back means: delete this section + defs/df2180_0.json',
      records: extraRows,
    },
    timerSprite: {
      loader: 'GameData::TimerOn @0x92964 SP_LoadSpriteRes @0xcb094 (def r2 = mov #0x850 @0x929fc + add #5 @0x92a10 = 0x855 = 2133; image base r3 = mov #0x840 @0x92a04 + add #7 @0x92a14 = 0x847 = 2119) drawn by GameData::DrawTimer @0x92214 at (W/2-48, 1) over the df2120_0 8-glyph MM:SS.CC readout; parse src/render/rop4/spritedef.js',
      ids: [...ROP4_SPRITEDEF_TIMER_IDS],
      count: timerRows.length,
      totalRawBytes: timerRaw,
      exactEof: `${timerExact}/${ROP4_SPRITEDEF_TIMER_IDS.length}`,
      verifyMethod: 'same per-record proof as the range census (readRecord size+sha, parseRoP4SpriteDef exact-EOF); listed separately so neither the 36-range census nor the qte extra section moves — move-back means: delete this section + defs/df2133_0.json, and the timer HUD loses its def-derived frame (falls back to the raw image child)',
      records: timerRows,
    },
    cursorSprite: {
      loader: 'Cursor::LoadRes @0x60508 SP_LoadSpriteRes @0xcb094 (hand def 1879 / img 1876, foot def 1880 / img 1877, effect def 1881 / img 1878); parse src/render/rop4/spritedef.js',
      ids: [...ROP4_SPRITEDEF_CURSOR_IDS],
      count: cursorRows.length,
      totalRawBytes: cursorRaw,
      exactEof: `${cursorExact}/${ROP4_SPRITEDEF_CURSOR_IDS.length}`,
      verifyMethod: 'same per-record proof as the range census (readRecord size+sha, parseRoP4SpriteDef exact-EOF); listed separately so neither the 36-range census nor the qte/timer sections move — move-back means: delete this section + defs/df1879_0.json/df1880_0.json/df1881_0.json',
      records: cursorRows,
    },
  };
  writeFileSync(join(dir, 'manifest.json'), `${JSON.stringify(manifest)}\n`, 'utf8');
  console.log(`rop4-stage: defs/ staged (${rows.length}/${ROP4_SPRITEDEF_COUNT} sprite-definition resources + ${extraRows.length} extra + ${timerRows.length} timer + ${cursorRows.length} cursor,`
    + ` ${totalRaw} + ${extraRaw} + ${timerRaw} + ${cursorRaw} raw bytes, ${exact}/${ROP4_SPRITEDEF_COUNT} + ${extraExact}/${ROP4_SPRITEDEF_EXTRA_IDS.length} + ${timerExact}/${ROP4_SPRITEDEF_TIMER_IDS.length} + ${cursorExact}/${ROP4_SPRITEDEF_CURSOR_IDS.length} exact-EOF via spritedef.js)`);
}

/** Minimap map-table family (RoP4 minimap-build job): the two CSV records
 *  `df1591_0` (Table 9 — 75 rooms, marker slots) and `df1592_0` (Table 10 —
 *  94 goal texts), staged as raw BYTE assets the way `stageDefs` serves the
 *  sprite-def family: readRecord (dump size + sha256 == analysis manifest),
 *  then proven exact-EOF through the committed readers
 *  `parseRoP4MapTable9`/`parseRoP4MapTable10` (src/game/rop4/minimap4.js —
 *  MiniMap::Init @0xb47b8 / PostRender @0xb4368 shape) BEFORE anything is
 *  served. Raw bytes ride as base64 (`payloadB64`) so a load re-verifies the
 *  record AND re-parses. The content.json catalog rows stay as they are;
 *  the minimap reads the reader-named tables through these records. */
const MAPTABLE_ASSET_FORMAT = 'roomofprey4-maptable-asset-v1';
const MAPTABLE_MANIFEST_FORMAT = 'roomofprey4-maptable-manifest-v1';

function stageMapTables(byName) {
  const dir = join(DEST, 'data');
  mkdirSync(dir, { recursive: true });
  const families = [
    {
      name: ROP4_MAP_TABLE9.record,
      parse: parseRoP4MapTable9,
      table: ROP4_MAP_TABLE9,
      framing: 'raw CSVData::Set_Room record bytes: s16 row count @0 + 75 variable rows [u8 mapId][u8 nameLen][CP949 roomName][s16 markerX][s16 markerY]; RAM rows are pitch 12 (`mov ip,#0xc @0xb47d0`) at [pCSVData+0x3c] with +0x00 mapId (ldrb @0xb47f4), +0x04 room name, +0x08 markerX (`cmn r3,#1 @0xb45c8` -1 guard), +0x0a markerY',
    },
    {
      name: ROP4_MAP_TABLE10.record,
      parse: parseRoP4MapTable10,
      table: ROP4_MAP_TABLE10,
      framing: 'raw CSVData::Set_Goal record bytes: s16 row count @0 + 94 variable rows [u8 titleLen][CP949 mapTitle][u8 descLen][CP949 mapDesc]; RAM rows are pitch 8 (`lsl #3 @0x4e6e0`) at [pCSVData+0x38], indexed by saveByte4 (gd+0x187E, op113); readers @0xb4480 (title) / @0xb4518 (desc)',
    },
  ];
  const rows = [];
  for (const f of families) {
    const { rec, bytes } = readRecord(byName, f.name);
    const parsed = f.parse(bytes); // throws naming the record/offset on a short or trailing record
    if (parsed.exactEof !== true || parsed.consumed !== bytes.length) {
      throw new Error(`rop4-stage: map table ${f.name} not exact-EOF (${parsed.consumed}/${bytes.length})`);
    }
    if (parsed.rows.length !== f.table.rowCount) {
      throw new Error(`rop4-stage: map table ${f.name} rows ${parsed.rows.length}/${f.table.rowCount}`);
    }
    const doc = {
      format: MAPTABLE_ASSET_FORMAT,
      asset: f.name,
      record: { index: rec.index, hash: rec.hash, size: rec.size, sha256: rec.sha256 },
      kind: 'csv-map-table',
      setter: f.table.setter,
      csvGroup: f.table.csvGroup,
      ramSlot: f.table.ramSlot,
      ramPitch: f.table.ramPitch,
      fields: f.table.fields,
      framing: f.framing,
      payloadB64: b64Of(bytes),
      parse: {
        headerCount: parsed.headerCount,
        rows: parsed.rows.length,
        consumed: parsed.consumed,
        exactEof: parsed.exactEof,
        firstRow: JSON.parse(JSON.stringify(parsed.rows[0])),
        lastRow: JSON.parse(JSON.stringify(parsed.rows[parsed.rows.length - 1])),
      },
    };
    writeFileSync(join(dir, `${f.name}.json`), `${JSON.stringify(doc)}\n`, 'utf8');
    rows.push({
      name: f.name,
      index: rec.index,
      hash: rec.hash,
      size: rec.size,
      sha256: rec.sha256,
      rows: parsed.rows.length,
      exactEof: parsed.exactEof,
    });
  }
  const manifest = {
    format: MAPTABLE_MANIFEST_FORMAT,
    sourceApkSha256: '7f4f70224e61d4ade79cb2a0e86602cce3b77d3993484e8a89f97d01c53c6d78',
    loader: 'CSVData::LoadCsvData(9|10) @0x4f8bc (jump table base 0x4f904: slot 9 @0x4f928 -> parser @0x4e794, slot 10 @0x4f92c -> parser @0x4e6bc); consumed by MiniMap::Init @0xb47b8 + PostRender @0xb4368; parse src/game/rop4/minimap4.js',
    records: rows,
    verifyMethod: 'scripts/rop4-stage.mjs: readRecord (dump size + sha256 == analysis manifest) then parseRoP4MapTable9/10 exact-EOF per record; raw bytes served as base64 (payloadB64) so a load re-verifies the record AND re-parses',
  };
  writeFileSync(join(dir, 'manifest.json'), `${JSON.stringify(manifest)}\n`, 'utf8');
  console.log(`rop4-stage: data/ staged (${rows.length}/2 minimap CSV tables, exact-EOF via minimap4.js)`);
}

/** UI string-bank family (RoP4 system-menu-build job): the `t_ko` record
 *  (index 2205) is the ONE native string bank (`SDKUtils::getString @0x77748`)
 *  the Save (2,28) and Help (2,25) frames read: Help headers GetText(0x6a+p)
 *  / bodies GetText(0x7c+p) (@0x9f2c0/@0x9f368 -> strings 106..140), the empty
 *  slot line GetText(0x23) (@0xc86e8), the menu-lock texts GetText(0xc)/
 *  GetText(0x15) (@0x9529c/@0x952e8) and the overwrite 예/아니오 labels
 *  (strings 31/32). Staged as the DECODED flat string list the same way
 *  `stageTextbanks` serves the script banks: readRecord (size + sha256 ==
 *  analysis manifest) then the committed `decodeTextBank` (src/render/rop4/
 *  font.js) — UTF-16BE block-chained, exact-EOF — so the Help/Save renderers
 *  serve REAL text by id and fail nothing closed. The t_en (index 2204)
 *  sibling is Latin-only and unused by these frames (credits.js reads it
 *  directly); not staged here. */
const TEXTBANK_ASSET_FORMAT = 'roomofprey4-textbank-asset-v1';

function stageUiStringBank(byName) {
  const dir = join(DEST, 'data');
  mkdirSync(dir, { recursive: true });
  const { rec, bytes } = readRecord(byName, 't_ko');
  const d = decodeTextBank(bytes, { name: 't_ko', encoding: 'utf16be' });
  if (d.exactEof !== true || d.byteLength !== bytes.length) {
    throw new Error('rop4-stage: t_ko string bank not exact-EOF');
  }
  // The frames index by GetText id; every id they touch must be a served string.
  const need = [0xc, 0x10, 0x1f, 0x20, 0x23, 0x6a, 0x7c, 0x7c + 16];
  for (const id of need) {
    const s = d.strings[id];
    if (typeof s !== 'string' || s.length === 0) {
      throw new Error(`rop4-stage: t_ko string ${id} (0x${id.toString(16)}) missing — Save/Help frames index it`);
    }
  }
  const doc = {
    format: TEXTBANK_ASSET_FORMAT,
    asset: 't_ko',
    kind: 'ui-string-bank',
    record: { index: rec.index, hash: rec.hash, size: rec.size, sha256: rec.sha256 },
    reader: 'SDKUtils::getString @0x77748 (GetText)',
    encoding: 'utf16be',
    framing: d.blocks.map((b) => ({ offset: b.offset, count: b.count })),
    stringCount: d.strings.length,
    exactEof: d.exactEof,
    consumers: [
      'Help (2,25): headers GetText(0x6a+page) @0x9f2c0/@0x9f2c4, bodies GetText(0x7c+page) @0x9f368/@0x9f36c (strings 106..140)',
      'Save (2,28): empty-slot line GetText(0x23) @0xc86e8, unbought line GetText(0x10), overwrite 예/아니오 @0x9f2c0-leg strings 31/32',
      'SetMenuLockPop @0x95228: GetText(0xc) @0x952e8 (generic) / GetText(0x15) @0x9529c (save)',
    ],
    strings: d.strings.map((s) => (typeof s === 'string' ? s : '')),
  };
  writeFileSync(join(dir, 't_ko.json'), `${JSON.stringify(doc)}\n`, 'utf8');
  console.log(`rop4-stage: data/ staged (1 UI string bank t_ko, ${d.strings.length} strings, exact-EOF via font.js)`);
}

function main() {
  if (!existsSync(ANALYSIS_MANIFEST)) {
    console.error(`rop4-stage: source corpus missing at ${ANALYSIS_MANIFEST}`);
    process.exit(2);
  }  if (!existsSync(R4REC)) {
    console.error(`rop4-stage: record dumps missing at ${R4REC}`);
    process.exit(2);
  }
  const analysis = JSON.parse(readFileSync(ANALYSIS_MANIFEST, 'utf8'));
  if (!Array.isArray(analysis.records) || analysis.records.length !== 2206) {
    throw new Error(`rop4-stage: manifest holds ${analysis.records?.length ?? 0}/2206 records`);
  }
  const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));
  mkdirSync(DEST, { recursive: true });
  mkdirSync(join(DEST, 'audio'), { recursive: true });

  stageManifest(analysis);
  stageScenario();
  stageMaps(byName);
  stageContent(byName);
  stageTextbanks(byName);
  stageAudio(byName);
  stageFont(byName);
  stageImages(byName);
  stageDefs(byName);
  stageMapTables(byName);
  stageUiStringBank(byName);

  let total = 0;
  const parts = [];
  const walk = (dir, prefix) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      const st = statSync(full);
      if (st.isDirectory()) walk(full, `${prefix}${entry}/`);
      else {
        total += st.size;
        parts.push([`${prefix}${entry}`, st.size]);
      }
    }
  };
  walk(DEST, '');
  parts.sort((a, b) => b[1] - a[1]);
  console.log(`rop4-stage: staged public/assets4 total ${(total / 1048576).toFixed(2)} MB`);
  for (const [name, size] of parts) console.log(`  ${(size / 1024).toFixed(1).padStart(9)} KB  ${name}`);
}

main();
