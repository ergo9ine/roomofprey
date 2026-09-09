/** RoP4 served-pack COMPLETENESS + byte-exactness, proven from tracked data only.
 *
 * Question: does `public/assets4/` carry every resource the shipped game can load, and is
 * every carried byte what the APK holds? Sources used here (all in Git; no APK, no
 * `.analysis/`, no Python):
 *
 * - `reference/assets/rop4/manifest.json` + `records/` = the 2,206 VFS records of
 *   `assets/data.vfs.mp3` (`scripts/verify_extracted_assets.py` reconstructs the whole VFS
 *   stream from them and checks its size/SHA-256, so these ARE the APK's bytes; the 87
 *   audio records point at the served `audio/*.ogg` themselves).
 * - The universe of loadable resources is the VFS: the shipped engine resolves every asset
 *   through `SDKImpl::findResource @0x700bc` over that table (`loadResourceData @0x70e90`,
 *   resid i -> `df<i>_0`, pinned in tests/rop4-parity-resources.test.js); the APK holds no
 *   other game data (licenses, `mtouchdevice.txt`, the guest/bridge libraries, a launcher icon).
 *   That is 2,201 resource ids (df0_0 .. df2200_0) + `charmap`, `index`, the name table and
 *   `t_en` / `t_ko`.
 *
 * Assertions:
 * 1. `runtime.files` of the reviewed manifest == the tree on disk, size + SHA-256 each
 *    (this is the drift that `npm run assets:verify -- --game 4` reports).
 * 2. Every resid 0..2200 has a served representation, and the lane it sits in is byte-exact
 *    against its raw record:
 *    - image records (`images/`, `rest/images/`, `ui/images/`, `images/item-icons.json`):
 *      fresh `decodeRecord` of the raw bytes == every staged child (header scalars, palette,
 *      pixel bytes) and the staged record pin (size/sha256) == the VFS record;
 *    - sprite definitions (`defs/`, `rest/defs/`, `ui/sprites.json`), raw tables (`rest/data/`,
 *      `data/`, `ui/uidata.json`), UI strings record (`data/t_ko.json`): payload == raw bytes;
 *    - audio ids 1596..1682: the 87 `audio/*.ogg` ARE the raw records, listed in audio.json;
 *    - structured lanes (0..171 map files, 172..343 scene banks, 344..482 system banks,
 *      1582..1594 catalogs): staged size/sha/byteLength == the raw record (the deep
 *      byte-regeneration of those banks lives in tests/rop4-assets.test.js).
 * 3. The only VFS records with no served lane are the five non-`df` ones: `charmap`, `index`,
 *    the unnamed name table, `t_en` (and `t_ko`, which is served decoded in `data/t_ko.json`
 *    and as the native string table `ui/strings.json`). The guest never loads them by id or
 *    hash (src/render/rop4/font.js); they stay pinned in the staged `manifest.json` census
 *    and in `reference/assets/rop4/records/`.
 * 4. A resource lane never silently drifts: no staged document names a record that is not in
 *    the VFS, and no resid is served by two lanes with different bytes.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { decodeRecord, decodeChild } from '../src/render/rop4/image-codec.js';
import { parseRoP4SpriteDef } from '../src/render/rop4/spritedef.js';
import { decodeTextBank } from '../src/render/rop4/font.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');
const REF = path.join(ROOT, 'reference', 'assets', 'rop4');

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const b64 = (u8) => Buffer.from(u8).toString('base64');
const unb64 = (s) => new Uint8Array(Buffer.from(s, 'base64'));
const sameBytes = (a, b) => a.length === b.length && Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;

const manifest = readJson(path.join(REF, 'manifest.json'));
const entries = manifest.entries;
const RESOURCE_IDS = 2201;
const AUDIO_LO = 1596;
const AUDIO_HI = 1682;

const byName = new Map(entries.filter((e) => e.name).map((e) => [e.name, e]));
const rawCache = new Map();
/** Raw VFS payload of one resource id (size + sha256 re-checked against the manifest pin). */
function raw(id) {
  const name = `df${id}_0`;
  if (rawCache.has(name)) return rawCache.get(name);
  const entry = byName.get(name);
  assert.ok(entry, `${name} is a VFS record`);
  const bytes = new Uint8Array(fs.readFileSync(path.join(ROOT, entry.path)));
  assert.equal(bytes.length, entry.bytes, `${name} size`);
  assert.equal(sha256(bytes), entry.sha256, `${name} sha256`);
  rawCache.set(name, bytes);
  return bytes;
}

function walk(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(full));
    else if (e.isFile()) out.push(full);
    else assert.fail(`unexpected non-regular entry ${full}`);
  }
  return out;
}

const dfId = (file) => {
  const m = /^df(\d+)_0\.json$/.exec(file);
  return m ? Number(m[1]) : null;
};

/** df483_0 (the 182-icon sheet, Item::CreateImage @0xa44d0) is the one container above decodeContainer's
 *  64-child bound: same `[u32 count]([u32 len][child])xN` walk, exact EOF, no cap. */
function decodeWideContainer(bytes, name) {
  const u32 = (o) => (bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24)) >>> 0;
  const count = u32(0);
  let cursor = 4;
  const children = [];
  for (let i = 0; i < count; i += 1) {
    const length = u32(cursor);
    children.push(decodeChild(bytes.slice(cursor + 4, cursor + 4 + length), { name: `${name} child[${i}]` }));
    cursor += 4 + length;
  }
  assert.equal(cursor, bytes.length, `${name} exact EOF`);
  return children;
}

/** Staged-image comparison: a fresh decode of the raw record against the staged children. */
function assertImageDoc(doc, id, where) {
  const bytes = raw(id);
  const name = `df${id}_0`;
  assert.equal(doc.asset, name, `${where} names its record`);
  const entry = byName.get(name);
  assert.equal(doc.record.size, entry.bytes, `${where} record size == VFS`);
  assert.equal(doc.record.sha256, entry.sha256, `${where} record sha256 == VFS`);
  assert.equal(doc.record.index, entry.index, `${where} record index == VFS`);
  let kids;
  if (id === 483) {
    kids = decodeWideContainer(bytes, name);
  } else {
    const fresh = decodeRecord(bytes, { name });
    kids = fresh.kind === 'raw-single' ? [fresh.child] : fresh.children.map((c) => c.child);
  }
  assert.equal(doc.childCount, kids.length, `${where} child count`);
  assert.equal(doc.children.length, kids.length, `${where} children listed`);
  kids.forEach((k, i) => {
    const s = doc.children[i];
    assert.equal(s.index, i, `${where} child ${i} index`);
    for (const f of ['w', 'h', 'bpp', 'flag', 'paletteCount', 'transparentIndex', 'stride', 'headerBytes', 'byteLength']) {
      assert.equal(s[f], k[f], `${where} child ${i} ${f}`);
    }
    assert.deepEqual(s.palette, [...k.palette], `${where} child ${i} palette`);
    assert.equal(s.pixelsB64, b64(k.pixelBytes), `${where} child ${i} pixel bytes == fresh decode`);
  });
}

/* ------------------------------------------------------------------ 1. manifest == tree */

test('rop4 complete: the reviewed manifest pins exactly the served tree (size + sha256)', () => {
  assert.equal(manifest.runtime.root, 'public/assets4');
  const pinned = manifest.runtime.files;
  const onDisk = new Map(walk(A4).map((f) => [path.relative(A4, f).split(path.sep).join('/'), f]));
  assert.deepEqual([...onDisk.keys()].sort(), Object.keys(pinned).sort(), 'file list == runtime.files');
  let total = 0;
  for (const [rel, file] of onDisk) {
    const bytes = fs.readFileSync(file);
    assert.equal(bytes.length, pinned[rel].bytes, `${rel} size`);
    assert.equal(sha256(bytes), pinned[rel].sha256, `${rel} sha256`);
    total += bytes.length;
  }
  assert.ok(total > 0);
});

/* ------------------------------------------------------------------ 2. every resid is served */

test('rop4 complete: the VFS census is 2,201 resource ids + 5 engine records', () => {
  assert.equal(entries.length, 2206, 'VFS records');
  for (let id = 0; id < RESOURCE_IDS; id += 1) assert.ok(byName.has(`df${id}_0`), `df${id}_0 present in the VFS`);
  const others = entries.filter((e) => !/^df\d+_0$/.test(e.name || ''));
  assert.deepEqual(others.map((e) => e.name ?? '(name table)').sort(), ['(name table)', 'charmap', 'index', 't_en', 't_ko']);
  // The staged census (images/manifest.json sibling `manifest.json`) carries all 2,206 pins.
  const staged = readJson(path.join(A4, 'manifest.json'));
  assert.equal(staged.records.length, 2206);
  staged.records.forEach((r, i) => {
    assert.equal(r.index, i);
    assert.equal(r.size, entries[i].bytes, `record ${i} size`);
    assert.equal(r.sha256, entries[i].sha256, `record ${i} sha256`);
    assert.equal(r.hash, entries[i].nameHash.toString(16).padStart(8, '0'), `record ${i} name hash`);
  });
});

test('rop4 complete: every image record is served and equals a fresh decode of the APK record', () => {
  const lanes = [
    ['images', 'images'],
    ['rest/images', path.join('rest', 'images')],
    ['ui/images', path.join('ui', 'images')],
  ];
  const covered = new Set();
  let docs = 0;
  for (const [label, rel] of lanes) {
    for (const f of fs.readdirSync(path.join(A4, rel))) {
      let id = dfId(f);
      if (id === null && label === 'images' && f === 'item-icons.json') id = 483; // Item::CreateImage @0xa44d0
      if (id === null) continue;
      const doc = readJson(path.join(A4, rel, f));
      assertImageDoc(doc, id, `${label}/${f}`);
      covered.add(id);
      docs += 1;
    }
  }
  const restManifest = readJson(path.join(A4, 'rest', 'manifest.json'));
  assert.equal(restManifest.counts.images, fs.readdirSync(path.join(A4, 'rest', 'images')).length, 'rest census == files');
  assert.ok(docs >= 900, `image documents decoded (${docs})`);
  assert.ok(covered.size >= 900, `distinct image records covered (${covered.size})`);
  // every VFS record that decodes as an exact-EOF GBM image is among them (nothing decodable is left behind)
  const missing = [];
  for (let id = 0; id < RESOURCE_IDS; id += 1) {
    if (covered.has(id)) continue;
    if (id >= AUDIO_LO && id <= AUDIO_HI) continue;
    let image = true;
    try { decodeRecord(raw(id), { name: `df${id}_0` }); } catch { image = false; }
    if (image) missing.push(id);
  }
  assert.deepEqual(missing, [], 'decodable image records that no staged lane serves');
});

test('rop4 complete: every sprite definition is served byte-exact (defs/, rest/defs/, ui/sprites.json)', () => {
  const seen = new Set();
  const check = (id, payload, where) => {
    assert.ok(sameBytes(payload, raw(id)), `${where}: payload == VFS record df${id}_0`);
    const def = parseRoP4SpriteDef(payload);
    assert.equal(def.exactEof, true, `${where}: exact-EOF sprite definition`);
    seen.add(id);
  };
  for (const [dir, label] of [['defs', 'defs'], [path.join('rest', 'defs'), 'rest/defs']]) {
    for (const f of fs.readdirSync(path.join(A4, dir))) {
      const id = dfId(f);
      if (id === null) continue;
      const doc = readJson(path.join(A4, dir, f));
      assert.equal(doc.asset, `df${id}_0`);
      assert.equal(doc.record.sha256, byName.get(`df${id}_0`).sha256, `${label}/${f} record pin`);
      check(id, unb64(doc.payloadB64), `${label}/${f}`);
    }
  }
  const ui = readJson(path.join(A4, 'ui', 'sprites.json'));
  assert.equal(Object.keys(ui.defs).length, ui.count);
  for (const [id, payload] of Object.entries(ui.defs)) check(Number(id), unb64(payload), `ui/sprites.json[${id}]`);
  const fileIds = new Set();
  for (const dir of ['defs', path.join('rest', 'defs')]) for (const f of fs.readdirSync(path.join(A4, dir))) if (dfId(f) !== null) fileIds.add(dfId(f));
  assert.deepEqual([...seen].sort((a, b) => a - b), [...fileIds].sort((a, b) => a - b), 'ui/sprites.json repeats only defs that are also served as files');
  const restManifest = readJson(path.join(A4, 'rest', 'manifest.json'));
  assert.ok(seen.size >= restManifest.counts.defs, `sprite definitions covered (${seen.size})`);
  // the defs/manifest.json families (36 + extras + timer + cursor sprites) are all on disk
  const defsManifest = readJson(path.join(A4, 'defs', 'manifest.json'));
  for (const rec of [...defsManifest.records, ...defsManifest.extra.records, ...defsManifest.timerSprite.records, ...defsManifest.cursorSprite.records]) {
    const id = Number(/df(\d+)_0/.exec(rec.name || rec.asset)[1]);
    assert.ok(fs.existsSync(path.join(A4, 'defs', `df${id}_0.json`)), `defs/df${id}_0.json on disk`);
  }
});

test('rop4 complete: raw tables, UI data and the UI string record are served byte-exact', () => {
  let rawDocs = 0;
  for (const f of fs.readdirSync(path.join(A4, 'rest', 'data'))) {
    const id = dfId(f);
    if (id === null) continue;
    const doc = readJson(path.join(A4, 'rest', 'data', f));
    assert.equal(doc.asset, `df${id}_0`);
    assert.ok(sameBytes(unb64(doc.payloadB64), raw(id)), `rest/data/${f} payload == VFS record`);
    rawDocs += 1;
  }
  assert.equal(rawDocs, readJson(path.join(A4, 'rest', 'manifest.json')).counts.data, 'rest/data census');
  // the font inputs the MX engine reads (EFont::LoadFont @0x7dbc4 / MXFont::load @0x61210)
  for (const id of [1683, 1684, 1685]) assert.ok(fs.existsSync(path.join(A4, 'rest', 'data', `df${id}_0.json`)), `MX font input df${id}_0 served`);
  const uidata = readJson(path.join(A4, 'ui', 'uidata.json'));
  assert.equal(uidata.record, 'df1882_0');
  assert.ok(sameBytes(unb64(uidata.payloadB64), raw(1882)), 'ui/uidata.json == df1882_0');
  for (const id of [1591, 1592]) {
    const doc = readJson(path.join(A4, 'data', `df${id}_0.json`));
    assert.ok(sameBytes(unb64(doc.payloadB64), raw(id)), `data/df${id}_0.json (minimap CSV) == VFS record`);
  }
  const tKo = byName.get('t_ko');
  const koRaw = new Uint8Array(fs.readFileSync(path.join(ROOT, tKo.path)));
  const koDoc = readJson(path.join(A4, 'data', 't_ko.json'));
  const koFresh = decodeTextBank(koRaw, { name: 't_ko', encoding: 'utf16be' });
  assert.equal(koDoc.record.sha256, tKo.sha256, 'data/t_ko.json record pin == VFS t_ko');
  assert.equal(koDoc.stringCount, koFresh.stringCount);
  assert.deepEqual(koDoc.strings, [...koFresh.strings], 'data/t_ko.json == fresh decode of the VFS t_ko record');
  // ui/strings.json was produced by running the guest's own getString (Unicorn): it must equal the raw record.
  const uiStrings = readJson(path.join(A4, 'ui', 'strings.json')).strings;
  assert.equal(uiStrings.length, koFresh.stringCount, 'native string table length == t_ko');
  uiStrings.forEach(([flag, chars, hex], i) => {
    assert.equal(flag, 0, `ui string ${i} is UTF-16LE characters`);
    const text = Buffer.from(hex, 'hex').toString('utf16le');
    assert.equal(chars, text.length, `ui string ${i} length`);
    assert.equal(text, koFresh.strings[i], `ui string ${i} (native) == t_ko record`);
  });
});

test('rop4 complete: audio ids 1596..1682 are the 87 served oggs, byte-exact and listed', () => {
  const audio = readJson(path.join(A4, 'audio.json'));
  assert.equal(audio.tracks.length, 87);
  const files = fs.readdirSync(path.join(A4, 'audio'));
  assert.equal(files.length, 87, 'audio/ holds exactly the 87 tracks');
  const seen = new Set();
  for (let id = AUDIO_LO; id <= AUDIO_HI; id += 1) {
    const entry = byName.get(`df${id}_0`);
    assert.ok(entry, `df${id}_0 in the VFS`);
    assert.match(entry.path, /^public\/assets4\/audio\/[0-9a-f]{8}\.ogg$/, `df${id}_0 is stored as the served ogg`);
    const bytes = fs.readFileSync(path.join(ROOT, entry.path));
    assert.equal(Buffer.from(bytes.subarray(0, 4)).toString('latin1'), 'OggS', `df${id}_0 is an Ogg stream`);
    assert.equal(sha256(bytes), entry.sha256, `df${id}_0 sha256`);
    assert.ok(files.includes(path.basename(entry.path)), `${entry.path} served`);
    const track = audio.tracks.find((t) => t.assetId === id);
    assert.ok(track, `audio.json lists df${id}_0`);
    assert.equal(track.byteLength, bytes.length, `df${id}_0 audio.json length`);
    seen.add(id);
  }
  assert.equal(seen.size, 87);
});

test('rop4 complete: scene / bank / map / catalog lanes cover ids 0..482 and 1582..1594 and match their records', () => {
  const scenario = readJson(path.join(A4, 'scenario.json'));
  assert.equal(scenario.scenes.length, 172);
  assert.equal(scenario.systemBanks.length, 139);
  scenario.scenes.forEach((s, i) => {
    assert.equal(s.assetId, 172 + i, `scene ${i} asset id`);
    assert.equal(s.byteLength, byName.get(`df${s.assetId}_0`).bytes, `scene ${i} byteLength == record`);
    assert.equal(s.consumedBytes, s.byteLength, `scene ${i} exact-EOF`);
  });
  scenario.systemBanks.forEach((b, i) => {
    assert.equal(b.assetId, 344 + i, `bank ${i} asset id`);
    assert.equal(b.byteLength, byName.get(`df${b.assetId}_0`).bytes, `bank ${b.assetId} byteLength == record`);
    assert.equal(b.consumedBytes, b.byteLength, `bank ${b.assetId} exact-EOF`);
  });
  const maps = readJson(path.join(A4, 'maps.json'));
  assert.equal(maps.maps.length, 172);
  maps.maps.forEach((m, i) => {
    assert.equal(m.assetId, i, `map ${i} asset id`);
    const entry = byName.get(`df${i}_0`);
    assert.equal(m.size, entry.bytes, `map ${i} size`);
    assert.equal(m.sha256, entry.sha256, `map ${i} sha256`);
  });
  const textbanks = readJson(path.join(A4, 'textbanks.json'));
  assert.equal(textbanks.banks.length, 139);
  textbanks.banks.forEach((b, i) => {
    assert.equal(b.assetId, 344 + i, `textbank ${i} asset id`);
    assert.equal(textbanks.source.recordSha256[`df${b.assetId}_0`], byName.get(`df${b.assetId}_0`).sha256, `textbank df${b.assetId}_0 sha256`);
    assert.equal(b.byteLength, byName.get(`df${b.assetId}_0`).bytes, `textbank df${b.assetId}_0 byteLength`);
  });
  const content = readJson(path.join(A4, 'content.json'));
  assert.equal(content.catalogScheme.length, 13);
  content.catalogScheme.forEach((c) => {
    const entry = byName.get(`df${c.assetId}_0`);
    assert.equal(content.source.recordSha256[`csv${c.csv} df${c.assetId}_0`], entry.sha256, `catalog csv${c.csv} sha256`);
  });
  assert.deepEqual(content.catalogScheme.map((c) => c.assetId), Array.from({ length: 13 }, (_, i) => 1582 + i));
});

test('rop4 complete: all 2,201 native resource ids are served by at least one lane', () => {
  const served = new Map(); // id -> lanes
  const mark = (id, lane) => { if (!served.has(id)) served.set(id, []); served.get(id).push(lane); };
  for (const dir of ['images', 'rest/images', 'ui/images', 'defs', 'rest/defs', 'rest/data', 'data']) {
    for (const f of fs.readdirSync(path.join(A4, ...dir.split('/')))) {
      const id = dfId(f);
      if (id !== null) mark(id, dir);
    }
  }
  mark(483, 'images/item-icons');
  for (const id of Object.keys(readJson(path.join(A4, 'ui', 'sprites.json')).defs)) mark(Number(id), 'ui/sprites.json');
  mark(1882, 'ui/uidata.json');
  for (let id = 0; id <= 171; id += 1) mark(id, 'maps.json');
  for (let id = 172; id <= 343; id += 1) mark(id, 'scenario.json:scenes');
  for (let id = 344; id <= 482; id += 1) mark(id, 'scenario.json:systemBanks');
  for (let id = 1582; id <= 1594; id += 1) mark(id, 'content.json');
  for (let id = AUDIO_LO; id <= AUDIO_HI; id += 1) mark(id, 'audio');
  const unserved = [];
  for (let id = 0; id < RESOURCE_IDS; id += 1) if (!served.has(id)) unserved.push(id);
  assert.deepEqual(unserved, [], 'resource ids with no served lane');
  // no staged file names a record outside the VFS
  for (const id of served.keys()) assert.ok(id >= 0 && id < RESOURCE_IDS, `served id ${id} is a native resource id`);
  assert.equal(served.size, RESOURCE_IDS, 'all 2,201 native resource ids are served');
});
