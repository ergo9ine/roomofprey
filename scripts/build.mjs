import { rm, mkdir, mkdtemp, cp, access, readdir, readFile, writeFile, stat } from 'node:fs/promises';
import { join, extname, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import os from 'node:os';
import {
  PACK_MANIFEST_V2_FILE,
  PACK_MANIFEST_V2_SCHEMA,
  buildPackManifestV2,
  compareAscii,
  runBoundedPool,
  validatePackManifestV2,
  walkFilesSorted,
} from './lib/pack-manifest-v2.mjs';

// Reproducible static web build (Phase 5 canonical esbuild single-bundle pipeline).
//
// - `dist/b/*.js`: official devDependencies `esbuild` bundles `src/entry.js` +
//   `src/packs/rop6/resources/decode-worker.js` with `--splitting` into independent
//   per-pack chunks. Unbundled legacy fallbacks (`--no-bundle`, `esbuild: 'off'`,
//   `$ROP_ESBUILD`, PATH `spawnSync`) and the redundant wholesale `dist/src/` copy
//   are permanently retired (`npm run dev` continues serving raw ESM from `src/`).
// - Packs 1-4 and the shell copy from `public/` (async `cp(..., { dereference: true })`).
// - Pack trees `assets5/` and `assets6/` are delivered MANIFEST-DRIVEN: build.mjs
//   copies exactly the files `<tree>/manifest.json .files` names, verifies every byte
//   against its record (bytes + sha256, source and dist) using bounded async I/O,
//   and honours `delivery.audioDecision` and `--audio=all|reachable|core|none`.
//   `public/assets6.next/` is NEVER a deploy input.
// - `dist/assets6/manifest.boot.json`: build-derived title projection of the verified
//   Pack 6 record.
// - `dist/pack-manifest.v2.json`: unified Pack 1-6 manifest v2 with deterministic
//   sorted per-file SHA-256 pins, boot projections, and delivery metadata.
// - `dist/sw.js`: stamped service worker with content-derived `BUILD_ID` and precache.

const root = fileURLToPath(new URL('../', import.meta.url));
const PACK_TREES = ['assets5', 'assets6'];
export const PACK_DIR_MAP = Object.freeze({
  1: 'assets',
  2: 'assets2',
  3: 'assets3',
  4: 'assets4',
  5: 'assets5',
  6: 'assets6',
});
const ALL_PACK_DIRS = new Set(Object.values(PACK_DIR_MAP));
const AUDIO_MODES = new Set(['all', 'reachable', 'core', 'none']);
const NEVER_SHIP = new Set(['assets6.next']);
const FORBIDDEN = new Set(['.bin', '.apk', '.arm32', '.so', '.o']);
const IO_CONCURRENCY = 24;
export const SITE_LIMIT = 1_073_741_824;
export const FILE_LIMIT = 104_857_600;
export const PACK_MANIFEST_V2_NAME = PACK_MANIFEST_V2_FILE;
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

function err(msg, cause) {
  const e = cause !== undefined ? new Error(`build: ${msg}`, { cause }) : new Error(`build: ${msg}`);
  e.buildRefusal = true;
  return e;
}

/** Normalize `--packs` option (`null` = all 1..6; string `'1,2,3'` or int array `[6]`). */
export function parsePackSelection(packs) {
  if (packs === null || packs === undefined || packs === '') return [1, 2, 3, 4, 5, 6];
  const raw = Array.isArray(packs) ? packs : String(packs).split(',');
  const out = new Set();
  for (const item of raw) {
    const token = String(item).trim();
    if (!token) continue;
    const n = Number(token);
    if (!Number.isInteger(n) || !Object.hasOwn(PACK_DIR_MAP, n)) {
      throw err(`invalid pack id '${token}' in --packs (expected 1..6)`);
    }
    out.add(n);
  }
  if (out.size === 0) throw err('--packs selected zero packs (expected 1..6)');
  return [...out].sort((a, b) => a - b);
}

/** Parse CLI flags (`--audio=all|reachable|core|none`, `--packs=1,2,3,4,5,6`).
 *  Retired `--no-bundle` and unknown flags are refused loudly (`buildRefusal = true`). */
export function parseBuildArgs(argv = []) {
  const opts = { audioMode: 'all', packs: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--no-bundle') {
      throw err('--no-bundle has been retired: canonical esbuild bundling is required');
    }
    if (arg.startsWith('--audio=')) {
      opts.audioMode = arg.slice('--audio='.length).trim();
    } else if (arg === '--audio') {
      if (i + 1 >= argv.length) throw err('--audio requires a value (all|reachable|core|none)');
      opts.audioMode = String(argv[++i]).trim();
    } else if (arg.startsWith('--packs=')) {
      opts.packs = parsePackSelection(arg.slice('--packs='.length));
    } else if (arg === '--packs') {
      if (i + 1 >= argv.length) throw err('--packs requires a comma-separated pack list (1..6)');
      opts.packs = parsePackSelection(argv[++i]);
    } else {
      throw err(`unsupported build argument '${arg}'`);
    }
  }
  if (!AUDIO_MODES.has(opts.audioMode)) {
    throw err(`unsupported --audio='${opts.audioMode}' (expected all|reachable|core|none)`);
  }
  return opts;
}

/** Compute Pack 6's filtered audio filename set for `--audio=reachable|core|none`
 *  directly from the staged xlsx + script000 blobs (never touching `public/assets6/audio/`). */
async function resolvePack6AudioSet(srcDir, audioMode) {
  if (audioMode === 'none') return new Set();
  const { rop6AudioCensus } = await import('./rop6-stage.mjs');
  const { parseRoP6Tables, getRoP6SoundFileName } = await import('../src/packs/rop6/core/tables.js');
  const [xlsxRaw, scriptRaw] = await Promise.all([
    readFile(join(srcDir, 'blobs', 'xlsx.png', 'container.bin')),
    readFile(join(srcDir, 'blobs', 'script000.png', 'container.bin')),
  ]);
  const xlsxBytes = new Uint8Array(xlsxRaw);
  const scriptBytes = new Uint8Array(scriptRaw);
  const census = await rop6AudioCensus({ xlsxBytes, scriptBytes });
  if (audioMode === 'reachable') return census.namedFiles;
  // 'core': BGM + FX + UI + Title + Collection (omits optional voiced dialogue tracks op64/band
  // to stay strictly under the 1 GiB single-origin SITE_LIMIT while keeping full SFX/BGM).
  const tables = parseRoP6Tables(xlsxBytes);
  const coreFiles = new Set();
  for (const lane of [census.lanes.sound, census.lanes.ui, census.lanes.xlsx, census.lanes.coll]) {
    for (const id of lane) {
      try {
        coreFiles.add(String(getRoP6SoundFileName(tables, id)));
      } catch {
        /* expected: sound id outside SET_01 table bounds */
      }
    }
  }
  return coreFiles;
}

/** Project a manifest with an explicit `--audio` deploy filter (`reachable`/`core`/`none`). */
function projectFilteredManifest(manifest, audioMode, allowedNames, sourceManifestBytes) {
  const files = {};
  let keptAudio = 0;
  let prunedAudio = 0;
  let audioBytes = 0;
  for (const [rel, pin] of Object.entries(manifest.files)) {
    if (!rel.startsWith('audio/')) {
      files[rel] = pin;
      continue;
    }
    const name = rel.slice('audio/'.length);
    if (allowedNames.has(name)) {
      files[rel] = pin;
      keptAudio += 1;
      audioBytes += pin.bytes;
    } else {
      prunedAudio += 1;
    }
  }
  const existingDecision = manifest.delivery?.audioDecision && typeof manifest.delivery.audioDecision === 'object'
    ? manifest.delivery.audioDecision
    : {};
  return {
    ...manifest,
    counts: manifest.counts ? { ...manifest.counts, audioFiles: keptAudio } : manifest.counts,
    delivery: {
      ...(manifest.delivery || {}),
      audioMode,
      audioDecision: {
        ...existingDecision,
        ship: 'list',
        mode: audioMode,
        keptAudio,
        prunedAudio,
        audioBytes,
        // Keep the boot link probe independent of the selected audio catalog.
        sourceManifestBytes,
        files: Object.keys(files).filter((rel) => rel.startsWith('audio/')),
      },
    },
    files,
  };
}

const AUDIO_DECISION_ALL = new Set(['all', 'keep-all', 'ship-all', 'keep', 'ship']);
const AUDIO_DECISION_NONE = new Set(['none', 'drop-all', 'drop']);
const AUDIO_DECISION_LIST = new Set(['list', 'pruned', 'prune']);
const STAGING_KEYS = ['dir', 'source', 'from', 'staging'];

function extractAudioDecisionMode(decision) {
  if (typeof decision.ship === 'string') return decision.ship;
  if (typeof decision.mode === 'string') return decision.mode;
  if (typeof decision.decision === 'string') return decision.decision;
  if (decision.pruned === true || Array.isArray(decision.files)) return 'list';
  return null;
}

/** Parse `delivery.audioDecision` into { mode: 'all'|'none'|'list', files? }.
 *  Unknown shapes are REFUSED BY NAME — the build follows the record, it never
 *  guesses it. */
export function parseAudioDecision(decision) {
  if (decision === undefined || decision === null || decision === 'all') return { mode: 'all' };
  if (decision === 'none') return { mode: 'none' };
  if (typeof decision === 'string') throw err(`delivery.audioDecision '${decision}' is not an understood mode — refused by name`);
  if (typeof decision !== 'object' || Array.isArray(decision)) {
    throw err(`delivery.audioDecision is not an object (${JSON.stringify(decision).slice(0, 80)}) — refused by name`);
  }
  for (const k of STAGING_KEYS) {
    if (decision[k] !== undefined) {
      throw err(`delivery.audioDecision.${k} points the build at '${String(decision[k])}' — the build never reads a staging tree, it follows manifest-named bytes — refused by name`);
    }
  }
  const mode = extractAudioDecisionMode(decision);
  if (mode === null) throw err(`delivery.audioDecision has no understood ship/mode/decision/pruned/files key (${JSON.stringify(Object.keys(decision))}) — refused by name`);
  if (AUDIO_DECISION_ALL.has(mode)) return { mode: 'all' };
  if (AUDIO_DECISION_NONE.has(mode)) return { mode: 'none' };
  if (AUDIO_DECISION_LIST.has(mode)) {
    if (!Array.isArray(decision.files)) throw err('delivery.audioDecision ships a list but names no files array — refused by name');
    return { mode: 'list', files: decision.files.map((f) => String(f)) };
  }
  throw err(`delivery.audioDecision mode '${mode}' is not an understood mode — refused by name`);
}

/** The delivery copy list for one pack tree: every manifest-named file (audio
 *  lane subject to audioDecision) plus the manifest itself. Returns
 *  { keep:Set, drop:Set, record:manifest.files, decision }. */
export function resolveDelivery(manifest) {
  if (!manifest || typeof manifest !== 'object' || !manifest.files || typeof manifest.files !== 'object') {
    throw err('manifest.json carries no `files` record — refusing to ship the tree');
  }
  const decision = parseAudioDecision(manifest.delivery?.audioDecision);
  const decisionFiles = decision.mode === 'list' ? new Set(decision.files) : null;
  const keep = new Set(['manifest.json']);
  const drop = new Set();
  for (const rel of Object.keys(manifest.files)) {
    const isAudio = rel.startsWith('audio/');
    const wanted = !isAudio || decision.mode === 'all' || (decisionFiles !== null && decisionFiles.has(rel));
    if (wanted) keep.add(rel);
    else drop.add(rel);
  }
  if (decision.mode === 'list') {
    for (const f of decision.files) {
      if (!Object.hasOwn(manifest.files, f)) throw err(`delivery.audioDecision names '${f}' which the manifest record does not — refused by name`);
    }
  }
  return { keep, drop, record: manifest.files, decision };
}

export const ROP6_PH3_SLIM_NAME = 'manifest.boot.json';
export const ROP6_PH3_BUNDLE_DIR = 'b';
/** The one import.meta-relative module URL in src/ (packs/rop6/index.js PH2/INT4 hunk). */
export const ROP6_PH3_WORKER_ANCHOR = './resources/decode-worker.js';
/** The real shell's script tag (public/index.html loads the series chooser). */
export const ROP6_PH3_INDEX_ANCHOR = '<script type="module" src="src/entry.js"></script>';
/** Emitted entry-bundle name shape (entryNames '[name].[hash]'). */
export const ROP6_PH3_ENTRY_RE = /^entry\.[A-Za-z0-9]+\.js$/;

function isPrunedAudioDecision(decision) {
  if (decision === undefined || decision === null) return false;
  if (typeof decision === 'string') return !AUDIO_DECISION_ALL.has(decision);
  if (typeof decision !== 'object' || Array.isArray(decision)) return false;
  const mode = typeof decision.mode === 'string' ? decision.mode : extractAudioDecisionMode(decision);
  return Boolean(mode && !AUDIO_DECISION_ALL.has(mode));
}

function cloneAudioDecision(decision) {
  if (!decision || typeof decision !== 'object') return decision;
  return Array.isArray(decision.files)
    ? { ...decision, files: [...decision.files] }
    : { ...decision };
}

/** Project the verified pack-6 record down to what the runtime reads (kind,
 *  counts, delivery{containerDir,hotSets[,audioDecision when pruned]}, refused,
 *  containers/* pins) plus fullBytes/slimBytes for the size-normalized deferral probe. */
export function deriveSlimManifest(fullManifest, fullBytes) {
  if (!fullManifest || fullManifest.kind !== 'rop6.manifest') {
    throw err(`slim manifest: record kind '${fullManifest?.kind}' is not 'rop6.manifest' — refusing to project an unknown record`);
  }
  const d = fullManifest.delivery;
  if (!d || typeof d.containerDir !== 'string' || !Array.isArray(d.hotSets)) {
    throw err('slim manifest: delivery{containerDir,hotSets} missing — refusing to project');
  }
  if (!fullManifest.files || typeof fullManifest.files !== 'object') {
    throw err('slim manifest: `files` record missing — refusing to project');
  }
  const files = {};
  for (const [rel, pin] of Object.entries(fullManifest.files)) {
    if (!rel.startsWith('containers/')) continue;
    if (!pin || !Number.isInteger(pin.bytes) || typeof pin.sha256 !== 'string') {
      throw err(`slim manifest: container pin ${rel} is malformed — refusing to project`);
    }
    files[rel] = { bytes: pin.bytes, sha256: pin.sha256 };
  }
  const delivery = { containerDir: d.containerDir, hotSets: [...d.hotSets] };
  if (isPrunedAudioDecision(d.audioDecision)) {
    delivery.audioDecision = cloneAudioDecision(d.audioDecision);
  }
  const slim = {
    kind: 'rop6.manifest',
    counts: fullManifest.counts,
    delivery,
    refused: fullManifest.refused ?? [],
    files,
    fullBytes,
    slimBytes: 0,
  };
  const s1 = JSON.stringify({ ...slim, slimBytes: 0 });
  const base = Buffer.byteLength(s1, 'utf8');
  let guess = base;
  for (let i = 0; i < 3; i += 1) guess = base - 1 + String(guess).length;
  slim.slimBytes = guess;
  const text = JSON.stringify(slim);
  const bytes = Buffer.byteLength(text, 'utf8');
  if (bytes !== guess) throw err(`slim manifest: stamped slimBytes ${guess} != emitted ${bytes} — refusing to ship a lying probe`);
  return { slim, text, bytes };
}

/** Stamp the service-worker template: exactly one BUILD_ID and one precache
 *  placeholder, none left afterwards. */
export function stampServiceWorker(swSrc, { buildId, precache }) {
  if (swSrc.split('__ROP_BUILD_ID__').length - 1 !== 1 || swSrc.split('__ROP_PRECACHE__').length - 1 !== 1) {
    throw err('service worker: want exactly one __ROP_BUILD_ID__ and one __ROP_PRECACHE__ placeholder — refusing to stamp an unknown template');
  }
  if (typeof buildId !== 'string' || !/^[0-9a-f]{12}$/.test(buildId)) throw err(`service worker: buildId '${buildId}' is not 12 hex — refusing to stamp`);
  if (!Array.isArray(precache) || precache.length === 0) throw err('service worker: precache list empty — refusing to stamp');
  const out = swSrc.replace('__ROP_BUILD_ID__', buildId).replace('__ROP_PRECACHE__', JSON.stringify(precache));
  if (out.includes('__ROP_')) throw err('service worker: a placeholder survived stamping — refusing to ship');
  return out;
}

/** Point the wholesale index.html copy at the bundle and register the service
 *  worker (http(s) only, on load, failures swallowed). */
export function rewriteBuiltIndex(html, { entryFile }) {
  if (html.split(ROP6_PH3_INDEX_ANCHOR).length - 1 !== 1) {
    throw err('built index.html: the src/entry.js script tag is missing or ambiguous — refusing to rewrite an unknown shell');
  }
  if (typeof entryFile !== 'string' || !ROP6_PH3_ENTRY_RE.test(entryFile)) throw err(`built index.html: entryFile '${entryFile}' is not an emitted bundle name — refusing to rewrite`);
  const tags = `<script type="module" src="${ROP6_PH3_BUNDLE_DIR}/${entryFile}"></script>\n<script>\nif (!/nosw=1/.test(location.search) && 'serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) {\n  window.addEventListener('load', function () { navigator.serviceWorker.register('./sw.js').catch(function () {}); });\n}\n</script>`;
  return html.replace(ROP6_PH3_INDEX_ANCHOR, tags);
}

/** Rewrite the single decode-worker URL anchor across split chunks and guard against define leaks. */
function finalizeBundleChunks(files, workerExists) {
  const entry = files.find((f) => ROP6_PH3_ENTRY_RE.test(f.name));
  if (!entry) throw err(`esbuild emitted no entry bundle (${files.map((f) => f.name).join(', ') || 'no js'}) — refusing to ship a half bundle`);
  let workerFile = null;
  if (workerExists) {
    const worker = files.find((f) => /^decode-worker\.[A-Za-z0-9]+\.js$/.test(f.name));
    if (!worker) throw err(`esbuild emitted no decode-worker bundle (${files.map((f) => f.name).join(', ')}) — refusing to ship a half bundle`);
    workerFile = worker.name;
    let hits = 0;
    for (const f of files) {
      const n = f.text.split(ROP6_PH3_WORKER_ANCHOR).length - 1;
      if (n > 0) f.text = f.text.split(ROP6_PH3_WORKER_ANCHOR).join(`./${workerFile}`);
      hits += n;
    }
    if (hits !== 1) throw err(`the bundle carries ${hits} copies of the worker URL anchor (want exactly 1) — refusing to ship a worker that 404s`);
  } else if (files.some((f) => f.text.includes(ROP6_PH3_WORKER_ANCHOR))) {
    throw err('the bundle references the decode worker but no worker entry was bundled — refusing to ship a worker that 404s');
  }
  for (const f of files) {
    if (f.text.includes('ROP6_PH3_SLIM')) throw err(`the bundle leaks the ROP6_PH3_SLIM define (${f.name}) — refusing to ship a dev-path bundle`);
    const buf = Buffer.from(f.text, 'utf8');
    f.bytes = buf.length;
    f.sha256 = sha(buf);
  }
  return { files, entryFile: entry.name, workerFile };
}

/** Canonical esbuild bundling using official devDependencies `esbuild`.
 *  Zero fallback: throws `buildRefusal = true` if `esbuild` cannot load or fails. */
async function bundleJs({ rootDir, tmpDir, onWarning }) {
  let esbuildApi = null;
  try {
    const mod = await import('esbuild');
    if (mod && typeof mod.build === 'function') esbuildApi = mod.build;
  } catch (e) {
    throw err(`canonical esbuild package could not be loaded (${e.message}); run npm ci`, e);
  }
  if (!esbuildApi) throw err('canonical esbuild package does not export build(); run npm ci');

  const shellEntry = join(rootDir, 'src', 'entry.js');
  const workerEntry = join(rootDir, 'src', 'packs', 'rop6', 'resources', 'decode-worker.js');
  let workerExists = false;
  try {
    workerExists = (await stat(workerEntry)).isFile();
  } catch {
    /* expected: minimal synthetic test roots omit the optional pack-6 decode worker */
    workerExists = false;
  }
  const entryPoints = workerExists ? [shellEntry, workerEntry] : [shellEntry];
  let result;
  try {
    result = await esbuildApi({
      entryPoints,
      bundle: true,
      minify: true,
      // Pack 4 dispatches frames by constructor.name (GameHud, MenuFrame, Slot, …);
      // minified names (e.g. GameHud→s0) would leave the HUD controller offline.
      keepNames: true,
      format: 'esm',
      target: 'es2022',
      splitting: true,
      outdir: tmpDir,
      entryNames: '[name].[hash]',
      chunkNames: 'chunk.[hash]',
      define: { ROP6_PH3_SLIM: 'true' },
      logLevel: 'silent',
      write: true,
    });
  } catch (e) {
    throw err(`esbuild failed: ${e.message}`, e);
  }
  for (const w of result.warnings ?? []) onWarning(`esbuild: ${w.text}`);
  const jsNames = (await readdir(tmpDir)).filter((name) => name.endsWith('.js')).sort(compareAscii);
  const files = await runBoundedPool(jsNames, IO_CONCURRENCY, async (name) => ({
    name,
    text: await readFile(join(tmpDir, name), 'utf-8'),
    bytes: 0,
    sha256: '',
  }));
  return finalizeBundleChunks(files, workerExists);
}

/** A directory junction reports as a symlink dirent on Windows; resolve through stat. */
async function isDirEntry(e, full) {
  if (!e.isSymbolicLink()) return e.isDirectory();
  try {
    return (await stat(full)).isDirectory();
  } catch {
    /* expected: broken symlink is not a directory */
    return false;
  }
}

/** Verify source bytes, write to dist, and re-verify dist bytes for one pack record file. */
async function copyVerifiedPackFile({ tree, srcDir, outDir, rel, rec, diskSet }) {
  if (!diskSet.has(rel)) throw err(`${tree}/${rel} is named by the manifest but missing on disk`);
  const data = await readFile(join(srcDir, rel));
  if (data.length !== rec.bytes) throw err(`${tree}/${rel} is ${data.length} B, record says ${rec.bytes} B`);
  const got = sha(data);
  if (got !== rec.sha256) throw err(`${tree}/${rel} sha256 ${got} != record ${rec.sha256}`);
  const dest = join(outDir, rel);
  await writeFile(dest, data);
  const again = sha(await readFile(dest));
  if (again !== rec.sha256) throw err(`${tree}/${rel} failed re-verification in dist (${again})`);
  return data.length;
}

/** Copy one pack tree into dist following its manifest record; verify bytes
 *  twice (source and dist) with bounded async concurrency. */
async function copyPackTree(rootDir, distDir, tree, { audioMode = 'all' } = {}) {
  const srcDir = join(rootDir, 'public', tree);
  const outDir = join(distDir, tree);
  let manifest;
  let sourceManifestBytes;
  try {
    const raw = await readFile(join(srcDir, 'manifest.json'));
    sourceManifestBytes = raw.length;
    manifest = JSON.parse(raw.toString('utf-8'));
  } catch (e) {
    throw err(`${tree}/manifest.json is missing or unparsable (${e.message}) — the build follows the record`, e);
  }
  const disk = await walkFilesSorted(srcDir);
  const diskSet = new Set(disk.map((f) => f.rel));
  const { keep: fullKeep, drop: fullDrop } = resolveDelivery(manifest);
  for (const { rel } of disk) {
    if (!fullKeep.has(rel) && !fullDrop.has(rel)) {
      throw err(`${tree}/${rel} exists on disk but the manifest record does not name it — refusing to ship unlisted bytes`);
    }
  }
  let shippedManifest = manifest;
  let extraDropped = 0;
  if (tree === 'assets6' && audioMode !== 'all') {
    const allowedAudio = await resolvePack6AudioSet(srcDir, audioMode);
    shippedManifest = projectFilteredManifest(manifest, audioMode, allowedAudio, sourceManifestBytes);
    extraDropped = shippedManifest.delivery.audioDecision.prunedAudio;
  }
  const { keep, drop, record, decision } = resolveDelivery(shippedManifest);
  const keepFiles = [...keep].filter((rel) => rel !== 'manifest.json').sort(compareAscii);
  const uniqueDirs = [...new Set([outDir, ...keepFiles.map((rel) => dirname(join(outDir, rel)))])].sort(compareAscii);
  await Promise.all(uniqueDirs.map((dirPath) => mkdir(dirPath, { recursive: true })));

  const sizes = await runBoundedPool(keepFiles, IO_CONCURRENCY, (rel) => copyVerifiedPackFile({
    tree, srcDir, outDir, rel, rec: record[rel], diskSet,
  }));
  let bytes = 0;
  for (const n of sizes) bytes += n;
  const shippedPins = {};
  for (const rel of keepFiles) {
    shippedPins[rel] = { bytes: record[rel].bytes, sha256: record[rel].sha256 };
  }
  const manBuf = shippedManifest === manifest
    ? await readFile(join(srcDir, 'manifest.json'))
    : Buffer.from(`${JSON.stringify(shippedManifest, null, 2)}\n`, 'utf-8');
  await writeFile(join(outDir, 'manifest.json'), manBuf);
  return {
    n: keepFiles.length + 1,
    bytes: bytes + manBuf.length,
    dropped: drop.size + extraDropped,
    decision: audioMode === 'all' ? decision.mode : audioMode,
    recordFiles: Object.keys(manifest.files).length,
    shippedPins,
  };
}

/** Copy public shell and selected Packs 1-4 wholesale (`dereference: true`).
 *  Never copies `src/` into `dist/src/` (canonical bundle ships in `dist/b/`). */
async function copyShell(rootDir, distDir, { selectedDirs = ALL_PACK_DIRS } = {}) {
  const srcDir = join(rootDir, 'public');
  const entries = (await readdir(srcDir, { withFileTypes: true }))
    .filter((e) => !PACK_TREES.includes(e.name) && !NEVER_SHIP.has(e.name)
      && (!ALL_PACK_DIRS.has(e.name) || selectedDirs.has(e.name)))
    .sort((a, b) => compareAscii(a.name, b.name));
  await runBoundedPool(entries, 8, async (e) => {
    const srcPath = join(srcDir, e.name);
    const dest = join(distDir, e.name);
    if (await isDirEntry(e, srcPath)) {
      await cp(srcPath, dest, { recursive: true, dereference: true });
    } else {
      await cp(srcPath, dest, { dereference: true });
    }
  });
}

/** Drop directories that hold no files, so empty lanes never land in dist. */
async function pruneEmptyDirs(dir) {
  let pruned = 0;
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const full = join(dir, e.name);
    pruned += await pruneEmptyDirs(full);
    const left = await readdir(full);
    if (left.length === 0) {
      await rm(full, { recursive: true, force: true });
      pruned += 1;
    }
  }
  return pruned;
}

async function verifyBootResources(rootDir, selectedDirs) {
  for (const required of ['public/index.html', 'public/styles.css', 'src/entry.js', 'src/packs/rop1/index.js']) {
    await access(join(rootDir, required)).catch((e) => { throw err(`missing boot resource ${required}`, e); });
  }
  if (!selectedDirs.has('assets')) return;
  for (const resource of [
    'public/assets/manifest.json',
    'public/assets/sprites.json',
    'public/assets/maps.json',
    'public/assets/font.json',
    'public/assets/catalogs.json',
    'public/assets/linked-text.json',
  ]) {
    const raw = await readFile(join(rootDir, resource), 'utf-8').catch((e) => {
      throw err(`missing boot resource ${resource}`, e);
    });
    try {
      JSON.parse(raw);
    } catch (e) {
      throw err(`boot resource ${resource} is not valid JSON`, e);
    }
  }
}

async function buildSlimAndBundle({ rootDir, distDir, activePackTrees, log, warn }) {
  let distManifest = null;
  let distManifestBytes = 0;
  let slim = null;
  let slimText = '';
  if (activePackTrees.includes('assets6')) {
    const distManifestPath = join(distDir, 'assets6', 'manifest.json');
    const [rawManifest, stManifest] = await Promise.all([
      readFile(distManifestPath, 'utf-8'),
      stat(distManifestPath),
    ]);
    distManifest = JSON.parse(rawManifest);
    distManifestBytes = stManifest.size;
    if (distManifest && distManifest.kind === 'rop6.manifest') {
      const derived = deriveSlimManifest(distManifest, distManifestBytes);
      slimText = derived.text;
      await writeFile(join(distDir, 'assets6', ROP6_PH3_SLIM_NAME), derived.text, 'utf-8');
      slim = { bytes: derived.bytes, files: Object.keys(derived.slim.files).length, sha256: sha(Buffer.from(derived.text, 'utf8')) };
      log(`  assets6: + ${ROP6_PH3_SLIM_NAME} (${derived.bytes} B: the title's own part of the ${distManifestBytes} B record)`);
    }
  }
  const tmpBundle = await mkdtemp(join(os.tmpdir(), 'rop-ph3-bundle-'));
  try {
    const bundled = await bundleJs({ rootDir, tmpDir: tmpBundle, onWarning: warn });
    const bDir = join(distDir, ROP6_PH3_BUNDLE_DIR);
    await mkdir(bDir, { recursive: true });
    await runBoundedPool(bundled.files, IO_CONCURRENCY, (f) => writeFile(join(bDir, f.name), f.text, 'utf-8'));
    let bundleBytes = 0;
    for (const f of bundled.files) bundleBytes += f.bytes;
    const swSrc = await readFile(join(rootDir, 'public', 'sw.js'), 'utf-8');
    const buildId = createHash('sha256')
      .update(bundled.files.map((f) => `${f.name}:${f.text}`).join('\n'))
      .update(slimText)
      .update(swSrc)
      .digest('hex').slice(0, 12);
    const precache = ['./', 'index.html', 'styles.css', 'manifest.webmanifest',
      ...bundled.files.map((f) => `${ROP6_PH3_BUNDLE_DIR}/${f.name}`),
      ...(slim ? [`assets6/${ROP6_PH3_SLIM_NAME}`] : [])];
    const indexWholesale = await readFile(join(distDir, 'index.html'), 'utf-8');
    await Promise.all([
      writeFile(join(distDir, 'sw.js'), stampServiceWorker(swSrc, { buildId, precache }), 'utf-8'),
      writeFile(join(distDir, 'index.html'), rewriteBuiltIndex(indexWholesale, { entryFile: bundled.entryFile }), 'utf-8'),
    ]);
    const bundle = {
      dir: ROP6_PH3_BUNDLE_DIR,
      files: bundled.files.map((f) => ({ file: f.name, bytes: f.bytes, sha256: f.sha256 })),
      bytes: bundleBytes,
      entryFile: bundled.entryFile,
      workerFile: bundled.workerFile,
    };
    log(`  bundle: ${bundled.files.length} files / ${bundleBytes} B in ${ROP6_PH3_BUNDLE_DIR}/ (build ${buildId}); index.html + sw.js stamped`);
    return { distManifest, distManifestBytes, slim, bundle, buildId };
  } finally {
    await rm(tmpBundle, { recursive: true, force: true });
  }
}

/** Verify dist contents against forbidden extensions, pack delivery lists, and slim projection. */
async function verifyDistIntegrity({ distDir, files, activePackTrees, distManifest, distManifestBytes, slim }) {
  const verified = new Set();
  /** @type {Map<string, Set<string>>} */
  const keepByTree = new Map();
  for (const tree of activePackTrees) {
    const manifest = JSON.parse(await readFile(join(distDir, tree, 'manifest.json'), 'utf-8'));
    const { keep } = resolveDelivery(manifest);
    keepByTree.set(tree, keep);
    for (const rel of Object.keys(manifest.files)) verified.add(`${tree}/${rel}`);
    verified.add(`${tree}/manifest.json`);
  }
  /** @type {Map<string, Set<string>>} */
  const diskByTree = new Map(activePackTrees.map((t) => [t, new Set()]));
  for (const { rel } of files) {
    const top = rel.split('/')[0];
    if (top === 'assets6.next') throw err(`dist carries staging output ${rel} — assets6.next is never a deploy input`);
    if (diskByTree.has(top)) diskByTree.get(top).add(rel.slice(top.length + 1));
    if (!verified.has(rel) && FORBIDDEN.has(extname(rel))) throw err(`forbidden artifact ${rel}`);
  }
  for (const tree of activePackTrees) {
    const keep = keepByTree.get(tree);
    const diskSet = diskByTree.get(tree);
    for (const rel of keep) if (!diskSet.has(rel)) throw err(`${tree} delivery list lost ${rel} during copy`);
    for (const rel of diskSet) {
      if (tree === 'assets6' && rel === ROP6_PH3_SLIM_NAME) continue;
      if (!keep.has(rel)) throw err(`${tree} dist carries ${rel} which the delivery list dropped`);
    }
  }
  if (slim) {
    const rederived = deriveSlimManifest(distManifest, distManifestBytes);
    const shipped = await readFile(join(distDir, 'assets6', ROP6_PH3_SLIM_NAME), 'utf-8');
    if (shipped !== rederived.text) throw err('assets6/manifest.boot.json is not the projection of the shipped record — refusing to ship a forked census');
  }
}

/** Stat all dist files concurrently and aggregate per-top-level-entry totals deterministically. */
async function measureDistFiles(files) {
  const stats = await runBoundedPool(files, IO_CONCURRENCY, async ({ full, rel }) => ({
    rel,
    bytes: (await stat(full)).size,
  }));
  const byPack = {};
  const sized = [];
  let total = 0;
  for (const item of stats) {
    const top = item.rel.split('/')[0];
    if (!byPack[top]) byPack[top] = { n: 0, bytes: 0 };
    byPack[top].n += 1;
    byPack[top].bytes += item.bytes;
    total += item.bytes;
    sized.push({ file: item.rel, bytes: item.bytes });
  }
  return { byPack, sized, total };
}

export async function runBuild(options = {}) {
  if (Object.hasOwn(options, 'esbuild') && options.esbuild !== undefined) {
    throw err("option 'esbuild' has been retired: canonical esbuild bundling is required");
  }
  const {
    rootDir = root,
    distDir = join(root, 'dist'),
    quiet = false,
    audioMode = 'all',
    packs = null,
  } = options;
  if (!AUDIO_MODES.has(audioMode)) {
    throw err(`unsupported audioMode '${audioMode}' (expected all|reachable|core|none)`);
  }
  const t0 = performance.now();
  const selectedPacks = parsePackSelection(packs);
  const selectedDirs = new Set(selectedPacks.map((id) => PACK_DIR_MAP[id]));
  const activePackTrees = PACK_TREES.filter((t) => selectedDirs.has(t));
  const log = (...a) => { if (!quiet) console.log(...a); };
  await verifyBootResources(rootDir, selectedDirs);

  await rm(distDir, { recursive: true, force: true });
  await mkdir(distDir, { recursive: true });

  const treeResults = await Promise.all([
    ...activePackTrees.map(async (tree) => [tree, await copyPackTree(rootDir, distDir, tree, { audioMode })]),
    copyShell(rootDir, distDir, { selectedDirs }).then(() => null),
  ]);
  const trees = {};
  const verifiedPackPins = {};
  for (const item of treeResults) {
    if (!item) continue;
    const [tree, res] = item;
    verifiedPackPins[tree] = res.shippedPins;
    trees[tree] = { n: res.n, bytes: res.bytes, dropped: res.dropped, decision: res.decision, recordFiles: res.recordFiles };
  }

  await pruneEmptyDirs(distDir);
  await writeFile(join(distDir, '.nojekyll'), '', 'utf-8');

  const warn = (m) => console.warn(`build: ${m}`);
  const { distManifest, distManifestBytes, slim, bundle, buildId } = await buildSlimAndBundle({
    rootDir, distDir, activePackTrees, log, warn,
  });

  const preManifestFiles = await walkFilesSorted(distDir);
  await verifyDistIntegrity({ distDir, files: preManifestFiles, activePackTrees, distManifest, distManifestBytes, slim });
  const { byPack, sized, total: otherDistBytes } = await measureDistFiles(preManifestFiles);

  const slimInfo = slim ? { file: ROP6_PH3_SLIM_NAME, bytes: slim.bytes, sha256: slim.sha256, fullBytes: distManifestBytes } : null;
  const v2 = await buildPackManifestV2({
    distDir,
    selectedPacks,
    audioMode,
    siteLimitBytes: SITE_LIMIT,
    otherDistBytes,
    buildId,
    bundle,
    verifiedPackPins,
    slimInfo,
    concurrency: IO_CONCURRENCY,
  });
  const v2Check = validatePackManifestV2(v2.doc);
  if (!v2Check.ok) {
    throw err(`pack-manifest.v2 validation failed: ${v2Check.errors.slice(0, 5).join('; ')}`);
  }
  await writeFile(join(distDir, PACK_MANIFEST_V2_FILE), v2.text, 'utf-8');

  byPack[PACK_MANIFEST_V2_FILE] = { n: 1, bytes: v2.bytes };
  sized.push({ file: PACK_MANIFEST_V2_FILE, bytes: v2.bytes });
  const total = otherDistBytes + v2.bytes;
  const fileCount = preManifestFiles.length + 1;
  sized.sort((a, b) => b.bytes - a.bytes || compareAscii(a.file, b.file));

  const timingMs = Math.round(performance.now() - t0);
  const report = {
    at: new Date().toISOString(),
    dist: distDir,
    total,
    files: fileCount,
    byPack,
    trees,
    slim,
    bundled: true,
    buildId,
    bundle,
    manifestV2: {
      file: PACK_MANIFEST_V2_FILE,
      schema: PACK_MANIFEST_V2_SCHEMA,
      bytes: v2.bytes,
      sha256: v2.sha256,
      packs: selectedPacks,
    },
    profile: { packs: selectedPacks, audioMode, withinSiteLimit: total <= SITE_LIMIT },
    largest: sized.slice(0, 10),
    limits: { siteBytes: SITE_LIMIT, fileBytes: FILE_LIMIT },
    timingMs,
  };
  log(`Built ${distDir}: ${fileCount} files / ${total} B (packs=${selectedPacks.join(',')} audio=${audioMode}, ${timingMs} ms).`);
  for (const tree of activePackTrees) {
    log(`  ${tree}: delivered ${trees[tree].n}/${trees[tree].recordFiles + 1} record files (audio decision: ${trees[tree].decision}, dropped ${trees[tree].dropped} audio files) — every byte sha-verified against the record, source and dist`);
  }
  log(`  manifest: ${PACK_MANIFEST_V2_FILE} (${v2.bytes} B, schema ${PACK_MANIFEST_V2_SCHEMA}, sha256=${v2.sha256.slice(0, 12)})`);
  log('Native binaries and analysis files outside the manifest-verified pack trees are excluded.');
  return report;
}

function summarise(report) {
  const lines = [];
  lines.push(`Reference sizes (no host limit applies - the deploy target is GPT Sites, not GitHub Pages): site ~${SITE_LIMIT} B, single file <${FILE_LIMIT} B.`);
  lines.push(`  total ${report.total} B = ${(report.total / SITE_LIMIT * 100).toFixed(1)}% of the site limit (${report.total > SITE_LIMIT ? `OVER by ${report.total - SITE_LIMIT} B` : 'under'})`);
  const over = report.largest.filter((l) => l.bytes > FILE_LIMIT);
  lines.push(`  largest file ${report.largest[0].file} ${report.largest[0].bytes} B${over.length ? ` — OVER 100 MB: ${over.map((o) => o.file).join(', ')}` : ' — every file under the per-file limit'}`);
  return lines;
}

const invoked = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : '';
if (invoked && invoked.toLowerCase() === import.meta.url.toLowerCase()) {
  const report = await runBuild(parseBuildArgs(process.argv.slice(2)));
  for (const line of summarise(report)) console.log(line);
  if (process.env.BUILD_REPORT) await writeFile(process.env.BUILD_REPORT, JSON.stringify(report, null, 1), 'utf-8');
}
