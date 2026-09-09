import { rm, mkdir, mkdtemp, cp, access, readdir, readFile, writeFile, stat, link } from 'node:fs/promises';
import { join, extname, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import os from 'node:os';

// Reproducible static web build. Packs 1-4 (and the shell) ride the historical
// wholesale copy; the PACK TREES assets5/ and assets6/ are delivered
// MANIFEST-DRIVEN: build.mjs copies exactly the files
// `<tree>/manifest.json .files` names, verifies every byte against the record
// (bytes + sha256, at source and again in dist), and lets
// `delivery.audioDecision` prune the audio lane (absent = ship all named audio,
// which is today's behaviour). `public/assets6.next/` is the audio lane's
// staging area and NEVER a deploy input. Empty directories (the by-design empty
// `assets6/images/`) are not materialised.
//
// The forbidden-extension guard still holds for everything OUTSIDE the
// manifest-verified pack trees. Inside them the record is the guard: a native
// binary cannot ship because every shipped byte must hash to its manifest sha.
// (History: the pre-pack-6 guard rejected `.bin` outright, which threw on
// pack 5's own staged blobs `assets5/blobs/gameui.png/0.bin` — the record names
// those bytes and hashes them, so membership + sha is the stronger check.)

const root = fileURLToPath(new URL('../', import.meta.url));
const PACK_TREES = ['assets5', 'assets6'];
const NEVER_SHIP = new Set(['assets6.next']);
const FORBIDDEN = new Set(['.bin', '.apk', '.arm32', '.so', '.o']);
const SITE_LIMIT = 1_073_741_824;
const FILE_LIMIT = 104_857_600;
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

function err(msg) {
  const e = new Error(`build: ${msg}`);
  e.buildRefusal = true;
  return e;
}

/** Parse `delivery.audioDecision` into { mode: 'all'|'none'|'list', files? }.
 *  Unknown shapes are REFUSED BY NAME — the build follows the record, it never
 *  guesses it. Accepted spellings: absent/null | 'all' | { ship|mode|decision:
 *  'all'|'keep-all'|'ship-all'|'keep'|'ship' } | 'none' | { ...: 'none'|
 *  'drop-all'|'drop' } | { ship|mode|decision: 'list'|'pruned'|'prune',
 *  files: [...] } | { pruned: true, files: [...] } | bare { files: [...] }.
 *  Anything pointing the build at a staging directory (dir/source/from/
 *  staging) is refused: assets6.next is never a deploy input. The audio lane's
 *  landed record (manifest.delivery.audioDecision, keep-all verdict) uses the
 *  `decision: "keep-all"` spelling and resolves to 'all'. */
export function parseAudioDecision(decision) {
  if (decision === undefined || decision === null || decision === 'all') return { mode: 'all' };
  if (decision === 'none') return { mode: 'none' };
  if (typeof decision === 'string') throw err(`delivery.audioDecision '${decision}' is not an understood mode — refused by name`);
  if (typeof decision !== 'object' || Array.isArray(decision)) {
    throw err(`delivery.audioDecision is not an object (${JSON.stringify(decision).slice(0, 80)}) — refused by name`);
  }
  for (const k of ['dir', 'source', 'from', 'staging']) {
    if (decision[k] !== undefined) {
      throw err(`delivery.audioDecision.${k} points the build at '${String(decision[k])}' — the build never reads a staging tree, it follows manifest-named bytes — refused by name`);
    }
  }
  const mode = typeof decision.ship === 'string' ? decision.ship
    : typeof decision.mode === 'string' ? decision.mode
      : typeof decision.decision === 'string' ? decision.decision
        : decision.pruned === true ? 'list'
          : Array.isArray(decision.files) ? 'list' : null;
  if (mode === null) throw err(`delivery.audioDecision has no understood ship/mode/decision/pruned/files key (${JSON.stringify(Object.keys(decision))}) — refused by name`);
  if (mode === 'all' || mode === 'keep-all' || mode === 'ship-all' || mode === 'keep' || mode === 'ship') return { mode: 'all' };
  if (mode === 'none' || mode === 'drop-all' || mode === 'drop') return { mode: 'none' };
  if (mode === 'list' || mode === 'pruned' || mode === 'prune') {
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
  const keep = new Set(['manifest.json']);
  const drop = new Set();
  for (const rel of Object.keys(manifest.files)) {
    const isAudio = rel.startsWith('audio/');
    const wanted = !isAudio || decision.mode === 'all' || (decision.mode === 'list' && decision.files.includes(rel));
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

// ---------------------------------------------------------------------------
// [p6-PH3] boot packaging (XS-G1 / PH2 S6 P1+P2+P4 / PH1 PH-03+PH-13).
//
// The title path is bandwidth-bound (PH1 S3: 21.1 MB / 378 requests before the
// title, 106-130 s black on Slow 4G / Fast 3G; PH2 runtime loading cut the art
// but the 10.5 MB / 359-request unbundled JS graph and the 1.75 MB manifest
// remain). This block, applied after the historical copy, ships:
//
// - dist/b/*.js: src/entry.js + src/render/rop6/decode-worker.js bundled and
//   minified by esbuild (esm, splitting, content-hashed names). The entry is
//   the REAL shell's script (public/index.html loads src/entry.js, the series
//   chooser; entry.js dynamically imports ./app.js only for a pack URL), so
//   the built page keeps the chooser and esbuild's splitting turns the dynamic
//   import of the game host (and any other host chunk) into shared chunks.
//   The built index.html points at the entry bundle; dist/src/ stays wholesale
//   (pack identity, dev parity). The bundle is a build artifact, never staged.
// - dist/assets6/manifest.boot.json: the title's own part of the pack-6 record
//   (kind, counts, delivery{containerDir,hotSets}, refused, the 199 container
//   pins, fullBytes/slimBytes), derived from the VERIFIED dist record. The
//   client prefers it only inside the built bundle (esbuild --define
//   ROP6_PH3_SLIM=true); dev/tests fetch manifest.json exactly as before.
// - dist/sw.js: public/sw.js stamped with BUILD_ID + the precache list, and
//   registered by the built index.html only (dev/lanes never see it).
//
// esbuild resolution: import('esbuild') (when an esbuild package resolves from
// the repo) first, then $ROP_ESBUILD (an esbuild package directory, or a real
// binary path), then 'esbuild' on PATH. esbuild is deliberately NOT a
// devDependency (README: `npm run build` line): the lockfile carries no
// platform-specific optional chain, so the build resolves a bundler in that
// order and takes a LOUD legacy fallback (report.bundled=false) when none
// resolves: the slim part still ships (it needs no bundler) but index.html,
// sw.js and src/ ride the historical wholesale copy. A bundler that EXISTS but
// FAILS fails the build — a silently unbundled dist would hide breakage.
// runBuild accepts { esbuild: 'off' } (CLI: --no-bundle) to force the fallback
// explicitly.
// ---------------------------------------------------------------------------
// [p6-PH3B] entry-compat: the ph3 draft bundled src/app.js and required a
// src/app.js script tag the real shell never had (it loads src/entry.js), so
// any bundler-present build of the multi-pack site threw in rewriteBuiltIndex.
// The entry is src/entry.js now; the worker-anchor rewrite scans every emitted
// chunk (the single hit lives in the game-host chunk); the index anchor is the
// entry tag. src/entry.js itself is owned by another session: this file only
// names it as the bundle entry, never edits it.

export const ROP6_PH3_SLIM_NAME = 'manifest.boot.json';
export const ROP6_PH3_BUNDLE_DIR = 'b';
/** The one import.meta-relative module URL in src/ (app.js PH2/INT4 hunk). */
export const ROP6_PH3_WORKER_ANCHOR = './render/rop6/decode-worker.js';
/** The real shell's script tag (public/index.html loads the series chooser). */
export const ROP6_PH3_INDEX_ANCHOR = '<script type="module" src="src/entry.js"></script>';
/** Emitted entry-bundle name shape (entryNames '[name].[hash]'). */
export const ROP6_PH3_ENTRY_RE = /^entry\.[A-Za-z0-9]+\.js$/;

/** Project the verified pack-6 record down to what the runtime reads (kind,
 *  counts, delivery{containerDir,hotSets}, refused, containers/* pins) plus
 *  fullBytes/slimBytes for the size-normalized deferral probe. Refuses any
 *  record that is not the pack-6 one BY NAME. Returns { slim, text, bytes };
 *  `text` is the exact shipped file (slim.slimBytes == its byte length). */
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
  const slim = {
    kind: 'rop6.manifest',
    counts: fullManifest.counts,
    delivery: { containerDir: d.containerDir, hotSets: [...d.hotSets] },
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
 *  placeholder, none left afterwards. `precache` is an array of scope-relative
 *  URL strings. */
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
 *  worker (http(s) only, on load, failures swallowed). Everything else stays
 *  byte-identical to the source shell. */
export function rewriteBuiltIndex(html, { entryFile }) {
  if (html.split(ROP6_PH3_INDEX_ANCHOR).length - 1 !== 1) {
    throw err('built index.html: the src/entry.js script tag is missing or ambiguous — refusing to rewrite an unknown shell');
  }
  if (typeof entryFile !== 'string' || !ROP6_PH3_ENTRY_RE.test(entryFile)) throw err(`built index.html: entryFile '${entryFile}' is not an emitted bundle name — refusing to rewrite`);
  // ?nosw=1 skips the registration (a measurement hook: a racing worker's passthrough bodies are
  // invisible to CDP, so the first-visit byte count boots with the worker off, then registers it
  // on demand; behavior is otherwise identical).
  const tags = `<script type="module" src="${ROP6_PH3_BUNDLE_DIR}/${entryFile}"></script>\n<script>\nif (!/nosw=1/.test(location.search) && 'serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) {\n  window.addEventListener('load', function () { navigator.serviceWorker.register('./sw.js').catch(function () {}); });\n}\n</script>`;
  return html.replace(ROP6_PH3_INDEX_ANCHOR, tags);
}

/** Bundle src/entry.js (+ the decode worker when it exists) with esbuild.
 *  The entry's dynamic import('./app.js') (and any other host chunk) becomes
 *  a shared chunk via splitting, so every pack keeps booting from the bundle.
 *  Returns { files:[{name,text}], entryFile, workerFile } or { skipped } when
 *  no bundler resolves. A bundler that exists but fails THROWS (fail loud). */
async function attemptBundleJs({ rootDir, tmpDir, onWarning }) {
  const shellEntry = join(rootDir, 'src', 'entry.js');
  const workerEntry = join(rootDir, 'src', 'render', 'rop6', 'decode-worker.js');
  let workerExists = false;
  try { workerExists = (await stat(workerEntry)).isFile(); } catch { workerExists = false; }
  const entryPoints = workerExists ? [shellEntry, workerEntry] : [shellEntry];
  const bundleOpts = {
    entryPoints,
    bundle: true,
    minify: true,
    format: 'esm',
    // [p6-PH3B] es2022, not es2020: the real entry carries a top-level await
    // (src/entry.js dynamically imports the game host after it runs) and
    // esbuild refuses TLA below es2022. Every browser that runs the unbundled
    // dev entry (which already has the TLA) runs this target.
    target: 'es2022',
    splitting: true,
    outdir: tmpDir,
    entryNames: '[name].[hash]',
    chunkNames: 'chunk.[hash]',
    define: { ROP6_PH3_SLIM: 'true' },
    logLevel: 'warning',
    write: true,
  };
  // Resolution: import('esbuild') (when a package resolves) -> $ROP_ESBUILD
  // (an esbuild package directory -> its JS API, or a real binary) -> 'esbuild'
  // on PATH. Never through a shell (no DEP0190, no quoting risk): a .cmd shim
  // is refused with a pointer at the package directory.
  let api = null;
  try {
    const mod = await import('esbuild');
    if (mod && typeof mod.build === 'function') api = mod.build;
  } catch { api = null; }
  const hint = (process.env.ROP_ESBUILD || '').trim();
  let hintIsDir = false;
  if (!api && hint) {
    try { hintIsDir = (await stat(hint)).isDirectory(); } catch { hintIsDir = false; }
    if (hintIsDir || hint.endsWith('.js')) {
      const mainJs = hintIsDir ? join(hint, 'lib', 'main.js') : hint;
      try {
        const mod = await import(pathToFileURL(mainJs).href);
        if (mod && typeof mod.build === 'function') api = mod.build;
      } catch { api = null; }
    }
  }
  if (api) {
    const result = await api(bundleOpts);
    for (const w of result.warnings ?? []) onWarning(`esbuild: ${w.text}`);
  } else {
    const bin = (!hintIsDir && hint) ? hint : 'esbuild';
    if (/\.cmd$/i.test(bin)) {
      return { skipped: `esbuild shim '${bin}' needs a shell; point $ROP_ESBUILD at the esbuild package directory instead (the folder holding lib/main.js)` };
    }
    const args = [...entryPoints, '--bundle', '--minify', '--format=esm', '--target=es2022', '--splitting',
      `--outdir=${tmpDir}`, '--entry-names=[name].[hash]', '--chunk-names=chunk.[hash]',
      '--define:ROP6_PH3_SLIM=true', '--log-level=warning', `--metafile=${join(tmpDir, 'meta.json')}`];
    const r = spawnSync(bin, args, { encoding: 'utf8', timeout: 180000, shell: false });
    if (r.error) {
      if (r.error.code === 'ENOENT') {
        return { skipped: `esbuild not installed (tried import('esbuild')${hint ? `, '${hint}'` : ''} and 'esbuild' on PATH; install devDependencies or set $ROP_ESBUILD to the esbuild package directory)` };
      }
      throw err(`esbuild spawn failed (${bin}): ${r.error.message}`);
    }
    if (r.status !== 0) throw err(`esbuild failed (${bin} exit ${r.status}): ${(r.stderr || r.stdout || '').slice(0, 600)}`);
    if (r.stderr) onWarning(`esbuild: ${String(r.stderr).slice(0, 600)}`);
  }
  const files = [];
  for (const name of (await readdir(tmpDir)).sort()) {
    if (!name.endsWith('.js')) continue;
    files.push({ name, text: await readFile(join(tmpDir, name), 'utf-8') });
  }
  const entry = files.find((f) => ROP6_PH3_ENTRY_RE.test(f.name));
  if (!entry) throw err(`esbuild emitted no entry bundle (${files.map((f) => f.name).join(', ') || 'no js'}) — refusing to ship a half bundle`);
  let workerFile = null;
  if (workerExists) {
    const worker = files.find((f) => /^decode-worker\.[A-Za-z0-9]+\.js$/.test(f.name));
    if (!worker) throw err(`esbuild emitted no decode-worker bundle (${files.map((f) => f.name).join(', ')}) — refusing to ship a half bundle`);
    workerFile = worker.name;
    // [p6-PH3B] the single worker-URL hit lives wherever the game-host chunk
    // landed (splitting moved app.js out of the entry chunk): scan every
    // emitted chunk, rewrite the one hit in place (a chunk-relative URL keeps
    // resolving inside b/ no matter which chunk carries it).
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
  }
  return { files, entryFile: entry.name, workerFile };
}

/** A directory junction reports as a symlink dirent on Windows (this repo's
 *  verification exports link the gitignored asset trees in that way); resolve
 *  it through stat before deciding what an entry is. */
async function isDirEntry(e, full) {
  if (e.isSymbolicLink()) {
    try { return (await stat(full)).isDirectory(); } catch { return false; }
  }
  return e.isDirectory();
}

async function walkFiles(dir, base = '') {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    const rel = base ? `${base}/${e.name}` : e.name;
    if (await isDirEntry(e, full)) out.push(...await walkFiles(full, rel));
    else out.push({ full, rel });
  }
  return out;
}

/** Copy one pack tree into dist following its manifest record; verify bytes
 *  twice (source and dist). Returns { n, bytes, dropped, decision, recordFiles }. */
async function copyPackTree(rootDir, distDir, tree) {
  const srcDir = join(rootDir, 'public', tree);
  const outDir = join(distDir, tree);
  let manifest;
  try {
    manifest = JSON.parse(await readFile(join(srcDir, 'manifest.json'), 'utf-8'));
  } catch (e) {
    throw err(`${tree}/manifest.json is missing or unparsable (${e.message}) — the build follows the record`);
  }
  const { keep, drop, record, decision } = resolveDelivery(manifest);
  const disk = await walkFiles(srcDir);
  const diskSet = new Set(disk.map((f) => f.rel));
  for (const { rel } of disk) {
    if (!keep.has(rel) && !drop.has(rel)) {
      throw err(`${tree}/${rel} exists on disk but the manifest record does not name it — refusing to ship unlisted bytes`);
    }
  }
  let copied = 0;
  let bytes = 0;
  for (const rel of [...keep].sort()) {
    if (rel === 'manifest.json') continue;
    const rec = record[rel];
    if (!diskSet.has(rel)) throw err(`${tree}/${rel} is named by the manifest but missing on disk`);
    const data = await readFile(join(srcDir, rel));
    if (data.length !== rec.bytes) throw err(`${tree}/${rel} is ${data.length} B, record says ${rec.bytes} B`);
    const got = sha(data);
    if (got !== rec.sha256) throw err(`${tree}/${rel} sha256 ${got} != record ${rec.sha256}`);
    const dest = join(outDir, rel);
    await mkdir(dirname(dest), { recursive: true });
    await writeFile(dest, data);
    const again = sha(await readFile(dest));
    if (again !== rec.sha256) throw err(`${tree}/${rel} failed re-verification in dist (${again})`);
    copied += 1;
    bytes += data.length;
  }
  const manBuf = await readFile(join(srcDir, 'manifest.json'));
  await mkdir(outDir, { recursive: true });
  await writeFile(join(outDir, 'manifest.json'), manBuf);
  return { n: copied + 1, bytes: bytes + manBuf.length, dropped: drop.size, decision: decision.mode, recordFiles: Object.keys(record).length };
}

/** Everything outside the pack trees keeps the historical wholesale shape. */
async function copyShell(rootDir, distDir, { hardlink = false } = {}) {
  const srcDir = join(rootDir, 'public');
  for (const e of await readdir(srcDir, { withFileTypes: true })) {
    if (PACK_TREES.includes(e.name) || NEVER_SHIP.has(e.name)) continue;
    const dest = join(distDir, e.name);
    if (await isDirEntry(e, join(srcDir, e.name))) await cp(join(srcDir, e.name), dest, { recursive: true, dereference: true });
    else await cp(join(srcDir, e.name), dest);
  }
  const srcSrc = join(rootDir, 'src');
  if (!hardlink) {
    await cp(srcSrc, join(distDir, 'src'), { recursive: true });
    return;
  }
  for (const { full, rel } of await walkFiles(srcSrc)) {
    const dest = join(distDir, 'src', rel);
    await mkdir(dirname(dest), { recursive: true });
    await link(full, dest);
  }
}

/** Drop directories that hold no files, so the by-design empty
 *  `assets6/images/` (and any other empty lane) never lands in dist. */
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

export async function runBuild({ rootDir = root, distDir = join(root, 'dist'), quiet = false, hardlink = false, esbuild = 'auto' } = {}) {
  const log = (...a) => { if (!quiet) console.log(...a); };
  for (const required of ['public/index.html', 'public/styles.css', 'src/entry.js', 'src/app.js']) {
    await access(join(rootDir, required)).catch(() => { throw err(`missing boot resource ${required}`); });
  }
  for (const resource of [
    'public/assets/manifest.json',
    'public/assets/sprites.json',
    'public/assets/maps.json',
    'public/assets/font.json',
    'public/assets/catalogs.json',
    'public/assets/linked-text.json',
  ]) {
    const raw = await readFile(join(rootDir, resource), 'utf-8').catch(() => {
      throw err(`missing boot resource ${resource}`);
    });
    try {
      JSON.parse(raw);
    } catch {
      throw err(`boot resource ${resource} is not valid JSON`);
    }
  }

  await rm(distDir, { recursive: true, force: true });
  await mkdir(distDir, { recursive: true });

  const trees = {};
  for (const tree of PACK_TREES) trees[tree] = await copyPackTree(rootDir, distDir, tree);
  await copyShell(rootDir, distDir, { hardlink });
  await pruneEmptyDirs(distDir);
  await writeFile(join(distDir, '.nojekyll'), '', 'utf-8');

  // [p6-PH3] boot packaging. The slim part ships whenever the shipped pack-6
  // record is the known one (it needs no bundler); the bundle + SW stamp +
  // index rewrite ship when esbuild resolves, else the loud legacy fallback.
  const warn = (m) => console.warn(`build: ${m}`);
  const distManifestPath = join(distDir, 'assets6', 'manifest.json');
  const distManifest = JSON.parse(await readFile(distManifestPath, 'utf-8'));
  const distManifestBytes = (await stat(distManifestPath)).size;
  let slim = null;
  if (distManifest && distManifest.kind === 'rop6.manifest') {
    const derived = deriveSlimManifest(distManifest, distManifestBytes);
    await writeFile(join(distDir, 'assets6', ROP6_PH3_SLIM_NAME), derived.text, 'utf-8');
    slim = { bytes: derived.bytes, files: Object.keys(derived.slim.files).length, sha256: sha(Buffer.from(derived.text, 'utf8')) };
    log(`  assets6: + ${ROP6_PH3_SLIM_NAME} (${derived.bytes} B: the title's own part of the ${distManifestBytes} B record)`);
  }
  let bundle = null;
  let buildId = null;
  if (esbuild === 'off') {
    warn(`legacy fallback forced (--no-bundle): index.html + sw.js ride the wholesale copy (slim ${slim ? 'shipped' : 'skipped: unknown record kind'})`);
  } else {
    const tmpBundle = await mkdtemp(join(os.tmpdir(), 'rop-ph3-bundle-'));
    try {
      const bundled = await attemptBundleJs({ rootDir, tmpDir: tmpBundle, onWarning: warn });
      if (bundled.skipped) {
        warn(`legacy fallback — ${bundled.skipped} (slim ${slim ? 'shipped' : 'skipped: unknown record kind'})`);
      } else {
        const bDir = join(distDir, ROP6_PH3_BUNDLE_DIR);
        await mkdir(bDir, { recursive: true });
        let bundleBytes = 0;
        for (const f of bundled.files) {
          await writeFile(join(bDir, f.name), f.text, 'utf-8');
          bundleBytes += Buffer.byteLength(f.text, 'utf8');
        }
        const swSrc = await readFile(join(rootDir, 'public', 'sw.js'), 'utf-8');
        buildId = createHash('sha256')
          .update(bundled.files.map((f) => `${f.name}:${f.text}`).join('\n'))
          .update(slim ? await readFile(join(distDir, 'assets6', ROP6_PH3_SLIM_NAME), 'utf-8') : '')
          .update(swSrc)
          .digest('hex').slice(0, 12);
        const precache = ['./', 'index.html', 'styles.css', 'manifest.webmanifest',
          ...bundled.files.map((f) => `${ROP6_PH3_BUNDLE_DIR}/${f.name}`),
          ...(slim ? [`assets6/${ROP6_PH3_SLIM_NAME}`] : [])];
        await writeFile(join(distDir, 'sw.js'), stampServiceWorker(swSrc, { buildId, precache }), 'utf-8');
        const indexWholesale = await readFile(join(distDir, 'index.html'), 'utf-8');
        await writeFile(join(distDir, 'index.html'), rewriteBuiltIndex(indexWholesale, { entryFile: bundled.entryFile }), 'utf-8');
        bundle = {
          files: bundled.files.map((f) => ({ file: f.name, bytes: Buffer.byteLength(f.text, 'utf8') })),
          bytes: bundleBytes,
          entryFile: bundled.entryFile,
          workerFile: bundled.workerFile,
        };
        log(`  bundle: ${bundled.files.length} files / ${bundleBytes} B in ${ROP6_PH3_BUNDLE_DIR}/ (build ${buildId}); index.html + sw.js stamped`);
      }
    } finally {
      await rm(tmpBundle, { recursive: true, force: true });
    }
  }

  const files = await walkFiles(distDir);
  const verified = new Set();
  for (const tree of PACK_TREES) {
    const manifest = JSON.parse(await readFile(join(distDir, tree, 'manifest.json'), 'utf-8'));
    for (const rel of Object.keys(manifest.files)) verified.add(`${tree}/${rel}`);
    verified.add(`${tree}/manifest.json`);
  }
  for (const { rel } of files) {
    if (rel.split('/')[0] === 'assets6.next') throw err(`dist carries staging output ${rel} — assets6.next is never a deploy input`);
    if (verified.has(rel)) continue;
    if (FORBIDDEN.has(extname(rel))) throw err(`forbidden artifact ${rel}`);
  }
  for (const tree of PACK_TREES) {
    const onDisk = await walkFiles(join(distDir, tree));
    const manifest = JSON.parse(await readFile(join(distDir, tree, 'manifest.json'), 'utf-8'));
    const { keep } = resolveDelivery(manifest);
    const diskSet = new Set(onDisk.map((f) => f.rel));
    for (const rel of keep) if (!diskSet.has(rel)) throw err(`${tree} delivery list lost ${rel} during copy`);
    // [p6-PH3] the slim part is build-derived from the verified record, not record-named: allow-listed, then re-derived and compared.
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

  const byPack = {};
  const sized = [];
  let total = 0;
  for (const { full, rel } of files) {
    const st = await stat(full);
    const top = rel.split('/')[0];
    if (!byPack[top]) byPack[top] = { n: 0, bytes: 0 };
    byPack[top].n += 1;
    byPack[top].bytes += st.size;
    total += st.size;
    sized.push({ file: rel, bytes: st.size });
  }
  sized.sort((a, b) => b.bytes - a.bytes);
  const report = { at: new Date().toISOString(), dist: distDir, total, files: files.length, byPack, trees, slim, bundled: bundle !== null, buildId, bundle, largest: sized.slice(0, 10), limits: { siteBytes: SITE_LIMIT, fileBytes: FILE_LIMIT } };
  log(`Built ${distDir}: ${files.length} files / ${total} B.`);
  for (const tree of PACK_TREES) {
    log(`  ${tree}: delivered ${trees[tree].n}/${trees[tree].recordFiles + 1} record files (audio decision: ${trees[tree].decision}, dropped ${trees[tree].dropped} audio files) — every byte sha-verified against the record, source and dist`);
  }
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
  const report = await runBuild(process.argv.includes('--no-bundle') ? { esbuild: 'off' } : {});
  for (const line of summarise(report)) console.log(line);
  if (process.env.BUILD_REPORT) await writeFile(process.env.BUILD_REPORT, JSON.stringify(report, null, 1), 'utf-8');
}
