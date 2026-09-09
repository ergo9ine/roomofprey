/** RoP4 served-pack proofs: every staged byte round-trips to its source.
 *
 * Proves `public/assets4/` (written by `scripts/rop4-stage.mjs`) against the
 * SOURCES, never against itself: raw VFS record dumps under
 * `.analysis/rop4/analysis/records/` (size + sha256 = the analysis
 * manifest) decoded through the committed decoders. A missing raw record,
 * a sha drift, or a count mismatch is a FAILURE, never a skip.
 *
 * Covers (N/N tallies are measured here, not quoted from a plan):
 * - manifest: 2206/2206 records carried, 87/87 audio media refs rewritten
 *   to `/assets4/`, every staged ogg on disk with manifest sha256.
 * - scenario: 172/172 scenes + 139/139 banks join; func walk 5320/5320 and
 *   cond walk 3894/3894 exact; EVERY bank re-sliced from its raw record —
 *   staged widths/map bytes/counts/lengths/chunk hex rebuild the raw VFS
 *   bytes exactly (B band, which has no committed raw parser); the 139
 *   C-band banks additionally byte-regenerate through `decodeRoP4TextBank`.
 * - maps: 172/172 A-band files re-decode byte-identical through
 *   `decodeRoP4MapFile`.
 * - content / textbanks / audio: staged data == fresh decode through the
 *   committed builders (counts 13 catalogs, 139 banks, 87 tracks).
 * - font: MXFont 1683/1684 audit scalars == decoder measurements;
 *   font-glyphs payloads == raw face bytes.
 * - funnel: with the banks staged, scenes 0 -> 48 -> 163 run through the
 *   registered pack's loaders (join, map, bg image, draw list, dialogue,
 *   tap resolution, op80 edges); the first fail-closed op per scene is
 *   named — op34/38/43/59/60 were already fail-closed, and this names what
 *   the funnel actually meets first (op114/op19/op22).
 *
 * Reads only: raw dumps, the analysis manifest, staged public/assets4.
 * Never opens an image (pixel evidence is structured numbers only).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  loadRoP4Scenario,
  walkBankFunctions,
  walkBankConditions,
  backgroundAssetName,
  SCENE_ASSET_BASE_ROP4,
} from '../src/game/rop4/scenario.js';
import { decodeRoP4MapFile } from '../src/game/rop4/scene4.js';
import { doorsOf, zonesOf, colAniOf, findOp80Targets } from '../src/game/rop4/mapfile4.js';
import { buildRoP4RoomDrawList } from '../src/render/rop4/scene.js';
import { decodeChild, decodeContainer } from '../src/render/rop4/image-codec.js';
import {
  decodeRoP4Catalog,
  buildRoP4Content,
  ROP4_MERGE_PHYSICAL_ROWS,
  ROP4_EXPECTED_HEADER,
  ROP4_CSV_ASSET_BASE,
} from '../src/resources/rop4/catalogs4.js';
import {
  decodeRoP4TextBank,
  buildRoP4TextBanks,
  cBandAssetName,
  decodeCP949,
  ROP4_C_BAND_LO,
  ROP4_C_BAND_HI,
} from '../src/resources/rop4/textbanks.js';
import {
  decodeRoP4AudioRecord,
  buildRoP4AudioManifest,
  ROP4_AUDIO_FIRST_ASSET,
  ROP4_AUDIO_LAST_ASSET,
  ROP4_AUDIO_COUNT,
} from '../src/resources/rop4/audio.js';
import { decodeMXFontFace, decodeMXFontPair } from '../src/render/rop4/mxfont.js';
import { tapAction4 } from '../src/game/rop4/input4.js';
import { reachableTransitions } from '../src/game/rop4/events4.js';
import { evalScene0Entry } from '../src/game/rop4/titleflow.js';
import { ROP4_FUNCTION_ROUTES } from '../src/game/rop4/vm-rop4.js';
import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';
import { parseRoP4Markup } from '../src/render/rop4/markup.js';
import { layoutRoP4Dialogue } from '../src/render/rop4/dialogue.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const A4 = path.join(ROOT, 'public', 'assets4');

assert.ok(fs.existsSync(R4MAN), 'RoP4 manifest absent although the corpus is declared present');
assert.ok(fs.existsSync(R4REC), 'RoP4 records dir absent although the corpus is declared present');
const analysis = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
assert.equal(analysis.records.length, 2206, 'manifest holds all 2,206 records');
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const hexToBytes = (hex) => Uint8Array.from(Buffer.from(hex, 'hex'));
const bytesToHex = (u8) => Buffer.from(u8).toString('hex');

/** Raw record bytes; absence or size/sha drift is a FAILURE, never a skip. */
function readRaw(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} is not in the RoP4 manifest although the corpus declares it`);
  const file = `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`;
  const p = path.join(R4REC, file);
  assert.ok(fs.existsSync(p), `${name} dump absent although the corpus declares it`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name}: dump size matches manifest`);
  assert.equal(sha256(bytes), rec.sha256, `${name}: dump sha256 matches manifest`);
  return bytes;
}

const stagedManifest = JSON.parse(fs.readFileSync(path.join(A4, 'manifest.json'), 'utf8'));
const stagedScenario = JSON.parse(fs.readFileSync(path.join(A4, 'scenario.json'), 'utf8'));
const stagedMaps = JSON.parse(fs.readFileSync(path.join(A4, 'maps.json'), 'utf8'));

/* ------------------------------- manifest ------------------------------ */

test('rop4 assets: staged manifest carries all 2206 records with pack-local media', () => {
  assert.equal(stagedManifest.records.length, 2206, 'records 2206/2206');
  const stagedByName = new Map(stagedManifest.records.filter((r) => r.name).map((r) => [r.name, r]));
  assert.equal(stagedByName.size, 2205, 'named records 2205/2205');
  for (const rec of analysis.records) {
    const staged = stagedByName.get(rec.name);
    if (!rec.name) continue;
    assert.ok(staged, `${rec.name} carried`);
    assert.equal(staged.size, rec.size, `${rec.name} size`);
    assert.equal(staged.sha256, rec.sha256, `${rec.name} sha256`);
  }
  assert.equal((stagedManifest.audio || []).length, 87, 'audio media 87/87');
  for (const audio of stagedManifest.audio) {
    assert.ok(audio.src.startsWith('/assets4/audio/'), `${audio.name} pack-local src`);
    assert.ok(!audio.src.startsWith('/assets/audio/'), `${audio.name} provenance prefix rewritten`);
    const disk = path.join(ROOT, 'public', audio.src.slice(1));
    assert.ok(fs.existsSync(disk), `${audio.src} on disk`);
    const bytes = new Uint8Array(fs.readFileSync(disk));
    assert.equal(bytes.length, audio.size, `${audio.name} staged size`);
    assert.equal(sha256(bytes), audio.sha256, `${audio.name} staged sha256`);
  }
  assert.deepEqual(stagedManifest.images, [], 'images honestly empty (no PNG pipeline committed)');
});

/* ------------------------------- scenario ------------------------------ */

test('rop4 assets: staged scenario joins 172 scenes + 139 banks', () => {
  const scenario = loadRoP4Scenario(stagedScenario);
  assert.equal(scenario.sceneCount, 172, 'scenes 172/172');
  assert.equal(scenario.systemBankCount, 139, 'banks 139/139');
  assert.equal(scenario.byScene.size, 172);
  assert.equal(scenario.bySystem.size, 139);
});

test('rop4 assets: staged scenario walks func 5320/5320 + cond 3894/3894 exact', () => {
  const scenario = loadRoP4Scenario(stagedScenario);
  let func = 0;
  let cond = 0;
  const all = [...scenario.byScene.values(), ...scenario.bySystem.values()];
  assert.equal(all.length, 311, 'banks 311/311');
  for (const bank of all) {
    const fr = walkBankFunctions(bank);
    const cr = walkBankConditions(bank);
    assert.deepEqual(fr.failures, [], `bank ${bank.id} func failures`);
    assert.deepEqual(cr.failures, [], `bank ${bank.id} cond failures`);
    assert.equal(fr.exact, fr.total, `bank ${bank.id} func exact`);
    assert.equal(cr.exact, cr.total, `bank ${bank.id} cond exact`);
    func += fr.total;
    cond += cr.total;
  }
  assert.equal(func, 5320, 'func 5320/5320');
  assert.equal(cond, 3894, 'cond 3894/3894');
});

/** Chunk wire lengths + payload bytes of one staged bank (the committed framing:
 *  [u8 count][lengths: u8 for width 0|1, u16le for width 2][chunk bytes]). */
function bankWireParts(staged, bankKey) {
  const bank = staged[bankKey];
  const wide = bank.lengthWidth === 2;
  const chunks = bank.chunks ?? bank.entries;
  assert.equal(chunks.length, bank.count, `${bankKey} count`);
  const lenBytes = [];
  for (const ch of chunks) {
    const wire = hexToBytes(ch.hex);
    assert.equal(wire.length, ch.length ?? ch.byteLength, `${bankKey}#${ch.id} staged length`);
    if (wide) lenBytes.push(wire.length & 0xff, (wire.length >> 8) & 0xff);
    else {
      assert.ok(wire.length <= 0xff, `${bankKey}#${ch.id} u8 length fits`);
      lenBytes.push(wire.length);
    }
  }
  return lenBytes;
}

test('rop4 assets: every staged bank re-slices its raw VFS record exactly', () => {
  const scenario = loadRoP4Scenario(stagedScenario);
  const all = [...scenario.byScene.entries()].map(([id, s]) => ({ id, assetId: SCENE_ASSET_BASE_ROP4 + id, s }))
    .concat([...scenario.bySystem.entries()].map(([id, s]) => ({ id, assetId: s.assetId, s })));
  assert.equal(all.length, 311, 'banks 311/311');
  let checked = 0;
  for (const { id, assetId, s } of all) {
    const raw = readRaw(`df${assetId}_0`);
    assert.equal(raw.length, s.byteLength, `bank ${assetId}: raw length == staged byteLength`);
    assert.deepEqual([raw[0], raw[1], raw[2]], s.header.widths, `bank ${assetId}: widths == raw[0..2]`);
    assert.deepEqual(
      [raw[3], raw[4], raw[5] > 127 ? raw[5] - 256 : raw[5], raw[6] > 127 ? raw[6] - 256 : raw[6]],
      [s.header.mapFile, s.header.bgm, s.header.entry, s.header.bg],
      `bank ${assetId}: map record == raw[3..6]`,
    );
    // Rebuild raw[7:] from staged banks and demand byte equality.
    let cursor = 7;
    for (const bankKey of ['conditions', 'functions', 'strings']) {
      const lenBytes = bankWireParts(s, bankKey);
      const bank = s[bankKey];
      const chunks = bank.chunks ?? bank.entries;
      assert.equal(raw[cursor], bank.count, `bank ${assetId} ${bankKey} count byte`);
      cursor += 1;
      const width = bank.lengthWidth;
      for (let i = 0; i < chunks.length; i += 1) {
        if (width === 2) {
          const len = raw[cursor] | (raw[cursor + 1] << 8);
          assert.equal(len, lenBytes[i * 2] | (lenBytes[i * 2 + 1] << 8), `bank ${assetId} ${bankKey}#${i} u16 length`);
          cursor += 2;
        } else {
          assert.equal(raw[cursor], lenBytes[i], `bank ${assetId} ${bankKey}#${i} u8 length`);
          cursor += 1;
        }
      }
      for (const ch of chunks) {
        const wire = hexToBytes(ch.hex);
        assert.equal(ch.position, cursor, `bank ${assetId} ${bankKey}#${ch.id} position`);
        assert.deepEqual(bytesToHex(raw.subarray(cursor, cursor + wire.length)), ch.hex,
          `bank ${assetId} ${bankKey}#${ch.id} bytes == raw slice`);
        cursor += wire.length;
      }
    }
    assert.equal(cursor, raw.length, `bank ${assetId}: staged banks consume the raw record exactly`);
    assert.equal(s.consumedBytes, s.byteLength, `bank ${assetId}: exact EOF`);
    void id;
    checked += 1;
  }
  assert.equal(checked, 311, 're-sliced banks 311/311');
});

test('rop4 assets: 139/139 C-band banks byte-regenerate through decodeRoP4TextBank', () => {
  const scenario = loadRoP4Scenario(stagedScenario);
  assert.equal(scenario.bySystem.size, 139);
  for (let assetId = ROP4_C_BAND_LO; assetId <= ROP4_C_BAND_HI; assetId += 1) {
    const fresh = decodeRoP4TextBank(readRaw(cBandAssetName(assetId)), assetId);
    const staged = scenario.bySystem.get(assetId);
    assert.ok(staged, `system bank ${assetId} staged`);
    assert.deepEqual(staged.header, fresh.header, `df${assetId} header`);
    for (const bankKey of ['conditions', 'functions']) {
      assert.equal(staged[bankKey].count, fresh[bankKey].count, `df${assetId} ${bankKey} count`);
      assert.deepEqual(staged[bankKey].chunks, fresh[bankKey].chunks, `df${assetId} ${bankKey} chunks`);
    }
    assert.equal(staged.strings.count, fresh.strings.count, `df${assetId} text count`);
    for (let i = 0; i < fresh.strings.entries.length; i += 1) {
      assert.equal(staged.strings.entries[i].hex, fresh.strings.entries[i].hex, `df${assetId} text#${i} wire`);
      assert.equal(staged.strings.entries[i].text, fresh.strings.entries[i].text, `df${assetId} text#${i} CP949`);
    }
  }
});

test('rop4 assets: staged scene strings are strict-CP949 NUL-terminated wire', () => {
  const scenario = loadRoP4Scenario(stagedScenario);
  let checked = 0;
  for (const [, scene] of scenario.byScene) {
    for (const e of scene.strings.entries) {
      const wire = hexToBytes(e.hex);
      assert.equal(wire[wire.length - 1], 0x00, `scene ${scene.id} text#${e.id} NUL-terminated`);
      assert.ok(!wire.subarray(0, wire.length - 1).includes(0x00), `scene ${scene.id} text#${e.id} no interior NUL`);
      assert.equal(decodeCP949(wire.subarray(0, wire.length - 1), 'probe'), e.text,
        `scene ${scene.id} text#${e.id} strict CP949`);
      checked += 1;
    }
  }
  assert.ok(checked > 4000, `scene strings checked ${checked} (>4000)`);
});

/* --------------------------------- maps -------------------------------- */

test('rop4 assets: staged maps re-decode 172/172 through decodeRoP4MapFile', () => {
  assert.equal(stagedMaps.mapCount, 172, 'maps 172/172');
  assert.equal(stagedMaps.maps.length, 172);
  for (let assetId = 0; assetId < 172; assetId += 1) {
    const entry = stagedMaps.maps[assetId];
    assert.equal(entry.assetId, assetId, `maps[${assetId}] id`);
    assert.equal(entry.name, `df${assetId}_0`);
    const raw = readRaw(entry.name);
    assert.equal(raw.length, entry.size, `${entry.name} raw length`);
    assert.equal(sha256(raw), entry.sha256, `${entry.name} raw sha`);
    const fresh = decodeRoP4MapFile(raw, { name: entry.name });
    assert.deepEqual(entry.map, JSON.parse(JSON.stringify(fresh)), `${entry.name} == fresh decode`);
    assert.equal(entry.map.exactEof, true, `${entry.name} exact EOF`);
  }
});

/* ------------------------- content / textbanks / audio ------------------ */

test('rop4 assets: staged content.json == fresh catalog decode (13/13)', () => {
  const served = JSON.parse(fs.readFileSync(path.join(A4, 'content.json'), 'utf8'));
  const decoded = [];
  for (let g = 0; g <= 12; g += 1) {
    decoded.push(decodeRoP4Catalog(readRaw(`df${ROP4_CSV_ASSET_BASE + g}_0`), g, {
      rowCount: g === 1 ? ROP4_MERGE_PHYSICAL_ROWS : ROP4_EXPECTED_HEADER[g],
    }));
  }
  assert.equal(decoded.length, 13, 'catalogs 13/13');
  for (const d of decoded) assert.equal(d.exactEof, true, `catalog ${d.group} exact EOF`);
  const fresh = buildRoP4Content(decoded);
  assert.deepEqual(served.counts, fresh.counts, 'counts == fresh decode');
  for (const k of ['items', 'recipes', 'disassembly', 'keywords', 'chars', 'profiles', 'endings',
    'timeline', 'rooms', 'goals', 'missions', 'routeSelect', 'costumes']) {
    assert.deepEqual(served[k], fresh[k], `served ${k} == fresh decode`);
  }
});

test('rop4 assets: staged textbanks.json == fresh C-band decode (139/139)', () => {
  const served = JSON.parse(fs.readFileSync(path.join(A4, 'textbanks.json'), 'utf8'));
  const decoded = [];
  for (let assetId = ROP4_C_BAND_LO; assetId <= ROP4_C_BAND_HI; assetId += 1) {
    decoded.push(decodeRoP4TextBank(readRaw(cBandAssetName(assetId)), assetId));
  }
  const fresh = buildRoP4TextBanks(decoded);
  assert.deepEqual(served.counts, fresh.counts, 'counts == fresh decode');
  assert.deepEqual(served.counts, { banks: 139, conditions: 1027, functions: 1400, strings: 4420 });
  assert.deepEqual(served.banks, fresh.banks, 'served banks == fresh decode');
});

test('rop4 assets: staged audio.json == fresh audio decode (87/87)', () => {
  const served = JSON.parse(fs.readFileSync(path.join(A4, 'audio.json'), 'utf8'));
  assert.equal(served.tracks.length, ROP4_AUDIO_COUNT, 'tracks 87/87');
  const decoded = [];
  for (let assetId = ROP4_AUDIO_FIRST_ASSET; assetId <= ROP4_AUDIO_LAST_ASSET; assetId += 1) {
    const name = `df${assetId}_0`;
    const rec = byName.get(name);
    const d = decodeRoP4AudioRecord(readRaw(name), assetId, { sha256: rec.sha256 });
    decoded.push(d);
  }
  const fresh = buildRoP4AudioManifest(decoded, {
    source: served.source,
    verification: served.verification,
    vfsByAsset: Object.fromEntries(served.tracks.map((t) => [t.assetId, t.vfs])),
  });
  assert.deepEqual(fresh.counts, served.counts, 'counts == fresh decode');
  assert.deepEqual(fresh.tracks.map((t) => t.assetId), served.tracks.map((t) => t.assetId));
  for (let i = 0; i < served.tracks.length; i += 1) {
    assert.equal(served.tracks[i].ogg.pages, fresh.tracks[i].ogg.pages, `${served.tracks[i].record} pages`);
    assert.equal(served.tracks[i].samplesTotal, fresh.tracks[i].samplesTotal, `${served.tracks[i].record} samples`);
  }
});

/* --------------------------------- font --------------------------------- */

test('rop4 assets: staged font audit == MXFont decoder measurements (2/2 faces)', () => {
  const served = JSON.parse(fs.readFileSync(path.join(A4, 'font.json'), 'utf8'));
  assert.equal(served.faces.length, 2, 'faces 2/2');
  const secondary = decodeMXFontFace(readRaw('df533_0'), { which: 'secondary', name: 'probe' });
  const primary = decodeMXFontFace(readRaw('df534_0'), { which: 'primary', name: 'probe' });
  const pair = decodeMXFontPair(readRaw('df533_0'), readRaw('df534_0'), { name: 'probe-pair' });
  assert.equal(pair.exactEof, true);
  for (const [face, rec, which] of [[secondary, byName.get('df533_0'), 'secondary'], [primary, byName.get('df534_0'), 'primary']]) {
    const staged = served.faces.find((f) => f.which === which);
    assert.ok(staged, `${which} staged`);
    assert.equal(staged.size, rec.size, `${which} size`);
    assert.equal(staged.sha256, rec.sha256, `${which} sha256`);
    assert.equal(staged.sheet.w, face.sheet.w, `${which} w`);
    assert.equal(staged.sheet.h, face.sheet.h, `${which} h`);
    assert.equal(staged.sheet.bpp, face.sheet.bpp, `${which} bpp`);
    assert.equal(staged.sheet.paletteCount, face.sheet.paletteCount, `${which} palette`);
    assert.equal(staged.byteLength, face.byteLength, `${which} bytes`);
  }
  const glyphs = JSON.parse(fs.readFileSync(path.join(A4, 'font-glyphs.json'), 'utf8'));
  assert.equal(glyphs.faces.length, 2, 'glyph faces 2/2');
  assert.equal(glyphs.faces[0].payloadHex, bytesToHex(readRaw('df533_0')), 'secondary payload == raw');
  assert.equal(glyphs.faces[1].payloadHex, bytesToHex(readRaw('df534_0')), 'primary payload == raw');
});

/* -------------------------------- funnel -------------------------------- */

function sceneFunnel(sceneId) {
  const scenario = loadRoP4Scenario(stagedScenario);
  const scene = scenario.byScene.get(sceneId);
  assert.ok(scene, `scene ${sceneId} staged`);
  const mapsByAsset = new Map(stagedMaps.maps.map((m) => [m.assetId, m]));
  const mapEntry = mapsByAsset.get(scene.header.mapFile);
  assert.ok(mapEntry, `scene ${sceneId} map file ${scene.header.mapFile} staged`);
  const mf = mapEntry.map;
  const bgName = backgroundAssetName(scene.header.bg);
  const bgRaw = readRaw(bgName);
  let bg;
  try {
    const container = decodeContainer(bgRaw, { name: bgName });
    assert.ok(container.childCount >= 1, `${bgName} has children`);
    bg = container.children[0].child;
  } catch {
    bg = decodeChild(bgRaw, { name: bgName });
  }
  const list = buildRoP4RoomDrawList({
    scene: {
      id: sceneId,
      mapFile: scene.header.mapFile,
      bgm: scene.header.bgm,
      entry: scene.header.entry,
      bg: scene.header.bg,
    },
    mapFile: mf,
    bg: { asset: bgName, w: bg.w, h: bg.h, bpp: bg.bpp },
  });
  assert.ok(list.calls.length >= 1, `scene ${sceneId} draw list non-empty`);
  assert.equal(list.calls[0].kind, 'background', `scene ${sceneId} background-first`);
  return { scene, mf, bgName, bg, list };
}

function firstFailClosed(scene) {
  for (const ch of scene.functions.chunks) {
    const bytes = hexToBytes(ch.hex);
    let p = 0;
    while (p < bytes.length) {
      const op = bytes[p];
      p += 1;
      const route = op >= 0 && op < ROP4_FUNCTION_ROUTES.length ? ROP4_FUNCTION_ROUTES[op].route : 'no-route';
      if (route !== 'run') return { chunk: ch.id, op, route, offset: p - 1 };
      p += FUNCTION_WIDTHS_ROP4[op];
    }
  }
  return null;
}

function op80Edges(scene) {
  const out = [];
  for (const ch of scene.functions.chunks) {
    for (const r of findOp80Targets(ch.hex)) out.push({ chunk: ch.id, offset: r.offset, target: r.target });
  }
  return out;
}

test('rop4 assets: funnel entry routes scene 0 -> 163 default, 48 on buy', () => {
  assert.deepEqual(evalScene0Entry({}), { scene: 163, chunk: 'F0', arm: 'default', op80: 163, hex: '5a010000000050a300' });
  assert.equal(evalScene0Entry({ buy1: true }).scene, 48);
  assert.equal(evalScene0Entry({ buy2: true }).scene, 48);
});

test('rop4 assets: funnel reaches scene 0 banks (map 26, bg df524_0 400x240)', () => {
  const { scene, mf, bg, list } = sceneFunnel(0);
  assert.deepEqual([scene.header.mapFile, scene.header.bgm, scene.header.entry, scene.header.bg], [26, 255, 0, 40]);
  assert.deepEqual([doorsOf(mf).length, zonesOf(mf).length, colAniOf(mf).length], [0, 0, 0]);
  assert.deepEqual([bg.w, bg.h, bg.bpp], [400, 240, 8]);
  assert.equal(list.calls.length, 1, 'scene 0 draws background only');
  assert.equal(scene.strings.entries.length, 21, 'scene 0 strings 21/21');
  const first = scene.strings.entries.find((e) => e.text.length > 0);
  const wire = hexToBytes(first.hex);
  const laid = layoutRoP4Dialogue(parseRoP4Markup(wire.subarray(0, wire.length - 1), 'chunk'), 'chunk');
  assert.equal(laid.pages.length, 1, 'scene 0 first text lays out to 1 page');
  assert.deepEqual(op80Edges(scene).map((e) => [e.chunk, e.target]), [[0, 163], [1, 48]],
    'scene 0 op80 edges reach 163 + 48');
  assert.deepEqual(firstFailClosed(scene), null,
    'scene 0 has no fail-closed op left (f11/op46 fell with lastops: the funnel drains)');
});

test('rop4 assets: funnel reaches scene 48 banks (buy arm, 4 strings)', () => {
  const { scene, list } = sceneFunnel(48);
  assert.deepEqual([scene.header.mapFile, scene.header.bgm, scene.header.entry, scene.header.bg], [26, 255, 0, 40]);
  assert.equal(scene.strings.entries.length, 4, 'scene 48 strings 4/4');
  assert.ok(list.calls.length >= 1);
  const edges = op80Edges(scene).map((e) => [e.chunk, e.target]);
  assert.ok(edges.some(([c, t]) => c === 0 && t === 163), 'scene 48 f0 reaches 163');
  assert.deepEqual(firstFailClosed(scene), null,
    'scene 48 has no fail-closed op left (f3/op19 + f8/op22 fell with wall371922: the funnel drains)');
});

test('rop4 assets: funnel reaches scene 163 banks (door tap resolves to chunk)', () => {
  const { scene, mf, bg, list } = sceneFunnel(163);
  assert.deepEqual([scene.header.mapFile, scene.header.bgm, scene.header.entry, scene.header.bg], [163, 255, 69, 39]);
  const doors = doorsOf(mf);
  assert.equal(doors.length, 1, 'scene 163 doors 1/1');
  assert.equal(zonesOf(mf).length, 23, 'scene 163 zones 23/23');
  assert.equal(colAniOf(mf).length, 5, 'scene 163 colAni 5/5');
  assert.deepEqual([bg.w, bg.h, bg.bpp], [324, 240, 8]);
  assert.deepEqual([...new Set(list.calls.map((c) => c.kind))].sort(), ['background', 'hotspot', 'sprite'],
    'scene 163 draws background + sprites + hotspots');
  assert.equal(scene.strings.entries.length, 71, 'scene 163 strings 71/71');
  const door = doors[0];
  const tap = tapAction4(mf, scene, door.x + 1, door.y + 1);
  assert.equal(tap.tap.kind, 'hit', 'door tap hits');
  assert.equal(tap.resolution.status, 'chunk', 'door tap resolves to a cond chunk');
  const rt = reachableTransitions(scene, door.evtIdx);
  assert.equal(rt.status, 'chunk');
  assert.equal(rt.refs.length, 2, 'door chunk refs 2 funcs');
  const edges = op80Edges(scene);
  assert.deepEqual(edges.map((e) => [e.chunk, e.target]), [[25, 176]], 'scene 163 op80 reaches 176');
  assert.deepEqual(firstFailClosed(scene), null,
    'scene 163 has no fail-closed op left (f28/op114 fell with greedy2: the hub drains)');
});
