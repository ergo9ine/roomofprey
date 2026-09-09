#!/usr/bin/env node
/** Pack 5 (회색도시 / Gray City) asset COMPLETENESS checker.
 *
 * Layer above `scripts/verify_extracted_assets.py --game 5`. That script proves
 * the delivered bytes equal the reviewed manifests; this one proves the
 * delivered set is COMPLETE for what the port can ask for at run time. It needs
 * no APK, no `.analysis/` pack and no network: every input is committed
 * (`public/assets5/**`, `reference/assets/rop5/**`, `src/**`).
 *
 *   node tools/asset-completeness-rop5.mjs [--deep] [--json out.json] [--quiet]
 *
 * Exit 0 = every check passed, 1 = at least one `fail` finding.
 *
 * What it proves (check ids in the report):
 *   inventory.*   every file named by public/assets5/manifest.json exists with
 *                 the recorded size + sha256, and the tree holds no unlisted
 *                 file (also: git tracks exactly that set).
 *   census.*      the manifest's own sections (containers/refused/opaque/raw/
 *                 counts/delivery) agree with the disk and with each other.
 *   reference.*   the independent reference manifest (4,394 pack entries + the 2
 *                 APK fonts) is fully accounted for: every entry is either
 *                 delivered byte-exact or kept byte-exact under reference/.
 *   containers.* / index.* / hot.* / blobs.*   everything DERIVED from the
 *                 shipped containers (image-index.json, the 72 hot JSONs, the
 *                 gameui/slm/sprite blobs) is re-derived here and compared.
 *   closure.*     every id the data can name resolves: sprite parts -> image
 *                 sets, form controls -> sprite sets, slm elements -> sprite
 *                 sets, table-driven art slots, script immediates (characters,
 *                 effect sprites, cut-ins, close-ups, maps, clues, sound ids).
 *   audio.*       SOUND sheet <-> audio/*.mp3 is a bijection.
 *   explain.*     the 3 refused + 1 opaque container and the 4 bare pack
 *                 entries each get a computed, evidence-backed verdict.
 *   sources.*     every literal asset path in the port's pack-5 sources and in
 *                 public/styles.css resolves.
 *   packaging.*   build.mjs / sw.js / the dist-size pins / docs cover pack 5.
 *
 * Static analysis limit (stated, not hidden): script operands that the VM
 * resolves from variables at run time (`indirect` args) cannot be enumerated
 * without playing the game; they are counted and reported as `dynamic`. For
 * those the proof is domain coverage: every id the engine accepts (sound ids
 * 0..4176, sprite sets 0..1261, maps 0..197, image sets 0..2050) resolves.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  parseFttContainer,
  decodeFttEntry,
  parseImageMappings,
  parseImageInfos,
  setPixelSource,
  splitSetPixels,
} from '../src/render/rop5/ftt.js';
import { parseRoP5SpriteSet } from '../src/render/rop5/sprite.js';
import { parseRoP5Form } from '../src/ui/rop5/forms.js';
import { parseRoP5Field, parseRoP5SlmIndex, parseRoP5SlmRecord } from '../src/render/rop5/field.js';
import { parseRoP5Tables, getRoP5SoundFileName } from '../src/game/rop5/tables.js';
import { decodeRoP5File } from '../src/game/rop5/script.js';
import { decompressLzmaAlone } from '../src/game/rop5/lzma.js';
import {
  ROP5_PACK_ENTRIES,
  ROP5_MP3_COUNT,
  ROP5_XLSX_BYTES,
  ROP5_XLSX_SET_COUNT,
  ROP5_SOUND_ROWS,
  ROP5_SCRIPT_BYTES,
  ROP5_SCRIPT_CHUNKS,
  ROP5_SCRIPT_BLOCKS,
  ROP5_SCRIPT_COMMANDS,
  ROP5_TITLE_FONTS,
  ROP5_DATA_BASE,
  ROP5_INTRO_FORM_INDEX,
} from '../src/game/rop5/boot.js';
import { resolveDelivery } from '../scripts/build.mjs';
import { inventoryMp3 } from '../scripts/rop5-pack.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ROOT = path.resolve(HERE, '..');

/** Independent pins (NOT read from the manifest under test). They restate what
 *  tests/rop6-build.test.js and docs/EXTRACTED_ASSETS.md pin; `packaging.pins`
 *  cross-checks that those files still say the same. */
export const PINS = Object.freeze({
  wholeTreeFiles: 6004, // 6,003 record files + manifest.json
  recordFiles: 6003,
  recordBytes: 418653321,
  wholeTreeBytes: 419390288,
  manifestBytes: 736967,
  audioFiles: 4177,
  audioBytes: 172273925,
  containerFiles: 210,
  containerBytes: 222434852,
  hotFiles: 72,
  blobFiles: 1541,
  imageSets: 2051,
  stagedImages: 8227,
  stagedRgbaBytes: 1686756676,
  hotRgbaBytes: 5851176,
  spriteSets: 1262,
  forms: 76,
  maps: 198,
  characters: 53,
  referenceEntries: 4396,
  referencePackEntries: 4394,
});

const SHA_RE = /^[0-9a-f]{64}$/;
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const hex8 = (n) => `0x${n.toString(16).padStart(8, '0')}`;

// ---------------------------------------------------------------------------
// report plumbing
// ---------------------------------------------------------------------------

class Report {
  constructor() {
    this.checks = [];
    this.findings = [];
    this.counts = {};
    this.explain = {};
  }

  /** Run one check; a thrown error is a failure of that check, never a crash. */
  async check(id, title, fn) {
    const t0 = Date.now();
    const local = [];
    const api = {
      fail: (msg) => local.push({ severity: 'fail', msg }),
      warn: (msg) => local.push({ severity: 'warn', msg }),
      info: (msg) => local.push({ severity: 'info', msg }),
      expect: (cond, msg) => { if (!cond) local.push({ severity: 'fail', msg }); return cond; },
      equal: (got, want, msg) => {
        const ok = Object.is(got, want);
        if (!ok) local.push({ severity: 'fail', msg: `${msg}: got ${String(got)}, want ${String(want)}` });
        return ok;
      },
      count: (k, v) => { this.counts[k] = v; },
    };
    let evidence = null;
    try {
      evidence = (await fn(api)) ?? null;
    } catch (error) {
      local.push({ severity: 'fail', msg: `threw ${error && error.stack ? error.stack.split('\n').slice(0, 3).join(' | ') : error}` });
    }
    const ok = !local.some((f) => f.severity === 'fail');
    this.checks.push({ id, title, ok, ms: Date.now() - t0, evidence, findings: local });
    for (const f of local) this.findings.push({ id, ...f });
    return ok;
  }

  get ok() { return this.checks.every((c) => c.ok); }
}

// ---------------------------------------------------------------------------
// filesystem helpers
// ---------------------------------------------------------------------------

function walkTree(dir, base = '') {
  const files = [];
  const dirs = [];
  const odd = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isSymbolicLink()) odd.push(rel);
    else if (e.isDirectory()) {
      dirs.push(rel);
      const sub = walkTree(path.join(dir, e.name), rel);
      files.push(...sub.files);
      dirs.push(...sub.dirs);
      odd.push(...sub.odd);
    } else if (e.isFile()) files.push(rel);
    else odd.push(rel);
  }
  return { files, dirs, odd };
}

const safeRel = (rel) => typeof rel === 'string' && rel.length > 0 && !rel.includes('\\') && !rel.includes('\0')
  && rel.split('/').every((p) => p !== '' && p !== '.' && p !== '..');

const u8 = (buf) => new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);

/** File leaves of a parsed ftt tree, depth-first (document order). */
function fileLeaves(entries, out = []) {
  for (const e of entries) {
    if (e.file) out.push(e);
    else if (e.children) fileLeaves(e.children, out);
  }
  return out;
}

/** Blob file name the stager gave a child path: `/0` -> `0.bin`, `/1/5` -> `1_5.bin`. */
const blobNameOfPath = (p) => `${p.replace(/\//g, '_').replace(/^_/, '')}.bin`;

/** Worker read size per fnReadAndDecodeForRes @0x1c0e24 (same rule as rop5-stage.mjs). */
const workerNeed = (f) => (f.codec === 0 ? f.outSize : ((f.compSize + 3) & ~3)) + (f.hasChecksum ? 4 : 0);

// ---------------------------------------------------------------------------
// the context every section shares (built lazily and cached)
// ---------------------------------------------------------------------------

function makeContext(root, opts) {
  const A = path.join(root, 'public', 'assets5');
  const ctx = {
    root,
    A,
    deep: opts.deep === true,
    manifest: null,
    measured: new Map(), // rel -> {bytes, sha256}
    read: (rel) => fs.readFileSync(path.join(A, rel)),
  };
  return ctx;
}

// ===========================================================================
// A. inventory: manifest.json vs the tree
// ===========================================================================

async function sectionInventory(rep, ctx) {
  await rep.check('inventory.manifest-shape', 'manifest.json parses and has the rop5.manifest shape', (t) => {
    const raw = fs.readFileSync(path.join(ctx.A, 'manifest.json'));
    ctx.manifestBytes = raw.length;
    ctx.manifestSha = sha256(raw);
    ctx.manifest = JSON.parse(raw.toString('utf8'));
    const m = ctx.manifest;
    t.equal(m.kind, 'rop5.manifest', 'kind');
    t.equal(m.packEntries, ROP5_PACK_ENTRIES, 'packEntries');
    t.equal(m.packEntries, PINS.referencePackEntries, 'packEntries vs independent pin');
    t.expect(m.files && typeof m.files === 'object', 'files record present');
    t.equal(Object.keys(m.files).length, PINS.recordFiles, 'record file count');
    t.equal(raw.length, PINS.manifestBytes, 'manifest.json bytes');
    for (const [rel, pin] of Object.entries(m.files)) {
      if (!safeRel(rel)) t.fail(`unsafe manifest path ${JSON.stringify(rel)}`);
      if (!Number.isInteger(pin.bytes) || pin.bytes < 0 || !SHA_RE.test(pin.sha256 ?? '')) t.fail(`${rel}: malformed pin`);
    }
    t.count('manifestBytes', raw.length);
    return { files: Object.keys(m.files).length, manifestBytes: raw.length };
  });
  if (!ctx.manifest) return;
  const files = ctx.manifest.files;

  await rep.check('inventory.files-present-sized-hashed', 'every manifest file exists with the recorded size and sha256', (t) => {
    let bytes = 0;
    let missing = 0;
    let badSize = 0;
    let badSha = 0;
    for (const [rel, pin] of Object.entries(files)) {
      const full = path.join(ctx.A, rel);
      let st;
      try { st = fs.lstatSync(full); } catch { missing += 1; t.fail(`missing ${rel}`); continue; }
      if (!st.isFile()) { t.fail(`${rel} is not a regular file`); continue; }
      const buf = fs.readFileSync(full);
      const got = { bytes: buf.length, sha256: sha256(buf) };
      ctx.measured.set(rel, got);
      bytes += buf.length;
      if (got.bytes !== pin.bytes) { badSize += 1; t.fail(`${rel}: ${got.bytes} B on disk, manifest ${pin.bytes} B`); }
      if (got.sha256 !== pin.sha256) { badSha += 1; t.fail(`${rel}: sha256 ${got.sha256} != manifest ${pin.sha256}`); }
    }
    t.equal(bytes, PINS.recordBytes, 'sum of record bytes vs independent pin');
    t.equal(bytes + ctx.manifestBytes, PINS.wholeTreeBytes, 'whole tree bytes (docs/EXTRACTED_ASSETS.md row)');
    t.count('recordBytes', bytes);
    return { verified: ctx.measured.size, bytes, missing, badSize, badSha };
  });

  await rep.check('inventory.no-unlisted', 'the directory holds no file the manifest does not name (and no symlink/empty dir)', (t) => {
    const tree = walkTree(ctx.A);
    const disk = new Set(tree.files);
    const named = new Set(Object.keys(files));
    named.add('manifest.json');
    const unlisted = [...disk].filter((f) => !named.has(f));
    const absent = [...named].filter((f) => !disk.has(f));
    for (const f of unlisted.slice(0, 20)) t.fail(`unlisted file ${f}`);
    for (const f of absent.slice(0, 20)) t.fail(`named but absent ${f}`);
    for (const f of tree.odd) t.fail(`symlink or special file ${f}`);
    const usedDirs = new Set();
    for (const f of tree.files) { const parts = f.split('/'); for (let i = 1; i < parts.length; i += 1) usedDirs.add(parts.slice(0, i).join('/')); }
    for (const d of tree.dirs) if (!usedDirs.has(d)) t.warn(`empty directory ${d}`);
    t.equal(tree.files.length, PINS.wholeTreeFiles, 'file count on disk');
    t.count('filesOnDisk', tree.files.length);
    return { onDisk: tree.files.length, unlisted: unlisted.length, absent: absent.length, symlinks: tree.odd.length };
  });

  await rep.check('inventory.case-fold', 'no two delivered paths differ only by case (safe on Windows/macOS checkouts: audio names are mixed-case)', (t) => {
    const seen = new Map();
    for (const rel of [...Object.keys(files), 'manifest.json']) {
      const k = rel.toLowerCase();
      if (seen.has(k)) t.fail(`case-fold twin: ${seen.get(k)} / ${rel}`);
      else seen.set(k, rel);
    }
    return { paths: seen.size };
  });

  await rep.check('inventory.lane-counts', 'per-lane file/byte counts match the independent pins', (t) => {
    const lane = { audio: [0, 0], containers: [0, 0], images: [0, 0], blobs: [0, 0], fonts: [0, 0], other: [0, 0] };
    for (const [rel, pin] of Object.entries(files)) {
      const top = rel.split('/')[0];
      const k = Object.hasOwn(lane, top) ? top : 'other';
      lane[k][0] += 1;
      lane[k][1] += pin.bytes;
    }
    t.equal(lane.audio[0], PINS.audioFiles, 'audio files');
    t.equal(lane.audio[1], PINS.audioBytes, 'audio bytes');
    t.equal(lane.containers[0], PINS.containerFiles, 'container files');
    t.equal(lane.containers[1], PINS.containerBytes, 'container bytes');
    t.equal(lane.images[0], PINS.hotFiles, 'hot JSON files');
    t.equal(lane.blobs[0], PINS.blobFiles, 'blob files');
    t.equal(lane.fonts[0], 2, 'font files');
    t.equal(lane.other[0], 1, 'other files (image-index.json)');
    t.expect(files['image-index.json'] !== undefined, 'image-index.json is named');
    const blobDirs = {};
    for (const rel of Object.keys(files)) if (rel.startsWith('blobs/')) { const d = rel.split('/')[1]; blobDirs[d] = (blobDirs[d] ?? 0) + 1; }
    t.expect(JSON.stringify(blobDirs) === JSON.stringify({ 'gameui.png': 77, 'script000.png': 1, 'slm.png': 199, 'sprite.png': 1263, 'xlsx.png': 1 })
      || Object.keys(blobDirs).sort().join() === 'gameui.png,script000.png,slm.png,sprite.png,xlsx.png', 'blob directories');
    ctx.lane = lane;
    ctx.blobDirs = blobDirs;
    return { lane, blobDirs };
  });

  await rep.check('inventory.git-tracked', 'git tracks exactly the files on disk (skipped without a .git)', (t) => {
    if (!fs.existsSync(path.join(ctx.root, '.git'))) { t.info('no .git: skipped'); return { skipped: true }; }
    const r = spawnSync('git', ['-C', ctx.root, 'ls-files', '-z', '--', 'public/assets5'], { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 });
    if (r.status !== 0) { t.info('git ls-files unavailable: skipped'); return { skipped: true }; }
    const tracked = new Set(r.stdout.toString('utf8').split('\0').filter(Boolean).map((p) => p.replace(/^public\/assets5\//, '')));
    const named = new Set(Object.keys(files));
    named.add('manifest.json');
    const untracked = [...named].filter((f) => !tracked.has(f));
    const stray = [...tracked].filter((f) => !named.has(f));
    for (const f of untracked.slice(0, 10)) t.fail(`on disk but not tracked by git: ${f}`);
    for (const f of stray.slice(0, 10)) t.fail(`tracked by git but not in the manifest: ${f}`);
    return { tracked: tracked.size, untracked: untracked.length, stray: stray.length };
  });
}

// ===========================================================================
// B. the manifest's own sections + the reference manifest
// ===========================================================================

async function sectionCensusAndReference(rep, ctx) {
  const m = ctx.manifest;
  if (!m) return;
  const files = m.files;
  const pinOf = (rel) => ctx.measured.get(rel) ?? files[rel];

  await rep.check('census.sections', 'manifest containers/refused/opaque/raw/counts/delivery agree with the disk and with each other', (t) => {
    t.equal(m.containers.length, 211, 'containers[] length (210 ftt + xlsx)');
    t.equal(m.counts.fttContainers, 210, 'counts.fttContainers');
    t.equal(m.counts.opaqueContainers, 1, 'counts.opaqueContainers');
    t.equal(m.counts.refused, 3, 'counts.refused');
    t.equal(m.counts.orphans, 0, 'counts.orphans');
    t.equal(m.orphans.length, 0, 'orphans[]');
    t.equal(m.counts.rawFiles, 4, 'counts.rawFiles');
    t.equal(m.counts.rawAudioFiles, ROP5_MP3_COUNT, 'counts.rawAudioFiles');
    t.expect(JSON.stringify(m.counts.nonPng) === JSON.stringify({ mp3: 4177, mp4: 1, bare: ['rList', 'ua'] }), 'counts.nonPng');
    t.equal(m.counts.imageSets, PINS.imageSets, 'counts.imageSets');
    t.equal(m.counts.stagedImages, PINS.stagedImages, 'counts.stagedImages');
    t.equal(m.counts.stagedRgbaBytes, PINS.stagedRgbaBytes, 'counts.stagedRgbaBytes');
    t.equal(m.counts.hotImages, PINS.hotFiles, 'counts.hotImages');
    t.equal(m.counts.hotRgbaBytes, PINS.hotRgbaBytes, 'counts.hotRgbaBytes');
    t.equal(m.delivery.containerDir, 'containers/', 'delivery.containerDir');
    t.equal(m.delivery.containerFiles, PINS.containerFiles, 'delivery.containerFiles');
    t.equal(m.delivery.containerBytes, PINS.containerBytes, 'delivery.containerBytes');
    t.expect(JSON.stringify(m.delivery.hotSets) === JSON.stringify([264, 506, 544, 1156, 1157, 1158, 1160]), 'delivery.hotSets');
    t.expect(JSON.stringify(m.refused.map((r) => r.name).sort()) === JSON.stringify(['ftt윤바탕15028.png', 'ftt윤바탕15038.png', 'script000.png'].sort()), 'refused names');
    t.equal(m.opaque.length, 1, 'opaque[] length');
    t.equal(m.opaque[0]?.name, 'xlsx.png', 'opaque name');
    // every containers[] row but xlsx must ship as containers/<name>; xlsx ships whole under blobs/
    let shipped = 0;
    for (const c of m.containers) {
      if (c.name === 'xlsx.png') { t.expect(files['blobs/xlsx.png/container.bin'] !== undefined, 'xlsx.png container.bin is named'); continue; }
      const rel = `containers/${c.name}`;
      if (!files[rel]) { t.fail(`containers[] names ${c.name} but ${rel} is not delivered`); continue; }
      if (files[rel].bytes !== c.entryBytes) t.fail(`${rel}: entryBytes ${c.entryBytes} != delivered ${files[rel].bytes}`);
      shipped += 1;
    }
    t.equal(shipped, 210, 'containers[] rows delivered under containers/');
    const delivered = new Set(Object.keys(files).filter((r) => r.startsWith('containers/')).map((r) => r.slice('containers/'.length)));
    for (const n of delivered) if (!m.containers.some((c) => c.name === n)) t.fail(`containers/${n} is delivered but not in containers[]`);
    // raw[] rows
    for (const r of m.raw) {
      if (r.rel.endsWith('/')) {
        const n = Object.keys(files).filter((k) => k.startsWith(r.rel)).length;
        t.equal(n, r.count, `raw ${r.rel} count`);
      } else {
        const p = pinOf(r.rel);
        if (!p) { t.fail(`raw ${r.name}: ${r.rel} not delivered`); continue; }
        t.equal(p.bytes, r.bytes, `raw ${r.rel} bytes`);
        t.equal(p.sha256, r.sha256, `raw ${r.rel} sha256`);
      }
    }
    return { containers: m.containers.length, shipped, refused: m.refused.length, raw: m.raw.length };
  });

  await rep.check('reference.accounting', 'reference/assets/rop5/manifest.json: all 4,396 entries delivered byte-exact or preserved byte-exact', (t) => {
    const refPath = path.join(ctx.root, 'reference', 'assets', 'rop5', 'manifest.json');
    const ref = JSON.parse(fs.readFileSync(refPath, 'utf8'));
    ctx.reference = ref;
    t.equal(ref.format, 'roomofprey-extracted-reference-v1', 'format');
    t.equal(ref.game, 5, 'game');
    t.equal(ref.entries.length, PINS.referenceEntries, 'entries');
    t.equal(ref.source?.container?.entry, 'assets/game/city1.offline.pack', 'source container');
    const names = new Set();
    const cls = { audio: 0, containers: 0, blobs: 0, fonts: 0, referenceOnly: 0 };
    const referenceOnly = [];
    ref.entries.forEach((e, i) => {
      if (e.index !== i) t.fail(`entry ${i}: index ${e.index}`);
      if (names.has(e.name)) t.fail(`duplicate entry name ${e.name}`);
      names.add(e.name);
      if (Buffer.from(e.name, 'utf8').toString('hex') !== e.nameHex && !e.name.startsWith('assets/')) t.fail(`entry ${i} nameHex mismatch for ${e.name}`);
      let got;
      if (e.path.startsWith('public/assets5/')) {
        const rel = e.path.slice('public/assets5/'.length);
        got = pinOf(rel);
        if (!got) { t.fail(`${e.name}: ${e.path} is not delivered`); return; }
        const top = rel.split('/')[0];
        cls[top === 'audio' ? 'audio' : top === 'containers' ? 'containers' : top === 'blobs' ? 'blobs' : 'fonts'] += 1;
      } else if (e.path.startsWith('reference/assets/rop5/files/')) {
        const full = path.join(ctx.root, e.path);
        if (!fs.existsSync(full)) { t.fail(`${e.name}: ${e.path} missing`); return; }
        const buf = fs.readFileSync(full);
        got = { bytes: buf.length, sha256: sha256(buf) };
        cls.referenceOnly += 1;
        referenceOnly.push({ name: e.name, path: e.path, bytes: buf.length, sha256: got.sha256 });
      } else { t.fail(`${e.name}: unexpected path root ${e.path}`); return; }
      if (got.bytes !== e.bytes) t.fail(`${e.name}: ${got.bytes} B vs reference ${e.bytes} B`);
      if (got.sha256 !== e.sha256) t.fail(`${e.name}: sha256 ${got.sha256} != reference ${e.sha256}`);
    });
    t.equal(cls.audio, PINS.audioFiles, 'audio entries delivered');
    t.equal(cls.containers, PINS.containerFiles, 'container entries delivered as-is');
    t.equal(cls.blobs, 2, 'xlsx + script000 delivered whole under blobs/');
    t.equal(cls.fonts, 2, 'APK fonts delivered');
    t.equal(cls.referenceOnly, 5, 'reference-only entries');
    t.equal(cls.audio + cls.containers + cls.blobs + cls.referenceOnly, PINS.referencePackEntries, 'pack entries = delivered + reference-only');
    t.expect(JSON.stringify(referenceOnly.map((r) => r.name).sort()) === JSON.stringify(['ftt윤바탕15028.png', 'ftt윤바탕15038.png', 'rList', 'splash.mp4', 'ua'].sort()), 'reference-only names');
    ctx.referenceOnly = referenceOnly;
    t.count('referenceEntries', ref.entries.length);
    return { classes: cls, referenceOnly };
  });

  await rep.check('reference.runtime-equals-manifest', 'reference runtime.files == manifest.files + manifest.json (names, sizes, sha256)', (t) => {
    const rt = ctx.reference.runtime;
    t.equal(rt.root, 'public/assets5', 'runtime.root');
    const want = { ...files, 'manifest.json': { bytes: ctx.manifestBytes, sha256: ctx.manifestSha } };
    const a = Object.keys(want).sort();
    const b = Object.keys(rt.files).sort();
    t.equal(a.length, b.length, 'runtime file count');
    let diff = 0;
    for (const k of a) {
      const r = rt.files[k];
      if (!r) { diff += 1; t.fail(`runtime.files lacks ${k}`); continue; }
      if (r.bytes !== want[k].bytes || r.sha256 !== want[k].sha256) { diff += 1; t.fail(`runtime.files ${k} pin differs`); }
    }
    for (const k of b) if (!want[k]) t.fail(`runtime.files names ${k} which the manifest does not`);
    return { files: a.length, diff };
  });
}

// ===========================================================================
// C. derived data re-derived from the shipped containers
// ===========================================================================

async function sectionDerived(rep, ctx) {
  const m = ctx.manifest;
  if (!m) return;
  const files = m.files;
  const parsedByName = new Map();
  ctx.parsed = parsedByName;

  await rep.check('containers.parse-and-census', 'all 210 shipped containers + xlsx re-parse and match the manifest containers[] census', (t) => {
    let leaves = 0;
    let decodedBytes = 0;
    for (const c of m.containers) {
      const rel = c.name === 'xlsx.png' ? 'blobs/xlsx.png/container.bin' : `containers/${c.name}`;
      if (!files[rel]) { t.fail(`${c.name}: ${rel} not delivered`); continue; }
      const bytes = u8(ctx.read(rel));
      let parsed;
      try { parsed = parseFttContainer(bytes, { name: c.name }); } catch (e) { t.fail(`${c.name}: ${e.message}`); continue; }
      const lv = fileLeaves(parsed.entries);
      parsedByName.set(c.name, { bytes, parsed, leaves: lv });
      leaves += lv.length;
      t.equal(bytes.length, c.entryBytes, `${c.name} entryBytes`);
      t.equal(hex8(parsed.header.magic), c.magic, `${c.name} magic`);
      t.equal(hex8(parsed.header.variant), c.variant, `${c.name} variant`);
      t.equal(parsed.entries.length, c.rootChildren, `${c.name} rootChildren`);
      t.equal(parsed.header.totalSize, bytes.length, `${c.name} header totalSize`);
      if (c.name !== 'xlsx.png') {
        t.equal(lv.length, c.fileChildren, `${c.name} fileChildren`);
        const sum = lv.reduce((a, e) => a + e.file.outSize, 0);
        t.equal(sum, c.decodedBytes, `${c.name} decodedBytes (sum of outSize)`);
        decodedBytes += sum;
      }
    }
    t.equal(parsedByName.size, 211, 'containers parsed');
    t.count('containerLeaves', leaves);
    return { parsed: parsedByName.size, fileLeaves: leaves, decodedBytes };
  });

  await rep.check('containers.exact-eof', 'every non-xlsx file leaf: tiled span == worker read (no unaccounted bytes), read stays in-file', (t) => {
    let n = 0;
    for (const [name, c] of parsedByName) {
      if (name === 'xlsx.png') continue;
      for (const e of c.leaves) {
        n += 1;
        const need = workerNeed(e.file);
        if (need !== e.file.bodyBytes) t.fail(`${name} ${e.path}: span ${e.file.bodyBytes} != worker read ${need}`);
        if (e.file.payloadAt + need > c.bytes.length) t.fail(`${name} ${e.path}: read overruns the container`);
      }
    }
    // xlsx divergences recomputed and compared with the recorded opaque[] census
    const x = parsedByName.get('xlsx.png');
    const recomputed = [];
    for (const e of x?.leaves ?? []) {
      const need = workerNeed(e.file);
      if (e.file.bodyBytes !== need) recomputed.push({ path: e.path, offset: e.offset, span: e.file.bodyBytes, workerRead: need, inFile: e.file.payloadAt + need <= x.bytes.length });
    }
    t.expect(JSON.stringify(recomputed) === JSON.stringify(m.opaque[0].diverged), 'xlsx span/read divergences equal manifest.opaque[0].diverged');
    ctx.xlsxDiverged = recomputed;
    t.count('exactEofLeaves', n);
    return { leavesChecked: n, xlsxDiverged: recomputed.length, xlsxOverrunsEof: recomputed.filter((d) => !d.inFile).length };
  });

  // ---- image index ---------------------------------------------------------
  await rep.check('index.rederive', 'image.png index re-derived == image-index.json; 2,051 sets / 8,227 images / RGBA total match', (t) => {
    const holder = parsedByName.get('image.png');
    const kid = (p) => holder.leaves.find((e) => e.path === p);
    const mappings = parseImageMappings(decodeFttEntry(holder.bytes, kid('/0'), { name: 'image.png' }).data);
    const { sets } = parseImageInfos(decodeFttEntry(holder.bytes, kid('/1'), { name: 'image.png' }).data, mappings.count);
    t.equal(mappings.count, PINS.imageSets, 'mapping count');
    t.equal(sets.length, PINS.imageSets, 'info sets');
    const idx = JSON.parse(ctx.read('image-index.json').toString('utf8'));
    t.equal(idx.kind, 'rop5.imageIndex', 'image-index kind');
    t.equal(idx.setCount, PINS.imageSets, 'image-index setCount');
    t.expect(JSON.stringify(idx.array1) === JSON.stringify(mappings.array1), 'array1');
    t.expect(JSON.stringify(idx.array2) === JSON.stringify(mappings.array2), 'array2');
    t.equal(idx.sets.length, sets.length, 'image-index sets length');
    const placedOf = new Map(); // set -> Set(img)
    const sizeOf = new Map(); // `${set}/${img}` -> {w,h}
    const srcFiles = new Set();
    let placements = 0;
    let rgba = 0;
    let orphans = 0;
    for (const s of sets) {
      const src = setPixelSource(mappings, s.index);
      const ent = idx.sets[s.index];
      if (!ent || ent.index !== s.index || ent.countA !== s.countA || ent.countB !== s.countB || ent.countC !== s.countC
        || ent.src.file !== src.file || ent.src.sub !== src.sub) { t.fail(`image-index set ${s.index} differs from the re-derived record`); continue; }
      srcFiles.add(src.file);
      const holderOf = parsedByName.get(src.file);
      if (!holderOf || !files[`containers/${src.file}`]) { t.fail(`set ${s.index}: container ${src.file} is not delivered`); continue; }
      const child = holderOf.leaves.find((e) => e.path === `/${src.sub}`);
      if (!child) { t.fail(`set ${s.index}: ${src.file} has no file child /${src.sub}`); continue; }
      let split;
      try { split = splitSetPixels(s, child.file.outSize); } catch (e) { t.fail(`set ${s.index}: ${e.message}`); continue; }
      orphans += split.orphans.length;
      placedOf.set(s.index, new Set(split.placements.map((p) => p.imageIndex)));
      for (const p of split.placements) {
        const im = s.images[p.imageIndex];
        placements += 1;
        rgba += im.w * im.h * 4;
        sizeOf.set(`${s.index}/${p.imageIndex}`, { w: im.w, h: im.h });
      }
    }
    t.equal(placements, PINS.stagedImages, 'placed images');
    t.equal(rgba, PINS.stagedRgbaBytes, 'RGBA bytes');
    t.equal(orphans, 0, 'orphan images');
    const imageContainers = m.containers.filter((c) => c.name === 'image.png' || /^image\d+\.png$/.test(c.name)).map((c) => c.name);
    const unused = imageContainers.filter((n) => n !== 'image.png' && !srcFiles.has(n));
    for (const n of unused) t.fail(`image container ${n} is delivered but no set maps to it`);
    ctx.index = { sets, mappings, placedOf, sizeOf, imageSetCount: sets.length };
    t.count('imageSets', sets.length);
    t.count('stagedImages', placements);
    return { sets: sets.length, placements, rgbaBytes: rgba, containersUsed: srcFiles.size, imageContainers: imageContainers.length, orphans };
  });

  await rep.check('hot.json', 'the 72 hot-set JSONs are exactly the hot sets\' placed images, dims agree with the index', (t) => {
    if (!ctx.index) { t.fail('no index'); return; }
    const hot = new Set(m.delivery.hotSets);
    const want = new Set();
    let rgba = 0;
    for (const s of hot) {
      const placed = ctx.index.placedOf.get(s);
      if (!placed) { t.fail(`hot set ${s} is not in the index`); continue; }
      for (const img of placed) {
        want.add(`images/set${String(s).padStart(4, '0')}_img${String(img).padStart(2, '0')}.json`);
        const sz = ctx.index.sizeOf.get(`${s}/${img}`);
        rgba += sz.w * sz.h * 4;
      }
    }
    const have = new Set(Object.keys(files).filter((r) => r.startsWith('images/')));
    for (const w of want) if (!have.has(w)) t.fail(`hot image ${w} is missing`);
    for (const h of have) if (!want.has(h)) t.fail(`${h} is not part of any hot set`);
    t.equal(want.size, PINS.hotFiles, 'hot image count');
    t.equal(rgba, PINS.hotRgbaBytes, 'hot RGBA bytes');
    let dimBad = 0;
    for (const rel of have) {
      const doc = JSON.parse(ctx.read(rel).toString('utf8'));
      const sz = ctx.index.sizeOf.get(`${doc.set}/${doc.index}`);
      if (doc.kind !== 'rop5.image' || !sz || sz.w !== doc.w || sz.h !== doc.h) { dimBad += 1; t.fail(`${rel}: header differs from the index (${doc.w}x${doc.h})`); continue; }
      if (Buffer.from(doc.rgba, 'base64').length !== doc.w * doc.h * 4) { dimBad += 1; t.fail(`${rel}: rgba length != w*h*4`); }
    }
    return { hotSets: [...hot], images: want.size, rgbaBytes: rgba, dimBad };
  });

  await rep.check('blobs.children-complete', 'blobs/{gameui,slm,sprite} == every file child of the shipped container, byte-equal to its decode', (t) => {
    const out = {};
    for (const name of ['gameui.png', 'slm.png', 'sprite.png']) {
      const holder = parsedByName.get(name);
      const expectRel = new Map();
      for (const e of holder.leaves) expectRel.set(`blobs/${name}/${blobNameOfPath(e.path)}`, e);
      const have = Object.keys(files).filter((r) => r.startsWith(`blobs/${name}/`));
      t.equal(have.length, expectRel.size, `${name} blob count`);
      let equal = 0;
      for (const [rel, e] of expectRel) {
        if (!files[rel]) { t.fail(`${rel}: a file child of ${name} has no blob`); continue; }
        const dec = decodeFttEntry(holder.bytes, e, { name });
        const onDisk = ctx.measured.get(rel) ?? files[rel]; // the measured bytes, not just the manifest's claim
        if (dec.data.length !== onDisk.bytes || sha256(dec.data) !== onDisk.sha256) { t.fail(`${rel} != decode of ${name} ${e.path}`); continue; }
        equal += 1;
      }
      for (const rel of have) if (!expectRel.has(rel)) t.fail(`${rel} is not a child of ${name}`);
      out[name] = { children: expectRel.size, byteEqual: equal };
    }
    return out;
  });

  if (ctx.deep) {
    await rep.check('containers.deep-decode', '(--deep) every file leaf of every image container LZMA-decodes to its recorded size with a valid checksum', (t) => {
      let n = 0;
      let bytes = 0;
      for (const [name, c] of parsedByName) {
        if (name === 'xlsx.png') continue;
        for (const e of c.leaves) {
          try {
            const d = decodeFttEntry(c.bytes, e, { name });
            if (d.data.length !== e.file.outSize) t.fail(`${name} ${e.path}: decoded ${d.data.length} != outSize ${e.file.outSize}`);
            n += 1;
            bytes += d.data.length;
          } catch (err) { t.fail(`${name} ${e.path}: ${err.message}`); }
        }
      }
      return { leavesDecoded: n, decodedBytes: bytes };
    });
  }

  // ---- script + tables -----------------------------------------------------
  await rep.check('script.decode', 'blobs/script000.png/container.bin decodes: 216 chunks / 23,754 blocks / 193,004 commands', (t) => {
    const bytes = u8(ctx.read('blobs/script000.png/container.bin'));
    t.equal(bytes.length, ROP5_SCRIPT_BYTES, 'script000 bytes');
    const dec = decodeRoP5File(bytes, { decompress: (payload) => decompressLzmaAlone(payload) });
    t.equal(dec.file.count, ROP5_SCRIPT_CHUNKS, 'chunks');
    let blocks = 0;
    let commands = 0;
    for (const c of dec.chunks) { blocks += c.blocks.length; for (const b of c.blocks) commands += b.commands.length; }
    t.equal(blocks, ROP5_SCRIPT_BLOCKS, 'blocks');
    t.equal(commands, ROP5_SCRIPT_COMMANDS, 'commands');
    ctx.script = dec;
    return { chunks: dec.file.count, blocks, commands };
  });

  await rep.check('tables.parse', 'blobs/xlsx.png/container.bin parses: 41 sets, SOUND 4,177 rows', (t) => {
    const bytes = u8(ctx.read('blobs/xlsx.png/container.bin'));
    t.equal(bytes.length, ROP5_XLSX_BYTES, 'xlsx bytes');
    const tables = parseRoP5Tables(bytes);
    t.equal(tables.setCount, ROP5_XLSX_SET_COUNT, 'setCount');
    t.equal(tables.sheets.SET_01.count, ROP5_SOUND_ROWS, 'SOUND rows');
    ctx.tables = tables;
    return { sets: tables.setCount, soundRows: tables.sheets.SET_01.count, poolBytes: tables.pool.length };
  });

  // ---- audio ----------------------------------------------------------------
  await rep.check('audio.bijection', 'SOUND sheet names == audio/*.mp3 exactly (referenced-absent 0, present-unreferenced 0)', (t) => {
    if (!ctx.tables) { t.fail('no tables'); return; }
    const names = [];
    const sheet = ctx.tables.sheets.SET_01;
    for (let i = 0; i < sheet.count; i += 1) names.push(getRoP5SoundFileName(ctx.tables, i));
    const uniq = new Set(names);
    t.equal(uniq.size, names.length, 'sound names are unique per id');
    const disk = new Set(Object.keys(files).filter((r) => r.startsWith('audio/')).map((r) => r.slice('audio/'.length)));
    const referencedAbsent = [...uniq].filter((n) => !disk.has(n));
    const presentUnreferenced = [...disk].filter((n) => !uniq.has(n));
    for (const n of referencedAbsent.slice(0, 20)) t.fail(`SOUND names ${n} but audio/${n} is absent`);
    for (const n of presentUnreferenced.slice(0, 20)) t.fail(`audio/${n} is present but no SOUND row names it`);
    t.expect(names.every((n) => /^[A-Za-z0-9]+\.mp3$/.test(n)), 'every name is a plain [A-Za-z0-9]+.mp3');
    ctx.soundNames = names;
    t.count('audioReferencedAbsent', referencedAbsent.length);
    t.count('audioPresentUnreferenced', presentUnreferenced.length);
    return { soundRows: names.length, audioFiles: disk.size, referencedAbsent: referencedAbsent.length, presentUnreferenced: presentUnreferenced.length };
  });

  await rep.check('audio.mp3-frames', 'every delivered mp3 opens with a valid MPEG audio frame (header probe of the first 8 KiB, scripts/rop5-pack.mjs inventoryMp3)', (t) => {
    const names = Object.keys(files).filter((r) => r.startsWith('audio/'));
    let ok = 0;
    let secondUnsync = 0;
    let id3 = 0;
    let pad = 0;
    let bytes = 0;
    const rates = {};
    for (const rel of names) {
      const fd = fs.openSync(path.join(ctx.A, rel), 'r');
      const head = Buffer.alloc(8192);
      const n = fs.readSync(fd, head, 0, 8192, 0);
      fs.closeSync(fd);
      const inv = inventoryMp3(head.subarray(0, n), files[rel].bytes);
      if (!inv.ok) { t.fail(`${rel}: no MPEG audio frame in the first ${n} bytes`); continue; }
      ok += 1;
      bytes += files[rel].bytes;
      if (!inv.secondFrameSync) secondUnsync += 1;
      if (inv.id3v2) id3 += 1;
      if (inv.leadingPad > 0) pad += 1;
      rates[inv.sampleRate] = (rates[inv.sampleRate] ?? 0) + 1;
    }
    t.equal(ok, PINS.audioFiles, 'mp3 files with a valid first frame');
    if (secondUnsync > 0) t.info(`${secondUnsync} files have no frame at the computed second-frame offset (VBR/odd headers; informational)`);
    return { files: names.length, validFirstFrame: ok, id3v2: id3, leadingPad: pad, secondFrameUnsync: secondUnsync, sampleRates: rates, bytes };
  });

  // ---- fonts ----------------------------------------------------------------
  await rep.check('fonts.truetype', 'fonts/NanumGothic.ttf + fonts/yba.ttf are TrueType with the tables the port reads', (t) => {
    const out = {};
    for (const [rel, family] of [['fonts/NanumGothic.ttf', 'NanumGothic'], ['fonts/yba.ttf', 'YBatang150']]) {
      const f = parseSfnt(ctx.read(rel));
      for (const need of ['cmap', 'head', 'hhea', 'hmtx', 'glyf', 'name']) t.expect(f.tables.has(need), `${rel} has '${need}'`);
      t.expect(f.names.includes(family), `${rel} name table carries '${family}' (got ${f.names.slice(0, 3).join('|')})`);
      out[rel] = { upem: f.upem, glyphsWithMetrics: f.advances.length, families: f.names.slice(0, 4) };
      ctx.fonts = ctx.fonts ?? {};
      ctx.fonts[rel] = f;
    }
    t.expect(ctx.fonts['fonts/yba.ttf'].names.includes('윤바탕150'), 'yba.ttf carries the Korean family name 윤바탕150');
    for (const f of ROP5_TITLE_FONTS) t.expect(files[f.file] !== undefined, `ROP5_TITLE_FONTS ${f.file} is delivered`);
    return out;
  });
}

// ---------------------------------------------------------------------------
// TrueType helpers (cmap format 4/12 + hmtx only; enough to read advances)
// ---------------------------------------------------------------------------

function parseSfnt(buf) {
  const b = buf;
  if (b.readUInt32BE(0) !== 0x00010000) throw new Error('not a TrueType sfnt');
  const n = b.readUInt16BE(4);
  const tables = new Map();
  for (let i = 0; i < n; i += 1) {
    const at = 12 + i * 16;
    tables.set(b.subarray(at, at + 4).toString('latin1'), { off: b.readUInt32BE(at + 8), len: b.readUInt32BE(at + 12) });
  }
  const head = tables.get('head').off;
  const upem = b.readUInt16BE(head + 18);
  const hhea = tables.get('hhea').off;
  const numH = b.readUInt16BE(hhea + 34);
  const hm = tables.get('hmtx').off;
  const advances = [];
  for (let i = 0; i < numH; i += 1) advances.push(b.readUInt16BE(hm + i * 4));
  // name table
  const names = [];
  const nm = tables.get('name').off;
  const cnt = b.readUInt16BE(nm + 2);
  const so = b.readUInt16BE(nm + 4);
  for (let i = 0; i < cnt; i += 1) {
    const r = nm + 6 + i * 12;
    const plat = b.readUInt16BE(r);
    const nid = b.readUInt16BE(r + 6);
    const len = b.readUInt16BE(r + 8);
    const off = b.readUInt16BE(r + 10);
    if (nid !== 1) continue;
    const raw = b.subarray(nm + so + off, nm + so + off + len);
    let s;
    if (plat === 3 || plat === 0) { s = ''; for (let k = 0; k + 1 < raw.length; k += 2) s += String.fromCharCode(raw.readUInt16BE(k)); } else s = raw.toString('latin1');
    if (!names.includes(s)) names.push(s);
  }
  // cmap (3,1) format 4
  const cm = tables.get('cmap').off;
  const nt = b.readUInt16BE(cm + 2);
  let sub = -1;
  for (let i = 0; i < nt; i += 1) {
    const p = b.readUInt16BE(cm + 4 + i * 8);
    const e = b.readUInt16BE(cm + 6 + i * 8);
    const o = b.readUInt32BE(cm + 8 + i * 8);
    if (p === 3 && e === 1 && b.readUInt16BE(cm + o) === 4) sub = cm + o;
  }
  let glyphOf = () => 0;
  if (sub >= 0) {
    const seg = b.readUInt16BE(sub + 6) / 2;
    const endAt = sub + 14;
    const startAt = endAt + seg * 2 + 2;
    const deltaAt = startAt + seg * 2;
    const rangeAt = deltaAt + seg * 2;
    glyphOf = (c) => {
      for (let k = 0; k < seg; k += 1) {
        if (c <= b.readUInt16BE(endAt + k * 2)) {
          const st = b.readUInt16BE(startAt + k * 2);
          if (c < st) return 0;
          const ro = b.readUInt16BE(rangeAt + k * 2);
          const delta = b.readInt16BE(deltaAt + k * 2);
          if (ro === 0) return (c + delta) & 0xffff;
          const g = b.readUInt16BE(rangeAt + k * 2 + ro + (c - st) * 2);
          return g === 0 ? 0 : (g + delta) & 0xffff;
        }
      }
      return 0;
    };
  }
  return { tables: new Set(tables.keys()), upem, advances, names, glyphOf };
}

// ===========================================================================
// D. closure: every id the data can name resolves
// ===========================================================================

const dv = (u) => new DataView(u.buffer, u.byteOffset, u.byteLength);

async function sectionClosure(rep, ctx) {
  const m = ctx.manifest;
  if (!m || !ctx.index || !ctx.tables) return;
  const files = m.files;
  const { placedOf } = ctx.index;
  const imageOk = (set, img) => placedOf.get(set)?.has(img) === true;
  const sprites = new Map();
  const spriteDataCount = (set) => sprites.get(set)?.spriteDatas.length ?? 0;
  const refs = { spriteSets: new Map(), imageSets: new Map(), maps: new Map(), sounds: new Map() };
  const bump = (map, id, why) => { const e = map.get(id) ?? {}; e[why] = (e[why] ?? 0) + 1; map.set(id, e); };
  ctx.refs = refs;
  const blob = (rel) => u8(ctx.read(rel));

  await rep.check('closure.sprites', 'all 1,262 sprite sets parse; every frame part resolves to a placed image; cut/link indices in range', (t) => {
    const ids = Object.keys(files).filter((r) => /^blobs\/sprite\.png\/1_\d+\.bin$/.test(r)).map((r) => Number(r.match(/1_(\d+)\.bin$/)[1])).sort((a, b) => a - b);
    t.equal(ids.length, PINS.spriteSets, 'sprite blob count');
    t.expect(ids[0] === 0 && ids.at(-1) === ids.length - 1, 'sprite set ids are the dense range 0..N-1');
    let parts = 0;
    let partsBad = 0;
    let cuts = 0;
    let cutsBad = 0;
    let links = 0;
    let linksBad = 0;
    const imageSetsUsed = new Set();
    const emptySets = [];
    for (const id of ids) {
      let p;
      try { p = parseRoP5SpriteSet(blob(`blobs/sprite.png/1_${id}.bin`), id, id === 969 ? { allowTrailing: true } : undefined); } catch (e) { t.fail(`sprite ${id}: ${e.message}`); continue; }
      sprites.set(id, p);
      if (p.spriteDatas.length === 0) emptySets.push(id);
      if (p.header.setNo !== id) t.fail(`sprite ${id}: header.setNo ${p.header.setNo}`);
      const is = p.header.imageSetNo;
      if (!placedOf.has(is)) { t.fail(`sprite ${id}: imageSetNo ${is} is not an image set`); continue; }
      imageSetsUsed.add(is);
      bump(refs.imageSets, is, 'sprite');
      for (const f of p.frames) {
        for (const part of f.parts) {
          parts += 1;
          if (!imageOk(is, part.image)) { partsBad += 1; if (partsBad <= 20) t.fail(`sprite ${id} frame ${f.index}: part image ${part.image} not placed in image set ${is}`); }
          if (part.link > 0) { links += 1; if (part.link > p.links.length) { linksBad += 1; t.fail(`sprite ${id} frame ${f.index}: part link ${part.link} > ${p.links.length}`); } }
        }
        if (f.linkIdx > 0) { links += 1; if (f.linkIdx > p.links.length) { linksBad += 1; t.fail(`sprite ${id} frame ${f.index}: frame link ${f.linkIdx} > ${p.links.length}`); } }
      }
      for (const d of p.spriteDatas) {
        for (const c of d.cuts) {
          cuts += 1;
          if (c.frame >= p.frames.length) { cutsBad += 1; t.fail(`sprite ${id} data ${d.index}: cut frame ${c.frame} >= ${p.frames.length}`); }
          if (c.link > 0) { links += 1; if (c.link > p.links.length) { linksBad += 1; t.fail(`sprite ${id}: cut link ${c.link} > ${p.links.length}`); } }
        }
      }
    }
    t.equal(partsBad, 0, 'unresolved frame parts');
    t.count('spriteParts', parts);
    t.info(`${emptySets.length} sprite sets carry no sprite-data record (placeholders in the pack's own blobs, byte-equal to the decode; nothing to resolve)`);
    return { sprites: sprites.size, frameParts: parts, partsUnresolved: partsBad, cuts, cutsBad, links, linksBad, imageSetsReferenced: imageSetsUsed.size, emptySpriteSets: emptySets.length };
  });

  await rep.check('closure.forms', 'gameui info + all 76 forms parse; every Sprite control resolves to a sprite set + data index', (t) => {
    const info = blob('blobs/gameui.png/0.bin');
    const count = dv(info).getUint32(0, true);
    const ids = Object.keys(files).filter((r) => /^blobs\/gameui\.png\/1_\d+\.bin$/.test(r)).map((r) => Number(r.match(/1_(\d+)\.bin$/)[1])).sort((a, b) => a - b);
    t.equal(count, PINS.forms, 'gameui info form count');
    t.equal(ids.length, count, 'form blobs == info count');
    t.expect(ids.every((v, i) => v === i), 'form blob ids are dense 0..N-1');
    t.expect(ids.includes(ROP5_INTRO_FORM_INDEX), `intro form blob 1_${ROP5_INTRO_FORM_INDEX} present (ROP5_INTRO_FORM_INDEX)`);
    const kinds = {};
    let spriteRefs = 0;
    let bad = 0;
    const walk = (c, formIndex) => {
      kinds[c.kindName] = (kinds[c.kindName] ?? 0) + 1;
      const tl = c.tail;
      if (c.kind === 3) {
        spriteRefs += 1;
        bump(refs.spriteSets, tl.spriteSetId, 'form');
        if (tl.spriteSetId < 0 || !sprites.has(tl.spriteSetId) || tl.spriteIndex >= spriteDataCount(tl.spriteSetId)) { bad += 1; t.fail(`form ${formIndex}: sprite control set ${tl.spriteSetId} data ${tl.spriteIndex} unresolved`); }
      } else if (c.kind === 0 || c.kind === 12) {
        if (tl.imageIndex >= 0 && !imageOk(tl.imageSetId, tl.imageIndex)) { bad += 1; t.fail(`form ${formIndex}: image control set ${tl.imageSetId} img ${tl.imageIndex} unresolved`); }
      } else if (c.kind === 4) {
        if (tl.buttonMode === 2 && tl.buttonSpriteSetId >= 0 && !sprites.has(tl.buttonSpriteSetId)) { bad += 1; t.fail(`form ${formIndex}: button sprite set ${tl.buttonSpriteSetId} unresolved`); }
      }
      c.children.forEach((ch) => walk(ch, formIndex));
    };
    for (const id of ids) parseRoP5Form(blob(`blobs/gameui.png/1_${id}.bin`), { formIndex: id }).children.forEach((c) => walk(c, id));
    t.equal(bad, 0, 'unresolved form controls');
    return { forms: ids.length, controlKinds: kinds, spriteControls: spriteRefs, unresolved: bad };
  });

  await rep.check('closure.slm', 'slm index + all 198 map records parse; every sprite/image element resolves', (t) => {
    const idx = parseRoP5SlmIndex(blob('blobs/slm.png/0.bin'));
    t.equal(idx.count, PINS.maps, 'slm index count');
    t.expect(idx.ids.every((v, i) => v === i), 'slm map ids are the identity 0..197');
    let spriteEls = 0;
    let imageEls = 0;
    let bad = 0;
    for (let slot = 0; slot < idx.count; slot += 1) {
      const rel = `blobs/slm.png/1_${slot}.bin`;
      if (!files[rel]) { t.fail(`map ${slot}: ${rel} is not delivered`); continue; }
      const bytes = blob(rel);
      const rec = parseRoP5SlmRecord(bytes);
      if (rec.slot !== slot) t.fail(`map ${slot}: header slot ${rec.slot}`);
      const field = parseRoP5Field(bytes);
      for (const e of field.elements) {
        if (e.kind === 'sprite' && e.setNo >= 0) {
          spriteEls += 1;
          bump(refs.spriteSets, e.setNo, 'slm');
          if (!sprites.has(e.setNo) || e.motion >= spriteDataCount(e.setNo)) { bad += 1; t.fail(`map ${slot} element ${e.index}: sprite set ${e.setNo} motion ${e.motion} unresolved`); }
        } else if (e.kind === 'image' && e.setNo >= 0 && e.imgNo >= 0) {
          imageEls += 1;
          bump(refs.imageSets, e.setNo, 'slm');
          if (!imageOk(e.setNo, e.imgNo)) { bad += 1; t.fail(`map ${slot} element ${e.index}: image ${e.setNo}/${e.imgNo} unresolved`); }
        }
      }
    }
    t.equal(bad, 0, 'unresolved slm elements');
    return { maps: idx.count, spriteElements: spriteEls, imageElements: imageEls, unresolved: bad };
  });

  // ---- table-driven art slots -------------------------------------------------
  const tbl = ctx.tables;
  const sheet = (n) => tbl.sheets[`SET_${String(n).padStart(2, '0')}`];
  const rowView = (s) => dv(s.rows);
  const spriteSetOk = (set, motion, why, t, extra = '') => {
    bump(refs.spriteSets, set, why);
    if (!sprites.has(set)) { t.fail(`${why}: sprite set ${set} is not delivered${extra}`); return false; }
    if (motion !== undefined && motion >= 0 && motion >= spriteDataCount(set)) { t.fail(`${why}: sprite set ${set} has no data ${motion} (${spriteDataCount(set)})${extra}`); return false; }
    return true;
  };

  await rep.check('closure.tables', 'xlsx-driven art slots resolve: CHARACTER sprite/cut-in art, TALK_MOTION, SET_40 row 0, SET_22 close-ups, SET_25 clue icons, SET_14 world map', (t) => {
    const out = {};
    // CHARACTER (SET_06): u16@0x22 = sprite set; i16@0x28+2*style = cut-in art image set (img 0)
    const ch = sheet(6);
    const cv = rowView(ch);
    let charSprites = 0;
    let cutArt = 0;
    const tm = sheet(20);
    let talkActions = 0;
    const noSpriteChars = [];
    const emptySpriteChars = [];
    for (let c = 0; c < ch.count; c += 1) {
      const set = cv.getUint16(c * ch.stride + 0x22, true);
      if (set === 0xffff) noSpriteChars.push(c); // s16 -1: the engine's SetSprite(-1) draws nothing
      else if (spriteSetOk(set, undefined, 'char', t, ` (CHARACTER row ${c})`)) {
        charSprites += 1;
        if (spriteDataCount(set) === 0) emptySpriteChars.push(c);
      }
      for (let style = 0; style < 4; style += 1) {
        const art = cv.getInt16(c * ch.stride + 0x28 + style * 2, true);
        if (art < 0) continue;
        cutArt += 1;
        bump(refs.imageSets, art, 'cutin-art');
        if (!imageOk(art, 0)) t.fail(`CHARACTER row ${c} style ${style}: cut-in art image set ${art} img 0 unresolved`);
      }
      // TALK_MOTION row c: s8[mot] -> sprite data index of the character's sprite set
      if (c < tm.count && set !== 0xffff && spriteDataCount(set) > 0) {
        for (let mot = 0; mot < 34; mot += 1) {
          const a = dv(tm.rows).getInt8(c * tm.stride + mot);
          if (a < 0) continue;
          talkActions += 1;
          if (a >= spriteDataCount(set)) t.fail(`TALK_MOTION row ${c} mot ${mot}: data ${a} >= ${spriteDataCount(set)} in sprite set ${set}`);
        }
      }
    }
    out.characters = { rows: ch.count, spriteSetsResolved: charSprites, rowsWithoutSpriteSet: noSpriteChars, rowsWithEmptySpriteSet: emptySpriteChars, cutInArtImages: cutArt, talkMotionActions: talkActions };
    ctx.noSpriteChars = new Set(noSpriteChars);
    ctx.emptySpriteChars = new Set(emptySpriteChars);
    t.equal(ch.count, PINS.characters, 'CHARACTER rows');

    // SET_40 row 0 (parameter block): every (offset, kind) the port reads
    const s40 = sheet(40);
    const sv = rowView(s40);
    const slot = (off, why, motionOff) => {
      const set = sv.getUint16(off, true);
      const mot = motionOff === undefined ? undefined : sv.getUint16(motionOff, true);
      return spriteSetOk(set, mot, why, t, ` (SET_40+0x${off.toString(16)})`);
    };
    let s40ok = 0;
    const marker = sv.getUint16(0xc, true);
    if (spriteSetOk(marker, sv.getUint16(0xa, true), 'marker', t, ' (SET_40+0xc/+0xa)')) s40ok += 1;
    if (spriteSetOk(marker, sv.getUint16(0xe, true), 'marker', t, ' (SET_40+0xc/+0xe)')) s40ok += 1;
    for (const [off, why] of [[0x24, 'fight'], [0x28, 'fight']]) if (slot(off, why)) s40ok += 1;
    for (const off of [0x38, 0x3c, 0x40, 0x44]) {
      if (slot(off, 'cutin-sprite')) s40ok += 1;
    }
    for (const mo of [0x4a, 0x4e, 0x52, 0x56]) {
      const mot = sv.getUint16(mo, true);
      for (const off of [0x38, 0x3c, 0x40, 0x44]) if (mot >= spriteDataCount(sv.getUint16(off, true))) t.fail(`cut-in motion ${mot} (SET_40+0x${mo.toString(16)}) exceeds sprite set ${sv.getUint16(off, true)}`);
    }
    if (slot(0x58, 'closeup-sprite')) s40ok += 1;
    for (const off of [0x68, 0x6c]) if (slot(off, 'dead-screen')) s40ok += 1;
    const deadBase = sv.getInt16(0x64, true);
    // QTE art records: 26 x (u16 set, u16 motion) from +0x680
    let qte = 0;
    for (let i = 0; i < 26; i += 1) {
      const set = sv.getUint16(0x680 + i * 4, true);
      const mot = sv.getUint16(0x680 + i * 4 + 2, true);
      bump(refs.spriteSets, set, 'qte');
      if (!sprites.has(set) || mot >= spriteDataCount(set)) t.fail(`QTE art record ${i}: sprite set ${set} motion ${mot} unresolved`); else qte += 1;
    }
    out.set40 = { row0Bytes: s40.stride, slotsResolved: s40ok, qteRecords: qte, deadScreenBase: deadBase };

    // SET_22: u16@row*4 = close-up art image set (img 0), 0xffff = none
    const cl = sheet(22);
    const clv = rowView(cl);
    let closeups = 0;
    for (let r = 0; r < cl.count; r += 1) {
      const set = clv.getUint16(r * cl.stride, true);
      if (set === 0xffff) continue;
      closeups += 1;
      bump(refs.imageSets, set, 'closeup-art');
      if (!imageOk(set, 0)) t.fail(`SET_22 row ${r}: close-up art image set ${set} img 0 unresolved`);
    }
    out.closeups = { rows: cl.count, withArt: closeups };

    // SET_25: s16@0 icon image set (-1 none), s8@2 slot count, slot i draws image 2*i+1
    const cs = sheet(25);
    const csv = rowView(cs);
    let clueImgs = 0;
    for (let r = 0; r < cs.count; r += 1) {
      const set = csv.getInt16(r * cs.stride, true);
      if (set < 0) continue;
      const slots = Math.max(0, Math.min(5, csv.getInt8(r * cs.stride + 2)));
      bump(refs.imageSets, set, 'clue-icon');
      for (let i = 0; i < slots; i += 1) {
        clueImgs += 1;
        if (!imageOk(set, 2 * i + 1)) t.fail(`SET_25 row ${r}: clue icon image ${set}/${2 * i + 1} unresolved`);
      }
    }
    out.clues = { rows: cs.count, iconImages: clueImgs };

    // SET_14 world map rows: mapNo u32@0xc+8i (-1 padding) -> slm record
    const wm = sheet(14);
    const wv = rowView(wm);
    let mapRefs = 0;
    for (let r = 0; r < wm.count; r += 1) {
      for (let i = 0; i < 5; i += 1) {
        const off = r * wm.stride + 0xc + 8 * i;
        if (off + 4 > (r + 1) * wm.stride) break;
        const mapNo = wv.getInt32(off, true);
        if (mapNo < 0) continue;
        mapRefs += 1;
        bump(refs.maps, mapNo, 'worldmap');
        if (mapNo >= PINS.maps || !files[`blobs/slm.png/1_${mapNo}.bin`]) t.fail(`SET_14 row ${r}: map ${mapNo} has no slm record`);
      }
    }
    out.worldMap = { rows: wm.count, mapRefs };
    return out;
  });

  // ---- script immediates ----------------------------------------------------------
  await rep.check('closure.script', 'script operands that name assets resolve (characters, effect sprites, pre-loaded sprites, cut-ins, close-ups, maps, clues, dead screen, sound ids)', (t) => {
    if (!ctx.script) { t.fail('no decoded script'); return; }
    const ch = sheet(6);
    const cv = rowView(ch);
    const tm = sheet(20);
    const cl = sheet(22);
    const cs = sheet(25);
    const s16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;
    const s8 = (v) => ((v & 0xff) ^ 0x80) - 0x80;
    const tally = {};
    const dyn = {};
    const add = (k) => { tally[k] = (tally[k] ?? 0) + 1; };
    const addDyn = (k) => { dyn[k] = (dyn[k] ?? 0) + 1; };
    const soundDomain = ROP5_SOUND_ROWS;
    const directSounds = new Set();
    const outOfRangeActions = [];
    let effMotionPastData = 0;
    const where = (blk, cmd) => `block ${blk.id} op ${cmd.op}@${cmd.at}`;
    for (const chunk of ctx.script.chunks) {
      for (const blk of chunk.blocks) {
        for (const cmd of blk.commands) {
          const argv = cmd.args.argv;
          const op = cmd.op;
          const direct = (i) => argv[i] && !argv[i].indirect;
          switch (op) {
            case 135: case 137: {
              add(`op${op}-talkchar`);
              if (!direct(0)) { addDyn(`op${op}-talkchar`); break; }
              const c = s8(argv[0].raw);
              if (c < 0 || c >= ch.count) { t.fail(`${where(blk, cmd)}: character ${c} outside CHARACTER rows 0..${ch.count - 1}`); break; }
              const set = cv.getUint16(c * ch.stride + 0x22, true);
              if (set === 0xffff) { t.fail(`${where(blk, cmd)}: character ${c} has no sprite set (CHARACTER+0x22 = -1) but the script stages it`); break; }
              bump(refs.spriteSets, set, 'script-char');
              if (!sprites.has(set)) { t.fail(`${where(blk, cmd)}: character ${c} -> sprite set ${set} absent`); break; }
              if (spriteDataCount(set) === 0) { t.fail(`${where(blk, cmd)}: character ${c} -> sprite set ${set} has no sprite data`); break; }
              // motion -> action (data index), mirroring vm.js case 135/137
              const [iShift, iMot, iBef] = op === 135 ? [2, 3, 4] : [1, 2, 3];
              if (!direct(iShift) || !direct(iMot) || !direct(iBef)) break;
              const shift = s8(argv[iShift].raw);
              let mot = s8(argv[iMot].raw);
              if (shift === 1) mot = s8(mot + 28);
              const bef = s8(argv[iBef].raw);
              let action = mot;
              if (bef === 1) action = (c >= tm.count || mot < 0 || mot > 33) ? -1 : dv(tm.rows).getInt8(c * tm.stride + mot);
              if (action >= 0 && action >= spriteDataCount(set)) {
                // scene.js setRoP5SpriteAction (ChangeAction @0x1814ac / SetActionIndex @0x1928d8): an action
                // >= dataCount is rejected and the previous action is kept. A script quirk of the original data
                // (the sprite blob is byte-exact to the pack), not a missing file.
                outOfRangeActions.push(`${where(blk, cmd)}: character ${c} action ${action} >= ${spriteDataCount(set)} data in sprite set ${set}`);
              }
              break;
            }
            case 190: {
              // The port's effect-sprite ART comes from op190 (boot.js 'effsprite' arm: set i16@8, motion i8@10,
              // slot i8@11); op189 only occupies a slot (id/slot, no art).
              add('op190-effsprite');
              if (!direct(0)) { addDyn('op190-effsprite'); break; }
              const set = s16(argv[0].raw);
              if (set < 0) break; // boot.js publishes only setNo >= 0
              bump(refs.spriteSets, set, 'script-effsprite');
              if (!sprites.has(set)) { t.fail(`${where(blk, cmd)}: effect sprite set ${set} absent`); break; }
              if (direct(1) && s8(argv[1].raw) >= spriteDataCount(set)) effMotionPastData += 1;
              break;
            }
            case 249: {
              // LoadPreSprite (vm.js only emits 'sprite-pre'); the values are read as sprite-set ids (-1 = none).
              // Semantics are inferred from the pack-6 twin (rop6/opcodes.js T237), so a miss here is reported, not hidden.
              add('op249-presprite');
              for (let i = 0; i < argv.length; i += 1) {
                if (argv[i].indirect) { addDyn('op249-presprite'); continue; }
                const set = s16(argv[i].raw);
                if (set < 0) continue;
                bump(refs.spriteSets, set, 'script-presprite');
                if (!sprites.has(set)) t.fail(`${where(blk, cmd)}: LoadPreSprite names sprite set ${set} which is absent`);
              }
              break;
            }
            case 197: case 198: case 199: case 200: {
              add(`op${op}-cutin`);
              if (!direct(0)) { addDyn(`op${op}-cutin`); break; }
              const c = argv[0].raw & 0xffff;
              if (c >= ch.count) break; // engine silent-reject (cutin.js roP5CutInArtSet)
              const art = cv.getInt16(c * ch.stride + 0x28 + (op - 197) * 2, true);
              if (art >= 0 && !imageOk(art, 0)) t.fail(`${where(blk, cmd)}: cut-in art ${art} img 0 unresolved`);
              break;
            }
            case 201: {
              add('op201-closeup');
              if (!direct(1)) { addDyn('op201-closeup'); break; }
              const id = argv[1].raw & 0xffff;
              if (id >= cl.count) break; // engine silent no-art
              const art = dv(cl.rows).getUint16(id * cl.stride, true);
              if (art !== 0xffff && !imageOk(art, 0)) t.fail(`${where(blk, cmd)}: close-up ${id} art ${art} img 0 unresolved`);
              break;
            }
            case 75: case 76: {
              add(`op${op}-loadmap`);
              if (!direct(0)) { addDyn(`op${op}-loadmap`); break; }
              const map = op === 75 ? s16(argv[0].raw) : s16(argv[0].raw & 0xffff);
              if (map < 0) break;
              bump(refs.maps, map, 'script-loadmap');
              if (map >= PINS.maps || !files[`blobs/slm.png/1_${map}.bin`]) t.fail(`${where(blk, cmd)}: map ${map} has no slm record`);
              break;
            }
            case 155: {
              add('op155-clue');
              if (!direct(0)) { addDyn('op155-clue'); break; }
              const row = argv[0].raw & 0xffff;
              if (row >= cs.count) t.fail(`${where(blk, cmd)}: clue row ${row} >= SET_25 rows ${cs.count}`);
              break;
            }
            case 186: {
              add('op186-deadscreen');
              if (!direct(1)) { addDyn('op186-deadscreen'); break; }
              const base = dv(sheet(40).rows).getInt16(0x64, true);
              const set = base + (argv[1].raw & 0xffff);
              bump(refs.spriteSets, set, 'script-deadscreen');
              if (!sprites.has(set)) t.fail(`${where(blk, cmd)}: dead-screen art set ${set} absent`);
              break;
            }
            case 65: case 95: case 97: case 99: case 101: {
              const i = op === 65 ? 1 : 0;
              add(`op${op}-sound`);
              if (!direct(i)) { addDyn(`op${op}-sound`); break; }
              const id = s16(argv[i].raw);
              if (id === -1) break; // stop / none
              bump(refs.sounds, id, `op${op}`);
              directSounds.add(id);
              if (id < 0 || id >= soundDomain) t.fail(`${where(blk, cmd)}: sound id ${id} outside the SOUND sheet 0..${soundDomain - 1}`);
              break;
            }
            default:
          }
        }
      }
    }
    ctx.directSounds = directSounds;
    for (const w of outOfRangeActions) t.warn(`engine-ignored (keeps the previous action): ${w}`);
    t.info(`${effMotionPastData} op190 motion operands exceed their sprite set's data count: the operand's exact meaning is the port's open question (boot.js reads it as a data index); native SetActionIndex rejects an invalid index, so it is a render-semantics matter, not a missing file`);
    const out = { operandsChecked: tally, dynamicOperands: dyn, directSoundIds: directSounds.size, engineIgnoredCharActionsPastDataCount: outOfRangeActions, op190MotionOperandsPastDataCount: effMotionPastData };
    t.count('scriptDirectSoundIds', directSounds.size);
    return out;
  });

  await rep.check('closure.coverage', 'domain coverage + referenced/unreferenced counts per namespace (informational, fails only on an absent referenced id)', (t) => {
    const sprite = { total: sprites.size, referenced: 0, unreferenced: 0 };
    for (const id of sprites.keys()) { if (refs.spriteSets.has(id)) sprite.referenced += 1; else sprite.unreferenced += 1; }
    const image = { total: ctx.index.imageSetCount, referenced: 0, unreferenced: 0 };
    for (let i = 0; i < ctx.index.imageSetCount; i += 1) { if (refs.imageSets.has(i)) image.referenced += 1; else image.unreferenced += 1; }
    const map = { total: PINS.maps, referenced: refs.maps.size };
    const sound = { total: ROP5_SOUND_ROWS, scriptDirect: ctx.directSounds?.size ?? 0, neverNamedByScriptImmediates: ROP5_SOUND_ROWS - (ctx.directSounds?.size ?? 0) };
    for (const id of refs.spriteSets.keys()) if (!sprites.has(id)) t.fail(`referenced sprite set ${id} is absent`);
    for (const id of refs.imageSets.keys()) if (!placedOf.has(id)) t.fail(`referenced image set ${id} is absent`);
    for (const id of refs.maps.keys()) if (id >= PINS.maps) t.fail(`referenced map ${id} is absent`);
    t.info('unreferenced sprite/image sets are present-but-not-named by the static families above (they can be reached by var-sourced operands or never); the SOUND sheet itself names all 4,177 mp3s (audio.bijection)');
    ctx.coverage = { sprite, image, map, sound };
    return ctx.coverage;
  });
}

// ===========================================================================
// E. what the refused / opaque / bare entries are, computed
// ===========================================================================

async function sectionExplain(rep, ctx) {
  const m = ctx.manifest;
  if (!m) return;

  await rep.check('explain.script000', 'script000.png (refused as ftt): script container, shipped raw, decoded by the VM loader', (t) => {
    const r = m.refused.find((x) => x.name === 'script000.png');
    t.expect(!!r && /bad tag\.type: 0xd8/.test(r.reason), 'refused reason is the ftt tag.type verdict');
    const bytes = ctx.read('blobs/script000.png/container.bin');
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    t.equal(v.getUint32(0, true), 0, 'magic 0');
    t.equal(v.getUint32(4, true), 0x05000001, 'version');
    t.equal(v.getUint32(8, true), bytes.length, 'total == length');
    t.equal(v.getUint32(12, true), ROP5_SCRIPT_CHUNKS, 'chunk count');
    const refPin = ctx.reference.entries.find((e) => e.name === 'script000.png');
    t.equal(sha256(bytes), refPin?.sha256, 'sha256 == the pack entry pin');
    const verdict = {
      name: 'script000.png',
      nativeUse: 'cResourceManager::LoadScript @0x18fced opens "script%03d.png"%0 as a chunk table of LZMA script streams, not as an ftt image container (src/game/rop5/script.js header)',
      portNeeds: true,
      substitute: 'blobs/script000.png/container.bin (byte-identical to the pack entry); decoded by decodeRoP5File -> 216 chunks / 23,754 blocks / 193,004 commands (script.decode)',
      evidence: { bytes: bytes.length, sha256: sha256(bytes), refusedReason: r?.reason },
    };
    rep.explain.script000 = verdict;
    return verdict;
  });

  await rep.check('explain.xlsx', 'xlsx.png (opaque): parses structurally, shipped whole, consumed by parseRoP5Tables', (t) => {
    const x = ctx.parsed?.get('xlsx.png');
    t.expect(!!x, 'xlsx.png re-parsed');
    t.equal(hex8(x.parsed.header.variant), '0x01010001', 'variant');
    t.equal(m.opaque[0].diverged.length, 36, 'recorded span/read divergences');
    t.equal(ctx.xlsxDiverged?.length, 36, 'recomputed span/read divergences');
    const tail = (ctx.xlsxDiverged ?? []).find((d) => d.path === '/1/44');
    t.expect(!!tail && tail.inFile === false, '/1/44 worker read overruns EOF (engine OOB, bytes unprovable)');
    const refPin = ctx.reference.entries.find((e) => e.name === 'xlsx.png');
    t.equal(sha256(x.bytes), refPin?.sha256, 'sha256 == the pack entry pin');
    t.expect(m.files['containers/xlsx.png'] === undefined, 'xlsx.png is intentionally absent from containers/');
    const verdict = {
      name: 'xlsx.png',
      nativeUse: 'cResourceManager::LoadXlsxBasicInfo @0x18fdf5 loads info + sets 1..N (src/game/rop5/tables.js)',
      portNeeds: true,
      substitute: 'blobs/xlsx.png/container.bin (byte-identical, 101,615 B); parseRoP5Tables -> 41 sets, 4,177 SOUND rows. Per-child decode is deliberately not staged: 36 children have span < worker read and /1/44 overruns EOF',
      evidence: { bytes: x.bytes.length, sha256: sha256(x.bytes), divergences: ctx.xlsxDiverged?.length },
    };
    rep.explain.xlsx = verdict;
    return verdict;
  });

  await rep.check('explain.font-caches', 'ftt윤바탕15028/15038.png (refused): native glyph-advance caches, reproduced exactly by the shipped yba.ttf', (t) => {
    const yba = ctx.fonts?.['fonts/yba.ttf'];
    t.expect(!!yba, 'yba.ttf parsed');
    const out = [];
    for (const [name, size] of [['ftt윤바탕15028.png', 28], ['ftt윤바탕15038.png', 38]]) {
      const r = m.refused.find((x) => x.name === name);
      t.expect(!!r && /bad tag\.type: 0x35/.test(r.reason), `${name}: refused reason is tag.type 0x35`);
      const ref = ctx.referenceOnly.find((x) => x.name === name);
      t.expect(!!ref, `${name}: preserved under reference/`);
      const buf = fs.readFileSync(path.join(ctx.root, ref.path));
      t.equal(buf.subarray(2, 14).toString('utf8'), '윤바탕150', `${name}: alias`);
      t.equal(buf[36], size, `${name}: size byte`);
      const n = buf.readUInt32LE(0x48);
      const rec0 = 0x5c + 2 * n;
      let match = 0;
      let mismatch = 0;
      let noGlyph = 0;
      for (let i = 0; i < n; i += 1) {
        const cp = buf.readUInt16LE(0x5c + 2 * i);
        const gid = yba.glyphOf(cp);
        if (gid === 0 || gid >= yba.advances.length) { noGlyph += 1; continue; }
        const want = Math.floor((yba.advances[gid] * size) / yba.upem + 0.5);
        if (buf[rec0 + 12 * i] === want) match += 1; else mismatch += 1;
      }
      t.equal(mismatch, 0, `${name}: cached advances that differ from round(hmtx*size/upem)`);
      t.expect(match > 2000, `${name}: matched ${match} face-mapped glyph records`);
      out.push({ name, size, codes: n, matched: match, mismatched: mismatch, codesWithoutFaceGlyph: noGlyph, bytes: buf.length, sha256: ref.sha256, preservedAt: ref.path });
    }
    const verdict = {
      name: 'ftt윤바탕150{28,38}.png',
      nativeUse: 'cSmartCacheFont glyph precache (device-side raster/advance cache) for alias 윤바탕150 at sizes 28/38; root tag byte 0x35 @+12, so not an ftt container (same finding and wording as scripts/rop6-stage.mjs for ftt윤바탕15053.png)',
      portNeeds: false,
      substitute: 'fonts/yba.ttf (family YBatang150 = 윤바탕150): the port measures/draws text with canvas fonts and never reads the cache; every cached glyph advance equals round(hmtx*size/upem) of that font. The pre-rasterised glyph bytes themselves are preserved at reference/assets/rop5/files/ should pixel-exact FreeType glyph parity ever be pursued (not verified here)',
      evidence: out,
    };
    rep.explain.fontCaches = verdict;
    return verdict;
  });

  await rep.check('explain.bare', 'rList / ua / splash.mp4 (bare pack entries): not requested by any pack-5 source, preserved byte-exact under reference/', (t) => {
    const byName = new Map(ctx.referenceOnly.map((r) => [r.name, r]));
    const rl = fs.readFileSync(path.join(ctx.root, byName.get('rList').path));
    t.expect(rl.subarray(0, 4).equals(Buffer.from([0xac, 0xed, 0x00, 0x05])) && rl.toString('latin1').includes('java.util.ArrayList'), 'rList is a Java-serialized ArrayList');
    const ids = rl.toString('latin1').match(/\d{10}/g) ?? [];
    t.expect(ids.join() === '2130837572,2130837696', `rList holds the two Android resource ids (got ${ids.join()})`);
    const ua = fs.readFileSync(path.join(ctx.root, byName.get('ua').path));
    t.expect(ua.equals(Buffer.from([2, 0, 0, 0])), 'ua is the u32 2');
    const mp4 = fs.readFileSync(path.join(ctx.root, byName.get('splash.mp4').path));
    t.equal(mp4.subarray(4, 12).toString('latin1'), 'ftypmp42', 'splash.mp4 is an MP4 (ftyp mp42)');
    // no pack-5 source asks for them
    const hits = [];
    for (const f of listSources(ctx.root)) {
      const txt = fs.readFileSync(f, 'utf8');
      if (/splash\.mp4|['"`]rList['"`]/.test(stripComments(txt))) hits.push(path.relative(ctx.root, f));
    }
    t.expect(hits.length === 0, `no pack-5 source requests splash.mp4/rList: ${hits.join(',')}`);
    const verdict = {
      rList: { bytes: rl.length, role: 'Android-side Java-serialized ArrayList of resource ids 2130837572, 2130837696 (no port consumer)', portNeeds: false },
      ua: { bytes: 4, role: 'u32 2: plausibly the user-agreements version seed (save.js says UNCONFIRMED); the port keeps its own `agree` save key and never reads the pack file', portNeeds: false },
      splashMp4: { bytes: mp4.length, role: 'MP4 startup video; NOT referenced by any pack-5 source (no native consumer proven in the repo). A native-faithful splash would be a feature: source bytes are preserved at reference/assets/rop5/files/002798.bin', portNeeds: false },
      preservedAt: Object.fromEntries([...byName].map(([k, v]) => [k, v.path])),
    };
    rep.explain.bare = verdict;
    return verdict;
  });
}

// ===========================================================================
// F. literal asset paths in the sources
// ===========================================================================

function listSources(root) {
  const out = [];
  for (const d of ['src/game/rop5', 'src/render/rop5', 'src/ui/rop5']) {
    const dir = path.join(root, d);
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) if (f.endsWith('.js')) out.push(path.join(dir, f));
  }
  return out;
}

/** Crude comment stripper (good enough for path-literal scanning; strings keep their `//`). */
function stripComments(text) {
  let out = '';
  let i = 0;
  const n = text.length;
  let q = null;
  while (i < n) {
    const c = text[i];
    const d = text[i + 1];
    if (q) {
      out += c;
      if (c === '\\') { out += d ?? ''; i += 2; continue; }
      if (c === q) q = null;
      i += 1;
      continue;
    }
    if (c === '/' && d === '*') { const e = text.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; out += ' '; continue; }
    if (c === '/' && d === '/') { const e = text.indexOf('\n', i); i = e < 0 ? n : e; continue; }
    if (c === '\'' || c === '"' || c === '`') q = c;
    out += c;
    i += 1;
  }
  return out;
}

async function sectionSources(rep, ctx) {
  const m = ctx.manifest;
  if (!m) return;
  const files = m.files;
  const known = [
    { re: /^blobs\/xlsx\.png\/container\.bin$/, ok: () => !!files['blobs/xlsx.png/container.bin'], what: 'xlsx tables' },
    { re: /^blobs\/script000\.png\/container\.bin$/, ok: () => !!files['blobs/script000.png/container.bin'], what: 'script000' },
    { re: /^blobs\/gameui\.png\/0\.bin$/, ok: () => !!files['blobs/gameui.png/0.bin'], what: 'gameui info' },
    { re: /^blobs\/gameui\.png\/1_\*\.bin$/, ok: () => Object.keys(files).filter((k) => /^blobs\/gameui\.png\/1_\d+\.bin$/.test(k)).length === PINS.forms, what: 'gameui forms 0..75' },
    { re: /^blobs\/sprite\.png\/1_\*\.bin$/, ok: () => Object.keys(files).filter((k) => /^blobs\/sprite\.png\/1_\d+\.bin$/.test(k)).length === PINS.spriteSets, what: 'sprite sets 0..1261' },
    // Exact per-form/per-set literals (minigame geometry hosts fetch one
    // numbered blob): each must name a delivered file.
    { re: /^blobs\/gameui\.png\/1_\d+\.bin$/, ok: (s) => !!files[s], what: 'one gameui form blob' },
    { re: /^blobs\/sprite\.png\/1_\d+\.bin$/, ok: (s) => !!files[s], what: 'one sprite set blob' },
    { re: /^blobs\/slm\.png\/(0|1_\*)\.bin$/, ok: () => Object.keys(files).filter((k) => /^blobs\/slm\.png\/1_\d+\.bin$/.test(k)).length === PINS.maps && !!files['blobs/slm.png/0.bin'], what: 'slm index + maps 0..197' },
    { re: /^fonts\/(NanumGothic|yba)\.ttf$/, ok: (s) => !!files[s], what: 'fonts' },
    { re: /^audio\/\*$/, ok: () => ctx.soundNames && ctx.soundNames.every((n) => !!files[`audio/${n}`]), what: 'audio by SOUND-sheet name' },
    { re: /^images\/set\*_img\*\.json$/, ok: () => m.delivery.hotSets.length === 7, what: 'hot JSON family (assets.js imageRel)' },
    { re: /^image-index\.json$/, ok: () => !!files['image-index.json'], what: 'image index' },
    { re: /^manifest\.json$/, ok: () => true, what: 'manifest' },
  ];
  const classify = (norm) => known.find((x) => x.re.test(norm));
  const literalRe = /(['"`])\*?((?:blobs|fonts|audio|images|containers)\/[^'"`\n]*|image-index\.json|manifest\.json)\1/g;
  // `${...}` -> `*` first, so template literals whose placeholders hold quotes (`${String(n).padStart(4, '0')}`)
  // and the `${ROP5_DATA_BASE}audio/${file}` base prefix both normalise to a comparable family string.
  const familiesIn = (text) => {
    const out = [];
    const flat = stripComments(text).replace(/\$\{[^{}]*\}/g, '*').replace(/<[^<>\n]*>/g, '*');
    for (const mm of flat.matchAll(literalRe)) out.push(mm[2]);
    return out;
  };

  await rep.check('sources.paths', 'every literal asset path the pack-5 sources (and app.js fetchBytes5/fetchJson5 calls) request resolves to a delivered file/family', (t) => {
    const seen = new Map();
    const note = (norm, where) => { const e = seen.get(norm) ?? []; e.push(where); seen.set(norm, e); };
    for (const f of listSources(ctx.root)) for (const norm of familiesIn(fs.readFileSync(f, 'utf8'))) note(norm, path.relative(ctx.root, f));
    // src/app.js is shared by all six packs: only the pack-5 transports' arguments are in scope
    const app = stripComments(fs.readFileSync(path.join(ctx.root, 'src', 'app.js'), 'utf8'));
    let appCalls = 0;
    for (const mm of app.matchAll(/fetch(?:Bytes|Json)5\(\s*(['"`][^'"`\n]*['"`])/g)) {
      appCalls += 1;
      for (const norm of familiesIn(mm[1])) note(norm, 'src/app.js');
    }
    const resolved = [];
    for (const [norm, where] of seen) {
      const k = classify(norm);
      if (!k) { t.fail(`unrecognised asset path literal ${JSON.stringify(norm)} in ${[...new Set(where)].join(', ')} (extend tools/asset-completeness-rop5.mjs)`); continue; }
      if (!k.ok(norm)) { t.fail(`asset path ${JSON.stringify(norm)} (${k.what}) does not resolve`); continue; }
      resolved.push(norm);
    }
    // the host fetches these families; the scan must have seen every one of them (a renamed path must not slip by)
    for (const need of ['blobs/xlsx.png/container.bin', 'blobs/script000.png/container.bin', 'blobs/gameui.png/0.bin', 'blobs/gameui.png/1_*.bin',
      'blobs/sprite.png/1_*.bin', 'blobs/slm.png/0.bin', 'blobs/slm.png/1_*.bin', 'fonts/NanumGothic.ttf', 'fonts/yba.ttf', 'audio/*',
      'images/set*_img*.json', 'image-index.json', 'manifest.json']) {
      t.expect(seen.has(need), `the sources request ${need} (scan saw ${[...seen.keys()].join(', ')})`);
    }
    t.equal(appCalls, 3, 'app.js fetchBytes5/fetchJson5 calls with a literal first argument (sprite set, slm index, slm map)');
    t.equal(m.delivery.containerDir, 'containers/', 'assets.js containerDir (containers are addressed as ${containerDir}${name})');
    t.expect(ROP5_DATA_BASE === 'assets5/', 'ROP5_DATA_BASE');
    return { families: resolved.sort(), appCalls };
  });

  await rep.check('sources.app-and-css', 'src/app.js pack-5 fetchers + public/styles.css @font-face URLs resolve (and are base-path safe)', (t) => {
    const app = stripComments(fs.readFileSync(path.join(ctx.root, 'src', 'app.js'), 'utf8'));
    const fetches = [...app.matchAll(/ROP5_DATA_BASE\}\$\{rel\}/g)].length;
    t.equal(fetches, 2, 'app.js pack-5 fetchers (fetchJson5 + fetchBytes5, both via ROP5_DATA_BASE + rel)');
    t.expect(!/['"`]\/?assets5\//.test(app), 'app.js carries no literal assets5/ path outside ROP5_DATA_BASE');
    const css = fs.readFileSync(path.join(ctx.root, 'public', 'styles.css'), 'utf8');
    const urls = [...css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((x) => x[1]).filter((u) => u.includes('assets5/'));
    t.equal(urls.length, ROP5_TITLE_FONTS.length, '@font-face assets5 URLs');
    const out = [];
    for (const u of urls) {
      const rel = u.replace(/^\/?assets5\//, '');
      t.expect(!!files[rel], `${u} resolves to a delivered file`);
      const rootAbs = u.startsWith('/');
      if (rootAbs) t.fail(`${u} is root-absolute: it 404s when the build is hosted under a sub-path such as /roomofprey/ (README: one build serves both). Use a stylesheet-relative URL`);
      // resolve it the way a browser does for a page and stylesheet in /roomofprey/
      const resolvedUnder = new URL(u, 'https://host.example/roomofprey/styles.css').pathname;
      t.expect(resolvedUnder === `/roomofprey/assets5/${rel}`, `${u} resolves under /roomofprey/ to ${resolvedUnder}`);
      out.push({ url: u, rootAbsolute: rootAbs, underSubpath: resolvedUnder });
    }
    for (const f of ROP5_TITLE_FONTS) t.expect(urls.some((u) => u.endsWith(f.file)), `ROP5_TITLE_FONTS ${f.file} has an @font-face`);
    return { urls: out };
  });
}

// ===========================================================================
// G. packaging: build, service worker, size pins, docs
// ===========================================================================

async function sectionPackaging(rep, ctx) {
  const m = ctx.manifest;
  if (!m) return;
  const rd = (rel) => fs.readFileSync(path.join(ctx.root, rel), 'utf8');

  await rep.check('packaging.build', 'scripts/build.mjs ships pack 5 manifest-driven: delivery list == manifest.files + manifest.json, nothing dropped', (t) => {
    const src = rd('scripts/build.mjs');
    t.expect(/PACK_TREES\s*=\s*\[\s*'assets5'\s*,\s*'assets6'\s*\]/.test(src), "PACK_TREES includes 'assets5'");
    const { keep, drop, decision } = resolveDelivery(m);
    t.equal(decision.mode, 'all', 'assets5 audio decision (absent = ship all)');
    t.equal(drop.size, 0, 'nothing dropped');
    t.equal(keep.size, PINS.wholeTreeFiles, 'delivery list size');
    const want = new Set([...Object.keys(m.files), 'manifest.json']);
    for (const k of want) if (!keep.has(k)) t.fail(`delivery list lacks ${k}`);
    for (const k of keep) if (!want.has(k)) t.fail(`delivery list carries ${k} which the record does not`);
    return { keep: keep.size, dropped: drop.size, mode: decision.mode };
  });

  await rep.check('packaging.service-worker', 'public/sw.js is path-agnostic: it cannot exclude pack-5 files, and its caps cover them', (t) => {
    const sw = rd('public/sw.js');
    t.expect(/self\.addEventListener\('fetch'/.test(sw) && /event\.respondWith\(cacheFirst\(req\)\)/.test(sw), 'every same-origin GET (non-navigation) goes through cacheFirst');
    t.expect(!/assets5|assets6|assets\d/.test(stripComments(sw)), 'no per-pack path filter anywhere in the worker');
    t.expect(/const isAudioUrl = \(url\) => url\.includes\('\/audio\/'\)/.test(sw), 'audio lane is recognised by /audio/ (assets5/audio/* matches)');
    const cap = Number((sw.match(/set\.size < (\d+)/) ?? [])[1]);
    t.expect(cap >= PINS.audioFiles && cap >= PINS.wholeTreeFiles - PINS.audioFiles, `idle-fill URL cap ${cap} >= pack-5 per-lane file counts`);
    const budget = Number((sw.match(/AUDIO_FILL_BYTES = (\d+) \* 1024 \* 1024/) ?? [])[1]) * 1024 * 1024;
    t.expect(budget > 0, 'AUDIO_FILL_BYTES parsed');
    t.expect(/__ROP_PRECACHE__/.test(sw) && /__ROP_BUILD_ID__/.test(sw), 'source worker keeps the build stamp placeholders');
    t.info(`audio idle-fill budget ${budget} B covers ${(budget / PINS.audioBytes * 100).toFixed(1)}% of pack-5 audio (${PINS.audioBytes} B); the remainder streams online and is cached on first fetch (design limit, not a missing asset)`);
    return { audioFillBudgetBytes: budget, pack5AudioBytes: PINS.audioBytes, urlCap: cap };
  });

  await rep.check('packaging.pins', 'tests/rop6-build.test.js and docs/EXTRACTED_ASSETS.md pin pack 5 at the measured values', (t) => {
    const bt = rd('tests/rop6-build.test.js');
    const wholeFiles = Object.keys(m.files).length + 1;
    const wholeBytes = ctx.manifestBytes + [...ctx.measured.values()].reduce((a, v) => a + v.bytes, 0);
    t.equal(wholeFiles, PINS.wholeTreeFiles, 'measured whole-tree files');
    t.equal(wholeBytes, PINS.wholeTreeBytes, 'measured whole-tree bytes');
    t.expect(new RegExp(`'assets5': \\{ n: ${wholeFiles}, bytes: ${wholeBytes} \\}`).test(bt), `rop6-build EXPECT pins assets5 n:${wholeFiles} bytes:${wholeBytes}`);
    t.expect(new RegExp(`assert\\.equal\\(keep\\.size, ${wholeFiles},`).test(bt), `rop6-build delivery list pin ${wholeFiles}`);
    t.expect(new RegExp(`assert\\.equal\\(n, ${wholeFiles - 1}\\);\\s*\\n\\s*assert\\.equal\\(bytes, ${wholeBytes - ctx.manifestBytes},`).test(bt), `rop6-build record pins ${wholeFiles - 1} / ${wholeBytes - ctx.manifestBytes}`);
    t.expect(new RegExp(`audio5 = ${PINS.audioBytes}`).test(bt), `rop6-build audio5 pin ${PINS.audioBytes}`);
    const doc = rd('docs/EXTRACTED_ASSETS.md');
    const fmt = (n) => n.toLocaleString('en-US');
    t.expect(doc.includes(`| 5 | \`public/assets5/\` | ${fmt(wholeFiles)} | ${fmt(wholeBytes)} |`), `docs/EXTRACTED_ASSETS.md row: ${fmt(wholeFiles)} files / ${fmt(wholeBytes)} B`);
    const attrs = rd('.gitattributes');
    t.expect(/^public\/assets5\/\*\* -text$/m.test(attrs), '.gitattributes keeps assets5 bytes (-text)');
    return { wholeFiles, wholeBytes };
  });
}

// ===========================================================================
// entry points
// ===========================================================================

/** Run every check. Returns the Report (`.ok`, `.checks`, `.findings`, `.counts`, `.explain`). */
export async function runRop5AssetCompleteness({ root = DEFAULT_ROOT, deep = false } = {}) {
  const rep = new Report();
  const ctx = makeContext(root, { deep });
  await sectionInventory(rep, ctx);
  await sectionCensusAndReference(rep, ctx);
  await sectionDerived(rep, ctx);
  await sectionClosure(rep, ctx);
  await sectionExplain(rep, ctx);
  await sectionSources(rep, ctx);
  await sectionPackaging(rep, ctx);
  rep.context = { coverage: ctx.coverage ?? null };
  return rep;
}

/** Same entry under the name the sibling pack checkers use. */
export const runChecks = runRop5AssetCompleteness;

function formatReport(rep) {
  const lines = [];
  for (const c of rep.checks) {
    lines.push(`${c.ok ? 'PASS' : 'FAIL'}  ${c.id}  (${c.ms} ms)  ${c.title}`);
    for (const f of c.findings) lines.push(`      ${f.severity}: ${f.msg}`);
  }
  const failed = rep.checks.filter((c) => !c.ok).length;
  lines.push('');
  lines.push(`${rep.checks.length - failed}/${rep.checks.length} checks passed${failed ? `, ${failed} FAILED` : ''}`);
  return lines.join('\n');
}

const invoked = process.argv[1] ? path.resolve(process.argv[1]) === fileURLToPath(import.meta.url) : false;
if (invoked) {
  const args = process.argv.slice(2);
  const jsonAt = args.indexOf('--json');
  const t0 = Date.now();
  const rep = await runRop5AssetCompleteness({ deep: args.includes('--deep') });
  const doc = { ok: rep.ok, ms: Date.now() - t0, counts: rep.counts, coverage: rep.context.coverage, explain: rep.explain, checks: rep.checks.map((c) => ({ id: c.id, ok: c.ok, ms: c.ms, title: c.title, evidence: c.evidence, findings: c.findings })) };
  if (jsonAt >= 0 && args[jsonAt + 1]) fs.writeFileSync(args[jsonAt + 1], `${JSON.stringify(doc, null, 1)}\n`);
  if (!args.includes('--quiet')) console.log(formatReport(rep));
  console.log(`rop5 asset completeness: ${rep.ok ? 'OK' : 'FAILED'} in ${Date.now() - t0} ms`);
  process.exit(rep.ok ? 0 : 1);
}
