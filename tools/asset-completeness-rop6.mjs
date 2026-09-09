#!/usr/bin/env node
/** Pack 6 (회색도시 2) asset COMPLETENESS checker: the layer above `npm run assets:verify`.
 *
 * `scripts/verify_extracted_assets.py --game 6` proves the tracked bytes equal the reviewed
 * manifests. This tool asks the next question: is anything the ENGINE CAN REQUEST at run
 * time missing, unlisted, mis-derived or unreferenced? The APK (roomofprey6) is not in the
 * repository, so the authority is the pair of reviewed manifests:
 *   - public/assets6/manifest.json            (stager record, 14,972 pins + itself)
 *   - reference/assets/rop6/manifest.json     (13,191 original entries + `runtime` pins)
 * Sections (each returns `{ ok, ... }`; hard failures land in `report.failures`):
 *   files      A. every manifest file exists with its size + sha256 (streamed, <= 2 readers),
 *                 the directory holds no unlisted file / symlink / case-fold twin.
 *   reference  B. both manifests agree pin-for-pin; EVERY one of the 13,191 original entries is
 *                 accounted (staged byte-identical at its runtime path, or preserved in
 *                 reference/assets/rop6/files); runtime files no original claims are derived.
 *   derived    C. the 1,786 blob children == the decoded children of their four containers,
 *                 image-index.json == recomputed from image.png, script/tables/font parse.
 *   images     D. 1,940 image sets -> container + child -> exact pixel accounting (header sizes;
 *                 `--deep` also LZMA-decodes every child, worker_threads <= 2).
 *   lanes      E. every resource id the decoded data names resolves to a present file: sprite
 *                 sets, SLM map records (542; ChangeMap ops 72/73; SET_15 hubs), gameui sprite
 *                 groups, costume catalogue, SET_09 effects, SET_11 icons, SET_21 art, SET_18
 *                 recap art, SET_13 char models, fixed host constants.
 *   code       F. literal asset paths in the host code (src/app.js + rop6 modules) resolve.
 *   audio      G. every SOUND row / consumer id -> file; absent-but-referenced and
 *                 present-but-never-referenced are reported with the engine's own rule.
 *   fonts      H. the staged sfnt parses and every table checksum holds.
 *   delivery   I. scripts/build.mjs resolveDelivery keeps the whole tree (and pack 5's), no
 *                 file is missing for the build; the dist pins and sw.js do not exclude pack 6.
 *
 * CLI (repo root):  node tools/asset-completeness-rop6.mjs [--no-hash] [--deep] [--build]
 *                   [--json FILE] [--section a,b] [--quiet]
 *   --no-hash  size/presence only (sections B..I still run; hash checks use the pinned shas)
 *   --deep     LZMA-decode every container child (about 2.1 GB, minutes; parallelism 2)
 *   --build    run scripts/build.mjs into a temp dir and verify the pins (1.7 GB, ~30 s)
 * Exit 0 when `report.failures` is empty. Never writes into the repo.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PACK_DIR = 'public/assets6';
const REF_MANIFEST = 'reference/assets/rop6/manifest.json';

/** Parallelism ceiling of the whole tool (the box is shared). */
export const MAX_CONCURRENCY = 2;

const nowMs = () => Number(process.hrtime.bigint() / 1_000_000n);
const limit = (n) => Math.max(1, Math.min(MAX_CONCURRENCY, n | 0 || 1));

async function mapLimit(items, n, fn) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit(n), items.length || 1) }, async () => {
    for (;;) {
      const i = next;
      next += 1;
      if (i >= items.length) return;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}

/** Streamed size + sha256 (never holds a whole file; 1 MiB chunks). */
export function sha256File(abs) {
  return new Promise((resolve, reject) => {
    const h = createHash('sha256');
    let bytes = 0;
    const s = fs.createReadStream(abs, { highWaterMark: 1 << 20 });
    s.on('data', (c) => { bytes += c.length; h.update(c); });
    s.on('error', reject);
    s.on('end', () => resolve({ bytes, sha256: h.digest('hex') }));
  });
}

const sha256Bytes = (u8) => createHash('sha256').update(u8).digest('hex');
const readJson = async (abs) => JSON.parse(await fsp.readFile(abs, 'utf8'));
const readU8 = async (abs) => new Uint8Array(await fsp.readFile(abs));

/** lstat-based tree walk: files (rel -> size), symlinks / non-regular files, empty dirs. */
export async function walkTree(rootAbs) {
  const files = new Map();
  const odd = [];
  const emptyDirs = [];
  const rec = async (dirAbs, rel) => {
    const ents = await fsp.readdir(dirAbs, { withFileTypes: true });
    if (ents.length === 0 && rel) emptyDirs.push(rel);
    for (const e of ents) {
      const abs = path.join(dirAbs, e.name);
      const r = rel ? `${rel}/${e.name}` : e.name;
      const st = await fsp.lstat(abs);
      if (st.isSymbolicLink()) odd.push({ rel: r, why: 'symlink' });
      else if (st.isDirectory()) await rec(abs, r);
      else if (st.isFile()) files.set(r, st.size);
      else odd.push({ rel: r, why: 'not-a-regular-file' });
    }
  };
  await rec(rootAbs, '');
  return { files, odd, emptyDirs };
}

/** Section result helper: failures are the section's own strings; `ok` = none. */
function section(name, startedAt) {
  const sec = { name, ok: true, failures: [], findings: [], ms: 0 };
  sec.fail = (msg) => { sec.ok = false; sec.failures.push(msg); };
  sec.note = (msg) => { sec.findings.push(msg); };
  sec.done = () => { sec.ms = nowMs() - startedAt; delete sec.fail; delete sec.note; delete sec.done; return sec; };
  return sec;
}

const loadRepoModule = (rel) => import(pathToFileURL(path.join(REPO, rel)).href);

// ---------------------------------------------------------------------------
// shared context (manifest, tree, pins) — built once, reused by every section
// ---------------------------------------------------------------------------

export async function buildContext({ repo = REPO } = {}) {
  const root = path.join(repo, PACK_DIR);
  const manifest = await readJson(path.join(root, 'manifest.json'));
  const ref = await readJson(path.join(repo, REF_MANIFEST));
  const tree = await walkTree(root);
  return { repo, root, manifest, ref, tree, abs: (rel) => path.join(root, rel), rel: (rel) => readU8(path.join(root, rel)) };
}

// ---------------------------------------------------------------------------
// A. files
// ---------------------------------------------------------------------------

export async function checkFiles(ctx, { hash = true, concurrency = MAX_CONCURRENCY } = {}) {
  const t0 = nowMs();
  const sec = section('files', t0);
  const { manifest, tree } = ctx;
  const listed = Object.keys(manifest.files);
  const listedSet = new Set(listed);
  const missing = listed.filter((r) => !tree.files.has(r));
  const unlisted = [...tree.files.keys()].filter((r) => r !== 'manifest.json' && !listedSet.has(r));
  const sizeBad = listed.filter((r) => tree.files.has(r) && tree.files.get(r) !== manifest.files[r].bytes);
  const shaBad = [];
  let hashed = 0;
  let bytesHashed = 0;
  if (hash) {
    const todo = listed.filter((r) => tree.files.has(r) && !sizeBad.includes(r));
    await mapLimit(todo, concurrency, async (rel) => {
      const got = await sha256File(ctx.abs(rel));
      hashed += 1;
      bytesHashed += got.bytes;
      if (got.sha256 !== manifest.files[rel].sha256 || got.bytes !== manifest.files[rel].bytes) shaBad.push(rel);
    });
  }
  const fold = new Map();
  for (const r of tree.files.keys()) {
    const k = r.normalize('NFC').toLowerCase();
    fold.set(k, [...(fold.get(k) || []), r]);
  }
  const foldTwins = [...fold.values()].filter((v) => v.length > 1);
  let listedBytes = 0;
  for (const r of listed) listedBytes += manifest.files[r].bytes;
  const byDir = {};
  for (const r of listed) {
    const d = r.includes('/') ? r.slice(0, r.indexOf('/')) : '(root)';
    byDir[d] ??= { n: 0, bytes: 0 };
    byDir[d].n += 1;
    byDir[d].bytes += manifest.files[r].bytes;
  }
  Object.assign(sec, {
    listed: listed.length,
    listedBytes,
    onDisk: tree.files.size,
    hashed,
    bytesHashed,
    byDir,
    missing,
    unlisted,
    sizeBad,
    shaBad,
    symlinks: tree.odd,
    emptyDirs: tree.emptyDirs,
    foldTwins,
  });
  if (missing.length) sec.fail(`${missing.length} listed file(s) missing on disk (first: ${missing[0]})`);
  if (unlisted.length) sec.fail(`${unlisted.length} unlisted file(s) on disk (first: ${unlisted[0]})`);
  if (sizeBad.length) sec.fail(`${sizeBad.length} size mismatch(es) (first: ${sizeBad[0]})`);
  if (shaBad.length) sec.fail(`${shaBad.length} sha256 mismatch(es) (first: ${shaBad[0]})`);
  if (tree.odd.length) sec.fail(`${tree.odd.length} symlink/non-regular entr(ies) (first: ${tree.odd[0].rel})`);
  if (foldTwins.length) sec.fail(`${foldTwins.length} path(s) collide under NFC+case folding`);
  if (tree.emptyDirs.length) sec.note(`empty director(ies) present (never shipped): ${tree.emptyDirs.join(', ')}`);
  if (!tree.files.has('manifest.json')) sec.fail('manifest.json missing');
  if (tree.files.size !== listed.length + 1) sec.fail(`on-disk count ${tree.files.size} != listed ${listed.length} + manifest.json`);
  return sec.done();
}

// ---------------------------------------------------------------------------
// B. reference manifest cross-check + original-entry accounting
// ---------------------------------------------------------------------------

/** Where an original entry's runtime copy lives (the stager's naming rules). */
export function runtimeRelOfEntry(entry) {
  const name = entry.name;
  if (name === 'assets/NanumBarunGothic.png') return 'fonts/NanumBarunGothic.ttf';
  if (name.endsWith('.mp3')) return `audio/${name}`;
  if (name === 'cmd.png' || name === 'script000.png' || name === 'xlsx.png') return `blobs/${name}/container.bin`;
  if (name.endsWith('.png')) return `containers/${name}`;
  return null;
}

export async function checkReference(ctx, { hash = true } = {}) {
  const t0 = nowMs();
  const sec = section('reference', t0);
  const { manifest, ref, repo, tree } = ctx;
  const runtime = ref.runtime || {};
  const rfiles = runtime.files || {};
  if (ref.game !== 6) sec.fail(`reference game ${ref.game} != 6`);
  if (runtime.root !== PACK_DIR) sec.fail(`reference runtime.root ${runtime.root} != ${PACK_DIR}`);
  // both manifests must agree pin-for-pin (the reference one also pins manifest.json itself)
  const mkeys = new Set([...Object.keys(manifest.files), 'manifest.json']);
  const rkeys = new Set(Object.keys(rfiles));
  const onlyM = [...mkeys].filter((k) => !rkeys.has(k));
  const onlyR = [...rkeys].filter((k) => !mkeys.has(k));
  const pinDiff = [];
  for (const k of mkeys) {
    if (k === 'manifest.json' || !rkeys.has(k)) continue;
    if (rfiles[k].bytes !== manifest.files[k].bytes || rfiles[k].sha256 !== manifest.files[k].sha256) pinDiff.push(k);
  }
  if (onlyM.length) sec.fail(`${onlyM.length} runtime file(s) pinned only by public/assets6/manifest.json (first: ${onlyM[0]})`);
  if (onlyR.length) sec.fail(`${onlyR.length} runtime file(s) pinned only by the reference manifest (first: ${onlyR[0]})`);
  if (pinDiff.length) sec.fail(`${pinDiff.length} pin(s) differ between the two manifests (first: ${pinDiff[0]})`);
  const man = rfiles['manifest.json'];
  let manifestSha = null;
  if (hash && man) {
    manifestSha = (await sha256File(ctx.abs('manifest.json'))).sha256;
    if (manifestSha !== man.sha256 || tree.files.get('manifest.json') !== man.bytes) sec.fail('manifest.json differs from the reference runtime pin');
  }
  // original entries
  const entries = ref.entries || [];
  const klass = {};
  const bad = [];
  const claimed = new Set();
  const names = new Set();
  const hexes = new Set();
  let preserved = 0;
  let dedupePointers = 0;
  entries.forEach((e, i) => {
    if (e.index !== i) bad.push(`entry ${i}: index ${e.index}`);
    if (names.has(e.name)) bad.push(`entry ${i}: duplicate name ${e.name}`);
    names.add(e.name);
    if (hexes.has(e.nameHex)) bad.push(`entry ${i}: duplicate nameHex`);
    hexes.add(e.nameHex);
    if (Buffer.from(e.name, 'utf8').toString('hex') !== e.nameHex) bad.push(`entry ${i}: nameHex != utf8(name) for ${e.name}`);
  });
  const refOnly = [];
  for (const e of entries) {
    if (e.path.startsWith(`${PACK_DIR}/`)) {
      // The entry's runtime copy lives at its own naming-rule path; `path` may instead point at a
      // byte-identical earlier file (docs/EXTRACTED_ASSETS.md: equal bytes are referenced, not duplicated).
      const rel = e.path.slice(PACK_DIR.length + 1);
      const want = runtimeRelOfEntry(e);
      const own = want && rfiles[want];
      if (!own || own.bytes !== e.bytes || own.sha256 !== e.sha256) bad.push(`${e.name}: no runtime file ${want} pinned to the original's bytes/sha256`);
      if (want && !mkeys.has(want)) bad.push(`${e.name}: runtime path ${want} is not in the staged record`);
      if (rel !== want) {
        const pin = rfiles[rel];
        if (!pin || pin.bytes !== e.bytes || pin.sha256 !== e.sha256) bad.push(`${e.name}: pointer ${rel} is not byte-identical to the original`);
        dedupePointers += 1;
      }
      claimed.add(want);
      const k = want ? want.split('/')[0] : '?';
      klass[k] = (klass[k] || 0) + 1;
    } else if (e.path.startsWith('reference/assets/rop6/files/')) {
      refOnly.push(e);
    } else {
      bad.push(`${e.name}: path ${e.path} outside the runtime and reference roots`);
    }
  }
  for (const e of refOnly) {
    const abs = path.join(repo, e.path);
    try {
      const got = hash ? await sha256File(abs) : { bytes: (await fsp.stat(abs)).size, sha256: e.sha256 };
      if (got.bytes !== e.bytes || got.sha256 !== e.sha256) bad.push(`${e.name}: preserved file ${e.path} differs from its pin`);
      else preserved += 1;
    } catch {
      bad.push(`${e.name}: preserved file ${e.path} missing`);
    }
  }
  klass['reference-only'] = refOnly.length;
  if (entries.length !== manifest.packEntries + 1) bad.push(`entries ${entries.length} != packEntries ${manifest.packEntries} + 1 font`);
  const last = entries[entries.length - 1];
  if (!last || last.index !== manifest.packEntries || last.name !== 'assets/NanumBarunGothic.png') bad.push('last entry is not the APK font');
  for (const b of bad.slice(0, 20)) sec.fail(b);
  if (bad.length > 20) sec.fail(`... and ${bad.length - 20} more entry problem(s)`);
  const derived = [...mkeys].filter((k) => !claimed.has(k));
  const derivedByDir = {};
  for (const k of derived) {
    const d = k.includes('/') ? k.slice(0, k.indexOf('/')) : k;
    derivedByDir[d] = (derivedByDir[d] || 0) + 1;
  }
  const blobDerived = derived.filter((k) => k.startsWith('blobs/'));
  const stray = derived.filter((k) => !k.startsWith('blobs/') && k !== 'image-index.json' && k !== 'manifest.json');
  if (stray.length) sec.fail(`${stray.length} runtime file(s) are neither an original copy nor a blob/index/manifest (first: ${stray[0]})`);
  Object.assign(sec, {
    originals: entries.length,
    runtimePins: rkeys.size,
    originalsByRuntimeDir: klass,
    dedupePointers,
    preservedOnlyInReference: refOnly.map((e) => ({ index: e.index, name: e.name, bytes: e.bytes, sha256: e.sha256, path: e.path })),
    preservedVerified: preserved,
    derivedRuntimeFiles: derived.length,
    derivedByDir,
    blobChildrenDerived: blobDerived.length,
    manifestSha,
    sourceApk: ref.source?.apk,
    sourcePack: ref.source?.container,
  });
  return sec.done();
}

// ---------------------------------------------------------------------------
// C. derived data (blobs, image-index.json, raw servables)
// ---------------------------------------------------------------------------

const BLOB_CONTAINERS = ['costume.png', 'gameui.png', 'slm.png', 'sprite.png'];

/** Expected blob rel of a container child path, exactly as the stager names it. */
export const blobRelOfChild = (container, childPath) => `blobs/${container.replace(/[^\w.\-]+/g, '_')}/${childPath.replace(/\//g, '_').replace(/^_/, '') || 'root'}.bin`;

/** Parse the image index (containers/image.png /0 mappings, /1 infos). */
export async function loadImageIndex(ctx, pack) {
  const bytes = await ctx.rel('containers/image.png');
  const parsed = pack.parseContainer(bytes, { name: 'image.png' });
  const kids = collectFiles(parsed.entries);
  const m = kids.get('/0');
  const i = kids.get('/1');
  if (!m || !i) throw new Error('image.png lacks /0 or /1');
  const mappings = pack.parseImageMappings(pack.decodeEntry(bytes, m, { name: 'image.png' }).data);
  const { sets } = pack.parseImageInfos(pack.decodeEntry(bytes, i, { name: 'image.png' }).data, mappings.count);
  return { mappings, sets, childPaths: [...kids.keys()] };
}

function collectFiles(entries, out = new Map()) {
  for (const e of entries) {
    if (e.file) out.set(e.path, e);
    else if (e.children) collectFiles(e.children, out);
  }
  return out;
}

export async function checkDerived(ctx) {
  const t0 = nowMs();
  const sec = section('derived', t0);
  const { manifest, tree } = ctx;
  const pack = await loadRepoModule('scripts/rop6-pack.mjs');
  let childrenChecked = 0;
  const perContainer = {};
  for (const name of BLOB_CONTAINERS) {
    const bytes = await ctx.rel(`containers/${name}`);
    const parsed = pack.parseContainer(bytes, { name });
    const kids = pack.decodeAllChildren(bytes, parsed, name);
    const want = new Map();
    for (const [p, { decoded }] of kids) want.set(blobRelOfChild(name, p), decoded.data);
    const prefix = `blobs/${name}/`;
    const have = Object.keys(manifest.files).filter((r) => r.startsWith(prefix));
    const extra = have.filter((r) => !want.has(r));
    const absent = [...want.keys()].filter((r) => !manifest.files[r]);
    if (extra.length) sec.fail(`${name}: ${extra.length} blob(s) are not container children (first: ${extra[0]})`);
    if (absent.length) sec.fail(`${name}: ${absent.length} container child(ren) have no blob (first: ${absent[0]})`);
    let same = 0;
    for (const [rel, data] of want) {
      const pin = manifest.files[rel];
      if (!pin) continue;
      if (data.length === pin.bytes && sha256Bytes(data) === pin.sha256) same += 1;
      else sec.fail(`${rel}: decoded child differs from the staged blob`);
      if (!tree.files.has(rel)) sec.fail(`${rel}: blob missing on disk`);
    }
    childrenChecked += same;
    perContainer[name] = { children: want.size, blobsListed: have.length, identical: same };
  }
  // image-index.json recomputed from image.png
  const idx = await loadImageIndex(ctx, pack);
  const doc = {
    kind: 'rop6.imageIndex',
    setCount: idx.mappings.count,
    array1: idx.mappings.array1,
    array2: idx.mappings.array2,
    sets: idx.sets.map((s) => ({ index: s.index, countA: s.countA, countB: s.countB, countC: s.countC, src: pack.setPixelSource(idx.mappings, s.index) })),
  };
  const indexText = await fsp.readFile(ctx.abs('image-index.json'), 'utf8');
  const indexOk = indexText === JSON.stringify(doc);
  if (!indexOk) sec.fail('image-index.json is not the recomputation from containers/image.png');
  // raw servables: script000 / xlsx / cmd
  const { decodeRoP6File } = await loadRepoModule('src/game/rop6/script.js');
  const { parseRoP6Tables } = await loadRepoModule('src/game/rop6/tables.js');
  const { decompressLzmaAlone } = await loadRepoModule('src/game/rop5/lzma.js');
  const scriptBytes = await ctx.rel('blobs/script000.png/container.bin');
  const sv = new DataView(scriptBytes.buffer, scriptBytes.byteOffset, scriptBytes.byteLength);
  if (sv.getUint32(0, true) !== 0 || sv.getUint32(8, true) !== scriptBytes.length) sec.fail('script000 framing (u32@0 == 0, u32@8 == length) fails');
  const script = decodeRoP6File(scriptBytes, { decompress: (p) => decompressLzmaAlone(p) });
  let blocks = 0;
  let commands = 0;
  for (const c of script.chunks) { blocks += c.blocks.length; for (const b of c.blocks) commands += b.commands.length; }
  if (script.chunks.length !== 367 || blocks !== 39618 || commands !== 303665) sec.fail(`script000 census ${script.chunks.length}/${blocks}/${commands} != 367/39618/303665`);
  const tables = parseRoP6Tables(await ctx.rel('blobs/xlsx.png/container.bin'));
  if (tables.setCount !== 34) sec.fail(`xlsx set count ${tables.setCount} != 34`);
  const cmd = await ctx.rel('blobs/cmd.png/container.bin');
  if (Buffer.from(cmd.subarray(0, 6)).toString('utf8') !== '-- /**') sec.fail('cmd.png is not the theater Lua text');
  Object.assign(sec, {
    blobContainers: perContainer,
    blobChildrenIdentical: childrenChecked,
    imageIndexRecomputed: indexOk,
    imageSets: idx.sets.length,
    imageFiles: idx.mappings.mapCount,
    script: { chunks: script.chunks.length, blocks, commands },
    xlsxSheets: tables.setCount,
  });
  return sec.done();
}

// ---------------------------------------------------------------------------
// D. image sets -> containers -> children (+ optional full decode)
// ---------------------------------------------------------------------------

export async function buildImageGraph(ctx, pack) {
  const idx = await loadImageIndex(ctx, pack);
  const setInfo = [];
  const containerNames = Object.keys(ctx.manifest.files).filter((r) => r.startsWith('containers/')).map((r) => r.slice('containers/'.length));
  const childOut = new Map(); // container -> Map(path -> outSize)
  for (const name of containerNames) {
    const bytes = await ctx.rel(`containers/${name}`);
    const parsed = pack.parseContainer(bytes, { name });
    const m = new Map();
    for (const [p, e] of collectFiles(parsed.entries)) m.set(p, e.file.outSize);
    childOut.set(name, m);
  }
  const usedChildren = new Map(containerNames.map((n) => [n, new Set()]));
  const problems = [];
  let images = 0;
  let rgbaBytes = 0;
  idx.sets.forEach((set) => {
    const src = pack.setPixelSource(idx.mappings, set.index);
    const kids = childOut.get(src.file);
    const info = { index: set.index, file: src.file, sub: src.sub, imageCount: set.images.length, placed: new Set(), ok: false };
    setInfo.push(info);
    if (!kids) { problems.push(`set ${set.index}: container ${src.file} not staged`); return; }
    const out = kids.get(`/${src.sub}`);
    if (out === undefined) { problems.push(`set ${set.index}: ${src.file} lacks child /${src.sub}`); return; }
    usedChildren.get(src.file).add(`/${src.sub}`);
    try {
      const split = pack.splitSetPixels(set, out);
      if (split.orphans.length) { problems.push(`set ${set.index}: ${split.orphans.length} orphan image(s)`); return; }
      for (const p of split.placements) {
        info.placed.add(p.imageIndex);
        images += 1;
        const im = set.images[p.imageIndex];
        rgbaBytes += im.w * im.h * 4;
      }
      if (info.placed.size !== set.images.length) { problems.push(`set ${set.index}: placed ${info.placed.size} of ${set.images.length} images`); return; }
      info.ok = true;
    } catch (err) {
      problems.push(`set ${set.index}: ${err.message}`);
    }
  });
  return { ...idx, setInfo, containerNames, childOut, usedChildren, problems, images, rgbaBytes };
}

export async function checkImages(ctx, { deep = false, graph = null } = {}) {
  const t0 = nowMs();
  const sec = section('images', t0);
  const { manifest } = ctx;
  const pack = await loadRepoModule('scripts/rop6-pack.mjs');
  const g = graph || await buildImageGraph(ctx, pack);
  for (const p of g.problems.slice(0, 20)) sec.fail(p);
  if (g.problems.length > 20) sec.fail(`... and ${g.problems.length - 20} more image-set problem(s)`);
  // containers: every image container referenced; every child of an image container used
  const imageContainers = g.containerNames.filter((n) => n === 'image.png' || /^image\d{2,}\.png$/.test(n));
  const blobContainers = g.containerNames.filter((n) => !imageContainers.includes(n));
  const unusedContainers = imageContainers.filter((n) => n !== 'image.png' && g.usedChildren.get(n).size === 0);
  const unusedChildren = [];
  for (const n of imageContainers) {
    if (n === 'image.png') continue;
    for (const p of g.childOut.get(n).keys()) if (!g.usedChildren.get(n).has(p)) unusedChildren.push(`${n}${p}`);
  }
  if (unusedContainers.length) sec.fail(`${unusedContainers.length} image container(s) no set maps to (first: ${unusedContainers[0]})`);
  if (unusedChildren.length) sec.fail(`${unusedChildren.length} image-container child(ren) no set maps to (first: ${unusedChildren[0]})`);
  const wantImages = manifest.counts.stagedImages;
  const wantBytes = manifest.counts.stagedRgbaBytes;
  if (g.images !== wantImages) sec.fail(`images placed ${g.images} != manifest stagedImages ${wantImages}`);
  if (g.rgbaBytes !== wantBytes) sec.fail(`rgba bytes ${g.rgbaBytes} != manifest stagedRgbaBytes ${wantBytes}`);
  if (g.sets.length !== manifest.counts.imageSets) sec.fail(`sets ${g.sets.length} != manifest imageSets ${manifest.counts.imageSets}`);
  if (g.mappings.mapCount !== manifest.counts.imageFiles) sec.fail(`image files ${g.mappings.mapCount} != manifest imageFiles ${manifest.counts.imageFiles}`);
  if (imageContainers.length - 1 !== manifest.counts.imageFiles) sec.fail(`staged image containers ${imageContainers.length - 1} != imageFiles ${manifest.counts.imageFiles}`);
  if (manifest.counts.fttContainers !== g.containerNames.length) sec.fail(`containers/ holds ${g.containerNames.length}, manifest fttContainers ${manifest.counts.fttContainers}`);
  if (manifest.orphans.length !== 0 || manifest.counts.orphans !== 0) sec.fail('manifest records orphan images');
  // the hot-JSON path (`images/setNNNN_imgNN.json`, assets.js loadViaHotJson) is never taken: HOT_SETS is empty by measurement
  const hotFiles = Object.keys(manifest.files).filter((r) => r.startsWith('images/'));
  if (manifest.delivery.hotSets.length !== 0 || hotFiles.length !== 0 || manifest.counts.hotImages !== 0) sec.fail('hot image sets are staged: the loader would request images/*.json');
  let childCount = 0;
  let decodedBytes = 0;
  for (const m of g.childOut.values()) { childCount += m.size; for (const v of m.values()) decodedBytes += v; }
  const recorded = manifest.containers.filter((c) => c.decodedBytes !== null).reduce((a, c) => a + c.decodedBytes, 0);
  if (decodedBytes !== recorded) sec.fail(`container header sizes sum ${decodedBytes} != manifest decodedBytes ${recorded}`);
  Object.assign(sec, {
    imageSets: g.sets.length,
    imageSetsResolved: g.setInfo.filter((s) => s.ok).length,
    imageRecords: g.images,
    rgbaBytes: g.rgbaBytes,
    imageContainers: imageContainers.length,
    blobContainers,
    containerChildren: childCount,
    childHeaderBytes: decodedBytes,
    unusedContainers,
    unusedChildren: unusedChildren.length,
    deep: null,
  });
  if (deep) sec.deep = await deepDecode(ctx, imageContainers.concat(blobContainers), sec);
  return sec.done();
}

/** Decode every child of the given containers in <= 2 worker threads; each child must
 *  decode to exactly its header size. Returns { children, bytes, ms }. */
async function deepDecode(ctx, names, sec) {
  const { Worker } = await import('node:worker_threads');
  const t0 = nowMs();
  const queue = [...names];
  const out = { children: 0, bytes: 0, failed: [] };
  const url = import.meta.url;
  const runWorker = () => new Promise((resolve, reject) => {
    const w = new Worker(new URL(url), { workerData: { deepWorker: true, repo: ctx.repo, queue } });
    w.on('message', (m) => {
      if (m.next) w.postMessage({ name: queue.shift() ?? null });
      else if (m.done) { out.children += m.children; out.bytes += m.bytes; out.failed.push(...m.failed); }
    });
    w.on('error', reject);
    w.on('exit', () => resolve());
  });
  await Promise.all(Array.from({ length: MAX_CONCURRENCY }, runWorker));
  for (const f of out.failed.slice(0, 10)) sec.fail(`deep decode: ${f}`);
  out.ms = nowMs() - t0;
  return out;
}

// ---------------------------------------------------------------------------
// E. reference lanes: ids the decoded data names -> present files
// ---------------------------------------------------------------------------

/** A lane result: refs counted, distinct targets, anything unresolved named. */
function lane(name, cite) {
  return { name, cite, refs: 0, targets: new Set(), unresolved: [], notes: [] };
}

export async function loadLaneContext(ctx, graph = null) {
  const pack = await loadRepoModule('scripts/rop6-pack.mjs');
  const spriteMod = await loadRepoModule('src/render/rop6/sprite.js');
  const fieldMod = await loadRepoModule('src/render/rop6/field.js');
  const formsMod = await loadRepoModule('src/ui/rop6/forms.js');
  const costumeMod = await loadRepoModule('src/render/rop6/costume.js');
  const tablesMod = await loadRepoModule('src/game/rop6/tables.js');
  const scriptMod = await loadRepoModule('src/game/rop6/script.js');
  const lzma = await loadRepoModule('src/game/rop5/lzma.js');
  const effects = await loadRepoModule('src/render/rop6/effects.js');
  const g = graph || await buildImageGraph(ctx, pack);
  const spriteCount = Number(new DataView((await ctx.rel('blobs/sprite.png/0.bin')).buffer).getUint32(0, true));
  const sprites = [];
  for (let i = 0; i < spriteCount; i += 1) sprites.push(spriteMod.parseRoP6SpriteSet(await ctx.rel(`blobs/sprite.png/1_${i}.bin`), i));
  const tables = tablesMod.parseRoP6Tables(await ctx.rel('blobs/xlsx.png/container.bin'));
  const scriptBytes = await ctx.rel('blobs/script000.png/container.bin');
  const script = scriptMod.decodeRoP6File(scriptBytes, { decompress: (p) => lzma.decompressLzmaAlone(p) });
  const slmIndex = await ctx.rel('blobs/slm.png/0.bin');
  return { pack, spriteMod, fieldMod, formsMod, costumeMod, tablesMod, scriptMod, effects, graph: g, spriteCount, sprites, tables, script, slmIndex, resolver: fieldMod.createRoP6SlmResolver(slmIndex) };
}

/** Image-set reference check: set in range, container + child staged, image placed. */
function imageRefProblem(L, set, img) {
  if (!Number.isInteger(set) || set < 0 || set >= L.graph.setInfo.length) return `image-set ${set} outside 0..${L.graph.setInfo.length - 1}`;
  const info = L.graph.setInfo[set];
  if (!info.ok) return `image-set ${set} has no staged pixels`;
  if (img !== undefined && img !== null && (!Number.isInteger(img) || img < 0 || !info.placed.has(img))) return `image ${img} of set ${set} (${info.imageCount} images)`;
  return null;
}

function spriteRefProblem(L, set, data) {
  if (!Number.isInteger(set) || set < 0 || set >= L.spriteCount) return `sprite-set ${set} outside 0..${L.spriteCount - 1}`;
  const sp = L.sprites[set];
  if (data !== undefined && data !== null && data !== 0xffff && (data < 0 || data >= sp.header.dataCount)) return `data ${data} of sprite-set ${set} (${sp.header.dataCount} datas)`;
  return imageRefProblem(L, sp.header.imageSetNo, null) ? `sprite-set ${set}: ${imageRefProblem(L, sp.header.imageSetNo, null)}` : null;
}

const sheetView = (L, n) => {
  const sh = L.tables.sheets[`SET_${String(n).padStart(2, '0')}`];
  return { sh, dv: new DataView(sh.rows.buffer, sh.rows.byteOffset, sh.rows.byteLength) };
};

export async function checkLanes(ctx, { L = null, graph = null } = {}) {
  const t0 = nowMs();
  const sec = section('lanes', t0);
  L = L || await loadLaneContext(ctx, graph);
  const lanes = [];
  const reached = { sprite: new Set(), image: new Set(), map: new Set() };
  const add = (l, ok, why, targetKind, target) => {
    l.refs += 1;
    if (target !== undefined && target !== null) l.targets.add(target);
    if (!ok) l.unresolved.push(why);
    if (ok && targetKind && target !== undefined) reached[targetKind].add(target);
  };

  // E1. sprite sets -> image sets (all 1,156)
  const eSprites = lane('sprite.png sets -> image sets', 'sprite.png/0.bin count; set header u32@4 = imageSetNo (sprite.js SetSpriteSetInfo @0x1c2585)');
  const partOob = [];
  L.sprites.forEach((sp, i) => {
    const probs = [];
    if (sp.header.setNo !== i) probs.push(`header.setNo ${sp.header.setNo} != file index ${i}`);
    const ip = imageRefProblem(L, sp.header.imageSetNo, null);
    if (ip) probs.push(ip);
    else {
      let mx = -1;
      for (const f of sp.frames) for (const p of f.parts) mx = Math.max(mx, p.image);
      if (mx >= L.graph.setInfo[sp.header.imageSetNo].imageCount) partOob.push({ set: i, imageSet: sp.header.imageSetNo, maxPartImage: mx, imageCount: L.graph.setInfo[sp.header.imageSetNo].imageCount });
    }
    add(eSprites, probs.length === 0, `sprite set ${i}: ${probs.join('; ')}`, null, sp.header.imageSetNo);
  });
  eSprites.partImageOutOfRange = partOob;
  lanes.push(eSprites);

  // E2. SLM: 542 map records
  const eSlm = lane('slm.png map records', 'slm.png/0.bin ids[i] keys child index i (field.js createRoP6SlmResolver; LoadFieldData @0x2057b0)');
  const slmSprites = new Set();
  let slmChildren = 0;
  let motionOob = 0;
  const motionOobList = [];
  const slmDefs = [];
  for (let i = 0; i < L.resolver.count; i += 1) {
    const id = L.resolver.ids[i];
    const f = L.resolver.fileOf(id);
    const rel = f.path;
    if (f.refusal || !ctx.manifest.files[rel]) { add(eSlm, false, `map ${id}: no staged record (${f.refusal || rel})`); continue; }
    let parsed;
    try { parsed = L.fieldMod.parseRoP6Field(await ctx.rel(rel), id); } catch (err) { add(eSlm, false, `map ${id}: ${err.message}`); continue; }
    const probs = [];
    for (const [what, off] of [['name', parsed.header.nameOff], ['desc', parsed.header.descOff]]) {
      if (off < 0) continue; // -1 = none (@0x1ab170)
      const at = L.resolver.namesOff + off;
      const end = at < L.slmIndex.length ? L.slmIndex.indexOf(0, at) : -1;
      if (end < 0) probs.push(`${what} offset ${off} leaves the 0.bin names region`);
      else { try { new TextDecoder('utf-8', { fatal: true }).decode(L.slmIndex.subarray(at, end)); } catch { probs.push(`${what} string at ${off} is not UTF-8`); } }
    }
    if (parsed.header.uid !== id) probs.push(`record uid ${parsed.header.uid} != map id ${id}`);
    if (L.resolver.idOf(i) !== id) probs.push('duplicate id lost the key');
    for (const c of parsed.children) {
      if (c.type !== 3) continue;
      slmChildren += 1;
      const sp = spriteRefProblem(L, c.setNo, null);
      if (sp) { probs.push(`child uid ${c.uid}: ${sp}`); continue; }
      slmSprites.add(c.setNo);
      if (c.motion >= L.sprites[c.setNo].header.dataCount) {
        motionOob += 1;
        if (motionOobList.length < 40) motionOobList.push({ map: id, uid: c.uid, set: c.setNo, motion: c.motion, dataCount: L.sprites[c.setNo].header.dataCount });
      }
    }
    slmDefs.push(id);
    add(eSlm, probs.length === 0, `map ${id}: ${probs.join('; ')}`, null, id);
  }
  for (const s of slmSprites) reached.sprite.add(s);
  eSlm.spriteChildren = slmChildren;
  eSlm.distinctSpriteSets = slmSprites.size;
  eSlm.motionBeyondDataCount = { count: motionOob, sample: motionOobList };
  eSlm.absentIdsInRange = [];
  for (let id = 0; id <= Math.max(...L.resolver.ids); id += 1) if (L.resolver.fileOf(id).refusal) eSlm.absentIdsInRange.push(id);
  lanes.push(eSlm);

  // E3. map ids named by the script (ChangeMap ops 72/73) and SET_15 hubs
  const eMaps = lane('map ids named by data (ChangeMap op72/op73, SET_15 hubs)', 'op72 u16@8 / op73 u32@8 -> ChangeMap @0x15f2f8 (boot.js); SET_15 s16@+0x14 = hub map (@0x17644e)');
  const mapCmds = { 72: 0, 73: 0 };
  const mapIds = new Set();
  for (const c of L.script.chunks) {
    for (const b of c.blocks) {
      for (const cmd of b.commands) {
        if (cmd.op !== 72 && cmd.op !== 73) continue;
        const dv = new DataView(cmd.args.buffer, cmd.args.byteOffset, cmd.args.byteLength);
        const id = cmd.op === 72 ? dv.getUint16(0, true) : dv.getUint32(0, true);
        mapCmds[cmd.op] += 1;
        mapIds.add(id);
        const r = L.resolver.fileOf(id);
        add(eMaps, !r.refusal && !!ctx.manifest.files[r.path], `block ${b.id} op${cmd.op}: map ${id}: ${r.refusal || 'record file missing'}`, 'map', id);
      }
    }
  }
  const s15 = sheetView(L, 15);
  const hubs = [];
  for (let r = 0; r < s15.sh.count; r += 1) {
    const id = s15.dv.getInt16(r * s15.sh.stride + 0x14, true);
    hubs.push(id);
    if (id < 0) continue;
    const res = L.resolver.fileOf(id);
    add(eMaps, !res.refusal && !!ctx.manifest.files[res.path], `SET_15 row ${r}: hub map ${id}: ${res.refusal || 'record file missing'}`, 'map', id);
  }
  eMaps.commands = mapCmds;
  eMaps.distinctMaps = mapIds.size;
  eMaps.hubMaps = hubs;
  lanes.push(eMaps);

  // E4. gameui forms: kind-4 SpriteGroup slots (set,data) pairs
  const eUi = lane('gameui.png sprite groups -> sprite sets', 'gameui 0.bin u32@0 forms; kind-4 leaf tail = u16 (set,data) pairs until (-1,-1) (boot.js rop6SpriteGroupSlots)');
  const forms = [];
  const info = await ctx.rel('blobs/gameui.png/0.bin');
  const formCount = new DataView(info.buffer, info.byteOffset).getUint32(0, true);
  for (let i = 0; i < formCount; i += 1) forms.push(await ctx.rel(`blobs/gameui.png/1_${i}.bin`));
  const parsedForms = L.formsMod.parseRoP6Forms(info, forms);
  let dataUnset = 0;
  const walkCtl = (c, fn) => { fn(c); for (const k of c.children || []) walkCtl(k, fn); };
  const uiSets = new Set();
  for (const form of parsedForms.forms) {
    for (const c0 of form.children) {
      walkCtl(c0, (c) => {
        if (c.kind !== 4) return;
        const raw = c.tail.raw;
        for (let i = 0; i + 4 <= raw.length; i += 4) {
          const set = raw[i] | (raw[i + 1] << 8);
          const data = raw[i + 2] | (raw[i + 3] << 8);
          if (set === 0xffff && data === 0xffff) break;
          if (data === 0xffff) dataUnset += 1;
          const p = spriteRefProblem(L, set, data);
          add(eUi, !p, `form ${form.formId}: ${p}`, 'sprite', set);
          if (!p) uiSets.add(set);
        }
      });
    }
  }
  eUi.forms = formCount;
  eUi.slotsWithDataUnset = dataUnset;
  lanes.push(eUi);

  // E5. costume catalogue image sets
  const eCos = lane('costume.png catalogue -> image sets', 'layer +8 base set, costume +0x10 row set / +0x14 cut, match +4 set (costume.js)');
  const cinfo = await ctx.rel('blobs/costume.png/0.bin');
  const cn = new DataView(cinfo.buffer, cinfo.byteOffset).getUint32(0, true);
  const crec = [];
  for (let i = 0; i < cn; i += 1) crec.push(await ctx.rel(`blobs/costume.png/1_${i}.bin`));
  const cat = L.costumeMod.parseRoP6CostumeCatalog({ info: cinfo, records: crec });
  const cosRef = (what, set, img) => {
    const s = set | 0;
    if (s < 0) return; // LoadImgSet(id < 0) returns 0 (@0x1a0060): the engine's own "none"
    const p = imageRefProblem(L, s, img === undefined ? null : img | 0);
    add(eCos, !p, `${what}: ${p}`, 'image', s);
  };
  for (const m of cat.models) {
    m.layers.forEach((l, i) => cosRef(`model ${m.index} layer ${i} base`, l.baseSet));
    m.parts.forEach((p, pi) => p.costumes.forEach((c, ci) => {
      cosRef(`model ${m.index} part ${pi} costume ${ci} row`, c.rowSet, (c.rowSet | 0) < 0 ? undefined : c.rowCut);
      c.matches.forEach((mt, k) => cosRef(`model ${m.index} part ${pi} costume ${ci} match ${k}`, mt.imgSet));
    }));
  }
  eCos.models = cat.models.length;
  lanes.push(eCos);

  // E6. SET_13 char -> costume model record
  const eChar = lane('SET_13 characters -> costume.png model records', 'SET_13 s16@+6 = model index (@0x1614d2-0x1614e0); -1 = none');
  const s13 = sheetView(L, 13);
  const modelFiles = new Set(cat.models.map((m) => m.index));
  for (let r = 0; r < s13.sh.count; r += 1) {
    const mi = s13.dv.getInt16(r * s13.sh.stride + 6, true);
    if (mi < 0) continue;
    add(eChar, modelFiles.has(mi) && !!ctx.manifest.files[`blobs/costume.png/1_${mi}.bin`], `SET_13 row ${r}: model ${mi} has no record`, null, mi);
  }
  lanes.push(eChar);

  // E7. SET_09 op182 effect sprites (+ cross-check with the code constant) and the script's use
  const eEff = lane('SET_09 / op182 LoadEffSpr -> sprite sets', 'GetEffSprRealIdx @0x1602d4: sxth[row*4], bound = count (effects.js ROP6_EFFSPR_SETMAP)');
  const s09 = sheetView(L, 9);
  const s09Vals = [];
  for (let r = 0; r < s09.sh.count; r += 1) s09Vals.push(s09.dv.getInt16(r * 4, true));
  if (JSON.stringify(s09Vals) !== JSON.stringify([...L.effects.ROP6_EFFSPR_SETMAP])) eEff.unresolved.push('SET_09 differs from effects.js ROP6_EFFSPR_SETMAP');
  s09Vals.forEach((v, r) => { const p = spriteRefProblem(L, v, null); add(eEff, !p, `SET_09 row ${r}: ${p}`, 'sprite', v); });
  const effUsed = new Set();
  for (const c of L.script.chunks) for (const b of c.blocks) for (const cmd of b.commands) {
    if (cmd.op !== 182) continue;
    const dv = new DataView(cmd.args.buffer, cmd.args.byteOffset, cmd.args.byteLength);
    const set = dv.getUint16(0, true);
    effUsed.add(set);
    if (set >= s09Vals.length) add(eEff, false, `block ${b.id} op182 set ${set} outside SET_09 (${s09Vals.length})`);
  }
  eEff.op182SetsUsed = [...effUsed].sort((a, b) => a - b);
  lanes.push(eEff);

  // E8. direct image-set columns of the xlsx sheets whose reader is cited in the repo
  const cols = [
    ['SET_11 item icons', 11, 28, 18, 20, 'DrawItemIdx @0x14dcac: s16@+0x12 set, u16@+0x14 image (inven.js ROP6_INVEN_ROW)'],
    ['SET_21 collection artwork', 21, 12, 8, 10, 'LoadImgSet(s16 row+8) @0x169e88, cut s16 row+0xa (collection.js)'],
    ['SET_18 recap art', 18, 16, 2, null, 'LoadImgSet(s16[row+2],1) @0x157374 (summary.js)'],
  ];
  for (const [name, n, stride, setAt, imgAt, cite] of cols) {
    const l = lane(`${name} -> image sets`, cite);
    const { sh, dv } = sheetView(L, n);
    if (sh.stride !== stride) l.unresolved.push(`${name}: stride ${sh.stride} != ${stride}`);
    for (let r = 0; r < sh.count; r += 1) {
      const set = dv.getInt16(r * sh.stride + setAt, true);
      if (set < 0) { l.notes.push(`row ${r}: none (-1)`); continue; }
      const img = imgAt === null ? null : (n === 11 ? dv.getUint16(r * sh.stride + imgAt, true) : dv.getInt16(r * sh.stride + imgAt, true));
      const p = imageRefProblem(L, set, img);
      add(l, !p, `${name} row ${r}: ${p}`, 'image', set);
    }
    l.notes = l.notes.length > 3 ? [`${l.notes.length} rows carry -1 (no art)`] : l.notes;
    lanes.push(l);
  }

  // E9. fixed host constants (named in code with their reader)
  const eConst = lane('fixed host constants', 'qte.js widget sets 27/28 (LoadImgSet @0x1a468e/@0x1a450e), costume state-3 row set 100 cut 6 (@0x184b60), screenrate BG set 465 (SET_07 row 104), title sprite set 394 (boot.js)');
  const consts = [['qte rush widget', 'image', 28, 0], ['qte release widget', 'image', 27, 0], ['costume state-3 row', 'image', 100, 6], ['screenrate BG', 'image', 465, 0], ['title sprite set', 'sprite', 394, null], ['ring sprite set 135', 'sprite', 135, null], ['timing art sprite set 22', 'sprite', 22, null]];
  for (const [what, kind, set, img] of consts) {
    const p = kind === 'image' ? imageRefProblem(L, set, img) : spriteRefProblem(L, set, null);
    add(eConst, !p, `${what}: ${p}`, kind === 'image' ? 'image' : 'sprite', set);
  }
  lanes.push(eConst);

  // E10. the named art tables the host modules export (set / data pairs the guest hard-codes)
  const eArt = lane('named host art tables (exported constants)', 'effects.js FOCUSLINE/QUICKSCROLLLINE/heartbeat/QTE; inplay-art.js minigame + talent sets; spritestate.js menu sets; backlog/field/timer/timing/cashshop/mainmenu constants (each cites its guest address)');
  const mods = {};
  for (const [k, rel] of Object.entries({
    effects: 'src/render/rop6/effects.js',
    inplay: 'src/render/rop6/inplay-art.js',
    spritestate: 'src/render/rop6/spritestate.js',
    backlog: 'src/render/rop6/backlog-paint.js',
    field: 'src/render/rop6/field.js',
    timer: 'src/game/rop6/timer.js',
    timing: 'src/render/rop6/timing-paint.js',
    cashshop: 'src/ui/rop6/cashshop.js',
    mainmenu: 'src/render/rop6/mainmenu-paint.js',
  })) mods[k] = await loadRepoModule(rel);
  const spr = (what, set, data) => { const p = spriteRefProblem(L, set, data); add(eArt, !p, `${what}: ${p}`, 'sprite', set); };
  const img = (what, set, image) => { const p = imageRefProblem(L, set, image); add(eArt, !p, `${what}: ${p}`, 'image', set); };
  mods.effects.ROP6_FOCUSLINE_SUBTYPES.forEach(([set, data], i) => spr(`FocusLine subtype ${i}`, set, data));
  mods.effects.ROP6_QUICKSCROLLLINE_SUBTYPES.forEach(([set, data], i) => spr(`QuickScrollLine subtype ${i}`, set, data));
  spr('talent heartbeat', mods.effects.ROP6_TALENT_HEARTBEAT_SET);
  spr('QTE element', mods.effects.ROP6_QTE_ELEMENT_SET);
  for (const [spriteSet, imageSet] of Object.entries(mods.inplay.ROP6_INPLAY_IMAGE_SETS)) {
    spr(`in-play sprite set ${spriteSet}`, Number(spriteSet));
    if (L.sprites[Number(spriteSet)]?.header.imageSetNo !== imageSet) add(eArt, false, `ROP6_INPLAY_IMAGE_SETS ${spriteSet} -> ${imageSet} != blob header ${L.sprites[Number(spriteSet)]?.header.imageSetNo}`);
  }
  img('pass-decode try-count image font', mods.inplay.ROP6_PASSDECODE_TRY_SET);
  for (const n of mods.spritestate.ROP6_MENU_ROW_SPRITE_SETS) spr('menu row sprite set', n);
  for (const [k, n] of Object.entries(mods.spritestate.ROP6_MENU_CHROME_SETS)) spr(`menu chrome ${k}`, n);
  spr('backlog rule', mods.backlog.ROP6_BACKLOG_RULE_SET);
  spr('backlog voice button', mods.backlog.ROP6_BACKLOG_VOICE_ART.set, mods.backlog.ROP6_BACKLOG_VOICE_ART.data);
  spr('field touch ring', mods.field.ROP6_FIELD_TOUCH_SET);
  const hud = mods.timer.ROP6_TIMER_HUD_ART;
  spr('timer HUD frame', hud.spriteSet, hud.restData);
  spr('timer HUD frame (appear)', hud.spriteSet, hud.appearData);
  for (let k = 0; k < 10; k += 1) img(`timer digit font image ${hud.digitFirstImage + k}`, hud.digitSet, hud.digitFirstImage + k);
  const sel = mods.timer.ROP6_TIMER_SELECT_ART;
  spr('timer select gauge frame', sel.spriteSet);
  img('timer select gauge', sel.gaugeSet, sel.gaugeImage);
  const ta = mods.timing.ROP6_TIMING_ART;
  for (const [role, v] of Object.entries(ta)) {
    if (role === 'set' || role === 'windowArgb') continue;
    for (const d of typeof v === 'number' ? [v] : Object.values(v)) spr(`timing art ${role}`, ta.set, d);
  }
  spr('cashshop', mods.cashshop.ROP6_CASHSHOP_SET_ID);
  spr('cashshop restore', mods.cashshop.ROP6_CASHSHOP_RESTORE_SET_ID);
  for (const n of mods.mainmenu.ROP6_MAINMENU_PLACED_SETS) spr('main-menu placed set', n);
  lanes.push(eArt);

  for (const l of lanes) {
    if (l.unresolved.length) sec.fail(`${l.name}: ${l.unresolved.length} unresolved reference(s) (first: ${l.unresolved[0]})`);
  }
  // data anomalies kept as findings (native data, nothing fabricated)
  if (partOob.length) {
    const reachedSprite = new Set([...reached.sprite]);
    for (const p of partOob) {
      const live = reachedSprite.has(p.set);
      sec.note(`sprite set ${p.set} (image set ${p.imageSet}, ${p.imageCount} image(s)) has frame parts naming image ${p.maxPartImage}: native data anomaly; ${live ? 'REFERENCED by a decoded lane' : 'referenced by no decoded lane'}`);
      if (live) sec.fail(`sprite set ${p.set} has out-of-range part images and is referenced`);
    }
  }
  if (motionOob) sec.note(`${motionOob} SLM sprite child(ren) carry a motion >= dataCount of their sprite set (SetActionIndex @0x1c337c takes it as the data index; the engine's own bounds guard decides, no file is involved)`);
  const summary = lanes.map((l) => ({
    name: l.name,
    refs: l.refs,
    distinctTargets: l.targets.size,
    unresolved: l.unresolved.length,
    ...(l.notes.length ? { notes: l.notes } : {}),
    ...Object.fromEntries(Object.entries(l).filter(([k]) => !['name', 'cite', 'refs', 'targets', 'unresolved', 'notes'].includes(k))),
  }));
  // usage census of what the decoded lanes reach (lower bound: hud/qte/theater/minigame code paths name more)
  const spriteReachedAll = reached.sprite;
  const imageViaSprites = new Set();
  for (const s of spriteReachedAll) imageViaSprites.add(L.sprites[s].header.imageSetNo);
  for (const s of reached.image) imageViaSprites.add(s);
  Object.assign(sec, {
    lanes: summary,
    census: {
      spriteSets: L.spriteCount,
      spriteSetsReachedByDecodedLanes: spriteReachedAll.size,
      imageSets: L.graph.setInfo.length,
      imageSetsReachedByDecodedLanes: imageViaSprites.size,
      mapRecords: L.resolver.count,
      mapIdsNamedByScriptOrHubs: eMaps.targets.size,
      mapRecordsNotNamedByScriptOrHubs: L.resolver.count - [...eMaps.targets].filter((id) => L.resolver.indexOf(id) >= 0).length,
    },
  });
  sec.L = L; // handed to later sections; stripped before output
  return sec.done();
}

// ---------------------------------------------------------------------------
// F. literal asset paths in the host code
// ---------------------------------------------------------------------------

async function listJs(dirAbs) {
  const out = [];
  for (const e of await fsp.readdir(dirAbs, { withFileTypes: true })) {
    const p = path.join(dirAbs, e.name);
    if (e.isDirectory()) out.push(...await listJs(p));
    else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}

export async function checkCode(ctx, { L = null } = {}) {
  const t0 = nowMs();
  const sec = section('code', t0);
  const roots = ['src/game/rop6', 'src/render/rop6', 'src/ui/rop6'].map((d) => path.join(ctx.repo, d));
  const files = [path.join(ctx.repo, 'src/app.js'), ...(await Promise.all(roots.map(listJs))).flat()];
  const lit = new Map(); // rel -> Set(files)
  const templ = new Map(); // family -> Set(files)
  const re = /(blobs\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.${}-]+|containers\/[A-Za-z0-9_.${}-]+\.png|fonts\/[A-Za-z0-9_.-]+\.ttf|image-index\.json|manifest(?:\.boot)?\.json)/g;
  for (const f of files) {
    let text = await fsp.readFile(f, 'utf8');
    if (f.endsWith(`${path.sep}app.js`) && f.includes(`${path.sep}src${path.sep}app.js`)) {
      // app.js hosts all six packs: only startRoP6() (up to the next pack's start function) is pack 6
      const a = text.indexOf('async function startRoP6()');
      const b = text.indexOf('\nasync function start', a + 10);
      if (a < 0) { sec.fail('src/app.js has no startRoP6()'); continue; }
      text = text.slice(a, b < 0 ? text.length : b);
    }
    for (const m of text.matchAll(re)) {
      let s = m[1].replace(/[.,;)]+$/, '');
      const name = path.relative(ctx.repo, f).split(path.sep).join('/');
      if (/\$\{|\$$|_$/.test(s)) {
        const fam = s.replace(/\$\{[^}]*\}.*$/, '').replace(/\$.*$/, '');
        if (!templ.has(fam)) templ.set(fam, new Set());
        templ.get(fam).add(name);
      } else {
        if (!lit.has(s)) lit.set(s, new Set());
        lit.get(s).add(name);
      }
    }
  }
  // no root-absolute pack URL anywhere the page can reach: the site is served under a sub-path (/roomofprey/),
  // so "/assets6/..." would 404 there while the relative `assets6/...` the host uses keeps working
  const rootAbsolute = [];
  for (const f of [...files, path.join(ctx.repo, 'public/styles.css'), path.join(ctx.repo, 'public/index.html')]) {
    const text = await fsp.readFile(f, 'utf8');
    if (/['"`(]\/assets6(?:\/|['"`)])/.test(text)) rootAbsolute.push(path.relative(ctx.repo, f).split(path.sep).join('/'));
  }
  if (rootAbsolute.length) sec.fail(`root-absolute /assets6 URL in ${rootAbsolute.join(', ')} (404s under a sub-path deploy)`);
  const unresolved = [];
  const resolved = [];
  for (const [rel, srcs] of lit) {
    // manifest.boot.json is build-derived (dist only; the client falls back to manifest.json);
    // manifest.json is the record itself.
    if (rel === 'manifest.json' || rel === 'manifest.boot.json' || ctx.manifest.files[rel]) resolved.push(rel);
    else unresolved.push({ rel, files: [...srcs] });
  }
  // template families: the directory must exist in the record, and the id spaces must be fully staged
  const families = [];
  for (const [fam, srcs] of templ) {
    const dir = fam.endsWith('_') ? fam.slice(0, fam.lastIndexOf('/') + 1) : fam;
    const has = Object.keys(ctx.manifest.files).some((r) => r.startsWith(dir));
    families.push({ family: fam, dir, present: has, sources: [...srcs].sort() });
    if (!has) unresolved.push({ rel: fam, files: [...srcs], why: 'template family has no staged files' });
  }
  // id spaces behind the templates: contiguous 0..N-1 staged
  const contiguous = (dir, prefix, count) => {
    const miss = [];
    for (let i = 0; i < count; i += 1) if (!ctx.manifest.files[`${dir}${prefix}${i}.bin`]) miss.push(i);
    return miss;
  };
  const spaces = {};
  if (L) {
    spaces['blobs/sprite.png/1_<set>'] = { count: L.spriteCount, missing: contiguous('blobs/sprite.png/', '1_', L.spriteCount) };
    spaces['blobs/slm.png/1_<index>'] = { count: L.resolver.count, missing: contiguous('blobs/slm.png/', '1_', L.resolver.count) };
    spaces['blobs/gameui.png/1_<form>'] = { count: 56, missing: contiguous('blobs/gameui.png/', '1_', 56) };
    spaces['blobs/costume.png/1_<model>'] = { count: 28, missing: contiguous('blobs/costume.png/', '1_', 28) };
    for (const [k, v] of Object.entries(spaces)) if (v.missing.length) sec.fail(`${k}: ${v.missing.length} id(s) not staged (first: ${v.missing[0]})`);
  }
  if (unresolved.length) sec.fail(`${unresolved.length} literal/template asset path(s) in code resolve to no staged file (first: ${unresolved[0].rel})`);
  Object.assign(sec, { sourceFiles: files.length, rootAbsolute, literalPaths: resolved.length, literals: resolved.sort(), templateFamilies: families, idSpaces: Object.fromEntries(Object.entries(spaces).map(([k, v]) => [k, { count: v.count, missing: v.missing.length }])), unresolved });
  return sec.done();
}

// ---------------------------------------------------------------------------
// G. audio
// ---------------------------------------------------------------------------

const MPEG_BR = {
  '1:1': [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
  '1:2': [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
  '1:3': [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  '2:1': [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
  '2:2': [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
  '2:3': [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};
const MPEG_SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

/** MPEG audio frame length at b[i] (bytes), or 0 when no valid header sits there. */
export function mpegFrameLength(b, i) {
  if (i + 4 > b.length || b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) return 0;
  const v = (b[i + 1] >> 3) & 3;
  const l = (b[i + 1] >> 1) & 3;
  const br = (b[i + 2] >> 4) & 15;
  const sr = (b[i + 2] >> 2) & 3;
  const pad = (b[i + 2] >> 1) & 1;
  if (v === 1 || l === 0 || br === 0 || br === 15 || sr === 3) return 0;
  const ver = v === 3 ? 1 : 2;
  const layer = 4 - l;
  const rate = MPEG_BR[`${ver}:${layer}`][br] * 1000;
  const srate = MPEG_SR[v][sr];
  if (layer === 1) return (Math.floor((12 * rate) / srate) + pad) * 4;
  const spf = layer === 3 && ver === 2 ? 576 : 1152;
  return Math.floor(((spf / 8) * rate) / srate) + pad;
}

/** {ok, id3, lead}: a valid frame whose successor header also checks (or EOF follows). */
export async function probeMp3(fh) {
  const head = Buffer.alloc(10);
  const { bytesRead } = await fh.read(head, 0, 10, 0);
  const id3 = bytesRead === 10 && head.toString('latin1', 0, 3) === 'ID3';
  let off = 0;
  if (id3) off = 10 + ((head[6] << 21) | (head[7] << 14) | (head[8] << 7) | head[9]) + ((head[5] & 0x10) ? 10 : 0);
  const win = Buffer.alloc(4096 + 1500);
  const got = (await fh.read(win, 0, win.length, off)).bytesRead;
  const view = win.subarray(0, got);
  for (let i = 0; i < Math.min(4096, got - 4); i += 1) {
    const n = mpegFrameLength(view, i);
    if (!n) continue;
    if (i + n + 4 > got) return { ok: true, id3, lead: i }; // single/last frame inside the window
    if (mpegFrameLength(view, i + n)) return { ok: true, id3, lead: i };
  }
  return { ok: false, id3, lead: 0 };
}

export async function checkAudio(ctx, { L = null, hash = true } = {}) {
  const t0 = nowMs();
  const sec = section('audio', t0);
  L = L || await loadLaneContext(ctx);
  const stage = await loadRepoModule('scripts/rop6-stage.mjs');
  const xlsx = await ctx.rel('blobs/xlsx.png/container.bin');
  const scriptBytes = await ctx.rel('blobs/script000.png/container.bin');
  const census = await stage.rop6AudioCensus({ xlsxBytes: xlsx, scriptBytes });
  const present = new Set([...ctx.tree.files.keys()].filter((r) => r.startsWith('audio/')).map((r) => r.slice(6)));
  const s1 = sheetView(L, 1);
  const rows = s1.sh.count;
  const nameOfRow = [];
  const fileIdx0 = [];
  for (let i = 0; i < rows; i += 1) {
    if (s1.dv.getUint16(i * s1.sh.stride + 6, true) === 0) fileIdx0.push(i);
    nameOfRow.push(L.tablesMod.getRoP6SoundFileName(L.tables, i));
  }
  const rowsPresent = nameOfRow.filter((n) => present.has(n)).length;
  const absentRows = nameOfRow.map((n, i) => ({ n, i })).filter((r) => !present.has(r.n));
  const absentByKind = { vDigit: absentRows.filter((r) => /^v\d+\.mp3$/.test(r.n)).length, other: absentRows.filter((r) => !/^v\d+\.mp3$/.test(r.n)).map((r) => `${r.i}:${r.n}`) };
  const nameSet = new Set(nameOfRow);
  const filesNotInSheet = [...present].filter((n) => !nameSet.has(n));
  if (new Set(nameOfRow).size !== rows) sec.note('SOUND rows name a file more than once');
  if (filesNotInSheet.length) sec.fail(`${filesNotInSheet.length} shipped mp3(s) no SOUND row names (first: ${filesNotInSheet[0]})`);
  // consumer lanes
  const lanes = {};
  for (const [k, set] of Object.entries(census.lanes)) {
    const absent = [...set].filter((id) => !present.has(nameOfRow[id]));
    lanes[k] = { ids: set.size, absent: absent.length };
  }
  const exactLanes = ['sound', 'op64', 'ui', 'xlsx', 'coll'];
  const exact = new Set();
  for (const k of exactLanes) for (const id of census.lanes[k]) exact.add(id);
  const exactAbsent = [...exact].filter((id) => !present.has(nameOfRow[id]));
  if (exactAbsent.length) sec.fail(`${exactAbsent.length} id(s) of the EXACT consumer lanes name a file the tree lacks (first: ${nameOfRow[exactAbsent[0]]})`);
  // collection sound sheet SET_22 (ChPlaySound(s16 row+2) @0x169d3c), listed explicitly
  const s22 = sheetView(L, 22);
  const s22Ids = [];
  for (let r = 0; r < s22.sh.count; r += 1) s22Ids.push(s22.dv.getInt16(r * s22.sh.stride + 2, true));
  const s22Absent = s22Ids.filter((id) => id >= 0 && (id >= rows || !present.has(nameOfRow[id])));
  if (s22Absent.length) sec.fail(`SET_22 collection sound rows: ${s22Absent.length} absent (first id ${s22Absent[0]})`);
  const s22Uncovered = s22Ids.filter((id) => id >= 0 && !census.all.has(id));
  const bandAbsentIds = [...census.lanes.band].filter((id) => !present.has(nameOfRow[id]));
  const bandAbsentNames = bandAbsentIds.map((id) => nameOfRow[id]);
  const nonDownload = bandAbsentIds.filter((id) => !(/^v\d+\.mp3$/.test(nameOfRow[id]) && id >= 12874));
  if (nonDownload.length) sec.fail(`${nonDownload.length} band-lane id(s) absent that are not v<digit> download rows (first: ${nameOfRow[nonDownload[0]]})`);
  const named = census.namedFiles;
  const unnamed = [...present].filter((n) => !named.has(n));
  const unnamedByKind = {};
  for (const n of unnamed) {
    const k = /^v\d+\.mp3$/.test(n) ? 'v<digit>' : /^s\d+\.mp3$/.test(n) ? 's<digit>' : 'hash-named';
    unnamedByKind[k] = (unnamedByKind[k] || 0) + 1;
  }
  let unnamedBytes = 0;
  for (const n of unnamed) unnamedBytes += ctx.manifest.files[`audio/${n}`].bytes;
  // mp3 sanity: no empty file; every file carries a valid MPEG audio frame chain (ID3v2 skipped,
  // <= 4 KiB of padding tolerated before the first frame, next frame header checked)
  const bad = [];
  const noId3 = [];
  const leading = [];
  let probed = 0;
  if (hash) {
    await mapLimit([...present], MAX_CONCURRENCY, async (n) => {
      const fh = await fsp.open(ctx.abs(`audio/${n}`), 'r');
      try {
        const r = await probeMp3(fh);
        probed += 1;
        if (!r.ok) bad.push(n);
        if (!r.id3) noId3.push(n);
        if (r.ok && r.lead > 0) leading.push(`${n}+${r.lead}`);
      } finally { await fh.close(); }
    });
  }
  if (bad.length) sec.fail(`${bad.length} mp3 file(s) hold no valid MPEG frame chain (first: ${bad[0]})`);
  // the census the stager recorded (delivery.audioDecision.census, P6-AN) must equal this re-derivation
  const recd = ctx.manifest.delivery.audioDecision?.census;
  let recordedCensusMatches = null;
  if (recd) {
    const want = {
      sound: recd.lanes.scriptSoundOps.distinctIds,
      op64: recd.lanes.printVoice64.distinctIds,
      band: recd.lanes.runtimeRecordBands.distinctIds,
      bandPresent: recd.lanes.runtimeRecordBands.presentFiles,
      ui: recd.lanes.uiSoundSheet.distinctIds,
      exact: recd.exactStaticUnion.ids,
      named: recd.namedSet.ids,
      namedPresent: recd.namedSet.presentFiles,
      unnamedFiles: recd.unnamed.files,
      unnamedBytes: recd.unnamed.bytes,
    };
    const got = {
      sound: census.lanes.sound.size,
      op64: census.lanes.op64.size,
      band: census.lanes.band.size,
      bandPresent: census.lanes.band.size - bandAbsentIds.length,
      ui: census.lanes.ui.size,
      exact: exact.size,
      named: census.all.size,
      namedPresent: census.all.size - bandAbsentIds.length,
      unnamedFiles: unnamed.length,
      unnamedBytes,
    };
    recordedCensusMatches = JSON.stringify(want) === JSON.stringify(got);
    if (!recordedCensusMatches) sec.fail(`re-derived audio census ${JSON.stringify(got)} != recorded ${JSON.stringify(want)}`);
  }
  if (leading.length) sec.note(`${leading.length} shipped mp3(s) carry 408/417 non-frame bytes before the first MPEG frame (native bytes, hash-pinned; decoders resync): ${leading.sort().join(', ')}`);
  const oddNames = [...present].filter((n) => !/^[a-z0-9]+\.mp3$/.test(n));
  if (oddNames.length) sec.fail(`${oddNames.length} audio file name(s) outside ^[a-z0-9]+\\.mp3$ (first: ${oddNames[0]})`);
  if (present.size !== ctx.manifest.counts.nonPng.mp3) sec.fail(`audio files ${present.size} != manifest mp3 ${ctx.manifest.counts.nonPng.mp3}`);
  Object.assign(sec, {
    mp3Files: present.size,
    soundRows: rows,
    soundRowsWithFile: rowsPresent,
    soundRowsFileIdx0: fileIdx0,
    soundRowsAbsent: absentRows.length,
    soundRowsAbsentByKind: absentByKind,
    shippedMp3NotInSoundSheet: filesNotInSheet.length,
    consumerLanes: lanes,
    namedByAnyLane: { ids: census.all.size, presentFiles: census.all.size - bandAbsentIds.length },
    exactStaticUnion: { ids: exact.size, absent: exactAbsent.length },
    referencedButAbsent: { count: bandAbsentIds.length, lane: 'band (conservative operand window of 13 ops)', names: bandAbsentNames.sort() },
    presentButNeverNamed: { files: unnamed.length, bytes: unnamedBytes, byKind: unnamedByKind },
    collectionSoundSheet: { rows: s22Ids.length, absent: s22Absent.length, notInCensus: s22Uncovered.length },
    recordedCensusMatches,
    mp3Probe: { probed, noValidFrameChain: bad.length, withoutId3: noId3.length, paddedBeforeFirstFrame: leading.length },
  });
  if (bandAbsentIds.length) sec.note(`${bandAbsentIds.length} ids named only by the conservative band window address download-lane rows (v<digit>.mp3, rows >= 12874; audio.js 'download-lane', GetUISndData @0x192390): the offline pack never carried their bytes, and ChPlaySound answers IsExistSoundFile == 0 with silence`);
  return sec.done();
}

// ---------------------------------------------------------------------------
// H. fonts
// ---------------------------------------------------------------------------

/** Parse an sfnt (big-endian): header, table directory bounds, per-table checksums. */
export function parseSfnt(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const tag = String.fromCharCode(...u8.subarray(0, 4));
  const numTables = dv.getUint16(4, false);
  const tables = [];
  const problems = [];
  const sum = (from, len) => {
    let s = 0;
    for (let o = from; o < from + len; o += 4) {
      let w = 0;
      for (let k = 0; k < 4; k += 1) w = (w * 256 + (o + k < from + len ? u8[o + k] : 0)) >>> 0;
      s = (s + w) >>> 0;
    }
    return s;
  };
  for (let i = 0; i < numTables; i += 1) {
    const at = 12 + i * 16;
    const name = String.fromCharCode(...u8.subarray(at, at + 4));
    const csum = dv.getUint32(at + 4, false);
    const off = dv.getUint32(at + 8, false);
    const len = dv.getUint32(at + 12, false);
    if (off + len > u8.length) { problems.push(`table ${name} overruns the file`); continue; }
    let got = sum(off, len);
    if (name === 'head') got = (got - dv.getUint32(off + 8, false)) >>> 0; // checkSumAdjustment is excluded
    if (got !== csum) problems.push(`table ${name} checksum ${got.toString(16)} != ${csum.toString(16)}`);
    tables.push({ name, off, len });
  }
  const head = tables.find((t) => t.name === 'head');
  if (!head) problems.push('no head table');
  else if (dv.getUint32(head.off + 12, false) !== 0x5f0f3cf5) problems.push('head magic 0x5F0F3CF5 missing');
  if (!tables.some((t) => t.name === 'cmap')) problems.push('no cmap table');
  return { tag, numTables, tables: tables.map((t) => t.name), problems };
}

export async function checkFonts(ctx) {
  const t0 = nowMs();
  const sec = section('fonts', t0);
  const bytes = await ctx.rel('fonts/NanumBarunGothic.ttf');
  const font = parseSfnt(bytes);
  for (const p of font.problems) sec.fail(`NanumBarunGothic.ttf: ${p}`);
  const raw = ctx.manifest.raw.find((r) => r.name === 'NanumBarunGothic.ttf');
  if (!raw || raw.tables !== font.numTables || raw.flavor !== 'CFF' || font.tag !== 'OTTO') sec.fail(`sfnt header ${font.tag}/${font.numTables} disagrees with the manifest raw record`);
  const host = await loadRepoModule('src/game/rop6/boot.js');
  const wanted = (host.ROP6_TITLE_FONTS || []).map((f) => f.file);
  for (const f of wanted) if (!ctx.manifest.files[f]) sec.fail(`ROP6_TITLE_FONTS names ${f}: not staged`);
  const text = await loadRepoModule('src/render/rop6/text.js');
  Object.assign(sec, { file: 'fonts/NanumBarunGothic.ttf', bytes: bytes.length, flavor: font.tag, tables: font.tables, hostFontFiles: wanted, faceMetricsParse: parseFaceOk(text, bytes, sec) });
  return sec.done();
}

function parseFaceOk(text, bytes, sec) {
  try {
    const m = text.parseRoP6FaceMetrics(bytes);
    return m && typeof m === 'object' ? 'ok' : 'empty';
  } catch (err) {
    sec.fail(`parseRoP6FaceMetrics refuses the staged font: ${err.message}`);
    return 'refused';
  }
}

// ---------------------------------------------------------------------------
// I. delivery: build list, pins, service worker
// ---------------------------------------------------------------------------

async function treeVsRecord(repo, tree, { hash = false } = {}) {
  const root = path.join(repo, 'public', tree);
  const manifest = await readJson(path.join(root, 'manifest.json'));
  const walked = await walkTree(root);
  const listed = Object.keys(manifest.files || {});
  const listedSet = new Set(listed);
  const missing = listed.filter((r) => !walked.files.has(r));
  const unlisted = [...walked.files.keys()].filter((r) => r !== 'manifest.json' && !listedSet.has(r));
  const sizeBad = listed.filter((r) => walked.files.has(r) && walked.files.get(r) !== manifest.files[r].bytes);
  let shaBad = [];
  if (hash) {
    shaBad = [];
    await mapLimit(listed.filter((r) => walked.files.has(r)), MAX_CONCURRENCY, async (r) => {
      const got = await sha256File(path.join(root, r));
      if (got.sha256 !== manifest.files[r].sha256) shaBad.push(r);
    });
  }
  let bytes = 0;
  for (const r of listed) bytes += manifest.files[r].bytes;
  const audio = listed.filter((r) => r.startsWith('audio/'));
  return { manifest, listed: listed.length, bytes, missing, unlisted, sizeBad, shaBad, audioListed: audio.length, audioMissing: audio.filter((r) => !walked.files.has(r)), manifestBytes: walked.files.get('manifest.json') ?? null };
}

/** What a fresh clone would receive: tracked set vs the record, untracked/ignored strays, EOL attribute. */
function gitFacts(ctx) {
  const run = (args) => execFileSync('git', ['-C', ctx.repo, ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  try {
    run(['rev-parse', '--git-dir']);
  } catch {
    return { available: false };
  }
  const tracked = new Set(run(['ls-files', '-z', '--', PACK_DIR]).split('\0').filter(Boolean).map((p) => p.slice(PACK_DIR.length + 1)));
  const record = new Set([...Object.keys(ctx.manifest.files), 'manifest.json']);
  const status = run(['status', '--porcelain', '--ignored', '--untracked-files=all', '--', PACK_DIR, 'reference/assets/rop6']).split('\n').filter(Boolean);
  const attr = run(['check-attr', 'text', '--', `${PACK_DIR}/manifest.json`, `${PACK_DIR}/audio/s471.mp3`, 'reference/assets/rop6/manifest.json']).split('\n').filter(Boolean).map((l) => l.split(': ').pop());
  return {
    available: true,
    tracked: tracked.size,
    missingFromIndex: [...record].filter((r) => !tracked.has(r)),
    trackedNotListed: [...tracked].filter((r) => !record.has(r)),
    untracked: status.filter((l) => l.startsWith('??') || l.startsWith('!!')).map((l) => l.slice(3)),
    modified: status.filter((l) => !l.startsWith('??') && !l.startsWith('!!')).map((l) => l.slice(3)),
    textAttr: attr.every((a) => a === 'unset') ? 'unset' : attr.join(','),
  };
}

export async function checkDelivery(ctx, { build = false } = {}) {
  const t0 = nowMs();
  const sec = section('delivery', t0);
  const buildMod = await loadRepoModule('scripts/build.mjs');
  const packs = {};
  for (const tree of ['assets5', 'assets6']) {
    const r = await treeVsRecord(ctx.repo, tree, { hash: false });
    const { keep, drop, decision } = buildMod.resolveDelivery(r.manifest);
    const keepMissing = [...keep].filter((rel) => rel !== 'manifest.json' && r.missing.includes(rel));
    packs[tree] = { recordFiles: r.listed, recordBytes: r.bytes, deliveredByBuild: keep.size, dropped: drop.size, audioDecision: decision.mode, audioListed: r.audioListed, audioMissing: r.audioMissing.length, missing: r.missing.length, unlisted: r.unlisted.length, sizeBad: r.sizeBad.length, manifestBytes: r.manifestBytes };
    if (keepMissing.length) sec.fail(`${tree}: the build copy list names ${keepMissing.length} file(s) absent on disk (first: ${keepMissing[0]}) — runBuild would refuse`);
    if (r.unlisted.length) sec.fail(`${tree}: ${r.unlisted.length} on-disk file(s) the record does not name (runBuild refuses unlisted bytes; first: ${r.unlisted[0]})`);
    if (r.sizeBad.length) sec.fail(`${tree}: ${r.sizeBad.length} size mismatch(es) against the record (first: ${r.sizeBad[0]})`);
    if (keep.size !== r.listed + 1) sec.fail(`${tree}: build keeps ${keep.size} != record ${r.listed} + manifest`);
    if (drop.size !== 0) sec.fail(`${tree}: build drops ${drop.size} file(s)`);
  }
  // slim boot manifest: the build-derived projection includes every container pin
  const manifestBytes = ctx.tree.files.get('manifest.json');
  const slim = buildMod.deriveSlimManifest(ctx.manifest, manifestBytes);
  const containerPins = Object.keys(ctx.manifest.files).filter((r) => r.startsWith('containers/')).length;
  if (Object.keys(slim.slim.files).length !== containerPins) sec.fail(`slim manifest pins ${Object.keys(slim.slim.files).length} containers, record has ${containerPins}`);
  // the dist pins the build test carries (tests/rop6-build.test.js) must equal the record arithmetic
  const testText = await fsp.readFile(path.join(ctx.repo, 'tests/rop6-build.test.js'), 'utf8');
  const expect = {
    assets6Delivered: packs.assets6.deliveredByBuild,
    assets6RecordBytes: packs.assets6.recordBytes,
    assets6DistFiles: packs.assets6.deliveredByBuild + 1,
    assets6DistBytes: packs.assets6.recordBytes + manifestBytes + slim.bytes,
    assets5Delivered: packs.assets5.deliveredByBuild,
    assets5DistBytes: packs.assets5.recordBytes + packs.assets5.manifestBytes,
  };
  const pinned = {
    assets6Delivered: /assert\.equal\(keep\.size, 14973,/.test(testText),
    assets6RecordBytes: /assert\.equal\(bytes, 1163615555,/.test(testText),
    assets6DistTree: /'assets6': \{ n: 14974, bytes: 1165392476 \}/.test(testText),
    assets5Delivered: /assert\.equal\(keep\.size, 6004,/.test(testText),
    assets5DistTree: /'assets5': \{ n: 6004, bytes: 419390288 \}/.test(testText),
  };
  if (expect.assets6Delivered !== 14973 || !pinned.assets6Delivered) sec.fail(`assets6 delivered ${expect.assets6Delivered} vs pin 14973 (pin present: ${pinned.assets6Delivered})`);
  if (expect.assets6RecordBytes !== 1163615555 || !pinned.assets6RecordBytes) sec.fail(`assets6 record bytes ${expect.assets6RecordBytes} vs pin 1163615555 (pin present: ${pinned.assets6RecordBytes})`);
  if (expect.assets6DistFiles !== 14974 || expect.assets6DistBytes !== 1165392476 || !pinned.assets6DistTree) sec.fail(`assets6 dist tree ${expect.assets6DistFiles} / ${expect.assets6DistBytes} vs pin 14974 / 1165392476 (pin present: ${pinned.assets6DistTree})`);
  if (expect.assets5Delivered !== 6004 || expect.assets5DistBytes !== 419390288 || !pinned.assets5Delivered || !pinned.assets5DistTree) sec.fail(`assets5 ${expect.assets5Delivered} / ${expect.assets5DistBytes} vs pins 6004 / 419390288`);
  // sw.js: generic cache-first for same-origin GET; nothing path-specific can exclude pack 6
  const sw = await fsp.readFile(path.join(ctx.repo, 'public/sw.js'), 'utf8');
  const swFacts = {
    placeholders: sw.split('__ROP_BUILD_ID__').length === 2 && sw.split('__ROP_PRECACHE__').length === 2,
    mentionsAssets6: /assets6/.test(sw),
    mentionsAssetTree: /assets[0-9]/.test(sw),
    sameOriginGetCacheFirst: /req\.method !== 'GET'/.test(sw) && /url\.origin !== self\.location\.origin/.test(sw) && /event\.respondWith\(cacheFirst\(req\)\)/.test(sw),
    audioBudgetBytes: Number((/AUDIO_FILL_BYTES = ([0-9 *]+);/.exec(sw) || [])[1]?.split('*').reduce((a, b) => a * Number(b), 1)) || null,
  };
  if (!swFacts.placeholders) sec.fail('sw.js is not a stampable template');
  if (swFacts.mentionsAssets6 || swFacts.mentionsAssetTree) sec.fail('sw.js carries a pack-specific path rule (could exclude pack 6)');
  if (!swFacts.sameOriginGetCacheFirst) sec.fail('sw.js no longer serves every same-origin GET cache-first');
  const buildSrc = await fsp.readFile(path.join(ctx.repo, 'scripts/build.mjs'), 'utf8');
  const packTrees = /const PACK_TREES = \[([^\]]*)\]/.exec(buildSrc)?.[1].replace(/['\s]/g, '').split(',') ?? [];
  if (!packTrees.includes('assets6')) sec.fail('scripts/build.mjs PACK_TREES lacks assets6');
  const neverShip = /const NEVER_SHIP = new Set\(\[([^\]]*)\]\)/.exec(buildSrc)?.[1].replace(/['\s]/g, '').split(',') ?? [];
  if (neverShip.includes('assets6')) sec.fail('scripts/build.mjs NEVER_SHIP lists assets6');
  const git = gitFacts(ctx);
  if (git.available) {
    if (git.missingFromIndex.length) sec.fail(`${git.missingFromIndex.length} record file(s) are not tracked by git (a clone would lack them; first: ${git.missingFromIndex[0]})`);
    if (git.trackedNotListed.length) sec.fail(`${git.trackedNotListed.length} tracked file(s) under public/assets6 the record does not name (first: ${git.trackedNotListed[0]})`);
    if (git.untracked.length) sec.fail(`${git.untracked.length} untracked/ignored file(s) under the pack trees (first: ${git.untracked[0]})`);
    if (git.textAttr !== 'unset') sec.fail(`public/assets6/** is not marked -text (git would normalise EOLs and break the pins): ${git.textAttr}`);
    if (git.modified.length) sec.note(`${git.modified.length} pack-6 file(s) differ from HEAD (uncommitted restage?)`);
  } else {
    sec.note('not a git checkout: tracked-set check skipped');
  }
  Object.assign(sec, { git, packs, slimBootManifest: { bytes: slim.bytes, containerPins: Object.keys(slim.slim.files).length }, expected: expect, testPinsPresent: pinned, serviceWorker: swFacts, buildPackTrees: packTrees, buildNeverShip: neverShip });
  if (build) sec.build = await runBuildProbe(ctx, sec, expect);
  return sec.done();
}

/** Run scripts/build.mjs into a temp dir (never into the repo's dist) and compare to the pins. */
async function runBuildProbe(ctx, sec, expect) {
  const buildMod = await loadRepoModule('scripts/build.mjs');
  const dist = await fsp.mkdtemp(path.join(os.tmpdir(), 'rop6-completeness-dist-'));
  const t0 = nowMs();
  try {
    const rep = await buildMod.runBuild({ rootDir: ctx.repo, distDir: dist, quiet: true });
    const a6 = rep.byPack.assets6;
    const a5 = rep.byPack.assets5;
    if (a6.n !== expect.assets6DistFiles || a6.bytes !== expect.assets6DistBytes) sec.fail(`build: assets6 ${a6.n}/${a6.bytes} != ${expect.assets6DistFiles}/${expect.assets6DistBytes}`);
    if (a5.n !== expect.assets5Delivered || a5.bytes !== expect.assets5DistBytes) sec.fail(`build: assets5 ${a5.n}/${a5.bytes} != ${expect.assets5Delivered}/${expect.assets5DistBytes}`);
    if (rep.trees.assets6.n !== expect.assets6Delivered || rep.trees.assets6.dropped !== 0) sec.fail('build: assets6 tree not delivered whole');
    return { ms: nowMs() - t0, files: rep.files, total: rep.total, assets6: a6, assets5: a5, bundled: rep.bundled, slim: rep.slim };
  } catch (err) {
    sec.fail(`build failed: ${err.message}`);
    return { ms: nowMs() - t0, error: err.message };
  } finally {
    await fsp.rm(dist, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------
// J. the native items the port does not stage (explained, never fabricated)
// ---------------------------------------------------------------------------

export function explainUnstaged(ctx) {
  const by = Object.fromEntries((ctx.ref.entries || []).map((e) => [e.name, e]));
  const refused = Object.fromEntries((ctx.manifest.refused || []).map((r) => [r.name, r.reason]));
  const keep = (name) => by[name] && { index: by[name].index, bytes: by[name].bytes, sha256: by[name].sha256, preservedAt: by[name].path };
  return [
    { item: '.myst2_data_v1', ...keep('.myst2_data_v1'), kind: 'zero-byte marker entry (name only)', nativeBehaviour: 'no bytes to read (new in pack 6, rop6-pack.mjs header)', portNeed: 'none', substitute: 'n/a: nothing to preserve beyond the entry name' },
    { item: '433.png', ...keep('433.png'), kind: 'JPEG 580x240 (ff d8 ff e0), not an ftt container', nativeBehaviour: refused['433.png'] || 'purpose unproven', portNeed: 'none found: no sheet cell, script command or code path names it (the pool string "433" is a SET_33 text cell, unrelated)', substitute: 'bytes preserved in reference/assets/rop6/files' },
    { item: 'cmd.png', ...keep('cmd.png'), kind: 'theater Lua binding text (-- /** ... cmd.m2t)', nativeBehaviour: 'read by the theater guest binary only', portNeed: 'theater lane (src/game/rop6/theater-play.js derives the 61 ops from it)', substitute: 'staged raw: blobs/cmd.png/container.bin' },
    { item: 'ftt윤바탕15053.png', ...keep('ftt윤바탕15053.png'), kind: 'cSmartCacheFont glyph precache (tag byte 0x35 at +12), 9,211,602 B', nativeBehaviour: 'device regenerates it from the font; the port reads its advance table once', portNeed: 'none at run time: src/render/rop6/text.js ROP6_ALTER_ADV53 carries the 128 alter-font advances measured from it', substitute: 'fonts/NanumBarunGothic.ttf (the face the guest names); bytes preserved in reference/assets/rop6/files' },
    { item: 'libmyst2.png', ...keep('libmyst2.png'), kind: 'ELF: embedded copy of the theater guest binary (byte-equal, tests/rop6-pack.test.js)', nativeBehaviour: 'native code; never loaded as game data', portNeed: 'none: the port re-implements behaviour in JS; the ELF is analysis input only', substitute: 'bytes preserved in reference/assets/rop6/files (never shipped to the web)' },
    { item: 'rList', ...keep('rList'), kind: 'Java ObjectOutputStream of a java.util.ArrayList [2130837581, 2130837580] (Android resource-id shaped ints), 84 B', nativeBehaviour: 'serialised Java list; no guest reader is cited anywhere in the repo', portNeed: 'none: no port path reads Java serialisation', substitute: 'bytes preserved in reference/assets/rop6/files' },
    { item: 'script000.png', ...keep('script000.png'), kind: 'script bytecode container (root tag 0x6f, not an ftt container)', nativeBehaviour: refused['script000.png'] || '', portNeed: 'REQUIRED: boot.js reads it as the VM corpus', substitute: 'staged raw: blobs/script000.png/container.bin (decodes 367 chunks / 39,618 blocks / 303,665 commands)' },
    { item: 'storage_align', ...keep('storage_align'), kind: '4 zero bytes (pack 5\'s `ua` entry held 02000000)', nativeBehaviour: 'the theater guest carries the literal @0x85f000 (tests/rop6-pack.test.js); the entry is a 4-byte word', portNeed: 'none: no port path reads it', substitute: 'bytes preserved in reference/assets/rop6/files' },
    { item: 'xlsx.png', ...keep('xlsx.png'), kind: 'tables container, magic 0 (opaque to the ftt walker: 5 span/read divergences)', nativeBehaviour: 'cResourceFile::LoadChunk tree (tables.js)', portNeed: 'REQUIRED: boot.js parses 34 sheets from it', substitute: 'staged whole: blobs/xlsx.png/container.bin' },
    { item: 'APK assets/banners/{shop_left,shop,free,movie,coupon,epi}_0.png', kind: 'six legacy shop banners the bridge reads from the APK (356x768 .. 432x96; sizes + sha prefixes recorded in offline-server.js BANNER_NAMES); not in the offline pack and the APK is not in the repository', nativeBehaviour: 'StartRequestWebImage GET -> bridge serves assets/banners/<name> (@0x215d3c-0x216224) only for URLs the offline server names; it names none (banner_list:[])', portNeed: 'none: bannerAssetFor() resolution is empty by design, never an error', substitute: 'none staged; cannot be derived from the repo' },
    { item: 'APK res/drawable loading_00..08 + loading_ani', kind: 'APK resources (not in the offline pack; the APK is not in the repository)', nativeBehaviour: 'Java MyLoadingView draws them via the bridge', portNeed: 'cosmetic: the port draws a named stand-in (app.js refusal rop6-loading-art-unstaged)', substitute: 'stand-in loading bar; cannot be derived from the repo' },
  ];
}

// ---------------------------------------------------------------------------
// orchestration + CLI
// ---------------------------------------------------------------------------

export const SECTIONS = ['files', 'reference', 'derived', 'images', 'lanes', 'code', 'audio', 'fonts', 'delivery'];

export async function runChecks({ repo = REPO, hash = true, deep = false, build = false, sections = SECTIONS, onSection = () => {} } = {}) {
  const started = nowMs();
  const ctx = await buildContext({ repo });
  const want = new Set(sections);
  const report = { tool: 'asset-completeness-rop6', repo, at: new Date().toISOString(), options: { hash, deep, build }, sections: {}, failures: [], unstaged: explainUnstaged(ctx) };
  const run = async (name, fn) => {
    if (!want.has(name)) return null;
    const sec = await fn();
    report.sections[name] = sec;
    for (const f of sec.failures) report.failures.push(`${name}: ${f}`);
    onSection(sec);
    return sec;
  };
  let graph = null;
  let L = null;
  const needLanes = ['lanes', 'code', 'audio'].some((s) => want.has(s));
  await run('files', () => checkFiles(ctx, { hash }));
  await run('reference', () => checkReference(ctx, { hash }));
  await run('derived', () => checkDerived(ctx));
  if (want.has('images') || needLanes) {
    const pack = await loadRepoModule('scripts/rop6-pack.mjs');
    graph = await buildImageGraph(ctx, pack);
  }
  await run('images', () => checkImages(ctx, { deep, graph }));
  if (needLanes) L = await loadLaneContext(ctx, graph);
  const lanesSec = await run('lanes', () => checkLanes(ctx, { L }));
  if (lanesSec) delete lanesSec.L;
  await run('code', () => checkCode(ctx, { L }));
  await run('audio', () => checkAudio(ctx, { L, hash }));
  await run('fonts', () => checkFonts(ctx));
  await run('delivery', () => checkDelivery(ctx, { build }));
  report.ms = nowMs() - started;
  report.peakRssMiB = Math.round(process.resourceUsage().maxRSS / 1024);
  report.ok = report.failures.length === 0;
  return report;
}

function brief(sec) {
  const parts = [];
  if (sec.name === 'files') parts.push(`${sec.listed} listed / ${sec.onDisk} on disk, ${sec.hashed} hashed (${sec.bytesHashed} B), missing ${sec.missing.length}, unlisted ${sec.unlisted.length}, size ${sec.sizeBad.length}, sha ${sec.shaBad.length}`);
  if (sec.name === 'reference') parts.push(`${sec.originals} originals accounted (${JSON.stringify(sec.originalsByRuntimeDir)}), ${sec.derivedRuntimeFiles} derived runtime files`);
  if (sec.name === 'derived') parts.push(`${sec.blobChildrenIdentical} blob children == container children, image-index ${sec.imageIndexRecomputed ? 'recomputed' : 'DIFFERS'}, script ${sec.script.chunks}/${sec.script.blocks}/${sec.script.commands}, ${sec.xlsxSheets} sheets`);
  if (sec.name === 'images') parts.push(`${sec.imageSetsResolved}/${sec.imageSets} sets, ${sec.imageRecords} images, ${sec.rgbaBytes} RGBA B, ${sec.imageContainers} image containers, ${sec.containerChildren} children${sec.deep ? `, deep ${sec.deep.children} children / ${sec.deep.bytes} B in ${sec.deep.ms} ms` : ''}`);
  if (sec.name === 'lanes') for (const l of sec.lanes) parts.push(`${l.name}: ${l.refs} refs, ${l.distinctTargets} targets, ${l.unresolved} unresolved`);
  if (sec.name === 'code') parts.push(`${sec.literalPaths} literal paths + ${sec.templateFamilies.length} template families in ${sec.sourceFiles} files, ${sec.unresolved.length} unresolved`);
  if (sec.name === 'audio') parts.push(`${sec.mp3Files} mp3, ${sec.soundRows} rows (${sec.soundRowsWithFile} with file, ${sec.soundRowsAbsent} absent), named ids ${sec.namedByAnyLane.ids}, exact-lane absent ${sec.exactStaticUnion.absent}, referenced-but-absent ${sec.referencedButAbsent.count}, present-never-named ${sec.presentButNeverNamed.files}`);
  if (sec.name === 'fonts') parts.push(`${sec.file} ${sec.bytes} B ${sec.flavor}, tables ${sec.tables.length}`);
  if (sec.name === 'delivery') parts.push(`assets6 ${sec.packs.assets6.deliveredByBuild} delivered, assets5 ${sec.packs.assets5.deliveredByBuild} delivered, missing ${sec.packs.assets6.missing + sec.packs.assets5.missing}`);
  return parts;
}

async function cli(argv) {
  const opts = { hash: true, deep: false, build: false, json: null, sections: SECTIONS, quiet: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--no-hash') opts.hash = false;
    else if (a === '--deep') opts.deep = true;
    else if (a === '--build') opts.build = true;
    else if (a === '--quiet') opts.quiet = true;
    else if (a === '--json') { opts.json = argv[i + 1]; i += 1; } else if (a === '--section') { opts.sections = String(argv[i + 1]).split(','); i += 1; } else { console.error(`unknown argument ${a}`); return 2; }
  }
  const report = await runChecks({
    ...opts,
    onSection: (sec) => {
      if (opts.quiet) return;
      console.log(`[${sec.ok ? 'ok' : 'FAIL'}] ${sec.name} (${sec.ms} ms)`);
      for (const line of brief(sec)) console.log(`      ${line}`);
      for (const f of sec.failures) console.log(`      FAILURE: ${f}`);
      for (const n of sec.findings) console.log(`      note: ${n}`);
    },
  });
  if (!opts.quiet) {
    console.log('not staged in the web tree (explained; nothing is fabricated):');
    for (const u of report.unstaged) console.log(`      ${u.item}${u.bytes !== undefined ? ` (${u.bytes} B, original #${u.index})` : ''}: ${u.kind}; port need: ${u.portNeed}; substitute: ${u.substitute}`);
  }
  if (opts.json) await fsp.writeFile(opts.json, JSON.stringify(report, null, 1));
  console.log(report.ok ? `COMPLETE: pack 6 assets pass every check (${report.ms} ms, peak RSS ${report.peakRssMiB} MiB)` : `INCOMPLETE: ${report.failures.length} failure(s)`);
  return report.ok ? 0 : 1;
}

/** worker thread body of `--deep`: pull container names, decode every child. */
async function deepWorkerMain() {
  const { parentPort, workerData } = await import('node:worker_threads');
  const pack = await import(pathToFileURL(path.join(workerData.repo, 'scripts/rop6-pack.mjs')).href);
  const stats = { children: 0, bytes: 0, failed: [] };
  const next = () => new Promise((resolve) => { parentPort.once('message', (m) => resolve(m.name)); parentPort.postMessage({ next: true }); });
  for (;;) {
    const name = await next();
    if (!name) break;
    const bytes = new Uint8Array(await fsp.readFile(path.join(workerData.repo, PACK_DIR, 'containers', name)));
    const parsed = pack.parseContainer(bytes, { name });
    for (const [p, e] of collectFiles(parsed.entries)) {
      try {
        const d = pack.decodeEntry(bytes, e, { name });
        if (d.data.length !== e.file.outSize) throw new Error(`decoded ${d.data.length} != header ${e.file.outSize}`);
        stats.children += 1;
        stats.bytes += d.data.length;
      } catch (err) { stats.failed.push(`${name}${p}: ${err.message}`); }
    }
  }
  parentPort.postMessage({ done: true, ...stats });
}

const entry = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
const isWorker = await import('node:worker_threads').then((w) => !w.isMainThread && w.workerData && w.workerData.deepWorker === true);
if (isWorker) await deepWorkerMain();
else if (entry === import.meta.url) process.exitCode = await cli(process.argv.slice(2));
