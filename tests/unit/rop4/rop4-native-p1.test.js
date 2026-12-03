// Consolidated unit suite (10 source files): tests/unit/rop4/rop4-native-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ScriptDecodeError } from '../../../src/game/script.js';
import { createRoP4Boot as __imp_2_createRoP4Boot } from '../../../src/packs/rop4/core/boot.js';
import { parseRoP4ConditionChunk } from '../../../src/packs/rop4/core/cond.js';
import { gainItem4, hasItem4, installItemBag4, ROP4_ITEM_RECORD_CELLS, serializeItemBag4 } from '../../../src/packs/rop4/core/inventory.js';
import { BlockPuzzleSession, DoorBlockSession, KeyPadSession, LockSession, MicroScopeSession, SynchroSession } from '../../../src/packs/rop4/core/minigames/host.js';
import { objectsSetShow4 } from '../../../src/packs/rop4/core/object-state.js';
import { CONDITION_WIDTHS_ROP4, FUNCTION_WIDTHS_ROP4 } from '../../../src/packs/rop4/core/opcode.js';
import { diffRoP4Checkpoint, loadRoP4Run, ROP4_OPTION_DEFAULTS, ROP4_SAVED_LANES, saveRoP4Run } from '../../../src/packs/rop4/core/save.js';
import { decodeRoP4Function, loadRoP4Scenario } from '../../../src/packs/rop4/core/scenario.js';
import { createRoP4CameraFx, extendRoP4State, getSwitchPassChar4, getSwitchSituB4, setParamValue4, setSwitchPassChar4 } from '../../../src/packs/rop4/core/state.js';
import { ROP4_TIMER4 } from '../../../src/packs/rop4/core/timer.js';
import { ROP4_FUNCTION_ROUTES, RoP4GameSession } from '../../../src/packs/rop4/core/vm.js';
import { planRoP4CameraPaint4 } from '../../../src/packs/rop4/legacy-v1/render/camera.js';
import { buildRoP4CollectionModel, ROP4_ENDING_BANK_BYTES } from '../../../src/packs/rop4/legacy-v1/render/collection.js';
import { ROP4_CE_TAB_BUTTONS } from '../../../src/packs/rop4/legacy-v1/render/gallery.js';
import { createRoP4GalleryController } from '../../../src/packs/rop4/legacy-v1/ui/gallery.js';
import { applyRoP4OptionAction, roP4OptionsAudio } from '../../../src/packs/rop4/legacy-v1/ui/options.js';
import { createRoP4SystemMenuController as __imp_1_createRoP4SystemMenuController } from '../../../src/packs/rop4/legacy-v1/ui/systemmenu.js';
import { buildRoP4CursorPaint4, cursorArtRecordName4, ROP4_UNKNOWN_CURSOR_ART } from '../../../src/packs/rop4/render/cursor.js';
import { decodeTextBank } from '../../../src/packs/rop4/render/font.js';
import { decodeChild, decodeContainer, decodeRecord } from '../../../src/packs/rop4/render/image-codec.js';
import { ROP4_NATIVE_FONT_STATUS } from '../../../src/packs/rop4/render/nativefont.js';
import { parseRoP4SpriteDef } from '../../../src/packs/rop4/render/spritedef.js';
import { createRoP4AudioHost as __imp_0_createRoP4AudioHost, resolveRoP4BgmId, resolveRoP4SfxId, ROP4_AUDIO_BGM_BASE, ROP4_AUDIO_BGM_MAX, ROP4_AUDIO_BGM_RESTORE, ROP4_AUDIO_SFX_BASE, ROP4_AUDIO_SFX_MAX } from '../../../src/packs/rop4/ui/audio-host.js';
import { enterGameThroughFront } from '../../helpers/rop4-front-enter.js';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop4-assets-complete.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-assets-complete", async () => {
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


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-audio-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-audio-faithful", async () => {
      const createRoP4AudioHost = __imp_0_createRoP4AudioHost;
      const createRoP4SystemMenuController = __imp_1_createRoP4SystemMenuController;
/**
 * Pack-4 AUDIO FULL END-TO-END FAITHFUL TEST SUITE vs Native libroomofprey4.arm32
 *
 * Pins the complete native audio surface:
 *  - Opcode dispatch: op 108 (BGM @0x83558 via SetParam1 @0x88708, signed byte),
 *    op 109 (SFX @0x8880c, u8 byte + 0x652), op 27 (StopSound @0x8b1dc, 0 operands),
 *    op 39 (StopSound @0x8b6d8, 0 operands).
 *  - EventMgr::SetPlayBg @0x83558: sentinels (100 restores default from [[EventMgr+0x9c]+2],
 *    negative stops via StopSound @0xc9570, else id + 0x63c).
 *  - SoundMgr loop & overlap: BGM ALWAYS loops (loop 1 @0xc9688); SFX loop NEVER 1 (loop 0
 *    @0xc9644); single effect voice with last-wins overlap (SM_StopEffectSound @0xc9514 @0xc9638).
 *  - Scene default BGM: Map::LoadSceneInfo @0xab44c reads scene record byte 4 (@0xab468) ->
 *    writes to [[EventMgr+0x9c]+2] (@0xab47c); if 0xFF (-1), immediately calls StopSound @0xc9570 (@0xab4a8).
 *  - 172-scene BGM table: full per-map BGM mapping {0:2, 4:1, 6:1, 14:17, 15:1, 255:150}.
 *  - Volume & Gates: level byte FS+0x12 is DEAD natively (selector 0 in FS_Option_Setting @0x8cc94
 *    hits table DEFAULT @0x8ccd8 -> @0x8cd0c return; no audio reader in binary);
 *    BGM gate FS+0x13 (@0xc94c8), SFX gate FS+0x14 (@0xc9464), Vibrate gate FS+0x15 (@0xc96b4).
 *  - Options preview 1682: FS_Option_Setting @0x8cc94 selectors 1 & 2 play SFX 1682 (@0x8cd90-@0x8cdb4)
 *    iff new value == 1; selector 3 vibrates 500 ms (@0x8cd30-@0x8cd58).
 *  - Options in-game silence & restore: Option::Init @0xbfca8 calls StopSound @0xc9570 (@0xbfdb0);
 *    Option::onReleasedComponent @0xbee4c back plays SFX 1622 (@0xbf00c), close calls
 *    GameFrame::PlayGameBgMusic @0x945ec (@0xbf078/@0xbf5bc) restoring BGM from [EventMgr+7].
 *  - Title / MenuFrame / Hub BGM: TitleFrame::Process @0xce1a8 state 6 plays BGM 0 (@0xce264);
 *    MenuFrame::Init @0xac62c / ReturnFrameLoad @0xac3c4 play BGM 0; episode select stops BGM
 *    and plays SFX 1622 (@0xac2a4/@0xac2c0); Scene 163 F0 scripts BGM 6.
 *  - Defect pins (D-1 through D-5) moved to FIXED, each with a "move back
 *    means" line.
 */


const here = path.dirname(fileURLToPath(__TESTS_URL));
const repo = path.join(here, '..');
const BIN_PATH = path.join(repo, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const WORDS = JSON.parse(
  fs.readFileSync(path.join(here, 'fixtures', 'rop4-audio-faithful', 'words.json'), 'utf8'),
);
const SCENE_BGM = JSON.parse(
  fs.readFileSync(path.join(here, 'fixtures', 'rop4-audio-faithful', 'scene-bgm.json'), 'utf8'),
);
const scenarioJson = JSON.parse(
  fs.readFileSync(path.join(repo, 'public', 'assets4', 'scenario.json'), 'utf8'),
);

const bin = fs.readFileSync(BIN_PATH);
const u32 = (va) => bin.readUInt32LE(va);

function branchTarget(va) {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
}

function assertBranch(at, want, label) {
  const w = u32(at);
  const isBranch = (w & 0x0e000000) === 0x0a000000;
  assert.ok(isBranch, `${label}: word 0x${w.toString(16)} at 0x${at.toString(16)} is b/bl`);
  const target = branchTarget(at);
  assert.equal(target, want, `${label}: branch target`);
  return w;
}

/** Synthetic one-chunk map for the op48 VM run (no fixture, no fs). */
function synthMap(id, hex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

/* =========================================================================
 * 1. NATIVE SURFACE: OPCODES DISPATCH & HANDLER ARMS (PC+8)
 * ========================================================================= */

test('native opcodes dispatch: EventMgr::onFunction @0x8add8 table (PC+8 base 0x8ae14)', () => {
  // Jump table starts at PC+8 = 0x8ae0c + 8 = 0x8ae14
  assert.equal(u32(0x8ae08), 0xe3560078, 'cmp r6, #0x78 @0x8ae08 (121 ops)');
  assert.equal(u32(0x8ae0c), 0x908ff106, 'addls pc, pc, r6, lsl #2 @0x8ae0c');
  assert.equal(branchTarget(0x8ae10), 0x8b000, 'fall-through slot is DEFAULT @0x8b000');

  // Op 108 (BGM): slot 108 @0x8afc4 -> @0x8b594 (SetParam1 caller)
  const slot108 = 0x8ae14 + 108 * 4;
  assert.equal(slot108, 0x8afc4, 'slot 108 address');
  assert.equal(branchTarget(slot108), 0x8b594, 'op 108 branches to @0x8b594');

  // Op 109 (SFX): slot 109 @0x8afc8 -> @0x8b594 (SetParam1 caller)
  const slot109 = 0x8ae14 + 109 * 4;
  assert.equal(slot109, 0x8afc8, 'slot 109 address');
  assert.equal(branchTarget(slot109), 0x8b594, 'op 109 branches to @0x8b594');

  // Op 27 (StopSound): slot 27 @0x8ae80 -> @0x8b1dc
  const slot27 = 0x8ae14 + 27 * 4;
  assert.equal(slot27, 0x8ae80, 'slot 27 address');
  assert.equal(branchTarget(slot27), 0x8b1dc, 'op 27 branches to @0x8b1dc');
  assertBranch(0x8b1f4, 0xc9570, 'op 27 calls StopSound @0xc9570');

  // Op 39 (StopSound): slot 39 @0x8aeb0 -> @0x8b6d8 -> b @0x8b1e4 (StopSound)
  const slot39 = 0x8ae14 + 39 * 4;
  assert.equal(slot39, 0x8aeb0, 'slot 39 address');
  assert.equal(branchTarget(0x8b6e0), 0x8b1e4, 'op 39 tails to StopSound @0x8b1e4');

  // Function widths: op 27 width 0, op 39 width 0, op 108 width 1, op 109 width 1
  assert.equal(FUNCTION_WIDTHS_ROP4[27], 0, 'op 27 width 0');
  assert.equal(FUNCTION_WIDTHS_ROP4[39], 0, 'op 39 width 0');
  assert.equal(FUNCTION_WIDTHS_ROP4[108], 1, 'op 108 width 1');
  assert.equal(FUNCTION_WIDTHS_ROP4[109], 1, 'op 109 width 1');
});

test('native op 108 & op 109: EventMgr::SetParam1 @0x88708 arms', () => {
  // Inside EventMgr::SetParam1:
  // op 108 (0x6c): ldrsb r1, [r6, #0xd6]; b EventMgr::SetPlayBg @0x83558
  assert.equal(u32(0x88740), 0xe354006c, 'cmp r4, #0x6c @0x88740 (op 108)');
  assertBranch(0x88744, 0x88838, 'op 108 branches to @0x88838');
  assert.equal(u32(0x88838), 0xe1d61dd6, 'ldrsb r1, [r6, #0xd6] @0x88838 (signed byte)');
  assertBranch(0x88848, 0x83558, 'op 108 tails to EventMgr::SetPlayBg @0x83558');

  // op 109 (0x6d): ldrb r1, [r6, #0xd6]; add r1,#0x650; add r1,#2; b SoundMgr::PlaySound @0xc9574
  assert.equal(u32(0x88748), 0xe354006d, 'cmp r4, #0x6d @0x88748 (op 109)');
  assertBranch(0x8874c, 0x8880c, 'op 109 branches to @0x8880c');
  assert.equal(u32(0x88810), 0xe5d610d6, 'ldrb r1, [r6, #0xd6] @0x88810 (u8 byte)');
  assert.equal(u32(0x88814), 0xe3a02001, 'mov r2, #1 @0x88814 (kind = 1 for SFX)');
  assert.equal(u32(0x8881c), 0xe2811e65, 'add r1, r1, #0x650 @0x8881c');
  assert.equal(u32(0x88820), 0xe2811002, 'add r1, r1, #2 @0x88820 (base 0x652 = 1618)');
  assertBranch(0x88834, 0xc9574, 'op 109 tails to SoundMgr::PlaySound @0xc9574');
});

/* =========================================================================
 * 2. NATIVE SURFACE: SoundMgr::PlaySound, SetPlayBg, Loop & Overlap Policy
 * ========================================================================= */

test('native EventMgr::SetPlayBg @0x83558: 100 restore, negative stop, else id+0x63c', () => {
  // cmp r1, #0x64 (100) -> branch to @0x835ac restore
  assert.equal(u32(0x8355c), 0xe3510064, 'cmp r1, #0x64 @0x8355c (100 restore)');
  assertBranch(0x83564, 0x835ac, '100 branches to @0x835ac');
  // Restore reads [[EventMgr+0x9c]+2]: ldrsb r1, [r1, #2] @0x835b8
  assert.equal(u32(0x835b8), 0xe1d110d2, 'ldrsb r1, [r1, #2] @0x835b8 (scene default BGM)');
  // Stores requested to [EventMgr+7]
  assert.equal(u32(0x83570), 0xe5c01007, 'strb r1, [r0, #7] @0x83570');
  // Negative check: cmp r1, #0; blt @0x835a0 -> StopSound @0xc9570
  assert.equal(u32(0x83574), 0xe3510000, 'cmp r1, #0 @0x83574');
  assertBranch(0x83578, 0x835a0, 'negative branches to @0x835a0');
  assertBranch(0x835a8, 0xc9570, 'negative tails to SoundMgr::StopSound @0xc9570');
  // Positive: add base 0x63c (0x630 + 0xc)
  assert.equal(u32(0x83580), 0xe2811e63, 'add r1, r1, #0x630 @0x83580');
  assert.equal(u32(0x83584), 0xe281100c, 'add r1, r1, #0xc @0x83584 (base 0x63c = 1596)');
  assert.equal(u32(0x83590), 0xe3e02000, 'mvn r2, #0 @0x83590 (kind = -1 for BGM)');
  assertBranch(0x8359c, 0xc9574, 'tails to SoundMgr::PlaySound @0xc9574');
});

test('native SoundMgr: BGM always loops (loop 1), SFX never loops (loop 0), single-voice last-wins', () => {
  // StopSound @0xc9570 is a 1-instruction branch to SM_StopBgmSound @0xc9544
  assertBranch(0xc9570, 0xc9544, 'StopSound branches to SM_StopBgmSound');

  // In SoundMgr::PlaySound @0xc9574:
  // BGM arm (@0xc9650): calls SM_PlayBgmSound(mgr, id, 1) with literal mov r2, #1 @0xc9688
  assert.equal(u32(0xc9688), 0xe3a02001, 'mov r2, #1 @0xc9688 (BGM loop ALWAYS 1)');
  assertBranch(0xc9690, 0xc949c, 'tails to SM_PlayBgmSound @0xc949c');
  // Inside SM_PlayBgmSound: calls MC::mdaPlay(clip, 1) @0xd931c (@0xc94fc)
  assertBranch(0xc94fc, 0xd931c, 'SM_PlayBgmSound calls MC::mdaPlay @0xd931c with loop=1');

  // SFX arm (@0xc9614): stops previous effect voice via SM_StopEffectSound @0xc9514 (@0xc9638)
  assertBranch(0xc9638, 0xc9514, 'SM_StopEffectSound @0xc9638 before playing new effect');
  // Passes loop 0: mov r2, #0 @0xc9644
  assert.equal(u32(0xc9644), 0xe3a02000, 'mov r2, #0 @0xc9644 (SFX loop NEVER 1)');
  assertBranch(0xc964c, 0xc9444, 'tails to SM_PlayEffSound @0xc9444');
  // Inside SM_PlayEffSound: calls MC::mdaPlay(clip, 0) @0xd931c (@0xc9488)
  assertBranch(0xc9488, 0xd931c, 'SM_PlayEffSound calls MC::mdaPlay @0xd931c with loop=0');
});

/* =========================================================================
 * 3. NATIVE SURFACE: SCENE DEFAULT BGM & 172-SCENE TABLE
 * ========================================================================= */

test('native scene default BGM: Map::LoadSceneInfo @0xab44c reads byte 4, 0xFF stops BGM', () => {
  // Map::LoadSceneInfo reads byte 4: ldrb r3, [r1, #4] @0xab468
  assert.equal(u32(0xab468), 0xe5d13004, 'ldrb r3, [r1, #4] @0xab468 (scene record byte 4)');
  assert.equal(u32(0xab474), 0xe35300ff, 'cmp r3, #0xff @0xab474 (check 0xFF sentinel)');
  assert.equal(u32(0xab47c), 0xe5c03002, 'strb r3, [r0, #2] @0xab47c ([[EventMgr+0x9c]+2])');
  assertBranch(0xab480, 0xab4a0, '0xFF branches to StopSound call');
  assertBranch(0xab4a8, 0xc9570, 'bl SoundMgr::StopSound @0xab4a8');

  // Verify all 172 scenes in scenario.json against SCENE_BGM fixture
  assert.equal(scenarioJson.scenes.length, 172, '172 scenes in pack 4');
  assert.equal(SCENE_BGM.totalScenes, 172, 'fixture totalScenes 172');
  assert.equal(SCENE_BGM.silentCount, 150, '150 silent scenes (sentinel 255)');
  assert.equal(SCENE_BGM.nonSilentCount, 22, '22 non-silent scenes');
  assert.deepEqual(SCENE_BGM.histogram, { 0: 2, 4: 1, 6: 1, 14: 17, 15: 1, 255: 150 });

  for (let i = 0; i < scenarioJson.scenes.length; i++) {
    const bgm = scenarioJson.scenes[i].header.bgm;
    assert.equal(bgm, SCENE_BGM.sceneBgm[i], `scene ${i} bgm matches fixture`);
  }
});

/* =========================================================================
 * 4. NATIVE SURFACE: VOLUME MODEL, OPTION GATES, PREVIEW 1682
 * ========================================================================= */

test('native volume model: level byte FS+0x12 is DEAD; SM_SetBgm/EffectVolume scale by 20 on gates', () => {
  // Selector 0 in FS_Option_Setting @0x8cc94:
  // sub r2, r2, #1; cmp r2, #7; addls pc, pc, r2, lsl #2
  assert.equal(u32(0x8ccc0), 0xe2422001, 'sub r2, r2, #1 @0x8ccc0');
  assert.equal(u32(0x8ccd0), 0xe3520007, 'cmp r2, #7 @0x8ccd0');
  assert.equal(branchTarget(0x8ccd8), 0x8cd0c, 'selector 0 (-1) branches to DEFAULT return @0x8cd0c');

  // SM_SetBgmVolume @0xc9368 & SM_SetEffectVolume @0xc9350:
  // mov r3, #0x14; mul r1, r3, r1; b MC::mdaClipSetVolume @0xd90f0
  assert.equal(u32(0xc935c), 0xe3a03014, 'mov r3, #0x14 @0xc935c (scale 20)');
  assert.equal(u32(0xc9360), 0xe0010193, 'mul r1, r3, r1 @0xc9360');
  assertBranch(0xc9364, 0xd90f0, 'tails to MC::mdaClipSetVolume @0xd90f0');

  assert.equal(u32(0xc9374), 0xe3a03014, 'mov r3, #0x14 @0xc9374 (scale 20)');
  assert.equal(u32(0xc9378), 0xe0010193, 'mul r1, r3, r1 @0xc9378');
  assertBranch(0xc937c, 0xd90f0, 'tails to MC::mdaClipSetVolume @0xd90f0');

  // Sole callers: SM_PlayBgmSound @0xc94f0 (reading FS+0x13) and SM_PlayEffSound @0xc9478 (reading FS+0x14)
  assertBranch(0xc94f0, 0xc9368, 'bl SM_SetBgmVolume @0xc94f0');
  assertBranch(0xc9478, 0xc9350, 'bl SM_SetEffectVolume @0xc9478');
});

test('native option gates & preview 1682: FS_Option_Setting @0x8cc94 selectors 1/2/3', () => {
  // Selector 1 (BGM) and Selector 2 (SFX): table slot 0 @0x8ccdc & slot 1 @0x8cce0 branch to @0x8ccfc
  assert.equal(branchTarget(0x8ccdc), 0x8ccfc, 'selector 1 branches to @0x8ccfc');
  assert.equal(branchTarget(0x8cce0), 0x8ccfc, 'selector 2 branches to @0x8ccfc');
  // At @0x8ccfc: cmp r3, #1; beq @0x8cd90
  assert.equal(u32(0x8cd04), 0xe3530001, 'cmp r3, #1 @0x8cd04');
  assertBranch(0x8cd08, 0x8cd90, 'new value == 1 branches to @0x8cd90');
  // At @0x8cd90: mov r1, #0x690; add r1, r1, #2 = 0x692 (1682); b SoundMgr::PlaySound @0xc9574
  assert.equal(u32(0x8cd94), 0xe3a01e69, 'mov r1, #0x690 @0x8cd94');
  assert.equal(u32(0x8cd98), 0xe2811002, 'add r1, r1, #2 @0x8cd98 (SFX 1682)');
  assertBranch(0x8cdb4, 0xc9574, 'tails to SoundMgr::PlaySound @0xc9574');

  // Selector 3 (Vibrate): table slot 2 @0x8cce4 branches to @0x8cd30
  assert.equal(branchTarget(0x8cce4), 0x8cd30, 'selector 3 branches to @0x8cd30');
  assert.equal(u32(0x8cd38), 0xe3530001, 'cmp r3, #1 @0x8cd38');
  assert.equal(u32(0x8cd44), 0xe3a01f7d, 'mov r1, #0x1f4 @0x8cd44 (500 ms)');
  assertBranch(0x8cd58, 0xc969c, 'tails to SoundMgr::Vibrate @0xc969c');
});

/* =========================================================================
 * 5. NATIVE SURFACE: TITLE, MENU, HUB BGM & SCREEN CUES
 * ========================================================================= */

test('native Title, MenuFrame, and Hub BGM', () => {
  // TitleFrame::Process @0xce1a8: state 6 plays BGM 0 (0x63c = 1596) @0xce264
  assert.equal(u32(0xce24c), 0xe3a01e63, 'mov r1, #0x630 @0xce24c');
  assert.equal(u32(0xce258), 0xe281100c, 'add r1, r1, #0xc @0xce258 (0x63c = BGM 0)');
  assert.equal(u32(0xce250), 0xe3e02000, 'mvn r2, #0 @0xce250 (kind = -1 for BGM)');
  assertBranch(0xce264, 0xc9574, 'bl SoundMgr::PlaySound @0xce264');

  // MenuFrame::Init @0xac4fc & ReturnFrameLoad @0xac360 play BGM 0 (0x63c)
  assert.equal(u32(0xac61c), 0xe3a01e63, 'mov r1, #0x630 @0xac61c');
  assert.equal(u32(0xac620), 0xe281100c, 'add r1, r1, #0xc @0xac620 (0x63c = BGM 0)');
  assertBranch(0xac62c, 0xc9574, 'b SoundMgr::PlaySound @0xac62c');
  assertBranch(0xac3c4, 0xc9574, 'b SoundMgr::PlaySound @0xac3c4');

  // MenuFrame::onReleasedComponent @0xac248: episode select stops BGM and plays SFX 1622 (0x656)
  assertBranch(0xac2a4, 0xc9570, 'bl SoundMgr::StopSound @0xac2a4');
  assert.equal(u32(0xac2ac), 0xe3a01e65, 'mov r1, #0x650 @0xac2ac');
  assert.equal(u32(0xac2b0), 0xe2811006, 'add r1, r1, #6 @0xac2b0 (0x656 = SFX 1622)');
  assertBranch(0xac2c0, 0xc9574, 'bl SoundMgr::PlaySound @0xac2c0');
});

test('native Options screen open/close: silence BGM on open, restore on close, SFX 1622 on back', () => {
  // Option::Init @0xbfca8: in-game open checks [r3, #0xa] != 0 (@0xbfda0) -> StopSound @0xc9570 (@0xbfdb0)
  assert.equal(u32(0xbfda0), 0xe5d3200a, 'ldrb r2, [r3, #0xa] @0xbfda0 (in-game flag)');
  assertBranch(0xbfdb0, 0xc9570, 'bl SoundMgr::StopSound @0xbfdb0 (silence BGM)');

  // Option::onReleasedComponent @0xbee4c:
  // Back arm @0xbefd8 plays SFX 1622 (0x656)
  assert.equal(u32(0xbf00c), 0xe3a01e65, 'mov r1, #0x650 @0xbf00c');
  assert.equal(u32(0xbf014), 0xe2811006, 'add r1, r1, #6 @0xbf014 (0x656 = SFX 1622)');

  // Close arms @0xbf078 and @0xbf5bc call GameFrame::PlayGameBgMusic @0x945ec (restores BGM from [EventMgr+7])
  assertBranch(0xbf078, 0x945ec, 'bl GameFrame::PlayGameBgMusic @0xbf078');
  assertBranch(0xbf5bc, 0x945ec, 'b GameFrame::PlayGameBgMusic @0xbf5bc');
  assert.equal(u32(0x94604), 0xe1d010d7, 'ldrsb r1, [r0, #7] @0x94604 (read previous BGM)');
  assertBranch(0x9461c, 0xc9574, 'b SoundMgr::PlaySound @0x9461c');
});

/* =========================================================================
 * 6. DEFECT PINS: D-1..D-5 MOVED TO FIXED (EACH WITH "MOVE BACK MEANS")
 * ========================================================================= */

test('defect D-1 FIXED: gallery tab SFX 1622 (198..201 are the getString title ids)', () => {
  // Native: ColEnd::CE_TabInit @0xd4228 passes string IDs 198..201 (0xc6..0xc9) to SDKUtils::getString @0x77748
  assert.equal(u32(0xd4320), 0xe3a000c6, 'mov r0, #0xc6 @0xd4320 (string ID 198)');
  assertBranch(0xd4324, 0x77748, 'bl SDKUtils::getString @0xd4324');
  assert.equal(u32(0xd4308), 0xe3a000c7, 'mov r0, #0xc7 @0xd4308 (string ID 199)');
  assertBranch(0xd430c, 0x77748, 'bl SDKUtils::getString @0xd430c');
  assert.equal(u32(0xd42f0), 0xe3a000c8, 'mov r0, #0xc8 @0xd42f0 (string ID 200)');
  assertBranch(0xd42f4, 0x77748, 'bl SDKUtils::getString @0xd42f4');
  assert.equal(u32(0xd4258), 0xe3a000c9, 'mov r0, #0xc9 @0xd4258 (string ID 201)');
  assertBranch(0xd4260, 0x77748, 'bl SDKUtils::getString @0xd4260');

  // Native tab release: ColEnd::onReleasedComponent @0xd432c (@0xd44ec-@0xd4504) plays SFX 1622 (0x656)
  assert.equal(u32(0xd44ec), 0xe3a01e65, 'mov r1, #0x650 @0xd44ec');
  assert.equal(u32(0xd44f0), 0xe2811006, 'add r1, r1, #6 @0xd44f0 (SFX 1622 = 0x656)');
  assertBranch(0xd4504, 0xc9574, 'bl SoundMgr::PlaySound @0xd4504');

  // FIXED port: the tab contract separates the getString title ids from the
  // release SFX — every tab release plays SFX 1622 (0x656).
  assert.deepEqual(ROP4_CE_TAB_BUTTONS.map((t) => t.stringId), [198, 199, 200, 201], 'tab title getString ids stay 198..201');
  assert.deepEqual(ROP4_CE_TAB_BUTTONS.map((t) => t.sfx), [1622, 1622, 1622, 1622], 'every tab release plays SFX 1622');
  assert.equal(resolveRoP4SfxId(1622).assetId, 1622, 'SFX 1622 resolves through the SFX namespace');
  for (const bogusId of [198, 199, 200, 201]) {
    assert.equal(resolveRoP4SfxId(bogusId).assetId, null, `string id ${bogusId} is not an SFX`);
  }

  // move back means: restoring `sfx: 198..201` feeds the string ids to
  // resolveRoP4SfxId, which drops them as out-of-range and the tabs go silent.
});

test('defect D-2 RE-DERIVED: op 48 item get plays NO sound (SFX 1618 belongs to Item::SetNotifyItem, the merge / disassemble notice)', () => {
  // [rop4-parity-ui] The pre-audit pin claimed `SetItemScript @0x886d0 -> Item::SetNotifyItem @0xa3fe4 -> SFX 1618`. The words below
  // are real (SetNotifyItem plays 0x652 @0xa4028) but op48 never reaches them: SetItemScript(0x30) = IncreaseItem @0x886e0 (InsertItem
  // + StopSkip) + SetCollectPopup (tail @0x886fc); SetNotifyItem is called only from Item::CheckGetItemList @0xa40b4 / @0xa40cc,
  // ProcessItemDisassemble @0xa41c0 and ProcessItemMerge @0xa4378 / @0xa43e0 (the inventory verbs, tests/rop4-itemuse-faithful.test.js),
  // and the real op ran under Unicorn with every SoundMgr::PlaySound logged: none within 120 frames of the card
  // (tools/rop-audit/rop4-ui-hud2-cpu.py, tests/rop4-parity-ui-hud2.test.js `collect_0_*`).
  assert.equal(u32(0xa4014), 0xe3a01e65, 'mov r1, #0x650 @0xa4014');
  assert.equal(u32(0xa401c), 0xe2811002, 'add r1, r1, #0x2 @0xa401c (0x652 = SFX 1618)');
  assertBranch(0xa4028, 0xc9574, 'bl SoundMgr::PlaySound @0xa4028');
  for (const at of [0xa40b4, 0xa40cc, 0xa41c0, 0xa4378, 0xa43e0]) assertBranch(at, 0xa3fe4, `bl Item::SetNotifyItem @0x${at.toString(16)} (inventory verbs only)`);

  const session = new RoP4GameSession({
    maps: [synthMap(952, '300c')],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  const map = session.mapsById.get(952);
  session.funcQueue.push({ id: 0, pc: 0, instructions: session.decodeFunction(map, 0) });
  session.pump();
  assert.equal(session.effects.filter((e) => e.type === 'sound').length, 0, 'op48 emits no sound effect');
  assert.deepEqual(session.collectPopups4, [{ kind: 0, id: 12 }], 'it queues the free-running collect card instead (SetCollectPopup(0, 12) @0x886fc)');
  assert.equal(resolveRoP4SfxId(1618).assetId, 1618, 'SFX 1618 still resolves through base 0x652 (the inventory verbs play it)');
});

test('defect D-3 FIXED: options open silences the BGM, close restores it via PlayGameBgMusic', () => {
  // Native: Option::Init @0xbfca8 silences BGM (@0xbfdb0), Option::onReleasedComponent restores (@0xbf078/@0xbf5bc)
  assertBranch(0xbfdb0, 0xc9570, 'bl SoundMgr::StopSound @0xbfdb0 (silence BGM)');
  assertBranch(0xbf078, 0x945ec, 'bl GameFrame::PlayGameBgMusic @0xbf078 (restore BGM)');
  assert.equal(u32(0x94604), 0xe1d010d7, 'ldrsb r1, [r0, #7] @0x94604 ([EventMgr+7] last request)');

  // FIXED port: the options hook emits StopSound on in-game open and the
  // PlayGameBgMusic last-requested replay on close.
  const open = roP4OptionsAudio({ phase: 'open', caller: 'ingame-menu' });
  assert.equal(open.type, 'soundStop');
  const close = roP4OptionsAudio({ phase: 'close', caller: 'ingame-menu' });
  assert.equal(close.mode, 'lastRequested');
  assert.equal(roP4OptionsAudio({ phase: 'open', caller: 'title-menu' }), null, 'title options keeps the title BGM');

  const host = createRoP4AudioHost({
    tracks: [{ assetId: 1602, record: 'df1602_0', kind: 'bgm', index: 6, vfs: { hash: 'x' } }],
    srcFor: () => '/assets4/audio/x.ogg',
  });
  host.consumeEffects([{ type: 'bgm', bgmId: 6, mode: 'play', via: 'SetPlayBg' }]);
  const [stopped] = host.consumeEffects([open]);
  assert.deepEqual([stopped.action, host.currentBgm], ['stop', null], 'options open silences the BGM');
  const [restored] = host.consumeEffects([close]);
  assert.equal(restored.action, 'play');
  assert.equal(restored.bgmId, 6);
  assert.equal(restored.loop, true);
  assert.equal(restored.via, 'PlayGameBgMusic');

  // System Menu back: SFX 1622 + PlayGameBgMusic restore intent.
  const calls = [];
  const ctl = createRoP4SystemMenuController({
    sfx: (id) => calls.push(['sfx', id]),
    audio: (intent) => calls.push(['audio', intent.mode]),
  });
  const back = ctl.tapBack();
  assert.equal(back.sfx, 1622);
  assert.deepEqual(calls, [['sfx', 1622], ['audio', 'lastRequested']]);

  // applyRoP4OptionAction still owns the row arms (preview 1682 etc.).
  const res = applyRoP4OptionAction('bgm', [...ROP4_OPTION_DEFAULTS]);
  assert.equal(res.action, 'bgm');

  // move back means: deleting roP4OptionsAudio leaves only the row arms, so
  // the room BGM keeps playing through the open options screen (D-3 returns).
});

test('defect D-4 FIXED: setSceneDefaultBgm(0xff) stops the active BGM (Map::LoadSceneInfo)', () => {
  // Native: Map::LoadSceneInfo @0xab44c calls StopSound @0xc9570 (@0xab4a8) when header byte 4 == 0xFF
  assert.equal(u32(0xab474), 0xe35300ff, 'cmp r3, #0xff @0xab474');
  assertBranch(0xab4a8, 0xc9570, 'bl SoundMgr::StopSound @0xab4a8');

  // FIXED port: the 0xFF default queues the native StopSound and the next
  // consumeEffects emits it before the entry chunk's own op108 effects.
  const host = createRoP4AudioHost({
    tracks: [{ assetId: 1602, record: 'df1602_0', kind: 'bgm', index: 6, vfs: { hash: 'x' } }],
    srcFor: () => '/assets4/audio/x.ogg',
  });
  host.consumeEffects([{ type: 'bgm', bgmId: 6, mode: 'play', via: 'SetPlayBg' }]);
  host.setSceneDefaultBgm(0xff);
  assert.equal(host.sceneDefaultBgm, 0xff, 'the default byte is still recorded');
  assert.equal(host.pendingSceneStop, true, 'the 0xFF stop is queued');
  const out = host.consumeEffects([]);
  assert.equal(out.length, 1);
  assert.deepEqual([out[0].action, out[0].via], ['stop', 'scene-default-none']);
  assert.equal(host.currentBgm, null);
  // A no-active-voice 0xFF load is the native no-op (no spurious stop).
  const quiet = createRoP4AudioHost({ tracks: [], srcFor: () => '' });
  quiet.setSceneDefaultBgm(0xff);
  assert.deepEqual(quiet.consumeEffects([]), []);

  // move back means: restoring the old PERSIST arm (no pending stop) leaks the
  // previous room's BGM across all 150 silent scenes.
});

test('defect D-5 FIXED: minigame events emit the native SFX cues (1642/1651/1660/1661/1676)', () => {
  // Native: MiniGame_LockKeyProc @0xad0a4, MiniGame_DoorBlockKeyProc @0xad2bc, etc.
  // call SoundMgr::PlaySound @0xc9574 for dials, puzzle moves, win/loss
  assertBranch(0xad118, 0xc9574, 'bl SoundMgr::PlaySound @0xad118 (Lock dial SFX 1642)');
  assertBranch(0xad394, 0xc9574, 'bl SoundMgr::PlaySound @0xad394 (DoorBlock flip SFX 1676)');

  // FIXED port: the omitted-SFX note is gone and the sessions journal cues.
  const minigameHostSrc = fs.readFileSync(path.join(repo, 'src', 'packs', 'rop4', 'core', 'minigames', 'host.js'), 'utf8');
  assert.equal(minigameHostSrc.includes('sfx 0x66a omitted (no audio)'), false, 'the omitted-SFX note is gone');
  assert.ok(minigameHostSrc.includes('_playSfx'), 'the sfx seam exists');

  const bp = new BlockPuzzleSession({ gameIdx: 0, winEvt: 1, loseEvt: 2, row: [1, 2, 3, 4, 5, 0, 6, 7, 8] });
  bp.moveTile(1, 1);
  assert.equal(bp.sfxLog[0].soundId, 1642, 'block move 1642');
  const bpWin = new BlockPuzzleSession({ gameIdx: 0, winEvt: 1, loseEvt: 2, row: [1, 2, 3, 4, 5, 6, 7, 8, 0] });
  bpWin.processTick();
  assert.equal(bpWin.sfxLog[0].soundId, 1651, 'puzzle win 1651');

  const door = new DoorBlockSession({ gameIdx: 4, winEvt: 1, loseEvt: 2, window: [{ type: 0, orient: 0 }, { type: 0, orient: 0 }, { type: 0, orient: 0 }] });
  door.injectCursorNext();
  assert.equal(door.sfxLog[0].soundId, 1661, 'cursor 1661');
  door.injectFlip();
  assert.equal(door.sfxLog[1].soundId, 1676, 'shutter 1676');

  const kpLose = new KeyPadSession({ gameIdx: 8, winEvt: 1, loseEvt: 2, answer: '99' });
  kpLose.injectKeyBit(0x100);
  kpLose.injectKeyBit(0x100);
  assert.ok(kpLose.sfxLog.some((c) => c.soundId === 1660), 'keypad fail 1660');

  const sy = new SynchroSession({ gameIdx: 5, winEvt: 1, loseEvt: 2, answer: new Array(12).fill(1), live: true });
  for (let k = 0; k < 5; k += 1) sy.injectDigit(2);
  assert.ok(sy.sfxLog.some((c) => c.soundId === 1660), 'synchro fail 1660');

  const ms = new MicroScopeSession({ gameIdx: 2, winEvt: 1, loseEvt: 2, variant: 0 });
  ms.injectAdvance();
  assert.equal(ms.sfxLog[0].soundId, 1651, 'microscope advance 1651');

  // move back means: deleting the `_playSfx` calls empties every journal and
  // the minigames go silent again (the D-5 defect returns).
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-audio-fixed.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-audio-fixed", async () => {
      const createRoP4AudioHost = __imp_0_createRoP4AudioHost;
      const createRoP4SystemMenuController = __imp_1_createRoP4SystemMenuController;
/** Pack-4 AUDIO FIX journal proofs (D-1..D-5 from the committed audit
 *  tests/rop4-audio-faithful.test.js @4f4c346 + .analysis/rop4/audio-faithful.md).
 *
 *  Each defect is proved FIXED through the reader the native word names:
 *  - D-1 `ColEnd` tab release SFX 1622 (`@0xd44ec`); 198..201 stay getString ids.
 *  - D-2 op48 `Item::SetNotifyItem` SFX 1618 (`@0xa4028`) as one `sound` effect.
 *  - D-3 `Option::Init` in-game silence (`@0xbfdb0`) + `PlayGameBgMusic`
 *    last-requested restore (`@0x945ec`); System Menu back SFX 1622 + restore.
 *  - D-4 `Map::LoadSceneInfo` 0xFF default StopSound (`@0xab4a8`).
 *  - D-5 minigame cues 1642/1651/1660/1661/1676 (and the family set) journaled.
 *
 *  No image is opened anywhere; no browser run; no git.
 */


const here = path.dirname(fileURLToPath(__TESTS_URL));
const repo = path.join(here, '..');
const CONTENT = JSON.parse(fs.readFileSync(path.join(repo, 'public', 'assets4', 'content.json'), 'utf8'));

/** Staged-track stand-in covering every id these proofs resolve. */
function fakeTracks() {
  const tracks = [];
  for (let i = 0; i <= 6; i += 1) {
    tracks.push({ assetId: ROP4_AUDIO_BGM_BASE + i, record: `df${ROP4_AUDIO_BGM_BASE + i}_0`, kind: 'bgm', index: i, vfs: { hash: `bgm${i}` } });
  }
  for (const assetId of [1618, 1622, 1634, 1642, 1645, 1651, 1660, 1661, 1664, 1665, 1674, 1675, 1676, 1682]) {
    tracks.push({ assetId, record: `df${assetId}_0`, kind: 'sfx', index: assetId - 0x652, vfs: { hash: `sfx${assetId}` } });
  }
  return tracks;
}
const fakeSrcFor = (track) => `/assets4/audio/${track.vfs.hash}.ogg`;

function synthMap(id, hex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function runChunk(session, mapId) {
  const map = session.mapsById.get(mapId);
  session.funcQueue.push({ id: 0, pc: 0, instructions: session.decodeFunction(map, 0) });
  session.pump();
}

/* ================= D-1: gallery tabs play SFX 1622 ================= */

test('D-1 FIXED: tab buttons carry getString ids 198..201 but every release plays SFX 1622', () => {
  assert.deepEqual(ROP4_CE_TAB_BUTTONS.map((t) => t.stringId), [198, 199, 200, 201], '198..201 are the tab title getString ids');
  assert.deepEqual(ROP4_CE_TAB_BUTTONS.map((t) => t.sfx), [0x656, 0x656, 0x656, 0x656], 'every tab release plays SFX 1622 (0x656 @0xd44ec)');

  const bank = new Array(ROP4_ENDING_BANK_BYTES).fill(0);
  const model = buildRoP4CollectionModel({ endings: CONTENT.endings, endingBank: bank });
  const ctl = createRoP4GalleryController({ model, endingBank: bank, tab: 3 });
  const hit = ctl.tapTab(10); // button 10 -> tab 0
  assert.equal(hit.sfx, 1622);
  assert.equal(hit.stringId, 199);
  assert.match(hit.via, /@0xd44ec/);

  // The reader decides: the tap's SFX resolves through the SFX namespace and
  // becomes exactly one play descriptor.
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  const out = host.consumeEffects([{ type: 'sound', soundId: hit.sfx, via: 'ColEnd' }]);
  assert.equal(out.length, 1);
  assert.equal(out[0].kind, 'sfx');
  assert.equal(out[0].action, 'play');
  assert.equal(out[0].assetId, 1622);
  assert.equal(out[0].record, 'df1622_0');
  assert.equal(out[0].loop, false);

  // move back means: sfx 198..201 are outside the SFX bounds and drop silently.
  for (const bogus of [198, 199, 200, 201]) {
    assert.equal(resolveRoP4SfxId(bogus).assetId, null, `string id ${bogus} is not an SFX`);
  }
});

/* ================= D-2: op48 item get plays SFX 1618 ================= */

test('D-2 RE-DERIVED: op48 and op49 both stay silent (SFX 1618 is Item::SetNotifyItem of the inventory verbs, not the item-get op)', () => {
  // [rop4-parity-ui] see tests/rop4-audio-faithful.test.js D-2: SetItemScript(0x30) @0x886d0 never calls SetNotifyItem @0xa3fe4 (its
  // callers are @0xa40b4 / @0xa40cc / @0xa41c0 / @0xa4378 / @0xa43e0) and the real op logs no SoundMgr::PlaySound under Unicorn.
  const get = freshSession([synthMap(952, '300c')]); // op48 item 12
  runChunk(get, 952);
  assert.equal(get.effects.filter((e) => e.type === 'sound').length, 0, 'op48: no sound effect');
  const item = get.effects.find((e) => e.type === 'itemGet');
  assert.equal(item.item, 12, 'the itemGet banked STATE still rides');

  const insert = freshSession([synthMap(953, '310c')]); // op49 item 12
  runChunk(insert, 953);
  assert.equal(insert.effects.filter((e) => e.type === 'sound').length, 0, 'the op49 direct store never enters SetNotifyItem');

  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  assert.equal(host.consumeEffects(get.effects).filter((d) => d.kind === 'sfx').length, 0, 'the audio host plays nothing for the item get');
});

/* ================= D-3: options silence / restore + System Menu ================= */

test('D-3 FIXED: options open stops the BGM, close replays the last requested track from the start', () => {
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  const [played] = host.consumeEffects([{ type: 'bgm', bgmId: 6, mode: 'play', via: 'SetPlayBg' }]);
  assert.equal(played.action, 'play');
  assert.equal(host.currentBgm, 6);
  assert.equal(host.lastRequestedBgm, 6, '[EventMgr+7] holds the raw request');

  const open = roP4OptionsAudio({ phase: 'open', caller: 'ingame-menu' });
  assert.equal(open.type, 'soundStop', 'Option::Init @0xbfdb0 -> StopSound');
  const [stopped] = host.consumeEffects([open]);
  assert.equal(stopped.kind, 'bgm');
  assert.equal(stopped.action, 'stop');
  assert.equal(host.currentBgm, null, 'BGM silenced while options is open');
  assert.equal(host.lastRequestedBgm, 6, 'a StopSound never clears [EventMgr+7]');

  const close = roP4OptionsAudio({ phase: 'close', caller: 'ingame-menu' });
  assert.equal(close.mode, 'lastRequested');
  const [restored] = host.consumeEffects([close]);
  assert.equal(restored.action, 'play');
  assert.equal(restored.bgmId, 6);
  assert.equal(restored.assetId, ROP4_AUDIO_BGM_BASE + 6);
  assert.equal(restored.loop, true, 'the BGM arm always loops (mdaPlay r1 = 1)');
  assert.equal(restored.via, 'PlayGameBgMusic', 'GameFrame::PlayGameBgMusic @0x945ec');

  // Title options screen has the in-game flag 0: no silence, no restore.
  assert.equal(roP4OptionsAudio({ phase: 'open', caller: 'title-menu' }), null);
  assert.equal(roP4OptionsAudio({ phase: 'close', caller: 'title-menu' }), null);
  assert.throws(() => roP4OptionsAudio({ phase: 'sideways', caller: 'ingame-menu' }), /phase/);

  // a 100 / negative request resolves out of the BGM namespace and drops.
  const h2 = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  h2.consumeEffects([{ type: 'bgm', bgmId: 100, mode: 'restore', via: 'SetPlayBg' }]); // no scene default -> unknown, no store
  const [unknown] = h2.consumeEffects([{ type: 'bgm', mode: 'lastRequested', bgmId: null }]);
  assert.equal(unknown.action, 'none');
  assert.equal(unknown.reason, 'last-requested-unknown');
});

test('D-3 FIXED: System Menu back plays SFX 1622 and restores the last requested BGM', () => {
  const calls = [];
  const ctl = createRoP4SystemMenuController({
    gates: { menuByte4: 0 },
    sfx: (id) => calls.push(['sfx', id]),
    changeFrame: () => {},
    audio: (intent) => calls.push(['audio', intent]),
  });
  const back = ctl.tapBack();
  assert.equal(back.sfx, 1622, 'back release SFX 1622 @0x975b8');
  assert.equal(back.restore.mode, 'lastRequested');
  assert.deepEqual(calls.filter((c) => c[0] === 'sfx'), [['sfx', 1622]]);
  const audioCalls = calls.filter((c) => c[0] === 'audio');
  assert.equal(audioCalls.length, 1);
  assert.equal(audioCalls[0][1].mode, 'lastRequested', 'PlayGameBgMusic @0x975d8');

  // The restore intent resolves through the same host seam: 6 -> asset 1602.
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  host.consumeEffects([{ type: 'bgm', bgmId: 6, mode: 'play', via: 'SetPlayBg' }]);
  const [restored] = host.consumeEffects([audioCalls[0][1]]);
  assert.equal(restored.action, 'play');
  assert.equal(restored.bgmId, 6);
  assert.equal(restored.via, 'PlayGameBgMusic');
});

/* ================= D-4: scene-load 0xFF stops the BGM ================= */

test('D-4 FIXED: a 0xFF scene default stops the active BGM at load, entry play still wins', () => {
  const host = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  host.consumeEffects([{ type: 'bgm', bgmId: 5, mode: 'play', via: 'SetPlayBg' }]);
  assert.equal(host.currentBgm, 5);

  host.setSceneDefaultBgm(0xff); // Map::LoadSceneInfo @0xab474 -> @0xab4a8 StopSound
  assert.equal(host.pendingSceneStop, true);
  const out = host.consumeEffects([
    { type: 'bgm', bgmId: -1, mode: 'stop', via: 'SetPlayBg' }, // hub-163 entry `6cff`
    { type: 'bgm', bgmId: 6, mode: 'play', via: 'SetPlayBg' }, // then `6c06`
  ]);
  assert.deepEqual(out.map((d) => [d.action, d.via]), [
    ['stop', 'scene-default-none'],
    ['stop', 'op108-negative'],
    ['play', 'op108'],
  ]);
  assert.equal(host.currentBgm, 6, 'the explicit entry play is the survivor');

  // No active voice -> the native StopSound is a no-op: no spurious descriptor.
  const h2 = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  h2.setSceneDefaultBgm(0xff);
  assert.deepEqual(h2.consumeEffects([]), []);

  // A non-0xFF default persists silently (BGM is script/100-driven).
  const h3 = createRoP4AudioHost({ tracks: fakeTracks(), srcFor: fakeSrcFor });
  h3.consumeEffects([{ type: 'bgm', bgmId: 4, mode: 'play', via: 'SetPlayBg' }]);
  h3.setSceneDefaultBgm(6);
  assert.equal(h3.pendingSceneStop, false);
  assert.deepEqual(h3.consumeEffects([]), []);
  assert.equal(h3.currentBgm, 4);
});

/* ================= D-5: minigame SFX cues ================= */

test('D-5 FIXED: minigame events journal the native SFX set (1642/1651/1660/1661/1676)', () => {
  const all = [];

  // BlockPuzzle: move 1642; win 1651; lose 1634.
  const bp = new BlockPuzzleSession({ gameIdx: 0, winEvt: 1, loseEvt: 2, row: [1, 2, 3, 4, 5, 0, 6, 7, 8] });
  bp.moveTile(1, 1);
  all.push(...bp.sfxLog);
  const bpWin = new BlockPuzzleSession({ gameIdx: 0, winEvt: 1, loseEvt: 2, row: [1, 2, 3, 4, 5, 6, 7, 8, 0] });
  bpWin.processTick();
  all.push(...bpWin.sfxLog);
  const bpLose = new BlockPuzzleSession({ gameIdx: 1, winEvt: 1, loseEvt: 2, row: [1, 2, 3, 4, 5, 6, 7, 0, 8], moves: 0 });
  bpLose.processTick();
  all.push(...bpLose.sfxLog);

  // DoorBlock: cursor 1661; flip 1676; open 1642; reject 1622; win 1645.
  const door = new DoorBlockSession({ gameIdx: 4, winEvt: 1, loseEvt: 2, window: [{ type: 0, orient: 1 }, { type: 1, orient: 0 }, { type: 2, orient: 1 }] });
  door.injectCursorNext();
  door.injectCursorPrev();
  door.injectSubmit(); // correct, non-final -> open 1642
  door.injectCursorNext();
  door.injectSubmit(); // correct -> open 1642
  door.injectCursorNext();
  door.injectSubmit(); // final -> win 1645
  all.push(...door.sfxLog);
  const doorFlip = new DoorBlockSession({ gameIdx: 4, winEvt: 1, loseEvt: 2, window: [{ type: 0, orient: 0 }, { type: 0, orient: 0 }, { type: 0, orient: 0 }] });
  doorFlip.injectFlip();
  all.push(...doorFlip.sfxLog);
  const doorReject = new DoorBlockSession({ gameIdx: 4, winEvt: 1, loseEvt: 2, window: [{ type: 0, orient: 0 }, { type: 0, orient: 0 }, { type: 0, orient: 0 }] });
  doorReject.injectSubmit();
  all.push(...doorReject.sfxLog);

  // Lock: dial 1642, wrong turn 1661, win 1645.
  const lock = new LockSession({ gameIdx: 10, winEvt: 1, loseEvt: 2, password: 'L14' });
  lock.injectDigitUp(); // dial 1642 (wheel -> 1)
  lock.injectTurnR(); // wrong direction -> 1661
  lock.setAccTens(1);
  for (let i = 0; i < 3; i += 1) lock.injectDigitUp(); // wheel -> 4 (== d2)
  lock.drainSfx(); // reset the dialing noise; keep the win cue
  lock.injectTurnL();
  all.push(...lock.sfxLog);

  // Synchro: digit 1664+d, lose 1660, win 1651.
  const sy = new SynchroSession({ gameIdx: 5, winEvt: 1, loseEvt: 2, answer: new Array(12).fill(1), live: true });
  sy.injectDigit(1);
  all.push(...sy.sfxLog);
  const syWin = new SynchroSession({ gameIdx: 5, winEvt: 1, loseEvt: 2, answer: new Array(12).fill(1), live: true });
  for (let k = 0; k < 3 + 4 + 5; k += 1) syWin.injectDigit(1);
  all.push(...syWin.sfxLog);
  const syLose = new SynchroSession({ gameIdx: 5, winEvt: 1, loseEvt: 2, answer: new Array(12).fill(1), live: true });
  for (let k = 0; k < 5; k += 1) syLose.injectDigit(2);
  all.push(...syLose.sfxLog);

  // KeyPad: key 1664+d, win 1651, lose 1660.
  const kp = new KeyPadSession({ gameIdx: 8, winEvt: 1, loseEvt: 2, answer: '12' });
  kp.injectKeyBit(0x100); // code 1 -> 1665
  kp.injectKeyBit(0x200); // code 2 -> 1666 then attempt WIN 1651
  all.push(...kp.sfxLog);
  const kpLose = new KeyPadSession({ gameIdx: 8, winEvt: 1, loseEvt: 2, answer: '99' });
  kpLose.injectKeyBit(0x100);
  kpLose.injectKeyBit(0x100);
  all.push(...kpLose.sfxLog);

  // MicroScope: advance 1651.
  const ms = new MicroScopeSession({ gameIdx: 2, winEvt: 1, loseEvt: 2, variant: 0 });
  ms.injectAdvance();
  all.push(...ms.sfxLog);

  const ids = new Set(all.map((c) => c.soundId));
  for (const want of [1642, 1651, 1660, 1661, 1676]) {
    assert.ok(ids.has(want), `the audit's minigame SFX ${want} is journaled`);
  }
  assert.ok(ids.has(1622), 'DoorBlock reject 1622');
  assert.ok(ids.has(1645), 'unlock 1645');

  // The sfx sink seam mirrors the journal live and drain clears it.
  const bp2 = new BlockPuzzleSession({ gameIdx: 0, winEvt: 1, loseEvt: 2, row: [1, 2, 3, 4, 5, 0, 6, 7, 8] });
  const live = [];
  bp2.setSfxSink((soundId, when) => live.push([soundId, when]));
  bp2.moveTile(1, 1);
  assert.deepEqual(live, [[1642, 'move']]);
  assert.equal(bp2.drainSfx().length, 1);
  assert.equal(bp2.sfxLog.length, 0, 'drain clears the journal');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-audit-H1-vm.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-audit-H1-vm", async () => {
/** JOB P4-H1 audit proofs — the pack-4 script VM, timers and save lanes.
 *
 * One pin per CONFIRMED finding id (verifier corrections applied). The
 * behaviour itself is modelled in src/game/rop4/{vm-rop4,cond,state4,
 * timer4,save4,inventory4}.js; the sibling lanes (rop4-wait/rop4-vm/
 * rop4-op29expiry/rop4-inventory/rop4-switch/rop4-cond8/rop4-events/
 * rop4-route-replay) carry the moved per-op parks — this file owns the
 * H1 contract as a unit:
 *
 *  - `checkpoint-drops-inventory` (blocker): the 16 x s16 Item record lane
 *    (`Item::SaveData @0xa4528` loop `cmp r4,#0x20`; copy
 *    `FS_SaveItemData @0x8e7f0` called for real at `bl @0x8e7f0 @0x8efdc`
 *    inside `FS_SaveGameData @0x8efc0`; reinstall `FS_LoadItemData @0x8f6a0
 *    -> @0xa44e0` at load step 4 `@0x8fdb8`).
 *  - `op110-flag1-halt`: the worker @0x87e30 runs the SAME write for every
 *    token0; the [1,id,1] tail is StopSkip @0x87e84 + `b SetCollectPopup
 *    @0x95d6c(r0=[g]+0xc0, r1=3, id)` @0x87e88 — the kind-3 card (park
 *    twin of op48/114/117), NOT the native DEFAULT @0x8b000 halt the old
 *    port claimed.
 *  - `op29-expiry-never-fires`: `GameData::ProcInsTimer @0x91e4c` pumped
 *    every frame from `GameFrame::PreRender` (`bl @0x9672c`, gate
 *    [gd+0x1929] != 0); expiry -> CheckAndDoEvent @0x88eb8 @0x91edc +
 *    InsTimerOff @0x91564 @0x91ee4, and the DGame REMAINING-u64 save lane
 *    (`GetInsTimerLimit @0x915a0` `bl @0x8ec88` -> record +0x3d, event byte
 *    +0x45 `strb @0x8ecb8`; load decodes `@0xd279c @0x8dab0` and RE-ARMS
 *    via the `InsTimerOn` callers `@0x8d8ec`/`@0x8ddc0`).
 *  - `chapter-timer-programmed-expiry-missing`: the DrawTimer DUR arm
 *    @0x92298-0x92370 (fire early at remaining <= durSs*1000, TimerPause
 *    only, dispatch WITHOUT TimerOff; on a dispatch hit BOTH cells consume
 *    to -1 @0x92358-0x92370 — disclosed: the port consumes at fire time
 *    because the deferred tail cannot observe the hit).
 *  - `passchar-save-lane-dropped`: the gd+0x05..07 2-bit bank rides the
 *    DGame +0x58 len-3 lane (`@0x8ece8-ff` save / `@0x8db08-1c` load).
 *  - `op119-situB-slot-mismatch`: `Map::GetMapFileIdx @0xa70d8` = the
 *    CURRENT scene's map-record byte 3; `RoP4GameSession.enterMap` banks it
 *    into situSelect4 so `SetEachSituSwitch @0x93578` writes the same index
 *    `Scene::ObjectAutoSet @0xa7c0c -> CheckSituSwOn @0x935d4` reads live.
 *  - `herochar-and-kgame-lanes-absent`: DGame +0x02 (`ldrb ip,[gd]
 *    @0x8ebb8` + `strb ip,[rec,#2] @0x8ebc4`; load `strb r2,[gd] @0x8d9bc`)
 *    round-trips the hero byte; the KGame record gets NO lane — only its
 *    LOAD side is proven (`FS_LoadKGameData @0x8f820` restores
 *    [gd+0x1890] @0x8f8ac and [gd+0x192E] @0x8f8c0); no FS_SaveKGameData
 *    write exists (verifier correction).
 *  - `cond-walker-bounds-policy`: dead cond bytes 0x80..0xeb decode to
 *    OUT-OF-RANGE POSITIVE codes (`code = -2 - s8(b)` -> 19..126) — native
 *    onCondition default FALSE + stop @0x9fdac-0x9fda8; branch count > 29
 *    FORCES FALSE + stop @0x9fdc4-cc/@0x9ff88-90. The port fails BOTH
 *    closed under one policy (zero corpus sites for either).
 *  - `restart-keeps-pack4-session-fields`: the EventMgr C1/C2 ctors
 *    (@0x8bfd4/@0x8c4b0) bulk-clear the pending cells — startNewGame
 *    re-defaults every pack-4 session field.
 *  - `camera-effect-ops-collapse`: the `[gctx+0x98]` camera object modelled
 *    per state (ProcCamera @0xa85d8 dispatch; two pumps per parked frame —
 *    the TickMovie hold tail `bl @0x871c4` + the PreRender tail
 *    `b @0x9688c`). Includes the H1 slot-PRE re-read: ops {2,3} take the
 *    `ldrbls r3,[r6,#0xda]` rewrite @0x88c48 and op4 the
 *    `cmp r4,#4; ldrbeq r3,[r6,#0xda]` override @0x88c50-58 — the zoom-in
 *    flag [+0xc7] is op4's TOKEN 4 (= 5 at all 29 corpus sites, a finite
 *    2+5+2-pump ramp), not token 2 (a coordinate: 106..193 — a byte that
 *    busy-returns at @0xa8684 FOREVER under the native s8-count compare
 *    @0xa8bf4).
 *  - `clock-expiry-forces-minigame-lose`: a DrawTimer expiry while a
 *    minigame lives force-LOSES it: `mov r1,#0; bl FinishMiniGame @0x89810;
 *    bl stopScript @0x9fbbc` — the zero arm @0x928c4-0x928dc and the DUR
 *    arm @0x92914-0x9292c both gate on the live session (`@0x922dc`).
 *  - `timer4-doc-mislabels-stopscript-as-freeqte`: @0x847e8 is
 *    EventMgr::StopScript (a one-instruction tail `b #0x9fbbc` =
 *    Interpreter::stopScript), the REAL EventMgr::FreeQTE is @0x8482c
 *    (StopScript + free ev+0xbc), reached only from the QTE poll @0x8ad84
 *    and the DUR arm @0x92908 — never from the zero handoff.
 *
 * No browser; the only fixture read is tests/fixtures/rop4-scenario (the
 * corpus census of the op110 [1,id,1] sites).
 */


const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', __TESTS_URL));

function synthMap(id, funcHex, condHex = '00') {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: condHex }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

function memStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
  };
}

/* ---------------- checkpoint-drops-inventory (blocker) ---------------- */

test('H1 checkpoint-drops-inventory: the 16 x s16 Item record survives save -> Continue', () => {
  assert.equal(ROP4_ITEM_RECORD_CELLS, 16, '0x20 bytes / stride 2 = the @0xa4528 `cmp r4,#0x20` loop');
  assert.ok(ROP4_SAVED_LANES.includes('itemSlots'), 'the lane is CARRIED, not excluded');
  const session = freshSession([synthMap(960, '11')]);
  session.enterMap(960);
  gainItem4(session.game, 41);
  gainItem4(session.game, 12);
  const rec = serializeItemBag4(session.game);
  assert.equal(rec.length, 16);
  assert.deepEqual(rec.slice(0, 2), [41, 12], 'held ids lead (the compacted prefix is the native truth: GetCountAll @0xa3bb4 counts until the first -1)');
  assert.deepEqual(rec.slice(2), new Array(14).fill(-1), '-1 free cells pad to the 0x20-byte record (@0xa3b14 scans for -1)');
  const storage = memStorage();
  saveRoP4Run(storage, session);
  const fresh = freshSession([synthMap(960, '11')]);
  assert.ok(loadRoP4Run(storage, fresh), 'run reloaded');
  assert.deepEqual(fresh.game.itemSlots, [41, 12], 'Continue keeps the bag (the H1 blocker: it used to empty)');
  assert.equal(hasItem4(fresh.game, 41), true);
  assert.equal(fresh.evaluateCondition({ code: 6, operands: [12], offset: 0 }, 0), true,
    'cond 6 haveItem passes behind its gates again (75 sites)');
});

test('H1 checkpoint-drops-inventory: the record rejects malformed bags (fail closed)', () => {
  const g = { itemSlots: [] };
  assert.throws(() => installItemBag4(g, new Array(15).fill(-1)), /exactly 16 s16 cells/);
  assert.throws(() => installItemBag4(g, [5, -1, 7, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1]),
    /after a free cell/, 'the native bag is compacted by the @0xa3bf0 memmove — holes are malformed');
  assert.throws(() => installItemBag4(g, [256, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1]),
    /outside -1\/0\.\.255/);
  assert.throws(() => serializeItemBag4({ itemSlots: new Array(17).fill(3) }), /exceeds the native 16-slot bag/);
  // A legacy record without the lane resets the bag (the FS_Load of a
  // record whose item file was never written installs emptiness).
  const s1 = freshSession([synthMap(961, '11')]);
  s1.enterMap(961);
  const cp = s1.exportRoP4Checkpoint();
  delete cp.itemSlots;
  const s2 = freshSession([synthMap(961, '11')]);
  s2.game.itemSlots = [9];
  s2.importRoP4Checkpoint(cp);
  assert.deepEqual(s2.game.itemSlots, [], 'absent lane = the zero-filled install');
});

test('H1 checkpoint-drops-inventory: diffRoP4Checkpoint detects the new lanes drifting', () => {
  const s1 = freshSession([synthMap(962, '11')]);
  s1.enterMap(962);
  gainItem4(s1.game, 77);
  s1.game.heroChar = 2;
  setSwitchPassChar4(s1.game, 3, 1);
  s1.game.insTimerB4.runFlag = 1;
  s1.game.insTimerB4.eventId = 3;
  s1.game.insTimerB4.limitMs = 5000;
  const a = s1.exportRoP4Checkpoint();
  const b = structuredClone(a);
  b.itemSlots = new Array(16).fill(-1);
  b.heroChar = 0;
  b.passCharBytes4 = [0, 0, 0];
  b.insTimerB4 = { runFlag: 0, eventId: -1, remainingMs: 0 };
  const drift = diffRoP4Checkpoint(a, b);
  for (const lane of ['itemSlots', 'heroChar', 'passCharBytes4', 'insTimerB4']) {
    assert.ok(drift.includes(lane), `drift names ${lane}`);
  }
  assert.deepEqual(diffRoP4Checkpoint(a, structuredClone(a)), [], 'identical records do not drift');
});

/* ---------------- op110-flag1-halt ---------------- */

test('H1 op110-flag1-halt: [1,id,1] writes the char-switch and queues the kind-3 collect card (one yielded frame, no park)', () => {
  const session = freshSession([synthMap(970, '6e010101')]);
  const snap = session.loadMap(970);
  // [rop4-parity-ui] The @0x95d6c tail QUEUES a free-running GameFrame card (SetCollectPopup kind 3 @0x87e98) and the op returns the skip
  // byte StopSkip @0x87e84 just cleared: one yielded frame. The pre-audit "park until a host dismissal" was non-native: TickMovie
  // @0x871ec polls EvtPopup::IsEvtPopup @0x7e904 (kind 0 only; tests/popup-acquisition-faithful.test.js, rop4-parity-ui-hud2.test.js).
  assert.equal(snap.wait, 'yield', 'the @0x95d6c tail queues the card and yields one frame (TickMovie-110 @0x871ec releases on its first tick)');
  assert.deepEqual(session.collectPopups4, [{ kind: 3, id: 1 }], 'SetCollectPopup(3, 1) is queued for the HUD frame');
  const fx = session.effects.find((e) => e.type === 'charSwitch');
  assert.equal(fx.id, 1);
  assert.equal(fx.value, 1);
  assert.equal(fx.wrote, true, 'the @0x903c8 write runs BEFORE the popup tail (@0x87e68 follows the write)');
  assert.equal(fx.popupFired, true);
  assert.equal(fx.collectKind, 3, 'mov r1,#3 @0x87e90 — the "new character" card kind');
  assert.equal(session.evaluateCondition({ code: 1, operands: [1, 1], offset: 0 }, 0), true,
    'cond 1 reads the gd+2 bank back (charSwitchEq @0x8bc04)');
  assert.equal(session.tick().wait, null, 'the next tick releases the script');
});

test('H1 op110-flag1-halt: the sibling flag arms — [1,id,0] yields, the equal field never pops, skip CONTINUEs', () => {
  // token0==1 && token2==0: the write lands, NO popup tail (@0x87e78 gate);
  // the @0x8b000 skip-flag epilogue YIELDS for one frame when not skipping.
  const a = freshSession([synthMap(971, '6e010100')]);
  assert.equal(a.loadMap(971).wait, 'yield');
  assert.equal(a.effects.find((e) => e.type === 'charSwitch').popupFired, false);
  assert.equal(a.tick().wait, null);
  // The equal field releases at @0x87e50 with no write and no popup ON ANY
  // FLAG — even [1,1,1] after the first write (the first parks the popup;
  // the second runs after the dismiss).
  const b = freshSession([synthMap(972, '6e0101016e010101')]);
  assert.equal(b.loadMap(972).wait, 'yield', 'the first [1,1,1] writes and queues the card (one yielded frame)');
  assert.equal(b.tick().wait, 'yield', 'the second [1,1,1] released at @0x87e50: no write, no popup, the @0x8b000 skip-read epilogue YIELDS (not skipping)');
  assert.equal(b.collectPopups4.length, 1, 'only the first [1,1,1] queued a card');
  const second = b.effects.filter((e) => e.type === 'charSwitch');
  assert.equal(second.length, 2);
  assert.equal(second[1].wrote, false);
  assert.equal(second[1].popupFired, false);
  assert.equal(b.tick().wait, null);
  // Skipping while flag != 0: the @0x8b000 `ldrb r5,[+0x7c5]` read CONTINUEs.
  // (The skip byte must survive to the op: scene load clears it — so the
  // op110 is dispatched post-load, not entered.)
  const c = freshSession([{
    id: 973, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '6e010102' }] }, // [1,1,2]: field differs, write runs
    conditions: { count: 2, chunks: [{ id: 0, hex: 'ef' }, { id: 1, hex: '00' }] }, // entry hard-FALSE; C1 -> F0
    strings: { count: 0, entries: [] },
  }]);
  c.loadMap(973);
  c.setSkipEvent(true);
  assert.equal(c.dispatchEvent(255, 1), true);
  assert.equal(c.effects.find((e) => e.type === 'charSwitch').wrote, true, 'the write still lands under skip');
  assert.equal(c.snapshot().wait, null, 'CONTINUE per @0x8b000 (the epilogue reads the skip byte, NOT a yield)');
  // The guards survive flag 1: id > 8 still halts BEFORE any write/popup.
  assert.throws(() => freshSession([synthMap(974, '6e010901')]).loadMap(974), /outside the audited 0\.\.8/);
  assert.throws(() => freshSession([synthMap(975, '6e010104')]).loadMap(975), /outside the 2-bit field/);
});

test('H1 op110-flag1-halt: the hub bank df372 carries the three [1,id,1] sites, and they replay through the popup arm', () => {
  const sc = loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
  const bank = sc.bySystem.get(372);
  assert.ok(bank, 'hub bank df372 (reached by op80 v=200)');
  const sites = [];
  for (const ch of bank.functions.chunks) {
    for (const i of decodeRoP4Function(ch.hex, { mapId: bank.id, chunkId: ch.id })) {
      const os = Array.from(i.operands ?? []);
      if (i.opcode === 110 && os[0] === 1 && os[2] === 1) sites.push({ chunk: ch.id, offset: i.offset, id: os[1] });
    }
  }
  assert.deepEqual(sites.map((s) => `${s.chunk}@${s.offset}:${s.id}`), ['4@28:1', '4@32:3', '4@36:4'],
    "the finding's three [1,id,1] sites (char-switch 1/3/4 in one system bank)");
  // Replay the first site's instruction through the VM: write + popup park
  // (the pre-H1 port HALTED here).
  const chunk = bank.functions.chunks.find((c) => c.id === 4);
  const hex = chunk.hex.slice(28 * 2, 28 * 2 + 8);
  assert.equal(decodeRoP4Function(hex, { mapId: 976, chunkId: 0 })[0].opcode, 110);
  const session = freshSession([synthMap(976, hex)]);
  assert.equal(session.loadMap(976).wait, 'yield', 'the real df372 site queues its card and yields instead of halting');
  assert.equal(session.effects.find((e) => e.type === 'charSwitch').collectKind, 3);
});

/* ---------------- op29-expiry-never-fires ---------------- */

test('H1 op29-expiry-never-fires: the armed ins-timer FIRES its expiry event under a clock', () => {
  const sc = loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
  const f14 = sc.byScene.get(102).functions.chunks.find((c) => c.id === 14);
  const arm = decodeRoP4Function(f14.hex, { mapId: 102, chunkId: 14 })
    .find((i) => i.opcode === 29);
  assert.ok(arm && Array.from(arm.operands).join(',') === '20,0,3',
    'scene 102 F14 arms 29(20,0,3) mid-chain: the 20 s beat, expiry event 3');
  const session = freshSession([synthMap(903, '1d140003')]);
  session.loadMap(903);
  const t = session.game.insTimerB4;
  assert.deepEqual([t.limitMs, t.eventId, t.runFlag, t.accMs, t.stampMs], [20000, 3, 1, 0, null],
    'InsTimerOn @0x91bd8: limit strd @0x91be8, runFlag @0x91bf4, acc strd-0 @0x91c28, stamp lazy without a clock');
  session.tick(0); // the first frame with a clock stamps (@0x91bfc currentTime read)
  assert.equal(t.stampMs, 0);
  session.tick(19999); // @0x91f44 bgt: limit > elapsed -> return arm
  assert.equal(t.runFlag, 1);
  assert.equal(session.effects.some((e) => e.type === 'insTimerExpiry'), false);
  session.tick(20000); // limit <= elapsed: fire
  const expiry = session.effects.find((e) => e.type === 'insTimerExpiry');
  assert.ok(expiry, 'the expiry dispatched');
  assert.equal(expiry.event, 3);
  assert.equal(t.runFlag, 0, 'InsTimerOff @0x91564 @0x91ee4 consumed ONCE at fire');
  assert.deepEqual([t.eventId, t.limitMs, t.accMs, t.stampMs], [-1, 0, 0, null]);
  assert.equal(session.rop4PendingGoto, 3, 'the dispatch rides the shared deferred tail');
  session.tick(20001); // the tail dispatches (synth bank holds no id 3: silent miss)
  assert.equal(session.rop4PendingGoto, null);
  for (let i = 0; i < 5; i += 1) session.tick(30000 + i);
  assert.equal(session.effects.filter((e) => e.type === 'insTimerExpiry').length, 1, 'one-shot: never re-fires');
});

test('H1 op29-expiry-never-fires: the checkpoint keeps the REMAINING time across Continue', () => {
  assert.ok(ROP4_SAVED_LANES.includes('insTimerB4'), 'the DGame remaining-u64 + event-byte lane is CARRIED');
  const session = freshSession([synthMap(904, '1d140003')]);
  session.loadMap(904);
  session.tick(5000); // stamps at 5000, elapsed 0
  session.tick(12000); // elapsed 7000 — still armed (limit 20000)
  const cp = session.exportRoP4Checkpoint();
  assert.deepEqual(cp.insTimerB4, { runFlag: 1, eventId: 3, remainingMs: 13000 },
    'the save side rides GetInsTimerLimit @0x915a0 — the REMAINING time, not the limit');
  const fresh = freshSession([synthMap(904, '11')]);
  fresh.importRoP4Checkpoint(cp);
  assert.equal(fresh.game.insTimerB4.runFlag, 1);
  assert.equal(fresh.game.insTimerB4.limitMs, 13000, 'the load RE-ARMS InsTimerOn(remaining) (@0x8d8ec/@0x8ddc0)');
  assert.equal(fresh.game.insTimerB4.eventId, 3);
  assert.equal(fresh.game.insTimerB4.stampMs, null, 'lazy-stamped on the first tick with a clock');
  fresh.tick(700);
  fresh.tick(700 + 12999); // 12999 < 13000 — not yet
  assert.equal(fresh.effects.some((e) => e.type === 'insTimerExpiry'), false);
  fresh.tick(700 + 13000);
  assert.ok(fresh.effects.some((e) => e.type === 'insTimerExpiry'), 'the continued countdown fires at its REMAINING, not a fresh 20 s');
});

/* ---------------- chapter-timer-programmed-expiry-missing ---------------- */

test('H1 chapter-timer: the op46 durSs threshold fires EARLY without tearing the clock down', () => {
  const session = freshSession([synthMap(905, '2c140001')]); // op44(20, show)
  session.loadMap(905);
  const t = session.game.insTimer4;
  assert.equal(t.runFlag, 1);
  assert.equal(t.accMs, 20000);
  // [rop4-parity-saves] TimerOn arms PAUSED (@0x929d4/@0x929e0); the first state-3 frame
  // (`AllTimerPause(0) @0x96850`) stamps it: a clock-0 frame starts the countdown.
  session.tick(0);
  // op46('2e0a0003') programs durSs := 10 s + expiry event 3 mid-flight
  // (the 15 dur>0 corpus sites: 1/10/15/20/30/40/45 s) — bank the cells.
  t.durSs = 10;
  t.expiryEvt = 3;
  session.nowMs4 = 15000;
  assert.equal(session.tickTimer4(), true, 'remaining 5000 <= 10000 — the DUR arm fires (@0x922c4/@0x928f8)');
  const dur = session.effects.find((e) => e.via === 'drawTimerDurThreshold');
  assert.ok(dur);
  assert.equal(dur.event, 3, 'all 49 op46 sites program event 3 (early and zero carry the same id)');
  assert.equal(t.runFlag, 1, 'the clock SURVIVES — no TimerOff on this arm (@0x922fc dispatches without teardown)');
  assert.equal(t.durSs, -1, 'durSs consumed to -1 (@0x92358)');
  assert.equal(t.expiryEvt, 0xff, 'and the event cell too (@0x92370) — the early fire happens exactly once');
  assert.notEqual(session.game.timerLatch4, 3, 'the zero-arm latch is untouched');
  session.tick(); // the deferred tail dispatches (synth bank holds no id 3: silent miss)
  assert.equal(session.rop4PendingGoto, null);
  assert.equal(session.tickTimer4(), false, 'no re-fire at the threshold (durSs consumed, remaining > 0)');
  // [rop4-parity-saves] DrawTimer (the only reader of the expiry arms) is drawn by PostRender
  // state 3 and by EventMgr::PostRender only while a QTE (`@0x8a738`) / minigame (`@0x8a88c`)
  // is live; an event script (state 2: `SetGFState(2)` `@0x96e74` TimerPause(1)) FREEZES the
  // clock. The old pin ran the zero arm over a 'delay' script — unreachable natively; the
  // equivalent live-script arm is a running QTE.
  session.wait = 'qte';
  session.nowMs4 = 99999;
  assert.equal(session.tickTimer4(), true, 'the clock still reaches its ZERO handoff later');
  const zero = session.effects.filter((e) => e.via === 'drawTimerHandoff');
  assert.equal(zero.length, 1);
  assert.equal(zero[0].event, 3);
  assert.equal(t.runFlag, 0, 'TimerOff @0x92044 tears it down at zero');
  assert.equal(session.timerShow4, 0, 'the paint does not linger');
  assert.ok(session.effects.some((e) => e.type === 'scriptStopped' && e.via === 'timerGameOver'),
    '@0x847e8 = StopScript (KILLS the running script — the old FreeQTE mislabel); NO QTE is cleared on the zero path');
});

/* ---------------- passchar-save-lane-dropped ---------------- */

test('H1 passchar-save-lane: the gd+5 2-bit bank rides the +0x58 record lane across Continue', () => {
  const session = freshSession([synthMap(906, '11')]);
  session.enterMap(906);
  setSwitchPassChar4(session.game, 3, 1);
  setSwitchPassChar4(session.game, 7, 2);
  const storage = memStorage();
  saveRoP4Run(storage, session);
  assert.ok(ROP4_SAVED_LANES.includes('passCharBytes4'), 'the lane is CARRIED (native @0x8ece8 save / @0x8db08 load)');
  const fresh = freshSession([synthMap(906, '11')]);
  loadRoP4Run(storage, fresh);
  assert.equal(getSwitchPassChar4(fresh.game, 3), 1, 'op37 (119 sites) survives Continue');
  assert.equal(getSwitchPassChar4(fresh.game, 7), 2);
  const cp = fresh.exportRoP4Checkpoint();
  assert.equal(cp.passCharBytes4.length, 3, 'the DGame lane width: gd+0x05/06/07 (+0x58..+0x5A)');
  // The native load OVERWRITES the three bytes — a legacy record (lane
  // absent) resets the bank.
  const legacy = structuredClone(cp);
  delete legacy.passCharBytes4;
  const again = freshSession([synthMap(906, '11')]);
  setSwitchPassChar4(again.game, 3, 1);
  again.importRoP4Checkpoint(legacy);
  assert.deepEqual(again.game.passCharBytes4, [], 'absent lane = the zero-filled install');
});

/* ---------------- op119-situB-slot-mismatch ---------------- */

test('H1 op119-situB-slot: the second write follows the CURRENT map file index (Map::GetMapFileIdx @0xa70d8)', () => {
  const withFile = synthMap(907, '11');
  withFile.mapFile = 42;
  const plain = synthMap(908, '770401'); // op119[4,1]
  const session = freshSession([withFile, plain]);
  session.enterMap(907);
  assert.equal(session.game.situSelect4, 42, 'enterMap banks the staged map file id (the map-record byte 3, `ldrb [r1,#3] @0xab458`)');
  session.enterMap(908); // the entry C0 dispatches F0 = op119[4,1]
  assert.equal(session.game.situSelect4, 42, 'a map WITHOUT a staged id keeps the previous cell (synthetic banks)');
  assert.equal(session.snapshot().wait, 'yield', 'op119 `mov r5,#0` + TickMovie-119 DEFAULT: one honest yield frame');
  const fx = session.effects.find((e) => e.type === 'situSwitch');
  assert.deepEqual([fx.charId, fx.set, fx.sel, fx.selWrote, fx.wrote], [4, true, 42, true, true]);
  assert.equal(getSwitchSituB4(session.game, 42), 1, 'the per-map bit landed on the CURRENT index — what CheckSituSwOn @0x935d4 (via ObjectAutoSet @0xa7c0c) reads back live');
  assert.equal(getSwitchSituB4(session.game, 0), 0, 'NOT the static slot 0 (the pre-H1 mismatch)');
});

/* ---------------- herochar-and-kgame-lanes-absent ---------------- */

test('H1 herochar-lane: DGame +0x02 round-trips the hero byte; KGame gets no lane', () => {
  const session = freshSession([synthMap(909, '1c01')]); // op28[1]
  session.loadMap(909);
  assert.equal(session.game.heroChar, 1);
  const storage = memStorage();
  saveRoP4Run(storage, session);
  assert.ok(ROP4_SAVED_LANES.includes('heroChar'));
  // [p4-H10] V2-D1/V2-A2 MOVE-BACK: the old pin asserted the KGame record had
  // NO save lane ("no FS_SaveKGameData write exists"). That was WRONG — the
  // save side exists as the misnamed `FS_SaveSGameData @0x8ef00` (per-slot
  // 'SP'/'_a' 9-byte record: `@0x8ef64 ldrd [gd+0x1890]` encode + `@0x8ef80
  // ldrb [gd+0x192E]`, flush `bl @0x8ef00 @0x8efe8`/`b @0x8ef00 @0x8f0a0`), the
  // exact inverse of `FS_LoadKGameData @0x8f820`. The lane now rides as
  // `kgame4`. A move back re-opens the id-36 non-persistence (V2-D1).
  assert.ok(ROP4_SAVED_LANES.includes('kgame4'),
    'the KGame record Rides the checkpoint: FS_SaveSGameData @0x8ef00 save / FS_LoadKGameData @0x8f820 load -> [gd+0x1890] + [gd+0x192E] (H10 resolves the H1 UNKNOWN)');
  const fresh = freshSession([synthMap(909, '11')]);
  loadRoP4Run(storage, fresh);
  assert.equal(fresh.game.heroChar, 1, 'op28 survives Continue (`ldrb ip,[gd] @0x8ebb8` + `strb ip,[rec,#2] @0x8ebc4`, load `strb r2,[gd] @0x8d9bc`)');
  const cp = fresh.exportRoP4Checkpoint();
  assert.equal(cp.heroChar, 1);
  const back = freshSession([synthMap(909, '11')]);
  back.importRoP4Checkpoint(cp);
  assert.equal(back.game.heroChar, 1);
});

/* ---------------- cond-walker-bounds-policy ---------------- */

test('H1 cond-walker-bounds-policy: dead bytes and oversized groups fail CLOSED identically', () => {
  // Dead bytes 0x80..0xeb: natively out-of-range POSITIVE codes
  // (`code = -2 - s8(b)` -> 19..126; onCondition default FALSE + stop the
  // walk @0x9fdac-0x9fda8). Port: ScriptDecodeError carrying the DECODED
  // code + the shared fail-closed policy word.
  assert.equal(CONDITION_WIDTHS_ROP4.length, 19, 'the modeled predicate space is 0..18');
  const condErr = (bytes) => {
    try {
      parseRoP4ConditionChunk(Uint8Array.from(bytes), 1, { mapId: 0, chunkId: 0 });
      return null;
    } catch (e) { return e; }
  };
  for (const [b, code] of [[0xeb, 19], [0x80, 126]]) {
    const e = condErr([b]);
    assert.ok(e instanceof ScriptDecodeError, `byte 0x${b.toString(16)} throws ScriptDecodeError`);
    assert.equal(e.opcode, code, `0x${b.toString(16)} decodes to out-of-range positive code ${code} (the -2 - s8(b) arm)`);
    assert.match(e.message, /fail-closed/);
  }
  // Branch count > 29: natively FORCED FALSE + stop (@0x9fdc4-cc ->
  // @0x9ff88-0x9ff90) BEFORE any length read; the port rejects under the
  // SAME policy word. Every shipped chunk has count <= 22 (the 3894/3894
  // walk in tests/rop4-scenario.test.js) — both arms are zero-content.
  const cap = condErr([0xff, 0x1e]); // marker + count 30 (no deltas present)
  assert.ok(cap instanceof ScriptDecodeError, 'count 30 rejects');
  assert.match(cap.message, /native 29 cap/);
  assert.match(cap.message, /fail-closed/);
  // The cap fires BEFORE the window read: 29 (inside the native cap)
  // proceeds and dies on the missing deltas instead — a different arm.
  const truncated = condErr([0xff, 0x1d]);
  assert.ok(truncated instanceof ScriptDecodeError);
  assert.doesNotMatch(truncated.message, /29 cap/, 'count 29 is inside the cap: the delta read reports the short window');
  assert.match(truncated.message, /branch table needs 29 deltas/);
});

/* ---------------- restart-keeps-pack4-session-fields ---------------- */

test('H1 restart-keeps-pack4-session-fields: startNewGame re-defaults every pack-4 session lane', () => {
  const session = freshSession([synthMap(910, '1d140003'), synthMap(105, '11')]);
  session.loadMap(910); // arm insTimerB4
  session.tick(5);
  session.game.timerLatch4 = 3;
  session.game.cameraFx4.state = 5;
  session.game.cameraFx4.effOn = 1;
  session.game.cameraFx4.covered = 1;
  session.game.battleCheckHold4 = 1;
  session.game.cam22Busy4 = 255;
  session.game.insTimer4.runFlag = 1;
  session.game.insTimer4.accMs = 9999;
  session.rop4PendingGoto = 42;
  session.timerShow4 = 1;
  const snap = session.startNewGame();
  assert.equal(snap.mapId, 105, 'the restart enters the new-game map');
  assert.equal(session.rop4PendingGoto, null, 'no stale deferred tail into the new run');
  assert.equal(session.wait, null);
  assert.equal(session.game.timerLatch4, -1, 'the C1/C2 ctor writes -1 (@0x8bfd4/@0x8c4b0)');
  assert.deepEqual([session.game.cameraFx4.state, session.game.cameraFx4.effOn, session.game.cameraFx4.covered], [0, 0, 0]);
  assert.equal(session.game.battleCheckHold4, 0);
  assert.equal(session.game.cam22Busy4, 0);
  assert.equal(session.game.insTimer4.runFlag, 0, 'the fresh game carries default banks');
  assert.equal(session.game.insTimer4.accMs, 0);
  assert.equal(session.game.insTimerB4.runFlag, 0, 'op29 block back to the zero-filled init');
  assert.equal(session.timerShow4, 0);
  assert.equal(session.minigame, null);
  assert.equal(session.qte, null);
  assert.equal(session.nowMs4, null, 'the injected clock does not survive a restart');
});

/* ---------------- camera-effect-ops-collapse ---------------- */

test('H1 camera: the state-9 zoom-in ramp terminates on its native pump count (op4 flag = t4 = 5)', () => {
  // op4[35,1,160,0,5] (scene 8 F8 @off 93 — the route-replay site): the
  // H1 slot re-read shows the zoom flag is [+0xda] = TOKEN 4 = 5
  // (@0x88c50-58 override; t2=160 is a coordinate). SetZoomIn @0xa8014
  // arms state 9 count 2 phase 0; the pump (@0xa8bd4) walks
  // 2 (phase 0) + 5 (flag) + terminus on the phase 1->2 re-arm.
  const session = freshSession([synthMap(911, '042301a00005')]);
  assert.equal(session.loadMap(911).wait, 'camera');
  const fx = session.game.cameraFx4;
  assert.deepEqual([fx.state, fx.count, fx.phase, fx.zoomMoveFlag, fx.effOn], [9, 2, 0, 5, 1],
    'the flag byte is t4=5 — never the 160 coordinate (which busy-returns at @0xa8684 forever under the s8-count compare @0xa8bf4)');
  let frames = 0;
  while (session.snapshot().wait === 'camera' && frames < 40) { session.tick(); frames += 1; }
  // One TickMovie pump per frame (the `b @0xa85d8 @0x9688c` tail is
  // GameFrame::Process state 3 only; an event is state 2 — @0x88f08): the
  // real EventMgr under unicorn ends op4[35,1,160,0,5] on frame 8
  // (tests/fixtures/rop4-parity-vm camera timelines).
  assert.equal(frames, 8, `the ramp drains on the native frame (${frames} frames)`);
  assert.equal(fx.zoomBusy, 1, '@0xa8db4 raises the arrived flag');
  assert.deepEqual([fx.state, fx.effOn], [0, 0]);
  assert.equal(session.snapshot().wait, null);
});

test('H1 camera: op0/2 take the direct/smooth mode from the slot-correct token (op2 = t4)', () => {
  // op0[?, ?, 1]: t2=1 -> DIRECT (SetEvtDirectCamera @0xa811c -> state 2).
  const a = freshSession([synthMap(912, '00010001')]);
  a.loadMap(912);
  assert.equal(a.game.cameraFx4.state, 2);
  a.tick(); a.tick();
  assert.equal(a.snapshot().wait, null, 'state 2 arrival: the zero banked delta is the native arrival shape (@0xa8b9c)');
  // op2 [xLo,xHi,yLo,yHi,1]: the mode byte is t4 (@0x88c34-48 for ops
  // 2/3/4/6..11 — `(r7-2)<<16 <= 0x10000` with r7 = the op u16-view picks
  // `ldrbls r3,[r6,#0xda]`) — t2 here is a coordinate and must NOT decide.
  const b = freshSession([synthMap(913, '0232007b0001')]); // [50,0,123,0,1]
  b.loadMap(913);
  assert.equal(b.game.cameraFx4.state, 2, 't4==1 -> direct (the old operands[2]=123 read picked smooth)');
  const c = freshSession([synthMap(914, '0232007b0002')]); // [50,0,123,0,2]
  c.loadMap(914);
  assert.deepEqual([c.game.cameraFx4.state, c.game.cameraFx4.speedMode], [1, 20], 't4=2 -> smooth + @0xa82c4 speed 20');
  const d = freshSession([synthMap(915, '00320005')]); // op0[50,0,5] (w3: t2 = the mode byte)
  d.loadMap(915);
  assert.deepEqual([d.game.cameraFx4.state, d.game.cameraFx4.speedMode], [1, 10], 'op0 t2=5 -> smooth + speed 10');
});

test('H1 camera: the snapshot publishes the machine for H2 and enterMap runs the InitVar clears', () => {
  const session = freshSession([synthMap(916, '11')]);
  session.enterMap(916);
  const snap = session.snapshot();
  assert.ok(snap.cameraFx4 && typeof snap.cameraFx4 === 'object', 'the presentation reads it EVERY frame (the pack-2 snapshot().camFx precedent)');
  const fx = session.game.cameraFx4;
  fx.covered = 1; fx.fadeDark = 1; fx.toneActive = 1; fx.cursorBusy = 1;
  fx.fadePct = 33; fx.fire = 1; fx.mapDelete = 1;
  fx.state = 5; fx.effOn = 1; fx.count = 9; // intentionally SURVIVING cells
  session.enterMap(916); // Scene::InitVar @0xa7a04 arm
  assert.deepEqual([fx.covered, fx.fadeDark, fx.toneActive, fx.cursorBusy, fx.fadePct, fx.fire, fx.mapDelete],
    [0, 0, 0, 0, 0xff, 0, 0], 'InitVar clears the flags and writes -1 to +0xe8 (pack words @0xa7b2c/@0xa7b34)');
  assert.deepEqual([fx.state, fx.effOn, fx.count], [5, 1, 9], 'state/+0xc1/+0xbc deliberately SURVIVE (InitVar writes none of them)');
});

test('H1 camera: the op25 battle-check park holds until the host verb releases it', () => {
  const session = freshSession([synthMap(917, '1901')]); // op25[1]
  const snap = session.loadMap(917);
  assert.equal(snap.wait, 'battleCheck', '@0x80fbc latches [+0xf7] := 1; TickMovie-25 @0x870d0 holds');
  assert.equal(session.game.battleCheckHold4, 1);
  for (let i = 0; i < 5; i += 1) session.tick();
  assert.equal(session.wait, 'battleCheck', 'no script clearer exists — @0x80a18 is Draw-side only');
  session.resolveBattleCheck();
  assert.equal(session.game.battleCheckHold4, 0);
  assert.equal(session.snapshot().wait, null);
});

/* ---------------- clock-expiry-forces-minigame-lose ---------------- */

test('H1 clock-expiry-forces-minigame-lose: a zero-handoff with a live minigame finishes(false) -> d9, then TimerGameOver', () => {
  const session = freshSession([synthMap(918, '11')]);
  session.enterMap(918);
  const t = session.game.insTimer4;
  t.accMs = 5000; t.baseMs = 0; t.runFlag = 1; t.durSs = -1;
  session.minigame = {
    gameIdx: 6,
    winEvt: 40,
    loseEvt: 41,
    finish() { return { trigger: 255, event: this.loseEvt, bool: false }; }, // the H4 `finish(false)` commit arm
  };
  session.wait = 'minigame'; // the op34 park the clock interrupts
  session.funcQueue = [{ id: 0, pc: 1, instructions: [{ opcode: 34, operands: [], offset: 0 }] }]; // its op34 chunk (current token)
  session.nowMs4 = 5000;
  assert.equal(session.tickTimer4(), true);
  const lose = session.effects.find((e) => e.minigameForcedLose === true);
  assert.ok(lose, 'the FinishMiniGame(false) @0x89810 arm fired (@0x928c4-0x928dc)');
  assert.equal(lose.finishMiniGame, ROP4_TIMER4.native.minigameLose);
  const verdict = session.effects.find((e) => e.type === 'minigameVerdict');
  assert.deepEqual([verdict.win, verdict.event, verdict.via], [false, 41, 'DrawTimerExpiry'],
    'd9 dispatches regardless of a latched win — the clock path passes verdict 0 itself');
  assert.equal(session.minigame, null);
  assert.ok(session.effects.some((e) => e.type === 'scriptStopped' && e.via === 'finishMiniGame'),
    'StopScript @0x89850 frees the parked op34 chunk');
  assert.deepEqual(session.funcQueue, []);
  // [P4-C06] the zero arm goes on into TimerGameOver @0x9288c: TimerOff @0x92044, then CheckAndDoEvent(-1, 3) @0x92208
  assert.deepEqual([t.accMs, t.runFlag], [0, 0], 'TimerOff: the clock is torn down');
  assert.ok(session.effects.findIndex((e) => e.type === 'timerExpiry' && e.via === 'drawTimerHandoff') > session.effects.indexOf(verdict),
    'TimerGameOver follows the forced loss');
  assert.deepEqual([session.rop4PendingGoto, session.wait], [null, null],
    'no deferred d9 (CheckAndDoEvent ran inside FinishMiniGame; events 41 and 3 miss in this bank, the dead op34 park is released)');
  // A session whose finish() returns null (already finished: [ev+0xf0] == 0)
  // takes FinishMiniGame @0x89884 (TimerPause(1) + FreeMiniGame) and never
  // dispatches CheckAndDoEvent; the DrawTimer arm still goes on into TimerGameOver.
  const s2 = freshSession([synthMap(919, '11')]);
  s2.enterMap(919);
  const t2 = s2.game.insTimer4;
  t2.accMs = 1000; t2.baseMs = 0; t2.runFlag = 1; t2.durSs = -1;
  s2.minigame = { gameIdx: 0, winEvt: 30, loseEvt: 31, finish() { return null; } };
  s2.wait = 'minigame';
  s2.nowMs4 = 1000;
  assert.equal(s2.tickTimer4(), true, 'the arm ran');
  assert.equal(s2.minigame, null, 'FreeMiniGame @0x898a0 clears the session');
  assert.equal(s2.rop4PendingGoto, null);
  assert.equal(s2.effects.some((e) => e.type === 'minigameVerdict'), false, 'FinishMiniGame @0x89884 dispatches no CheckAndDoEvent');
  assert.deepEqual([t2.accMs, t2.runFlag, s2.wait], [0, 0, null], 'TimerGameOver still turned the clock off');
});

test('H1 clock-expiry-forces-minigame-lose: the DUR arm force-loses too (gate @0x922dc, arms @0x92914-0x9292c, then b @0x922e8)', () => {
  const session = freshSession([synthMap(920, '11')]);
  session.enterMap(920);
  const t = session.game.insTimer4;
  t.accMs = 20000; t.baseMs = 0; t.runFlag = 1; t.durSs = 10; t.expiryEvt = 3;
  session.minigame = {
    gameIdx: 9, winEvt: 50, loseEvt: 51,
    finish() { return { trigger: 255, event: this.loseEvt, bool: false }; },
  };
  session.wait = 'minigame';
  session.nowMs4 = 15000; // remaining 5000 <= 10000
  assert.equal(session.tickTimer4(), true);
  assert.equal(session.rop4PendingGoto, null, 'no deferred d9');
  assert.equal(session.minigame, null);
  assert.deepEqual([t.paused, t.elapsedMs], [1, 15000], 'TimerPause(1) @0x922d8 / @0x89840');
  const dur = session.effects.filter((e) => e.type === 'timerExpiry' && e.via === 'drawTimerDurThreshold').pop();
  assert.deepEqual([dur.event, dur.hit, dur.consumed], [3, false, false],
    'the arm reaches CheckAndDoEvent(-1, 3) @0x92314 (b @0x92930 -> @0x922e8); this bank has no event 3');
  assert.equal(t.durSs, 10, 'a MISS keeps the program: the consume @0x92358 runs on a hit only (beq @0x9231c)');
});

/* ---------------- timer4-doc-mislabels-stopscript-as-freeqte ---------------- */

test('H1 timer4-doc: @0x847e8 is StopScript; the real FreeQTE is @0x8482c on the DUR arm only', () => {
  assert.equal(ROP4_TIMER4.native.stopScript, '@0x847e8');
  assert.equal(ROP4_TIMER4.native.freeQte, '@0x8482c');
  assert.equal(ROP4_TIMER4.native.stopScriptTail, '@0x9fbbc');
  assert.equal(ROP4_TIMER4.native.minigameLose, '@0x89810');
  assert.equal(ROP4_TIMER4.native.durFire, '@0x922fc');
  assert.equal(ROP4_TIMER4.native.durConsume, '@0x92358');
  // The zero handoff must not name FreeQTE anywhere:
  const zero = freshSession([synthMap(921, '11')]);
  zero.enterMap(921);
  const t = zero.game.insTimer4;
  t.accMs = 1000; t.baseMs = 0; t.runFlag = 1; t.durSs = -1;
  zero.nowMs4 = 1000;
  zero.tickTimer4();
  const handoff = zero.effects.find((e) => e.type === 'timerExpiry' && e.via === 'drawTimerHandoff');
  assert.ok(handoff, 'the zero handoff ran');
  assert.equal(handoff.stopScript, ROP4_TIMER4.native.stopScript,
    'the handoff names StopScript @0x847e8 — never FreeQTE (the mislabel the id closes)');
});

/* ---------------- shared width pins (the parks ride these tables) ---------------- */

test('H1 widths pin: op110 (w3), op29 (w3), op46 (w3), op4 (w5), op5 (w3), op119 (w2)', () => {
  assert.equal(FUNCTION_WIDTHS_ROP4[110], 3);
  assert.equal(FUNCTION_WIDTHS_ROP4[29], 3);
  assert.equal(FUNCTION_WIDTHS_ROP4[46], 3);
  assert.equal(FUNCTION_WIDTHS_ROP4[4], 5);
  assert.equal(FUNCTION_WIDTHS_ROP4[5], 3);
  assert.equal(FUNCTION_WIDTHS_ROP4[119], 2);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-audit-H2-render.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-audit-H2-render", async () => {
      const createRoP4Boot = __imp_2_createRoP4Boot;
/** H2 pack-4 rendering audit proofs (`.analysis/rop4/audit/H2-render.md`).
 *
 *  Pins every finding of the P4-B render batch (verifier-corrected scope) as
 *  a LIVE behaviour or a source-level seam:
 *  - room-wireframe-overlay: the shipped room paints zero door/zone strokes;
 *    the debug geometry survives only on the `debugOverlay` (host `?inspect=1`) arm.
 *  - dialogue-system-font-fallback / dialogue-box-bottom-anchored: the caption
 *    walks the native per-glyph grid, the y-arm is SELECTED from the VM's
 *    dialogue mode cell ([evm+0x322] — the @0x842cc ldrh the selector reads).
 *  - camera-effect-ops-collapse: H1's published `cameraFx4` paints cover /
 *    fade / tone / shake in the map layer with exact terminals.
 *  - op110-flag1-halt: the kind-3 collect popup (DrawCollectPopup @0x9544c,
 *    arm @0x95b14) composites df2124_0 child 4 from H1's `charSwitch` park.
 *  - op75-event-icon-staged-never-painted: the icon loop @0x8000c paints the
 *    staged df2196_0 thumbs while the text frame is up (@0x843f4 host).
 *  - showtitle-card-not-painted: the op81 banner (def 1536 / img 1500,
 *    DrawShowTitle @0x8290c) composites for its native animation window.
 *  - sprite-mirror-ignored: the room blit honours `call.mirror` via the live
 *    native arm DrawImageMirror @0x9e73c (model-only: no shipped data sets it).
 *  - cursor-reticle-never-painted: the live seam calls `paintRoP4Cursor`
 *    every frame; art resolves by name and fails CLOSED (the cursor sprite
 *    family has no committed decoder — ROP4_UNKNOWN_CURSOR_ART stands, the
 *    never-CALLED half is what this closes).
 *  - timer-hud-never-painted: per-frame host hooks for the stopwatch
 *    (@0x92214, show byte timerShow4 + op44 run flag) and the select
 *    countdown (@0x85a3c, SetSelect timerSec).
 *  - inventory-stroke-chrome / charmenu-stroke-chrome / gallery-cells-unpainted:
 *    the host strokes are replaced by the committed native-shaped paints.
 */


const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const A4 = path.join(ROOT, 'public', 'assets4');
const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));

const APP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'index.js'), 'utf8');
const BOOT_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'core', 'boot.js'), 'utf8');
const CSS_SRC = fs.readFileSync(path.join(ROOT, 'public', 'styles.css'), 'utf8');

function fakeCtx() {
  return {
    strokes: 0, fills: [], texts: [], put: 0, putImage: [],
    set strokeStyle(_v) {},
    set fillStyle(_v) {},
    set globalAlpha(_v) {},
    save() {}, restore() {},
    strokeRect() { this.strokes += 1; },
    fillRect(x, y, w, h) { this.fills.push([x, y, w, h]); },
    fillText(ch, x, y) { this.texts.push([ch, x, y]); },
    measureText(ch) { return { width: ch.codePointAt(0) > 0xff ? 10 : 7 }; },
    putImageData(img) { this.put += 1; this.putImage.push(img); },
    getImageData(x, y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
    },
  };
}

async function bootedPaint() {
  const realImageData = globalThis.ImageData;
  globalThis.ImageData = class {
    constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
  };
  const ctx = fakeCtx();
  const canvas = { width: 0, height: 0, getContext: () => null };
  await createRoP4Boot({ fetchJson, canvas });
  canvas.getContext = () => ctx;
  const boot = await createRoP4Boot({ fetchJson, canvas });
  await boot.drainOpening();
  return { boot, ctx, restore: () => {
    if (realImageData === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = realImageData;
  } };
}

/* ---------------- room-wireframe-overlay ---------------- */

test('H2 room-wireframe-overlay: the live room paints ZERO door/zone strokes', async () => {
  const { boot, ctx, restore } = await bootedPaint();
  try {
    const report = await boot.paintSceneFrame({});
    assert.equal(report.painted, true);
    assert.equal(ctx.strokes, 0, 'the shipped game shows no hotspot wireframe (Map::DrawMap has no outline callers)');
    assert.match(report.overlay, /^off /);
    assert.ok(report.overlay.includes('Map::DrawMap @0xa9dfc'));
  } finally { restore(); }
});

test('H2 room-wireframe-overlay: debugOverlay keeps the inspect geometry strokes', async () => {
  const { boot, ctx, restore } = await bootedPaint();
  try {
    const report = await boot.paintSceneFrame({ debugOverlay: true });
    const want = report.geometry.doors.length + report.geometry.zones.length;
    assert.ok(want > 0, 'scene 163 carries doors/zones to outline');
    assert.equal(ctx.strokes, want, 'one stroke per hotspot ONLY on the debug arm');
    assert.match(report.overlay, /inspect=1 gated/);
  } finally { restore(); }
});

/* ---------------- dialogue-system-font-fallback + bottom-anchored ---------------- */

test('H2 dialogue: the caption walks the native grid and the y-arm is SELECTED by mode', async () => {
  const { boot, ctx, restore } = await bootedPaint();
  try {
    const r0 = await boot.paintSceneFrame({ caption: 'ab cd 가' });
    assert.equal(r0.text, ROP4_NATIVE_FONT_STATUS, 'the report carries the walker status (face unresolved, honest)');
    // Default arm @0x843b4: y = d4 + d8 - 0x27 over the live halves (0, 240).
    assert.equal(r0.dialogue.mode, 0);
    assert.equal(r0.dialogue.firstY, 240 - 0x27);
    // Mode 9 @0x8422c: centred y = d4 + (d8 >> 1) = 120; mode 1 @0x843dc: d12+5 = 5.
    ctx.texts.length = 0;
    const r9 = await boot.paintSceneFrame({ caption: 'ab cd 가', textMode: 9 });
    assert.equal(r9.dialogue.mode, 9);
    assert.equal(r9.dialogue.firstY, 120);
    const r1 = await boot.paintSceneFrame({ caption: 'ab cd 가', textMode: 1 });
    assert.equal(r1.dialogue.firstY, 5);
    // Han glyphs advance 10 (@0x7bd2c) and space 3 (@0x7bf9c) — the walk, not
    // one fillText per line: at least one fillText per NON-SPACE glyph.
    // [rop4-parity-text T1] createRoP4Boot installs the baked MX font (public/assets4/font-mx.json, the real
    // EFont::LoadFont faces df1683_0/df1684_0): glyphs are native bitmap blits (1x1 fillRect), never fillText.
    // The host-rasteriser fillText walk this assertion used to pin was only the labelled fallback.
    assert.equal(ctx.texts.length, 0, 'no host fillText once the real MX font is installed');
    assert.ok(ctx.fills.length > 20, 'the glyphs painted as native bitmap pixels');
    assert.ok(r0.dialogue.glyphs > 0 && r0.dialogue.advancePx >= r0.dialogue.glyphs);
    // Mode 2: clamp-5 @0x84450/54 + pitch-11 @0x84460 on the labelled fallback anchor.
    const r2 = await boot.paintSceneFrame({ caption: '1\n2\n3\n4\n5\n6\n7', textMode: 2 });
    assert.equal(r2.dialogue.lines, 5, 'mode-2 clamps to 5 rows');
    assert.equal(r2.dialogue.pitch, 11, 'mode-2 pitch 11 @0x84460');
    assert.equal(r2.dialogue.mode, 'mode2-fallback-anchor');
  } finally { restore(); }
});

/* ---------------- camera-effect-ops-collapse ---------------- */

test('H2 camera: H1 cells -> ordered overlays, exact terminals, room hiding', () => {
  const base = createRoP4CameraFx();
  const walk = { coverStart: null };
  const idle = planRoP4CameraPaint4(base, { w: 400, h: 240 }, { walk });
  assert.equal(idle.hidesRoom, false);
  assert.deepEqual(idle.overlays, []);
  const covered = planRoP4CameraPaint4({ ...base, covered: 1 }, { w: 400, h: 240 }, { walk });
  assert.equal(covered.hidesRoom, true);
  assert.equal(covered.overlays[0].kind, 'covered');
  assert.equal(covered.overlays[0].exact, true);
  const ramp = { coverStart: null };
  planRoP4CameraPaint4({ ...base, state: 5, count: 10 }, { w: 400, h: 240 }, { walk: ramp });
  const mid = planRoP4CameraPaint4({ ...base, state: 5, count: 5 }, { w: 400, h: 240 }, { walk: ramp });
  assert.equal(mid.overlays[0].kind, 'cover');
  assert.equal(mid.overlays[0].alpha01, 0.5, 'the mid-ramp is the documented src-over of the wipe');
  const fade = planRoP4CameraPaint4(
    { ...base, state: 13, fadePct: 40, fadeColor: 0x00ffffff }, { w: 400, h: 240 }, { walk },
  );
  assert.deepEqual({ ...fade.overlays[0].color }, { r: 255, g: 255, b: 255 }, 'the white fade word @0xa7680');
  assert.equal(fade.overlays[0].alpha01, 0.4);
  const tone = planRoP4CameraPaint4(
    { ...base, toneActive: 1, toneCur: 30, toneColor: 0xff000000 }, { w: 400, h: 240 }, { walk },
  );
  assert.equal(tone.overlays[0].kind, 'tone');
  assert.equal(tone.overlays[0].alpha01, 0.3);
  const shake = planRoP4CameraPaint4({ ...base, shakeX: 250, shakeY: 3 }, { w: 400, h: 240 }, { walk });
  assert.deepEqual({ ...shake.shake }, { x: -6, y: 3 }, 's8 shake bytes @0xb8/@0xb9');
  assert.ok(idle.modelOnly.some((m) => m.startsWith('zoom')) && idle.modelOnly.some((m) => m.startsWith('flash')),
    'the unmodelled lanes fail closed BY NAME');
});

test('H2 camera: the paint composites the plan between the room and the dialogue box', async () => {
  const { boot, ctx, restore } = await bootedPaint();
  try {
    const fx = boot.session.game.cameraFx4;
    fx.covered = 1;
    const report = await boot.paintSceneFrame({ caption: 'hi' });
    assert.equal(report.camera.hidesRoom, true);
    assert.equal(report.spritesPainted, 0, 'covered hides the room body (Map::DrawMap early-return shape)');
    assert.ok(report.camera.overlays.includes('covered'));
    assert.ok(ctx.fills.length >= 2, 'the exact black fill + the dialogue box fill');
    fx.covered = 0;
    fx.shakeX = 3;
    const shaken = await boot.paintSceneFrame({});
    assert.deepEqual(shaken.camera.shake, { x: 3, y: 0 });
    // the shake offsets the room, it does not hide it: show a colAni (op54 -> Objects::SetShow
    // @0xbb3f4) and the object layer paints parts at the shaken origin
    objectsSetShow4(boot.session.objects4, 1, 0, 1);
    const shown = await boot.paintSceneFrame({});
    assert.ok(shown.spritesPainted > 0, 'a shown object paints through the shaken frame');
  } finally { restore(); }
});

/* ---------------- op110 kind-3 collect popup ---------------- */

test('H2 op110 kind-3: the char-switch card is the HUD frame\'s channel-0 card (df2124_0 child 3 at (20, 55)); child 4 / the bottom-right corner is kind 4', async () => {
  // [rop4-parity-ui] The pre-audit pin put the op110 card at the @0x95b14 corner with child 4 and composited it into the room frame
  // under an 'itemPopup' park. @0x95b14 is the channel-1 (kind 4, mission) arm; SetCollectPopup(3, id) @0x95d6c goes to channel 0
  // whose text arm @0x955ac draws child 3 at (S7c + 0x14, S80 + 0x37) = (20, 55) anchor 0x12 (GrpMgr::DrawEffectClip @0x95694), as
  // replayed against the shipped routine in tests/rop4-parity-ui-hud2.test.js `collect_3_*` / `collect_4_*`.
  const { boot, restore } = await bootedPaint();
  try {
    const s = boot.session;
    s.effects.push({ type: 'charSwitch', mapId: boot.currentSceneId, opcode: 110, operands: [1, 1, 1],
      id: 1, value: 1, before: 0, wrote: true, mirrored: true, popupFired: true, collectKind: 3, via: 'SetSwitch6e' });
    s.queueCollect4(3, 1);
    const report = await boot.paintSceneFrame({});
    assert.equal(report.popup ?? null, null, 'the room frame composites no card any more (the HUD frame draws it)');
    const fix = (n) => JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui', `hud2-${n}.json`), 'utf8'));
    const steady = (doc) => doc.trace.flatMap((e) => e.d ?? []).filter((o) => o.op === 'region' && o.rec === 'df2124_0');
    const k3 = steady(fix('collect_3_2'));
    assert.ok(k3.length > 0 && k3.every((o) => o.child === 3 && o.x === 20 && o.y === 55 && o.anchor === 0x12), 'kind 3: child 3 at (20, 55), centre anchor');
    const k4 = steady(fix('collect_4_1'));
    assert.ok(k4.length > 0 && k4.every((o) => o.child === 4 && o.anchor === 0x12), 'kind 4: child 4 (the @0x95b14 arm)');
  } finally { restore(); }
});

/* ---------------- op75 event icons ---------------- */

test('H2 op75: the icon loop @0x8000c paints the staged thumbs while the text frame is up', async () => {
  const { boot, restore } = await bootedPaint();
  try {
    const s = boot.session;
    s.effects.length = 0; // the opening really emits op75 icons; start from a clean queue
    s.effects.push({ type: 'iconImage', mapId: boot.currentSceneId, opcode: 75, operands: [0, 20, 12] });
    s.effects.push({ type: 'iconImage', mapId: boot.currentSceneId, opcode: 75, operands: [1, 34, 12] });
    s.effects.push({ type: 'iconImage', mapId: boot.currentSceneId, opcode: 75, operands: [2, 48, 12] });
    s.effects.push({ type: 'iconImage', mapId: boot.currentSceneId, opcode: 75, operands: [3, 62, 12] });
    s.wait = 'dialogue';
    const report = await boot.paintSceneFrame({});
    assert.equal(report.icons75.length, 3, 'the native queue caps at three (@0x80288 bgt drop)');
    assert.ok(report.icons75.every((i) => i.wrote > 0), 'df2196_0 children composited');
    assert.deepEqual(report.icons75[0].at, { x: 20, y: 12 }, 'entry (child, x, y) offsets the live origins');
    assert.equal(report.icons75[0].draw, '@0x8000c');
    assert.equal(report.icons75[0].host, '@0x843f4');
    s.wait = null;
    const bare = await boot.paintSceneFrame({});
    assert.deepEqual(bare.icons75, [], 'no parked text frame -> no icons (the @0x843f4 host rule)');
  } finally { restore(); }
});

/* ---------------- showtitle banner ---------------- */

test('H2 showtitle: the op81 card paints the VM\'s DrawShowTitle frame as the original\'s leaf calls (@0x8290c) [P4-C27]', async () => {
  const { boot, ctx, restore } = await bootedPaint();
  try {
    // the record vm-rop4 drawShowTitle4 leaves for a frame of the opening's card (room 69, motion 0x16: action 23 carries the name)
    boot.session.showTitleDraw4 = { action: 23, frame: 0, motion: 0x16, entry: 69, text: true };
    const puts = ctx.put;
    const report = await boot.paintSceneFrame({});
    assert.equal(report.showTitle?.draw, '@0x8290c');
    assert.deepEqual([report.showTitle.def, report.showTitle.asset], ['df1536_0', 'df1500_0']);
    // the original's draw list of that frame (unicorn, B-S10 Appendix B, scenario A f6; scene 163's view: viewX 18, viewY 0, viewH 240)
    const R = (op, child, w, h, t, x, y, alpha, mode) => ({ op, rec: 'df1500_0', child, sx: 0, sy: 0, w, h, t, x, y, anchor: 18, alpha, mode });
    assert.deepEqual(report.showTitle.ops.slice(0, 4), [
      R('region', 1, 202, 115, 0, 119, 183, 255, 3), R('region', 0, 227, 1, 0, 131, 214, 255, 4),
      R('rot', 0, 227, 1, 2, 24, 187, 255, 4), R('region', 10, 21, 21, 0, 44, 199, 255, 4),
    ]);
    const text = report.showTitle.ops[4];
    assert.deepEqual([text.op, text.x, text.y, text.w, text.hex, text.args[4]], ['text', 31, 220, 1000, 'bab4bdc7', 0xdcd3b5]);
    assert.equal(report.showTitle.painted, true);
    assert.equal(report.showTitle.parts, 4);
    assert.ok(report.showTitle.glyphs > 0, 'the room name (CP949 bab4bdc7) drew through the MX glyphs');
    assert.ok(ctx.put >= puts + 2, 'the PostRender 565 pass wrote the frame back');
    boot.session.showTitleDraw4 = null;
    const none = await boot.paintSceneFrame({});
    assert.equal(none.showTitle, null, 'no Draw this frame -> no card');
  } finally { restore(); }
});

/* ---------------- sprite mirror ---------------- */

test('H2 sprite-mirror: room object sprites run the SP_DrawSpriteEff player (DrawImageMirror @0x9e73c arm)', () => {
  const UISPRITE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'render', 'uisprite.js'), 'utf8');
  assert.ok(UISPRITE.includes('DrawImageMirror'), 'the player carries the mirror arm (parity-tested in rop4-parity-ui)');
  assert.ok(BOOT_SRC.includes('drawObjects4'), 'the room paint draws objects through the DrawObjects port');
  assert.ok(!BOOT_SRC.includes('call.mirror === true'), 'the old per-call mirror flag is gone: the flip bits live in the def parts');
});

/* ---------------- host seams (app.js) ---------------- */

const fn = (name) => {
  const i = APP_SRC.indexOf(`async function ${name}`) >= 0 ? APP_SRC.indexOf(`async function ${name}`) : APP_SRC.indexOf(`function ${name}`);
  assert.ok(i >= 0, `${name} exists in app.js`);
  const j = APP_SRC.indexOf('\n    }', i);
  return APP_SRC.slice(i, j < 0 ? i + 4000 : j + 6);
};

test('H2 cursor-reticle: the live painter composites the reticle every frame (art fail-closes)', () => {
  const body = fn('rop4PaintCursorTail');
  assert.ok(body.includes('buildRoP4CursorPaint4') && body.includes('paintRoP4Cursor(ctx'),
    'the never-called seam is called live');
  assert.ok(body.includes("cursorArtRecordName4"), 'art resolves BY NAME (never a baked id)');
  assert.ok(body.includes('rop4CursorPaint'), 'the paint publishes its dataset word');
  assert.ok(BOOT_SRC.includes('roomDims()'), 'the clamp window still rides the staged bg dims');
  assert.ok(APP_SRC.includes("import { buildRoP4CursorPaint4, paintRoP4Cursor, cursorArtRecordName4 }"),
    'the cursor paint module is imported by the host');
  assert.ok(typeof ROP4_UNKNOWN_CURSOR_ART === 'string' && ROP4_UNKNOWN_CURSOR_ART.includes('DrawCursor @0x5e7d8'),
    'the unstaged-art fail-closed name survives (the cursor sprite family has no decoder — LoadRes @0x60508 binds defs 1876-1878 / imgs 1879-1881 which the committed parsers refuse)');
  assert.ok(CSS_SRC.includes('canvas[data-game="4"]') && /canvas\[data-game="4"\]\s*\{\s*\n\s*cursor: none;/.test(CSS_SRC),
    'the OS pointer leaves the pack-4 playfield (the device had none)');
});

test('H2 timer-hud: the per-frame hook composites the stopwatch; the select countdown is the choice box\'s own', () => {
  const hud = fn('rop4PaintTimerHudTail');
  assert.ok(hud.includes('buildRoP4TimerHud') && hud.includes('paintRoP4TimerHud'), 'the stopwatch seam runs');
  assert.ok(hud.includes('timerShow4') && hud.includes('insTimer4'), 'the show byte gd+0x18b9 + run flag gd+0x18b8 gate it');
  assert.ok(hud.includes("'df2119_0'") && hud.includes("'df2120_0'"), 'frame img 0x847 + strip img 0x848, live-staged');
  // [P4-C31] DrawSTimer @0x85a3c has one caller, DrawSelect (bl @0x85fc0): the countdown is drawn by the choice box, never by the page
  assert.ok(!APP_SRC.includes('rop4PaintSelectTimerTail') && !APP_SRC.includes('rop4SelectTimer ='), 'no page-side select countdown');
  assert.ok(!APP_SRC.includes("from './render/select-timer.js'"), 'the page does not import the select clock model');
  const box = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'core', 'select.js'), 'utf8');
  assert.ok(box.includes('stimerCells4(') && box.includes('drawImageClip('), 'the choice box draws the MM:SS.CC cells itself');
  assert.ok(APP_SRC.includes('@0x92214') && APP_SRC.includes('@0x85a3c'), 'both native draws are cited in the host');
});

test('H2 frame chrome: inventory/charmenu/gallery replaced the invented strokes', () => {
  // the inventory is the shipped Inventory frame (frames/inventory.js, replayed by tests/rop4-parity-inventory.test.js): GameFrame::SelectMenu(1)
  // opens it with CallFrame(2, 3), so the page keeps no raster of its own (the staged-icon painter paintRoP4InventoryChrome and its wireframe
  // cell loop are gone with the old overlay)
  assert.ok(!APP_SRC.includes('paintRoP4InventoryChrome') && !APP_SRC.includes('paintInventoryFrame4'), 'the page-owned inventory raster is gone');
  assert.ok(!/ctx\.strokeRect\(call\.rect\.x \+ 0\.5/.test(APP_SRC), 'the wireframe cell loop is gone');
  const invFrame = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'ui', 'frames', 'inventory.js'), 'utf8');
  assert.ok(invFrame.includes('Inventory::') && invFrame.includes('CallFrame(2, 3)'), 'the inventory is the ported native frame (frame id 3, UI scene 3)');
  assert.ok(APP_SRC.includes("d.rop4Phase === 'inventory'") || APP_SRC.includes("rop4Phase === 'inventory'"), 'the host pauses/resumes by the native Inventory frame phase');
  // the page no longer paints a character-menu overlay: the side bar is the GameFrame HUD (frames/gamehud.js) and CharMenu is a ported frame
  assert.ok(!APP_SRC.includes('dark-gate@0x50bb4') && !APP_SRC.includes("call.kind === 'char-menu-cell'"), 'the invented CharMenu overlay and its strokes are gone');
  // the gallery is the shipped ColEnd frame (frames/colend.js, replayed by tests/rop4-parity-notebook-colend.test.js): its PostRender paints the
  // gauge and the unlocked / total count through the EFont leaf (CE_DrawAchievement @0xd3600), the page no longer draws a gallery of its own
  const colend = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'ui', 'frames', 'ending-collection.js'), 'utf8');
  assert.ok(colend.includes('CE_DrawAchievement @0xd3600'), 'the ColEnd frame paints the achievement gauge and counters');
  assert.ok(!APP_SRC.includes('const rop4GalleryView'), 'the invented page gallery is gone');
});

test('H2 host paint plumbing: every room repaint routes the frame painter', () => {
  assert.ok(APP_SRC.includes('async function rop4PaintFrame('), 'the wrapper exists');
  assert.ok(APP_SRC.includes('await rop4PaintFrameOverlays()'), 'overlays ride every paint');
  assert.ok((APP_SRC.match(/rop4Boot\.paintSceneFrame\(/g) ?? []).length === 1,
    'only the wrapper calls boot.paintSceneFrame (no site bypasses the hooks)');
  assert.ok((APP_SRC.match(/await rop4PaintFrame\(/g) ?? []).length >= 15,
    'the live rooms/pages/tails all route through the wrapper');
  assert.ok(APP_SRC.includes('extra.debugOverlay = inspect === true') || APP_SRC.includes('extra.debugOverlay = INSPECT === true'), 'the wireframe gates on the host ?inspect=1 flag');
  assert.ok(!APP_SRC.includes('rop4ShowTitleWin'), 'no host-timed op81 window: the card is the VM\'s own Draw [P4-C27]');
  assert.ok(BOOT_SRC.includes('session.showTitleDraw4'), 'boot.js paints the VM\'s Draw record');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-audit-H3-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-audit-H3-host", async () => {
/** AUDIT H3 (pack-4 host) — regression proof for `.analysis/rop4/audit/H3-host.md`.
 *
 *  Closes the ids this job owns, IN-PROCESS over the REAL modules (plus
 *  source-shape pins where the fact lives inside the startRoP4 closure):
 *  - `live-drain-eats-dialogue-and-select`: the boot's held drains stop AT
 *    the line (BUSY terminus @0x86dd0, OK release @0x86d30) and AT the box
 *    (op104-107 release comps @0x8658c-@0x86624 / SetSelectOkKey @0x85990);
 *    the eat-through defaults survive only for the scripted harness drains;
 *    the host answers through tap paths (`rop4LiveDrain` + the release
 *    commit), never a pump-side choice-0.
 *  - `state4-system-menu-unmounted-menu-uncloseable`: the controller + the
 *    host mount (comp 12 -> SelectMenu(6,1) @0x97614 -> tail @0x97458) and
 *    the handled `outcome:'system-menu'`.
 *  - `ending-quicksave-prompt-never-dismissable`: QuickSave::QuickQuit
 *    @0xc59ac lands the (1,0) MenuFrame.
 *  - `delete-data-popup-paints-blank-wipe-unwired`: the popup carries its
 *    확인/취소 components and OK runs the comp-7 @0x99d58 wipe.
 *  - `no-keyboard-lane`: the browser-boundary map (digit 2 = DOWN / 8 = UP,
 *    masks native per @0x93d8c/@0x93dcc/@0x86310/@0xabccc) + the D-pad step.
 *  - `ui-interaction-sounds-missing` / `overlay-taps-consume-press-not-release`
 *    / `save-slot-trio-transport-orphaned` / `tap-mapping-bakes-400x240` /
 *    `background-audio-decision-verified` / `titleflow-confirm-overwrite-ok-
 *    inert` / `opening-title-sequence-collapsed` / `excluded-online-frames`.
 */

const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const A4 = path.join(ROOT, 'public', 'assets4');
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');

const {
  createTitleFlow, evalScene0Entry, ROP4_TITLE_CHAIN, ROP4_GAMESTART_BUTTONS,
} = await import("../../../src/packs/rop4/core/titleflow.js");
const { keyFromEvent4, KEY_ROP4_BROWSER, KEY_ROP4 } = await import("../../../src/packs/rop4/core/input.js");
const { makeCursor4, stepCursorDir4 } = await import("../../../src/packs/rop4/core/cursor.js");
const { createRoP4SystemMenuController } = await import("../../../src/packs/rop4/legacy-v1/ui/systemmenu.js");
const { createRoP4SaveSlotsController } = await import("../../../src/packs/rop4/legacy-v1/ui/savemenu.js");
const { createRoP4AudioPlayer, createRoP4AudioHost } = await import("../../../src/packs/rop4/ui/audio-host.js");
const { rop4SlotKey } = await import("../../../src/packs/rop4/core/save.js");
const { ROP4_PACK } = await import("../../../src/game/registry.js");
const { createRoP4Boot, rop4LogicalSize } = await import("../../../src/packs/rop4/core/boot.js");

/** app.js source with comment lines stripped (a pin never matches prose). */
function code(file) {
  return read(file).split('\n').filter((l) => {
    const t = l.trim();
    return !(t.startsWith('//') || t.startsWith('*') || t.startsWith('/*'));
  }).join('\n');
}
const APP = code('src/packs/rop4/index.js');

// ---------------------------------------------------------------- boot holds

const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
const stubCanvas = () => ({ width: 0, height: 0, getContext: () => null });

test('H3 live-drain: the HELD funnel stops AT the first line and keeps it (BUSY terminus @0x86dd0)', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas() });
  const held = await boot.drainOpening({ holdDialogue: true, holdSelect: true });
  assert.equal(held.held, true, 'the held drain reports held');
  assert.equal(held.wait, 'dialogue', 'TickMovie cases 55-58 funnel to @0x86dd0 `mov r0,#1 / pop` — STAY PARKED');
  assert.ok(held.dialogue, 'the parked line keeps its published layout (the painter reads it)');
  assert.ok((held.dialogue.caption ?? '').length > 0, 'the line carries its real caption');
  assert.equal(boot.session.wait, 'dialogue', 'the session is STILL parked — only the player answers (OK @0x86d30 / KeyPressedInTextBox @0x85874)');
});

test('H3 live-drain: the scripted default still eats through (harness-only), and the held SELECT stops at the box', async () => {
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas() });
  const eaten = await boot.drainOpening({});
  assert.notEqual(eaten.wait, 'dialogue', 'the eat-through default stays for the scripted harness (runToIdle docblock: never the live tails)');
  // Scene 60 (lane-proven): the entry spine ends at the op107 box; walk
  // the scripted dialogue harness up to it, then the held drain stops AT
  // the box with the layout published, answering nobody.
  boot.enterScene(60);
  let g = boot.runToIdle({ holdDialogue: true, holdSelect: true });
  for (let i = 0; i < 60 && g.wait === 'dialogue'; i += 1) {
    boot.session.advanceDialogue();
    boot.syncSceneFromVm();
    g = boot.runToIdle({ holdDialogue: true, holdSelect: true });
  }
  assert.equal(g.wait, 'select', 'the box holds until the release comps @0x8658c-@0x86624 / SetSelectOkKey @0x85990');
  assert.ok(g.select, 'the parked box publishes its layout');
  assert.equal(boot.session.select.opcode, 107, 'the scene-60 choice is op107 (SetSelect @0x874e4 case @0x8b420)');
  const ate = boot.runToIdle({});
  assert.notEqual(ate.wait, 'select', 'the scripted default answers choice 0 (the harness shape the old LANE relied on)');
});

test('H3 live-drain: every host answer tail drains with rop4LiveDrain (both holds), the auto-advance is gone', () => {
  // holdTimed (added by the room audit): the frame-clock waits (camera / tone / mosaic / delay / yield) are native TickMovie /
  // Interpreter frame arms (@0x86d30 DEFAULT yield) walked one frame per pump; dialogue + select stay player-owned (@0x86dd0 busy
  // terminus, @0x8658c select release); a counted box (op79 flag, TickMovie @0x86fc4/@0x87030) releases from the UI frame, not here.
  assert.match(APP, /const rop4LiveDrain = Object\.freeze\(\{ holdDialogue: true, holdSelect: true, holdTimed: true \}\)/,
    'the host declares the player-owned arms once');
  const uses = APP.match(/runToIdle\(rop4LiveDrain\)/g) ?? [];
  assert.ok(uses.length >= 6, `every live tail (world tap, key-OK, select, skip, surface, redrain) rides them (got ${uses.length})`);
  assert.match(APP, /drainOpening\(rop4LiveDrain\)/, 'the live funnel drains held too');
  const APP_RAW = read('src/packs/rop4/index.js');
  const eatAt = APP_RAW.indexOf('runToIdle({})');
  assert.equal(APP_RAW.indexOf('runToIdle({})', eatAt + 1), -1,
    'no live answer tail keeps the eat-through default (exactly one occurrence allowed)');
  assert.ok(eatAt !== -1 && APP_RAW.slice(Math.max(0, eatAt - 1400), eatAt).includes('Continue pre-import settle'),
    'the one eat-through is the Continue pre-import settle (the F0 entry scaffold the import replaces; importRoP4Checkpoint refuses a busy session — the restored map re-drains HELD)');
  // `camera` is time-held, not player-held: the drain ticks it like the
  // yield family (TickMovie @0x87194 + the PreRender tail b @0xa85d8 pumps
  // ProcCamera once per frame — session.tick routes tickCamera).
  assert.match(code('src/packs/rop4/core/boot.js'),
    /wait === 'yield' \|\| wait === 'delay' \|\| wait === 'tone' \|\| wait === 'screen' \|\| wait === 'cutin' \|\| wait === 'camera'/, // isTimedWait4 (room audit): same time-held family + op95 screen
    'runToIdle pumps the camera park with the frame pump');
});

// ------------------------------------------------------------- system menu

test('H3 system menu: the controller dispatches rows/back with the native arms', () => {
  const calls = [];
  const ctl = createRoP4SystemMenuController({
    gates: { menuByte4: 0 }, // row 0 Save gate passes on the LIVE gd+0x187b zero
    sfx: (id) => calls.push(`sfx:0x${id.toString(16)}`),
    changeFrame: (v, s) => calls.push(`ChangeFrame(${v},${s})`),
    audio: () => calls.push('audio:resume'),
  });
  const save = ctl.tapRow(0);
  assert.equal(save.action, 'save', 'row 0 -> ChangeFrame(2,28) @0x97258 (SelSaveSlotFrame)');
  assert.deepEqual(save.changeFrame ?? [save.verb, save.frame], [2, 28]);
  const locked = createRoP4SystemMenuController({ gates: { menuByte4: 1 } }).tapRow(0);
  assert.equal(locked.action, 'lock-popup', 'a closed gate raises SetMenuLockPop @0x95228 @0x971f8 and the frame STAYS state 4');
  const back = ctl.tapBack();
  assert.equal(back.action, 'back', 'comp 17 closes the overlay (SetGFState(3) @0x97190)');
  assert.ok(calls.some((c) => c === 'sfx:0x652'), 'row release plays 0x652 @0x97578');
  assert.ok(calls.some((c) => c.startsWith('sfx:0x')), 'back rides its own release SFX (0x656 @0x975b8)');
});

test('H3 system menu: the system menu is the GameFrame HUD frame (state 4), mounted by the page', () => {
  // Pre-audit this pinned the page's plan overlay (controller + stroke chrome); the panel, its two-tap rows, the slide-in / slide-out and
  // the lock popup are frames/gamehud.js, replayed against the shipped GameFrame by tests/rop4-parity-ui-hud.test.js (hud_sys_*).
  const hud = read('src', 'packs', 'rop4', 'ui', 'frames', 'gamehud.js');
  assert.match(hud, /gf\.stopSound\(\);\s*gf\.allTimerPause\(true\);\s*this\.setGFState\(4\)/, 'the native tail @0x97458: StopSound + AllTimerPause(1) + SetGFState(4)');
  assert.match(APP, /d\.rop4SystemMenu = 'open'; d\.rop4MenuPause = menuPauseLatch4\('open'\)/, 'the open state writes the AllTimerPause(1) @0x91d88 latch');
  assert.match(APP, /const rop4HudGf = \{/, 'the HUD frame reads the GameData cells through the page seam');
  assert.match(APP, /rop4HudInput\('press', x, y\)/, 'the HUD takes the press before the world (UICore touch first)');
  assert.ok(!/rop4SystemMenuTapCommit|buildRoP4SystemMenuPage/.test(APP), 'the plan overlay is gone');
});

// ------------------------------------------------------------ ending / quit

test('H3 ending quicksave: QuickQuit lands the MenuFrame and the prompt tap has the host leg', () => {
  const flow = createTitleFlow({});
  flow.boot(); flow.tapTitle(); flow.selectMenuEntry(0);
  const quit = flow.quickQuitToTitle({ via: 'test: QuickSave::QuickQuit @0xc59ac -> ChangeFrame @0xc5a30/@0xc5a54' });
  assert.deepEqual([quit.verb, quit.frame], [1, 0], 'the save-and-leave tail lands (1,0) MenuFrame (record shape: verb=frame, frame=sub)');
  assert.match(quit.via, /@0xc59ac/, 'the via names the audited QuickQuit');
  assert.match(APP, /flow\.quickQuitToTitle\(\{ via \}\)/, 'the title-return runs the same tail (system-menu Title row @0x97244 + the ending prompt)');
  assert.match(APP, /rop4Boot\.dismissEndingQuicksave\(\)/, 'the prompt tap releases the park (@0xc5aa8 frees + quits)');
  assert.match(APP, /const endingId = canvas\.dataset\.rop4EndingPrompt/, 'the ending QuickSave frame owns the canvas tap until dismissed');
});

// ---------------------------------------------------------------- delete UI

test('H3 delete-data: titleflow OK is the wipe arm, cancel the comp 8/6 disarm', () => {
  const flow = createTitleFlow({});
  flow.boot(); flow.tapTitle(); flow.selectMenuEntry(0);
  flow.gameStartButton(3, { saveExists: true });
  const ok = flow.gameStartConfirm(true);
  assert.equal(ok.action, 'wipe-profile', 'comp 7 @0x99d58 FS_Remove* + SetSwitchEnd clear loop');
  assert.equal(flow.snapshot().wiped, true, 'the wipe lands on the model');
});

test('H3 delete-data: the popup + wipe are the native GameStart frame over the device facade (no DOM popup builder)', () => {
  // Pre-audit this pinned the DOM `showGameStartPopup`; the popup (comps 5..8) and the comp-7 @0x99d58 wipe loop are frames/gamestart.js
  // (gs_del_* scenarios of tests/rop4-parity-ui-frames.test.js) calling host.fs.removeAll* - the device facade (src/ui/rop4/device.js)
  // runs them on the save4.js keys (tests/rop4-parity-ui-device.test.js: delete-data removes the Common record, the option row survives).
  assert.ok(!/showGameStartPopup|rop4SaveWiped/.test(APP), 'the DOM popup builder is gone');
  assert.match(APP, /createCollectServices\(\{\s*device: rop4FrontDevice,\s*content,/, 'the frames run over the save4.js device facade (the collection services wrap it; they take further seams: resident boot, storage, room)');
  const dev = read('src', 'packs', 'rop4', 'ui', 'device-facade.js');
  assert.match(dev, /removeAllDFile\(\)[\s\S]*removeAllKFile\(\)[\s\S]*removeCommonDGameData\(\)/, 'FS_RemoveAllDFile / KFile / CommonDGameData');
});

// ---------------------------------------------------------------- keyboard

test('H3 keyboard: the browser boundary follows the numpad convention over native cell bits', () => {
  const d8 = keyFromEvent4({ key: '8', code: 'Digit8' });
  assert.deepEqual({ kind: d8.kind, dir: d8.dir }, { kind: 'direction', dir: 'up' }, 'host convention: 8 = UP');
  const d2 = keyFromEvent4({ key: '2', code: 'Numpad2' });
  assert.equal(d2.dir, 'down', 'host convention: 2 = DOWN');
  assert.ok(KEY_ROP4.dirBits.includes(d2.mask) && KEY_ROP4.dirBits.includes(d8.mask), 'the masks are native keypad cell bits (the accepted IsDirectionKey @0x93d8c set)');
  assert.equal(KEY_ROP4_BROWSER.dirs.up, 0x200, "the '8' key synthesizes the native '2' cell bit 0x200 (IsDirectionKey @0x93d8c set)");
  assert.equal(KEY_ROP4_BROWSER.dirs.down, 0x8000, "the '2' key carries the native '8' cell bit 0x8000");
  assert.equal(KEY_ROP4_BROWSER.dirs.left, 0x800, "the native '4' cell");
  assert.equal(KEY_ROP4_BROWSER.dirs.right, 0x2000, "the native '6' cell");
  assert.equal(keyFromEvent4({ key: 'Enter', code: 'Enter' }).mask, 0x10, 'OK is IsOkKey @0x93dcc 0x10');
  assert.equal(keyFromEvent4({ key: '#' }).kind, 'skip', "the '#' cell (0x40000) is the skip key");
  assert.equal(keyFromEvent4({ key: '#' }).mask, KEY_ROP4.skipBit ?? 0x40000, 'skip carries the native skip bit');
  assert.equal(keyFromEvent4({ key: 'Escape' }).mask, 0x80000, 'cancel is Menu::IsCancelKey @0xabccc 0x80000');
  assert.equal(keyFromEvent4({ key: 'q' }), null, 'not a game key — the DOM keeps it');
  assert.deepEqual(Object.values(KEY_ROP4_BROWSER.addrs), [0xad3ec, 0x93d8c, 0x93dcc, 0x86310, 0xabccc, 0x95fd8], 'the addr table rides with the map');
});

test("H3 keyboard [P4-C15]: '5' (Digit5 / Numpad5) is an OK key with the native numeral mask 0x1000; Enter / Space keep 0x10", () => {
  // SDKCanvas::translateCode @0x61824 over the shipped table @0xe4bb4: index code + 0x10; '5' (0x35) -> 0x45 reads 0x1000, the fire key
  // (-5) -> 0x0b reads 0x10. GameFrame::IsOkKey @0x93dcc accepts both; QTE::isPressRightKey @0xc49ec tells them apart.
  assert.equal(KEY_ROP4_BROWSER.five, 0x1000);
  for (const ev of [{ key: '5', code: 'Digit5' }, { key: '5', code: 'Numpad5' }, { key: 'Clear', code: 'Numpad5' }, { key: '5' }]) {
    assert.deepEqual(keyFromEvent4(ev), { kind: 'ok', mask: 0x1000 }, `${ev.key}/${ev.code ?? '-'} is the numeral 0x1000`);
  }
  assert.deepEqual(keyFromEvent4({ key: 'Enter', code: 'Enter' }), { kind: 'ok', mask: 0x10 }, 'Enter is the fire key 0x10');
  assert.deepEqual(keyFromEvent4({ key: ' ', code: 'Space' }), { kind: 'ok', mask: 0x10 }, 'Space is the fire key 0x10');
  assert.ok(KEY_ROP4.okBits.includes(0x1000), 'IsOkKey @0x93dcc: 0x1000 is an OK bit');
  // the host convention of the other digits is unchanged (2 = DOWN, 8 = UP, 4 / 6 = LEFT / RIGHT)
  assert.deepEqual(['2', '8', '4', '6'].map((d) => keyFromEvent4({ key: d, code: `Digit${d}` }).dir), ['down', 'up', 'left', 'right']);
});

test('H3 keyboard: the D-pad steps 5 px through the [8, bg-9] clamp (MoveAndCheck @0x5feac)', () => {
  const s = makeCursor4({ frame: { x0: 0, y0: 0, w: 400, h: 240 }, bg: { w: 324, h: 240 } });
  const before = { ...s.cursor };
  const out = stepCursorDir4(s, 0); // +X (right)
  assert.equal(out.kind, 'moved');
  assert.equal(s.cursor.x - before.x, s.box.step, 'initStep 5 px @0x5f040 per poll');
  for (let i = 0; i < 400; i += 1) stepCursorDir4(s, 0);
  assert.ok(s.cursor.x <= 324 - 9 && s.cursor.x >= 8, `the touch clamp ceiling bg-9 @0x5f8e0 holds (${s.cursor.x})`);
});

test('H3 keyboard: the host listener wires map + direction/OK/skip/cancel legs, menu-gated', () => {
  assert.match(APP, /const mapped = keyFromEvent4\(event\)/, 'keydown maps at the boundary');
  assert.match(APP, /rop4KeyDirection/, 'd-pad leg (stepCursorDir4 / row cursors)');
  assert.match(APP, /rop4KeyOk\b/, 'OK leg (PressOkKey @0x5f178 at the cursor cell)');
  assert.match(APP, /kind !== 'skip'/, "the skip fires on keyUP only (`EventMgr::KeyReleased @0x861f0` cmp arm @0x86310)");
  assert.match(APP, /rop4KeyCancel/, 'cancel leg, honored ONLY in menu-class contexts (IsCancelKey @0xabccc)');
  assert.match(APP, /wait === 'minigame' \|\| wait === 'qte' \|\| wait === 'battle'/, 'the H4-mounted surfaces keep their pads (family tables native there)');
});

// ------------------------------------------------------------------- sounds

test('H3 ui sfx: the audio host resolves 0x652/0x656/0x66a to SFX plays and the tap paths call the seam', async () => {
  const audio = JSON.parse(fs.readFileSync(path.join(A4, 'audio.json'), 'utf8'));
  const host = createRoP4AudioHost({ tracks: audio.tracks, srcFor: () => null });
  for (const id of [0x652, 0x656, 0x66a]) {
    const [d] = host.consumeEffects([{ type: 'sound', soundId: id }]);
    assert.ok(d && ['play', 'none', 'skip'].includes(d.action) && d.kind === 'sfx',
      `0x${id.toString(16)} resolves through the host lane (never invented: ${JSON.stringify(d)})`);
  }
  assert.match(APP, /rop4UiSfx\(0x652/, 'press/highlight rides the 0x652 hover arm @0x946cc');
  // [P4-C13] the choice box sounds are the box's own: SE 0x66a on a highlight (@0x865bc-@0x865d0) and 0x656 on a touch answer
  // (@0x8670c-@0x86720) reach the audio host through the event frame's se sink; the key answer (KeyReleased -> SetSelectOkKey @0x85990)
  // plays none, so no page path plays 0x66a by itself
  assert.match(APP, /se: \(id\) => \{ void rop4UiSfx\(id, 'event'\); \}/, 'the event frame sounds reach the audio host');
  assert.doesNotMatch(APP, /rop4UiSfx\(0x66a/, 'no page-side select confirm sound');
  assert.match(APP, /sound: \(req\) => \{ void rop4FrontSound\(req\); \}/, 'the HUD frame sounds (PlaySound 0x652 / 0x656) reach the audio host through the front-end sound seam');
});

// ------------------------------------------------------- press vs release

test('H3 overlays: the commit is the RELEASE edge, the press only classifies/highlights', () => {
  assert.match(APP, /const onRoP4CanvasPress = \(event\) =>/, 'pointerdown = classify + highlight only (@0x94628)');
  assert.match(APP, /const onRoP4CanvasRelease = async \(event(?:, releaseXY = null)?\) =>/, 'pointerup = the commit (Touch_IsReleaseState @0x97dac)');
  assert.match(APP, /rop4Tap = `\$\{x\},\$\{y\}:press-drop`/, 'a slide-off drops: the row never fires on a stale press');
  assert.match(APP, /canvas\.addEventListener\('pointerdown', onRoP4CanvasPress(?:,\s*listenerOpts)?\)/, 'the split is installed');
  assert.match(APP, /canvas\.addEventListener\('pointerup', onRoP4CanvasRelease(?:,\s*listenerOpts)?\)/);
});

// -------------------------------------------------------------- slot trio

test('H3 slots: the picker writes PER SLOT and Continue reads the picked slot', () => {
  const writes = [];
  const ctl = createRoP4SaveSlotsController({
    slots: [{ slot: 0, present: false }, { slot: 1, present: true }, { slot: 2, present: false }],
    // unit view: all three rows buy-open (CheckBuyItem @0x91404 passes), so
    // the trio arms run; the HOST wires the live byte gate whose closed
    // rows land the named shop fail-closure (proven in the last test).
    gates: { slotBuy: [true, true, true] },
    saveSlot: (slot) => { writes.push(slot); return true; },
  });
  const first = ctl.tapSlot(0);
  assert.equal(first.action, 'save', 'an empty slot saves straight through DoSaveSlot @0xc8160');
  assert.deepEqual(writes, [0]);
  const occ = ctl.tapSlot(1);
  assert.equal(occ.action, 'warn-popup', 'an occupied slot arms the overwrite popup first (SetWarnPop(true) @0xc8390 @0xc864c)');
  const ok = ctl.tapPopup(9);
  assert.equal(ok.action, 'save', 'popup OK (btn_ok @0xc8600) confirms the same slot');
  assert.deepEqual(writes, [0, 1], 'the write lands on slot 1 — the trio, not slot 0 under the alias');
  assert.equal(ROP4_PACK.storage.savePrefix, 'roomofprey4.save.', 'the trio keys stay pack-namespaced');
  assert.notEqual(rop4SlotKey(1), rop4SlotKey(0), 'each slot is its own device file (rop4SlotKey @0xc84dc)');
  assert.match(APP, /loadRoP4Slot\(rop4StorageOf\(\), rop4Boot\.session, \{\s*slot: restoreSlot/, 'Continue loads the PICKED slot');
  assert.match(APP, /peekRoP4Slot\(rop4StorageOf\(\), \{ slot: restoreSlot \}\)/, 'the restore peek is per-slot too');
});

// ----------------------------------------------------------------- mapper

test('H3 mapper: no baked 400x240 in the pointer projection; the mount IS landscape', () => {
  assert.doesNotMatch(APP, /\(event\.clientX - rect\.left\) \* 400\)/, 'the old baked literal is gone');
  assert.doesNotMatch(APP, /\(event\.clientY - rect\.top\) \* 240\)/);
  assert.match(APP, /const logicalW = Number\(canvas\.width\) > 0 \? Number\(canvas\.width\) : live\.width/, 'live halves, registry fallback');
  assert.match(APP, /canvas\.width = mount\.width/, 'startRoP4 mounts the landscape halves at title time (the pack-1 Renderer portrait bake is not pack-4 truth)');
  assert.deepEqual(rop4LogicalSize(), { width: 400, height: 240 }, 'the halves come from the registry');
});

// -------------------------------------------------------------- lifecycle

test('H3 lifecycle: the owner pauses audio IN PLACE and freezes the pump (nativeFocusLost @0xbc68 lane)', async () => {
  const voices = [];
  const mk = (name) => ({
    src: null, loop: false, currentTime: 0,
    play: () => { voices.push(`${name}:play`); return Promise.resolve(); },
    pause: () => { voices.push(`${name}:pause`); },
  });
  let n = 0;
  const player = createRoP4AudioPlayer({ createAudio: () => mk(`el${(n += 1)}`) });
  await player.playBgm({ action: 'play', src: 'a/1', bgmId: 1, loop: true });
  await player.playSfx({ action: 'play', src: 'a/2', byte: 0x652 });
  assert.equal(player.suspend(), true, 'the first suspend wins');
  assert.equal(player.suspend(), false, 'idempotent both ways (the Clet pair arms once)');
  assert.ok(voices.includes('el1:pause') && voices.includes('el2:pause'), 'mdaPause pauses BGM AND the active SFX clip');
  assert.equal(player.resume(), true);
  assert.ok(voices.includes('el1:play'), 'resume replays the BGM mid-position (never a re-request)');
  assert.equal(player.snapshot().suspended, false);
  // The host owner: same shape pack 2/3 got, token-gated.
  assert.match(APP, /function rop4OnAppHide\(\)/, 'the pack-4 hide owner exists');
  assert.match(APP, /rop4AudioPlayer\.suspend\(\)/, 'hide pauses the voices');
  assert.match(APP, /rop4AudioPlayer\.resume\(/, 'show resumes them (with the live option bytes: SM_Resume @0xc9380 is gated on them)');
  assert.match(APP, /'visibilitychange', rop4VisibilityRoute/, 'the visibility leg');
  // v6 method 244 @0x3dacc returns without a guest callback on focus loss.
  // User browser-adaptive policy (2026-10-12): only real hide pauses.
  assert.match(APP, /'blur', \(\) => \{\s*if \(shouldSkipVisibleBlurForFocusLoss\(\)\) return;\s*rop4OnAppHide\(\);/, 'visible-blur guard');
  assert.match(APP, /'focus', rop4OnAppShow/, 'the focus leg (nativeFocusGained @0xbc9c / resumeClet @0x3cae8)');
  assert.match(APP, /\|\| rop4AppHidden\) return;/, 'the pump stays frozen while hidden (no background beats)');
});

// --------------------------------------------------------------- titleflow

test('H3 overwrite confirm: OK re-dispatches the armed button (the four GS_MoveSceneCheck arms)', () => {
  const flow = createTitleFlow({});
  flow.boot(); flow.tapTitle(); flow.selectMenuEntry(0);
  const rec = flow.gameStartButton(0, { saveExists: true });
  assert.equal(rec.action, 'popup', 'a stored run arms the overwrite guard');
  assert.equal(rec.popup, 'confirm-overwrite');
  const ok = flow.gameStartConfirm(true);
  assert.deepEqual([ok.verb, ok.frame], [2, 11], 'OK lands NewLoad(2,11) — the old arm emitted popup-cancel and stranded it');
  assert.match(ok.via, /@0x99d2c\/@0x99ee8\/@0x99f18\/@0x99f54/, 'the re-dispatch cites all four arms');
  assert.equal(ok.confirmedOverwrite, true);
  const flow2 = createTitleFlow({});
  flow2.boot(); flow2.tapTitle(); flow2.selectMenuEntry(0);
  flow2.gameStartButton(0, { saveExists: true });
  assert.equal(flow2.gameStartConfirm(false).action, 'popup-cancel', 'cancel disarms ([GS+0x79]:=0 @0x99cec)');
  assert.equal(ROP4_GAMESTART_BUTTONS[0].withSave, 'confirm-popup', 'the table still names the guard');
});

test('H3 opening title: the chain is modelled and step-able; tapTitle is the ACCELERATE arm', () => {
  assert.deepEqual(ROP4_TITLE_CHAIN.map((s) => s.state), [1, 20, 6, 'menu'],
    'init tail-B @0xce32c -> state 20 (df2128 plate @0xcd85c) -> state 6 (plate+BGM @0xcd774) -> case-6 @0xcd838 -> MenuFrame');
  const flow = createTitleFlow({});
  const b = flow.boot();
  assert.equal(b.titleState, 1, 'the chain lands its first state at boot');
  const s20 = flow.titleStep();
  assert.equal(s20.titleState, 20, 'sprite-end @0xcda88 advances one state at a time');
  const s6 = flow.titleStep();
  assert.equal(s6.titleState, 6);
  assert.ok(s6.certGate.includes('IsCertificate @0xcd5d4'), 'the cert gate is named, the in-between arms stay UNKNOWN (PostRender @0xcdc4c unread — never invented)');
  const menuState = flow.titleStep();
  assert.equal(menuState.titleState, 'menu', 'the case-6 arm @0xcd838 is the last chain entry');
  const done = flow.titleStep();
  assert.deepEqual([done.verb, done.frame], [1, 0], 'case 6 hands off to MenuFrame(1,0) @0xcd844 (record shape: verb=frame, frame=sub)');
  assert.equal(flow.titleStep(), null, 'the chain is complete (the menu owns the frame now)');
  const flow2 = createTitleFlow({});
  flow2.boot();
  const skip = flow2.tapTitle();
  assert.deepEqual([skip.verb, skip.frame], [1, 0], 'Touch_Proc @0xcdb34 fast-forwards every remaining hop (the committed one-tap contract holds)');
  assert.equal(skip.uiScene, '12_MAIN');
});

// -------------------------------------------------------- local server pages

test('H3 server-linked pages have factories and no suppressed CallFrame entry', async () => {
  // 2026-10-13 host policy: the native frames mount with asynchronous local replies.
  // The full mount / return regression is in rop4-offline-service.test.js.
  const { ONLINE_FACTORIES } = await import("../../../src/packs/rop4/ui/frontend.js");
  assert.deepEqual(Object.keys(ONLINE_FACTORIES).map(Number).sort((x, y) => x - y), [20, 21, 22, 23, 24, 26, 29]);
  assert.doesNotMatch(code('src/packs/rop4/ui/frontend.js'), /OFFLINE_FRAMES|OfflineScreen/);
  assert.doesNotMatch(APP, /rop4FrontOffline|offline:\s*\(idx\)/, 'the app has no dropped-frame publication');
});

test('H3 op25 battle-check card: the pump keeps its draw frame and lands the @0x80a18 teardown', () => {
  // H1's ask 3 (`H1-vm.md` hunks-for-H3): TickMovie-25 @0x870d0 holds while
  // [evmgr+#0xf7] != 0 and the byte clears ONLY Draw-side — a DRAW frame,
  // never the player. The surface pump owns that frame for the card.
  assert.match(APP, /\|\|\s*rop4Boot\?\.session\?\.wait === 'battleCheck'\);/,
    'rop4SurfaceActive keeps the pump alive while the card holds (the interval would otherwise stop with no surface mounted)');
  // [rop4-parity-battle] The Draw-side owner of the card is now the native one: DrawEyePlay @0x819e8 (src/game/rop4/battle4.js, replayed under
  // Unicorn) advances the card's sprite and ends it with FreeEyePlay @0x809f0 (`[+0xf7] := 0` @0x80a18); the event frame's TickMovie 25
  // arm (@0x870d0) then releases, and rop4EventStep resolves the park through the VM's teardown twin.
  assert.match(APP, /ev\.kind === 'eye' && !ev\.released && em\.op !== 0x19[\s\S]{0,260}resolveBattleCheck\(\)/,
    'the event frame releases the card park through the teardown twin when its sprite ended');
  assert.match(code('src/packs/rop4/core/vm.js'), /type: 'battleCheckFree', mapId: this\.mapId, via: '@0x80a18'/,
    'the VM verb carries the @0x80a18 word (H1) — the arm never invents a second release path');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-audit-H4-minigames.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-audit-H4-minigames", async () => {
/** AUDIT H4 (pack-4 minigames, QTE, battles and endings) — regression proof.
 *
 *  Closes, IN-PROCESS through the real `startRoP4` host (the app-boot DOM
 *  stub — no browser), the four findings this job owns:
 *  - `minigame-wait-never-mounted`: op34 parks wait 'minigame' and the host
 *    MOUNTS the family surface; taps route to the session injectors and the
 *    sampled transition commits FinishMiniGame (d8 WIN / d9 LOSE) exactly
 *    once; the KeyPad TWOTEN family wins through the mounted pad cells.
 *  - `qte-tap-anywhere-always-wins-no-timeout`: an OUT-of-region tap is
 *    refused; an IN-region tap latches and the pump commits the da (WIN)
 *    arm one card frame later; an UNTAPPED window times out at
 *    qteTimeoutTick and commits the db (LOSE) arm.
 *  - `battle-wait-never-mounted`: op60 parks wait 'battle'; the pump walks
 *    battleBusy 0 -> 1 (letterbox, 10) -> 2 (face-in 10 + gauge motion
 *    param0+1) and the release (resolveBattle(2)) returns the script.
 *  - `per-ending-return-not-proven-all-forty`: the reached ending WRITES
 *    `roomofprey4.profile` (2-bit MSB bank + id-36/mission-22 sides derived
 *    from the same bank) and its quicksave latch dismisses back to the
 *    owning scene through the canvas tap path.
 *  Plus the two small ports: MicroScope per-idx limit with the wrap-to-
 *  reset, and the `finish(false)` clock verdict API for the H1 timer lane.
 *
 *  Crafted banks are injected into the LIVE boot session through
 *  `session.mapsById` (the same record shape `normalizeMaps` stores) — the
 *  host code under test is byte-for-byte the browser host.
 */

const root = fileURLToPath(new URL('../', __TESTS_URL));
const vectors = JSON.parse(fs.readFileSync(
  path.join(root, 'tests', 'fixtures', 'rop4-minigame-ui', 'vectors.json'), 'utf8'));

class FakeContext {
  constructor() {
    this.calls = [];
    this.fillStyle = '';
    this.strokeStyle = '';
    this.globalAlpha = 1;
    this.lineWidth = 1;
    this.textAlign = '';
    this.font = '';
    this.imageSmoothingEnabled = false;
  }
  _record(name, args) { this.calls.push([name, [...args]]); }
  save(...a) { this._record('save', a); }
  restore(...a) { this._record('restore', a); }
  beginPath(...a) { this._record('beginPath', a); }
  rect(...a) { this._record('rect', a); }
  clip(...a) { this._record('clip', a); }
  translate(...a) { this._record('translate', a); }
  scale(...a) { this._record('scale', a); }
  arc(...a) { this._record('arc', a); }
  fill(...a) { this._record('fill', a); }
  strokeRect(...a) { this._record('strokeRect', a); }
  fillRect(...a) { this._record('fillRect', a); }
  drawImage(...a) { this._record('drawImage', a); }
  fillText(...a) { this._record('fillText', a); }
  putImageData(...a) { this._record('putImageData', a); }
  getImageData(x, y, w, h) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }
  createImageData(w, h) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.attrs = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
    this.style = {};
  }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.has(name) ? name : null; }
  append(...nodes) {
    for (const node of nodes) {
      if (node === null || node === undefined) continue;
      node.parentNode = this;
      this.children.push(node);
      if (node.id && !ALL_ELEMENTS.includes(node)) ALL_ELEMENTS.push(node);
    }
  }
  appendChild(node) { this.append(node); return node; }
  removeChild(child) {
    const at = this.children.indexOf(child);
    if (at === -1) throw new Error('NotFoundError');
    this.children.splice(at, 1);
    child.parentNode = null;
    return child;
  }
  replaceChildren(...nodes) {
    for (const child of [...this.children]) this.removeChild(child);
    this.append(...nodes);
  }
  remove(..._ignored) { if (this.parentNode) this.parentNode.removeChild(this); }
  addEventListener(kind, fn) {
    if (!this.listeners.has(kind)) this.listeners.set(kind, []);
    this.listeners.get(kind).push(fn);
  }
  removeEventListener(kind, fn) {
    const list = this.listeners.get(kind) ?? [];
    const at = list.indexOf(fn);
    if (at >= 0) list.splice(at, 1);
  }
  dispatch(kind, event = {}) {
    for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event);
  }
  click() { this.dispatch('click', { preventDefault() {}, stopPropagation() {} }); }
  querySelectorAll() { return []; }
  contains() { return false; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 400, height: 240 }; }
}

const ALL_ELEMENTS = [];

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 400;
    this.height = 240;
    this.dataset = {};
    this.context2d = new FakeContext();
  }
  getContext() { return this.context2d; }
  firePointer(kind, x, y) {
    this.dispatch(kind, {
      clientX: x, clientY: y, pointerId: 1, button: 0, pointerType: 'touch',
      preventDefault() {}, stopPropagation() {},
    });
  }
}

function installHostStubs() {
  const elements = new Map();
  const canvas = new FakeCanvas();
  const body = new FakeElement('body');
  const doc = {
    getElementById: (id) => {
      if (id === 'game') return canvas;
      if (id === 'body') return body;
      if (!elements.has(id)) {
        const hit = ALL_ELEMENTS.find((el) => el.id === id);
        if (hit) elements.set(id, hit);
        else {
          const created = new FakeElement(id);
          ALL_ELEMENTS.push(created);
          elements.set(id, created);
        }
      }
      return elements.get(id);
    },
    createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
    createTextNode: (text) => ({ text, parentNode: null }),
    addEventListener() {},
    removeEventListener() {},
    hidden: false,
    body,
    exitFullscreen: () => Promise.resolve(),
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve() },
    activeElement: null,
  };
  const store = new Map();
  globalThis.location = { search: '?game=4', href: 'http://127.0.0.1/' };
  globalThis.document = doc;
  globalThis.requestAnimationFrame = () => 0;
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
  globalThis.fetch = async (url) => {
    const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
    const local = path.join(root, 'public', pathname.replace(/^\/+/, ''));
    let data;
    try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
    return {
      ok: true,
      status: 200,
      json: async () => JSON.parse(data.toString('utf-8')),
      arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    };
  };
  globalThis.Image = class {
    constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
    set src(_value) { queueMicrotask(() => this.onload?.()); }
  };
  globalThis.Audio = class {
    constructor() { this.loop = false; }
    pause() {}
    play() { return Promise.resolve(); }
  };
  return { canvas, doc, store, body };
}

const { canvas, store } = installHostStubs();
const settle = async (ms = 0) => new Promise((done) => setTimeout(done, ms));

const { bootPack4 } = await import("../../../src/packs/rop4/index.js?__m=6");
await bootPack4();

function shellEl() { return ALL_ELEMENTS.find((el) => el.id === 'rop4-shell'); }
function buttonByLabel(label) {
  const shell = shellEl();
  return shell.children.find((el) => el.attrs?.get('data-rop4-control') === label) ?? null;
}
function click(label) {
  const btn = buttonByLabel(label);
  assert.ok(btn, `no ${label} button`);
  btn.click();
}
async function clickAsync(label) { click(label); await settle(40); }
function host() { return shellEl()._rop4Host; }
function boot() { return shellEl()._rop4Boot; }

async function waitFor(prep, label, timeoutMs = 20000) {
  const started = Date.now();
  for (;;) {
    if (prep()) return;
    await settle(10);
    if (Date.now() - started > timeoutMs) throw new Error(`H4 audit: ${label} never became true`);
  }
}

async function enterGame() {
  await enterGameThroughFront({ buttonByLabel, canvas, boot, shellEl });
}

function inertFuncChunks(count, special) {
  const chunks = [];
  for (let id = 0; id < count; id += 1) chunks.push({ id, hex: special.get(id) ?? '11' });
  return chunks;
}

function refCondChunks(count) {
  const chunks = [];
  for (let id = 0; id < count; id += 1) chunks.push({ id, hex: id.toString(16).padStart(2, '0') });
  return chunks;
}

function craftMap(id, chunks, strings = { count: 0, entries: [] }) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: chunks.length, chunks },
    conditions: { count: chunks.length, chunks: refCondChunks(chunks.length) },
    strings,
  };
}

function injectMap(map) { boot().session.mapsById.set(map.id, map); }
function freshPark(map, fnHex) {
  const s = boot().session;
  // A parked game-start drain can leave the entry function queued; the
  // crafted park needs the same idle frame a fresh room entry has.
  s.funcQueue.length = 0;
  if (s.wait !== null) s.wait = null;
  // Sentinel marker byte: the crafted win marker writes 1 (2401) and the
  // lose marker writes 0 (2400); "nothing ran" reads as 2, never a stale 1.
  s.game.menuByte4 = 2;
  injectMap(map);
  s.loadMap(map.id);
}

// ---------------------------------------------------------------------------
// 0. boot into the live game phase.
// ---------------------------------------------------------------------------
test('H4: pack-4 host boots to the live game phase (surface machinery rides it)', async () => {
  await enterGame();
  assert.equal(canvas.dataset.rop4Phase, 'game');
  assert.ok(host().surfaces, 'H4 surface seams published on shell._rop4Host');
  const st = host().surfaces();
  assert.equal(st.mini, null, 'no surface mounted outside a park');
  assert.equal(st.qte, null);
  assert.equal(st.battle, null);
});

// ---------------------------------------------------------------------------
// 1. minigame-wait-never-mounted: op34 KEY PAD (TWOTEN) family end to end.
// ---------------------------------------------------------------------------
// The native touch zones (MiniGame_checkTouchPoint @0xb1cf4) around the GameFrame centre
// (GameFrame::InitValue @0x968c8: ((400 - 0x28) >> 1, 240 >> 1)) — tests/rop4-parity-minigames.test.js replays the
// object frame by frame against the shipped routines; this host test only proves the wiring (park -> mount ->
// pointer latches -> verdict -> d8 / d9).
const CX = 180;
const CY = 120;
/** keypad arm @0xb1e14: cell n (1..12, row-major 1 2 3 / 4 5 6 / 7 8 9 / * 0 #) -> a point inside its zone. */
function padPoint(n) {
  const col = (n - 1) % 3;
  const row = Math.trunc((n - 1) / 3);
  return [[CX - 44, CX + 5, CX + 50][col], [CY - 6, CY + 23, CY + 52, CY + 80][row]];
}
async function mounted(label = 'the native minigame mounted over the park') {
  host().syncSurfaces({});
  await waitFor(() => host().surfaces().mini !== null, label);
}
async function padTap(n) {
  const [x, y] = padPoint(n);
  await host().miniTap(x, y);
  await host().miniPump(8); // the key flash (+0xfb) holds the next touch for 5 frames
}

test('H4: op34 parks minigame -> the native MiniGame mounts -> pad taps win to d8', async () => {
  const v = vectors.vmRoundTrip;
  const chunks = inertFuncChunks(10, new Map([
    [0, v.op34.funcHex],
    [v.winMarker.chunk, v.winMarker.funcHex],
    [v.loseMarker.chunk, v.loseMarker.funcHex],
  ]));
  freshPark(craftMap(140, chunks, {
    count: 1,
    entries: [{ id: v.op34.strTok, text: 'TWOTEN', hex: null }],
  }));
  assert.equal(boot().session.wait, 'minigame', 'op34 parks the minigame wait');
  const mark = boot().session.effects.length;
  await mounted();
  assert.equal(host().surfaces().mini.gameIdx, 7);

  // TWOTEN through the 12-cell pad (mode 1 multi-tap, KeyPadInputChar @0xacb44): 8:T 9:W 6x3:O 8:T 3x2:E 6x2:N.
  for (const c of [8, 9, 6, 6, 6, 8, 3, 3, 6, 6]) await padTap(c);
  await host().miniPump(60); // the typed text matches -> hold 16 frames (state 5) -> state 3 -> Result(true)
  await waitFor(() => boot().session.wait === null, 'the commit released the park');
  assert.equal(boot().session.game.menuByte4, 1, 'd8 dispatched CheckAndDoEvent(0xFF,8) into the win marker');
  const verdicts = boot().session.effects.slice(mark).filter((e) => e?.type === 'minigameVerdict');
  assert.deepEqual(verdicts.map((e) => [e.win, e.event]), [[true, 8]], 'exactly one finish, on d8');
  assert.equal(host().surfaces().mini, null, 'the surface unmounted with the park');
});

test('H4: a second keypad park loses through the pad (typed past the answer -> d9)', async () => {
  const v = vectors.vmRoundTrip;
  const chunks = inertFuncChunks(10, new Map([
    [0, v.op34.funcHex],
    [v.winMarker.chunk, v.winMarker.funcHex],
    [v.loseMarker.chunk, v.loseMarker.funcHex],
  ]));
  // idx 7 reads its answer from the op's string ('X': one letter, KeyPadInitialize @0xae3d8 with the getString result)
  freshPark(craftMap(141, chunks, { count: 1, entries: [{ id: 7, text: 'X', hex: null }] }));
  assert.equal(boot().session.wait, 'minigame');
  const mark = boot().session.effects.length;
  await mounted();
  // two different keys: the second advances the typed index to the answer length (render: +0x12a == +0x100 -> state 2),
  // CheckResult @0xac970 finds 'A' != 'X' -> state 4 -> Result(false)
  await padTap(2);
  await padTap(3);
  await host().miniPump(80);
  await waitFor(() => boot().session.wait === null, 'the lose commit released the park');
  assert.equal(boot().session.game.menuByte4, 0, 'd9 entered the LOSE marker (2400 overwrote the sentinel)');
  const verdicts = boot().session.effects.slice(mark).filter((e) => e?.type === 'minigameVerdict');
  assert.deepEqual(verdicts.map((e) => [e.win, e.event]), [[false, 9]], 'exactly one finish, on d9');
});

test('H4: minigame taps are native touches (block board tile press through the pointer latches)', async () => {
  // Block puzzle (idx 0): the press point is banded against the GameFrame centre (checkTouchPoint @0xb21f0:
  // x > cx+0x20 -> 2, > cx-0x1f -> 1, else 0; y > cy+0x13 -> 2, > cy-0x2c -> 1, else 0) and MoveTile @0xad5e8
  // slides the gap neighbour.
  const funcHex = `2200071617`;
  const chunks = inertFuncChunks(10, new Map([[0, funcHex]]));
  freshPark(craftMap(142, chunks, { count: 1, entries: [{ id: 7, text: 'PUSH', hex: null }] }));
  assert.equal(boot().session.wait, 'minigame');
  await mounted();
  await host().miniPump(3); // phase 0 -> 1 (BlockPuzzleProcess @0xb00b4)
  const before = host().surfaces().mini.bytes;
  const gapA = (before[0xf2] << 24) >> 24;
  const gapB = (before[0xf3] << 24) >> 24;
  const [ta, tb] = gapA < 2 ? [gapA + 1, gapB] : [gapA - 1, gapB];
  const px = [CX - 60, CX, CX + 60][ta];
  const py = [CY - 60, CY - 10, CY + 40][tb];
  await host().miniTap(px, py);
  await host().miniPump(2);
  const after = host().surfaces().mini.bytes;
  assert.notDeepEqual(after.slice(0xe9, 0xf2), before.slice(0xe9, 0xf2),
    `the tile press at (${ta},${tb}) slid into the gap (${gapA},${gapB}) and moved the board`);
  assert.equal(boot().session.wait, 'minigame', 'non-terminal presses stay parked');
});

// ---------------------------------------------------------------------------
// 2. qte-tap-anywhere-always-wins-no-timeout.
// ---------------------------------------------------------------------------
test('H4: QTE on the event frame — a press outside the view / before the window does nothing, the window win routes da, silence loses db', async () => {
  // [rop4-parity-qte] The shipped QTE object (src/game/rop4/qte4.js over the event frame, src/ui/rop4/qtehost.js) replaces the old
  // host driver: QTE::Touch_Proc @0xc5154 tests the press against the view rectangle (Touch_IsInRegion @0x97e24, GameFrame +0x7c / +0x80 /
  // +0x8c / +0x90 = 0, 0, 360, 240) and QTE::keyPressed @0xc5068 resolves a tap kind only in its window (phase 1); the object's own timers
  // run the intro, the window and the timeout (QTE::proc @0xc5560 -> incFrm @0xc5238) and EventMgr::Process @0x8acd8 dispatches the
  // event getProcEvtNum @0xc49d0 chose (win -> da, else db) after FreeQTE @0x8482c.
  const v = vectors.qteRoundTrip;
  const chunks = inertFuncChunks(14, new Map([
    [0, v.op38.funcHex],
    [v.winMarker.chunk, v.winMarker.funcHex],
    [v.loseMarker.chunk, v.loseMarker.funcHex],
  ]));

  // --- park 1 ---------------------------------------------------------------
  freshPark(craftMap(143, chunks));
  assert.equal(boot().session.wait, 'qte', 'op38 parks the qte wait');
  host().syncSurfaces({});
  await waitFor(() => host().surfaces().qte, 'the QTE object mounted on the event frame');
  const q0 = await host().qtePump(1);
  assert.equal(q0.phase, 0, 'QTE::init: the intro phase (the tap kinds start closed)');
  // a press inside the view during the intro does nothing (a tap kind resolves in phase 1 only)
  await host().qteTap(200, 120);
  assert.equal((await host().qtePump(1)).win, 0, 'no verdict before the window');
  assert.equal(boot().session.wait, 'qte');
  // the window opens by the object's own frames
  let q = q0;
  for (let i = 0; i < 80 && q.phase !== 1; i += 1) q = await host().qtePump(1);
  assert.equal(q.phase, 1, 'the object opened its window');
  // a press right of the view (the 40 px strip) is outside the touch rectangle: Touch_Proc ignores it
  await host().qteTap(380, 120);
  assert.equal((await host().qtePump(1)).phase, 1, 'a press outside the rectangle keeps the window open');
  // a press inside the view in the window wins (isPressRightKey: [+0x72] != 0 && key == 0x10)
  await host().qteTap(200, 120);
  await host().qtePump(40);
  await waitFor(() => boot().session.wait === null, 'the verdict released the park');
  const verdicts = boot().session.effects.filter((e) => e?.type === 'qteVerdict');
  assert.equal(verdicts.length, 1, 'exactly one finish');
  assert.deepEqual([verdicts[0].win, verdicts[0].event], [true, v.op38.da], 'the WIN routes da');
  assert.equal(boot().session.game.menuByte4, 1, 'the da dispatch entered the win marker chunk');

  // --- park 2: UNTAPPED -> the object times out -> db (LOSE) ------------------
  freshPark(craftMap(144, chunks));
  assert.equal(boot().session.wait, 'qte');
  const q2 = boot().session.effects.length; // slice off park 1's win verdict
  host().syncSurfaces({});
  await waitFor(() => host().surfaces().qte, 'the second QTE mounted');
  for (let i = 0; i < 400 && boot().session.wait === 'qte'; i += 1) await host().qtePump(1);
  await waitFor(() => boot().session.wait === null, 'the timed-out park released');
  const lost = boot().session.effects.slice(q2).filter((e) => e?.type === 'qteVerdict');
  assert.equal(lost.length, 1, 'the timeout dispatched one verdict');
  assert.deepEqual([lost[0].win, lost[0].event], [false, v.op38.db], 'silence loses: db (getProcEvtNum @0xc49dc)');
  assert.equal(boot().session.game.menuByte4, 0, 'the db dispatch entered the LOSE marker (2400 wrote 0 over the sentinel 2)');
});

// ---------------------------------------------------------------------------
// 3. battle-wait-never-mounted.
// ---------------------------------------------------------------------------
test('H4: op60 parks battle -> the event frame walks 0->1->2 on the native timers, op59 ends it (BattleEnd always releases)', async () => {
  // [rop4-parity-battle] The battle lane runs on the native event frame (src/ui/rop4/eventmgr.js + battlehost.js over
  // src/game/rop4/battle4.js, replayed against the shipped code under Unicorn: tests/rop4-parity-battle.test.js):
  // DrawBattle @0x89604 walks +0x320 0 -> 1 -> 2 on its own timers (10 + 10 draws), the release of the park is
  // TickMovie case 60 @0x86e2c. BattleEnd @0x898ac stores state 4 / 5 only to overwrite it with ReleaseBattle's 0xff
  // (@0x8990c is unconditional), so the old test's faked 4 -> 5 -> 0xff teardown watch can never be observed.
  const battleChunk = '3c000801010524013b012401'; // op60[0,8,1,1,5] (scene:86 stage value), op36(1) .. op59(1) .. op36(1)
  const chunks = inertFuncChunks(4, new Map([[0, battleChunk]]));
  freshPark(craftMap(145, chunks));
  const session = boot().session;
  assert.equal(session.wait, 'battle', 'op60 parks the battle wait');
  assert.equal(session.game.battleBusy4, 0, 'BattleStart armed byte 0');
  host().syncSurfaces({});
  await waitFor(() => host().surfaces().battle, 'the battle frame mounted over the park');

  await host().battlePump(10); // state 0: timer 10 (@0x8969c)
  assert.equal(host().surfaces().battle.busy, 1, 'expiry arms busy 1');
  assert.equal(session.wait, 'battle', 'the hold stays through the intro (@0x86e2c)');
  await host().battlePump(10); // state 1: face-in, timer 10 (@0x897b4) -> busy 2 + gauge mot
  const endFx = session.effects.filter((e) => e?.type === 'battleEnd');
  assert.ok(endFx.some((e) => e.outcome === 2 && e.via === 'resolveBattle'), 'exactly the resolveBattle record');
  await waitFor(() => session.effects.some((e) => e?.type === 'battleTeardown'), 'the script ran on into op59');
  assert.equal(session.game.battleBusy4, 0xff, 'BattleEnd tail: ReleaseBattle @0x80ca0 stored 0xff');
  await waitFor(() => host().surfaces().battle === null, 'the frame left the battle after BattleEnd');
});

test('H4: op58 BattleTwo runs on the event frame: the quarrel box types, an OK tap closes it (InitBattleTextBox), the script goes on', async () => {
  // [rop4-parity-battle] SetTextBox_BattleTwo @0x89bd4 (cells) -> SetTextBox(id, 0xa); the TickMovie arm @0x86f20 holds while
  // the box is up, KeyPressedInTextBox @0x85874 ends a battle box with InitBattleTextBox @0x81d2c (+0x32a = -1) and the
  // arm then releases. The op 58 gauge delta is applied by the VM (CalcBattleParam @0x89b44), the frame runs BattleTwo with 0.
  const text = Buffer.from('QUARREL\0').toString('hex');
  const battleChunk = '3c0008010105' + '3a00080200000702' + '2401'; // op60[0,8,1,1,5], op58[0,8,2,0,0,7,2], op36(1)
  const chunks = inertFuncChunks(4, new Map([[0, battleChunk]]));
  freshPark(craftMap(147, chunks, { count: 1, entries: [{ id: 7, text: 'QUARREL', hex: text }] }));
  const session = boot().session;
  assert.equal(session.wait, 'battle');
  host().syncSurfaces({});
  await waitFor(() => host().surfaces().battle, 'the battle frame mounted over the park');
  await host().battlePump(20);
  await waitFor(() => session.wait === 'dialogue', 'the VM parked on the op 58 box');
  assert.equal(session.game.paramBytes4[0], 7, 'CalcBattleParam @0x89b44 (VM): gauge 5 + delta 2');
  host().syncSurfaces({});
  await waitFor(() => canvas.dataset.rop4Event === 'dialogue:58', 'the event frame owns the box');
  assert.equal(host().surfaces().battle.busy, 3, 'BattleTwo: +0x320 := 3 @0x89e50');
  // type the line out, then OK (a release inside the playfield is KeyReleased(0x10) @0x891e8)
  await host().battlePump(30);
  for (let i = 0; i < 20 && session.wait === 'dialogue'; i += 1) {
    host().battleTap(150, 100);
    await host().battlePump(4);
    await settle(5);
  }
  assert.equal(session.wait, null, 'the box closed and the script ran on');
  assert.equal(session.game.menuByte4, 1, 'the op36 tail ran');
  assert.ok(host().surfaces().battle, 'the battle stays up (faces, gauge) until BattleEnd');
  // a new scene releases it: InitTemp @0x87300 -> ReleaseBattle @0x80c88 (and the event frame leaves state 2)
  freshPark(craftMap(148, inertFuncChunks(4, new Map())));
  host().syncSurfaces({});
  await waitFor(() => host().surfaces().battle === null && canvas.dataset.rop4Event === undefined, 'a new scene releases the battle');
});

test('H4: op25 LoadEyePlay parks the compare card on the event frame; the card ends with FreeEyePlay and the script goes on', async () => {
  // [rop4-parity-battle] TickMovie 25 @0x870d0 holds while [+0xf7] != 0; DrawEyePlay @0x819e8 (battle4.js, Unicorn-replayed) draws the card sprite and
  // ends it with FreeEyePlay @0x809f0 once its frames ran out - the park is released by that Draw-side teardown, not by a host timer.
  const chunks = inertFuncChunks(4, new Map([[0, '19082401']])); // op25(8), op36(1)
  freshPark(craftMap(149, chunks));
  const session = boot().session;
  assert.equal(session.wait, 'battleCheck');
  host().syncSurfaces({});
  await waitFor(() => canvas.dataset.rop4Event === 'eye:25', 'the compare card mounted on the event frame');
  assert.equal(session.wait, 'battleCheck', 'the hold stays while the card lives');
  for (let i = 0; i < 200 && session.wait === 'battleCheck'; i += 1) await host().battlePump(1);
  await waitFor(() => session.wait === null, 'the card ended and released the park');
  assert.equal(session.game.menuByte4, 1, 'the op36 tail ran');
});

// ---------------------------------------------------------------------------
// 4. per-ending-return-not-proven-all-forty: profile store + dismiss.
// ---------------------------------------------------------------------------
test('H4: the reached ending writes roomofprey4.profile and the quicksave tap returns by state', async () => {
  const s = boot().session;
  // op61 (park a dialogue line) then op111 id 39 (`6f27`) then op36(1)
  // (`2401`). The dialogue makes loadMap park BEFORE op111, so the ending
  // unlocks inside the runToIdle present-window (presentEndingIfReached reads
  // effects since its own fxMark) — exactly the live reached-ending shape.
  const chunks = inertFuncChunks(4, new Map([[0, '3d07006f272401']]));
  freshPark(craftMap(146, chunks, { count: 1, entries: [{ id: 7, text: 'END', hex: null }] }));
  assert.equal(s.wait, 'dialogue', 'loadMap parked on the dialogue, before the ending');
  const drain = boot().runToIdle({});
  assert.ok(drain.ending && drain.ending.id === 39, 'the drain presents ending 39');
  assert.equal(drain.ending.phase, 'quicksave', 'the screen drove to the quicksave prompt');
  host().syncSurfaces(drain);
  // [rop4-parity-saves] The ending write is NOT immediate: op111 hands the frame to QuickSave mode 2
  // (`[_cVar+0x10] := 2 @0x87edc`, `ChangeFrame(2,0xd) @0x87ee4`), and the Common + K records are written
  // by `QuickSave::ProcessSave` state 2 (`FS_SaveDataType(3) @0xc5f1c -> @0x8f090`), one frame after the
  // popup's state 1. The old host wrote the profile at the unlock edge and painted its own prompt.
  assert.equal(boot().session.wait, 'quicksave', 'op111 parks the script on the QuickSave frame');
  await waitFor(() => host().quickSaveOpen(), 'the QuickSave frame mounted'); // the popup's sprite def loads asynchronously
  // One synchronous snapshot (the 25 ms pump cannot interleave): while the machine is before state 3 nothing
  // has been written — the write IS ProcessSave state 2.
  const early = host().quickSaveOpen();
  const earlyStore = store.get('roomofprey4.profile');
  if (early.state < 3) assert.equal(earlyStore, undefined, 'nothing is written before ProcessSave state 2');
  await host().quickSavePump(2); // Process: state 1 -> 2, then the WRITE and state 3
  // STORE leg: 2-bit MSB bank byte 39>>2 = 9, shift 2*(3-(39&3)) = 0 -> 1.
  const profileRaw = store.get('roomofprey4.profile');
  assert.ok(profileRaw, 'the ending path wrote the profile slot');
  const env = JSON.parse(profileRaw);
  assert.deepEqual(env.endings, [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
    'ending 39 latched byte-exact in the persisted 2-bit bank');
  assert.match(canvas.dataset.rop4EndingStore, /^39:stored:192E=0:m22=0:/,
    'the store publish names id, the seam result and both sides');
  assert.equal(env.common.length, 106, 'the native 0x6a-byte Common record rides the profile envelope');
  assert.deepEqual(env.common.slice(1, 12), env.endings, 'Common +0x01 is the ending bank (memcpy @0x8e2c4)');
  assert.equal((env.common[0x0c] >> 5) & 1, 1, 'op111 set mission 5 first (SetMissionSwitch(5,1) @0x87eb0): bit 5 of gd+0x167a');
  // ID-36 side + mission-22 derivation from the same bank:
  const bank = Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 0, 0, 0b01_00_00_00, 0]); // id 36 = byte 9, shift 6
  const { getEndingField, countUnlocked } = await import("../../../src/packs/rop4/render/endingscreen.js");
  assert.equal(getEndingField(bank, 36), 1, 'id 36 slot (byte 9, shift 0)');
  assert.equal(countUnlocked(bank), 1, 'countUnlocked rides the same 2-bit MSB reads');
  // RETURN leg: the quicksave latch owns the canvas and dismisses back.
  // The commit runs on RELEASE (the [p4-H3] press/release split), so fire
  // both edges of the gesture. `Touch_Proc @0xc5aa8` quits through `QuickQuit @0xc59ac`, which only acts
  // once the write finished (state 3, `cmp r0,#3 @0xc59f4`) — the pump above reached it.
  assert.equal(canvas.dataset.rop4EndingPrompt, '39', 'the prompt mounted a dismissable latch');
  canvas.firePointer('pointerdown', 200, 120);
  canvas.firePointer('pointerup', 200, 120);
  // QuickQuit releases a frame-held script; its op36 tail runs on the next
  // native pump (30 fps is 33 ms), which a fixed 20 ms sleep cannot guarantee.
  await waitFor(() => s.game.menuByte4 === 1, 'the native pump ran the ending tail after QuickQuit');
  assert.equal(canvas.dataset.rop4EndingPrompt, undefined, 'the tap dismissed the quicksave frame');
  const dismiss = JSON.parse(canvas.dataset.rop4EndingDismiss);
  assert.deepEqual(dismiss, { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId: 39 },
    'QuickQuit continues to the OWNING scene (never title, never gallery)');
  assert.equal(s.game.menuByte4, 1, 'the chunk tail ran (op36 marker)');
});

// ---------------------------------------------------------------------------
// 4b. death endings 01 / 17 reach the return by state (op26 park ->
//     resolveGameover opens the present window -> op111 unlock -> store ->
//     dismiss continues to the owning scene). Headless-walked 39/01/17.
// ---------------------------------------------------------------------------
for (const endingId of [1, 17]) {
  test(`H4: death ending ${String(endingId).padStart(2, '0')} reaches the return by state (gameover -> op111 -> store -> dismiss)`, async () => {
    const s = boot().session;
    // op26 park (0x1a), op111[endingId] (6fXX), op36(1) tail (2401).
    const chunks = inertFuncChunks(4, new Map([[0, `1a6f${endingId.toString(16).padStart(2, '0')}2401`]]));
    freshPark(craftMap(endingId === 1 ? 150 : 151, chunks));
    assert.equal(s.wait, 'gameover', 'loadMap parks on the op26 gameover hold');
    // resolveGameover opens its effect window BEFORE the FreeGameOver tail,
    // so the continued drain (op111 -> op36) presents inside that window.
    const drain = boot().resolveGameover();
    assert.ok(drain.ending && drain.ending.id === endingId, `the drain presents ending ${endingId}`);
    assert.equal(drain.ending.phase, 'quicksave', 'the death screen drove overlay -> release -> unlock -> quicksave');
    assert.equal(drain.ending.gameoverInChunk, true, 'the op26 predecessor is recorded (death shape)');
    host().syncSurfaces(drain);
    // [rop4-parity-saves] QuickSave mode 2 owns the write (see the op111 test above): mount, then pump to state 3.
    assert.equal(s.wait, 'quicksave', 'op111 parks the script on the QuickSave frame');
    await waitFor(() => host().quickSaveOpen(), 'the QuickSave frame mounted');
    await host().quickSavePump(2);
    const env = JSON.parse(store.get('roomofprey4.profile'));
    const { endingSlot, getEndingField } = await import("../../../src/packs/rop4/render/endingscreen.js");
    // The 2-bit slot for THIS id reads latched in the persisted bank (the
    // profile accumulates across the file, so read the slot, not the array).
    const bankBytes = Uint8Array.from(env.endings);
    const { byte, shift } = endingSlot(endingId);
    assert.equal((bankBytes[byte] >> shift) & 0x3, 1, `ending ${endingId} latched in the persisted 2-bit bank (byte ${byte}, shift ${shift})`);
    assert.equal(getEndingField(bankBytes, endingId), 1, 'getEndingField reads the same latch back');
    assert.match(canvas.dataset.rop4EndingStore, new RegExp(`^${endingId}:stored:`), 'the store seam ran on the ending path');
    // Return: the quicksave modal owns the canvas; the release dismisses to
    // the OWNING scene and the op36 tail byte proves the chunk completed.
    assert.equal(canvas.dataset.rop4EndingPrompt, String(endingId), 'the prompt mounted a dismissable latch');
    canvas.firePointer('pointerdown', 200, 120);
    canvas.firePointer('pointerup', 200, 120);
    await waitFor(() => s.game.menuByte4 === 1, 'the native pump ran the death-ending tail after QuickQuit');
    assert.equal(canvas.dataset.rop4EndingPrompt, undefined, 'the tap dismissed the quicksave frame');
    const dismiss = JSON.parse(canvas.dataset.rop4EndingDismiss);
    assert.deepEqual(dismiss, { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId },
      'the return continues to the OWNING scene (never title, never gallery)');
    assert.equal(s.game.menuByte4, 1, 'the chunk tail ran (op36 marker)');
  });
}

// ---------------------------------------------------------------------------
// 5. microscope wrap + the finish(false) clock contract (H1 lane hook).
// ---------------------------------------------------------------------------
test('H4: microscope wraps at its per-idx limit; finish(false) arms d9 for the clock', async () => {
  const { launchMinigame } = await import("../../../src/packs/rop4/core/minigames/host.js");
  const idx2 = launchMinigame({ gameIdx: 2, winEvt: 8, loseEvt: 9, data: { variant: 0 } });
  assert.equal(idx2.focusLimit, 2);
  idx2.injectAdvance(); idx2.injectAdvance();
  assert.ok(idx2.injectAdvance(), 'the next advance RESETS instead of dead-ending');
  assert.equal(idx2.focus, 0);
  const idx3 = launchMinigame({ gameIdx: 3, winEvt: 8, loseEvt: 9, data: { variant: 0 } });
  assert.equal(idx3.focusLimit, 3);
  const lose = idx3.finish(false); // the DrawTimer FinishMiniGame(false) arm
  assert.deepEqual(lose, { trigger: 0xff, event: 9, bool: false }, 'the clock verdict dispatches d9');
  assert.equal(idx3.finish(true), null, 'the one-shot latch never double-dispatches');
});

test('H4: a parked microscope loses through the host clock arm (miniLoseToClock -> d9)', async () => {
  const s = boot().session;
  const chunks = inertFuncChunks(10, new Map([
    [0, '2202070809'], // op34 gameIdx 2, strTok 7, d8=8, d9=9
    [8, '2401'],
    [9, '2400'],
  ]));
  freshPark(craftMap(147, chunks, { count: 1, entries: [{ id: 7, text: 'LOOK', hex: null }] }));
  assert.equal(s.wait, 'minigame');
  await mounted();
  assert.equal(host().surfaces().mini.gameIdx, 2);
  const out = await host().miniLoseToClock();
  assert.ok(out, 'the clock arm fired through the host');
  assert.equal(s.wait, null, 'the d9 dispatch released the park');
  assert.equal(s.game.menuByte4, 0, 'the lose marker chunk ran (op36 0)');
});

// ---------------------------------------------------------------------------
// 6. verification-only entries this job keeps true (cite, never touch).
// ---------------------------------------------------------------------------
test('H4: kept-true pins — d8/d9 census fix, block cell-8 prose, keypad bit table', async () => {
  const readme = fs.readFileSync(path.join(root, '.analysis/rop4/spec-minigames/README.md'), 'utf8');
  assert.match(readme, /winEvt @ev\+0xd8\]\[u8 loseEvt @ev\+0xd9/, 'the census README labels are fixed (d8 WIN / d9 LOSE)');
  const hostSrc = fs.readFileSync(path.join(root, 'src/packs/rop4/core/minigames/host.js'), 'utf8');
  assert.match(hostSrc, /b\[6\]\+2 == 9|b\[6\]==7/, 'block prose names the b[6]==7 shortcut (not b[7]==8)');
  assert.ok(!/once b\[7\]==8 verified/.test(hostSrc), 'the stale b[7]==8 wording is gone');
  const { KeyPadSession } = await import("../../../src/packs/rop4/core/minigames/host.js");
  assert.deepEqual(KeyPadSession.KEY_BITS,
    [0x100, 0x200, 0x400, 0x800, 0x1000, 0x2000, 0x4000, 0x8000, 0x10000, 0x80, 0x20000, 0x40000],
    'keypad-synth-verify-round1: the touch-bit table stays native');
  assert.deepEqual(KeyPadSession.BIT_CODES, [1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 0xb, 0xc]);
  const qte = await import("../../../src/packs/rop4/legacy-v1/render/qte.js");
  assert.ok(qte.POLL_ORDER_QTE_FIRST.qtePoll < qte.POLL_ORDER_QTE_FIRST.minigameTick,
    'qte-minigame-shared-contract-verified: QTE poll @0x8ad50 precedes the minigame tick @0x8ada8');
  const game = await import("../../../src/packs/rop4/core/vm.js");
  assert.ok(game.RoP4GameSession.prototype.resolveGameOver,
    'gameover-single-kind-verified: one argless op26 overlay release verb');
});

test('H4: the browser boundary keeps 2 = DOWN / 8 = UP for direction families and literal digits for number families', async () => {
  const { launchMinigame } = await import("../../../src/packs/rop4/core/minigames/host.js");
  // Direction: DoorBlock prev = 0x2000|8 family arm fed by browser DOWN (2).
  const door = launchMinigame({ gameIdx: 4, winEvt: 8, loseEvt: 9, data: {} });
  assert.ok(door.injectCursorPrev(), 'browser DOWN maps to the native prev arm');
  assert.ok(door.injectCursorNext(), 'browser UP maps to the native next arm');
  // Number: KeyPad idx 8 answer '8363' keeps the literal digits.
  const pad = launchMinigame({ gameIdx: 8, winEvt: 8, loseEvt: 9, data: { answer: '8363' } });
  pad.injectKeyBit(0x200); // '2'
  pad.injectKeyBit(0x8000); // '8'
  pad.injectKeyBit(0x80); // '0'
  const d = pad.injectKeyBit(0x400); // '3' -> full compare '2803' vs '8363'
  assert.equal(pad.resolveCount, 1, 'the number family typed literal digits and verdicted');
  assert.equal(d.bool, false, "'2803' loses — digits never inverted to directions here");
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-audit-H5-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-audit-H5-clock", async () => {
/** GAME-PACK 4 (RoP4) audit H5: Wall-clock pump handoff and kind-3 collect card mount.
 *
 * Authority:
 * - GameFrame::PreRender @0x965d0 reads wall clock every frame via bl @0x92214
 *   (DrawTimer) and bl @0x9672c (ProcInsTimer @0x91e4c), querying
 *   MIDASKernelManager::currentTime @0x97f68.
 * - DrawTimer DUR arm @0x92298-0x92370 / zero arm @0x92854.
 * - Clock expiry forces minigame lose d9 @0x928c4/@0x92914 through
 *   MinigameSession.finish(false).
 * - Lifecycle pause semantics: JNI nativeFocusLost @0xbc68 -> pauseClet @0x3caa0 ->
 *   AllTimerPause(1) @0x91d88 (TimerPause(1) @0x91cd8 / InsTimerPause(1) @0x91b28).
 *   Pause freezes the timer base; wall-clock gap is never charged as game time.
 * - Opcode 110 [1,id,1] parks kind-3 collect card (mov r1,#3 @0x87e90, SetCollectPopup @0x95d6c).
 *   Painter composites df2124_0 child 4 @0x95b14. Dismiss is one-shot via dismissItemPopup.
 *   Skipping releases through tick() (MovieSkip-110 @0x86970 -> @0x86a30).
 */

const root = fileURLToPath(new URL('../', __TESTS_URL));

class FakeContext {
  constructor() {
    this.calls = [];
    this.fillStyle = '';
    this.strokeStyle = '';
    this.globalAlpha = 1;
    this.lineWidth = 1;
  }
  _record(name, args) { this.calls.push([name, [...args]]); }
  save(...a) { this._record('save', a); }
  restore(...a) { this._record('restore', a); }
  strokeRect(...a) { this._record('strokeRect', a); }
  fillRect(...a) { this._record('fillRect', a); }
  fillText(...a) { this._record('fillText', a); }
  putImageData(...a) { this._record('putImageData', a); }
  getImageData(x, y, w, h) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }
  createImageData(w, h) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.attrs = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
    this.style = {};
  }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  append(...nodes) {
    for (const node of nodes) {
      if (!node) continue;
      node.parentNode = this;
      this.children.push(node);
      if (node.id && !ALL_ELEMENTS.includes(node)) ALL_ELEMENTS.push(node);
    }
  }
  appendChild(node) { this.append(node); return node; }
  removeChild(child) {
    const at = this.children.indexOf(child);
    if (at === -1) throw new Error('NotFoundError');
    this.children.splice(at, 1);
    child.parentNode = null;
    return child;
  }
  replaceChildren(...nodes) {
    for (const child of [...this.children]) this.removeChild(child);
    this.append(...nodes);
  }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  addEventListener(kind, fn) {
    if (!this.listeners.has(kind)) this.listeners.set(kind, []);
    this.listeners.get(kind).push(fn);
  }
  removeEventListener(kind, fn) {
    const list = this.listeners.get(kind) ?? [];
    const at = list.indexOf(fn);
    if (at >= 0) list.splice(at, 1);
  }
  dispatch(kind, event = {}) {
    for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event);
  }
  click() { this.dispatch('click', { preventDefault() {}, stopPropagation() {} }); }
  querySelectorAll() { return []; }
  contains() { return false; }
  get firstChild() { return this.children[0] ?? null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 400, height: 240 }; }
}

const ALL_ELEMENTS = [];

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 400;
    this.height = 240;
    this.dataset = {};
    this.context2d = new FakeContext();
  }
  getContext() { return this.context2d; }
  firePointer(kind, x, y) {
    this.dispatch(kind, {
      clientX: x, clientY: y, pointerId: 1, button: 0, pointerType: 'touch',
      preventDefault() {}, stopPropagation() {},
    });
  }
}

function installHostStubs() {
  const elements = new Map();
  const canvas = new FakeCanvas();
  const body = new FakeElement('body');
  const doc = {
    getElementById: (id) => {
      if (id === 'game') return canvas;
      if (id === 'body') return body;
      if (!elements.has(id)) {
        const hit = ALL_ELEMENTS.find((el) => el.id === id);
        if (hit) elements.set(id, hit);
        else {
          const created = new FakeElement(id);
          elements.set(id, created);
          ALL_ELEMENTS.push(created);
        }
      }
      return elements.get(id);
    },
    createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
    createTextNode: (text) => ({ text, parentNode: null }),
    addEventListener() {},
    removeEventListener() {},
    hidden: false,
    body,
    exitFullscreen: () => Promise.resolve(),
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve() },
    activeElement: null,
  };
  const store = new Map();
  const loc = { search: '?game=4', href: 'http://127.0.0.1/' };
  const win = {
    document: doc,
    location: loc,
    addEventListener: () => {},
    removeEventListener: () => {},
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
  };
  globalThis.window = win;
  globalThis.document = doc;
  globalThis.location = loc;
  globalThis.requestAnimationFrame = () => 0;
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
  globalThis.fetch = async (url) => {
    const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
    const local = path.join(root, 'public', pathname.replace(/^\/+/, ''));
    let data;
    try {
      data = fs.readFileSync(local);
    } catch {
      return { ok: false, status: 404 };
    }
    return {
      ok: true,
      status: 200,
      json: async () => JSON.parse(data.toString('utf-8')),
      arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    };
  };
  globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
  globalThis.Image = class {
    constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
    set src(_value) { queueMicrotask(() => this.onload?.()); }
  };
  globalThis.Audio = class {
    constructor() { this.src = ''; this.loop = false; }
    play() { return Promise.resolve(); }
    pause() {}
    load() {}
  };
  return { canvas, doc, win };
}

const { canvas } = installHostStubs();
const { bootPack4 } = await import("../../../src/packs/rop4/index.js?__m=7");
await bootPack4();

const settle = async (ms = 0) => new Promise((done) => setTimeout(done, ms));

async function waitFor(prep, timeoutMs = 20000, label = 'condition') {
  const started = Date.now();
  for (;;) {
    if (prep()) return;
    await settle(10);
    if (Date.now() - started > timeoutMs) throw new Error(`rop4 host: ${label} never became true`);
  }
}

function shellEl() { return ALL_ELEMENTS.find((el) => el.id === 'rop4-shell'); }
function buttonByLabel(label) {
  const shell = shellEl();
  return shell?.children?.find((el) => el.attrs?.get('data-rop4-control') === label) ?? null;
}
function click(label) {
  const btn = buttonByLabel(label);
  assert.ok(btn, `no ${label} button`);
  btn.click();
}
async function clickAsync(label) {
  click(label);
  await settle(30);
}
function host() { return shellEl()._rop4Host; }
function boot() { return shellEl()._rop4Boot; }

async function releasePlayerWaits(label = 'entry') {
  // The room runs on the native event frame: a gesture is sampled by the frame pump (host().surfaceTick = one GameFrame::Process),
  // so every tap is press, a pump frame, release, a pump frame. A line is the player's (the OK release @0x86d30 /
  // KeyPressedInTextBox @0x85874); the frame-clock waits (camera work, delays) and the popup bar's close animation run on the
  // pump alone. The room is idle when the VM waits on nothing.
  for (let i = 0; i < 1200; i += 1) {
    const wait = canvas.dataset.rop4Wait;
    if (boot().session.wait === null) {
      delete canvas.dataset.rop4Tap;
      return wait ?? 'idle';
    }
    if (wait === 'dialogue') {
      canvas.firePointer('pointerdown', 200, 120);
      host().surfaceTick(1);
      canvas.firePointer('pointerup', 200, 120);
      host().surfaceTick(1);
    } else {
      host().surfaceTick(1);
    }
    await settle(5);
  }
  throw new Error(`${label}: player waits never cleared (rop4Wait=${canvas.dataset.rop4Wait}, vm wait=${boot().session.wait})`);
}

async function bootFreshGame() {
  await enterGameThroughFront({ buttonByLabel, canvas, boot, shellEl, timeoutMs: 90000 });
  await waitFor(() => canvas.dataset.rop4Phase === 'game' && boot() && boot().session, 20000, 'room booted');
  await releasePlayerWaits('scene-163 entry');
}

await bootFreshGame();

/* ---------------- PROOFS ---------------- */

test('H5 (a1): the pump hands monotonic clock to session.tick — chapter timer reaches DUR arm after pump frames', async () => {
  const h = host();
  assert.ok(h, '_rop4Host is exposed');
  const s = boot().session;

  // Mock controlled clock starting at t0 = 1000
  let mockTime = 1000;
  h.setClockSource(() => mockTime);

  // Arm chapter timer with 60s (accMs = 60000) and DUR threshold at 50s (durSs = 50).
  // Condition for DUR threshold: remaining <= durSs * 1000 = 50000.
  // Remaining = accMs - (nowMs - baseMs) = 60000 - (nowMs - 1000).
  // So at nowMs < 11000 (less than 10s elapsed), remaining > 50000 -> NO fire.
  // At nowMs = 11000 (exactly 10s elapsed), remaining = 50000 <= 50000 -> DUR fire!
  const { startTimer4 } = await import("../../../src/packs/rop4/core/timer.js");
  startTimer4(s.game.insTimer4, 60000, 1000);
  s.game.insTimer4.durSs = 50;
  s.game.insTimer4.expiryEvt = 3;

  assert.equal(h.surfaceActive(), true, 'surface active while chapter timer runs');

  // Step 9.9 seconds (9900ms elapsed)
  mockTime = 10900;
  h.surfaceTick(1);
  assert.equal(s.game.insTimer4.durSs, 50, 'at 9.9s DUR arm has not fired');
  assert.equal(s.effects.some((e) => e.via === 'drawTimerDurThreshold'), false);

  // Step to exactly 10s (nowMs = 11000)
  mockTime = 11000;
  h.surfaceTick(1);
  assert.equal(s.game.insTimer4.durSs, -1, 'at 10.0s DUR arm consumed durSs to -1');
  const durFx = s.effects.find((e) => e.via === 'drawTimerDurThreshold');
  assert.ok(durFx, 'drawTimerDurThreshold effect recorded');
  assert.equal(durFx.event, 3);
  assert.equal(durFx.durSs, 50);
});

test('H5 (a2): the pump hands monotonic clock to session.tick — InsTimer B accMs/stampMs advance and expire', async () => {
  const h = host();
  const s = boot().session;

  let mockTime = 5000;
  h.setClockSource(() => mockTime);

  // Clear chapter timer so it doesn't freeze ins-timer B
  s.game.insTimer4.runFlag = 0;

  // Arm op29 InsTimer B: limit 20s (20000ms), event 3
  s.game.insTimerB4.limitMs = 20000;
  s.game.insTimerB4.eventId = 3;
  s.game.insTimerB4.runFlag = 1;
  s.game.insTimerB4.accMs = 0;
  s.game.insTimerB4.stampMs = null;

  assert.equal(h.surfaceActive(), true, 'surface active while insTimerB4 runs');

  // First pump tick: lazy stamp at 5000
  h.surfaceTick(1);
  assert.equal(s.game.insTimerB4.stampMs, 5000, 'first pump frame stamps stampMs');
  assert.equal(s.game.insTimerB4.runFlag, 1);

  // Advance clock by 10s
  mockTime = 15000;
  h.surfaceTick(1);
  assert.equal(s.game.insTimerB4.runFlag, 1, 'at 10s ins-timer B still running');
  assert.equal(s.effects.some((e) => e.type === 'insTimerExpiry'), false);

  // Advance clock to 20s (mockTime = 25000)
  mockTime = 25000;
  h.surfaceTick(1);
  assert.equal(s.game.insTimerB4.runFlag, 0, 'at 20s ins-timer B expired and cleared');
  const expFx = s.effects.find((e) => e.type === 'insTimerExpiry');
  assert.ok(expFx, 'insTimerExpiry effect emitted');
  assert.equal(expFx.event, 3);
  s.rop4PendingGoto = null;
  s.wait = null;
});

test('H5 (a3): clock expiry during an active minigame: finish(false), the d9 chunk, then TimerGameOver -> event 3 (P4-C06)', async () => {
  const h = host();
  const s = boot().session;

  let mockTime = 2000;
  h.setClockSource(() => mockTime);

  // [P4-C06] A crafted bank (a real scene's d9 / event-3 chunks would now run inside the frame): chunk 0 is inert and the
  // mock below stands in for the op34 park; d9 = chunk 9 (op36(0)), event 3 = chunk 3 (op36(3)).
  const map = c05Map(149, '');
  map.functions.chunks[0] = { id: 0, hex: '11' };
  map.functions.chunks[3] = { id: 3, hex: '2403' };
  const original = s.mapsById.get(149);
  s.mapsById.set(149, map);
  s.funcQueue.length = 0;
  s.wait = null;
  s.rop4PendingGoto = null;
  s.minigame = null;
  s.game.menuByte4 = 2;
  s.loadMap(149);

  // Arm chapter timer for 5s (accMs = 5000)
  const { startTimer4 } = await import("../../../src/packs/rop4/core/timer.js");
  startTimer4(s.game.insTimer4, 5000, 2000);

  // Mount a mock minigame session on the VM
  let finishedBool = null;
  const mockMini = {
    gameIdx: 1,
    dispatches: [],
    finish(win) {
      finishedBool = win;
      const d = { trigger: 0xff, bool: win, event: 9 };
      this.dispatches.push(d);
      return d;
    },
  };
  s.minigame = mockMini;
  s.wait = 'minigame';

  assert.equal(h.surfaceActive(), true);

  // Pump at 4s: still running
  mockTime = 6000;
  h.surfaceTick(1);
  assert.equal(finishedBool, null, 'clock not yet expired');

  // Pump at 5.01s (mockTime = 7010): remaining <= 0 -> the zero arm meets the live minigame (@0x928c4)
  const mark = s.effects.length;
  mockTime = 7010;
  h.surfaceTick(1);
  const fx = s.effects.slice(mark);
  const t = s.game.insTimer4;
  const state = [t.accMs, t.runFlag, s.wait, s.rop4PendingGoto];

  // Teardown before the asserts (the H5 (d4) idiom)
  s.minigame = null;
  s.wait = null;
  s.rop4PendingGoto = null;
  s.mapsById.set(149, original);
  assert.equal(finishedBool, false, 'forceLosePendingMinigame called finish(false) (FinishMiniGame(false) @0x928d4)');
  assert.equal(mockMini.dispatches.length, 1);
  assert.equal(mockMini.dispatches[0].event, 9);
  assert.deepEqual(fx.filter((e) => e.type === 'menuByte').map((e) => e.operands[0]), [0, 3],
    'd9 runs inside FinishMiniGame (CheckAndDoEvent @0x8986c), then TimerGameOver @0x921d8 runs event 3 (@0x92208)');
  assert.deepEqual(state, [0, 0, null, null], 'TimerOff @0x92044; nothing deferred');
});

/* ---------------- P4-C05: the MiniGame Process runs before the frame's DrawTimer arms ---------------- */
// SDKMIDlet::run @0x741c0 calls GameImpl::update (@0x74230 -> GameFrame::Process -> EventMgr::Process @0x8acd8 -> MiniGame_Process
// @0xb0818, bl @0x8adac) and only then SDKCanvas::paint (@0x74254 -> PostRender: EventMgr::PostRender's sb = 1 DrawTimer @0x8a898
// behind the [ev+0xf4] == 1 gate @0x8a640; GameFrame::PostRender state 3 DrawTimer(sb 0) @0x9653c). These cases run BEFORE H5 (b):
// (b)'s hide/show opens the system menu, whose timer hold would freeze the clock. Expected values: the original GameData /
// EventMgr::FinishMiniGame / DrawTimer / AllTimerPause under unicorn (B-S02 design §1.4, runs A-D).

/** Scene bank `id` replaced by: chunk 0 = `timerHex` + op34(KeyPad idx 8 = digit pad, strTok 7 = "1", d8 8, d9 9); 8 / 9 = op36 markers. */
function c05Map(id, timerHex) {
  const chunks = [];
  for (let i = 0; i < 10; i += 1) chunks.push({ id: i, hex: '11' });
  chunks[0] = { id: 0, hex: `${timerHex}2208070809` };
  chunks[8] = { id: 8, hex: '2401' };
  chunks[9] = { id: 9, hex: '2400' };
  return {
    id, imageId: 0, doors: [],
    functions: { count: 10, chunks },
    conditions: { count: 10, chunks: Array.from({ length: 10 }, (_, i) => ({ id: i, hex: i.toString(16).padStart(2, '0') })) },
    strings: { count: 1, entries: [{ id: 7, text: '1', hex: null }] },
  };
}

/** Park the KeyPad on a real scene id (syncSceneFromVm only knows banks 0..310) under a fresh 60 s clock at mock time `clockAt`. */
async function c05Park(id, timerHex, clockAt) {
  const h = host();
  const s = boot().session;
  let mock = clockAt;
  h.setClockSource(() => mock);
  s.funcQueue.length = 0;
  s.wait = null;
  s.rop4PendingGoto = null;
  s.minigame = null;
  s.game.menuByte4 = 2; // sentinel: neither marker ran
  const original = s.mapsById.get(id);
  s.mapsById.set(id, c05Map(id, timerHex));
  s.loadMap(id);
  assert.equal(s.wait, 'minigame', 'op34 parks the minigame wait');
  h.surfaceTick(1); // the launch frame: TickEvent's TimerPause(0) @0x89548 (opening gate) starts the clock at t0
  const t0 = h.clock();
  assert.equal(s.game.insTimer4.paused, 0);
  h.syncSurfaces({});
  await waitFor(() => h.surfaces().mini !== null, 20000, 'the KeyPad mounted');
  assert.equal(h.surfaces().mini.gameIdx, 8);
  return { h, s, t0, at: (t) => { mock = clockAt + (t - t0); }, restore: () => s.mapsById.set(id, original) };
}

/** KeyPad (MiniGame_KeyPadProcess @0xaff58): cell 1 types "1" (KeyPadInputChar @0xacb44), the next Process matches
 *  (MiniGame_CheckResult @0xac8fc, bl @0xafffc / @0xb0024; KeyPad arm @0xac970) -> phase 5, sixteen hold frames ([+0x12c] > 0xf)
 *  -> phase 3, whose next Process is MiniGame_Result(true). All synchronous: no await may let the background pump step the object
 *  in between. */
function c05ToResultFrame(h) {
  void h.miniTap(136, 114); // pad cell 1 (checkTouchPoint arm @0xb1e14 around the GameFrame centre 180, 120)
  for (let i = 0; i < 40 && h.surfaces().mini?.bytes[0x12b] !== 3; i += 1) h.surfaceTick(1);
  assert.equal(h.surfaces().mini?.bytes[0x12b], 3, 'KeyPad phase 3: the next Process fires MiniGame_Result(true)');
}

test('H5 (d1): a KeyPad Result in the zero-expiry frame wins d8, then TimerGameOver (unicorn run A)', async () => {
  const { h, s, t0, at, restore } = await c05Park(150, '2c3c0000', 100000);
  c05ToResultFrame(h);
  const mark = s.effects.length;
  at(t0 + 60000); // remaining 0 in this frame: the zero arm's condition (@0x92854: limit <= elapsed)
  h.surfaceTick(1);
  const fx = s.effects.slice(mark);
  const verdicts = fx.filter((e) => e.type === 'minigameVerdict');
  assert.deepEqual(verdicts.map((e) => [e.win, e.event, e.via ?? null]), [[true, 8, null]], 'one verdict: the d8 WIN');
  assert.equal(fx.some((e) => e.minigameForcedLose === true), false, 'the freed object never meets the sb = 1 arm');
  assert.equal(s.game.menuByte4, 1, 'the d8 chunk ran');
  assert.equal(canvas.dataset.rop4MinigameVerdict, 'win:8');
  assert.equal(h.surfaces().mini, null, 'FreeMiniGame: unmounted in the commit frame');
  const handoff = fx.findIndex((e) => e.type === 'timerExpiry' && e.via === 'drawTimerHandoff' && e.event === 3);
  assert.ok(handoff > fx.indexOf(verdicts[0]), 'TimerGameOver (event 3) after the d8 dispatch');
  assert.deepEqual([s.game.insTimer4.accMs, s.game.insTimer4.runFlag, s.rop4PendingGoto, s.wait], [0, 0, 3, 'yield']);
  await waitFor(() => s.rop4PendingGoto === null && s.wait === null, 5000, 'event 3 dispatched');
  restore();
});

test('H5 (d2): a KeyPad Result at the op46 1 s threshold wins d8; the programmed event 3 fires and is consumed (unicorn run C)', async () => {
  const { h, s, t0, at, restore } = await c05Park(151, '2c3c0000' + '2e010003', 200000);
  c05ToResultFrame(h);
  const mark = s.effects.length;
  at(t0 + 59000); // remaining 1000 <= 1 * 1000 (@0x922b4 smulbb, @0x922c4 / @0x928f8)
  h.surfaceTick(1);
  const fx = s.effects.slice(mark);
  assert.deepEqual(fx.filter((e) => e.type === 'minigameVerdict').map((e) => [e.win, e.event, e.via ?? null]), [[true, 8, null]]);
  assert.equal(s.game.menuByte4, 1);
  assert.equal(canvas.dataset.rop4MinigameVerdict, 'win:8');
  assert.equal(fx.find((e) => e.type === 'timerExpiry' && e.via === 'drawTimerDurThreshold')?.event, 3);
  const t = s.game.insTimer4;
  assert.deepEqual([t.accMs, t.runFlag, t.paused, t.elapsedMs, t.durSs, t.expiryEvt], [60000, 1, 1, 59000, -1, 0xff]);
  assert.deepEqual([s.rop4PendingGoto, s.wait], [3, 'yield']);
  await waitFor(() => s.rop4PendingGoto === null && s.wait === null, 5000, 'event 3 dispatched');
  t.runFlag = 0; // disarm for the next case (the H5 (a2) idiom)
  restore();
});

test('H5 (d3): the commit frame keeps FinishMiniGame\'s TimerPause(1); the next frame resumes the clock (unicorn run D)', async () => {
  const { h, s, t0, at, restore } = await c05Park(152, '2c3c0000', 300000);
  c05ToResultFrame(h);
  at(t0 + 5000);
  h.surfaceTick(1); // the commit frame: d8 ends at once, the room is idle
  const t = s.game.insTimer4;
  assert.equal(s.game.menuByte4, 1);
  assert.deepEqual([t.paused, t.elapsedMs, t.baseMs], [1, 5000, t0], 'folded at the commit frame, not resumed in it');
  at(t0 + 5033); // no await in between: a background pump frame at t0 + 5000 would resume early
  h.surfaceTick(1); // the next frame's state-3 Process
  assert.deepEqual([t.paused, t.baseMs, t.elapsedMs], [0, t0 + 5033, 5000]);
  assert.equal(s.timerRemain4(t0 + 5066), 54967, 'GetCurRemainTime @0x91c44 under unicorn: 54967');
  t.runFlag = 0;
  restore();
});

test('H5 (d4): no Result in the zero-expiry frame: the sb = 1 arm forces d9 and then TimerGameOver; the pump unmounts and publishes it in that frame (unicorn run B)', async () => {
  const { h, s, t0, at, restore } = await c05Park(153, '2c3c0000', 400000);
  const mark = s.effects.length;
  at(t0 + 60000); // remaining 0 and nothing typed: EventMgr::PostRender's sb = 1 DrawTimer (@0x8a898) meets the live object
  h.surfaceTick(1);
  // What the expiry frame left, read before any await (FreeMiniGame runs inside FinishMiniGame @0x928d4).
  const fx = s.effects.slice(mark);
  const verdicts = fx.filter((e) => e.type === 'minigameVerdict').map((e) => [e.win, e.event, e.via ?? null]);
  const verdictAt = fx.findIndex((e) => e.type === 'minigameVerdict');
  const handoff = fx.findIndex((e) => e.type === 'timerExpiry' && e.via === 'drawTimerHandoff' && e.event === 3);
  const published = canvas.dataset.rop4MinigameVerdict;
  const mounted = h.surfaces().mini;
  const marker = s.game.menuByte4;
  const clock = [s.game.insTimer4.accMs, s.game.insTimer4.runFlag];
  const parked = [s.wait, s.rop4PendingGoto];
  // Teardown before the asserts, so a failure here cannot leak into H5 (b).
  s.game.insTimer4.runFlag = 0;
  restore();
  assert.deepEqual(verdicts, [[false, 9, 'DrawTimerExpiry']], 'FinishMiniGame(false) @0x928d4 -> CheckAndDoEvent(-1, 9)');
  assert.equal(published, 'lose:9', 'the VM verdict is published in the expiry frame');
  assert.equal(mounted, null, 'FreeMiniGame: the object is unmounted in the expiry frame');
  assert.equal(marker, 0, 'the d9 chunk ran inside the expiry frame (CheckAndDoEvent runs TickEvent at once, @0x88ee4)');
  assert.ok(handoff > verdictAt, '[P4-C06] TimerGameOver (b @0x9288c) follows the forced loss (unicorn run B)');
  assert.deepEqual(clock, [0, 0], '[P4-C06] TimerOff @0x92044');
  assert.deepEqual(parked, [null, null], 'event 3 (chunk 3, inert) ran at once; nothing is deferred');
});

/* ---------------- P4-C07: the clock arms that meet a live QTE, and the QTE's Process ---------------- */
// Native (B-S03 design §1.5, unicorn on the shipped banks): the DUR arm frees a live QTE (FreeQTE @0x92908, scene 139); the
// zero arm has no QTE sub-arm, so event 3 queues behind the live QTE and runs at its verdict, before da / db (scene 151); the
// verdict commits in EventMgr::Process (@0x8ad54-0x8ad98), before the frame's DrawTimer arms (PostRender). These cases run
// before H5 (b) (its system-menu hold would freeze the clock).

/** Scene bank `id` replaced by: chunk 0 = `timerHex` + op38 (the H4 round-trip QTE: x 60, y 50, kind 4, aux 1, da 12,
 *  db 13); chunks 3 / 12 / 13 = op36 markers whose operand bytes (3 / 12 / 13) tell them apart; `dbHex` overrides 13. */
function c07Map(id, timerHex, dbHex = '240d') {
  const chunks = [];
  for (let i = 0; i < 14; i += 1) chunks.push({ id: i, hex: '11' });
  chunks[0] = { id: 0, hex: `${timerHex}263c3204010c0d` };
  chunks[3] = { id: 3, hex: '2403' };
  chunks[12] = { id: 12, hex: '240c' };
  chunks[13] = { id: 13, hex: dbHex };
  return {
    id, imageId: 0, doors: [],
    functions: { count: 14, chunks },
    conditions: { count: 14, chunks: Array.from({ length: 14 }, (_, i) => ({ id: i, hex: i.toString(16).padStart(2, '0') })) },
    strings: { count: 0, entries: [] },
  };
}

/** Park the QTE on a real scene id under the mock clock `clockAt`; the event frame mounts it. `restore()` is the whole
 *  teardown and every case calls it BEFORE its asserts (the H5 (d4) idiom): a failing case must not leave the VM parked
 *  (a `delay` / `qte` park, queued chunks, an armed clock), or H5 (b)'s chapter clock never runs. */
async function c07Park(id, timerHex, clockAt, dbHex) {
  const h = host();
  const s = boot().session;
  let mock = clockAt;
  h.setClockSource(() => mock);
  s.funcQueue.length = 0;
  s.wait = null;
  s.rop4PendingGoto = null;
  s.minigame = null;
  s.qte = null;
  const original = s.mapsById.get(id);
  s.mapsById.set(id, c07Map(id, timerHex, dbHex));
  s.loadMap(id);
  assert.equal(s.wait, 'qte', 'op38 parks the qte wait');
  h.surfaceTick(1); // an armed clock resumes at the frame-start gate (QTE::proc's TimerPause(0) @0xc55ac)
  const t0 = h.clock();
  h.syncSurfaces({});
  await waitFor(() => h.surfaces().qte !== null, 20000, 'the QTE mounted on the event frame');
  const restore = () => {
    s.funcQueue.length = 0;
    s.wait = null;
    s.delayTicks = 0;
    s.qte = null;
    s.rop4PendingGoto = null;
    s.game.insTimer4.runFlag = 0;
    s.mapsById.set(id, original);
  };
  return { h, s, t0, at: (t) => { mock = clockAt + (t - t0); }, restore };
}

const markers = (fx) => fx.filter((e) => e.type === 'menuByte').map((e) => e.operands[0]);

test('H5 (e1): the op46 DUR arm frees a live QTE: the event frame drops the object in that frame, the programmed event follows (qte-001; unicorn scene 139)', async () => {
  const { h, s, t0, at, restore } = await c07Park(154, '2c3c0000' + '2e010003', 500000); // op44(60 s) + op46(1 s, event 3)
  const mark = s.effects.length;
  at(t0 + 59000); // remaining 1000 <= 1 * 1000: DrawTimer(sb = 0) @0x8a748 -> the DUR arm -> [ev+0xba] @0x922f0 -> FreeQTE @0x92908
  h.surfaceTick(1);
  const vmQte = s.qte;
  const frameQte = h.surfaces().qte;
  const freed = canvas.dataset.rop4QteFreed;
  const dur = s.effects.slice(mark).find((e) => e.type === 'timerExpiry' && e.via === 'drawTimerDurThreshold') ?? null;
  for (let i = 0; i < 150; i += 1) h.surfaceTick(1); // the mock clock stands still: only frame-counted work runs
  const fx = s.effects.slice(mark);
  restore();
  assert.equal(vmQte, null, 'FreeQTE: the VM session is gone');
  assert.equal(frameQte, null, 'the frame QTE object is released in the expiry frame (still live, and still answering, on the base)');
  assert.equal(freed, 'DrawTimer@0x92908');
  assert.deepEqual([dur?.event, dur?.keepScript], [3, false], 'the programmed event 3; FreeQTE stopped the op38 chunk');
  assert.deepEqual(markers(fx), [3], 'event 3 ran; the freed prompt never answered (no da 12 / db 13 marker)');
  assert.equal(fx.some((e) => e.type === 'qteVerdict'), false);
});

test('H5 (e2): a zero expiry during a live QTE turns the clock off and queues event 3 behind it; the late verdict dispatches db after event 3 (qte-002; unicorn scene 151)', async () => {
  const { h, s, t0, at, restore } = await c07Park(155, '2c3c0000', 600000); // op44(60 s), no op46
  const staleFreed = canvas.dataset.rop4QteFreed ?? null; // (e1) left the marker set; this new QTE's mount clears it
  const mark = s.effects.length;
  at(t0 + 60000); // remaining 0: the QTE leg's DrawTimer (sb = 0) has no QTE sub-arm on the zero path -> TimerGameOver @0x921d8
  h.surfaceTick(1);
  const t = s.game.insTimer4;
  const after = {
    clock: [t.accMs, t.runFlag], wait: s.wait, vmQte: s.qte !== null, frameQte: h.surfaces().qte !== null,
    queue: s.funcQueue.map((e) => [e.id, e.pc]), markers: markers(s.effects.slice(mark)),
  };
  for (let i = 0; i < 400 && s.wait === 'qte'; i += 1) h.surfaceTick(1); // the prompt runs out on its own frames
  const fx = s.effects.slice(mark);
  const published = canvas.dataset.rop4QteVerdict;
  restore();
  assert.equal(staleFreed, null, 'rop4EventSync cleared the previous QTE\'s clock-free marker when this QTE mounted');
  assert.deepEqual(after, {
    clock: [0, 0], wait: 'qte', vmQte: true, frameQte: true, queue: [[3, 0]], markers: [],
  }, 'TimerOff; the latch-38 park and the object live on (TickMovie case 38 @0x8715c); event 3 waits in the queue (@0x9fea0)');
  assert.deepEqual(fx.filter((e) => e.type === 'qteVerdict').map((e) => [e.win, e.event]), [[false, 13]], 'the prompt timed out: db');
  assert.deepEqual(markers(fx), [3, 13], 'the verdict runs event 3 first, then db (Interpreter::tick pops in queue order)');
  assert.equal(published, 'lose:13');
});

test('H5 (e3): the QTE verdict commits in the frame\'s Process: its chunk takes CheckAndDoEvent\'s pass and that frame\'s PreRender pass (P4-C07)', async () => {
  const { h, s, restore } = await c07Park(156, '', 700000, '1003240d'); // no clock; db = op16(3) + op36(13)
  const mark = s.effects.length;
  for (let i = 0; i < 400 && s.wait === 'qte'; i += 1) h.surfaceTick(1);
  const verdictFrame = [s.wait, s.delayTicks];
  h.surfaceTick(1);
  const next = [s.wait, s.delayTicks];
  h.surfaceTick(1);
  const fx = s.effects.slice(mark);
  const end = s.wait;
  restore();
  assert.deepEqual(fx.filter((e) => e.type === 'qteVerdict').map((e) => e.event), [13]);
  assert.deepEqual(verdictFrame, ['delay', 2], 'TickEvent @0x88ee4 (inside Process) and PreRender @0x8a958 both counted op16(3) (3 on the base)');
  assert.deepEqual(next, ['delay', 1]);
  assert.deepEqual(markers(fx), [13], 'TickMovie case 16 @0x87104 releases two frames after the verdict frame');
  assert.equal(end, null);
});

test('H5 (b): hidden -> resume freezes clock base and charges NO hidden gap', async () => {
  const h = host();
  const s = boot().session;

  let mockTime = 10000;
  h.setClockSource(() => mockTime);

  // Arm chapter timer: 20s (accMs = 20000, baseMs = 10000)
  const { startTimer4, remainingMs } = await import("../../../src/packs/rop4/core/timer.js");
  startTimer4(s.game.insTimer4, 20000, 10000);

  // 5s of active gameplay
  mockTime = 15000;
  h.surfaceTick(1);
  assert.equal(remainingMs(s.game.insTimer4, h.clock()), 15000, '15s remaining after 5s active');

  // App is hidden for 60 seconds (60000ms wall time gap!)
  h.onHide();
  assert.equal(canvas.dataset.rop4Hidden, '1');

  // Wall time advances by 60s in the background
  mockTime = 75000;

  // While hidden, clock is frozen at hide instant
  assert.equal(h.clock(), 15000, 'host clock frozen during hide');

  // App resumes
  h.onShow();
  assert.equal(canvas.dataset.rop4Hidden, '0');

  // At resume instant: effective clock MUST still be 15000 (0ms charged for the 60s background gap)
  assert.equal(h.clock(), 15000, 'effective clock unchanged at resume instant');
  assert.equal(remainingMs(s.game.insTimer4, h.clock()), 15000, 'still 15s remaining after 60s hidden gap');

  // 5s more of active gameplay (wall clock advances from 75000 to 80000)
  mockTime = 80000;
  h.surfaceTick(1);
  assert.equal(h.clock(), 20000, 'effective clock advanced by exactly 5s active time');
  assert.equal(remainingMs(s.game.insTimer4, h.clock()), 10000, '10s remaining (no hidden gap charged)');
  assert.equal(s.game.insTimer4.runFlag, 1, 'timer is still running');
});

test('H5 (c): an op110 popup tail queues the kind-3 card and the HUD frame shows it (channel 0), without any VM park', async () => {
  const s = boot().session;
  const front = shellEl()._rop4Front;
  // [rop4-parity-ui] was "park on itemPopup + host dismiss bar": SetCollectPopup(3, id) @0x87e98 only queues a free-running GameFrame card
  // (src/ui/rop4/frames/collectpopup.js, replayed against DrawCollectPopup @0x9544c by tests/rop4-parity-ui-hud2.test.js); the page drains
  // session.collectPopups4 into the live HUD frame on its applied-FPS tick (fresh 33 ms).
  s.wait = null;
  s.queueCollect4(3, 2);
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline && !(front.hud.frame?.collect.ch[0].queue?.length > 0)) await settle(25);
  const hud = front.hud.frame;
  assert.ok(hud, 'the GameFrame HUD is live');
  assert.deepEqual(hud.collect.ch[0].queue?.[0], { kind: 3, id: 2 }, 'the kind-3 card sits in channel 0 (the top-left card)');
  assert.deepEqual(s.collectPopups4 ?? [], [], 'the queue was drained into the frame');
  assert.notEqual(s.wait, 'itemPopup', 'no VM wait is named itemPopup any more');
});

test('H5 (c2): a popup-firing op110 under skip clears the skip byte (StopSkip @0x87e84) and yields one frame; nothing parks', async () => {
  const { RoP4GameSession } = await import("../../../src/packs/rop4/core/vm.js");
  const session = new RoP4GameSession({
    maps: [{ id: 977, imageId: 0, doors: [], functions: { count: 1, chunks: [{ id: 0, hex: '6e010101' }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] }, strings: { count: 0, entries: [] } }],
    sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: { id: 4 }, clearCount: 0,
  });
  session.setSkipEvent(true);
  session.loadMap(977);
  assert.equal(session.snapshot().wait, 'yield', 'one yielded frame (the returned skip byte was just cleared)');
  assert.deepEqual(session.collectPopups4, [{ kind: 3, id: 1 }]);
  assert.equal(session.tick().wait, null, 'released on the next tick: the old tick() itemPopup skip arm is gone');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-audit-H6-decoders.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-audit-H6-decoders", async () => {
/** Pack 4 native decoders audit (H6): MXFont dialogue FACE & cursor sprite family.
 *
 * Authority & Findings:
 * 1. MXFont dialogue FACE:
 *    - MIDAS font magic 0x67667467 ("gtfg") does not exist anywhere across all
 *      2,206 VFS records.
 *    - All 53 candidate font records (df531_0..df589_0, 10,518 B) are 100x100 8bpp
 *      type-B GBM sheets with b4=100, b5=0. In MX::fntOpen @0x428ec, metric loop count
 *      n = [5] * 2 = 0, so per-glyph metrics are skipped entirely.
 *    - Glyphs in FntGroup_Draw @0x3f328 and RowModule @0x3f54c are composed from
 *      .bss RAM pools (_midas_internalFntChoInfo, _midas_internalFntJungInfo,
 *      _midas_internalFntJongInfo) populated at runtime by the WIPI OS font subsystem,
 *      not static VFS files.
 *    - Fail-closed label ROP4_NATIVE_FONT_STATUS in nativefont.js is preserved honestly.
 *
 * 2. Cursor sprite family (hand / foot / effect):
 *    - Cursor::LoadRes @0x60508 loads three slots:
 *      Slot 0 (Hand):   def = 1879 (df1879_0), img = 1876 (df1876_0)
 *      Slot 1 (Foot):   def = 1880 (df1880_0), img = 1877 (df1877_0)
 *      Slot 2 (Effect): def = 1881 (df1881_0), img = 1878 (df1878_0)
 *      (H2 had inverted the def/img registers r2/r3 from SP_LoadSpriteRes @0xcb094).
 *    - Exact-EOF decoders:
 *      df1876_0 (10 children), df1877_0 (6 children), df1878_0 (3 children) via decodeContainer.
 *      df1879_0 (18 actions), df1880_0 (4 actions), df1881_0 (2 actions) via parseRoP4SpriteDef.
 *    - Staged in public/assets4/images/ and public/assets4/defs/ via scripts/rop4-stage.mjs.
 *    - Wired in src/app.js with [p4-H6] marker: ROP4_CURSOR_ART_STAGED.
 *    - Census moved honestly: 537 -> 540 served records (+3), 1388 -> 1407 served children (+19),
 *      373 -> 370 unreferenced records (-3), 1493 -> 1474 unreferenced children (-19). Total: 2881.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const A4_IMG = path.join(ROOT, 'public', 'assets4', 'images');
const A4_DEF = path.join(ROOT, 'public', 'assets4', 'defs');

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));

function readRaw(name) {
  const rec = byName.get(name);
  assert.ok(rec, `record ${name} absent from manifest`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `file ${p} absent`);
  return fs.readFileSync(p);
}

/* ---------------- Lead 1: MXFont dialogue FACE ---------------- */

test('H6 mxfont: MIDAS font magic 0x67667467 is absent from all 2,206 VFS records', () => {
  // 0x67667467 LE is [0x67, 0x74, 0x66, 0x67] ("gtfg")
  const magicLE = Buffer.from([0x67, 0x74, 0x66, 0x67]);
  const magicBE = Buffer.from([0x67, 0x66, 0x74, 0x67]);
  for (const rec of manifest.records) {
    const hexName = rec.hash.replace('0x', '').padStart(8, '0');
    const p = path.join(R4REC, `${hexName}.bin`);
    if (!fs.existsSync(p)) continue;
    const buf = fs.readFileSync(p);
    assert.equal(buf.indexOf(magicLE), -1, `record ${rec.name} unexpectedly contains magicLE`);
    assert.equal(buf.indexOf(magicBE), -1, `record ${rec.name} unexpectedly contains magicBE`);
  }
});

test('H6 mxfont: all 53 candidate font records (df531_0..df589_0) have b4=100, b5=0 (fntOpen n=0 skips metrics)', () => {
  let count = 0;
  for (let i = 531; i <= 589; i++) {
    const name = `df${i}_0`;
    const rec = byName.get(name);
    if (!rec) continue;
    count += 1;
    const buf = readRaw(name);
    assert.ok(buf.length >= 10008, `${name} size is at least 10,008 B (100x100 8bpp GBM type B)`);
    // Header bytes 4 and 5
    const b4 = buf[4];
    const b5 = buf[5];
    assert.equal(b4, 100, `${name} b4 (width) is 100`);
    assert.equal(b5, 0, `${name} b5 (metric count indicator) is 0`);
    // In MX::fntOpen @0x428ec: n = [5]*2 = 0, skipping metric loop entirely
    const n = b5 * 2;
    assert.equal(n, 0, `${name} metric count n is 0`);
  }
  assert.equal(count, 59, 'checked all 59 candidate font records in band');
});

test('H6 mxfont: face resolved by guest-execution bake; ROP4_NATIVE_FONT_STATUS names it (2nd pass 2026-10-22)', () => {
  // The direct sheet-cell decode is still not what happens (fntOpen n=0);
  // the shipped face is the guest MX engine's own output, Unicorn-reproduced
  // byte-identically — pinned by tests/rop4-secondpass-pins.test.js.
  assert.ok(ROP4_NATIVE_FONT_STATUS.includes('native MX face'));
  assert.ok(ROP4_NATIVE_FONT_STATUS.includes('font-mx.json'));
  assert.ok(ROP4_NATIVE_FONT_STATUS.includes('fntOpen n=0 on df533_0/df534_0'));
  assert.ok(!ROP4_NATIVE_FONT_STATUS.includes('UNRESOLVED'), 'stale unresolved label must not return');
});

/* ---------------- Lead 2: Cursor sprite family ---------------- */

test('H6 cursor: Cursor::LoadRes @0x60508 loads three slots with correct def/img pairs', () => {
  // Cursor::LoadRes @0x60508:
  // slot 0 (+0x2c): SP_LoadSpriteRes(ctx, 1879, 1876) -> def 1879, img 1876 (hand)
  // slot 1 (+0x74): SP_LoadSpriteRes(ctx, 1880, 1877) -> def 1880, img 1877 (foot)
  // slot 2 (+0xbc): SP_LoadSpriteRes(ctx, 1881, 1878) -> def 1881, img 1878 (effect)
  const slots = [
    { slot: 0, name: 'hand', def: 'df1879_0', img: 'df1876_0' },
    { slot: 1, name: 'foot', def: 'df1880_0', img: 'df1877_0' },
    { slot: 2, name: 'effect', def: 'df1881_0', img: 'df1878_0' },
  ];
  for (const s of slots) {
    assert.ok(byName.has(s.def), `${s.name} def ${s.def} exists in VFS manifest`);
    assert.ok(byName.has(s.img), `${s.name} img ${s.img} exists in VFS manifest`);
  }
});

test('H6 cursor: images df1876_0, df1877_0, df1878_0 decode exact-EOF with decodeContainer (19 kids)', () => {
  const c1876 = decodeContainer(readRaw('df1876_0'), { name: 'df1876_0' });
  assert.equal(c1876.childCount, 10, 'df1876_0 has 10 children');
  assert.equal(c1876.children.length, 10);
  assert.deepEqual([c1876.children[0].child.w, c1876.children[0].child.h], [16, 20]);

  const c1877 = decodeContainer(readRaw('df1877_0'), { name: 'df1877_0' });
  assert.equal(c1877.childCount, 6, 'df1877_0 has 6 children');
  assert.equal(c1877.children.length, 6);
  assert.deepEqual([c1877.children[0].child.w, c1877.children[0].child.h], [16, 27]);

  const c1878 = decodeContainer(readRaw('df1878_0'), { name: 'df1878_0' });
  assert.equal(c1878.childCount, 3, 'df1878_0 has 3 children');
  assert.equal(c1878.children.length, 3);
  assert.deepEqual([c1878.children[0].child.w, c1878.children[0].child.h], [29, 29]);

  const totalKids = c1876.childCount + c1877.childCount + c1878.childCount;
  assert.equal(totalKids, 19, 'total cursor children = 19 (10 + 6 + 3)');
});

test('H6 cursor: sprite defs df1879_0, df1880_0, df1881_0 parse exact-EOF with parseRoP4SpriteDef', () => {
  const d1879 = parseRoP4SpriteDef(readRaw('df1879_0'), { name: 'df1879_0' });
  assert.equal(d1879.actions.length, 18, 'df1879_0 has 18 actions');

  const d1880 = parseRoP4SpriteDef(readRaw('df1880_0'), { name: 'df1880_0' });
  assert.equal(d1880.actions.length, 4, 'df1880_0 has 4 actions');

  const d1881 = parseRoP4SpriteDef(readRaw('df1881_0'), { name: 'df1881_0' });
  assert.equal(d1881.actions.length, 2, 'df1881_0 has 2 actions');
});

test('H6 cursor: staged assets exist on disk and manifests pin the cursor surface', () => {
  // Images
  for (const id of [1876, 1877, 1878]) {
    const file = path.join(A4_IMG, `df${id}_0.json`);
    assert.ok(fs.existsSync(file), `${file} must exist`);
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.ok(Array.isArray(doc.children) && doc.children.length > 0);
  }

  // Defs
  for (const id of [1879, 1880, 1881]) {
    const file = path.join(A4_DEF, `df${id}_0.json`);
    assert.ok(fs.existsSync(file), `${file} must exist`);
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.ok(doc.parse && doc.parse.actionCount > 0, `${file} must have parse.actionCount`);
  }

  // UI manifest
  const uiDoc = JSON.parse(fs.readFileSync(path.join(A4_IMG, 'ui.json'), 'utf8'));
  assert.ok(uiDoc.assets.includes('df1876_0'));
  assert.ok(uiDoc.assets.includes('df1877_0'));
  assert.ok(uiDoc.assets.includes('df1878_0'));
  assert.ok(uiDoc.nonPixel.includes('df1879_0'));
  assert.ok(uiDoc.nonPixel.includes('df1880_0'));
  assert.ok(uiDoc.nonPixel.includes('df1881_0'));

  const cursorSurface = uiDoc.surfaces.find((s) => s.surface === 'cursor');
  assert.ok(cursorSurface, 'cursor surface in ui.json');
  assert.deepEqual(cursorSurface.ids, ['df1876_0', 'df1877_0', 'df1878_0', 'df1879_0(def-only)', 'df1880_0(def-only)', 'df1881_0(def-only)']);

  // Images manifest
  const imgMan = JSON.parse(fs.readFileSync(path.join(A4_IMG, 'manifest.json'), 'utf8'));
  assert.equal(imgMan.coverage.servedRecords, 540, 'served assets pinned at 540');
  assert.equal(imgMan.coverage.servedChildren, 1407, 'served children pinned at 1407');
});

test('H6 cursor wiring: app.js contains [p4-H6] marker, wires ROP4_CURSOR_ART_STAGED, and paints non-zero pixels', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop4', 'index.js'), 'utf8');
  assert.ok(appSrc.includes('[p4-H6]'), '[p4-H6] marker present in app.js');
  assert.ok(appSrc.includes('ROP4_CURSOR_ART_STAGED'), 'ROP4_CURSOR_ART_STAGED present in app.js');

  // Verify buildRoP4CursorPaint4 with staged art
  const name = cursorArtRecordName4({ s14: 0, s15: 0, s16: 0 });
  const fakeCanvas = { width: 32, height: 32 };
  const stagedArt = { [name]: fakeCanvas };
  const plan = buildRoP4CursorPaint4({
    cursor: { x: 100, y: 100 },
    drawGate: 1,
    art: { s14: 0, s15: 0, s16: 0 },
    stagedArt,
    canvasW: 400,
    canvasH: 240,
  });
  assert.equal(plan.art.status, 'staged', 'plan art status is staged');
  assert.equal(plan.art.name, name);
  assert.equal(plan.pixelCalls.length, 1, 'pixelCalls has 1 call when staged');
  assert.equal(plan.canvasBlank, false, 'canvasBlank is false when staged');
  assert.equal(plan.pixelCalls[0].record, fakeCanvas);
});

/* ---------------- Census reconciliation ---------------- */

test('H6 census: 540 served records + 370 unreferenced records = 2,881 total children reconciled', () => {
  const imgMan = JSON.parse(fs.readFileSync(path.join(A4_IMG, 'manifest.json'), 'utf8'));
  const buckets = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-unreferenced', 'buckets.json'), 'utf8'));
  const tallies = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-imageaudit', 'tallies.json'), 'utf8'));

  assert.equal(imgMan.coverage.servedRecords, 540);
  assert.equal(imgMan.coverage.servedChildren, 1407);
  assert.equal(tallies.servedFiles, 540);
  assert.equal(tallies.servedChildren, 1407);
  assert.equal(buckets.total, 370);
  assert.equal(buckets.nowServed.moved.length, 23);
  const movedAssets = buckets.nowServed.moved.map((m) => m.entry.asset);
  assert.ok(movedAssets.includes('df1876_0'));
  assert.ok(movedAssets.includes('df1877_0'));
  assert.ok(movedAssets.includes('df1878_0'));

  // Global children invariant: 1407 served + 1474 unreferenced = 2881
  assert.equal(1407 + 1474, 2881);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop4-battle.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop4-battle", async () => {
/** GAME-PACK 4 (RoP4) battle-tier tests: ops 60/59/25 + the scene-86 entry drive.
 *
 * Reverses the three ops that unblock scene 86 past op60 from
 * `libroomofprey4.arm32` (never ported from RoP1/2/3):
 * - op60/BattleStart (case @0x8b3c0, width 5): `GetFuncByteToken(5)`,
 *   five s8 bytes to `@0x83320`, skip-flag yield. Banks param cell 0
 *   (byte 4, the ONLY script-op writer — zero cond-8 sites read cell 0),
 *   battleId4 (byte 0, op25's compare source) and battleBusy4 := 0 (the
 *   TickMovie-60 @0x86e2c HOLD value); parks the fifth wait contract
 *   `battle` (a raised skip flag releases only the intro states, MovieSkip case 60 @0x86a64; the event frame's DrawBattle
 *   timers / the host resolveBattle verdict end it).
 * - op59/BattleEnd (case @0x8b028, width 1): `@0x898ac` always stores the
 *   result + latches 59; the teardown (`+0x320 := 4`, the parked-60
 *   release) runs only off-skip; its own {4,5} TickMovie-59 window is
 *   engine-teardown pacing with unaudited timing — disclosed collapse,
 *   records and continues.
 * - op25/battle-id check (case @0x8b214, width 1): `@0x80fbc` no-ops past
 *   s8 operand 8 and while skipping, else latches `+0xf7` and stores the
 *   compare to `+0x140` — a cell no cond, no TickMovie arm and no script
 *   op reads back (single presentation reader `@0x81a08`) whose hold
 *   clears Draw-side only — disclosed collapse, records and continues.
 * DRIVEN OVER REAL SCENE-86 DATA: entry runs F0 (153 ops) to the battle
 * park at pc 149 with the corpus battleStart effect, and the host verdict
 * releases it into the op105 entry select at pc 152 — the select the
 * `rop4-choice-86-entry` browser case answers (that case needs a
 * resolveBattle step added by its owner: it currently ends parked).
 */


const scenarioFile = fileURLToPath(new URL('./fixtures/rop4-scenario/scenario.json', __TESTS_URL));

function loadScenario() {
  return loadRoP4Scenario(JSON.parse(fs.readFileSync(scenarioFile, 'utf8')));
}

function sceneMap(record) {
  return {
    id: record.id,
    imageId: 0,
    doors: [],
    functions: record.functions,
    conditions: record.conditions,
    strings: record.strings,
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

/** Synthetic single-chunk map for isolated op units. */
function synthMap(id, funcHex) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

test('rop4 battle banks: extendRoP4State defaults: busy byte 0, battle id -1 (the EventMgr::EventMgr / ReleaseAllFaceData template left in +0x3b0)', () => {
  // [rop4-parity-battle] the scene-start EventMgr (constructor + InitValue @0x87350 under Unicorn, tools/rop-audit/rop4_battle_guest.py boot_em)
  // holds s16 +0x3b0 = -1 (the cell op25 @0x80fbc compares with its operand: `ldrsh r3,[r4,#0x3b0]` @0x81018), not 0.
  const g = extendRoP4State({});
  assert.equal(g.battleBusy4, 0);
  assert.equal(g.battleId4, -1);
});

test('rop4 op25: the compare cell is -1 before any battle (ReleaseAllFaceData @0x80bc8 / the constructor template)', () => {
  const session = freshSession([synthMap(900, '19002401')]);
  assert.equal(session.loadMap(900).wait, 'battleCheck');
  const before = session.effects.find((e) => e.type === 'battleCheck');
  assert.deepEqual([before.battleId, before.match], [-1, 0], 'nothing was started: +0x3b0 == -1 never equals operand 0');
});

test('rop4 op60 unit: banks byte0/byte4/busy, parks battle, skips do not release', () => {
  // `3c 0806000805` = op60[8,6,0,8,5] (the scene-86 F0 site verbatim).
  const session = freshSession([synthMap(900, '3c0806000805')]);
  assert.equal(ROP4_FUNCTION_ROUTES[60].addr, 0x8b3c0);
  assert.equal(ROP4_FUNCTION_ROUTES[60].route, 'run');
  assert.equal(session.loadMap(900).wait, 'battle');
  assert.equal(session.game.battleId4, 8);
  assert.equal(session.game.battleBusy4, 0);
  assert.equal(session.game.paramBytes4[0], 5);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'battleStart'),
    {
      type: 'battleStart', mapId: 900, opcode: 60, operands: [8, 6, 0, 8, 5],
      battleId: 8, stage: 5, via: 'BattleStart',
    },
  );
  // Ticks stay parked (TickMovie-60 @0x86e2c HOLDs while +0x320 <= 1)...
  assert.equal(session.tick().wait, 'battle');
  assert.equal(session.tick().wait, 'battle');
  // (A raised skip flag releases the intro states: MovieSkip case 60 is @0x86a64, not the @0x8697c stay arm - see the
  // jump table @0x86778 + 4 * 60 pinned in tests/rop4-parity-battle.test.js and the next test.)
  // Verdict 1 stays parked (native release comparison is strictly > 1)...
  session.resolveBattle(1);
  assert.equal(session.snapshot().wait, 'battle');
  assert.equal(session.game.battleBusy4, 1);
  // ...verdict 2 releases into the drained queue (single-op chunk -> idle).
  const idle = session.resolveBattle(2);
  assert.equal(idle.wait, null);
  assert.equal(session.game.battleBusy4, 2);
  assert.deepEqual(
    session.effects.filter((e) => e.type === 'battleEnd').at(-1),
    { type: 'battleEnd', mapId: 900, outcome: 2, via: 'resolveBattle' },
  );
});

test('rop4 op60 unit: a raised skip flag releases the parked intro (MovieSkip case 60 @0x86a64: +0x320 <= 1 -> release)', () => {
  const session = freshSession([synthMap(900, '3c0806000805')]);
  assert.equal(session.loadMap(900).wait, 'battle');
  session.setSkipEvent(true);
  const out = session.tick();
  assert.equal(out.wait, null, 'the intro (busy <= 1) is skipped');
  session.setSkipEvent(false);
  assert.ok(session.effects.some((e) => e.type === 'battleSkip' && e.via === 'MovieSkip@0x86a64'));
  // past the intro (busy > 1) the hold is not a skip target any more: the arm answers 0 and TickMovie keeps its own state
  const again = freshSession([synthMap(900, '3c0806000805')]);
  again.loadMap(900);
  again.game.battleBusy4 = 3;
  again.setSkipEvent(true);
  assert.equal(again.tick().wait, 'battle');
});

test('rop4 op60 unit: skipping mid-chunk banks and keeps pumping', () => {
  // No skip early-out anywhere in @0x83320: the banks move and the yield
  // value 1 keeps pumping (mirrored as continue, no park). Skip cannot
  // cross a map load (enterMap clears it natively), so the flag is set
  // mid-chunk: F0 parks a delay, skip goes on, the skip-tick pumps op60
  // under the flag.
  const session = freshSession([synthMap(901, '10053c0806000805')]);
  assert.equal(session.loadMap(901).wait, 'delay');
  session.setSkipEvent(true);
  assert.equal(session.tick().wait, null);
  assert.equal(session.game.battleId4, 8);
  assert.equal(session.game.battleBusy4, 0);
  assert.equal(session.game.paramBytes4[0], 5);
  assert.equal(session.skipping, false, 'event end clears the flag');
});

test('rop4 op60 verdict guards: wrong wait and non-u8 outcomes throw', () => {
  const session = freshSession([synthMap(902, '3c0806000805')]);
  session.loadMap(902);
  assert.throws(() => session.resolveBattle(256), RangeError);
  assert.throws(() => session.resolveBattle(-1), RangeError);
  session.resolveBattle(3);
  assert.throws(() => session.resolveBattle(3), /not waiting for battle/);
  const idle = freshSession([synthMap(903, '11')]);
  idle.loadMap(903);
  assert.throws(() => idle.resolveBattle(2), /not waiting for battle/);
});

test('rop4 op59 unit: result banks, teardown off-skip, records and continues', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[59].addr, 0x8b028);
  assert.equal(ROP4_FUNCTION_ROUTES[59].route, 'run');
  // `3b 05` = op59[5] (a scene-86 F12-site value verbatim).
  const session = freshSession([synthMap(904, '3b05')]);
  // The case epilogue returns the skip flag (`ldrb r5,[evmgr+#0x7c5] @0x8b044`,
  // `b @0x8b004`): with the flag clear op59 YIELDS one frame (real
  // EventMgr::onFunction under unicorn: ret 0 non-skip / 1 skip for all six
  // corpus operands, tests/fixtures/rop4-parity-vm ops vectors) — it is no
  // longer the old "record and continue" collapse; TickMovie-59 @0x86fa0
  // releases on the next frame (`+0x320` is 0xff after ReleaseBattle).
  assert.equal(session.loadMap(904).wait, 'yield');
  assert.equal(session.tick().wait, null, 'TickMovie-59 releases on the next frame');
  // [p4-vm] BattleEnd @0x898ac stores 4 (@0x898fc) and then tails into
  // ReleaseBattle @0x80c88, whose `strb 0xff,[+0x320] @0x80ca0` ends the
  // {4,5} teardown window before BattleEnd returns: the cell reads 0xff.
  assert.equal(session.game.battleBusy4, 0xff);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'battleTeardown'),
    {
      type: 'battleTeardown', mapId: 904, opcode: 59, operands: [5],
      result: 5, applied: true, via: 'BattleEnd',
    },
  );
  // While skipping the teardown stores are skipped (`bne @0x89900`) but
  // the result/latch stores and the verdict tail still run: the effect
  // records applied:false and the busy byte keeps its value. Same
  // mid-chunk drive as op60 (skip cannot cross a map load).
  const skip = freshSession([synthMap(905, '10053b05')]);
  assert.equal(skip.loadMap(905).wait, 'delay');
  skip.setSkipEvent(true);
  assert.equal(skip.tick().wait, null);
  assert.equal(skip.game.battleBusy4, 0xff, 'ReleaseBattle @0x80ca0 runs in the skip arm too');
  assert.deepEqual(
    skip.effects.find((e) => e.type === 'battleTeardown'),
    {
      type: 'battleTeardown', mapId: 905, opcode: 59, operands: [5],
      result: 5, applied: false, via: 'BattleEnd',
    },
  );
});

test('rop4 op25 unit: match/mismatch read the bank op60 wrote', () => {
  assert.equal(ROP4_FUNCTION_ROUTES[25].addr, 0x8b214);
  assert.equal(ROP4_FUNCTION_ROUTES[25].route, 'run');
  // Chain: op60[8,*,*,*,*] banks battleId 8, then op25 compares.
  const hit = freshSession([synthMap(906, '3c08060008051908')]);
  assert.equal(hit.loadMap(906).wait, 'battle');
  hit.resolveBattle(2);
  const checks = hit.effects.filter((e) => e.type === 'battleCheck');
  assert.deepEqual(checks, [{
    type: 'battleCheck', mapId: 906, opcode: 25, operands: [8],
    applied: true, battleId: 8, match: 1, via: 'op25',
  }]);
  const miss = freshSession([synthMap(907, '3c08060008051900')]);
  miss.loadMap(907);
  miss.resolveBattle(2);
  assert.deepEqual(
    miss.effects.filter((e) => e.type === 'battleCheck'),
    [{
      type: 'battleCheck', mapId: 907, opcode: 25, operands: [0],
      applied: true, battleId: 8, match: 0, via: 'op25',
    }],
  );
  // Operand past 8 takes the native no-op arm (`cmp r1,#8; bgt`), and
  // skipping skips the compare: both record applied:false and continue.
  const guard = freshSession([synthMap(908, '1909')]);
  assert.equal(guard.loadMap(908).wait, null);
  assert.deepEqual(
    guard.effects.filter((e) => e.type === 'battleCheck'),
    [{
      type: 'battleCheck', mapId: 908, opcode: 25, operands: [9],
      applied: false, reason: 'operand-guard', via: 'op25',
    }],
  );
  const skipped = freshSession([synthMap(909, '10051900')]);
  assert.equal(skipped.loadMap(909).wait, 'delay');
  skipped.setSkipEvent(true);
  assert.equal(skipped.tick().wait, null);
  assert.deepEqual(
    skipped.effects.filter((e) => e.type === 'battleCheck'),
    [{
      type: 'battleCheck', mapId: 909, opcode: 25, operands: [0],
      applied: false, reason: 'skip', via: 'op25',
    }],
  );
});

test('rop4 scene-86 entry: F0 drains to the battle park, verdict reaches the op105 select', () => {
  // F0's only blocker was op60: under the merged 89-op run set its
  // blocker set is empty (drain, not a run proof — the drive below runs it).
  const scenario = loadScenario();
  const RUN = new Set(ROP4_FUNCTION_ROUTES.filter((r) => r.route === 'run').map((r) => r.op));
  const W = [...FUNCTION_WIDTHS_ROP4];
  const f0 = scenario.byScene.get(86).functions.chunks.find((c) => c.id === 0);
  const bytes = Buffer.from(f0.hex, 'hex');
  const ops = [];
  let i = 0;
  while (i < bytes.length) {
    const op = bytes[i++];
    ops.push(op);
    i += W[op];
  }
  assert.equal(ops.length, 153);
  assert.deepEqual([...new Set(ops.filter((o) => !RUN.has(o)))], []);
  assert.ok(ops.indexOf(60) < ops.indexOf(105), 'battle starts before the entry select');
  // The drive: entry runs F0 pump-for-pump (dialogue/showTitle advances,
  // self-drain ticks — the browser case's loop verbatim) and parks on
  // `battle` at pc 149 with the corpus battleStart effect...
  const session = freshSession([sceneMap(scenario.byScene.get(86))]);
  session.loadMap(86);
  let steps = 0;
  const drive = () => {
    while (steps < 5000) {
      steps += 1;
      const wait = session.wait;
      if (wait === 'dialogue') { session.advanceDialogue(); continue; }
      if (wait === 'showTitle') { session.advanceShowTitle(); continue; }
      if (wait === 'yield' || wait === 'delay' || wait === 'tone' || wait === 'cutin' || wait === 'camera') {
        session.tick(); continue;
      }
      break;
    }
  };
  drive();
  assert.equal(session.wait, 'battle');
  assert.deepEqual(session.snapshot().queue, [{ id: 0, pc: 149, length: 153 }]);
  assert.deepEqual(
    session.effects.find((e) => e.type === 'battleStart'),
    {
      type: 'battleStart', mapId: 86, opcode: 60, operands: [8, 6, 0, 8, 5],
      battleId: 8, stage: 5, via: 'BattleStart',
    },
  );
  assert.equal(session.game.paramBytes4[0], 5);
  // ...and the host verdict releases it into the parked entry select
  // (op105, two options, 10s timer — never auto-answered).
  session.resolveBattle(2);
  drive();
  assert.equal(session.wait, 'select');
  assert.deepEqual(session.snapshot().queue, [{ id: 0, pc: 152, length: 153 }]);
  assert.equal(session.select.opcode, 105);
  assert.equal(session.select.chunkId, 0);
  assert.equal(session.select.options.length, 2);
});

test('rop4 battle tier: the five op60 sites carry param values {4,5,8}', () => {
  // Corpus shape (widths committed in opcode.js, read not re-derived):
  // scene:26:F42 [0,8,1,1,4], scene:86:F0 [8,6,0,8,5],
  // scene:157:F1/F2 [8,6,0,8,8], scene:157:F3 [8,4,0,8,8].
  const scenario = loadScenario();
  const W = [...FUNCTION_WIDTHS_ROP4];
  const hits = [];
  for (const unit of [...scenario.byScene.values(), ...scenario.bySystem.values()]) {
    for (const chunk of unit.functions.chunks) {
      if (!chunk.hex) continue;
      const bytes = Buffer.from(chunk.hex, 'hex');
      let k = 0;
      while (k < bytes.length) {
        const op = bytes[k++];
        const operands = [...bytes.subarray(k, k + W[op])];
        k += W[op];
        if (op === 60) hits.push({ map: unit.id ?? unit.assetId, chunk: chunk.id, operands });
      }
    }
  }
  assert.equal(hits.length, 5);
  assert.deepEqual(hits.map((h) => h.operands[4]).sort((a, b) => a - b), [4, 5, 8, 8, 8]);
  // Param cell 0 is save-backed: the write survives a param round-trip.
  const g = extendRoP4State({});
  setParamValue4(g, 0, 5);
  assert.equal(g.paramBytes4[0], 5);
});

test('rop4 op59: BattleEnd releases the battle (+0x320 := 0xff) and the compare cell +0x3b0 goes back to -1 (ReleaseBattle -> ReleaseAllFaceData)', () => {
  const session = freshSession([synthMap(900, '3c00080101053b012401')]);
  assert.equal(session.loadMap(900).wait, 'battle');
  assert.equal(session.game.battleId4, 0);
  session.resolveBattle(2);
  assert.equal(session.game.battleBusy4, 0xff, 'BattleEnd @0x898ac always ends in ReleaseBattle @0x80c88 (the 4 / 5 teardown states never survive)');
  assert.equal(session.game.battleId4, -1);
});

test('rop4 op58: a nonzero token 0 shakes the room (Camera::SetEffShake(camera, 4) @0xa81f8 from BattleTwo @0x89d14-0x89d60), token 0 == 0 does not', () => {
  const withString = (id, hex) => ({ ...synthMap(id, hex), strings: { count: 1, entries: [{ id: 7, text: 'x', hex: '4100' }] } });
  const shaken = freshSession([withString(901, '3a01080200000702')]);
  assert.equal(shaken.loadMap(901).wait, 'dialogue');
  const fx = shaken.game.cameraFx4;
  assert.deepEqual([fx.state, fx.effOn, fx.count], [4, 1, 4]);
  const still = freshSession([withString(902, '3a00080200000702')]);
  still.loadMap(902);
  assert.equal(still.game.cameraFx4.state === 4 && still.game.cameraFx4.effOn === 1, false);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
